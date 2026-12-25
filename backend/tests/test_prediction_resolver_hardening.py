"""
Cycle 242 Track 242B — Hardening tests for app.services.prediction_resolver.

Exactly 5 high-signal pytest tests verifying:
  1. Numeric safety in `_as_outcome()` and `_default_price_fetcher()`
     (rejects bool, NaN, +/-Inf, 0, negative; accepts positive int/float & price_after).
  2. ISO timestamp safety in `_parse_source_datetime()` and `_age_days()`
     (trailing 'Z', whitespace padding, aware preservation, naive-as-UTC, invalid -> None).
  3. HKEX ticker canonicalization (`700.hk` + `0700.HK` -> `0700.HK`) and
     same-day price-cache coalescing into a single fetcher call.
  4. `resolve_predictions()` skipping rows with bool/NaN/Inf fetcher results
     without invoking `update_actual_price`.
  5. Horizon-scaled maturity (`_needed_age_days` for 20-day vs 5-day horizons).
"""

from __future__ import annotations

import json
import math
import sys
import types
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock

import pytest
from sqlalchemy import insert, text

from app.db.repositories import predictions as pred_repo
from app.db.tables import predictions, signal_cards
from app.services import prediction_resolver


async def _insert_signal_card(db, *, created_at, ticker: str = "NVDA") -> int:
    result = await db.execute(
        insert(signal_cards)
        .values(
            ticker=ticker,
            signal="BULLISH",
            conviction=4,
            one_line="Hardening test thesis",
            confidence=0.82,
            created_at=created_at,
            status="active",
            numerical_claims=json.dumps([]),
            sources=json.dumps([]),
            supply_chain_impact=json.dumps([]),
        )
        .returning(signal_cards.c.id)
    )
    return result.scalar_one()


async def _insert_prediction(db, **overrides) -> int:
    vals = dict(ticker="NVDA", price_at_report=500.0, ai_direction="BULLISH")
    vals.update(overrides)
    result = await db.execute(
        insert(predictions).values(**vals).returning(predictions.c.id)
    )
    return result.scalar_one()


def test_as_outcome_and_default_fetcher_reject_bool_non_finite_and_non_positive(
    monkeypatch: pytest.MonkeyPatch,
):
    """Test 1: Rejects bool, NaN, +/-Inf, 0, negative scalars & dicts; accepts valid positives."""
    invalid_values = [
        True,
        False,
        float("nan"),
        float("inf"),
        float("-inf"),
        0,
        0.0,
        -10.5,
        "123.4",
    ]
    for bad in invalid_values:
        assert prediction_resolver._as_outcome(bad) == {}, f"Expected rejection for scalar {bad!r}"
        assert prediction_resolver._as_outcome({"price": bad}) == {}, (
            f"Expected rejection for dict price={bad!r}"
        )
        assert prediction_resolver._as_outcome({"price_after": bad}) == {}, (
            f"Expected rejection for dict price_after={bad!r}"
        )

    assert prediction_resolver._as_outcome(550) == {"price": 550.0}
    assert prediction_resolver._as_outcome(412.75) == {"price": 412.75}
    assert prediction_resolver._as_outcome(
        {"price": 125, "resolution_status": "resolved"}
    ) == {"price": 125.0, "resolution_status": "resolved"}
    assert prediction_resolver._as_outcome(
        {"price_after": 388.4, "benchmark_ticker": "^HSI"}
    ) == {"price_after": 388.4, "benchmark_ticker": "^HSI", "price": 388.4}

    # Also verify _default_price_fetcher rejects malformed snapshot prices & canonicalizes HKEX
    seen_tickers: list[str] = []
    snapshots = [
        {"price": True},
        {"price": float("nan")},
        {"price": float("inf")},
        {"price": -5.0},
        {"price": 392.5},
    ]
    fake_yahoo = types.ModuleType("data_sources.yahoo_finance")

    def _fake_snapshot(ticker: str) -> dict:
        seen_tickers.append(ticker)
        return snapshots.pop(0)

    fake_yahoo.get_stock_snapshot = _fake_snapshot  # type: ignore[attr-defined]
    fake_pkg = types.ModuleType("data_sources")
    fake_pkg.yahoo_finance = fake_yahoo  # type: ignore[attr-defined]
    monkeypatch.setitem(sys.modules, "data_sources", fake_pkg)
    monkeypatch.setitem(sys.modules, "data_sources.yahoo_finance", fake_yahoo)

    assert prediction_resolver._default_price_fetcher("700.hk", as_of=None) is None
    assert prediction_resolver._default_price_fetcher("700.hk", as_of=None) is None
    assert prediction_resolver._default_price_fetcher("700.hk", as_of=None) is None
    assert prediction_resolver._default_price_fetcher("700.hk", as_of=None) is None
    valid = prediction_resolver._default_price_fetcher("700.hk", as_of=None)
    assert valid == {"price": 392.5, "resolution_status": "legacy_spot"}
    assert seen_tickers == ["0700.HK"] * 5


