"""1-Parameter Platt Temperature Scaling for MarketPulse probability forecasts.

Implements textbook single-scalar logit temperature scaling (Guo et al., ICML
2017):

    p_cal = sigmoid(logit(clip(p_raw, eps, 1 - eps)) / tau),   tau > 0

Properties:
  - Single scalar parameter (lowest-variance, zero-overfit calibration layer).
  - Exact 0.5 fixed point: ``calibrate_probability(0.5, tau) == 0.5`` for all ``tau``.
  - Identity at ``tau == 1.0`` (for all ``p`` in ``[eps, 1 - eps]``).
  - Strictly monotonic in ``p`` and symmetric: ``cal(1 - p, tau) == 1 - cal(p, tau)``.
  - Shrinks extreme probabilities toward ``0.5`` when ``tau > 1.0`` (correcting
    overconfidence) and sharpens when ``tau < 1.0``.
  - Pure-Python stdlib ``math`` only (zero NumPy/SciPy dependencies), strictly
    finite outputs (never emits ``NaN`` or ``Inf``), and bit-identical
    deterministic 1D optimization (log-spaced grid + golden-section search).

Empirical Fit Provenance (Strict Zero-Leakage Protocol)
-------------------------------------------------------
- **Training set (Universe 1 + Universe 2, 2024–2026):**
  ``evals/backtest_results/wave3_track1e_2024_holdout_results.json``,
  ``evals/backtest_results/wave3_track1d_v2val_results.json``,
  ``evals/backtest_results/wave3_track1c_v2val_results.json``, and
  ``evals/backtest_results/wave5_track1f_v3val_results.json``
  (20d: N=142 Alpha-Risk-Overlay, N=271 Calibrated Quorum, N=400 Baseline,
  N=400 Single-LLM; 5d: N=24 / 212 / 400 / 400).
- **Strictly unseen Out-of-Sample test set (Universe 3, Track 1G):**
  ``evals/backtest_results/wave6_track1g_final_exam_results.json``
  (120 unseen cells across 10 disjoint tickers, 0/20 ticker overlap with U1+U2).
- **Fitted scalar (``fit_temperature(..., loss="brier", min_tau=0.5, max_tau=8.0)``):**
  ``tau = 8.0`` (reaches upper bound ``max_tau=8.0`` on all four arms for both
  20d and 5d under Brier and log-loss; U2-only ``wave5_track1f`` Brier interior
  optima are ``5.4920`` (``5.491993``) for Overlay 20d (N=45) and ``2.5939``
  (``2.593946``) for Quorum 20d (N=101)).
- **Honest OOS Track 1G takeaway:** On balanced-base-rate cohorts (Track 1G 5d
  ``y_bar=0.508``; Track 1G 20d Baseline/Single-LLM; and U1->U2 Track 1F 20d
  where Overlay BSS flips ``-0.0353 -> +0.0011`` and ECE drops ``0.1045 -> 0.0036``),
  ``tau = 8.0`` consistently reduces Brier score. On strongly bull-skewed
  Track 1G 20d selective cohorts (Overlay ``y_bar=0.7045``, Quorum ``y_bar=0.6517``),
  raw probabilities (``0.32–0.64``, mean ``0.575``) already beat coin-flip Brier
  (``0.2388`` / ``0.2434``) and are underconfident relative to the realized bull
  drift, so 0.5-anchored shrinkage moves predictions away from ``0.70`` and
  increases OOS Brier (``0.2388 -> 0.2472`` Overlay; ``0.2434 -> 0.2487`` Quorum).
"""

from __future__ import annotations

import math
from typing import Any, Sequence

from app.services.horizon import brier_score, brier_skill_score

DEFAULT_PROB_EPS: float = 1e-4
MIN_TEMPERATURE: float = 0.25
MAX_TEMPERATURE: float = 10.0

# Empirically fitted 1-parameter Platt temperature on Universe 1 + Universe 2
# (2024–2026: wave3_track1e, wave3_track1d, wave3_track1c, wave5_track1f;
# strictly zero overlap with Track 1G wave6_track1g_final_exam_results.json).
# Under fit_temperature(..., loss="brier", min_tau=0.5, max_tau=8.0), all four
# arms (Alpha-Risk-Overlay, Quorum, Baseline, Single-LLM) hit max_tau = 8.0 on
# both 20d and 5d horizons. See module docstring for full OOS Track 1G caveats.
EMPIRICAL_HELIUM_20D_TEMPERATURE: float = 8.0
EMPIRICAL_HELIUM_5D_TEMPERATURE: float = 8.0

