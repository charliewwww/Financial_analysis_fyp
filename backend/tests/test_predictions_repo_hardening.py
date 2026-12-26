"""
Cycle 252 Track 252A — Hardening tests for app.db.repositories.predictions.

Exactly 5 pytest tests covering:
  1. `create_for_signal_card` canonicalizes HKEX tickers (`700.hk` -> `0700.HK`,
     `5.hk` -> `0005.HK`), normalizes mixed-case `user_email`, trims/uppercases
     `ai_direction`, preserves `ai_predicted_change` text, strips bool/NaN/Inf/
     negative prices to `None`, and canonicalizes legacy rows in `_row_to_prediction`.
  2. `update_actual_price` rejects bool (`True`/`False`), NaN, +/-Inf, 0, negative,
     and non-numeric `actual_price` with `ValueError` without mutating the DB row.
  3. `update_actual_price` guards `realized_vol_5d`, `benchmark_return_5d`,
     `excess_return_5d`, `horizon_days`, and corrupted `price_at_report` against
     bool/NaN/Inf/non-positive values while computing finite returns.
  4. `get_accuracy_stats` preserves exact `0.0` `avg_absolute_error_pct` (zero-move
     prediction) instead of turning `0.0` into `None`, and scopes cleanly across
     mixed-case `user_email` + shared `NULL` rows.
  5. `hit_rates_by_agent` and `hit_rates_by_agent_horizon` honor case/whitespace-
     insensitive `user_email` scoping and isolate other users' private predictions.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone

import pytest
from sqlalchemy import insert, select

from app.db.repositories import predictions as pred_repo
from app.db.tables import predictions, signal_cards


_NOW = datetime(2026, 12, 20, 10, 0, 0, tzinfo=timezone.utc)


async def _insert_signal_card(
    db,
    *,
    ticker: str = "NVDA",
    agent_id: int | None = None,
    signal_type: str | None = "FUNDAMENTAL_SHIFT",
    user_email: str | None = None,
) -> int:
    result = await db.execute(
        insert(signal_cards)
        .values(
            ticker=ticker,
            agent_id=agent_id,
            signal="BULLISH",
            conviction=4,
            one_line="Hardening test thesis",
            confidence=0.85,
            signal_type=signal_type,
            created_at=_NOW,
            status="active",
            user_email=user_email,
            numerical_claims=json.dumps([]),
            sources=json.dumps([]),
            supply_chain_impact=json.dumps([]),
        )
        .returning(signal_cards.c.id)
    )
    return result.scalar_one()


async def _fetch_raw_prediction(db, prediction_id: int) -> dict:
    row = (
        await db.execute(
            select(predictions).where(predictions.c.id == prediction_id)
        )
    ).mappings().one()
    return dict(row)


@pytest.mark.asyncio
async def test_create_for_signal_card_canonicalizes_hkex_normalizes_email_and_sanitizes_numerics(
    db,
):
    """Test 1: HKEX canonicalization, email normalization, numeric sanitization, and read canonicalization."""
    cid = await _insert_signal_card(db, ticker="0700.HK")

    inserted_ids = await pred_repo.create_for_signal_card(
        db,
        cid,
        [
            {"ticker": "   ", "price_at_report": 100.0},
            {
                "ticker": " 700.hk ",
                "price_at_report": 382.5,
                "change_1w_at_report": -1.4,
                "ai_direction": "  bullish ",
                "ai_predicted_change": " +4% to +7% ",
                "probability_up": 0.72,
                "expected_move_pct": 5.5,
                "horizon_days": 5,
                "target_price": 410.0,
                "stop_price": 365.0,
            },
            {
                "ticker": "5.hk",
                "price_at_report": True,
                "change_1w_at_report": float("nan"),
                "ai_direction": "   ",
                "ai_predicted_change": "   ",
                "probability_up": float("inf"),
                "expected_move_pct": False,
                "horizon_days": True,
                "target_price": -10.0,
                "stop_price": 0,
            },
            {
                "ticker": " nvda ",
                "price_at_report": -50.0,
                "change_1w_at_report": 0.0,
                "ai_direction": "bearish",
                "probability_up": 1.8,
                "expected_move_pct": float("-inf"),
                "horizon_days": -5,
                "target_price": float("nan"),
                "stop_price": float("inf"),
            },
        ],
        user_email="  Alice@Example.COM  ",
    )

    assert len(inserted_ids) == 3

    hk_valid = await _fetch_raw_prediction(db, inserted_ids[0])
    assert hk_valid["ticker"] == "0700.HK"
    assert hk_valid["user_email"] == "alice@example.com"
    assert hk_valid["price_at_report"] == 382.5
    assert hk_valid["change_1w_at_report"] == -1.4
    assert hk_valid["ai_direction"] == "BULLISH"
    assert hk_valid["ai_predicted_change"] == "+4% to +7%"
    assert hk_valid["probability_up"] == 0.72
    assert hk_valid["expected_move_pct"] == 5.5
    assert hk_valid["horizon_days"] == 5
    assert hk_valid["target_price"] == 410.0
    assert hk_valid["stop_price"] == 365.0

    hk_poisoned = await _fetch_raw_prediction(db, inserted_ids[1])
    assert hk_poisoned["ticker"] == "0005.HK"
    assert hk_poisoned["user_email"] == "alice@example.com"
    assert hk_poisoned["price_at_report"] is None
    assert hk_poisoned["change_1w_at_report"] is None
    assert hk_poisoned["ai_direction"] is None
    assert hk_poisoned["ai_predicted_change"] is None
    assert hk_poisoned["probability_up"] is None
    assert hk_poisoned["expected_move_pct"] is None
    assert hk_poisoned["horizon_days"] is None
    assert hk_poisoned["target_price"] is None
    assert hk_poisoned["stop_price"] is None

    us_clamped = await _fetch_raw_prediction(db, inserted_ids[2])
    assert us_clamped["ticker"] == "NVDA"
    assert us_clamped["price_at_report"] is None
    assert us_clamped["change_1w_at_report"] == 0.0
    assert us_clamped["ai_direction"] == "BEARISH"
    assert us_clamped["probability_up"] == 1.0
    assert us_clamped["expected_move_pct"] is None
    assert us_clamped["horizon_days"] is None
    assert us_clamped["target_price"] is None
    assert us_clamped["stop_price"] is None

    # Legacy unpadded HKEX row inserted directly is canonicalized on read by _row_to_prediction
    legacy_cid = await _insert_signal_card(db, ticker="0700.HK")
    await db.execute(
        insert(predictions).values(
            signal_card_id=legacy_cid,
            ticker="700.hk",
            price_at_report=390.0,
            ai_direction="BULLISH",
        )
    )
    loaded = await pred_repo.list_for_signal_card(db, legacy_cid)
    assert len(loaded) == 1
    assert loaded[0].ticker == "0700.HK"


@pytest.mark.asyncio
async def test_update_actual_price_rejects_bool_non_finite_and_non_positive_without_mutating(
    db,
):
    """Test 2: update_actual_price raises ValueError on bool/NaN/Inf/0/negative and never mutates the row."""
    cid = await _insert_signal_card(db, ticker="NVDA")
    pid = (
        await pred_repo.create_for_signal_card(
            db,
            cid,
            [{"ticker": "NVDA", "price_at_report": 120.0, "ai_direction": "BULLISH"}],
        )
    )[0]

    invalid_prices = [
        True,
        False,
        float("nan"),
        float("inf"),
        float("-inf"),
        0,
        0.0,
        -25.5,
        "not-a-price",
        None,
    ]
    for bad_price in invalid_prices:
        with pytest.raises(ValueError, match="positive finite"):
            await pred_repo.update_actual_price(db, pid, bad_price)  # type: ignore[arg-type]

    row = await _fetch_raw_prediction(db, pid)
    assert row["price_1w_later"] is None
    assert row["actual_change_1w"] is None
    assert row["checked_at"] is None
    assert row["prediction_correct"] is None
    assert row["resolution_status"] is None


@pytest.mark.asyncio
async def test_update_actual_price_guards_extras_and_computes_finite_returns(db):
    """Test 3: update_actual_price guards extras against bool/NaN/Inf/non-positive while computing finite returns."""
    cid = await _insert_signal_card(db, ticker="NVDA")
    ids = await pred_repo.create_for_signal_card(
        db,
        cid,
        [
            {
                "ticker": "NVDA",
                "price_at_report": 100.0,
                "ai_direction": "BULLISH",
                "horizon_days": 20,
            },
            {
                "ticker": "700.hk",
                "price_at_report": 400.0,
                "ai_direction": "BULLISH",
                "horizon_days": 5,
            },
        ],
    )
    pid_poisoned, pid_valid = ids

    # Poisoned extras must be ignored (no bool coercion, no NaN/Inf persistence, horizon_days=20 preserved)
    await pred_repo.update_actual_price(
        db,
        pid_poisoned,
        105.0,
        extras={
            "realized_vol_5d": True,
            "benchmark_return_5d": False,
            "excess_return_5d": float("inf"),
            "horizon_days": -5,
        },
    )
    poisoned_row = await _fetch_raw_prediction(db, pid_poisoned)
    assert poisoned_row["price_1w_later"] == 105.0
    assert poisoned_row["actual_change_1w"] == 5.0
    assert poisoned_row["prediction_correct"] is True
    assert poisoned_row["realized_vol_5d"] is None
    assert poisoned_row["benchmark_return_5d"] is None
    assert poisoned_row["excess_return_5d"] is None
    assert poisoned_row["horizon_days"] == 20
    assert poisoned_row["resolution_status"] == "resolved"

    # Finite benchmark_return_5d with NaN excess_return_5d cleanly computes finite excess_return_5d
    await pred_repo.update_actual_price(
        db,
        pid_valid,
        420.0,
        extras={
            "benchmark_ticker": " ^hsi ",
            "benchmark_return_5d": 1.25,
            "excess_return_5d": float("nan"),
            "realized_vol_5d": 3.2,
            "horizon_days": 10,
            "resolution_status": "resolved",
        },
    )
    valid_row = await _fetch_raw_prediction(db, pid_valid)
    assert valid_row["ticker"] == "0700.HK"
    assert valid_row["price_1w_later"] == 420.0
    assert valid_row["actual_change_1w"] == 5.0
    assert valid_row["benchmark_ticker"] == "^HSI"
    assert valid_row["benchmark_return_5d"] == 1.25
    assert valid_row["excess_return_5d"] == 3.75
    assert valid_row["realized_vol_5d"] == 3.2
    assert valid_row["horizon_days"] == 10
    assert valid_row["prediction_correct"] is True

    # Corrupted negative legacy price_at_report must not produce a bogus percentage move
    corrupt_pid = (
        await db.execute(
            insert(predictions)
            .values(
                signal_card_id=cid,
                ticker="MSFT",
                price_at_report=-10.0,
                ai_direction="BULLISH",
            )
            .returning(predictions.c.id)
        )
    ).scalar_one()
    await pred_repo.update_actual_price(
        db,
        corrupt_pid,
        100.0,
        extras={"realized_vol_5d": -3.0, "horizon_days": True},
    )
    corrupt_row = await _fetch_raw_prediction(db, corrupt_pid)
    assert corrupt_row["price_1w_later"] == 100.0
    assert corrupt_row["actual_change_1w"] is None
    assert corrupt_row["prediction_correct"] is None
    assert corrupt_row["realized_vol_5d"] is None
    assert corrupt_row["horizon_days"] is None


@pytest.mark.asyncio
async def test_get_accuracy_stats_preserves_exact_zero_error_and_scopes_case_insensitively(
    db,
):
    """Test 4: Exact 0.0 avg_absolute_error_pct stays 0.0 (not None) and honors case/trim user_email scoping."""
    cid = await _insert_signal_card(db, ticker="NVDA")

    # Shared NULL row with exact 0.0% move
    shared_pid = (
        await db.execute(
            insert(predictions)
            .values(
                signal_card_id=cid,
                ticker="NVDA",
                price_at_report=100.0,
                ai_direction="NEUTRAL",
                user_email=None,
            )
            .returning(predictions.c.id)
        )
    ).scalar_one()
    await pred_repo.update_actual_price(db, shared_pid, 100.0)

    # Alice legacy mixed-case padded row with exact 0.0% move
    alice_pid = (
        await db.execute(
            insert(predictions)
            .values(
                signal_card_id=cid,
                ticker="0700.HK",
                price_at_report=250.0,
                ai_direction="NEUTRAL",
                user_email="  Alice@Example.COM  ",
            )
            .returning(predictions.c.id)
        )
    ).scalar_one()
    await pred_repo.update_actual_price(db, alice_pid, 250.0)

    # Bob private row with +20.0% move (must be isolated from Alice's stats)
    bob_pid = (
        await db.execute(
            insert(predictions)
            .values(
                signal_card_id=cid,
                ticker="MSFT",
                price_at_report=100.0,
                ai_direction="BULLISH",
                user_email="bob@example.com",
            )
            .returning(predictions.c.id)
        )
    ).scalar_one()
    await pred_repo.update_actual_price(db, bob_pid, 120.0)

    alice_stats = await pred_repo.get_accuracy_stats(
        db, user_email="ALICE@example.com "
    )
    assert alice_stats.total == 2
    assert alice_stats.checked == 2
    assert alice_stats.unchecked == 0
    assert alice_stats.direction_correct == 2
    assert alice_stats.direction_incorrect == 0
    assert alice_stats.direction_accuracy_pct == 100.0
    assert alice_stats.avg_absolute_error_pct == 0.0
    assert alice_stats.avg_absolute_error_pct is not None

    # Whitespace-only email behaves as unscoped (global)
    global_stats = await pred_repo.get_accuracy_stats(db, user_email="   ")
    assert global_stats.total == 3
    assert global_stats.checked == 3
    assert global_stats.avg_absolute_error_pct == pytest.approx(6.67, abs=0.01)


@pytest.mark.asyncio
async def test_hit_rates_by_agent_and_horizon_honor_case_insensitive_scoping_and_isolate_users(
    db,
):
    """Test 5: hit_rates_by_agent & hit_rates_by_agent_horizon match case/whitespace emails and isolate users."""
    card_agent_10 = await _insert_signal_card(db, ticker="NVDA", agent_id=10)
    card_agent_20 = await _insert_signal_card(db, ticker="0700.HK", agent_id=20)

    # Shared NULL prediction on agent 10 (5d): correct (+10%)
    p_shared = (
        await db.execute(
            insert(predictions)
            .values(
                signal_card_id=card_agent_10,
                ticker="NVDA",
                price_at_report=100.0,
                ai_direction="BULLISH",
                horizon_days=5,
                user_email=None,
            )
            .returning(predictions.c.id)
        )
    ).scalar_one()
    await pred_repo.update_actual_price(db, p_shared, 110.0)

    # Alice mixed-case padded predictions on agent 10: 5d wrong (-10%), 20d correct (+15%)
    p_alice_5d = (
        await db.execute(
            insert(predictions)
            .values(
                signal_card_id=card_agent_10,
                ticker="NVDA",
                price_at_report=100.0,
                ai_direction="BULLISH",
                horizon_days=5,
                user_email="  Alice@Example.COM ",
            )
            .returning(predictions.c.id)
        )
    ).scalar_one()
    await pred_repo.update_actual_price(db, p_alice_5d, 90.0)

    p_alice_20d = (
        await db.execute(
            insert(predictions)
            .values(
                signal_card_id=card_agent_10,
                ticker="0700.HK",
                price_at_report=400.0,
                ai_direction="BULLISH",
                horizon_days=20,
                user_email="ALICE@EXAMPLE.COM",
            )
            .returning(predictions.c.id)
        )
    ).scalar_one()
    await pred_repo.update_actual_price(db, p_alice_20d, 460.0)

    # Bob private predictions: agent 10 (5d correct), agent 20 (5d wrong)
    p_bob_10 = (
        await db.execute(
            insert(predictions)
            .values(
                signal_card_id=card_agent_10,
                ticker="MSFT",
                price_at_report=200.0,
                ai_direction="BULLISH",
                horizon_days=5,
                user_email="  bob@Example.com  ",
            )
            .returning(predictions.c.id)
        )
    ).scalar_one()
    await pred_repo.update_actual_price(db, p_bob_10, 220.0)

    p_bob_20 = (
        await db.execute(
            insert(predictions)
            .values(
                signal_card_id=card_agent_20,
                ticker="0700.HK",
                price_at_report=400.0,
                ai_direction="BULLISH",
                horizon_days=5,
                user_email="bob@example.com",
            )
            .returning(predictions.c.id)
        )
    ).scalar_one()
    await pred_repo.update_actual_price(db, p_bob_20, 360.0)

    # Alice sees shared + Alice rows ONLY (Bob's agent 10 and agent 20 rows excluded)
    alice_agent_rates = await pred_repo.hit_rates_by_agent(
        db, user_email="alice@example.com"
    )
    assert set(alice_agent_rates.keys()) == {10}
    assert alice_agent_rates[10] == {
        "n": 3,
        "correct": 2,
        "hit_rate": round(2 / 3, 4),
    }

    alice_horizon_rates = await pred_repo.hit_rates_by_agent_horizon(
        db, user_email="  ALICE@example.com  "
    )
    assert set(alice_horizon_rates.keys()) == {10}
    assert alice_horizon_rates[10] == {
        5: {"n": 2, "correct": 1, "hit_rate": 0.5},
        20: {"n": 1, "correct": 1, "hit_rate": 1.0},
    }

    # Bob sees shared + Bob rows ONLY (Alice's 5d wrong & 20d rows excluded)
    bob_agent_rates = await pred_repo.hit_rates_by_agent(
        db, user_email="BOB@EXAMPLE.COM"
    )
    assert set(bob_agent_rates.keys()) == {10, 20}
    assert bob_agent_rates[10] == {"n": 2, "correct": 2, "hit_rate": 1.0}
    assert bob_agent_rates[20] == {"n": 1, "correct": 0, "hit_rate": 0.0}

    bob_horizon_rates = await pred_repo.hit_rates_by_agent_horizon(
        db, user_email="  Bob@Example.com "
    )
    assert bob_horizon_rates == {
        10: {5: {"n": 2, "correct": 2, "hit_rate": 1.0}},
        20: {5: {"n": 1, "correct": 0, "hit_rate": 0.0}},
    }
