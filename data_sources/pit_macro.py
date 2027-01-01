"""
Point-in-Time Cross-Asset Macro & Sector-ETF Regime (Zero Lookahead).

Fetches real historical daily OHLCV via Yahoo Finance (``auto_adjust=True``)
strictly truncated to ``bar_date <= as_of_date`` for:
  * Risk / Rates / FX : ``^VIX``, ``^TNX``, ``DX-Y.NYB``
  * Broad Indices     : ``SPY``, ``^HSI`` (with ``2800.HK`` fallback)
  * Sector ETF        : mapped by ticker/sector (``SOXX``, ``IGV``, ``QQQ``,
                        ``XLV``, ``XLY``, ``3067.HK``, ``KWEB``, ``2800.HK``,
                        ``XLF``, ``XLE``, ``XLI``) with 5d/20d excess returns
                        vs matched benchmark (``SPY`` or ``2800.HK``/``^HSI``).

Strict Zero-Lookahead Guarantees:
  1. Every series is defensively truncated to ``bar_date <= cutoff`` AND
     hard-asserted ``max(bar_date) <= cutoff`` before any metric is computed.
  2. In-memory and disk caches are keyed strictly by ``(symbol, cutoff_iso)``
     so historical cutoffs never collide with each other or with live runs.
  3. Cache files live under ``MARKETPULSE_PIT_CACHE_DIR`` or
     ``tempfile.gettempdir()/marketpulse_pit_cache/macro`` (zero hardcoded
     user paths) and are bypassed under pytest unless explicitly requested.
  4. Top-level indicator dicts include FRED-compatible fields (``value``,
     ``unit``, ``trend``, ``change``, ``change_pct``, ``date``, ``name``,
     ``symbol``, ``series_id``, ``source``) so both
     ``format_pit_macro_for_prompt()`` and legacy
     ``fred_macro.format_macro_for_prompt()`` render cleanly without errors.
"""

from __future__ import annotations

import json
import logging
import math
import os
import re
import statistics
import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

PIT_MACRO_SOURCE = "Yahoo Finance Macro"
PIT_MACRO_TAG = "pit_macro"

_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_ISO_DATETIME_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$"
)
_SAFE_FILE_RE = re.compile(r"[^A-Za-z0-9._-]+")

_CACHE_LOCK = threading.Lock()
_SERIES_CACHE: dict[tuple[str, str], list[tuple[date, float]]] = {}

# ── Ticker / Sector -> Sector ETF Mapping ─────────────────────────

_SEMI_TICKERS = frozenset({
    "NVDA", "AMD", "AVGO", "TSM", "ASML", "INTC", "MU", "QCOM", "ARM",
    "SMCI", "MRVL", "KLAC", "LRCX", "AMAT", "TXN", "ON", "NXPI", "ADI",
})
_CLOUD_SOFTWARE_TICKERS = frozenset({
    "MSFT", "CRM", "NOW", "ORCL", "ADBE", "PLTR", "SNOW", "CRWD", "PANW",
    "DDOG", "MDB", "NET", "INTU", "SAP", "WDAY", "TEAM", "ZS", "FTNT",
})
_BIG_TECH_TICKERS = frozenset({
    "AAPL", "GOOGL", "GOOG", "META", "AMZN", "NFLX", "UBER", "ABNB",
})
_PHARMA_HEALTH_TICKERS = frozenset({
    "LLY", "NVO", "JNJ", "PFE", "ABBV", "MRK", "UNH", "AMGN", "GILD",
    "TMO", "ISRG", "VRTX", "REGN", "BMY", "MRNA", "DHR", "ELV",
})
_AUTO_EV_DISCRETIONARY_TICKERS = frozenset({
    "TSLA", "RIVN", "LCID", "F", "GM", "NKE", "HD", "MCD", "SBUX",
    "BKNG", "LOW", "TJX", "CMG",
})
_US_FINANCIAL_TICKERS = frozenset({
    "JPM", "BAC", "GS", "MS", "WFC", "C", "V", "MA", "BLK", "SCHW", "AXP",
})
_US_ENERGY_TICKERS = frozenset({
    "XOM", "CVX", "COP", "SLB", "EOG", "OXY", "MPC", "PSX",
})
_US_INDUSTRIAL_TICKERS = frozenset({
    "RKLB", "LMT", "RTX", "NOC", "BA", "CAT", "GE", "HON", "DE", "UNP", "CEG",
})
_CHINA_ADR_TICKERS = frozenset({
    "BABA", "JD", "PDD", "BIDU", "NIO", "XPEV", "LI", "NTES", "TCEHY", "FUTU", "BILI",
})
_HK_TECH_EV_TICKERS = frozenset({
    "0700.HK", "9988.HK", "3690.HK", "9618.HK", "1810.HK", "9888.HK",
    "9999.HK", "1024.HK", "0981.HK", "0241.HK", "6618.HK",
    "1211.HK", "2015.HK", "9868.HK", "9866.HK", "0175.HK",
})
_HK_FINANCIAL_TICKERS = frozenset({
    "0005.HK", "1299.HK", "0388.HK", "2318.HK", "0939.HK", "1398.HK",
    "3988.HK", "0011.HK", "2628.HK", "0001.HK", "0016.HK",
})


