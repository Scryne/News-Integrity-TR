"""Archive job queue: enqueue, guarded status transitions, user actions.

The state machine is ARCHITECTURE §3.4. Every status change goes through
:func:`transition`, which rejects anything not in :data:`LEGAL` — no bare
assignments (``evidence-integrity`` rule 5). Rows are never deleted.

One transition is added beyond the diagram: ``in_progress → pending`` on
startup recovery. A job left ``in_progress`` by a killed process has no result;
putting it back in the queue is what "killing/restarting the backend loses no
jobs" (PLAN Phase 3) requires.
"""

from __future__ import annotations

import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import begin_write
from app.errors import ApiError, conflict, not_found, unprocessable
from app.models import ArchiveJob, Evidence
from app.services.x_urls import parse_status_url

SERVICES = ("wayback", "archive_today")
STATUSES = ("pending", "in_progress", "done", "failed", "manual_pending", "manual_done")

LEGAL: frozenset[tuple[str, str]] = frozenset(
    {
        ("pending", "in_progress"),
        ("in_progress", "done"),
        ("in_progress", "pending"),  # transient failure → backoff; startup recovery
        ("in_progress", "manual_pending"),
        ("in_progress", "failed"),
        ("manual_pending", "manual_done"),
        ("failed", "manual_done"),
        ("failed", "pending"),  # retry endpoint
        ("manual_pending", "pending"),  # retry endpoint (ARCHITECTURE §6)
    }
)

# What a pasted-back archive link must look like, per service (manual-assist).
_ARCHIVE_URL = {
    "wayback": re.compile(r"^https://web\.archive\.org/web/\d{8,14}[a-z_]*/\S+$"),
    "archive_today": re.compile(
        r"^https://archive\.(?:ph|md|is|today|li|vn|fo)/[A-Za-z0-9]{4,}(?:/\S*)?$"
    ),
}

# archive.today pages that look like a short archive link but are not one.
_NOT_AN_ARCHIVE = frozenset({"submit", "newest", "oldest", "search", "timegate", "timemap"})

# Where the manual-assist loop sends the user (ARCHITECTURE §3.4). archive.ph is
# TR-blocked at the network level; archive.md is the reachable front (S2).
SUBMIT_PAGE = {
    "wayback": "https://web.archive.org/save/{url}",
    "archive_today": "https://archive.md/?url={url}",
}


class IllegalTransition(ApiError):
    def __init__(self, current: str, target: str) -> None:
        super().__init__(409, f"arşiv işi {current} durumundan {target} durumuna geçemez")


def transition(job: ArchiveJob, target: str, now: str) -> None:
    if (job.status, target) not in LEGAL:
        raise IllegalTransition(job.status, target)
    job.status = target
    job.updated_at = now


def enqueue_for(session: Session, evidence: Evidence, now: str) -> list[ArchiveJob]:
    """Both services, in the caller's transaction (ARCHITECTURE §6 step 5)."""
    jobs = [
        ArchiveJob(
            evidence_id=evidence.id,
            service=service,
            target_url=evidence.post_url,
            status="pending",
            attempts=0,
            next_attempt_at=now,
            created_at=now,
            updated_at=now,
        )
        for service in SERVICES
    ]
    session.add_all(jobs)
    return jobs


def list_jobs(session: Session, status: str | None) -> list[ArchiveJob]:
    query = select(ArchiveJob).order_by(ArchiveJob.id)
    if status is not None:
        if status not in STATUSES:
            raise unprocessable(f"bilinmeyen durum {status!r}; geçerli olanlar: {', '.join(STATUSES)}")
        query = query.where(ArchiveJob.status == status)
    return list(session.scalars(query))


def get_job(session: Session, job_id: int) -> ArchiveJob:
    job = session.get(ArchiveJob, job_id)
    if job is None:
        raise not_found(f"arşiv işi {job_id}")
    return job


def retry(session: Session, job_id: int, now: str) -> ArchiveJob:
    begin_write(session)
    job = get_job(session, job_id)
    if job.status not in ("failed", "manual_pending"):
        raise conflict(f"yalnız failed ya da manual_pending iş yeniden denenebilir (iş: {job.status})")
    transition(job, "pending", now)
    job.attempts = 0
    job.next_attempt_at = now
    session.commit()
    return job


def _check_archive_link(job: ArchiveJob, url: str) -> None:
    match = _ARCHIVE_URL[job.service].match(url)
    first = url.split("/")[3].lower() if match and job.service == "archive_today" else ""
    if not match or first in _NOT_AN_ARCHIVE:
        example = (
            f"https://web.archive.org/web/20260719190822/{job.target_url}"
            if job.service == "wayback"
            else "https://archive.md/AbCd1"
        )
        raise unprocessable(f"{job.service} arşiv bağlantısı değil (örnek: {example})")
    # Wayback links, and archive.today's long form, carry the archived address.
    # A link to another post must not end up as this post's archive.
    embedded = re.search(r"https?:/{1,2}\S+$", url[8:])
    if embedded is None:
        if job.service == "wayback":
            raise unprocessable("Wayback bağlantısı arşivlenen adresi içermiyor")
        return
    archived = parse_status_url(re.sub(r"^(https?):/+", r"\1://", embedded[0]))
    wanted = parse_status_url(job.target_url)
    if wanted is not None and (archived is None or archived.post_id != wanted.post_id):
        raise unprocessable(f"Bu bağlantı başka bir sayfanın arşivi; beklenen {job.target_url}")


def complete_manually(session: Session, job_id: int, archive_url: str, now: str) -> ArchiveJob:
    """Paste-back. The same link also completes the other captures of this post
    that wait on the same service (ADR-022: one submission per URL)."""
    begin_write(session)
    job = get_job(session, job_id)
    if job.status not in ("manual_pending", "failed"):
        raise conflict(
            f"bağlantı yalnız manual_pending ya da failed işe yapıştırılır (iş: {job.status})"
        )
    url = archive_url.strip()
    _check_archive_link(job, url)
    waiting = session.scalars(
        select(ArchiveJob).where(
            ArchiveJob.service == job.service,
            ArchiveJob.target_url == job.target_url,
            ArchiveJob.status.in_(("manual_pending", "failed")),
        )
    )
    for each in waiting:
        transition(each, "manual_done", now)
        each.archive_url = url
        each.last_error = None
        each.next_attempt_at = None
    session.commit()
    return job


def submit_page(job: ArchiveJob) -> str:
    return SUBMIT_PAGE[job.service].format(url=job.target_url)


def job_dict(job: ArchiveJob) -> dict:
    return {
        "id": job.id,
        "evidence_id": job.evidence_id,
        "service": job.service,
        "target_url": job.target_url,
        "status": job.status,
        "attempts": job.attempts,
        "next_attempt_at": job.next_attempt_at,
        "archive_url": job.archive_url,
        "last_error": job.last_error,
        "submit_page": submit_page(job),
        "created_at": job.created_at,
        "updated_at": job.updated_at,
    }
