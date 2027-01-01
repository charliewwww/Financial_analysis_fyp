"""
Yahoo Finance Data Fetcher — stock prices, fundamentals, and key ratios.

Uses the `yfinance` library (free, no API key needed).
Provides: current price, price history, key financial metrics, and basic info.
"""

import contextvars
import math
import yfinance as yf
import pandas as pd
from datetime import datetime, timedelta
from concurrent.futures import ThreadPoolExecutor, as_completed
import time as _time

import logging

from data_sources.shared_fetch import get_pit_as_of_date

logger = logging.getLogger(__name__)

# Retry parameters for transient yfinance failures
_YFINANCE_RETRIES = 2
_YFINANCE_RETRY_DELAY = 1.0


def _finite_float(value, *, ndigits: int | None = None) -> float | None:
    """Return a finite float (optionally rounded), rejecting None/bool/NaN/Inf."""
    if value is None or isinstance(value, bool):
        return None
    try:
        num = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    if not math.isfinite(num):
        return None
    if ndigits is not None:
        num = round(num, ndigits)
    return 0.0 if num == 0.0 else num


def _finite_int(value) -> int | None:
    """Return an int for finite real numbers, rejecting None/bool/NaN/Inf."""
    num = _finite_float(value)
    return int(num) if num is not None else None


def get_stock_snapshot(ticker: str, as_of_date: str | None = None) -> dict:
    """
    Get a comprehensive snapshot of a stock for analysis.
    Includes automatic retry for transient yfinance failures.

    When ``as_of_date`` (YYYY-MM-DD) is given, the snapshot is frozen to price
    data on/before that date and current fundamentals are dropped, so the
    result contains no lookahead (used by the point-in-time backtest).
    """
    effective_as_of = (as_of_date or "").strip() or get_pit_as_of_date().strip() or None
    last_err = None
    for attempt in range(_YFINANCE_RETRIES + 1):
        try:
            stock = yf.Ticker(ticker)

            if effective_as_of:
                # Point-in-time: only data up to and including the cutoff.
                end = pd.Timestamp(effective_as_of) + pd.Timedelta(days=1)
                start = pd.Timestamp(effective_as_of) - pd.Timedelta(days=120)
                hist = stock.history(
                    start=start.date().isoformat(),
                    end=end.date().isoformat(),
                    auto_adjust=True,
                )
                if not hist.empty:
                    hist = hist[hist.index.date <= pd.Timestamp(effective_as_of).date()]
                info: dict = {}  # drop current fundamentals to avoid lookahead
            else:
                hist = stock.history(period="3mo")
                # Isolate stock.info: Yahoo rate-limiting or partial JSON on quoteSummary
                # must degrade gracefully to price-only instead of killing the ticker.
                info = {}
                try:
                    raw_info = stock.info
                    if isinstance(raw_info, dict):
                        info = raw_info
                except Exception as info_exc:
                    logger.warning(
                        "%s: fundamentals info unavailable (%s) — continuing with price history",
                        ticker,
                        info_exc,
                    )

            if hist is None or hist.empty or "Close" not in hist.columns:
                return {"ticker": ticker, "error": "No price data available"}

            clean_closes = pd.to_numeric(hist["Close"], errors="coerce").dropna()
            clean_closes = clean_closes[clean_closes.map(lambda x: math.isfinite(float(x)) and float(x) > 0)]
            if clean_closes.empty:
                return {"ticker": ticker, "error": "No valid finite close price available"}

            current_price = _finite_float(clean_closes.iloc[-1], ndigits=2)
            if current_price is None or current_price <= 0:
                return {"ticker": ticker, "error": "No valid finite close price available"}

            # Calculate % changes from cleaned finite close series
            change_1w = _pct_change_series(clean_closes, days=5)
            change_1m = _pct_change_series(clean_closes, days=21)

            vol_val = None
            if "Volume" in hist.columns:
                clean_vols = pd.to_numeric(hist["Volume"], errors="coerce").dropna()
                if not clean_vols.empty:
                    vol_val = _finite_int(clean_vols.iloc[-1])

            return {
                "ticker": ticker,
                "price": current_price,
                "change_1w_pct": _finite_float(change_1w, ndigits=2),
                "change_1m_pct": _finite_float(change_1m, ndigits=2),
                "volume": vol_val,
                "avg_volume": _finite_int(info.get("averageVolume")),
                "market_cap": _finite_float(info.get("marketCap")),
                "pe_ratio": _finite_float(info.get("trailingPE")),
                "forward_pe": _finite_float(info.get("forwardPE")),
                "revenue_ttm": _finite_float(info.get("totalRevenue")),
                "profit_margin": _finite_float(info.get("profitMargins")),
                "gross_margin": _finite_float(info.get("grossMargins")),
                "operating_margin": _finite_float(info.get("operatingMargins")),
                "eps_ttm": _finite_float(info.get("trailingEps")),
                "52w_high": _finite_float(info.get("fiftyTwoWeekHigh")),
                "52w_low": _finite_float(info.get("fiftyTwoWeekLow")),
                "sector": info.get("sector") or "N/A",
                "industry": info.get("industry") or "N/A",
                "summary": (str(info.get("longBusinessSummary") or ""))[:300],
                "currency": info.get("currency") or "USD",
                "error": None,
            }
        except Exception as e:
            last_err = e
            if attempt < _YFINANCE_RETRIES:
                logger.warning("%s: attempt %d/%d failed (%s) — retrying in %.1fs",
                               ticker, attempt + 1, _YFINANCE_RETRIES + 1, e,
                               _YFINANCE_RETRY_DELAY * (attempt + 1))
                _time.sleep(_YFINANCE_RETRY_DELAY * (attempt + 1))

    return {"ticker": ticker, "error": str(last_err)}