def _parse_cutoff_date(as_of_date: str) -> date:
    """Strictly parse an ISO YYYY-MM-DD date or ISO-8601 timestamp into UTC date."""
    if not isinstance(as_of_date, str):
        raise ValueError(f"Invalid as_of_date {as_of_date!r}: expected ISO YYYY-MM-DD")
    text = as_of_date.strip()
    if not text:
        raise ValueError("as_of_date must be a non-empty ISO date (YYYY-MM-DD)")
    if _ISO_DATE_RE.match(text):
        return date.fromisoformat(text)
    if _ISO_DATETIME_RE.match(text):
        iso_text = text[:-1] + "+00:00" if text.endswith("Z") else text
        dt = datetime.fromisoformat(iso_text)
        dt_utc = dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
        return dt_utc.date()
    raise ValueError(
        f"Invalid as_of_date {as_of_date!r}: expected strict ISO YYYY-MM-DD or ISO-8601 timestamp"
    )


def _canonicalize_ticker(ticker: str) -> str:
    clean = str(ticker or "").strip().upper()
    if clean.endswith(".HK"):
        stem = clean[:-3]
        if stem.isdigit() and len(stem) < 4:
            return f"{stem.zfill(4)}.HK"
    return clean


def _default_cache_dir() -> Path:
    base = os.environ.get("MARKETPULSE_PIT_CACHE_DIR", "").strip()
    root = Path(base) if base else (Path(tempfile.gettempdir()) / "marketpulse_pit_cache")
    return root / "macro"


def _disk_cache_enabled(use_disk_cache: bool | None) -> bool:
    if use_disk_cache is not None:
        return bool(use_disk_cache)
    return not bool(os.environ.get("PYTEST_CURRENT_TEST"))


def clear_pit_macro_cache() -> None:
    """Clear in-memory PIT macro series cache (used by tests)."""
    with _CACHE_LOCK:
        _SERIES_CACHE.clear()


def _assert_no_future_bars(
    bars: list[tuple[date, float]],
    cutoff: date,
    symbol: str,
) -> None:
    """Hard-assert that zero bars exceed the PIT cutoff date."""
    if not bars:
        return
    max_bar = max(d for d, _ in bars)
    if max_bar > cutoff:
        raise RuntimeError(
            f"PIT lookahead violation in pit_macro for {symbol}: "
            f"max bar date {max_bar.isoformat()} > cutoff {cutoff.isoformat()}"
        )


def _cache_path(symbol: str, cutoff_iso: str, cache_dir: Path | None = None) -> Path:
    root = cache_dir if cache_dir is not None else _default_cache_dir()
    safe_sym = _SAFE_FILE_RE.sub("_", symbol.upper())
    return root / f"{safe_sym}__{cutoff_iso}.json"


def _read_disk_cache(
    symbol: str,
    cutoff: date,
    *,
    cache_dir: Path | None = None,
) -> list[tuple[date, float]] | None:
    cutoff_iso = cutoff.isoformat()
    path = _cache_path(symbol, cutoff_iso, cache_dir=cache_dir)
    if not path.is_file():
        return None
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
        if (
            not isinstance(payload, dict)
            or payload.get("symbol") != symbol.upper()
            or payload.get("as_of_date") != cutoff_iso
        ):
            return None
        raw_bars = payload.get("bars")
        if not isinstance(raw_bars, list):
            return None
        parsed: list[tuple[date, float]] = []
        for item in raw_bars:
            if not isinstance(item, dict):
                return None
            d_raw = item.get("date")
            v_raw = item.get("close")
            if not isinstance(d_raw, str) or not _ISO_DATE_RE.match(d_raw):
                return None
            bar_d = date.fromisoformat(d_raw)
            if bar_d > cutoff:
                # Fail-closed on poisoned/corrupt cache containing future bars
                logger.warning(
                    "Rejecting poisoned PIT macro cache %s (bar %s > cutoff %s)",
                    path.name,
                    bar_d,
                    cutoff,
                )
                return None
            val = float(v_raw)
            if not math.isfinite(val):
                continue
            if symbol.upper() == "^TNX":
                if val < 0:
                    continue
            elif val <= 0:
                continue
            parsed.append((bar_d, val))
        parsed.sort(key=lambda pair: pair[0])
        _assert_no_future_bars(parsed, cutoff, symbol)
        return parsed
    except Exception:
        return None


def _write_disk_cache(
    symbol: str,
    cutoff: date,
    bars: list[tuple[date, float]],
    *,
    cache_dir: Path | None = None,
) -> None:
    if not bars:
        return
    _assert_no_future_bars(bars, cutoff, symbol)
    cutoff_iso = cutoff.isoformat()
    path = _cache_path(symbol, cutoff_iso, cache_dir=cache_dir)
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "symbol": symbol.upper(),
            "as_of_date": cutoff_iso,
            "max_bar_date": max(d for d, _ in bars).isoformat(),
            "bars": [{"date": d.isoformat(), "close": round(v, 6)} for d, v in bars],
        }
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(payload), encoding="utf-8")
        tmp.replace(path)
    except Exception as exc:
        logger.debug("PIT macro disk cache write skipped for %s: %s", symbol, exc)


