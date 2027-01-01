"""Markets router — US/HK universes, quick-picks, real sector reads, and catalysts.

Endpoints (under /api/v1):

    GET /markets                List markets (US, HK) + curated quick-picks.
    GET /markets/sectors        Real sector snapshots for one market:
                                a tradable instrument (sector ETF / index)
                                plus a market-cap weighted breadth aggregate
                                of the constituent basket.
    GET /markets/catalysts      Upcoming earnings & dividend event-risk guard
                                for up to 20 US/HKEX tickers (1-hour cache).
    GET /markets/regime         Live US & HKEX overnight macro pulse tape
                                (S&P 500, Nasdaq 100, Hang Seng, VIX; 5-min cache).
    GET /markets/fx             Live USD/HKD FX rate from Yahoo Finance (HKD=X;
                                1-hour cache, 7.78 fallback).

This is read-only market data (no LLM). Results are cached in-process for a
short TTL because the underlying Yahoo Finance calls are slow.
"""

from __future__ import annotations

import asyncio
import logging
import math
import re
import time
import weakref
from collections.abc import Awaitable, Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from typing import Any, TypeVar

from fastapi import APIRouter, Query

from app.pipeline import runner as _runner  # noqa: F401 — ensures sys.path patch

from config.markets import MARKETS, get_market, list_markets, list_sector_catalog  # type: ignore[import]
from data_sources.yahoo_finance import (  # type: ignore[import]
    get_quote_board,
    get_sector_prices,
    get_stock_snapshot,
)

router = APIRouter(tags=["markets"])
logger = logging.getLogger(__name__)

# Simple in-process TTL cache for the (slow) sector snapshot aggregation.
_SECTOR_CACHE: dict[str, tuple[float, list[dict]]] = {}
_SECTOR_TTL_SECONDS = 300  # 5 minutes
_QUOTE_CACHE: dict[str, tuple[float, list[dict]]] = {}
_QUOTE_TTL_SECONDS = 120
_CATALYSTS_TTL_SECONDS = 3600  # 1 hour per-ticker cache
_catalyst_cache: dict[str, tuple[float, dict]] = {}
_REGIME_TTL_SECONDS = 300  # 5 minutes
_regime_cache: tuple[float, dict] | None = None
_FX_TTL_SECONDS = 3600  # 1 hour
_fx_cache: tuple[float, dict] | None = None
_T = TypeVar("_T")
_INFLIGHT_TASKS: dict[str, asyncio.Task[Any]] = {}
_INFLIGHT_WAITERS: dict[asyncio.Task[Any], int] = {}
_WARMUP_SINGLE_FLIGHT_KEYS: tuple[str, ...] = (
    "regime",
    "fx",
    "quotes:us",
    "quotes:hk",
    "sectors:us",
    "sectors:hk",
)
_FX_USDHKD_SYMBOL = "HKD=X"
_FX_USDHKD_FALLBACK_RATE = 7.78
_FX_USDHKD_MIN_RATE = 7.50
_FX_USDHKD_MAX_RATE = 8.10
_REGIME_SYMBOLS: tuple[tuple[str, str, str], ...] = (
    ("^GSPC", "S&P 500", "us"),
    ("^NDX", "Nasdaq 100", "us"),
    ("^HSI", "Hang Seng", "hk"),
    ("^VIX", "VIX", "vol"),
)
FLAGSHIP_WARMUP_TICKERS: tuple[str, ...] = (
    "NVDA",
    "MSFT",
    "LLY",
    "0700.HK",
    "9988.HK",
    "1299.HK",
)

_CATALYST_TICKER_RE = re.compile(r"^[A-Z0-9.\-^]{1,16}$")
_CATALYST_HKEX_SHORT_RE = re.compile(r"(\d{1,4})\.HK")
_CATALYST_MAX_TICKERS = 20
_CATALYST_MAX_CONCURRENCY = 6
_CATALYST_SEMAPHORES: weakref.WeakKeyDictionary[
    asyncio.AbstractEventLoop, asyncio.Semaphore
] = weakref.WeakKeyDictionary()
_CALENDAR_KNOWN_KEYS = frozenset(
    {
        "Earnings Date",
        "Is Earnings Date Estimate",
        "Earnings Average",
        "Earnings Low",
        "Earnings High",
        "Revenue Average",
        "Revenue Low",
        "Revenue High",
        "Ex-Dividend Date",
        "Dividend Date",
    }
)


def clear_inflight_tasks() -> None:
    """Clear the single-flight in-flight task registry (useful in tests)."""
    _INFLIGHT_TASKS.clear()
    _INFLIGHT_WAITERS.clear()


def clear_sector_cache() -> None:
    """Clear the cached market sector snapshots (useful in tests)."""
    _SECTOR_CACHE.clear()
    for key in [k for k in _INFLIGHT_TASKS if k.startswith("sectors:")]:
        task = _INFLIGHT_TASKS.pop(key, None)
        if task is not None:
            _INFLIGHT_WAITERS.pop(task, None)


def clear_quote_cache() -> None:
    """Clear the cached market quote boards (useful in tests)."""
    _QUOTE_CACHE.clear()
    for key in [k for k in _INFLIGHT_TASKS if k.startswith("quotes:")]:
        task = _INFLIGHT_TASKS.pop(key, None)
        if task is not None:
            _INFLIGHT_WAITERS.pop(task, None)


def clear_catalyst_cache() -> None:
    """Clear the per-ticker catalyst cache (useful in tests)."""
    _catalyst_cache.clear()
    for key in [k for k in _INFLIGHT_TASKS if k.startswith("catalyst:")]:
        task = _INFLIGHT_TASKS.pop(key, None)
        if task is not None:
            _INFLIGHT_WAITERS.pop(task, None)


