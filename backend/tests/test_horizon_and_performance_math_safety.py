"""
Cycle 243 — Track 243B (EXACTLY 5 pytest tests):
Math safety hardening for `horizon.py` and `performance.py` plus local Ollama
tag $0.00 cost accounting in `performance._estimate_cost` and `summarize`.
"""

from __future__ import annotations

import math
from typing import Any

from app.services import horizon, performance


def _assert_all_floats_finite(obj: Any, path: str = "root") -> None:
    """Recursively verify that no float anywhere in a summary payload is NaN or Inf."""
    if isinstance(obj, bool) or obj is None:
        return
    if isinstance(obj, float):
        assert math.isfinite(obj), f"Non-finite float at {path}: {obj!r}"
        return
    if isinstance(obj, dict):
        for key, value in obj.items():
            _assert_all_floats_finite(value, f"{path}.{key}")
        return
    if isinstance(obj, (list, tuple)):
        for idx, item in enumerate(obj):
            _assert_all_floats_finite(item, f"{path}[{idx}]")


def test_horizon_scoring_guards_non_finite_and_bool_inputs() -> None:
    """neutral_band, is_correct, and strategy_return guard NaN, +/-Inf, and bool safely."""
    bad_inputs: list[Any] = [
        float("nan"),
        float("inf"),
        float("-inf"),
        True,
        False,
    ]

    for bad in bad_inputs:
        band = horizon.neutral_band(bad)
        assert math.isfinite(band)
        assert band == horizon.DEFAULT_NEUTRAL_BAND_PCT

        # Corrupt horizon_days falls back to HORIZON_TRADING_DAYS (5 -> cap 3.0)
        capped = horizon.neutral_band(10.0, horizon_days=bad)
        assert math.isfinite(capped)
        assert capped == 3.0

        for direction in ("BULLISH", "BUY", "BEARISH", "SELL", "NEUTRAL", "HOLD"):
            assert horizon.is_correct(direction, bad) is None
            assert horizon.strategy_return(direction, bad) is None

        # Corrupt band falls back cleanly to DEFAULT_NEUTRAL_BAND_PCT (2.0)
        assert horizon.is_correct("NEUTRAL", 1.5, band=bad) is True
        assert horizon.is_correct("NEUTRAL", 3.5, band=bad) is False

    # Non-positive horizon_days and band also fall back cleanly
    assert horizon.neutral_band(10.0, horizon_days=0) == 3.0
    assert horizon.neutral_band(10.0, horizon_days=-5) == 3.0
    assert horizon.is_correct("HOLD", 1.5, band=0.0) is True
    assert horizon.is_correct("HOLD", 2.5, band=-1.0) is False

    # Valid finite calls keep exact scoring semantics
    assert horizon.is_correct("BULLISH", 2.4) is True
    assert horizon.is_correct("BEARISH", -1.8) is True
    assert horizon.strategy_return("BUY", 2.4) == 2.4
    assert horizon.strategy_return("SELL", 2.4) == -2.4
    assert horizon.strategy_return("HOLD", 2.4) == 0.0


def test_wilson_interval_clamps_out_of_range_counts_and_matches_canonical_bounds() -> None:
    """wilson_interval clamps correct > n and correct < 0 cleanly and matches canonical (7, 10)."""
    over_lo, over_hi = horizon.wilson_interval(15, 10)
    exact_full_lo, exact_full_hi = horizon.wilson_interval(10, 10)
    assert math.isfinite(over_lo) and math.isfinite(over_hi)
    assert (over_lo, over_hi) == (exact_full_lo, exact_full_hi)
    assert 0.0 <= over_lo <= over_hi <= 1.0
    assert over_hi == 1.0

    under_lo, under_hi = horizon.wilson_interval(-5, 10)
    exact_zero_lo, exact_zero_hi = horizon.wilson_interval(0, 10)
    assert math.isfinite(under_lo) and math.isfinite(under_hi)
    assert (under_lo, under_hi) == (exact_zero_lo, exact_zero_hi)
    assert under_lo == 0.0
    assert 0.0 <= under_lo <= under_hi <= 1.0

    assert horizon.wilson_interval(0, 0) == (0.0, 0.0)
    assert horizon.wilson_interval(5, -4) == (0.0, 0.0)
    assert horizon.wilson_interval(True, False) == (0.0, 0.0)

    # Canonical Wilson score interval for (7, 10), z = 1.96
    lo, hi = horizon.wilson_interval(7, 10, z=1.96)
    p = 0.7
    z = 1.96
    z2 = z * z
    denom = 1.0 + z2 / 10.0
    centre = (p + z2 / 20.0) / denom
    margin = z * math.sqrt((p * (1.0 - p) + z2 / 40.0) / 10.0) / denom
    assert math.isclose(lo, centre - margin, rel_tol=1e-9, abs_tol=1e-9)
    assert math.isclose(hi, centre + margin, rel_tol=1e-9, abs_tol=1e-9)


