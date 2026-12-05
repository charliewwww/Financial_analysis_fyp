"""Extra context the analysts were missing: earnings, estimate revisions, and positioning.

Price history, relative strength, volatility and the historical up-week rate are
computed in technical_analysis from the same daily bars. This module adds the
items that do not live in the price series. Every lookup is best-effort: a
missing Yahoo field never fails the fetch.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any

logger = logging.getLogger(__name__)


def _frame_records(frame: Any, limit: int = 8) -> list[dict]:
    if frame is None or getattr(frame, "empty", True):
        return []
    try:
        tail = frame.tail(limit)
        rows = []
        for idx, row in tail.iterrows():
            item = {"date": str(getattr(idx, "date", lambda: idx)() if hasattr(idx, "date") else idx)[:10]}
            for col, value in row.items():
                if value is None or (isinstance(value, float) and value != value):
                    continue
                item[str(col)] = value if isinstance(value, (int, float, str)) else str(value)
            rows.append(item)
        return rows
    except Exception:
        return []


def context_for_ticker(ticker: str) -> dict[str, Any]:
    """Earnings calendar, surprises and recent rating changes for one symbol."""
    symbol = str(ticker or "").strip().upper()
    out: dict[str, Any] = {"ticker": symbol}
    if not symbol:
        return out
    try:
        import yfinance as yf

        instrument = yf.Ticker(symbol)
    except Exception as exc:
        logger.info("Market context skipped for %s: %s", symbol, exc)
        out["error"] = str(exc)
        return out

    try:
        dates = instrument.earnings_dates
        rows = _frame_records(dates, limit=6)
        if rows:
            out["earnings_dates"] = rows
            upcoming = []
            today = datetime.now(timezone.utc).date()
            for row in rows:
                raw = str(row.get("date") or "")[:10]
                try:
                    day = datetime.fromisoformat(raw).date()
                except ValueError:
                    continue
                if day >= today:
                    upcoming.append(raw)
            if upcoming:
                out["next_earnings"] = sorted(upcoming)[0]
    except Exception as exc:
        logger.info("Earnings dates unavailable for %s: %s", symbol, exc)

    try:
        changes = instrument.upgrades_downgrades
        rows = _frame_records(changes, limit=12)
        cutoff = (datetime.now(timezone.utc) - timedelta(days=30)).date().isoformat()
        recent = [row for row in rows if str(row.get("date") or "") >= cutoff]
        if recent:
            out["rating_changes_30d"] = recent[:8]
    except Exception as exc:
        logger.info("Rating changes unavailable for %s: %s", symbol, exc)

    try:
        trend = instrument.eps_trend
        rows = _frame_records(trend, limit=8)
        if rows:
            out["eps_trend"] = rows
    except Exception as exc:
        logger.info("EPS trend unavailable for %s: %s", symbol, exc)

    try:
        info = getattr(instrument, "fast_info", None)
        short = None
        if info is not None:
            short = getattr(info, "short_percent_of_float", None) or (
                info.get("shortPercentOfFloat") if hasattr(info, "get") else None
            )
        if isinstance(short, (int, float)) and short == short:
            out["short_percent_of_float"] = round(float(short) * (100 if short <= 1 else 1), 2)
    except Exception:
        pass
    return out


def context_for_tickers(tickers: list[str]) -> list[dict[str, Any]]:
    rows = []
    for ticker in tickers:
        try:
            rows.append(context_for_ticker(ticker))
        except Exception as exc:
            logger.info("Market context failed for %s: %s", ticker, exc)
            rows.append({"ticker": ticker, "error": str(exc)})
    return rows


def format_market_context(rows: list[dict] | None) -> str:
    """Prompt block. Empty string when nothing useful was fetched."""
    if not rows:
        return ""
    lines = [
        "## EARNINGS, ESTIMATES AND POSITIONING",
        "Horizon for the call is the next 5 trading days. Use a near earnings date,",
        "a recent rating change, or an estimate revision when it is in this block.",
        "If a field is absent, do not invent it.",
        "",
    ]
    wrote = False
    for row in rows:
        if not isinstance(row, dict) or row.get("error") and len(row) <= 2:
            continue
        bits = [f"### {row.get('ticker', '?')}"]
        if row.get("next_earnings"):
            bits.append(f"- Next earnings date: {row['next_earnings']}")
        surprises = []
        for item in row.get("earnings_dates") or []:
            surprise = item.get("Surprise(%)") or item.get("Surprise")
            reported = item.get("Reported EPS")
            if surprise is None and reported is None:
                continue
            surprises.append(
                f"{item.get('date', '?')}: reported {reported if reported is not None else 'n/a'}"
                + (f", surprise {surprise}" if surprise is not None else "")
            )
        if surprises:
            bits.append("- Recent earnings: " + "; ".join(surprises[:3]))
        changes = row.get("rating_changes_30d") or []
        if changes:
            rendered = []
            for item in changes[:4]:
                firm = item.get("Firm") or item.get("firm") or "firm"
                to_grade = item.get("ToGrade") or item.get("toGrade") or ""
                action = item.get("Action") or item.get("action") or "change"
                rendered.append(f"{item.get('date', '?')} {firm} {action} {to_grade}".strip())
            bits.append("- Rating changes, last 30 days: " + "; ".join(rendered))
        if row.get("eps_trend"):
            bits.append(f"- EPS revision table rows: {len(row['eps_trend'])} (see figures only if quoted below)")
            for item in row["eps_trend"][:3]:
                bits.append("  - " + ", ".join(f"{k}={v}" for k, v in item.items()))
        if row.get("short_percent_of_float") is not None:
            bits.append(f"- Short interest: {row['short_percent_of_float']}% of float")
        if len(bits) > 1:
            lines.extend(bits)
            lines.append("")
            wrote = True
    if not wrote:
        return ""
    return "\n".join(lines).strip()