def clear_regime_cache() -> None:
    """Clear the cached market regime snapshot (useful in tests)."""
    global _regime_cache
    _regime_cache = None
    task = _INFLIGHT_TASKS.pop("regime", None)
    if task is not None:
        _INFLIGHT_WAITERS.pop(task, None)


def clear_fx_cache() -> None:
    """Clear the cached USD/HKD FX rate (useful in tests)."""
    global _fx_cache
    _fx_cache = None
    task = _INFLIGHT_TASKS.pop("fx", None)
    if task is not None:
        _INFLIGHT_WAITERS.pop(task, None)


async def _run_single_flight(
    key: str,
    coro_factory: Callable[[], Awaitable[_T]],
) -> _T:
    """Coalesce concurrent cold-cache fetches under ``key`` onto one shared Task.

    Guards against cross-event-loop reuse across separate pytest loops by
    verifying ``task.get_loop() is asyncio.get_running_loop()`` and
    ``not task.done()``. Callers await ``asyncio.shield(task)`` so cancelling
    one caller does not cancel the shared fetch for other waiting callers.
    """
    loop = asyncio.get_running_loop()
    task = _INFLIGHT_TASKS.get(key)
    if task is None or task.done() or task.get_loop() is not loop:
        async def _runner() -> _T:
            current = asyncio.current_task()
            try:
                return await coro_factory()
            finally:
                if _INFLIGHT_TASKS.get(key) is current:
                    _INFLIGHT_TASKS.pop(key, None)

        task = loop.create_task(_runner())
        if not task.done():
            _INFLIGHT_TASKS[key] = task

        def _finalize(done_task: asyncio.Task[Any]) -> None:
            if _INFLIGHT_TASKS.get(key) is done_task:
                _INFLIGHT_TASKS.pop(key, None)
            _INFLIGHT_WAITERS.pop(done_task, None)
            if not done_task.cancelled():
                done_task.exception()

        task.add_done_callback(_finalize)

    _INFLIGHT_WAITERS[task] = _INFLIGHT_WAITERS.get(task, 0) + 1
    try:
        return await asyncio.shield(task)
    finally:
        remaining = _INFLIGHT_WAITERS.get(task, 0) - 1
        if remaining > 0:
            _INFLIGHT_WAITERS[task] = remaining
        else:
            _INFLIGHT_WAITERS.pop(task, None)


def _cancel_orphaned_inflight_tasks(keys: tuple[str, ...]) -> None:
    """Cancel in-flight warmup tasks on the current loop with no remaining waiters."""
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return
    for key in keys:
        task = _INFLIGHT_TASKS.get(key)
        if (
            task is not None
            and not task.done()
            and task.get_loop() is loop
            and _INFLIGHT_WAITERS.get(task, 0) == 0
        ):
            _INFLIGHT_TASKS.pop(key, None)
            task.cancel()


def _market_universe(market_cfg: dict) -> list[dict]:
    """Unique constituents, each tagged with the sectors it belongs to."""
    seen: dict[str, dict] = {}
    for sector in market_cfg.get("sectors", []):
        name = sector.get("name") or sector.get("id")
        for raw in sector.get("constituents", []):
            ticker = (raw or "").strip().upper()
            if not ticker:
                continue
            row = seen.setdefault(ticker, {"ticker": ticker, "sectors": []})
            if name and name not in row["sectors"]:
                row["sectors"].append(name)
    for raw, name in market_cfg.get("board", []):
        ticker = (raw or "").strip().upper()
        if not ticker:
            continue
        row = seen.setdefault(ticker, {"ticker": ticker, "sectors": []})
        if name and name not in row["sectors"]:
            row["sectors"].append(name)
    return list(seen.values())


@router.get(
    "/markets",
    summary="List markets",
    description="Returns the US and Hong Kong universes with curated quick-pick shortlists.",
)
async def get_markets() -> list[dict]:
    return list_markets()


@router.get(
    "/markets/sector-catalog",
    summary="Sector catalog for a market (fast, no prices)",
    description=(
        "Lightweight, LLM-free list of a market's sectors with their "
        "constituent ticker baskets. Used to populate the Stocks-page sector "
        "picker and drive market-correct sector runs. No live price fetching."
    ),
)
async def get_market_sector_catalog(
    market: str = Query("us", description="Market id: 'us' or 'hk'"),
) -> dict:
    market_id = (market or "us").strip().lower()
    market_cfg = get_market(market_id) or MARKETS["us"]
    return {
        "market": {
            "id": market_cfg["id"],
            "name": market_cfg["name"],
            "currency": market_cfg["currency"],
        },
        "sectors": list_sector_catalog(market_cfg["id"]),
    }


