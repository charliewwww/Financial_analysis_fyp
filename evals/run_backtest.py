"""
Point-in-time model backtest — unified scoring, zero-lookahead execution,
multi-mode evaluation (full-desk, single-analyst, single-llm), blinding,
and full statistical rigor.

For each (model x ticker x cutoff) it runs the REAL analysis pipeline frozen to
the cutoff date (no lookahead: as-of prices/technicals + dated vector-store
news, no filings/macro, no RAG, no DB writes, use_lessons=False), then grades:

  * Prediction accuracy : graded via backend/app/services/horizon.py:is_correct
                          against the realized forward_return (defaulting to
                          next_open execution to avoid T_close lookahead).
  * Intent-to-treat     : attempted, completed, failed, unparsed, completion_rate,
                          intent_to_treat_hit_rate (zero silent error censoring).
  * Statistical rigor   : effective_n, Wilson CIs, p vs coin & always-up,
                          Brier & Brier Skill Score, Spearman IC, and net excess
                          return after 15 bps (US) / 40 bps (HKEX) frictions.
  * Modes               : full-desk (all 4 built-in specialists + House verdict),
                          single-analyst (legacy single graph), single-llm
                          (zero-debate PIT ablation).
  * Blinding (--anonymize): deterministic ticker/company/date scrubbing + price
                          rescaling for pre-cutoff contamination ablation.

Part B is a controlled head-to-head: the SAME fixed prompt through each model
(removes pipeline variance) for a clean speed/tokens/cost/depth comparison.

Outputs a full-provenance Markdown report + a raw JSON sidecar.

Usage:
    python -m evals.run_backtest --smoke --provider ollama --judge-provider none
    python -m evals.run_backtest --mode full-desk --execution next_open --temperature 0.0
    python -m evals.run_backtest --mode single-llm --anonymize --provider ollama
"""

from __future__ import annotations

import argparse
import copy
import hashlib
import inspect
import json
import math
import os
import re
import subprocess
import sys
import time
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Any

# ── Repo-root & backend importable + load env, DISABLE Langfuse for clean timing ──
ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT / "backend"
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from dotenv import load_dotenv  # noqa: E402
load_dotenv(ROOT / ".env")
# Drop tracing keys BEFORE importing the pipeline so LANGFUSE_ENABLED=False:
os.environ.pop("LANGFUSE_PUBLIC_KEY", None)
os.environ.pop("LANGFUSE_SECRET_KEY", None)

import agents.llm_client as _llm_client_mod  # noqa: E402
from agents.llm_client import (  # noqa: E402
    llm_credentials_override,
    call_llm,
    set_call_extra_body,
    reset_token_meter,
    get_token_meter,
)


@contextmanager
def _fallback_temperature_override(_temperature: float | None):
    yield


temperature_override = getattr(
    _llm_client_mod, "temperature_override", _fallback_temperature_override
)


@contextmanager
def _apply_temperature_override(temperature: float | None):
    """Apply `agents.llm_client.temperature_override` when available (or patched)."""
    ctx_fn = (
        temperature_override
        if temperature_override is not _fallback_temperature_override
        else getattr(
            _llm_client_mod, "temperature_override", _fallback_temperature_override
        )
    )
    with ctx_fn(temperature):
        yield
from app.services.horizon import (  # noqa: E402
    DEFAULT_NEUTRAL_BAND_PCT,
    HKEX_ROUND_TRIP_COST_BPS,
    MIN_MEANINGFUL_SAMPLES,
    US_ROUND_TRIP_COST_BPS,
    _is_finite_real,
    benchmark_for,
    binomial_p_value,
    brier_score,
    brier_skill_score,
    combine_horizon_stances,
    compute_prompt_hash,
    directional_breakdown,
    effective_sample_size,
    excess_strategy_return,
    information_coefficient,
    is_correct,
    is_directional,
    market_of,
    median,
    round_trip_cost_bps,
    strategy_return,
    wilson_interval,
)
from workflows.weekly_analysis import _run_sector_graph  # noqa: E402
from evals.llm_judge import run_llm_judge  # noqa: E402
from evals.point_in_time import fetch_point_in_time, forward_return  # noqa: E402
from models.state import PipelineState  # noqa: E402
from utils.structured_call import (  # noqa: E402
    extract_horizons,
    extract_structured_call,
    midpoint_pct,
)

DEEPSEEK_BASE = "https://api.deepseek.com"
OPENROUTER_BASE = "https://openrouter.ai/api/v1"
GEMINI_BASE = os.getenv("GEMINI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta/openai/")
OLLAMA_BASE = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434/v1")

# DeepSeek V4 defaults to (slow) thinking mode; disable it so the batch is
# tractable and the latency/cost comparison is apples-to-apples with Gemma
# (which has no thinking mode). Called out as a caveat in the report.
DEEPSEEK_THINKING_OFF = {"thinking": {"type": "disabled"}}

# Published per-1M-token pricing (input cache-miss / output). Sources:
#   DeepSeek: https://api-docs.deepseek.com/quick_start/pricing
#   Gemma:    OpenRouter /models endpoint (fetched live)
MODELS = [
    {"id": "deepseek-v4-pro",     "label": "DeepSeek V4 Pro",       "key_env": "DEEPSEEK_API_KEY",   "base": DEEPSEEK_BASE,   "in": 0.435, "out": 0.87, "extra_body": DEEPSEEK_THINKING_OFF},
    {"id": "deepseek-v4-flash",   "label": "DeepSeek V4 Flash",     "key_env": "DEEPSEEK_API_KEY",   "base": DEEPSEEK_BASE,   "in": 0.14,  "out": 0.28, "extra_body": DEEPSEEK_THINKING_OFF},
    {"id": "google/gemma-4-31b-it", "label": "Gemma 4 31B (OpenRouter)", "key_env": "OPENROUTER_API_KEY", "base": OPENROUTER_BASE, "in": 0.12,  "out": 0.35, "extra_body": None},
]

PROVIDER_MODELS: dict[str, list[dict]] = {
    "ollama": [
        {
            "id": os.getenv("OLLAMA_MODEL", "qwen2.5:14b"),
            "label": f"Ollama ({os.getenv('OLLAMA_MODEL', 'qwen2.5:14b')})",
            "key_env": "OLLAMA_API_KEY",
            "base": OLLAMA_BASE,
            "in": 0.0,
            "out": 0.0,
            "extra_body": None,
        },
    ],
    "gemini": [
        {
            "id": os.getenv("GEMINI_REASONING_MODEL", "gemini-2.5-flash"),
            "label": f"Gemini ({os.getenv('GEMINI_REASONING_MODEL', 'gemini-2.5-flash')})",
            "key_env": "GEMINI_API_KEY",
            "base": GEMINI_BASE,
            "in": 0.15,
            "out": 0.60,
            "extra_body": None,
        },
    ],
}

# Fixed, independent judge for reasoning-depth (same for all candidates).
JUDGE: dict | None = {"id": "deepseek-v4-pro", "key_env": "DEEPSEEK_API_KEY", "base": DEEPSEEK_BASE, "extra_body": DEEPSEEK_THINKING_OFF}

JUDGE_PRESETS: dict[str, dict | None] = {
    "deepseek": JUDGE,
    "ollama": {
        "id": os.getenv("OLLAMA_MODEL", "qwen2.5:14b"),
        "key_env": "OLLAMA_API_KEY",
        "base": OLLAMA_BASE,
        "extra_body": None,
    },
    "gemini": {
        "id": os.getenv("GEMINI_FAST_MODEL", "gemini-2.5-flash"),
        "key_env": "GEMINI_API_KEY",
        "base": GEMINI_BASE,
        "extra_body": None,
    },
    "none": None,
}

TICKERS = [
    ("NVDA", "NVIDIA", "Semiconductors / AI"),
    ("TSLA", "Tesla", "Automotive / EV"),
    ("LLY", "Eli Lilly", "Pharmaceuticals"),
]
CUTOFFS = ["2026-06-11", "2026-06-18", "2026-06-25"]

OUT_DIR = ROOT / "evals" / "backtest_results"

SINGLE_LLM_SYSTEM = (
    "You are a disciplined equity analyst performing a single-pass point-in-time "
    "evaluation with no multi-agent debate. Rely ONLY on the frozen snapshot provided. "
    "Do not invent external facts or dates. End with a fenced JSON block containing: "
    '{"signal": "BULLISH"|"BEARISH"|"NEUTRAL"|"NO_EDGE", "conviction": 1-5, '
    '"probability_up": 0.0-1.0, "expected_move_pct": float, "horizon_days": 5, '
    '"catalyst": "...", "risk": "..."}.'
)

SINGLE_LLM_PROMPT_TEMPLATE = (
    "Analyze {asset_label} as of {as_of_label} for the next 5 trading days using ONLY "
    "the frozen point-in-time snapshot below.\n\n"
    "FROZEN POINT-IN-TIME SNAPSHOT:\n{snapshot_json}\n\n"
    "Provide a concise 3-4 sentence thesis citing only the provided snapshot, then end "
    "with the required fenced JSON block."
)

# ── Anonymization constants (pure blinded pre-cutoff ablation) ─────

_COMPANY_STOPWORDS = frozenset({
    "inc", "corp", "corporation", "ltd", "limited", "plc", "holdings", "holding",
    "group", "company", "co", "the", "and", "for", "international", "global",
    "technologies", "technology", "pharmaceuticals", "semiconductors", "automotive",
    "energy", "bank", "financial", "services", "systems", "sa", "ag", "nv", "adr",
})

_PRICE_LEVEL_KEYS = frozenset({
    "price", "current_price", "open", "high", "low", "close",
    "prev_close", "previous_close", "day_high", "day_low",
    "week_52_high", "week_52_low", "fifty_two_week_high", "fifty_two_week_low",
    "52w_high", "52w_low",
    "ma_20", "ma_50", "ma_200", "sma_20", "sma_50", "sma_200",
    "sma20", "sma50", "sma200", "ema_12", "ema_26", "ema12", "ema26",
    "vwap", "support", "resistance", "support_level", "resistance_level",
    "pivot", "atr", "atr_14",
    "bb_upper", "bb_middle", "bb_lower",
    "bollinger_upper", "bollinger_middle", "bollinger_lower",
    "macd", "macd_line", "macd_signal", "macd_hist", "macd_histogram",
    "target_price", "stop_price", "invalidation_price",
})

_PERCENT_OR_RATIO_SUBSTRINGS = (
    "pct", "percent", "ratio", "rsi", "yield", "beta", "margin",
    "growth", "score", "rank", "position", "stoch", "adx", "vol_",
    "realized_vol", "volatility", "change_1", "change_3", "change_5",
    "change_10", "change_20", "change_ytd", "up_week_rate", "excess_",
    "zscore",
)

_BENCHMARK_TEXT_RE = re.compile(
    r"(?:(?<![A-Za-z0-9])\^(?:HSI|GSPC|IXIC|DJI)(?![A-Za-z0-9])"
    r"|(?<![A-Za-z0-9])2800\.HK(?![A-Za-z0-9])"
    r"|(?<![A-Za-z0-9])(?:SPY|HSI|HSCEI|HSTECH)(?![A-Za-z0-9])"
    r"|\bHang\s+Seng(?:\s+(?:Tech\s+)?Index)?\b"
    r"|\bTracker\s+Fund\s+of\s+HK\b"
    r"|\bS&P\s*500(?:\s+ETF)?\b"
    r"|恒生科技指數|恆生科技指數|恒生指數|恆生指數|恒指|恆指|國企指數|科指|標普500|納斯達克|納指)",
    re.IGNORECASE,
)
_SECTOR_ETF_TEXT_RE = re.compile(
    r"(?:(?<![A-Za-z0-9])3067\.HK(?![A-Za-z0-9])"
    r"|(?<![A-Za-z0-9])(?:SOXX|SMH|IGV|QQQ|XLV|IBB|XLY|KWEB|FXI|XLF|XLE|XLI)(?![A-Za-z0-9]))",
    re.IGNORECASE,
)
_VOL_INDEX_TEXT_RE = re.compile(
    r"(?:(?<![A-Za-z0-9])\^VIX(?![A-Za-z0-9])|(?<![A-Za-z0-9])VIXCLS(?![A-Za-z0-9]))",
    re.IGNORECASE,
)
_RATE_10Y_TEXT_RE = re.compile(
    r"(?:(?<![A-Za-z0-9])\^TNX(?![A-Za-z0-9])|(?<![A-Za-z0-9])DGS10(?![A-Za-z0-9]))",
    re.IGNORECASE,
)
_FX_INDEX_TEXT_RE = re.compile(
    r"(?:(?<![A-Za-z0-9])DX-Y\.NYB(?![A-Za-z0-9])|(?<![A-Za-z0-9])DXY(?![A-Za-z0-9])"
    r"|\bUS\s+Dollar\s+Index\b)",
    re.IGNORECASE,
)
_PROVIDER_HINT_RE = re.compile(
    r"(?:\bYahoo\s+Finance(?:\s+(?:OHLCV|Macro|HK))?\b"
    r"|\byfinance(?:_[A-Za-z0-9_]+)?\b"
    r"|(?<![A-Za-z])FRED(?![A-Za-z]))",
    re.IGNORECASE,
)
_FILING_REGULATOR_TEXT_RE = re.compile(
    r"(?<![A-Za-z])(?:SEC(?:\s+(?i:EDGAR))?|(?i:EDGAR))(?![A-Za-z])"
)
_FILING_REGULATOR_STRICT_RE = re.compile(
    r"(?<![A-Za-z])(?:SEC(?:\s+(?i:EDGAR))?|(?i:EDGAR|HKEXnews|HKEX|SEHK))(?![A-Za-z])"
)
_CURRENCY_CODE_RE = re.compile(
    r"(?<![A-Za-z])(?:HKEX_REPORTED|HKD|USD|CNY|RMB|EUR|GBP|JPY)(?![A-Za-z])"
)
_CJK_CURRENCY_RE = re.compile(r"(?:港元|港幣|美元|美金|人民幣)")
_CURRENCY_PREFIX_LEAK_RE = re.compile(r"(?<![A-Za-z])(?:HK|US)\$", re.IGNORECASE)
_EXCHANGE_CODE_RE = re.compile(
    r"(?:(?<![A-Za-z])(?:HKEXnews|HKEX|SEHK|NYSE|NASDAQ|SSE|SZSE)(?![A-Za-z])"
    r"|香港交易所|港交所|聯交所|披露易|港股|美股|華爾街|香港)",
    re.IGNORECASE,
)
_REGIONAL_OUTLET_RE = re.compile(
    r"(?:(?<![A-Za-z])(?:AAStocks|ETNet|HKEXnews|Eastmoney|Caixin|SCMP|Yahoo\s+Finance\s+HK)(?![A-Za-z])"
    r"|阿思達克|經濟通|信報|明報|東方日報)",
    re.IGNORECASE,
)

