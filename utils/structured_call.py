"""Pull a machine-readable decision out of an analyst's write-up.

Analysts are asked for a fenced JSON block. When that block is missing or
incomplete, callers fall back to the prose signal so a call can still be scored.
"""

from __future__ import annotations

import json
import re
from typing import Any

_FENCE_RE = re.compile(r"```(?:json)?\s*(\{.*?\})\s*```", re.DOTALL | re.IGNORECASE)
_SIGNALS = {"BULLISH", "BEARISH", "NEUTRAL", "NO_EDGE"}
_SIGNAL_ALIASES = {
    "ABSTAIN": "NO_EDGE",
    "INSUFFICIENT": "NO_EDGE",
    "NO EDGE": "NO_EDGE",
    "NO-EDGE": "NO_EDGE",
}


def _object_from_text(text: str) -> dict[str, Any]:
    if not text:
        return {}
    match = _FENCE_RE.search(text)
    blob = match.group(1) if match else ""
    if not blob:
        start = text.rfind("{")
        end = text.rfind("}")
        if start >= 0 and end > start:
            blob = text[start : end + 1]
    if not blob:
        return {}
    try:
        parsed = json.loads(blob)
    except json.JSONDecodeError:
        return {}
    return parsed if isinstance(parsed, dict) else {}


def _clip_unit(value: Any) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if number > 1 and number <= 100:
        number = number / 100.0
    if number < 0 or number > 1:
        return None
    return round(number, 4)


def _optional_float(value: Any) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if number != number:  # NaN
        return None
    return number


def extract_structured_call(text: str) -> dict[str, Any]:
    """Return signal, conviction, probability and horizon fields, or {}."""
    raw = _object_from_text(text or "")
    if not raw:
        return {}
    signal = str(raw.get("signal") or raw.get("direction") or "").strip().upper()
    signal = _SIGNAL_ALIASES.get(signal, signal)
    if signal not in _SIGNALS:
        signal = ""
    conviction = raw.get("conviction")
    try:
        conviction_n = int(round(float(conviction)))
        conviction_n = max(1, min(5, conviction_n))
    except (TypeError, ValueError):
        conviction_n = None
    horizon = raw.get("horizon_days")
    try:
        horizon_n = int(horizon) if horizon is not None else None
    except (TypeError, ValueError):
        horizon_n = None
    result: dict[str, Any] = {}
    if signal:
        result["signal"] = signal
    if conviction_n is not None:
        result["conviction"] = conviction_n
    probability = _clip_unit(raw.get("probability_up"))
    if probability is not None:
        result["probability_up"] = probability
    expected = _optional_float(raw.get("expected_move_pct"))
    if expected is not None:
        result["expected_move_pct"] = expected
    if horizon_n is not None and horizon_n > 0:
        result["horizon_days"] = horizon_n
    catalyst = str(raw.get("catalyst") or "").strip()
    risk = str(raw.get("risk") or "").strip()
    if catalyst:
        result["catalyst"] = catalyst
    if risk:
        result["risk"] = risk
    invalidation = _optional_float(raw.get("invalidation_price"))
    if invalidation is not None and invalidation > 0:
        result["invalidation_price"] = invalidation
    horizons = extract_horizons(text)
    if horizons:
        result["horizons"] = horizons
    return result


_STANCES = {"BUY", "HOLD", "AVOID", "NO_EDGE"}
_HORIZON_KEYS = ("short", "medium", "long")


def extract_horizons(text: str) -> dict[str, Any]:
    """Three stances from the decision JSON, or {} when the block is absent."""
    raw = _object_from_text(text or "")
    block = raw.get("horizons") if isinstance(raw, dict) else None
    if not isinstance(block, dict):
        return {}
    out: dict[str, Any] = {}
    for key in _HORIZON_KEYS:
        item = block.get(key)
        if not isinstance(item, dict):
            continue
        stance = str(item.get("stance") or "").strip().upper()
        if stance not in _STANCES:
            continue
        try:
            conviction = int(round(float(item.get("conviction"))))
            conviction = max(1, min(5, conviction))
        except (TypeError, ValueError):
            conviction = 1
        out[key] = {
            "stance": stance,
            "conviction": conviction,
            "why": str(item.get("why") or "").strip(),
            "invalidated_if": str(item.get("invalidated_if") or "").strip(),
            "window": str(item.get("window") or "").strip(),
        }
    return out


def midpoint_pct(text: str | None) -> float | None:
    """Midpoint of a range such as '+3% to +7%' or a single '-2.5%'."""
    if not text:
        return None
    nums = re.findall(r"[-+]?\d+(?:\.\d+)?", str(text))
    if not nums:
        return None
    values = [float(n) for n in nums[:2]]
    return round(sum(values) / len(values), 4)
