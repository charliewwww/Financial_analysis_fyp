"""Shared horizon and scoring rules for analyst calls and house verdicts.

Every directional call is judged on the next 5 trading sessions (about one
calendar week). A call is only scored once that exact close exists. NEUTRAL
and HOLD use a volatility-adjusted band when we know the stock's typical
5-session range, and a fixed ±2% band otherwise.
"""

from __future__ import annotations

import math
from typing import Any

HORIZON_TRADING_DAYS = 5
# 5 trading sessions are usually 7 calendar days, and longer across holidays.
HORIZON_CALENDAR_DAYS = 7
FRESH_CARD_DAYS = 7
DEFAULT_NEUTRAL_BAND_PCT = 2.0
PROMPT_VERSION = "2026-11-27-h5"
MIN_MEANINGFUL_SAMPLES = 30

_UP = {"BULLISH", "BUY", "LONG"}
_DOWN = {"BEARISH", "SELL", "SHORT", "AVOID"}
_FLAT = {"NEUTRAL", "HOLD"}
_ABSTAIN = {"NO_EDGE", "ABSTAIN", "INSUFFICIENT"}

HORIZON_WINDOWS = {"short": 5, "medium": 63, "long": 252}
_ROLE_WEIGHTS = {
    "value": {"short": 0.5, "medium": 1.0, "long": 3.0},
    "momentum": {"short": 3.0, "medium": 1.0, "long": 0.5},
    "risk": {"short": 1.0, "medium": 3.0, "long": 1.0},
    "supply": {"short": 1.0, "medium": 3.0, "long": 1.0},
}
_STANCE_SCORE = {"BUY": 1.0, "AVOID": -1.0, "HOLD": 0.0}


def _is_finite_real(value: Any) -> bool:
    """True iff value is a real int/float (excluding bool) that is finite (not NaN/Inf)."""
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def benchmark_for(ticker: str) -> str:
    """Index a call is judged against. Hong Kong names use the Hang Seng."""
    return "^HSI" if str(ticker or "").upper().endswith(".HK") else "SPY"


def market_of(ticker: str) -> str:
    return "hk" if str(ticker or "").upper().endswith(".HK") else "us"


def neutral_band(realized_vol_pct: float | None, horizon_days: int = HORIZON_TRADING_DAYS) -> float:
    """NEUTRAL/HOLD is correct inside half a typical move, capped.

    The cap is 3 percent at 5 trading days and scales with the square root
    of the window, so a noisy vol print cannot call an 8 percent drop flat.
    """
    if _is_finite_real(horizon_days) and float(horizon_days) > 0:
        days = max(1, int(horizon_days))
    else:
        days = HORIZON_TRADING_DAYS
    cap = 3.0 * math.sqrt(days / float(HORIZON_TRADING_DAYS))
    if not _is_finite_real(realized_vol_pct) or float(realized_vol_pct) <= 0:
        base = DEFAULT_NEUTRAL_BAND_PCT
    else:
        base = max(0.5, 0.5 * float(realized_vol_pct))
    return round(min(base, cap), 4)


def _role_key(name: str) -> str:
    text = (name or "").lower()
    if "value" in text:
        return "value"
    if "momentum" in text:
        return "momentum"
    if "risk" in text:
        return "risk"
    if "supply" in text:
        return "supply"
    return "other"


