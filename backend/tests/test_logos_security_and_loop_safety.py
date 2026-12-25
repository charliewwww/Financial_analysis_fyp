"""
Cycle 246 — Track 246A (EXACTLY 5 pytest tests):
Backend `app.services.logos` Security, HKEX Cache Coalescing & Event-Loop Safety:
  1. `_safe()` canonicalizes HKEX tickers (`700.hk` -> `0700.HK`, `5.HK` -> `0005.HK`,
     `nvda` -> `NVDA`) and rejects path-traversal / invalid inputs (`../etc`, `A..B`,
     `""`, `NVDA/foo`, backslashes, overlong/punctuated strings).
  2. `_kind()` rejects XSS-bearing SVGs (`<script`, `onload=`, `javascript:`,
     `vbscript:`, `<foreignObject>`, `<iframe>`, `<embed>`, `<object>`, even with a
     spoofed `image/png` header) while accepting clean static SVG, PNG, JPEG, GIF,
     and WEBP payloads.
  3. `load_logo()` canonicalizes `"700.hk"` and `"0700.HK"` into a single on-disk
     cache file (`0700.HK.img`) and invokes `_fetch` only once (isolated via
     `MARKETPULSE_LOGO_CACHE` `tmp_path`).
  4. `_get_upstream_semaphore()` and `_get_key_lock()` create distinct loop-bound
     primitives across separate `asyncio.run(...)` calls without cross-loop
     `RuntimeError` and evict idle locks cleanly past `_MAX_LOCKS_PER_LOOP` while
     preserving actively held locks.
  5. `load_logo()` records a `.miss` marker when upstream returns an unsafe SVG or
     `None`, preventing repeated upstream calls on subsequent requests and never
     persisting unsafe `.img` bytes.
"""

from __future__ import annotations

import asyncio
from pathlib import Path

import pytest

from app.services import logos

_PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
_JPEG_BYTES = b"\xff\xd8\xff\xe0" + b"\x00" * 32
_GIF_BYTES = b"GIF89a" + b"\x00" * 32
_WEBP_BYTES = b"RIFF\x24\x00\x00\x00WEBPVP8 " + b"\x00" * 20
_CLEAN_SVG = (
    b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
    b'<rect width="32" height="32" rx="6" fill="#0f172a"/>'
    b'<circle cx="16" cy="16" r="8" fill="#c9972c"/>'
    b"</svg>"
)


def test_safe_canonicalizes_hkex_and_rejects_path_traversal() -> None:
    assert logos._safe("700.hk") == "0700.HK"
    assert logos._safe(" 0700.HK ") == "0700.HK"
    assert logos._safe("5.HK") == "0005.HK"
    assert logos._safe("5.hk") == "0005.HK"
    assert logos._safe("9988.hk") == "9988.HK"
    assert logos._safe("nvda") == "NVDA"
    assert logos._safe("brk.b") == "BRK.B"

    for invalid in (
        "../etc",
        "A..B",
        "..",
        "",
        "   ",
        "NVDA/foo",
        "NVDA\\bar",
        "..\\secret",
        ".HK",
        "-NVDA",
        "A . . B",
        "NVDA!",
        "A" * 20,
    ):
        assert logos._safe(invalid) is None, f"Expected None for {invalid!r}"


def test_kind_rejects_xss_svgs_and_accepts_clean_svg_and_raster_formats() -> None:
    xss_payloads = [
        b"<svg><script>alert(1)</script></svg>",
        b'<svg xmlns="http://www.w3.org/2000/svg"><SCRIPT>alert(1)</SCRIPT></svg>',
        b'<svg onload="alert(1)"><rect width="10" height="10"/></svg>',
        b'<svg/onerror=alert(1)><rect width="10" height="10"/></svg>',
        b'<svg><a href="javascript:alert(1)">click</a></svg>',
        b'<svg><a href="vbscript:msgbox(1)">click</a></svg>',
        b"<svg><foreignObject><div>payload</div></foreignObject></svg>",
        b'<svg><iframe src="https://example.invalid"></iframe></svg>',
        b'<svg><embed src="https://example.invalid/x.swf"/></svg>',
        b'<svg><object data="https://example.invalid/x.html"></object></svg>',
        b"<svg><s\x00cript>alert(1)</script></svg>",
    ]
    for payload in xss_payloads:
        assert logos._kind(payload, "image/svg+xml") is None
        assert logos._kind(payload, "") is None
        # Even if upstream lies about Content-Type, SVG sniffing still rejects it.
        assert logos._kind(payload, "image/png") is None

    # Long XML preamble pushing <svg past 240 bytes still checked when Content-Type is SVG.
    delayed_xss = (b"<!-- " + b"x" * 260 + b" --><svg><script>alert(1)</script></svg>")
    assert logos._kind(delayed_xss, "image/svg+xml") is None

    # Clean static SVG and all raster formats pass.
    assert logos._kind(_CLEAN_SVG, "image/svg+xml") == "image/svg+xml"
    assert logos._kind(_CLEAN_SVG, "") == "image/svg+xml"
    assert logos._kind(b'<?xml version="1.0"?>' + _CLEAN_SVG, "image/svg+xml") == "image/svg+xml"
    assert logos._kind(_PNG_BYTES, "application/octet-stream") == "image/png"
    assert logos._kind(_JPEG_BYTES, "") == "image/jpeg"
    assert logos._kind(_GIF_BYTES, "") == "image/gif"
    assert logos._kind(_WEBP_BYTES, "") == "image/webp"
    assert logos._kind(b"<!DOCTYPE html><html><body>404</body></html>", "text/html") is None


