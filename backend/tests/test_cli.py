"""Phase 4: the CLI drives the real API (TestClient stands in for the network)."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import httpx
import pytest
from sqlalchemy import text as sql
from typer.testing import CliRunner

from app import cli

from .conftest import AUTHOR, AUTHOR_ID, capture

BACKEND = Path(__file__).resolve().parents[1]


class _Borrowed:
    """Lend the running TestClient without re-entering its lifespan."""

    def __init__(self, client) -> None:
        self.client = client

    def __enter__(self):
        return self.client

    def __exit__(self, *exc) -> None:
        return None


@pytest.fixture
def run(client, monkeypatch):
    monkeypatch.setattr(cli, "make_client", lambda: _Borrowed(client))
    monkeypatch.setattr(cli.webbrowser, "open", lambda url: True)
    runner = CliRunner()

    def invoke(*args: str, input: str | None = None):
        return runner.invoke(cli.app, list(args), input=input)

    return invoke


def test_bulk_archive_then_pending_list(run, client, tmp_path):
    capture(client)
    urls = tmp_path / "urls.txt"
    urls.write_text(
        "# yorum satırı\n"
        + "\n".join(f"https://x.com/{AUTHOR}/status/18300000000000000{i:02d}" for i in range(3))
        + "\nhttps://x.com/baska/status/1\n",
        encoding="utf-8",
    )
    declined = run("bulk-archive", "--handle", AUTHOR, "--urls-file", str(urls), input="n\n")
    assert declined.exit_code == 0 and client.get("/api/pending").json() == []

    result = run("bulk-archive", "--handle", f"@{AUTHOR}", "--urls-file", str(urls), "--yes")
    assert result.exit_code == 0, result.output
    assert "3 gönderi sıraya alındı" in result.output and "1 bağlantı atlandı" in result.output
    listed = run("pending", "list")
    assert listed.output.count("https://x.com/") == 3


def test_archive_manual_loop_rejects_then_accepts(run, client):
    capture(client)
    worker = client.app.state.worker
    while worker.tick():
        pass
    jobs = client.get("/api/archive/jobs", params={"status": "manual_pending"}).json()
    assert len(jobs) == 2  # x.com: both services manual-first

    pending = run("archive", "pending")
    assert "ADR-025" in pending.output

    paste = (
        "https://example.com/nope\n"
        "https://web.archive.org/web/20261031120000/https://x.com/a/status/1\n"  # another post
        f"https://web.archive.org/web/20261031120000/{jobs[0]['target_url']}\n\n"
    )
    result = run("archive", "manual", "--no-browser", input=paste)
    assert result.exit_code == 0, result.output
    assert "Kabul edilmedi" in result.output and "1 iş tamamlandı" in result.output
    statuses = sorted(j["status"] for j in client.get("/api/archive/jobs").json())
    assert statuses == ["manual_done", "manual_pending"]


def test_export_manifest_verify_exit_codes(run, client, settings, tmp_path):
    capture(client)
    ok = run("export", "manifest", "--verify", "-o", str(tmp_path / "m.json"))
    assert ok.exit_code == 0 and json.loads((tmp_path / "m.json").read_text(encoding="utf-8"))["all_ok"]
    victim = settings.data_dir / "evidence" / f"VK1-{AUTHOR_ID}" / f"{AUTHOR_ID}-0001.png"
    victim.write_bytes(victim.read_bytes() + b"\x00")
    bad = run("export", "manifest", "--verify")
    assert bad.exit_code == 1 and "DEĞİŞMİŞ" in bad.output


def test_errors_are_readable(run):
    result = run("pending", "archive-only", "999", "--yes")
    assert result.exit_code == 1 and "Hata (404)" in result.output


def test_urls_file_with_bom_and_wrong_encoding(run, client, tmp_path):
    capture(client)
    urls = tmp_path / "urls.txt"
    urls.write_text(f"https://x.com/{AUTHOR}/status/1830000000000000001\n", encoding="utf-8-sig")
    result = run("bulk-archive", "--handle", AUTHOR, "--urls-file", str(urls), "--yes")
    assert result.exit_code == 0 and "1 gönderi sıraya alındı" in result.output
    urls.write_bytes("# ğüş\n".encode("cp1254"))
    result = run("bulk-archive", "--handle", AUTHOR, "--urls-file", str(urls), "--yes")
    assert result.exit_code == 1 and "UTF-8 değil" in result.output


def test_long_lists_are_sent_in_batches(run, client, tmp_path):
    capture(client)
    urls = tmp_path / "urls.txt"
    urls.write_text("\n".join(f"https://x.com/{AUTHOR}/status/{10**15 + i}" for i in range(501)), encoding="utf-8")
    result = run("bulk-archive", "--handle", AUTHOR, "--urls-file", str(urls), "--yes")
    assert "501 gönderi sıraya alındı" in result.output
    assert len(client.get("/api/pending").json()) == 501


def test_identity_conflict_names_the_option(run, client, tmp_path):
    capture(client)
    urls = tmp_path / "urls.txt"
    urls.write_text(f"https://x.com/{AUTHOR}/status/1830000000000000001", encoding="utf-8")
    args = ("bulk-archive", "--handle", AUTHOR, "--rest-id", "777", "--urls-file", str(urls), "--yes")
    refused = run(*args)
    assert refused.exit_code == 1 and "--confirm-identity" in refused.output and "{" not in refused.output
    assert run(*args, "--confirm-identity").exit_code == 0


def test_manual_loop_asks_once_per_post(run, client):
    capture(client)
    capture(client)
    while client.app.state.worker.tick():
        pass
    result = run("archive", "manual", "--no-browser", input="\nhttps://archive.md/AbCd1\n\n")
    assert result.exit_code == 0, result.output
    assert "1 başka yakalaması da tamamlandı" in result.output and "2 iş tamamlandı" in result.output
    assert result.output.count("archive.today ·") == 1


@pytest.mark.parametrize(
    ("error", "text"),
    [
        (httpx.ConnectError("x"), "ulaşılamadı"),
        (httpx.ReadTimeout("x"), "zamanında"),
        (httpx.RemoteProtocolError("x"), "koptu"),
    ],
)
def test_backend_trouble_mid_loop_is_one_line(run, client, monkeypatch, error, text):
    capture(client)
    while client.app.state.worker.tick():
        pass
    real = client.request

    def request(method, path, **kwargs):
        if method == "POST":
            raise error
        return real(method, path, **kwargs)

    monkeypatch.setattr(client, "request", request)
    result = run("archive", "manual", "--no-browser", input="https://archive.md/AbCd1\n")
    assert result.exit_code == 2 and text in result.output and "Traceback" not in result.output


def test_unwritable_output_is_one_line(run, client, tmp_path):
    result = run("export", "edges", "-o", str(tmp_path / "yok" / "e.csv"))
    assert result.exit_code == 1 and "Yazılamadı" in result.output


def test_edited_record_is_named(run, client):
    capture(client)
    with client.app.state.sessions() as session:
        session.execute(sql("UPDATE evidence SET note='sonradan'"))
        session.commit()
    result = run("export", "manifest", "--verify")
    assert result.exit_code == 1 and "yan dosyadan farklı: note" in result.output


def test_redirected_output_survives_the_ansi_code_page(tmp_path):
    code = "from app.cli import _setup; import typer; _setup(); typer.echo('→ 😀 ğ')"
    env = {**os.environ, "PYTHONIOENCODING": "cp1254", "PYTHONUTF8": "0"}
    done = subprocess.run(
        [sys.executable, "-c", code], capture_output=True, env=env, cwd=BACKEND, timeout=60, check=False
    )
    assert done.returncode == 0, done.stderr
    assert done.stdout.decode("utf-8").strip() == "→ 😀 ğ"
