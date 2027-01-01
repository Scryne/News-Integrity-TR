"""Phase 3 edges + Phase 4 CLI/hybrid completion flow."""

from __future__ import annotations

import json
import socket

from sqlalchemy import func, select

from app.main import port_is_free
from app.models import ArchiveJob, Edge, Evidence

from .conftest import AUTHOR, AUTHOR_ID, capture, meta


def _urls(n: int, handle: str = AUTHOR) -> list[str]:
    return [f"https://x.com/{handle}/status/18200000000000000{i:02d}" for i in range(n)]


def test_edge_with_unresolved_target_keeps_raw_handle(client):
    body = {
        "source": {"rest_id": AUTHOR_ID, "handle": AUTHOR},
        "target": {"handle": "kaynakhesap"},
        "edge_type": "reply",
        "post_url": f"https://twitter.com/{AUTHOR}/status/1811111111111111111?s=20",
    }
    response = client.post("/api/edges", json=body)
    assert response.status_code == 201 and response.json()["target_resolved"] is False
    with client.app.state.sessions() as session:
        edge = session.scalars(select(Edge)).one()
        assert edge.target_account_id is None and edge.target_handle_raw == "kaynakhesap"
        assert edge.phase == "VK1"
        assert edge.post_url == f"https://x.com/{AUTHOR}/status/1811111111111111111"


def test_edge_with_resolved_target_creates_account(client):
    body = {
        "source": {"rest_id": AUTHOR_ID, "handle": AUTHOR},
        "target": {"rest_id": "44196397", "handle": "kaynak"},
        "edge_type": "quote",
        "post_url": f"https://x.com/{AUTHOR}/status/1811111111111111111",
    }
    assert client.post("/api/edges", json=body).json()["target_resolved"] is True
    target = client.get("/api/accounts/44196397").json()
    assert target["current_handle"] == "kaynak"
    assert [h["handle"] for h in target["handle_history"]] == ["kaynak"]


def test_the_same_interaction_again_names_the_earlier_edge(client):
    def post(**changes):
        body = {
            "source": {"rest_id": AUTHOR_ID, "handle": AUTHOR},
            "target": {"handle": "kaynakhesap"},
            "edge_type": "quote",
            "post_url": f"https://x.com/{AUTHOR}/status/1811111111111111111",
        } | changes
        return client.post("/api/edges", json=body).json()

    first = post()
    assert first["earlier_edge_id"] is None
    again = post(target={"handle": "KaynakHesap", "rest_id": "44196397"})
    assert again["earlier_edge_id"] == first["edge_id"] and again["edge_id"] != first["edge_id"]
    # The account is known by id now: its new name is still the same target.
    renamed = post(target={"handle": "yeniad", "rest_id": "44196397"}, confirm_identity=True)
    assert renamed["earlier_edge_id"] == again["edge_id"]
    assert post(edge_type="reply")["earlier_edge_id"] is None
    assert post(target={"handle": "baskahesap"})["earlier_edge_id"] is None
    assert post(post_url=f"https://x.com/{AUTHOR}/status/1811111111111111112")["earlier_edge_id"] is None


def test_a_capture_names_the_edge_recorded_before(client):
    quote = {"edge_type": "quote", "target_handle": "kaynakhesap"}
    first = capture(client, meta(edge=quote)).json()
    assert first["edge_id"] is not None and first["earlier_edge_id"] is None
    assert capture(client, meta(edge=quote)).json()["earlier_edge_id"] == first["edge_id"]
    assert capture(client).json()["earlier_edge_id"] is None


def test_a_port_in_use_is_noticed():
    with socket.socket() as taken:
        taken.bind(("127.0.0.1", 0))
        taken.listen()
        port = taken.getsockname()[1]
        assert port_is_free(port) is False
    assert port_is_free(port) is True