_ISO_DATE_RE = re.compile(r"(?<!\d)((?:19|20)\d{2})-(\d{2})-(\d{2})(?!\d)")
_DATE_OR_YEAR_RE = re.compile(
    r"(?<!\d)((?:19|20)\d{2})-(\d{2})-(\d{2})(?!\d)"
    r"|(?<!\d)((?:19|20)\d{2})(?!\d|\.\d|\.HK\b)"
)
_URL_RE = re.compile(r"https?://\S+", re.IGNORECASE)
_CURRENCY_PRICE_RE = re.compile(
    r"(?P<prefix>HK\$|US\$|\$)\s*(?P<num>\d+(?:,\d{3})*(?:\.\d+)?)"
    r"(?!\s*(?:[BMKT]\b|billion|million|trillion|thousand))",
    re.IGNORECASE,
)
_CODE_PRICE_RE = re.compile(
    r"(?<![A-Za-z])(?:HKD|USD|CNY|RMB|EUR|GBP|JPY)\s*(?P<num>\d+(?:,\d{3})*(?:\.\d+)?)"
    r"(?!\s*(?:[BMKT]\b|billion|million|trillion|thousand))",
    re.IGNORECASE,
)
_CJK_PRICE_RE = re.compile(
    r"(?P<num>\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:港元|港幣|美元|美金|人民幣)"
    r"(?!\s*(?:億|萬|兆))"
)
_PROPER_NOUN_SPAN_RE = re.compile(r"\b([A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})+)\b")
_SAFE_TITLE_WORDS = frozenset({
    "The", "This", "That", "These", "Those", "New", "High", "Low", "Strong",
    "Weak", "Higher", "Lower", "Gross", "Operating", "Net", "Free", "Cash",
    "Flow", "Price", "Target", "Market", "Cap", "Moving", "Average", "Technical",
    "Analysis", "Relative", "Strength", "Volume", "Revenue", "Earnings",
    "Guidance", "Quarter", "Annual", "Fiscal", "Weekly", "Monthly", "Daily",
    "Bullish", "Bearish", "Neutral", "Buy", "Sell", "Hold", "Expected", "Move",
    "Key", "Risk", "Catalyst", "Supply", "Chain", "Demand", "Growth", "Margin",
    "Margins", "Profit", "Sales", "Shares", "Stock", "Index", "Sector", "Data",
    "Report", "Update", "Consensus", "Estimate", "Estimates", "Valuation",
    "Multiple", "Yield", "Balance", "Sheet", "January", "February", "March",
    "April", "May", "June", "July", "August", "September", "October",
    "November", "December", "Monday", "Tuesday", "Wednesday", "Thursday",
    "Friday", "Saturday", "Sunday",
    # Standard SEC 8-K / periodic filing & macro boilerplate terms (never entity names)
    "Material", "Definitive", "Agreement", "Termination", "Bankruptcy",
    "Receivership", "Cybersecurity", "Incident", "Acquisition", "Disposition",
    "Assets", "Results", "Operations", "Release", "Creation", "Direct",
    "Financial", "Obligation", "Exit", "Restructuring", "Costs", "Impairments",
    "Delisting", "Listing", "Transfer", "Notice", "Unregistered", "Equity",
    "Securities", "Changes", "Certifying", "Accountant", "Reliance",
    "Statements", "Control", "Registrant", "Officer", "Director", "Departure",
    "Appointment", "Amendments", "Articles", "Bylaws", "Shareholder", "Vote",
    "Regulation", "Disclosure", "Other", "Events", "Exhibits", "Periodic",
    "Filing", "Volatility", "Treasury", "Sovereign", "Broad", "Peer", "Basket",
})

_FUNDAMENTAL_ABS_SCALE_KEYS = frozenset({
    "ttm_revenue",
    "free_cash_flow_ttm",
    "cash_and_equivalents",
    "total_debt",
    "ttm_eps",
    "ttm_eps_unadjusted",
    "split_factor_to_spot",
    "revenue_ttm",
    "eps_ttm",
    "market_cap",
    "enterprise_value",
})

_PRICE_ABS_SCALE_KEYS = frozenset({
    "revenue_ttm",
    "eps_ttm",
    "market_cap",
    "enterprise_value",
    "ttm_revenue",
    "ttm_eps",
    "free_cash_flow_ttm",
    "cash_and_equivalents",
    "total_debt",
})

_MACRO_DIMENSIONLESS_LEVEL_LABELS = frozenset({"VOL_INDEX", "RATE_10Y"})
_MACRO_ABS_LEVEL_KEYS = frozenset({"spot", "value", "sma_50", "change"})
_MACRO_UNIT_CURRENCY_CODES = frozenset({"USD", "HKD", "CNY", "RMB", "EUR", "GBP", "JPY"})
_MACRO_NEUTRAL_NAMES: dict[str, str] = {
    "VOL_INDEX": "Volatility Index",
    "RATE_10Y": "10Y Sovereign Yield",
    "FX_INDEX": "FX Trade-Weighted Index",
    "BENCH_01": "Broad Benchmark 01",
    "BENCH_02": "Broad Benchmark 02",
    "SECTOR_ETF": "Sector Peer Basket",
}
_TTM_METHOD_BLIND_MAP: dict[str, str] = {
    "annual_10k": "annual_filing",
    "ytd_rollforward": "ytd_rollforward",
    "four_quarters": "four_quarters",
    "hkex_annual_lagged": "annual_lagged",
    "hkex_quarterly_lagged": "quarterly_lagged",
}


def _is_leap_year(year: int) -> bool:
    return (year % 4 == 0 and year % 100 != 0) or (year % 400 == 0)


def _shift_iso_dates_and_years(text: str, *, cutoff_year: int | None, years: int = 10) -> str:
    """Shift ISO YYYY-MM-DD dates (incl. ISO-8601 timestamps) and nearby 4-digit
    years (incl. FY2026 / 2026Q2 / 2026年) forward by `years` in one pass."""
    if not text:
        return text

    def _repl(match: re.Match[str]) -> str:
        if match.group(1) is not None:
            yr = int(match.group(1)) + years
            mo = int(match.group(2))
            dy = int(match.group(3))
            if mo == 2 and dy == 29 and not _is_leap_year(yr):
                dy = 28
            return f"{yr:04d}-{mo:02d}-{dy:02d}"
        yr_str = match.group(4)
        if yr_str is not None and cutoff_year is not None:
            yr = int(yr_str)
            if (cutoff_year - 4) <= yr <= (cutoff_year + 2):
                return str(yr + years)
        return match.group(0)

    return _DATE_OR_YEAR_RE.sub(_repl, text)


def _deterministic_price_scale(ticker: str, cutoff: str) -> float:
    """Return a deterministic non-trivial price multiplier in [1.35, 3.80]."""
    digest = hashlib.sha256(f"{ticker.strip().upper()}|{cutoff.strip()}".encode("utf-8")).hexdigest()
    frac = int(digest[:8], 16) / float(0xFFFFFFFF)
    scale = round(1.35 + frac * 2.45, 4)
    return scale if abs(scale - 1.0) >= 0.1 else 1.7321


def _should_scale_price_key(key: str) -> bool:
    low = key.strip().lower()
    if low in _PRICE_LEVEL_KEYS:
        return True
    if any(token in low for token in _PERCENT_OR_RATIO_SUBSTRINGS):
        return False
    return False


def _canonicalize_ticker(ticker: str) -> str:
    """Normalize ticker symbols (e.g. `700.HK` -> `0700.HK`) for registry lookups."""
    clean = str(ticker or "").strip().upper()
    if clean.endswith(".HK"):
        stem = clean[:-3]
        if stem.isdigit() and len(stem) < 4:
            return f"{stem.zfill(4)}.HK"
    return clean


def _known_company_names(ticker: str) -> list[str]:
    """Return known English and CJK company names for `ticker` via numerical_validator."""
    canonical = _canonicalize_ticker(ticker)
    try:
        from utils.numerical_validator import company_names_for
        names = company_names_for(canonical) or company_names_for(ticker) or []
        return [str(n).strip() for n in names if str(n).strip()]
    except Exception:
        return []


def _resolve_company_name(ticker: str) -> str:
    """Resolve human-readable company name for CLI `--tickers` when known."""
    clean = _canonicalize_ticker(ticker)
    if not clean:
        return ""
    for tk, comp, _sec in TICKERS:
        if _canonicalize_ticker(tk) == clean and comp:
            return comp
    names = _known_company_names(clean)
    if names:
        return names[0]
    return clean


def _anonymized_identity(
    cutoff: str,
    *,
    asset_index: int = 1,
    date_shift_years: int = 10,
) -> tuple[str, str]:
    """Deterministic `(alias, shifted_cutoff)` pair shared by all anonymized modes."""
    alias = f"ASSET_{max(1, int(asset_index)):02d}"
    cutoff_year: int | None = None
    m_yr = re.match(r"^\s*(\d{4})", str(cutoff or ""))
    if m_yr:
        cutoff_year = int(m_yr.group(1))
    shifted_cutoff = _shift_iso_dates_and_years(
        str(cutoff or ""), cutoff_year=cutoff_year, years=date_shift_years
    )
    return alias, shifted_cutoff


def _strip_anonymization_metadata(obj: Any) -> Any:
    """Recursively drop internal anonymization/audit keys before prompt serialization."""
    if isinstance(obj, dict):
        return {
            k: _strip_anonymization_metadata(v)
            for k, v in obj.items()
            if k not in {"_anonymization", "filing_excerpts_redacted_for_blinding"}
        }
    if isinstance(obj, list):
        return [_strip_anonymization_metadata(item) for item in obj]
    return obj


def macro_for_blinded_prompt(blinded_macro: dict[str, Any] | None) -> dict[str, Any]:
    """Map anonymized `macro` keys (`VOL_INDEX`, `RATE_10Y`, `FX_INDEX`, `BENCH_01`,
    `BENCH_02`, `SECTOR_ETF`) to the lookup slots expected by
    `utils.prompts.format_pit_macro_section(..., blinded=True)`.

    Every entry remains 100% blinded (shifted dates, zero real symbols/levels),
    and `format_pit_macro_section(..., blinded=True)` never prints its lookup keys.
    """
    if not isinstance(blinded_macro, dict) or not blinded_macro:
        return {}
    remapped: dict[str, Any] = {}
    slot_map = (
        ("VOL_INDEX", "VIXCLS"),
        ("RATE_10Y", "DGS10"),
        ("FX_INDEX", "DXY"),
        ("BENCH_01", "SPY"),
        ("BENCH_02", "HSI"),
        ("SECTOR_ETF", "SECTOR_ETF"),
    )
    for src_key, prompt_slot in slot_map:
        if isinstance(blinded_macro.get(src_key), dict):
            remapped[prompt_slot] = blinded_macro[src_key]
        elif isinstance(blinded_macro.get(prompt_slot), dict):
            remapped[prompt_slot] = blinded_macro[prompt_slot]
    if isinstance(blinded_macro.get("_regime"), dict):
        remapped["_regime"] = blinded_macro["_regime"]
    if isinstance(blinded_macro.get("_meta"), dict):
        remapped["_meta"] = blinded_macro["_meta"]
    return remapped