def test_estimate_cost_prices_local_ollama_tags_preserves_cloud_and_rejects_unknown_or_zero() -> None:
    """_estimate_cost prices local Ollama tags at 0.0, preserves cloud rates, returns None for unknown/0 tokens."""
    for local_model in (
        "qwen3.5:9b",
        "qwen2.5:14b",
        "llama3.2:latest",
        "mistral:7b",
        "phi4:latest",
        "gemma3:12b",
        "ollama/qwen3:8b",
        "QWEN3.5:9B",
    ):
        cost = performance._estimate_cost(local_model, 20_000, 5_000)
        assert cost is not None, f"Expected 0.0 for local model {local_model}"
        assert cost == 0.0

    # Existing cloud price table entries remain exact
    gpt4o_cost = performance._estimate_cost("gpt-4o", 1_000_000, 1_000_000)
    assert gpt4o_cost is not None and math.isclose(gpt4o_cost, 12.5, rel_tol=1e-9)

    deepseek_cost = performance._estimate_cost("deepseek-chat", 1_000_000, 1_000_000)
    assert deepseek_cost is not None and math.isclose(deepseek_cost, 0.75, rel_tol=1e-9)

    gemini_cost = performance._estimate_cost("google/gemini-2.5-flash", 1_000_000, 1_000_000)
    assert gemini_cost is not None and math.isclose(gemini_cost, 0.5, rel_tol=1e-9)

    # Unknown non-local models and paid cloud prefixes with tags still return None
    for unknown_model in (
        "unknown-model",
        "custom-api-v1",
        "",
        "openrouter/meta-llama/llama-3.3-70b:free",
        "openai/o3-mini:latest",
        "google/gemma-2:27b",
    ):
        assert performance._estimate_cost(unknown_model, 10_000, 2_000) is None

    # Zero tokens always returns None
    assert performance._estimate_cost("qwen3.5:9b", 0, 0) is None
    assert performance._estimate_cost("ollama/qwen3:8b", 0, 0) is None
    assert performance._estimate_cost("gpt-4o", 0, 0) is None


def test_summarize_skips_non_finite_metrics_without_emitting_nan_or_inf() -> None:
    """summarize ignores NaN/Inf/bool in call metrics so no summary field becomes NaN/Inf."""
    calls = [
        # Clean scored house + analyst calls
        {
            "id": 1,
            "source": "house",
            "ticker": "NVDA",
            "agent_name": "House",
            "direction": "BUY",
            "conviction": 4,
            "change_pct": 4.0,
            "change_at_report": 2.0,
            "benchmark_return": 1.0,
            "excess_return": 3.0,
            "probability_up": 0.75,
            "expected_move_pct": 5.0,
            "correct": True,
            "created_at": "2026-12-01T10:00:00Z",
            "market": "us",
            "model": "qwen3.5:9b",
            "prompt_tokens": 12_000,
            "completion_tokens": 3_000,
        },
        {
            "id": 2,
            "source": "house",
            "ticker": "0700.HK",
            "agent_name": "House",
            "direction": "SELL",
            "conviction": 3,
            "change_pct": -2.0,
            "change_at_report": -1.5,
            "benchmark_return": 0.5,
            "excess_return": -2.5,
            "probability_up": 0.3,
            "expected_move_pct": -3.0,
            "correct": True,
            "created_at": "2026-12-08T10:00:00Z",
            "market": "hk",
            "model": "qwen3.5:9b",
            "prompt_tokens": 10_000,
            "completion_tokens": 2_500,
        },
        {
            "id": 3,
            "source": "house",
            "ticker": "MSFT",
            "agent_name": "House",
            "direction": "BUY",
            "conviction": 4,
            "change_pct": 1.0,
            "change_at_report": float("nan"),
            "benchmark_return": float("inf"),
            "excess_return": float("nan"),
            "probability_up": float("nan"),
            "expected_move_pct": float("-inf"),
            "confidence": True,
            "correct": True,
            "created_at": "2026-12-15T10:00:00Z",
            "market": "us",
            "model": "qwen3.5:9b",
            "prompt_tokens": 9_000,
            "completion_tokens": 2_000,
        },
        # Corrupt change_pct rows (NaN, Inf, bool) must be skipped completely
        {
            "id": 4,
            "source": "house",
            "ticker": "AAPL",
            "agent_name": "House",
            "direction": "BUY",
            "conviction": 4,
            "change_pct": float("nan"),
            "benchmark_return": 0.5,
            "probability_up": 0.8,
            "expected_move_pct": 2.0,
            "correct": True,
            "created_at": "2026-12-16T10:00:00Z",
            "market": "us",
            "model": "gpt-4o",
            "prompt_tokens": 5_000,
            "completion_tokens": 1_000,
        },
        {
            "id": 5,
            "source": "analyst",
            "ticker": "TSM",
            "agent_name": "Momentum Analyst",
            "direction": "BULLISH",
            "conviction": 3,
            "change_pct": float("inf"),
            "benchmark_return": float("-inf"),
            "probability_up": True,
            "expected_move_pct": False,
            "correct": True,
            "created_at": "2026-12-17T10:00:00Z",
            "market": "us",
            "model": "qwen3.5:9b",
            "prompt_tokens": 8_000,
            "completion_tokens": 2_000,
        },
        {
            "id": 6,
            "source": "analyst",
            "ticker": "9988.HK",
            "agent_name": "Value Analyst",
            "direction": "BULLISH",
            "conviction": 3,
            "change_pct": True,
            "correct": True,
            "created_at": "2026-12-18T10:00:00Z",
            "market": "hk",
            "model": "qwen3.5:9b",
            "prompt_tokens": 7_000,
            "completion_tokens": 1_500,
        },
    ]

    report = performance.summarize(calls)
    _assert_all_floats_finite(report)

    # Only the 3 calls with finite change_pct are scored
    assert report["counts"]["scored"] == 3
    assert report["counts"]["correct"] == 3
    # Followed returns: +4.0, +2.0 (SELL on -2%), +1.0 -> avg = 7/3 = 2.3333
    assert report["avg_followed_return_pct"] == round(7.0 / 3.0, 4)
    # Only the 2 calls with finite benchmark_return contribute: BUY (+4.0 - 1.0) = +3.0
    # and SELL -(-2.0 - 0.5) = +2.5 (corrected short-side excess alpha sign) -> avg 2.75
    assert report["avg_excess_followed_pct"] == 2.75
    assert report["baselines"]["benchmark_avg_pct"] == 0.75
    # Brier score uses only the 2 finite probability_up entries: ((0.75-1)^2 + (0.3-0)^2) / 2 = 0.07625
    assert report["brier_score"] == round(((0.75 - 1.0) ** 2 + (0.3 - 0.0) ** 2) / 2.0, 4)
    assert report["sharpe"] is not None and math.isfinite(report["sharpe"])