def _extract_pit_close_bars(
    hist: Any,
    cutoff: date,
    symbol: str,
    *,
    allow_zero: bool = False,
) -> list[tuple[date, float]]:
    """Extract sorted (date, close) bars strictly <= cutoff with hard assertion."""
    import pandas as pd

    if hist is None or getattr(hist, "empty", True):
        return []

    frame = hist
    if isinstance(frame.columns, pd.MultiIndex):
        frame = frame.copy()
        frame.columns = frame.columns.get_level_values(0)
    if "Close" not in frame.columns:
        return []

    by_date: dict[date, float] = {}
    for idx, raw_close in zip(frame.index, frame["Close"].tolist()):
        bar_date: date | None = None
        if isinstance(idx, datetime):
            bar_date = idx.date()
        elif isinstance(idx, date):
            bar_date = idx
        elif hasattr(idx, "date"):
            try:
                bar_date = idx.date()
            except Exception:
                bar_date = None
        elif isinstance(idx, str) and len(idx) >= 10 and _ISO_DATE_RE.match(idx[:10]):
            try:
                bar_date = date.fromisoformat(idx[:10])
            except ValueError:
                bar_date = None

        # Fail-closed on undated/unparseable bars or any bar strictly after cutoff
        if bar_date is None or bar_date > cutoff:
            continue

        try:
            val = float(raw_close)
        except (TypeError, ValueError):
            continue
        if not math.isfinite(val):
            continue
        if allow_zero:
            if val < 0:
                continue
        else:
            if val <= 0:
                continue
        by_date[bar_date] = val

    bars = sorted(by_date.items(), key=lambda pair: pair[0])
    _assert_no_future_bars(bars, cutoff, symbol)
    return bars


def fetch_pit_series(
    symbol: str,
    as_of_date: str,
    *,
    lookback_days: int = 150,
    use_disk_cache: bool | None = None,
    cache_dir: Path | None = None,
) -> list[tuple[date, float]]:
    """Fetch daily auto-adjusted close bars for ``symbol`` strictly <= ``as_of_date``.

    Cached strictly by ``(symbol.upper(), cutoff_iso)`` (never shares live cache).
    """
    cutoff = _parse_cutoff_date(as_of_date)
    cutoff_iso = cutoff.isoformat()
    sym = str(symbol or "").strip().upper()
    if not sym:
        return []

    cache_key = (sym, cutoff_iso)
    with _CACHE_LOCK:
        hit = _SERIES_CACHE.get(cache_key)
    if hit is not None:
        _assert_no_future_bars(hit, cutoff, sym)
        return list(hit)

    disk_on = _disk_cache_enabled(use_disk_cache)
    if disk_on:
        disk_hit = _read_disk_cache(sym, cutoff, cache_dir=cache_dir)
        if disk_hit is not None:
            with _CACHE_LOCK:
                _SERIES_CACHE[cache_key] = list(disk_hit)
            return list(disk_hit)

    import yfinance as yf

    start = cutoff - timedelta(days=max(90, int(lookback_days)))
    end = cutoff + timedelta(days=1)
    try:
        hist = yf.Ticker(sym).history(
            start=start.isoformat(),
            end=end.isoformat(),
            auto_adjust=True,
        )
    except Exception as exc:
        logger.warning("PIT macro fetch failed for %s @ %s: %s", sym, cutoff_iso, exc)
        return []

    bars = _extract_pit_close_bars(hist, cutoff, sym, allow_zero=(sym == "^TNX"))
    _assert_no_future_bars(bars, cutoff, sym)

    if bars:
        with _CACHE_LOCK:
            _SERIES_CACHE[cache_key] = list(bars)
        if disk_on:
            _write_disk_cache(sym, cutoff, bars, cache_dir=cache_dir)
    return bars


def _diff_n(bars: list[tuple[date, float]], n: int) -> float | None:
    if len(bars) <= n:
        return None
    cur = bars[-1][1]
    prev = bars[-(n + 1)][1]
    diff = cur - prev
    return round(diff, 4) if math.isfinite(diff) else None


def _pct_change_n(bars: list[tuple[date, float]], n: int) -> float | None:
    if len(bars) <= n:
        return None
    cur = bars[-1][1]
    prev = bars[-(n + 1)][1]
    if prev <= 0 or not math.isfinite(prev):
        return None
    pct = (cur - prev) / prev * 100.0
    return round(pct, 2) if math.isfinite(pct) else None


def _sma_n(bars: list[tuple[date, float]], n: int) -> float | None:
    if len(bars) < n:
        return None
    vals = [v for _, v in bars[-n:]]
    avg = sum(vals) / float(n)
    return round(avg, 4) if math.isfinite(avg) else None


def _realized_vol_20d(bars: list[tuple[date, float]]) -> tuple[float | None, float | None]:
    """Return (annualized_vol_20d_pct, daily_vol_20d_pct) from last <=20 daily returns."""
    if len(bars) < 6:
        return None, None
    rets: list[float] = []
    for i in range(1, len(bars)):
        prev = bars[i - 1][1]
        cur = bars[i][1]
        if prev > 0 and math.isfinite(prev) and math.isfinite(cur):
            rets.append((cur - prev) / prev)
    window = rets[-20:]
    if len(window) < 5:
        return None, None
    daily_std = statistics.stdev(window)
    if not math.isfinite(daily_std) or daily_std < 0:
        return None, None
    ann_vol = round(daily_std * math.sqrt(252.0) * 100.0, 2)
    daily_vol = round(daily_std * 100.0, 2)
    return ann_vol, daily_vol


