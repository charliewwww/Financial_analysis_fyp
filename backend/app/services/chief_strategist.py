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
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Sequence

from pydantic import Field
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
from app.services.horizon import (
    FRESH_CARD_DAYS,
    HORIZON_TRADING_DAYS,
    combine_horizon_stances,
    market_of,
    round_trip_cost_bps,
)
from app.services.prediction_resolver import _canonicalize_ticker, _is_valid_price
from app.services.probability_calibration import (
    MAX_TEMPERATURE,
    MIN_TEMPERATURE,
    calibrate_probability,
)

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


CALIBRATED_HORIZON_DAYS: dict[str, int] = {
    "short": 5,
    "medium": 20,
    "long": 252,
}
CALIBRATED_HORIZON_WINDOWS: dict[str, str] = {
    "short": "5 trading days",
    "medium": "20 trading days",
    "long": "6-12 months",
}

_BULL_SIGNALS = frozenset({"BULLISH", "BUY", "LONG"})
_BEAR_SIGNALS = frozenset({"BEARISH", "SELL", "SHORT", "AVOID"})
_NEUTRAL_SIGNALS = frozenset({"NEUTRAL", "HOLD"})
_ABSTAIN_SIGNALS = frozenset({"NO_EDGE", "ABSTAIN", "INSUFFICIENT", "NO EDGE", "NO-EDGE", ""})


@dataclass(frozen=True)
class QuorumPolicy:
    """Principled abstention & quorum gating policy for deterministic House verdicts.

    Requires multi-specialist directional agreement (net of opposing directional
    votes), sufficient weighted conviction, and absence of a deadlocked split
    before issuing an active BUY/SELL call.
    """

    min_active_quorum: int = 2
    min_avg_conviction: float = 3.0
    max_opposing_ratio: float = 0.65
    min_directional_margin: float | None = None

    def effective_max_opposing_ratio(self) -> float:
        """Upper bound on opp_weight / win_weight; opposing >= bound blocks."""
        ratio = (
            float(self.max_opposing_ratio)
            if isinstance(self.max_opposing_ratio, (int, float))
            and not isinstance(self.max_opposing_ratio, bool)
            and math.isfinite(float(self.max_opposing_ratio))
            else 0.65
        )
        ratio = max(0.0, min(1.0, ratio))
        if (
            self.min_directional_margin is not None
            and isinstance(self.min_directional_margin, (int, float))
            and not isinstance(self.min_directional_margin, bool)
            and math.isfinite(float(self.min_directional_margin))
        ):
            margin = max(0.0, min(1.0, float(self.min_directional_margin)))
            ratio = min(ratio, 1.0 - margin)
        return ratio


DEFAULT_QUORUM_POLICY = QuorumPolicy()


def _safe_positive_mult(raw_mult: Any, default: float = 1.0) -> float:
    if (
        isinstance(raw_mult, (int, float))
        and not isinstance(raw_mult, bool)
        and math.isfinite(float(raw_mult))
        and float(raw_mult) > 0
    ):
        return float(raw_mult)
    return default


def _classify_signal(signal: Any) -> str:
    text = str(signal or "").strip().upper()
    if text in _BULL_SIGNALS:
        return "BULLISH"
    if text in _BEAR_SIGNALS:
        return "BEARISH"
    if text in _NEUTRAL_SIGNALS:
        return "NEUTRAL"
    return "NO_EDGE"


def _evaluate_quorum_votes(
    bull_items: list[tuple[int, float]],
    bear_items: list[tuple[int, float]],
    *,
    neutral_count: int,
    abstain_count: int,
    policy: QuorumPolicy,
) -> dict[str, Any]:
    """Evaluate directional votes under a QuorumPolicy (single source of truth)."""
    bull_count = len(bull_items)
    bear_count = len(bear_items)
    bull_weight = sum(c * m for c, m in bull_items)
    bear_weight = sum(c * m for c, m in bear_items)
    bull_mult_sum = sum(m for _, m in bull_items)
    bear_mult_sum = sum(m for _, m in bear_items)

    min_quorum = (
        max(1, int(policy.min_active_quorum))
        if isinstance(policy.min_active_quorum, int)
        and not isinstance(policy.min_active_quorum, bool)
        else 2
    )
    min_avg_conv = (
        max(1.0, min(5.0, float(policy.min_avg_conviction)))
        if isinstance(policy.min_avg_conviction, (int, float))
        and not isinstance(policy.min_avg_conviction, bool)
        and math.isfinite(float(policy.min_avg_conviction))
        else 3.0
    )
    max_opp_ratio = policy.effective_max_opposing_ratio()

    neutral_consensus = (
        neutral_count >= min_quorum
        and neutral_count > abstain_count
        and neutral_count > (bull_count + bear_count)
    )
    fallback_action = "HOLD" if neutral_consensus else "NO_EDGE"
    fallback_conviction = 2 if fallback_action == "HOLD" else 1

    base = {
        "bull_count": bull_count,
        "bear_count": bear_count,
        "neutral_count": neutral_count,
        "abstain_count": abstain_count,
        "bull_weight": round(bull_weight, 6),
        "bear_weight": round(bear_weight, 6),
        "min_active_quorum": min_quorum,
        "min_avg_conviction": min_avg_conv,
        "max_opposing_ratio": round(max_opp_ratio, 6),
    }

    if bull_weight == 0.0 and bear_weight == 0.0:
        return {
            **base,
            "action": fallback_action,
            "conviction": fallback_conviction,
            "quorum_met": False,
            "gate_reason": "neutral_consensus" if fallback_action == "HOLD" else "no_directional_votes",
            "net_directional": 0,
            "winning_count": 0,
            "opposing_count": 0,
            "winning_avg_conviction": None,
            "effective_avg_conviction": None,
            "opposing_ratio": None,
        }

    if abs(bull_weight - bear_weight) <= 1e-12:
        return {
            **base,
            "action": fallback_action,
            "conviction": fallback_conviction,
            "quorum_met": False,
            "gate_reason": "neutral_consensus" if fallback_action == "HOLD" else "deadlocked_tie",
            "net_directional": abs(bull_count - bear_count),
            "winning_count": max(bull_count, bear_count),
            "opposing_count": min(bull_count, bear_count),
            "winning_avg_conviction": None,
            "effective_avg_conviction": None,
            "opposing_ratio": 1.0,
        }

    if bull_weight > bear_weight:
        candidate = "BUY"
        win_count, opp_count = bull_count, bear_count
        win_weight, opp_weight = bull_weight, bear_weight
        win_mult_sum = bull_mult_sum
    else:
        candidate = "SELL"
        win_count, opp_count = bear_count, bull_count
        win_weight, opp_weight = bear_weight, bull_weight
        win_mult_sum = bear_mult_sum

    net_directional = win_count - opp_count
    weighted_avg_conv = win_weight / win_mult_sum if win_mult_sum > 0 else 0.0
    effective_avg_conv = win_weight / win_count if win_count > 0 else 0.0
    # Bound by both reliability-weighted mean and per-analyst effective conviction so
    # 0.5x validation penalties cannot hide weak evidence and >1.0x multipliers cannot
    # inflate a low-conviction 2/5 call above the threshold.
    gating_conv = min(weighted_avg_conv, effective_avg_conv)
    opposing_ratio = (opp_weight / win_weight) if win_weight > 0 else 1.0

    details = {
        **base,
        "net_directional": net_directional,
        "winning_count": win_count,
        "opposing_count": opp_count,
        "winning_avg_conviction": round(weighted_avg_conv, 4),
        "effective_avg_conviction": round(effective_avg_conv, 4),
        "opposing_ratio": round(opposing_ratio, 4),
    }

    if win_count < min_quorum or net_directional < min_quorum:
        return {
            **details,
            "action": fallback_action,
            "conviction": fallback_conviction,
            "quorum_met": False,
            "gate_reason": "neutral_consensus" if fallback_action == "HOLD" else "insufficient_quorum",
        }

    if opposing_ratio >= max_opp_ratio - 1e-9:
        return {
            **details,
            "action": fallback_action,
            "conviction": fallback_conviction,
            "quorum_met": False,
            "gate_reason": "neutral_consensus" if fallback_action == "HOLD" else "deadlocked_split",
        }

    if gating_conv + 1e-9 < min_avg_conv:
        return {
            **details,
            "action": fallback_action,
            "conviction": fallback_conviction,
            "quorum_met": False,
            "gate_reason": "neutral_consensus" if fallback_action == "HOLD" else "low_conviction",
        }

    calibrated_conv = _clamp_conviction(gating_conv * (1.0 - 0.35 * opposing_ratio))
    return {
        **details,
        "action": candidate,
        "conviction": calibrated_conv,
        "quorum_met": True,
        "gate_reason": "quorum_met",
    }


