"""
Point-in-Time Fundamentals & SEC Filings (Zero Lookahead).

Sources:
  * US Equities   : Real public SEC EDGAR APIs
                    (``company_tickers.json``, ``companyfacts/CIK{cik}.json``,
                    ``submissions/CIK{cik}.json``) with compliant User-Agent,
                    per-CIK local disk/memory caching (fetched once per CIK and
                    reused across all cutoffs), and STRICT filtering by
                    ``filed <= as_of_date`` (fail-closed on missing/unparseable
                    ``filed`` or ``filingDate``!).
  * HKEX (.HK)    : Dated ``yfinance`` financial statements ONLY (NEVER accesses
                    ``stock.info`` in PIT mode!), strictly enforcing HKEX Main
                    Board statutory publication lags:
                      - ``HKEX_ANNUAL_LAG_DAYS = 90`` (Rule 13.49(1) 3-month
                        deadline for annual statements AND FYE/Q4 columns in
                        quarterly statements)
                      - ``HKEX_QUARTERLY_LAG_DAYS = 60`` (Rule 13.49(6) for
                        interim/quarterly non-FYE statements)
                    Fails closed to ``availability: "unavailable_hkex_pit"``
                    whenever statements are undated or unlagged.

Strict Zero-Lookahead Guarantees:
  1. Every XBRL fact MUST have valid ISO ``filed <= cutoff`` AND ``end <= cutoff``.
  2. Every SEC filing MUST have valid ISO ``filingDate <= cutoff``.
  3. Every HKEX statement column MUST satisfy ``period_end + lag_days <= cutoff``
     (90d for annual / FYE columns, 60d for interim / non-FYE quarterly columns).
  4. Hard assertions verify ``latest_filing_date <= cutoff`` and every returned
     filing ``filing_date <= cutoff`` before returning.
  5. Cache directory uses ``MARKETPULSE_PIT_CACHE_DIR`` or
     ``tempfile.gettempdir()/marketpulse_pit_cache/edgar`` (zero hardcoded user
     paths) and disk caching is disabled under pytest unless explicitly enabled.
"""

from __future__ import annotations

import json
import logging
import math
import os
import re
import tempfile
import threading
import time
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable, Sequence

import requests

logger = logging.getLogger(__name__)

SEC_EDGAR_PIT_SOURCE = "SEC EDGAR XBRL PIT"
SEC_FILINGS_PIT_SOURCE = "SEC EDGAR PIT"
HKEX_PIT_SOURCE = "yfinance_hkex_statements_lagged_60q_90a"
HKEX_QUARTERLY_LAG_DAYS = 60
HKEX_ANNUAL_LAG_DAYS = 90
HKEX_REPORTING_LAG_DAYS = HKEX_QUARTERLY_LAG_DAYS  # Backward-compatible alias

_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_ISO_DATETIME_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$"
)
_PERIODIC_FORMS = frozenset({"10-K", "10-K/A", "10-Q", "10-Q/A", "20-F", "20-F/A", "40-F"})
_FILING_METADATA_FORMS = frozenset({"10-K", "10-K/A", "10-Q", "10-Q/A", "8-K", "20-F", "6-K"})

_SEC_8K_ITEM_LABELS: dict[str, str] = {
    "1.01": "Material Definitive Agreement",
    "1.02": "Termination of Material Agreement",
    "1.03": "Bankruptcy or Receivership",
    "1.05": "Material Cybersecurity Incident",
    "2.01": "Acquisition or Disposition of Assets",
    "2.02": "Results of Operations / Earnings Release",
    "2.03": "Creation of Direct Financial Obligation",
    "2.05": "Exit / Restructuring Costs",
    "2.06": "Material Impairments",
    "3.01": "Delisting / Listing Transfer Notice",
    "3.02": "Unregistered Sales of Equity Securities",
    "4.01": "Changes in Certifying Accountant",
    "4.02": "Non-Reliance on Financial Statements",
    "5.01": "Changes in Control of Registrant",
    "5.02": "Officer / Director Departure or Appointment",
    "5.03": "Amendments to Articles or Bylaws",
    "5.07": "Shareholder Vote Results",
    "7.01": "Regulation FD Disclosure",
    "8.01": "Other Material Events",
    "9.01": "Financial Statements and Exhibits",
}

# Candidate XBRL US-GAAP tags (ordered by preference on same-filed ties)
_REVENUE_TAGS = (
    "RevenueFromContractWithCustomerExcludingAssessedTax",
    "Revenues",
    "SalesRevenueNet",
    "RevenueFromContractWithCustomerIncludingAssessedTax",
    "SalesRevenueGoodsNet",
)
_COST_OF_REV_TAGS = (
    "CostOfGoodsAndServicesSold",
    "CostOfRevenue",
    "CostOfGoodsAndServiceExcludingDepreciationDepletionAndAmortization",
    "CostOfGoodsSold",
)
_GROSS_PROFIT_TAGS = ("GrossProfit",)
_OPERATING_INCOME_TAGS = ("OperatingIncomeLoss",)
_PRETAX_INCOME_TAGS = (
    "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
    "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments",
)
_NONOPERATING_TAGS = ("NonoperatingIncomeExpense",)
_NET_INCOME_TAGS = (
    "NetIncomeLoss",
    "ProfitLoss",
    "NetIncomeLossAvailableToCommonStockholdersBasic",
)
_EPS_TAGS = (
    "EarningsPerShareDiluted",
    "EarningsPerShareBasic",
)
_DILUTED_SHARES_TAGS = (
    "WeightedAverageNumberOfDilutedSharesOutstanding",
    "WeightedAverageNumberOfShareOutstandingBasicAndDiluted",
    "WeightedAverageNumberOfSharesOutstandingBasic",
)
_OCF_TAGS = (
    "NetCashProvidedByUsedInOperatingActivities",
    "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations",
)
_CAPEX_TAGS = (
    "PaymentsToAcquirePropertyPlantAndEquipment",
    "PaymentsToAcquireProductiveAssets",
    "PaymentsToAcquireOtherPropertyPlantAndEquipment",
    "PaymentsToAcquirePropertyPlantAndEquipmentAndIntangibleAssets",
    "CapitalExpendituresIncurredButNotYetPaid",
)
_CASH_TAGS = (
    "CashAndCashEquivalentsAtCarryingValue",
    "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents",
    "Cash",
    "CashCashEquivalentsAndShortTermInvestments",
)

# ── Thread-safe rate limiting & caches ────────────────────────────

_RATE_LOCK = threading.Lock()
_LAST_REQ_TS = 0.0

_SPLITS_DISK_CACHE_TTL_SECONDS = 86400

_CACHE_LOCK = threading.Lock()
_CIK_MAP_CACHE: dict[str, tuple[str, str]] = {}  # TICKER -> (cik_10, company_name)
_COMPANYFACTS_CACHE: dict[str, dict[str, Any]] = {}  # cik_10 -> raw json
_SUBMISSIONS_CACHE: dict[str, dict[str, Any]] = {}   # cik_10 -> raw json
_HKEX_STATEMENTS_CACHE: dict[str, dict[str, Any]] = {}  # ticker -> statement frames
_SPLITS_CACHE: dict[str, list[tuple[date, float]]] = {}  # TICKER -> sorted [(split_date, ratio), ...]


def clear_pit_fundamentals_cache() -> None:
    """Clear all in-memory PIT fundamentals/SEC/HKEX/splits caches (used by tests)."""
    with _CACHE_LOCK:
        _CIK_MAP_CACHE.clear()
        _COMPANYFACTS_CACHE.clear()
        _SUBMISSIONS_CACHE.clear()
        _HKEX_STATEMENTS_CACHE.clear()
        _SPLITS_CACHE.clear()


def _default_cache_dir() -> Path:
    base = os.environ.get("MARKETPULSE_PIT_CACHE_DIR", "").strip()
    root = Path(base) if base else (Path(tempfile.gettempdir()) / "marketpulse_pit_cache")
    return root / "edgar"


def _disk_cache_enabled(use_disk_cache: bool | None) -> bool:
    if use_disk_cache is not None:
        return bool(use_disk_cache)
    return not bool(os.environ.get("PYTEST_CURRENT_TEST"))


def _sec_headers() -> dict[str, str]:
    try:
        from data_sources.sec_edgar import _sec_headers as _shared_headers
        return _shared_headers()
    except Exception:
        email = os.environ.get("SEC_EDGAR_EMAIL", "").strip() or "research@marketpulse.dev"
        return {
            "User-Agent": f"MarketPulse-Research/1.0 ({email})",
            "Accept-Encoding": "gzip, deflate",
        }


def _sec_rate_limit() -> None:
    global _LAST_REQ_TS
    with _RATE_LOCK:
        elapsed = time.monotonic() - _LAST_REQ_TS
        if elapsed < 0.13:  # <= ~7.7 req/sec, strictly below SEC's 10 req/sec limit
            time.sleep(0.13 - elapsed)
        _LAST_REQ_TS = time.monotonic()


def _sec_fetch_json(url: str, timeout: int = 25) -> dict[str, Any]:
    _sec_rate_limit()
    try:
        from utils.http_retry import resilient_get
        resp = resilient_get(
            url,
            timeout=timeout,
            max_retries=2,
            backoff_base=1.0,
            headers=_sec_headers(),
            label="SEC EDGAR PIT",
        )
    except Exception:
        resp = requests.get(url, headers=_sec_headers(), timeout=timeout)
    resp.raise_for_status()
    return resp.json()


def _parse_cutoff_date(as_of_date: str) -> date:
    """Strictly parse ISO YYYY-MM-DD or ISO-8601 timestamp into UTC date."""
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


def _parse_strict_iso_date(raw: Any) -> date | None:
    """Fail-closed date parser: accepts only valid ISO dates or date/datetime objects."""
    if isinstance(raw, bool) or raw is None:
        return None
    if isinstance(raw, datetime):
        return raw.date()
    if isinstance(raw, date):
        return raw
    if hasattr(raw, "to_pydatetime"):
        try:
            py_dt = raw.to_pydatetime()
            if isinstance(py_dt, datetime):
                return py_dt.date()
        except Exception:
            return None
    if isinstance(raw, str):
        text = raw.strip()
        if not text:
            return None
        if _ISO_DATE_RE.match(text):
            try:
                return date.fromisoformat(text)
            except ValueError:
                return None
        if _ISO_DATETIME_RE.match(text):
            try:
                iso_text = text[:-1] + "+00:00" if text.endswith("Z") else text
                return datetime.fromisoformat(iso_text).date()
            except ValueError:
                return None
    return None


def _is_finite_number(val: Any) -> bool:
    if isinstance(val, bool) or val is None:
        return False
    try:
        return math.isfinite(float(val))
    except (TypeError, ValueError):
        return False


def _canonicalize_ticker(ticker: str) -> str:
    clean = str(ticker or "").strip().upper()
    if clean.endswith(".HK"):
        stem = clean[:-3]
        if stem.isdigit() and len(stem) < 4:
            return f"{stem.zfill(4)}.HK"
    return clean


# ── SEC EDGAR Raw Payload Loaders (Cached ONCE per CIK) ───────────

def _read_json_cache(path: Path) -> dict[str, Any] | None:
    if not path.is_file():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def _write_json_cache(path: Path, data: dict[str, Any]) -> None:
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(data), encoding="utf-8")
        tmp.replace(path)
    except Exception as exc:
        logger.debug("SEC PIT cache write skipped for %s: %s", path.name, exc)


def _lookup_cik(
    ticker: str,
    *,
    use_disk_cache: bool | None = None,
    cache_dir: Path | None = None,
) -> tuple[str, str] | None:
    """Resolve US ticker -> (zero-padded 10-digit CIK, company name)."""
    tk = str(ticker or "").strip().upper()
    if not tk or tk.endswith(".HK"):
        return None

    with _CACHE_LOCK:
        if tk in _CIK_MAP_CACHE:
            return _CIK_MAP_CACHE[tk]
        # Handle BRK-B vs BRK.B style ticker variants
        alt = tk.replace(".", "-") if "." in tk else tk.replace("-", ".")
        if alt in _CIK_MAP_CACHE:
            return _CIK_MAP_CACHE[alt]

    disk_on = _disk_cache_enabled(use_disk_cache)
    root = cache_dir if cache_dir is not None else _default_cache_dir()
    cache_file = root / "company_tickers.json"

    raw_data: dict[str, Any] | None = None
    if disk_on:
        raw_data = _read_json_cache(cache_file)

    if raw_data is None:
        try:
            raw_data = _sec_fetch_json("https://www.sec.gov/files/company_tickers.json", timeout=20)
            if disk_on and isinstance(raw_data, dict) and raw_data:
                _write_json_cache(cache_file, raw_data)
        except Exception as exc:
            logger.warning("SEC company_tickers lookup failed for %s: %s", tk, exc)
            return None

    parsed: dict[str, tuple[str, str]] = {}
    for entry in raw_data.values():
        if not isinstance(entry, dict):
            continue
        sym = str(entry.get("ticker") or "").strip().upper()
        cik_raw = entry.get("cik_str")
        if not sym or cik_raw is None:
            continue
        cik_10 = str(cik_raw).strip().zfill(10)
        name = str(entry.get("title") or sym).strip()
        parsed[sym] = (cik_10, name)

    with _CACHE_LOCK:
        _CIK_MAP_CACHE.update(parsed)
        hit = _CIK_MAP_CACHE.get(tk)
        if hit is None:
            alt = tk.replace(".", "-") if "." in tk else tk.replace("-", ".")
            hit = _CIK_MAP_CACHE.get(alt)
        return hit