def _trend_from_pct(pct: float | None, threshold: float = 0.25) -> str:
    if pct is None or not math.isfinite(pct):
        return "unknown"
    if pct > threshold:
        return "rising"
    if pct < -threshold:
        return "falling"
    return "stable"


def resolve_sector_etf(
    tickers: list[str] | None = None,
    sector: dict[str, Any] | str | None = None,
) -> tuple[str, list[str], str, list[str]]:
    """Resolve ``(primary_etf, fallback_etfs, sector_label, benchmark_candidates)``.

    Maps ticker symbols first, then sector text hints, defaulting cleanly to
    ``QQQ`` vs ``SPY`` for US equities or ``2800.HK`` vs ``^HSI`` for HKEX.
    """
    norm_tickers = [_canonicalize_ticker(t) for t in (tickers or []) if str(t or "").strip()]
    is_hk = any(t.endswith(".HK") for t in norm_tickers)

    for tk in norm_tickers:
        if tk in _SEMI_TICKERS:
            return ("SOXX", ["SMH", "QQQ"], "Semiconductors", ["SPY"])
        if tk in _CLOUD_SOFTWARE_TICKERS:
            return ("IGV", ["QQQ"], "Cloud & Software", ["SPY"])
        if tk in _PHARMA_HEALTH_TICKERS:
            return ("XLV", ["IBB"], "Healthcare & Pharma", ["SPY"])
        if tk in _AUTO_EV_DISCRETIONARY_TICKERS:
            return ("XLY", ["QQQ"], "Auto / EV & Consumer Discretionary", ["SPY"])
        if tk in _BIG_TECH_TICKERS:
            return ("QQQ", ["IGV"], "Large-Cap Technology", ["SPY"])
        if tk in _US_FINANCIAL_TICKERS:
            return ("XLF", [], "US Financials", ["SPY"])
        if tk in _US_ENERGY_TICKERS:
            return ("XLE", [], "US Energy", ["SPY"])
        if tk in _US_INDUSTRIAL_TICKERS:
            return ("XLI", [], "Industrials & Aerospace", ["SPY"])
        if tk in _CHINA_ADR_TICKERS:
            return ("KWEB", ["FXI"], "China Internet / ADR", ["SPY"])
        if tk in _HK_TECH_EV_TICKERS:
            return ("3067.HK", ["KWEB", "2800.HK"], "HK/China Tech & EV", ["2800.HK", "^HSI"])
        if tk in _HK_FINANCIAL_TICKERS:
            return ("2800.HK", ["^HSI"], "HKEX Broad / Financials", ["^HSI"])

    if isinstance(sector, dict):
        blob = " ".join(
            str(sector.get(k) or "") for k in ("name", "description")
        ).lower()
    else:
        blob = str(sector or "").lower()

    if is_hk:
        if any(w in blob for w in ("tech", "internet", "ai", "semi", "ev", "auto", "software", "cloud")):
            return ("3067.HK", ["KWEB", "2800.HK"], "HK/China Tech & Innovation", ["2800.HK", "^HSI"])
        return ("2800.HK", ["^HSI"], "HKEX Broad Market", ["^HSI"])

    if any(w in blob for w in ("semi", "chip", "gpu", "foundry", "wafer")):
        return ("SOXX", ["SMH", "QQQ"], "Semiconductors", ["SPY"])
    if any(w in blob for w in ("cloud", "software", "saas", "cyber")):
        return ("IGV", ["QQQ"], "Cloud & Software", ["SPY"])
    if any(w in blob for w in ("pharma", "bio", "health", "drug", "med")):
        return ("XLV", ["IBB"], "Healthcare & Pharma", ["SPY"])
    if any(w in blob for w in ("auto", "electric vehicle", " ev", "ev/", "consumer", "retail")):
        return ("XLY", ["QQQ"], "Auto / EV & Consumer Discretionary", ["SPY"])
    if any(w in blob for w in ("china", "hong kong", "hkex", "hang seng")):
        return ("KWEB", ["3067.HK"], "China / HK Tech", ["SPY"])
    if any(w in blob for w in ("financ", "bank", "insur")):
        return ("XLF", [], "Financials", ["SPY"])
    if any(w in blob for w in ("energy", "oil", "gas")):
        return ("XLE", [], "Energy", ["SPY"])
    if any(w in blob for w in ("space", "aerospace", "defense", "industr")):
        return ("XLI", [], "Industrials & Aerospace", ["SPY"])
    return ("QQQ", [], "Tech / Growth", ["SPY"])