def test_parse_source_datetime_and_age_days_iso_safety():
    """Test 2: Cleanly parses trailing 'Z', padded strings, aware & naive datetimes, and invalid inputs."""
    ten_days_ago = datetime.now(timezone.utc) - timedelta(days=10)
    z_str = ten_days_ago.strftime("%Y-%m-%dT%H:%M:%SZ")
    padded_z_str = f"  {z_str}  "

    parsed_z = prediction_resolver._parse_source_datetime(z_str)
    parsed_padded = prediction_resolver._parse_source_datetime(padded_z_str)
    assert parsed_z is not None and parsed_z.tzinfo == timezone.utc
    assert parsed_padded == parsed_z

    age_z = prediction_resolver._age_days(padded_z_str)
    assert age_z is not None and math.isfinite(age_z) and 9.9 <= age_z <= 10.1

    # Aware non-UTC offset is preserved accurately
    hk_tz = timezone(timedelta(hours=8))
    aware_hk = datetime(2026, 12, 1, 16, 30, 0, tzinfo=hk_tz)
    parsed_aware = prediction_resolver._parse_source_datetime(aware_hk)
    assert parsed_aware is not None
    assert parsed_aware.utcoffset() == timedelta(hours=8)
    parsed_aware_str = prediction_resolver._parse_source_datetime(" 2026-12-01T16:30:00+08:00 ")
    assert parsed_aware_str == aware_hk

    # Naive datetime and naive ISO string are treated as UTC
    naive_dt = datetime(2026, 12, 1, 8, 30, 0)
    parsed_naive = prediction_resolver._parse_source_datetime(naive_dt)
    assert parsed_naive == datetime(2026, 12, 1, 8, 30, 0, tzinfo=timezone.utc)
    parsed_naive_str = prediction_resolver._parse_source_datetime("2026-12-01T08:30:00")
    assert parsed_naive_str == datetime(2026, 12, 1, 8, 30, 0, tzinfo=timezone.utc)

    # Invalid values return None from both helpers
    for bad in [None, "", "   ", "not-a-timestamp", "2026-99-99T00:00:00Z", 12345, True, {}]:
        assert prediction_resolver._parse_source_datetime(bad) is None
        assert prediction_resolver._age_days(bad) is None


@pytest.mark.asyncio
async def test_resolve_predictions_canonicalizes_hkex_and_coalesces_cache(db):
    """Test 3: Legacy unpadded '700.hk' and canonical '0700.HK' share ONE fetcher call as '0700.HK'."""
    assert prediction_resolver._canonicalize_ticker("700.hk") == "0700.HK"
    assert prediction_resolver._canonicalize_ticker(" 5.HK ") == "0005.HK"
    assert prediction_resolver._canonicalize_ticker("nvda") == "NVDA"

    old_dt = datetime.now(timezone.utc) - timedelta(days=9)
    old_iso = old_dt.strftime("%Y-%m-%dT09:00:00Z")
    cid = await _insert_signal_card(db, created_at=old_dt, ticker="0700.HK")
    # Persist an explicit trailing-'Z' ISO timestamp in SQLite to exercise end-to-end parsing
    await db.execute(
        text("UPDATE signal_cards SET created_at = :iso WHERE id = :cid"),
        {"iso": old_iso, "cid": cid},
    )
    pid_legacy = await _insert_prediction(
        db,
        signal_card_id=cid,
        ticker="700.hk",
        price_at_report=380.0,
        ai_direction="BULLISH",
    )
    pid_canonical = await _insert_prediction(
        db,
        signal_card_id=cid,
        ticker="0700.HK",
        price_at_report=380.0,
        ai_direction="BULLISH",
    )

    calls: list[tuple[str, datetime | None, int]] = []

    def fetch(ticker: str, as_of: datetime | None, horizon_days: int) -> dict:
        calls.append((ticker, as_of, horizon_days))
        return {"price": 418.0, "benchmark_ticker": "^HSI"}

    resolved = await prediction_resolver.resolve_predictions(db, price_fetcher=fetch)

    assert resolved == 2
    assert len(calls) == 1
    assert calls[0][0] == "0700.HK"
    assert calls[0][1] is not None and calls[0][1].tzinfo == timezone.utc
    assert calls[0][2] == 5

    rows = await pred_repo.list_for_signal_card(db, cid)
    by_id = {row.id: row for row in rows}
    assert by_id[pid_legacy].price_1w_later == 418.0
    assert by_id[pid_legacy].prediction_correct is True
    assert by_id[pid_canonical].price_1w_later == 418.0
    assert by_id[pid_canonical].prediction_correct is True


