"""
Cycle 242 — Track 242A (EXACTLY 5 pytest tests):
Batch Service Reliability & HKEX 4-Digit Canonicalization:
  1. `preflight()` respects runtime `LLM_MAX_CONCURRENCY` (e.g. `2` -> accurate
     `waves`, `eta_seconds`, `in_flight_cap`, `llm_pool`, `note`) and safely
     falls back to `24` on missing, empty, non-numeric, zero, or negative values.
  2. `create_batch()` canonicalizes and deduplicates HKEX aliases
     (`["700.hk", " 0700.HK ", "nvda"]` -> `["0700.HK", "NVDA"]`, plus `5.hk` /
     `00700.hk` / blank entries) in first-seen order.
  3. `create_batch()` skips canonical `0700.HK` when a recent completed run
     exists under legacy unpadded `700.HK` (and vice versa for `5.hk` vs
     `0005.HK`), and `recent_completed()` retains the max `finished_at` across
     legacy and canonical rows.
  4. `create_batch()` formats dynamic `skip_hours` skip reasons
     (`skip_hours=1` -> `"Scanned in the last 1 hour"`,
     `skip_hours=24` -> `"Scanned in the last 24 hours"`,
     `skip_hours=0` -> skips none).
  5. `stance_changes()` handles mixed upgrades, downgrades, neutral changes,
     new stances, and unchanged stances across US & HKEX tickers in
     deterministic order (`downgrade`, `upgrade`, `change`, `new`).
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from app.services.batches import (
    DEFAULT_LLM_POOL,
    SECONDS_PER_MODEL_CALL,
    create_batch,
    preflight,
    recent_completed,
    stance_changes,
)

TEST_USER = "batch-reliability@example.com"


def test_preflight_respects_runtime_llm_max_concurrency_and_safe_fallback(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("LLM_MAX_CONCURRENCY", "2")
    plan_local = preflight(5, 2, cost_per_run=0.05)
    assert plan_local["stocks"] == 5
    assert plan_local["analysts"] == 2
    assert plan_local["runs"] == 10
    assert plan_local["waves"] == 5
    assert plan_local["eta_seconds"] == 5 * SECONDS_PER_MODEL_CALL
    assert plan_local["in_flight_cap"] == 2
    assert plan_local["llm_pool"] == 2
    assert plan_local["estimated_cost_usd"] == 0.5
    assert "Up to 2 model calls run at once." in plan_local["note"]

    # Zero stocks produces zero runs/waves/ETA even under low concurrency.
    empty_plan = preflight(0, 4)
    assert empty_plan["runs"] == 0
    assert empty_plan["waves"] == 0
    assert empty_plan["eta_seconds"] == 0
    assert empty_plan["llm_pool"] == 2

    # Invalid, zero, negative, whitespace, or unset values safely fall back to 24.
    for bad_value in ("abc", "0", "-5", "   ", ""):
        monkeypatch.setenv("LLM_MAX_CONCURRENCY", bad_value)
        fallback = preflight(10, 4, cost_per_run=0.1)
        assert fallback["llm_pool"] == DEFAULT_LLM_POOL == 24
        assert fallback["in_flight_cap"] == 24
        assert fallback["waves"] == math.ceil(40 / 24)
        assert fallback["eta_seconds"] == math.ceil(40 / 24) * SECONDS_PER_MODEL_CALL
        assert "Up to 24 model calls run at once." in fallback["note"]

    monkeypatch.delenv("LLM_MAX_CONCURRENCY", raising=False)
    default_plan = preflight(6, 4)
    assert default_plan["llm_pool"] == 24
    assert default_plan["waves"] == 1
    assert default_plan["eta_seconds"] == SECONDS_PER_MODEL_CALL


@pytest.mark.asyncio
async def test_create_batch_canonicalizes_and_deduplicates_hkex_aliases(
    db: AsyncConnection,
) -> None:
    record = await create_batch(
        db,
        user_email=TEST_USER,
        tickers=["700.hk", " 0700.HK ", "00700.hk", "nvda", " 5.hk ", "0005.HK", "  ", "NVDA"],
        agent_ids=[1, 2],
        skip_hours=0,
        cost_per_run=0.1,
    )

    tickers = [item["ticker"] for item in record["items"]]
    assert tickers == ["0700.HK", "NVDA", "0005.HK"]
    assert record["stock_count"] == 3
    assert record["skipped_count"] == 0
    assert all(item["status"] == "queued" for item in record["items"])
    assert record["preflight"]["stocks"] == 3
    assert record["preflight"]["runs"] == 6


@pytest.mark.asyncio
async def test_create_batch_skips_across_legacy_unpadded_and_canonical_hkex_runs(
    db: AsyncConnection,
) -> None:
    now = datetime.now(timezone.utc)
    older = (now - timedelta(hours=4)).isoformat()
    newer = (now - timedelta(hours=1)).isoformat()

    # Legacy unpadded 700.HK (older) + canonical 0700.HK (newer) -> max finished_at kept.
    # Also seed legacy-only 388.HK and canonical-only 0005.HK to verify both directions.
    await db.execute(
        text(
            """
            INSERT INTO pipeline_runs
                (run_id, ticker, sector_id, status, created_at, finished_at, user_email)
            VALUES
                ('run-legacy-700', '700.HK', 'hk_tech', 'completed', :older, :older, :user),
                ('run-canon-0700', '0700.HK', 'hk_tech', 'completed', :newer, :newer, :user),
                ('run-legacy-388', '388.HK', 'hk_fin', 'completed', :newer, :newer, :user),
                ('run-canon-0005', '0005.HK', 'hk_fin', 'completed', :newer, :newer, :user)
            """
        ),
        {"older": older, "newer": newer, "user": TEST_USER},
    )

    recent_map = await recent_completed(
        db,
        TEST_USER,
        since=now - timedelta(hours=12),
    )
    assert recent_map["0700.HK"] == newer
    assert recent_map["0388.HK"] == newer
    assert recent_map["0005.HK"] == newer
    assert "700.HK" not in recent_map
    assert "388.HK" not in recent_map

    # Incoming canonical 0388.HK skips against legacy 388.HK;
    # incoming unpadded 5.hk skips against canonical 0005.HK;
    # incoming 700.hk skips against merged 0700.HK; fresh 9988.hk stays queued.
    record = await create_batch(
        db,
        user_email=TEST_USER,
        tickers=["0388.HK", "5.hk", "700.hk", "9988.hk"],
        agent_ids=[1, 2],
        skip_hours=12,
    )

    by_ticker = {item["ticker"]: item for item in record["items"]}
    assert list(by_ticker.keys()) == ["0388.HK", "0005.HK", "0700.HK", "9988.HK"]
    assert by_ticker["0388.HK"]["status"] == "skipped"
    assert by_ticker["0005.HK"]["status"] == "skipped"
    assert by_ticker["0700.HK"]["status"] == "skipped"
    assert by_ticker["9988.HK"]["status"] == "queued"
    assert record["skipped_count"] == 3
    assert record["preflight"]["stocks"] == 1


@pytest.mark.asyncio
async def test_create_batch_formats_dynamic_skip_hours_reasons(
    db: AsyncConnection,
) -> None:
    now = datetime.now(timezone.utc)
    recent_30m = (now - timedelta(minutes=30)).isoformat()
    recent_18h = (now - timedelta(hours=18)).isoformat()

    await db.execute(
        text(
            """
            INSERT INTO pipeline_runs
                (run_id, ticker, sector_id, status, created_at, finished_at, user_email)
            VALUES
                ('run-nvda-30m', 'NVDA', 'ai_semiconductors', 'completed', :t30, :t30, :user),
                ('run-hk-18h', '700.HK', 'hk_tech', 'completed', :t18, :t18, :user)
            """
        ),
        {"t30": recent_30m, "t18": recent_18h, "user": TEST_USER},
    )

    # skip_hours=1 -> singular "hour" for NVDA; 18h-old 0700.HK is NOT skipped.
    one_hour = await create_batch(
        db,
        user_email=TEST_USER,
        tickers=["NVDA", "0700.HK"],
        agent_ids=[1],
        skip_hours=1,
    )
    items_1h = {item["ticker"]: item for item in one_hour["items"]}
    assert items_1h["NVDA"]["status"] == "skipped"
    assert items_1h["NVDA"]["error"] == "Scanned in the last 1 hour"
    assert items_1h["0700.HK"]["status"] == "queued"
    assert items_1h["0700.HK"]["error"] is None

    # skip_hours=24 -> plural "hours" for both NVDA and legacy-stored 0700.HK.
    twenty_four = await create_batch(
        db,
        user_email=TEST_USER,
        tickers=["NVDA", "700.hk"],
        agent_ids=[1],
        skip_hours=24,
    )
    items_24h = {item["ticker"]: item for item in twenty_four["items"]}
    assert items_24h["NVDA"]["status"] == "skipped"
    assert items_24h["NVDA"]["error"] == "Scanned in the last 24 hours"
    assert items_24h["0700.HK"]["status"] == "skipped"
    assert items_24h["0700.HK"]["error"] == "Scanned in the last 24 hours"

    # skip_hours=0 -> skips none even with recent completions.
    no_skip = await create_batch(
        db,
        user_email=TEST_USER,
        tickers=["NVDA", "0700.HK"],
        agent_ids=[1],
        skip_hours=0,
    )
    assert no_skip["skipped_count"] == 0
    assert all(item["status"] == "queued" for item in no_skip["items"])
    assert all(item["error"] is None for item in no_skip["items"])


def test_stance_changes_orders_mixed_us_and_hkex_transitions_deterministically() -> None:
    previous = {
        "NVDA": {
            "short": {"stance": "BUY"},
            "medium": {"stance": "HOLD"},
            "long": {"stance": "BUY"},
        },
        "700.hk": {
            "short": {"stance": "HOLD"},
            "medium": {"stance": "AVOID"},
            "long": {"stance": "HOLD"},
        },
    }
    current = {
        "nvda": {
            "short": {"stance": "AVOID"},   # downgrade
            "medium": {"stance": "NO_EDGE"},  # change (rank 1 -> rank 1)
            "long": {"stance": "BUY"},      # unchanged (omitted)
        },
        "0700.HK": {
            "short": {"stance": "BUY"},     # upgrade
            "medium": {"stance": "HOLD"},   # upgrade
            "long": {"stance": "HOLD"},     # unchanged (omitted)
        },
        "5.hk": {
            "short": {"stance": "BUY"},     # new
        },
        "AMD": {
            "long": {"stance": "HOLD"},     # new
        },
    }

    changes = stance_changes(previous, current)
    assert [(row["kind"], row["ticker"], row["horizon"], row["from"], row["to"]) for row in changes] == [
        ("downgrade", "NVDA", "short", "BUY", "AVOID"),
        ("upgrade", "0700.HK", "medium", "AVOID", "HOLD"),
        ("upgrade", "0700.HK", "short", "HOLD", "BUY"),
        ("change", "NVDA", "medium", "HOLD", "NO_EDGE"),
        ("new", "0005.HK", "short", None, "BUY"),
        ("new", "AMD", "long", None, "HOLD"),
    ]
