"""Tests for the audited backtest proof service, GET /api/v1/performance/backtest-proof,
and live Alpha-Risk-Overlay wiring on GET /api/v1/signals/verdict/{ticker}.
"""

from __future__ import annotations

import json
import os
import shutil
import sys
import time
from pathlib import Path
from typing import Any
from unittest.mock import patch

import httpx
import pytest
import pytest_asyncio
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncConnection, create_async_engine

_BACKEND_DIR = str(Path(__file__).resolve().parents[1])
_REPO_ROOT = Path(__file__).resolve().parents[2]
if _BACKEND_DIR not in sys.path:
    sys.path.insert(0, _BACKEND_DIR)
if str(_REPO_ROOT) not in sys.path:
    sys.path.append(str(_REPO_ROOT))

from app.api.routes import markets as markets_routes  # noqa: E402
from app.core.auth import get_current_user  # noqa: E402
from app.db.engine import get_db  # noqa: E402
from app.db.repositories import agents as agent_repo  # noqa: E402
from app.db.repositories import signals as signal_repo  # noqa: E402
from app.db.tables import create_all_tables  # noqa: E402
from app.main import app  # noqa: E402
from app.services import backtest_proof  # noqa: E402
from app.services import chief_strategist  # noqa: E402

TEST_USER = "proof-audit@example.com"


def _minimal_master_payload(
    *,
    stocks: int = 50,
    years: list[str] | None = None,
    total_evals: int = 1500,
    arm_key: str = "grand_50ticker_720_arms",
    loto_key: str = "grand_720_loto",
    prereg_key: str = "prereg_structured_v2_320_arms",
    prereg_loto_key: str = "prereg_320_loto",
    hit_rate: float = 0.552,
    lo_sharpe: float = 1.24,
    model_id: str | None = "gemini-helium-medium",
) -> dict[str, Any]:
    year_list = years or ["2022", "2023", "2024", "2025", "2026"]
    equity_curve = [{"date": None, "equity": 1.0}] + [
        {"date": f"{y}-06-15", "equity": round(1.0 + 0.05 * (idx + 1), 4)}
        for idx, y in enumerate(year_list)
    ]
    provenance: dict[str, Any] = {
        "total_unique_tickers": stocks,
        "conservation": {"campaign_total_evaluations": total_evals},
    }
    if model_id is not None:
        provenance["model_id"] = model_id
    return {
        "provenance": provenance,
        arm_key: {
            "unblinded_full_desk_alpha_overlay": {
                "itt": {"attempted": 720, "completed": 720, "completion_rate": 1.0, "abstain_rate": 0.95},
                "validation_and_quality": {"quality_counts": {"PASSED": 720, "FAILED": 0}},
                "horizons": {
                    "20d": {
                        "itt": {
                            "attempted": 720,
                            "completed": 720,
                            "completion_rate": 1.0,
                            "directional_hit_rate": hit_rate,
                            "avg_net_excess_return_pct": 0.51,
                        },
                        "bootstrap": {
                            "net_excess_return_pct": {
                                "date_clustered": {"p_value_gt_zero": 0.14}
                            }
                        },
                        "friction_sensitivity": {
                            "standard_1x": {"avg_net_excess_return_pct": 0.51},
                            "stressed_2x": {"avg_net_excess_return_pct": 0.26},
                        },
                        "portfolio": {
                            "long_only": {
                                "annualized_sharpe": lo_sharpe,
                                "equity_curve": equity_curve,
                            },
                            "long_short": {
                                "compounded_return_pct": 24.5,
                                "annualized_sharpe": 0.81,
                            },
                        },
                    }
                },
            }
        },
        prereg_key: {
            "unblinded_full_desk_alpha_overlay": {
                "horizons": {
                    "20d": {
                        "itt": {
                            "attempted": 320,
                            "completed": 320,
                            "directional_hit_rate": 0.581,
                            "avg_net_excess_return_pct": 0.91,
                        },
                        "friction_sensitivity": {
                            "standard_1x": {"avg_net_excess_return_pct": 0.91},
                        },
                        "portfolio": {
                            "long_short": {"compounded_return_pct": 14.8},
                        },
                    }
                }
            }
        },
        loto_key: {
            "unblinded_full_desk_alpha_overlay": {
                "20d": {
                    "breadth_summary": {
                        "leave_one_out": {"alpha_survives_drop_top_ticker": True}
                    }
                }
            }
        },
        prereg_loto_key: {
            "unblinded_full_desk_alpha_overlay": {
                "20d": {
                    "breadth_summary": {
                        "leave_one_out": {"alpha_survives_drop_top_ticker": True}
                    }
                }
            }
        },
        "blinding_audit": {
            "grand_256_224": {
                "full_desk_alpha_overlay": {
                    "20d": {
                        "memorization_assessment": "NO_MEMORIZATION_ADVANTAGE_DETECTED",
                        "mcnemar_graded": {
                            "hit_rate_a": 0.52,
                            "hit_rate_b": 0.54,
                        },
                    }
                }
            }
        },
    }