_VALID_LOSSES = frozenset({"brier", "log_loss"})
_LOG_LOSS_EPS: float = 1e-12
_GRID_STEPS: int = 200
_GOLDEN_ITERS: int = 64
_GOLDEN_RATIO: float = (math.sqrt(5.0) - 1.0) / 2.0


def _is_finite_number(value: Any) -> bool:
    """True iff ``value`` is a finite real int/float (excluding ``bool``)."""
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(float(value))
    )


def _normalize_zero(value: float) -> float:
    return 0.0 if value == 0.0 else value


def _round_metric(value: float | None, digits: int = 4) -> float | None:
    if value is None or not math.isfinite(value):
        return None
    return _normalize_zero(round(float(value), digits))


def _validate_eps(eps: Any) -> float:
    if not _is_finite_number(eps):
        raise ValueError(f"eps must be a finite number in (0, 0.5), got {eps!r}")
    val = float(eps)
    if not (0.0 < val < 0.5):
        raise ValueError(f"eps must lie strictly in (0, 0.5), got {eps!r}")
    return val


def _validate_temperature(temperature: Any) -> float:
    if not _is_finite_number(temperature):
        raise ValueError(
            f"temperature must be a finite positive number, got {temperature!r}"
        )
    tau = float(temperature)
    if tau <= 0.0:
        raise ValueError(f"temperature must be strictly positive, got {temperature!r}")
    return max(MIN_TEMPERATURE, min(MAX_TEMPERATURE, tau))


def _sigmoid(z: float) -> float:
    """Overflow-safe logistic sigmoid returning a strictly finite float in [0, 1]."""
    if z >= 0.0:
        ez = math.exp(-z)
        return 1.0 / (1.0 + ez)
    ez = math.exp(z)
    return ez / (1.0 + ez)


def calibrate_probability(
    prob: float | None,
    temperature: float = 1.0,
    *,
    eps: float = DEFAULT_PROB_EPS,
) -> float | None:
    """Apply 1-parameter Platt temperature scaling to a single probability.

    Computes ``sigmoid(logit(clip(prob, eps, 1 - eps)) / tau)`` where ``tau`` is
    clamped into ``[MIN_TEMPERATURE, MAX_TEMPERATURE]``.

    Returns ``None`` when ``prob`` is ``None``, a ``bool``, non-numeric, or
    non-finite (``NaN`` / ``Inf``). Raises ``ValueError`` for invalid
    ``temperature`` (non-finite, ``bool``, or ``<= 0``) or ``eps`` outside
    ``(0, 0.5)``.
    """
    tau = _validate_temperature(temperature)
    eps_val = _validate_eps(eps)

    if prob is None or isinstance(prob, bool):
        return None
    try:
        raw = float(prob)
    except (TypeError, ValueError, OverflowError):
        return None
    if not math.isfinite(raw):
        return None

    clamped = min(1.0 - eps_val, max(eps_val, raw))
    if clamped == 0.5:
        return 0.5
    if tau == 1.0:
        return clamped

    logit = math.log(clamped / (1.0 - clamped))
    return _sigmoid(logit / tau)


def _clean_pairs(
    probs: Sequence[Any],
    outcomes: Sequence[Any],
) -> list[tuple[float, int]]:
    """Validate and filter ``(prob, y)`` pairs into finite ``(float in [0,1], 0|1)``."""
    if len(probs) != len(outcomes):
        raise ValueError(
            f"probs and outcomes must have the same length ({len(probs)} != {len(outcomes)})"
        )
    cleaned: list[tuple[float, int]] = []
    for raw_p, raw_y in zip(probs, outcomes):
        if raw_p is None or isinstance(raw_p, bool):
            continue
        try:
            p = float(raw_p)
        except (TypeError, ValueError, OverflowError):
            continue
        if not math.isfinite(p):
            continue

        if raw_y is None:
            continue
        if isinstance(raw_y, bool):
            y = 1 if raw_y else 0
        elif isinstance(raw_y, (int, float)) and math.isfinite(float(raw_y)):
            yf = float(raw_y)
            if yf == 0.0:
                y = 0
            elif yf == 1.0:
                y = 1
            else:
                continue
        else:
            continue

        cleaned.append((min(1.0, max(0.0, p)), y))
    return cleaned