def _load_companyfacts(
    cik_10: str,
    *,
    use_disk_cache: bool | None = None,
    cache_dir: Path | None = None,
) -> dict[str, Any] | None:
    """Fetch SEC EDGAR companyfacts JSON once per CIK and cache across cutoffs."""
    with _CACHE_LOCK:
        if cik_10 in _COMPANYFACTS_CACHE:
            return _COMPANYFACTS_CACHE[cik_10]

    disk_on = _disk_cache_enabled(use_disk_cache)
    root = cache_dir if cache_dir is not None else _default_cache_dir()
    cache_file = root / f"companyfacts_CIK{cik_10}.json"

    data: dict[str, Any] | None = None
    if disk_on:
        data = _read_json_cache(cache_file)

    if data is None:
        url = f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik_10}.json"
        try:
            data = _sec_fetch_json(url, timeout=30)
            if disk_on and isinstance(data, dict) and data:
                _write_json_cache(cache_file, data)
        except Exception as exc:
            logger.warning("SEC companyfacts fetch failed for CIK%s: %s", cik_10, exc)
            return None

    with _CACHE_LOCK:
        _COMPANYFACTS_CACHE[cik_10] = data
    return data


def _load_submissions(
    cik_10: str,
    *,
    use_disk_cache: bool | None = None,
    cache_dir: Path | None = None,
) -> dict[str, Any] | None:
    """Fetch SEC EDGAR submissions JSON once per CIK and cache across cutoffs."""
    with _CACHE_LOCK:
        if cik_10 in _SUBMISSIONS_CACHE:
            return _SUBMISSIONS_CACHE[cik_10]

    disk_on = _disk_cache_enabled(use_disk_cache)
    root = cache_dir if cache_dir is not None else _default_cache_dir()
    cache_file = root / f"submissions_CIK{cik_10}.json"

    data: dict[str, Any] | None = None
    if disk_on:
        data = _read_json_cache(cache_file)

    if data is None:
        url = f"https://data.sec.gov/submissions/CIK{cik_10}.json"
        try:
            data = _sec_fetch_json(url, timeout=25)
            if disk_on and isinstance(data, dict) and data:
                _write_json_cache(cache_file, data)
        except Exception as exc:
            logger.warning("SEC submissions fetch failed for CIK%s: %s", cik_10, exc)
            return None

    with _CACHE_LOCK:
        _SUBMISSIONS_CACHE[cik_10] = data
    return data


# ── Stock Split Schedule Loader & Basis Alignment Helpers ─────────

def _parse_splits_entries(raw_splits: Any) -> tuple[list[tuple[date, float]], bool]:
    """Parse yfinance ``stock.splits`` Series or mapping into sorted ``[(split_date, ratio), ...]``.

    Returns ``(entries, cacheable)`` where ``cacheable`` is False for mock/unknown objects
    so offline unit-test stubs never poison memory or disk caches.
    """
    if raw_splits is None:
        return [], False

    is_dict = isinstance(raw_splits, dict)
    is_pandas_series = (
        type(raw_splits).__module__.startswith("pandas")
        and hasattr(raw_splits, "items")
    )
    if not (is_dict or is_pandas_series):
        return [], False

    entries_by_date: dict[date, float] = {}
    try:
        for raw_dt, raw_ratio in raw_splits.items():
            split_d = _parse_strict_iso_date(raw_dt)
            if split_d is None or not _is_finite_number(raw_ratio):
                continue
            ratio = float(raw_ratio)
            if ratio <= 0:
                continue
            entries_by_date[split_d] = ratio
    except Exception:
        return [], False

    return sorted(entries_by_date.items(), key=lambda pair: pair[0]), True


def _load_ticker_splits(
    ticker: str,
    *,
    use_disk_cache: bool | None = None,
    cache_dir: Path | None = None,
) -> list[tuple[date, float]]:
    """Fetch stock split history ``[(split_date, ratio), ...]`` once per US ticker (cached).

    Returns ``[]`` for ``.HK`` tickers (yfinance HKEX statements are already split-adjusted)
    and fails open to ``[]`` on empty/unavailable/network error so offline tests never break.
    """
    tk = _canonicalize_ticker(ticker)
    if not tk or tk.endswith(".HK"):
        return []

    with _CACHE_LOCK:
        if tk in _SPLITS_CACHE:
            return list(_SPLITS_CACHE[tk])

    disk_on = _disk_cache_enabled(use_disk_cache)
    root = cache_dir if cache_dir is not None else _default_cache_dir()
    safe_tk = re.sub(r"[^A-Za-z0-9._-]", "_", tk)
    cache_file = root / f"splits_{safe_tk}.json"

    if disk_on:
        cached = _read_json_cache(cache_file)
        if cached is not None:
            fetched_ts = cached.get("fetched_at_ts")
            raw_rows = cached.get("splits")
            fresh = (
                _is_finite_number(fetched_ts)
                and (time.time() - float(fetched_ts)) <= _SPLITS_DISK_CACHE_TTL_SECONDS
            )
            if fresh and isinstance(raw_rows, list):
                parsed_disk: list[tuple[date, float]] = []
                valid_disk = True
                for item in raw_rows:
                    if not isinstance(item, (list, tuple)) or len(item) != 2:
                        valid_disk = False
                        break
                    sd = _parse_strict_iso_date(item[0])
                    if sd is None or not _is_finite_number(item[1]) or float(item[1]) <= 0:
                        valid_disk = False
                        break
                    parsed_disk.append((sd, float(item[1])))
                if valid_disk:
                    parsed_disk.sort(key=lambda pair: pair[0])
                    with _CACHE_LOCK:
                        _SPLITS_CACHE[tk] = parsed_disk
                    return list(parsed_disk)

    try:
        import yfinance as yf

        raw_splits = yf.Ticker(tk).splits
    except Exception as exc:
        logger.debug("Split history unavailable for %s: %s", tk, exc)
        return []

    entries, cacheable = _parse_splits_entries(raw_splits)
    if cacheable:
        with _CACHE_LOCK:
            _SPLITS_CACHE[tk] = entries
        if disk_on:
            _write_json_cache(
                cache_file,
                {
                    "ticker": tk,
                    "fetched_at_ts": time.time(),
                    "splits": [[d.isoformat(), r] for d, r in entries],
                },
            )
    return list(entries)


def _compute_split_factor_from_schedule(
    splits: Sequence[tuple[date | str, float]] | None,
    *,
    after_date: date,
    up_to_date: date | None = None,
) -> float:
    """Compute cumulative split ratio ``prod(r)`` for splits with ``after_date < split_date``
    (and ``split_date <= up_to_date`` when ``up_to_date`` is provided).
    """
    if not splits:
        return 1.0
    factor = 1.0
    for raw_dt, raw_ratio in splits:
        sd = _parse_strict_iso_date(raw_dt)
        if sd is None or not _is_finite_number(raw_ratio):
            continue
        ratio = float(raw_ratio)
        if ratio <= 0:
            continue
        if sd <= after_date:
            continue
        if up_to_date is not None and sd > up_to_date:
            continue
        factor *= ratio
    if not math.isfinite(factor) or factor <= 0:
        return 1.0
    return factor


def _get_split_factor_after_filing(
    ticker: str,
    eps_filed_date: str | date,
    *,
    as_of_date: str | date | None = None,
    use_disk_cache: bool | None = None,
    cache_dir: Path | None = None,
) -> float:
    """Cumulative stock split ratio strictly AFTER ``eps_filed_date`` (and ``<= as_of_date`` if set).

    - When ``as_of_date`` is set: strictly point-in-time splits in ``(eps_filed_date, as_of_date]``.
    - When ``as_of_date`` is None: all splits strictly after ``eps_filed_date``.
    - Always returns ``1.0`` for ``.HK`` tickers (yfinance HKEX statements are already
      split-adjusted) or when split history is empty/unavailable.
    """
    tk = _canonicalize_ticker(ticker)
    if not tk or tk.endswith(".HK"):
        return 1.0
    filed_d = _parse_strict_iso_date(eps_filed_date)
    if filed_d is None:
        return 1.0
    cutoff_d: date | None = None
    if as_of_date is not None:
        cutoff_d = _parse_strict_iso_date(as_of_date)
        if cutoff_d is None or cutoff_d <= filed_d:
            return 1.0
    splits = _load_ticker_splits(tk, use_disk_cache=use_disk_cache, cache_dir=cache_dir)
    return _compute_split_factor_from_schedule(
        splits, after_date=filed_d, up_to_date=cutoff_d
    )


def get_post_cutoff_price_split_factor(
    ticker: str,
    as_of_date: str | date,
    *,
    use_disk_cache: bool | None = None,
    cache_dir: Path | None = None,
) -> float:
    """Cumulative split ratio strictly AFTER ``as_of_date`` for Yahoo split-adjusted spot prices.

    Yahoo Finance ``history()`` retroactively divides historical prices prior to a stock split
    by the split ratio. Callers (such as ``evals/point_in_time.py``) pass this factor into
    ``get_pit_fundamentals(..., price_split_factor=...)`` so ``ttm_eps`` and ``pit_pe_ratio``
    align onto Yahoo's exact share basis without introducing any lookahead into standalone PIT
    fundamental extraction. Always returns ``1.0`` for ``.HK`` tickers.
    """
    tk = _canonicalize_ticker(ticker)
    if not tk or tk.endswith(".HK"):
        return 1.0
    cutoff_d = _parse_strict_iso_date(as_of_date)
    if cutoff_d is None:
        return 1.0
    return _get_split_factor_after_filing(
        tk,
        cutoff_d,
        as_of_date=None,
        use_disk_cache=use_disk_cache,
        cache_dir=cache_dir,
    )


# ── Strict PIT XBRL Fact Extraction & Accounting Engine ───────────

@dataclass(frozen=True)
class _DurationFact:
    start: date
    end: date
    days: int
    filed: date
    form: str
    val: float
    tag: str
    priority: int


@dataclass(frozen=True)
class _InstantFact:
    end: date
    filed: date
    form: str
    val: float
    tag: str
    priority: int


def _collect_duration_fact_history(
    us_gaap: dict[str, Any],
    tag_candidates: tuple[str, ...],
    unit_key: str,
    cutoff: date,
) -> list[_DurationFact]:
    """Collect all periodic duration XBRL facts strictly with ``filed <= cutoff`` & ``end <= cutoff``.

    Preserves historical pre-restatement filings per ``(tag, start, end, filed)``
    so stock-split restatements can be inferred strictly point-in-time without
    ever looking past ``cutoff``. Fail-closed on missing/unparseable dates or
    non-finite values.
    """
    best_by_key: dict[tuple[str, date, date, date], _DurationFact] = {}

    for priority, tag in enumerate(tag_candidates):
        node = us_gaap.get(tag)
        if not isinstance(node, dict):
            continue
        units = node.get("units")
        if not isinstance(units, dict):
            continue
        recs = units.get(unit_key)
        if not isinstance(recs, list):
            continue

        for rec in recs:
            if not isinstance(rec, dict):
                continue
            # STRICT ZERO-LOOKAHEAD: fail-closed on missing/unparseable or future `filed`
            filed_d = _parse_strict_iso_date(rec.get("filed"))
            if filed_d is None or filed_d > cutoff:
                continue

            form = str(rec.get("form") or "").strip().upper()
            if form not in _PERIODIC_FORMS:
                continue

            start_d = _parse_strict_iso_date(rec.get("start"))
            end_d = _parse_strict_iso_date(rec.get("end"))
            if start_d is None or end_d is None or start_d >= end_d or end_d > cutoff:
                continue

            raw_val = rec.get("val")
            if not _is_finite_number(raw_val):
                continue
            val = float(raw_val)
            days = (end_d - start_d).days

            fact = _DurationFact(
                start=start_d,
                end=end_d,
                days=days,
                filed=filed_d,
                form=form,
                val=val,
                tag=tag,
                priority=priority,
            )
            key = (tag, start_d, end_d, filed_d)
            if key not in best_by_key:
                best_by_key[key] = fact

    facts = list(best_by_key.values())
    # Hard invariant assertion
    for f in facts:
        if f.filed > cutoff or f.end > cutoff:
            raise RuntimeError(
                f"PIT lookahead violation in XBRL duration fact {f.tag}: "
                f"filed={f.filed}, end={f.end}, cutoff={cutoff}"
            )
    return facts