@pytest.fixture(autouse=True)
def _reset_proof_cache():
    backtest_proof.clear_backtest_proof_cache()
    yield
    backtest_proof.clear_backtest_proof_cache()


# ── 1. Live Audited Endpoint & Compact Strictly-Finite Contract ─────────


class TestBacktestProofEndpoint:
    def test_live_endpoint_returns_compact_audited_60ticker_summary(self) -> None:
        client = TestClient(app)
        resp = client.get("/api/v1/performance/backtest-proof")
        assert resp.status_code == 200
        assert len(resp.content) < 8192  # compact (~1.4 KB), never streams 28 MB JSON

        # Zero host filesystem paths leaked anywhere on the wire
        raw_text = resp.text
        assert ("C:" + "\\Users") not in raw_text
        assert ("/" + "Users/") not in raw_text
        assert ("/" + "home/") not in raw_text

        data = resp.json()
        # Strict JSON finiteness check
        json.dumps(data, allow_nan=False)

        assert data["available"] is True
        assert data["source_file"] == "grand_60_ticker_5year_master_results.json"
        assert data["model_id"] == "gemini-helium-medium"
        assert data["universe_stocks"] == 60
        assert data["years_covered"] == 5
        assert data["total_evaluations"] == 1538
        assert data["judgement_completion_pct"] == pytest.approx(100.0)
        assert data["validator_real_hallucinations"] == 0

        ov = data["overlay_20d"]
        assert ov["hit_rate"] == pytest.approx(0.5217, abs=1e-4)
        assert ov["net_excess_1x_pct"] == pytest.approx(0.71, abs=1e-4)
        assert ov["net_excess_2x_pct"] == pytest.approx(0.4543, abs=1e-4)
        assert ov["lo_sharpe"] == pytest.approx(0.97, abs=1e-3)
        assert ov["ls_return_pct"] == pytest.approx(33.2447, abs=1e-4)
        assert ov["ls_sharpe"] == pytest.approx(0.712, abs=1e-3)
        assert ov["loto_passes"] is True
        assert ov["blinding_verdict"] == "NO_MEMORIZATION_ADVANTAGE_DETECTED"
        assert ov["blinding_unblinded_hit"] == pytest.approx(0.5, abs=1e-4)
        assert ov["blinding_blinded_hit"] == pytest.approx(0.5192, abs=1e-4)

        pre = data["pre_registered_20d"]
        assert pre["n"] == 440
        assert pre["hit_rate"] == pytest.approx(0.5315, abs=1e-4)
        assert pre["net_excess_1x_pct"] == pytest.approx(1.3489, abs=1e-4)
        assert pre["ls_return_pct"] == pytest.approx(26.4552, abs=1e-4)
        assert pre["loto_passes"] is True

        assert "5d" in data["short_5d_note"] and "20d" in data["short_5d_note"]

        ledger = data["prospective_ledger"]
        assert ledger["ok"] is True
        assert ledger["predictions_checked"] >= 16
        assert ledger["settlements_checked"] >= 0
        assert isinstance(ledger["ledger_head_hash_short"], str)
        assert len(ledger["ledger_head_hash_short"]) == 12

        assert isinstance(data["caveats"], list)
        assert len(data["caveats"]) == 3
        assert all(isinstance(c, str) and len(c) >= 15 for c in data["caveats"])
        # Caveat #2 must reflect real 60-stock pooled HKEX (+0.94%, driven by 0992.HK, -0.26% ex-0992.HK)
        hkex_caveat = data["caveats"][1]
        assert "negative pooled 20d net excess" not in hkex_caveat.lower()
        assert "+0.94%" in hkex_caveat
        assert "0992.HK" in hkex_caveat
        assert "-0.26%" in hkex_caveat

    def test_discovery_priority_60_over_50_over_40_over_30_and_30_schema_fallback(
        self, tmp_path: Path
    ) -> None:
        results_dir = tmp_path / "backtest_results"
        results_dir.mkdir()
        ledger_dir = tmp_path / "empty_ledger"

        # Seed real 30-ticker JSON only -> discovers 30-ticker cleanly
        real_30 = _REPO_ROOT / "evals" / "backtest_results" / "grand_30_ticker_master_results.json"
        if real_30.is_file():
            shutil.copy2(real_30, results_dir / real_30.name)
            res_30 = backtest_proof.get_backtest_proof(
                results_dir=results_dir, ledger_dir=ledger_dir
            )
            assert res_30["available"] is True
            assert res_30["source_file"] == "grand_30_ticker_master_results.json"
            assert res_30["universe_stocks"] == 30
            assert res_30["years_covered"] == 3
            assert res_30["judgement_completion_pct"] == pytest.approx(100.0)
            assert res_30["overlay_20d"]["loto_passes"] is True
            assert res_30["pre_registered_20d"]["n"] == 240
            assert res_30["pre_registered_20d"]["loto_passes"] is True

        # Add synthetic 40-ticker -> 40 wins over 30
        p40 = results_dir / "grand_40_ticker_4year_master_results.json"
        p40.write_text(
            json.dumps(
                _minimal_master_payload(
                    stocks=40,
                    years=["2023", "2024", "2025", "2026"],
                    total_evals=1172,
                    arm_key="grand_40ticker_620_arms",
                    loto_key="grand_620_loto",
                    prereg_key="prereg_structured_v2_220_arms",
                    prereg_loto_key="prereg_220_loto",
                )
            ),
            encoding="utf-8",
        )
        res_40 = backtest_proof.get_backtest_proof(
            results_dir=results_dir, ledger_dir=ledger_dir
        )
        assert res_40["source_file"] == "grand_40_ticker_4year_master_results.json"
        assert res_40["universe_stocks"] == 40
        assert res_40["years_covered"] == 4

        # Add synthetic 50-ticker -> 50 wins over 40 and 30 (no regimes -> negative HKEX fallback caveat)
        p50 = results_dir / "grand_50_ticker_5year_master_results.json"
        p50.write_text(
            json.dumps(_minimal_master_payload(stocks=50, total_evals=1312)),
            encoding="utf-8",
        )
        res_50 = backtest_proof.get_backtest_proof(
            results_dir=results_dir, ledger_dir=ledger_dir
        )
        assert res_50["source_file"] == "grand_50_ticker_5year_master_results.json"
        assert res_50["universe_stocks"] == 50
        assert res_50["years_covered"] == 5
        assert res_50["total_evaluations"] == 1312
        assert "negative pooled 20d net excess" in res_50["caveats"][1].lower()

        # Also verify real 50-ticker master JSON (HKEX pooled -0.20% < 0) emits the negative HKEX caveat
        real_50 = _REPO_ROOT / "evals" / "backtest_results" / "grand_50_ticker_5year_master_results.json"
        if real_50.is_file():
            dir_50 = tmp_path / "real_50_only"
            dir_50.mkdir()
            shutil.copy2(real_50, dir_50 / real_50.name)
            res_real_50 = backtest_proof.get_backtest_proof(
                results_dir=dir_50, ledger_dir=ledger_dir
            )
            assert res_real_50["source_file"] == "grand_50_ticker_5year_master_results.json"
            assert "negative pooled 20d net excess" in res_real_50["caveats"][1].lower()

        # Add synthetic 60-ticker -> 60 wins over 50, 40, and 30
        p60 = results_dir / "grand_60_ticker_5year_master_results.json"
        p60.write_text(
            json.dumps(
                _minimal_master_payload(
                    stocks=60,
                    total_evals=1538,
                    arm_key="grand_60ticker_840_arms",
                    loto_key="grand_840_loto",
                    prereg_key="prereg_structured_v2_440_arms",
                    prereg_loto_key="prereg_440_loto",
                )
            ),
            encoding="utf-8",
        )
        res_60 = backtest_proof.get_backtest_proof(
            results_dir=results_dir, ledger_dir=ledger_dir
        )
        assert res_60["source_file"] == "grand_60_ticker_5year_master_results.json"
        assert res_60["universe_stocks"] == 60
        assert res_60["years_covered"] == 5
        assert res_60["total_evaluations"] == 1538

    def test_minimal_container_missing_and_corrupt_files_degrade_gracefully(
        self, tmp_path: Path
    ) -> None:
        missing_results = tmp_path / "no_results"
        missing_ledger = tmp_path / "no_ledger"

        payload = backtest_proof.get_backtest_proof(
            results_dir=missing_results, ledger_dir=missing_ledger
        )
        json.dumps(payload, allow_nan=False)
        assert payload["available"] is False
        assert payload["source_file"] is None
        assert payload["overlay_20d"] is None
        assert payload["pre_registered_20d"] is None
        assert payload["prospective_ledger"] == {
            "ok": False,
            "predictions_checked": 0,
            "settlements_checked": 0,
            "ledger_head_hash_short": None,
        }

        # Corrupt JSON file also degrades cleanly without raising
        missing_results.mkdir()
        (missing_results / "grand_40_ticker_4year_master_results.json").write_text(
            "{not valid json", encoding="utf-8"
        )
        corrupt_payload = backtest_proof.get_backtest_proof(
            results_dir=missing_results, ledger_dir=missing_ledger
        )
        assert corrupt_payload["available"] is False

    def test_cache_hits_on_unchanged_mtime_and_invalidates_on_update(
        self, tmp_path: Path
    ) -> None:
        results_dir = tmp_path / "results"
        results_dir.mkdir()
        ledger_dir = tmp_path / "ledger"
        p = results_dir / "grand_50_ticker_5year_master_results.json"
        p.write_text(json.dumps(_minimal_master_payload(hit_rate=0.55)), encoding="utf-8")

        read_count = 0
        orig_read_text = Path.read_text

        def counting_read_text(self: Path, *args: Any, **kwargs: Any) -> str:
            nonlocal read_count
            if self == p:
                read_count += 1
            return orig_read_text(self, *args, **kwargs)

        with patch.object(Path, "read_text", counting_read_text):
            first = backtest_proof.get_backtest_proof(
                results_dir=results_dir, ledger_dir=ledger_dir
            )
            # Mutating returned object must NOT pollute cache
            first["universe_stocks"] = -999
            second = backtest_proof.get_backtest_proof(
                results_dir=results_dir, ledger_dir=ledger_dir
            )
            assert read_count == 1
            assert second["universe_stocks"] == 50
            assert second["overlay_20d"]["hit_rate"] == pytest.approx(0.55)

            # Rewrite with bumped mtime_ns -> cache invalidates and re-reads
            p.write_text(
                json.dumps(_minimal_master_payload(hit_rate=0.61)), encoding="utf-8"
            )
            st = p.stat()
            os.utime(p, ns=(st.st_atime_ns, st.st_mtime_ns + 5_000_000_000))
            third = backtest_proof.get_backtest_proof(
                results_dir=results_dir, ledger_dir=ledger_dir
            )
            assert read_count == 2
            assert third["overlay_20d"]["hit_rate"] == pytest.approx(0.61)

    def test_nan_and_inf_scrubbing_and_tampered_ledger_detection(
        self, tmp_path: Path
    ) -> None:
        # 1. Non-finite floats in sanitizer become None for allow_nan=False
        scrubbed = backtest_proof._sanitize_finite(
            {"a": float("nan"), "b": float("inf"), "c": -0.0, "nested": [float("-inf"), 1.25]}
        )
        assert scrubbed == {"a": None, "b": None, "c": 0.0, "nested": [None, 1.25]}
        json.dumps(scrubbed, allow_nan=False)

        # 2. Tampering with a copied prospective ledger flags ok=False cleanly
        real_ledger = _REPO_ROOT / "evals" / "prospective_ledger"
        if (real_ledger / "ledger.jsonl").is_file():
            tampered_dir = tmp_path / "tampered_ledger"
            shutil.copytree(real_ledger, tampered_dir)
            lpath = tampered_dir / "ledger.jsonl"
            text = lpath.read_text(encoding="utf-8")
            lpath.write_text(text.replace("gemini-helium-medium", "tampered-model", 1), encoding="utf-8")
            ledger_status = backtest_proof._check_prospective_ledger(tampered_dir)
            assert ledger_status["ok"] is False