def _weighted_sector_read(sector: dict) -> dict:
    """Build one sector card: instrument read + cap-weighted breadth."""
    instrument_ticker = sector["instrument"]
    constituents = sector.get("constituents", [])

    instrument = get_stock_snapshot(instrument_ticker)
    rows = get_sector_prices(constituents)

    valid = [r for r in rows if not r.get("error") and r.get("change_1w_pct") is not None]

    # Market-cap weighted 1-week move across the basket (breadth read).
    total_cap = 0.0
    weighted_1w = 0.0
    advancers = 0
    decliners = 0
    for r in valid:
        cap = r.get("market_cap") or 0
        change = r.get("change_1w_pct")
        if change is None:
            continue
        if change > 0:
            advancers += 1
        elif change < 0:
            decliners += 1
        if cap and cap > 0:
            total_cap += cap
            weighted_1w += cap * change

    cap_weighted_change_1w = round(weighted_1w / total_cap, 2) if total_cap > 0 else None

    leaders = sorted(
        (r for r in valid),
        key=lambda r: r.get("change_1w_pct") or 0,
        reverse=True,
    )

    def _slim(r: dict) -> dict:
        return {
            "ticker": r.get("ticker"),
            "price": r.get("price"),
            "change_1w_pct": r.get("change_1w_pct"),
            "market_cap": r.get("market_cap"),
        }

    return {
        "id": sector["id"],
        "name": sector["name"],
        "instrument": {
            "ticker": instrument_ticker,
            "name": sector.get("instrument_name", instrument_ticker),
            "price": instrument.get("price") if not instrument.get("error") else None,
            "change_1w_pct": instrument.get("change_1w_pct") if not instrument.get("error") else None,
            "change_1m_pct": instrument.get("change_1m_pct") if not instrument.get("error") else None,
        },
        "cap_weighted_change_1w_pct": cap_weighted_change_1w,
        "breadth": {
            "advancers": advancers,
            "decliners": decliners,
            "total": len(valid),
        },
        "constituent_count": len(constituents),
        "top_movers": [_slim(r) for r in leaders[:3]],
        "bottom_movers": [_slim(r) for r in leaders[-3:][::-1]] if len(leaders) > 3 else [],
    }


def _clone_sectors_list(sectors: list[dict]) -> list[dict]:
    """Return deep-safe copies of sector snapshot cards to prevent cache mutation."""
    cloned: list[dict] = []
    for sector in sectors:
        item = dict(sector)
        if isinstance(item.get("instrument"), dict):
            item["instrument"] = dict(item["instrument"])
        if isinstance(item.get("breadth"), dict):
            item["breadth"] = dict(item["breadth"])
        for movers_key in ("top_movers", "bottom_movers"):
            movers = item.get(movers_key)
            if isinstance(movers, list):
                item[movers_key] = [
                    dict(row) if isinstance(row, dict) else row for row in movers
                ]
        cloned.append(item)
    return cloned


def _fetch_market_sectors(sector_defs: list[dict]) -> list[dict]:
    """Fetch all sector snapshots for a market concurrently in a worker pool."""
    if not sector_defs:
        return []
    with ThreadPoolExecutor(max_workers=min(len(sector_defs) or 1, 4)) as pool:
        return list(pool.map(_weighted_sector_read, sector_defs))


@router.get(
    "/markets/sectors",
    summary="Real sector snapshots for a market",
    description=(
        "For each sector in the chosen market, returns the tradable instrument "
        "read (sector ETF or index) plus a market-cap weighted breadth aggregate "
        "of its constituent basket. Cached for 5 minutes."
    ),
)
async def get_market_sectors(
    market: str = Query("us", description="Market id: 'us' or 'hk'"),
) -> dict:
    raw_market = market if isinstance(market, str) else getattr(market, "default", "us")
    market_id = (raw_market or "us").strip().lower()
    market_cfg = get_market(market_id)
    if market_cfg is None:
        market_id = "us"
        market_cfg = MARKETS["us"]

    cached = _SECTOR_CACHE.get(market_id)
    now = time.time()
    if cached and (now - cached[0]) < _SECTOR_TTL_SECONDS:
        sectors = _clone_sectors_list(cached[1])
    else:
        sector_defs = market_cfg.get("sectors", [])

        async def _load() -> list[dict]:
            fetched = await asyncio.to_thread(_fetch_market_sectors, sector_defs)
            _SECTOR_CACHE[market_id] = (time.time(), _clone_sectors_list(fetched))
            return _clone_sectors_list(fetched)

        sectors = _clone_sectors_list(
            await _run_single_flight(f"sectors:{market_id}", _load)
        )

    return {
        "market": {
            "id": market_cfg["id"],
            "name": market_cfg["name"],
            "currency": market_cfg["currency"],
        },
        "sectors": sectors,
    }


def _clone_quote_rows(rows: list[dict]) -> list[dict]:
    """Return shallow-safe copies of quote board rows (including sector lists)."""
    return [
        {
            **row,
            "sectors": (
                list(row["sectors"])
                if isinstance(row.get("sectors"), list)
                else row.get("sectors")
            ),
        }
        for row in rows
    ]


async def _fetch_and_cache_quotes(
    market_id: str,
    universe: list[dict],
) -> tuple[float, list[dict]]:
    """Fetch, sort, and cache a market's quote board rows."""
    quotes = await asyncio.to_thread(
        get_quote_board, [row["ticker"] for row in universe]
    )
    by_ticker = {quote["ticker"]: quote for quote in quotes}
    rows = []
    for row in universe:
        quote = by_ticker.get(row["ticker"], {})
        rows.append({
            "ticker": row["ticker"],
            "sectors": list(row["sectors"]),
            "price": quote.get("price"),
            "change_1d_pct": quote.get("change_1d_pct"),
            "change_1w_pct": quote.get("change_1w_pct"),
            "volume": quote.get("volume"),
            "error": quote.get("error"),
        })
    rows.sort(
        key=lambda row: (
            row["change_1d_pct"] is None,
            -(row["change_1d_pct"] or 0),
        )
    )
    scanned_at = time.time()
    _QUOTE_CACHE[market_id] = (scanned_at, _clone_quote_rows(rows))
    return scanned_at, rows