def anonymize_pit_snapshot(
    snapshot: dict[str, Any],
    ticker: str,
    company: str,
    cutoff: str,
    *,
    asset_index: int = 1,
    date_shift_years: int = 10,
) -> dict[str, Any]:
    """Deterministically blind a point-in-time snapshot for pre-cutoff ablation.

    - Pure function: deep-copies `snapshot` and never mutates the input.
    - Maps `ticker` (and HKEX unpadded variants) + `company` + known English/CJK
      aliases from `utils.numerical_validator.company_names_for` to `ASSET_01`.
    - Replaces benchmarks (`^HSI`, `2800.HK`, `SPY`, ...) with `BENCH_01`/`BENCH_02`,
      sector ETFs (`SOXX`, `IGV`, `QQQ`, `XLV`, `XLY`, `KWEB`, `3067.HK`, ...) with
      `SECTOR_ETF`, macro series (`^VIX`, `^TNX`, `DX-Y.NYB`) with `VOL_INDEX`,
      `RATE_10Y`, `FX_INDEX`, and currency (`HKD`, `USD`, `HKEX_REPORTED`, ...) with `CCY`.
    - Airtightly blinds enriched Wave 1 `fundamentals` (nulls absolute dollar/scale
      identifiers while preserving dimensionless margins, growth & PIT P/E ratios),
      `macro` (neutral labels, +10y bar dates, stripped Yahoo/FRED hints, preserved
      dimensionless regime/return/excess/bps dynamics), and `filings` (empties
      `accession_number`, scrubs `SEC`/`EDGAR`/`HKEX` -> `[FILING_REGULATOR]`,
      shifts dates +10y, preserves scrubbed `form` & `item_descriptions`).
    - Strips URLs and shifts ISO dates + cutoff-era years by +10 years.
    - Rescales absolute price-level fields (and inline `$NNN.NN` prices) by a
      deterministic non-trivial factor while preserving all `%` changes,
      ratios, and dimensionless oscillators (RSI, volume_ratio, etc.) untouched.
    - Does NOT store the original ticker, company, or cutoff inside the output.
    """
    alias, shifted_cutoff = _anonymized_identity(
        cutoff, asset_index=asset_index, date_shift_years=date_shift_years
    )
    canonical_ticker = _canonicalize_ticker(ticker)
    scale = _deterministic_price_scale(canonical_ticker or ticker, cutoff)
    cutoff_year: int | None = None
    m_yr = re.match(r"^\s*(\d{4})", str(cutoff or ""))
    if m_yr:
        cutoff_year = int(m_yr.group(1))

    # Build ordered case-insensitive scrub patterns (longest first).
    # Keep bare 4+ digit HKEX numeric stems separate so they run AFTER ISO-date
    # shifting and carry an ISO-date/decimal/currency guard (preventing e.g.
    # 2020.HK from corrupting 2020-06-11 into ASSET_01-06-11).
    raw_terms: list[str] = []
    bare_hk_stems: list[str] = []
    clean_ticker = str(ticker or "").strip()
    if clean_ticker:
        raw_terms.append(clean_ticker)
    if canonical_ticker and canonical_ticker.lower() != clean_ticker.lower():
        raw_terms.append(canonical_ticker)
    hk_ref = canonical_ticker or clean_ticker.upper()
    if hk_ref.endswith(".HK"):
        stem = hk_ref[:-3]
        unpadded = stem.lstrip("0") or stem
        if unpadded != stem:
            raw_terms.append(f"{unpadded}.HK")
        if len(stem) >= 4:
            if stem.isdigit():
                bare_hk_stems.append(stem)
            else:
                raw_terms.append(stem)

    name_sources: list[str] = []
    clean_company = str(company or "").strip()
    if clean_company:
        name_sources.append(clean_company)
    name_sources.extend(_known_company_names(canonical_ticker or clean_ticker))

    for name in name_sources:
        if not name.isdigit():
            raw_terms.append(name)
        for token in re.findall(r"[A-Za-z0-9]+|[\u4e00-\u9fff]+", name):
            is_cjk = any(ord(ch) > 127 for ch in token)
            if is_cjk:
                if len(token) >= 2:
                    raw_terms.append(token)
            elif (
                len(token) >= 3
                and not token.isdigit()
                and token.lower() not in _COMPANY_STOPWORDS
            ):
                raw_terms.append(token)

    # Deduplicate longest-first so full names match before shorter tokens
    seen_low: set[str] = set()
    ordered_terms: list[str] = []
    for term in sorted(raw_terms, key=len, reverse=True):
        low = term.lower()
        if low and low not in seen_low:
            seen_low.add(low)
            ordered_terms.append(term)

    term_patterns = [
        re.compile(re.escape(t), re.IGNORECASE)
        if any(ord(ch) > 127 for ch in t)
        else re.compile(rf"(?<![A-Za-z0-9]){re.escape(t)}(?![A-Za-z0-9])", re.IGNORECASE)
        for t in ordered_terms
    ]
    bare_stem_patterns = [
        re.compile(
            rf"(?<![A-Za-z0-9$.])(?<!\d-){re.escape(s)}(?![A-Za-z0-9%]|\.\d|-\d{{2}}-\d{{2}}(?!\d)|年)"
        )
        for s in sorted(set(bare_hk_stems), key=len, reverse=True)
    ]

    def _scrub_text(text: str, *, filing_context: bool = False) -> str:
        if not text:
            return text
        out = _URL_RE.sub("[REDACTED_URL]", text)
        for pat in term_patterns:
            out = pat.sub(alias, out)
        out = _PROVIDER_HINT_RE.sub("SOURCE_ARCHIVE", out)
        out = _VOL_INDEX_TEXT_RE.sub("VOL_INDEX", out)
        out = _RATE_10Y_TEXT_RE.sub("RATE_10Y", out)
        out = _FX_INDEX_TEXT_RE.sub("FX_INDEX", out)
        out = _SECTOR_ETF_TEXT_RE.sub("SECTOR_ETF", out)
        out = _BENCHMARK_TEXT_RE.sub("BENCH_01", out)

        def _scale_inline_price(match: re.Match[str]) -> str:
            raw_num = match.group("num").replace(",", "")
            try:
                val = float(raw_num)
            except ValueError:
                return match.group(0)
            scaled = val * scale
            return f"${scaled:.2f}"

        def _scale_code_price(match: re.Match[str]) -> str:
            raw_num = match.group("num").replace(",", "")
            try:
                val = float(raw_num)
            except ValueError:
                return match.group(0)
            scaled = val * scale
            return f"CCY {scaled:.2f}"

        def _scale_cjk_price(match: re.Match[str]) -> str:
            raw_num = match.group("num").replace(",", "")
            try:
                val = float(raw_num)
            except ValueError:
                return match.group(0)
            scaled = val * scale
            return f"{scaled:.2f} CCY"

        out = _CURRENCY_PRICE_RE.sub(_scale_inline_price, out)
        out = _CODE_PRICE_RE.sub(_scale_code_price, out)
        out = _CJK_PRICE_RE.sub(_scale_cjk_price, out)
        out = _CURRENCY_PREFIX_LEAK_RE.sub("$", out)
        out = _CURRENCY_CODE_RE.sub("CCY", out)
        out = _CJK_CURRENCY_RE.sub("CCY", out)
        if filing_context:
            out = _FILING_REGULATOR_STRICT_RE.sub("[FILING_REGULATOR]", out)
        else:
            out = _FILING_REGULATOR_TEXT_RE.sub("[FILING_REGULATOR]", out)
        out = _EXCHANGE_CODE_RE.sub("[EXCHANGE]", out)
        out = _REGIONAL_OUTLET_RE.sub("[SOURCE]", out)

        def _mask_proper_noun(match: re.Match[str]) -> str:
            span = match.group(1)
            words = span.split()
            if any(w in _SAFE_TITLE_WORDS for w in words):
                return span
            return "[ENTITY]"

        out = _PROPER_NOUN_SPAN_RE.sub(_mask_proper_noun, out)
        out = _shift_iso_dates_and_years(out, cutoff_year=cutoff_year, years=date_shift_years)
        for pat in bare_stem_patterns:
            out = pat.sub(alias, out)
        return out

    def _anonymize_fundamental_entry(row: Any) -> Any:
        if not isinstance(row, dict):
            return _transform(row, parent_key="fundamentals")
        out: dict[str, Any] = {}
        for k, v in row.items():
            k_low = str(k).strip().lower()
            if k_low in {"ticker", "symbol", "company", "company_name", "name"} and isinstance(v, str):
                out[k] = alias
            elif k_low in _FUNDAMENTAL_ABS_SCALE_KEYS:
                out[k] = None
            elif k_low == "currency" and isinstance(v, str) and v.strip():
                out[k] = "CCY"
            elif k_low == "source" and isinstance(v, str) and v.strip():
                out[k] = "SOURCE_ARCHIVE"
            elif k_low == "latest_filing_form":
                out[k] = "FILING" if (isinstance(v, str) and v.strip()) else None
            elif k_low == "availability" and isinstance(v, str):
                avail_low = v.strip().lower()
                if avail_low == "ok":
                    out[k] = "ok"
                elif avail_low.startswith("unavailable"):
                    out[k] = "unavailable_pit"
                else:
                    out[k] = _scrub_text(v, filing_context=True)
            elif k_low == "ttm_method" and isinstance(v, str):
                m_low = v.strip().lower()
                out[k] = _TTM_METHOD_BLIND_MAP.get(m_low, _scrub_text(v, filing_context=True))
            elif k_low in {"latest_filing_date", "latest_period_end", "as_of_date"} and isinstance(v, str):
                out[k] = _shift_iso_dates_and_years(v, cutoff_year=cutoff_year, years=date_shift_years)
            elif isinstance(v, str):
                out[k] = _scrub_text(v, filing_context=True)
            else:
                out[k] = _transform(v, parent_key=k_low)
        return out

    def _anonymize_filing_entry(row: Any) -> Any:
        if not isinstance(row, dict):
            return _transform(row, parent_key="filings")
        out: dict[str, Any] = {}
        for k, v in row.items():
            k_low = str(k).strip().lower()
            if k_low in {"ticker", "symbol", "company", "company_name", "name"} and isinstance(v, str):
                out[k] = alias
            elif k_low == "accession_number":
                out[k] = ""
            elif k_low == "source" and isinstance(v, str) and v.strip():
                out[k] = "SOURCE_ARCHIVE"
            elif k_low in {"link", "url", "source_url", "publisher_url"} and isinstance(v, str):
                out[k] = ""
            elif k_low in {"filing_date", "report_date", "date", "as_of_date"} and isinstance(v, str):
                out[k] = _shift_iso_dates_and_years(v, cutoff_year=cutoff_year, years=date_shift_years)
            elif k_low in {"form", "type"} and isinstance(v, str):
                out[k] = _scrub_text(v, filing_context=True)
            elif k_low == "item_descriptions" and isinstance(v, list):
                out[k] = [
                    _scrub_text(item, filing_context=True) if isinstance(item, str) else _transform(item, parent_key=k_low)
                    for item in v
                ]
            elif k_low == "items" and isinstance(v, list):
                out[k] = [
                    _scrub_text(item, filing_context=True) if isinstance(item, str) else item
                    for item in v
                ]
            elif isinstance(v, str):
                out[k] = _scrub_text(v, filing_context=True)
            else:
                out[k] = _transform(v, parent_key=k_low)
        return out

    def _macro_key_label(raw_key: str, *, has_spy: bool) -> str | None:
        up = str(raw_key or "").strip().upper()
        if up in {"VIXCLS", "^VIX", "VOL_INDEX"}:
            return "VOL_INDEX"
        if up in {"DGS10", "^TNX", "RATE_10Y"}:
            return "RATE_10Y"
        if up in {"DXY", "DX-Y.NYB", "FX_INDEX"}:
            return "FX_INDEX"
        if up in {"SPY", "^GSPC", "BENCH_01"}:
            return "BENCH_01"
        if up in {"HSI", "^HSI", "2800.HK", "BENCH_02"}:
            return "BENCH_02" if has_spy else "BENCH_01"
        if up in {
            "SECTOR_ETF", "SOXX", "SMH", "IGV", "QQQ", "XLV", "IBB",
            "XLY", "KWEB", "FXI", "3067.HK", "XLF", "XLE", "XLI",
        }:
            return "SECTOR_ETF"
        return None

    def _anonymize_macro_entry(entry: dict[str, Any], label: str) -> dict[str, Any]:
        keep_level = label in _MACRO_DIMENSIONLESS_LEVEL_LABELS
        out: dict[str, Any] = {}
        for k, v in entry.items():
            k_low = str(k).strip().lower()
            if k_low == "interpretation":
                continue
            if k_low in {"symbol", "series_id"}:
                out[k] = label
            elif k_low == "name":
                out[k] = _MACRO_NEUTRAL_NAMES.get(label, label)
            elif k_low == "sector_label":
                out[k] = "Sector Peer Basket"
            elif k_low in {"benchmark", "benchmark_ticker"} and isinstance(v, str) and v.strip():
                out[k] = "BENCH_01"
            elif k_low == "source" and isinstance(v, str) and v.strip():
                out[k] = "SOURCE_ARCHIVE"
            elif k_low == "unit" and isinstance(v, str):
                out[k] = "CCY" if v.strip().upper() in _MACRO_UNIT_CURRENCY_CODES else v
            elif k_low in {"date", "as_of_bar_date", "as_of_date", "fetched_at"} and isinstance(v, str):
                out[k] = _shift_iso_dates_and_years(v, cutoff_year=cutoff_year, years=date_shift_years)
            elif not keep_level and k_low in _MACRO_ABS_LEVEL_KEYS:
                out[k] = None
            elif isinstance(v, str):
                out[k] = _scrub_text(v)
            else:
                out[k] = _transform(v, parent_key=k_low)
        return out

    def _anonymize_macro_regime(regime: dict[str, Any]) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for k, v in regime.items():
            k_low = str(k).strip().lower()
            if k_low == "dxy_spot":
                continue
            elif k_low == "dxy_20d_pct":
                out["fx_index_20d_pct"] = v
            elif k_low == "spy_above_sma50":
                out["bench_01_above_sma50"] = v
            elif k_low == "hsi_above_sma50":
                out["bench_02_above_sma50"] = v
            elif k_low == "sector_etf_symbol":
                out[k] = "SECTOR_ETF" if (isinstance(v, str) and v.strip()) else None
            elif isinstance(v, str):
                out[k] = _scrub_text(v)
            else:
                out[k] = _transform(v, parent_key=k_low)
        return out

    def _anonymize_macro_meta(meta: dict[str, Any]) -> dict[str, Any]:
        out: dict[str, Any] = {}
        for k, v in meta.items():
            k_low = str(k).strip().lower()
            if k_low == "source" and isinstance(v, str) and v.strip():
                out[k] = "SOURCE_ARCHIVE"
            elif k_low in {"as_of_date", "fetched_at", "max_bar_date"} and isinstance(v, str):
                out[k] = _shift_iso_dates_and_years(v, cutoff_year=cutoff_year, years=date_shift_years)
            elif k_low == "errors" and isinstance(v, list):
                out[k] = [_scrub_text(str(item)) for item in v]
            elif isinstance(v, str):
                out[k] = _scrub_text(v)
            else:
                out[k] = _transform(v, parent_key=k_low)
        return out

    def _anonymize_macro(macro_obj: dict[str, Any]) -> dict[str, Any]:
        has_spy = any(str(k).strip().upper() in {"SPY", "^GSPC", "BENCH_01"} for k in macro_obj)
        out: dict[str, Any] = {}
        for k, v in macro_obj.items():
            if k == "_regime" and isinstance(v, dict):
                out["_regime"] = _anonymize_macro_regime(v)
            elif k == "_meta" and isinstance(v, dict):
                out["_meta"] = _anonymize_macro_meta(v)
            elif isinstance(v, dict):
                mapped = _macro_key_label(str(k), has_spy=has_spy)
                if mapped is not None:
                    out[mapped] = _anonymize_macro_entry(v, mapped)
                else:
                    out[_scrub_text(str(k))] = _transform(v, parent_key=str(k).lower())
            elif isinstance(v, str):
                out[k] = _scrub_text(v)
            else:
                out[k] = _transform(v, parent_key=str(k).lower())
        return out

    def _transform(obj: Any, parent_key: str = "") -> Any:
        if isinstance(obj, dict):
            new_dict: dict[str, Any] = {}
            had_filing_excerpts = False
            for k, v in obj.items():
                k_low = str(k).strip().lower()
                if k_low == "filing_excerpts":
                    # Raw SEC prose inevitably leaks product/brand/executive names
                    # ("AWS", "iPhone", "Blackwell", "Jamie Dimon"). Completely redact
                    # to [] in blinded mode so zero identity/date clues can ever leak.
                    new_dict[k] = []
                    if isinstance(v, list) and len(v) > 0:
                        had_filing_excerpts = True
                    elif v and not isinstance(v, list):
                        had_filing_excerpts = True
                elif k_low == "fundamentals" and isinstance(v, list):
                    new_dict[k] = [_anonymize_fundamental_entry(item) for item in v]
                elif k_low == "filings" and isinstance(v, list):
                    new_dict[k] = [_anonymize_filing_entry(item) for item in v]
                elif k_low == "macro" and isinstance(v, dict):
                    new_dict[k] = _anonymize_macro(v)
                elif k_low in {"ticker", "symbol"} and isinstance(v, str):
                    new_dict[k] = alias
                elif k_low in {"name", "company", "shortname", "longname", "company_name"} and isinstance(v, str):
                    new_dict[k] = alias
                elif k_low in {"benchmark", "benchmark_ticker"} and isinstance(v, str) and v.strip():
                    new_dict[k] = "BENCH_01"
                elif k_low == "currency" and isinstance(v, str) and v.strip():
                    new_dict[k] = "CCY"
                elif k_low in {"source", "fundamentals_source"} and isinstance(v, str) and v.strip():
                    new_dict[k] = "SOURCE_ARCHIVE"
                elif k_low in {"link", "url", "source_url", "publisher_url"} and isinstance(v, str):
                    new_dict[k] = ""
                elif parent_key == "prices" and k_low in _PRICE_ABS_SCALE_KEYS:
                    new_dict[k] = None
                elif _should_scale_price_key(k_low) and _is_finite_real(v):
                    new_dict[k] = round(float(v) * scale, 4)
                else:
                    new_dict[k] = _transform(v, parent_key=k_low)
            if had_filing_excerpts:
                new_dict["filing_excerpts_redacted_for_blinding"] = True
            return new_dict
        if isinstance(obj, list):
            return [_transform(item, parent_key=parent_key) for item in obj]
        if isinstance(obj, str):
            return _scrub_text(obj)
        return obj

    cloned = copy.deepcopy(snapshot)
    blinded = _transform(cloned)
    if isinstance(blinded, dict):
        blinded["_anonymization"] = {
            "alias": alias,
            "price_scale": scale,
            "date_shift_years": date_shift_years,
            "shifted_cutoff": shifted_cutoff,
        }
    return blinded


# ── Helpers ────────────────────────────────────────────────────────

def get_git_sha() -> str:
    """Return short git commit SHA for run provenance, or 'unknown'."""
    try:
        out = subprocess.check_output(
            ["git", "rev-parse", "--short=12", "HEAD"],
            cwd=str(ROOT),
            stderr=subprocess.DEVNULL,
            timeout=3,
        )
        sha = out.decode("utf-8", errors="ignore").strip()
        return sha or "unknown"
    except Exception:
        return "unknown"


def resolve_prompt_hash(mode: str) -> str:
    """Deterministic 16-hex SHA-256 hash over prompt templates used by `mode`."""
    parts: list[str] = [f"mode={mode}"]
    if mode == "single-llm":
        parts.extend([SINGLE_LLM_SYSTEM, SINGLE_LLM_PROMPT_TEMPLATE])
    else:
        try:
            from app.core.builtin_agents import (
                BUILTIN_AGENTS,
                CHIEF_STRATEGIST_PROMPT,
            )
            if mode == "full-desk":
                for agent in BUILTIN_AGENTS:
                    parts.append(f"{agent.name}:{agent.identity_layer}")
                parts.append(CHIEF_STRATEGIST_PROMPT)
            else:
                parts.append(BUILTIN_AGENTS[0].identity_layer)
        except Exception:
            parts.append("default_analyst_prompt")
    parts.extend([PART_B_SYSTEM, PART_B_PROMPT])
    return compute_prompt_hash(parts)


