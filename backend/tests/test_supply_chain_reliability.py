"""
Cycle 228 — Track 228A (EXACTLY 5 pytest tests):
Supply-chain router reliability: `?market=all`/whitespace handling, additive
`market`/`company_count`/`flow_count` sector metadata, and reverse ticker
lookup `GET /api/v1/supply-chain/ticker/{ticker}` with HKEX canonicalization.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from config.supply_chain_data import SUPPLY_CHAIN_DATA  # type: ignore[import]

_HK_FIXTURE_SECTOR = {
    "sector_name": "HK Cloud & AI Ecosystem",
    "sector_id": "hk_cloud_ai",
    "market": "hk",
    "description": "Domestic foundry -> Hong Kong internet & cloud platforms",
    "chain_layers": [
        {"name": "Domestic Foundry", "color": "#90CAF9"},
        {"name": "Cloud & AI Platforms", "color": "#CE93D8"},
    ],
    "companies": {
        "0981.HK": {
            "name": "SMIC",
            "layer": "Domestic Foundry",
            "products": ["Mature node wafers"],
            "supplies_to": ["0700.HK", "9988.HK"],
            "receives_from": ["equipment_suppliers"],
            "revenue_segments": {"Foundry": {"pct": 90, "description": "Wafer fab"}},
            "cost_inputs": {"Equipment": {"pct": 40, "source": "Asia suppliers"}},
        },
        "0700.HK": {
            "name": "Tencent Holdings",
            "layer": "Cloud & AI Platforms",
            "products": ["WeChat", "Tencent Cloud"],
            "supplies_to": ["end_users"],
            "receives_from": ["0981.HK"],
            "revenue_segments": {"VAS": {"pct": 50, "description": "Gaming & social"}},
            "cost_inputs": {"Servers": {"pct": 25, "source": "Cloud capex"}},
        },
        "9988.HK": {
            "name": "Alibaba Group",
            "layer": "Cloud & AI Platforms",
            "products": ["Alibaba Cloud", "Qwen AI"],
            "supplies_to": ["end_users"],
            "receives_from": ["0981.HK"],
            "revenue_segments": {"Cloud": {"pct": 30, "description": "Cloud & AI"}},
            "cost_inputs": {"Servers": {"pct": 28, "source": "Cloud capex"}},
        },
    },
    "key_flows": [
        {"from": "0981.HK", "to": "0700.HK", "label": "AI inference silicon", "value": 18},
        {"from": "0981.HK", "to": "9988.HK", "label": "Cloud chips", "value": 16},
    ],
}


@pytest.fixture()
def supply_chain_client():
    """FastAPI TestClient with lifespan hooks stubbed for pure route testing."""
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
        from app.core.auth import get_current_user, require_admin
        from app.db.engine import get_db
        from app.main import app

        async def _mock_db():
            yield AsyncMock()

        async def _mock_user():
            return "analyst@example.com"

        app.dependency_overrides[get_db] = _mock_db
        app.dependency_overrides[get_current_user] = _mock_user
        app.dependency_overrides[require_admin] = _mock_user

        with TestClient(app, raise_server_exceptions=True) as client:
            yield client

        app.dependency_overrides.clear()


class TestSupplyChainReliability:
    def test_list_supply_chain_sectors_market_all_blank_omitted_and_filtered(
        self, supply_chain_client: TestClient
    ) -> None:
        all_expected_ids = set(SUPPLY_CHAIN_DATA.keys())
        assert len(all_expected_ids) >= 3

        # Live data: omitted, ?market=all, ?market=ALL, ?market= , and ?market= return ALL sectors
        for query in ("", "?market=all", "?market=ALL", "?market=%20%20", "?market="):
            resp = supply_chain_client.get(f"/api/v1/supply-chain{query}")
            assert resp.status_code == 200
            body = resp.json()
            assert {item["id"] for item in body} == all_expected_ids

        # Live data: ?market=us filters to US sectors; ?market=hk filters strictly to HK sectors
        us_resp = supply_chain_client.get("/api/v1/supply-chain?market=us")
        assert us_resp.status_code == 200
        assert len(us_resp.json()) >= 3
        assert all(item["market"] == "us" for item in us_resp.json())

        hk_live_resp = supply_chain_client.get("/api/v1/supply-chain?market=hk")
        assert hk_live_resp.status_code == 200
        assert all(item["market"] == "hk" for item in hk_live_resp.json())

        # Non-vacuous multi-market check with an HKEX sector present in SUPPLY_CHAIN_DATA
        with patch.dict(
            "app.api.routes.supply_chain.SUPPLY_CHAIN_DATA",
            {"hk_cloud_ai": _HK_FIXTURE_SECTOR},
        ):
            mixed_all = supply_chain_client.get("/api/v1/supply-chain?market=all")
            assert mixed_all.status_code == 200
            mixed_ids = {item["id"] for item in mixed_all.json()}
            assert mixed_ids == all_expected_ids | {"hk_cloud_ai"}

            mixed_us = supply_chain_client.get("/api/v1/supply-chain?market=US")
            assert mixed_us.status_code == 200
            assert "hk_cloud_ai" not in {item["id"] for item in mixed_us.json()}
            assert all(item["market"] == "us" for item in mixed_us.json())

            mixed_hk = supply_chain_client.get("/api/v1/supply-chain?market=HK")
            assert mixed_hk.status_code == 200
            assert [item["id"] for item in mixed_hk.json()] == ["hk_cloud_ai"]
            assert mixed_hk.json()[0]["market"] == "hk"

    def test_get_sector_supply_chain_returns_additive_counts_market_legacy_keys_and_404(
        self, supply_chain_client: TestClient
    ) -> None:
        resp = supply_chain_client.get("/api/v1/supply-chain/ai_semiconductors")
        assert resp.status_code == 200
        body = resp.json()

        raw_sector = SUPPLY_CHAIN_DATA["ai_semiconductors"]
        assert body["id"] == "ai_semiconductors"
        assert body["name"] == raw_sector["sector_name"]
        assert body["description"] == raw_sector["description"]
        assert body["market"] == raw_sector.get("market", "us")
        assert body["company_count"] == len(raw_sector["companies"])
        assert body["company_count"] == len(body["companies"])
        assert body["flow_count"] == len(raw_sector["key_flows"])
        assert body["flow_count"] == len(body["key_flows"])

        # Legacy keys preserved verbatim
        assert isinstance(body["chain_layers"], list) and len(body["chain_layers"]) > 0
        assert isinstance(body["companies"], list) and len(body["companies"]) > 0
        assert isinstance(body["key_flows"], list) and len(body["key_flows"]) > 0
        first_company = body["companies"][0]
        for key in (
            "ticker",
            "name",
            "layer",
            "products",
            "supplies_to",
            "receives_from",
            "revenue_segments",
            "cost_inputs",
        ):
            assert key in first_company

        missing = supply_chain_client.get("/api/v1/supply-chain/nonexistent_sector_99")
        assert missing.status_code == 404
        assert missing.json()["detail"] == "Sector not found"

    def test_reverse_lookup_us_ticker_canonicalizes_and_returns_matching_sector(
        self, supply_chain_client: TestClient
    ) -> None:
        resp = supply_chain_client.get("/api/v1/supply-chain/ticker/nvda")
        assert resp.status_code == 200
        body = resp.json()

        assert body["ticker"] == "NVDA"
        assert body["sector_count"] == len(body["sectors"])
        assert body["sector_count"] >= 1

        ai_match = next(
            (s for s in body["sectors"] if s["id"] == "ai_semiconductors"),
            None,
        )
        assert ai_match is not None
        assert ai_match["name"] == "AI & Semiconductors"
        assert ai_match["market"] == "us"
        assert isinstance(ai_match["layer"], str) and len(ai_match["layer"]) > 0
        assert isinstance(ai_match["supplies_to"], list) and len(ai_match["supplies_to"]) > 0
        assert isinstance(ai_match["receives_from"], list) and "TSM" in ai_match["receives_from"]

        # Leading/trailing whitespace in path parameter is trimmed cleanly
        spaced_resp = supply_chain_client.get("/api/v1/supply-chain/ticker/%20nvda%20")
        assert spaced_resp.status_code == 200
        assert spaced_resp.json() == body

    def test_reverse_lookup_unpadded_hkex_ticker_canonicalizes_and_matches_hk_sector(
        self, supply_chain_client: TestClient
    ) -> None:
        # Against live registry (currently US-only), unpadded HKEX codes still canonicalize cleanly
        live_hk = supply_chain_client.get("/api/v1/supply-chain/ticker/700.hk")
        assert live_hk.status_code == 200
        assert live_hk.json()["ticker"] == "0700.HK"
        assert live_hk.json()["sector_count"] == len(live_hk.json()["sectors"])

        # With curated HKEX sector present, 700.hk -> 0700.HK and 9988.hk -> 9988.HK resolve cleanly
        with patch.dict(
            "app.api.routes.supply_chain.SUPPLY_CHAIN_DATA",
            {"hk_cloud_ai": _HK_FIXTURE_SECTOR},
        ):
            r_tencent = supply_chain_client.get("/api/v1/supply-chain/ticker/700.hk")
            assert r_tencent.status_code == 200
            tencent = r_tencent.json()
            assert tencent["ticker"] == "0700.HK"
            assert tencent["sector_count"] == 1
            assert len(tencent["sectors"]) == 1
            sector = tencent["sectors"][0]
            assert sector["id"] == "hk_cloud_ai"
            assert sector["name"] == "HK Cloud & AI Ecosystem"
            assert sector["market"] == "hk"
            assert sector["layer"] == "Cloud & AI Platforms"
            assert sector["supplies_to"] == ["end_users"]
            assert sector["receives_from"] == ["0981.HK"]

            r_baba = supply_chain_client.get("/api/v1/supply-chain/ticker/9988.hk")
            assert r_baba.status_code == 200
            assert r_baba.json()["ticker"] == "9988.HK"
            assert r_baba.json()["sector_count"] == 1
            assert r_baba.json()["sectors"][0]["id"] == "hk_cloud_ai"

    def test_reverse_lookup_unlisted_ticker_returns_200_with_empty_sectors(
        self, supply_chain_client: TestClient
    ) -> None:
        resp = supply_chain_client.get("/api/v1/supply-chain/ticker/UNLISTED99")
        assert resp.status_code == 200
        assert resp.json() == {
            "ticker": "UNLISTED99",
            "sectors": [],
            "sector_count": 0,
        }