# ── 2. Live GET /api/v1/signals/verdict/{ticker} Risk-Overlay Wiring ────


@pytest_asyncio.fixture
async def verdict_db():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    await create_all_tables(engine)
    async with engine.begin() as conn:
        await agent_repo.ensure_builtin_agents(conn)
        yield conn
    await engine.dispose()


def _make_async_client(db: AsyncConnection) -> httpx.AsyncClient:
    async def _override_db():
        yield db

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_current_user] = lambda: TEST_USER
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://testserver",
    )


async def _seed_alpha_panel_cards(
    db: AsyncConnection,
    ticker: str,
    *,
    expected_move_pct: float = 2.4,
    prob_up: float = 0.68,
) -> None:
    agents = await agent_repo.list_agents(db)
    by_name = {a.name: a.id for a in agents}
    specs = [
        ("Supply Chain Analyst", "BULLISH", 4, expected_move_pct, prob_up),
        ("Momentum Analyst", "BULLISH", 4, expected_move_pct, prob_up),
        ("Value Analyst", "NEUTRAL", 3, 0.2, 0.52),
        ("Risk Analyst", "NEUTRAL", 2, 0.0, 0.50),
    ]
    for name, sig, conv, move, prob in specs:
        aid = by_name[name]
        await signal_repo.create_signal_card(
            db,
            run_id=f"run-{ticker}-{aid}",
            ticker=ticker,
            agent_id=aid,
            signal=sig,  # type: ignore[arg-type]
            conviction=conv,
            confidence=prob,
            one_line=f"{name} thesis for {ticker}.",
            validation_score="PASSED",
            user_email=TEST_USER,
            raw_pipeline_state={
                "horizons": {
                    "short": {
                        "stance": "BUY" if sig == "BULLISH" else "HOLD",
                        "conviction": conv,
                        "probability_up": prob,
                        "expected_move_pct": move,
                        "why": f"{name} 5d rationale.",
                    }
                }
            },
        )


