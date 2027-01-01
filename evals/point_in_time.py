"""
Point-in-time data assembly for the model backtest.

Given a cutoff date, returns the data that WOULD have been available on/before
that date — with zero lookahead:

  * prices / technicals : Yahoo Finance history truncated to <= cutoff
  * news                : the dated vector-store articles published <= cutoff
                          (RSS feeds are live-only and cannot be time-travelled,
                          so the ChromaDB news archive is the only honest source
                          of historical headlines)
  * macro (opt-in)      : cross-asset Yahoo Finance PIT OHLCV (<= cutoff) via
                          ``data_sources.pit_macro``
  * fundamentals (opt-in): SEC EDGAR XBRL facts strictly ``filed <= cutoff``
                          (or lagged HKEX statements >= 60d) via
                          ``data_sources.pit_fundamentals``
  * filings (opt-in)    : SEC EDGAR submissions strictly ``filingDate <= cutoff``
                          via ``data_sources.pit_fundamentals``

This module is ONLY used when PipelineState.as_of_date is set. Live runs never
touch it, so it carries zero risk to the production path.
"""

from __future__ import annotations

import logging
import math
import re
from datetime import date, datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

from data_sources.shared_fetch import pit_mode
from data_sources.technical_analysis import compute_technicals
from data_sources.yahoo_finance import get_stock_snapshot

logger = logging.getLogger(__name__)

_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_ISO_DATETIME_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$"
)


def _parse_cutoff_dt(as_of_date: str) -> tuple[date, datetime | None]:
    """Strictly parse an ISO ``YYYY-MM-DD`` date or ISO-8601 UTC timestamp.

    Returns ``(cutoff_date, cutoff_utc_dt_or_None)``. Raises ``ValueError``
    on blank, non-string, or malformed inputs.
    """
    if not isinstance(as_of_date, str):
        raise ValueError(f"Invalid as_of_date {as_of_date!r}: expected ISO YYYY-MM-DD")
    text = as_of_date.strip()
    if not text:
        raise ValueError("as_of_date must be a non-empty ISO date (YYYY-MM-DD)")
    if _ISO_DATE_RE.match(text):
        return date.fromisoformat(text), None
    if _ISO_DATETIME_RE.match(text):
        iso_text = text[:-1] + "+00:00" if text.endswith("Z") else text
        dt = datetime.fromisoformat(iso_text)
        if dt.tzinfo is None:
            dt_utc = dt.replace(tzinfo=timezone.utc)
        else:
            dt_utc = dt.astimezone(timezone.utc)
        return dt_utc.date(), dt_utc
    raise ValueError(
        f"Invalid as_of_date {as_of_date!r}: expected strict ISO YYYY-MM-DD or ISO-8601 timestamp"
    )


def _parse_cutoff_date(as_of_date: str) -> date:
    """Strictly parse ``as_of_date`` into a ``date`` or raise ``ValueError``."""
    cutoff, _ = _parse_cutoff_dt(as_of_date)
    return cutoff


def _parse_pub_dt(raw: object) -> tuple[date | None, datetime | None]:
    """Parse an article's ``published`` metadata into ``(pub_date, pub_utc_dt)``.

    Returns ``(None, None)`` when unparseable so callers fail closed and never
    let undated/malformed records leak past the cutoff.
    """
    if isinstance(raw, datetime):
        dt_utc = (
            raw.replace(tzinfo=timezone.utc)
            if raw.tzinfo is None
            else raw.astimezone(timezone.utc)
        )
        return dt_utc.date(), dt_utc
    if isinstance(raw, date):
        return raw, None
    if not isinstance(raw, str):
        return None, None
    text = raw.strip()
    if not text or text.lower() == "unknown":
        return None, None
    if _ISO_DATE_RE.match(text):
        try:
            return date.fromisoformat(text), None
        except ValueError:
            return None, None
    if _ISO_DATETIME_RE.match(text):
        try:
            iso_text = text[:-1] + "+00:00" if text.endswith("Z") else text
            dt = datetime.fromisoformat(iso_text)
            dt_utc = (
                dt.replace(tzinfo=timezone.utc)
                if dt.tzinfo is None
                else dt.astimezone(timezone.utc)
            )
            return dt_utc.date(), dt_utc
        except ValueError:
            return None, None
    # Fallback: RFC-2822 timestamps commonly emitted by RSS feeds
    try:
        dt = parsedate_to_datetime(text)
        if dt is not None:
            dt_utc = (
                dt.replace(tzinfo=timezone.utc)
                if dt.tzinfo is None
                else dt.astimezone(timezone.utc)
            )
            return dt_utc.date(), dt_utc
    except Exception:
        pass
    # Fallback: ISO date prefix followed by non-standard suffix (only if exact date prefix)
    if len(text) >= 10 and _ISO_DATE_RE.match(text[:10]):
        try:
            return date.fromisoformat(text[:10]), None
        except ValueError:
            return None, None
    return None, None