@router.get(
    "/markets/quotes",
    summary="Compact quote list for every tracked ticker",
    description=(
        "One row per constituent in the market universe: last price, "
        "1-day and 1-week change, and the sectors it sits in. No LLM. "
        "Cached for 2 minutes."
    ),
)
async def get_market_quotes(
    market: str = Query("us", description="Market id: 'us' or 'hk'"),
    refresh: bool = Query(False, description="Bypass the 2-minute cache"),
) -> dict:
    raw_market = market if isinstance(market, str) else getattr(market, "default", "us")
    force_refresh = (
        refresh
        if isinstance(refresh, bool)
        else bool(getattr(refresh, "default", False))
    )

    market_id = (raw_market or "us").strip().lower()
    market_cfg = get_market(market_id)
    if market_cfg is None:
        market_id = "us"
        market_cfg = MARKETS["us"]

    universe = _market_universe(market_cfg)
    if force_refresh:
        scanned_at, rows = await _fetch_and_cache_quotes(market_id, universe)
    else:
        cached = _QUOTE_CACHE.get(market_id)
        now = time.time()
        if cached and (now - cached[0]) < _QUOTE_TTL_SECONDS:
            scanned_at, rows = cached
        else:
            scanned_at, rows = await _run_single_flight(
                f"quotes:{market_id}",
                lambda: _fetch_and_cache_quotes(market_id, universe),
            )

    return {
        "market": {
            "id": market_cfg["id"],
            "name": market_cfg["name"],
            "currency": market_cfg["currency"],
        },
        "scanned_at": scanned_at,
        "count": len(rows),
        "rows": _clone_quote_rows(rows),
    }


def _is_nullish(value: Any) -> bool:
    """Return True for None, NaN, pandas NaT/NA without importing pandas."""
    if value is None:
        return True
    if type(value).__name__ in {"NaTType", "NAType"}:
        return True
    try:
        if value != value:
            return True
    except Exception:
        return True
    return False


def _coerce_date(value: Any) -> date | None:
    """Parse a date/datetime/Timestamp/ISO string/epoch into a pure date."""
    if _is_nullish(value) or isinstance(value, bool):
        return None
    if hasattr(value, "to_pydatetime"):
        try:
            value = value.to_pydatetime()
        except Exception:
            return None
    if isinstance(value, datetime):
        try:
            return date(value.year, value.month, value.day)
        except (TypeError, ValueError):
            return None
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        text = value.strip()
        if not text:
            return None
        try:
            return date.fromisoformat(text)
        except ValueError:
            pass
        try:
            return datetime.fromisoformat(text.replace("Z", "+00:00")).date()
        except ValueError:
            pass
        if len(text) >= 10:
            try:
                return date.fromisoformat(text[:10])
            except ValueError:
                return None
        return None
    if isinstance(value, (int, float)):
        if not math.isfinite(value) or value <= 0:
            return None
        try:
            return datetime.fromtimestamp(value, tz=timezone.utc).date()
        except (OverflowError, OSError, ValueError):
            return None
    return None


def _pick_calendar_date(raw: Any, today: date) -> date | None:
    """Pick earliest upcoming date >= today, or first valid date if all past."""
    if raw is None:
        return None
    if isinstance(raw, (list, tuple, set)):
        candidates = raw
    elif hasattr(raw, "__iter__") and not isinstance(raw, (str, bytes, dict)):
        candidates = list(raw)
    else:
        candidates = [raw]

    parsed: list[date] = []
    for item in candidates:
        dt = _coerce_date(item)
        if dt is not None:
            parsed.append(dt)
    if not parsed:
        return None

    upcoming = [dt for dt in parsed if dt >= today]
    if upcoming:
        return min(upcoming)
    return parsed[0]


def _coerce_finite_float(value: Any, decimals: int | None = None) -> float | None:
    """Convert value to a finite float (optionally rounded), else None."""
    if _is_nullish(value) or isinstance(value, bool):
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(num):
        return None
    return round(num, decimals) if decimals is not None else num


def _coerce_bool(value: Any, default: bool = True) -> bool:
    """Parse boolean flag with a safe default when missing/null."""
    if _is_nullish(value):
        return default
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        lowered = value.strip().lower()
        if lowered in {"false", "0", "no", "f", "n"}:
            return False
        if lowered in {"true", "1", "yes", "t", "y"}:
            return True
        return default
    return bool(value)


def _dataframe_to_calendar_dict(cal: Any) -> dict | None:
    """Convert an older yfinance DataFrame calendar into a plain dict."""
    if getattr(cal, "empty", True):
        return None
    index_labels = list(getattr(cal, "index", []))
    col_labels = list(getattr(cal, "columns", []))
    result: dict[str, Any] = {}

    if any(str(k) in _CALENDAR_KNOWN_KEYS for k in index_labels):
        rows = cal.to_dict(orient="index")
        for key, col_map in rows.items():
            vals = [v for v in col_map.values() if not _is_nullish(v)]
            if not vals:
                continue
            key_str = str(key)
            result[key_str] = vals if key_str == "Earnings Date" else vals[0]
        return result or None

    if any(str(k) in _CALENDAR_KNOWN_KEYS for k in col_labels):
        cols = cal.to_dict(orient="list")
        for key, vals_raw in cols.items():
            vals = [v for v in vals_raw if not _is_nullish(v)]
            if not vals:
                continue
            key_str = str(key)
            result[key_str] = vals if key_str == "Earnings Date" else vals[0]
        return result or None

    raw = cal.to_dict()
    return raw if isinstance(raw, dict) and raw else None


