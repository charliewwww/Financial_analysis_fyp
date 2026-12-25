"""
Chief Strategist service — the desk's final-gate verdict, shared by the API
endpoint and the pipeline runner's auto-trigger.

The verdict weighs every analyst's signal card for a ticker into one decisive
BUY/SELL/HOLD call with a probability-weighted risk assessment, optionally
injects the self-refining "lessons" addendum, and persists the result to the
chief_verdicts table so the desk's own accuracy can be tracked.
"""

from __future__ import annotations

import asyncio
import json
import logging
import math
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy.ext.asyncio import AsyncConnection

_REPO_ROOT = str(Path(__file__).resolve().parents[3])
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)

import agents.llm_client as _llm_client
from agents.llm_client import LLMHealthCheckError, call_llm, check_llm_health
from app.core.builtin_agents import CHIEF_STRATEGIST_PROMPT
from app.db.repositories import agents as agent_repo
from app.db.repositories import chief_strategist_memory as memory_repo
from app.db.repositories import chief_verdicts as verdict_repo
from app.db.repositories import signals as signal_repo
from app.schemas.analysis import (
    ChiefVerdictAnalystView,
    ChiefVerdictResponse,
    SignalCardSchema,
)
from app.services.horizon import FRESH_CARD_DAYS, HORIZON_TRADING_DAYS, combine_horizon_stances
from app.services.prediction_resolver import _canonicalize_ticker, _is_valid_price

logger = logging.getLogger(__name__)

_ORIG_CALL_LLM = call_llm
_ORIG_CHECK_LLM_HEALTH = check_llm_health


async def _is_verdict_llm_ready() -> bool:
    """Fast cached LLM health preflight for House Verdict (~2–4ms when offline cache is warm).

    Skips the live health probe when ``chief_strategist.call_llm`` is monkeypatched
    in tests so existing mocked verdict tests continue invoking their mock untouched.
    """
    if call_llm is not _ORIG_CALL_LLM:
        return True
    health_fn = (
        check_llm_health
        if check_llm_health is not _ORIG_CHECK_LLM_HEALTH
        else _llm_client.check_llm_health
    )
    try:
        await asyncio.to_thread(health_fn, timeout=3)
        return True
    except LLMHealthCheckError as exc:
        first_line = str(exc).splitlines()[0] if str(exc) else type(exc).__name__
        logger.warning(
            "Chief Strategist LLM preflight offline — skipping live call for rule-based verdict: %s",
            first_line,
        )
        return False
    except Exception as exc:
        logger.warning(
            "Chief Strategist LLM preflight failed — skipping live call for rule-based verdict: %s",
            exc,
        )
        return False


def _house_horizons(cards, agent_names, hit_rates, horizon_rates=None) -> dict:
    """Deterministic per-horizon house call. It overwrites the model JSON."""
    horizon_rates = horizon_rates or {}
    analysts = []
    for card in cards or []:
        name = agent_names.get(card.agent_id, "Analyst") if card.agent_id is not None else "Analyst"
        per_horizon = horizon_rates.get(card.agent_id, {}) if card.agent_id is not None else {}
        overall = hit_rates.get(card.agent_id, {}) if card.agent_id is not None else {}
        analysts.append({
            "name": name,
            "horizons": getattr(card, "horizons", None) or {},
            "hit_rate": overall.get("hit_rate") if isinstance(overall, dict) else None,
            "hit_rates": {
                days: (info or {}).get("hit_rate")
                for days, info in (per_horizon or {}).items()
            },
        })
    return combine_horizon_stances(analysts)


# ── Small parsing helpers (kept local to avoid a route ↔ service cycle) ──

def _compact(value: Any, *, limit: int = 1200) -> str:
    if value is None:
        return ""
    text = " ".join(str(value).split())
    if len(text) <= limit:
        return text
    return f"{text[: limit - 3].rstrip()}..."