def _to_date(value: str) -> date | None:
    pub_date, _ = _parse_pub_dt(value)
    return pub_date


def news_as_of(
    sector_dict: dict,
    as_of_date: str,
    lookback_days: int = 14,
    max_articles: int = 15,
) -> list[dict]:
    """Retrieve dated vector-store articles published within
    [cutoff - lookback_days, cutoff], ranked by semantic relevance to the
    sector/ticker query then recency. Returns article dicts shaped like the
    live RSS fetch so fetch_node can build Article objects unchanged."""
    try:
        cutoff, cutoff_dt = _parse_cutoff_dt(as_of_date)
    except ValueError:
        return []

    try:
        from vectordb import chroma_store as cs
    except Exception as e:  # pragma: no cover
        logger.warning("chroma unavailable for as-of news: %s", e)
        return []

    col = cs._get_collection(cs.COL_NEWS)
    if col is None:
        return []

    tickers = sector_dict.get("tickers", []) or []
    keywords = sector_dict.get("keywords", []) or []
    query = " ".join([sector_dict.get("name", "")] + list(tickers) + list(keywords)).strip()
    query = query[:300] or "market news"

    low = cutoff - timedelta(days=lookback_days)

    # Guard against archive-growth starvation: scale n_results up to min(500, col_count),
    # and if archive exceeds 500 try numeric epoch metadata filtering with clean fallback.
    col_count: int | None = None
    count_fn = getattr(col, "count", None)
    if callable(count_fn):
        try:
            raw_count = count_fn()
            if isinstance(raw_count, int) and not isinstance(raw_count, bool):
                col_count = raw_count
        except Exception:
            col_count = None

    if col_count is not None:
        if col_count <= 0:
            return []
        n_results = min(500, col_count)
    else:
        n_results = 500

    res = None
    if col_count is not None and col_count > 500:
        low_epoch = int(datetime(low.year, low.month, low.day, tzinfo=timezone.utc).timestamp())
        cutoff_epoch = int(
            (
                cutoff_dt
                if cutoff_dt is not None
                else datetime(cutoff.year, cutoff.month, cutoff.day, 23, 59, 59, tzinfo=timezone.utc)
            ).timestamp()
        )
        try:
            candidate = col.query(
                query_texts=[query],
                n_results=n_results,
                where={
                    "$and": [
                        {"published_ts": {"$gte": low_epoch}},
                        {"published_ts": {"$lte": cutoff_epoch}},
                    ]
                },
            )
            if (candidate.get("documents") or [[]])[0]:
                res = candidate
        except Exception:
            res = None

    if res is None:
        try:
            res = col.query(query_texts=[query], n_results=n_results)
        except Exception as e:
            logger.warning("as-of news query failed: %s", e)
            return []

    docs = (res.get("documents") or [[]])[0]
    metas = (res.get("metadatas") or [[]])[0]

    picked: list[tuple[datetime, dict]] = []
    for doc, meta in zip(docs, metas):
        meta = meta or {}
        pub_date, pub_dt = _parse_pub_dt(meta.get("published"))
        if pub_date is None or not (low <= pub_date <= cutoff):
            continue
        # If cutoff carries an explicit intraday timestamp, reject same-day articles
        # published after it AND fail-closed on date-only same-day records whose
        # intraday publish time is unknown (could be post-close / post-cutoff).
        if cutoff_dt is not None:
            if pub_dt is None and pub_date == cutoff:
                continue
            if pub_dt is not None and pub_dt > cutoff_dt:
                continue

        text = doc or ""
        first_line = text.split("\n", 1)[0].strip()
        title = (first_line or (meta.get("source", "") + " headline"))[:160]
        sort_dt = (
            pub_dt
            if pub_dt is not None
            else datetime(pub_date.year, pub_date.month, pub_date.day, tzinfo=timezone.utc)
        )
        pub_str = pub_dt.isoformat() if pub_dt is not None else pub_date.isoformat()
        picked.append((
            sort_dt,
            {
                "title": title,
                "source": meta.get("source", "") or "Archive",
                "link": meta.get("link", "") or "",
                "published": pub_str,
                "summary": text[:800],
                "relevance": "point-in-time",
                "source_url": "",
                "aggregator": "",
            },
        ))

    picked.sort(key=lambda pair: pair[0], reverse=True)
    return [article for _, article in picked[:max_articles]]