def combine_horizon_stances(analysts: list[dict]) -> dict:
    """House call per horizon. Analysts with no stance for that window abstain.

    Value weighs most on long, Momentum on short, Risk and Supply Chain on
    medium. A scored hit rate for that horizon scales the weight. NO_EDGE
    does not vote.
    """
    windows = {
        "short": "5 trading days",
        "medium": "1-3 months",
        "long": "6-12 months",
    }
    out: dict = {}
    for key, days in HORIZON_WINDOWS.items():
        weighted = 0.0
        weight_sum = 0.0
        holds = 0
        votes = 0
        contributors: list[tuple[float, str, str, str, str]] = []
        for analyst in analysts:
            block = (analyst.get("horizons") or {}).get(key) or {}
            stance = str(block.get("stance") or "").strip().upper()
            if stance not in _STANCE_SCORE:
                continue
            name = str(analyst.get("name") or "").strip() or "Analyst"
            role = _role_key(name)
            weight = _ROLE_WEIGHTS.get(role, {}).get(key, 1.0)
            rates = analyst.get("hit_rates") or {}
            hit_rate = rates.get(days)
            if hit_rate is None:
                hit_rate = rates.get(str(days))
            if hit_rate is None:
                hit_rate = analyst.get("hit_rate")
            if _is_finite_real(hit_rate):
                weight *= 0.5 + float(hit_rate)
            weighted += weight * _STANCE_SCORE[stance]
            weight_sum += weight
            votes += 1
            if stance == "HOLD":
                holds += 1
            contributors.append(
                (
                    weight,
                    stance,
                    name,
                    str(block.get("why") or "").strip(),
                    str(block.get("invalidated_if") or "").strip(),
                )
            )
        if weight_sum <= 0 or votes == 0:
            out[key] = {
                "stance": "NO_EDGE",
                "conviction": 1,
                "why": "No analyst stated a call for this horizon.",
                "invalidated_if": "",
                "window": windows[key],
            }
            continue
        score = weighted / weight_sum
        if score > 0.35:
            stance = "BUY"
        elif score < -0.35:
            stance = "AVOID"
        elif holds:
            stance = "HOLD"
        else:
            stance = "NO_EDGE"
        conviction = 2 if abs(score) < 0.6 else 3 if abs(score) < 0.85 else 4
        # Synthesize rationale and invalidation from highest-weighted matching analysts
        aligned = [c for c in contributors if c[1] == stance] or contributors
        aligned.sort(key=lambda row: row[0], reverse=True)
        why_parts = [f"{name}: {reason}" for _w, _s, name, reason, _inv in aligned if reason][:2]
        inv_parts = [inv for _w, _s, _n, _r, inv in aligned if inv][:1]
        out[key] = {
            "stance": stance,
            "conviction": conviction,
            "why": " ".join(why_parts) if why_parts else f"Weighted analyst stances for the {windows[key]} window.",
            "invalidated_if": inv_parts[0] if inv_parts else "The evidence those analysts named stops holding.",
            "window": windows[key],
        }
    return out


def is_directional(direction: str | None) -> bool:
    """True for active directional calls (BULLISH/BUY/BEARISH/SELL/AVOID)."""
    return str(direction or "").strip().upper() in (_UP | _DOWN)


def is_abstain(direction: str | None) -> bool:
    """True when the analyst explicitly abstained (NO_EDGE / ABSTAIN)."""
    return str(direction or "").strip().upper() in _ABSTAIN


def is_flat(direction: str | None) -> bool:
    """True for explicit range-bound calls (NEUTRAL / HOLD)."""
    return str(direction or "").strip().upper() in _FLAT


def is_correct(direction: str | None, change_pct: float, *, band: float = DEFAULT_NEUTRAL_BAND_PCT) -> bool | None:
    """Whether a call matched the realised move.

    Returns None for an abstention (NO_EDGE), an unrecognised direction, or a
    non-finite realised move so corrupt data or sitting out is not counted as a hit.
    """
    if not _is_finite_real(change_pct):
        return None
    resolved_band = (
        float(band) if _is_finite_real(band) and float(band) > 0 else DEFAULT_NEUTRAL_BAND_PCT
    )
    delta = float(change_pct)
    label = str(direction or "").strip().upper()
    if label in _ABSTAIN or not label:
        return None
    if label in _UP:
        return delta > 0
    if label in _DOWN:
        return delta < 0
    if label in _FLAT:
        return abs(delta) < resolved_band
    return None


def directional_breakdown(calls: list[dict]) -> dict:
    """Separate active directional hit rate from range-bound (NEUTRAL/HOLD) and NO_EDGE abstentions.

    Prevents abstentions or over-hedged NEUTRAL calls from distorting true
    directional accuracy while keeping coverage % completely transparent.
    """
    dir_scored = [
        c for c in calls
        if is_directional(c.get("direction")) and c.get("correct") is not None and _is_finite_real(c.get("change_pct"))
    ]
    flat_scored = [
        c for c in calls
        if is_flat(c.get("direction")) and c.get("correct") is not None and _is_finite_real(c.get("change_pct"))
    ]
    abstained = [
        c for c in calls
        if is_abstain(c.get("direction"))
    ]
    dir_n = len(dir_scored)
    dir_hits = sum(1 for c in dir_scored if c["correct"])
    flat_n = len(flat_scored)
    flat_hits = sum(1 for c in flat_scored if c["correct"])
    abstained_n = len(abstained)
    denom = dir_n + flat_n + abstained_n
    w_lo, w_hi = wilson_interval(dir_hits, dir_n) if dir_n else (None, None)
    p_val = binomial_p_value(dir_hits, dir_n) if dir_n else None
    return {
        "directional_scored": dir_n,
        "directional_correct": dir_hits,
        "directional_hit_rate": round(dir_hits / dir_n, 4) if dir_n else None,
        "directional_wilson_low": None if w_lo is None else round(w_lo, 4),
        "directional_wilson_high": None if w_hi is None else round(w_hi, 4),
        "directional_p_value": None if p_val is None else round(p_val, 4),
        "neutral_scored": flat_n,
        "neutral_correct": flat_hits,
        "neutral_hit_rate": round(flat_hits / flat_n, 4) if flat_n else None,
        "abstained": abstained_n,
        "coverage_rate": round(dir_n / denom, 4) if denom else None,
    }


