"""Other web pages must not reach the local API (ADR-030), and bad config is said out loud."""

from __future__ import annotations

import json

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import func, select

from app.config import Settings
from app.main import create_app
from app.models import Evidence

from .conftest import AUTHOR, AUTHOR_ID, local_client, make_png, meta

EXTENSION = "abcdefghijklmnopabcdefghijklmnop"


def _post(client, **headers):
    return client.post(
        "/api/captures",
        data={"meta": json.dumps(meta())},
        files={"viewport": ("v.png", make_png(), "image/png")},
        headers=headers,
    )


@pytest.mark.parametrize("origin", ["https://evil.example", "null", "https://x.com", "http://127.0.0.1:3000"])
def test_a_web_page_cannot_plant_evidence(client, origin):
    assert _post(client, origin=origin).status_code == 403
    with client.app.state.sessions() as session:
        assert session.scalar(select(func.count()).select_from(Evidence)) == 0


def test_a_web_page_cannot_degrade_a_pending_row(client):
    client.post(
        "/api/cli/bulk-archive",
        json={"account": {"handle": AUTHOR, "rest_id": AUTHOR_ID}, "urls": [f"https://x.com/{AUTHOR}/status/5"]},
    )
    for headers in ({"origin": "https://evil.example"}, {"sec-fetch-site": "cross-site"}):
        assert client.post("/api/evidence/1/archive-only", headers=headers).status_code == 403
    assert client.get("/api/pending").json()[0]["status"] == "pending_completion"


def test_rebinding_host_is_refused(settings):
    with TestClient(create_app(settings), base_url="http://evil.example:8765") as client:
        assert client.get("/api/accounts").status_code == 403
        assert client.get("/api/accounts", headers={"host": "localhost:8765"}).status_code == 200


def test_extension_origin(settings):
    pinned = settings.model_copy(update={"extension_id": EXTENSION})
    with local_client(pinned) as client:
        assert _post(client, origin=f"chrome-extension://{EXTENSION}").status_code == 201
        other = _post(client, origin="chrome-extension://" + "p" * 32)
        assert other.status_code == 403 and "NIT_EXTENSION_ID" in other.json()["detail"]
    with local_client(settings) as client:
        assert _post(client, origin="chrome-extension://" + "p" * 32).status_code == 201


def test_body_size_is_checked_before_reading(client):
    huge = {"content-length": str(200 * 1024 * 1024)}
    assert client.post("/api/edges", content=b"{}", headers=huge).status_code == 413
    assert client.post("/api/edges", content=iter([b"{}"])).status_code == 411


def test_single_image_limit(settings):
    small = settings.model_copy(update={"max_image_bytes": 60})
    with local_client(small) as client:
        response = _post(client)
        assert response.status_code == 413 and "ekran görüntüsü" in response.json()["detail"]


def test_extension_id_setting_is_validated():
    def build(value):
        return Settings(_env_file=None, extension_id=value).extension_id

    assert build(f" chrome-extension://{EXTENSION}/ ") == EXTENSION
    assert build("") is None
    with pytest.raises(ValidationError, match="NIT_EXTENSION_ID"):
        build("my-extension")


def test_validation_errors_are_turkish_and_keep_their_shape(client):
    detail = client.post("/api/edges", json={"source": {"rest_id": 5}, "phase": "VK2"}).json()["detail"]
    messages = {".".join(map(str, d["loc"])): d["msg"] for d in detail}
    assert messages["body.source.rest_id"] == "metin olmalı"
    assert messages["body.target"] == "zorunlu alan eksik"
    assert messages["body.phase"] == "bu alan gönderilemez"
    assert not any("input" in d for d in detail)


def test_unexpected_error_has_no_exception_text(settings, monkeypatch):
    from app.services import exports

    def boom(*args):
        raise RuntimeError("C:/Users/secret")

    monkeypatch.setattr(exports, "edges_csv", boom)
    app = create_app(settings)
    with TestClient(app, base_url="http://127.0.0.1", raise_server_exceptions=False) as client:
        response = client.get("/api/exports/edges.csv")
    assert response.status_code == 500 and "secret" not in response.text and "günlüğünde" in response.json()["detail"]
