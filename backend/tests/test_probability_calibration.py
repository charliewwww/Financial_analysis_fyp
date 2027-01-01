"""Comprehensive unit & invariant tests for 1-parameter Platt temperature scaling
and its additive hook inside ``evaluate_live_alpha_risk_overlay``.
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path
from typing import Any

import pytest

_BACKEND_DIR = str(Path(__file__).resolve().parents[1])
if _BACKEND_DIR not in sys.path:
    sys.path.insert(0, _BACKEND_DIR)

from app.services.chief_strategist import evaluate_live_alpha_risk_overlay  # noqa: E402
from app.services.horizon import brier_score, brier_skill_score  # noqa: E402
from app.services.probability_calibration import (  # noqa: E402
    DEFAULT_PROB_EPS,
    EMPIRICAL_HELIUM_5D_TEMPERATURE,
    EMPIRICAL_HELIUM_20D_TEMPERATURE,
    MAX_TEMPERATURE,
    MIN_TEMPERATURE,
    binary_log_loss,
    calibrate_probability,
    evaluate_oos_calibration,
    expected_calibration_error,
    fit_temperature,
)

TS = "2026-06-26T00:00:00+00:00"


def _assert_json_safe(obj: Any) -> None:
    dumped = json.dumps(obj, allow_nan=False)
    assert isinstance(dumped, str) and len(dumped) > 0


def _sigmoid(z: float) -> float:
    if z >= 0.0:
        return 1.0 / (1.0 + math.exp(-z))
    ez = math.exp(z)
    return ez / (1.0 + ez)


def _build_overconfident_synthetic_dataset(
    *,
    tau_true: float = 3.0,
    copies: int = 20,
) -> list[tuple[float, int]]:
    """Deterministic synthetic dataset where raw probabilities are overconfident
    by exact logit factor ``tau_true``: ``logit(p_raw) = tau_true * logit(p_true)``.
    Exact empirical frequencies match ``p_true`` so MLE/Brier recovers ``tau_true``.
    """
    # Exact rational true probabilities with exact integer positive counts per group
    spec = (
        (0.30, 3, 10),
        (0.40, 4, 10),
        (0.60, 6, 10),
        (0.70, 7, 10),
    )
    pairs: list[tuple[float, int]] = []
    for p_true, pos, denom in spec:
        raw_logit = tau_true * math.log(p_true / (1.0 - p_true))
        p_raw = _sigmoid(raw_logit)
        for _ in range(copies):
            for _ in range(pos):
                pairs.append((p_raw, 1))
            for _ in range(denom - pos):
                pairs.append((p_raw, 0))
    return pairs


# ── 1. Core calibrate_probability Mathematical Invariants ────────────


class TestCalibrateProbabilityInvariants:
    def test_identity_at_unit_temperature_and_eps_clamping(self) -> None:
        for p in (0.01, 0.15, 0.37, 0.5, 0.63, 0.85, 0.99):
            assert calibrate_probability(p, 1.0) == pytest.approx(p, abs=1e-15)
        # Boundary probabilities clamp cleanly into [eps, 1 - eps]
        assert calibrate_probability(0.0, 1.0) == pytest.approx(DEFAULT_PROB_EPS, abs=1e-15)
        assert calibrate_probability(1.0, 1.0) == pytest.approx(1.0 - DEFAULT_PROB_EPS, abs=1e-15)
        assert calibrate_probability(-0.5, 1.0) == pytest.approx(DEFAULT_PROB_EPS, abs=1e-15)
        assert calibrate_probability(1.5, 1.0) == pytest.approx(1.0 - DEFAULT_PROB_EPS, abs=1e-15)

    def test_fixed_point_at_half_for_all_temperatures(self) -> None:
        for tau in (MIN_TEMPERATURE, 0.5, 1.0, 1.75, 3.0, 8.0, MAX_TEMPERATURE):
            assert calibrate_probability(0.5, tau) == 0.5

    def test_strict_monotonicity_in_probability(self) -> None:
        grid = [i / 100.0 for i in range(1, 100)]
        for tau in (0.4, 1.0, 2.0, 5.0, 10.0):
            calibrated = [calibrate_probability(p, tau) for p in grid]
            assert all(c is not None and math.isfinite(c) for c in calibrated)
            for left, right in zip(calibrated, calibrated[1:]):
                assert left < right  # type: ignore[operator]

    def test_exact_symmetry_around_half(self) -> None:
        for tau in (0.3, 0.75, 1.0, 2.25, 6.5, 10.0):
            for p in (0.05, 0.18, 0.33, 0.49, 0.5, 0.72, 0.91):
                lhs = calibrate_probability(1.0 - p, tau)
                rhs = 1.0 - calibrate_probability(p, tau)  # type: ignore[operator]
                assert lhs == pytest.approx(rhs, abs=1e-12)

    def test_shrinkage_for_tau_gt_one_and_sharpening_for_tau_lt_one(self) -> None:
        for p_hi in (0.60, 0.75, 0.90):
            p_sharp = calibrate_probability(p_hi, 0.5)
            p_id = calibrate_probability(p_hi, 1.0)
            p_mild = calibrate_probability(p_hi, 2.0)
            p_strong = calibrate_probability(p_hi, 6.0)
            assert p_sharp is not None and p_id is not None
            assert p_mild is not None and p_strong is not None
            assert 0.5 < p_strong < p_mild < p_id < p_sharp < 1.0

        for p_lo in (0.40, 0.25, 0.10):
            p_sharp = calibrate_probability(p_lo, 0.5)
            p_id = calibrate_probability(p_lo, 1.0)
            p_mild = calibrate_probability(p_lo, 2.0)
            p_strong = calibrate_probability(p_lo, 6.0)
            assert p_sharp is not None and p_id is not None
            assert p_mild is not None and p_strong is not None
            assert 0.0 < p_sharp < p_id < p_mild < p_strong < 0.5

    def test_temperature_clamping_to_min_and_max_bounds(self) -> None:
        assert calibrate_probability(0.8, 0.05) == calibrate_probability(0.8, MIN_TEMPERATURE)
        assert calibrate_probability(0.8, 50.0) == calibrate_probability(0.8, MAX_TEMPERATURE)
        for extreme_p in (0.0, 1.0):
            for extreme_tau in (0.01, 100.0):
                val = calibrate_probability(extreme_p, extreme_tau)
                assert val is not None and math.isfinite(val) and 0.0 <= val <= 1.0

    def test_none_nan_inf_bool_and_invalid_hyperparameters(self) -> None:
        for bad_prob in (None, True, False, float("nan"), float("inf"), float("-inf"), "0.6a"):
            assert calibrate_probability(bad_prob, 2.0) is None  # type: ignore[arg-type]

        for bad_tau in (0.0, -1.0, float("nan"), float("inf"), float("-inf"), True, False, None, "2.0"):
            with pytest.raises(ValueError):
                calibrate_probability(0.7, bad_tau)  # type: ignore[arg-type]

        for bad_eps in (0.0, -1e-4, 0.5, 0.9, float("nan"), float("inf"), True):
            with pytest.raises(ValueError):
                calibrate_probability(0.7, 2.0, eps=bad_eps)  # type: ignore[arg-type]


# ── 2. Metric Helpers & fit_temperature Recovery / Determinism ───────


class TestFitTemperatureAndMetrics:
    def test_synthetic_overconfident_recovery_flips_negative_bss_positive(self) -> None:
        pairs = _build_overconfident_synthetic_dataset(tau_true=3.0, copies=20)
        probs = [p for p, _ in pairs]
        outcomes = [y for _, y in pairs]

        fit = fit_temperature(probs, outcomes, loss="brier", min_tau=0.5, max_tau=8.0)
        assert fit["n"] == len(pairs)
        assert fit["loss"] == "brier"
        assert fit["base_rate"] == pytest.approx(0.5, abs=1e-4)
        # Raw overconfident predictions have negative BSS (> 0.25 Brier)
        assert fit["raw_brier"] > 0.25
        assert fit["raw_bss"] < 0.0
        # Fitted temperature accurately recovers tau_true = 3.0
        assert fit["temperature"] == pytest.approx(3.0, abs=0.05)
        # Calibrated predictions achieve strictly lower Brier, lower ECE, and POSITIVE BSS
        assert fit["cal_brier"] < fit["raw_brier"]
        assert fit["cal_bss"] > 0.0
        assert fit["cal_ece"] < fit["raw_ece"]
        assert fit["cal_ece"] < 0.01
        assert fit["cal_log_loss"] < fit["raw_log_loss"]
        _assert_json_safe(fit)

    def test_synthetic_log_loss_fit_recovers_exact_temperature(self) -> None:
        pairs = _build_overconfident_synthetic_dataset(tau_true=2.5, copies=15)
        probs = [p for p, _ in pairs]
        outcomes = [y for _, y in pairs]

        fit = fit_temperature(probs, outcomes, loss="log_loss", min_tau=0.5, max_tau=8.0)
        assert fit["loss"] == "log_loss"
        assert fit["temperature"] == pytest.approx(2.5, abs=0.02)
        assert fit["cal_log_loss"] < fit["raw_log_loss"]
        assert fit["cal_brier"] < fit["raw_brier"]
        assert fit["cal_bss"] > 0.0
        _assert_json_safe(fit)

    def test_fit_temperature_bit_identical_determinism(self) -> None:
        pairs = _build_overconfident_synthetic_dataset(tau_true=2.75, copies=10)
        probs = [p for p, _ in pairs]
        outcomes = [y for _, y in pairs]

        first = fit_temperature(probs, outcomes, loss="brier")
        second = fit_temperature(probs, outcomes, loss="brier")
        assert first == second

        first_ll = fit_temperature(probs, outcomes, loss="log_loss")
        second_ll = fit_temperature(probs, outcomes, loss="log_loss")
        assert first_ll == second_ll

    def test_fit_temperature_matches_horizon_brier_and_bss_exactly(self) -> None:
        probs = [0.82, 0.78, 0.65, 0.35, 0.22, 0.18, 0.74, 0.29, 0.61, 0.41]
        outcomes = [1, 0, 1, 1, 0, 0, 1, 0, 0, 1]

        fit = fit_temperature(probs, outcomes, loss="brier")
        raw_pairs = list(zip(probs, outcomes))
        cal_pairs = [
            (calibrate_probability(p, fit["temperature"]), y)  # type: ignore[misc]
            for p, y in raw_pairs
        ]
        assert fit["raw_brier"] == brier_score(raw_pairs)
        assert fit["raw_bss"] == brier_skill_score(raw_pairs)
        assert fit["cal_brier"] == brier_score(cal_pairs)  # type: ignore[arg-type]
        assert fit["cal_bss"] == brier_skill_score(cal_pairs)  # type: ignore[arg-type]

    def test_fit_temperature_empty_degenerate_and_dirty_inputs(self) -> None:
        # Empty input returns safe identity fallback
        empty = fit_temperature([], [])
        assert empty["n"] == 0
        assert empty["temperature"] == 1.0
        assert empty["raw_brier"] is None
        assert empty["cal_bss"] is None
        _assert_json_safe(empty)

        # Degenerate all-0.5 probabilities keep identity tau=1.0
        flat = fit_temperature([0.5, 0.5, 0.5, 0.5], [True, False, True, False])
        assert flat["n"] == 4
        assert flat["temperature"] == 1.0
        assert flat["raw_brier"] == pytest.approx(0.25)
        assert flat["cal_brier"] == pytest.approx(0.25)

        # Dirty probabilities & invalid outcomes filtered; bool outcomes accepted
        dirty = fit_temperature(
            [0.8, None, True, float("nan"), float("inf"), 0.2, 0.7],  # type: ignore[list-item]
            [True, 1, 0, 1, 0, False, 2],  # 2 is invalid non-binary outcome
        )
        assert dirty["n"] == 2
        _assert_json_safe(dirty)

        # Validation errors
        with pytest.raises(ValueError):
            fit_temperature([0.6, 0.7], [1])
        with pytest.raises(ValueError):
            fit_temperature([0.6], [1], loss="mse")
        with pytest.raises(ValueError):
            fit_temperature([0.6], [1], min_tau=5.0, max_tau=2.0)
        with pytest.raises(ValueError):
            fit_temperature([0.6], [1], min_tau=0.0, max_tau=4.0)

    def test_ece_and_binary_log_loss_invariants(self) -> None:
        # Perfectly calibrated bins -> ECE == 0.0
        perfect = [(0.2, 0)] * 4 + [(0.2, 1)] * 1 + [(0.8, 1)] * 4 + [(0.8, 0)] * 1
        assert expected_calibration_error(perfect, n_bins=10) == 0.0

        # Maximally miscalibrated -> ECE == 1.0
        worst = [(1.0, 0), (0.0, 1)]
        assert expected_calibration_error(worst, n_bins=10) == 1.0

        # Empty returns None
        assert expected_calibration_error([]) is None
        assert binary_log_loss([]) is None

        # Extreme 0/1 probabilities remain strictly finite in log_loss
        ll_extreme = binary_log_loss([(0.0, 1), (1.0, 0)])
        assert ll_extreme is not None and math.isfinite(ll_extreme) and ll_extreme > 10.0

        with pytest.raises(ValueError):
            expected_calibration_error(perfect, n_bins=0)
        with pytest.raises(ValueError):
            expected_calibration_error(perfect, n_bins=True)  # type: ignore[arg-type]


# ── 3. Strictly Out-of-Sample Evaluation & Provenance Constants ──────


class TestEvaluateOosCalibration:
    def test_strict_train_test_isolation_zero_leakage_and_oos_improvement(self) -> None:
        train_pairs = _build_overconfident_synthetic_dataset(tau_true=3.0, copies=15)
        test_pairs = _build_overconfident_synthetic_dataset(tau_true=3.0, copies=10)
        # Inverted test outcomes MUST NOT change the fitted temperature at all
        flipped_test_pairs = [(p, 1 - y) for p, y in test_pairs]

        oos_good = evaluate_oos_calibration(train_pairs, test_pairs, loss="brier")
        oos_flipped = evaluate_oos_calibration(train_pairs, flipped_test_pairs, loss="brier")

        # Exact zero-leakage proof: temperature depends ONLY on train_pairs
        assert oos_good["temperature"] == oos_flipped["temperature"]
        assert oos_good["temperature"] == pytest.approx(3.0, abs=0.05)
        assert oos_good["train_n"] == len(train_pairs)
        assert oos_good["test_n"] == len(test_pairs)

        # On matching OOS test split: negative raw BSS -> positive calibrated BSS
        assert oos_good["raw_bss"] < 0.0
        assert oos_good["cal_bss"] > 0.0
        assert oos_good["bss_delta"] > 0.0
        assert oos_good["brier_delta"] < 0.0
        assert oos_good["ece_delta"] < 0.0
        assert oos_good["log_loss_delta"] < 0.0
        assert oos_good["raw"]["brier"] == oos_good["raw_brier"]
        assert oos_good["calibrated"]["bss"] == oos_good["cal_bss"]
        _assert_json_safe(oos_good)
        _assert_json_safe(oos_flipped)

    def test_evaluate_oos_calibration_edge_cases(self) -> None:
        train_pairs = _build_overconfident_synthetic_dataset(tau_true=2.0, copies=5)

        # Empty test set
        empty_test = evaluate_oos_calibration(train_pairs, [])
        assert empty_test["train_n"] == len(train_pairs)
        assert empty_test["test_n"] == 0
        assert empty_test["raw_brier"] is None
        assert empty_test["brier_delta"] is None
        _assert_json_safe(empty_test)

        # Zero-variance test outcomes -> BSS is None cleanly (no ZeroDivisionError)
        const_test = evaluate_oos_calibration(train_pairs, [(0.75, 1), (0.65, 1), (0.80, 1)])
        assert const_test["test_n"] == 3
        assert const_test["raw_bss"] is None
        assert const_test["cal_bss"] is None
        assert const_test["bss_delta"] is None
        assert const_test["raw_brier"] is not None
        assert const_test["cal_brier"] is not None
        _assert_json_safe(const_test)

        # Malformed pair raises ValueError
        with pytest.raises(ValueError):
            evaluate_oos_calibration([(0.6,)], [(0.6, 1)])  # type: ignore[list-item]

    def test_empirical_constants_within_valid_bounds(self) -> None:
        assert DEFAULT_PROB_EPS == pytest.approx(1e-4)
        assert MIN_TEMPERATURE == pytest.approx(0.25)
        assert MAX_TEMPERATURE == pytest.approx(10.0)
        assert MIN_TEMPERATURE <= EMPIRICAL_HELIUM_20D_TEMPERATURE <= MAX_TEMPERATURE
        assert MIN_TEMPERATURE <= EMPIRICAL_HELIUM_5D_TEMPERATURE <= MAX_TEMPERATURE
        assert math.isfinite(EMPIRICAL_HELIUM_20D_TEMPERATURE)
        assert math.isfinite(EMPIRICAL_HELIUM_5D_TEMPERATURE)


# ── 4. Additive Hook in evaluate_live_alpha_risk_overlay ─────────────


class TestLiveAlphaRiskOverlayCalibrationHook:
    def _buy_views(self) -> list[dict[str, Any]]:
        return [
            {
                "agent_name": "Supply Chain Analyst",
                "signal": "BULLISH",
                "conviction": 4,
                "probability_up": 0.78,
                "expected_move_pct": 2.4,
            },
            {
                "agent_name": "Momentum Analyst",
                "signal": "BULLISH",
                "conviction": 4,
                "probability_up": 0.74,
                "expected_move_pct": 2.0,
            },
            {"agent_name": "Value Analyst", "signal": "HOLD", "conviction": 3},
            {"agent_name": "Risk Analyst", "signal": "NEUTRAL", "conviction": 2},
        ]

    def _sell_views(self) -> list[dict[str, Any]]:
        return [
            {
                "agent_name": "Supply Chain Analyst",
                "signal": "BEARISH",
                "conviction": 4,
                "probability_up": 0.24,
                "expected_move_pct": -2.5,
            },
            {
                "agent_name": "Momentum Analyst",
                "signal": "BEARISH",
                "conviction": 4,
                "probability_up": 0.28,
                "expected_move_pct": -2.1,
            },
            {"agent_name": "Value Analyst", "signal": "NO_EDGE", "conviction": 1},
            {"agent_name": "Risk Analyst", "signal": "BEARISH", "conviction": 4},
        ]

    def test_default_calibration_temperature_none_is_bit_identical(self) -> None:
        views = self._buy_views()
        omitted = evaluate_live_alpha_risk_overlay("NVDA", views, vix_level=15.0, generated_at=TS)
        explicit_none = evaluate_live_alpha_risk_overlay(
            "NVDA", views, vix_level=15.0, generated_at=TS, calibration_temperature=None
        )
        assert omitted == explicit_none
        assert "calibrated_probability_up" not in omitted["overlay_metadata"]
        assert "calibration_temperature" not in omitted["overlay_metadata"]
        assert omitted["probability_up"] == pytest.approx(0.76, abs=1e-4)

    def test_calibration_temperature_populates_overlay_metadata_on_active_buy_and_sell(self) -> None:
        # Active BUY: 0.76 shrinks strictly toward 0.5 under tau = 2.5
        res_buy = evaluate_live_alpha_risk_overlay(
            "NVDA",
            self._buy_views(),
            vix_level=15.0,
            generated_at=TS,
            calibration_temperature=2.5,
        )
        assert res_buy["action"] == "BUY"
        assert res_buy["probability_up"] == pytest.approx(0.76, abs=1e-4)
        meta_buy = res_buy["overlay_metadata"]
        assert meta_buy["calibration_temperature"] == pytest.approx(2.5)
        expected_buy = round(calibrate_probability(0.76, 2.5), 4)  # type: ignore[arg-type]
        assert meta_buy["calibrated_probability_up"] == pytest.approx(expected_buy, abs=1e-4)
        assert 0.5 < meta_buy["calibrated_probability_up"] < res_buy["probability_up"]
        _assert_json_safe(res_buy)

        # Active SELL: 0.26 shrinks strictly toward 0.5 under EMPIRICAL_HELIUM_20D_TEMPERATURE
        res_sell = evaluate_live_alpha_risk_overlay(
            "0700.HK",
            self._sell_views(),
            vix_level=15.0,
            generated_at=TS,
            calibration_temperature=EMPIRICAL_HELIUM_20D_TEMPERATURE,
        )
        assert res_sell["action"] == "SELL"
        assert res_sell["probability_up"] == pytest.approx(0.26, abs=1e-4)
        meta_sell = res_sell["overlay_metadata"]
        assert meta_sell["calibration_temperature"] == pytest.approx(EMPIRICAL_HELIUM_20D_TEMPERATURE)
        expected_sell = round(
            calibrate_probability(0.26, EMPIRICAL_HELIUM_20D_TEMPERATURE), 4  # type: ignore[arg-type]
        )
        assert meta_sell["calibrated_probability_up"] == pytest.approx(expected_sell, abs=1e-4)
        assert res_sell["probability_up"] < meta_sell["calibrated_probability_up"] < 0.5
        _assert_json_safe(res_sell)

    def test_no_edge_clears_calibrated_probability_to_none(self) -> None:
        # 1. Gated by High-VIX (>= 20 with 2/3 alpha consensus)
        res_vix = evaluate_live_alpha_risk_overlay(
            "NVDA",
            self._buy_views(),
            vix_level=24.0,
            generated_at=TS,
            calibration_temperature=2.5,
        )
        assert res_vix["action"] == "NO_EDGE"
        assert res_vix["risk_gate_reason"] == "high_vix_gate"
        assert res_vix["probability_up"] is None
        assert res_vix["overlay_metadata"]["calibrated_probability_up"] is None
        assert res_vix["overlay_metadata"]["calibration_temperature"] == pytest.approx(2.5)
        _assert_json_safe(res_vix)

        # 2. Gated by HKEX 40 bps cost hurdle (0.70% < 1.00%)
        low_move_views = [
            {**v, "expected_move_pct": 0.70} if v.get("expected_move_pct") is not None else v
            for v in self._buy_views()
        ]
        res_cost = evaluate_live_alpha_risk_overlay(
            "0700.HK",
            low_move_views,
            vix_level=15.0,
            generated_at=TS,
            calibration_temperature=2.5,
        )
        assert res_cost["action"] == "NO_EDGE"
        assert res_cost["risk_gate_reason"] == "cost_hurdle_gate"
        assert res_cost["probability_up"] is None
        assert res_cost["overlay_metadata"]["calibrated_probability_up"] is None
        assert res_cost["overlay_metadata"]["calibration_temperature"] == pytest.approx(2.5)
        _assert_json_safe(res_cost)

    def test_corrupt_calibration_temperature_and_missing_raw_prob_handled_safely(self) -> None:
        # Corrupt temperatures are ignored cleanly without crashing or emitting NaN
        for bad_tau in (0.0, -2.0, float("nan"), float("inf"), float("-inf"), True):
            res = evaluate_live_alpha_risk_overlay(
                "NVDA",
                self._buy_views(),
                vix_level=15.0,
                generated_at=TS,
                calibration_temperature=bad_tau,  # type: ignore[arg-type]
            )
            assert res["action"] == "BUY"
            assert "calibrated_probability_up" not in res["overlay_metadata"]
            assert "calibration_temperature" not in res["overlay_metadata"]
            _assert_json_safe(res)

        # Active BUY without raw probability_up records None calibrated_probability_up cleanly
        no_prob_views = [
            {"agent_name": "Supply Chain Analyst", "signal": "BULLISH", "conviction": 4},
            {"agent_name": "Momentum Analyst", "signal": "BULLISH", "conviction": 4},
            {"agent_name": "Value Analyst", "signal": "HOLD", "conviction": 3},
        ]
        res_no_prob = evaluate_live_alpha_risk_overlay(
            "NVDA",
            no_prob_views,
            vix_level=15.0,
            generated_at=TS,
            calibration_temperature=2.0,
        )
        assert res_no_prob["action"] == "BUY"
        assert res_no_prob["probability_up"] is None
        assert res_no_prob["overlay_metadata"]["calibrated_probability_up"] is None
        assert res_no_prob["overlay_metadata"]["calibration_temperature"] == pytest.approx(2.0)
        _assert_json_safe(res_no_prob)
