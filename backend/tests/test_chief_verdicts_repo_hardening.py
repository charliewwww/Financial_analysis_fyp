"""
Cycle 252 — Track 252B (EXACTLY 5 pytest tests):
Repository-level hardening for ``app.db.repositories.chief_verdicts``:
  1. ``create`` canonicalizes HKEX tickers (``700.hk`` -> ``0700.HK``),
     normalizes mixed-case ``user_email`` & ``action`` (``"bullish"`` -> ``"BUY"``),
     rejects blank tickers with ``ValueError``, and strips ``bool``/``NaN``/``Inf``
     numeric values (``_optional_float`` finite guard).
  2. ``latest_for_ticker`` & ``latest_response_for_ticker`` resolve seamlessly
     across canonical (``0700.HK``) and legacy unpadded (``700.HK``) rows in
     both directions, and normalize mixed-case ``user_email`` scoping.
  3. ``update_actual_price`` rejects ``bool``/``NaN``/``Inf``/``0``/negative
     ``actual_price`` with ``ValueError`` without mutating DB state.
  4. ``update_actual_price`` guards ``realized_vol_5d``, ``benchmark_return_5d``,
     ``excess_return_5d``, and ``horizon_days`` against ``bool``/``NaN``/``Inf``/
     non-positive values while scoring ``BUY``/``SELL``/``HOLD`` and leaving
     ``NO_EDGE`` unscored.
  5. ``list_recent`` and ``get_accuracy`` clamp extreme/invalid limits
     (``0``, ``-5``, ``9999``), honor case-insensitive ``user_email`` &
     ``market`` (``hk``/``us``) filtering, and return canonicalized HKEX tickers.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import insert, select
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.repositories import chief_verdicts as verdict_repo
from app.db.tables import chief_verdicts


@pytest.mark.asyncio
async def test_create_canonicalizes_hkex_normalizes_fields_rejects_blank_and_strips_corrupt_numerics(
    db: AsyncConnection,
) -> None:
    """Test 1: create canonicalizes HKEX, normalizes email/action, rejects blank ticker, strips bool/NaN/Inf."""
    # Direct finite guard checks on helper primitives
    for bad in (None, True, False, float("nan"), float("inf"), float("-inf"), "nan", "inf", "bad", 10**400):
        assert verdict_repo._optional_float(bad) is None
        assert verdict_repo._positive_float(bad) is None
        assert verdict_repo._probability_float(bad) is None
        assert verdict_repo._positive_int(bad) == 5

    assert verdict_repo._positive_float(0) is None
    assert verdict_repo._positive_float(-12.5) is None
    assert verdict_repo._positive_float(42.5) == pytest.approx(42.5)
    assert verdict_repo._probability_float(-0.01) is None
    assert verdict_repo._probability_float(1.01) is None
    assert verdict_repo._probability_float(0.0) == 0.0
    assert verdict_repo._probability_float(0.75) == pytest.approx(0.75)
    assert verdict_repo._positive_int(0) == 5
    assert verdict_repo._positive_int(-3) == 5
    assert verdict_repo._positive_int(20) == 20

    # Blank / whitespace / None tickers must raise ValueError
    for blank_ticker in ("", "   ", "\t\n", None):
        with pytest.raises(ValueError, match="Verdict ticker must not be blank"):
            await verdict_repo.create(
                db,
                {
                    "ticker": blank_ticker,
                    "action": "BUY",
                    "user_email": "dev@local",
                },
            )

    # Canonicalize HKEX, normalize mixed-case email & action alias, clamp conviction, strip corrupt numerics
    vid_hk = await verdict_repo.create(
        db,
        {
            "ticker": " 700.hk ",
            "user_email": "  Dev@Local ",
            "action": "  bullish ",
            "conviction": 99,
            "deciding_reason": "WeChat Video Accounts ad monetization accelerates.",
            "summary": "Constructive HKEX house call.",
            "agreement": "aligned",
            "analyst_count": 3,
            "price_at_verdict": 428.5,
            "target_price": float("inf"),
            "stop_price": -15.0,
            "probability_up": float("nan"),
            "expected_move_pct": float("-inf"),
            "horizon_days": True,
        },
    )

    row = (
        await db.execute(select(chief_verdicts).where(chief_verdicts.c.id == vid_hk))
    ).mappings().one()
    assert row["ticker"] == "0700.HK"
    assert row["user_email"] == "dev@local"
    assert row["action"] == "BUY"
    assert row["conviction"] == 5
    assert row["price_at_verdict"] == pytest.approx(428.5)
    assert row["target_price"] is None
    assert row["stop_price"] is None
    assert row["probability_up"] is None
    assert row["expected_move_pct"] is None
    assert row["horizon_days"] == 5

    # Boolean price_at_verdict & out-of-range probability stripped while valid fields persist cleanly
    vid_hsbc = await verdict_repo.create(
        db,
        {
            "ticker": "5.HK",
            "user_email": "   ",
            "action": "bearish",
            "conviction": True,
            "price_at_verdict": True,
            "target_price": 62.0,
            "stop_price": 74.5,
            "probability_up": 0.34,
            "expected_move_pct": -3.2,
            "horizon_days": 10,
        },
    )
    hsbc_row = (
        await db.execute(select(chief_verdicts).where(chief_verdicts.c.id == vid_hsbc))
    ).mappings().one()
    assert hsbc_row["ticker"] == "0005.HK"
    assert hsbc_row["user_email"] is None
    assert hsbc_row["action"] == "SELL"
    assert hsbc_row["conviction"] == 3
    assert hsbc_row["price_at_verdict"] is None
    assert hsbc_row["target_price"] == pytest.approx(62.0)
    assert hsbc_row["stop_price"] == pytest.approx(74.5)
    assert hsbc_row["probability_up"] == pytest.approx(0.34)
    assert hsbc_row["expected_move_pct"] == pytest.approx(-3.2)
    assert hsbc_row["horizon_days"] == 10


@pytest.mark.asyncio
async def test_latest_lookups_resolve_canonical_and_legacy_hkex_and_normalize_email_scope(
    db: AsyncConnection,
) -> None:
    """Test 2: latest_for_ticker & latest_response_for_ticker resolve canonical<->legacy HKEX and normalize email."""
    assert verdict_repo._legacy_hkex_alias("0700.HK") == "700.HK"
    assert verdict_repo._legacy_hkex_alias("0005.HK") == "5.HK"
    assert verdict_repo._legacy_hkex_alias("1299.HK") is None
    assert verdict_repo._legacy_hkex_alias("NVDA") is None
    assert verdict_repo._ticker_candidates("700.hk") == ("0700.HK", ["0700.HK", "700.HK"])
    assert verdict_repo._ticker_candidates("0005.HK") == ("0005.HK", ["0005.HK", "5.HK"])
    assert verdict_repo._ticker_candidates("nvda") == ("NVDA", ["NVDA"])
    assert verdict_repo._ticker_candidates("   ") == ("", [])

    now = datetime.now(timezone.utc)

    # Direction A: Canonical stored row ("0700.HK") queried via unpadded lowercase ("700.hk")
    await verdict_repo.create(
        db,
        {
            "ticker": "0700.HK",
            "user_email": "  Dev@Local ",
            "action": "BUY",
            "conviction": 4,
            "deciding_reason": "Canonical Tencent row.",
            "summary": "Canonical summary.",
            "agreement": "aligned",
            "analyst_count": 3,
            "price_at_verdict": 410.0,
            "created_at": now - timedelta(hours=2),
        },
    )

    rec_a = await verdict_repo.latest_for_ticker(db, "700.hk", user_email="DEV@LOCAL")
    resp_a = await verdict_repo.latest_response_for_ticker(
        db, " 700.HK ", user_email="  dev@local "
    )
    assert rec_a is not None and rec_a.ticker == "0700.HK"
    assert rec_a.action == "BUY"
    assert resp_a is not None and resp_a.ticker == "0700.HK"
    assert resp_a.deciding_reason == "Canonical Tencent row."

    # Direction B: Pre-existing legacy unpadded DB row ("5.HK") with padded mixed-case owner
    await db.execute(
        insert(chief_verdicts).values(
            ticker="5.HK",
            user_email="  Alice@Example.com ",
            action="HOLD",
            conviction=3,
            deciding_reason="Legacy unpadded HSBC row.",
            summary="Legacy summary.",
            agreement="mixed",
            analyst_count=2,
            price_at_verdict=68.5,
            horizon_days=5,
            created_at=now - timedelta(hours=1),
        )
    )

    rec_b = await verdict_repo.latest_for_ticker(
        db, "0005.HK", user_email="alice@example.com"
    )
    resp_b = await verdict_repo.latest_response_for_ticker(
        db, "0005.hk", user_email="  ALICE@EXAMPLE.COM  "
    )
    assert rec_b is not None and rec_b.ticker == "0005.HK"
    assert rec_b.deciding_reason == "Legacy unpadded HSBC row."
    assert resp_b is not None and resp_b.ticker == "0005.HK"
    assert resp_b.action == "HOLD"

    # User isolation & blank ticker guards
    assert (
        await verdict_repo.latest_for_ticker(db, "0005.HK", user_email="other@example.com")
        is None
    )
    assert (
        await verdict_repo.latest_response_for_ticker(
            db, "0005.HK", user_email="other@example.com"
        )
        is None
    )
    assert await verdict_repo.latest_for_ticker(db, "   ", user_email="dev@local") is None
    assert (
        await verdict_repo.latest_response_for_ticker(db, "   ", user_email="dev@local")
        is None
    )


@pytest.mark.asyncio
async def test_update_actual_price_rejects_invalid_actual_price_without_mutating_db(
    db: AsyncConnection,
) -> None:
    """Test 3: update_actual_price rejects bool/NaN/Inf/0/negative actual_price with ValueError and no DB mutation."""
    vid = await verdict_repo.create(
        db,
        {
            "ticker": "NVDA",
            "user_email": "dev@local",
            "action": "BUY",
            "conviction": 4,
            "price_at_verdict": 190.0,
            "deciding_reason": "Blackwell demand inflection.",
            "summary": "Bullish consensus.",
        },
    )

    bad_prices: list[object] = [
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
    for bad_price in bad_prices:
        with pytest.raises(ValueError, match="actual_price must be a positive finite number"):
            await verdict_repo.update_actual_price(db, vid, bad_price)  # type: ignore[arg-type]

    row = (
        await db.execute(
            select(
                chief_verdicts.c.price_1w_later,
                chief_verdicts.c.actual_change_1w,
                chief_verdicts.c.checked_at,
                chief_verdicts.c.verdict_correct,
                chief_verdicts.c.resolution_status,
            ).where(chief_verdicts.c.id == vid)
        )
    ).mappings().one()
    assert row["price_1w_later"] is None
    assert row["actual_change_1w"] is None
    assert row["checked_at"] is None
    assert row["verdict_correct"] is None
    assert row["resolution_status"] is None


@pytest.mark.asyncio
async def test_update_actual_price_guards_extras_and_scores_actions_leaving_no_edge_unscored(
    db: AsyncConnection,
) -> None:
    """Test 4: update_actual_price guards extras against bool/NaN/Inf/non-positive while scoring BUY/SELL/HOLD and skipping NO_EDGE."""
    buy_id = await verdict_repo.create(
        db, {"ticker": "NVDA", "action": "BUY", "price_at_verdict": 100.0, "horizon_days": 5}
    )
    sell_id = await verdict_repo.create(
        db, {"ticker": "AMD", "action": "SELL", "price_at_verdict": 100.0, "horizon_days": 5}
    )
    hold_id = await verdict_repo.create(
        db, {"ticker": "MSFT", "action": "HOLD", "price_at_verdict": 100.0, "horizon_days": 5}
    )
    abstain_id = await verdict_repo.create(
        db, {"ticker": "AAPL", "action": "NO_EDGE", "price_at_verdict": 100.0, "horizon_days": 5}
    )

    # BUY with corrupt bool/NaN/Inf extras -> cleanly stripped, BUY scored True
    await verdict_repo.update_actual_price(
        db,
        buy_id,
        106.0,
        extras={
            "realized_vol_5d": True,
            "benchmark_return_5d": float("nan"),
            "excess_return_5d": float("inf"),
            "horizon_days": True,
        },
    )
    # SELL with valid benchmark_return_5d + corrupt bool excess_return_5d -> excess computed cleanly
    await verdict_repo.update_actual_price(
        db,
        sell_id,
        94.0,
        extras={
            "benchmark_ticker": " spy ",
            "benchmark_return_5d": 1.5,
            "excess_return_5d": False,
            "horizon_days": 10,
        },
    )
    # HOLD with Inf realized_vol_5d and negative horizon_days -> falls back to safe ±2% band & 5d horizon
    await verdict_repo.update_actual_price(
        db,
        hold_id,
        101.2,
        extras={
            "realized_vol_5d": float("inf"),
            "horizon_days": -4,
        },
    )
    # NO_EDGE records move but stays unscored with verdict_correct=None
    await verdict_repo.update_actual_price(
        db,
        abstain_id,
        108.0,
        extras={
            "realized_vol_5d": float("nan"),
            "benchmark_return_5d": True,
            "resolution_status": "resolved",
        },
    )

    rows = (
        await db.execute(
            select(chief_verdicts).where(
                chief_verdicts.c.id.in_([buy_id, sell_id, hold_id, abstain_id])
            )
        )
    ).mappings().all()
    by_id = {int(r["id"]): r for r in rows}

    assert by_id[buy_id]["actual_change_1w"] == pytest.approx(6.0)
    assert bool(by_id[buy_id]["verdict_correct"]) is True
    assert by_id[buy_id]["benchmark_return_5d"] is None
    assert by_id[buy_id]["excess_return_5d"] is None
    assert by_id[buy_id]["horizon_days"] == 5
    assert by_id[buy_id]["resolution_status"] == "resolved"

    assert by_id[sell_id]["actual_change_1w"] == pytest.approx(-6.0)
    assert bool(by_id[sell_id]["verdict_correct"]) is True
    assert by_id[sell_id]["benchmark_ticker"] == "SPY"
    assert by_id[sell_id]["benchmark_return_5d"] == pytest.approx(1.5)
    assert by_id[sell_id]["excess_return_5d"] == pytest.approx(-7.5)
    assert by_id[sell_id]["horizon_days"] == 10

    assert by_id[hold_id]["actual_change_1w"] == pytest.approx(1.2)
    assert bool(by_id[hold_id]["verdict_correct"]) is True
    assert by_id[hold_id]["horizon_days"] == 5

    assert by_id[abstain_id]["price_1w_later"] == pytest.approx(108.0)
    assert by_id[abstain_id]["actual_change_1w"] == pytest.approx(8.0)
    assert by_id[abstain_id]["verdict_correct"] is None
    assert by_id[abstain_id]["benchmark_return_5d"] is None
    assert by_id[abstain_id]["resolution_status"] == "unscored"


@pytest.mark.asyncio
async def test_list_recent_and_get_accuracy_clamp_limits_and_honor_scope_and_market(
    db: AsyncConnection,
) -> None:
    """Test 5: list_recent & get_accuracy clamp limits (0/-5/9999), honor case-insensitive email & market, and canonicalize HKEX."""
    assert verdict_repo._clamp_limit(0) == 1
    assert verdict_repo._clamp_limit(-5) == 1
    assert verdict_repo._clamp_limit(9999) == 200
    assert verdict_repo._clamp_limit(True) == 20
    assert verdict_repo._clamp_limit(False) == 20
    assert verdict_repo._clamp_limit("not-a-limit") == 20
    assert verdict_repo._clamp_limit(float("nan")) == 20
    assert verdict_repo._clamp_limit(float("inf")) == 20
    assert verdict_repo._clamp_limit("12") == 12

    base = datetime.now(timezone.utc) - timedelta(days=2)

    # Alice canonical HKEX (created via repo)
    hk_canon_id = await verdict_repo.create(
        db,
        {
            "ticker": "700.hk",
            "user_email": "  Alice@Example.com ",
            "action": "BUY",
            "conviction": 4,
            "price_at_verdict": 400.0,
            "created_at": base + timedelta(hours=1),
        },
    )
    await verdict_repo.update_actual_price(db, hk_canon_id, 420.0)

    # Alice legacy unpadded lowercase HKEX row inserted directly
    await db.execute(
        insert(chief_verdicts).values(
            ticker=" 5.hk ",
            user_email="  ALICE@EXAMPLE.COM ",
            action="SELL",
            conviction=3,
            price_at_verdict=70.0,
            price_1w_later=66.5,
            actual_change_1w=-5.0,
            verdict_correct=True,
            created_at=base + timedelta(hours=2),
        )
    )

    # Shared US row (visible to Alice)
    us_id = await verdict_repo.create(
        db,
        {
            "ticker": "nvda",
            "user_email": None,
            "action": "BUY",
            "conviction": 5,
            "price_at_verdict": 180.0,
            "created_at": base + timedelta(hours=3),
        },
    )
    await verdict_repo.update_actual_price(db, us_id, 171.0)

    # Bob's private HKEX row (must NOT leak into Alice's scope)
    await verdict_repo.create(
        db,
        {
            "ticker": "0981.HK",
            "user_email": "bob@example.com",
            "action": "BUY",
            "conviction": 4,
            "price_at_verdict": 25.0,
            "created_at": base + timedelta(hours=4),
        },
    )

    # list_recent clamps 0 and -5 to 1, and clamps 9999 safely while honoring mixed-case user_email
    recent_zero = await verdict_repo.list_recent(
        db, user_email="ALICE@example.com", limit=0
    )
    recent_neg = await verdict_repo.list_recent(
        db, user_email="  alice@EXAMPLE.COM ", limit=-5
    )
    recent_all = await verdict_repo.list_recent(
        db, user_email="alice@example.com", limit=9999
    )
    assert len(recent_zero) == 1
    assert len(recent_neg) == 1
    assert len(recent_all) == 3
    assert [r.ticker for r in recent_all] == ["NVDA", "0005.HK", "0700.HK"]

    # get_accuracy clamps recent_limit and filters case-insensitively by market (" HK " / " US ")
    hk_acc = await verdict_repo.get_accuracy(
        db, user_email="  ALICE@example.com ", recent_limit=0, market=" HK "
    )
    assert hk_acc.total == 2
    assert hk_acc.checked == 2
    assert hk_acc.correct == 2
    assert hk_acc.hit_rate == pytest.approx(1.0)
    assert len(hk_acc.recent) == 1
    assert hk_acc.recent[0].ticker == "0005.HK"

    hk_acc_large = await verdict_repo.get_accuracy(
        db, user_email="alice@example.com", recent_limit=9999, market="hk"
    )
    assert [r.ticker for r in hk_acc_large.recent] == ["0005.HK", "0700.HK"]

    us_acc = await verdict_repo.get_accuracy(
        db, user_email="alice@example.com", recent_limit=-5, market=" US "
    )
    assert us_acc.total == 1
    assert us_acc.checked == 1
    assert us_acc.correct == 0
    assert us_acc.hit_rate == pytest.approx(0.0)
    assert len(us_acc.recent) == 1
    assert us_acc.recent[0].ticker == "NVDA"
