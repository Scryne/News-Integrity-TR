"""Bring the schema to Alembic head at startup.

The backend is the single writer (ADR-004), so it is also the one place that
upgrades the schema: a cold start on an empty data dir, or on a DB from an
older build, converges to head before any request is served. Alembic's own
``alembic upgrade head`` stays valid for manual use; both paths run the same
revision scripts.

An existing database is copied next to itself first, and the whole upgrade is
one transaction: SQLite DDL is transactional, but the driver does not open a
transaction for it, so an interrupted upgrade used to leave half a schema.
Foreign keys are off while tables are rebuilt (SQLite's documented procedure:
dropping a referenced table would otherwise fail) and checked before commit.
"""

from __future__ import annotations

import logging
import sqlite3
from pathlib import Path

from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from alembic.script import ScriptDirectory
from alembic.util.exc import CommandError
from sqlalchemy import text
from sqlalchemy.engine import Engine

from alembic import command
from app.timeutil import utcnow

logger = logging.getLogger("news_integrity")
BACKEND_ROOT = Path(__file__).resolve().parents[1]


class MigrationError(RuntimeError):
    """The database could not be brought to this build's schema."""


def _config() -> Config:
    config = Config(str(BACKEND_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_ROOT / "alembic"))
    return config


def _back_up(source: sqlite3.Connection, db_path: Path, revision: str) -> Path:
    stamp = utcnow().strftime("%Y%m%dT%H%M%SZ")
    target = db_path.with_name(f"{db_path.stem}.pre-{revision}-{stamp}{db_path.suffix}")
    copy = sqlite3.connect(target)
    try:
        source.backup(copy)
    finally:
        copy.close()
    return target


def upgrade_to_head(engine: Engine) -> None:
    config = _config()
    head = ScriptDirectory.from_config(config).get_current_head()
    with engine.connect() as connection:
        current = MigrationContext.configure(connection).get_current_revision()
        if current == head:
            return
        if current is not None:
            backup = _back_up(
                connection.connection.driver_connection, Path(engine.url.database), str(head)
            )
            logger.info("schema %s -> %s; database copied to %s first", current, head, backup.name)
        connection.execute(text("PRAGMA foreign_keys=OFF"))
        try:
            connection.execute(text("BEGIN IMMEDIATE"))
            config.attributes["connection"] = connection
            command.upgrade(config, "head")
            broken = connection.execute(text("PRAGMA foreign_key_check")).all()
            if broken:
                raise MigrationError(f"göç {len(broken)} satırın bağını koparıyor; geri alındı")
            connection.commit()
        except CommandError as exc:
            connection.rollback()
            raise MigrationError(
                f"Veritabanı bu sürümün tanımadığı bir şemada ({current}). "
                f"Backend'in güncel sürümünü kullanın. ({exc})"
            ) from exc
        except BaseException:
            connection.rollback()
            raise
        finally:
            connection.execute(text("PRAGMA foreign_keys=ON"))
