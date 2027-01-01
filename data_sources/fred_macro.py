"""
FRED Macro Data — fetch macroeconomic indicators from the Federal Reserve,
with a free, zero-API-key Yahoo Finance market-implied macro fallback.

Uses the FRED API (Federal Reserve Economic Data) to pull:
  - Federal Funds Rate (interest rate that moves everything)
  - CPI Year-over-Year (inflation)
  - GDP Growth Rate (economic health)
  - Unemployment Rate (labor market)
  - 10-Year Treasury Yield (bond market / risk appetite)
  - Consumer Sentiment (forward-looking demand indicator)

FREE FALLBACK (ZERO API KEY):
  When FRED_API_KEY is missing, fredapi is not installed, or FRED fails,
  falls back to 6 free global market-implied macro indicators via Yahoo Finance:
    - DGS10   (^TNX)      10-Year Treasury Yield
    - VIXCLS  (^VIX)      VIX Volatility Index
    - SP500   (^GSPC)     S&P 500 Index
    - HSI     (^HSI)      Hang Seng Index
    - DXY     (DX-Y.NYB)  US Dollar Index (DXY)
    - WTI_OIL (CL=F)      WTI Crude Oil

GRACEFUL DEGRADATION:
  If both FRED and Yahoo Finance fallback are unavailable, this module
  returns an unavailable `_meta` payload and the pipeline continues cleanly.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
import math
import os
import logging
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import quote

logger = logging.getLogger(__name__)

YFINANCE_MACRO_SOURCE = "Yahoo Finance Macro"

YFINANCE_MACRO_SERIES: dict[str, dict[str, Any]] = {
    "DGS10": {
        "symbol": "^TNX",
        "name": "10-Year Treasury Yield",
        "unit": "%",
        "description": (
            "Yield on US 10-year government bonds (CBOE ^TNX). The benchmark risk-free rate "
            "that directly impacts equity discount rates and growth-stock valuations."
        ),
        "interpretation": {
            "rising": "Money rotating to bonds — headwind for equities, especially high-P/E names",
            "falling": "Risk appetite increasing — tailwind for growth stocks and tech",
            "high": "Above 4.5% creates significant competition for equity capital",
            "low": "Below 3% makes equities relatively more attractive (TINA effect)",
        },
        "high_threshold": 4.5,
        "low_threshold": 3.0,
    },
    "VIXCLS": {
        "symbol": "^VIX",
        "name": "VIX Volatility Index",
        "unit": "index",
        "description": (
            "CBOE Volatility Index (^VIX) measuring 30-day implied S&P 500 equity volatility "
            "(market fear gauge and risk-premium barometer)."
        ),
        "interpretation": {
            "rising": "Risk aversion increasing — wider equity risk premia and tighter financial conditions",
            "falling": "Volatility compressing — calmer risk appetite supportive of equities",
            "high": "Above 25 signals elevated market stress — risk-off regime and valuation compression",
            "low": "Below 15 signals calm risk regime — favorable backdrop for growth equities",
        },
        "high_threshold": 25.0,
        "low_threshold": 15.0,
    },
    "SP500": {
        "symbol": "^GSPC",
        "name": "S&P 500 Index",
        "unit": "index",
        "description": (
            "Broad US large-cap equity benchmark (^GSPC) capturing overall US risk appetite "
            "and cross-sector earnings sentiment."
        ),
        "interpretation": {
            "rising": "Broad US equity momentum positive — constructive risk-on backdrop",
            "falling": "Broad US equities pulling back — cautious risk sentiment across sectors",
        },
    },
    "HSI": {
        "symbol": "^HSI",
        "name": "Hang Seng Index",
        "unit": "index",
        "description": (
            "Benchmark Hong Kong equity index (^HSI) reflecting Greater China and HKEX-listed "
            "market sentiment, policy expectations, and offshore liquidity."
        ),
        "interpretation": {
            "rising": "Hong Kong / Greater China risk appetite improving — tailwind for HKEX names",
            "falling": "Hong Kong / Greater China equities under pressure — regional liquidity headwind",
        },
    },
    "DXY": {
        "symbol": "DX-Y.NYB",
        "name": "US Dollar Index (DXY)",
        "unit": "index",
        "description": (
            "Trade-weighted US dollar index (DX-Y.NYB). A stronger dollar tightens global "
            "financial conditions and weighs on multinational USD earnings and offshore/HKEX flows."
        ),
        "interpretation": {
            "rising": "Strengthening USD — headwind for US multinational FX translation and offshore risk assets",
            "falling": "Softening USD — tailwind for global liquidity, commodities, and offshore/HKEX equities",
            "high": "Above 105 signals a strong dollar regime — tighter global USD liquidity",
            "low": "Below 95 signals a weak dollar regime — easier global financial conditions",
        },
        "high_threshold": 105.0,
        "low_threshold": 95.0,
    },
    "WTI_OIL": {
        "symbol": "CL=F",
        "name": "WTI Crude Oil",
        "unit": "USD/bbl",
        "description": (
            "Benchmark crude oil price — inflation, energy, and Asia import-cost barometer."
        ),
        "interpretation": {
            "rising": "Energy input costs climbing — upside inflation pressure and margin headwind for energy-importing sectors",
            "falling": "Crude prices easing — disinflationary relief for global supply chains and Asia import costs",
            "high": "At or above $90/bbl signals elevated energy inflation pressure — hawkish rate risk and cost squeeze",
            "mid": "Between $60 and $90/bbl signals a benign energy backdrop for inflation and global supply chains",
            "low": "At or below $60/bbl signals a disinflationary tailwind — lower transport/energy and Asia import costs",
        },
        "high_threshold": 90.0,
        "low_threshold": 60.0,
    },
}

# ── FRED Series IDs ───────────────────────────────────────────────
# These are the official FRED series identifiers.
# Documentation: https://fred.stlouisfed.org/docs/api/fred/
MACRO_SERIES = {
    "fed_funds_rate": {
        "series_id": "FEDFUNDS",
        "name": "Federal Funds Rate",
        "unit": "%",
        "frequency": "monthly",
        "description": (
            "The interest rate at which banks lend reserves to each other overnight. "
            "Set by the Federal Reserve. Higher rates = tighter monetary policy = "
            "more expensive borrowing = pressure on growth stocks and capex spending."
        ),
        "interpretation": {
            "rising": "Hawkish Fed — headwind for growth sectors, higher discount rates on future earnings",
            "falling": "Dovish Fed — tailwind for growth sectors, cheaper capital for expansion",
            "high": "Restrictive — companies pay more to borrow, consumers pay more for mortgages/credit",
            "low": "Accommodative — cheap money fuels investment and risk-taking",
        },
    },
    "cpi_yoy": {
        "series_id": "CPIAUCSL",
        "name": "CPI (Consumer Price Index)",
        "unit": "index",
        "frequency": "monthly",
        "yoy": True,  # We'll compute year-over-year change ourselves
        "description": (
            "Measures overall price inflation for urban consumers. "
            "Year-over-year change shows whether inflation is accelerating or cooling. "
            "High CPI → Fed stays hawkish → bad for equities, especially tech multiples."
        ),
        "interpretation": {
            "rising": "Inflation accelerating — Fed may hike further, compresses multiples",
            "falling": "Inflation cooling — Fed may pause/cut, expands multiples",
            "high": "Above 3% YoY is elevated — supply chain costs rising, margin pressure",
            "low": "Below 2% signals weak demand or deflation risk",
        },
    },
    "gdp_growth": {
        "series_id": "A191RL1Q225SBEA",
        "name": "Real GDP Growth Rate",
        "unit": "% annualized",
        "frequency": "quarterly",
        "description": (
            "Quarter-over-quarter GDP growth rate, seasonally adjusted annual rate. "
            "Measures total economic output growth. Negative = recession territory."
        ),
        "interpretation": {
            "rising": "Economy accelerating — demand for goods/services increasing",
            "falling": "Economy decelerating — capex cuts likely, demand weakening",
            "high": "Above 3% is strong — robust demand across sectors",
            "low": "Below 1% or negative — recession risk, defensive positioning",
        },
    },
    "unemployment": {
        "series_id": "UNRATE",
        "name": "Unemployment Rate",
        "unit": "%",
        "frequency": "monthly",
        "description": (
            "Percentage of labor force that is unemployed and actively seeking work. "
            "Rising unemployment → consumer spending drops → downstream demand falls."
        ),
        "interpretation": {
            "rising": "Labor market weakening — less consumer spending, less demand",
            "falling": "Tight labor market — wage inflation, strong consumer base",
            "high": "Above 5% signals weakness — hits consumer-facing sectors",
            "low": "Below 4% is very tight — wage pressure but strong demand",
        },
    },
    "treasury_10y": {
        "series_id": "DGS10",
        "name": "10-Year Treasury Yield",
        "unit": "%",
        "frequency": "daily",
        "description": (
            "Yield on US 10-year government bonds. The benchmark risk-free rate. "
            "When yields rise, money flows from equities to bonds. "
            "Directly impacts the discount rate used to value growth companies."
        ),
        "interpretation": {
            "rising": "Money rotating to bonds — headwind for equities, especially high-P/E names",
            "falling": "Risk appetite increasing — tailwind for growth stocks and tech",
            "high": "Above 4.5% creates significant competition for equity capital",
            "low": "Below 3% makes equities relatively more attractive (TINA effect)",
        },
    },
    "consumer_sentiment": {
        "series_id": "UMCSENT",
        "name": "U. of Michigan Consumer Sentiment",
        "unit": "index (1966=100)",
        "frequency": "monthly",
        "description": (
            "Forward-looking indicator of consumer confidence and spending intentions. "
            "Low sentiment → consumers defer big purchases → demand signal for supply chains."
        ),
        "interpretation": {
            "rising": "Consumers more optimistic — positive for discretionary spending",
            "falling": "Consumers pessimistic — pullback in spending ahead",
            "high": "Above 80 is healthy — broad-based demand",
            "low": "Below 60 signals distress — historically precedes spending drops",
        },
    },
}


def _load_yfinance_macro_series(symbol: str) -> list[tuple[str, float]]:
    """
    Fetch recent daily closing observations for a Yahoo Finance macro symbol.

    Returns ``[(date_str, float_val), ...]`` ordered oldest-to-newest, or ``[]``
    on failure or when running under pytest (``PYTEST_CURRENT_TEST`` set) so
    offline unit tests stay 100% deterministic unless monkeypatched.
    """
    if os.environ.get("PYTEST_CURRENT_TEST"):
        return []

    try:
        import yfinance as yf

        hist = yf.Ticker(symbol).history(period="10d", interval="1d")
        if hist is None or getattr(hist, "empty", True) or "Close" not in hist:
            return []

        close = hist["Close"].dropna()
        if close.empty:
            return []

        points: list[tuple[str, float]] = []
        for idx, val in close.items():
            fval = float(val)
            if not math.isfinite(fval):
                continue
            date_str = idx.strftime("%Y-%m-%d") if hasattr(idx, "strftime") else str(idx)[:10]
            points.append((date_str, fval))
        return points
    except Exception as exc:
        logger.debug("Yahoo Finance macro fetch failed for %s: %s", symbol, exc)
        return []


def _fetch_yfinance_macro_fallback() -> dict[str, Any]:
    """
    Fetch up to 6 free market-implied macro indicators via Yahoo Finance.

    Returns a FRED-compatible macro snapshot dict (with ``_meta``) when at
    least one indicator succeeds, or ``{}`` if all fetches fail (or when
    running under pytest without monkeypatching ``_load_yfinance_macro_series``).
    """
    raw_series: dict[str, list[tuple[str, float]]] = {}
    error_map: dict[str, str] = {}

    with ThreadPoolExecutor(max_workers=6, thread_name_prefix="yf_macro") as pool:
        future_to_key = {
            pool.submit(_load_yfinance_macro_series, cfg["symbol"]): key
            for key, cfg in YFINANCE_MACRO_SERIES.items()
        }
        for future in as_completed(future_to_key):
            key = future_to_key[future]
            try:
                points = future.result(timeout=20)
                if points:
                    raw_series[key] = points
                else:
                    error_map[key] = f"{key}: no data returned"
            except Exception as exc:
                error_map[key] = f"{key}: {exc}"

    if not raw_series:
        return {}

    result: dict[str, Any] = {}
    errors: list[str] = []

    for key, cfg in YFINANCE_MACRO_SERIES.items():
        points = raw_series.get(key)
        if not points:
            if key in error_map:
                errors.append(error_map[key])
            continue

        try:
            latest_date, latest_raw = points[-1]
            latest_value = float(latest_raw)
            if not math.isfinite(latest_value):
                errors.append(f"{key}: non-finite latest value")
                continue

            previous_value: float | None = None
            change: float | None = None
            change_pct: float | None = None
            trend = "unknown"

            if len(points) >= 2:
                prev_raw = float(points[-2][1])
                if math.isfinite(prev_raw):
                    previous_value = prev_raw
                    change = round(latest_value - previous_value, 4)
                    if previous_value != 0:
                        change_pct = round(((latest_value - previous_value) / abs(previous_value)) * 100.0, 2)
                    if abs(change) < 0.01:
                        trend = "stable"
                    elif change > 0:
                        trend = "rising"
                    else:
                        trend = "falling"

            rounded_prev = round(previous_value, 2) if previous_value is not None else None
            symbol = cfg["symbol"]

            result[key] = {
                "series_id": key,
                "symbol": symbol,
                "name": cfg["name"],
                "value": round(latest_value, 2),
                "previous": rounded_prev,
                "previous_value": rounded_prev,
                "change": change,
                "change_pct": change_pct,
                "trend": trend,
                "unit": cfg["unit"],
                "date": str(latest_date)[:10],
                "description": cfg["description"],
                "interpretation": cfg["interpretation"],
                "source": YFINANCE_MACRO_SOURCE,
                "url": f"https://finance.yahoo.com/quote/{quote(symbol, safe='')}",
            }
        except Exception as exc:
            errors.append(f"{key}: {exc}")

    if not result:
        return {}

    indicators_fetched = len(result)
    result["_meta"] = {
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "source": YFINANCE_MACRO_SOURCE,
        "api_status": "ok",
        "indicators_fetched": indicators_fetched,
        "fallback": True,
        "errors": errors if errors else None,
    }

    if errors:
        logger.warning(
            "Yahoo Finance macro fallback: %d indicator(s) failed — %s",
            len(errors),
            ", ".join(errors[:3]),
        )

    return result


def get_macro_snapshot() -> dict[str, Any]:
    """
    Fetch the latest values for all macro indicators from FRED, with automatic
    fallback to free Yahoo Finance market-implied macro indicators when FRED
    is unconfigured, unavailable, or fails.

    Returns a dict like:
        {
            "fed_funds_rate": {
                "value": 5.33,
                "date": "2024-01-01",
                "name": "Federal Funds Rate",
                "unit": "%",
                "description": "...",
                "interpretation": {...},
                "previous_value": 5.33,
                "change": 0.0,
                "trend": "stable",
            },
            "cpi_yoy": { ... },
            ...
            "_meta": {
                "fetched_at": "2024-12-15T10:00:00",
                "source": "FRED (Federal Reserve Economic Data)",
                "api_status": "ok",
            }
        }

    If FRED_API_KEY is not set or the API fails AND the Yahoo Finance fallback
    returns no indicators, returns:
        {"_meta": {"api_status": "unavailable", "reason": "..."}}
    """
    from config.settings import FRED_API_KEY

    if not FRED_API_KEY:
        logger.info("No FRED_API_KEY set — attempting Yahoo Finance market-implied macro fallback")
        fallback = _fetch_yfinance_macro_fallback()
        if fallback:
            logger.info(
                "Yahoo Finance macro fallback returned %d indicator(s)",
                fallback["_meta"]["indicators_fetched"],
            )
            return fallback
        logger.info("No FRED_API_KEY set — skipping macro data (set it in .env for richer analysis)")
        return {
            "_meta": {
                "api_status": "unavailable",
                "reason": "No FRED_API_KEY in .env — get a free key at https://fred.stlouisfed.org/docs/api/api_key.html",
                "source": "FRED (Federal Reserve Economic Data)",
            }
        }

    try:
        from fredapi import Fred
    except ImportError:
        logger.warning("fredapi not installed — attempting Yahoo Finance market-implied macro fallback")
        fallback = _fetch_yfinance_macro_fallback()
        if fallback:
            return fallback
        return {
            "_meta": {
                "api_status": "unavailable",
                "reason": "fredapi package not installed",
                "source": "FRED (Federal Reserve Economic Data)",
            }
        }

    try:
        fred = Fred(api_key=FRED_API_KEY)
    except Exception as e:
        logger.warning("FRED API init failed (%s) — attempting Yahoo Finance market-implied macro fallback", e)
        fallback = _fetch_yfinance_macro_fallback()
        if fallback:
            return fallback
        return {
            "_meta": {
                "api_status": "error",
                "reason": str(e),
                "source": "FRED (Federal Reserve Economic Data)",
            }
        }

    result: dict[str, Any] = {}
    errors = []

    for key, config in MACRO_SERIES.items():
        try:
            series = fred.get_series(
                config["series_id"],
                observation_start=(datetime.now() - timedelta(days=500)).strftime("%Y-%m-%d"),
            )

            # Drop NaN values and get recent data
            series = series.dropna()
            if series.empty:
                errors.append(f"{key}: no data returned")
                continue

            latest_value = float(series.iloc[-1])
            latest_date = series.index[-1].strftime("%Y-%m-%d")

            # For CPI, compute year-over-year percentage change.
            # NEVER return a raw index level (e.g. ~334) labelled as "% YoY".
            if config.get("yoy"):
                if len(series) < 13:
                    errors.append(f"{key}: insufficient observations ({len(series)} < 13) for YoY calculation")
                    continue
                current = float(series.iloc[-1])
                year_ago = float(series.iloc[-13])  # 12 months back (monthly data)
                if year_ago == 0:
                    errors.append(f"{key}: zero year-ago base value")
                    continue
                yoy_change = ((current - year_ago) / year_ago) * 100
                latest_value = round(yoy_change, 2)

            # Get previous value for trend detection
            previous_value = None
            change = None
            trend = "unknown"

            if len(series) >= 2:
                if config.get("yoy"):
                    if len(series) >= 14 and float(series.iloc[-14]) != 0:
                        prev_current = float(series.iloc[-2])
                        prev_year_ago = float(series.iloc[-14])
                        previous_value = round(((prev_current - prev_year_ago) / prev_year_ago) * 100, 2)
                else:
                    previous_value = float(series.iloc[-2])

                if previous_value is not None:
                    change = round(latest_value - previous_value, 4)
                    if abs(change) < 0.01:
                        trend = "stable"
                    elif change > 0:
                        trend = "rising"
                    else:
                        trend = "falling"

            result[key] = {
                "value": round(latest_value, 2),
                "date": latest_date,
                "name": config["name"],
                "unit": "% YoY" if config.get("yoy") else config["unit"],
                "description": config["description"],
                "interpretation": config["interpretation"],
                "previous_value": round(previous_value, 2) if previous_value is not None else None,
                "change": round(change, 4) if change is not None else None,
                "trend": trend,
            }

        except Exception as e:
            errors.append(f"{key}: {e}")
            continue

    if not result:
        logger.warning("FRED returned 0 indicators — attempting Yahoo Finance market-implied macro fallback")
        fallback = _fetch_yfinance_macro_fallback()
        if fallback:
            return fallback

    indicators_fetched = len(result)
    result["_meta"] = {
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "source": "FRED (Federal Reserve Economic Data)",
        "api_status": "ok" if len(errors) < len(MACRO_SERIES) else "partial",
        "indicators_fetched": indicators_fetched,
        "errors": errors if errors else None,
    }

    if errors:
        logger.warning("FRED: %d indicator(s) failed — %s", len(errors), ', '.join(errors[:3]))

    return result


def format_macro_for_prompt(macro_data: dict[str, Any]) -> str:
    """
    Format macro data into a clean text block for injection into analysis prompts.

    This is designed to be appended to the analysis prompt so the LLM
    can reason about how macro conditions affect the sector.

    Returns an empty string if no macro data is available.
    """
    if not isinstance(macro_data, dict) or not macro_data:
        return ""

    meta = macro_data.get("_meta", {})
    if meta.get("api_status") in ("unavailable", "error"):
        return ""

    available_keys = [
        k for k, v in macro_data.items()
        if not str(k).startswith("_") and isinstance(v, dict)
    ]
    if not available_keys:
        return ""

    if "_meta" in macro_data and meta.get("indicators_fetched") == 0:
        return ""

    is_yf_fallback = (
        meta.get("source") == YFINANCE_MACRO_SOURCE
        or any(macro_data[k].get("source") == YFINANCE_MACRO_SOURCE for k in available_keys)
    )

    fetched_str = str(meta.get("fetched_at") or "")[:10]
    if not fetched_str:
        fetched_str = str(macro_data[available_keys[0]].get("date") or "unknown")[:10]

    source_label = (
        "Market-Implied Macro Indicators (Yahoo Finance)"
        if is_yf_fallback
        else "FRED (Federal Reserve Economic Data)"
    )

    lines = [
        "## MACROECONOMIC CONTEXT",
        f"Source: {source_label} | Fetched: {fetched_str}",
        "",
        "These macro indicators provide context for how broader economic forces",
        "may be affecting this sector's supply chain and demand dynamics.",
        "",
    ]

    trend_icons = {
        "rising": "📈",
        "falling": "📉",
        "stable": "➡️",
        "unknown": "❓",
    }

    ordered_keys: list[str] = []
    for key in MACRO_SERIES:
        if key in macro_data and isinstance(macro_data[key], dict):
            ordered_keys.append(key)
    for key in YFINANCE_MACRO_SERIES:
        if key in macro_data and isinstance(macro_data[key], dict) and key not in ordered_keys:
            ordered_keys.append(key)
    for key in available_keys:
        if key not in ordered_keys:
            ordered_keys.append(key)

    for key in ordered_keys:
        data = macro_data.get(key)
        if not data:
            continue

        config = MACRO_SERIES.get(key) or YFINANCE_MACRO_SERIES.get(key) or {}
        icon = trend_icons.get(data.get("trend", "unknown"), "❓")
        value = data["value"]
        unit = data.get("unit", "")
        trend = data.get("trend", "unknown")
        change = data.get("change")
        change_pct = data.get("change_pct")
        name = data.get("name", key)

        # Format value with unit cleanly (keep no space before '%', space before words like 'index')
        unit_sep = "" if (not unit or unit.startswith("%")) else " "
        value_display = f"{value}{unit_sep}{unit}"

        # Format the change string
        change_str = ""
        if change is not None:
            if change_pct is not None:
                change_str = f" ({change:+.2f} / {change_pct:+.2f}% from previous)"
            else:
                change_str = f" ({change:+.2f} from previous)"

        is_yf_item = data.get("source") == YFINANCE_MACRO_SOURCE or (
            key in YFINANCE_MACRO_SERIES and key not in MACRO_SERIES
        )
        if is_yf_item:
            symbol = data.get("symbol") or config.get("symbol", "")
            series_id = data.get("series_id") or key
            if symbol and series_id:
                id_suffix = f" [Yahoo Finance: {symbol} / {series_id}]"
            elif series_id:
                id_suffix = f" [Yahoo Finance: {series_id}]"
            else:
                id_suffix = ""
        else:
            series_id = config.get("series_id") or data.get("series_id", "")
            id_suffix = f" [FRED: {series_id}]" if series_id else ""

        lines.append(f"### {name}{id_suffix}")
        lines.append(f"- **Current: {value_display}** {icon} Trend: {trend}{change_str}")
        lines.append(f"- Date: {data.get('date', 'N/A')}")

        # Add the relevant interpretation based on current trend
        interp = data.get("interpretation", {})
        if trend in interp:
            lines.append(f"- Signal: {interp[trend]}")

        # Add level-based interpretation
        if key == "fed_funds_rate":
            if value > 4.5:
                level_note = interp.get("high", "")
            elif value < 2.0:
                level_note = interp.get("low", "")
            else:
                level_note = ""
        elif key == "cpi_yoy":
            if value > 3.0:
                level_note = interp.get("high", "")
            elif value < 2.0:
                level_note = interp.get("low", "")
            else:
                level_note = ""
        elif key == "gdp_growth":
            if value > 3.0:
                level_note = interp.get("high", "")
            elif value < 1.0:
                level_note = interp.get("low", "")
            else:
                level_note = ""
        elif key == "unemployment":
            if value > 5.0:
                level_note = interp.get("high", "")
            elif value < 4.0:
                level_note = interp.get("low", "")
            else:
                level_note = ""
        elif key in ("treasury_10y", "DGS10"):
            if value > 4.5:
                level_note = interp.get("high", "")
            elif value < 3.0:
                level_note = interp.get("low", "")
            else:
                level_note = ""
        elif key == "consumer_sentiment":
            if value > 80:
                level_note = interp.get("high", "")
            elif value < 60:
                level_note = interp.get("low", "")
            else:
                level_note = ""
        elif key == "VIXCLS":
            if value > 25.0:
                level_note = interp.get("high", "")
            elif value < 15.0:
                level_note = interp.get("low", "")
            else:
                level_note = ""
        elif key == "DXY":
            if value > 105.0:
                level_note = interp.get("high", "")
            elif value < 95.0:
                level_note = interp.get("low", "")
            else:
                level_note = ""
        elif key == "WTI_OIL":
            if value >= 90.0:
                level_note = interp.get("high", "")
            elif value <= 60.0:
                level_note = interp.get("low", "")
            else:
                level_note = interp.get("mid", "")
        else:
            level_note = ""

        if level_note:
            lines.append(f"- Level: {level_note}")

        lines.append("")

    if is_yf_fallback:
        lines.append(
            "**Use these market-implied macro indicators to contextualize your sector analysis. "
            "How do current Treasury yields, equity volatility, broad index trends, USD strength, "
            "and crude oil prices affect this sector's valuation, supply chain, and demand outlook?**"
        )
    else:
        lines.append(
            "**Use these macro indicators to contextualize your sector analysis. "
            "How do current interest rates, inflation, and economic growth "
            "affect this sector's supply chain and demand outlook?**"
        )

    return "\n".join(lines)