def quote_from_closes(
    ticker: str,
    closes: pd.Series | None,
    volumes: pd.Series | None = None,
) -> dict:
    """Compact quote from a close series: last price, 1-day and 1-week change."""
    clean = pd.to_numeric(closes, errors="coerce").dropna() if closes is not None else pd.Series(dtype=float)
    clean = clean[clean.map(lambda x: math.isfinite(float(x)) and float(x) > 0)]
    if clean.empty:
        return {
            "ticker": ticker,
            "price": None,
            "change_1d_pct": None,
            "change_1w_pct": None,
            "volume": None,
            "error": "No price data",
        }
    price = float(clean.iloc[-1])

    def _chg(bars_back: int) -> float | None:
        if len(clean) <= bars_back:
            return None
        past = float(clean.iloc[-(bars_back + 1)])
        if past == 0 or not math.isfinite(past):
            return None
        return _finite_float((price / past - 1) * 100, ndigits=2)

    volume = None
    if volumes is not None:
        vols = pd.to_numeric(volumes, errors="coerce").dropna()
        if not vols.empty:
            volume = _finite_int(vols.iloc[-1])
    return {
        "ticker": ticker,
        "price": _finite_float(price, ndigits=2),
        "change_1d_pct": _chg(1),
        "change_1w_pct": _chg(5),
        "volume": volume,
        "error": None,
    }


def _download_field(frame: pd.DataFrame, ticker: str, field: str, single: bool) -> pd.Series:
    if frame is None or frame.empty:
        return pd.Series(dtype=float)
    columns = frame.columns
    if isinstance(columns, pd.MultiIndex):
        if (ticker, field) in columns:
            return frame[(ticker, field)]
        if (field, ticker) in columns:
            return frame[(field, ticker)]
        return pd.Series(dtype=float)
    if single and field in columns:
        return frame[field]
    return pd.Series(dtype=float)