def _dedupe_latest_duration_facts(history: list[_DurationFact]) -> list[_DurationFact]:
    """Deduplicate duration fact history by ``(start, end)``, keeping the latest filing <= cutoff."""
    best_by_period: dict[tuple[date, date], _DurationFact] = {}
    for fact in history:
        key = (fact.start, fact.end)
        existing = best_by_period.get(key)
        if existing is None or (fact.filed, -fact.priority) > (existing.filed, -existing.priority):
            best_by_period[key] = fact
    return list(best_by_period.values())


def _collect_duration_facts(
    us_gaap: dict[str, Any],
    tag_candidates: tuple[str, ...],
    unit_key: str,
    cutoff: date,
) -> list[_DurationFact]:
    """Filter duration XBRL facts strictly by ``filed <= cutoff`` and ``end <= cutoff``.

    Fail-closed on missing/unparseable ``filed``, ``start``, ``end``, or non-finite values.
    Deduplicates by ``(start, end)`` keeping the most recently filed fact <= cutoff.
    """
    return _dedupe_latest_duration_facts(
        _collect_duration_fact_history(us_gaap, tag_candidates, unit_key, cutoff)
    )


def _collect_instant_facts(
    us_gaap: dict[str, Any],
    tag_candidates: tuple[str, ...],
    unit_key: str,
    cutoff: date,
) -> list[_InstantFact]:
    """Filter point-in-time balance-sheet facts strictly by ``filed <= cutoff`` & ``end <= cutoff``."""
    best_by_end: dict[date, _InstantFact] = {}

    for priority, tag in enumerate(tag_candidates):
        node = us_gaap.get(tag)
        if not isinstance(node, dict):
            continue
        units = node.get("units")
        if not isinstance(units, dict):
            continue
        recs = units.get(unit_key)
        if not isinstance(recs, list):
            continue

        for rec in recs:
            if not isinstance(rec, dict):
                continue
            filed_d = _parse_strict_iso_date(rec.get("filed"))
            if filed_d is None or filed_d > cutoff:
                continue

            form = str(rec.get("form") or "").strip().upper()
            if form not in _PERIODIC_FORMS:
                continue

            end_d = _parse_strict_iso_date(rec.get("end"))
            if end_d is None or end_d > cutoff:
                continue

            raw_val = rec.get("val")
            if not _is_finite_number(raw_val):
                continue
            val = float(raw_val)

            fact = _InstantFact(
                end=end_d,
                filed=filed_d,
                form=form,
                val=val,
                tag=tag,
                priority=priority,
            )
            existing = best_by_end.get(end_d)
            if existing is None or (fact.filed, -fact.priority) > (existing.filed, -existing.priority):
                best_by_end[end_d] = fact

    facts = sorted(best_by_end.values(), key=lambda f: f.end)
    for f in facts:
        if f.filed > cutoff or f.end > cutoff:
            raise RuntimeError(
                f"PIT lookahead violation in XBRL instant fact {f.tag}: "
                f"filed={f.filed}, end={f.end}, cutoff={cutoff}"
            )
    return facts


def _select_ttm_components(
    facts: list[_DurationFact],
    target_end: date,
) -> tuple[str | None, list[_DurationFact]]:
    """Select the exact component duration facts for TTM ending at ``target_end``.

    Returns ``(method, components)`` where:
      - ``"annual_10k"``      -> ``[annual_fact]``
      - ``"ytd_rollforward"`` -> ``[ytd_curr, fy_prior, ytd_prior]``
      - ``"four_quarters"``   -> ``[q4, q3, q2, q1]`` (newest to oldest)
    """
    if not facts:
        return None, []

    at_target = [f for f in facts if abs((f.end - target_end).days) <= 3]
    if not at_target:
        return None, []

    # 1. Direct annual period ending at target_end
    annuals_at_target = [f for f in at_target if 330 <= f.days <= 390]
    if annuals_at_target:
        best = max(annuals_at_target, key=lambda f: (f.filed, -f.priority))
        return "annual_10k", [best]

    # 2. YTD roll-forward: YTD_curr + FY_prior - YTD_prior
    # Pick longest cumulative YTD ending at target_end (< 320 days)
    ytd_candidates = [f for f in at_target if 65 <= f.days <= 315]
    if ytd_candidates:
        ytd_curr = max(ytd_candidates, key=lambda f: (f.days, f.filed))
        all_annuals = [f for f in facts if 330 <= f.days <= 390]
        # FY_prior ends right before ytd_curr.start (typically -1 to -7 days, allow [-14, +10])
        prior_fys = [
            f for f in all_annuals
            if -10 <= (ytd_curr.start - f.end).days <= 14
        ]
        if prior_fys:
            fy_prior = min(prior_fys, key=lambda f: abs((ytd_curr.start - f.end).days))
            # YTD_prior has same fiscal YTD duration (~365d earlier, starting near fy_prior.start)
            prior_ytd_end_target = ytd_curr.end - timedelta(days=365)
            prior_ytds = [
                f for f in facts
                if abs((f.end - prior_ytd_end_target).days) <= 18
                and abs(f.days - ytd_curr.days) <= 18
                and abs((f.start - fy_prior.start).days) <= 18
            ]
            if prior_ytds:
                ytd_prior = min(
                    prior_ytds,
                    key=lambda f: (
                        abs((f.end - prior_ytd_end_target).days)
                        + abs(f.days - ytd_curr.days)
                    ),
                )
                return "ytd_rollforward", [ytd_curr, fy_prior, ytd_prior]

    # 3. Fallback: 4 consecutive standalone quarters ending at target_end
    quarters = [f for f in facts if 70 <= f.days <= 110]
    q4_cands = [q for q in quarters if abs((q.end - target_end).days) <= 3]
    if q4_cands:
        q4 = max(q4_cands, key=lambda f: (f.filed, -f.priority))
        chain = [q4]
        cur_start = q4.start
        for _ in range(3):
            prev_cands = [
                q for q in quarters
                if -5 <= (cur_start - q.end).days <= 10 and q.end < cur_start + timedelta(days=5)
                and q.start < cur_start
            ]
            if not prev_cands:
                break
            prev_q = min(prev_cands, key=lambda q: abs((cur_start - q.end).days))
            chain.append(prev_q)
            cur_start = prev_q.start
        if len(chain) == 4:
            span = (chain[0].end - chain[-1].start).days
            if 330 <= span <= 390:
                return "four_quarters", chain

    return None, []


def _compute_ttm_at_end(
    facts: list[_DurationFact],
    target_end: date,
) -> tuple[float | None, str | None, date | None, str | None]:
    """Compute exact Trailing-Twelve-Months ending at ``target_end``.

    Returns ``(ttm_val, method, max_filed_date, latest_form)``.
    Supports:
      1. Direct annual 10-K (330..390 days) ending at ``target_end``.
      2. YTD Roll-Forward: ``YTD_curr + FY_prior - YTD_prior`` (handles both
         income statements and cumulative cash-flow statements across 52/53-week
         fiscal calendars).
      3. Fallback sum of 4 consecutive standalone quarters (70..110 days each).
    """
    method, components = _select_ttm_components(facts, target_end)
    if method is None or not components:
        return None, None, None, None

    if method == "annual_10k":
        best = components[0]
        return best.val, "annual_10k", best.filed, best.form

    if method == "ytd_rollforward":
        ytd_curr, fy_prior, ytd_prior = components
        ttm = ytd_curr.val + fy_prior.val - ytd_prior.val
        if math.isfinite(ttm):
            max_filed = max(ytd_curr.filed, fy_prior.filed, ytd_prior.filed)
            return ttm, "ytd_rollforward", max_filed, ytd_curr.form
        return None, None, None, None

    if method == "four_quarters":
        ttm = sum(q.val for q in components)
        if math.isfinite(ttm):
            max_filed = max(q.filed for q in components)
            return ttm, "four_quarters", max_filed, components[0].form
        return None, None, None, None

    return None, None, None, None


def _median_float(values: list[float]) -> float:
    ordered = sorted(values)
    n = len(ordered)
    mid = n // 2
    if n % 2 == 1:
        return ordered[mid]
    return 0.5 * (ordered[mid - 1] + ordered[mid])


def _period_matches(a_start: date, a_end: date, b_start: date, b_end: date, tol_days: int = 3) -> bool:
    return abs((a_start - b_start).days) <= tol_days and abs((a_end - b_end).days) <= tol_days


def _resolve_share_scale_at_filing(
    fact: _DurationFact,
    shares_history: list[_DurationFact],
    ni_history: list[_DurationFact],
) -> tuple[float | None, str | None]:
    """Return ``(share_count, source_tag)`` on ``fact.filed``'s exact share basis (strictly <= fact.filed)."""
    same_filed_sh = [f for f in shares_history if f.filed == fact.filed and f.val > 0]
    if same_filed_sh:
        exact = [f for f in same_filed_sh if _period_matches(f.start, f.end, fact.start, fact.end)]
        if exact:
            best = min(exact, key=lambda f: (f.priority, abs(f.days - fact.days)))
            return best.val, best.tag
        best = min(same_filed_sh, key=lambda f: (f.priority, abs(f.days - fact.days), -f.end.toordinal()))
        return best.val, best.tag

    # Fallback for amendment filings (e.g. 10-K/A) that did not re-tag share counts:
    # look up the latest share count for the exact same period filed <= fact.filed.
    prior_same_period_sh = [
        f
        for f in shares_history
        if f.filed <= fact.filed
        and f.val > 0
        and _period_matches(f.start, f.end, fact.start, fact.end)
    ]
    if prior_same_period_sh:
        best = max(prior_same_period_sh, key=lambda f: (f.filed, -f.priority))
        return best.val, best.tag

    # Fallback when diluted-shares tags are absent: NetIncome / EPS implied shares.
    if abs(fact.val) >= 0.05:
        ni_matches = [
            f
            for f in ni_history
            if f.filed <= fact.filed
            and _period_matches(f.start, f.end, fact.start, fact.end)
            and (f.val * fact.val) > 0
        ]
        if ni_matches:
            same_day = [f for f in ni_matches if f.filed == fact.filed]
            ni_best = (
                min(same_day, key=lambda f: f.priority)
                if same_day
                else max(ni_matches, key=lambda f: (f.filed, -f.priority))
            )
            implied = ni_best.val / fact.val
            if math.isfinite(implied) and implied > 0:
                return implied, "__implied__"

    return None, None


def _has_earlier_split_restatement(
    history: list[_DurationFact],
    *,
    after_filed: date,
    up_to_filed: date,
    target_ratio: float,
    is_shares: bool,
) -> bool:
    """Return True if a same-period restatement matching ``target_ratio`` already occurred <= ``up_to_filed``."""
    by_key: dict[tuple[str, date, date], list[_DurationFact]] = {}
    for f in history:
        by_key.setdefault((f.tag, f.start, f.end), []).append(f)

    for recs in by_key.values():
        mid_recs = [f for f in recs if after_filed < f.filed <= up_to_filed]
        if not mid_recs:
            continue
        mid_f = max(mid_recs, key=lambda f: f.filed)
        old_recs = [f for f in recs if f.filed < mid_f.filed]
        if not old_recs:
            continue
        old_f = max(old_recs, key=lambda f: f.filed)
        if is_shares:
            if old_f.val <= 0 or mid_f.val <= 0:
                continue
            r = mid_f.val / old_f.val
        else:
            if (old_f.val * mid_f.val) <= 0 or abs(old_f.val) < 0.10 or abs(mid_f.val) < 0.02:
                continue
            r = old_f.val / mid_f.val
        if r > 0 and abs(math.log(r / target_ratio)) <= math.log(1.25):
            return True
    return False