def _price_row_currency(price_row: dict) -> str:
    """Resolve the trading currency of a price snapshot row (HKD for .HK tickers)."""
    tk = str(price_row.get("ticker") or "").strip().upper()
    if tk.endswith(".HK"):
        return "HKD"
    return str(price_row.get("currency") or "USD").strip().upper() or "USD"


def _merge_pit_fundamentals_into_prices(
    prices: list[dict],
    fundamentals: list[dict],
) -> None:
    """Backfill verified PIT fundamental ratios onto matching price rows in-place.

    Monetary amounts (``revenue_ttm``, ``eps_ttm``) are backfilled ONLY when the
    fundamental reporting currency explicitly matches the price trading currency
    (preventing CNY/USD HKEX reporting figures from mixing onto HKD price rows).
    Dimensionless margins and ``pit_pe_ratio`` are always safe to backfill.
    """
    by_ticker: dict[str, dict] = {}
    for row in fundamentals:
        if not isinstance(row, dict) or row.get("availability") != "ok":
            continue
        tk = str(row.get("ticker") or "").strip().upper()
        if tk:
            by_ticker[tk] = row

    for p in prices:
        if not isinstance(p, dict) or p.get("error"):
            continue
        tk = str(p.get("ticker") or "").strip().upper()
        fund = by_ticker.get(tk)
        if not fund:
            continue
        price_ccy = _price_row_currency(p)
        fund_ccy = str(fund.get("currency") or "").strip().upper()
        same_currency = bool(fund_ccy and fund_ccy == price_ccy)

        if fund.get("pit_pe_ratio") is not None:
            p["pe_ratio"] = fund["pit_pe_ratio"]
        if same_currency:
            if fund.get("ttm_revenue") is not None:
                p["revenue_ttm"] = fund["ttm_revenue"]
            if fund.get("ttm_eps") is not None:
                p["eps_ttm"] = fund["ttm_eps"]
        if fund.get("gross_margin_pct") is not None:
            p["gross_margin"] = round(float(fund["gross_margin_pct"]) / 100.0, 4)
        if fund.get("operating_margin_pct") is not None:
            p["operating_margin"] = round(float(fund["operating_margin_pct"]) / 100.0, 4)
        if fund.get("net_margin_pct") is not None:
            p["profit_margin"] = round(float(fund["net_margin_pct"]) / 100.0, 4)
        p["fundamentals_source"] = fund.get("source")
        p["fundamentals_filing_date"] = fund.get("latest_filing_date")