def make_sector(ticker: str, company: str, sector_name: str) -> dict:
    return {
        "name": f"{ticker} — {company}",
        "description": f"{company} ({ticker}) — {sector_name}.",
        "tickers": [ticker],
        "keywords": [ticker, company] + [w for w in company.split() if len(w) > 2],
        "supply_chain_map": {},
    }


def cost_usd(model: dict, prompt_tok: int, completion_tok: int) -> float:
    return round(prompt_tok / 1e6 * model["in"] + completion_tok / 1e6 * model["out"], 6)


def judge_depth_1to5(judge: dict) -> float | None:
    v = judge.get("judge_reasoning_depth")
    return round(v * 4 + 1, 2) if isinstance(v, (int, float)) else None


def node_path(state) -> list[dict]:
    out = []
    for n in getattr(state, "node_executions", []) or []:
        out.append({
            "node": n.node_name,
            "status": n.status,
            "seconds": round(n.duration_seconds, 2),
            "model": n.llm_model,
            "in_tok": n.llm_prompt_tokens,
            "out_tok": n.llm_completion_tokens,
            "decision": n.decision,
            "prompt": (n.llm_user_prompt or "")[:4000],
            "response": (n.llm_raw_response or "")[:6000],
        })
    return out


def grade_prediction(predicted_direction: str | None, actual: dict | None) -> bool | None:
    """Unified grading via backend/app/services/horizon.py:is_correct.

    Eliminates the P1 contradiction where forward_return's fixed/banded
    actual_direction marked a +0.8% BULLISH call as a miss inside a 2% band.
    """
    if not actual or not predicted_direction:
        return None
    change_pct = actual.get("change_pct")
    if not _is_finite_real(change_pct):
        return None
    band = actual.get("neutral_band_pct")
    resolved_band = float(band) if _is_finite_real(band) and float(band) > 0 else DEFAULT_NEUTRAL_BAND_PCT
    return is_correct(predicted_direction, float(change_pct), band=resolved_band)


_BENCH_FWD_CACHE: dict[tuple[str, str, str, int], dict | None] = {}


def _call_forward_return(
    ticker: str,
    cutoff: str,
    *,
    days: int = 7,
    execution: str = "next_open",
) -> dict | None:
    """Invoke evals.point_in_time.forward_return with execution= when supported."""
    try:
        sig = inspect.signature(forward_return)
        accepts_exec = "execution" in sig.parameters or any(
            p.kind == inspect.Parameter.VAR_KEYWORD for p in sig.parameters.values()
        )
    except (TypeError, ValueError):
        accepts_exec = False

    if accepts_exec:
        return forward_return(ticker, cutoff, days=days, execution=execution)
    return forward_return(ticker, cutoff, days=days)


def _fetch_realized_outcome(
    ticker: str,
    cutoff: str,
    *,
    days: int = 7,
    execution: str = "next_open",
) -> dict | None:
    """Fetch realized forward_return for ticker plus date-aligned market benchmark."""
    fwd = _call_forward_return(ticker, cutoff, days=days, execution=execution)
    if not isinstance(fwd, dict):
        return fwd

    bench_tk = benchmark_for(ticker)
    if fwd.get("benchmark_return_pct") is None and bench_tk != ticker:
        cache_key = (bench_tk, cutoff, execution, days)
        if cache_key not in _BENCH_FWD_CACHE:
            _BENCH_FWD_CACHE[cache_key] = _call_forward_return(
                bench_tk, cutoff, days=days, execution=execution
            )
        bench_fwd = _BENCH_FWD_CACHE[cache_key]
        dates_aligned = (
            isinstance(bench_fwd, dict)
            and bool(fwd.get("entry_date"))
            and bool(fwd.get("settled_on"))
            and bench_fwd.get("entry_date") == fwd.get("entry_date")
            and bench_fwd.get("settled_on") == fwd.get("settled_on")
        )
        if (
            dates_aligned
            and _is_finite_real(bench_fwd.get("change_pct"))
            and _is_finite_real(fwd.get("change_pct"))
        ):
            bench_ret = round(float(bench_fwd["change_pct"]), 4)
            fwd = dict(fwd)
            fwd["benchmark_ticker"] = bench_tk
            fwd["benchmark_return_pct"] = bench_ret
            fwd["excess_return_pct"] = round(float(fwd["change_pct"]) - bench_ret, 4)
        else:
            fwd = dict(fwd)
            fwd["benchmark_return_pct"] = None
            fwd["excess_return_pct"] = None
    return fwd


def _invoke_sector_graph_safe(
    sector_id: str,
    sector: dict,
    *,
    agent_name: str,
    agent_identity: str = "",
    as_of_date: str = "",
    temperature: float = 0.0,
    use_lessons: bool = False,
    run_evals: bool = False,
) -> PipelineState:
    """Call _run_sector_graph forwarding optional kwargs only when supported."""
    kwargs: dict[str, Any] = {
        "agent_name": agent_name,
        "agent_identity": agent_identity,
        "max_fetch_retries": 0,
        "max_validation_retries": 0,
        "as_of_date": as_of_date,
    }
    try:
        params = inspect.signature(_run_sector_graph).parameters
        has_var_kw = any(
            p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values()
        )
        if has_var_kw or "temperature" in params:
            kwargs["temperature"] = temperature
        if has_var_kw or "use_lessons" in params:
            kwargs["use_lessons"] = use_lessons
        if has_var_kw or "run_evals" in params:
            kwargs["run_evals"] = run_evals
    except (TypeError, ValueError):
        pass
    return _run_sector_graph(sector_id, sector, **kwargs)


_VALID_BACKTEST_SIGNALS = frozenset({
    "BULLISH", "BEARISH", "NEUTRAL",
    "BUY", "SELL", "HOLD", "AVOID",
    "NO_EDGE", "ABSTAIN",
})
_FENCED_JSON_RE = re.compile(r"```(?:json)?\s*(\{.*?\})\s*```", re.DOTALL | re.IGNORECASE)


def _extract_raw_json_block(text: str) -> dict[str, Any]:
    """Extract the last fenced JSON dict (or fallback balanced `{...}` dict) from text."""
    if not text:
        return {}
    matches = list(_FENCED_JSON_RE.finditer(text))
    for match in reversed(matches):
        try:
            parsed = json.loads(match.group(1))
            if isinstance(parsed, dict):
                return parsed
        except json.JSONDecodeError:
            continue

    # Balanced-brace fallback scanning from the end so nested dicts work without fences.
    candidates: list[dict[str, Any]] = []
    depth = 0
    start = -1
    in_str = False
    esc = False
    for idx, ch in enumerate(text):
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
        elif ch == '"':
            in_str = True
        elif ch == "{":
            if depth == 0:
                start = idx
            depth += 1
        elif ch == "}":
            if depth > 0:
                depth -= 1
                if depth == 0 and start >= 0:
                    try:
                        parsed = json.loads(text[start : idx + 1])
                        if isinstance(parsed, dict):
                            candidates.append(parsed)
                    except json.JSONDecodeError:
                        pass
                    start = -1
    return candidates[-1] if candidates else {}


def _extract_json_signal(text: str) -> str | None:
    """Parse explicit JSON `signal` (including NO_EDGE/ABSTAIN) before prose fallbacks."""
    raw = _extract_raw_json_block(text)
    if not raw:
        return None
    for key in ("signal", "direction", "action"):
        raw_val = str(raw.get(key) or "").strip().upper()
        if not raw_val:
            continue
        if raw_val in {"NO EDGE", "NO-EDGE", "ABSTAIN", "INSUFFICIENT"}:
            return "NO_EDGE"
        if raw_val in _VALID_BACKTEST_SIGNALS:
            return raw_val
    return None


def _extract_direction_from_text(text: str) -> str | None:
    """Fallback directional extractor when fenced JSON is missing."""
    json_sig = _extract_json_signal(text or "")
    if json_sig:
        return json_sig
    structured = extract_structured_call(text or "")
    if structured.get("signal"):
        return str(structured["signal"]).upper()
    m = re.search(r"\b(NO_EDGE|ABSTAIN|BULLISH|BEARISH|NEUTRAL|BUY|SELL|HOLD|AVOID)\b", text or "", re.IGNORECASE)
    return m.group(1).upper() if m else None


# ── Part A: point-in-time runners (single-analyst / full-desk / single-llm) ──

@contextmanager
def _anonymized_pit_context(
    ticker: str,
    company: str,
    cutoff: str,
    *,
    sector_name: str = "",
    enabled: bool,
):
    """When enabled, intercept point-in-time fetches using the REAL cutoff/ticker
    and return a blinded snapshot (shifted dates <= shifted_cutoff, metadata stripped)."""
    if not enabled:
        yield
        return
    import evals.point_in_time as pit_mod
    import workflows.nodes as nodes_mod

    orig_pit = pit_mod.fetch_point_in_time
    orig_nodes = getattr(nodes_mod, "fetch_point_in_time", None)

    def _blinded_fetch(_tickers: list[str], _sector_dict: dict, _as_of_date: str, **kwargs: Any) -> dict:
        real_sector = make_sector(
            ticker,
            company,
            sector_name or _sector_dict.get("description", ""),
        )
        raw = orig_pit([ticker], real_sector, cutoff, **kwargs) if kwargs else orig_pit([ticker], real_sector, cutoff)
        blinded = anonymize_pit_snapshot(raw, ticker, company, cutoff)
        return _strip_anonymization_metadata(blinded)

    pit_mod.fetch_point_in_time = _blinded_fetch
    if orig_nodes is not None:
        nodes_mod.fetch_point_in_time = _blinded_fetch
    try:
        yield
    finally:
        pit_mod.fetch_point_in_time = orig_pit
        if orig_nodes is not None:
            nodes_mod.fetch_point_in_time = orig_nodes


def run_single_analyst_cell(
    model: dict,
    ticker: str,
    company: str,
    sector_name: str,
    cutoff: str,
    *,
    execution: str = "next_open",
    temperature: float = 0.0,
    anonymize: bool = False,
) -> dict:
    """Legacy single-analyst LangGraph pipeline cell with unified grading."""
    alias, shifted_cutoff = _anonymized_identity(cutoff)
    effective_ticker = alias if anonymize else ticker
    effective_as_of = shifted_cutoff if anonymize else cutoff
    sector = (
        make_sector(alias, alias, "Blinded Equity")
        if anonymize
        else make_sector(ticker, company, sector_name)
    )
    sector_id = f"{alias.lower()}_bt" if anonymize else f"{ticker.lower()}_bt"
    key = os.getenv(model["key_env"], "") or ("ollama" if "11434" in model["base"] else "")
    rec: dict[str, Any] = {
        "model": model["id"],
        "model_label": model["label"],
        "ticker": ticker,
        "company": company,
        "sector": sector_name,
        "market": market_of(ticker),
        "cutoff": cutoff,
        "mode": "single-analyst",
        "execution": execution,
        "temperature": temperature,
        "anonymize": bool(anonymize),
        "use_lessons": False,
        "prompt_sha256": resolve_prompt_hash("single-analyst"),
    }
    t0 = time.time()
    try:
        with (
            _anonymized_pit_context(
                ticker, company, cutoff, sector_name=sector_name, enabled=anonymize
            ),
            llm_credentials_override(api_key=key, base_url=model["base"], model=model["id"]),
            _apply_temperature_override(temperature),
        ):
            set_call_extra_body(model.get("extra_body"))
            reset_token_meter()
            state = _invoke_sector_graph_safe(
                sector_id,
                sector,
                agent_name="Backtest",
                as_of_date=effective_as_of,
                temperature=temperature,
                use_lessons=False,
                run_evals=False,
            )
            pin, pout = get_token_meter()
            set_call_extra_body(None)
    except Exception as e:
        set_call_extra_body(None)
        rec["error"] = f"pipeline: {e}"
        rec["wall_seconds"] = round(time.time() - t0, 2)
        return rec
    rec["wall_seconds"] = round(time.time() - t0, 2)

    preds = getattr(state, "ai_predictions", None) or []
    pred = next(
        (p for p in preds if p.get("ticker") in {effective_ticker, ticker}),
        preds[0] if preds else None,
    )
    analysis_full = getattr(state, "analysis_text", "") or ""
    json_signal = _extract_json_signal(analysis_full)
    structured = extract_structured_call(analysis_full)
    rec["predicted_direction"] = (
        (pred or {}).get("direction") or json_signal or structured.get("signal")
    )
    rec["predicted_change"] = (pred or {}).get("predicted_change", "")
    rec["probability_up"] = structured.get("probability_up")
    rec["expected_move_pct"] = structured.get("expected_move_pct")
    rec["reasoning"] = (pred or {}).get("reasoning", "")
    rec["key_risk"] = (pred or {}).get("key_risk", "")
    rec["analysis_excerpt"] = analysis_full[:1400]
    rec["analysis_full"] = analysis_full
    rec["validation_status"] = getattr(state, "validation_status", "")
    rec["validation_issues"] = getattr(state, "validation_issues", []) or []
    rec["confidence_score"] = getattr(state, "confidence_score", None)
    rec["prompt_tokens"] = pin
    rec["completion_tokens"] = pout
    rec["llm_seconds"] = round(sum(
        n.duration_seconds for n in (getattr(state, "node_executions", []) or [])
        if (n.llm_prompt_tokens or n.llm_completion_tokens)
    ), 2)
    rec["articles_used"] = len(getattr(state, "articles", []) or [])
    rec["node_path"] = node_path(state)
    rec["cost_usd"] = cost_usd(model, rec["prompt_tokens"], rec["completion_tokens"])

    # Reasoning depth via fixed independent judge (skipped when JUDGE is None)
    if JUDGE is not None:
        try:
            judge_key = os.getenv(JUDGE["key_env"], "") or ("ollama" if "11434" in JUDGE["base"] else "")
            with (
                llm_credentials_override(api_key=judge_key, base_url=JUDGE["base"], model=JUDGE["id"]),
                _apply_temperature_override(temperature),
            ):
                set_call_extra_body(JUDGE.get("extra_body"))
                try:
                    judge = run_llm_judge(state)
                finally:
                    set_call_extra_body(None)
            rec["judge"] = judge
            rec["reasoning_depth_1to5"] = judge_depth_1to5(judge)
        except Exception as e:
            rec["judge_error"] = str(e)

    # Actual outcome the following week — graded strictly via horizon.is_correct
    fwd = _fetch_realized_outcome(ticker, cutoff, days=7, execution=execution)
    rec["actual"] = fwd
    rec["hit"] = grade_prediction(rec.get("predicted_direction"), fwd)
    return rec