def calibrated_horizon_verdict(
    analysts: list[dict[str, Any]],
    horizon_key: str = "medium",
    *,
    policy: QuorumPolicy | None = None,
    weights: dict[Any, float] | None = None,
) -> dict[str, Any]:
    """Quorum-gated deterministic House verdict for a single horizon window.

    Applies the same principled abstention/quorum policy as the 5-day House call
    to ``short`` (5 trading days), ``medium`` (20 trading days), or ``long``
    (6-12 months), returning stance, action, conviction, aggregated probability
    / expected move (when provided by specialists), and quorum diagnostics.
    """
    active_policy = policy or DEFAULT_QUORUM_POLICY
    key = str(horizon_key or "medium").strip().lower()
    if key not in CALIBRATED_HORIZON_DAYS:
        key = "medium"
    horizon_days = CALIBRATED_HORIZON_DAYS[key]
    window_label = CALIBRATED_HORIZON_WINDOWS[key]

    bull_items: list[tuple[int, float]] = []
    bear_items: list[tuple[int, float]] = []
    neutral_count = 0
    abstain_count = 0
    contributors: list[tuple[float, str, str, str, str]] = []
    prob_weighted: list[tuple[float, float]] = []
    exp_weighted: list[tuple[float, float]] = []

    for analyst in analysts or []:
        if not isinstance(analyst, dict):
            continue
        name = str(analyst.get("name") or analyst.get("agent_name") or "").strip() or "Analyst"
        agent_id = analyst.get("agent_id")
        raw_mult: Any = 1.0
        if weights:
            if agent_id is not None and agent_id in weights:
                raw_mult = weights[agent_id]
            elif name in weights:
                raw_mult = weights[name]
        elif analyst.get("weight") is not None:
            raw_mult = analyst.get("weight")
        mult = _safe_positive_mult(raw_mult, default=1.0)

        rates = analyst.get("hit_rates") or {}
        raw_rate = rates.get(horizon_days)
        if raw_rate is None:
            raw_rate = rates.get(str(horizon_days))
        rate_n: Any = None
        if isinstance(raw_rate, dict):
            rate_n = raw_rate.get("n")
            hit_rate = raw_rate.get("hit_rate")
        else:
            hit_rate = raw_rate
        if hit_rate is None:
            raw_overall = analyst.get("hit_rate")
            if isinstance(raw_overall, dict):
                rate_n = raw_overall.get("n")
                hit_rate = raw_overall.get("hit_rate")
            else:
                hit_rate = raw_overall
                rate_n = analyst.get("hit_rate_n")
        enough_samples = True
        if rate_n is not None:
            try:
                enough_samples = (
                    not isinstance(rate_n, bool) and int(rate_n) >= 5
                )
            except (TypeError, ValueError):
                enough_samples = False
        if (
            enough_samples
            and isinstance(hit_rate, (int, float))
            and not isinstance(hit_rate, bool)
            and math.isfinite(float(hit_rate))
        ):
            mult *= max(0.1, 0.5 + float(hit_rate))

        horizons = analyst.get("horizons") or {}
        block = horizons.get(key) if isinstance(horizons, dict) else None
        if not isinstance(block, dict):
            abstain_count += 1
            continue

        raw_stance = str(block.get("stance") or block.get("signal") or "").strip().upper()
        cls = _classify_signal(raw_stance)
        conv = _clamp_conviction(block.get("conviction"), default=1)

        if cls == "BULLISH":
            bull_items.append((conv, mult))
            norm_stance = "BUY"
        elif cls == "BEARISH":
            bear_items.append((conv, mult))
            norm_stance = "AVOID"
        elif cls == "NEUTRAL":
            neutral_count += 1
            norm_stance = "HOLD"
        else:
            abstain_count += 1
            continue

        why = _sanitize_verdict_text(block.get("why"), limit=300)
        inv = _sanitize_verdict_text(block.get("invalidated_if"), limit=240)
        contributors.append((conv * mult, norm_stance, name, why, inv))

        # Keep medium/long quantitative forecasts strictly isolated from 5-day fields.
        raw_prob = block.get("probability_up")
        if raw_prob is None and key == "short":
            raw_prob = analyst.get("probability_up")
        parsed_prob = _optional_float(raw_prob)
        if parsed_prob is not None:
            if 1.0 < parsed_prob <= 100.0:
                parsed_prob = parsed_prob / 100.0
            if 0.0 <= parsed_prob <= 1.0:
                prob_weighted.append((parsed_prob, mult))

        raw_exp = block.get("expected_move_pct")
        if raw_exp is None and key == "short":
            raw_exp = analyst.get("expected_move_pct")
        parsed_exp = _optional_float(raw_exp)
        if parsed_exp is not None:
            exp_weighted.append((parsed_exp, mult))

    q = _evaluate_quorum_votes(
        bull_items,
        bear_items,
        neutral_count=neutral_count,
        abstain_count=abstain_count,
        policy=active_policy,
    )
    action = q["action"]
    stance = "AVOID" if action == "SELL" else action

    agg_prob: float | None = None
    agg_exp: float | None = None
    if stance != "NO_EDGE":
        if prob_weighted:
            wsum = sum(w for _, w in prob_weighted)
            if wsum > 0:
                agg_prob = round(_clamp_confidence(sum(v * w for v, w in prob_weighted) / wsum), 4)
        if exp_weighted:
            wsum = sum(w for _, w in exp_weighted)
            if wsum > 0:
                agg_exp = round(sum(v * w for v, w in exp_weighted) / wsum, 4)

    aligned = [c for c in contributors if c[1] == stance] or contributors
    aligned.sort(key=lambda row: row[0], reverse=True)
    why_parts = [f"{name}: {reason}" for _w, _s, name, reason, _inv in aligned if reason][:2]
    inv_parts = [inv for _w, _s, _n, _r, inv in aligned if inv][:1]

    if stance == "NO_EDGE":
        why_text = (
            f"Calibrated quorum not met for the {window_label} horizon "
            f"({q['gate_reason'].replace('_', ' ')}); desk abstains."
        )
        inv_text = ""
    elif stance == "HOLD":
        why_text = (
            " ".join(why_parts)
            if why_parts
            else f"Neutral consensus dominates the {window_label} horizon."
        )
        inv_text = inv_parts[0] if inv_parts else "A verified breakout or fundamental catalyst shifts the range."
    else:
        why_text = (
            " ".join(why_parts)
            if why_parts
            else f"Quorum-backed directional consensus for the {window_label} horizon."
        )
        inv_text = inv_parts[0] if inv_parts else "The structural drivers cited by the agreeing specialists stop holding."

    return {
        "stance": stance,
        "action": action,
        "conviction": q["conviction"],
        "horizon_days": horizon_days,
        "window": window_label,
        "probability_up": agg_prob,
        "expected_move_pct": agg_exp,
        "why": why_text,
        "invalidated_if": inv_text,
        "quorum_met": q["quorum_met"],
        "quorum_detail": {
            "bullish": q["bull_count"],
            "bearish": q["bear_count"],
            "neutral": q["neutral_count"],
            "abstained": q["abstain_count"],
            "net_directional": q["net_directional"],
            "winning_avg_conviction": q["winning_avg_conviction"],
            "effective_avg_conviction": q["effective_avg_conviction"],
            "opposing_ratio": q["opposing_ratio"],
            "gate_reason": q["gate_reason"],
        },
    }


def calibrated_house_horizons(
    analysts: list[dict[str, Any]],
    *,
    policy: QuorumPolicy | None = None,
    weights: dict[Any, float] | None = None,
) -> dict[str, dict[str, Any]]:
    """Compute calibrated quorum-gated House verdicts for short (5d), medium (20d), and long."""
    active_policy = policy or DEFAULT_QUORUM_POLICY
    return {
        key: calibrated_horizon_verdict(
            analysts,
            horizon_key=key,
            policy=active_policy,
            weights=weights,
        )
        for key in ("short", "medium", "long")
    }


def _qualified_hit_rate(info: Any) -> float | None:
    """Extract hit_rate from a track-record dict, enforcing n >= 5 when n is present."""
    if not isinstance(info, dict):
        return None
    raw_n = info.get("n")
    if raw_n is not None:
        if isinstance(raw_n, bool):
            return None
        try:
            if int(raw_n) < 5:
                return None
        except (TypeError, ValueError):
            return None
    rate = info.get("hit_rate")
    if isinstance(rate, (int, float)) and not isinstance(rate, bool) and math.isfinite(float(rate)):
        return float(rate)
    return None