@pytest.mark.asyncio
async def test_resolve_predictions_skips_bool_nan_and_inf_without_updating(
    db, monkeypatch: pytest.MonkeyPatch
):
    """Test 4: Rows returning bool/NaN/Inf are skipped without calling update_actual_price."""
    old = datetime.now(timezone.utc) - timedelta(days=10)
    cid = await _insert_signal_card(db, created_at=old, ticker="NVDA")
    await _insert_prediction(db, signal_card_id=cid, ticker="NVDA", price_at_report=120.0)
    await _insert_prediction(db, signal_card_id=cid, ticker="MSFT", price_at_report=400.0)
    await _insert_prediction(db, signal_card_id=cid, ticker="0700.HK", price_at_report=390.0)
    await _insert_prediction(db, signal_card_id=cid, ticker="AAPL", price_at_report=210.0)

    bad_payloads = {
        "NVDA": True,
        "MSFT": float("nan"),
        "0700.HK": {"price": float("inf")},
        "AAPL": {"price_after": float("-inf")},
    }
    update_spy = AsyncMock(wraps=pred_repo.update_actual_price)
    monkeypatch.setattr(pred_repo, "update_actual_price", update_spy)

    resolved = await prediction_resolver.resolve_predictions(
        db, price_fetcher=lambda ticker: bad_payloads[ticker]
    )

    assert resolved == 0
    assert update_spy.await_count == 0
    unchecked = await pred_repo.list_unchecked(db)
    assert len(unchecked) == 4


@pytest.mark.asyncio
async def test_resolve_predictions_scales_needed_age_days_for_longer_horizons(db):
    """Test 5: 20-day horizon requires >= 28 calendar days while 5-day keeps 7-day maturity."""
    assert prediction_resolver._needed_age_days(5, 7.0) == 7.0
    assert prediction_resolver._needed_age_days(None, 7.0) == 7.0
    assert prediction_resolver._needed_age_days(20, 7.0) == 28.0

    now = datetime.now(timezone.utc)
    cid_5d_mature = await _insert_signal_card(
        db, created_at=now - timedelta(days=8), ticker="NVDA"
    )
    cid_20d_immature = await _insert_signal_card(
        db, created_at=now - timedelta(days=15), ticker="MSFT"
    )
    cid_20d_mature = await _insert_signal_card(
        db, created_at=now - timedelta(days=29), ticker="0700.HK"
    )

    pid_5d = await _insert_prediction(
        db,
        signal_card_id=cid_5d_mature,
        ticker="NVDA",
        price_at_report=100.0,
        horizon_days=5,
        ai_direction="BULLISH",
    )
    pid_20d_young = await _insert_prediction(
        db,
        signal_card_id=cid_20d_immature,
        ticker="MSFT",
        price_at_report=400.0,
        horizon_days=20,
        ai_direction="BULLISH",
    )
    pid_20d_old = await _insert_prediction(
        db,
        signal_card_id=cid_20d_mature,
        ticker="0700.HK",
        price_at_report=380.0,
        horizon_days=20,
        ai_direction="BULLISH",
    )

    fetched: list[tuple[str, int]] = []

    def fetch(ticker: str, _as_of: datetime | None, horizon_days: int) -> float:
        fetched.append((ticker, horizon_days))
        return 450.0

    resolved = await prediction_resolver.resolve_predictions(db, price_fetcher=fetch)

    assert resolved == 2
    assert fetched == [("NVDA", 5), ("0700.HK", 20)]

    unchecked_ids = [int(row["id"]) for row in await pred_repo.list_unchecked(db)]
    assert unchecked_ids == [pid_20d_young]

    scored_5d = await pred_repo.list_for_signal_card(db, cid_5d_mature)
    scored_20d = await pred_repo.list_for_signal_card(db, cid_20d_mature)
    assert next(r for r in scored_5d if r.id == pid_5d).price_1w_later == 450.0
    assert next(r for r in scored_20d if r.id == pid_20d_old).price_1w_later == 450.0