def test_load_logo_coalesces_hkex_aliases_into_single_cache_file(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("MARKETPULSE_LOGO_CACHE", str(tmp_path))
    fetch_calls: list[str] = []

    def fake_fetch(key: str) -> tuple[bytes, str] | None:
        fetch_calls.append(key)
        return _PNG_BYTES, "image/png"

    monkeypatch.setattr(logos, "_fetch", fake_fetch)

    async def _run() -> tuple[tuple[bytes, str] | None, tuple[bytes, str] | None]:
        first = await logos.load_logo("700.hk")
        second = await logos.load_logo("0700.HK")
        return first, second

    first, second = asyncio.run(_run())
    assert first == (_PNG_BYTES, "image/png")
    assert second == (_PNG_BYTES, "image/png")
    assert fetch_calls == ["0700.HK"]

    cached_files = sorted(p.name for p in tmp_path.iterdir())
    assert cached_files == ["0700.HK.img", "0700.HK.mime"]


def test_loop_bound_primitives_work_across_loops_and_evict_idle_locks() -> None:
    async def _acquire_primitives() -> tuple[asyncio.Semaphore, asyncio.Lock]:
        sem = logos._get_upstream_semaphore()
        lock_a = logos._get_key_lock("NVDA")
        lock_b = logos._get_key_lock("NVDA")
        assert lock_a is lock_b
        async with lock_a:
            async with sem:
                pass
        return sem, lock_a

    # Keep strong references to loop-1 primitives alive while creating loop-2
    # primitives so CPython's freelist cannot reuse their memory addresses.
    sem1, lock1 = asyncio.run(_acquire_primitives())
    sem2, lock2 = asyncio.run(_acquire_primitives())
    assert sem1 is not sem2
    assert lock1 is not lock2

    async def _exercise_eviction() -> tuple[int, bool, bool]:
        loop = asyncio.get_running_loop()
        held_lock = logos._get_key_lock("HELD_ACTIVE")
        async with held_lock:
            for idx in range(logos._MAX_LOCKS_PER_LOOP + 32):
                logos._get_key_lock(f"TICK{idx:04d}")
            table = logos._loop_locks[loop]
            count_while_held = len(table)
            held_retained = table.get("HELD_ACTIVE") is held_lock
            oldest_idle_evicted = "TICK0000" not in table
            return count_while_held, held_retained, oldest_idle_evicted

    count, held_retained, oldest_idle_evicted = asyncio.run(_exercise_eviction())
    assert count <= logos._MAX_LOCKS_PER_LOOP
    assert held_retained is True
    assert oldest_idle_evicted is True


def test_load_logo_records_miss_marker_on_unsafe_svg_or_none(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("MARKETPULSE_LOGO_CACHE", str(tmp_path))

    # Case 1: Upstream returns an XSS-bearing SVG -> rejected, .miss written, not re-fetched.
    svg_calls: list[str] = []

    def fake_fetch_unsafe_svg(key: str) -> tuple[bytes, str] | None:
        svg_calls.append(key)
        return b"<svg><script>alert(1)</script></svg>", "image/svg+xml"

    monkeypatch.setattr(logos, "_fetch", fake_fetch_unsafe_svg)

    async def _load_twice(symbol: str) -> tuple[tuple[bytes, str] | None, tuple[bytes, str] | None]:
        return await logos.load_logo(symbol), await logos.load_logo(symbol)

    r1, r2 = asyncio.run(_load_twice("700.hk"))
    assert r1 is None
    assert r2 is None
    assert svg_calls == ["0700.HK"]
    assert (tmp_path / "0700.HK.miss").exists()
    assert not (tmp_path / "0700.HK.img").exists()

    # Case 2: Upstream HTTP download returns an XSS-bearing SVG -> _kind rejects inside
    # _download, .miss is written, and a follow-up request does not hit urlopen again.
    urlopen_calls: list[str] = []

    class _FakeResponse:
        headers = {"Content-Type": "image/svg+xml"}

        def __enter__(self) -> "_FakeResponse":
            return self

        def __exit__(self, *_args: object) -> bool:
            return False

        def read(self, _limit: int = -1) -> bytes:
            return b'<svg onload="alert(1)"><rect width="10" height="10"/></svg>'

    monkeypatch.undo()
    monkeypatch.setenv("MARKETPULSE_LOGO_CACHE", str(tmp_path))

    def fake_urlopen(request: object, timeout: float = 6) -> _FakeResponse:
        urlopen_calls.append(getattr(request, "full_url", str(request)))
        return _FakeResponse()

    monkeypatch.setattr(logos.urllib.request, "urlopen", fake_urlopen)

    u1, u2 = asyncio.run(_load_twice("9988.hk"))
    assert u1 is None
    assert u2 is None
    assert len(urlopen_calls) == len(logos._sources("9988.HK"))
    assert (tmp_path / "9988.HK.miss").exists()
    assert not (tmp_path / "9988.HK.img").exists()

    # Case 3: Upstream returns None -> .miss written, subsequent call skips upstream.
    none_calls: list[str] = []

    def fake_fetch_none(key: str) -> tuple[bytes, str] | None:
        none_calls.append(key)
        return None

    monkeypatch.setattr(logos, "_fetch", fake_fetch_none)

    n1, n2 = asyncio.run(_load_twice("5.hk"))
    assert n1 is None
    assert n2 is None
    assert none_calls == ["0005.HK"]
    assert (tmp_path / "0005.HK.miss").exists()
    assert not (tmp_path / "0005.HK.img").exists()