def _house_horizons(
    cards,
    agent_names,
    hit_rates,
    horizon_rates=None,
    *,
    strict_quorum: bool = False,
    quorum_policy: QuorumPolicy | None = None,
    weights: dict[Any, float] | None = None,
) -> dict:
    """Deterministic per-horizon house call. It overwrites the model JSON.

    Note: ``weights`` should carry validation-only multipliers (e.g. 0.5/1.0)
    because ``calibrated_horizon_verdict`` applies the horizon-specific
    ``hit_rates`` (or overall ``hit_rate`` fallback) exactly once.
    """
    horizon_rates = horizon_rates or {}
    analysts = []
    for card in cards or []:
        name = agent_names.get(card.agent_id, "Analyst") if card.agent_id is not None else "Analyst"
        per_horizon = horizon_rates.get(card.agent_id, {}) if card.agent_id is not None else {}
        overall = hit_rates.get(card.agent_id, {}) if card.agent_id is not None else {}
        analysts.append({
            "agent_id": card.agent_id,
            "name": name,
            "horizons": getattr(card, "horizons", None) or {},
            "hit_rate": _qualified_hit_rate(overall),
            "hit_rates": {
                days: _qualified_hit_rate(info)
                for days, info in (per_horizon or {}).items()
            },
        })
    if strict_quorum:
        return calibrated_house_horizons(
            analysts,
            policy=quorum_policy or DEFAULT_QUORUM_POLICY,
            weights=weights,
        )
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
    *,
    strict_quorum: bool = False,
    quorum_policy: QuorumPolicy | None = None,
    total_bench_size: int | None = None,
) -> "ChiefVerdictResponse":
    """Deterministic house call used when the strategist LLM can't be parsed.

    Weighs each analyst by conviction (a confident call counts for more than a
    tentative one) and phrases the result in plain desk language — no internal
    failure details leak to the user.

    When ``strict_quorum=True``, enforces ``quorum_policy`` (defaults to
    ``DEFAULT_QUORUM_POLICY``) so active BUY/SELL calls require net multi-
    specialist directional agreement, sufficient weighted conviction, and no
    deadlocked split.
    """
    canonical_symbol = _canonicalize_ticker(symbol) or str(symbol or "").strip().upper()
    n = len(analysts)

    def _mult(view: ChiefVerdictAnalystView) -> float:
        if not weights:
            return 1.0
        if view.agent_id is not None and view.agent_id in weights:
            raw_mult = weights[view.agent_id]
        elif view.agent_name in weights:
            raw_mult = weights[view.agent_name]
        else:
            raw_mult = weights.get(view.agent_id, 1.0)
        return _safe_positive_mult(raw_mult, default=1.0)

    def _weight(view: ChiefVerdictAnalystView) -> float:
        return _clamp_conviction(view.conviction) * _mult(view)

    cleaned_analysts = [
        v.model_copy(
            update={
                "conviction": _clamp_conviction(v.conviction),
                "one_line": _sanitize_verdict_text(v.one_line, limit=400),
            }
        )
        for v in analysts
    ]

    if strict_quorum:
        policy = quorum_policy or DEFAULT_QUORUM_POLICY
        bull_items: list[tuple[int, float]] = []
        bear_items: list[tuple[int, float]] = []
        neutral = 0
        abstain = 0
        for v in analysts:
            cls = _classify_signal(v.signal)
            conv = _clamp_conviction(v.conviction)
            mult = _mult(v)
            if cls == "BULLISH":
                bull_items.append((conv, mult))
            elif cls == "BEARISH":
                bear_items.append((conv, mult))
            elif cls == "NEUTRAL":
                neutral += 1
            else:
                abstain += 1
        if isinstance(total_bench_size, int) and not isinstance(total_bench_size, bool) and total_bench_size > n:
            abstain += total_bench_size - n

        q = _evaluate_quorum_votes(
            bull_items,
            bear_items,
            neutral_count=neutral,
            abstain_count=abstain,
            policy=policy,
        )
        bull = q["bull_count"]
        bear = q["bear_count"]
        action = q["action"]
        conviction = q["conviction"]

        if bull and bear:
            agreement = "split"
        elif (bull == 0 or bear == 0) and (bull + bear + neutral) > 1:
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
        if abstain:
            tally_parts.append(f"{abstain} abstained")
        tally = ", ".join(tally_parts) if tally_parts else f"{n} analyst{'s' if n != 1 else ''}"

        gate_reason = q["gate_reason"]
        if action in {"BUY", "SELL"}:
            lean = "bullish" if action == "BUY" else "bearish"
            deciding_reason = (
                f"Quorum met: the analyst bench leans {lean} with "
                f"{q['winning_count']} agreeing specialists and "
                f"{q['winning_avg_conviction']:.1f}/5 weighted conviction ({tally})."
            )
            summary = (
                f"Across {n} analyst{'s' if n != 1 else ''} the bench reads {tally}. "
                f"The house call follows the quorum-verified directional balance of conviction."
            )
        elif action == "HOLD":
            deciding_reason = (
                f"Neutral consensus dominates the bench ({tally}), "
                f"so the desk holds for a clearer catalyst."
            )
            summary = (
                f"Across {n} analyst{'s' if n != 1 else ''} the bench reads {tally}. "
                f"Neutral views outweigh directional conviction, so the desk holds."
            )
        else:
            if gate_reason == "low_conviction":
                deciding_reason = (
                    f"Winning-side conviction is below the {q['min_avg_conviction']:.1f}/5 "
                    f"quorum threshold ({tally}), so the desk abstains."
                )
            elif gate_reason in {"deadlocked_split", "deadlocked_tie"}:
                deciding_reason = (
                    f"The bench is deadlocked with material opposing conviction ({tally}), "
                    f"so the desk abstains."
                )
            elif gate_reason == "insufficient_quorum":
                deciding_reason = (
                    f"Directional quorum is not met ({tally}; requires at least "
                    f"{q['min_active_quorum']} net agreeing specialists), so the desk abstains."
                )
            else:
                deciding_reason = (
                    f"The fresh bench has no directional consensus ({tally}), so the desk abstains."
                )
            summary = (
                f"Across {n} analyst{'s' if n != 1 else ''} the bench reads {tally}. "
                f"Calibrated quorum criteria are not met, so the desk abstains with NO_EDGE."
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

    bull = sum(1 for v in analysts if v.signal == "BULLISH")
    bear = sum(1 for v in analysts if v.signal == "BEARISH")
    neutral = n - bull - bear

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

    tally_parts = []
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


def calibrated_rule_based_verdict(
    symbol: str,
    analysts: list["ChiefVerdictAnalystView"],
    generated_at: str,
    weights: dict[Any, float] | None = None,
    *,
    policy: QuorumPolicy | None = None,
    total_bench_size: int | None = None,
) -> "ChiefVerdictResponse":
    """Quorum-gated deterministic House verdict requiring multi-specialist conviction."""
    return _rule_based_verdict(
        symbol,
        analysts,
        generated_at,
        weights,
        strict_quorum=True,
        quorum_policy=policy or DEFAULT_QUORUM_POLICY,
        total_bench_size=total_bench_size,
    )


# ── Institutional Alpha-Desk + Risk-Overlay Verdict Engine ──────────


@dataclass(frozen=True)
class AlphaRiskOverlayPolicy:
    """Institutional Alpha-Desk + Risk-Overlay verdict policy.

    Separates directional alpha generation (Alpha Panel: Supply Chain, Value,
    Momentum, and any non-Risk specialists) from capital-preservation risk
    governance (Risk Officer, High-VIX volatility gate, and market-microstructure
    round-trip cost-hurdle gate).

    Risk Overlay gates NEVER flip trade direction — they only abstain to NO_EDGE.
    """

    min_alpha_agree: int = 2
    max_alpha_oppose: int = 0
    min_alpha_weighted_share: float = 0.66
    min_alpha_conviction: float = 3.0
    high_vix_threshold: float = 20.0
    high_vix_min_alpha_agree: int = 3
    risk_veto_conviction: int = 4
    unanimous_alpha_override: int = 3
    cost_hurdle_multiplier: float = 2.5


DEFAULT_ALPHA_RISK_OVERLAY_POLICY = AlphaRiskOverlayPolicy()


class AlphaRiskOverlayVerdictResponse(ChiefVerdictResponse):
    """ChiefVerdictResponse carrying structured Alpha-Desk / Risk-Overlay audit metadata."""

    overlay_metadata: dict[str, Any] = Field(default_factory=dict)


@dataclass(frozen=True)
class _NormalizedOverlayView:
    agent_id: Any
    agent_name: str
    raw_signal: str
    signal_class: str
    conviction: int
    weight: float
    one_line: str
    invalidated_if: str
    probability_up: float | None
    expected_move_pct: float | None
    veto_directional: bool
    is_risk_overlay: bool
    has_error: bool


def _is_risk_overlay_specialist(name: Any) -> bool:
    """Return True iff the specialist belongs to the Risk Overlay rather than the Alpha Panel."""
    return "risk" in str(name or "").strip().lower()


def _parse_overlay_probability(raw_prob: Any) -> float | None:
    parsed = _optional_float(raw_prob)
    if parsed is None:
        return None
    if 1.0 < parsed <= 100.0:
        parsed = parsed / 100.0
    if 0.0 <= parsed <= 1.0:
        return parsed
    return None


def _resolve_overlay_weight(
    *,
    agent_id: Any,
    agent_name: str,
    item_weight: Any,
    weights: dict[Any, float] | None,
) -> float:
    raw_mult: Any = 1.0
    if weights:
        if agent_id is not None and agent_id in weights:
            raw_mult = weights[agent_id]
        elif agent_name in weights:
            raw_mult = weights[agent_name]
        elif item_weight is not None:
            raw_mult = item_weight
    elif item_weight is not None:
        raw_mult = item_weight
    return _safe_positive_mult(raw_mult, default=1.0)


def _apply_horizon_hit_rate_multiplier(
    base_mult: float,
    item: dict[str, Any],
    horizon_days: int,
) -> float:
    rates = item.get("hit_rates") or {}
    raw_rate = rates.get(horizon_days) if isinstance(rates, dict) else None
    if raw_rate is None and isinstance(rates, dict):
        raw_rate = rates.get(str(horizon_days))
    rate_n: Any = None
    if isinstance(raw_rate, dict):
        rate_n = raw_rate.get("n")
        hit_rate = raw_rate.get("hit_rate")
    else:
        hit_rate = raw_rate
    if hit_rate is None:
        raw_overall = item.get("hit_rate")
        if isinstance(raw_overall, dict):
            rate_n = raw_overall.get("n")
            hit_rate = raw_overall.get("hit_rate")
        else:
            hit_rate = raw_overall
            rate_n = item.get("hit_rate_n")
    enough_samples = True
    if rate_n is not None:
        try:
            enough_samples = not isinstance(rate_n, bool) and int(rate_n) >= 5
        except (TypeError, ValueError):
            enough_samples = False
    if (
        enough_samples
        and isinstance(hit_rate, (int, float))
        and not isinstance(hit_rate, bool)
        and math.isfinite(float(hit_rate))
    ):
        return base_mult * max(0.1, 0.5 + float(hit_rate))
    return base_mult


def _normalize_overlay_views_for_verdict(
    views: Sequence[ChiefVerdictAnalystView | dict[str, Any]] | None,
    weights: dict[Any, float] | None,
) -> list[_NormalizedOverlayView]:
    normalized: list[_NormalizedOverlayView] = []
    for idx, item in enumerate(views or [], start=1):
        if isinstance(item, dict):
            agent_id = item.get("agent_id")
            name = str(item.get("agent_name") or item.get("name") or f"Analyst_{idx}").strip() or f"Analyst_{idx}"
            has_error = bool(item.get("error"))
            raw_sig = "" if has_error else str(
                item.get("signal") or item.get("stance") or item.get("direction") or ""
            ).strip().upper()
            sig_cls = "NO_EDGE" if has_error else _classify_signal(raw_sig)
            conv = 1 if (has_error or sig_cls == "NO_EDGE") else _clamp_conviction(item.get("conviction"), default=3)
            mult = _resolve_overlay_weight(
                agent_id=agent_id,
                agent_name=name,
                item_weight=item.get("weight"),
                weights=weights,
            )
            one_line = _sanitize_verdict_text(item.get("one_line") or item.get("why"), limit=400)
            inv = _sanitize_verdict_text(item.get("invalidated_if"), limit=240)
            prob = None if has_error else _parse_overlay_probability(item.get("probability_up"))
            exp = None if has_error else _optional_float(item.get("expected_move_pct"))
            veto = bool(item.get("veto_directional"))
        else:
            agent_id = getattr(item, "agent_id", None)
            name = str(getattr(item, "agent_name", None) or getattr(item, "name", None) or f"Analyst_{idx}").strip() or f"Analyst_{idx}"
            has_error = bool(getattr(item, "error", False))
            raw_sig = "" if has_error else str(
                getattr(item, "signal", None)
                or getattr(item, "stance", None)
                or getattr(item, "direction", None)
                or ""
            ).strip().upper()
            sig_cls = "NO_EDGE" if has_error else _classify_signal(raw_sig)
            conv = 1 if (has_error or sig_cls == "NO_EDGE") else _clamp_conviction(getattr(item, "conviction", None), default=3)
            mult = _resolve_overlay_weight(
                agent_id=agent_id,
                agent_name=name,
                item_weight=getattr(item, "weight", None),
                weights=weights,
            )
            one_line = _sanitize_verdict_text(
                getattr(item, "one_line", None) or getattr(item, "why", None),
                limit=400,
            )
            inv = _sanitize_verdict_text(getattr(item, "invalidated_if", None), limit=240)
            prob = None if has_error else _parse_overlay_probability(getattr(item, "probability_up", None))
            exp = None if has_error else _optional_float(getattr(item, "expected_move_pct", None))
            veto = bool(getattr(item, "veto_directional", False))

        normalized.append(
            _NormalizedOverlayView(
                agent_id=agent_id,
                agent_name=name,
                raw_signal=raw_sig or "NO_EDGE",
                signal_class=sig_cls,
                conviction=conv,
                weight=mult,
                one_line=one_line,
                invalidated_if=inv,
                probability_up=prob,
                expected_move_pct=exp,
                veto_directional=veto,
                is_risk_overlay=_is_risk_overlay_specialist(name),
                has_error=has_error,
            )
        )
    return normalized


def _normalize_overlay_views_for_horizon(
    horizon_views: Sequence[dict[str, Any] | ChiefVerdictAnalystView] | None,
    horizon_key: str,
    horizon_days: int,
    weights: dict[Any, float] | None,
) -> list[_NormalizedOverlayView]:
    normalized: list[_NormalizedOverlayView] = []
    for idx, item in enumerate(horizon_views or [], start=1):
        if isinstance(item, dict):
            agent_id = item.get("agent_id")
            name = str(item.get("name") or item.get("agent_name") or f"Analyst_{idx}").strip() or f"Analyst_{idx}"
            has_error = bool(item.get("error"))
            mult = _resolve_overlay_weight(
                agent_id=agent_id,
                agent_name=name,
                item_weight=item.get("weight"),
                weights=weights,
            )
            mult = _apply_horizon_hit_rate_multiplier(mult, item, horizon_days)

            if has_error:
                raw_sig = "NO_EDGE"
                sig_cls = "NO_EDGE"
                conv = 1
                one_line = ""
                inv = ""
                prob = None
                exp = None
                veto = bool(item.get("veto_directional"))
            elif "horizons" in item and isinstance(item.get("horizons"), dict):
                block = item["horizons"].get(horizon_key)
                if not isinstance(block, dict):
                    raw_sig = "NO_EDGE"
                    sig_cls = "NO_EDGE"
                    conv = 1
                    one_line = ""
                    inv = ""
                    prob = None
                    exp = None
                    veto = bool(item.get("veto_directional"))
                else:
                    raw_sig = str(
                        block.get("stance") or block.get("signal") or block.get("direction") or ""
                    ).strip().upper()
                    sig_cls = _classify_signal(raw_sig)
                    conv = 1 if sig_cls == "NO_EDGE" else _clamp_conviction(block.get("conviction"), default=1)
                    one_line = _sanitize_verdict_text(block.get("why") or block.get("one_line"), limit=300)
                    inv = _sanitize_verdict_text(block.get("invalidated_if"), limit=240)
                    raw_prob = block.get("probability_up")
                    if raw_prob is None and horizon_key == "short":
                        raw_prob = item.get("probability_up")
                    prob = _parse_overlay_probability(raw_prob)
                    raw_exp = block.get("expected_move_pct")
                    if raw_exp is None and horizon_key == "short":
                        raw_exp = item.get("expected_move_pct")
                    exp = _optional_float(raw_exp)
                    veto = bool(block.get("veto_directional")) or bool(item.get("veto_directional"))
            else:
                raw_sig = str(
                    item.get("stance") or item.get("signal") or item.get("direction") or ""
                ).strip().upper()
                sig_cls = _classify_signal(raw_sig)
                conv = 1 if sig_cls == "NO_EDGE" else _clamp_conviction(item.get("conviction"), default=1)
                one_line = _sanitize_verdict_text(item.get("why") or item.get("one_line"), limit=300)
                inv = _sanitize_verdict_text(item.get("invalidated_if"), limit=240)
                prob = _parse_overlay_probability(item.get("probability_up"))
                exp = _optional_float(item.get("expected_move_pct"))
                veto = bool(item.get("veto_directional"))
        else:
            agent_id = getattr(item, "agent_id", None)
            name = str(getattr(item, "agent_name", None) or getattr(item, "name", None) or f"Analyst_{idx}").strip() or f"Analyst_{idx}"
            has_error = bool(getattr(item, "error", False))
            raw_sig = "" if has_error else str(
                getattr(item, "stance", None)
                or getattr(item, "signal", None)
                or getattr(item, "direction", None)
                or ""
            ).strip().upper()
            sig_cls = "NO_EDGE" if has_error else _classify_signal(raw_sig)
            conv = 1 if (has_error or sig_cls == "NO_EDGE") else _clamp_conviction(getattr(item, "conviction", None), default=1)
            mult = _resolve_overlay_weight(
                agent_id=agent_id,
                agent_name=name,
                item_weight=getattr(item, "weight", None),
                weights=weights,
            )
            one_line = _sanitize_verdict_text(
                getattr(item, "why", None) or getattr(item, "one_line", None),
                limit=300,
            )
            inv = _sanitize_verdict_text(getattr(item, "invalidated_if", None), limit=240)
            prob = None if has_error else _parse_overlay_probability(getattr(item, "probability_up", None))
            exp = None if has_error else _optional_float(getattr(item, "expected_move_pct", None))
            veto = bool(getattr(item, "veto_directional", False))

        normalized.append(
            _NormalizedOverlayView(
                agent_id=agent_id,
                agent_name=name,
                raw_signal=raw_sig or "NO_EDGE",
                signal_class=sig_cls,
                conviction=conv,
                weight=mult,
                one_line=one_line,
                invalidated_if=inv,
                probability_up=prob,
                expected_move_pct=exp,
                veto_directional=veto,
                is_risk_overlay=_is_risk_overlay_specialist(name),
                has_error=has_error,
            )
        )
    return normalized


def _signal_class_to_action(sig_cls: str) -> str:
    if sig_cls == "BULLISH":
        return "BUY"
    if sig_cls == "BEARISH":
        return "SELL"
    if sig_cls == "NEUTRAL":
        return "HOLD"
    return "NO_EDGE"


def _evaluate_alpha_risk_overlay(
    views: list[_NormalizedOverlayView],
    *,
    policy: AlphaRiskOverlayPolicy,
    vix_level: float | None = None,
    round_trip_cost_bps: float | None = None,
    expected_move_pct: float | None = None,
) -> dict[str, Any]:
    """Core single-source-of-truth evaluator for Alpha-Desk + Risk-Overlay gating."""
    min_alpha_agree = (
        max(1, int(policy.min_alpha_agree))
        if isinstance(policy.min_alpha_agree, int) and not isinstance(policy.min_alpha_agree, bool)
        else 2
    )
    max_alpha_oppose = (
        max(0, int(policy.max_alpha_oppose))
        if isinstance(policy.max_alpha_oppose, int) and not isinstance(policy.max_alpha_oppose, bool)
        else 0
    )
    raw_min_share = _optional_float(policy.min_alpha_weighted_share)
    min_alpha_weighted_share = (
        max(0.0, min(1.0, raw_min_share)) if raw_min_share is not None else 0.66
    )
    raw_min_conv = _optional_float(policy.min_alpha_conviction)
    min_alpha_conviction = (
        max(1.0, min(5.0, raw_min_conv)) if raw_min_conv is not None else 3.0
    )
    raw_high_vix = _optional_float(policy.high_vix_threshold)
    high_vix_threshold = raw_high_vix if (raw_high_vix is not None and raw_high_vix > 0) else 20.0
    high_vix_min_agree = (
        max(1, int(policy.high_vix_min_alpha_agree))
        if isinstance(policy.high_vix_min_alpha_agree, int)
        and not isinstance(policy.high_vix_min_alpha_agree, bool)
        else 3
    )
    risk_veto_conv = (
        max(1, min(5, int(policy.risk_veto_conviction)))
        if isinstance(policy.risk_veto_conviction, int)
        and not isinstance(policy.risk_veto_conviction, bool)
        else 4
    )
    unanimous_override = (
        max(1, int(policy.unanimous_alpha_override))
        if isinstance(policy.unanimous_alpha_override, int)
        and not isinstance(policy.unanimous_alpha_override, bool)
        else 3
    )
    raw_cost_mult = _optional_float(policy.cost_hurdle_multiplier)
    cost_hurdle_mult = raw_cost_mult if (raw_cost_mult is not None and raw_cost_mult >= 0.0) else 2.5

    parsed_vix = _optional_float(vix_level)
    parsed_cost_bps = _optional_float(round_trip_cost_bps)
    if parsed_cost_bps is not None and parsed_cost_bps < 0.0:
        parsed_cost_bps = None
    cost_hurdle_pct: float | None = (
        round(cost_hurdle_mult * (parsed_cost_bps / 100.0), 6)
        if parsed_cost_bps is not None
        else None
    )
    explicit_exp_move = _optional_float(expected_move_pct)

    alpha_views = [v for v in views if not v.is_risk_overlay]
    risk_views = [v for v in views if v.is_risk_overlay and not v.has_error]
    active_alpha = [v for v in alpha_views if not v.has_error]

    # Summarize primary Risk Officer view (prioritize explicit veto, then bearish, then conviction)
    primary_risk: _NormalizedOverlayView | None = None
    if risk_views:
        primary_risk = max(
            risk_views,
            key=lambda rv: (
                1 if rv.veto_directional else 0,
                1 if rv.signal_class == "BEARISH" else 0,
                rv.conviction,
            ),
        )
    risk_overlay_action: str | None = (
        _signal_class_to_action(primary_risk.signal_class) if primary_risk is not None else None
    )
    risk_overlay_conv: int | None = primary_risk.conviction if primary_risk is not None else None
    risk_veto_flag = any(rv.veto_directional for rv in risk_views)

    alpha_bull = [v for v in active_alpha if v.signal_class == "BULLISH"]
    alpha_bear = [v for v in active_alpha if v.signal_class == "BEARISH"]
    alpha_neutral = [v for v in active_alpha if v.signal_class == "NEUTRAL"]
    alpha_abstain = [v for v in active_alpha if v.signal_class == "NO_EDGE"]

    bull_conv_weight = sum(v.conviction * v.weight for v in alpha_bull)
    bear_conv_weight = sum(v.conviction * v.weight for v in alpha_bear)
    total_alpha_weight = sum(v.weight for v in active_alpha)

    def _build_result(
        *,
        action: str,
        conviction: int,
        gating_passed: bool,
        risk_gate_reason: str | None,
        deciding_reason: str,
        risk_assessment: str,
        dissent: str,
        agreement: str,
        alpha_agree: int,
        alpha_oppose: int,
        alpha_weighted_share: float | None,
        alpha_mean_conviction: float | None,
        alpha_candidate_action: str | None,
        agg_prob: float | None,
        eff_exp_move: float | None,
        agreeing_views: list[_NormalizedOverlayView],
    ) -> dict[str, Any]:
        # Clean NO_EDGE hygiene: always clear directional probability & expected move
        final_conv = min(2, _clamp_conviction(conviction, default=1)) if action == "NO_EDGE" else _clamp_conviction(conviction, default=3)
        final_prob = None if action == "NO_EDGE" else agg_prob
        final_exp = None if action == "NO_EDGE" else (round(eff_exp_move, 4) if eff_exp_move is not None else None)
        audit_meta: dict[str, Any] = {
            "alpha_agree": alpha_agree,
            "alpha_oppose": alpha_oppose,
            "alpha_neutral": len(alpha_neutral),
            "alpha_abstained": len(alpha_abstain),
            "alpha_panel_size": len(active_alpha),
            "alpha_weighted_share": round(alpha_weighted_share, 4) if alpha_weighted_share is not None else None,
            "alpha_mean_conviction": round(alpha_mean_conviction, 4) if alpha_mean_conviction is not None else None,
            "alpha_candidate_action": alpha_candidate_action,
            "risk_overlay_present": primary_risk is not None,
            "risk_overlay_action": risk_overlay_action,
            "risk_overlay_conviction": risk_overlay_conv,
            "risk_veto_flag": risk_veto_flag,
            "risk_gate_reason": risk_gate_reason,
            "vix_level": round(parsed_vix, 4) if parsed_vix is not None else None,
            "round_trip_cost_bps": round(parsed_cost_bps, 4) if parsed_cost_bps is not None else None,
            "cost_hurdle_pct": cost_hurdle_pct,
            "raw_expected_move_pct": round(eff_exp_move, 4) if eff_exp_move is not None else None,
            "gating_passed": gating_passed,
        }
        return {
            "action": action,
            "stance": "AVOID" if action == "SELL" else action,
            "conviction": final_conv,
            "probability_up": final_prob,
            "expected_move_pct": final_exp,
            "agreement": agreement,
            "deciding_reason": deciding_reason,
            "risk_assessment": risk_assessment,
            "dissent": dissent,
            "quorum_met": gating_passed,
            "agreeing_views": agreeing_views,
            "overlay_metadata": audit_meta,
        }

    # Case 0: No Alpha Panel specialists present (e.g., empty or Risk-only input)
    if not active_alpha:
        return _build_result(
            action="NO_EDGE",
            conviction=1,
            gating_passed=False,
            risk_gate_reason="no_alpha_panel",
            deciding_reason=(
                "No directional Alpha Panel specialists were available (Risk Overlay never "
                "initiates standalone directional trades), so the desk abstains with NO_EDGE."
            ),
            risk_assessment=(
                f"Risk Overlay stance: {risk_overlay_action or 'absent'}; no Alpha Panel signals to gate."
            ),
            dissent="",
            agreement="mixed",
            alpha_agree=0,
            alpha_oppose=0,
            alpha_weighted_share=0.0,
            alpha_mean_conviction=None,
            alpha_candidate_action=None,
            agg_prob=None,
            eff_exp_move=explicit_exp_move,
            agreeing_views=[],
        )

    # Case 1: Zero directional Alpha Panel votes
    if bull_conv_weight == 0.0 and bear_conv_weight == 0.0:
        return _build_result(
            action="NO_EDGE",
            conviction=1,
            gating_passed=False,
            risk_gate_reason="no_alpha_directional_votes",
            deciding_reason=(
                f"Alpha Panel has no directional consensus ({len(alpha_neutral)} neutral, "
                f"{len(alpha_abstain)} abstained), so the desk abstains with NO_EDGE."
            ),
            risk_assessment=(
                f"Risk Overlay stance: {risk_overlay_action or 'absent'}; no active directional trade."
            ),
            dissent="",
            agreement="aligned" if len(alpha_neutral) > 1 else "mixed",
            alpha_agree=0,
            alpha_oppose=0,
            alpha_weighted_share=0.0,
            alpha_mean_conviction=None,
            alpha_candidate_action=None,
            agg_prob=None,
            eff_exp_move=explicit_exp_move,
            agreeing_views=[],
        )

    # Case 2: Deadlocked directional tie on Alpha Panel
    if abs(bull_conv_weight - bear_conv_weight) <= 1e-12:
        return _build_result(
            action="NO_EDGE",
            conviction=1,
            gating_passed=False,
            risk_gate_reason="alpha_tie",
            deciding_reason=(
                f"Alpha Panel is deadlocked ({len(alpha_bull)} bullish vs {len(alpha_bear)} bearish), "
                "so the desk abstains with NO_EDGE."
            ),
            risk_assessment=(
                f"Risk Overlay stance: {risk_overlay_action or 'absent'}; trade gated by Alpha Panel deadlock."
            ),
            dissent="Alpha Panel is evenly split between bullish and bearish specialists.",
            agreement="split",
            alpha_agree=max(len(alpha_bull), len(alpha_bear)),
            alpha_oppose=min(len(alpha_bull), len(alpha_bear)),
            alpha_weighted_share=0.5,
            alpha_mean_conviction=None,
            alpha_candidate_action=None,
            agg_prob=None,
            eff_exp_move=explicit_exp_move,
            agreeing_views=[],
        )

    if bull_conv_weight > bear_conv_weight:
        candidate = "BUY"
        agreeing_views = alpha_bull
        opposing_views = alpha_bear
        win_conv_weight = bull_conv_weight
        opp_conv_weight = bear_conv_weight
    else:
        candidate = "SELL"
        agreeing_views = alpha_bear
        opposing_views = alpha_bull
        win_conv_weight = bear_conv_weight
        opp_conv_weight = bull_conv_weight

    agree_count = len(agreeing_views)
    oppose_count = len(opposing_views)
    win_mult_sum = sum(v.weight for v in agreeing_views)
    dir_conv_total = win_conv_weight + opp_conv_weight

    # Weighted directional share across active alpha panel (HOLD/NO_EDGE contribute 0 to numerator)
    panel_weight_share = (win_mult_sum / total_alpha_weight) if total_alpha_weight > 0 else 0.0
    directional_conv_share = (win_conv_weight / dir_conv_total) if dir_conv_total > 0 else 0.0
    weighted_share = min(panel_weight_share, directional_conv_share)

    # Mean conviction of agreeing alpha specialists (bounded against 0.5x penalty / >1.0x boost gaming)
    weighted_avg_conv = (win_conv_weight / win_mult_sum) if win_mult_sum > 0 else 0.0
    effective_avg_conv = (win_conv_weight / agree_count) if agree_count > 0 else 0.0
    gating_conv = min(weighted_avg_conv, effective_avg_conv)

    # Aggregate quantitative forecasts strictly over agreeing Alpha Panel specialists
    prob_pairs = [(v.probability_up, v.weight) for v in agreeing_views if v.probability_up is not None]
    agg_prob: float | None = None
    if prob_pairs:
        wsum = sum(w for _, w in prob_pairs)
        if wsum > 0:
            agg_prob = round(_clamp_confidence(sum(p * w for p, w in prob_pairs) / wsum), 4)

    eff_exp_move: float | None = explicit_exp_move
    if eff_exp_move is None:
        exp_pairs = [(v.expected_move_pct, v.weight) for v in agreeing_views if v.expected_move_pct is not None]
        if exp_pairs:
            wsum = sum(w for _, w in exp_pairs)
            if wsum > 0:
                eff_exp_move = sum(e * w for e, w in exp_pairs) / wsum

    agreement = (
        "split"
        if oppose_count > 0
        else ("aligned" if agree_count > 1 else "mixed")
    )
    dissent_notes: list[str] = []
    if opposing_views:
        opp_names = ", ".join(v.agent_name for v in opposing_views)
        dissent_notes.append(f"Opposing alpha view(s): {opp_names}.")
    if primary_risk is not None and (
        (candidate == "BUY" and primary_risk.signal_class == "BEARISH")
        or (candidate == "SELL" and primary_risk.signal_class == "BULLISH")
    ):
        dissent_notes.append(
            f"Risk Overlay ({primary_risk.agent_name}) leaned {risk_overlay_action} "
            f"(conviction {primary_risk.conviction}/5)."
        )
    dissent_text = " ".join(dissent_notes)

    risk_notes: list[str] = []
    if parsed_vix is not None:
        vix_tag = "high-volatility" if parsed_vix >= high_vix_threshold else "calm"
        risk_notes.append(f"VIX {parsed_vix:.2f} ({vix_tag} regime)")
    if primary_risk is not None:
        risk_notes.append(
            f"{primary_risk.agent_name}: {risk_overlay_action} (conviction {primary_risk.conviction}/5"
            + (", explicit veto" if primary_risk.veto_directional else "")
            + ")"
        )
    if cost_hurdle_pct is not None:
        risk_notes.append(f"cost hurdle {cost_hurdle_pct:.3f}% ({parsed_cost_bps:.0f} bps)")
    risk_summary = "; ".join(risk_notes) + "." if risk_notes else "No Risk Overlay constraints triggered."

    # ── Alpha Panel Directional Consensus Gates ──
    if agree_count < min_alpha_agree:
        return _build_result(
            action="NO_EDGE",
            conviction=1,
            gating_passed=False,
            risk_gate_reason="insufficient_alpha_quorum",
            deciding_reason=(
                f"Alpha Panel quorum not met ({agree_count} agreeing {candidate}, "
                f"requires >= {min_alpha_agree}), so the desk abstains with NO_EDGE."
            ),
            risk_assessment=risk_summary,
            dissent=dissent_text,
            agreement=agreement,
            alpha_agree=agree_count,
            alpha_oppose=oppose_count,
            alpha_weighted_share=weighted_share,
            alpha_mean_conviction=gating_conv,
            alpha_candidate_action=candidate,
            agg_prob=agg_prob,
            eff_exp_move=eff_exp_move,
            agreeing_views=agreeing_views,
        )

    if oppose_count > max_alpha_oppose:
        return _build_result(
            action="NO_EDGE",
            conviction=1,
            gating_passed=False,
            risk_gate_reason="alpha_opposition",
            deciding_reason=(
                f"Alpha Panel has {oppose_count} opposing directional specialist(s) "
                f"(max allowed {max_alpha_oppose}), so the desk abstains with NO_EDGE."
            ),
            risk_assessment=risk_summary,
            dissent=dissent_text,
            agreement=agreement,
            alpha_agree=agree_count,
            alpha_oppose=oppose_count,
            alpha_weighted_share=weighted_share,
            alpha_mean_conviction=gating_conv,
            alpha_candidate_action=candidate,
            agg_prob=agg_prob,
            eff_exp_move=eff_exp_move,
            agreeing_views=agreeing_views,
        )

    if weighted_share + 1e-9 < min_alpha_weighted_share:
        return _build_result(
            action="NO_EDGE",
            conviction=1,
            gating_passed=False,
            risk_gate_reason="insufficient_alpha_weighted_share",
            deciding_reason=(
                f"Alpha Panel weighted directional share {weighted_share:.2%} is below the "
                f"{min_alpha_weighted_share:.0%} threshold, so the desk abstains with NO_EDGE."
            ),
            risk_assessment=risk_summary,
            dissent=dissent_text,
            agreement=agreement,
            alpha_agree=agree_count,
            alpha_oppose=oppose_count,
            alpha_weighted_share=weighted_share,
            alpha_mean_conviction=gating_conv,
            alpha_candidate_action=candidate,
            agg_prob=agg_prob,
            eff_exp_move=eff_exp_move,
            agreeing_views=agreeing_views,
        )

    if gating_conv + 1e-9 < min_alpha_conviction:
        return _build_result(
            action="NO_EDGE",
            conviction=1,
            gating_passed=False,
            risk_gate_reason="low_alpha_conviction",
            deciding_reason=(
                f"Alpha Panel agreeing conviction {gating_conv:.2f}/5 is below the "
                f"{min_alpha_conviction:.1f}/5 threshold, so the desk abstains with NO_EDGE."
            ),
            risk_assessment=risk_summary,
            dissent=dissent_text,
            agreement=agreement,
            alpha_agree=agree_count,
            alpha_oppose=oppose_count,
            alpha_weighted_share=weighted_share,
            alpha_mean_conviction=gating_conv,
            alpha_candidate_action=candidate,
            agg_prob=agg_prob,
            eff_exp_move=eff_exp_move,
            agreeing_views=agreeing_views,
        )

    # ── Risk Overlay Gate 1: High-VIX Volatility Gate ──
    if parsed_vix is not None and parsed_vix >= high_vix_threshold:
        if agree_count < high_vix_min_agree or oppose_count > 0:
            return _build_result(
                action="NO_EDGE",
                conviction=1,
                gating_passed=False,
                risk_gate_reason="high_vix_gate",
                deciding_reason=(
                    f"High-VIX risk gate (VIX {parsed_vix:.2f} >= {high_vix_threshold:.1f}): "
                    f"requires >= {high_vix_min_agree} unanimous agreeing alpha specialists with "
                    f"0 opposing ({agree_count} agree, {oppose_count} oppose), so the desk abstains with NO_EDGE."
                ),
                risk_assessment=risk_summary,
                dissent=dissent_text,
                agreement=agreement,
                alpha_agree=agree_count,
                alpha_oppose=oppose_count,
                alpha_weighted_share=weighted_share,
                alpha_mean_conviction=gating_conv,
                alpha_candidate_action=candidate,
                agg_prob=agg_prob,
                eff_exp_move=eff_exp_move,
                agreeing_views=agreeing_views,
            )

    # ── Risk Overlay Gate 2: Risk Officer Tail-Risk Veto ──
    if risk_views:
        explicit_veto_view = next((rv for rv in risk_views if rv.veto_directional), None)
        tail_veto_view = next(
            (
                rv
                for rv in risk_views
                if candidate == "BUY"
                and rv.signal_class == "BEARISH"
                and rv.conviction >= risk_veto_conv
                and agree_count < unanimous_override
            ),
            None,
        )
        veto_source = explicit_veto_view or tail_veto_view
        if veto_source is not None:
            if explicit_veto_view is not None:
                veto_detail = f"{veto_source.agent_name} flagged veto_directional=True"
            else:
                veto_detail = (
                    f"{veto_source.agent_name} issued high-conviction bearish warning "
                    f"({veto_source.conviction}/5 >= {risk_veto_conv}/5) against non-unanimous "
                    f"{agree_count}-analyst BUY consensus"
                )
            return _build_result(
                action="NO_EDGE",
                conviction=1,
                gating_passed=False,
                risk_gate_reason="risk_officer_veto",
                deciding_reason=(
                    f"Risk Officer tail-risk veto: {veto_detail}; desk abstains with NO_EDGE."
                ),
                risk_assessment=risk_summary,
                dissent=dissent_text,
                agreement=agreement,
                alpha_agree=agree_count,
                alpha_oppose=oppose_count,
                alpha_weighted_share=weighted_share,
                alpha_mean_conviction=gating_conv,
                alpha_candidate_action=candidate,
                agg_prob=agg_prob,
                eff_exp_move=eff_exp_move,
                agreeing_views=agreeing_views,
            )

    # ── Risk Overlay Gate 3: Market-Microstructure Cost-Hurdle Gate ──
    if cost_hurdle_pct is not None and eff_exp_move is not None:
        if abs(eff_exp_move) + 1e-12 < cost_hurdle_pct:
            return _build_result(
                action="NO_EDGE",
                conviction=1,
                gating_passed=False,
                risk_gate_reason="cost_hurdle_gate",
                deciding_reason=(
                    f"Cost-hurdle gate: |expected move| {abs(eff_exp_move):.2f}% is below the "
                    f"{cost_hurdle_pct:.3f}% hurdle ({cost_hurdle_mult:.1f}x {parsed_cost_bps:.0f} bps "
                    "round-trip cost), so the desk abstains with NO_EDGE."
                ),
                risk_assessment=risk_summary,
                dissent=dissent_text,
                agreement=agreement,
                alpha_agree=agree_count,
                alpha_oppose=oppose_count,
                alpha_weighted_share=weighted_share,
                alpha_mean_conviction=gating_conv,
                alpha_candidate_action=candidate,
                agg_prob=agg_prob,
                eff_exp_move=eff_exp_move,
                agreeing_views=agreeing_views,
            )

    # ── All Alpha Panel & Risk Overlay Gates Passed ──
    opp_ratio = (opp_conv_weight / win_conv_weight) if win_conv_weight > 0 else 0.0
    final_conv = _clamp_conviction(gating_conv * (1.0 - 0.25 * opp_ratio))
    lean = "bullish" if candidate == "BUY" else "bearish"
    deciding_reason = (
        f"Alpha Panel consensus ({agree_count}/{len(active_alpha)} {lean}, "
        f"{gating_conv:.1f}/5 conviction, {weighted_share:.0%} weighted share) "
        f"cleared all Risk Overlay gates for {candidate}."
    )
    return _build_result(
        action=candidate,
        conviction=final_conv,
        gating_passed=True,
        risk_gate_reason=None,
        deciding_reason=deciding_reason,
        risk_assessment=risk_summary,
        dissent=dissent_text,
        agreement=agreement,
        alpha_agree=agree_count,
        alpha_oppose=oppose_count,
        alpha_weighted_share=weighted_share,
        alpha_mean_conviction=gating_conv,
        alpha_candidate_action=candidate,
        agg_prob=agg_prob,
        eff_exp_move=eff_exp_move,
        agreeing_views=agreeing_views,
    )


def alpha_risk_overlay_verdict(
    ticker: str,
    views: Sequence[ChiefVerdictAnalystView | dict[str, Any]],
    *,
    generated_at: str | None = None,
    policy: AlphaRiskOverlayPolicy | None = None,
    weights: dict[Any, float] | None = None,
    vix_level: float | None = None,
    round_trip_cost_bps: float | None = None,
    expected_move_pct: float | None = None,
) -> AlphaRiskOverlayVerdictResponse:
    """Institutional Alpha-Desk + Risk-Overlay House verdict (5-day primary horizon).

    Separates directional Alpha Panel votes from Risk Overlay governance
    (High-VIX volatility gate, Risk Officer tail-risk veto, and round-trip
    cost-hurdle gate). Returns an ``AlphaRiskOverlayVerdictResponse``
    (subclass of ``ChiefVerdictResponse``) carrying structured ``overlay_metadata``.
    """
    canonical_symbol = _canonicalize_ticker(ticker) or str(ticker or "").strip().upper()
    ts = generated_at or datetime.now(timezone.utc).isoformat()
    active_policy = policy or DEFAULT_ALPHA_RISK_OVERLAY_POLICY

    normalized = _normalize_overlay_views_for_verdict(views, weights)
    ev = _evaluate_alpha_risk_overlay(
        normalized,
        policy=active_policy,
        vix_level=vix_level,
        round_trip_cost_bps=round_trip_cost_bps,
        expected_move_pct=expected_move_pct,
    )

    cleaned_analysts = [
        ChiefVerdictAnalystView(
            agent_id=v.agent_id if isinstance(v.agent_id, int) and not isinstance(v.agent_id, bool) else None,
            agent_name=v.agent_name,
            signal=v.raw_signal,
            conviction=v.conviction,
            one_line=v.one_line,
        )
        for v in normalized
    ]
    meta = ev["overlay_metadata"]
    summary = (
        f"Alpha Panel ({meta['alpha_panel_size']} active specialists: "
        f"{meta['alpha_agree']} agree, {meta['alpha_oppose']} oppose) "
        f"with Risk Overlay ({meta['risk_overlay_action'] or 'none'}): "
        f"house verdict is {ev['action']}."
    )
    return AlphaRiskOverlayVerdictResponse(
        ticker=canonical_symbol,
        action=ev["action"],  # type: ignore[arg-type]
        conviction=ev["conviction"],
        probability_up=ev["probability_up"],
        expected_move_pct=ev["expected_move_pct"],
        horizon_days=HORIZON_TRADING_DAYS,
        deciding_reason=_sanitize_verdict_text(ev["deciding_reason"], limit=400) or ev["deciding_reason"],
        summary=_sanitize_verdict_text(summary, limit=900) or summary,
        agreement=ev["agreement"],  # type: ignore[arg-type]
        dissent=_sanitize_verdict_text(ev["dissent"], limit=400),
        risk_assessment=_sanitize_verdict_text(ev["risk_assessment"], limit=700),
        analysts=cleaned_analysts,
        generated_at=ts,
        overlay_metadata=meta,
    )


def alpha_risk_overlay_horizon_verdict(
    ticker: str,
    horizon_views: Sequence[dict[str, Any] | ChiefVerdictAnalystView],
    *,
    horizon_key: str = "medium",
    generated_at: str | None = None,
    policy: AlphaRiskOverlayPolicy | None = None,
    weights: dict[Any, float] | None = None,
    vix_level: float | None = None,
    round_trip_cost_bps: float | None = None,
    expected_move_pct: float | None = None,
) -> dict[str, Any]:
    """Institutional Alpha-Desk + Risk-Overlay House verdict for a horizon window.

    Accepts either nested-``horizons`` analyst payloads (same shape as
    ``calibrated_horizon_verdict``) or flat per-horizon view dicts /
    ``ChiefVerdictAnalystView`` objects. Defaults to ``horizon_key="medium"``
    (20 trading days). Whenever gated to ``NO_EDGE``, guarantees
    ``probability_up=None`` and ``expected_move_pct=None`` cleanly and attaches
    full ``overlay_metadata`` audit fields.
    """
    canonical_symbol = _canonicalize_ticker(ticker) or str(ticker or "").strip().upper()
    ts = generated_at or datetime.now(timezone.utc).isoformat()
    active_policy = policy or DEFAULT_ALPHA_RISK_OVERLAY_POLICY

    key = str(horizon_key or "medium").strip().lower()
    if key not in CALIBRATED_HORIZON_DAYS:
        key = "medium"
    horizon_days = CALIBRATED_HORIZON_DAYS[key]
    window_label = CALIBRATED_HORIZON_WINDOWS[key]

    normalized = _normalize_overlay_views_for_horizon(
        horizon_views,
        key,
        horizon_days,
        weights,
    )
    ev = _evaluate_alpha_risk_overlay(
        normalized,
        policy=active_policy,
        vix_level=vix_level,
        round_trip_cost_bps=round_trip_cost_bps,
        expected_move_pct=expected_move_pct,
    )

    agreeing_views: list[_NormalizedOverlayView] = ev["agreeing_views"]
    sorted_agreeing = sorted(
        agreeing_views,
        key=lambda v: v.conviction * v.weight,
        reverse=True,
    )
    why_parts = [f"{v.agent_name}: {v.one_line}" for v in sorted_agreeing if v.one_line][:2]
    inv_parts = [v.invalidated_if for v in sorted_agreeing if v.invalidated_if][:1]

    action = ev["action"]
    stance = ev["stance"]
    if action == "NO_EDGE":
        why_text = ev["deciding_reason"]
        inv_text = ""
    else:
        why_text = (
            " ".join(why_parts)
            if why_parts
            else ev["deciding_reason"]
        )
        inv_text = (
            inv_parts[0]
            if inv_parts
            else "The structural drivers cited by the agreeing Alpha Panel specialists stop holding."
        )

    meta = ev["overlay_metadata"]
    return {
        "ticker": canonical_symbol,
        "stance": stance,
        "action": action,
        "conviction": ev["conviction"],
        "horizon_days": horizon_days,
        "window": window_label,
        "probability_up": ev["probability_up"],
        "expected_move_pct": ev["expected_move_pct"],
        "why": why_text,
        "deciding_reason": ev["deciding_reason"],
        "invalidated_if": inv_text,
        "risk_assessment": ev["risk_assessment"],
        "dissent": ev["dissent"],
        "agreement": ev["agreement"],
        "generated_at": ts,
        "quorum_met": ev["quorum_met"],
        # Top-level audit convenience fields + structured overlay_metadata dict
        "alpha_agree": meta["alpha_agree"],
        "alpha_oppose": meta["alpha_oppose"],
        "risk_overlay_action": meta["risk_overlay_action"],
        "risk_gate_reason": meta["risk_gate_reason"],
        "vix_level": meta["vix_level"],
        "cost_hurdle_pct": meta["cost_hurdle_pct"],
        "overlay_metadata": meta,
    }


def _extract_vix_from_macro_obj(macro: Any) -> float | None:
    """Extract a finite, non-negative VIX spot level from a macro dict or scalar."""
    if isinstance(macro, (int, float)) and not isinstance(macro, bool):
        val = _optional_float(macro)
        return val if (val is not None and val >= 0.0) else None
    if not isinstance(macro, dict):
        return None
    for direct_key in ("VIXCLS", "vix", "^VIX", "VIX", "vix_spot", "vix_level", "vix_close"):
        if direct_key not in macro:
            continue
        cand = macro.get(direct_key)
        if isinstance(cand, dict):
            for sub_key in ("spot", "value", "close", "price", "level", "current", "last"):
                val = _optional_float(cand.get(sub_key))
                if val is not None and val >= 0.0:
                    return val
        else:
            val = _optional_float(cand)
            if val is not None and val >= 0.0:
                return val
    for nested_key in (
        "_regime",
        "risk",
        "indicators",
        "series",
        "market_regime",
        "volatility",
        "indices",
        "benchmarks",
    ):
        nested = macro.get(nested_key)
        if isinstance(nested, dict):
            val = _extract_vix_from_macro_obj(nested)
            if val is not None:
                return val
    return None


def _extract_vix_from_market_snapshot(market_snapshot: Any) -> float | None:
    """Extract point-in-time / live VIX level from a market snapshot payload."""
    if not isinstance(market_snapshot, dict):
        return None
    for macro_key in ("macro", "pit_macro", "pit_macro_regime", "benchmarks"):
        val = _extract_vix_from_macro_obj(market_snapshot.get(macro_key))
        if val is not None:
            return val
    for snap_key in ("pit_snapshot", "pit_snapshot_raw"):
        nested_snap = market_snapshot.get(snap_key)
        if isinstance(nested_snap, dict):
            val = _extract_vix_from_market_snapshot(nested_snap)
            if val is not None:
                return val
    return _extract_vix_from_macro_obj(market_snapshot)


def evaluate_live_alpha_risk_overlay(
    ticker: str,
    views: Sequence[ChiefVerdictAnalystView | dict[str, Any]],
    *,
    vix_level: float | None = None,
    market_snapshot: dict[str, Any] | None = None,
    generated_at: str | None = None,
    policy: AlphaRiskOverlayPolicy | None = None,
    weights: dict[Any, float] | None = None,
    expected_move_pct: float | None = None,
    calibration_temperature: float | None = None,
) -> dict[str, Any]:
    """Production telemetry helper for the Alpha-Desk + Risk-Overlay verdict engine.

    Automatically:
      1. Canonicalizes ``ticker`` and resolves market round-trip transaction cost
         via ``horizon.round_trip_cost_bps(horizon.market_of(ticker))``
         (``15 bps`` US / ``40 bps`` HKEX).
      2. Resolves ``vix_level`` from the explicit argument or, when omitted, from
         ``market_snapshot["macro"]`` (supporting FRED ``VIXCLS``, Yahoo ``^VIX``,
         and nested regime payloads).
      3. Runs ``alpha_risk_overlay_verdict(...)`` and returns a structured,
         strictly JSON-safe (no NaN/Inf) decision + ``overlay_metadata`` dict
         ready for live API responses and prospective ledger runs.
      4. Optionally, when ``calibration_temperature`` is a finite positive scalar,
         applies 1-parameter Platt temperature scaling to ``probability_up`` and
         records ``calibrated_probability_up`` (``None`` when ``NO_EDGE`` or when
         raw ``probability_up`` is absent) and ``calibration_temperature`` inside
         ``overlay_metadata`` without mutating existing fields.
    """
    canonical_symbol = _canonicalize_ticker(ticker) or str(ticker or "").strip().upper()
    market = market_of(canonical_symbol)
    cost_bps = float(round_trip_cost_bps(market))

    resolved_vix: float | None
    if vix_level is not None:
        parsed_vix = _optional_float(vix_level)
        resolved_vix = parsed_vix if (parsed_vix is not None and parsed_vix >= 0.0) else None
    else:
        resolved_vix = _extract_vix_from_market_snapshot(market_snapshot)

    verdict = alpha_risk_overlay_verdict(
        canonical_symbol,
        views,
        generated_at=generated_at,
        policy=policy,
        weights=weights,
        vix_level=resolved_vix,
        round_trip_cost_bps=cost_bps,
        expected_move_pct=expected_move_pct,
    )
    meta = dict(verdict.overlay_metadata)
    if calibration_temperature is not None:
        parsed_tau = _optional_float(calibration_temperature)
        if parsed_tau is not None and parsed_tau > 0.0:
            clamped_tau = max(MIN_TEMPERATURE, min(MAX_TEMPERATURE, parsed_tau))
            cal_prob = (
                None
                if verdict.action == "NO_EDGE" or verdict.probability_up is None
                else calibrate_probability(verdict.probability_up, clamped_tau)
            )
            meta["calibration_temperature"] = round(clamped_tau, 6)
            meta["calibrated_probability_up"] = (
                round(cal_prob, 4) if cal_prob is not None else None
            )
    return {
        "policy": "alpha_risk_overlay",
        "ticker": verdict.ticker,
        "market": market,
        "action": verdict.action,
        "conviction": int(verdict.conviction),
        "probability_up": verdict.probability_up,
        "expected_move_pct": verdict.expected_move_pct,
        "horizon_days": int(verdict.horizon_days),
        "agreement": verdict.agreement,
        "deciding_reason": verdict.deciding_reason,
        "summary": verdict.summary,
        "dissent": verdict.dissent,
        "risk_assessment": verdict.risk_assessment,
        "generated_at": verdict.generated_at,
        "round_trip_cost_bps": cost_bps,
        "vix_level": meta.get("vix_level"),
        "gating_passed": bool(meta.get("gating_passed", False)),
        "risk_gate_reason": meta.get("risk_gate_reason"),
        "overlay_metadata": meta,
    }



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
    strict_quorum: bool = False,
    quorum_policy: QuorumPolicy | None = None,
    apply_risk_overlay: bool = False,
    risk_overlay_policy: AlphaRiskOverlayPolicy | None = None,
    vix_level: float | None = None,
    market_snapshot: dict[str, Any] | None = None,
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
        verdict.horizons = _house_horizons(
            [],
            {},
            {},
            strict_quorum=strict_quorum,
            quorum_policy=quorum_policy,
        )
        if apply_risk_overlay:
            verdict.risk_overlay = evaluate_live_alpha_risk_overlay(
                symbol,
                [],
                vix_level=vix_level,
                market_snapshot=market_snapshot,
                generated_at=generated_at,
                policy=risk_overlay_policy,
            )
        if persist:
            await _persist_verdict(db, verdict, user_email, run_id, symbol, [])
        return verdict

    analysts: list[ChiefVerdictAnalystView] = []
    weights: dict[Any, float] = {}
    validation_weights: dict[Any, float] = {}
    card_weights: list[float] = []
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
        val_mult = 0.5 if ("WARN" in validation or "FAIL" in validation) else 1.0
        validation_weights[card.agent_id] = val_mult
        mult = val_mult
        record = hit_rates.get(card.agent_id) if card.agent_id is not None else None
        record_note = "no scored track record yet"
        if record and int(record["n"]) >= 5 and record["hit_rate"] is not None:
            mult *= 0.5 + float(record["hit_rate"])
            record_note = f"hit rate {float(record['hit_rate']):.0%} over {int(record['n'])} scored calls"
        weights[card.agent_id] = mult
        card_weights.append(mult)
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
        verdict = _rule_based_verdict(
            symbol,
            analysts,
            generated_at,
            weights,
            strict_quorum=strict_quorum,
            quorum_policy=quorum_policy,
        )
        verdict.horizon_days = HORIZON_TRADING_DAYS

    if strict_quorum and data and verdict.action in {"BUY", "SELL"}:
        gated = _rule_based_verdict(
            symbol,
            analysts,
            generated_at,
            weights,
            strict_quorum=True,
            quorum_policy=quorum_policy,
        )
        if gated.action != verdict.action:
            if gated.action in {"NO_EDGE", "HOLD"}:
                verdict.action = gated.action
                verdict.conviction = gated.conviction
                verdict.deciding_reason = gated.deciding_reason
            else:
                verdict.action = "NO_EDGE"
                verdict.conviction = 1
                verdict.deciding_reason = (
                    "Directional call conflicted with the quorum-backed analyst bench, so the desk abstains."
                )
            # Clear stale directional forecasts from the overruled LLM BUY/SELL call.
            verdict.target_price = None
            verdict.stop_price = None
            if verdict.action == "NO_EDGE":
                verdict.probability_up = None
                verdict.expected_move_pct = None

    verdict.horizons = _house_horizons(
        fresh_cards,
        agent_names,
        hit_rates,
        horizon_rates,
        strict_quorum=strict_quorum,
        quorum_policy=quorum_policy,
        weights=validation_weights,
    )

    if apply_risk_overlay:
        overlay_views: list[dict[str, Any]] = []
        overlay_weights: dict[Any, float] = {}
        for card, view, card_weight in zip(fresh_cards, analysts, card_weights):
            short_block = (
                card.horizons.get("short")
                if isinstance(getattr(card, "horizons", None), dict)
                and isinstance(card.horizons.get("short"), dict)
                else {}
            )
            if card.agent_id is not None:
                overlay_weights[card.agent_id] = card_weight
            else:
                overlay_weights[view.agent_name] = card_weight
            overlay_views.append({
                "agent_id": view.agent_id,
                "agent_name": view.agent_name,
                "signal": view.signal,
                "conviction": view.conviction,
                "one_line": view.one_line,
                "weight": card_weight,
                "probability_up": short_block.get("probability_up"),
                "expected_move_pct": short_block.get("expected_move_pct"),
                "veto_directional": bool(short_block.get("veto_directional", False)),
            })
        verdict.risk_overlay = evaluate_live_alpha_risk_overlay(
            symbol,
            overlay_views,
            vix_level=vix_level,
            market_snapshot=market_snapshot,
            generated_at=generated_at,
            policy=risk_overlay_policy,
            weights=overlay_weights,
        )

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