def _build_vix_entry(bars: list[tuple[date, float]]) -> dict[str, Any]:
    spot = round(bars[-1][1], 2)
    bar_date = bars[-1][0].isoformat()
    chg_5d = _diff_n(bars, 5)
    chg_5d_pct = _pct_change_n(bars, 5)
    chg_20d = _diff_n(bars, 20)
    chg_20d_pct = _pct_change_n(bars, 20)
    if spot < 15.0:
        regime = "low"
    elif spot < 25.0:
        regime = "elevated"
    else:
        regime = "high"
    return {
        "name": "VIX Volatility Index",
        "symbol": "^VIX",
        "series_id": "VIXCLS",
        "source": PIT_MACRO_SOURCE,
        "unit": "index",
        "value": spot,
        "spot": spot,
        "date": bar_date,
        "as_of_bar_date": bar_date,
        "change": round(chg_5d, 2) if chg_5d is not None else None,
        "change_pct": chg_5d_pct,
        "change_5d": round(chg_5d, 2) if chg_5d is not None else None,
        "change_5d_pct": chg_5d_pct,
        "change_20d": round(chg_20d, 2) if chg_20d is not None else None,
        "change_20d_pct": chg_20d_pct,
        "regime": regime,
        "trend": _trend_from_pct(chg_5d_pct, threshold=2.0),
        "interpretation": {
            "rising": "Implied volatility rising — widening equity risk premia",
            "falling": "Implied volatility compressing — calmer risk backdrop",
            "high": "VIX >= 25 signals high stress / risk-off volatility regime",
            "low": "VIX < 15 signals low-volatility calm risk regime",
        },
    }


def _build_tnx_entry(bars: list[tuple[date, float]]) -> dict[str, Any]:
    spot = round(bars[-1][1], 3)
    bar_date = bars[-1][0].isoformat()
    chg_5d = _diff_n(bars, 5)
    chg_20d = _diff_n(bars, 20)
    chg_5d_bps = round(chg_5d * 100.0, 1) if chg_5d is not None else None
    chg_20d_bps = round(chg_20d * 100.0, 1) if chg_20d is not None else None
    chg_20d_pct = _pct_change_n(bars, 20)
    if spot < 3.0:
        regime = "low"
    elif spot <= 4.5:
        regime = "moderate"
    else:
        regime = "high"
    if chg_20d_bps is None:
        trend = "unknown"
    elif chg_20d_bps > 5.0:
        trend = "rising"
    elif chg_20d_bps < -5.0:
        trend = "falling"
    else:
        trend = "stable"
    return {
        "name": "10-Year Treasury Yield",
        "symbol": "^TNX",
        "series_id": "DGS10",
        "source": PIT_MACRO_SOURCE,
        "unit": "%",
        "value": spot,
        "spot": spot,
        "date": bar_date,
        "as_of_bar_date": bar_date,
        "change": round(chg_20d, 3) if chg_20d is not None else None,
        "change_pct": chg_20d_pct,
        "change_5d_bps": chg_5d_bps,
        "change_20d_bps": chg_20d_bps,
        "regime": regime,
        "trend": trend,
        "interpretation": {
            "rising": "Rising 10Y yields increase equity discount rates — headwind for long-duration growth",
            "falling": "Falling 10Y yields ease financial conditions — tailwind for growth multiples",
            "high": "10Y yield above 4.5% creates restrictive rate competition for equities",
            "low": "10Y yield below 3.0% is accommodative for equity valuations",
        },
    }


def _build_dxy_entry(bars: list[tuple[date, float]]) -> dict[str, Any]:
    spot = round(bars[-1][1], 2)
    bar_date = bars[-1][0].isoformat()
    chg_5d = _diff_n(bars, 5)
    chg_5d_pct = _pct_change_n(bars, 5)
    chg_20d_pct = _pct_change_n(bars, 20)
    if spot < 95.0:
        regime = "weak"
    elif spot <= 105.0:
        regime = "neutral"
    else:
        regime = "strong"
    return {
        "name": "US Dollar Index (DXY)",
        "symbol": "DX-Y.NYB",
        "series_id": "DXY",
        "source": PIT_MACRO_SOURCE,
        "unit": "index",
        "value": spot,
        "spot": spot,
        "date": bar_date,
        "as_of_bar_date": bar_date,
        "change": round(chg_5d, 2) if chg_5d is not None else None,
        "change_pct": chg_5d_pct,
        "change_5d_pct": chg_5d_pct,
        "change_20d_pct": chg_20d_pct,
        "regime": regime,
        "trend": _trend_from_pct(chg_5d_pct, threshold=0.3),
        "interpretation": {
            "rising": "Strengthening USD tightens global liquidity and weighs on multinationals/offshore equities",
            "falling": "Softening USD supports global liquidity and offshore/HKEX risk assets",
            "high": "DXY > 105 signals tight USD financial conditions",
            "low": "DXY < 95 signals accommodative USD backdrop",
        },
    }


