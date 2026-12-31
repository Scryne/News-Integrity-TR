"""Interrupted writes, concurrency, damaged input: the evidence chain under stress."""

from __future__ import annotations

import errno
import json
import sqlite3
import threading
from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.instance_lock import DataDirBusy, InstanceLock
from app.models import Account, ArchiveJob, Evidence, HandleHistory
from app.schemas.api import CaptureMeta
from app.services import evidence_store
from app.services.captures import create_capture
from app.services.evidence_store import BadPng, WriteOnceViolation, png_size

from .conftest import AUTHOR, AUTHOR_ID, capture, local_client, make_png, meta

REQUEST = "0f8fad5b-d9cb-469f-a165-70867728950e"


def _count(client, model) -> int:
    with client.app.state.sessions() as session:
        return session.scalar(select(func.count()).select_from(model))


def _folder(settings):
    return settings.data_dir / "evidence" / f"VK1-{AUTHOR_ID}"


class PowerCut(BaseException):
    """Stands in for a killed process: nothing after it may run."""


# --- cut off between the files and the commit ---------------------------------
def _cut_off(client, monkeypatch) -> None:
    with monkeypatch.context() as patch:
        def die(*args):
            raise PowerCut

        patch.setattr(Session, "commit", die)
        patch.setattr(evidence_store.WriteBatch, "rollback", lambda self: None)
        state = client.app.state
        with state.sessions() as session, pytest.raises(PowerCut):
            create_capture(
                session,
                state.settings,
                state.vocabulary,
                CaptureMeta.model_validate(meta()),
                make_png(12, 9),
                make_png(),
            )


def test_cut_off_capture_does_not_block_the_account(settings, monkeypatch):
    with local_client(settings) as client:
        _cut_off(client, monkeypatch)
        assert len(list(_folder(settings).iterdir())) == 3
        assert _count(client, Evidence) == 0

    with local_client(settings) as client:  # restart
        kept = list((settings.data_dir / "unfinished").iterdir())
        assert len(kept) == 1
        assert sorted(p.name for p in kept[0].iterdir()) == [
            f"{AUTHOR_ID}-0001-viewport.png", f"{AUTHOR_ID}-0001.json", f"{AUTHOR_ID}-0001.png", "note.json",
        ]
        assert (kept[0] / f"{AUTHOR_ID}-0001.png").read_bytes() == make_png()
        response = capture(client)
        assert response.status_code == 201 and response.json()["seq"] == 1
        report = client.get("/api/exports/manifest", params={"verify": "true"}).json()
        assert report["all_ok"] is True
        assert not list((settings.data_dir / "inflight").iterdir())


def test_cut_off_completion_keeps_the_reserved_slot_usable(settings, monkeypatch):
    with local_client(settings) as client:
        client.post(
            "/api/cli/bulk-archive",
            json={"account": {"handle": AUTHOR, "rest_id": AUTHOR_ID},
                  "urls": [f"https://x.com/{AUTHOR}/status/1811111111111111111"]},
        )
        _cut_off(client, monkeypatch)
    with local_client(settings) as client:
        done = capture(client)
        assert done.status_code == 201 and done.json()["merged"] is True and done.json()["seq"] == 1


def test_note_left_after_a_commit_moves_nothing(settings):
    with local_client(settings) as client:
        capture(client)
        rel = f"evidence/VK1-{AUTHOR_ID}/{AUTHOR_ID}-0001.png"
        note = settings.data_dir / "inflight" / "late.json"
        note.write_text(json.dumps({"paths": [rel]}), encoding="utf-8")
    with local_client(settings) as client:
        assert (settings.data_dir / rel).is_file() and not note.exists()
        assert client.get("/api/exports/manifest", params={"verify": "true"}).json()["all_ok"] is True


def test_recovery_never_leaves_the_evidence_tree(settings):
    outside = settings.data_dir / "keep.txt"
    (settings.data_dir / "inflight").mkdir(parents=True)
    outside.write_text("x", encoding="utf-8")
    (settings.data_dir / "inflight" / "odd.json").write_text(
        json.dumps({"paths": ["keep.txt", "evidence/../keep.txt"]}), encoding="utf-8"
    )
    (settings.data_dir / "inflight" / "half.json").write_text('{"pat', encoding="utf-8")
    with local_client(settings):
        assert outside.is_file()
        assert not list((settings.data_dir / "inflight").iterdir())


def test_undeletable_leftovers_are_set_aside_at_next_start(settings, monkeypatch):
    real_unlink = evidence_store.Path.unlink
    with local_client(settings) as client:
        with monkeypatch.context() as patch:
            patch.setattr(evidence_store, "_read_back", lambda path: b"bad")

            def stubborn(self, missing_ok=False):
                if self.suffix == ".png":
                    raise PermissionError(errno.EACCES, "in use")
                return real_unlink(self, missing_ok=missing_ok)

            patch.setattr(evidence_store.Path, "unlink", stubborn)
            assert capture(client).status_code == 500
        assert list((settings.data_dir / "inflight").glob("*.json"))
    with local_client(settings) as client:
        assert capture(client).status_code == 201