def _infer_component_split_factor(
    comp: _DurationFact,
    anchor: _DurationFact,
    *,
    eps_history: list[_DurationFact],
    shares_history: list[_DurationFact],
    ni_history: list[_DurationFact],
    preferred_periods: tuple[tuple[date, date], ...] = (),
) -> tuple[float, bool]:
    """Infer exact PIT stock-split factor ``S`` converting ``comp.val`` onto ``anchor.filed``'s basis.

    Convention: ``S = new_shares / old_shares = old_eps / new_eps`` (e.g. ``10.0`` for
    a 10:1 forward split, ``0.1`` for a 1:10 reverse split, ``1.0`` for no split).
    Per-share values are adjusted onto ``anchor.filed``'s basis via ``comp.val / S``.
    Strictly uses only facts already filtered to ``filed <= cutoff``.
    """
    if comp.filed >= anchor.filed:
        return 1.0, False

    comp_sh, comp_sh_tag = _resolve_share_scale_at_filing(comp, shares_history, ni_history)
    anchor_sh, anchor_sh_tag = _resolve_share_scale_at_filing(anchor, shares_history, ni_history)

    direct_ratio: float | None = None
    direct_is_real_shares = False
    if (
        comp_sh is not None
        and anchor_sh is not None
        and comp_sh > 0
        and anchor_sh > 0
        and (
            comp_sh_tag == anchor_sh_tag
            or (comp_sh_tag != "__implied__" and anchor_sh_tag != "__implied__")
        )
    ):
        cand_direct = anchor_sh / comp_sh
        if math.isfinite(cand_direct) and cand_direct > 0:
            direct_ratio = cand_direct
            direct_is_real_shares = comp_sh_tag != "__implied__" and anchor_sh_tag != "__implied__"

    # ── Tier 1: Exact same-period comparative restatement in diluted shares ──
    # Determine the anchor share filing date (normally anchor.filed; fallback to
    # latest share filing strictly between comp.filed and anchor.filed for 10-Q/A).
    sh_anchor_filed: date | None = None
    if any(f.filed == anchor.filed and f.val > 0 for f in shares_history):
        sh_anchor_filed = anchor.filed
    else:
        later_sh = [f.filed for f in shares_history if comp.filed < f.filed <= anchor.filed and f.val > 0]
        if later_sh:
            sh_anchor_filed = max(later_sh)

    unchanged_shares_comparative = False
    if sh_anchor_filed is not None:
        sh_by_period: dict[tuple[str, date, date], list[_DurationFact]] = {}
        for f in shares_history:
            if f.val > 0:
                sh_by_period.setdefault((f.tag, f.start, f.end), []).append(f)

        confirmed_sh_ratios: list[tuple[bool, int, float]] = []
        for (tag, p_start, p_end), recs in sh_by_period.items():
            new_cands = [f for f in recs if f.filed == sh_anchor_filed]
            old_cands = [f for f in recs if f.filed <= comp.filed]
            if not new_cands or not old_cands:
                continue
            new_f = new_cands[0]
            old_f = max(old_cands, key=lambda f: f.filed)
            s_ratio = new_f.val / old_f.val
            if not (math.isfinite(s_ratio) and s_ratio > 0):
                continue

            if 0.95 <= s_ratio <= 1.05:
                unchanged_shares_comparative = True
                continue

            if not (s_ratio >= 1.20 or s_ratio <= (1.0 / 1.20)):
                continue

            # Guard against Q4 / post-10-K splits where `old_f` was pre-split but `comp`
            # itself was ALREADY filed post-split (e.g. AAPL FY20 10-K, NVDA FY25 10-K).
            if direct_ratio is not None:
                d_split = abs(math.log(direct_ratio / s_ratio))
                d_same = abs(math.log(direct_ratio))
                if not (d_split <= math.log(1.33) and (d_split * 2.0) < d_same):
                    continue
            elif _has_earlier_split_restatement(
                shares_history,
                after_filed=old_f.filed,
                up_to_filed=comp.filed,
                target_ratio=s_ratio,
                is_shares=True,
            ):
                continue

            is_pref = any(_period_matches(p_start, p_end, ps, pe) for ps, pe in preferred_periods)
            confirmed_sh_ratios.append((is_pref, new_f.priority, s_ratio))

        if confirmed_sh_ratios:
            pref_hits = [r for is_pref, _, r in confirmed_sh_ratios if is_pref]
            if pref_hits:
                return _median_float(pref_hits), True
            min_prio = min(prio for _, prio, _ in confirmed_sh_ratios)
            best_hits = [r for _, prio, r in confirmed_sh_ratios if prio == min_prio]
            return _median_float(best_hits), True

    # ── Tier 2: Direct real diluted-share jump (e.g. 4-quarter summation without comparative rows
    #    or double-split across comp.filed) ──
    if (
        direct_ratio is not None
        and direct_is_real_shares
        and not unchanged_shares_comparative
        and (direct_ratio >= 1.50 or direct_ratio <= (1.0 / 1.50))
    ):
        return direct_ratio, True

    # If real diluted-share comparative periods proved NO split occurred between
    # <= comp.filed and anchor.filed, do NOT misread GAAP earnings restatements
    # (e.g. ASC 606 or crypto fair-value ASU 2023-08) as stock splits!
    if unchanged_shares_comparative:
        return 1.0, False

    # ── Tier 3: Exact same-period EPS restatement fallback (when share tags are absent) ──
    eps_by_period: dict[tuple[str, date, date], list[_DurationFact]] = {}
    for f in eps_history:
        eps_by_period.setdefault((f.tag, f.start, f.end), []).append(f)

    ni_by_period_filed: dict[tuple[date, date, date], _DurationFact] = {}
    for f in ni_history:
        k = (f.start, f.end, f.filed)
        prev_ni = ni_by_period_filed.get(k)
        if prev_ni is None or f.priority < prev_ni.priority:
            ni_by_period_filed[k] = f

    unchanged_eps_comparative = False
    confirmed_eps_ratios: list[tuple[bool, int, float]] = []
    for (tag, p_start, p_end), recs in eps_by_period.items():
        new_cands = [f for f in recs if f.filed == anchor.filed]
        old_cands = [f for f in recs if f.filed <= comp.filed]
        if not new_cands or not old_cands:
            continue
        new_f = new_cands[0]
        old_f = max(old_cands, key=lambda f: f.filed)
        if (old_f.val * new_f.val) <= 0 or abs(old_f.val) < 0.10 or abs(new_f.val) < 0.02:
            continue
        eps_ratio = old_f.val / new_f.val
        if not (math.isfinite(eps_ratio) and eps_ratio > 0):
            continue

        if 0.90 <= eps_ratio <= 1.11:
            unchanged_eps_comparative = True
            continue

        if not (eps_ratio >= 1.40 or eps_ratio <= (1.0 / 1.40)):
            continue

        # Reject accounting earnings restatements where NetIncome moved by the same ratio as EPS
        old_ni = ni_by_period_filed.get((p_start, p_end, old_f.filed))
        new_ni = ni_by_period_filed.get((p_start, p_end, new_f.filed))
        if (
            old_ni is not None
            and new_ni is not None
            and (old_ni.val * new_ni.val) > 0
            and abs(old_ni.val) > 0
        ):
            ni_ratio = old_ni.val / new_ni.val
            if abs(math.log(eps_ratio / ni_ratio)) <= math.log(1.25):
                continue

        # Guard against comp already being post-split
        if direct_ratio is not None:
            d_split = abs(math.log(direct_ratio / eps_ratio))
            d_same = abs(math.log(direct_ratio))
            if not (d_split <= math.log(1.33) and (d_split * 2.0) < d_same):
                continue
        elif _has_earlier_split_restatement(
            eps_history,
            after_filed=old_f.filed,
            up_to_filed=comp.filed,
            target_ratio=eps_ratio,
            is_shares=False,
        ):
            continue

        is_pref = any(_period_matches(p_start, p_end, ps, pe) for ps, pe in preferred_periods)
        confirmed_eps_ratios.append((is_pref, new_f.priority, eps_ratio))

    if confirmed_eps_ratios:
        pref_hits = [r for is_pref, _, r in confirmed_eps_ratios if is_pref]
        if pref_hits:
            return _median_float(pref_hits), True
        min_prio = min(prio for _, prio, _ in confirmed_eps_ratios)
        best_hits = [r for _, prio, r in confirmed_eps_ratios if prio == min_prio]
        return _median_float(best_hits), True

    # ── Tier 4: NetIncome/EPS implied-share jump fallback (when share tags & comparative rows absent) ──
    if (
        direct_ratio is not None
        and not direct_is_real_shares
        and not unchanged_eps_comparative
        and abs(comp.val) >= 0.10
        and abs(anchor.val) >= 0.10
        and (direct_ratio >= 1.80 or direct_ratio <= (1.0 / 1.80))
    ):
        return direct_ratio, True

    return 1.0, False


def _eps_disagrees_materially(eps_val: float, ni_implied_eps: float) -> bool:
    """Return True when TTM EPS diverges wildly from ``ttm_net_income / latest_diluted_shares``."""
    if not (math.isfinite(eps_val) and math.isfinite(ni_implied_eps)):
        return False
    if abs(eps_val - ni_implied_eps) <= 0.10:
        return False
    if ni_implied_eps == 0.0:
        return False
    if (eps_val > 0) != (ni_implied_eps > 0):
        return True
    ratio = eps_val / ni_implied_eps
    return ratio > 1.5 or ratio < (1.0 / 1.5)


def _compute_split_consistent_ttm_eps(
    us_gaap: dict[str, Any],
    cutoff: date,
    *,
    anchor_end: date | None = None,
    ttm_net_income: float | None = None,
    ni_end: date | None = None,
    ni_filed: date | None = None,
) -> tuple[float | None, str | None, date | None, date | None, str | None]:
    """Compute strictly point-in-time, split-consistent TTM Diluted EPS.

    Safeguards both ``ytd_rollforward`` and ``four_quarters`` EPS calculations
    across forward and reverse stock-split boundaries using ONLY facts with
    ``filed <= cutoff``:
      1. Infers the exact SEC-derived split factor per prior-filing component
         from same-period comparative restatements in diluted shares (preferred)
         or EPS (verified against prior-filing share scale & NetIncome so Q4
         splits and accounting restatements never false-trigger), and normalizes
         each earlier component onto the latest filing's post-split share basis.
      2. Cross-checks the resulting TTM EPS against the split-invariant identity
         ``ttm_net_income / latest_post_split_diluted_shares``; if a material
         disagreement persists and within-latest-filing ``NetIncome / shares``
         matches reported latest EPS, falls back to ``ttm_net_income / latest_shares``.
    """
    eps_history = _collect_duration_fact_history(us_gaap, _EPS_TAGS, "USD/shares", cutoff)
    if not eps_history:
        return None, None, None, None, None

    eps_facts = _dedupe_latest_duration_facts(eps_history)
    target_end = anchor_end
    if target_end is None:
        target_end = _latest_end_date(eps_facts)
    else:
        near = [f.end for f in eps_facts if abs((f.end - target_end).days) <= 5]
        if near:
            target_end = max(near)
        else:
            latest = _latest_end_date(eps_facts)
            if latest is None or abs((target_end - latest).days) > 105:
                return None, None, None, None, None
            target_end = latest

    if target_end is None:
        return None, None, None, None, None

    method, components = _select_ttm_components(eps_facts, target_end)
    if method is None or not components:
        return None, None, target_end, None, None

    # Direct annual 10-K is from a single filing and cannot cross a split boundary
    if method == "annual_10k":
        best = components[0]
        return best.val, "annual_10k", target_end, best.filed, best.form

    shares_history = _collect_duration_fact_history(us_gaap, _DILUTED_SHARES_TAGS, "shares", cutoff)
    ni_history = _collect_duration_fact_history(us_gaap, _NET_INCOME_TAGS, "USD", cutoff)

    anchor = components[0]
    any_split_detected = False

    if method == "ytd_rollforward":
        ytd_curr, fy_prior, ytd_prior = components
        pref_periods = ((ytd_prior.start, ytd_prior.end),)
        s_fy, fy_split = _infer_component_split_factor(
            fy_prior,
            ytd_curr,
            eps_history=eps_history,
            shares_history=shares_history,
            ni_history=ni_history,
            preferred_periods=pref_periods,
        )
        s_yp, yp_split = _infer_component_split_factor(
            ytd_prior,
            ytd_curr,
            eps_history=eps_history,
            shares_history=shares_history,
            ni_history=ni_history,
            preferred_periods=pref_periods,
        )
        any_split_detected = fy_split or yp_split
        ttm_eps = ytd_curr.val + (fy_prior.val / s_fy) - (ytd_prior.val / s_yp)
        max_filed = max(ytd_curr.filed, fy_prior.filed, ytd_prior.filed)
    elif method == "four_quarters":
        q4 = components[0]
        total = q4.val
        for q in components[1:]:
            s_q, q_split = _infer_component_split_factor(
                q,
                q4,
                eps_history=eps_history,
                shares_history=shares_history,
                ni_history=ni_history,
            )
            any_split_detected = any_split_detected or q_split
            total += q.val / s_q
        ttm_eps = total
        max_filed = max(q.filed for q in components)
    else:
        return None, None, target_end, None, None

    if not math.isfinite(ttm_eps):
        return None, None, target_end, None, None

    # ── Layer 2 Cross-Check: split-invariant TTM Net Income / latest post-split diluted shares ──
    if (
        ttm_net_income is not None
        and math.isfinite(ttm_net_income)
        and ni_end is not None
        and abs((ni_end - target_end).days) <= 5
        and shares_history
    ):
        shares_latest = _dedupe_latest_duration_facts(shares_history)
        near_sh = [
            f for f in shares_latest
            if abs((f.end - target_end).days) <= 5 and f.val > 0
        ]
        if near_sh:
            latest_sh = max(
                near_sh,
                key=lambda f: (f.filed == anchor.filed, f.filed, -f.priority, f.days),
            )
            ni_implied_eps = ttm_net_income / latest_sh.val
            if _eps_disagrees_materially(ttm_eps, ni_implied_eps):
                # Confirm NetIncome/shares is a faithful proxy for Diluted EPS inside the
                # latest filing itself (avoids overriding issuers with large preferred dividends
                # or noncontrolling interests when no split occurred).
                ni_latest = _dedupe_latest_duration_facts(ni_history)
                ni_anchor_cands = [
                    f for f in ni_latest
                    if _period_matches(f.start, f.end, anchor.start, anchor.end)
                ]
                sh_anchor_cands = [
                    f for f in shares_latest
                    if _period_matches(f.start, f.end, anchor.start, anchor.end) and f.val > 0
                ]
                ni_proxy_faithful = any_split_detected
                if ni_anchor_cands and sh_anchor_cands:
                    ni_a = max(ni_anchor_cands, key=lambda f: (f.filed, -f.priority))
                    sh_a = max(sh_anchor_cands, key=lambda f: (f.filed, -f.priority))
                    anchor_ni_eps = ni_a.val / sh_a.val
                    if abs(anchor.val - anchor_ni_eps) <= 0.10:
                        ni_proxy_faithful = True
                    elif (anchor.val * anchor_ni_eps) > 0:
                        a_ratio = anchor.val / anchor_ni_eps
                        ni_proxy_faithful = (1.0 / 1.43) <= a_ratio <= 1.43
                    else:
                        ni_proxy_faithful = False

                if ni_proxy_faithful:
                    logger.debug(
                        "Split-consistency EPS cross-check fallback at %s: "
                        "computed=%.4f vs ni/shares=%.4f -> using ni/shares",
                        target_end.isoformat(),
                        ttm_eps,
                        ni_implied_eps,
                    )
                    ttm_eps = ni_implied_eps
                    filed_candidates = [d for d in (max_filed, latest_sh.filed, ni_filed) if d is not None]
                    max_filed = max(filed_candidates)

    if max_filed > cutoff:
        raise RuntimeError(
            f"PIT lookahead violation in split-consistent TTM EPS: filed={max_filed} > cutoff={cutoff}"
        )

    return ttm_eps, method, target_end, max_filed, anchor.form