def _build_index_entry(
    bars: list[tuple[date, float]],
    *,
    symbol: str,
    series_id: str,
    name: str,
    unit: str,
) -> dict[str, Any]:
    spot = round(bars[-1][1], 2)
    bar_date = bars[-1][0].isoformat()
    chg_5d = _diff_n(bars, 5)
    ret_5d = _pct_change_n(bars, 5)
    ret_20d = _pct_change_n(bars, 20)
    sma_50 = _sma_n(bars, 50)
    above_sma_50 = (spot > sma_50) if sma_50 is not None else None
    dist_sma_50_pct = (
        round((spot - sma_50) / sma_50 * 100.0, 2)
        if sma_50 is not None and sma_50 > 0
        else None
    )
    ann_vol_20d, daily_vol_20d = _realized_vol_20d(bars)
    return {
        "name": name,
        "symbol": symbol,
        "series_id": series_id,
        "source": PIT_MACRO_SOURCE,
        "unit": unit,
        "value": spot,
        "spot": spot,
        "date": bar_date,
        "as_of_bar_date": bar_date,
        "change": round(chg_5d, 2) if chg_5d is not None else None,
        "change_pct": ret_5d,
        "return_5d_pct": ret_5d,
        "return_20d_pct": ret_20d,
        "sma_50": round(sma_50, 2) if sma_50 is not None else None,
        "above_sma_50": above_sma_50,
        "dist_sma_50_pct": dist_sma_50_pct,
        "realized_vol_20d_pct": ann_vol_20d,
        "daily_vol_20d_pct": daily_vol_20d,
        "trend": _trend_from_pct(ret_5d, threshold=0.4),
        "interpretation": {
            "rising": f"{name} trending higher — constructive broad equity risk appetite",
            "falling": f"{name} pulling back — cautious broad equity backdrop",
        },
    }


