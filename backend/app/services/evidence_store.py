"""Evidence store: write-once files, atomic writes, disk-verified SHA-256.

Implements ARCHITECTURE §4 and the ``evidence-integrity`` skill:

* canonical name ``{account_id}-{seq:04d}.png`` always holds the PRIMARY image
  (the crop, or the viewport when ``crop_failed``);
* every file goes bytes → ``*.tmp`` → publish without overwrite → read back →
  re-hash; a mismatch raises and the caller aborts the whole capture;
* nothing here ever overwrites, renames, or deletes committed evidence.
  :class:`WriteBatch` only removes files it created itself during a request that
  is being rolled back — those never became evidence.

Files and the DB row cannot be committed in one step. The gap is covered by a
note in ``data/inflight/`` that names the files before the first one is written
and is removed after the commit (ADR-031). If the process dies in between,
:func:`recover_unfinished` moves the orphans to ``data/unfinished/`` at the next
start: they are kept, but no longer occupy the canonical name.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import shutil
import struct
import uuid
import zlib
from collections.abc import Iterable
from dataclasses import dataclass, field
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Evidence
from app.timeutil import now_iso

logger = logging.getLogger("news_integrity")

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
SIDECAR_SCHEMA_VERSION = 1
INFLIGHT = "inflight"
UNFINISHED = "unfinished"


class IntegrityError(RuntimeError):
    """A write could not be verified. The capture must fail loudly (5xx)."""


class WriteOnceViolation(IntegrityError):
    """The target name already exists on disk; it is never overwritten."""


class BadPng(ValueError):
    """The bytes are not one complete PNG."""


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    with open(path, "rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def png_size(data: bytes) -> tuple[int, int]:
    """Width and height of a structurally complete PNG, else :class:`BadPng`.

    Walks every chunk and checks its CRC: a cut-off or damaged upload must not
    be sealed as evidence just because its first eight bytes look right.
    """
    if data[:8] != PNG_SIGNATURE:
        raise BadPng("PNG değil")
    view = memoryview(data)
    pos, size, has_pixels = 8, None, False
    while pos + 12 <= len(data):
        (length,) = struct.unpack_from(">I", data, pos)
        end = pos + 12 + length
        if end > len(data):
            break
        kind = bytes(view[pos + 4 : pos + 8])
        (crc,) = struct.unpack_from(">I", data, end - 4)
        if zlib.crc32(view[pos + 4 : end - 4]) != crc:
            raise BadPng("bozuk PNG (sağlama toplamı tutmuyor)")
        if size is None:
            if kind != b"IHDR" or length != 13:
                raise BadPng("bozuk PNG (başlık yok)")
            size = struct.unpack_from(">II", data, pos + 8)
            if 0 in size:
                raise BadPng("boş PNG")
        elif kind == b"IDAT":
            has_pixels = has_pixels or length > 0
        elif kind == b"IEND":
            if not has_pixels or end != len(data):
                raise BadPng("bozuk PNG")
            return size
        pos = end
    raise BadPng("yarım kalmış PNG")


def _read_back(path: Path) -> bytes:
    # Separate function so the hash-mismatch path is testable (monkeypatch).
    with open(path, "rb") as handle:
        return handle.read()


def _publish(tmp: Path, path: Path) -> None:
    """Give ``tmp`` its final name; fail instead of overwriting, atomically."""
    try:
        if os.name == "nt":
            os.rename(tmp, path)  # refuses an existing target on Windows
        else:
            os.link(tmp, path)
            os.unlink(tmp)
    except FileExistsError:
        raise WriteOnceViolation(f"{path.name} zaten var") from None


def atomic_write_verified(path: Path, data: bytes) -> str:
    """Write ``data`` write-once and return its disk-verified SHA-256."""
    if path.exists():
        raise WriteOnceViolation(f"{path.name} zaten var")
    expected = sha256_hex(data)
    tmp = path.with_name(path.name + ".tmp")
    with open(tmp, "wb") as handle:
        handle.write(data)
        handle.flush()
        os.fsync(handle.fileno())
    _publish(tmp, path)
    got = sha256_hex(_read_back(path))
    if got != expected:
        raise IntegrityError(f"{path.name} diskten farklı okundu ({got} != {expected})")
    return expected


@dataclass
class WriteBatch:
    """Files created during one request; removed only if that request fails."""

    data_dir: Path
    created: list[Path] = field(default_factory=list)
    _note: Path | None = None

    def announce(self, paths: Iterable[Path]) -> None:
        """Name the files this request is about to create, durably, before the first."""
        folder = self.data_dir / INFLIGHT
        folder.mkdir(parents=True, exist_ok=True)
        note = folder / f"{uuid.uuid4().hex}.json"
        body = {"started_at": now_iso(), "paths": [relative(p, self.data_dir) for p in paths]}
        tmp = note.with_suffix(".tmp")
        self._note = note
        with open(tmp, "w", encoding="utf-8") as handle:
            json.dump(body, handle)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp, note)

    def write(self, path: Path, data: bytes) -> str:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_name(path.name + ".tmp")
        try:
            digest = atomic_write_verified(path, data)
        except WriteOnceViolation:
            # The existing file belongs to someone else: never touch it.
            self.created.append(tmp)
            raise
        except (IntegrityError, OSError):
            self.created.extend([path, tmp])
            raise
        self.created.append(path)
        return digest

    def committed(self) -> None:
        self.created.clear()
        self._drop_note()

    def rollback(self) -> None:
        clean = True
        for path in self.created:
            try:
                path.unlink(missing_ok=True)
            except OSError:
                clean = False
                logger.exception("could not remove %s after a failed capture", path.name)
        self.created.clear()
        if clean:
            self._drop_note()
        # Otherwise the note stays and the next start moves the leftovers away.

    def _drop_note(self) -> None:
        if self._note is None:
            return
        for path in (self._note, self._note.with_suffix(".tmp")):
            try:
                path.unlink(missing_ok=True)
            except OSError:
                logger.warning("could not remove in-flight note %s", path.name)
        self._note = None


def _note_paths(note: Path) -> list[str]:
    try:
        paths = json.loads(note.read_text(encoding="utf-8"))["paths"]
        return [p for p in paths if isinstance(p, str)]
    except (OSError, ValueError, KeyError, TypeError):
        return []


def inflight_paths(data_dir: Path) -> set[str]:
    """Files that belong to captures being written right now."""
    return {p for note in (data_dir / INFLIGHT).glob("*.json") for p in _note_paths(note)}


def recover_unfinished(session: Session, data_dir: Path) -> int:
    """Set aside the files of captures whose process died before the commit.

    Runs once at startup, under the instance lock, so no live capture can be
    mistaken for a dead one. Returns how many captures were set aside.
    """
    moved = 0
    evidence_root = (data_dir / "evidence").resolve()
    for note in sorted((data_dir / INFLIGHT).glob("*")):
        paths = _note_paths(note) if note.suffix == ".json" else []
        committed = paths and session.scalars(
            select(Evidence.id).where(Evidence.screenshot_path.in_(paths))
        ).first()
        left = [] if committed else [
            path
            for rel in paths
            for path in (data_dir / rel, data_dir / f"{rel}.tmp")
            if path.is_file() and path.resolve().is_relative_to(evidence_root)
        ]
        if left:
            target = data_dir / UNFINISHED / note.stem
            target.mkdir(parents=True, exist_ok=True)
            for path in left:
                shutil.move(path, target / path.name)
            shutil.move(note, target / "note.json")
            moved += 1
            logger.warning(
                "a capture was cut off before it was recorded; its %d file(s) are kept in %s",
                len(left),
                relative(target, data_dir),
            )
        else:
            note.unlink(missing_ok=True)
    return moved


def folder_for(evidence_dir: Path, phase: str, account_id: str) -> Path:
    return evidence_dir / f"{phase}-{account_id}"


def canonical_stem(account_id: str, seq: int) -> str:
    return f"{account_id}-{seq:04d}"


def relative(path: Path, data_dir: Path) -> str:
    """Stored paths are POSIX-relative to the data dir (portable backups)."""
    return path.relative_to(data_dir).as_posix()


def sidecar_bytes(payload: dict) -> bytes:
    body = {"schema_version": SIDECAR_SCHEMA_VERSION, **payload}
    return (json.dumps(body, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
