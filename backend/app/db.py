"""Database engine, session factory, and connect-time SQLite pragmas.

ADR-003: sync SQLAlchemy 2.0 over SQLite. Every connection gets WAL,
foreign_keys=ON and busy_timeout via a connect-event listener (ARCHITECTURE §5).
This module owns engine construction and the declarative Base only; ORM models
live in app.models and schema migrations in alembic/.

There is deliberately no module-level engine: the app builds one per
``create_app(settings)`` (stored on ``app.state``), so tests run against a
temporary data dir and importing the package never touches the real DB.
"""

from __future__ import annotations

from sqlalchemy import create_engine, event, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import Settings, get_settings


class Base(DeclarativeBase):
    """Declarative base shared by every ORM model (SQLAlchemy 2.0 style)."""


@event.listens_for(Engine, "connect")
def _set_sqlite_pragmas(dbapi_connection, connection_record) -> None:
    """Apply the ARCHITECTURE §5 pragmas on every new SQLite connection.

    Registered process-wide (we only ever open SQLite engines), so Alembic's
    own engine picks it up too once this module is imported. WAL is
    database-level and persists once set; foreign_keys and busy_timeout are
    per-connection and must be re-applied on each connect.
    """
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute("PRAGMA busy_timeout=5000")
    cursor.close()


def build_engine(settings: Settings | None = None) -> Engine:
    """Create the SQLite engine, ensuring the data dir exists first.

    ``check_same_thread=False``: the archive worker thread and the request
    threads each open their own sessions on the shared pool; SQLite itself
    serializes writers (busy_timeout above).
    """
    settings = settings or get_settings()
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    return create_engine(
        f"sqlite:///{settings.db_path.as_posix()}",
        echo=False,
        connect_args={"check_same_thread": False},
    )


def begin_write(session: Session) -> None:
    """Take SQLite's write lock before the first read of a write path.

    ``seq = MAX(seq)+1``, the merge check and the status guards all read first
    and write later. Without the lock another request can write in between, and
    both pick the same seq. The driver only opens a transaction at the first
    INSERT/UPDATE, so it is opened here explicitly; ``commit``/``rollback`` end
    it as usual, and a waiting writer gets ``busy_timeout`` to take its turn.
    """
    session.execute(text("BEGIN IMMEDIATE"))


def begin_read(session: Session) -> None:
    """One consistent snapshot for an export that runs several queries."""
    session.execute(text("BEGIN"))


def make_session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