def _load_yfinance_calendar(ticker: str) -> dict | None:
    """Lazily fetch raw yfinance.Ticker(ticker).calendar (never raises)."""
    try:
        import yfinance as yf  # lazy import keeps app startup fast

        cal = yf.Ticker(ticker).calendar
        if cal is None:
            return None
        if isinstance(cal, dict):
            return dict(cal) if cal else None
        if hasattr(cal, "to_dict") and hasattr(cal, "empty"):
            return _dataframe_to_calendar_dict(cal)
        return None
    except Exception:
        return None


def _normalize_calendar_payload(
    ticker: str,
    cal: dict | None,
    today: date | None = None,
) -> dict:
    """Normalize a raw yfinance calendar dict into the Catalyst API item contract."""
    symbol = (ticker or "").strip().upper()
    hk_match = _CATALYST_HKEX_SHORT_RE.fullmatch(symbol)
    if hk_match:
        symbol = f"{hk_match.group(1).zfill(4)}.HK"
    if isinstance(today, datetime):
        ref_date = today.date()
    elif today is not None:
        ref_date = today
    else:
        ref_date = datetime.now(timezone.utc).date()

    data = cal if isinstance(cal, dict) else {}

    earnings_dt = _pick_calendar_date(data.get("Earnings Date"), ref_date)
    earnings_date = earnings_dt.isoformat() if earnings_dt is not None else None
    days_to_earnings = (
        (earnings_dt - ref_date).days
        if earnings_dt is not None and earnings_dt >= ref_date
        else None
    )

    is_earnings_estimate = _coerce_bool(
        data.get("Is Earnings Date Estimate"), default=True
    )
    eps_estimate_avg = _coerce_finite_float(data.get("Earnings Average"), decimals=2)
    eps_estimate_low = _coerce_finite_float(data.get("Earnings Low"), decimals=2)
    eps_estimate_high = _coerce_finite_float(data.get("Earnings High"), decimals=2)
    revenue_estimate_avg = _coerce_finite_float(data.get("Revenue Average"))

    ex_div_dt = _pick_calendar_date(data.get("Ex-Dividend Date"), ref_date)
    div_dt = _pick_calendar_date(data.get("Dividend Date"), ref_date)
    ex_dividend_date = ex_div_dt.isoformat() if ex_div_dt is not None else None
    dividend_date = div_dt.isoformat() if div_dt is not None else None

    upcoming_div_candidates: list[tuple[int, int, str, date]] = []
    if ex_div_dt is not None and ex_div_dt >= ref_date:
        upcoming_div_candidates.append(
            ((ex_div_dt - ref_date).days, 0, "Ex-Div", ex_div_dt)
        )
    if div_dt is not None and div_dt >= ref_date:
        upcoming_div_candidates.append(
            ((div_dt - ref_date).days, 1, "Div", div_dt)
        )

    days_to_dividend: int | None
    upcoming_dividend_date: str | None
    upcoming_dividend_label: str | None
    if upcoming_div_candidates:
        days_to_dividend, _, upcoming_dividend_label, upcoming_div_dt = min(
            upcoming_div_candidates
        )
        upcoming_dividend_date = upcoming_div_dt.isoformat()
    else:
        days_to_dividend = None
        upcoming_dividend_date = None
        upcoming_dividend_label = None

    if days_to_earnings is not None and 0 <= days_to_earnings <= 7:
        event_risk_level = "imminent"
    elif days_to_earnings is not None and 8 <= days_to_earnings <= 21:
        event_risk_level = "approaching"
    elif days_to_dividend is not None and 0 <= days_to_dividend <= 7:
        event_risk_level = "dividend_soon"
    else:
        event_risk_level = "clear"

    return {
        "ticker": symbol,
        "earnings_date": earnings_date,
        "days_to_earnings": days_to_earnings,
        "is_earnings_estimate": is_earnings_estimate,
        "eps_estimate_avg": eps_estimate_avg,
        "eps_estimate_low": eps_estimate_low,
        "eps_estimate_high": eps_estimate_high,
        "revenue_estimate_avg": revenue_estimate_avg,
        "ex_dividend_date": ex_dividend_date,
        "dividend_date": dividend_date,
        "days_to_dividend": days_to_dividend,
        "upcoming_dividend_date": upcoming_dividend_date,
        "upcoming_dividend_label": upcoming_dividend_label,
        "event_risk_level": event_risk_level,
    }


def _parse_catalyst_tickers(raw: str) -> list[str]:
    """Canonicalize HKEX 4-digit codes, validate, deduplicate, and cap ticker symbols."""
    seen: set[str] = set()
    cleaned: list[str] = []
    for token in (raw or "").split(","):
        sym = token.strip().upper()
        if not sym or not _CATALYST_TICKER_RE.match(sym):
            continue
        hk_match = _CATALYST_HKEX_SHORT_RE.fullmatch(sym)
        if hk_match:
            sym = f"{hk_match.group(1).zfill(4)}.HK"
        if sym in seen:
            continue
        seen.add(sym)
        cleaned.append(sym)
        if len(cleaned) >= _CATALYST_MAX_TICKERS:
            break
    return cleaned


def _get_catalyst_semaphore() -> asyncio.Semaphore:
    """Return a per-event-loop semaphore capping concurrent catalyst fetches."""
    loop = asyncio.get_running_loop()
    sem = _CATALYST_SEMAPHORES.get(loop)
    if sem is None:
        sem = asyncio.Semaphore(_CATALYST_MAX_CONCURRENCY)
        _CATALYST_SEMAPHORES[loop] = sem
    return sem


def _empty_catalyst(ticker: str) -> dict:
    """Return a clear/empty catalyst payload for a ticker on upstream failure."""
    return _normalize_calendar_payload(ticker, None)