def get_quote_board(tickers: list[str]) -> list[dict]:
    """One batched price download for a ticker list. No per-name fundamentals."""
    symbols: list[str] = []
    seen: set[str] = set()
    for raw in tickers:
        ticker = (raw or "").strip().upper()
        if ticker and ticker not in seen:
            seen.add(ticker)
            symbols.append(ticker)
    if not symbols:
        return []
    try:
        frame = yf.download(
            symbols[0] if len(symbols) == 1 else symbols,
            period="1mo",
            auto_adjust=True,
            progress=False,
            threads=True,
            group_by="ticker",
        )
    except Exception as exc:
        logger.warning("Quote board download failed: %s", exc)
        return [
            {**quote_from_closes(ticker, None), "error": str(exc)}
            for ticker in symbols
        ]
    single = len(symbols) == 1
    return [
        quote_from_closes(
            ticker,
            _download_field(frame, ticker, "Close", single),
            _download_field(frame, ticker, "Volume", single),
        )
        for ticker in symbols
    ]


def get_sector_prices(tickers: list[str]) -> list[dict]:
    """
    Get price snapshots for all tickers in a sector — concurrently.
    Returns a list of snapshot dicts (order matches input tickers).
    """
    if not tickers:
        return []

    results: dict[str, dict] = {}

    pool = ThreadPoolExecutor(max_workers=min(len(tickers), 6), thread_name_prefix="yf_prices")
    try:
        future_to_ticker = {
            pool.submit(contextvars.copy_context().run, get_stock_snapshot, t): t
            for t in tickers
        }
        for future in as_completed(future_to_ticker):
            ticker = future_to_ticker[future]
            try:
                results[ticker] = future.result(timeout=60)
            except Exception as e:
                logger.error("%s fetch failed: %s", ticker, e)
                results[ticker] = {"ticker": ticker, "error": str(e)}
    finally:
        pool.shutdown(wait=False, cancel_futures=True)

    # Preserve original ticker order
    return [results.get(t, {"ticker": t, "error": "Fetch did not complete"}) for t in tickers]


def get_price_history(ticker: str, period: str = "6mo") -> pd.DataFrame:
    """
    Get OHLCV price history for a stock.

    Args:
        ticker: Stock ticker symbol
        period: Time period ('1mo', '3mo', '6mo', '1y', '2y', '5y')

    Returns:
        DataFrame with Date, Open, High, Low, Close, Volume columns
    """
    pit = get_pit_as_of_date().strip()
    if pit:
        return get_price_history_as_of(ticker, pit, lookback_days=400)
    try:
        stock = yf.Ticker(ticker)
        hist = stock.history(period=period)
        return hist
    except Exception as e:
        logger.warning("Failed to get price history for %s: %s", ticker, e)
        return pd.DataFrame()


def get_price_history_as_of(ticker: str, as_of_date: str, lookback_days: int = 400) -> pd.DataFrame:
    """
    Point-in-time OHLCV history ending on/before ``as_of_date`` (YYYY-MM-DD).

    Used by the backtest so indicators reflect only what was known at the
    cutoff — no lookahead. Returns an empty DataFrame on failure.
    """
    try:
        end = pd.Timestamp(as_of_date) + pd.Timedelta(days=1)
        start = pd.Timestamp(as_of_date) - pd.Timedelta(days=lookback_days)
        hist = yf.Ticker(ticker).history(
            start=start.date().isoformat(),
            end=end.date().isoformat(),
            auto_adjust=True,
        )
        if not hist.empty:
            hist = hist[hist.index.date <= pd.Timestamp(as_of_date).date()]
        return hist
    except Exception as e:
        logger.warning("Failed as-of price history for %s @ %s: %s", ticker, as_of_date, e)
        return pd.DataFrame()


def _pct_change_series(closes: pd.Series, days: int) -> float | None:
    """Calculate finite % price change over N trading days from a cleaned close series."""
    if len(closes) < days + 1:
        return None
    current = _finite_float(closes.iloc[-1])
    past = _finite_float(closes.iloc[-min(days + 1, len(closes))])
    if current is None or past is None or past == 0:
        return None
    return _finite_float(((current - past) / past) * 100)


def _pct_change(hist: pd.DataFrame, days: int) -> float | None:
    """Calculate % price change over N trading days."""
    if hist is None or hist.empty or "Close" not in hist.columns:
        return None
    clean = pd.to_numeric(hist["Close"], errors="coerce").dropna()
    return _pct_change_series(clean, days)
