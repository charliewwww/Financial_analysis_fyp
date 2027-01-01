"""
Yahoo Finance Data Fetcher — stock prices, fundamentals, and key ratios.

Uses the `yfinance` library (free, no API key needed).
Provides: current price, price history, key financial metrics, and basic info.
"""

import contextvars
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
                info = {}  # drop current fundamentals to avoid lookahead
            else:
                info = stock.info
                hist = stock.history(period="3mo")

            if hist.empty:
                return {"ticker": ticker, "error": "No price data available"}

            current_price = hist["Close"].iloc[-1]

            # Calculate % changes
            change_1w = _pct_change(hist, days=5)
            change_1m = _pct_change(hist, days=21)

            return {
                "ticker": ticker,
                "price": round(float(current_price), 2),
                "change_1w_pct": round(float(change_1w), 2) if change_1w is not None else None,
                "change_1m_pct": round(float(change_1m), 2) if change_1m is not None else None,
                "volume": int(hist["Volume"].iloc[-1]) if not pd.isna(hist["Volume"].iloc[-1]) else None,
                "avg_volume": info.get("averageVolume"),
                "market_cap": info.get("marketCap"),
                "pe_ratio": info.get("trailingPE"),
                "forward_pe": info.get("forwardPE"),
                "revenue_ttm": info.get("totalRevenue"),
                "profit_margin": info.get("profitMargins"),
                "gross_margin": info.get("grossMargins"),
                "operating_margin": info.get("operatingMargins"),
                "eps_ttm": info.get("trailingEps"),
                "52w_high": info.get("fiftyTwoWeekHigh"),
                "52w_low": info.get("fiftyTwoWeekLow"),
                "sector": info.get("sector", "N/A"),
                "industry": info.get("industry", "N/A"),
                "summary": (info.get("longBusinessSummary") or "")[:300],
                "currency": info.get("currency", "USD"),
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
    clean = closes.dropna() if closes is not None else pd.Series(dtype=float)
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
        if past == 0:
            return None
        return round((price / past - 1) * 100, 2)

    volume = None
    if volumes is not None:
        vols = volumes.dropna()
        if not vols.empty and not pd.isna(vols.iloc[-1]):
            volume = int(vols.iloc[-1])
    return {
        "ticker": ticker,
        "price": round(price, 2),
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

    with ThreadPoolExecutor(max_workers=min(len(tickers), 6)) as pool:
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

    # Preserve original ticker order
    return [results[t] for t in tickers]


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


def _pct_change(hist: pd.DataFrame, days: int) -> float | None:
    """Calculate % price change over N trading days."""
    if len(hist) < days + 1:
        return None
    current = hist["Close"].iloc[-1]
    past = hist["Close"].iloc[-min(days + 1, len(hist))]
    if past == 0:
        return None
    return ((current - past) / past) * 100