def _fetch_ticker_catalyst(ticker: str) -> dict:
    """Fetch and normalize calendar catalyst data for a single ticker."""
    today = datetime.now(timezone.utc).date()
    cal = _load_yfinance_calendar(ticker)
    return _normalize_calendar_payload(ticker, cal, today=today)


@router.get(
    "/markets/catalysts",
    summary="Upcoming earnings & dividend event-risk catalysts",
    description=(
        "Returns upcoming earnings dates, EPS & revenue consensus estimates, "
        "ex-dividend / dividend dates, and an event-risk level for up to 20 "
        "US or HKEX tickers. Cached per-ticker for 1 hour."
    ),
)
async def get_market_catalysts(
    tickers: str = Query("", description="Comma-separated ticker symbols (max 20)"),
) -> dict:
    raw_tickers = (
        tickers if isinstance(tickers, str) else getattr(tickers, "default", "")
    )
    requested = _parse_catalyst_tickers(raw_tickers)
    now_dt = datetime.now(timezone.utc)
    as_of = now_dt.isoformat()
    if not requested:
        return {"as_of": as_of, "items": []}

    now_ts = time.time()

    resolved: dict[str, dict] = {}
    missing: list[str] = []
    for sym in requested:
        cached = _catalyst_cache.get(sym)
        if cached and (now_ts - cached[0]) < _CATALYSTS_TTL_SECONDS:
            resolved[sym] = dict(cached[1])
        else:
            missing.append(sym)

    if missing:
        async def _resolve_missing(sym: str) -> tuple[str, dict]:
            async def _fetch_one() -> dict:
                async with _get_catalyst_semaphore():
                    item = await asyncio.to_thread(_fetch_ticker_catalyst, sym)
                if not isinstance(item, dict):
                    raise ValueError(f"Invalid catalyst payload for {sym}")
                _catalyst_cache[sym] = (time.time(), dict(item))
                return item

            try:
                item = await _run_single_flight(f"catalyst:{sym}", _fetch_one)
            except Exception:
                return sym, _empty_catalyst(sym)
            return sym, dict(item)

        tasks = [asyncio.create_task(_resolve_missing(sym)) for sym in missing]
        try:
            fetched = await asyncio.gather(*tasks)
        except BaseException:
            for task in tasks:
                if not task.done():
                    task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            raise

        for sym, item in fetched:
            resolved[sym] = item

    items = [resolved[sym] for sym in requested]
    return {"as_of": as_of, "items": items}


def _load_yfinance_index_history(symbol: str) -> list[float]:
    """Lazily fetch recent daily close prices for a benchmark index (never raises)."""
    try:
        import yfinance as yf  # lazy import keeps app startup fast

        hist = yf.Ticker(symbol).history(period="10d", interval="1d")
        if hist is None or getattr(hist, "empty", False):
            return []
        closes_raw = hist["Close"]
        if closes_raw is None:
            return []
        if hasattr(closes_raw, "dropna"):
            closes_raw = closes_raw.dropna()
        closes: list[float] = []
        for raw_val in closes_raw:
            num = _coerce_finite_float(raw_val)
            if num is not None and num > 0:
                closes.append(num)
        return closes
    except Exception:
        return []


def _build_index_row(
    symbol: str,
    label: str,
    market: str,
    closes: list[float],
) -> dict:
    """Compute last close, 1D %, and 5D % changes for one benchmark index."""
    last_val = _coerce_finite_float(closes[-1]) if len(closes) >= 1 else None
    last = round(last_val, 2) if last_val is not None and last_val > 0 else None

    change_1d_pct: float | None = None
    if last_val is not None and last_val > 0 and len(closes) >= 2:
        prev_1d = _coerce_finite_float(closes[-2])
        if prev_1d is not None and prev_1d > 0:
            change_1d_pct = round(((last_val - prev_1d) / prev_1d) * 100.0, 2)

    change_5d_pct: float | None = None
    if last_val is not None and last_val > 0 and len(closes) >= 6:
        prev_5d = _coerce_finite_float(closes[-6])
        if prev_5d is not None and prev_5d > 0:
            change_5d_pct = round(((last_val - prev_5d) / prev_5d) * 100.0, 2)

    return {
        "symbol": symbol,
        "label": label,
        "market": market,
        "last": last,
        "change_1d_pct": change_1d_pct,
        "change_5d_pct": change_5d_pct,
    }


def _classify_market_regime(
    indices: list[dict],
) -> tuple[str, str, str, float | None]:
    """Deterministically classify cross-market overnight macro regime."""
    by_symbol = {row.get("symbol"): row for row in indices if isinstance(row, dict)}

    vix = _coerce_finite_float((by_symbol.get("^VIX") or {}).get("last"), decimals=2)

    us_changes: list[float] = []
    for sym in ("^GSPC", "^NDX"):
        val = _coerce_finite_float((by_symbol.get(sym) or {}).get("change_1d_pct"))
        if val is not None:
            us_changes.append(val)
    avg_us_1d = (sum(us_changes) / len(us_changes)) if us_changes else None

    hk_change = _coerce_finite_float((by_symbol.get("^HSI") or {}).get("change_1d_pct"))

    if (vix is not None and vix >= 25.0) or (avg_us_1d is not None and avg_us_1d <= -1.5):
        if vix is not None and vix >= 25.0:
            note = f"VIX {vix:.1f} (stress) · tighten stops & trim overnight heat"
        else:
            note = "Sharp overnight drawdown · tighten stops"
        return ("risk_off", "Risk-Off", note, vix)

    if (vix is not None and vix >= 20.0) or (avg_us_1d is not None and avg_us_1d <= -0.5):
        if vix is not None and vix >= 20.0:
            note = f"VIX {vix:.1f} (elevated) · prefer 0.5–1% risk per trade"
        else:
            note = "Soft overnight tape · stay selective"
        return ("cautious", "Cautious", note, vix)

    if (vix is None or vix < 20.0) and (avg_us_1d is not None and avg_us_1d >= 0.4):
        if vix is not None:
            if hk_change is not None and hk_change > 0:
                note = f"VIX {vix:.1f} (calm) · US & HK benchmarks constructive"
            else:
                note = f"VIX {vix:.1f} (calm) · overnight tape constructive"
        else:
            if hk_change is not None and hk_change > 0:
                note = "US & HK benchmarks constructive"
            else:
                note = "Overnight tape constructive"
        return ("risk_on", "Risk-On", note, vix)

    if vix is not None:
        note = f"VIX {vix:.1f} · mixed cross-market tape"
    else:
        note = "Mixed overnight tape · stick to key levels"
    return ("neutral", "Neutral", note, vix)