def fetch_point_in_time(
    tickers: list[str],
    sector_dict: dict,
    as_of_date: str,
    *,
    include_macro: bool = False,
    include_fundamentals: bool = False,
    include_filings: bool = False,
    include_filing_excerpts: bool = False,
) -> dict:
    """Assemble the `results` dict fetch_node expects, frozen strictly to <= cutoff.

    Defaults (``include_macro=False, include_fundamentals=False, include_filings=False,
    include_filing_excerpts=False``) preserve the exact 6-key backward-compatible contract.
    Opt-in flags attach strictly zero-lookahead PIT cross-asset macro, SEC XBRL / lagged
    HKEX fundamentals, SEC filing metadata, and SEC filing text excerpts.
    """
    cutoff = _parse_cutoff_date(as_of_date)  # Raises ValueError on blank/malformed cutoff
    macro_data: dict = {}
    filings: list[dict] = []
    fundamentals: list[dict] = []
    filing_excerpts: list[dict] = []

    with pit_mode(as_of_date):
        prices = [get_stock_snapshot(t, as_of_date=as_of_date) for t in tickers]
        technicals = [compute_technicals(t, as_of_date=as_of_date) for t in tickers]
        articles = news_as_of(sector_dict, as_of_date)

        if include_macro:
            from data_sources.pit_macro import get_pit_macro

            macro_data = get_pit_macro(
                as_of_date,
                tickers=list(tickers),
                sector=sector_dict,
            )
            max_bar_str = str((macro_data.get("_meta") or {}).get("max_bar_date") or "").strip()
            if max_bar_str:
                if not _ISO_DATE_RE.match(max_bar_str) or date.fromisoformat(max_bar_str) > cutoff:
                    raise RuntimeError(
                        f"PIT lookahead violation in fetch_point_in_time macro: {max_bar_str} > {cutoff}"
                    )

        if include_fundamentals:
            from data_sources.pit_fundamentals import (
                get_pit_fundamentals,
                get_post_cutoff_price_split_factor,
            )

            spot_map: dict[str, float] = {}
            for p in prices:
                if isinstance(p, dict) and not p.get("error"):
                    px = p.get("price")
                    tk = str(p.get("ticker") or "").strip().upper()
                    if tk and isinstance(px, (int, float)) and math.isfinite(px) and px > 0:
                        spot_map[tk] = float(px)

            fundamentals = []
            for t in tickers:
                tk_upper = str(t).strip().upper()
                spot = spot_map.get(tk_upper)
                # Yahoo history() returns split-adjusted historical prices (divided by
                # all splits strictly after `as_of_date`). Pass that explicit factor so
                # US SEC XBRL `ttm_eps` & `pit_pe_ratio` align onto Yahoo's share basis
                # while keeping standalone `get_pit_fundamentals` strictly PIT.
                # Skip `.HK` tickers whose yfinance statements are already split-adjusted.
                price_split_factor = (
                    get_post_cutoff_price_split_factor(tk_upper, as_of_date)
                    if (spot is not None and not tk_upper.endswith(".HK"))
                    else 1.0
                )
                row = get_pit_fundamentals(
                    t,
                    as_of_date,
                    spot_price=spot,
                    price_split_factor=price_split_factor,
                )
                for d_key in ("latest_filing_date", "latest_period_end"):
                    d_str = str(row.get(d_key) or "").strip()
                    if d_str:
                        if not _ISO_DATE_RE.match(d_str) or date.fromisoformat(d_str) > cutoff:
                            raise RuntimeError(
                                f"PIT lookahead violation in fetch_point_in_time fundamentals "
                                f"({t} {d_key}={d_str} > {cutoff})"
                            )
                fundamentals.append(row)
            _merge_pit_fundamentals_into_prices(prices, fundamentals)

        if include_filings:
            from data_sources.pit_fundamentals import get_pit_filings

            all_filings: list[dict] = []
            for t in tickers:
                rows = get_pit_filings(t, as_of_date)
                for row in rows:
                    fd_str = str(row.get("filing_date") or row.get("date") or "").strip()
                    if not fd_str or not _ISO_DATE_RE.match(fd_str):
                        raise RuntimeError(
                            f"PIT undated/malformed filing violation in fetch_point_in_time: {fd_str!r}"
                        )
                    if date.fromisoformat(fd_str) > cutoff:
                        raise RuntimeError(
                            f"PIT lookahead violation in fetch_point_in_time filings: {fd_str} > {cutoff}"
                        )
                    all_filings.append(row)
            all_filings.sort(
                key=lambda r: str(r.get("filing_date") or r.get("date") or ""),
                reverse=True,
            )
            filings = all_filings

        if include_filing_excerpts:
            from data_sources.pit_fundamentals import fetch_pit_sec_filing_excerpts

            all_excerpts: list[dict] = []
            for t in tickers:
                try:
                    ex_rows = fetch_pit_sec_filing_excerpts(t, as_of_date)
                except RuntimeError:
                    raise
                except Exception as exc:
                    logger.warning(
                        "PIT SEC filing excerpts failed for %s @ %s: %s",
                        t,
                        as_of_date,
                        exc,
                    )
                    ex_rows = []
                for row in ex_rows or []:
                    if not isinstance(row, dict):
                        continue
                    fd_str = str(row.get("filing_date") or "").strip()
                    if not fd_str or not _ISO_DATE_RE.match(fd_str):
                        raise RuntimeError(
                            f"PIT undated/malformed filing excerpt violation in fetch_point_in_time: {fd_str!r}"
                        )
                    if date.fromisoformat(fd_str) > cutoff:
                        raise RuntimeError(
                            f"PIT lookahead violation in fetch_point_in_time filing_excerpts: {fd_str} > {cutoff}"
                        )
                    all_excerpts.append(row)
            filing_excerpts = all_excerpts

    logger.info(
        "Point-in-time @ %s: %d priced, %d technicals, %d archived articles, "
        "macro=%d, fundamentals=%d, filings=%d, filing_excerpts=%d",
        as_of_date,
        len([p for p in prices if not p.get("error")]),
        len([t for t in technicals if not t.get("error")]),
        len(articles),
        int((macro_data.get("_meta") or {}).get("indicators_fetched", 0)) if isinstance(macro_data, dict) else 0,
        len([f for f in fundamentals if isinstance(f, dict) and f.get("availability") == "ok"]),
        len(filings),
        len(filing_excerpts),
    )

    payload: dict = {
        "news": articles,
        "prices": prices,
        "technicals": technicals,
        "filings": filings,
        "macro": macro_data,
        "context": [],   # live earnings/revisions not reconstructable as-of
    }
    if include_fundamentals:
        payload["fundamentals"] = fundamentals
    if include_filing_excerpts:
        payload["filing_excerpts"] = filing_excerpts
    return payload