def _latest_end_date(facts: list[_DurationFact]) -> date | None:
    if not facts:
        return None
    return max(f.end for f in facts)


def _compute_ttm_for_concept(
    us_gaap: dict[str, Any],
    tag_candidates: tuple[str, ...],
    unit_key: str,
    cutoff: date,
    *,
    anchor_end: date | None = None,
) -> tuple[float | None, str | None, date | None, date | None, str | None, list[_DurationFact]]:
    """Return ``(ttm_val, method, period_end, max_filed, form, facts)``."""
    facts = _collect_duration_facts(us_gaap, tag_candidates, unit_key, cutoff)
    if not facts:
        return None, None, None, None, None, []

    target_end = anchor_end
    if target_end is None:
        target_end = _latest_end_date(facts)
    else:
        # Check if anchor_end exists in facts (within ±5 days); otherwise fall back
        # to most recent end if reasonably fresh (within 100 days of anchor_end)
        near = [f.end for f in facts if abs((f.end - target_end).days) <= 5]
        if near:
            target_end = max(near)
        else:
            latest = _latest_end_date(facts)
            if latest is None or abs((target_end - latest).days) > 105:
                return None, None, None, None, None, facts
            target_end = latest

    if target_end is None:
        return None, None, None, None, None, facts

    ttm_val, method, max_filed, form = _compute_ttm_at_end(facts, target_end)
    return ttm_val, method, target_end, max_filed, form, facts


def _compute_total_debt_pit(
    us_gaap: dict[str, Any],
    cutoff: date,
    *,
    anchor_end: date | None = None,
) -> tuple[float | None, date | None]:
    """Compute non-double-counted PIT total debt as of latest balance sheet <= cutoff."""
    lt_noncurrent = _collect_instant_facts(us_gaap, ("LongTermDebtNoncurrent",), "USD", cutoff)
    lt_total = _collect_instant_facts(
        us_gaap, ("LongTermDebt", "LongTermDebtAndCapitalLeaseObligations"), "USD", cutoff
    )
    debt_current = _collect_instant_facts(us_gaap, ("DebtCurrent",), "USD", cutoff)
    lt_current = _collect_instant_facts(us_gaap, ("LongTermDebtCurrent",), "USD", cutoff)
    st_borrowings = _collect_instant_facts(
        us_gaap, ("ShortTermBorrowings", "CommercialPaper"), "USD", cutoff
    )

    all_ends = [
        f.end
        for group in (lt_noncurrent, lt_total, debt_current, lt_current, st_borrowings)
        for f in group
    ]
    if not all_ends:
        return None, None

    if anchor_end is not None:
        near = [d for d in all_ends if abs((d - anchor_end).days) <= 5]
        target_end = max(near) if near else max(all_ends)
    else:
        target_end = max(all_ends)

    def _at(group: list[_InstantFact]) -> _InstantFact | None:
        matches = [f for f in group if abs((f.end - target_end).days) <= 5]
        return max(matches, key=lambda f: f.filed) if matches else None

    f_lt_nc = _at(lt_noncurrent)
    f_lt_tot = _at(lt_total)
    f_dc = _at(debt_current)
    f_lt_cur = _at(lt_current)
    f_st = _at(st_borrowings)

    # Prefer LongTermDebtNoncurrent + current/short-term debt (disjoint balance-sheet lines)
    if f_lt_nc is not None:
        short_part = 0.0
        filed_dates = [f_lt_nc.filed]
        if f_dc is not None:
            short_part = max(0.0, f_dc.val)
            filed_dates.append(f_dc.filed)
        else:
            if f_lt_cur is not None:
                short_part += max(0.0, f_lt_cur.val)
                filed_dates.append(f_lt_cur.filed)
            if f_st is not None:
                short_part += max(0.0, f_st.val)
                filed_dates.append(f_st.filed)
        return round(max(0.0, f_lt_nc.val) + short_part, 2), max(filed_dates)

    # Fallback: LongTermDebt (when LongTermDebtNoncurrent is absent).
    # If LongTermDebtCurrent is absent and DebtCurrent is present (e.g. TSLA),
    # LongTermDebt is the noncurrent balance-sheet line and DebtCurrent is disjoint.
    if f_lt_tot is not None:
        total = max(0.0, f_lt_tot.val)
        filed_dates = [f_lt_tot.filed]
        if f_lt_cur is None and f_dc is not None:
            total += max(0.0, f_dc.val)
            filed_dates.append(f_dc.filed)
        elif f_st is not None:
            total += max(0.0, f_st.val)
            filed_dates.append(f_st.filed)
        return round(total, 2), max(filed_dates)

    # Short-term debt only
    if f_dc is not None:
        return round(max(0.0, f_dc.val), 2), f_dc.filed
    if f_st is not None or f_lt_cur is not None:
        val = (max(0.0, f_st.val) if f_st else 0.0) + (max(0.0, f_lt_cur.val) if f_lt_cur else 0.0)
        filed_dates = [f.filed for f in (f_st, f_lt_cur) if f is not None]
        return round(val, 2), max(filed_dates)
    return None, None