# --- disk and database trouble -------------------------------------------------
def test_full_disk_is_explained_and_leaves_nothing(client, settings, monkeypatch):
    real = evidence_store.atomic_write_verified

    def second_file_fails(path, data):
        if path.name.endswith("-viewport.png"):
            raise OSError(errno.ENOSPC, "No space left on device")
        return real(path, data)

    with monkeypatch.context() as patch:
        patch.setattr(evidence_store, "atomic_write_verified", second_file_fails)
        response = capture(client)
    assert response.status_code == 507 and "yer kalmadı" in response.json()["detail"]
    assert not list(_folder(settings).iterdir())
    assert not list((settings.data_dir / "inflight").iterdir())
    assert _count(client, Evidence) == _count(client, Account) == _count(client, ArchiveJob) == 0
    assert capture(client).json()["seq"] == 1


def test_locked_database_is_explained(client, settings):
    other = sqlite3.connect(settings.db_path, isolation_level=None)
    other.execute("BEGIN IMMEDIATE")
    try:
        with client.app.state.sessions() as session:
            session.execute(text("PRAGMA busy_timeout=50"))
        response = capture(client)
    finally:
        other.execute("ROLLBACK")
        other.close()
    assert response.status_code == 503 and "Yeniden deneyin" in response.json()["detail"]
    assert capture(client).status_code == 201


# --- concurrency ---------------------------------------------------------------
def test_parallel_writers_get_distinct_seqs(client):
    capture(client)
    start = threading.Barrier(12)

    def one(i: int):
        start.wait()
        if i % 2:
            return capture(client, meta(post_id=f"18111111111111112{i:02d}"))
        return client.post(
            "/api/cli/bulk-archive",
            json={"account": {"handle": AUTHOR},
                  "urls": [f"https://x.com/{AUTHOR}/status/18200000000000{i:02d}{n:02d}" for n in range(5)]},
        )

    with ThreadPoolExecutor(12) as pool:
        codes = [r.status_code for r in pool.map(one, range(12))]
    assert codes == [201] * 12
    with client.app.state.sessions() as session:
        seqs = sorted(session.scalars(select(Evidence.seq)))
    assert seqs == list(range(1, 1 + 1 + 6 + 30))
    assert client.get("/api/exports/manifest", params={"verify": "true"}).json()["all_ok"] is True


def test_retry_of_the_same_save_returns_the_first_answer(client):
    first = capture(client, meta(request_id=REQUEST)).json()
    again = capture(client, meta(request_id=REQUEST)).json()
    assert first.pop("replayed") is False and again.pop("replayed") is True
    assert first == again and _count(client, Evidence) == 1
    capture(client)  # without the id: a deliberate re-capture
    assert _count(client, Evidence) == 2


def test_second_backend_on_the_same_data_is_refused(client, settings):
    with pytest.raises(DataDirBusy):
        InstanceLock(settings.data_dir).acquire()
    with pytest.raises(DataDirBusy), local_client(settings):
        pass
    assert capture(client).status_code == 201


def test_publish_never_overwrites_a_file_that_appeared_meanwhile(tmp_path, monkeypatch):
    target = tmp_path / "a.png"
    real_exists = evidence_store.Path.exists
    monkeypatch.setattr(evidence_store.Path, "exists", lambda self: self != target and real_exists(self))
    target.write_bytes(b"theirs")
    with pytest.raises(WriteOnceViolation):
        evidence_store.atomic_write_verified(target, b"ours")
    assert target.read_bytes() == b"theirs"