def strategy_return(direction: str | None, change_pct: float) -> float | None:
    """Percent return of following the call. Flat calls earn 0. Abstentions are skipped."""
    if not _is_finite_real(change_pct):
        return None
    delta = float(change_pct)
    label = str(direction or "").strip().upper()
    if label in _ABSTAIN or not label:
        return None
    if label in _UP:
        return delta
    if label in _DOWN:
        return -delta
    if label in _FLAT:
        return 0.0
    return None


def wilson_interval(correct: int, n: int, z: float = 1.96) -> tuple[float, float]:
    """Wilson score interval for a hit rate, as fractions in [0, 1]."""
    if not _is_finite_real(n) or int(n) <= 0:
        return (0.0, 0.0)
    total = int(n)
    c = max(0, min(total, int(correct))) if _is_finite_real(correct) else 0
    z_val = float(z) if _is_finite_real(z) and float(z) >= 0 else 1.96
    p = c / total
    z2 = z_val * z_val
    denom = 1 + z2 / total
    centre = (p + z2 / (2 * total)) / denom
    radicand = max(0.0, (p * (1 - p) + z2 / (4 * total)) / total)
    margin = z_val * math.sqrt(radicand) / denom
    return (max(0.0, centre - margin), min(1.0, centre + margin))


def binomial_p_value(correct: int, n: int, p0: float = 0.5) -> float:
    """Two-sided p-value against a coin-flip (or other) baseline."""
    if n <= 0:
        return 1.0
    try:
        from scipy.stats import binomtest

        return float(binomtest(int(correct), int(n), p0).pvalue)
    except Exception:
        mean = n * p0
        var = n * p0 * (1 - p0)
        if var <= 0:
            return 1.0
        z = (abs(correct - mean) - 0.5) / math.sqrt(var)
        return float(math.erfc(z / math.sqrt(2)))


def brier_score(pairs: list[tuple[float, int]]) -> float | None:
    """Mean squared error of predicted P(up) against the realised up/down outcome."""
    if not pairs:
        return None
    total = 0.0
    for probability, outcome in pairs:
        p = min(1.0, max(0.0, float(probability)))
        total += (p - outcome) ** 2
    return round(total / len(pairs), 4)


def _ranks(values: list[float]) -> list[float]:
    order = sorted(range(len(values)), key=lambda i: values[i])
    ranks = [0.0] * len(values)
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and values[order[j + 1]] == values[order[i]]:
            j += 1
        average = (i + j) / 2 + 1
        for k in range(i, j + 1):
            ranks[order[k]] = average
        i = j + 1
    return ranks


def information_coefficient(predicted: list[float], actual: list[float]) -> float | None:
    """Spearman rank correlation between the expected move and the realised move."""
    n = min(len(predicted), len(actual))
    if n < 3:
        return None
    xs = _ranks(predicted[:n])
    ys = _ranks(actual[:n])
    mean_x = sum(xs) / n
    mean_y = sum(ys) / n
    num = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, ys))
    den_x = math.sqrt(sum((x - mean_x) ** 2 for x in xs))
    den_y = math.sqrt(sum((y - mean_y) ** 2 for y in ys))
    if den_x == 0 or den_y == 0:
        return None
    return round(num / (den_x * den_y), 4)


def median(values: list[float]) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    mid = len(ordered) // 2
    if len(ordered) % 2:
        return round(ordered[mid], 4)
    return round((ordered[mid - 1] + ordered[mid]) / 2, 4)