def run_full_desk_cell(
    model: dict,
    ticker: str,
    company: str,
    sector_name: str,
    cutoff: str,
    *,
    execution: str = "next_open",
    temperature: float = 0.0,
    anonymize: bool = False,
    use_chief_llm: bool = False,
    chief_llm: bool | None = None,
) -> dict:
    """Run all 4 built-in specialist analysts frozen at `cutoff` (use_lessons=False)
    and aggregate their House verdict via combine_horizon_stances / _rule_based_verdict
    (+ optional Chief Strategist LLM synthesis). Logs every analyst vote AND the House call.
    """
    from app.core.builtin_agents import BUILTIN_AGENTS, CHIEF_STRATEGIST_PROMPT
    from app.schemas.analysis import ChiefVerdictAnalystView
    from app.services.chief_strategist import (
        _extract_json_object,
        _normalize_action,
        _rule_based_verdict,
    )

    effective_chief_llm = use_chief_llm if chief_llm is None else bool(chief_llm)
    alias, shifted_cutoff = _anonymized_identity(cutoff)
    effective_ticker = alias if anonymize else ticker
    effective_as_of = shifted_cutoff if anonymize else cutoff
    sector = (
        make_sector(alias, alias, "Blinded Equity")
        if anonymize
        else make_sector(ticker, company, sector_name)
    )
    key = os.getenv(model["key_env"], "") or ("ollama" if "11434" in model["base"] else "")
    rec: dict[str, Any] = {
        "model": model["id"],
        "model_label": model["label"],
        "ticker": ticker,
        "company": company,
        "sector": sector_name,
        "market": market_of(ticker),
        "cutoff": cutoff,
        "mode": "full-desk",
        "execution": execution,
        "temperature": temperature,
        "anonymize": bool(anonymize),
        "use_lessons": False,
        "prompt_sha256": resolve_prompt_hash("full-desk"),
    }

    t0 = time.time()
    analyst_votes: list[dict[str, Any]] = []
    analyst_views: list[ChiefVerdictAnalystView] = []
    horizon_inputs: list[dict[str, Any]] = []
    total_pin = 0
    total_pout = 0
    total_llm_s = 0.0
    articles_used = 0
    unparsed_analyst_votes = 0
    probs: list[float] = []
    exp_moves: list[float] = []
    val_statuses: list[str] = []

    try:
        with (
            _anonymized_pit_context(
                ticker, company, cutoff, sector_name=sector_name, enabled=anonymize
            ),
            llm_credentials_override(api_key=key, base_url=model["base"], model=model["id"]),
            _apply_temperature_override(temperature),
        ):
            set_call_extra_body(model.get("extra_body"))
            for idx, specialist in enumerate(BUILTIN_AGENTS, start=1):
                reset_token_meter()
                desk_sector_id = (
                    f"{alias.lower()}_desk_{idx}"
                    if anonymize
                    else f"{ticker.lower()}_desk_{idx}"
                )
                state = _invoke_sector_graph_safe(
                    desk_sector_id,
                    sector,
                    agent_name=specialist.name,
                    agent_identity=specialist.identity_layer,
                    as_of_date=effective_as_of,
                    temperature=temperature,
                    use_lessons=False,
                    run_evals=False,
                )
                pin, pout = get_token_meter()
                total_pin += pin
                total_pout += pout
                total_llm_s += sum(
                    n.duration_seconds
                    for n in (getattr(state, "node_executions", []) or [])
                    if (n.llm_prompt_tokens or n.llm_completion_tokens)
                )
                articles_used = max(articles_used, len(getattr(state, "articles", []) or []))

                analysis_text = getattr(state, "analysis_text", "") or ""
                json_signal = _extract_json_signal(analysis_text)
                structured = extract_structured_call(analysis_text)
                horizons = structured.get("horizons") or extract_horizons(analysis_text)
                preds = getattr(state, "ai_predictions", None) or []
                pred = next(
                    (p for p in preds if p.get("ticker") in {effective_ticker, ticker}),
                    preds[0] if preds else None,
                )

                raw_sig = (
                    (pred or {}).get("direction")
                    or json_signal
                    or structured.get("signal")
                )
                sig_norm = str(raw_sig or "").strip().upper()
                vote_dir: str | None
                if sig_norm in {"BULLISH", "BUY", "LONG"}:
                    vote_dir = "BULLISH"
                elif sig_norm in {"BEARISH", "SELL", "SHORT", "AVOID"}:
                    vote_dir = "BEARISH"
                elif sig_norm in {"NEUTRAL", "HOLD"}:
                    vote_dir = "NEUTRAL"
                elif sig_norm in {"NO_EDGE", "ABSTAIN"}:
                    vote_dir = "NO_EDGE"
                else:
                    vote_dir = None
                    unparsed_analyst_votes += 1

                conv = int(structured.get("conviction") or 3)
                conv = max(1, min(5, conv))
                prob = structured.get("probability_up")
                exp = structured.get("expected_move_pct")
                if exp is None:
                    exp = midpoint_pct((pred or {}).get("predicted_change"))
                if _is_finite_real(prob):
                    probs.append(float(prob))
                if _is_finite_real(exp):
                    exp_moves.append(float(exp))

                v_status = str(getattr(state, "validation_status", "") or "")
                val_statuses.append(v_status)
                one_line = str((pred or {}).get("reasoning") or analysis_text[:280]).strip()

                analyst_votes.append({
                    "agent_name": specialist.name,
                    "direction": vote_dir,
                    "unparsed": vote_dir is None,
                    "conviction": conv,
                    "probability_up": prob,
                    "expected_move_pct": exp,
                    "horizons": horizons,
                    "validation_status": v_status,
                    "prompt_tokens": pin,
                    "completion_tokens": pout,
                    "one_line": one_line[:320],
                })
                if vote_dir in {"BULLISH", "BEARISH", "NEUTRAL"}:
                    analyst_views.append(
                        ChiefVerdictAnalystView(
                            agent_id=idx,
                            agent_name=specialist.name,
                            signal=vote_dir,  # type: ignore[arg-type]
                            conviction=conv,
                            one_line=one_line[:400],
                        )
                    )
                horizon_inputs.append({
                    "name": specialist.name,
                    "horizons": horizons,
                    "hit_rate": None,
                    "hit_rates": {},
                })

            house_horizons = combine_horizon_stances(horizon_inputs)
            rule_verdict = _rule_based_verdict(
                ticker,
                analyst_views,
                generated_at=f"{cutoff}T00:00:00+00:00",
            )
            house_action = rule_verdict.action
            house_conviction = rule_verdict.conviction
            house_summary = rule_verdict.summary
            house_deciding_reason = rule_verdict.deciding_reason
            house_prob = round(sum(probs) / len(probs), 4) if probs else None
            house_exp = round(sum(exp_moves) / len(exp_moves), 4) if exp_moves else None
            synthesizer = "rule_based"

            # Optional Chief Strategist LLM synthesis (strictly use_lessons=False, zero DB)
            if effective_chief_llm and analyst_views:
                chief_ticker_label = alias if anonymize else ticker
                chief_cutoff_label = shifted_cutoff if anonymize else cutoff
                parsed_votes = [v for v in analyst_votes if v.get("direction") is not None]
                bench_lines = [
                    f"- {v['agent_name']}: {v['direction']} (conviction {v['conviction']}/5, "
                    f"P(up)={v['probability_up']}, exp={v['expected_move_pct']}%, "
                    f"validation={v['validation_status'] or 'unknown'}) — {v['one_line']}"
                    for v in parsed_votes
                ]
                chief_user = (
                    f"Ticker: {chief_ticker_label} (as of {chief_cutoff_label}; point-in-time desk synthesis, no lessons).\n"
                    f"Specialist bench ({len(bench_lines)} analysts):\n"
                    + "\n".join(bench_lines)
                )
                reset_token_meter()
                try:
                    raw_chief = call_llm(
                        prompt=chief_user,
                        system_prompt=CHIEF_STRATEGIST_PROMPT,
                        temperature=temperature,
                        max_tokens=1000,
                    )
                    cpin, cpout = get_token_meter()
                    total_pin += cpin
                    total_pout += cpout
                    parsed_chief = _extract_json_object(raw_chief)
                    if parsed_chief:
                        house_action = _normalize_action(parsed_chief.get("action"))
                        if _is_finite_real(parsed_chief.get("conviction")):
                            house_conviction = max(1, min(5, int(round(float(parsed_chief["conviction"])))))
                        if _is_finite_real(parsed_chief.get("probability_up")):
                            house_prob = round(max(0.0, min(1.0, float(parsed_chief["probability_up"]))), 4)
                        if _is_finite_real(parsed_chief.get("expected_move_pct")):
                            house_exp = round(float(parsed_chief["expected_move_pct"]), 4)
                        house_summary = str(parsed_chief.get("summary") or house_summary)
                        house_deciding_reason = str(parsed_chief.get("deciding_reason") or house_deciding_reason)
                        synthesizer = "chief_strategist_llm"
                except Exception as chief_exc:
                    rec["chief_llm_fallback_reason"] = str(chief_exc)

            set_call_extra_body(None)
    except Exception as e:
        set_call_extra_body(None)
        rec["error"] = f"full-desk: {e}"
        rec["wall_seconds"] = round(time.time() - t0, 2)
        return rec

    rec["wall_seconds"] = round(time.time() - t0, 2)
    rec["predicted_direction"] = house_action
    rec["predicted_change"] = f"{house_exp:+.2f}%" if _is_finite_real(house_exp) else ""
    rec["probability_up"] = house_prob
    rec["expected_move_pct"] = house_exp
    rec["reasoning"] = house_deciding_reason
    rec["analysis_excerpt"] = house_summary[:1400]
    rec["analysis_full"] = house_summary
    rec["validation_status"] = (
        "PASSED"
        if val_statuses and all(s.upper() == "PASSED" for s in val_statuses)
        else (val_statuses[0] if val_statuses else "")
    )
    rec["validation_issues"] = []
    rec["confidence_score"] = house_conviction * 2
    rec["prompt_tokens"] = total_pin
    rec["completion_tokens"] = total_pout
    rec["llm_seconds"] = round(total_llm_s, 2)
    rec["articles_used"] = articles_used
    rec["unparsed_analyst_votes"] = unparsed_analyst_votes
    rec["cost_usd"] = cost_usd(model, total_pin, total_pout)
    rec["house_verdict"] = {
        "action": house_action,
        "conviction": house_conviction,
        "agreement": rule_verdict.agreement,
        "deciding_reason": house_deciding_reason,
        "summary": house_summary,
        "synthesizer": synthesizer,
        "short_horizon_stance": (house_horizons.get("short") or {}).get("stance"),
    }
    rec["house_horizons"] = house_horizons

    fwd = _fetch_realized_outcome(ticker, cutoff, days=7, execution=execution)
    rec["actual"] = fwd
    rec["hit"] = grade_prediction(rec.get("predicted_direction"), fwd)
    for vote in analyst_votes:
        vote["hit"] = grade_prediction(vote.get("direction"), fwd)
    rec["analyst_votes"] = analyst_votes
    return rec


def _cap_strings_recursive(obj: Any, max_str_len: int) -> Any:
    """Return a copy of `obj` with string leaves capped to `max_str_len`."""
    if isinstance(obj, str):
        if len(obj) <= max_str_len:
            return obj
        if max_str_len <= 3:
            return obj[:max_str_len]
        return obj[: max_str_len - 3] + "..."
    if isinstance(obj, list):
        return [_cap_strings_recursive(item, max_str_len) for item in obj]
    if isinstance(obj, dict):
        return {k: _cap_strings_recursive(v, max_str_len) for k, v in obj.items()}
    return obj


def _fit_json_string(text: str, max_chars: int) -> str:
    """Encode `text` as a valid JSON string strictly <= `max_chars`."""
    encoded = json.dumps(text, default=str)
    if len(encoded) <= max_chars:
        return encoded
    suffix = "..." if max_chars >= 5 else ""
    lo, hi = 0, len(text)
    best = '""'
    while lo <= hi:
        mid = (lo + hi) // 2
        piece = text[:mid] + (suffix if mid < len(text) else "")
        cand = json.dumps(piece, default=str)
        if len(cand) <= max_chars:
            best = cand
            lo = mid + 1
        else:
            hi = mid - 1
    return best


def _serialize_non_dict_json(value: Any, max_chars: int) -> str:
    """Serialize any non-dict value into syntactically valid JSON <= `max_chars`."""
    pretty = json.dumps(value, indent=2, default=str)
    if len(pretty) <= max_chars:
        return pretty
    compact = json.dumps(value, separators=(",", ":"), default=str)
    if len(compact) <= max_chars:
        return compact

    if isinstance(value, str):
        return _fit_json_string(value, max_chars)

    if isinstance(value, (list, tuple)):
        items = list(value)
        for str_cap in (500, 160, 48):
            capped = [_cap_strings_recursive(it, str_cap) for it in items]
            full_cand = json.dumps(capped, separators=(",", ":"), default=str)
            if len(full_cand) <= max_chars:
                return full_cand
            lo, hi = 0, len(capped)
            best_list: str | None = None
            while lo <= hi:
                mid = (lo + hi) // 2
                cand = json.dumps(capped[:mid], separators=(",", ":"), default=str)
                if len(cand) <= max_chars:
                    best_list = cand
                    lo = mid + 1
                else:
                    hi = mid - 1
            if best_list is not None and best_list != "[]":
                return best_list
        return "[]"

    return _fit_json_string(str(value), max_chars)


def _compact_fundamentals_for_single_llm(fundamentals: Any) -> Any:
    """Compact PIT fundamentals list for single-llm JSON without mutating input."""
    if not isinstance(fundamentals, list):
        return fundamentals
    keep_keys = (
        "ticker", "availability", "currency", "source",
        "ttm_revenue", "yoy_revenue_growth_pct",
        "gross_margin_pct", "operating_margin_pct", "net_margin_pct", "fcf_margin_pct",
        "ttm_eps", "pit_pe_ratio",
        "free_cash_flow_ttm", "cash_and_equivalents", "total_debt",
        "latest_filing_form", "latest_filing_date", "latest_period_end",
        "days_since_filing",
    )
    compact_rows: list[Any] = []
    for row in fundamentals:
        if not isinstance(row, dict):
            compact_rows.append(row)
            continue
        entry = {k: row[k] for k in keep_keys if k in row and row[k] is not None}
        if not entry:
            entry = {k: v for k, v in row.items() if v is not None}
        compact_rows.append(entry)
    return compact_rows


def _compact_macro_for_single_llm(macro: Any, *, minimal: bool = False) -> Any:
    """Compact PIT cross-asset macro dict (`_regime` + key changes) without mutating input."""
    if not isinstance(macro, dict) or not macro:
        return macro
    has_structured = any(
        isinstance(v, dict) for v in macro.values()
    )
    if not has_structured:
        return dict(macro)

    out: dict[str, Any] = {}
    if isinstance(macro.get("_regime"), dict):
        out["_regime"] = {
            k: v for k, v in macro["_regime"].items() if v is not None
        }
    if isinstance(macro.get("_meta"), dict):
        meta = macro["_meta"]
        compact_meta = {
            k: meta[k]
            for k in ("as_of_date", "max_bar_date", "api_status")
            if meta.get(k) is not None
        }
        if compact_meta:
            out["_meta"] = compact_meta

    if minimal:
        # Ultra-compact regime + key deltas only (fallback when space is tight)
        key_changes: dict[str, Any] = {}
        for k, v in macro.items():
            if str(k).startswith("_") or not isinstance(v, dict):
                continue
            item = {
                sk: v[sk]
                for sk in (
                    "spot", "regime", "trend",
                    "change_5d", "change_20d",
                    "change_5d_bps", "change_20d_bps",
                    "change_5d_pct", "change_20d_pct",
                    "return_5d_pct", "return_20d_pct",
                    "excess_5d_pct", "excess_20d_pct",
                    "above_sma_50", "date",
                )
                if v.get(sk) is not None
            }
            if item:
                key_changes[k] = item
        if key_changes:
            out["changes"] = key_changes
        return out

    keep_indicator_keys = (
        "symbol", "date", "spot", "regime", "trend",
        "change_5d", "change_20d", "change_5d_pct", "change_20d_pct",
        "change_5d_bps", "change_20d_bps",
        "return_5d_pct", "return_20d_pct",
        "above_sma_50", "dist_sma_50_pct", "realized_vol_20d_pct",
        "benchmark", "excess_5d_pct", "excess_20d_pct",
    )
    for k, v in macro.items():
        if str(k).startswith("_"):
            continue
        if isinstance(v, dict):
            compact_ind = {
                sk: v[sk] for sk in keep_indicator_keys if sk in v and v[sk] is not None
            }
            if not compact_ind:
                compact_ind = {
                    sk: sv for sk, sv in v.items() if sk != "interpretation" and sv is not None
                }
            out[k] = compact_ind
        elif v is not None:
            out[k] = v
    return out