# --- damaged images ------------------------------------------------------------
@pytest.mark.parametrize(
    "damage",
    [
        lambda png: png[:-12],  # IEND missing
        lambda png: png[: len(png) // 2],
        lambda png: png[:8],
        lambda png: png + b"extra",
        lambda png: png[:45] + bytes([png[45] ^ 1]) + png[46:],
        lambda png: b"",
    ],
)
def test_damaged_png_is_never_sealed(client, damage):
    broken = damage(make_png(12, 9))
    with pytest.raises(BadPng):
        png_size(broken)
    response = capture(client, viewport=broken or b"\x00")
    assert response.status_code == 422 and "ekran görüntüsü" in response.json()["detail"]
    assert _count(client, Evidence) == 0


def test_crop_cannot_be_larger_than_the_viewport(client):
    assert png_size(make_png(12, 9)) == (12, 9)
    response = capture(client, viewport=make_png(5, 4))
    assert response.status_code == 422 and "kırpılmış" in response.json()["detail"]


# --- identity ------------------------------------------------------------------
@pytest.mark.parametrize("rest_id", ["１２３", "٣٤٥", "0123", "12\n3", "-5", "1.0"])
def test_only_canonical_ids(client, rest_id):
    assert capture(client, meta(rest_id=rest_id)).status_code == 422


@pytest.mark.parametrize("handle", ["Haberİ", "habercı", "haberſ", "=cmd", "a" * 16])
def test_only_ascii_handles(client, handle):
    assert capture(client, meta(handle=handle)).status_code == 422


def _typed(**overrides):
    return meta(extraction={"rest_id_method": "manual"}, **overrides)


def test_typed_id_of_another_account_does_not_fake_a_rename(client):
    capture(client)
    wrong = _typed(handle="BaskaHesap", post_id="1811111111111111150")
    refused = capture(client, wrong)
    assert refused.status_code == 409
    assert refused.json()["detail"]["code"] == "identity_conflict"
    assert f"@{AUTHOR}" in refused.json()["detail"]["message"]
    assert _count(client, HandleHistory) == 1 and _count(client, Evidence) == 1

    confirmed = capture(client, {**wrong, "confirm_identity": True})
    assert confirmed.status_code == 201 and _count(client, HandleHistory) == 2


def test_typed_id_does_not_open_a_second_identity(client):
    capture(client)
    refused = capture(client, _typed(rest_id="1234567890123456780", post_id="1811111111111111150"))
    assert refused.status_code == 409 and AUTHOR_ID in refused.json()["detail"]["message"]
    assert _count(client, Account) == 1
    # The right id typed by hand, and an id read from the page, both pass.
    assert capture(client, _typed(post_id="1811111111111111151")).status_code == 201


def test_edge_ids_are_checked_too(client):
    capture(client)
    body = {
        "source": {"rest_id": AUTHOR_ID, "handle": AUTHOR, "method": "dom-anchor"},
        "target": {"rest_id": AUTHOR_ID, "handle": "kaynak"},
        "edge_type": "mention",
        "post_url": f"https://x.com/{AUTHOR}/status/1811111111111111111",
        "confirm_identity": True,
    }
    same_id = client.post("/api/edges", json=body)
    assert same_id.status_code == 422 and "kaynak" in same_id.json()["detail"]
    body["target"] = {"rest_id": "777", "handle": AUTHOR.lower(), "method": "manual"}
    body["confirm_identity"] = False
    assert client.post("/api/edges", json=body).status_code == 409
    with client.app.state.sessions() as session:
        assert list(session.scalars(select(HandleHistory.handle))) == [AUTHOR]


def test_inline_edge_with_the_authors_id_is_refused(client, settings):
    edge = {"target_rest_id": AUTHOR_ID, "target_handle": "kaynak", "edge_type": "quote"}
    assert capture(client, meta(edge=edge)).status_code == 422
    assert _count(client, Account) == 0 and not list(_folder(settings).iterdir())


# --- fields that must not be lost or invented ----------------------------------
def test_long_post_is_kept_whole(client, settings):
    text_ = "ğüşiöç😀\n" * 3200  # over 25,000 characters
    body = capture(client, meta(post_text=text_)).json()
    with client.app.state.sessions() as session:
        ev = session.get(Evidence, body["evidence_id"])
    side = json.loads((settings.data_dir / ev.sidecar_path).read_text(encoding="utf-8"))
    assert ev.post_text == side["post_text"] == text_.strip()


def test_missing_fields_stay_null(client):
    body = meta(post_text=None, posted_at=None, note=None)
    body["author"]["follower_count"] = None
    capture(client, body)
    row = client.get(f"/api/exports/accounts/{AUTHOR_ID}/case-file.json").json()["evidence"][0]
    assert [row[k] for k in ("post_text", "posted_at", "note", "follower_count_at_capture")] == [None] * 4


@pytest.mark.parametrize(
    ("given", "stored"),
    [
        ("2026-07-14T21:03:00+03:00", "2026-07-14T18:03:00Z"),
        ("2026-01-01T01:30:00+03:00", "2025-12-31T22:30:00Z"),
        ("2026-07-14T18:03:00", None),
        ("0001-01-01T00:00:00+14:00", None),
        ("dün", None),
    ],
)
def test_posted_at_is_utc_or_refused(client, given, stored):
    response = capture(client, meta(posted_at=given))
    assert response.status_code == (201 if stored else 422)
    if stored:
        case = client.get(f"/api/exports/accounts/{AUTHOR_ID}/case-file.json").json()
        assert case["evidence"][0]["posted_at"] == stored


def test_wrong_clock_is_reported(client):
    assert capture(client).json()["clock_suspect"] is False
    assert capture(client, meta(posted_at="2999-01-01T00:00:00Z")).json()["clock_suspect"] is True


def test_absurd_follower_count_is_refused(client):
    body = meta()
    body["author"]["follower_count"] = 10**30
    assert capture(client, body).status_code == 422
