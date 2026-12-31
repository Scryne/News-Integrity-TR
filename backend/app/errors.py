"""Domain errors raised by services and rendered as FastAPI's ``{"detail": ...}``.

Services never import FastAPI; they raise :class:`ApiError` with the status code
the contract assigns (ARCHITECTURE §6: standard ``{"detail": ...}`` shape with
appropriate 4xx/5xx codes). ``main.create_app`` registers the handlers.

Detail texts are Turkish: the panel and the CLI show them to the researcher as
they are. ``detail`` is a string, a list of field errors, or — when the client
must react to the kind of refusal — ``{"code": ..., "message": ...}``.
"""

from __future__ import annotations

import errno
from collections.abc import Sequence
from typing import Any

IDENTITY_CONFLICT = "identity_conflict"
DISK_FULL = "Diskte yer kalmadı; hiçbir şey kaydedilmedi. Yer açıp yeniden deneyin."


class ApiError(Exception):
    def __init__(self, status_code: int, detail: Any) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def not_found(what: str) -> ApiError:
    return ApiError(404, f"{what} bulunamadı")


def unprocessable(detail: Any) -> ApiError:
    return ApiError(422, detail)


def conflict(detail: Any) -> ApiError:
    return ApiError(409, detail)


def is_disk_full(exc: OSError) -> bool:
    # winerror 112 = ERROR_DISK_FULL, 39 = ERROR_HANDLE_DISK_FULL
    return exc.errno in (errno.ENOSPC, errno.EDQUOT) or getattr(exc, "winerror", None) in (39, 112)


def storage_error(exc: OSError) -> ApiError:
    """A failed evidence write, in words that say what to do. No raw paths."""
    if is_disk_full(exc):
        return ApiError(507, DISK_FULL)
    return ApiError(
        500,
        "Kanıt dosyası diske yazılamadı; hiçbir şey kaydedilmedi. Veri klasörünün yazılabilir "
        "olduğunu denetleyip yeniden deneyin (ayrıntı backend günlüğünde).",
    )


_MESSAGES = {
    "missing": "zorunlu alan eksik",
    "extra_forbidden": "bu alan gönderilemez",
    "string_type": "metin olmalı",
    "string_pattern_mismatch": "biçimi geçersiz",
    "string_too_long": "çok uzun (en fazla {max_length} karakter)",
    "string_too_short": "çok kısa (en az {min_length} karakter)",
    "too_long": "çok fazla öğe (en fazla {max_length})",
    "too_short": "en az {min_length} öğe gerekli",
    "int_parsing": "tam sayı olmalı",
    "int_type": "tam sayı olmalı",
    "greater_than_equal": "en az {ge} olmalı",
    "less_than_equal": "en fazla {le} olmalı",
    "literal_error": "geçerli değerler: {expected}",
    "bool_parsing": "true ya da false olmalı",
    "json_invalid": "JSON okunamadı",
}


def validation_details(errors: Sequence[Any]) -> list[dict]:
    """Pydantic errors → ``[{loc, msg, type}]`` in Turkish, without the raw input."""
    out = []
    for error in errors:
        kind = error.get("type", "")
        context = error.get("ctx") or {}
        template = _MESSAGES.get(kind)
        try:
            message = template.format(**context) if template else str(error.get("msg", ""))
        except (KeyError, IndexError):
            message = str(error.get("msg", ""))
        message = message.removeprefix("Value error, ")
        out.append({"loc": list(error.get("loc", ())), "msg": message, "type": kind})
    return out


def describe(detail: Any) -> str:
    """One readable line for a terminal."""
    if isinstance(detail, dict) and "message" in detail:
        return str(detail["message"])
    if isinstance(detail, list):
        parts = []
        for item in detail:
            if isinstance(item, dict):
                where = ".".join(str(p) for p in item.get("loc", []) if p != "body")
                parts.append(f"{where}: {item.get('msg', '')}" if where else str(item.get("msg", "")))
            else:
                parts.append(str(item))
        return "; ".join(parts)
    return str(detail)