def extract_pit_fundamentals_from_facts(
    ticker: str,
    as_of_date: str,
    companyfacts: dict[str, Any],
    *,
    company_name: str = "",
    spot_price: float | None = None,
    submissions: dict[str, Any] | None = None,
    splits: Sequence[tuple[date | str, float]] | None = None,
    price_split_factor: float = 1.0,
    _pit_split_resolver: Callable[[str, date, date], float] | None = None,
) -> dict[str, Any]:
    """Pure zero-lookahead extraction of PIT US fundamentals from SEC companyfacts JSON."""
    cutoff = _parse_cutoff_date(as_of_date)
    cutoff_iso = cutoff.isoformat()
    tk = str(ticker or "").strip().upper()
    entity_name = company_name or str(companyfacts.get("entityName") or tk).strip()

    if not _is_finite_number(price_split_factor) or float(price_split_factor) <= 0:
        raise ValueError(
            f"Invalid price_split_factor {price_split_factor!r}: expected positive finite number"
        )
    effective_price_split_factor = 1.0 if tk.endswith(".HK") else float(price_split_factor)

    us_gaap = (companyfacts.get("facts") or {}).get("us-gaap") or {}
    if not isinstance(us_gaap, dict) or not us_gaap:
        return _unavailable_payload(
            tk, entity_name, cutoff_iso, availability="unavailable_sec_pit", source=SEC_EDGAR_PIT_SOURCE
        )

    # 1. Revenue TTM (anchors latest periodic reporting period_end <= cutoff)
    ttm_rev, rev_method, rev_end, rev_filed, rev_form, rev_facts = _compute_ttm_for_concept(
        us_gaap, _REVENUE_TAGS, "USD", cutoff
    )

    if rev_end is None:
        return _unavailable_payload(
            tk, entity_name, cutoff_iso, availability="unavailable_sec_pit", source=SEC_EDGAR_PIT_SOURCE
        )

    # YoY Revenue Growth % (TTM YoY preferred, fallback to latest-period YoY)
    yoy_rev_growth: float | None = None
    if ttm_rev is not None:
        prior_end_target = rev_end - timedelta(days=365)
        prior_ends = [
            f.end for f in rev_facts if abs((f.end - prior_end_target).days) <= 20
        ]
        if prior_ends:
            best_prior_end = min(prior_ends, key=lambda d: abs((d - prior_end_target).days))
            prior_ttm, _, _, _ = _compute_ttm_at_end(rev_facts, best_prior_end)
            if prior_ttm is not None and prior_ttm > 0:
                yoy_rev_growth = round((ttm_rev - prior_ttm) / abs(prior_ttm) * 100.0, 2)
        if yoy_rev_growth is None:
            # Fallback: compare latest period vs same-duration period 1 year earlier
            latest_recs = [f for f in rev_facts if f.end == rev_end]
            if latest_recs:
                cur_rec = min(latest_recs, key=lambda f: f.days)  # prefer standalone quarter
                prev_recs = [
                    f for f in rev_facts
                    if abs((f.end - prior_end_target).days) <= 18
                    and abs(f.days - cur_rec.days) <= 15
                ]
                if prev_recs:
                    prev_rec = min(prev_recs, key=lambda f: abs((f.end - prior_end_target).days))
                    if prev_rec.val > 0:
                        yoy_rev_growth = round((cur_rec.val - prev_rec.val) / abs(prev_rec.val) * 100.0, 2)

    # 2. Gross Profit TTM (direct GrossProfit, or derived Revenue - CostOfRevenue for e.g. LLY)
    ttm_gp, _, _, gp_filed, _, _ = _compute_ttm_for_concept(
        us_gaap, _GROSS_PROFIT_TAGS, "USD", cutoff, anchor_end=rev_end
    )
    if ttm_gp is None and ttm_rev is not None:
        ttm_cogs, _, _, cogs_filed, _, _ = _compute_ttm_for_concept(
            us_gaap, _COST_OF_REV_TAGS, "USD", cutoff, anchor_end=rev_end
        )
        if ttm_cogs is not None:
            ttm_gp = ttm_rev - ttm_cogs
            gp_filed = cogs_filed

    # 3. Operating Income TTM (direct OperatingIncomeLoss, or PreTax - Nonoperating fallback)
    ttm_op, _, _, op_filed, _, _ = _compute_ttm_for_concept(
        us_gaap, _OPERATING_INCOME_TAGS, "USD", cutoff, anchor_end=rev_end
    )
    if ttm_op is None:
        ttm_pretax, _, _, pt_filed, _, _ = _compute_ttm_for_concept(
            us_gaap, _PRETAX_INCOME_TAGS, "USD", cutoff, anchor_end=rev_end
        )
        if ttm_pretax is not None:
            ttm_nonop, _, _, nonop_filed, _, _ = _compute_ttm_for_concept(
                us_gaap, _NONOPERATING_TAGS, "USD", cutoff, anchor_end=rev_end
            )
            if ttm_nonop is not None:
                # US-GAAP NonoperatingIncomeExpense is positive for income, negative for expense
                ttm_op = ttm_pretax - ttm_nonop
                op_filed = max(d for d in (pt_filed, nonop_filed) if d is not None)

    # 4. Net Income TTM
    ttm_ni, _, ni_end, ni_filed, _, _ = _compute_ttm_for_concept(
        us_gaap, _NET_INCOME_TAGS, "USD", cutoff, anchor_end=rev_end
    )

    # 5. Diluted EPS TTM (strictly point-in-time & stock-split consistent)
    ttm_eps_raw, _, _, eps_filed, _ = _compute_split_consistent_ttm_eps(
        us_gaap,
        cutoff,
        anchor_end=rev_end,
        ttm_net_income=ttm_ni,
        ni_end=ni_end,
        ni_filed=ni_filed,
    )
    ttm_eps_unadjusted: float | None = None
    ttm_eps: float | None = None
    pit_split_factor = 1.0
    split_factor_to_spot = 1.0
    if ttm_eps_raw is not None:
        ttm_eps_unadjusted = round(ttm_eps_raw, 4)
        # Apply strictly-PIT stock splits occurring in (eps_filed, cutoff]
        # (fixes post-split cutoffs before the first post-split 10-Q/10-K is filed).
        if eps_filed is not None and not tk.endswith(".HK"):
            if splits is not None:
                pit_split_factor = _compute_split_factor_from_schedule(
                    splits, after_date=eps_filed, up_to_date=cutoff
                )
            elif _pit_split_resolver is not None:
                resolved_pit = _pit_split_resolver(tk, eps_filed, cutoff)
                if _is_finite_number(resolved_pit) and float(resolved_pit) > 0:
                    pit_split_factor = float(resolved_pit)
        ttm_eps_pit = ttm_eps_raw / pit_split_factor
        # Align to caller's share basis via explicit price_split_factor (default 1.0 -> strictly PIT)
        total_split_factor = pit_split_factor * effective_price_split_factor
        split_factor_to_spot = round(total_split_factor, 6)
        ttm_eps = round(ttm_eps_pit / effective_price_split_factor, 4)

    # 6. Free Cash Flow TTM = Operating Cash Flow TTM - |CapEx TTM|
    ttm_ocf, _, _, ocf_filed, _, _ = _compute_ttm_for_concept(
        us_gaap, _OCF_TAGS, "USD", cutoff, anchor_end=rev_end
    )
    ttm_capex, _, _, capex_filed, _, _ = _compute_ttm_for_concept(
        us_gaap, _CAPEX_TAGS, "USD", cutoff, anchor_end=rev_end
    )
    fcf_ttm: float | None = None
    if ttm_ocf is not None and ttm_capex is not None:
        fcf_ttm = round(ttm_ocf - abs(ttm_capex), 2)

    # 7. Balance Sheet (Cash & Total Debt strictly <= cutoff)
    cash_facts = _collect_instant_facts(us_gaap, _CASH_TAGS, "USD", cutoff)
    cash_val: float | None = None
    cash_filed: date | None = None
    if cash_facts:
        near_cash = [f for f in cash_facts if abs((f.end - rev_end).days) <= 5]
        c_fact = max(near_cash, key=lambda f: f.filed) if near_cash else cash_facts[-1]
        cash_val = round(c_fact.val, 2)
        cash_filed = c_fact.filed

    total_debt, debt_filed = _compute_total_debt_pit(us_gaap, cutoff, anchor_end=rev_end)

    # 8. Margins & PIT P/E Ratio
    gross_margin_pct = (
        round(ttm_gp / ttm_rev * 100.0, 2)
        if ttm_gp is not None and ttm_rev is not None and ttm_rev > 0
        else None
    )
    operating_margin_pct = (
        round(ttm_op / ttm_rev * 100.0, 2)
        if ttm_op is not None and ttm_rev is not None and ttm_rev > 0
        else None
    )
    net_margin_pct = (
        round(ttm_ni / ttm_rev * 100.0, 2)
        if ttm_ni is not None and ttm_rev is not None and ttm_rev > 0
        else None
    )
    fcf_margin_pct = (
        round(fcf_ttm / ttm_rev * 100.0, 2)
        if fcf_ttm is not None and ttm_rev is not None and ttm_rev > 0
        else None
    )
    pit_pe_ratio: float | None = None
    if (
        _is_finite_number(spot_price)
        and float(spot_price) > 0
        and ttm_eps is not None
        and ttm_eps > 0
    ):
        pit_pe_ratio = round(float(spot_price) / float(ttm_eps), 2)

    # 9. Latest periodic filing metadata (strictly <= cutoff)
    # Only promote a submissions entry over XBRL `rev_filed` if it is a main periodic
    # filing (10-K/10-Q/20-F) or its report_date is >= rev_end (avoids proxy-only
    # Part III 10-K/A amendments overriding a fresher Q1 10-Q).
    latest_filing_form = rev_form
    latest_filing_date = rev_filed
    if submissions is not None:
        periodic = extract_pit_filings_from_submissions(
            tk,
            cutoff_iso,
            submissions,
            company_name=entity_name,
            forms=("10-K", "10-Q", "20-F"),
            max_filings=1,
        )
        if periodic:
            sub_d = _parse_strict_iso_date(periodic[0].get("filing_date"))
            sub_r = _parse_strict_iso_date(periodic[0].get("report_date"))
            if sub_d is not None and sub_d <= cutoff:
                if (sub_r is None or sub_r >= rev_end) and (
                    latest_filing_date is None or sub_d >= latest_filing_date
                ):
                    latest_filing_date = sub_d
                    latest_filing_form = str(periodic[0].get("form") or latest_filing_form)

    # Hard zero-lookahead assertion on every date we emit
    for label, d_val in (
        ("latest_filing_date", latest_filing_date),
        ("latest_period_end", rev_end),
        ("gp_filed", gp_filed),
        ("op_filed", op_filed),
        ("ni_filed", ni_filed),
        ("eps_filed", eps_filed),
        ("ocf_filed", ocf_filed),
        ("capex_filed", capex_filed),
        ("cash_filed", cash_filed),
        ("debt_filed", debt_filed),
    ):
        if d_val is not None and d_val > cutoff:
            raise RuntimeError(
                f"PIT lookahead violation in pit_fundamentals for {tk}: "
                f"{label}={d_val.isoformat()} > cutoff={cutoff_iso}"
            )

    days_since_filing = (
        (cutoff - latest_filing_date).days if latest_filing_date is not None else None
    )
    if days_since_filing is not None and days_since_filing < 0:
        raise RuntimeError(
            f"PIT lookahead violation in pit_fundamentals for {tk}: days_since_filing={days_since_filing}"
        )

    has_any_metric = any(
        v is not None
        for v in (ttm_rev, ttm_eps, gross_margin_pct, operating_margin_pct, net_margin_pct, fcf_ttm)
    )

    return {
        "ticker": tk,
        "company": entity_name,
        "as_of_date": cutoff_iso,
        "point_in_time": True,
        "source": SEC_EDGAR_PIT_SOURCE,
        "availability": "ok" if has_any_metric else "unavailable_sec_pit",
        "currency": "USD",
        "ttm_revenue": round(ttm_rev, 2) if ttm_rev is not None else None,
        "yoy_revenue_growth_pct": yoy_rev_growth,
        "gross_margin_pct": gross_margin_pct,
        "operating_margin_pct": operating_margin_pct,
        "net_margin_pct": net_margin_pct,
        "fcf_margin_pct": fcf_margin_pct,
        "ttm_eps": ttm_eps,
        "ttm_eps_unadjusted": ttm_eps_unadjusted,
        "split_factor_to_spot": split_factor_to_spot,
        "pit_pe_ratio": pit_pe_ratio,
        "free_cash_flow_ttm": fcf_ttm,
        "cash_and_equivalents": cash_val,
        "total_debt": total_debt,
        "latest_filing_form": latest_filing_form,
        "latest_filing_date": latest_filing_date.isoformat() if latest_filing_date else None,
        "latest_period_end": rev_end.isoformat() if rev_end else None,
        "days_since_filing": days_since_filing,
        "ttm_method": rev_method,
    }


def extract_pit_filings_from_submissions(
    ticker: str,
    as_of_date: str,
    submissions: dict[str, Any],
    *,
    company_name: str = "",
    forms: tuple[str, ...] = ("10-K", "10-Q", "8-K", "10-K/A", "10-Q/A"),
    max_filings: int = 5,
    lookback_days: int = 400,
) -> list[dict[str, Any]]:
    """Extract strictly zero-lookahead SEC filing metadata (``filingDate <= as_of_date``).

    Fail-closed on missing or unparseable ``filingDate``. Compatible with both
    PIT schema and ``data_sources.sec_edgar.format_filings_for_prompt()``.
    """
    cutoff = _parse_cutoff_date(as_of_date)
    cutoff_iso = cutoff.isoformat()
    tk = str(ticker or "").strip().upper()
    entity_name = company_name or str(submissions.get("name") or tk).strip()
    allowed_forms = {str(f).strip().upper() for f in forms}
    min_date = cutoff - timedelta(days=max(1, int(lookback_days)))

    recent = (submissions.get("filings") or {}).get("recent") or {}
    if not isinstance(recent, dict):
        return []

    form_list = recent.get("form") or []
    fdate_list = recent.get("filingDate") or []
    rdate_list = recent.get("reportDate") or []
    acc_list = recent.get("accessionNumber") or []
    items_list = recent.get("items") or []
    desc_list = recent.get("primaryDocDescription") or []

    n = min(len(form_list), len(fdate_list))
    picked: list[tuple[date, dict[str, Any]]] = []

    for i in range(n):
        form = str(form_list[i] or "").strip().upper()
        if allowed_forms and form not in allowed_forms:
            continue

        # STRICT ZERO-LOOKAHEAD: fail-closed on missing/unparseable or future filingDate
        f_date = _parse_strict_iso_date(fdate_list[i])
        if f_date is None or f_date > cutoff:
            continue
        if f_date < min_date:
            continue

        raw_rdate = rdate_list[i] if i < len(rdate_list) else ""
        r_date = _parse_strict_iso_date(raw_rdate)
        # Never expose a report_date strictly after cutoff either
        report_date_iso = r_date.isoformat() if (r_date is not None and r_date <= cutoff) else ""

        acc = str(acc_list[i] if i < len(acc_list) else "").strip()
        raw_items = items_list[i] if i < len(items_list) else []
        if isinstance(raw_items, str):
            parsed_items = [x.strip() for x in raw_items.split(",") if x.strip()]
        elif isinstance(raw_items, list):
            parsed_items = [str(x).strip() for x in raw_items if str(x).strip()]
        else:
            parsed_items = []

        item_descs = [
            f"{code}: {_SEC_8K_ITEM_LABELS[code]}" if code in _SEC_8K_ITEM_LABELS else code
            for code in parsed_items
        ]

        raw_desc = str(desc_list[i] if i < len(desc_list) else "").strip()
        if form == "8-K" and item_descs:
            description = f"8-K material event ({'; '.join(item_descs)})"
        elif raw_desc and raw_desc.upper() != form:
            description = raw_desc
        elif report_date_iso:
            description = f"{form} periodic report for period ending {report_date_iso}"
        else:
            description = f"{form} SEC filing"

        days_since = (cutoff - f_date).days
        if days_since < 0:
            raise RuntimeError(
                f"PIT lookahead violation in filings for {tk}: {f_date} > {cutoff}"
            )

        filing_iso = f_date.isoformat()
        note = (
            f"SEC EDGAR PIT metadata (filed {filing_iso}, {days_since}d prior to cutoff"
            + (f"; period end {report_date_iso}" if report_date_iso else "")
            + ")"
        )
        picked.append((
            f_date,
            {
                "ticker": tk,
                "company": entity_name,
                "form": form,
                "type": form,
                "filing_date": filing_iso,
                "date": filing_iso,
                "report_date": report_date_iso,
                "items": parsed_items,
                "item_descriptions": item_descs,
                "description": description,
                "days_since_filing": days_since,
                "accession_number": acc,
                "source": SEC_FILINGS_PIT_SOURCE,
                "point_in_time": True,
                "as_of_date": cutoff_iso,
                "text_extraction_note": note,
            },
        ))

    picked.sort(key=lambda pair: pair[0], reverse=True)
    result = [item for _, item in picked[: max(1, int(max_filings))]]

    # Hard final assertion on every returned filing
    for item in result:
        fd = _parse_strict_iso_date(item.get("filing_date"))
        if fd is None or fd > cutoff:
            raise RuntimeError(
                f"PIT lookahead violation in returned SEC filing for {tk}: {item.get('filing_date')} > {cutoff_iso}"
            )
    return result


# ── HKEX (.HK) Lagged Statement Extraction (NEVER accesses stock.info!) ─

def _unavailable_payload(
    ticker: str,
    company: str,
    as_of_date: str,
    *,
    availability: str,
    source: str,
    currency: str = "USD",
) -> dict[str, Any]:
    return {
        "ticker": ticker,
        "company": company or ticker,
        "as_of_date": as_of_date,
        "point_in_time": True,
        "source": source,
        "availability": availability,
        "currency": currency,
        "ttm_revenue": None,
        "yoy_revenue_growth_pct": None,
        "gross_margin_pct": None,
        "operating_margin_pct": None,
        "net_margin_pct": None,
        "fcf_margin_pct": None,
        "ttm_eps": None,
        "ttm_eps_unadjusted": None,
        "split_factor_to_spot": 1.0,
        "pit_pe_ratio": None,
        "free_cash_flow_ttm": None,
        "cash_and_equivalents": None,
        "total_debt": None,
        "latest_filing_form": None,
        "latest_filing_date": None,
        "latest_period_end": None,
        "days_since_filing": None,
        "ttm_method": None,
    }