def _clone_regime_payload(payload: dict) -> dict:
    """Return a shallow-safe copy of a cached regime response payload."""
    return {
        **payload,
        "indices": [dict(row) for row in payload.get("indices", [])],
    }


def _fetch_regime_indices() -> list[dict]:
    """Fetch daily close history for all 4 regime benchmarks concurrently."""

    def _fetch_one(spec: tuple[str, str, str]) -> dict:
        symbol, label, market = spec
        try:
            closes = _load_yfinance_index_history(symbol)
        except Exception:
            closes = []
        return _build_index_row(symbol, label, market, closes)

    with ThreadPoolExecutor(max_workers=len(_REGIME_SYMBOLS)) as pool:
        return list(pool.map(_fetch_one, _REGIME_SYMBOLS))


async def _fetch_and_cache_regime() -> dict:
    """Fetch regime indices, classify macro pulse, and update TTL cache if valid."""
    global _regime_cache

    indices = await asyncio.to_thread(_fetch_regime_indices)
    regime, regime_label, regime_note, vix_level = _classify_market_regime(indices)
    as_of = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    payload = {
        "as_of": as_of,
        "regime": regime,
        "regime_label": regime_label,
        "regime_note": regime_note,
        "vix_level": vix_level,
        "indices": indices,
    }

    if any(row.get("last") is not None for row in indices):
        _regime_cache = (time.time(), _clone_regime_payload(payload))

    return payload


@router.get(
    "/markets/regime",
    summary="Cross-market overnight macro regime tape",
    description=(
        "Returns a live US & HKEX overnight macro pulse for S&P 500 (^GSPC), "
        "Nasdaq 100 (^NDX), Hang Seng (^HSI), and VIX (^VIX) along with a "
        "deterministic regime classification. Cached in-process for 5 minutes."
    ),
)
async def get_market_regime() -> dict:
    now_ts = time.time()
    cached = _regime_cache
    if cached is not None and (now_ts - cached[0]) < _REGIME_TTL_SECONDS:
        return _clone_regime_payload(cached[1])

    payload = await _run_single_flight("regime", _fetch_and_cache_regime)
    return _clone_regime_payload(payload)


def _is_valid_usdhkd_rate(value: Any) -> float | None:
    """Return a finite USD/HKD float within sanity bounds [7.50, 8.10], else None."""
    rate = _coerce_finite_float(value)
    if rate is None:
        return None
    if not (_FX_USDHKD_MIN_RATE <= rate <= _FX_USDHKD_MAX_RATE):
        return None
    return rate


def _fetch_usdhkd_rate() -> float | None:
    """Lazily fetch latest USD/HKD close from Yahoo Finance (never raises)."""
    try:
        import yfinance as yf  # lazy import keeps app startup fast

        hist = yf.Ticker(_FX_USDHKD_SYMBOL).history(period="5d")
        if hist is None or getattr(hist, "empty", False):
            return None
        closes_raw = hist["Close"]
        if closes_raw is None:
            return None
        if hasattr(closes_raw, "dropna"):
            closes_raw = closes_raw.dropna()
        closes: list[float] = []
        for raw_val in closes_raw:
            num = _coerce_finite_float(raw_val)
            if num is not None and num > 0:
                closes.append(num)
        if not closes:
            return None
        return _is_valid_usdhkd_rate(closes[-1])
    except Exception:
        return None


async def _fetch_and_cache_fx() -> dict:
    """Fetch live USD/HKD rate, update TTL cache on valid read, or return fallback."""
    global _fx_cache

    try:
        raw_rate = await asyncio.to_thread(_fetch_usdhkd_rate)
    except Exception:
        raw_rate = None

    rate = _is_valid_usdhkd_rate(raw_rate)
    as_of = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    if rate is None:
        fallback_rate = _FX_USDHKD_FALLBACK_RATE
        return {
            "pair": "USDHKD",
            "rate": round(fallback_rate, 4),
            "inverse_rate": round(1.0 / fallback_rate, 4),
            "as_of": as_of,
            "source": "fallback",
            "cached": False,
        }

    payload = {
        "pair": "USDHKD",
        "rate": round(rate, 4),
        "inverse_rate": round(1.0 / rate, 4),
        "as_of": as_of,
        "source": "yfinance",
        "cached": False,
    }
    _fx_cache = (time.time(), dict(payload))
    return payload