_META_LEADING_CHROME_RE = re.compile(r"^(?:#{1,6}\s+|>\s+|[-•–—]\s+|\*\s+)+")
_META_TICKER_PREFIX_RE = re.compile(
    r"^(?:\*{1,2}|__)?\s*(?:ticker|symbol)\s*(?:\*{1,2}|__)?\s*[:=]"
    r"(?:\s*(?:\*{1,2}|__)){0,2}\s*[A-Z0-9]{1,6}(?:\.[A-Z]{1,3})?(?:\.(?=\s|$))?"
    r"\s*(?:\*{1,2}|__)?\s*(?:[—–|;·:\-]+\s*|\s+|$)",
    re.IGNORECASE,
)
_META_VERDICT_PREFIX_RE = re.compile(
    r"^(?:\*{1,2}|__)?\s*(?:verdict|signal|action|rating|posture)\s*(?:\*{1,2}|__)?\s*[:=]"
    r"(?:\s*(?:\*{1,2}|__)){0,2}\s*(?:strong\s+)?"
    r"(?:bullish|bearish|neutral|buy|sell|hold|no_edge|no\s+edge|watch|avoid|outperform|underperform)"
    r"(?:\s*\([^)]{1,16}\))?(?:\.(?=\s|$))?\s*(?:\*{1,2}|__)?\s*(?:[—–|;·:\-]+\s*|\s+|$)",
    re.IGNORECASE,
)
_META_METRIC_PREFIX_RE = re.compile(
    r"^(?:\*{1,2}|__)?\s*(?:conviction|confidence)\s*(?:\*{1,2}|__)?\s*[:=]"
    r"(?:\s*(?:\*{1,2}|__)){0,2}\s*(?:\d+(?:\.\d+)?(?:\s*/\s*\d+|%)?|high|medium|low)"
    r"(?:\.(?=\s|$))?\s*(?:\*{1,2}|__)?\s*(?:[—–|;·:\-]+\s*|\s+|$)",
    re.IGNORECASE,
)
_META_FIELD_VALUE_SEP_RE = re.compile(
    r"^(?:\*{1,2}|__)?\s*(?:ticker|symbol|company|stock|signal|verdict|action|posture|conviction|"
    r"horizon|price|date|analyst|author|source|report|sector|role|rating|confidence|market|"
    r"exchange|currency)\s*(?:\*{1,2}|__)?\s*[:=](?:\s*(?:\*{1,2}|__)){0,2}\s*"
    r"[^—–|;·\n]{1,40}?(?:\*{1,2}|__)?\s*(?:[—–|;·]+|\s+-\s+|\s*:\s+)",
    re.IGNORECASE,
)
_META_SECTION_LABEL_RE = re.compile(
    r"^(?:\*{1,2}|__)?\s*(?:key\s+catalyst|catalyst|key\s+risk|risk|one[- ]line(?:\s+thesis)?|"
    r"thesis|summary|overview|headline|takeaway|conclusion|rationale)\s*(?:\*{1,2}|__)?\s*"
    r"[:=—–](?:\s*(?:\*{1,2}|__)){0,2}\s*",
    re.IGNORECASE,
)
_META_BARE_LABEL_RE = re.compile(
    r"^(?:\*{1,2}|__)?\s*(?:ticker|symbol|company|stock|signal|verdict|action|posture|conviction|"
    r"horizon|price|date|analyst|author|source|report|sector|role|rating|confidence|market|"
    r"exchange|currency|summary|thesis)\s*(?:\*{1,2}|__)?\s*[:=\-–—]?$",
    re.IGNORECASE,
)
_META_LEADING_SEP_RE = re.compile(r"^(?:[—–|;·:]+|\-\s+|\*{1,2}(?=\s|$)|__(?=\s|$))\s*")