def _split_pairs(pairs: Sequence[tuple[Any, Any]]) -> tuple[list[Any], list[Any]]:
    probs: list[Any] = []
    outcomes: list[Any] = []
    for item in pairs:
        if not isinstance(item, (tuple, list)) or len(item) != 2:
            raise ValueError(
                f"Each calibration pair must be a 2-element (prob, outcome) tuple, got {item!r}"
            )
        probs.append(item[0])
        outcomes.append(item[1])
    return probs, outcomes


def binary_log_loss(
    pairs: Sequence[tuple[float, int]],
    *,
    eps: float = _LOG_LOSS_EPS,
) -> float | None:
    """Mean binary cross-entropy (natural log-loss) over ``(prob, y)`` pairs."""
    if not pairs:
        return None
    eps_val = _validate_eps(eps)
    total = 0.0
    count = 0
    for raw_p, raw_y in pairs:
        if not _is_finite_number(raw_p):
            continue
        if isinstance(raw_y, bool):
            y = 1 if raw_y else 0
        elif _is_finite_number(raw_y) and float(raw_y) in (0.0, 1.0):
            y = int(raw_y)
        else:
            continue
        p = min(1.0 - eps_val, max(eps_val, float(raw_p)))
        total += -(y * math.log(p) + (1 - y) * math.log(1.0 - p))
        count += 1
    if count == 0:
        return None
    return _round_metric(total / count, 4)


def expected_calibration_error(
    pairs: Sequence[tuple[float, int]],
    *,
    n_bins: int = 10,
) -> float | None:
    """Equal-width Expected Calibration Error (Guo et al., ICML 2017).

    Partitions ``[0, 1]`` into ``n_bins`` equal-width bins and returns
    ``sum_m (|B_m| / N) * |avg_p(B_m) - avg_y(B_m)|`` rounded to 4 decimals.
    """
    if not isinstance(n_bins, int) or isinstance(n_bins, bool) or n_bins < 1:
        raise ValueError(f"n_bins must be a positive integer, got {n_bins!r}")
    if not pairs:
        return None

    clean: list[tuple[float, int]] = []
    for raw_p, raw_y in pairs:
        if not _is_finite_number(raw_p):
            continue
        if isinstance(raw_y, bool):
            y = 1 if raw_y else 0
        elif _is_finite_number(raw_y) and float(raw_y) in (0.0, 1.0):
            y = int(raw_y)
        else:
            continue
        clean.append((min(1.0, max(0.0, float(raw_p))), y))

    n = len(clean)
    if n == 0:
        return None

    buckets: list[list[tuple[float, int]]] = [[] for _ in range(n_bins)]
    for p, y in clean:
        idx = min(n_bins - 1, int(p * n_bins))
        buckets[idx].append((p, y))

    ece = 0.0
    for bucket in buckets:
        bn = len(bucket)
        if bn == 0:
            continue
        avg_p = sum(p for p, _ in bucket) / bn
        avg_y = sum(y for _, y in bucket) / bn
        ece += (bn / float(n)) * abs(avg_p - avg_y)
    return _round_metric(ece, 4)


def _compute_metrics(
    pairs: list[tuple[float, int]],
    *,
    n_bins: int = 10,
) -> dict[str, float | None]:
    if not pairs:
        return {
            "brier": None,
            "bss": None,
            "ece": None,
            "log_loss": None,
            "base_rate": None,
        }
    base_rate = sum(y for _, y in pairs) / float(len(pairs))
    return {
        "brier": brier_score(pairs),
        "bss": brier_skill_score(pairs),
        "ece": expected_calibration_error(pairs, n_bins=n_bins),
        "log_loss": binary_log_loss(pairs),
        "base_rate": _round_metric(base_rate, 4),
    }


def _unrounded_loss(
    logits_and_outcomes: list[tuple[float, int]],
    tau: float,
    loss_name: str,
) -> float:
    """Continuous unrounded objective for deterministic 1D temperature search."""
    n = float(len(logits_and_outcomes))
    if loss_name == "brier":
        total = 0.0
        for logit, y in logits_and_outcomes:
            p = 0.5 if logit == 0.0 else _sigmoid(logit / tau)
            diff = p - y
            total += diff * diff
        return total / n

    # Binary log-loss
    total = 0.0
    for logit, y in logits_and_outcomes:
        p = 0.5 if logit == 0.0 else _sigmoid(logit / tau)
        p = min(1.0 - _LOG_LOSS_EPS, max(_LOG_LOSS_EPS, p))
        total += -(y * math.log(p) + (1 - y) * math.log(1.0 - p))
    return total / n


