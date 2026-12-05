"""Close a price window on an exact number of trading sessions.

The track record used to score a week-old call against whatever the price was
on the day the checker ran. A call checked on day 20 was graded on a 20-day
move. These helpers take the close `trading_days` sessions after the entry
bar, and only when that bar already exists.
"""

from __future__ import annotations

import logging
import math
from datetime import date, datetime
from typing import Any

logger = logging.getLogger(__name__)

# A daily move past this is a bad print, not a real session.
_MAX_DAILY_ABS = 0.12
# Cap daily standard deviation at 4 percent before scaling to the window.
_MAX_DAILY_STD = 0.04


def _clean_daily_returns(values: list | None) -> list[float]:
    """Drop bad prints and treat values already in percent as fractions."""
    raw: list[float] = []
    for value in values or []:
        if value is None:
            continue
        try:
            number = float(value)
        except (TypeError, ValueError):
            continue
        if not math.isfinite(number):
            continue
        raw.append(number)
    if not raw:
        return []
    ordered = sorted(abs(v) for v in raw)
    median_abs = ordered[len(ordered) // 2]
    if median_abs > 0.5:
        raw = [v / 100.0 for v in raw]
    cleaned = []
    for number in raw:
        if abs(number) > 0.5:
            number = number / 100.0
        if abs(number) > _MAX_DAILY_ABS:
            continue
        cleaned.append(number)
    return cleaned


def _realized_vol_pct(values: list | None, trading_days: int) -> float | None:
    window = _clean_daily_returns(values)
    if len(window) < 5 or trading_days < 1:
        return None
    mean = sum(window) / len(window)
    var = sum((v - mean) ** 2 for v in window) / (len(window) - 1)
    std = min(var ** 0.5, _MAX_DAILY_STD)
    return std * (trading_days ** 0.5) * 100.0


def outcome_from_closes(
    closes: list[float],
    entry_index: int,
    trading_days: int = 5,
    benchmark: list[float] | None = None,
    daily_returns_into_entry: list[float] | None = None,
) -> dict[str, Any] | None:
    """Score one window from already-loaded closes. No network.

    `entry_index` is the last bar on or before the call. The outcome close is
    `trading_days` bars later. Returns None when that bar is not in the series,
    so a checker never substitutes today's price for a horizon that has not
    finished.
    """
    if trading_days < 1 or entry_index < 0 or entry_index >= len(closes):
        return None
    target = entry_index + trading_days
    if target >= len(closes):
        return None
    p0 = float(closes[entry_index])
    p1 = float(closes[target])
    if p0 == 0:
        return None
    change = (p1 - p0) / p0 * 100.0
    bench_change = None
    if benchmark is not None and target < len(benchmark) and entry_index < len(benchmark):
        b0 = float(benchmark[entry_index])
        b1 = float(benchmark[target])
        if b0 and math.isfinite(b0) and math.isfinite(b1):
            bench_change = (b1 - b0) / b0 * 100.0
    vol = _realized_vol_pct(daily_returns_into_entry, trading_days)
    excess = None if bench_change is None else change - bench_change
    return {
        "price": round(p1, 4),
        "price_at": round(p0, 4),
        "change_pct": round(change, 4),
        "benchmark_return_pct": None if bench_change is None else round(bench_change, 4),
        "excess_return_pct": None if excess is None else round(excess, 4),
        "realized_vol_pct": None if vol is None else round(vol, 4),
        "target_index": target,
    }


def _as_date(value: date | datetime | str) -> date:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    text = str(value).strip()
    if "T" in text:
        text = text.split("T", 1)[0]
    return date.fromisoformat(text[:10])


def _history(ticker: str, start: str, end: str):
    import pandas as pd
    import yfinance as yf

    hist = yf.Ticker(ticker).history(start=start, end=end, auto_adjust=True)
    if hist is None or hist.empty:
        return hist
    if isinstance(hist.columns, pd.MultiIndex):
        hist.columns = hist.columns.get_level_values(0)
    return hist


def close_at_horizon(
    ticker: str,
    as_of: date | datetime | str,
    trading_days: int = 5,
    benchmark: str | None = None,
) -> dict[str, Any] | None:
    """Realised close `trading_days` sessions after `as_of`.

    Returns None when Yahoo has no data or the horizon bar is not printed yet.
    """
    import pandas as pd

    try:
        cutoff = _as_date(as_of)
    except ValueError:
        logger.warning("close_at_horizon: bad as_of %r for %s", as_of, ticker)
        return None
    if benchmark is not None:
        bench_symbol = benchmark
    elif str(ticker).upper().endswith(".HK"):
        bench_symbol = "^HSI"
    else:
        bench_symbol = "SPY"
    start = (pd.Timestamp(cutoff) - pd.Timedelta(days=40)).date().isoformat()
    end = (pd.Timestamp(cutoff) + pd.Timedelta(days=trading_days * 3 + 14)).date().isoformat()
    try:
        hist = _history(ticker, start, end)
        if hist is None or hist.empty or "Close" not in hist.columns:
            return None
        dates = list(hist.index.date)
        positions = [i for i, d in enumerate(dates) if d <= cutoff]
        if not positions:
            return None
        entry_i = positions[-1]
        closes = [float(v) for v in hist["Close"].tolist()]
        rets = hist["Close"].pct_change().iloc[max(0, entry_i - 20) : entry_i + 1].dropna()
        daily = [float(v) for v in rets.tolist()]
        bench_closes = None
        if bench_symbol and bench_symbol.upper() != str(ticker).upper():
            bhist = _history(bench_symbol, start, end)
            if bhist is not None and not bhist.empty and "Close" in bhist.columns:
                aligned = []
                bdates = {d: float(px) for d, px in zip(bhist.index.date, bhist["Close"].tolist())}
                last = None
                for d in dates:
                    if d in bdates:
                        last = bdates[d]
                    aligned.append(last if last is not None else float("nan"))
                if any(v == v for v in aligned):  # not all NaN
                    bench_closes = aligned
        outcome = outcome_from_closes(
            closes,
            entry_i,
            trading_days,
            benchmark=bench_closes,
            daily_returns_into_entry=daily,
        )
        if outcome is None:
            return None
        outcome["benchmark_ticker"] = bench_symbol
        outcome["resolution_status"] = "resolved"
        outcome["settled_on"] = str(dates[outcome["target_index"]])
        return outcome
    except Exception as exc:
        logger.warning("close_at_horizon failed for %s @ %s: %s", ticker, as_of, exc)
        return None
