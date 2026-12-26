"""
Cycle 243 Track 243A — Hardening tests for app.services.accuracy_resolver.

Exactly 5 pytest tests verifying:
  1. `_verdict_age_days()` ISO timestamp safety (trailing 'Z', whitespace padding,
     aware/naive datetimes, and invalid values -> None).
  2. `resolve_chief_verdicts()` HKEX canonicalization (`700.hk` + `0700.HK` -> `0700.HK`)
     and same-day price_cache coalescing into ONE single `price_fetcher` call.
  3. `resolve_chief_verdicts()` skipping verdicts where `price_fetcher` returns
     bool / NaN / +/-Inf / 0 / negative without invoking `update_actual_price`.
  4. `build_metrics_lessons()` safely ignoring NaN / Inf / bool metric values
     (never emitting "nan" or "inf") while preserving honest low-N caveats (n < 30).
  5. `build_metrics_lessons()` producing statistically meaningful summary (n >= 30),
     baseline comparison, and strong/weak analyst guidance (n >= 5).
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock

import pytest
from sqlalchemy import insert, select, text

from app.db.repositories import chief_verdicts as verdict_repo
from app.db.tables import chief_verdicts
from app.services import accuracy_resolver


async def _insert_verdict(db, **overrides) -> int:
    vals = dict(
        ticker="NVDA",
        action="BUY",
        conviction=4,
        deciding_reason="Hardening test house call",
        summary="Consensus bullish",
        agreement="aligned",
        dissent="",
        risk_assessment="Bounded",
        analyst_count=3,
        price_at_verdict=500.0,
        created_at=datetime.now(timezone.utc) - timedelta(days=10),
    )
    vals.update(overrides)
    result = await db.execute(
        insert(chief_verdicts).values(**vals).returning(chief_verdicts.c.id)
    )
    return int(result.scalar_one())


def test_verdict_age_days_handles_z_suffix_padded_iso_aware_naive_and_invalid():
    """Test 1: _verdict_age_days() cleanly parses trailing 'Z', padded ISO, aware/naive datetimes, and rejects invalids."""
    ten_days_ago = datetime.now(timezone.utc) - timedelta(days=10)
    z_iso = ten_days_ago.strftime("%Y-%m-%dT%H:%M:%SZ")
    padded_z = f"  {z_iso}  "
    lower_z = ten_days_ago.strftime(" %Y-%m-%dT%H:%M:%Sz ")

    age_z = accuracy_resolver._verdict_age_days(z_iso)
    age_padded = accuracy_resolver._verdict_age_days(padded_z)
    age_lower = accuracy_resolver._verdict_age_days(lower_z)
    assert age_z is not None and math.isfinite(age_z) and 9.9 <= age_z <= 10.1
    assert age_padded is not None and math.isfinite(age_padded) and 9.9 <= age_padded <= 10.1
    assert age_lower is not None and math.isfinite(age_lower) and 9.9 <= age_lower <= 10.1

    # Aware non-UTC offset (+08:00) and naive UTC datetimes
    hk_tz = timezone(timedelta(hours=8))
    aware_hk = ten_days_ago.astimezone(hk_tz)
    age_aware = accuracy_resolver._verdict_age_days(aware_hk)
    age_aware_str = accuracy_resolver._verdict_age_days(f" {aware_hk.isoformat()} ")
    assert age_aware is not None and 9.9 <= age_aware <= 10.1
    assert age_aware_str is not None and 9.9 <= age_aware_str <= 10.1

    naive_utc = ten_days_ago.replace(tzinfo=None)
    age_naive = accuracy_resolver._verdict_age_days(naive_utc)
    age_naive_str = accuracy_resolver._verdict_age_days(naive_utc.isoformat())
    assert age_naive is not None and 9.9 <= age_naive <= 10.1
    assert age_naive_str is not None and 9.9 <= age_naive_str <= 10.1

    # Invalid values return None cleanly without raising
    for bad in [None, "", "   ", "not-a-timestamp", "2026-99-99T00:00:00Z", 12345, True, {}]:
        assert accuracy_resolver._verdict_age_days(bad) is None


@pytest.mark.asyncio
async def test_resolve_chief_verdicts_canonicalizes_hkex_and_coalesces_same_day_cache(db):
    """Test 2: '700.hk' + '0700.HK' canonicalize to '0700.HK' and coalesce same-day lookups into ONE fetcher call."""
    old_dt = datetime.now(timezone.utc) - timedelta(days=9)
    old_iso_z = old_dt.strftime("%Y-%m-%dT09:15:00Z")
    young_dt = datetime.now(timezone.utc) - timedelta(days=2)

    vid_legacy = await _insert_verdict(
        db,
        ticker="700.hk",
        action="BUY",
        price_at_verdict=380.0,
        created_at=old_dt,
    )
    vid_canonical = await _insert_verdict(
        db,
        ticker="0700.HK",
        action="BUY",
        price_at_verdict=382.0,
        created_at=old_dt,
    )
    vid_young = await _insert_verdict(
        db,
        ticker="NVDA",
        action="BUY",
        price_at_verdict=190.0,
        created_at=young_dt,
    )
    # Persist trailing-'Z' ISO timestamps directly in SQLite to exercise end-to-end parsing
    await db.execute(
        text("UPDATE chief_verdicts SET created_at = :iso WHERE id IN (:v1, :v2)"),
        {"iso": old_iso_z, "v1": vid_legacy, "v2": vid_canonical},
    )

    calls: list[tuple[str, datetime | None]] = []

    def fetch(ticker: str, as_of: datetime | None) -> dict:
        calls.append((ticker, as_of))
        return {"price": 418.0, "benchmark_ticker": "^HSI"}

    resolved = await accuracy_resolver.resolve_chief_verdicts(db, price_fetcher=fetch)

    assert resolved == 2
    assert len(calls) == 1
    assert calls[0][0] == "0700.HK"
    assert calls[0][1] is not None and calls[0][1].tzinfo == timezone.utc

    rows = (
        await db.execute(
            select(
                chief_verdicts.c.id,
                chief_verdicts.c.price_1w_later,
                chief_verdicts.c.verdict_correct,
            ).where(chief_verdicts.c.id.in_([vid_legacy, vid_canonical, vid_young]))
        )
    ).mappings().all()
    by_id = {int(r["id"]): r for r in rows}

    assert by_id[vid_legacy]["price_1w_later"] == 418.0
    assert bool(by_id[vid_legacy]["verdict_correct"]) is True
    assert by_id[vid_canonical]["price_1w_later"] == 418.0
    assert bool(by_id[vid_canonical]["verdict_correct"]) is True
    assert by_id[vid_young]["price_1w_later"] is None


@pytest.mark.asyncio
async def test_resolve_chief_verdicts_skips_bool_nan_inf_and_non_positive_prices(
    db, monkeypatch: pytest.MonkeyPatch
):
    """Test 3: Skips verdicts returning bool, NaN, +/-Inf, 0, or negative without calling update_actual_price."""
    old = datetime.now(timezone.utc) - timedelta(days=10)
    tickers = ["NVDA", "MSFT", "0700.HK", "AAPL", "TSM", "AVGO"]
    for ticker in tickers:
        await _insert_verdict(db, ticker=ticker, price_at_verdict=200.0, created_at=old)

    bad_payloads = {
        "NVDA": True,
        "MSFT": float("nan"),
        "0700.HK": {"price": float("inf")},
        "AAPL": {"price_after": float("-inf")},
        "TSM": 0,
        "AVGO": -12.5,
    }
    update_spy = AsyncMock(wraps=verdict_repo.update_actual_price)
    monkeypatch.setattr(verdict_repo, "update_actual_price", update_spy)

    resolved = await accuracy_resolver.resolve_chief_verdicts(
        db, price_fetcher=lambda ticker: bad_payloads[ticker]
    )

    assert resolved == 0
    assert update_spy.await_count == 0
    unchecked = await verdict_repo.list_unchecked(db)
    assert len(unchecked) == len(tickers)


def test_build_metrics_lessons_ignores_nan_inf_and_bool_while_keeping_low_n_caveat():
    """Test 4: build_metrics_lessons() ignores NaN/Inf/bool metrics (0 'nan'/'inf') and retains low-N caveat."""
    assert accuracy_resolver._is_finite_real(0.5) is True
    assert accuracy_resolver._is_finite_real(0) is True
    for bad in [True, False, float("nan"), float("inf"), float("-inf"), None, "0.5"]:
        assert accuracy_resolver._is_finite_real(bad) is False

    corrupt_summary = {
        "meaningful_min": 30,
        "counts": {"scored": 12},
        "hit_rate": float("nan"),
        "wilson_low": float("-inf"),
        "wilson_high": float("inf"),
        "p_value_vs_coin": True,
        "avg_excess_followed_pct": float("nan"),
        "baselines": {
            "coin_flip": 0.5,
            "always_up": True,
            "momentum": float("inf"),
        },
        "brier_score": True,
        "by_agent": [
            {"key": "Bool Analyst", "n": 8, "correct": 6, "hit_rate": True},
            {"key": "NaN Analyst", "n": 8, "correct": 6, "hit_rate": float("nan")},
            {"key": "Inf Analyst", "n": 8, "correct": 6, "hit_rate": float("inf")},
        ],
        "by_market": [
            {"key": "us", "n": 6, "correct": 4, "hit_rate": float("inf")},
            {"key": "hk", "n": 6, "correct": 2, "hit_rate": False},
        ],
    }

    lessons = accuracy_resolver.build_metrics_lessons(corrupt_summary)

    assert lessons != ""
    assert "nan" not in lessons.lower()
    assert "inf" not in lessons.lower()
    assert (
        "- Overall 5-day track record: n/a; low-N sample (n=12 < 30)" in lessons
    )
    assert "- Baselines: coin flip 50%." in lessons
    assert "always-up" not in lessons
    assert "momentum" not in lessons
    assert "avg excess return" not in lessons
    assert "Brier score" not in lessons
    assert "Stronger analysts" not in lessons
    assert "Underperforming analysts" not in lessons
    assert "Market split" not in lessons


def test_build_metrics_lessons_emits_meaningful_sample_baselines_and_analyst_guidance():
    """Test 5: build_metrics_lessons() emits statistically meaningful (n >= 30) summary, baselines, and n >= 5 analyst guidance."""
    summary = {
        "meaningful_min": 30,
        "counts": {"scored": 36},
        "hit_rate": 0.6667,
        "wilson_low": 0.50,
        "wilson_high": 0.80,
        "p_value_vs_coin": 0.042,
        "avg_excess_followed_pct": 1.45,
        "baselines": {
            "coin_flip": 0.5,
            "always_up": 0.52,
            "momentum": 0.55,
        },
        "by_agent": [
            {"key": "Value Analyst", "n": 10, "correct": 7, "hit_rate": 0.70},
            {"key": "Momentum Analyst", "n": 8, "correct": 3, "hit_rate": 0.375},
            {"key": "Small Sample Analyst", "n": 4, "correct": 4, "hit_rate": 1.0},
            {"key": "Corrupt Bool Analyst", "n": 9, "correct": 9, "hit_rate": True},
        ],
    }

    lessons = accuracy_resolver.build_metrics_lessons(summary)

    assert "nan" not in lessons.lower()
    assert "inf" not in lessons.lower()
    assert "Overall 5-day track record: 67% (95% Wilson CI 50%–80%), p=0.042 vs coin flip;" in lessons
    assert "statistically meaningful sample (n=36 >= 30)." in lessons
    assert "low-N sample" not in lessons
    assert "- Baselines: coin flip 50%, always-up 52%, momentum 55%; avg excess return +1.45%." in lessons
    assert "- Stronger analysts (n>=5): Value Analyst (70%, n=10)." in lessons
    assert (
        "- Underperforming analysts (n>=5, <50%): Momentum Analyst (38%, n=8) — "
        "require corroborating evidence before letting them drive a directional call."
    ) in lessons
    assert "Small Sample Analyst" not in lessons
    assert "Corrupt Bool Analyst" not in lessons