def _compact_filings_for_single_llm(filings: Any) -> Any:
    """Compact PIT filings list while preserving forms, dates, items & custom test keys."""
    if not isinstance(filings, list):
        return filings
    drop_keys = frozenset({"text_extraction_note", "point_in_time", "as_of_date"})
    compact_list: list[Any] = []
    for item in filings:
        if not isinstance(item, dict):
            compact_list.append(item)
            continue
        entry: dict[str, Any] = {}
        for k, v in item.items():
            if k in drop_keys:
                continue
            if k == "type" and "form" in item and v == item.get("form"):
                continue
            if k == "date" and "filing_date" in item and v == item.get("filing_date"):
                continue
            if v is None or v == "" or v == []:
                continue
            if k in {"description", "summary"} and isinstance(v, str) and len(v) > 320:
                v = v[:317] + "..."
            entry[k] = v
        if entry:
            compact_list.append(entry)
    return compact_list


def _compact_filing_excerpts_for_single_llm(excerpts: Any) -> Any:
    """Compact PIT SEC filing excerpts list for single-llm JSON without mutating input."""
    if not isinstance(excerpts, list):
        return excerpts
    compact_list: list[Any] = []
    for item in excerpts:
        if not isinstance(item, dict):
            compact_list.append(item)
            continue
        entry: dict[str, Any] = {}
        for k in ("form", "filing_date", "items", "section", "excerpt"):
            val = item.get(k)
            if val is None or val == "" or val == []:
                continue
            if k == "excerpt" and isinstance(val, str) and len(val) > 750:
                val = val[:747] + "..."
            entry[k] = val
        if entry:
            compact_list.append(entry)
    return compact_list


def _serialize_single_llm_snapshot(
    snapshot: Any, *, max_chars: int = 12000
) -> str:
    """Serialize PIT snapshot for `single-llm` strictly <= `max_chars` and ALWAYS
    syntactically valid JSON.

    Strict priority order (never mutating caller's `snapshot`):
      1. `prices`
      2. `technicals`
      3. compact `fundamentals`
      4. compact `macro` (`_regime` + key changes)
      5. compact `filings`
      6. compact `filing_excerpts`
      7. `context` / extra keys
      8. `news` (packed greedily into remaining budget)
    """
    if max_chars < 2:
        raise ValueError(f"max_chars must be >= 2 for valid JSON, got {max_chars}")

    if not isinstance(snapshot, dict):
        return _serialize_non_dict_json(snapshot, max_chars)

    # Put core market data & enriched PIT signals FIRST in strict priority order.
    ordered: dict[str, Any] = {}
    if "prices" in snapshot:
        ordered["prices"] = copy.deepcopy(snapshot["prices"])
    if "technicals" in snapshot:
        ordered["technicals"] = copy.deepcopy(snapshot["technicals"])
    if "fundamentals" in snapshot:
        ordered["fundamentals"] = _compact_fundamentals_for_single_llm(snapshot["fundamentals"])
    if "macro" in snapshot:
        ordered["macro"] = _compact_macro_for_single_llm(snapshot["macro"], minimal=False)
    if "filings" in snapshot:
        ordered["filings"] = _compact_filings_for_single_llm(snapshot["filings"])
    if "filing_excerpts" in snapshot:
        ordered["filing_excerpts"] = _compact_filing_excerpts_for_single_llm(
            snapshot["filing_excerpts"]
        )
    if "context" in snapshot:
        ordered["context"] = copy.deepcopy(snapshot["context"])
    for key, val in snapshot.items():
        if key not in ordered and key not in ("news", "filing_excerpts_redacted_for_blinding"):
            ordered[key] = copy.deepcopy(val)

    raw_news = snapshot.get("news") if isinstance(snapshot.get("news"), list) else []
    compact_news: list[dict[str, Any]] = []
    for item in raw_news:
        if not isinstance(item, dict):
            continue
        entry: dict[str, Any] = {}
        for nk in ("title", "source", "published", "summary"):
            val = item.get(nk)
            if val is None or val == "":
                continue
            if nk == "summary" and isinstance(val, str) and len(val) > 320:
                val = val[:317] + "..."
            entry[nk] = val
        if entry:
            compact_news.append(entry)

    def _fill_news(container: dict[str, Any], *, compact: bool) -> str:
        included: list[dict[str, Any]] = []
        container["news"] = included
        dump_kw: dict[str, Any] = (
            {"separators": (",", ":"), "default": str}
            if compact
            else {"indent": 2, "default": str}
        )
        best = json.dumps(container, **dump_kw)
        if len(best) > max_chars:
            return best
        for article in compact_news:
            trial = included + [article]
            container["news"] = trial
            trial_json = json.dumps(container, **dump_kw)
            if len(trial_json) <= max_chars:
                included = trial
                best = trial_json
            else:
                break
        container["news"] = included
        return best

    # 1. Preferred readable JSON with indent=2
    candidate_json = _fill_news(ordered, compact=False)
    if len(candidate_json) <= max_chars:
        return candidate_json

    # 2. Retry with compact separators while preserving all sections
    candidate_json = _fill_news(ordered, compact=True)
    if len(candidate_json) <= max_chars:
        return candidate_json

    # 3. Shrink/drop lower-priority sections in reverse priority before touching prices/technicals:
    #    news -> context/extras -> filings -> macro (minimal first) -> fundamentals (ratios first)
    ordered["news"] = []
    extra_keys = [
        k for k in ordered
        if k not in {"prices", "technicals", "fundamentals", "macro", "filings", "context", "news"}
    ]
    trim_order = ["context", *extra_keys, "filings", "macro", "fundamentals"]

    def _dump_compact() -> str:
        return json.dumps(ordered, separators=(",", ":"), default=str)

    for key in trim_order:
        if key not in ordered:
            continue
        val = ordered[key]
        if key == "macro" and isinstance(val, dict):
            # Step 3a: try ultra-compact regime + key changes before dropping macro
            ordered["macro"] = _compact_macro_for_single_llm(snapshot.get("macro"), minimal=True)
            if len(_dump_compact()) <= max_chars:
                return _fill_news(ordered, compact=True)
            if isinstance(ordered["macro"], dict) and "_regime" in ordered["macro"]:
                ordered["macro"] = {"_regime": ordered["macro"]["_regime"]}
                if len(_dump_compact()) <= max_chars:
                    return _fill_news(ordered, compact=True)
            val = ordered["macro"]
        elif key == "fundamentals" and isinstance(val, list):
            # Step 3b: keep core dimensionless ratios before emptying fundamentals
            ratio_keys = (
                "ticker", "availability", "yoy_revenue_growth_pct",
                "gross_margin_pct", "operating_margin_pct", "net_margin_pct",
                "fcf_margin_pct", "pit_pe_ratio", "latest_filing_date", "days_since_filing",
            )
            ordered["fundamentals"] = [
                {rk: item[rk] for rk in ratio_keys if rk in item and item[rk] is not None}
                if isinstance(item, dict) else item
                for item in val
            ]
            if len(_dump_compact()) <= max_chars:
                return _fill_news(ordered, compact=True)
            val = ordered["fundamentals"]

        if isinstance(val, list):
            fitted = False
            for str_cap in (500, 160, 48):
                capped = [_cap_strings_recursive(item, str_cap) for item in val]
                ordered[key] = capped
                cand = _dump_compact()
                if len(cand) <= max_chars:
                    fitted = True
                    break
                # Binary search maximum prefix of capped entries that fits
                lo, hi = 0, len(capped)
                best_mid = 0
                while lo <= hi:
                    mid = (lo + hi) // 2
                    ordered[key] = capped[:mid]
                    if len(_dump_compact()) <= max_chars:
                        best_mid = mid
                        lo = mid + 1
                    else:
                        hi = mid - 1
                if best_mid > 0:
                    ordered[key] = capped[:best_mid]
                    fitted = True
                    break
            if not fitted:
                ordered[key] = []
        elif isinstance(val, dict):
            fitted = False
            for str_cap in (500, 160, 48):
                ordered[key] = _cap_strings_recursive(val, str_cap)
                if len(_dump_compact()) <= max_chars:
                    fitted = True
                    break
            if not fitted:
                ordered[key] = {}
        elif isinstance(val, str):
            fitted = False
            for str_cap in (500, 160, 48, 0):
                ordered[key] = _cap_strings_recursive(val, str_cap)
                if len(_dump_compact()) <= max_chars:
                    fitted = True
                    break
            if not fitted:
                ordered[key] = ""
        else:
            ordered[key] = None

        if len(_dump_compact()) <= max_chars:
            return _fill_news(ordered, compact=True)

    # 4. Pathological case: even prices/technicals alone exceed max_chars
    for key in list(ordered.keys()):
        if key not in {"prices", "technicals"}:
            ordered.pop(key, None)
            cand = _dump_compact()
            if len(cand) <= max_chars:
                return cand

    for str_cap in (320, 120, 40, 12, 0):
        ordered = _cap_strings_recursive(ordered, str_cap)
        cand = _dump_compact()
        if len(cand) <= max_chars:
            return cand

    for key in ("technicals", "prices"):
        val = ordered.get(key)
        if isinstance(val, list):
            lo, hi = 0, len(val)
            best_mid = 0
            while lo <= hi:
                mid = (lo + hi) // 2
                ordered[key] = val[:mid]
                if len(_dump_compact()) <= max_chars:
                    best_mid = mid
                    lo = mid + 1
                else:
                    hi = mid - 1
            ordered[key] = val[:best_mid]
            cand = _dump_compact()
            if len(cand) <= max_chars:
                return cand
        ordered.pop(key, None)
        cand = _dump_compact()
        if len(cand) <= max_chars:
            return cand

    return "{}"


def run_single_llm_cell(
    model: dict,
    ticker: str,
    company: str,
    sector_name: str,
    cutoff: str,
    *,
    execution: str = "next_open",
    temperature: float = 0.0,
    anonymize: bool = False,
) -> dict:
    """Single zero-debate LLM call on the exact same frozen PIT snapshot for
    controlled multi-agent ablation."""
    sector = make_sector(ticker, company, sector_name)
    key = os.getenv(model["key_env"], "") or ("ollama" if "11434" in model["base"] else "")
    rec: dict[str, Any] = {
        "model": model["id"],
        "model_label": model["label"],
        "ticker": ticker,
        "company": company,
        "sector": sector_name,
        "market": market_of(ticker),
        "cutoff": cutoff,
        "mode": "single-llm",
        "execution": execution,
        "temperature": temperature,
        "anonymize": bool(anonymize),
        "prompt_sha256": resolve_prompt_hash("single-llm"),
    }
    t0 = time.time()
    try:
        snapshot = fetch_point_in_time([ticker], sector, cutoff)
        if anonymize:
            prompt_snapshot = anonymize_pit_snapshot(snapshot, ticker, company, cutoff)
            meta = prompt_snapshot.get("_anonymization") or {}
            asset_label = meta.get("alias", "ASSET_01")
            as_of_label = meta.get("shifted_cutoff", cutoff)
            sanitized_for_prompt = _strip_anonymization_metadata(prompt_snapshot)
        else:
            sanitized_for_prompt = snapshot
            asset_label = f"{ticker} ({company})"
            as_of_label = cutoff

        snapshot_json = _serialize_single_llm_snapshot(sanitized_for_prompt, max_chars=12000)
        if anonymize:
            assert "_anonymization" not in snapshot_json, "Anonymization metadata leaked into single-llm prompt"
            assert "price_scale" not in snapshot_json, "price_scale leaked into single-llm prompt"
            assert "date_shift_years" not in snapshot_json, "date_shift_years leaked into single-llm prompt"

        prompt = SINGLE_LLM_PROMPT_TEMPLATE.format(
            asset_label=asset_label,
            as_of_label=as_of_label,
            snapshot_json=snapshot_json,
        )

        with (
            llm_credentials_override(api_key=key, base_url=model["base"], model=model["id"]),
            _apply_temperature_override(temperature),
        ):
            set_call_extra_body(model.get("extra_body"))
            reset_token_meter()
            content = call_llm(
                prompt=prompt,
                system_prompt=SINGLE_LLM_SYSTEM,
                temperature=temperature,
                max_tokens=1500,
            )
            pin, pout = get_token_meter()
            set_call_extra_body(None)
    except Exception as e:
        set_call_extra_body(None)
        rec["error"] = f"single-llm: {e}"
        rec["wall_seconds"] = round(time.time() - t0, 2)
        return rec

    rec["wall_seconds"] = round(time.time() - t0, 2)
    text = content or ""
    json_signal = _extract_json_signal(text)
    structured = extract_structured_call(text)
    direction = json_signal or structured.get("signal") or _extract_direction_from_text(text)
    rec["predicted_direction"] = direction
    exp = structured.get("expected_move_pct")
    rec["predicted_change"] = f"{exp:+.2f}%" if _is_finite_real(exp) else ""
    rec["probability_up"] = structured.get("probability_up")
    rec["expected_move_pct"] = exp
    rec["reasoning"] = structured.get("catalyst") or text[:400]
    rec["key_risk"] = structured.get("risk") or ""
    rec["analysis_excerpt"] = text[:1400]
    rec["analysis_full"] = text
    rec["validation_status"] = "UNVALIDATED_SINGLE_LLM"
    rec["validation_issues"] = []
    rec["confidence_score"] = (structured.get("conviction") or 3) * 2
    rec["prompt_tokens"] = pin
    rec["completion_tokens"] = pout
    rec["llm_seconds"] = rec["wall_seconds"]
    rec["articles_used"] = len((snapshot or {}).get("news") or [])
    rec["node_path"] = [{"node": "single_llm", "status": "completed", "seconds": rec["wall_seconds"]}]
    rec["cost_usd"] = cost_usd(model, pin, pout)

    fwd = _fetch_realized_outcome(ticker, cutoff, days=7, execution=execution)
    rec["actual"] = fwd
    rec["hit"] = grade_prediction(rec.get("predicted_direction"), fwd)
    return rec


def run_cell(
    model: dict,
    ticker: str,
    company: str,
    sector_name: str,
    cutoff: str,
    *,
    mode: str = "single-analyst",
    execution: str = "next_open",
    temperature: float = 0.0,
    anonymize: bool = False,
    use_chief_llm: bool = False,
) -> dict:
    """Dispatch a single point-in-time evaluation cell by mode."""
    if mode == "full-desk":
        return run_full_desk_cell(
            model,
            ticker,
            company,
            sector_name,
            cutoff,
            execution=execution,
            temperature=temperature,
            anonymize=anonymize,
            use_chief_llm=use_chief_llm,
        )
    if mode == "single-llm":
        return run_single_llm_cell(
            model,
            ticker,
            company,
            sector_name,
            cutoff,
            execution=execution,
            temperature=temperature,
            anonymize=anonymize,
        )
    return run_single_analyst_cell(
        model,
        ticker,
        company,
        sector_name,
        cutoff,
        execution=execution,
        temperature=temperature,
        anonymize=anonymize,
    )


# ── Part B: identical fixed prompt through each model ──────────────

