"""Scoring rules shared by analyst calls and house verdicts."""

from app.services.horizon import (
    combine_horizon_stances,
    directional_breakdown,
    is_abstain,
    is_correct,
    is_directional,
    neutral_band,
    strategy_return,
    wilson_interval,
)


def test_up_and_down_calls() -> None:
    assert is_correct("BULLISH", 1.2) is True
    assert is_correct("BUY", -0.4) is False
    assert is_correct("BEARISH", -1.0) is True
    assert is_correct("SELL", 0.5) is False


def test_flat_uses_band_and_abstain_is_unscored() -> None:
    assert is_correct("NEUTRAL", 1.5, band=2.0) is True
    assert is_correct("HOLD", 2.0, band=2.0) is False
    assert is_correct("NO_EDGE", 4.0) is None
    assert is_correct("", 1.0) is None


def test_neutral_band_shrinks_with_quiet_vol() -> None:
    assert neutral_band(None) == 2.0
    assert neutral_band(1.0) == 0.5
    assert neutral_band(6.0) == 3.0


def test_neutral_band_caps_a_noisy_five_day_print() -> None:
    assert neutral_band(18.94, 5) == 3.0
    # Half of 18.94 is 9.47, which is inside the wider 63-day and 252-day caps.
    assert neutral_band(18.94, 63) == 9.47
    assert neutral_band(18.94, 252) == 9.47
    assert neutral_band(100, 63) == round(3.0 * (63 / 5) ** 0.5, 4)
    assert neutral_band(100, 252) == round(3.0 * (252 / 5) ** 0.5, 4)


def test_strategy_return() -> None:
    assert strategy_return("BULLISH", 3.0) == 3.0
    assert strategy_return("SELL", 3.0) == -3.0
    assert strategy_return("HOLD", 3.0) == 0.0
    assert strategy_return("NO_EDGE", 3.0) is None


def test_wilson_empty() -> None:
    assert wilson_interval(0, 0) == (0.0, 0.0)


def test_combine_horizon_stances_synthesizes_weighted_rationale() -> None:
    analysts = [
        {
            "name": "Momentum Analyst",
            "hit_rates": {5: 0.7},
            "horizons": {
                "short": {
                    "stance": "BUY",
                    "why": "Breakout above 50-day SMA on 1.8x volume.",
                    "invalidated_if": "Closes back below $120 support.",
                },
                "long": {"stance": "NO_EDGE"},
            },
        },
        {
            "name": "Value Analyst",
            "hit_rates": {252: 0.65},
            "horizons": {
                "short": {
                    "stance": "HOLD",
                    "why": "Near-term multiple is stretched.",
                    "invalidated_if": "Forward P/E expands past 40x.",
                },
                "long": {
                    "stance": "BUY",
                    "why": "Free cash flow yield compounds at 18% annually.",
                    "invalidated_if": "Gross margin falls under 55%.",
                },
            },
        },
    ]
    house = combine_horizon_stances(analysts)
    assert house["short"]["stance"] == "BUY"
    assert "Momentum Analyst:" in house["short"]["why"]
    assert "$120" in house["short"]["invalidated_if"]
    assert house["long"]["stance"] == "BUY"
    assert "Free cash flow yield" in house["long"]["why"]
    assert "55%" in house["long"]["invalidated_if"]
    assert house["medium"]["stance"] == "NO_EDGE"


def test_directional_breakdown_separates_active_calls_from_neutral_and_abstain() -> None:
    assert is_directional("BULLISH") is True
    assert is_directional("AVOID") is True
    assert is_directional("NEUTRAL") is False
    assert is_abstain("NO_EDGE") is True

    calls = [
        {"direction": "BULLISH", "change_pct": 3.2, "correct": True},
        {"direction": "BEARISH", "change_pct": -2.5, "correct": True},
        {"direction": "BULLISH", "change_pct": -1.8, "correct": False},
        {"direction": "NEUTRAL", "change_pct": 5.0, "correct": False},
        {"direction": "NO_EDGE", "change_pct": 4.0, "correct": None},
    ]
    bd = directional_breakdown(calls)
    assert bd["directional_scored"] == 3
    assert bd["directional_correct"] == 2
    assert bd["directional_hit_rate"] == round(2 / 3, 4)
    assert bd["neutral_scored"] == 1
    assert bd["neutral_correct"] == 0
    assert bd["abstained"] == 1
    assert bd["coverage_rate"] == round(3 / 5, 4)
