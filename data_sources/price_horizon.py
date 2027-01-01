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


def outcome_from_ohlc(
    opens: list[float],
    closes: list[float],
    entry_index: int,
    trading_days: int = 5,
    *,
    execution: str = "close",
    benchmark_opens: list[float] | None = None,
    benchmark_closes: list[float] | None = None,
    daily_returns_into_entry: list[float] | None = None,
) -> dict[str, Any] | None:
    """Score one trading-day window from OHLC series with selectable execution.

    * ``execution="close"``: enters at ``closes[entry_index]`` and exits at
      ``closes[entry_index + trading_days]`` (matches ``outcome_from_closes``).
    * ``execution="next_open"``: enters strictly at ``opens[entry_index + 1]``
      (the first trading session open after the decision bar, eliminating
      ``T_close`` lookahead) and exits at ``opens[entry_index + 1 + trading_days]``.

    Returns None when the required entry/exit bar does not exist or is not a
    positive finite number.
    """
    mode = str(execution or "close").strip().lower()
    if mode not in {"close", "next_open"}:
        raise ValueError(
            f"Unsupported execution mode {execution!r}: expected 'close' or 'next_open'"
        )
    if trading_days < 1 or entry_index < 0:
        return None

    if mode == "next_open":
        series = opens
        bench_series = benchmark_opens
        entry_bar = entry_index + 1
        exit_bar = entry_index + 1 + trading_days
    else:
        series = closes
        bench_series = benchmark_closes
        entry_bar = entry_index
        exit_bar = entry_index + trading_days

    if entry_bar >= len(series) or exit_bar >= len(series):
        return None
    try:
        p0 = float(series[entry_bar])
        p1 = float(series[exit_bar])
    except (TypeError, ValueError):
        return None
    if not (math.isfinite(p0) and math.isfinite(p1) and p0 > 0 and p1 > 0):
        return None

    change = (p1 - p0) / p0 * 100.0
    bench_change = None
    if (
        bench_series is not None
        and entry_bar < len(bench_series)
        and exit_bar < len(bench_series)
    ):
        try:
            b0 = float(bench_series[entry_bar])
            b1 = float(bench_series[exit_bar])
            if math.isfinite(b0) and math.isfinite(b1) and b0 > 0 and b1 > 0:
                bench_change = (b1 - b0) / b0 * 100.0
        except (TypeError, ValueError):
            bench_change = None

    vol = _realized_vol_pct(daily_returns_into_entry, trading_days)
    excess = None if bench_change is None else change - bench_change
    return {
        "entry_index_used": entry_bar,
        "target_index": exit_bar,
        "execution_mode": mode,
        "price_at": round(p0, 4),
        "price": round(p1, 4),
        "change_pct": round(change, 4),
        "benchmark_return_pct": None if bench_change is None else round(bench_change, 4),
        "excess_return_pct": None if excess is None else round(excess, 4),
        "realized_vol_pct": None if vol is None else round(vol, 4),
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


def _align_series(
    bhist,
    column: str,
    dates: list[date],
    *,
    exact_dates: bool = False,
) -> list[float] | None:
    if bhist is None or bhist.empty or column not in bhist.columns:
        return None
    aligned: list[float] = []
    raw_dates: set[date] = set()
    valid_bdates: dict[date, float] = {}
    for d, px in zip(bhist.index.date, bhist[column].tolist()):
        raw_dates.add(d)
        try:
            val = float(px)
        except (TypeError, ValueError):
            continue
        if math.isfinite(val) and val > 0:
            valid_bdates[d] = val
    last: float | None = None
    for d in dates:
        if d in valid_bdates:
            last = valid_bdates[d]
            aligned.append(last)
        elif exact_dates or d in raw_dates:
            # Never paper over missing dates under exact_dates or bad (0 / NaN) prints
            aligned.append(float("nan"))
        else:
            aligned.append(last if last is not None else float("nan"))
    if any(math.isfinite(v) and v > 0 for v in aligned):
        return aligned
    return None


def close_at_horizon(
    ticker: str,
    as_of: date | datetime | str,
    trading_days: int = 5,
    benchmark: str | None = None,
    execution: str = "close",
    use_hk_total_return_bench: bool = False,
) -> dict[str, Any] | None:
    """Realised outcome `trading_days` sessions after `as_of`.

    Supports ``execution="close"`` (default, backward compatible) and
    ``execution="next_open"`` (enters at the next session open after ``as_of``
    to avoid ``T_close`` lookahead). When ``use_hk_total_return_bench=True``
    for ``.HK`` tickers, tries Tracker Fund ``2800.HK`` first and falls back
    to ``^HSI`` if unavailable.

    Returns None when Yahoo has no data or the horizon bar is not printed yet.
    """
    import pandas as pd

    mode = str(execution or "close").strip().lower()
    if mode not in {"close", "next_open"}:
        raise ValueError(
            f"Unsupported execution mode {execution!r}: expected 'close' or 'next_open'"
        )

    try:
        cutoff = _as_date(as_of)
    except ValueError:
        logger.warning("close_at_horizon: bad as_of %r for %s", as_of, ticker)
        return None

    ticker_upper = str(ticker).upper()
    if benchmark is not None:
        bench_candidates = [benchmark]
    elif ticker_upper.endswith(".HK"):
        bench_candidates = ["2800.HK", "^HSI"] if use_hk_total_return_bench else ["^HSI"]
    else:
        bench_candidates = ["SPY"]

    start = (pd.Timestamp(cutoff) - pd.Timedelta(days=40)).date().isoformat()
    end = (pd.Timestamp(cutoff) + pd.Timedelta(days=trading_days * 3 + 14)).date().isoformat()
    try:
        hist = _history(ticker, start, end)
        if hist is None or hist.empty or "Close" not in hist.columns:
            return None
        if mode == "next_open" and "Open" not in hist.columns:
            return None
        dates = list(hist.index.date)
        positions = [i for i, d in enumerate(dates) if d <= cutoff]
        if not positions:
            return None
        entry_i = positions[-1]
        entry_bar = entry_i + 1 if mode == "next_open" else entry_i
        exit_bar = entry_bar + trading_days
        if trading_days < 1 or entry_bar >= len(dates) or exit_bar >= len(dates):
            return None

        closes = [float(v) for v in hist["Close"].tolist()]
        opens = (
            [float(v) for v in hist["Open"].tolist()]
            if "Open" in hist.columns
            else []
        )
        rets = hist["Close"].pct_change().iloc[max(0, entry_i - 20) : entry_i + 1].dropna()
        daily = [float(v) for v in rets.tolist()]

        def _has_valid_endpoints(series: list[float] | None) -> bool:
            if series is None or entry_bar >= len(series) or exit_bar >= len(series):
                return False
            v0 = series[entry_bar]
            v1 = series[exit_bar]
            return math.isfinite(v0) and math.isfinite(v1) and v0 > 0 and v1 > 0

        bench_symbol = bench_candidates[-1]
        bench_closes: list[float] | None = None
        bench_opens: list[float] | None = None
        for cand in bench_candidates:
            if not cand:
                continue
            if cand.upper() == ticker_upper:
                bench_symbol = cand
                break
            try:
                bhist = _history(cand, start, end)
            except Exception as exc:
                logger.warning(
                    "close_at_horizon: benchmark %s fetch failed for %s: %s",
                    cand,
                    ticker,
                    exc,
                )
                bhist = None
            if bhist is None or bhist.empty:
                continue
            aligned_close = _align_series(bhist, "Close", dates, exact_dates=True)
            aligned_open = _align_series(bhist, "Open", dates, exact_dates=True)
            required_aligned = aligned_open if mode == "next_open" else aligned_close
            if _has_valid_endpoints(required_aligned):
                bench_symbol = cand
                bench_closes = aligned_close
                bench_opens = aligned_open
                break

        outcome = outcome_from_ohlc(
            opens,
            closes,
            entry_i,
            trading_days,
            execution=mode,
            benchmark_opens=bench_opens,
            benchmark_closes=bench_closes,
            daily_returns_into_entry=daily,
        )
        if outcome is None:
            return None
        outcome["benchmark_ticker"] = bench_symbol
        outcome["resolution_status"] = "resolved"
        outcome["entry_date"] = str(dates[outcome["entry_index_used"]])
        outcome["settled_on"] = str(dates[outcome["target_index"]])
        return outcome
    except Exception as exc:
        logger.warning("close_at_horizon failed for %s @ %s: %s", ticker, as_of, exc)
        return None