def _sanitize_verdict_text(value: Any, *, limit: int = 400) -> str:
    """Strip leading raw metadata prefixes/stubs so House Verdicts never echo raw stubs."""
    text = _compact(value, limit=limit * 2)
    if not text:
        return ""
    text = _META_LEADING_CHROME_RE.sub("", text).strip()
    for _ in range(5):
        before = text
        for pattern in (
            _META_TICKER_PREFIX_RE,
            _META_VERDICT_PREFIX_RE,
            _META_METRIC_PREFIX_RE,
            _META_FIELD_VALUE_SEP_RE,
            _META_SECTION_LABEL_RE,
        ):
            updated = pattern.sub("", text, count=1).strip()
            if updated != text:
                text = _META_LEADING_SEP_RE.sub("", updated).strip()
                break
        if text == before or not text:
            break
    text = _META_LEADING_SEP_RE.sub("", text).strip()
    if not text or _META_BARE_LABEL_RE.match(text):
        return ""
    return _compact(text, limit=limit)


def _strip_json_fence(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


def _extract_json_object(raw: Any) -> dict:
    """Best-effort parse of a JSON object from a model response.

    Tolerant of the two failure modes we see in practice: a code fence or
    leading prose before the object, and trailing text after it. Returns an
    empty dict when nothing parseable is found (the caller then falls back to
    a rule-based verdict).
    """
    if not isinstance(raw, str) or not raw.strip():
        return {}
    text = _strip_json_fence(raw)
    if not text:
        return {}

    # Fast path: the whole response is already valid JSON.
    try:
        parsed = json.loads(text)
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        pass

    # Slow path: pull out the first balanced {...} block, ignoring any prose
    # the model emitted around it (brace-aware, string/escape-aware).
    start = text.find("{")
    if start == -1:
        return {}
    depth = 0
    in_str = False
    esc = False
    for i in range(start, len(text)):
        ch = text[i]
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
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                try:
                    parsed = json.loads(text[start : i + 1])
                    return parsed if isinstance(parsed, dict) else {}
                except json.JSONDecodeError:
                    return {}
    return {}


def _rule_based_verdict(
    symbol: str,
    analysts: list["ChiefVerdictAnalystView"],
    generated_at: str,
    weights: dict[Any, float] | None = None,
) -> "ChiefVerdictResponse":
    """Deterministic house call used when the strategist LLM can't be parsed.

    Weighs each analyst by conviction (a confident call counts for more than a
    tentative one) and phrases the result in plain desk language — no internal
    failure details leak to the user.
    """
    canonical_symbol = _canonicalize_ticker(symbol) or str(symbol or "").strip().upper()
    n = len(analysts)
    bull = sum(1 for v in analysts if v.signal == "BULLISH")
    bear = sum(1 for v in analysts if v.signal == "BEARISH")
    neutral = n - bull - bear
    def _weight(view: ChiefVerdictAnalystView) -> float:
        raw_mult = 1.0 if not weights else weights.get(view.agent_id, 1.0)
        mult = (
            float(raw_mult)
            if isinstance(raw_mult, (int, float))
            and not isinstance(raw_mult, bool)
            and math.isfinite(float(raw_mult))
            and float(raw_mult) > 0
            else 1.0
        )
        return _clamp_conviction(view.conviction) * mult

    bull_weight = sum(_weight(v) for v in analysts if v.signal == "BULLISH")
    bear_weight = sum(_weight(v) for v in analysts if v.signal == "BEARISH")

    if bull_weight == 0 and bear_weight == 0:
        action = "NO_EDGE"
    elif bull_weight > bear_weight:
        action = "BUY"
    elif bear_weight > bull_weight:
        action = "SELL"
    else:
        action = "HOLD"

    if bull and bear:
        agreement = "split"
    elif (bull == 0 or bear == 0) and n > 1:
        agreement = "aligned"
    else:
        agreement = "mixed"

    tally_parts: list[str] = []
    if bull:
        tally_parts.append(f"{bull} bullish")
    if bear:
        tally_parts.append(f"{bear} bearish")
    if neutral:
        tally_parts.append(f"{neutral} neutral")
    tally = ", ".join(tally_parts) if tally_parts else f"{n} analyst{'s' if n != 1 else ''}"

    if action == "NO_EDGE":
        deciding_reason = (
            f"The fresh bench has no directional call ({tally}), so the desk abstains."
        )
        conviction = 1
    elif action == "HOLD":
        deciding_reason = (
            f"The bench is evenly balanced ({tally}), so the desk holds for a clearer catalyst."
        )
        conviction = 2
    else:
        lean = "bullish" if action == "BUY" else "bearish"
        deciding_reason = f"The weight of the analyst bench leans {lean} ({tally})."
        margin = abs(bull_weight - bear_weight)
        conviction = _clamp_conviction(2 + round(margin / max(1, n)))

    cleaned_analysts = [
        v.model_copy(
            update={
                "conviction": _clamp_conviction(v.conviction),
                "one_line": _sanitize_verdict_text(v.one_line, limit=400),
            }
        )
        for v in analysts
    ]

    summary = (
        f"Across {n} analyst{'s' if n != 1 else ''} the bench reads {tally}. "
        f"The house call follows the weighted balance of their conviction."
    )

    return ChiefVerdictResponse(
        ticker=canonical_symbol,
        action=action,  # type: ignore[arg-type]
        conviction=_clamp_conviction(conviction),
        deciding_reason=_sanitize_verdict_text(deciding_reason, limit=400) or deciding_reason,
        summary=_sanitize_verdict_text(summary, limit=900) or summary,
        agreement=agreement,  # type: ignore[arg-type]
        dissent="",
        risk_assessment="",
        analysts=cleaned_analysts,
        generated_at=generated_at,
    )



def _normalize_action(value: Any) -> str:
    text = str(value or "").strip().upper()
    if text in {"BUY", "SELL", "HOLD", "NO_EDGE"}:
        return text
    if text in {"LONG", "ADD", "BULLISH"}:
        return "BUY"
    if text in {"SHORT", "TRIM", "AVOID", "BEARISH"}:
        return "SELL"
    if text in {"PASS", "ABSTAIN", "INSUFFICIENT", "NO EDGE"}:
        return "NO_EDGE"
    return "HOLD"


def _clamp_conviction(value: Any, default: int = 3) -> int:
    """Clamp a finite numeric conviction strictly into [1, 5], rejecting bool/NaN/Inf."""
    safe_default = (
        max(1, min(5, int(round(float(default)))))
        if isinstance(default, (int, float))
        and not isinstance(default, bool)
        and math.isfinite(float(default))
        else 3
    )
    if value is None or isinstance(value, bool):
        return safe_default
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return safe_default
    if not math.isfinite(number):
        return safe_default
    return max(1, min(5, int(round(number))))


def _clamp_confidence(value: Any, default: float = 0.5) -> float:
    """Clamp a finite numeric confidence/probability strictly into [0.0, 1.0], rejecting bool/NaN/Inf."""
    safe_default = (
        max(0.0, min(1.0, float(default)))
        if isinstance(default, (int, float))
        and not isinstance(default, bool)
        and math.isfinite(float(default))
        else 0.5
    )
    if value is None or isinstance(value, bool):
        return safe_default
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return safe_default
    if not math.isfinite(number):
        return safe_default
    clamped = max(0.0, min(1.0, number))
    return 0.0 if clamped == 0.0 else clamped


def _card_age_days(created_at: Any) -> float | None:
    if not created_at:
        return None
    if isinstance(created_at, str):
        try:
            created = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
        except ValueError:
            return None
    elif isinstance(created_at, datetime):
        created = created_at
    else:
        return None
    if created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    return (datetime.now(timezone.utc) - created).total_seconds() / 86400.0


def _optional_float(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    if not math.isfinite(number):
        return None
    return number


def _live_entry_price(symbol: str) -> tuple[float | None, datetime | None]:
    """Price at the moment the house call is issued."""
    canonical = _canonicalize_ticker(symbol)
    if not canonical:
        return None, None
    try:
        from data_sources.yahoo_finance import get_stock_snapshot

        snapshot = get_stock_snapshot(canonical)
    except Exception:
        return None, None
    if not isinstance(snapshot, dict) or snapshot.get("error"):
        return None, None
    price = snapshot.get("price")
    if _is_valid_price(price):
        return float(price), datetime.now(timezone.utc)
    return None, None


def _price_for_ticker(card: SignalCardSchema, symbol: str) -> float | None:
    """Best-effort current price snapshot from a signal card."""
    canonical = _canonicalize_ticker(symbol)
    for entry in card.price_snapshot or []:
        if not isinstance(entry, dict):
            continue
        entry_ticker = _canonicalize_ticker(entry.get("ticker"))
        if entry_ticker not in {"", canonical}:
            continue
        price = entry.get("price")
        if _is_valid_price(price):
            return float(price)
    return None


async def generate_verdict(
    db: AsyncConnection,
    ticker: str,
    user_email: str | None,
    *,
    run_id: str | None = None,
    persist: bool = True,
    use_lessons: bool = True,
) -> ChiefVerdictResponse | None:
    """
    Build (and optionally persist) the Chief Strategist's house verdict.

    Returns ``None`` when there are no analyst cards to weigh.
    """
    symbol = _canonicalize_ticker(ticker)
    if not symbol:
        return None
    cards, _ = await signal_repo.list_signal_cards(
        db, ticker=symbol, user_email=user_email, page=1, page_size=50
    )
    if not cards:
        return None

    # Keep the most recent card per agent, then drop anything older than the horizon.
    latest_by_agent: dict[Any, SignalCardSchema] = {}
    for card in cards:
        key = card.agent_id if card.agent_id is not None else f"_legacy_{card.id}"
        if key not in latest_by_agent:
            latest_by_agent[key] = card
    fresh_cards = []
    for card in latest_by_agent.values():
        age = _card_age_days(card.created_at)
        if age is None or age <= FRESH_CARD_DAYS:
            fresh_cards.append(card)

    try:
        agent_rows = await agent_repo.list_agents(db)
        agent_names = {row.id: row.name for row in agent_rows}
    except Exception:  # pragma: no cover - name lookup is best-effort
        agent_names = {}

    try:
        from app.db.repositories import predictions as pred_repo

        hit_rates = await pred_repo.hit_rates_by_agent(db, user_email)
        horizon_rates = await pred_repo.hit_rates_by_agent_horizon(db, user_email)
    except Exception:  # pragma: no cover - track record is best-effort
        hit_rates = {}
        horizon_rates = {}

    generated_at = datetime.now(timezone.utc).isoformat()
    if not fresh_cards:
        verdict = ChiefVerdictResponse(
            ticker=symbol,
            action="NO_EDGE",
            conviction=1,
            deciding_reason=(
                f"No analyst card for {symbol} is newer than {FRESH_CARD_DAYS} days, "
                "so the desk abstains instead of mixing stale views."
            ),
            summary="There is no fresh evidence inside the 5-trading-day horizon.",
            agreement="mixed",
            analysts=[],
            generated_at=generated_at,
            horizon_days=HORIZON_TRADING_DAYS,
        )
        verdict.horizons = _house_horizons([], {}, {})
        if persist:
            await _persist_verdict(db, verdict, user_email, run_id, symbol, [])
        return verdict

    analysts: list[ChiefVerdictAnalystView] = []
    weights: dict[Any, float] = {}
    lines: list[str] = [
        f"Ticker: {symbol}",
        "Horizon: the next 5 trading days.",
        f"Fresh analysts: {len(fresh_cards)}",
        "Use NO_EDGE when the evidence is too thin to call. Use HOLD when the bench is balanced and you expect the price to stay in a range.",
        "",
    ]
    for card in fresh_cards:
        name = (
            agent_names.get(card.agent_id, "Analyst")
            if card.agent_id is not None
            else "Analyst"
        )
        clean_one_line = _sanitize_verdict_text(card.one_line, limit=400)
        if not clean_one_line and card.key_catalyst:
            clean_one_line = _sanitize_verdict_text(card.key_catalyst, limit=400)
        card_conviction = _clamp_conviction(card.conviction)
        view = ChiefVerdictAnalystView(
            agent_id=card.agent_id,
            agent_name=name,
            signal=card.signal,
            conviction=card_conviction,
            one_line=clean_one_line,
        )
        analysts.append(view)
        validation = (card.validation_score or "").upper()
        mult = 0.5 if ("WARN" in validation or "FAIL" in validation) else 1.0
        record = hit_rates.get(card.agent_id) if card.agent_id is not None else None
        record_note = "no scored track record yet"
        if record and int(record["n"]) >= 5 and record["hit_rate"] is not None:
            mult *= 0.5 + float(record["hit_rate"])
            record_note = f"hit rate {float(record['hit_rate']):.0%} over {int(record['n'])} scored calls"
        weights[card.agent_id] = mult
        age = _card_age_days(card.created_at)
        age_text = "unknown age" if age is None else f"{age:.0f}d old"
        evidence = _clamp_confidence(card.confidence, default=0.0)
        lines.append(
            f"- {name}: {card.signal} (conviction {card_conviction}/5, "
            f"evidence quality {evidence:.0%}, validation {card.validation_score or 'n/a'}, "
            f"{age_text}, weight {mult:.2f}, {record_note}). "
            f"Thesis: {view.one_line or 'n/a'}."
        )
        if card.key_catalyst:
            lines.append(f"    Catalyst: {_compact(card.key_catalyst, limit=300)}")
        if card.key_risk:
            lines.append(f"    Risk: {_compact(card.key_risk, limit=300)}")
        if card.data_sufficiency:
            lines.append(f"    Data sufficiency: {card.data_sufficiency}")
    prompt = "\n".join(lines)

    # Self-refining calibration notes prepended to the base prompt.
    system_prompt = CHIEF_STRATEGIST_PROMPT
    if use_lessons:
        try:
            lessons = await memory_repo.get_lessons(db, user_email)
        except Exception:  # pragma: no cover - lessons are best-effort
            lessons = ""
        if lessons.strip():
            system_prompt = (
                f"{CHIEF_STRATEGIST_PROMPT}\n\n"
                "CALIBRATION NOTES FROM YOUR OWN TRACK RECORD "
                "(apply these lessons learned from past hits and misses):\n"
                f"{_compact(lessons, limit=1500)}"
            )

    generated_at = datetime.now(timezone.utc).isoformat()

    data: dict[str, Any] = {}
    if await _is_verdict_llm_ready():
        try:
            raw = await asyncio.to_thread(
                call_llm,
                prompt,
                system_prompt,
                temperature=0.2,
                max_tokens=2000,
                langfuse_name="chief_strategist_verdict",
                langfuse_metadata={"ticker": symbol, "analysts": len(analysts)},
            )
            data = _extract_json_object(raw)
            if not data:
                logger.warning(
                    "Chief Strategist verdict for %s: model response was not valid JSON "
                    "(%d chars) — using rule-based verdict.",
                    symbol,
                    len(raw or ""),
                )
        except Exception as exc:  # pragma: no cover - deterministic fallback below
            logger.warning("Chief Strategist verdict fallback for %s: %s", symbol, exc)
            data = {}
    else:
        logger.info(
            "Chief Strategist verdict for %s: LLM offline — using deterministic rule-based verdict.",
            symbol,
        )

    if data:
        agreement = str(data.get("agreement", "mixed")).strip().lower()
        if agreement not in {"aligned", "mixed", "split"}:
            agreement = "mixed"
        raw_prob = (
            data.get("probability_up")
            if data.get("probability_up") is not None
            else data.get("confidence")
        )
        probability_up = (
            _clamp_confidence(raw_prob) if raw_prob is not None else None
        )
        raw_target = _optional_float(data.get("target_price"))
        raw_stop = _optional_float(data.get("stop_price"))
        verdict = ChiefVerdictResponse(
            ticker=symbol,
            action=_normalize_action(data.get("action")),  # type: ignore[arg-type]
            conviction=_clamp_conviction(data.get("conviction")),
            deciding_reason=_sanitize_verdict_text(data.get("deciding_reason"), limit=400),
            summary=_sanitize_verdict_text(data.get("summary"), limit=900),
            agreement=agreement,  # type: ignore[arg-type]
            dissent=_sanitize_verdict_text(data.get("dissent"), limit=400),
            risk_assessment=_sanitize_verdict_text(data.get("risk_assessment"), limit=700),
            analysts=analysts,
            generated_at=generated_at,
            probability_up=probability_up,
            expected_move_pct=_optional_float(data.get("expected_move_pct")),
            horizon_days=HORIZON_TRADING_DAYS,
            target_price=raw_target if _is_valid_price(raw_target) else None,
            stop_price=raw_stop if _is_valid_price(raw_stop) else None,
        )
    else:
        # Rule-based fallback so the desk never hard-fails — phrased for users,
        # with no mention of the underlying model/parse issue.
        verdict = _rule_based_verdict(symbol, analysts, generated_at, weights)
        verdict.horizon_days = HORIZON_TRADING_DAYS

    verdict.horizons = _house_horizons(fresh_cards, agent_names, hit_rates, horizon_rates)

    if persist:
        await _persist_verdict(db, verdict, user_email, run_id, symbol, fresh_cards)

    return verdict


async def _persist_verdict(
    db: AsyncConnection,
    verdict: ChiefVerdictResponse,
    user_email: str | None,
    run_id: str | None,
    symbol: str,
    cards: list[SignalCardSchema],
) -> None:
    """Store the house call with a live entry price when Yahoo answers."""
    canonical_symbol = _canonicalize_ticker(symbol) or str(symbol or "").strip().upper()
    price, priced_at = await asyncio.to_thread(_live_entry_price, canonical_symbol)
    if not _is_valid_price(price):
        price = None
        priced_at = None
        for card in cards:
            candidate = _price_for_ticker(card, canonical_symbol)
            if _is_valid_price(candidate):
                price = float(candidate)
                parsed = _card_age_days(card.created_at)
                priced_at = datetime.now(timezone.utc) if parsed is None else None
                if card.created_at:
                    try:
                        priced_at = datetime.fromisoformat(str(card.created_at).replace("Z", "+00:00"))
                    except ValueError:
                        priced_at = None
                break
    safe_price = float(price) if _is_valid_price(price) else None
    if safe_price is None:
        priced_at = None
    safe_probability_up = (
        _clamp_confidence(verdict.probability_up)
        if verdict.probability_up is not None
        else None
    )
    safe_target = (
        float(verdict.target_price) if _is_valid_price(verdict.target_price) else None
    )
    safe_stop = (
        float(verdict.stop_price) if _is_valid_price(verdict.stop_price) else None
    )
    try:
        await verdict_repo.create(
            db,
            {
                "ticker": canonical_symbol,
                "run_id": run_id,
                "user_email": user_email,
                "action": verdict.action,
                "conviction": _clamp_conviction(verdict.conviction),
                "deciding_reason": verdict.deciding_reason,
                "summary": verdict.summary,
                "agreement": verdict.agreement,
                "dissent": verdict.dissent,
                "risk_assessment": verdict.risk_assessment,
                "analyst_count": len(verdict.analysts),
                "analyst_snapshot": [
                    {
                        "agent_name": v.agent_name,
                        "signal": v.signal,
                        "conviction": _clamp_conviction(v.conviction),
                    }
                    for v in verdict.analysts
                ],
                "price_at_verdict": safe_price,
                "price_at_verdict_at": priced_at,
                "horizon_days": verdict.horizon_days or HORIZON_TRADING_DAYS,
                "horizons": verdict.horizons or {},
                "probability_up": safe_probability_up,
                "expected_move_pct": _optional_float(verdict.expected_move_pct),
                "target_price": safe_target,
                "stop_price": safe_stop,
                "resolution_status": "pending",
            },
        )
    except Exception:  # pragma: no cover - persistence is best-effort
        logger.exception("Failed to persist chief verdict for %s", canonical_symbol)