def _detect_annual_fye_month_days(*annual_frames: Any) -> set[tuple[int, int]]:
    """Collect fiscal year-end ``(month, day)`` pairs from annual statements.

    Used so that FYE/Q4 columns appearing inside ``quarterly_*`` statements
    (e.g. ``2025-12-31`` in ``quarterly_balance_sheet`` for Dec-31 FYE issuers)
    also obey the 90-day HKEX Rule 13.49(1) annual publication lag.
    """
    fye_md: set[tuple[int, int]] = set()
    for frame in annual_frames:
        if frame is None or getattr(frame, "empty", True):
            continue
        for col in frame.columns:
            p_end = _parse_strict_iso_date(col)
            if p_end is not None:
                fye_md.add((p_end.month, p_end.day))
    return fye_md


def _eligible_statement_columns(
    df: Any,
    cutoff: date,
    lag_days: int,
    *,
    fye_month_days: set[tuple[int, int]] | None = None,
    fye_lag_days: int | None = None,
) -> list[tuple[date, Any, int]]:
    """Filter statement columns strictly by ``period_end + applied_lag <= cutoff``.

    Fail-closed: any undated or unparseable column is dropped.
    When ``fye_month_days`` and ``fye_lag_days`` are provided (for quarterly
    statements), any column matching a fiscal year-end ``(month, day)`` obeys
    ``max(lag_days, fye_lag_days)`` so Q4/FYE figures never leak before annual
    results are published.
    Returns ``[(period_end_date, col_label, applied_lag_days), ...]`` sorted newest-first.
    """
    if df is None or getattr(df, "empty", True):
        return []
    base_lag = max(1, int(lag_days))
    ann_lag = max(base_lag, int(fye_lag_days)) if fye_lag_days is not None else base_lag

    eligible: list[tuple[date, Any, int]] = []
    for col in df.columns:
        p_end = _parse_strict_iso_date(col)
        if p_end is None:
            continue
        applied_lag = (
            ann_lag
            if (fye_month_days and (p_end.month, p_end.day) in fye_month_days)
            else base_lag
        )
        effective_avail = p_end + timedelta(days=applied_lag)
        if effective_avail <= cutoff:
            eligible.append((p_end, col, applied_lag))
    eligible.sort(key=lambda triple: triple[0], reverse=True)

    # Hard assertion on lag compliance
    for p_end, _, applied_lag in eligible:
        if p_end + timedelta(days=applied_lag) > cutoff:
            raise RuntimeError(
                f"PIT HKEX lag violation: period_end={p_end} + {applied_lag}d > cutoff={cutoff}"
            )
    return eligible


def _row_value(df: Any, col: Any, candidate_rows: tuple[str, ...]) -> float | None:
    if df is None or getattr(df, "empty", True):
        return None
    idx_map = {str(r).strip().lower(): r for r in df.index}
    for name in candidate_rows:
        actual = idx_map.get(name.lower())
        if actual is None:
            continue
        try:
            raw = df.loc[actual, col]
        except Exception:
            continue
        if _is_finite_number(raw):
            return float(raw)
    return None


def _extract_hkex_pit_from_frames(
    ticker: str,
    as_of_date: str,
    *,
    quarterly_income_stmt: Any = None,
    income_stmt: Any = None,
    quarterly_balance_sheet: Any = None,
    balance_sheet: Any = None,
    quarterly_cashflow: Any = None,
    cashflow: Any = None,
    lag_days: int = HKEX_QUARTERLY_LAG_DAYS,
    annual_lag_days: int = HKEX_ANNUAL_LAG_DAYS,
) -> dict[str, Any]:
    """Pure fail-closed HKEX PIT fundamentals extractor.

    Enforces HKEX Main Board statutory lags:
      * ``annual_lag_days`` (default 90d, Rule 13.49(1)) on annual statements
        AND on any FYE/Q4 column present inside quarterly statements.
      * ``lag_days`` (default 60d, Rule 13.49(6)) on non-FYE interim/quarterly
        statements.
    """
    cutoff = _parse_cutoff_date(as_of_date)
    cutoff_iso = cutoff.isoformat()
    tk = _canonicalize_ticker(ticker)
    effective_q_lag = max(1, int(lag_days))
    effective_a_lag = max(effective_q_lag, int(annual_lag_days))

    fye_md = _detect_annual_fye_month_days(income_stmt, balance_sheet, cashflow)
    q_cols = _eligible_statement_columns(
        quarterly_income_stmt,
        cutoff,
        effective_q_lag,
        fye_month_days=fye_md,
        fye_lag_days=effective_a_lag,
    )
    a_cols = _eligible_statement_columns(income_stmt, cutoff, effective_a_lag)

    rev_rows = ("Total Revenue", "Operating Revenue", "Revenue")
    gp_rows = ("Gross Profit",)
    cogs_rows = ("Cost Of Revenue", "Reconciled Cost Of Revenue")
    op_rows = ("Operating Income", "Total Operating Income As Reported", "EBIT")
    ni_rows = (
        "Net Income",
        "Net Income Common Stockholders",
        "Net Income From Continuing Operation Net Minority Interest",
    )
    eps_rows = ("Diluted EPS", "Basic EPS")
    fcf_rows = ("Free Cash Flow",)
    ocf_rows = ("Operating Cash Flow", "Cash Flow From Continuing Operating Activities")
    capex_rows = ("Capital Expenditure",)
    cash_rows = ("Cash And Cash Equivalents", "Cash Cash Equivalents And Short Term Investments")
    debt_rows = ("Total Debt",)

    ttm_rev: float | None = None
    ttm_gp: float | None = None
    ttm_op: float | None = None
    ttm_ni: float | None = None
    ttm_eps: float | None = None
    yoy_rev_growth: float | None = None
    latest_period_end: date | None = None
    applied_lag_for_latest: int = effective_a_lag
    ttm_method: str | None = None
    latest_form: str | None = None

    # Prefer 4 consecutive lagged quarters if available (spanning ~240..310 days across 4 quarter ends)
    # AND complete enough (both revenue and net income present across all 4 quarters, so sparse
    # yfinance quarterly rows don't drop margins when a complete lagged annual statement exists).
    use_quarterly = False
    if len(q_cols) >= 4:
        q4_span = (q_cols[0][0] - q_cols[3][0]).days
        if 240 <= q4_span <= 310:
            q_revs = [_row_value(quarterly_income_stmt, c, rev_rows) for _, c, _ in q_cols[:4]]
            q_nis = [_row_value(quarterly_income_stmt, c, ni_rows) for _, c, _ in q_cols[:4]]
            if all(v is not None for v in q_revs) and (all(v is not None for v in q_nis) or not a_cols):
                use_quarterly = True
                ttm_rev = sum(float(v) for v in q_revs if v is not None)
                latest_period_end = q_cols[0][0]
                applied_lag_for_latest = q_cols[0][2]
                ttm_method = "hkex_quarterly_lagged"
                latest_form = "HKEX_QUARTERLY"

                def _sum_q(row_names: tuple[str, ...]) -> float | None:
                    vals = [_row_value(quarterly_income_stmt, c, row_names) for _, c, _ in q_cols[:4]]
                    return sum(float(v) for v in vals if v is not None) if all(v is not None for v in vals) else None

                ttm_gp = _sum_q(gp_rows)
                if ttm_gp is None:
                    q_cogs = _sum_q(cogs_rows)
                    if q_cogs is not None and ttm_rev is not None:
                        ttm_gp = ttm_rev - q_cogs
                ttm_op = _sum_q(op_rows)
                ttm_ni = _sum_q(ni_rows)
                ttm_eps = _sum_q(eps_rows)

                # YoY growth: latest quarter vs 4 quarters prior if 5th quarter available
                if len(q_cols) >= 5 and 340 <= (q_cols[0][0] - q_cols[4][0]).days <= 390:
                    prev_q_rev = _row_value(quarterly_income_stmt, q_cols[4][1], rev_rows)
                    if prev_q_rev and prev_q_rev > 0 and q_revs[0] is not None:
                        yoy_rev_growth = round((q_revs[0] - prev_q_rev) / abs(prev_q_rev) * 100.0, 2)

    # Otherwise fall back cleanly to the most recent lagged annual statement (90d lag)
    if not use_quarterly and a_cols:
        a_date, a_col, a_lag = a_cols[0]
        a_rev = _row_value(income_stmt, a_col, rev_rows)
        if a_rev is not None:
            ttm_rev = a_rev
            latest_period_end = a_date
            applied_lag_for_latest = a_lag
            ttm_method = "hkex_annual_lagged"
            latest_form = "HKEX_ANNUAL"
            ttm_gp = _row_value(income_stmt, a_col, gp_rows)
            if ttm_gp is None:
                a_cogs = _row_value(income_stmt, a_col, cogs_rows)
                if a_cogs is not None:
                    ttm_gp = ttm_rev - a_cogs
            ttm_op = _row_value(income_stmt, a_col, op_rows)
            ttm_ni = _row_value(income_stmt, a_col, ni_rows)
            ttm_eps = _row_value(income_stmt, a_col, eps_rows)

            if len(a_cols) >= 2 and 330 <= (a_cols[0][0] - a_cols[1][0]).days <= 395:
                prev_a_rev = _row_value(income_stmt, a_cols[1][1], rev_rows)
                if prev_a_rev and prev_a_rev > 0:
                    yoy_rev_growth = round((a_rev - prev_a_rev) / abs(prev_a_rev) * 100.0, 2)

    if latest_period_end is None or ttm_rev is None:
        return _unavailable_payload(
            tk,
            tk,
            cutoff_iso,
            availability="unavailable_hkex_pit",
            source=HKEX_PIT_SOURCE,
            currency="HKEX_REPORTED",
        )

    # Lagged Cash Flow (FCF): 60d quarterly (90d if FYE), 90d annual
    fcf_ttm: float | None = None
    qcf_cols = _eligible_statement_columns(
        quarterly_cashflow,
        cutoff,
        effective_q_lag,
        fye_month_days=fye_md,
        fye_lag_days=effective_a_lag,
    )
    acf_cols = _eligible_statement_columns(cashflow, cutoff, effective_a_lag)
    if len(qcf_cols) >= 4 and 240 <= (qcf_cols[0][0] - qcf_cols[3][0]).days <= 310:
        q_fcfs = [_row_value(quarterly_cashflow, c, fcf_rows) for _, c, _ in qcf_cols[:4]]
        if all(v is not None for v in q_fcfs):
            fcf_ttm = round(sum(float(v) for v in q_fcfs if v is not None), 2)
    if fcf_ttm is None and acf_cols:
        cf_col = acf_cols[0][1]
        raw_fcf = _row_value(cashflow, cf_col, fcf_rows)
        if raw_fcf is not None:
            fcf_ttm = round(raw_fcf, 2)
        else:
            ocf_v = _row_value(cashflow, cf_col, ocf_rows)
            cap_v = _row_value(cashflow, cf_col, capex_rows)
            if ocf_v is not None and cap_v is not None:
                fcf_ttm = round(ocf_v - abs(cap_v), 2)

    # Lagged Balance Sheet (Cash & Total Debt): 60d interim, 90d annual/FYE
    cash_val: float | None = None
    total_debt: float | None = None
    qbs_cols = _eligible_statement_columns(
        quarterly_balance_sheet,
        cutoff,
        effective_q_lag,
        fye_month_days=fye_md,
        fye_lag_days=effective_a_lag,
    )
    abs_cols = _eligible_statement_columns(balance_sheet, cutoff, effective_a_lag)
    bs_candidates: list[tuple[date, Any, Any]] = [
        (d, c, quarterly_balance_sheet) for d, c, _ in qbs_cols
    ] + [
        (d, c, balance_sheet) for d, c, _ in abs_cols
    ]
    bs_candidates.sort(key=lambda item: item[0], reverse=True)
    for _, col, frame in bs_candidates:
        if cash_val is None:
            cv = _row_value(frame, col, cash_rows)
            if cv is not None:
                cash_val = round(cv, 2)
        if total_debt is None:
            dv = _row_value(frame, col, debt_rows)
            if dv is not None:
                total_debt = round(max(0.0, dv), 2)
        if cash_val is not None and total_debt is not None:
            break

    # Dimensionless currency-invariant margins (safe even when HKEX issuer reports in CNY/USD)
    gross_margin_pct = round(ttm_gp / ttm_rev * 100.0, 2) if ttm_gp is not None and ttm_rev > 0 else None
    operating_margin_pct = round(ttm_op / ttm_rev * 100.0, 2) if ttm_op is not None and ttm_rev > 0 else None
    net_margin_pct = round(ttm_ni / ttm_rev * 100.0, 2) if ttm_ni is not None and ttm_rev > 0 else None
    fcf_margin_pct = round(fcf_ttm / ttm_rev * 100.0, 2) if fcf_ttm is not None and ttm_rev > 0 else None

    effective_avail_date = latest_period_end + timedelta(days=applied_lag_for_latest)
    if effective_avail_date > cutoff:
        raise RuntimeError(
            f"PIT HKEX lag violation for {tk}: {effective_avail_date} > {cutoff}"
        )

    return {
        "ticker": tk,
        "company": tk,
        "as_of_date": cutoff_iso,
        "point_in_time": True,
        "source": HKEX_PIT_SOURCE,
        "availability": "ok",
        "currency": "HKEX_REPORTED",
        "ttm_revenue": round(ttm_rev, 2),
        "yoy_revenue_growth_pct": yoy_rev_growth,
        "gross_margin_pct": gross_margin_pct,
        "operating_margin_pct": operating_margin_pct,
        "net_margin_pct": net_margin_pct,
        "fcf_margin_pct": fcf_margin_pct,
        "ttm_eps": round(ttm_eps, 4) if ttm_eps is not None else None,
        "ttm_eps_unadjusted": round(ttm_eps, 4) if ttm_eps is not None else None,
        "split_factor_to_spot": 1.0,
        # Leave pit_pe_ratio None for HKEX in PIT mode: issuer statements may be
        # reported in CNY/USD while shares trade in HKD, and stock.info is forbidden.
        "pit_pe_ratio": None,
        "free_cash_flow_ttm": fcf_ttm,
        "cash_and_equivalents": cash_val,
        "total_debt": total_debt,
        "latest_filing_form": latest_form,
        "latest_filing_date": effective_avail_date.isoformat(),
        "latest_period_end": latest_period_end.isoformat(),
        "days_since_filing": (cutoff - effective_avail_date).days,
        "ttm_method": ttm_method,
    }