def get_pit_snapshot(
    ticker: str,
    as_of_date: str,
    *,
    sector_dict: dict | None = None,
    include_macro: bool = False,
    include_fundamentals: bool = False,
    include_filings: bool = False,
    include_filing_excerpts: bool = False,
) -> dict:
    """Build a single-ticker point-in-time snapshot strictly <= ``as_of_date``.

    Propagates all PIT flags through ``fetch_point_in_time`` and guarantees
    ``snapshot["filing_excerpts"]`` is always present as a list (``[]`` when
    ``include_filing_excerpts=False``, for non-US/HKEX tickers, or on error).
    """
    tk = str(ticker or "").strip().upper()
    sector = (
        sector_dict
        if isinstance(sector_dict, dict)
        else {
            "name": tk,
            "description": tk,
            "tickers": [tk] if tk else [],
            "keywords": [tk] if tk else [],
        }
    )
    snapshot = fetch_point_in_time(
        [tk] if tk else [],
        sector,
        as_of_date,
        include_macro=include_macro,
        include_fundamentals=include_fundamentals,
        include_filings=include_filings,
        include_filing_excerpts=include_filing_excerpts,
    )
    snapshot.setdefault("filing_excerpts", [])
    return snapshot


def _extract_bench_price_map(bhist, bench_col: str) -> dict[date, float]:
    """Extract {date: positive_finite_price} from a Yahoo Finance DataFrame."""
    import pandas as pd

    if bhist is None or bhist.empty:
        return {}
    if isinstance(bhist.columns, pd.MultiIndex):
        bhist = bhist.copy()
        bhist.columns = bhist.columns.get_level_values(0)
    if bench_col not in bhist.columns:
        return {}
    b_by_date: dict[date, float] = {}
    for d, px in zip(bhist.index.date, bhist[bench_col].tolist()):
        try:
            val = float(px)
        except (TypeError, ValueError):
            continue
        if math.isfinite(val) and val > 0:
            b_by_date[d] = val
    return b_by_date