PART_B_SYSTEM = (
    "You are a senior equity analyst. Be rigorous, cite the given data, and "
    "avoid inventing numbers. End with a '## PRICE PREDICTIONS' section."
)
PART_B_PROMPT = (
    "Using ONLY the data below, analyse NVDA and give a 1-week directional call.\n\n"
    "DATA (as of 2026-06-18):\n"
    "- Price: $141.20 | 1w change: +4.1% | 1m change: +11.8%\n"
    "- RSI(14): 63 | MACD: bullish crossover | above SMA20 and SMA50\n"
    "- Volume: 1.28x the 20-day average\n"
    "- Headlines: (1) hyperscaler capex guidance raised; (2) a peer flagged "
    "packaging (CoWoS) capacity tightness; (3) new export-rule headlines on advanced chips.\n\n"
    "Deliver: (1) a 3-4 sentence thesis, (2) one key catalyst, (3) one key risk, "
    "(4) a '## PRICE PREDICTIONS' section with the line: "
    "**NVDA**: BULLISH|BEARISH|NEUTRAL | Expected move: +/-X%"
)


def run_part_b(model: dict, *, temperature: float = 0.0) -> dict:
    key = os.getenv(model["key_env"], "") or ("ollama" if "11434" in model["base"] else "")
    rec: dict[str, Any] = {"model": model["id"], "model_label": model["label"], "temperature": temperature}
    t0 = time.time()
    try:
        with (
            llm_credentials_override(api_key=key, base_url=model["base"], model=model["id"]),
            _apply_temperature_override(temperature),
        ):
            set_call_extra_body(model.get("extra_body"))
            reset_token_meter()
            content = call_llm(
                prompt=PART_B_PROMPT,
                system_prompt=PART_B_SYSTEM,
                temperature=temperature,
                max_tokens=1200,
            )
            pin, pout = get_token_meter()
            set_call_extra_body(None)
        rec["seconds"] = round(time.time() - t0, 2)
        rec["prompt_tokens"] = pin
        rec["completion_tokens"] = pout
        rec["cost_usd"] = cost_usd(model, pin, pout)
        rec["output"] = (content or "")[:4000]
        # Reasoning depth on the fixed-prompt output
        if JUDGE is not None:
            st = PipelineState(sector_name="NVDA fixed-prompt", sector_tickers=["NVDA"])
            st.analysis_text = content or ""
            judge_key = os.getenv(JUDGE["key_env"], "") or ("ollama" if "11434" in JUDGE["base"] else "")
            with (
                llm_credentials_override(api_key=judge_key, base_url=JUDGE["base"], model=JUDGE["id"]),
                _apply_temperature_override(temperature),
            ):
                set_call_extra_body(JUDGE.get("extra_body"))
                try:
                    judge = run_part_b_judge(st)
                finally:
                    set_call_extra_body(None)
            rec["reasoning_depth_1to5"] = judge_depth_1to5(judge)
            rec["judge"] = judge
    except Exception as e:
        set_call_extra_body(None)
        rec["error"] = str(e)
        rec["seconds"] = round(time.time() - t0, 2)
    return rec


def run_part_b_judge(state) -> dict:
    try:
        return run_llm_judge(state)
    except Exception:
        return {}


# ── Aggregation + Markdown ─────────────────────────────────────────

def _avg(nums: list) -> float | None:
    nums = [n for n in nums if isinstance(n, (int, float)) and not isinstance(n, bool) and math.isfinite(n)]
    return round(sum(nums) / len(nums), 2) if nums else None


def summarize_statistical_rigor(results_a: list[dict], models: list[dict] | None = None) -> dict:
    """Compute intent-to-treat completion metrics, Wilson CIs, binomial p-values,
    effective sample size, Brier & BSS, IC, and friction-adjusted net excess
    returns using the same statistical engine as ``backend/app/services/horizon.py``.
    """

    def _stats_for(cells: list[dict]) -> dict:
        attempted = len(cells)
        valid = [r for r in cells if not r.get("error")]
        completed = len(valid)
        failed = attempted - completed
        unparsed = sum(
            1 for r in valid if not str(r.get("predicted_direction") or "").strip()
        )
        completion_rate = round(completed / attempted, 4) if attempted else None

        graded_pairs: list[tuple[dict, bool]] = []
        dir_calls: list[dict[str, Any]] = []
        eff_calls: list[dict[str, Any]] = []

        for r in valid:
            actual = r.get("actual") or {}
            raw_change = actual.get("change_pct")
            direction = str(r.get("predicted_direction") or "").strip().upper()
            if not _is_finite_real(raw_change):
                continue
            change = float(raw_change)
            computed_hit = grade_prediction(direction, actual) if direction else None
            if direction:
                dir_calls.append({
                    "ticker": r.get("ticker"),
                    "created_at": r.get("cutoff") or r.get("created_at") or "",
                    "direction": direction,
                    "change_pct": change,
                    "correct": computed_hit,
                })
            if computed_hit is not None:
                graded_pairs.append((r, computed_hit))
                eff_calls.append({
                    "ticker": r.get("ticker"),
                    "created_at": r.get("cutoff") or r.get("created_at") or "",
                    "direction": direction,
                    "change_pct": change,
                    "correct": computed_hit,
                })

        n = len(graded_pairs)
        hits = sum(1 for _, h in graded_pairs if h)
        hit_rate = round(hits / n, 4) if n else None
        intent_to_treat_hit_rate = round(hits / attempted, 4) if attempted else None
        w_low, w_high = wilson_interval(hits, n) if n else (None, None)
        p_val = binomial_p_value(hits, n) if n else None

        dir_bd = directional_breakdown(dir_calls)
        eff = effective_sample_size(eff_calls)

        followed: list[float] = []
        net_followed: list[float] = []
        net_excess: list[float] = []
        brier_pairs: list[tuple[float, int]] = []
        ic_pred: list[float] = []
        ic_actual: list[float] = []
        always_up_hits = 0
        always_up_n = 0
        clean_pass = sum(
            1 for r in valid if (r.get("validation_status") or "").upper() == "PASSED"
        )

        for r, _hit in graded_pairs:
            actual = r["actual"]
            change = float(actual["change_pct"])
            direction = str(r.get("predicted_direction") or "").strip().upper()
            mkt = r.get("market") or market_of(str(r.get("ticker") or ""))
            cost_pct = round_trip_cost_bps(mkt) / 100.0

            if is_directional(direction):
                always_up_n += 1
                if change > 0:
                    always_up_hits += 1

            signed = strategy_return(direction, change)
            if signed is not None:
                followed.append(signed)
                net_followed.append(signed - cost_pct if is_directional(direction) else signed)

            bench = actual.get("benchmark_return_pct")
            if bench is None:
                bench = actual.get("benchmark_return")
            if bench is None:
                bench = r.get("benchmark_return_pct")
            if bench is None:
                bench = r.get("benchmark_return")
            if _is_finite_real(bench):
                ex = excess_strategy_return(direction, change, float(bench))
                if ex is not None:
                    net_excess.append(ex - cost_pct)

            structured = extract_structured_call(r.get("analysis_full") or "")
            prob = r.get("probability_up")
            if not _is_finite_real(prob):
                prob = structured.get("probability_up")
            if _is_finite_real(prob):
                brier_pairs.append((float(prob), 1 if change > 0 else 0))

            expected = r.get("expected_move_pct")
            if not _is_finite_real(expected):
                expected = structured.get("expected_move_pct")
            if not _is_finite_real(expected):
                expected = midpoint_pct(r.get("predicted_change"))
            if _is_finite_real(expected):
                ic_pred.append(float(expected))
                ic_actual.append(change)

        always_up_raw = (always_up_hits / always_up_n) if always_up_n else None
        dir_n = dir_bd["directional_scored"]
        dir_hits = dir_bd["directional_correct"]
        p_vs_always_up = (
            binomial_p_value(dir_hits, dir_n, p0=always_up_raw)
            if dir_n > 0 and always_up_raw is not None and 0.0 < always_up_raw < 1.0
            else None
        )

        return {
            "attempted": attempted,
            "completed": completed,
            "failed": failed,
            "unparsed": unparsed,
            "completion_rate": completion_rate,
            "runs": completed,
            "graded": n,
            "hits": hits,
            "hit_rate": hit_rate,
            "intent_to_treat_hit_rate": intent_to_treat_hit_rate,
            "effective_n": eff["effective_n"],
            "distinct_dates": eff["distinct_dates"],
            "pooled_sources_warning": eff["pooled_sources_warning"],
            "directional_graded": dir_bd["directional_scored"],
            "directional_hits": dir_bd["directional_correct"],
            "directional_hit_rate": dir_bd["directional_hit_rate"],
            "coverage_rate": dir_bd["coverage_rate"],
            "wilson_low": None if w_low is None else round(w_low, 4),
            "wilson_high": None if w_high is None else round(w_high, 4),
            "p_value_vs_coin": None if p_val is None else round(p_val, 4),
            "p_value_vs_always_up": None if p_vs_always_up is None else round(p_vs_always_up, 4),
            "meaningful_min": MIN_MEANINGFUL_SAMPLES,
            "meaningful": n >= MIN_MEANINGFUL_SAMPLES,
            "significant": bool(
                p_val is not None
                and p_val < 0.05
                and not eff["pooled_sources_warning"]
                and eff["effective_n"] >= MIN_MEANINGFUL_SAMPLES
            ),
            "always_up_baseline": round(always_up_raw, 4) if always_up_raw is not None else None,
            "avg_followed_return_pct": round(sum(followed) / len(followed), 4) if followed else None,
            "net_avg_followed_return_pct": round(sum(net_followed) / len(net_followed), 4) if net_followed else None,
            "net_avg_excess_return_pct": round(sum(net_excess) / len(net_excess), 4) if net_excess else None,
            "median_followed_return_pct": median(followed),
            "brier_score": brier_score(brier_pairs),
            "brier_skill_score": brier_skill_score(brier_pairs),
            "information_coefficient": information_coefficient(ic_pred, ic_actual),
            "clean_validation_pass_rate": round(clean_pass / completed, 4) if completed else None,
        }

    active_models = list(models) if models else list(MODELS)
    known_ids = {m["id"] for m in active_models}
    for r in results_a:
        mid = r.get("model")
        if mid and mid not in known_ids:
            known_ids.add(mid)
            active_models.append({"id": mid, "label": r.get("model_label") or mid})

    by_model = {}
    for m in active_models:
        m_cells = [r for r in results_a if r.get("model") == m["id"]]
        if m_cells:
            by_model[m["id"]] = {"label": m["label"], **_stats_for(m_cells)}
    return {
        "overall": _stats_for(results_a),
        "by_model": by_model,
    }


def summarise(results_a: list[dict], models: list[dict] | None = None) -> dict:
    by_model: dict[str, dict] = {}
    for m in (models or MODELS):
        attempted = [r for r in results_a if r["model"] == m["id"]]
        cells = [r for r in attempted if not r.get("error")]
        graded = [r for r in cells if r.get("hit") is not None]
        hits = [r for r in graded if r["hit"]]
        by_model[m["id"]] = {
            "label": m["label"],
            "attempted": len(attempted),
            "runs": len(cells),
            "failed": len(attempted) - len(cells),
            "graded": len(graded),
            "hits": len(hits),
            "hit_rate": round(len(hits) / len(graded) * 100, 1) if graded else None,
            "itt_hit_rate": round(len(hits) / len(attempted) * 100, 1) if attempted else None,
            "avg_depth": _avg([r.get("reasoning_depth_1to5") for r in cells]),
            "avg_wall": _avg([r.get("wall_seconds") for r in cells]),
            "avg_tok": _avg([(r.get("prompt_tokens", 0) + r.get("completion_tokens", 0)) for r in cells]),
            "total_cost": round(sum(r.get("cost_usd", 0) for r in cells), 4),
            "avg_cost": round(sum(r.get("cost_usd", 0) for r in cells) / len(cells), 5) if cells else None,
        }
    return by_model


