"""FastAPI application entry point.

``create_app(settings)`` builds everything the process needs and keeps it on
``app.state`` — engine, session factory, seeded vocabulary, archive worker — so
tests can run the real app against a temporary data dir.

Startup order (lifespan): the data dir is locked to this process (ADR-031) →
schema to Alembic head → idempotent taxonomy seeding
(ADR-016/017/018; a broken codebook aborts startup) → files of a capture that
was cut off are set aside → archive worker thread
(ADR-008; never awaited by a request).
"""

from __future__ import annotations

import logging
import os
import socket
import sys
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import ValidationError
from sqlalchemy.exc import OperationalError

from app import __version__
from app.config import BIND_HOST, Settings, get_settings
from app.db import build_engine, make_session_factory
from app.errors import DISK_FULL, ApiError, validation_details
from app.http_guard import LocalGuard
from app.instance_lock import DataDirBusy, InstanceLock
from app.migrate import MigrationError, upgrade_to_head
from app.routers.api import Receipts, router
from app.services.archive_worker import ArchiveWorker
from app.services.evidence_store import recover_unfinished
from app.services.taxonomy import vocabulary_from
from app.services.taxonomy_seed import TaxonomySeedError, load_taxonomy, seed_taxonomy

logger = logging.getLogger("news_integrity")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        logger.info(
            "News Integrity TR backend starting (phase=%s, data_dir=%s)",
            settings.phase,
            settings.data_dir,
        )
        lock = InstanceLock(settings.data_dir)
        lock.acquire()
        engine = build_engine(settings)
        try:
            upgrade_to_head(engine)
            sessions = make_session_factory(engine)
            try:
                with sessions.begin() as session:
                    seed_taxonomy(session)
                vocabulary = vocabulary_from(load_taxonomy())
            except TaxonomySeedError:
                logger.exception(
                    "taxonomy seeding failed — refusing to start with an incomplete "
                    "coding vocabulary; fix taxonomy.json and restart"
                )
                raise
            with sessions() as session:
                recover_unfinished(session, settings.data_dir)
            app.state.settings = settings
            app.state.engine = engine
            app.state.sessions = sessions
            app.state.vocabulary = vocabulary
            app.state.receipts = Receipts()
            worker = ArchiveWorker(sessions, settings)
            app.state.worker = worker
            if settings.archive_worker:
                worker.start()
            try:
                yield
            finally:
                worker.stop()
        finally:
            engine.dispose()
            lock.release()
            logger.info("News Integrity TR backend stopped")

    app = FastAPI(
        title="News Integrity TR — Evidence Capture Toolkit",
        version=__version__,
        lifespan=lifespan,
    )

    # CORS: pinned to the installed extension origin, or the wildcard
    # chrome-extension:// regex + a warning while NIT_EXTENSION_ID is unset
    # (ADR-021). Localhost binding remains the primary security boundary
    # (ADR-014).
    app.add_middleware(
        CORSMiddleware,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["*"],
        **settings.cors_middleware_kwargs(),
    )
    # Added last = outermost: a refused request reaches nothing else (ADR-030).
    app.add_middleware(LocalGuard, settings=settings)
    if not settings.extension_pinned:
        logger.warning(
            "NIT_EXTENSION_ID is not set: CORS is using the wildcard "
            "'chrome-extension://*' origin. After loading the unpacked "
            "extension, copy its id from chrome://extensions into backend/.env "
            "to lock CORS to that one extension (README setup step, ADR-021)."
        )

    @app.exception_handler(ApiError)
    async def _api_error(request: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})

    @app.exception_handler(RequestValidationError)
    async def _invalid(request: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": validation_details(exc.errors())})

    @app.exception_handler(OperationalError)
    async def _database(request: Request, exc: OperationalError) -> JSONResponse:
        logger.error("database error on %s %s", request.method, request.url.path, exc_info=exc)
        reason = str(exc.orig).lower()
        if "full" in reason:
            return JSONResponse(status_code=507, content={"detail": DISK_FULL})
        if "locked" in reason or "busy" in reason:
            return JSONResponse(
                status_code=503,
                content={"detail": "Veritabanı şu an başka bir işlemde; hiçbir şey kaydedilmedi. Yeniden deneyin."},
            )
        return JSONResponse(
            status_code=500,
            content={"detail": "Veritabanı hatası; hiçbir şey kaydedilmedi (ayrıntı backend günlüğünde)."},
        )

    @app.exception_handler(Exception)
    async def _unexpected(request: Request, exc: Exception) -> JSONResponse:
        # Starlette logs the traceback; the client gets no exception text.
        return JSONResponse(
            status_code=500,
            content={"detail": "Backend beklenmeyen bir hata verdi (ayrıntı backend günlüğünde)."},
        )

    app.include_router(router)
    return app


def port_is_free(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        if os.name != "nt":  # there a just-closed port would look taken
            probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            probe.bind((BIND_HOST, port))
        except OSError:
            return False
    return True


def main() -> None:
    import uvicorn

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    try:
        settings = get_settings()
    except ValidationError as exc:
        for error in validation_details(exc.errors()):
            name = ".".join(str(part) for part in error["loc"])
            print(f"Ayar hatası (backend/.env): {name}: {error['msg']}", file=sys.stderr)
        raise SystemExit(2) from None
    # Before uvicorn, so the usual mistake (it is already running) is one line.
    probe = InstanceLock(settings.data_dir)
    try:
        probe.acquire()
        probe.release()
        if not port_is_free(settings.port):
            print(
                f"{settings.port} numaralı port başka bir programda. O programı kapatın ya da "
                "backend/.env içinde NIT_PORT'u değiştirip eklentiyi aynı portla yeniden derleyin "
                f"(NIT_BACKEND=http://{BIND_HOST}:<port> npm run build).",
                file=sys.stderr,
            )
            raise SystemExit(1)
        # ADR-014: loopback only; host is not configurable.
        uvicorn.run(create_app(settings), host=BIND_HOST, port=settings.port)
    except (DataDirBusy, MigrationError) as exc:
        print(exc, file=sys.stderr)
        raise SystemExit(1) from None


if __name__ == "__main__":
    main()