class TestLiveVerdictRiskOverlayWiring:
    @pytest.mark.asyncio
    async def test_live_verdict_attaches_risk_overlay_clear_and_high_vix_gate(
        self,
        verdict_db: AsyncConnection,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        await _seed_alpha_panel_cards(verdict_db, "NVDA", expected_move_pct=2.4, prob_up=0.68)

        # Deterministic offline LLM preflight & no live Yahoo fetch
        async def _offline_llm() -> bool:
            return False

        monkeypatch.setattr(chief_strategist, "_is_verdict_llm_ready", _offline_llm)
        monkeypatch.setattr(chief_strategist, "_live_entry_price", lambda _s: (None, None))

        orig_regime_cache = markets_routes._regime_cache
        try:
            async with _make_async_client(verdict_db) as client:
                # 1. Calm VIX (16.5) -> risk_overlay passes cleanly
                markets_routes._regime_cache = (
                    time.time(),
                    {"regime": "risk_on", "vix_level": 16.5},
                )
                r_calm = await client.get("/api/v1/signals/verdict/NVDA")
                assert r_calm.status_code == 200
                body_calm = r_calm.json()
                assert body_calm["action"] == "BUY"
                overlay_calm = body_calm["risk_overlay"]
                assert overlay_calm is not None
                assert overlay_calm["policy"] == "alpha_risk_overlay"
                assert overlay_calm["gating_passed"] is True
                assert overlay_calm["action"] == "BUY"
                assert overlay_calm["risk_gate_reason"] is None
                assert overlay_calm["vix_level"] == pytest.approx(16.5)
                assert overlay_calm["round_trip_cost_bps"] == pytest.approx(15.0)

                # 2. High VIX (27.5) -> risk_overlay gates directional trade
                markets_routes._regime_cache = (
                    time.time(),
                    {"regime": "risk_off", "vix_level": 27.5},
                )
                r_vix = await client.get("/api/v1/signals/verdict/NVDA")
                assert r_vix.status_code == 200
                body_vix = r_vix.json()
                overlay_vix = body_vix["risk_overlay"]
                assert overlay_vix is not None
                assert overlay_vix["gating_passed"] is False
                assert overlay_vix["action"] == "NO_EDGE"
                assert overlay_vix["risk_gate_reason"] == "high_vix_gate"
                assert overlay_vix["vix_level"] == pytest.approx(27.5)

                # 3. Cold VIX cache -> succeeds with vix_level=None & zero network calls
                markets_routes._regime_cache = None
                r_cold = await client.get("/api/v1/signals/verdict/NVDA")
                assert r_cold.status_code == 200
                overlay_cold = r_cold.json()["risk_overlay"]
                assert overlay_cold is not None
                assert overlay_cold["vix_level"] is None
                assert overlay_cold["gating_passed"] is True
        finally:
            markets_routes._regime_cache = orig_regime_cache
            app.dependency_overrides.clear()

    @pytest.mark.asyncio
    async def test_live_verdict_hkex_cost_hurdle_40bps(
        self,
        verdict_db: AsyncConnection,
        monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        # 0.35% expected move < 0.80% (2x 40 bps HKEX round-trip friction) -> cost_hurdle_gate
        await _seed_alpha_panel_cards(
            verdict_db, "0700.HK", expected_move_pct=0.35, prob_up=0.62
        )

        async def _offline_llm() -> bool:
            return False

        monkeypatch.setattr(chief_strategist, "_is_verdict_llm_ready", _offline_llm)
        monkeypatch.setattr(chief_strategist, "_live_entry_price", lambda _s: (None, None))

        orig_regime_cache = markets_routes._regime_cache
        try:
            markets_routes._regime_cache = (
                time.time(),
                {"regime": "neutral", "vix_level": 17.0},
            )
            async with _make_async_client(verdict_db) as client:
                resp = await client.get("/api/v1/signals/verdict/700.hk")
                assert resp.status_code == 200
                body = resp.json()
                assert body["ticker"] == "0700.HK"
                overlay = body["risk_overlay"]
                assert overlay is not None
                assert overlay["market"] == "hk"
                assert overlay["round_trip_cost_bps"] == pytest.approx(40.0)
                assert overlay["gating_passed"] is False
                assert overlay["risk_gate_reason"] == "cost_hurdle_gate"
        finally:
            markets_routes._regime_cache = orig_regime_cache
            app.dependency_overrides.clear()