def test_summarize_computes_zero_usd_cost_for_all_local_ollama_scored_calls() -> None:
    """summarize returns exact 0.0 estimated_cost_usd and cost_per_correct_usd on local Ollama runs."""
    calls = [
        {
            "id": 101,
            "source": "analyst",
            "ticker": "NVDA",
            "agent_name": "Value Analyst",
            "direction": "BULLISH",
            "conviction": 4,
            "change_pct": 5.2,
            "correct": True,
            "created_at": "2026-12-10T10:00:00Z",
            "market": "us",
            "model": "qwen3.5:9b",
            "prompt_tokens": 14_000,
            "completion_tokens": 3_200,
        },
        {
            "id": 102,
            "source": "analyst",
            "ticker": "0700.HK",
            "agent_name": "Momentum Analyst",
            "direction": "BULLISH",
            "conviction": 4,
            "change_pct": 3.1,
            "correct": True,
            "created_at": "2026-12-11T10:00:00Z",
            "market": "hk",
            "model": "qwen3.5:9b",
            "prompt_tokens": 12_500,
            "completion_tokens": 2_800,
        },
        {
            "id": 103,
            "source": "analyst",
            "ticker": "MSFT",
            "agent_name": "Risk Analyst",
            "direction": "BEARISH",
            "conviction": 3,
            "change_pct": -2.4,
            "correct": True,
            "created_at": "2026-12-12T10:00:00Z",
            "market": "us",
            "model": "qwen3.5:9b",
            "prompt_tokens": 11_000,
            "completion_tokens": 2_400,
        },
        {
            "id": 104,
            "source": "analyst",
            "ticker": "9988.HK",
            "agent_name": "Supply Chain Analyst",
            "direction": "BULLISH",
            "conviction": 3,
            "change_pct": -1.5,
            "correct": False,
            "created_at": "2026-12-13T10:00:00Z",
            "market": "hk",
            "model": "qwen3.5:9b",
            "prompt_tokens": 13_000,
            "completion_tokens": 2_600,
        },
    ]

    report = performance.summarize(calls)
    _assert_all_floats_finite(report)

    assert report["counts"]["scored"] == 4
    assert report["counts"]["correct"] == 3
    assert report["hit_rate"] == 0.75
    assert report["estimated_cost_usd"] is not None
    assert report["estimated_cost_usd"] == 0.0
    assert report["cost_per_correct_usd"] is not None
    assert report["cost_per_correct_usd"] == 0.0
