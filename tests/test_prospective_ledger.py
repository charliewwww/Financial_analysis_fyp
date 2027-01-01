"""Comprehensive unit tests for Track 2 Frozen Prospective Weekly Walk-Forward Ledger.

Covers:
  - freeze-week (sealed snapshot, immutable provenance, prompt packet export,
    HKEX currency normalization, overwrite/future-date guards, latest completed
    trading date detection)
  - record-predictions (full-desk 4-specialist House verdict via _rule_based_verdict,
    single-llm parsing, schema & inputs_sha256 validation, duplicate rejection &
    batch atomicity, anti-backdating, zero silent error censoring)
  - verify-integrity (single-char tamper detection on snapshots, ledger.jsonl,
    settlements.jsonl; chain break cascading; line deletion/reordering; backdating)
  - settle (strict pending guard for unfinished horizons, defensive lookahead guard,
    idempotency, immutable ledger.jsonl, next_open + 2800.HK -> ^HSI fallback,
    horizon.is_correct / excess_strategy_return / 15 bps US & 40 bps HKEX frictions)
  - report & CLI exit codes (pending state, matured scorecard, corrupted state)
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd
import pytest

from evals import prospective_ledger as pl
from app.core.builtin_agents import BUILTIN_AGENTS
from data_sources import price_horizon


# ── Helpers & Fixtures ──────────────────────────────────────────────

def _mock_pit_snapshot(ticker: str, as_of_date: str) -> dict[str, Any]:
    is_hk = ticker.upper().endswith(".HK")
    price = 349.0 if is_hk else 135.25
    # Intentionally mimic get_stock_snapshot PIT quirk ("USD" default on .HK)
    return {
        "news": [
            {
                "title": f"{ticker} weekly update",
                "source": "ArchiveWire",
                "link": "",
                "published": as_of_date,
                "summary": f"{ticker} traded steadily into {as_of_date}.",
                "relevance": "point-in-time",
                "source_url": "",
                "aggregator": "",
            }
        ],
        "prices": [
            {
                "ticker": ticker,
                "price": price,
                "change_1w_pct": 1.8 if not is_hk else -1.2,
                "change_1m_pct": 4.5 if not is_hk else 2.1,
                "volume": 12_000_000,
                "currency": "USD",
                "error": None,
            }
        ],
        "technicals": [
            {
                "ticker": ticker,
                "error": None,
                "current_price": price,
                "sma_20": round(price * 0.98, 2),
                "sma_50": round(price * 0.95, 2),
                "above_sma_20": True,
                "above_sma_50": True,
                "rsi_14": 56.4,
                "macd_line": 1.2,
                "macd_signal": 0.9,
                "macd_histogram": 0.3,
                "macd_bullish": True,
                "bb_position": 0.62,
                "volume_ratio": 1.15,
                "volume_zscore": 0.4,
                "support_level": round(price * 0.93, 2),
                "resistance_level": round(price * 1.04, 2),
                "52w_low": round(price * 0.72, 2),
                "52w_high": round(price * 1.12, 2),
                "pct_from_52w_high": -10.5,
                "change_5d_pct": 1.8,
                "change_10d_pct": 2.9,
                "change_20d_pct": 4.5,
                "volatility_20d": 1.8,
                "atr_14": round(price * 0.025, 2),
                "up_week_rate": 0.54,
                "typical_week_move_pct": 2.4,
                "benchmark": "^HSI" if is_hk else "SPY",
                "excess_5d_pct": 0.6,
                "excess_21d_pct": 1.4,
                "excess_63d_pct": 3.1,
                "summary": "RSI=56.4 | MACD: BULLISH crossover | Above 50-SMA (uptrend)",
            }
        ],
        "filings": [],
        "macro": {},
        "context": [],
    }


def _make_specialist_response(
    ticker: str,
    signal: str,
    conviction: int,
    prob_up: float,
    exp_move: float,
    stance: str = "BUY",
) -> str:
    payload = {
        "signal": signal,
        "conviction": conviction,
        "probability_up": prob_up,
        "expected_move_pct": exp_move,
        "horizon_days": 5,
        "catalyst": f"{ticker} technical setup",
        "risk": "Macro reversal",
        "invalidation_price": 120.0,
        "horizons": {
            "short": {
                "window": "5 trading days",
                "stance": stance,
                "conviction": conviction,
                "why": "Short-term momentum alignment",
                "invalidated_if": "Breaks SMA20",
            },
            "medium": {
                "window": "1-3 months",
                "stance": "HOLD",
                "conviction": 2,
                "why": "Balanced setup",
                "invalidated_if": "Guidance cut",
            },
            "long": {
                "window": "6-12 months",
                "stance": "NO_EDGE",
                "conviction": 1,
                "why": "No PIT filings",
                "invalidated_if": "N/A",
            },
        },
    }
    return (
        f"## SIGNAL CARD\n"
        f"Signal: {signal}\n"
        f"Conviction: {conviction}/5\n"
        f"One-line thesis: {ticker} shows a clear {signal.lower()} weekly setup.\n"
        f"Key catalyst: {ticker} technical setup.\n"
        f"Invalidation risk: Macro reversal.\n"
        f"Supply-chain ripple: none verified\n"
        f"Decision note: Monitor next-open follow-through.\n\n"
        f"```json\n{json.dumps(payload)}\n```"
    )


def _make_single_llm_response(
    ticker: str,
    signal: str,
    conviction: int,
    prob_up: float,
    exp_move: float,
) -> str:
    payload = {
        "signal": signal,
        "conviction": conviction,
        "probability_up": prob_up,
        "expected_move_pct": exp_move,
        "horizon_days": 5,
        "catalyst": f"{ticker} frozen snapshot trend",
        "risk": "Volatility expansion",
    }
    return (
        f"{ticker} single-pass evaluation cites the frozen snapshot only.\n\n"
        f"```json\n{json.dumps(payload)}\n```"
    )


def _make_full_desk_block(
    ticker: str,
    specs: list[tuple[str, int, float, float, str]],
) -> dict[str, Any]:
    assert len(specs) == len(BUILTIN_AGENTS)
    return {
        "specialists": [
            {
                "agent_name": agent.name,
                "raw_response": _make_specialist_response(
                    ticker, sig, conv, prob, exp, stance
                ),
            }
            for agent, (sig, conv, prob, exp, stance) in zip(BUILTIN_AGENTS, specs)
        ]
    }


def _patch_pit(monkeypatch: pytest.MonkeyPatch) -> None:
    def _fake_fetch(tickers: list[str], sector_dict: dict, as_of_date: str) -> dict:
        assert len(tickers) == 1
        return _mock_pit_snapshot(tickers[0], as_of_date)

    monkeypatch.setattr(pl, "fetch_point_in_time", _fake_fetch)


# ── 1. freeze-week & Latest Completed Date Detection ────────────────

def test_freeze_week_seals_snapshot_and_exports_packet(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_pit(monkeypatch)
    ledger_dir = tmp_path / "ledger"
    packet_path = tmp_path / "week1_packet.json"

    res = pl.freeze_week(
        as_of_date="2026-11-20",
        tickers=["NVDA", "700.HK"],  # verify canonicalization 700.HK -> 0700.HK
        ledger_dir=ledger_dir,
        packet_out=packet_path,
    )

    assert res["as_of_date"] == "2026-11-20"
    assert res["tickers"] == ["NVDA", "0700.HK"]
    snap_path = ledger_dir / "snapshots" / "week_2026-11-20_inputs.json"
    assert snap_path.exists()
    assert packet_path.exists()

    snap = json.loads(snap_path.read_text(encoding="utf-8"))
    assert snap["provenance"]["model_id"] == "gemini-helium-medium"
    assert snap["provenance"]["temperature"] == 0.0
    assert snap["provenance"]["execution"] == "next_open"
    assert snap["provenance"]["use_lessons"] is False
    assert snap["provenance"]["use_hk_total_return_bench"] is True
    assert len(snap["provenance"]["prompt_sha256"]) == 16
    assert len(snap["inputs_sha256"]) == 64
    assert len(snap["snapshot_sha256"]) == 64
    assert snap["inputs"]["0700.HK"]["pit_snapshot"]["prices"][0]["currency"] == "HKD"
    assert snap["inputs"]["NVDA"]["pit_snapshot"]["prices"][0]["currency"] == "USD"

    # Prompt packet structure: 4 built-in specialists + single-llm, zero ground truth
    packet = json.loads(packet_path.read_text(encoding="utf-8"))
    assert packet["inputs_sha256"] == snap["inputs_sha256"]
    assert packet["snapshot_sha256"] == snap["snapshot_sha256"]
    assert len(packet["cells"]) == 2
    for cell in packet["cells"]:
        spec_names = [s["agent_name"] for s in cell["full_desk"]["specialists"]]
        assert spec_names == [a.name for a in BUILTIN_AGENTS]
        assert cell["single_llm"]["system_prompt"] == pl.SINGLE_LLM_SYSTEM
        assert "FROZEN POINT-IN-TIME SNAPSHOT" in cell["single_llm"]["user_prompt"]
        assert "actual_direction" not in json.dumps(cell)
        assert "forward_return" not in json.dumps(cell)
    # HKEX currency guardrail present in 0700.HK full-desk user prompt
    hk_cell = next(c for c in packet["cells"] if c["ticker"] == "0700.HK")
    assert "HK$" in hk_cell["full_desk"]["specialists"][0]["user_prompt"]

    # Overwrite refused by default
    with pytest.raises(FileExistsError):
        pl.freeze_week(
            as_of_date="2026-11-20",
            tickers=["NVDA", "0700.HK"],
            ledger_dir=ledger_dir,
        )

    # Future as_of_date rejected
    with pytest.raises(ValueError, match="future"):
        pl.freeze_week(
            as_of_date="2099-12-31",
            tickers=["NVDA"],
            ledger_dir=ledger_dir,
        )

    # Verify clean integrity on snapshot-only state
    ver = pl.verify_integrity(ledger_dir=ledger_dir)
    assert ver["ok"] is True
    assert ver["snapshots_checked"] == 1
    assert ver["predictions_checked"] == 0
    assert ver["settlements_checked"] == 0


def test_detect_latest_completed_trading_date_excludes_intraday_bar(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import yfinance as yf

    class _FakeTicker:
        def __init__(self, symbol: str):
            self.symbol = symbol

        def history(self, period: str = "15d", auto_adjust: bool = True) -> pd.DataFrame:
            idx = pd.to_datetime(["2026-12-29", "2026-12-30", "2026-12-31"])
            return pd.DataFrame({"Open": [100.0, 101.0, 102.0], "Close": [101.0, 102.0, 103.0]}, index=idx)

    monkeypatch.setattr(yf, "Ticker", _FakeTicker)

    # At 16:00 UTC on 2026-12-31 (11:00 EST — US market open; 00:00 HKT Jan 1 — HKEX closed):
    # NVDA's 2026-12-31 bar is intraday/incomplete, so latest completed across both is 2026-12-30.
    midday_us = datetime(2026, 12, 31, 16, 0, tzinfo=timezone.utc)
    assert pl.detect_latest_completed_trading_date(["NVDA", "0700.HK"], now_utc=midday_us) == "2026-12-30"

    # At 23:00 UTC on 2026-12-31 (18:00 EST — US closed; HKEX closed): 2026-12-31 is completed.
    post_close = datetime(2026, 12, 31, 23, 0, tzinfo=timezone.utc)
    assert pl.detect_latest_completed_trading_date(["NVDA", "0700.HK"], now_utc=post_close) == "2026-12-31"


# ── 2. record-predictions, House Verdict & Duplicate Rejection ──────

def test_record_predictions_house_verdict_and_duplicate_rejection(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_pit(monkeypatch)
    ledger_dir = tmp_path / "ledger"
    frozen = pl.freeze_week(
        as_of_date="2026-11-20",
        tickers=["NVDA", "0700.HK"],
        ledger_dir=ledger_dir,
    )

    payload = {
        "as_of_date": "2026-11-20",
        "inputs_sha256": frozen["inputs_sha256"],
        "model_id": "gemini-helium-medium",
        "temperature": 0.0,
        "execution": "next_open",
        "predictions": [
            {
                "ticker": "NVDA",
                # 3 BULLISH (c=4,4,3 -> weight 11) vs 1 BEARISH (c=2 -> weight 2) => BUY
                "full_desk": _make_full_desk_block(
                    "NVDA",
                    [
                        ("BULLISH", 4, 0.72, 3.0, "BUY"),
                        ("BULLISH", 4, 0.68, 2.2, "BUY"),
                        ("BULLISH", 3, 0.62, 1.8, "BUY"),
                        ("BEARISH", 2, 0.40, -1.0, "AVOID"),
                    ],
                ),
                "single_llm": {
                    "raw_response": _make_single_llm_response("NVDA", "BULLISH", 4, 0.66, 2.1)
                },
            },
            {
                "ticker": "700.HK",  # canonicalizes to 0700.HK
                # 3 BEARISH + 1 NEUTRAL => SELL
                "full_desk": _make_full_desk_block(
                    "0700.HK",
                    [
                        ("BEARISH", 4, 0.30, -2.5, "AVOID"),
                        ("BEARISH", 3, 0.35, -1.8, "AVOID"),
                        ("BEARISH", 3, 0.38, -1.5, "AVOID"),
                        ("NEUTRAL", 2, 0.50, 0.0, "HOLD"),
                    ],
                ),
                "single_llm": {
                    "raw_response": _make_single_llm_response("0700.HK", "NO_EDGE", 1, 0.50, 0.0)
                },
            },
        ],
    }

    rec = pl.record_predictions(payload, ledger_dir=ledger_dir)
    assert rec["appended_count"] == 4
    assert rec["total_ledger_entries"] == 4

    rows = [
        json.loads(line)
        for line in (ledger_dir / "ledger.jsonl").read_text(encoding="utf-8").splitlines()
    ]
    assert [r["seq"] for r in rows] == [1, 2, 3, 4]
    assert rows[0]["prev_hash"] == pl.GENESIS_HASH
    assert rows[1]["prev_hash"] == rows[0]["entry_sha256"]
    assert rows[2]["prev_hash"] == rows[1]["entry_sha256"]
    assert rows[3]["prev_hash"] == rows[2]["entry_sha256"]

    # Check deterministic House verdicts & single-llm calls
    nvda_desk = rows[0]
    assert nvda_desk["ticker"] == "NVDA"
    assert nvda_desk["mode"] == "full-desk"
    assert nvda_desk["predicted_direction"] == "BUY"
    assert nvda_desk["house_verdict"]["agreement"] == "split"
    assert len(nvda_desk["specialist_votes"]) == 4

    nvda_single = rows[1]
    assert nvda_single["mode"] == "single-llm"
    assert nvda_single["predicted_direction"] == "BULLISH"

    hk_desk = rows[2]
    assert hk_desk["ticker"] == "0700.HK"
    assert hk_desk["predicted_direction"] == "SELL"
    assert hk_desk["house_verdict"]["agreement"] == "aligned"

    hk_single = rows[3]
    assert hk_single["ticker"] == "0700.HK"
    assert hk_single["predicted_direction"] == "NO_EDGE"

    # Re-freezing week with existing predictions is unconditionally forbidden even with overwrite=True
    with pytest.raises(pl.ImmutableLedgerError):
        pl.freeze_week(
            as_of_date="2026-11-20",
            tickers=["NVDA", "0700.HK"],
            ledger_dir=ledger_dir,
            overwrite=True,
        )

    # Duplicate (as_of_date, ticker, mode, model_id) rejected atomically (even with 700.HK alias)
    ledger_bytes_before = (ledger_dir / "ledger.jsonl").read_bytes()
    with pytest.raises(pl.DuplicatePredictionError):
        pl.record_predictions(payload, ledger_dir=ledger_dir)
    assert (ledger_dir / "ledger.jsonl").read_bytes() == ledger_bytes_before

    # Partial batch where second entry is duplicate must NOT partially write the first entry
    mixed_batch = {
        "as_of_date": "2026-11-20",
        "inputs_sha256": frozen["inputs_sha256"],
        "model_id": "gemini-helium-medium",
        "predictions": [
            {
                "ticker": "0700.HK",
                "mode": "single-llm",
                "raw_response": _make_single_llm_response("0700.HK", "BULLISH", 3, 0.6, 1.5),
            }
        ],
    }
    with pytest.raises(pl.DuplicatePredictionError):
        pl.record_predictions(mixed_batch, ledger_dir=ledger_dir)
    assert (ledger_dir / "ledger.jsonl").read_bytes() == ledger_bytes_before

    # Different model_id on the same week is allowed cleanly (also verify flat dict/string Phase-2 format)
    other_model_payload = {
        "as_of_date": "2026-11-20",
        "inputs_sha256": frozen["inputs_sha256"],
        "model_id": "alt-model-v1",
        "predictions": [
            {
                "ticker": "NVDA",
                "full_desk": {
                    a.name: _make_specialist_response("NVDA", "BULLISH", 3, 0.62, 1.5, "BUY")
                    for a in BUILTIN_AGENTS
                },
                "single_llm": _make_single_llm_response("NVDA", "NEUTRAL", 2, 0.50, 0.2),
            }
        ],
    }
    rec2 = pl.record_predictions(other_model_payload, ledger_dir=ledger_dir)
    assert rec2["appended_count"] == 2
    assert rec2["total_ledger_entries"] == 6

    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True


def test_record_predictions_rejects_bad_hash_incomplete_bench_and_backdating(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_pit(monkeypatch)
    ledger_dir = tmp_path / "ledger"
    frozen = pl.freeze_week(
        as_of_date="2026-11-20",
        tickers=["NVDA"],
        ledger_dir=ledger_dir,
    )

    # Wrong inputs_sha256
    with pytest.raises(pl.LedgerError, match="inputs_sha256 mismatch"):
        pl.record_predictions(
            {
                "as_of_date": "2026-11-20",
                "inputs_sha256": "f" * 64,
                "model_id": "gemini-helium-medium",
                "predictions": [
                    {"ticker": "NVDA", "mode": "single-llm", "raw_response": _make_single_llm_response("NVDA", "BULLISH", 3, 0.6, 1.0)}
                ],
            },
            ledger_dir=ledger_dir,
        )

    # Incomplete full-desk bench (missing Risk Analyst)
    with pytest.raises(pl.LedgerError, match="Incomplete full-desk"):
        pl.record_predictions(
            {
                "as_of_date": "2026-11-20",
                "inputs_sha256": frozen["inputs_sha256"],
                "model_id": "gemini-helium-medium",
                "predictions": [
                    {
                        "ticker": "NVDA",
                        "mode": "full-desk",
                        "specialists": [
                            {"agent_name": a.name, "raw_response": _make_specialist_response("NVDA", "BULLISH", 3, 0.6, 1.0)}
                            for a in BUILTIN_AGENTS[:3]
                        ],
                    }
                ],
            },
            ledger_dir=ledger_dir,
        )

    # Unknown ticker not in snapshot
    with pytest.raises(pl.LedgerError, match="not in sealed snapshot"):
        pl.record_predictions(
            {
                "as_of_date": "2026-11-20",
                "inputs_sha256": frozen["inputs_sha256"],
                "model_id": "gemini-helium-medium",
                "predictions": [
                    {"ticker": "TSLA", "mode": "single-llm", "raw_response": _make_single_llm_response("TSLA", "BULLISH", 3, 0.6, 1.0)}
                ],
            },
            ledger_dir=ledger_dir,
        )

    # Backdated recorded_at_utc (< snapshot created_at_utc)
    with pytest.raises(pl.LedgerError, match="Backdating rejected"):
        pl.record_predictions(
            {
                "as_of_date": "2026-11-20",
                "inputs_sha256": frozen["inputs_sha256"],
                "model_id": "gemini-helium-medium",
                "predictions": [
                    {"ticker": "NVDA", "mode": "single-llm", "raw_response": _make_single_llm_response("NVDA", "BULLISH", 3, 0.6, 1.0)}
                ],
            },
            ledger_dir=ledger_dir,
            recorded_at_utc="2020-01-01T00:00:00+00:00",
        )


def test_record_predictions_preserves_unparsed_without_silent_censoring(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_pit(monkeypatch)
    ledger_dir = tmp_path / "ledger"
    frozen = pl.freeze_week(
        as_of_date="2026-11-20",
        tickers=["NVDA"],
        ledger_dir=ledger_dir,
    )

    pl.record_predictions(
        {
            "as_of_date": "2026-11-20",
            "inputs_sha256": frozen["inputs_sha256"],
            "model_id": "gemini-helium-medium",
            "predictions": [
                {
                    "ticker": "NVDA",
                    "mode": "single-llm",
                    "raw_response": "Garbled response without any valid decision JSON.",
                }
            ],
        },
        ledger_dir=ledger_dir,
    )
    row = json.loads((ledger_dir / "ledger.jsonl").read_text(encoding="utf-8").strip())
    assert row["unparsed"] is True
    assert row["predicted_direction"] is None
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True


def test_parse_model_response_rejects_refusal_prose_without_structured_signal(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    # Refusal / error prose mentioning directional words must remain unparsed (never a live trade)
    refusal = "Error: unable to determine whether the stock is bullish or bearish because data failed to load."
    parsed = pl._parse_model_response(refusal)
    assert parsed["direction"] is None
    assert parsed["unparsed"] is True
    assert parsed["conviction"] is None

    negated = "Data unavailable; we cannot buy, sell, or hold without valid snapshot prices."
    parsed_neg = pl._parse_model_response(negated)
    assert parsed_neg["direction"] is None
    assert parsed_neg["unparsed"] is True

    # Explicit labeled header lines (Signal: / Action: / Verdict:) still parse cleanly without JSON
    assert pl._parse_model_response("## SIGNAL CARD\nSignal: BEARISH\nConviction: 4/5")["direction"] == "BEARISH"
    assert pl._parse_model_response("**Action:** BUY\nShort-term momentum breakout.")["direction"] == "BULLISH"
    assert pl._parse_model_response("- Verdict: NO_EDGE\nInsufficient evidence.")["direction"] == "NO_EDGE"

    # End-to-end ledger check: refusal prose in both full-desk and single-llm records unparsed=True
    _patch_pit(monkeypatch)
    ledger_dir = tmp_path / "ledger"
    frozen = pl.freeze_week(as_of_date="2026-11-20", tickers=["NVDA"], ledger_dir=ledger_dir)
    pl.record_predictions(
        {
            "as_of_date": "2026-11-20",
            "inputs_sha256": frozen["inputs_sha256"],
            "model_id": "gemini-helium-medium",
            "predictions": [
                {
                    "ticker": "NVDA",
                    "full_desk": {a.name: refusal for a in BUILTIN_AGENTS},
                    "single_llm": refusal,
                }
            ],
        },
        ledger_dir=ledger_dir,
    )
    rows = [json.loads(line) for line in (ledger_dir / "ledger.jsonl").read_text(encoding="utf-8").splitlines()]
    assert len(rows) == 2
    for row in rows:
        assert row["unparsed"] is True
        assert row["predicted_direction"] is None
    assert rows[0]["unparsed_specialists"] == 4
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True


# ── 3. Tamper-Evident Hash Chain Detection ──────────────────────────

def test_verify_integrity_detects_single_char_mutation_in_ledger_snapshot_and_settlements(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_pit(monkeypatch)
    ledger_dir = tmp_path / "ledger"
    frozen = pl.freeze_week(
        as_of_date="2026-11-20",
        tickers=["NVDA"],
        ledger_dir=ledger_dir,
    )
    pl.record_predictions(
        {
            "as_of_date": "2026-11-20",
            "inputs_sha256": frozen["inputs_sha256"],
            "model_id": "gemini-helium-medium",
            "predictions": [
                {
                    "ticker": "NVDA",
                    "full_desk": _make_full_desk_block(
                        "NVDA",
                        [
                            ("BULLISH", 4, 0.70, 2.5, "BUY"),
                            ("BULLISH", 3, 0.65, 2.0, "BUY"),
                            ("BULLISH", 3, 0.60, 1.5, "BUY"),
                            ("NEUTRAL", 2, 0.50, 0.0, "HOLD"),
                        ],
                    ),
                    "single_llm": {
                        "raw_response": _make_single_llm_response("NVDA", "BULLISH", 4, 0.68, 2.0)
                    },
                }
            ],
        },
        ledger_dir=ledger_dir,
    )

    # Settle cleanly first so we can test tampering on ALL 3 artifacts
    monkeypatch.setattr(
        pl,
        "close_at_horizon",
        lambda ticker, as_of, trading_days=5, execution="next_open", use_hk_total_return_bench=True: {
            "price_at": 136.0,
            "price": 141.44,
            "change_pct": 4.0,
            "benchmark_ticker": "SPY",
            "benchmark_return_pct": 1.0,
            "excess_return_pct": 3.0,
            "realized_vol_pct": 3.2,
            "resolution_status": "resolved",
            "entry_date": "2026-11-23",
            "settled_on": "2026-12-01",
        },
    )
    pl.settle(ledger_dir=ledger_dir)
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True

    # (A) Mutate 1 character in ledger.jsonl row 1 ("BUY" -> "BUZ")
    lpath = ledger_dir / "ledger.jsonl"
    orig_ledger = lpath.read_text(encoding="utf-8")
    tampered_ledger = orig_ledger.replace('"predicted_direction":"BUY"', '"predicted_direction":"BUZ"', 1)
    assert tampered_ledger != orig_ledger
    lpath.write_text(tampered_ledger, encoding="utf-8")

    ver_tampered = pl.verify_integrity(ledger_dir=ledger_dir)
    assert ver_tampered["ok"] is False
    assert any("ledger.jsonl:1: entry_sha256 mismatch" in e for e in ver_tampered["errors"])
    assert any("ledger.jsonl:2: prev_hash chain break" in e for e in ver_tampered["errors"])

    # Refuses to settle or record onto tampered ledger
    with pytest.raises(pl.IntegrityError):
        pl.settle(ledger_dir=ledger_dir)

    # Restore ledger.jsonl
    lpath.write_text(orig_ledger, encoding="utf-8")
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True

    # (B) Mutate 1 character in sealed snapshot (135.25 -> 135.26)
    spath = ledger_dir / "snapshots" / "week_2026-11-20_inputs.json"
    orig_snap = spath.read_text(encoding="utf-8")
    tampered_snap = orig_snap.replace("135.25", "135.26", 1)
    assert tampered_snap != orig_snap
    spath.write_text(tampered_snap, encoding="utf-8")

    ver_snap = pl.verify_integrity(ledger_dir=ledger_dir)
    assert ver_snap["ok"] is False
    assert any("inputs_sha256 mismatch" in e for e in ver_snap["errors"])

    # Restore snapshot
    spath.write_text(orig_snap, encoding="utf-8")
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True

    # (C) Mutate 1 character in settlements.jsonl ("change_pct":4.0 -> "change_pct":4.1)
    stpath = ledger_dir / "settlements.jsonl"
    orig_settle = stpath.read_text(encoding="utf-8")
    tampered_settle = orig_settle.replace('"change_pct":4.0', '"change_pct":4.1', 1)
    assert tampered_settle != orig_settle
    stpath.write_text(tampered_settle, encoding="utf-8")

    ver_settle = pl.verify_integrity(ledger_dir=ledger_dir)
    assert ver_settle["ok"] is False
    assert any("settlements.jsonl:1: entry_sha256 mismatch" in e for e in ver_settle["errors"])
    assert any("settlements.jsonl:2: prev_hash chain break" in e for e in ver_settle["errors"])

    # Restore settlements.jsonl and verify PASS
    stpath.write_text(orig_settle, encoding="utf-8")
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True


# ── 4. Idempotent Settlement, Pending Guard & HKEX 2800.HK -> ^HSI ──

def test_settle_pending_guard_idempotency_and_hkex_benchmark_fallback(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_pit(monkeypatch)
    ledger_dir = tmp_path / "ledger"
    frozen = pl.freeze_week(
        as_of_date="2026-11-20",
        tickers=["NVDA", "0700.HK"],
        ledger_dir=ledger_dir,
    )
    pl.record_predictions(
        {
            "as_of_date": "2026-11-20",
            "inputs_sha256": frozen["inputs_sha256"],
            "model_id": "gemini-helium-medium",
            "predictions": [
                {
                    "ticker": "NVDA",
                    "full_desk": _make_full_desk_block(
                        "NVDA",
                        [
                            ("BULLISH", 4, 0.72, 3.0, "BUY"),
                            ("BULLISH", 4, 0.68, 2.0, "BUY"),
                            ("BULLISH", 3, 0.62, 1.5, "BUY"),
                            ("NEUTRAL", 2, 0.50, 0.0, "HOLD"),
                        ],
                    ),
                    "single_llm": {
                        "raw_response": _make_single_llm_response("NVDA", "NEUTRAL", 2, 0.50, 0.1)
                    },
                },
                {
                    "ticker": "0700.HK",
                    "full_desk": _make_full_desk_block(
                        "0700.HK",
                        [
                            ("BEARISH", 4, 0.30, -2.5, "AVOID"),
                            ("BEARISH", 4, 0.32, -2.0, "AVOID"),
                            ("BEARISH", 3, 0.36, -1.5, "AVOID"),
                            ("NEUTRAL", 2, 0.50, 0.0, "HOLD"),
                        ],
                    ),
                    "single_llm": {
                        "raw_response": _make_single_llm_response("0700.HK", "NO_EDGE", 1, 0.50, 0.0)
                    },
                },
            ],
        },
        ledger_dir=ledger_dir,
    )

    ledger_bytes_initial = (ledger_dir / "ledger.jsonl").read_bytes()

    # Phase A: Unfinished horizon -> close_at_horizon returns None -> strictly pending!
    monkeypatch.setattr(pl, "close_at_horizon", lambda *args, **kwargs: None)
    s_pending = pl.settle(ledger_dir=ledger_dir)
    assert s_pending["newly_settled"] == 0
    assert s_pending["total_settled"] == 0
    assert s_pending["still_pending"] == 4
    assert not (ledger_dir / "settlements.jsonl").exists()

    # Phase B: Defensive lookahead guard (entry_date == as_of_date under next_open -> rejected / kept pending)
    monkeypatch.setattr(
        pl,
        "close_at_horizon",
        lambda *args, **kwargs: {
            "price_at": 135.0,
            "price": 140.0,
            "change_pct": 3.7,
            "benchmark_ticker": "SPY",
            "benchmark_return_pct": 1.0,
            "excess_return_pct": 2.7,
            "realized_vol_pct": 3.0,
            "resolution_status": "resolved",
            "entry_date": "2026-11-20",  # NOT strictly > as_of_date!
            "settled_on": "2026-11-27",
        },
    )
    s_bad_window = pl.settle(ledger_dir=ledger_dir)
    assert s_bad_window["newly_settled"] == 0
    assert s_bad_window["still_pending"] == 4

    # Phase C: Matured real close_at_horizon via mocked price_horizon._history
    # Test BOTH next_open execution AND 2800.HK -> ^HSI fallback when 2800.HK is empty!
    monkeypatch.setattr(pl, "close_at_horizon", price_horizon.close_at_horizon)

    dates = pd.bdate_range("2026-11-02", periods=22)  # covers <= 2026-11-20 and >= 6 sessions after
    cutoff_pos = list(dates.date).index(datetime(2026, 11, 20).date())
    entry_pos = cutoff_pos + 1  # next_open: 2026-11-23
    exit_pos = entry_pos + 5    # 5 trading days later: 2026-11-30

    def _make_series(base: float, entry_open: float, exit_open: float) -> pd.DataFrame:
        opens = [base] * len(dates)
        closes = [base] * len(dates)
        opens[entry_pos] = entry_open
        opens[exit_pos] = exit_open
        # Give closes distinct non-zero daily variance so realized_vol_pct is realistic
        for i in range(cutoff_pos + 1):
            closes[i] = base * (1.0 + (0.006 if i % 2 == 0 else -0.005))
        return pd.DataFrame({"Open": opens, "Close": closes}, index=dates)

    nvda_df = _make_series(135.0, entry_open=100.0, exit_open=104.0)      # +4.0%
    spy_df = _make_series(500.0, entry_open=500.0, exit_open=505.0)       # +1.0%
    hk_df = _make_series(350.0, entry_open=200.0, exit_open=194.0)        # -3.0%
    hsi_df = _make_series(20000.0, entry_open=20000.0, exit_open=19800.0) # -1.0%

    history_calls: list[str] = []

    def _fake_history(ticker: str, start: str, end: str) -> pd.DataFrame:
        history_calls.append(ticker)
        if ticker == "NVDA":
            return nvda_df
        if ticker == "SPY":
            return spy_df
        if ticker == "0700.HK":
            return hk_df
        if ticker == "2800.HK":
            # Force fallback from 2800.HK -> ^HSI
            return pd.DataFrame()
        if ticker == "^HSI":
            return hsi_df
        return pd.DataFrame()

    monkeypatch.setattr(price_horizon, "_history", _fake_history)

    s_matured = pl.settle(ledger_dir=ledger_dir)
    assert s_matured["newly_settled"] == 4
    assert s_matured["total_settled"] == 4
    assert s_matured["still_pending"] == 0

    # Verify 2800.HK was tried first before falling back to ^HSI
    assert "2800.HK" in history_calls
    assert "^HSI" in history_calls
    assert history_calls.index("2800.HK") < history_calls.index("^HSI")

    # Verify ledger.jsonl was NEVER mutated
    assert (ledger_dir / "ledger.jsonl").read_bytes() == ledger_bytes_initial

    settlements = [
        json.loads(line)
        for line in (ledger_dir / "settlements.jsonl").read_text(encoding="utf-8").splitlines()
    ]
    assert len(settlements) == 4
    by_id = {s["prediction_entry_id"]: s for s in settlements}

    # NVDA full-desk: BUY on +4.0% vs SPY +1.0%, 15 bps US friction
    nvda_desk_s = by_id["2026-11-20__NVDA__full-desk__gemini-helium-medium"]
    assert nvda_desk_s["entry_date"] == "2026-11-23"
    assert nvda_desk_s["settled_on"] == "2026-11-30"
    assert nvda_desk_s["benchmark_ticker"] == "SPY"
    assert nvda_desk_s["change_pct"] == pytest.approx(4.0, abs=1e-4)
    assert nvda_desk_s["benchmark_return_pct"] == pytest.approx(1.0, abs=1e-4)
    assert nvda_desk_s["correct"] is True
    assert nvda_desk_s["round_trip_cost_bps"] == 15.0
    assert nvda_desk_s["gross_strategy_return_pct"] == pytest.approx(4.0, abs=1e-4)
    assert nvda_desk_s["net_strategy_return_pct"] == pytest.approx(3.85, abs=1e-4)
    assert nvda_desk_s["excess_strategy_return_pct"] == pytest.approx(3.0, abs=1e-4)
    assert nvda_desk_s["net_excess_strategy_return_pct"] == pytest.approx(2.85, abs=1e-4)

    # NVDA single-llm: NEUTRAL on +4.0% (outside neutral band <= 3%) => MISS, 0% strategy return
    nvda_single_s = by_id["2026-11-20__NVDA__single-llm__gemini-helium-medium"]
    assert nvda_single_s["correct"] is False
    assert nvda_single_s["gross_strategy_return_pct"] == 0.0
    assert nvda_single_s["net_strategy_return_pct"] == 0.0
    assert nvda_single_s["excess_strategy_return_pct"] is None
    assert nvda_single_s["net_excess_strategy_return_pct"] is None

    # 0700.HK full-desk: SELL on -3.0% vs ^HSI -1.0%, 40 bps HKEX friction
    hk_desk_s = by_id["2026-11-20__0700.HK__full-desk__gemini-helium-medium"]
    assert hk_desk_s["benchmark_ticker"] == "^HSI"
    assert hk_desk_s["change_pct"] == pytest.approx(-3.0, abs=1e-4)
    assert hk_desk_s["benchmark_return_pct"] == pytest.approx(-1.0, abs=1e-4)
    assert hk_desk_s["correct"] is True
    assert hk_desk_s["round_trip_cost_bps"] == 40.0
    assert hk_desk_s["gross_strategy_return_pct"] == pytest.approx(3.0, abs=1e-4)
    assert hk_desk_s["net_strategy_return_pct"] == pytest.approx(2.6, abs=1e-4)
    # Short excess alpha: -(-3.0 - (-1.0)) = +2.0%; minus 0.40% HKEX friction = +1.60%
    assert hk_desk_s["excess_strategy_return_pct"] == pytest.approx(2.0, abs=1e-4)
    assert hk_desk_s["net_excess_strategy_return_pct"] == pytest.approx(1.6, abs=1e-4)

    # 0700.HK single-llm: NO_EDGE abstention => correct is None, returns None
    hk_single_s = by_id["2026-11-20__0700.HK__single-llm__gemini-helium-medium"]
    assert hk_single_s["correct"] is None
    assert hk_single_s["gross_strategy_return_pct"] is None
    assert hk_single_s["net_excess_strategy_return_pct"] is None

    # Phase D: Idempotency — second settle writes 0 lines and keeps file byte-identical
    settle_bytes_before = (ledger_dir / "settlements.jsonl").read_bytes()
    s_again = pl.settle(ledger_dir=ledger_dir)
    assert s_again["newly_settled"] == 0
    assert s_again["already_settled"] == 4
    assert s_again["still_pending"] == 0
    assert (ledger_dir / "settlements.jsonl").read_bytes() == settle_bytes_before
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True


def test_settle_uses_2800_hk_total_return_bench_when_available(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_pit(monkeypatch)
    ledger_dir = tmp_path / "ledger"
    frozen = pl.freeze_week(as_of_date="2026-11-20", tickers=["0700.HK"], ledger_dir=ledger_dir)
    pl.record_predictions(
        {
            "as_of_date": "2026-11-20",
            "inputs_sha256": frozen["inputs_sha256"],
            "model_id": "gemini-helium-medium",
            "predictions": [
                {
                    "ticker": "0700.HK",
                    "mode": "single-llm",
                    "raw_response": _make_single_llm_response("0700.HK", "BULLISH", 4, 0.7, 2.5),
                }
            ],
        },
        ledger_dir=ledger_dir,
    )

    monkeypatch.setattr(pl, "close_at_horizon", price_horizon.close_at_horizon)
    dates = pd.bdate_range("2026-11-02", periods=22)
    cutoff_pos = list(dates.date).index(datetime(2026, 11, 20).date())
    entry_pos = cutoff_pos + 1
    exit_pos = entry_pos + 5

    def _mk(entry_o: float, exit_o: float) -> pd.DataFrame:
        opens = [100.0] * len(dates)
        closes = [100.0] * len(dates)
        opens[entry_pos] = entry_o
        opens[exit_pos] = exit_o
        return pd.DataFrame({"Open": opens, "Close": closes}, index=dates)

    def _fake_hist(ticker: str, start: str, end: str) -> pd.DataFrame:
        if ticker == "0700.HK":
            return _mk(300.0, 315.0)  # +5.0%
        if ticker == "2800.HK":
            return _mk(20.0, 20.4)    # +2.0%
        return pd.DataFrame()

    monkeypatch.setattr(price_horizon, "_history", _fake_hist)

    res = pl.settle(ledger_dir=ledger_dir)
    assert res["newly_settled"] == 1
    row = json.loads((ledger_dir / "settlements.jsonl").read_text(encoding="utf-8").strip())
    assert row["benchmark_ticker"] == "2800.HK"
    assert row["excess_strategy_return_pct"] == pytest.approx(3.0, abs=1e-4)
    assert row["net_excess_strategy_return_pct"] == pytest.approx(2.6, abs=1e-4)


# ── 5. Report Generation & CLI Entrypoint ───────────────────────────

def test_report_generation_pending_matured_and_cli(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    _patch_pit(monkeypatch)
    ledger_dir = tmp_path / "ledger"
    packet_path = tmp_path / "packet.json"
    preds_path = tmp_path / "preds.json"

    # CLI freeze-week
    rc = pl.main([
        "freeze-week",
        "--as-of", "2026-11-20",
        "--tickers", "NVDA,0700.HK",
        "--ledger-dir", str(ledger_dir),
        "--packet-out", str(packet_path),
    ])
    assert rc == 0
    freeze_out = json.loads(capsys.readouterr().out)

    # CLI record-predictions
    preds_path.write_text(
        json.dumps({
            "as_of_date": "2026-11-20",
            "inputs_sha256": freeze_out["inputs_sha256"],
            "model_id": "gemini-helium-medium",
            "predictions": [
                {
                    "ticker": "NVDA",
                    "full_desk": _make_full_desk_block(
                        "NVDA",
                        [
                            ("BULLISH", 4, 0.72, 3.0, "BUY"),
                            ("BULLISH", 4, 0.68, 2.0, "BUY"),
                            ("BULLISH", 3, 0.62, 1.5, "BUY"),
                            ("NEUTRAL", 2, 0.50, 0.0, "HOLD"),
                        ],
                    ),
                },
                {
                    "ticker": "0700.HK",
                    "full_desk": _make_full_desk_block(
                        "0700.HK",
                        [
                            ("BEARISH", 4, 0.30, -2.5, "AVOID"),
                            ("BEARISH", 3, 0.35, -1.8, "AVOID"),
                            ("BEARISH", 3, 0.38, -1.5, "AVOID"),
                            ("NEUTRAL", 2, 0.50, 0.0, "HOLD"),
                        ],
                    ),
                },
            ],
        }),
        encoding="utf-8",
    )
    assert pl.main(["record-predictions", "--input", str(preds_path), "--ledger-dir", str(ledger_dir)]) == 0
    capsys.readouterr()

    # CLI verify-integrity -> exit 0
    assert pl.main(["verify-integrity", "--ledger-dir", str(ledger_dir), "--json"]) == 0
    ver_out = json.loads(capsys.readouterr().out)
    assert ver_out["ok"] is True

    # Pending report
    assert pl.main(["report", "--ledger-dir", str(ledger_dir)]) == 0
    capsys.readouterr()
    report_path = ledger_dir / "PROSPECTIVE_REPORT.md"
    pending_md = report_path.read_text(encoding="utf-8")
    assert "VERIFIED PASS" in pending_md
    assert "Pending Horizon Maturity" in pending_md
    assert "effective_n >= 30" in pending_md
    assert "2026-11-20" in pending_md
    assert str(tmp_path) not in pending_md
    assert str(ledger_dir) not in pending_md

    # Settle via CLI
    monkeypatch.setattr(
        pl,
        "close_at_horizon",
        lambda ticker, as_of, trading_days=5, execution="next_open", use_hk_total_return_bench=True: {
            "price_at": 100.0,
            "price": 103.0 if ticker == "NVDA" else 97.0,
            "change_pct": 3.0 if ticker == "NVDA" else -3.0,
            "benchmark_ticker": "SPY" if ticker == "NVDA" else "2800.HK",
            "benchmark_return_pct": 0.5 if ticker == "NVDA" else -0.5,
            "excess_return_pct": 2.5 if ticker == "NVDA" else -2.5,
            "realized_vol_pct": 3.0,
            "resolution_status": "resolved",
            "entry_date": "2026-11-23",
            "settled_on": "2026-11-30",
        },
    )
    assert pl.main(["settle", "--ledger-dir", str(ledger_dir), "--json"]) == 0
    settle_out = json.loads(capsys.readouterr().out)
    assert settle_out["newly_settled"] == 2

    # Matured report
    assert pl.main(["report", "--ledger-dir", str(ledger_dir)]) == 0
    capsys.readouterr()
    matured_md = report_path.read_text(encoding="utf-8")
    assert "Prospective Scorecard" in matured_md
    assert "100.0% (2/2)" in matured_md
    assert "Market Friction & Benchmark Breakdown" in matured_md
    assert "2800.HK" in matured_md
    assert "SPY" in matured_md

    # Tamper -> CLI verify-integrity returns exit code 1
    lpath = ledger_dir / "ledger.jsonl"
    lpath.write_text(lpath.read_text(encoding="utf-8").replace("BUY", "BUZ", 1), encoding="utf-8")
    assert pl.main(["verify-integrity", "--ledger-dir", str(ledger_dir)]) == 1


def test_verify_integrity_detects_line_deletion_reordering_missing_snapshot_and_rehashed_backdating(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_pit(monkeypatch)
    ledger_dir = tmp_path / "ledger"
    frozen = pl.freeze_week(as_of_date="2026-11-20", tickers=["NVDA"], ledger_dir=ledger_dir)
    pl.record_predictions(
        {
            "as_of_date": "2026-11-20",
            "inputs_sha256": frozen["inputs_sha256"],
            "model_id": "gemini-helium-medium",
            "predictions": [
                {
                    "ticker": "NVDA",
                    "full_desk": _make_full_desk_block(
                        "NVDA",
                        [
                            ("BULLISH", 3, 0.60, 1.5, "BUY"),
                            ("BULLISH", 3, 0.60, 1.5, "BUY"),
                            ("BEARISH", 3, 0.40, -1.5, "AVOID"),
                            ("BEARISH", 3, 0.40, -1.5, "AVOID"),
                        ],
                    ),
                    "single_llm": {
                        "raw_response": _make_single_llm_response("NVDA", "BULLISH", 4, 0.70, 2.0)
                    },
                }
            ],
        },
        ledger_dir=ledger_dir,
    )

    lpath = ledger_dir / "ledger.jsonl"
    orig_lines = lpath.read_text(encoding="utf-8").splitlines()
    assert len(orig_lines) == 2

    # Check balanced split full-desk verdict is HOLD
    row0 = json.loads(orig_lines[0])
    assert row0["predicted_direction"] == "HOLD"
    assert row0["house_verdict"]["agreement"] == "split"

    # (1) Line deletion (delete row 1)
    lpath.write_text(orig_lines[1] + "\n", encoding="utf-8")
    ver_del = pl.verify_integrity(ledger_dir=ledger_dir)
    assert ver_del["ok"] is False
    assert any("expected seq=1" in e or "prev_hash chain break" in e for e in ver_del["errors"])

    # (2) Line reordering (swap row 1 and row 2)
    lpath.write_text(orig_lines[1] + "\n" + orig_lines[0] + "\n", encoding="utf-8")
    ver_swap = pl.verify_integrity(ledger_dir=ledger_dir)
    assert ver_swap["ok"] is False

    # (3) Re-hashed backdating (attacker modifies recorded_at_utc AND recomputes entry_sha256!)
    rehashed = json.loads(orig_lines[0])
    rehashed["recorded_at_utc"] = "2020-01-01T00:00:00+00:00"
    rehashed_body = {k: v for k, v in rehashed.items() if k != "entry_sha256"}
    rehashed["entry_sha256"] = pl.sha256_canonical(rehashed_body)
    lpath.write_text(pl.canonical_json_str(rehashed) + "\n", encoding="utf-8")
    ver_bd = pl.verify_integrity(ledger_dir=ledger_dir)
    assert ver_bd["ok"] is False
    assert any("backdated recorded_at_utc" in e for e in ver_bd["errors"])

    # Restore ledger, then delete snapshot file -> detected!
    lpath.write_text("\n".join(orig_lines) + "\n", encoding="utf-8")
    snap_path = ledger_dir / "snapshots" / "week_2026-11-20_inputs.json"
    snap_backup = snap_path.read_text(encoding="utf-8")
    snap_path.unlink()
    ver_nosnap = pl.verify_integrity(ledger_dir=ledger_dir)
    assert ver_nosnap["ok"] is False
    assert any("missing or unverified snapshot" in e for e in ver_nosnap["errors"])

    # Restore snapshot -> PASS
    snap_path.write_text(snap_backup, encoding="utf-8")
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True


def test_full_desk_all_unparsed_and_multiweek_effective_n_no_pooling(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _patch_pit(monkeypatch)
    ledger_dir = tmp_path / "ledger"

    # Freeze two distinct non-overlapping weeks
    f1 = pl.freeze_week(as_of_date="2026-11-13", tickers=["NVDA", "0700.HK"], ledger_dir=ledger_dir)
    f2 = pl.freeze_week(as_of_date="2026-11-20", tickers=["NVDA", "0700.HK"], ledger_dir=ledger_dir)

    for as_of, frozen in (("2026-11-13", f1), ("2026-11-20", f2)):
        pl.record_predictions(
            {
                "as_of_date": as_of,
                "inputs_sha256": frozen["inputs_sha256"],
                "model_id": "gemini-helium-medium",
                "predictions": [
                    {
                        "ticker": "NVDA",
                        "full_desk": _make_full_desk_block(
                            "NVDA",
                            [
                                ("BULLISH", 4, 0.70, 2.5, "BUY"),
                                ("BULLISH", 4, 0.68, 2.0, "BUY"),
                                ("BULLISH", 3, 0.62, 1.5, "BUY"),
                                ("NEUTRAL", 2, 0.50, 0.0, "HOLD"),
                            ],
                        ),
                        "single_llm": {
                            "raw_response": _make_single_llm_response("NVDA", "BULLISH", 4, 0.68, 2.0)
                        },
                    },
                    {
                        "ticker": "0700.HK",
                        "full_desk": {
                            "specialists": [
                                {"agent_name": a.name, "raw_response": "unparseable junk"}
                                for a in BUILTIN_AGENTS
                            ]
                        }
                        if as_of == "2026-11-13"
                        else _make_full_desk_block(
                            "0700.HK",
                            [
                                ("BEARISH", 4, 0.30, -2.0, "AVOID"),
                                ("BEARISH", 4, 0.32, -1.8, "AVOID"),
                                ("BEARISH", 3, 0.36, -1.2, "AVOID"),
                                ("NEUTRAL", 2, 0.50, 0.0, "HOLD"),
                            ],
                        ),
                        "single_llm": {
                            "raw_response": _make_single_llm_response("0700.HK", "BEARISH", 3, 0.35, -1.5)
                        },
                    },
                ],
            },
            ledger_dir=ledger_dir,
        )

    # Verify all-4-unparsed full-desk entry recorded transparently without silent censoring
    rows = [json.loads(line) for line in (ledger_dir / "ledger.jsonl").read_text(encoding="utf-8").splitlines()]
    unparsed_row = next(r for r in rows if r["as_of_date"] == "2026-11-13" and r["ticker"] == "0700.HK" and r["mode"] == "full-desk")
    assert unparsed_row["unparsed"] is True
    assert unparsed_row["unparsed_specialists"] == 4
    assert unparsed_row["predicted_direction"] is None

    # Settle both weeks
    monkeypatch.setattr(
        pl,
        "close_at_horizon",
        lambda ticker, as_of, trading_days=5, execution="next_open", use_hk_total_return_bench=True: {
            "price_at": 100.0,
            "price": 102.5 if ticker == "NVDA" else 97.5,
            "change_pct": 2.5 if ticker == "NVDA" else -2.5,
            "benchmark_ticker": "SPY" if ticker == "NVDA" else "2800.HK",
            "benchmark_return_pct": 0.5,
            "excess_return_pct": 2.0 if ticker == "NVDA" else -3.0,
            "realized_vol_pct": 3.0,
            "resolution_status": "resolved",
            "entry_date": "2026-11-16" if as_of == "2026-11-13" else "2026-11-23",
            "settled_on": "2026-11-23" if as_of == "2026-11-13" else "2026-11-30",
        },
    )

    # Backdated explicit settled_at_utc rejected
    with pytest.raises(pl.LedgerError, match="Backdated settlement rejected"):
        pl.settle(ledger_dir=ledger_dir, settled_at_utc="2020-01-01T00:00:00+00:00")

    s_res = pl.settle(ledger_dir=ledger_dir)
    assert s_res["newly_settled"] == 8

    rep = pl.generate_report(ledger_dir=ledger_dir)
    assert rep["integrity_ok"] is True
    assert rep["sealed_weeks"] == 2
    assert rep["settled"] == 8
    # Cohorts are separated by (model_id, mode) -> zero pooled-source warnings
    desk_sc = rep["cohorts"]["gemini-helium-medium::full-desk"]
    single_sc = rep["cohorts"]["gemini-helium-medium::single-llm"]
    assert desk_sc["pooled_sources_warning"] is False
    assert single_sc["pooled_sources_warning"] is False
    assert desk_sc["distinct_weeks"] == 2
    assert single_sc["distinct_weeks"] == 2
    assert desk_sc["unparsed_total"] == 1
    assert single_sc["effective_n"] == pytest.approx(2.0 / 1.1 + 2.0 / 1.1, abs=0.02)


# ── 6. Multi-Horizon (5d + 20d) Prospective Settlement & Integrity ──

def test_multi_horizon_5d_and_20d_settlement_integrity_and_cli(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    """Verify settling 5d first while 20d stays pending, then settling 20d medium horizon
    against house_horizons.medium.stance without mutating ledger.jsonl, plus tamper/premature guards."""
    _patch_pit(monkeypatch)
    ledger_dir = tmp_path / "ledger"

    # Invalid horizon_days rejected cleanly
    with pytest.raises(ValueError, match="horizon_days"):
        pl.freeze_week(as_of_date="2026-11-20", tickers=["NVDA"], horizon_days=0, ledger_dir=ledger_dir)

    frozen = pl.freeze_week(
        as_of_date="2026-11-20",
        tickers=["NVDA", "0700.HK"],
        horizon_days=5,
        ledger_dir=ledger_dir,
    )

    def _spec_with_med(ticker: str, sig5: str, conv5: int, med_stance: str, med_conv: int) -> str:
        payload = {
            "signal": sig5,
            "conviction": conv5,
            "probability_up": 0.72 if sig5 == "BULLISH" else 0.28,
            "expected_move_pct": 2.5 if sig5 == "BULLISH" else -2.5,
            "horizon_days": 5,
            "horizons": {
                "short": {"window": "5 trading days", "stance": "BUY" if sig5 == "BULLISH" else "AVOID", "conviction": conv5, "why": "5d setup"},
                "medium": {"window": "20 trading days", "stance": med_stance, "conviction": med_conv, "why": "20d trend"},
            },
        }
        return f"Signal: {sig5}\n```json\n{json.dumps(payload)}\n```"

    pl.record_predictions(
        {
            "as_of_date": "2026-11-20",
            "inputs_sha256": frozen["inputs_sha256"],
            "model_id": "gemini-helium-medium",
            "predictions": [
                {
                    "ticker": "NVDA",
                    # 5d BUY, 20d AVOID (deliberately different from 5d to prove distinct grading!)
                    "full_desk": {
                        a.name: _spec_with_med("NVDA", "BULLISH", 4, "AVOID", 4)
                        for a in BUILTIN_AGENTS
                    },
                    "single_llm": {
                        "raw_response": _make_single_llm_response("NVDA", "BULLISH", 4, 0.70, 2.0)
                    },
                },
                {
                    "ticker": "0700.HK",
                    # 5d SELL, 20d BUY
                    "full_desk": {
                        a.name: _spec_with_med("0700.HK", "BEARISH", 4, "BUY", 4)
                        for a in BUILTIN_AGENTS
                    },
                },
            ],
        },
        ledger_dir=ledger_dir,
    )
    ledger_bytes_before = (ledger_dir / "ledger.jsonl").read_bytes()

    # Step A: At Day 6, 5d has matured while 20d is unfinished (returns None)
    def _close_only_5d(ticker: str, as_of: str, trading_days: int = 5, execution: str = "next_open", use_hk_total_return_bench: bool = True) -> dict[str, Any] | None:
        if trading_days == 5:
            return {
                "price_at": 100.0,
                "price": 104.0 if ticker == "NVDA" else 96.0,
                "change_pct": 4.0 if ticker == "NVDA" else -4.0,
                "benchmark_ticker": "SPY" if ticker == "NVDA" else "2800.HK",
                "benchmark_return_pct": 1.0 if ticker == "NVDA" else -0.5,
                "excess_return_pct": 3.0 if ticker == "NVDA" else -3.5,
                "realized_vol_pct": 3.0,
                "resolution_status": "resolved",
                "entry_date": "2026-11-23",
                "settled_on": "2026-11-30",
            }
        return None

    monkeypatch.setattr(pl, "close_at_horizon", _close_only_5d)
    s_both_early = pl.settle(ledger_dir=ledger_dir, horizons=(5, 20))
    assert s_both_early["newly_settled"] == 3  # 3 predictions settled at 5d
    assert s_both_early["still_pending"] == 3  # all 3 remain pending at 20d
    assert s_both_early["by_horizon"]["5d"]["newly_settled"] == 3
    assert s_both_early["by_horizon"]["20d"]["still_pending"] == 3
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True

    # Step B: Premature 20d window (< 20 calendar days) MUST be rejected / kept pending!
    def _close_premature_20d(ticker: str, as_of: str, trading_days: int = 5, execution: str = "next_open", use_hk_total_return_bench: bool = True) -> dict[str, Any] | None:
        if trading_days == 20:
            return {
                "price_at": 100.0,
                "price": 92.0,
                "change_pct": -8.0,
                "benchmark_ticker": "SPY",
                "benchmark_return_pct": 1.0,
                "excess_return_pct": -9.0,
                "realized_vol_pct": 5.0,
                "resolution_status": "resolved",
                "entry_date": "2026-11-23",
                "settled_on": "2026-12-03",  # only 10 calendar days < 20!
            }
        return _close_only_5d(ticker, as_of, trading_days, execution, use_hk_total_return_bench)

    monkeypatch.setattr(pl, "close_at_horizon", _close_premature_20d)
    s_premature = pl.settle(ledger_dir=ledger_dir, horizon_days=20)
    assert s_premature["newly_settled"] == 0
    assert s_premature["still_pending"] == 3

    # Step C: Matured 20d horizon via CLI `settle --horizon-days 20`
    def _close_matured_both(ticker: str, as_of: str, trading_days: int = 5, execution: str = "next_open", use_hk_total_return_bench: bool = True) -> dict[str, Any] | None:
        if trading_days == 20:
            # NVDA drops -6.0% (20d AVOID -> HIT!), 0700.HK rises +8.0% (20d BUY -> HIT!)
            return {
                "price_at": 100.0,
                "price": 94.0 if ticker == "NVDA" else 108.0,
                "change_pct": -6.0 if ticker == "NVDA" else 8.0,
                "benchmark_ticker": "SPY" if ticker == "NVDA" else "2800.HK",
                "benchmark_return_pct": 1.0 if ticker == "NVDA" else 2.0,
                "excess_return_pct": -7.0 if ticker == "NVDA" else 6.0,
                "realized_vol_pct": 5.0,
                "resolution_status": "resolved",
                "entry_date": "2026-11-23",
                "settled_on": "2026-12-21",  # 28 calendar days >= 20
            }
        return _close_only_5d(ticker, as_of, trading_days, execution, use_hk_total_return_bench)

    monkeypatch.setattr(pl, "close_at_horizon", _close_matured_both)
    assert pl.main(["settle", "--ledger-dir", str(ledger_dir), "--horizon-days", "20", "--json"]) == 0
    cli_out = json.loads(capsys.readouterr().out)
    assert cli_out["newly_settled"] == 3
    assert cli_out["total_settled"] == 6
    assert cli_out["still_pending"] == 0

    # ledger.jsonl MUST remain byte-identical!
    assert (ledger_dir / "ledger.jsonl").read_bytes() == ledger_bytes_before
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True

    # Idempotency on --horizons 5,20 writes 0 rows
    st_bytes = (ledger_dir / "settlements.jsonl").read_bytes()
    assert pl.main(["settle", "--ledger-dir", str(ledger_dir), "--horizons", "5,20", "--json"]) == 0
    again = json.loads(capsys.readouterr().out)
    assert again["newly_settled"] == 0
    assert (ledger_dir / "settlements.jsonl").read_bytes() == st_bytes

    # Inspect 20d settlement rows: NVDA desk graded AVOID -> HIT, 0700.HK desk graded BUY -> HIT,
    # NVDA single-llm had no medium horizon -> predicted_direction=None, correct=None
    st_rows = [json.loads(line) for line in (ledger_dir / "settlements.jsonl").read_text(encoding="utf-8").splitlines()]
    st_20 = {r["prediction_entry_id"]: r for r in st_rows if r["horizon_days"] == 20}
    assert st_20["2026-11-20__NVDA__full-desk__gemini-helium-medium"]["predicted_direction"] == "AVOID"
    assert st_20["2026-11-20__NVDA__full-desk__gemini-helium-medium"]["correct"] is True
    assert st_20["2026-11-20__0700.HK__full-desk__gemini-helium-medium"]["predicted_direction"] == "BUY"
    assert st_20["2026-11-20__0700.HK__full-desk__gemini-helium-medium"]["correct"] is True
    assert st_20["2026-11-20__NVDA__single-llm__gemini-helium-medium"]["predicted_direction"] is None
    assert st_20["2026-11-20__NVDA__single-llm__gemini-helium-medium"]["correct"] is None

    # Report preserves 5d primary scorecard intact AND renders 20d multi-horizon scorecard
    rep = pl.generate_report(ledger_dir=ledger_dir)
    assert rep["integrity_ok"] is True
    assert rep["settled"] == 3  # primary 5d settled count
    assert "5d" in rep["by_horizon"] and "20d" in rep["by_horizon"]
    assert rep["by_horizon"]["20d"]["cohorts"]["gemini-helium-medium::full-desk"]["directional_hit_rate"] == 1.0
    md = (ledger_dir / "PROSPECTIVE_REPORT.md").read_text(encoding="utf-8")
    assert "## Multi-Horizon Prospective Scorecard" in md
    assert "20-Trading-Day Horizon" in md

    # Tampering with 20d predicted_direction (even if re-hashed!) is caught by verify_integrity!
    tampered_rows = list(st_rows)
    row_20_idx = next(i for i, r in enumerate(tampered_rows) if r["horizon_days"] == 20 and r["ticker"] == "NVDA" and r["mode"] == "full-desk")
    bad = dict(tampered_rows[row_20_idx])
    bad["predicted_direction"] = "BUY"
    bad["correct"] = False
    bad_body = {k: v for k, v in bad.items() if k != "entry_sha256"}
    bad["entry_sha256"] = pl.sha256_canonical(bad_body)
    tampered_rows[row_20_idx] = bad
    (ledger_dir / "settlements.jsonl").write_text(
        "".join(pl.canonical_json_str(r) + "\n" for r in tampered_rows),
        encoding="utf-8",
    )
    ver_bad = pl.verify_integrity(ledger_dir=ledger_dir)
    assert ver_bad["ok"] is False
    assert any("horizon_days=20" in e for e in ver_bad["errors"])


# ── 7. Multi-Policy Verdict Support (baseline | quorum | alpha_risk_overlay) ──

def test_record_predictions_alpha_risk_overlay_alongside_baseline_and_verify_integrity(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Week 2+ runs can record alpha_risk_overlay alongside baseline on the same week without
    breaking dedup, hash-chain integrity, or 5d/20d settlement, while honoring VIX and 15/40 bps."""
    def _fake_pit_with_vix(tickers: list[str], sector_dict: dict, as_of_date: str) -> dict:
        snap = _mock_pit_snapshot(tickers[0], as_of_date)
        # Calm VIX=16.2 on NVDA, High VIX=24.5 on 0700.HK so we verify auto VIX extraction!
        snap["macro"] = {"VIXCLS": {"spot": 16.2 if tickers[0] == "NVDA" else 24.5}}
        return snap

    monkeypatch.setattr(pl, "fetch_point_in_time", _fake_pit_with_vix)
    ledger_dir = tmp_path / "ledger"
    frozen = pl.freeze_week(
        as_of_date="2026-11-20",
        tickers=["NVDA", "0700.HK"],
        ledger_dir=ledger_dir,
    )

    # 2/3 Alpha Panel BUY (Supply Chain + Momentum) + Value HOLD + Risk BEARISH conv 3 (non-veto):
    # - Baseline: BUY on both NVDA and 0700.HK
    # - Alpha-Risk-Overlay: BUY on NVDA (calm VIX=16.2, 15 bps hurdle 0.375% < 2.2% move),
    #                       NO_EDGE on 0700.HK (high_vix_gate: VIX=24.5 >= 20 requires 3/3 unanimous!)
    def _spec_2of3(ticker: str) -> dict[str, Any]:
        return _make_full_desk_block(
            ticker,
            [
                ("BULLISH", 4, 0.68, 2.4, "BUY"),   # Supply Chain
                ("NEUTRAL", 3, 0.50, 0.0, "HOLD"),  # Value
                ("BULLISH", 4, 0.64, 2.0, "BUY"),   # Momentum
                ("BEARISH", 3, 0.38, -2.0, "AVOID"),  # Risk (conv 3 < 4 -> non-veto)
            ],
        )

    base_payload = {
        "as_of_date": "2026-11-20",
        "inputs_sha256": frozen["inputs_sha256"],
        "model_id": "gemini-helium-medium",
        "predictions": [
            {
                "ticker": "NVDA",
                "full_desk": _spec_2of3("NVDA"),
                "single_llm": {"raw_response": _make_single_llm_response("NVDA", "BULLISH", 4, 0.66, 2.0)},
            },
            {
                "ticker": "0700.HK",
                "full_desk": _spec_2of3("0700.HK"),
                "single_llm": {"raw_response": _make_single_llm_response("0700.HK", "BULLISH", 3, 0.60, 1.5)},
            },
        ],
    }
    rec_base = pl.record_predictions(base_payload, ledger_dir=ledger_dir)
    assert rec_base["verdict_policy"] == "baseline"
    assert rec_base["appended_count"] == 4

    # Record alpha_risk_overlay full-desk entries alongside baseline for the same sealed week
    overlay_payload = {
        "as_of_date": "2026-11-20",
        "inputs_sha256": frozen["inputs_sha256"],
        "model_id": "gemini-helium-medium",
        "predictions": [
            {"ticker": "NVDA", "full_desk": _spec_2of3("NVDA")},
            {"ticker": "0700.HK", "full_desk": _spec_2of3("0700.HK")},
        ],
    }
    rec_ov = pl.record_predictions(
        overlay_payload, ledger_dir=ledger_dir, verdict_policy="alpha_risk_overlay"
    )
    assert rec_ov["verdict_policy"] == "alpha_risk_overlay"
    assert rec_ov["appended_count"] == 2
    assert rec_ov["total_ledger_entries"] == 6

    # Duplicate alpha_risk_overlay write is still rejected atomically
    ledger_bytes = (ledger_dir / "ledger.jsonl").read_bytes()
    with pytest.raises(pl.DuplicatePredictionError):
        pl.record_predictions(
            overlay_payload, ledger_dir=ledger_dir, verdict_policy="alpha_risk_overlay"
        )
    assert (ledger_dir / "ledger.jsonl").read_bytes() == ledger_bytes

    rows = [json.loads(line) for line in (ledger_dir / "ledger.jsonl").read_text(encoding="utf-8").splitlines()]
    by_id = {r["entry_id"]: r for r in rows}

    # Baseline entries kept intact
    assert by_id["2026-11-20__NVDA__full-desk__gemini-helium-medium"]["predicted_direction"] == "BUY"
    assert by_id["2026-11-20__0700.HK__full-desk__gemini-helium-medium"]["predicted_direction"] == "BUY"

    # Alpha-Risk-Overlay entries: NVDA passes BUY (15 bps, VIX 16.2), 0700.HK gated to NO_EDGE (VIX 24.5)
    ov_nvda = by_id["2026-11-20__NVDA__full-desk__gemini-helium-medium__alpha_risk_overlay"]
    assert ov_nvda["verdict_policy"] == "alpha_risk_overlay"
    assert ov_nvda["predicted_direction"] == "BUY"
    assert ov_nvda["probability_up"] == pytest.approx(0.66, abs=1e-4)
    assert ov_nvda["expected_move_pct"] == pytest.approx(2.2, abs=1e-4)
    assert ov_nvda["house_verdict"]["synthesizer"] == "alpha_risk_overlay"
    assert ov_nvda["house_verdict"]["overlay_metadata"]["round_trip_cost_bps"] == pytest.approx(15.0)
    assert ov_nvda["house_verdict"]["overlay_metadata"]["vix_level"] == pytest.approx(16.2)

    ov_hk = by_id["2026-11-20__0700.HK__full-desk__gemini-helium-medium__alpha_risk_overlay"]
    assert ov_hk["verdict_policy"] == "alpha_risk_overlay"
    assert ov_hk["predicted_direction"] == "NO_EDGE"
    assert ov_hk["probability_up"] is None
    assert ov_hk["expected_move_pct"] is None
    assert ov_hk["house_verdict"]["overlay_metadata"]["risk_gate_reason"] == "high_vix_gate"
    assert ov_hk["house_verdict"]["overlay_metadata"]["round_trip_cost_bps"] == pytest.approx(40.0)
    assert ov_hk["house_verdict"]["overlay_metadata"]["cost_hurdle_pct"] == pytest.approx(1.0)

    # Full cryptographic integrity passes across mixed baseline + alpha_risk_overlay ledger
    ver = pl.verify_integrity(ledger_dir=ledger_dir)
    assert ver["ok"] is True
    assert ver["predictions_checked"] == 6

    # Verify both 5d AND 20d settlement work cleanly on mixed baseline + alpha_risk_overlay entries
    monkeypatch.setattr(
        pl,
        "close_at_horizon",
        lambda ticker, as_of, trading_days=5, execution="next_open", use_hk_total_return_bench=True: {
            "price_at": 100.0,
            "price": 105.0 if ticker == "NVDA" else 96.0,
            "change_pct": 5.0 if ticker == "NVDA" else -4.0,
            "benchmark_ticker": "SPY" if ticker == "NVDA" else "2800.HK",
            "benchmark_return_pct": 1.0 if ticker == "NVDA" else -0.5,
            "excess_return_pct": 4.0 if ticker == "NVDA" else -3.5,
            "realized_vol_pct": 3.0,
            "resolution_status": "resolved",
            "entry_date": "2026-11-23",
            "settled_on": "2026-11-30" if trading_days == 5 else "2026-12-21",
        },
    )
    st_res = pl.settle(ledger_dir=ledger_dir, horizons=(5, 20))
    assert st_res["newly_settled"] == 12
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True


