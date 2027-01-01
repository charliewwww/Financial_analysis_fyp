"""One file per ticker for company logos.

The list used to ask a logo host once per row, on every paint. This stores
the bytes locally, including a short-lived note when a ticker has no logo,
so a later page load does not repeat that request.
"""

from __future__ import annotations

import asyncio
import os
import re
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from weakref import WeakKeyDictionary

from app.services.prediction_resolver import _canonicalize_ticker

_HIT_SECONDS = 30 * 24 * 3600
_MISS_SECONDS = 7 * 24 * 3600
_MAX_BYTES = 200_000
_UPSTREAM_LIMIT = 12
_MAX_LOCKS_PER_LOOP = 512

_loop_semaphores: WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Semaphore] = (
    WeakKeyDictionary()
)
_loop_locks: WeakKeyDictionary[asyncio.AbstractEventLoop, dict[str, asyncio.Lock]] = (
    WeakKeyDictionary()
)

_SAFE = re.compile(r"^[A-Z0-9][A-Z0-9.\-]{0,15}$")
_SVG_UNSAFE_RE = re.compile(
    r"(?:<\s*(?:script|foreignobject|iframe|embed|object)"
    r"|\b(?:javascript|vbscript)\s*:"
    r"|\bon[a-z]{2,}\s*=)",
    re.IGNORECASE,
)


def _get_upstream_semaphore() -> asyncio.Semaphore:
    """Return a loop-bound semaphore limiting concurrent upstream logo downloads."""
    loop = asyncio.get_running_loop()
    sem = _loop_semaphores.get(loop)
    if sem is None:
        sem = asyncio.Semaphore(_UPSTREAM_LIMIT)
        _loop_semaphores[loop] = sem
    return sem


def _get_key_lock(key: str) -> asyncio.Lock:
    """Return a loop-bound per-key lock, evicting oldest idle locks past the bound."""
    loop = asyncio.get_running_loop()
    locks = _loop_locks.get(loop)
    if locks is None:
        locks = {}
        _loop_locks[loop] = locks
    existing = locks.get(key)
    if existing is not None:
        return existing
    if len(locks) >= _MAX_LOCKS_PER_LOOP:
        for candidate_key in list(locks):
            if len(locks) < _MAX_LOCKS_PER_LOOP:
                break
            if not locks[candidate_key].locked():
                del locks[candidate_key]
    lock = asyncio.Lock()
    locks[key] = lock
    return lock


def cache_dir() -> Path:
    override = os.environ.get("MARKETPULSE_LOGO_CACHE")
    if override:
        path = Path(override)
    else:
        root = os.environ.get("LOCALAPPDATA") or tempfile.gettempdir()
        path = Path(root) / "MarketPulse" / "logos"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _safe(ticker: str) -> str | None:
    raw = str(ticker or "").strip()
    if not raw or ".." in raw or "/" in raw or "\\" in raw:
        return None
    canonical = _canonicalize_ticker(raw)
    if not canonical or ".." in canonical or not _SAFE.match(canonical):
        return None
    return canonical


def _is_safe_svg(data: bytes) -> bool:
    """Reject SVG payloads containing active script, embedded content, or event handlers."""
    if not data or b"\x00" in data:
        return False
    text = data.decode("utf-8", errors="ignore")
    if "<svg" not in text.lower():
        return False
    return _SVG_UNSAFE_RE.search(text) is None


def _kind(data: bytes, content_type: str) -> str | None:
    if len(data) < 16:
        return None
    head = data[:240].lstrip().lower()
    if head.startswith(b"<!doctype") or head.startswith(b"<html"):
        return None
    if data.startswith(b"\x89PNG"):
        return "image/png"
    if data.startswith(b"\xff\xd8"):
        return "image/jpeg"
    if data.startswith(b"GIF8"):
        return "image/gif"
    if data.startswith(b"RIFF") and b"WEBP" in data[:16]:
        return "image/webp"
    if head.startswith(b"<svg") or (head.startswith(b"<?xml") and b"<svg" in head):
        return "image/svg+xml" if _is_safe_svg(data) else None
    ctype = content_type.split(";")[0].strip().lower()
    if ctype == "image/svg+xml":
        return "image/svg+xml" if _is_safe_svg(data) else None
    if ctype in {"image/png", "image/jpeg", "image/gif", "image/webp"}:
        return ctype
    return None


def _download(url: str) -> tuple[bytes, str] | None:
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "MarketPulse/1.0"},
    )
    try:
        with urllib.request.urlopen(request, timeout=6) as response:
            data = response.read(_MAX_BYTES + 1)
            content_type = response.headers.get("Content-Type", "")
    except (urllib.error.URLError, TimeoutError, OSError):
        return None
    if len(data) > _MAX_BYTES:
        return None
    kind = _kind(data, content_type)
    if kind is None:
        return None
    return data, kind


def _sources(ticker: str) -> list[str]:
    quoted = urllib.parse.quote(ticker)
    return [
        f"https://financialmodelingprep.com/image-stock/{quoted}.png",
        f"https://assets.parqet.com/logos/symbol/{quoted}",
    ]


def _read(key: str) -> tuple[bytes, str] | None | str:
    """Return image bytes, 'miss' when a recent failure is stored, or None to fetch."""
    folder = cache_dir()
    miss = folder / f"{key}.miss"
    blob = folder / f"{key}.img"
    mime = folder / f"{key}.mime"
    now = blob.stat().st_mtime if blob.exists() else 0
    if blob.exists() and mime.exists() and (_now() - now) < _HIT_SECONDS:
        kind = mime.read_text(encoding="utf-8").strip() or "image/png"
        data = blob.read_bytes()
        if kind == "image/svg+xml" and not _is_safe_svg(data):
            return None
        return data, kind
    if miss.exists() and (_now() - miss.stat().st_mtime) < _MISS_SECONDS:
        return "miss"
    return None


def _now() -> float:
    import time
    return time.time()


def _write_hit(key: str, data: bytes, kind: str) -> None:
    folder = cache_dir()
    (folder / f"{key}.img").write_bytes(data)
    (folder / f"{key}.mime").write_text(kind, encoding="utf-8")
    miss = folder / f"{key}.miss"
    if miss.exists():
        miss.unlink()


def _write_miss(key: str) -> None:
    (cache_dir() / f"{key}.miss").write_bytes(b"")


def _fetch(key: str) -> tuple[bytes, str] | None:
    for url in _sources(key):
        found = _download(url)
        if found is not None:
            return found
    return None


async def load_logo(ticker: str) -> tuple[bytes, str] | None:
    """Return cached image bytes, fetching once when the cache has nothing."""
    key = _safe(ticker)
    if key is None:
        return None
    lock = _get_key_lock(key)
    async with lock:
        cached = _read(key)
        if cached == "miss":
            return None
        if isinstance(cached, tuple):
            return cached
        async with _get_upstream_semaphore():
            found = await asyncio.to_thread(_fetch, key)
        if found is None:
            _write_miss(key)
            return None
        data, kind = found
        if kind == "image/svg+xml" and not _is_safe_svg(data):
            _write_miss(key)
            return None
        _write_hit(key, data, kind)
        return data, kind