def write_report(
    results_a: list[dict],
    results_b: list[dict],
    stamp: str,
    models: list[dict] | None = None,
    provenance: dict[str, Any] | None = None,
) -> Path:
    active_models = models or MODELS
    summ = summarise(results_a, active_models)
    rigor = summarize_statistical_rigor(results_a, active_models)
    prov = provenance or {
        "git_sha": get_git_sha(),
        "prompt_sha256": resolve_prompt_hash("single-analyst"),
        "temperature": 0.0,
        "mode": "single-analyst",
        "execution": "next_open",
        "anonymize": False,
    }
    md: list[str] = []
    A = md.append

    A(f"# Model Backtest — {' vs '.join(m['label'] for m in active_models)}\n")
    A("> **LLM Pretraining Knowledge-Cutoff Caveat:** Historical backtest cutoffs "
      "that precede a model's pretraining knowledge cutoff may be contaminated by "
      "parametric memory of subsequent earnings, news, or price action. Unless run "
      "with `--anonymize` (blinded ablation) or evaluated strictly prospectively "
      "after the model's cutoff date, treat historical hit rates as pipeline "
      "regression diagnostics — **NOT** verified out-of-sample alpha.\n")

    A(f"> Generated: {datetime.now().isoformat(timespec='seconds')}  ")
    A(f"> Provenance: `git_sha={prov.get('git_sha', 'unknown')}` · "
      f"`prompt_sha256={prov.get('prompt_sha256', 'unknown')}` · "
      f"`mode={prov.get('mode', 'single-analyst')}` · "
      f"`execution={prov.get('execution', 'next_open')}` · "
      f"`temperature={prov.get('temperature', 0.0)}` · "
      f"`anonymize={bool(prov.get('anonymize', False))}`\n")

    A("## Methodology\n")
    A("For each **(model, ticker, cutoff)** the REAL analysis pipeline was run frozen to the "
      "cutoff date (`use_lessons=False`, zero DB writes):\n")
    A("- **Prices & technicals**: Yahoo Finance history truncated strictly to `<= cutoff`.\n")
    A("- **News**: only vector-store articles *published <= cutoff* (RSS is live-only and cannot be time-travelled).\n")
    A("- **Excluded** (cannot be cleanly reconstructed as-of): SEC filings, FRED macro, and RAG historical context.\n")
    A(f"- **Execution timing**: `{prov.get('execution', 'next_open')}` (`next_open` enters at `T+1` open to avoid `T_close` lookahead).\n")
    A("- **Unified grading**: graded via `backend/app/services/horizon.py:is_correct` "
      "(active directional calls judged by realized return sign; `NEUTRAL`/`HOLD` judged inside "
      "the volatility-adjusted neutral band; `NO_EDGE` excluded from hit rate and tracked in Coverage %).\n")
    A(f"- **Transaction frictions**: net excess returns deduct `{US_ROUND_TRIP_COST_BPS:.0f} bps` (US) / "
      f"`{HKEX_ROUND_TRIP_COST_BPS:.0f} bps` (HKEX, covering statutory stamp duty + levies + spread).\n")
    A("- **Zero silent error censoring**: failed and unparsed cells are counted explicitly in `Completion %` "
      "and `Intent-to-Treat Hit` (`hits / attempted`).\n")

    A("\n## Executive summary\n")
    A("| Model | Attempted | Completed | Dir. accuracy | ITT accuracy | Avg reasoning depth (1–5) | Avg speed (s) | Avg tokens/run | Total cost | Avg cost/run |")
    A("|---|---|---|---|---|---|---|---|---|---|")
    for m in active_models:
        s = summ[m["id"]]
        acc = f"{s['hit_rate']}% ({s['hits']}/{s['graded']})" if s["hit_rate"] is not None else "n/a"
        itt = f"{s['itt_hit_rate']}% ({s['hits']}/{s['attempted']})" if s["itt_hit_rate"] is not None else "n/a"
        A(f"| {s['label']} | {s['attempted']} | {s['runs']} | {acc} | {itt} | {s['avg_depth']} | {s['avg_wall']} | "
          f"{int(s['avg_tok']) if s['avg_tok'] else 'n/a'} | ${s['total_cost']} | ${s['avg_cost']} |")

    A("\n## Statistical Rigor & Baseline Comparison\n")
    overall = rigor["overall"]
    A(f"> Sample-size threshold: `effective_n >= {overall['meaningful_min']}` with no pooled-source duplicates. "
      f"Attempted: `{overall['attempted']}` | Completed: `{overall['completed']}` | Failed: `{overall['failed']}` | "
      f"Unparsed: `{overall['unparsed']}` | Graded: `{overall['graded']}` | Effective N: `{overall['effective_n']}`.\n")
    A("| Cohort | Attempted | Compl % | Graded | Eff N | Active Dir. Hit | ITT Hit | Coverage | 95% Wilson CI | p vs Coin | p vs Up | Always-Up | Net Excess | Brier | BSS | Clean Pass |")
    A("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
    for cohort_label, st in [("Overall", overall)] + [(v["label"], v) for v in rigor["by_model"].values()]:
        compl = f"{st['completion_rate']:.0%}" if st["completion_rate"] is not None else "n/a"
        dhr = f"{st['directional_hit_rate']:.1%} ({st['directional_hits']}/{st['directional_graded']})" if st["directional_hit_rate"] is not None else "n/a"
        itt = f"{st['intent_to_treat_hit_rate']:.1%}" if st["intent_to_treat_hit_rate"] is not None else "n/a"
        cov = f"{st['coverage_rate']:.0%}" if st["coverage_rate"] is not None else "n/a"
        ci = f"[{st['wilson_low']:.1%}, {st['wilson_high']:.1%}]" if st["wilson_low"] is not None else "n/a"
        pv = f"{st['p_value_vs_coin']:.3f}" if st["p_value_vs_coin"] is not None else "n/a"
        pvu = f"{st['p_value_vs_always_up']:.3f}" if st["p_value_vs_always_up"] is not None else "n/a"
        au = f"{st['always_up_baseline']:.1%}" if st["always_up_baseline"] is not None else "n/a"
        nex = f"{st['net_avg_excess_return_pct']:+.2f}%" if st["net_avg_excess_return_pct"] is not None else "n/a"
        br = f"{st['brier_score']:.3f}" if st["brier_score"] is not None else "n/a"
        bss = f"{st['brier_skill_score']:+.3f}" if st["brier_skill_score"] is not None else "n/a"
        cp = f"{st['clean_validation_pass_rate']:.0%}" if st["clean_validation_pass_rate"] is not None else "n/a"
        A(f"| {cohort_label} | {st['attempted']} | {compl} | {st['graded']} | {st['effective_n']} | {dhr} | {itt} | {cov} | {ci} | {pv} | {pvu} | {au} | {nex} | {br} | {bss} | {cp} |")

    # Discover tickers/cutoffs present in results_a (or fall back to defaults)
    report_tickers: list[tuple[str, str, str]] = []
    seen_tk: set[str] = set()
    for r in results_a:
        tk = str(r.get("ticker") or "")
        if tk and tk not in seen_tk:
            seen_tk.add(tk)
            report_tickers.append((tk, str(r.get("company") or tk), str(r.get("sector") or "")))
    if not report_tickers:
        report_tickers = list(TICKERS)

    report_cutoffs = sorted({str(r.get("cutoff") or "") for r in results_a if r.get("cutoff")}) or list(CUTOFFS)

    # Per-ticker directional tables
    A("\n## Part A — prediction accuracy by ticker\n")
    for tk, company, sec in report_tickers:
        A(f"\n### {tk} — {company} ({sec})\n")
        A("| Cutoff | Actual next-wk | " + " | ".join(m["label"] for m in active_models) + " |")
        A("|---|---|" + "|".join(["---"] * len(active_models)) + "|")
        for cut in report_cutoffs:
            fwd = next((r.get("actual") for r in results_a
                        if r["ticker"] == tk and r["cutoff"] == cut and r.get("actual")), None)
            actual_txt = f"{fwd['actual_direction']} ({fwd['change_pct']:+.1f}%)" if fwd else "n/a"
            cells_txt = []
            for m in active_models:
                r = next((x for x in results_a if x["model"] == m["id"] and x["ticker"] == tk and x["cutoff"] == cut), None)
                if not r or r.get("error"):
                    cells_txt.append("error")
                    continue
                d = r.get("predicted_direction") or "—"
                hit = r.get("hit")
                mark = "✅" if hit else ("❌" if hit is False else "•")
                cells_txt.append(f"{d} {mark}")
            A(f"| {cut} | {actual_txt} | " + " | ".join(cells_txt) + " |")
    A(
        "\n*Grading legend: `BULLISH`/`BUY` and `BEARISH`/`SELL`/`AVOID` grade on realized "
        "return sign (`> 0` / `< 0`) per `horizon.is_correct`, while `Actual next-wk` displays "
        "the volatility-band label (`NEUTRAL` inside ±band); `NEUTRAL`/`HOLD` grade inside ±band "
        "and `NO_EDGE` (`•`) abstains.*\n"
    )

    # Part B
    A("\n## Part B — controlled identical-prompt comparison\n")
    A("Same fixed NVDA prompt through each model (removes pipeline variance).\n")
    A("| Model | Speed (s) | Prompt tok | Completion tok | Cost | Reasoning depth (1–5) |")
    A("|---|---|---|---|---|---|")
    for r in results_b:
        if r.get("error"):
            A(f"| {r['model_label']} | {r.get('seconds')} | — | — | — | error: {r['error'][:40]} |")
        else:
            A(f"| {r['model_label']} | {r['seconds']} | {r['prompt_tokens']} | {r['completion_tokens']} | "
              f"${r['cost_usd']} | {r.get('reasoning_depth_1to5')} |")

    # Full provenance ("the path it took")
    A("\n## Part A — full path (provenance) per run\n")
    A("Each run lists its pipeline node timeline (or desk analyst votes), the prediction, the "
      "graded outcome, and the model's reasoning. Full prompts/responses are in the JSON sidecar.\n")
    for tk, company, sec in report_tickers:
        for cut in report_cutoffs:
            A(f"\n### {tk} @ {cut}\n")
            for m in active_models:
                r = next((x for x in results_a if x["model"] == m["id"] and x["ticker"] == tk and x["cutoff"] == cut), None)
                if not r:
                    continue
                A(f"\n**{m['label']}**  ")
                if r.get("error"):
                    A(f"\n> ⚠️ error: {r['error']}\n")
                    continue
                fwd = r.get("actual") or {}
                hit = r.get("hit")
                mark = "HIT ✅" if hit else ("MISS ❌" if hit is False else "n/a")
                A(f"\n- Prediction: **{r.get('predicted_direction')}** "
                  f"(expected {r.get('predicted_change') or 'n/a'}) → actual "
                  f"{fwd.get('actual_direction', 'n/a')} ({fwd.get('change_pct', 'n/a')}%) — **{mark}**  ")
                A(f"- Validation: {r.get('validation_status')} · "
                  f"{len(r.get('validation_issues', []))} numeric issue(s) · "
                  f"confidence {r.get('confidence_score')}/10 · depth {r.get('reasoning_depth_1to5')}/5  ")
                A(f"- Speed {r.get('wall_seconds')}s · tokens {r.get('prompt_tokens')}→{r.get('completion_tokens')} · "
                  f"cost ${r.get('cost_usd')} · {r.get('articles_used')} archived articles  ")
                if r.get("analyst_votes"):
                    votes_txt = ", ".join(
                        f"{v['agent_name']}={v['direction'] or 'UNPARSED'}(c={v['conviction']})"
                        for v in r["analyst_votes"]
                    )
                    A(f"- Desk votes: {votes_txt}  ")
                else:
                    path = " → ".join(
                        f"{n['node']}({n['seconds']}s)" for n in r.get("node_path", [])
                    )
                    A(f"- Path: {path}  ")
                excerpt = (r.get("reasoning") or r.get("analysis_excerpt") or "").strip().replace("\n", " ")
                if excerpt:
                    A(f"- Reasoning: {excerpt[:500]}  ")

    A("\n## Caveats\n")
    A("- **LLM Pretraining Knowledge Cutoff**: Any cutoff earlier than the model's pretraining cutoff "
      "cannot be treated as pure out-of-sample alpha without prospective live tracking or `--anonymize` blinding.\n")
    A("- **News coverage varies by ticker**: the vector store is AI/semiconductor-heavy, so NVDA has "
      "the richest point-in-time news; other tickers lean more on technicals. Coverage counts are shown per run.\n")
    A("- **Small-sample statistics**: 95% Wilson CIs, effective N, and p-values vs 50% coin flip & always-up "
      "are reported above; treat any cohort with `effective_n < 30` as directional only.\n")
    A("- **No filings/macro as-of**: excluded to avoid lookahead; analyses are news+price+technical driven.\n")
    A(f"\n---\n*Raw data (full prompts, responses, tokens, provenance): `{OUT_DIR.name}/backtest_raw_{stamp}.json`*\n")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    md_path = OUT_DIR / f"backtest_report_{stamp}.md"
    md_path.write_text("\n".join(md), encoding="utf-8")
    return md_path


# ── Main ───────────────────────────────────────────────────────────

def _parse_every(text: str) -> int:
    raw = (text or "7d").strip().lower().rstrip("d")
    try:
        step = int(raw)
    except ValueError:
        step = 7
    return max(1, step)


def _build_cutoffs(date_from: str, date_to: str, every: str) -> list[str]:
    from datetime import timedelta

    step = _parse_every(every)
    cursor = datetime.fromisoformat(date_from)
    end = datetime.fromisoformat(date_to)
    dates: list[str] = []
    while cursor <= end:
        dates.append(cursor.date().isoformat())
        cursor += timedelta(days=step)
    return dates or [date_from]


def main() -> None:
    global JUDGE
    ap = argparse.ArgumentParser()
    ap.add_argument("--smoke", action="store_true", help="Run a single cell to validate the machinery.")
    ap.add_argument("--skip-b", action="store_true", help="Skip Part B.")
    ap.add_argument("--tickers", default="", help="Comma-separated tickers, e.g. NVDA,0700.HK")
    ap.add_argument("--from", dest="date_from", default="", help="First cutoff YYYY-MM-DD")
    ap.add_argument("--to", dest="date_to", default="", help="Last cutoff YYYY-MM-DD")
    ap.add_argument("--every", default="7d", help="Step between cutoffs, e.g. 7d")
    ap.add_argument(
        "--mode",
        choices=("single-analyst", "full-desk", "single-llm"),
        default="full-desk",
        help="Evaluation mode: full-desk (4 specialists + House verdict), single-analyst, or single-llm ablation.",
    )
    ap.add_argument(
        "--execution",
        choices=("next_open", "close"),
        default="next_open",
        help="Return execution price: next_open (default, zero T_close lookahead) or close.",
    )
    ap.add_argument(
        "--temperature",
        type=float,
        default=0.0,
        help="Sampling temperature (default 0.0 for deterministic reproducibility).",
    )
    ap.add_argument(
        "--anonymize",
        action="store_true",
        help="Blind PIT snapshots (ASSET_01 alias, +10y date shift, deterministic price rescaling).",
    )
    ap.add_argument(
        "--chief-llm",
        action="store_true",
        help="In full-desk mode, run optional Chief Strategist LLM synthesis (still use_lessons=False).",
    )
    ap.add_argument(
        "--provider",
        choices=("default", "deepseek", "ollama", "gemini"),
        default="default",
        help="Model provider preset (default runs DeepSeek + Gemma comparison).",
    )
    ap.add_argument(
        "--judge-provider",
        choices=("default", "deepseek", "ollama", "gemini", "none"),
        default="default",
        help="LLM judge provider (use 'none' to skip LLM judge calls).",
    )
    args = ap.parse_args()

    disable_ds = os.getenv("DISABLE_DEEPSEEK", "").strip().lower() in ("1", "true", "yes")
    if args.provider in ("default", "deepseek") and disable_ds:
        raise RuntimeError(
            "DISABLE_DEEPSEEK is set. Pass --provider ollama or --provider gemini "
            "(and --judge-provider none|ollama|gemini) to run without DeepSeek."
        )

    if args.provider in PROVIDER_MODELS:
        selected_models = PROVIDER_MODELS[args.provider]
    elif args.provider == "deepseek":
        selected_models = [m for m in MODELS if "deepseek" in m["id"]]
    else:
        selected_models = MODELS

    if args.judge_provider != "default":
        JUDGE = JUDGE_PRESETS[args.judge_provider]
    elif args.provider in ("ollama", "gemini"):
        JUDGE = JUDGE_PRESETS[args.provider]

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    raw_path = OUT_DIR / f"backtest_raw_{stamp}.json"

    provenance = {
        "git_sha": get_git_sha(),
        "prompt_sha256": resolve_prompt_hash(args.mode),
        "temperature": args.temperature,
        "mode": args.mode,
        "execution": args.execution,
        "anonymize": bool(args.anonymize),
        "generated_at": datetime.now().isoformat(timespec="seconds"),
    }

    models = selected_models[:1] if args.smoke else selected_models
    if args.tickers.strip():
        tickers = [
            (tk, _resolve_company_name(tk), "custom")
            for item in args.tickers.split(",")
            if (tk := item.strip().upper())
        ]
    else:
        tickers = TICKERS[:1] if args.smoke else TICKERS
    if args.date_from and args.date_to:
        cutoffs = _build_cutoffs(args.date_from, args.date_to, args.every)
    else:
        cutoffs = CUTOFFS[:1] if args.smoke else CUTOFFS

    results_a: list[dict] = []
    total = len(models) * len(tickers) * len(cutoffs)
    i = 0
    for m in models:
        for tk, company, sec in tickers:
            for cut in cutoffs:
                i += 1
                print(f"[{i}/{total}] [{args.mode}] {m['id']} · {tk} @ {cut} ...", flush=True)
                rec = run_cell(
                    m,
                    tk,
                    company,
                    sec,
                    cut,
                    mode=args.mode,
                    execution=args.execution,
                    temperature=args.temperature,
                    anonymize=args.anonymize,
                    use_chief_llm=args.chief_llm,
                )
                results_a.append(rec)
                status = rec.get("error") or (
                    f"{rec.get('predicted_direction')} vs {(rec.get('actual') or {}).get('actual_direction')} "
                    f"(hit={rec.get('hit')}, {rec.get('wall_seconds')}s, ${rec.get('cost_usd')})"
                )
                print(f"       -> {status}", flush=True)
                raw_path.write_text(
                    json.dumps({"provenance": provenance, "part_a": results_a}, indent=2, default=str),
                    encoding="utf-8",
                )

    results_b: list[dict] = []
    if not args.skip_b:
        for m in models:
            print(f"[Part B] {m['id']} ...", flush=True)
            results_b.append(run_part_b(m, temperature=args.temperature))
            raw_path.write_text(
                json.dumps({"provenance": provenance, "part_a": results_a, "part_b": results_b}, indent=2, default=str),
                encoding="utf-8",
            )

    rigor = summarize_statistical_rigor(results_a, models)
    raw_path.write_text(
        json.dumps(
            {
                "provenance": provenance,
                "part_a": results_a,
                "part_b": results_b,
                "statistical_rigor": rigor,
            },
            indent=2,
            default=str,
        ),
        encoding="utf-8",
    )
    md_path = write_report(results_a, results_b, stamp, models=models, provenance=provenance)
    print(f"\nReport:  {md_path}")
    print(f"Raw:     {raw_path}")


if __name__ == "__main__":
    main()