def test_alpha_risk_overlay_cli_record_settle_and_report_display(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    """CLI `--verdict-policy alpha_risk_overlay` works end-to-end on record-predictions,
    settle, verify-integrity, and report without pooling baseline vs overlay cohorts."""
    def _fake_pit(tickers: list[str], sector_dict: dict, as_of_date: str) -> dict:
        snap = _mock_pit_snapshot(tickers[0], as_of_date)
        snap["macro"] = {"VIXCLS": {"spot": 15.0}}
        return snap

    monkeypatch.setattr(pl, "fetch_point_in_time", _fake_pit)
    ledger_dir = tmp_path / "ledger"
    frozen = pl.freeze_week(as_of_date="2026-11-20", tickers=["NVDA", "0700.HK"], ledger_dir=ledger_dir)

    preds_file = tmp_path / "week2_overlay.json"
    preds_file.write_text(
        json.dumps({
            "as_of_date": "2026-11-20",
            "inputs_sha256": frozen["inputs_sha256"],
            "model_id": "gemini-helium-medium",
            "predictions": [
                {
                    "ticker": "NVDA",
                    # 2/3 Alpha BUY (+2.2% move clears 15 bps -> 0.375% hurdle) -> BUY
                    "full_desk": _make_full_desk_block(
                        "NVDA",
                        [
                            ("BULLISH", 4, 0.70, 2.4, "BUY"),
                            ("NEUTRAL", 3, 0.50, 0.0, "HOLD"),
                            ("BULLISH", 4, 0.66, 2.0, "BUY"),
                            ("NEUTRAL", 2, 0.50, 0.0, "HOLD"),
                        ],
                    ),
                },
                {
                    "ticker": "0700.HK",
                    # 2/3 Alpha BUY but tiny +0.70% move < HKEX 40 bps hurdle (1.00%) -> NO_EDGE (cost_hurdle_gate)
                    "full_desk": _make_full_desk_block(
                        "0700.HK",
                        [
                            ("BULLISH", 4, 0.64, 0.6, "BUY"),
                            ("NEUTRAL", 3, 0.50, 0.0, "HOLD"),
                            ("BULLISH", 4, 0.62, 0.8, "BUY"),
                            ("NEUTRAL", 2, 0.50, 0.0, "HOLD"),
                        ],
                    ),
                },
            ],
        }),
        encoding="utf-8",
    )

    rc = pl.main([
        "record-predictions",
        "--input", str(preds_file),
        "--ledger-dir", str(ledger_dir),
        "--verdict-policy", "alpha_risk_overlay",
    ])
    assert rc == 0
    rec_out = json.loads(capsys.readouterr().out)
    assert rec_out["verdict_policy"] == "alpha_risk_overlay"
    assert rec_out["appended_count"] == 2

    # Settle matured 5d outcomes
    monkeypatch.setattr(
        pl,
        "close_at_horizon",
        lambda ticker, as_of, trading_days=5, execution="next_open", use_hk_total_return_bench=True: {
            "price_at": 100.0,
            "price": 104.0 if ticker == "NVDA" else 97.0,
            "change_pct": 4.0 if ticker == "NVDA" else -3.0,
            "benchmark_ticker": "SPY" if ticker == "NVDA" else "2800.HK",
            "benchmark_return_pct": 1.0 if ticker == "NVDA" else -0.5,
            "excess_return_pct": 3.0 if ticker == "NVDA" else -2.5,
            "realized_vol_pct": 3.0,
            "resolution_status": "resolved",
            "entry_date": "2026-11-23",
            "settled_on": "2026-11-30",
        },
    )
    assert pl.main(["settle", "--ledger-dir", str(ledger_dir), "--json"]) == 0
    capsys.readouterr()

    # Generate report with --verdict-policy alpha_risk_overlay
    report_out = tmp_path / "overlay_report.md"
    rc_rep = pl.main([
        "report",
        "--ledger-dir", str(ledger_dir),
        "--output", str(report_out),
        "--verdict-policy", "alpha_risk_overlay",
    ])
    assert rc_rep == 0
    rep_json = json.loads(capsys.readouterr().out)
    assert rep_json["verdict_policy"] == "alpha_risk_overlay"
    assert rep_json["integrity_ok"] is True
    assert "gemini-helium-medium::full-desk::alpha_risk_overlay" in rep_json["cohorts"]
    sc = rep_json["cohorts"]["gemini-helium-medium::full-desk::alpha_risk_overlay"]
    # NVDA BUY hit (+4.0%), 0700.HK NO_EDGE abstained (avoids -3.0% loss!) -> 1/1 = 100% directional hit
    assert sc["directional_scored"] == 1
    assert sc["directional_correct"] == 1

    md = report_out.read_text(encoding="utf-8")
    assert "Verdict Policy View: `alpha_risk_overlay`" in md
    assert "## Verdict Policy View (`alpha_risk_overlay`)" in md
    assert "full-desk (alpha_risk_overlay)" in md
    assert "cost_hurdle_gate" in md
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True


def test_report_alpha_risk_overlay_projects_read_only_on_baseline_ledger_and_rejects_invalid_policy(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Running report(verdict_policy='alpha_risk_overlay') on a baseline-only ledger displays
    read-only Alpha-Risk-Overlay projections WITHOUT modifying ledger.jsonl."""
    def _fake_pit(tickers: list[str], sector_dict: dict, as_of_date: str) -> dict:
        snap = _mock_pit_snapshot(tickers[0], as_of_date)
        snap["macro"] = {"VIXCLS": {"spot": 23.0}}
        return snap

    monkeypatch.setattr(pl, "fetch_point_in_time", _fake_pit)
    ledger_dir = tmp_path / "ledger"
    frozen = pl.freeze_week(as_of_date="2026-11-20", tickers=["NVDA"], ledger_dir=ledger_dir)

    pl.record_predictions(
        {
            "as_of_date": "2026-11-20",
            "inputs_sha256": frozen["inputs_sha256"],
            "model_id": "gemini-helium-medium",
            "predictions": [
                {
                    "ticker": "NVDA",
                    # Baseline BUY (2 bullish vs 0 bearish); under High-VIX=23.0 Alpha-Risk-Overlay -> NO_EDGE
                    "full_desk": _make_full_desk_block(
                        "NVDA",
                        [
                            ("BULLISH", 4, 0.70, 2.5, "BUY"),
                            ("NEUTRAL", 3, 0.50, 0.0, "HOLD"),
                            ("BULLISH", 4, 0.66, 2.0, "BUY"),
                            ("NEUTRAL", 2, 0.50, 0.0, "HOLD"),
                        ],
                    ),
                }
            ],
        },
        ledger_dir=ledger_dir,
    )
    ledger_bytes_before = (ledger_dir / "ledger.jsonl").read_bytes()

    # Read-only projection report under alpha_risk_overlay leaves ledger.jsonl byte-identical
    rep = pl.generate_report(
        ledger_dir=ledger_dir,
        output_path=tmp_path / "projected.md",
        verdict_policy="alpha_risk_overlay",
    )
    assert (ledger_dir / "ledger.jsonl").read_bytes() == ledger_bytes_before
    assert rep["integrity_ok"] is True
    assert len(rep["policy_projection"]) == 1
    proj = rep["policy_projection"][0]
    assert proj["source"] == "projected_read_only"
    assert proj["baseline_5d"] == "BUY"
    assert proj["policy_5d"] == "NO_EDGE"
    assert proj["risk_gate_reason"] == "high_vix_gate"
    assert proj["vix_level"] == pytest.approx(23.0)

    # Quorum recording also works cleanly alongside baseline
    pl.record_predictions(
        {
            "as_of_date": "2026-11-20",
            "inputs_sha256": frozen["inputs_sha256"],
            "model_id": "gemini-helium-medium",
            "predictions": [
                {
                    "ticker": "NVDA",
                    "full_desk": _make_full_desk_block(
                        "NVDA",
                        [
                            ("BULLISH", 4, 0.70, 2.5, "BUY"),
                            ("NEUTRAL", 3, 0.50, 0.0, "HOLD"),
                            ("BULLISH", 4, 0.66, 2.0, "BUY"),
                            ("NEUTRAL", 2, 0.50, 0.0, "HOLD"),
                        ],
                    ),
                }
            ],
        },
        ledger_dir=ledger_dir,
        verdict_policy="quorum",
    )
    assert pl.verify_integrity(ledger_dir=ledger_dir)["ok"] is True

    # Invalid verdict_policy raises LedgerError
    with pytest.raises(pl.LedgerError, match="Unsupported verdict_policy"):
        pl.generate_report(ledger_dir=ledger_dir, verdict_policy="unknown_policy")
    with pytest.raises(pl.LedgerError, match="Unsupported verdict_policy"):
        pl.record_predictions(
            {
                "as_of_date": "2026-11-20",
                "inputs_sha256": frozen["inputs_sha256"],
                "model_id": "gemini-helium-medium",
                "predictions": [{"ticker": "NVDA", "mode": "single-llm", "raw_response": _make_single_llm_response("NVDA", "BULLISH", 3, 0.6, 1.0)}],
            },
            ledger_dir=ledger_dir,
            verdict_policy="unknown_policy",
        )