def get_pit_macro(
    as_of_date: str,
    *,
    tickers: list[str] | None = None,
    sector: dict[str, Any] | str | None = None,
    use_disk_cache: bool | None = None,
    cache_dir: Path | None = None,
) -> dict[str, Any]:
    """Assemble strictly zero-lookahead cross-asset macro & sector-ETF regime.

    Every series is truncated to ``bar_date <= as_of_date`` and hard-asserted.
    Returns a FRED-compatible dict containing ``VIXCLS``, ``DGS10``, ``DXY``,
    ``SPY``, ``HSI``, ``SECTOR_ETF`` (when available), plus ``_regime`` and
    ``_meta``.
    """
    cutoff = _parse_cutoff_date(as_of_date)
    cutoff_iso = cutoff.isoformat()

    etf_primary, etf_fallbacks, sector_label, bench_candidates = resolve_sector_etf(
        tickers=tickers, sector=sector
    )

    # Deduplicated set of symbols to fetch concurrently
    symbols_to_fetch: list[str] = ["^VIX", "^TNX", "DX-Y.NYB", "SPY", "^HSI"]
    for sym in [etf_primary] + list(etf_fallbacks) + list(bench_candidates):
        if sym and sym not in symbols_to_fetch:
            symbols_to_fetch.append(sym)

    series_map: dict[str, list[tuple[date, float]]] = {}
    errors: list[str] = []

    def _load(sym: str) -> tuple[str, list[tuple[date, float]]]:
        bars = fetch_pit_series(
            sym,
            cutoff_iso,
            use_disk_cache=use_disk_cache,
            cache_dir=cache_dir,
        )
        return sym, bars

    with ThreadPoolExecutor(max_workers=min(6, len(symbols_to_fetch)), thread_name_prefix="pit_macro") as pool:
        futs = {pool.submit(_load, s): s for s in symbols_to_fetch}
        for fut in as_completed(futs):
            sym = futs[fut]
            try:
                _, bars = fut.result(timeout=30)
                _assert_no_future_bars(bars, cutoff, sym)
                series_map[sym] = bars
            except RuntimeError:
                # Re-raise hard lookahead violations immediately — never swallow!
                raise
            except Exception as exc:
                logger.warning("PIT macro worker failed for %s @ %s: %s", sym, cutoff_iso, exc)
                series_map[sym] = []
                errors.append(f"{sym}: {exc}")

    # If ^HSI failed, try 2800.HK fallback if not already fetched
    if not series_map.get("^HSI") and "2800.HK" not in series_map:
        bars_2800 = fetch_pit_series(
            "2800.HK", cutoff_iso, use_disk_cache=use_disk_cache, cache_dir=cache_dir
        )
        _assert_no_future_bars(bars_2800, cutoff, "2800.HK")
        series_map["2800.HK"] = bars_2800

    result: dict[str, Any] = {}
    max_bar_seen: date | None = None

    def _track_max(bars: list[tuple[date, float]]) -> None:
        nonlocal max_bar_seen
        if bars:
            d = bars[-1][0]
            if d > cutoff:
                raise RuntimeError(f"PIT lookahead violation: {d} > {cutoff}")
            if max_bar_seen is None or d > max_bar_seen:
                max_bar_seen = d

    if series_map.get("^VIX"):
        _track_max(series_map["^VIX"])
        result["VIXCLS"] = _build_vix_entry(series_map["^VIX"])
    else:
        errors.append("^VIX: empty")

    if series_map.get("^TNX"):
        _track_max(series_map["^TNX"])
        result["DGS10"] = _build_tnx_entry(series_map["^TNX"])
    else:
        errors.append("^TNX: empty")

    if series_map.get("DX-Y.NYB"):
        _track_max(series_map["DX-Y.NYB"])
        result["DXY"] = _build_dxy_entry(series_map["DX-Y.NYB"])
    else:
        errors.append("DX-Y.NYB: empty")

    if series_map.get("SPY"):
        _track_max(series_map["SPY"])
        result["SPY"] = _build_index_entry(
            series_map["SPY"],
            symbol="SPY",
            series_id="SPY",
            name="S&P 500 ETF (SPY)",
            unit="USD",
        )
    else:
        errors.append("SPY: empty")

    hsi_bars = series_map.get("^HSI") or series_map.get("2800.HK") or []
    hsi_sym = "^HSI" if series_map.get("^HSI") else "2800.HK"
    if hsi_bars:
        _track_max(hsi_bars)
        result["HSI"] = _build_index_entry(
            hsi_bars,
            symbol=hsi_sym,
            series_id="HSI",
            name="Hang Seng Index" if hsi_sym == "^HSI" else "Tracker Fund of HK (2800.HK)",
            unit="index" if hsi_sym == "^HSI" else "HKD",
        )
    else:
        errors.append("^HSI: empty")

    # Resolve best available Sector ETF + matched benchmark
    chosen_etf_sym: str | None = None
    chosen_etf_bars: list[tuple[date, float]] = []
    for cand in [etf_primary] + list(etf_fallbacks):
        if series_map.get(cand):
            chosen_etf_sym = cand
            chosen_etf_bars = series_map[cand]
            break

    chosen_bench_sym: str | None = None
    chosen_bench_bars: list[tuple[date, float]] = []
    for b_cand in bench_candidates:
        if series_map.get(b_cand):
            chosen_bench_sym = b_cand
            chosen_bench_bars = series_map[b_cand]
            break

    if chosen_etf_sym and chosen_etf_bars:
        _track_max(chosen_etf_bars)
        etf_entry = _build_index_entry(
            chosen_etf_bars,
            symbol=chosen_etf_sym,
            series_id=chosen_etf_sym,
            name=f"Sector ETF ({chosen_etf_sym} — {sector_label})",
            unit="HKD" if chosen_etf_sym.endswith(".HK") else "USD",
        )
        b_ret_5d = _pct_change_n(chosen_bench_bars, 5) if chosen_bench_bars else None
        b_ret_20d = _pct_change_n(chosen_bench_bars, 20) if chosen_bench_bars else None
        e_ret_5d = etf_entry.get("return_5d_pct")
        e_ret_20d = etf_entry.get("return_20d_pct")
        ex_5d = (
            round(e_ret_5d - b_ret_5d, 2)
            if e_ret_5d is not None and b_ret_5d is not None
            else None
        )
        ex_20d = (
            round(e_ret_20d - b_ret_20d, 2)
            if e_ret_20d is not None and b_ret_20d is not None
            else None
        )
        etf_entry.update({
            "sector_label": sector_label,
            "benchmark": chosen_bench_sym or (bench_candidates[0] if bench_candidates else "SPY"),
            "benchmark_return_5d_pct": b_ret_5d,
            "benchmark_return_20d_pct": b_ret_20d,
            "excess_5d_pct": ex_5d,
            "excess_20d_pct": ex_20d,
        })
        result["SECTOR_ETF"] = etf_entry
    else:
        errors.append(f"SECTOR_ETF({etf_primary}): empty")

    # Cross-asset regime summary (underscore-prefixed so fred_macro formatter skips cleanly)
    vix_data = result.get("VIXCLS") or {}
    tnx_data = result.get("DGS10") or {}
    dxy_data = result.get("DXY") or {}
    spy_data = result.get("SPY") or {}
    hsi_data = result.get("HSI") or {}
    sec_data = result.get("SECTOR_ETF") or {}

    vix_spot = vix_data.get("spot")
    vix_regime = vix_data.get("regime", "unknown")
    spy_above = spy_data.get("above_sma_50")
    if isinstance(vix_spot, (int, float)) and vix_spot >= 25.0:
        risk_regime = "risk_off"
    elif spy_above is False and isinstance(vix_spot, (int, float)) and vix_spot >= 20.0:
        risk_regime = "risk_off"
    elif spy_above is True and isinstance(vix_spot, (int, float)) and vix_spot < 20.0:
        risk_regime = "risk_on"
    else:
        risk_regime = "neutral"

    result["_regime"] = {
        "vix_spot": vix_spot,
        "vix_regime": vix_regime,
        "vix_high_20": (bool(vix_spot >= 20.0) if isinstance(vix_spot, (int, float)) else None),
        "treasury_10y_pct": tnx_data.get("spot"),
        "treasury_10y_20d_bps": tnx_data.get("change_20d_bps"),
        "dxy_spot": dxy_data.get("spot"),
        "dxy_20d_pct": dxy_data.get("change_20d_pct"),
        "spy_above_sma50": spy_above,
        "hsi_above_sma50": hsi_data.get("above_sma_50"),
        "sector_etf_symbol": sec_data.get("symbol"),
        "sector_excess_5d_pct": sec_data.get("excess_5d_pct"),
        "sector_excess_20d_pct": sec_data.get("excess_20d_pct"),
        "risk_regime": risk_regime,
    }

    indicators_fetched = sum(
        1 for k, v in result.items() if not k.startswith("_") and isinstance(v, dict)
    )
    if indicators_fetched == 0:
        api_status = "unavailable"
    elif errors:
        api_status = "partial"
    else:
        api_status = "ok"

    result["_meta"] = {
        "source": PIT_MACRO_SOURCE,
        "pit_source": PIT_MACRO_TAG,
        "api_status": api_status,
        "point_in_time": True,
        "as_of_date": cutoff_iso,
        "fetched_at": cutoff_iso,
        "max_bar_date": max_bar_seen.isoformat() if max_bar_seen else None,
        "indicators_fetched": indicators_fetched,
        "errors": errors or None,
    }
    return result