def _fetch_hkex_statements(ticker: str) -> dict[str, Any]:
    """Fetch dated HKEX financial statements via yfinance (NEVER touches stock.info!)."""
    tk = _canonicalize_ticker(ticker)
    with _CACHE_LOCK:
        if tk in _HKEX_STATEMENTS_CACHE:
            return _HKEX_STATEMENTS_CACHE[tk]

    import yfinance as yf

    stock = yf.Ticker(tk)
    frames: dict[str, Any] = {}
    # Strictly avoid stock.info (contains live lookahead fundamentals!)
    for attr in (
        "quarterly_income_stmt",
        "income_stmt",
        "quarterly_balance_sheet",
        "balance_sheet",
        "quarterly_cashflow",
        "cashflow",
    ):
        try:
            frames[attr] = getattr(stock, attr)
        except Exception as exc:
            logger.debug("HKEX %s.%s unavailable: %s", tk, attr, exc)
            frames[attr] = None

    with _CACHE_LOCK:
        _HKEX_STATEMENTS_CACHE[tk] = frames
    return frames


# ── Public Entry Points ───────────────────────────────────────────

def get_pit_fundamentals(
    ticker: str,
    as_of_date: str,
    *,
    spot_price: float | None = None,
    price_split_factor: float = 1.0,
    use_disk_cache: bool | None = None,
    cache_dir: Path | None = None,
    hkex_lag_days: int = HKEX_QUARTERLY_LAG_DAYS,
    hkex_annual_lag_days: int = HKEX_ANNUAL_LAG_DAYS,
) -> dict[str, Any]:
    """Fetch strictly zero-lookahead point-in-time fundamentals for ``ticker`` <= ``as_of_date``.

    Applies strictly-PIT stock splits in ``(eps_filed, as_of_date]`` natively for US
    tickers. When aligning SEC XBRL EPS/P/E against Yahoo Finance's retroactively
    split-adjusted historical ``spot_price``, callers may pass ``price_split_factor``
    (cumulative splits strictly after ``as_of_date``, default ``1.0``). HKEX (``.HK``)
    statements from yfinance are already split-adjusted and never re-scaled.
    """
    cutoff = _parse_cutoff_date(as_of_date)
    cutoff_iso = cutoff.isoformat()
    tk = _canonicalize_ticker(ticker)
    if not _is_finite_number(price_split_factor) or float(price_split_factor) <= 0:
        raise ValueError(
            f"Invalid price_split_factor {price_split_factor!r}: expected positive finite number"
        )
    if not tk:
        return _unavailable_payload(
            "", "", cutoff_iso, availability="unavailable_sec_pit", source=SEC_EDGAR_PIT_SOURCE
        )

    if tk.endswith(".HK"):
        try:
            frames = _fetch_hkex_statements(tk)
            return _extract_hkex_pit_from_frames(
                tk,
                cutoff_iso,
                quarterly_income_stmt=frames.get("quarterly_income_stmt"),
                income_stmt=frames.get("income_stmt"),
                quarterly_balance_sheet=frames.get("quarterly_balance_sheet"),
                balance_sheet=frames.get("balance_sheet"),
                quarterly_cashflow=frames.get("quarterly_cashflow"),
                cashflow=frames.get("cashflow"),
                lag_days=hkex_lag_days,
                annual_lag_days=hkex_annual_lag_days,
            )
        except RuntimeError:
            raise
        except Exception as exc:
            logger.warning("HKEX PIT fundamentals failed for %s @ %s: %s", tk, cutoff_iso, exc)
            return _unavailable_payload(
                tk,
                tk,
                cutoff_iso,
                availability="unavailable_hkex_pit",
                source=HKEX_PIT_SOURCE,
                currency="HKEX_REPORTED",
            )

    lookup = _lookup_cik(tk, use_disk_cache=use_disk_cache, cache_dir=cache_dir)
    if not lookup:
        return _unavailable_payload(
            tk, tk, cutoff_iso, availability="unavailable_sec_pit", source=SEC_EDGAR_PIT_SOURCE
        )

    cik_10, company_name = lookup
    facts = _load_companyfacts(cik_10, use_disk_cache=use_disk_cache, cache_dir=cache_dir)
    if not facts:
        return _unavailable_payload(
            tk, company_name, cutoff_iso, availability="unavailable_sec_pit", source=SEC_EDGAR_PIT_SOURCE
        )
    submissions = _load_submissions(cik_10, use_disk_cache=use_disk_cache, cache_dir=cache_dir)
    return extract_pit_fundamentals_from_facts(
        tk,
        cutoff_iso,
        facts,
        company_name=company_name,
        spot_price=spot_price,
        submissions=submissions,
        price_split_factor=price_split_factor,
        _pit_split_resolver=lambda sym, filed_d, cut_d: _get_split_factor_after_filing(
            sym,
            filed_d,
            as_of_date=cut_d,
            use_disk_cache=use_disk_cache,
            cache_dir=cache_dir,
        ),
    )


def get_pit_filings(
    ticker: str,
    as_of_date: str,
    *,
    forms: tuple[str, ...] = ("10-K", "10-Q", "8-K", "10-K/A", "10-Q/A"),
    max_filings: int = 5,
    lookback_days: int = 400,
    use_disk_cache: bool | None = None,
    cache_dir: Path | None = None,
) -> list[dict[str, Any]]:
    """Fetch strictly zero-lookahead SEC filing metadata (``filingDate <= as_of_date``)."""
    cutoff = _parse_cutoff_date(as_of_date)
    cutoff_iso = cutoff.isoformat()
    tk = _canonicalize_ticker(ticker)
    if not tk or tk.endswith(".HK"):
        return []

    lookup = _lookup_cik(tk, use_disk_cache=use_disk_cache, cache_dir=cache_dir)
    if not lookup:
        return []

    cik_10, company_name = lookup
    submissions = _load_submissions(cik_10, use_disk_cache=use_disk_cache, cache_dir=cache_dir)
    if not submissions:
        return []
    return extract_pit_filings_from_submissions(
        tk,
        cutoff_iso,
        submissions,
        company_name=company_name,
        forms=forms,
        max_filings=max_filings,
        lookback_days=lookback_days,
    )


# ── Prompt Formatters ─────────────────────────────────────────────

def _fmt_money(val: float | None, currency: str = "USD") -> str:
    if val is None or not math.isfinite(val):
        return "N/A"
    prefix = "$" if currency == "USD" else ""
    suffix = "" if currency == "USD" else f" ({currency})"
    sign = "-" if val < 0 else ""
    mag = abs(val)
    if mag >= 1e12:
        return f"{sign}{prefix}{mag / 1e12:.2f}T{suffix}"
    if mag >= 1e9:
        return f"{sign}{prefix}{mag / 1e9:.2f}B{suffix}"
    if mag >= 1e6:
        return f"{sign}{prefix}{mag / 1e6:.1f}M{suffix}"
    return f"{sign}{prefix}{mag:,.0f}{suffix}"


def format_pit_fundamentals_for_prompt(fundamentals: list[dict[str, Any]] | None) -> str:
    """Format PIT fundamentals list into a clean, auditable LLM prompt section."""
    if not fundamentals:
        return ""
    lines = ["## POINT-IN-TIME FUNDAMENTALS (STRICTLY FILED <= CUTOFF)", ""]
    wrote = False
    for row in fundamentals:
        if not isinstance(row, dict):
            continue
        tk = row.get("ticker", "?")
        avail = row.get("availability", "")
        if avail != "ok":
            lines.append(f"### {tk}")
            lines.append(f"- Point-in-time fundamentals unavailable ({avail or 'no_data'}). Do not invent metrics.")
            lines.append("")
            wrote = True
            continue

        ccy = str(row.get("currency") or "USD")
        src = row.get("source", SEC_EDGAR_PIT_SOURCE)
        f_form = row.get("latest_filing_form") or "Filing"
        f_date = row.get("latest_filing_date") or "N/A"
        p_end = row.get("latest_period_end") or "N/A"
        days_ago = row.get("days_since_filing")
        fresh_s = f", {days_ago}d prior to cutoff" if isinstance(days_ago, int) else ""

        lines.append(f"### {tk} [{src} | {f_form} filed {f_date}{fresh_s}; period end {p_end}]")
        if row.get("ttm_revenue") is not None:
            yoy = row.get("yoy_revenue_growth_pct")
            yoy_s = f" (YoY {yoy:+.1f}%)" if yoy is not None else ""
            lines.append(f"- TTM Revenue: {_fmt_money(row['ttm_revenue'], ccy)}{yoy_s}")
        margins = []
        if row.get("gross_margin_pct") is not None:
            margins.append(f"Gross {row['gross_margin_pct']:.1f}%")
        if row.get("operating_margin_pct") is not None:
            margins.append(f"Operating {row['operating_margin_pct']:.1f}%")
        if row.get("net_margin_pct") is not None:
            margins.append(f"Net {row['net_margin_pct']:.1f}%")
        if row.get("fcf_margin_pct") is not None:
            margins.append(f"FCF {row['fcf_margin_pct']:.1f}%")
        if margins:
            lines.append("- Margins (TTM): " + " | ".join(margins))
        val_bits = []
        if row.get("ttm_eps") is not None:
            eps_prefix = "$" if ccy == "USD" else ""
            val_bits.append(f"TTM Diluted EPS {eps_prefix}{row['ttm_eps']:.2f}")
        if row.get("pit_pe_ratio") is not None:
            val_bits.append(f"PIT P/E {row['pit_pe_ratio']:.1f}x")
        if val_bits:
            lines.append("- Earnings & Valuation: " + " | ".join(val_bits))
        bs_bits = []
        if row.get("free_cash_flow_ttm") is not None:
            bs_bits.append(f"TTM FCF {_fmt_money(row['free_cash_flow_ttm'], ccy)}")
        if row.get("cash_and_equivalents") is not None:
            bs_bits.append(f"Cash & Equiv {_fmt_money(row['cash_and_equivalents'], ccy)}")
        if row.get("total_debt") is not None:
            bs_bits.append(f"Total Debt {_fmt_money(row['total_debt'], ccy)}")
        if bs_bits:
            lines.append("- Cash Flow & Balance Sheet: " + " | ".join(bs_bits))
        lines.append("")
        wrote = True

    return "\n".join(lines).strip() if wrote else ""


def format_pit_filings_for_prompt(filings: list[dict[str, Any]] | None) -> str:
    """Format strictly PIT SEC filing metadata into a clean LLM prompt block."""
    if not filings:
        return ""
    lines = ["## RECENT SEC FILINGS (POINT-IN-TIME <= CUTOFF)", ""]
    wrote = False
    for f in filings:
        if not isinstance(f, dict) or "error" in f:
            continue
        tk = f.get("ticker", "?")
        form = f.get("form") or f.get("type") or "?"
        fdate = f.get("filing_date") or f.get("date") or "?"
        rdate = f.get("report_date") or ""
        days_ago = f.get("days_since_filing")
        desc = f.get("description") or ""
        items = f.get("item_descriptions") or f.get("items") or []
        age_s = f" ({days_ago}d prior)" if isinstance(days_ago, int) else ""
        rdate_s = f" | period end {rdate}" if rdate else ""
        items_s = f" | Items: {', '.join(items)}" if items else ""
        lines.append(f"- **{tk} {form}** filed {fdate}{age_s}{rdate_s}: {desc}{items_s}")
        wrote = True
    return "\n".join(lines).strip() if wrote else ""