def fit_temperature(
    probs: Sequence[float | None],
    outcomes: Sequence[int | bool],
    *,
    loss: str = "brier",
    min_tau: float = 0.5,
    max_tau: float = 8.0,
    eps: float = DEFAULT_PROB_EPS,
    n_bins: int = 10,
) -> dict[str, Any]:
    """Fit 1-parameter Platt temperature ``tau`` minimizing Brier or binary log-loss.

    Uses deterministic log-spaced coarse grid search (200 steps) followed by
    64-iteration golden-section refinement around the best bracket, plus exact
    endpoint/identity checks for bit-identical reproducibility with zero SciPy
    or NumPy dependency.
    """
    loss_name = str(loss or "").strip().lower()
    if loss_name not in _VALID_LOSSES:
        raise ValueError(
            f"Unsupported loss {loss!r}; expected one of {sorted(_VALID_LOSSES)}"
        )
    eps_val = _validate_eps(eps)
    if not isinstance(n_bins, int) or isinstance(n_bins, bool) or n_bins < 1:
        raise ValueError(f"n_bins must be a positive integer, got {n_bins!r}")

    if not _is_finite_number(min_tau) or not _is_finite_number(max_tau):
        raise ValueError("min_tau and max_tau must be finite positive numbers")
    raw_lo = float(min_tau)
    raw_hi = float(max_tau)
    if raw_lo <= 0.0 or raw_hi <= 0.0 or raw_lo > raw_hi:
        raise ValueError(
            f"Invalid temperature bounds: require 0 < min_tau <= max_tau, got [{min_tau!r}, {max_tau!r}]"
        )
    lo = max(MIN_TEMPERATURE, min(MAX_TEMPERATURE, raw_lo))
    hi = max(MIN_TEMPERATURE, min(MAX_TEMPERATURE, raw_hi))
    if lo > hi:
        lo, hi = hi, lo

    clean = _clean_pairs(probs, outcomes)
    n = len(clean)
    if n == 0:
        default_tau = 1.0 if lo <= 1.0 <= hi else round(lo, 6)
        return {
            "temperature": default_tau,
            "n": 0,
            "loss": loss_name,
            "raw_brier": None,
            "cal_brier": None,
            "raw_bss": None,
            "cal_bss": None,
            "raw_ece": None,
            "cal_ece": None,
            "raw_log_loss": None,
            "cal_log_loss": None,
            "base_rate": None,
        }

    logits_and_outcomes: list[tuple[float, int]] = []
    any_nonzero_logit = False
    for p, y in clean:
        pc = min(1.0 - eps_val, max(eps_val, p))
        logit = 0.0 if pc == 0.5 else math.log(pc / (1.0 - pc))
        if logit != 0.0:
            any_nonzero_logit = True
        logits_and_outcomes.append((logit, y))

    if not any_nonzero_logit or abs(hi - lo) <= 1e-12:
        best_tau = 1.0 if (not any_nonzero_logit and lo <= 1.0 <= hi) else lo
    else:
        log_lo = math.log(lo)
        log_hi = math.log(hi)
        grid = [
            math.exp(log_lo + (log_hi - log_lo) * i / _GRID_STEPS)
            for i in range(_GRID_STEPS + 1)
        ]
        grid[0] = lo
        grid[-1] = hi

        grid_vals = [_unrounded_loss(logits_and_outcomes, t, loss_name) for t in grid]
        best_idx = 0
        best_val = grid_vals[0]
        for idx in range(1, len(grid)):
            if grid_vals[idx] < best_val:
                best_val = grid_vals[idx]
                best_idx = idx

        a = grid[max(0, best_idx - 1)]
        b = grid[min(len(grid) - 1, best_idx + 1)]
        c = b - _GOLDEN_RATIO * (b - a)
        d = a + _GOLDEN_RATIO * (b - a)
        fc = _unrounded_loss(logits_and_outcomes, c, loss_name)
        fd = _unrounded_loss(logits_and_outcomes, d, loss_name)
        for _ in range(_GOLDEN_ITERS):
            if fc < fd:
                b, d, fd = d, c, fc
                c = b - _GOLDEN_RATIO * (b - a)
                fc = _unrounded_loss(logits_and_outcomes, c, loss_name)
            else:
                a, c, fc = c, d, fd
                d = a + _GOLDEN_RATIO * (b - a)
                fd = _unrounded_loss(logits_and_outcomes, d, loss_name)

        mid = 0.5 * (a + b)
        candidates: list[float] = [mid, lo, hi]
        if lo <= 1.0 <= hi:
            candidates.append(1.0)

        best_tau = mid
        best_loss = _unrounded_loss(logits_and_outcomes, mid, loss_name)
        for cand in candidates[1:]:
            val = _unrounded_loss(logits_and_outcomes, cand, loss_name)
            if val < best_loss - 1e-15:
                best_loss = val
                best_tau = cand
            elif abs(val - best_loss) <= 1e-15 and abs(cand - 1.0) < abs(best_tau - 1.0):
                best_tau = cand

    fitted_tau = round(max(lo, min(hi, best_tau)), 6)
    cal_pairs = [
        (float(calibrate_probability(p, fitted_tau, eps=eps_val)), y)  # type: ignore[arg-type]
        for p, y in clean
    ]

    raw_m = _compute_metrics(clean, n_bins=n_bins)
    cal_m = _compute_metrics(cal_pairs, n_bins=n_bins)

    return {
        "temperature": fitted_tau,
        "n": n,
        "loss": loss_name,
        "raw_brier": raw_m["brier"],
        "cal_brier": cal_m["brier"],
        "raw_bss": raw_m["bss"],
        "cal_bss": cal_m["bss"],
        "raw_ece": raw_m["ece"],
        "cal_ece": cal_m["ece"],
        "raw_log_loss": raw_m["log_loss"],
        "cal_log_loss": cal_m["log_loss"],
        "base_rate": raw_m["base_rate"],
    }