def format_pit_macro_for_prompt(macro_data: dict[str, Any] | None) -> str:
    """Format PIT cross-asset macro & sector-ETF regime into a compact LLM prompt block."""
    if not isinstance(macro_data, dict) or not macro_data:
        return ""
    meta = macro_data.get("_meta") or {}
    if meta.get("api_status") in ("unavailable", "error"):
        return ""
    available = [
        k for k, v in macro_data.items() if not str(k).startswith("_") and isinstance(v, dict)
    ]
    if not available:
        return ""

    as_of = meta.get("as_of_date") or meta.get("fetched_at") or "unknown"
    regime = macro_data.get("_regime") or {}
    lines = [
        "## POINT-IN-TIME CROSS-ASSET MACRO & SECTOR REGIME",
        f"Source: Yahoo Finance OHLCV (strictly <= {as_of}) | Risk Regime: {regime.get('risk_regime', 'neutral').upper()}",
        "",
    ]

    vix = macro_data.get("VIXCLS")
    if isinstance(vix, dict):
        parts = [f"spot {vix['spot']} ({vix.get('regime', 'unknown')} regime)"]
        if vix.get("change_5d") is not None:
            parts.append(f"5d {vix['change_5d']:+.2f} pts")
        if vix.get("change_20d") is not None:
            parts.append(f"20d {vix['change_20d']:+.2f} pts")
        lines.append(f"- **VIX (^VIX)** [as of {vix.get('date')}]: " + " | ".join(parts))

    tnx = macro_data.get("DGS10")
    if isinstance(tnx, dict):
        parts = [f"yield {tnx['spot']:.2f}% ({tnx.get('regime', 'moderate')})"]
        if tnx.get("change_5d_bps") is not None:
            parts.append(f"5d {tnx['change_5d_bps']:+.1f} bps")
        if tnx.get("change_20d_bps") is not None:
            parts.append(f"20d {tnx['change_20d_bps']:+.1f} bps")
        lines.append(f"- **US 10Y Treasury (^TNX)** [as of {tnx.get('date')}]: " + " | ".join(parts))

    dxy = macro_data.get("DXY")
    if isinstance(dxy, dict):
        parts = [f"level {dxy['spot']:.2f} ({dxy.get('regime', 'neutral')})"]
        if dxy.get("change_5d_pct") is not None:
            parts.append(f"5d {dxy['change_5d_pct']:+.2f}%")
        if dxy.get("change_20d_pct") is not None:
            parts.append(f"20d {dxy['change_20d_pct']:+.2f}%")
        lines.append(f"- **US Dollar Index (DXY)** [as of {dxy.get('date')}]: " + " | ".join(parts))

    for key, label in (("SPY", "S&P 500 (SPY)"), ("HSI", "Hang Seng (HSI)")):
        idx = macro_data.get(key)
        if not isinstance(idx, dict):
            continue
        parts = [f"spot {idx['spot']}"]
        if idx.get("return_5d_pct") is not None:
            parts.append(f"5d {idx['return_5d_pct']:+.2f}%")
        if idx.get("return_20d_pct") is not None:
            parts.append(f"20d {idx['return_20d_pct']:+.2f}%")
        if idx.get("above_sma_50") is not None:
            pos = "above" if idx["above_sma_50"] else "below"
            dist = idx.get("dist_sma_50_pct")
            dist_s = f" ({dist:+.1f}%)" if dist is not None else ""
            parts.append(f"{pos} 50d SMA{dist_s}")
        if idx.get("realized_vol_20d_pct") is not None:
            parts.append(f"20d ann. vol {idx['realized_vol_20d_pct']:.1f}%")
        lines.append(f"- **{label}** [as of {idx.get('date')}]: " + " | ".join(parts))

    sec = macro_data.get("SECTOR_ETF")
    if isinstance(sec, dict):
        sym = sec.get("symbol", "ETF")
        bench = sec.get("benchmark", "SPY")
        s_label = sec.get("sector_label", "Sector")
        parts = [f"spot {sec['spot']}"]
        if sec.get("return_5d_pct") is not None:
            ex5 = sec.get("excess_5d_pct")
            ex5_s = f" (excess {ex5:+.2f}% vs {bench})" if ex5 is not None else ""
            parts.append(f"5d {sec['return_5d_pct']:+.2f}%{ex5_s}")
        if sec.get("return_20d_pct") is not None:
            ex20 = sec.get("excess_20d_pct")
            ex20_s = f" (excess {ex20:+.2f}% vs {bench})" if ex20 is not None else ""
            parts.append(f"20d {sec['return_20d_pct']:+.2f}%{ex20_s}")
        if sec.get("above_sma_50") is not None:
            parts.append("above 50d SMA" if sec["above_sma_50"] else "below 50d SMA")
        lines.append(
            f"- **Sector ETF ({sym} — {s_label})** [as of {sec.get('date')}]: "
            + " | ".join(parts)
        )

    return "\n".join(lines)
