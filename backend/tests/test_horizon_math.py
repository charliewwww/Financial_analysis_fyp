"""Scoring rules shared by analyst calls and house verdicts."""

from app.services.horizon import is_correct, neutral_band, strategy_return, wilson_interval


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
