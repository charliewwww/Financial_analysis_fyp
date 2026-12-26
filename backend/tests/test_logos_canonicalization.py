"""
Historic Milestone Cycle 230 — Track 230B (EXACTLY 5 pytest tests):
Backend `/api/v1/logos/{ticker}` HKEX canonicalization (`700.hk` -> `0700.HK`,
`5.HK` -> `0005.HK`), US uppercasing & class-share dot preservation (`brk.b` -> `BRK.B`),
strict malformed/overlong input rejection (`400` without invoking `load_logo`),
and `X-Canonical-Ticker` + `Cache-Control` response headers.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.api.routes.logos import _canonicalize_logo_ticker

_FAKE_PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 32


@pytest.fixture
def logos_client():
    """FastAPI TestClient with lifespan DB/scheduler dependencies stubbed out."""
    with (
        patch("app.main.init_engine", return_value=None),
        patch("app.main.create_all_tables", new_callable=AsyncMock),
        patch(
            "app.main.agent_repo.ensure_builtin_agents_for_engine",
            new_callable=AsyncMock,
        ),
        patch("app.main._reconcile_orphaned_runs", new_callable=AsyncMock),
        patch("app.main.dispose_engine", new_callable=AsyncMock),
        patch("app.main.start_scheduler"),
        patch("app.main.stop_scheduler"),
    ):
        from app.main import app

        with TestClient(app, raise_server_exceptions=True) as client:
            yield client


class TestLogosCanonicalization:
    def test_hkex_700_hk_canonicalizes_to_0700_hk_on_hit(self, logos_client) -> None:
        loader = AsyncMock(return_value=(_FAKE_PNG, "image/png"))
        with patch("app.api.routes.logos.load_logo", loader):
            resp = logos_client.get("/api/v1/logos/700.hk")

        loader.assert_awaited_once_with("0700.HK")
        assert resp.status_code == 200
        assert resp.content == _FAKE_PNG
        assert resp.headers["content-type"] == "image/png"
        assert resp.headers["x-canonical-ticker"] == "0700.HK"
        assert resp.headers["cache-control"] == "public, max-age=2592000"

    def test_hkex_5_hk_canonicalizes_to_0005_hk_and_sets_headers_on_miss(
        self, logos_client
    ) -> None:
        loader = AsyncMock(return_value=None)
        with patch("app.api.routes.logos.load_logo", loader):
            resp = logos_client.get("/api/v1/logos/5.HK")

        loader.assert_awaited_once_with("0005.HK")
        assert resp.status_code == 404
        assert resp.headers["x-canonical-ticker"] == "0005.HK"
        assert resp.headers["cache-control"] == "public, max-age=86400"

    def test_us_lowercase_nvda_uppercases_cleanly(self, logos_client) -> None:
        loader = AsyncMock(return_value=(_FAKE_PNG, "image/png"))
        with patch("app.api.routes.logos.load_logo", loader):
            resp = logos_client.get("/api/v1/logos/nvda")

        loader.assert_awaited_once_with("NVDA")
        assert resp.status_code == 200
        assert resp.headers["x-canonical-ticker"] == "NVDA"
        assert resp.headers["cache-control"] == "public, max-age=2592000"

    def test_malformed_and_overlong_tickers_return_400_without_calling_loader(
        self, logos_client
    ) -> None:
        loader = AsyncMock(return_value=(_FAKE_PNG, "image/png"))
        with patch("app.api.routes.logos.load_logo", loader):
            resp_bang = logos_client.get("/api/v1/logos/!!!")
            resp_long = logos_client.get(f"/api/v1/logos/{'A' * 25}")

        assert resp_bang.status_code == 400
        assert resp_bang.headers["cache-control"] == "public, max-age=86400"
        assert "x-canonical-ticker" not in resp_bang.headers

        assert resp_long.status_code == 400
        assert resp_long.headers["cache-control"] == "public, max-age=86400"
        assert "x-canonical-ticker" not in resp_long.headers

        assert loader.await_count == 0
        assert _canonicalize_logo_ticker("../../etc") is None
        assert _canonicalize_logo_ticker("..") is None
        assert _canonicalize_logo_ticker("") is None
        assert _canonicalize_logo_ticker("   ") is None

    def test_us_class_share_dot_notation_brk_b_preserved_without_padding(
        self, logos_client
    ) -> None:
        loader = AsyncMock(return_value=(_FAKE_PNG, "image/png"))
        with patch("app.api.routes.logos.load_logo", loader):
            resp = logos_client.get("/api/v1/logos/brk.b")

        loader.assert_awaited_once_with("BRK.B")
        assert resp.status_code == 200
        assert resp.headers["x-canonical-ticker"] == "BRK.B"
        assert resp.headers["cache-control"] == "public, max-age=2592000"
