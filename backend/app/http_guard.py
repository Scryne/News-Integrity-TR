"""Who may talk to the local API (ADR-030).

The loopback bind keeps other machines out, not other web pages: every site open
in the browser can send requests to 127.0.0.1. CORS only decides whether such a
page may *read* the answer. A multipart or body-less POST needs no preflight, so
without this guard any site could plant a capture or degrade a pending row.

Checked before the body is read:

* ``Host`` must be a loopback name — a rebinding domain reaches us as itself;
* ``Origin``, when sent, must be the extension (same rule as CORS) or this API's
  own page (``/docs``). Browsers always send it on a cross-origin POST; the CLI
  and curl send none;
* a write without ``Origin`` that the browser marks as cross-site is refused;
* a request body must declare its length and stay under the upload limit.
"""

from __future__ import annotations

from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

from app.config import Settings

LOOPBACK_HOSTS = frozenset({"127.0.0.1", "localhost"})
READ_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})


class LocalGuard:
    def __init__(self, app: ASGIApp, settings: Settings) -> None:
        self._app = app
        self._settings = settings

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self._app(scope, receive, send)
            return
        refusal = self._refusal(scope["method"], Headers(scope=scope))
        if refusal is None:
            await self._app(scope, receive, send)
            return
        status, detail = refusal
        # The body was not read: close, so its bytes are not taken as a request.
        response = JSONResponse({"detail": detail}, status, headers={"Connection": "close"})
        await response(scope, receive, send)

    def _refusal(self, method: str, headers: Headers) -> tuple[int, str] | None:
        host = headers.get("host", "").lower()
        if host.rsplit(":", 1)[0] not in LOOPBACK_HOSTS:
            return 403, "Bu adres üzerinden erişilemez; yalnız 127.0.0.1."
        origin = headers.get("origin")
        if origin is not None:
            if origin != f"http://{host}" and not self._settings.allows_origin(origin):
                return 403, (
                    "Bu kaynaktan gelen istek kabul edilmiyor. Eklentiyi yeniden yüklediyseniz "
                    "yeni kimliğini backend/.env içindeki NIT_EXTENSION_ID'ye yazıp backend'i "
                    "yeniden başlatın."
                )
        elif method not in READ_METHODS and headers.get("sec-fetch-site") in ("cross-site", "same-site"):
            return 403, "Başka bir siteden gelen yazma isteği kabul edilmiyor."
        if "transfer-encoding" in headers:
            return 411, "İstek gövdesinin boyutu bildirilmeli."
        length = headers.get("content-length", "0")
        if not length.isdigit() or int(length) > self._settings.max_body_bytes:
            return 413, f"İstek çok büyük (en fazla {self._settings.max_body_bytes // (1024 * 1024)} MB)."
        return None