def _compute_single_horizon_outcome(
    *,
    ticker: str,
    as_of_date: str,
    mode: str,
    horizon: int,
    at,
    after_strict,
    bench_candidates: list[str],
    bench_maps: dict[str, dict[date, float]],
    daily_std: float | None,
    neutral_band_pct: float | None,
) -> dict | None:
    """Compute exact realized forward outcome for one trading-day horizon from pre-fetched frames."""
    if horizon < 1:
        return None

    if mode == "next_open":
        if "Open" not in after_strict.columns or len(after_strict) < horizon + 1:
            return None
        entry_date = after_strict.index[0].date()
        settled_date = after_strict.index[horizon].date()
        p0 = float(after_strict["Open"].iloc[0])
        p1 = float(after_strict["Open"].iloc[horizon])
    else:
        if len(after_strict) < horizon:
            return None
        entry_date = at.index[-1].date()
        settled_date = after_strict.index[horizon - 1].date()
        p0 = float(at["Close"].iloc[-1])
        p1 = float(after_strict["Close"].iloc[horizon - 1])

    if not (math.isfinite(p0) and math.isfinite(p1) and p0 > 0 and p1 > 0):
        return None

    ticker_upper = str(ticker).upper()
    bench_ticker: str | None = bench_candidates[-1] if bench_candidates else None
    bench_return_pct: float | None = None
    for cand in bench_candidates:
        if not cand:
            continue
        if cand.upper() == ticker_upper:
            bench_ticker = cand
            bench_return_pct = None
            break
        b_by_date = bench_maps.get(cand) or {}
        b0 = b_by_date.get(entry_date)
        b1 = b_by_date.get(settled_date)
        if (
            b0 is not None
            and b1 is not None
            and math.isfinite(b0)
            and math.isfinite(b1)
            and b0 > 0
            and b1 > 0
        ):
            bench_ticker = cand
            bench_return_pct = (b1 - b0) / b0 * 100.0
            break

    realized_vol_h: float | None = None
    if daily_std is not None and math.isfinite(daily_std) and daily_std > 0:
        realized_vol_h = round(daily_std * math.sqrt(max(1, horizon)) * 100.0, 2)

    if neutral_band_pct is None:
        cap = 3.0 * math.sqrt(max(1, horizon) / 5.0)
        base = 2.0 if not realized_vol_h else max(0.5, 0.5 * realized_vol_h)
        band = round(min(base, cap), 2)
    else:
        band = float(neutral_band_pct)

    change = (p1 - p0) / p0 * 100.0
    if not math.isfinite(change):
        return None
    excess_return = (
        None
        if bench_return_pct is None or not math.isfinite(bench_return_pct)
        else change - bench_return_pct
    )

    if change > band:
        direction = "BULLISH"
    elif change < -band:
        direction = "BEARISH"
    else:
        direction = "NEUTRAL"

    return {
        "ticker": ticker,
        "as_of": as_of_date,
        "entry_date": entry_date.isoformat(),
        "settled_on": settled_date.isoformat(),
        "execution_mode": mode,
        "price_at": round(p0, 4),
        "price_after": round(p1, 4),
        "change_pct": round(change, 4),
        "benchmark_ticker": bench_ticker,
        "benchmark_return_pct": (
            None if bench_return_pct is None else round(bench_return_pct, 4)
        ),
        "excess_return_pct": (
            None if excess_return is None else round(excess_return, 4)
        ),
        "actual_direction": direction,
        "horizon_days": horizon,
        "realized_vol_5d": realized_vol_h,
        "neutral_band_pct": band,
    }


def forward_return_multi_horizon(
    ticker: str,
    as_of_date: str,
    horizons: tuple[int, ...] = (5, 20),
    execution: str = "next_open",
    *,
    neutral_band_pct: float | None = None,
    benchmark: str | None = None,
) -> dict[int, dict | None]:
    """Realized forward outcomes across multiple trading-day horizons in a single Yahoo fetch.

    Returns ``{horizon_days: outcome_dict_or_None}`` for every horizon in ``horizons``.
    If a shorter horizon (e.g. 5d) has completed while a longer horizon (e.g. 20d)
    is still unfinished, returns the exact completed outcome for 5d and ``None`` for 20d.
    """
    import pandas as pd
    import yfinance as yf

    mode = str(execution or "next_open").strip().lower()
    if mode not in {"next_open", "close"}:
        raise ValueError(
            f"Unsupported execution mode {execution!r}: expected 'next_open' or 'close'"
        )

    horizon_list = [int(h) for h in horizons]
    out: dict[int, dict | None] = {h: None for h in horizon_list}
    positive_horizons = [h for h in horizon_list if h >= 1]
    if not positive_horizons:
        return out

    try:
        cutoff = _parse_cutoff_date(as_of_date)
    except ValueError as e:
        logger.warning(
            "forward_return_multi_horizon: invalid as_of_date %r for %s: %s",
            as_of_date,
            ticker,
            e,
        )
        return out

    max_h = max(positive_horizons)
    try:
        start = cutoff - timedelta(days=45)
        end = cutoff + timedelta(days=max_h * 3 + 20)
        hist = yf.Ticker(ticker).history(
            start=start.isoformat(),
            end=end.isoformat(),
            auto_adjust=True,
        )
        if hist is None or hist.empty:
            return out
        if isinstance(hist.columns, pd.MultiIndex):
            hist.columns = hist.columns.get_level_values(0)
        if "Close" not in hist.columns:
            return out

        at = hist[hist.index.date <= cutoff]
        if at.empty:
            return out
        after_strict = hist[hist.index.date > cutoff]
        if after_strict.empty:
            return out

        bench_col = "Open" if mode == "next_open" else "Close"
        ticker_upper = str(ticker).upper()
        if benchmark is not None:
            bench_candidates = [benchmark]
        elif ticker_upper.endswith(".HK"):
            bench_candidates = ["2800.HK", "^HSI"]
        else:
            bench_candidates = ["SPY"]

        # Fetch each benchmark at most once across all horizons.
        # Stop fetching fallback benchmarks once a primary candidate covers all
        # entry/settlement dates needed by available horizons.
        bench_maps: dict[str, dict[date, float]] = {}
        needed_pairs: list[tuple[date, date]] = []
        for h in positive_horizons:
            if mode == "next_open":
                if "Open" in after_strict.columns and len(after_strict) >= h + 1:
                    needed_pairs.append((after_strict.index[0].date(), after_strict.index[h].date()))
            else:
                if len(after_strict) >= h:
                    needed_pairs.append((at.index[-1].date(), after_strict.index[h - 1].date()))

        for cand in bench_candidates:
            if not cand or cand.upper() == ticker_upper:
                continue
            try:
                bhist = yf.Ticker(cand).history(
                    start=start.isoformat(),
                    end=end.isoformat(),
                    auto_adjust=True,
                )
            except Exception:
                bhist = None
            bmap = _extract_bench_price_map(bhist, bench_col)
            bench_maps[cand] = bmap
            if needed_pairs and all((e in bmap and s in bmap) for e, s in needed_pairs):
                break

        # Trailing 20-day daily return std strictly <= cutoff (zero lookahead)
        daily_std: float | None = None
        closes = at["Close"].dropna()
        if len(closes) >= 6:
            daily_rets = closes.pct_change().dropna().tail(20)
            if len(daily_rets) >= 5:
                std_val = float(daily_rets.std())
                if math.isfinite(std_val) and std_val > 0:
                    daily_std = std_val

        for h in positive_horizons:
            out[h] = _compute_single_horizon_outcome(
                ticker=ticker,
                as_of_date=as_of_date,
                mode=mode,
                horizon=h,
                at=at,
                after_strict=after_strict,
                bench_candidates=bench_candidates,
                bench_maps=bench_maps,
                daily_std=daily_std,
                neutral_band_pct=neutral_band_pct,
            )
        return out
    except Exception as e:
        logger.warning(
            "forward_return_multi_horizon failed for %s @ %s: %s",
            ticker,
            as_of_date,
            e,
        )
        return out


