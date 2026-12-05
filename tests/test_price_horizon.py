"""Exact-horizon scoring from a close series. No network."""

from data_sources.price_horizon import _realized_vol_pct, outcome_from_closes


def test_scores_the_close_five_sessions_later() -> None:
    closes = [100.0, 101.0, 102.0, 103.0, 104.0, 110.0, 200.0]
    outcome = outcome_from_closes(closes, entry_index=0, trading_days=5)
    assert outcome is not None
    assert outcome["price"] == 110.0
    assert outcome["change_pct"] == 10.0
    assert outcome["target_index"] == 5


def test_missing_horizon_bar_is_not_scored() -> None:
    closes = [100.0, 101.0, 102.0, 103.0, 104.0, 110.0, 200.0]
    assert outcome_from_closes(closes, entry_index=2, trading_days=5) is None


def test_inflated_daily_moves_are_clipped() -> None:
    # Values already in percent, including one bad print, stay under the 4% daily cap.
    vol = _realized_vol_pct([1.2, -0.8, 2.1, -1.4, 0.6, 80.0, 1.1], trading_days=5)
    assert vol is not None
    assert vol <= 0.04 * (5 ** 0.5) * 100 + 0.01


def test_benchmark_excess() -> None:
    closes = [100.0, 100.0, 100.0, 100.0, 100.0, 110.0]
    bench = [100.0, 100.0, 100.0, 100.0, 100.0, 105.0]
    outcome = outcome_from_closes(closes, 0, 5, benchmark=bench)
    assert outcome is not None
    assert outcome["benchmark_return_pct"] == 5.0
    assert outcome["excess_return_pct"] == 5.0
