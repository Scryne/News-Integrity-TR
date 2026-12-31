"""One backend process per data dir (ADR-031).

"Single writer" (ADR-004) was a convention: a second ``python -m app.main`` ran
its whole startup — migration, archive-queue recovery — on the live database
before failing to bind the port. The lock is held by the operating system for
the life of the process, so a crash never leaves a stale one behind.
"""

from __future__ import annotations

import os
from pathlib import Path

LOCK_NAME = ".backend.lock"


class DataDirBusy(RuntimeError):
    def __init__(self, data_dir: Path) -> None:
        super().__init__(
            f"Bu veri klasörünü başka bir backend kullanıyor: {data_dir}. "
            "Önce açık olan backend'i kapatın."
        )


class InstanceLock:
    def __init__(self, data_dir: Path) -> None:
        self._data_dir = data_dir
        self._fd: int | None = None

    def acquire(self) -> None:
        self._data_dir.mkdir(parents=True, exist_ok=True)
        fd = os.open(self._data_dir / LOCK_NAME, os.O_RDWR | os.O_CREAT)
        try:
            if os.name == "nt":
                import msvcrt

                msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            os.close(fd)
            raise DataDirBusy(self._data_dir) from None
        self._fd = fd

    def release(self) -> None:
        # Closing the descriptor releases the lock on both platforms.
        if self._fd is not None:
            os.close(self._fd)
            self._fd = None