def forward_return(
    ticker: str,
    as_of_date: str,
    days: int = 7,
    neutral_band_pct: float | None = None,
    trading_days: int = 5,
    *,
    execution: str = "next_open",
    benchmark: str | None = None,
) -> dict | None:
    """Realized forward outcome over an exact trading-session horizon.

    * ``execution="next_open"`` (default): enters at the ``Open`` of the first
      trading session strictly after ``as_of_date`` (eliminating ``T_close``
      lookahead) and exits at the ``Open`` ``trading_days`` sessions later
      (e.g. Monday Open -> next Monday Open for ``trading_days=5``).
    * ``execution="close"``: enters at the last ``Close`` on or before
      ``as_of_date`` and exits at the ``Close`` ``trading_days`` sessions later.

    Returns ``None`` whenever the horizon is unfinished (insufficient post-cutoff
    trading sessions) rather than silently grading a shorter window. Uses
    ``auto_adjust=True`` total-return prices for both the stock and its matched
    benchmark (``SPY`` for US; ``2800.HK`` with ``^HSI`` fallback for ``.HK``).
    """
    import pandas as pd
    import yfinance as yf

    mode = str(execution or "next_open").strip().lower()
    if mode not in {"next_open", "close"}:
        raise ValueError(
            f"Unsupported execution mode {execution!r}: expected 'next_open' or 'close'"
        )
    if trading_days < 1:
        return None

    try:
        cutoff = _parse_cutoff_date(as_of_date)
    except ValueError as e:
        logger.warning("forward_return: invalid as_of_date %r for %s: %s", as_of_date, ticker, e)
        return None

    try:
        start = cutoff - timedelta(days=45)
        end = cutoff + timedelta(days=max(days, trading_days * 3) + 14)
        hist = yf.Ticker(ticker).history(
            start=start.isoformat(),
            end=end.isoformat(),
            auto_adjust=True,
        )
        if hist is None or hist.empty:
            return None
        if isinstance(hist.columns, pd.MultiIndex):
            hist.columns = hist.columns.get_level_values(0)
        if "Close" not in hist.columns:
            return None

        at = hist[hist.index.date <= cutoff]
        if at.empty:
            return None

        after_strict = hist[hist.index.date > cutoff]
        if mode == "next_open":
            if "Open" not in after_strict.columns or len(after_strict) < trading_days + 1:
                return None
            entry_date = after_strict.index[0].date()
            settled_date = after_strict.index[trading_days].date()
            p0 = float(after_strict["Open"].iloc[0])
            p1 = float(after_strict["Open"].iloc[trading_days])
            bench_col = "Open"
        else:
            if len(after_strict) < trading_days:
                return None
            entry_date = at.index[-1].date()
            settled_date = after_strict.index[trading_days - 1].date()
            p0 = float(at["Close"].iloc[-1])
            p1 = float(after_strict["Close"].iloc[trading_days - 1])
            bench_col = "Close"

        if not (math.isfinite(p0) and math.isfinite(p1) and p0 > 0 and p1 > 0):
            return None

        horizon_used = trading_days

        # Matched total-return benchmark on the exact entry & settlement dates
        ticker_upper = str(ticker).upper()
        if benchmark is not None:
            bench_candidates = [benchmark]
        elif ticker_upper.endswith(".HK"):
            bench_candidates = ["2800.HK", "^HSI"]
        else:
            bench_candidates = ["SPY"]

        bench_ticker: str | None = bench_candidates[-1] if bench_candidates else None
        bench_return_pct: float | None = None
        for cand in bench_candidates:
            if not cand:
                continue
            if cand.upper() == ticker_upper:
                bench_ticker = cand
                bench_return_pct = None
                break
            try:
                bhist = yf.Ticker(cand).history(
                    start=start.isoformat(),
                    end=end.isoformat(),
                    auto_adjust=True,
                )
            except Exception:
                bhist = None
            if bhist is None or bhist.empty:
                continue
            if isinstance(bhist.columns, pd.MultiIndex):
                bhist.columns = bhist.columns.get_level_values(0)
            if bench_col not in bhist.columns:
                continue
            b_by_date: dict[date, float] = {}
            for d, px in zip(bhist.index.date, bhist[bench_col].tolist()):
                try:
                    val = float(px)
                except (TypeError, ValueError):
                    continue
                if math.isfinite(val) and val > 0:
                    b_by_date[d] = val
            b0 = b_by_date.get(entry_date)
            b1 = b_by_date.get(settled_date)
            if (
                b0 is not None
                and b1 is not None
                and math.isfinite(b0)
                and math.isfinite(b1)
                and b0 > 0
                and b1 > 0
            ):
                bench_ticker = cand
                bench_return_pct = (b1 - b0) / b0 * 100.0
                break

        # Trailing 20-day realized volatility (strictly <= cutoff, zero lookahead)
        realized_vol_5d: float | None = None
        closes = at["Close"].dropna()
        if len(closes) >= 6:
            daily_rets = closes.pct_change().dropna().tail(20)
            if len(daily_rets) >= 5:
                daily_std = float(daily_rets.std())
                if math.isfinite(daily_std) and daily_std > 0:
                    realized_vol_5d = round(
                        daily_std * math.sqrt(max(1, horizon_used)) * 100.0, 2
                    )

        if neutral_band_pct is None:
            cap = 3.0 * math.sqrt(max(1, horizon_used) / 5.0)
            base = 2.0 if not realized_vol_5d else max(0.5, 0.5 * realized_vol_5d)
            band = round(min(base, cap), 2)
        else:
            band = float(neutral_band_pct)

        change = (p1 - p0) / p0 * 100.0
        if not math.isfinite(change):
            return None
        excess_return = (
            None
            if bench_return_pct is None or not math.isfinite(bench_return_pct)
            else change - bench_return_pct
        )

        if change > band:
            direction = "BULLISH"
        elif change < -band:
            direction = "BEARISH"
        else:
            direction = "NEUTRAL"

        return {
            "ticker": ticker,
            "as_of": as_of_date,
            "entry_date": entry_date.isoformat(),
            "settled_on": settled_date.isoformat(),
            "execution_mode": mode,
            "price_at": round(p0, 4),
            "price_after": round(p1, 4),
            "change_pct": round(change, 4),
            "benchmark_ticker": bench_ticker,
            "benchmark_return_pct": (
                None if bench_return_pct is None else round(bench_return_pct, 4)
            ),
            "excess_return_pct": (
                None if excess_return is None else round(excess_return, 4)
            ),
            "actual_direction": direction,
            "horizon_days": horizon_used,
            "realized_vol_5d": realized_vol_5d,
            "neutral_band_pct": band,
        }
    except Exception as e:
        logger.warning("forward_return failed for %s @ %s: %s", ticker, as_of_date, e)
        return None