@router.get(
    "/markets/fx",
    summary="Live USD/HKD FX rate",
    description=(
        "Returns the live USD/HKD FX rate from Yahoo Finance (HKD=X) along "
        "with its inverse rate. Valid live rates are cached in-process for "
        "1 hour; upstream failures return a 7.78 fallback without polluting the cache."
    ),
)
async def get_market_fx() -> dict:
    now_ts = time.time()
    cached = _fx_cache
    if cached is not None and (now_ts - cached[0]) < _FX_TTL_SECONDS:
        return {**cached[1], "cached": True}

    payload = await _run_single_flight("fx", _fetch_and_cache_fx)
    return dict(payload)


async def warm_market_caches_async(
    tickers: tuple[str, ...] = FLAGSHIP_WARMUP_TICKERS,
    timeout_seconds: float = 20.0,
) -> dict[str, int]:
    """Pre-warm regime, flagship catalyst, FX, quote board, and sector caches concurrently without raising.

    Scheduled as a non-blocking background task on FastAPI startup so the first
    visit to `/`, `/list`, `/sectors`, and `/profile` serves macro regime,
    flagship catalysts, live USD/HKD FX, US/HKEX quote boards, and US/HKEX
    sector snapshots from warm cache.
    """
    started = time.perf_counter()
    tickers_csv = ",".join(tickers)
    warmup_keys = (
        *_WARMUP_SINGLE_FLIGHT_KEYS,
        *(f"catalyst:{sym}" for sym in _parse_catalyst_tickers(tickers_csv)),
    )
    try:
        (
            regime_res,
            catalysts_res,
            fx_res,
            quotes_us_res,
            quotes_hk_res,
            sectors_us_res,
            sectors_hk_res,
        ) = await asyncio.wait_for(
            asyncio.gather(
                get_market_regime(),
                get_market_catalysts(tickers=tickers_csv),
                get_market_fx(),
                get_market_quotes(market="us", refresh=False),
                get_market_quotes(market="hk", refresh=False),
                get_market_sectors(market="us"),
                get_market_sectors(market="hk"),
                return_exceptions=True,
            ),
            timeout=timeout_seconds,
        )
    except (asyncio.TimeoutError, TimeoutError):
        _cancel_orphaned_inflight_tasks(warmup_keys)
        logger.warning(
            "Market cache warmup timed out after %.2fs; first requests will fetch lazily.",
            timeout_seconds,
        )
        return {"regime_indices": 0, "catalysts": 0}
    except asyncio.CancelledError:
        _cancel_orphaned_inflight_tasks(warmup_keys)
        logger.debug("Market cache warmup cancelled.")
        raise
    except Exception as exc:
        logger.warning("Market cache warmup failed unexpectedly: %s", exc)
        return {"regime_indices": 0, "catalysts": 0}

    valid_index_count = 0
    if isinstance(regime_res, BaseException):
        logger.warning("Market regime warmup failed: %s", regime_res)
    elif isinstance(regime_res, dict):
        indices = regime_res.get("indices") or []
        valid_index_count = sum(
            1
            for row in indices
            if isinstance(row, dict) and row.get("last") is not None
        )

    catalyst_items: list[Any] = []
    if isinstance(catalysts_res, BaseException):
        logger.warning("Market catalysts warmup failed: %s", catalysts_res)
    elif isinstance(catalysts_res, dict):
        raw_items = catalysts_res.get("items")
        if isinstance(raw_items, list):
            catalyst_items = raw_items

    fx_warmed = 0
    if isinstance(fx_res, BaseException):
        logger.warning("Market FX warmup failed: %s", fx_res)
    elif isinstance(fx_res, dict) and fx_res.get("source") == "yfinance":
        fx_warmed = 1

    quotes_us_count = 0
    if isinstance(quotes_us_res, BaseException):
        logger.warning("Market US quotes warmup failed: %s", quotes_us_res)
    elif isinstance(quotes_us_res, dict):
        raw_us_rows = quotes_us_res.get("rows")
        if isinstance(raw_us_rows, list):
            quotes_us_count = len(raw_us_rows)

    quotes_hk_count = 0
    if isinstance(quotes_hk_res, BaseException):
        logger.warning("Market HK quotes warmup failed: %s", quotes_hk_res)
    elif isinstance(quotes_hk_res, dict):
        raw_hk_rows = quotes_hk_res.get("rows")
        if isinstance(raw_hk_rows, list):
            quotes_hk_count = len(raw_hk_rows)

    sectors_us_count = 0
    if isinstance(sectors_us_res, BaseException):
        logger.warning("Market US sectors warmup failed: %s", sectors_us_res)
    elif isinstance(sectors_us_res, dict):
        raw_us_sectors = sectors_us_res.get("sectors")
        if isinstance(raw_us_sectors, list):
            sectors_us_count = len(raw_us_sectors)

    sectors_hk_count = 0
    if isinstance(sectors_hk_res, BaseException):
        logger.warning("Market HK sectors warmup failed: %s", sectors_hk_res)
    elif isinstance(sectors_hk_res, dict):
        raw_hk_sectors = sectors_hk_res.get("sectors")
        if isinstance(raw_hk_sectors, list):
            sectors_hk_count = len(raw_hk_sectors)

    elapsed_ms = (time.perf_counter() - started) * 1000.0
    logger.debug(
        "Market cache warmup complete in %.0fms "
        "(regime_indices=%d, catalysts=%d, fx_warmed=%d, quotes_us=%d, quotes_hk=%d, "
        "sectors_us=%d, sectors_hk=%d).",
        elapsed_ms,
        valid_index_count,
        len(catalyst_items),
        fx_warmed,
        quotes_us_count,
        quotes_hk_count,
        sectors_us_count,
        sectors_hk_count,
    )
    return {
        "regime_indices": valid_index_count,
        "catalysts": len(catalyst_items),
    }