def _metric_delta(cal_val: float | None, raw_val: float | None) -> float | None:
    if cal_val is None or raw_val is None:
        return None
    return _round_metric(cal_val - raw_val, 4)


def evaluate_oos_calibration(
    train_pairs: Sequence[tuple[float | None, int | bool]],
    test_pairs: Sequence[tuple[float | None, int | bool]],
    *,
    loss: str = "brier",
    min_tau: float = 0.5,
    max_tau: float = 8.0,
    eps: float = DEFAULT_PROB_EPS,
    n_bins: int = 10,
) -> dict[str, Any]:
    """Strictly zero-leakage Out-of-Sample evaluation of 1-parameter temperature scaling.

    Fits scalar ``tau`` STRICTLY on ``train_pairs``, freezes ``tau``, and
    evaluates Raw vs Calibrated ``brier``, ``bss``, ``ece``, ``log_loss``, and
    exact deltas (``calibrated - raw``: negative ``brier_delta`` / ``ece_delta``
    / ``log_loss_delta`` and positive ``bss_delta`` indicate improvement)
    strictly on ``test_pairs``.
    """
    tr_probs, tr_outcomes = _split_pairs(train_pairs)
    te_probs, te_outcomes = _split_pairs(test_pairs)

    train_fit = fit_temperature(
        tr_probs,
        tr_outcomes,
        loss=loss,
        min_tau=min_tau,
        max_tau=max_tau,
        eps=eps,
        n_bins=n_bins,
    )
    frozen_tau = float(train_fit["temperature"])

    clean_test = _clean_pairs(te_probs, te_outcomes)
    cal_test = [
        (float(calibrate_probability(p, frozen_tau, eps=eps)), y)  # type: ignore[arg-type]
        for p, y in clean_test
    ]

    raw_m = _compute_metrics(clean_test, n_bins=n_bins)
    cal_m = _compute_metrics(cal_test, n_bins=n_bins)

    brier_delta = _metric_delta(cal_m["brier"], raw_m["brier"])
    bss_delta = _metric_delta(cal_m["bss"], raw_m["bss"])
    ece_delta = _metric_delta(cal_m["ece"], raw_m["ece"])
    log_loss_delta = _metric_delta(cal_m["log_loss"], raw_m["log_loss"])

    return {
        "temperature": frozen_tau,
        "loss": train_fit["loss"],
        "train_n": int(train_fit["n"]),
        "test_n": len(clean_test),
        "test_base_rate": raw_m["base_rate"],
        "raw_brier": raw_m["brier"],
        "cal_brier": cal_m["brier"],
        "brier_delta": brier_delta,
        "raw_bss": raw_m["bss"],
        "cal_bss": cal_m["bss"],
        "bss_delta": bss_delta,
        "raw_ece": raw_m["ece"],
        "cal_ece": cal_m["ece"],
        "ece_delta": ece_delta,
        "raw_log_loss": raw_m["log_loss"],
        "cal_log_loss": cal_m["log_loss"],
        "log_loss_delta": log_loss_delta,
        "raw": raw_m,
        "calibrated": cal_m,
        "train": train_fit,
    }