def test_bulk_archive_creates_pending_rows_and_jobs(client):
    capture(client)  # makes the account known
    response = client.post(
        "/api/cli/bulk-archive", json={"account": {"handle": AUTHOR.lower()}, "urls": _urls(10)}
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert len(body["created"]) == 10 and body["skipped"] == []
    assert [c["seq"] for c in body["created"]] == list(range(2, 12))
    with client.app.state.sessions() as session:
        rows = session.scalars(select(Evidence).where(Evidence.status == "pending_completion")).all()
        assert len(rows) == 10
        assert {r.phase for r in rows} == {"VK1"} and {r.capture_source for r in rows} == {"cli"}
        assert all(r.taxonomy_version is None and r.screenshot_path is None for r in rows)
        ids = [r.id for r in rows]
        jobs = session.scalar(
            select(func.count()).select_from(ArchiveJob).where(ArchiveJob.evidence_id.in_(ids))
        )
        assert jobs == 20


def test_bulk_archive_skips_with_reasons(client):
    capture(client)
    urls = [
        *_urls(1),
        _urls(1)[0],  # duplicate
        "https://x.com/BaskaHesap/status/1820000000000000077",  # other account
        "https://example.com/not-x",
        f"https://x.com/{AUTHOR}/status/1811111111111111111",  # already captured
    ]
    body = client.post("/api/cli/bulk-archive", json={"account": {"handle": AUTHOR}, "urls": urls}).json()
    assert len(body["created"]) == 1
    reasons = [s["reason"] for s in body["skipped"]]
    assert reasons[0] == "bu listede tekrar ediyor"
    assert reasons[1].startswith("hesap uyuşmuyor")
    assert "bağlantısı değil" in reasons[2]
    assert reasons[3].startswith("zaten kanıt") and "complete" in reasons[3]


def test_bulk_archive_unknown_handle_needs_rest_id(client):
    response = client.post(
        "/api/cli/bulk-archive", json={"account": {"handle": "hicgorulmedi"}, "urls": _urls(1, "hicgorulmedi")}
    )
    assert response.status_code == 422
    with_id = client.post(
        "/api/cli/bulk-archive",
        json={"account": {"handle": "hicgorulmedi", "rest_id": "777"}, "urls": _urls(1, "hicgorulmedi")},
    )
    assert with_id.status_code == 201
    assert client.get("/api/accounts/777").json()["handle_history"][0]["handle"] == "hicgorulmedi"


def test_bulk_archive_rest_id_handle_conflict(client):
    capture(client)
    response = client.post(
        "/api/cli/bulk-archive",
        json={"account": {"handle": "baskaad", "rest_id": AUTHOR_ID}, "urls": _urls(1, "baskaad")},
    )
    assert response.status_code == 409


def test_completion_merge_preserves_identity(client, settings):
    capture(client, meta(post_id="1811111111111111100"))
    created = client.post(
        "/api/cli/bulk-archive", json={"account": {"handle": AUTHOR}, "urls": _urls(2)}
    ).json()["created"]
    target = created[0]
    post_id = target["post_url"].rsplit("/", 1)[1]
    with client.app.state.sessions() as session:
        before_jobs = sorted(
            session.scalars(select(ArchiveJob.id).where(ArchiveJob.evidence_id == target["evidence_id"]))
        )

    pending = client.get("/api/pending", params={"post_id": post_id}).json()
    assert [p["evidence_id"] for p in pending] == [target["evidence_id"]]

    result = capture(client, meta(post_id=post_id)).json()
    assert result["merged"] is True
    assert (result["evidence_id"], result["seq"]) == (target["evidence_id"], target["seq"])
    with client.app.state.sessions() as session:
        ev = session.get(Evidence, target["evidence_id"])
        assert ev.status == "complete" and ev.capture_source == "cli" and ev.phase == "VK1"
        assert ev.taxonomy_version == "1.1" and ev.screenshot_sha256
        after_jobs = sorted(
            session.scalars(select(ArchiveJob.id).where(ArchiveJob.evidence_id == ev.id))
        )
        assert after_jobs == before_jobs  # no new jobs on merge
    sidecar = settings.data_dir / ev.sidecar_path
    assert json.loads(sidecar.read_text(encoding="utf-8"))["capture_source"] == "cli"
    assert client.get("/api/pending", params={"post_id": post_id}).json() == []


def test_merge_refuses_a_different_author(client):
    client.post(
        "/api/cli/bulk-archive",
        json={"account": {"handle": AUTHOR, "rest_id": AUTHOR_ID}, "urls": _urls(1)},
    )
    post_id = _urls(1)[0].rsplit("/", 1)[1]
    response = capture(client, meta(post_id=post_id, rest_id="999"))
    assert response.status_code == 409


def test_archive_only_only_from_pending(client):
    client.post(
        "/api/cli/bulk-archive",
        json={"account": {"handle": AUTHOR, "rest_id": AUTHOR_ID}, "urls": _urls(1)},
    )
    pending_id = client.get("/api/pending").json()[0]["evidence_id"]
    degraded = client.post(f"/api/evidence/{pending_id}/archive-only", json={"note": "silinmiş"})
    assert degraded.status_code == 200 and degraded.json()["status"] == "archive_only"
    again = client.post(f"/api/evidence/{pending_id}/archive-only")
    assert again.status_code == 409
    complete_id = capture(client).json()["evidence_id"]
    assert client.post(f"/api/evidence/{complete_id}/archive-only").status_code == 409
    assert client.post("/api/evidence/9999/archive-only").status_code == 404


def test_bulk_archive_with_nothing_queued_leaves_no_account(client):
    body = client.post(
        "/api/cli/bulk-archive",
        json={"account": {"handle": "yazimhatasi", "rest_id": "777"}, "urls": _urls(1, "baskahesap")},
    ).json()
    assert body["created"] == [] and len(body["skipped"]) == 1
    assert client.get("/api/accounts").json() == []


def test_bulk_archive_known_handle_under_a_new_id_needs_confirmation(client):
    capture(client)
    body = {"account": {"handle": AUTHOR, "rest_id": "777"}, "urls": _urls(1)}
    refused = client.post("/api/cli/bulk-archive", json=body)
    assert refused.status_code == 409 and refused.json()["detail"]["code"] == "identity_conflict"
    assert client.post("/api/cli/bulk-archive", json={**body, "confirm_identity": True}).status_code == 201


def test_bulk_archive_by_an_old_handle_is_not_a_rename(client):
    capture(client)
    capture(client, meta(handle="YeniAd", post_id="1811111111111111199"))
    body = {"account": {"handle": AUTHOR, "rest_id": AUTHOR_ID}, "urls": _urls(1)}
    assert client.post("/api/cli/bulk-archive", json=body).status_code == 201
    account = client.get(f"/api/accounts/{AUTHOR_ID}").json()
    assert account["current_handle"] == "YeniAd" and len(account["handle_history"]) == 2


def test_edge_retry_is_not_a_second_edge(client):
    body = {
        "source": {"rest_id": AUTHOR_ID, "handle": AUTHOR},
        "target": {"handle": "kaynakhesap"},
        "edge_type": "reply",
        "post_url": f"https://x.com/{AUTHOR}/status/1811111111111111111",
        "request_id": "0f8fad5b-d9cb-469f-a165-70867728950e",
    }
    first, again = (client.post("/api/edges", json=body).json() for _ in range(2))
    assert first == again
    with client.app.state.sessions() as session:
        assert session.scalar(select(func.count()).select_from(Edge)) == 1
