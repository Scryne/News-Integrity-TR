"""CLI retrospective flow: bulk-archive, the pending worklist, archive-only degrade.

ARCHITECTURE §3.3. The CLI assembles nothing itself — the user hands it URLs
they already looked at; this service only validates them and reserves an
evidence slot (seq) per post so archive jobs can start immediately. The browser
capture later upgrades the row in place (``captures.create_capture`` merge).
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings
from app.db import begin_write
from app.errors import ApiError, conflict, not_found, unprocessable
from app.models import Account, Evidence
from app.schemas.api import BulkArchiveIn
from app.services import accounts, archive_queue
from app.services.captures import next_seq, transition_evidence
from app.services.x_urls import parse_status_url
from app.timeutil import now_iso


def resolve_account(
    session: Session, handle: str, rest_id: str | None, now: str, confirmed: bool = False
) -> Account:
    """The CLI never invents a rest_id (ARCHITECTURE §3.3 step 2)."""
    if rest_id is not None:
        accounts.check_typed_identity(session, rest_id, handle, "cli", confirmed)
        account = session.get(Account, rest_id)
        if account is not None and handle.lower() in accounts.known_handles(session, account):
            return account  # typed, not observed: an old name is not a new rename
        return accounts.observe(session, rest_id, handle, now)
    matches = accounts.find_by_handle(session, handle)
    if not matches:
        raise unprocessable(
            f"@{handle} tanınan bir hesap değil; önce tarayıcıda bir gönderisini yakalayın "
            "ya da --rest-id verin"
        )
    if len(matches) > 1:
        ids = ", ".join(a.account_id for a in matches)
        raise conflict(f"@{handle} adını birden çok hesap kullanmış ({ids}); --rest-id verin")
    return matches[0]


def bulk_archive(session: Session, settings: Settings, body: BulkArchiveIn) -> dict:
    try:
        begin_write(session)
        now = now_iso()
        account = resolve_account(
            session, body.account.handle, body.account.rest_id, now, body.confirm_identity
        )
        handles = accounts.known_handles(session, account)
        created: list[dict] = []
        skipped: list[dict] = []
        seen: set[str] = set()
        for raw in body.urls:
            url = raw.strip()
            if not url:
                continue
            parsed = parse_status_url(url)
            if parsed is None:
                skipped.append({"url": url, "reason": "x.com/twitter.com /status/ bağlantısı değil"})
                continue
            if parsed.handle.lower() not in handles:
                skipped.append(
                    {
                        "url": url,
                        "reason": f"hesap uyuşmuyor: @{parsed.handle}, "
                        f"@{account.current_handle} (ya da önceki bir kullanıcı adı) değil",
                    }
                )
                continue
            if parsed.post_id in seen:
                skipped.append({"url": url, "reason": "bu listede tekrar ediyor"})
                continue
            seen.add(parsed.post_id)
            existing = session.scalars(
                select(Evidence).where(
                    Evidence.post_id == parsed.post_id, Evidence.account_id == account.account_id
                )
            ).first()
            if existing is not None:
                reason = (
                    "zaten tamamlanmayı bekliyor"
                    if existing.status == "pending_completion"
                    else f"zaten kanıt {existing.id} olarak kayıtlı (durum: {existing.status})"
                )
                skipped.append({"url": url, "reason": reason, "evidence_id": existing.id})
                continue
            evidence = Evidence(
                account_id=account.account_id,
                seq=next_seq(session, account.account_id),
                phase=settings.phase,
                post_url=parsed.canonical,
                post_id=parsed.post_id,
                capture_source="cli",
                status="pending_completion",
                created_at=now,
            )
            session.add(evidence)
            session.flush()
            archive_queue.enqueue_for(session, evidence, now)
            created.append(
                {"evidence_id": evidence.id, "seq": evidence.seq, "post_url": evidence.post_url}
            )
        summary = {"account_id": account.account_id, "handle": account.current_handle}
        if created:
            session.commit()
        else:
            # Nothing was queued: a mistyped id must not stay behind as an account.
            session.rollback()
    except BaseException:
        session.rollback()
        raise
    return {
        "account": summary,
        "created": created,
        "skipped": skipped,
    }


def list_pending(session: Session, post_id: str | None) -> list[Evidence]:
    query = (
        select(Evidence)
        .where(Evidence.status == "pending_completion")
        .order_by(Evidence.account_id, Evidence.seq)
    )
    if post_id:
        query = query.where(Evidence.post_id == post_id)
    return list(session.scalars(query))


def archive_only(session: Session, evidence_id: int, note: str | None) -> Evidence:
    begin_write(session)
    evidence = session.get(Evidence, evidence_id)
    if evidence is None:
        raise not_found(f"kanıt {evidence_id}")
    try:
        transition_evidence(evidence, "archive_only")
    except ApiError:
        raise conflict(
            f"yalnız tamamlanmayı bekleyen kayıt düşürülebilir (kanıt {evidence_id}: {evidence.status})"
        ) from None
    if note:
        evidence.note = note
    session.commit()
    return evidence
