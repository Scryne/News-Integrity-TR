"""Schema upgrades on databases that already hold evidence."""

from __future__ import annotations

import sqlite3

import pytest
from sqlalchemy import text

from alembic import command
from app import migrate
from app.db import build_engine

from .conftest import AUTHOR, AUTHOR_ID, capture, local_client

NOW = "2026-07-20T10:00:00Z"


def _old_database(settings) -> None:
    """A v1.0 database (migration 0001) with one coded evidence row."""
    engine = build_engine(settings)
    with engine.begin() as connection:
        config = migrate._config()
        config.attributes["connection"] = connection
        command.upgrade(config, "0001")
        for statement in (
            f"INSERT INTO accounts VALUES ('{AUTHOR_ID}','{AUTHOR}','{NOW}',NULL,'{NOW}','{NOW}')",
            "INSERT INTO taxonomy_codes VALUES ('H1','H','Eski','d','x')",
            "INSERT INTO categories VALUES ('news','Haber')",
            ("INSERT INTO evidence (id,account_id,seq,phase,post_url,capture_source,status,created_at)"
            f" VALUES (1,'{AUTHOR_ID}',1,'VK1','https://x.com/a/status/1','extension','complete','{NOW}')"),
            "INSERT INTO evidence_codes VALUES (1,'H1')",
        ):
            connection.execute(text(statement))
    engine.dispose()


def _rows(path, query):
    connection = sqlite3.connect(path)
    try:
        return connection.execute(query).fetchall()
    finally:
        connection.close()


def test_upgrade_keeps_coded_evidence_and_copies_the_database_first(settings):
    _old_database(settings)
    with local_client(settings) as client:
        assert client.get("/healthz").json()["taxonomy_version"] == "1.1"
        assert capture(client).json()["seq"] == 2
        with client.app.state.sessions() as session:
            assert session.execute(text("PRAGMA foreign_keys")).scalar() == 1
    assert _rows(settings.db_path, "SELECT * FROM evidence_codes WHERE evidence_id=1") == [(1, "H1")]
    assert _rows(settings.db_path, "SELECT version_num FROM alembic_version") == [("0003",)]
    copies = list(settings.data_dir.glob("news_integrity.pre-0003-*.db"))
    assert len(copies) == 1
    assert _rows(copies[0], "SELECT version_num FROM alembic_version") == [("0001",)]
    assert _rows(copies[0], "SELECT count(*) FROM evidence") == [(1,)]


def test_failed_upgrade_changes_nothing(settings, monkeypatch):
    _old_database(settings)
    before = _rows(settings.db_path, "SELECT name, sql FROM sqlite_master ORDER BY name")
    real = command.upgrade

    def fails_at_the_end(config, target):
        real(config, target)
        raise RuntimeError("power")

    monkeypatch.setattr(migrate.command, "upgrade", fails_at_the_end)
    with pytest.raises(RuntimeError), local_client(settings):
        pass
    assert _rows(settings.db_path, "SELECT name, sql FROM sqlite_master ORDER BY name") == before


def test_current_database_is_not_copied(settings):
    for _ in range(2):
        with local_client(settings):
            pass
    assert not list(settings.data_dir.glob("*.pre-*"))


def test_database_from_a_newer_build_is_refused(settings):
    with local_client(settings):
        pass
    connection = sqlite3.connect(settings.db_path)
    connection.execute("UPDATE alembic_version SET version_num='0099'")
    connection.commit()
    connection.close()
    with pytest.raises(migrate.MigrationError, match="0099"), local_client(settings):
        pass
