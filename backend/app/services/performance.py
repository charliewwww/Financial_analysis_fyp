"""Performance report for analyst calls and house verdicts.

Answers whether following MarketPulse beat a coin flip, an always-up call,
last-week momentum, and the benchmark. Figures are hidden as "not meaningful"
until 30 scored calls exist. This is a track record, not financial advice.
"""

from __future__ import annotations

import json
import math
import re
from datetime import date, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncConnection

from app.db.tables import agents, chief_verdicts, predictions, signal_cards
from app.services.horizon import (
    MIN_MEANINGFUL_SAMPLES,
    _UP,
    _is_finite_real,
    binomial_p_value,
    brier_score,
    brier_skill_score,
    directional_breakdown,
    effective_sample_size,
    excess_strategy_return,
    information_coefficient,
    is_directional,
    market_of,
    median,
    round_trip_cost_bps,
    strategy_return,
    wilson_interval,
)

_PRICE_TABLE = (
    ("ollama", 0.0, 0.0),
    ("deepseek-v4-pro", 0.66, 1.98),
    ("deepseek", 0.15, 0.6),
    ("gpt-4o-mini", 0.15, 0.6),
    ("gpt-4o", 2.5, 10.0),
    ("claude", 3.0, 15.0),
    ("gemini", 0.1, 0.4),
)

_PAID_CLOUD_PREFIXES = (
    "openrouter/",
    "openai/",
    "anthropic/",
    "google/",
    "deepseek/",
    "gpt-",
    "claude",
    "gemini",
)

# Local Ollama model tag format such as `qwen3.5:9b`, `qwen2.5:14b`, `llama3.2:latest`,
# `mistral:7b`, `phi4:latest`, `gemma3:12b` (excludes slash-prefixed cloud aggregators).
_LOCAL_OLLAMA_TAG_RE = re.compile(r"^[a-z0-9][a-z0-9._-]*:[a-z0-9][a-z0-9._-]*$")


def _loads_json(value: Any) -> Any:
    if isinstance(value, (dict, list)):
        return value
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        return json.loads(value)
    except json.JSONDecodeError:
        return None


def _iso(value: Any) -> str | None:
    if value is None:
        return None
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return str(value)


def _parse_dt(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        return value
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None


def _truthy(value: Any) -> bool | None:
    if value is None:
        return None
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(value)
    text = str(value).strip().lower()
    if text in {"1", "true", "t", "yes"}:
        return True
    if text in {"0", "false", "f", "no"}:
        return False
    return None


def _tokens(raw: Any) -> tuple[int, int, str]:
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except json.JSONDecodeError:
            return 0, 0, ""
    if not isinstance(raw, dict):
        return 0, 0, ""
    return (
        int(raw.get("total_llm_prompt_tokens") or 0),
        int(raw.get("total_llm_completion_tokens") or 0),
        str(raw.get("llm_model") or ""),
    )


def _is_local_ollama_model(ident: str) -> bool:
    if not ident:
        return False
    if "ollama" in ident:
        return True
    if any(ident.startswith(prefix) for prefix in _PAID_CLOUD_PREFIXES):
        return False
    return bool(_LOCAL_OLLAMA_TAG_RE.match(ident))


def _estimate_cost(model: str, prompt_tokens: int, completion_tokens: int) -> float | None:
    if not _is_finite_real(prompt_tokens) or not _is_finite_real(completion_tokens):
        return None
    prompt_tok = int(prompt_tokens)
    completion_tok = int(completion_tokens)
    if prompt_tok <= 0 and completion_tok <= 0:
        return None
    prompt_tok = max(0, prompt_tok)
    completion_tok = max(0, completion_tok)
    ident = (model or "").strip().lower()
    for key, input_per_m, output_per_m in _PRICE_TABLE:
        if key in ident:
            return (prompt_tok * input_per_m + completion_tok * output_per_m) / 1_000_000
    if _is_local_ollama_model(ident):
        return 0.0
    return None


def _bucket(confidence: float | None) -> str:
    if confidence is None:
        return "unknown"
    if confidence < 0.4:
        return "0-0.4"
    if confidence < 0.7:
        return "0.4-0.7"
    return "0.7-1"


def _validation_bucket(status: str | None) -> str:
    text = (status or "").upper()
    if "FAIL" in text:
        return "failed"
    if "WARN" in text:
        return "warnings"
    if "PASS" in text:
        return "passed"
    return "unknown"


def summarize(calls: list[dict[str, Any]]) -> dict[str, Any]:
    """Pure metrics over already-loaded call dicts."""
    scored = [
        c
        for c in calls
        if c.get("correct") is not None and _is_finite_real(c.get("change_pct"))
    ]
    pending = [c for c in calls if c.get("change_pct") is None and c.get("direction")]
    correct_n = sum(1 for c in scored if c["correct"])
    n = len(scored)
    hit = (correct_n / n) if n else None
    low, high = wilson_interval(correct_n, n) if n else (None, None)
    p_value = binomial_p_value(correct_n, n) if n else None

    followed = []
    excess_followed = []
    brier_pairs: list[tuple[float, int]] = []
    ic_pred: list[float] = []
    ic_actual: list[float] = []
    always_up_hits = 0
    always_up_n = 0
    momentum_hits = 0
    momentum_n = 0
    bench_returns: list[float] = []
    cost_total = 0.0
    cost_known = False

    for call in scored:
        raw_change = call.get("change_pct")
        if not _is_finite_real(raw_change):
            continue
        change = float(raw_change)
        direction = str(call.get("direction") or "")
        if is_directional(direction):
            always_up_n += 1
            if change > 0:
                always_up_hits += 1
            prior = call.get("change_at_report")
            if _is_finite_real(prior):
                momentum_n += 1
                predicted_up = float(prior) > 0
                if predicted_up == (change > 0):
                    momentum_hits += 1
        signed = strategy_return(direction, change)
        if signed is not None and _is_finite_real(signed):
            followed.append(signed)
            bench = call.get("benchmark_return")
            if _is_finite_real(bench):
                bench_val = float(bench)
                bench_returns.append(bench_val)
                ex = excess_strategy_return(direction, change, bench_val)
                if ex is not None and _is_finite_real(ex):
                    excess_followed.append(ex)
        probability = call.get("probability_up")
        if _is_finite_real(probability):
            brier_pairs.append((float(probability), 1 if change > 0 else 0))
        expected = call.get("expected_move_pct")
        if _is_finite_real(expected):
            ic_pred.append(float(expected))
            ic_actual.append(change)
        raw_prompt = call.get("prompt_tokens")
        raw_completion = call.get("completion_tokens")
        estimate = _estimate_cost(
            str(call.get("model") or ""),
            int(raw_prompt) if _is_finite_real(raw_prompt) else 0,
            int(raw_completion) if _is_finite_real(raw_completion) else 0,
        )
        if estimate is not None and _is_finite_real(estimate):
            cost_total += estimate
            cost_known = True

    def _rate(hits: int, total: int) -> float | None:
        return round(hits / total, 4) if total else None

    def _group(key_fn) -> list[dict[str, Any]]:
        groups: dict[str, list[dict]] = {}
        for call in scored:
            key = key_fn(call) or "unknown"
            groups.setdefault(str(key), []).append(call)
        rows = []
        for key, items in groups.items():
            hits = sum(1 for item in items if item["correct"])
            rows.append({
                "key": key,
                "n": len(items),
                "correct": hits,
                "hit_rate": round(hits / len(items), 4) if items else None,
            })
        rows.sort(key=lambda row: row["n"], reverse=True)
        return rows

    curve = _equity_curve([c for c in scored if c.get("source") == "house"])
    eff = effective_sample_size(scored)
    dir_stats = directional_breakdown(calls)
    dir_n = dir_stats["directional_scored"]
    dir_hits = dir_stats["directional_correct"]
    always_up_raw = (always_up_hits / always_up_n) if always_up_n else None
    p_vs_always_up = (
        binomial_p_value(dir_hits, dir_n, p0=always_up_raw)
        if dir_n > 0 and always_up_raw is not None and 0.0 < always_up_raw < 1.0
        else None
    )
    bss = brier_skill_score(brier_pairs)

    alerts = []
    if n >= MIN_MEANINGFUL_SAMPLES and hit is not None:
        if hit < 0.5:
            alerts.append("Scored hit rate is below a coin flip over the current sample.")
        always_up = _rate(always_up_hits, always_up_n)
        if always_up is not None and hit < always_up:
            alerts.append("Scored hit rate is below an always-up baseline.")
    if eff["pooled_sources_warning"] and n >= MIN_MEANINGFUL_SAMPLES:
        alerts.append(
            "Sample pools multiple analysts/sources on the same ticker and date; "
            "filter to House verdicts (single horizon) for independent significance."
        )
    for row in _group(lambda c: c.get("agent_name") or c.get("source")):
        if row["n"] >= MIN_MEANINGFUL_SAMPLES and row["hit_rate"] is not None and row["hit_rate"] < 0.5:
            alerts.append(f"{row['key']} hit rate is below a coin flip over the last {row['n']} scored calls.")

    calibration = _calibration(brier_pairs)
    latest: dict[str, dict[str, Any]] = {}
    ordered = sorted(
        calls,
        key=lambda c: (
            1 if c.get("source") == "house" else 0,
            1 if c.get("change_pct") is not None else 0,
            c.get("created_at") or "",
            c.get("id") or 0,
        ),
    )
    for call in ordered:
        if not call.get("ticker"):
            continue
        has_change = _is_finite_real(call.get("change_pct"))
        status = "pending"
        if has_change and call.get("correct") is True:
            status = "hit"
        elif has_change and call.get("correct") is False:
            status = "miss"
        elif has_change:
            status = "unscored"
        latest[str(call["ticker"]).upper()] = {
            "status": status,
            "return_pct": float(call["change_pct"]) if has_change else None,
            "direction": call.get("direction"),
            "source": call.get("source"),
            "signal_card_id": call.get("signal_card_id"),
        }

    statistically_powered = bool(
        not eff["pooled_sources_warning"]
        and eff["effective_n"] >= MIN_MEANINGFUL_SAMPLES
    )

    return {
        "horizon_trading_days": 5,
        "meaningful_min": MIN_MEANINGFUL_SAMPLES,
        "meaningful": n >= MIN_MEANINGFUL_SAMPLES,
        "effective_n": eff["effective_n"],
        "distinct_decision_dates": eff["distinct_dates"],
        "pooled_sources_warning": eff["pooled_sources_warning"],
        "statistically_powered": statistically_powered,
        "counts": {
            "calls": len(calls),
            "scored": n,
            "pending": len(pending),
            "correct": correct_n,
            "directional_scored": dir_stats["directional_scored"],
            "directional_correct": dir_stats["directional_correct"],
            "neutral_scored": dir_stats["neutral_scored"],
            "neutral_correct": dir_stats["neutral_correct"],
            "abstained": dir_stats["abstained"],
        },
        "hit_rate": None if hit is None else round(hit, 4),
        "directional_hit_rate": dir_stats["directional_hit_rate"],
        "directional_wilson_low": dir_stats["directional_wilson_low"],
        "directional_wilson_high": dir_stats["directional_wilson_high"],
        "directional_p_value": dir_stats["directional_p_value"],
        "neutral_hit_rate": dir_stats["neutral_hit_rate"],
        "coverage_rate": dir_stats["coverage_rate"],
        "wilson_low": None if low is None else round(low, 4),
        "wilson_high": None if high is None else round(high, 4),
        "p_value_vs_coin": None if p_value is None else round(p_value, 4),
        "p_value_vs_always_up": None if p_vs_always_up is None else round(p_vs_always_up, 4),
        "significant": bool(
            p_value is not None and p_value < 0.05 and statistically_powered
        ),
        "avg_followed_return_pct": None if not followed else round(sum(followed) / len(followed), 4),
        "median_followed_return_pct": median(followed),
        "avg_excess_followed_pct": None if not excess_followed else round(sum(excess_followed) / len(excess_followed), 4),
        "median_excess_followed_pct": median(excess_followed),
        "baselines": {
            "coin_flip": 0.5,
            "always_up": _rate(always_up_hits, always_up_n),
            "momentum": _rate(momentum_hits, momentum_n),
            "benchmark_avg_pct": None if not bench_returns else round(sum(bench_returns) / len(bench_returns), 4),
        },
        "brier_score": brier_score(brier_pairs),
        "brier_skill_score": bss,
        "information_coefficient": information_coefficient(ic_pred, ic_actual),
        "calibration": calibration,
        "by_source": _group(lambda c: c.get("source")),
        "by_direction": _group(lambda c: str(c.get("direction") or "").upper()),
        "by_market": _group(lambda c: c.get("market")),
        "by_agent": _group(lambda c: c.get("agent_name") or "House"),
        "by_conviction": _group(lambda c: str(c.get("conviction") or "unknown")),
        "by_signal_type": _group(lambda c: c.get("signal_type") or "house"),
        "by_validation": _group(lambda c: _validation_bucket(c.get("validation_status"))),
        "by_evidence": _group(_bucket_call),
        "equity_curve": curve["points"],
        "max_drawdown_pct": curve["max_drawdown_pct"],
        "sharpe": curve["sharpe"],
        "long_only_equity_curve": curve["long_only_points"],
        "long_only_sharpe": curve["long_only_sharpe"],
        "long_only_max_drawdown_pct": curve["long_only_max_drawdown_pct"],
        "profit_factor": curve["profit_factor"],
        "payoff_ratio": curve["payoff_ratio"],
        "avg_cost_bps": curve["avg_cost_bps"],
        "turnover": curve["trades"],
        "cost_per_correct_usd": (
            round(cost_total / correct_n, 4) if cost_known and correct_n else None
        ),
        "estimated_cost_usd": round(cost_total, 4) if cost_known else None,
        "alerts": alerts,
        "latest": latest,
        "calls": [_public_call(c) for c in sorted(calls, key=lambda c: c.get("created_at") or "", reverse=True)[:200]],
    }


def _bucket_call(call: dict[str, Any]) -> str:
    conf = call.get("confidence")
    return _bucket(float(conf) if _is_finite_real(conf) else None)


def _calibration(pairs: list[tuple[float, int]]) -> list[dict[str, Any]]:
    buckets = [(0.0, 0.2), (0.2, 0.4), (0.4, 0.6), (0.6, 0.8), (0.8, 1.01)]
    rows = []
    for low, high in buckets:
        chosen = [(p, y) for p, y in pairs if low <= p < high]
        if not chosen:
            continue
        rows.append({
            "bucket": f"{low:.1f}-{min(high, 1):.1f}",
            "n": len(chosen),
            "avg_predicted": round(sum(p for p, _ in chosen) / len(chosen), 4),
            "actual_up_rate": round(sum(y for _, y in chosen) / len(chosen), 4),
        })
    return rows


def _calc_sharpe(returns: list[float], periods_per_year: float | None) -> float | None:
    if len(returns) < 2 or periods_per_year is None or periods_per_year <= 0:
        return None
    mean = sum(returns) / len(returns)
    var = sum((r - mean) ** 2 for r in returns) / (len(returns) - 1)
    if var <= 1e-18 or not math.isfinite(var):
        return None
    raw = (mean / (var ** 0.5)) * (periods_per_year ** 0.5)
    return round(raw, 3) if math.isfinite(raw) else None


def _equity_curve(house_calls: list[dict[str, Any]]) -> dict[str, Any]:
    """Date-bucketed equal-weighted equity curves (Long/Short + Long-Only).

    Calls on the same decision date form ONE equal-weighted portfolio bucket
    rather than serial 100%-concentrated bets. Applies realistic market-specific
    round-trip frictions (15 bps US, 40 bps HKEX) to active trades, including
    AVOID on the Long/Short leg, while Long-Only holds cash (0% return, 0 bps)
    on bearish/HOLD calls.
    """
    buckets: dict[str, list[dict[str, Any]]] = {}
    bucket_dates: dict[str, date | None] = {}
    bucket_labels: dict[str, str | None] = {}

    for idx, call in enumerate(house_calls):
        raw_change = call.get("change_pct")
        if not _is_finite_real(raw_change):
            continue
        direction = str(call.get("direction") or "").strip().upper()
        signed = strategy_return(direction, float(raw_change))
        if signed is None or not _is_finite_real(signed):
            continue

        raw_created = str(call.get("created_at") or "").strip()
        day_str = raw_created[:10] if len(raw_created) >= 10 else ""
        parsed_day: date | None = None
        if day_str:
            try:
                parsed_day = date.fromisoformat(day_str)
            except ValueError:
                parsed_day = None

        if parsed_day is not None:
            key = day_str
            bucket_dates[key] = parsed_day
            bucket_labels[key] = day_str
        else:
            key = f"__undated_{idx:08d}"
            bucket_dates[key] = None
            bucket_labels[key] = raw_created or None
        buckets.setdefault(key, []).append(call)

    ordered_keys = sorted(
        buckets.keys(),
        key=lambda k: (0 if bucket_dates[k] is not None else 1, k),
    )

    ls_equity = 1.0
    ls_peak = 1.0
    ls_max_dd = 0.0
    ls_points: list[dict[str, Any]] = [{"date": None, "equity": 1.0}]
    ls_bucket_returns: list[float] = []

    lo_equity = 1.0
    lo_peak = 1.0
    lo_max_dd = 0.0
    lo_points: list[dict[str, Any]] = [{"date": None, "equity": 1.0}]
    lo_bucket_returns: list[float] = []

    trades = 0
    trade_net_returns: list[float] = []
    trade_costs_bps: list[float] = []
    dated_buckets: list[date] = []

    for key in ordered_keys:
        bucket = buckets[key]
        ls_rets: list[float] = []
        lo_rets: list[float] = []
        for call in bucket:
            change = float(call["change_pct"])
            direction = str(call.get("direction") or "").strip().upper()
            signed = strategy_return(direction, change)
            if signed is None or not _is_finite_real(signed):
                continue
            mkt = call.get("market") or market_of(str(call.get("ticker") or ""))
            cost_bps = round_trip_cost_bps(mkt)
            cost_dec = cost_bps / 10_000.0

            if is_directional(direction):
                ls_ret = signed / 100.0 - cost_dec
                trades += 1
                trade_costs_bps.append(cost_bps)
                trade_net_returns.append(ls_ret)
            else:
                ls_ret = 0.0
            ls_rets.append(ls_ret)

            if direction in _UP:
                lo_ret = change / 100.0 - cost_dec
            else:
                lo_ret = 0.0
            lo_rets.append(lo_ret)

        if not ls_rets:
            continue

        if bucket_dates[key] is not None:
            dated_buckets.append(bucket_dates[key])

        ls_period_ret = sum(ls_rets) / len(ls_rets)
        ls_bucket_returns.append(ls_period_ret)
        ls_equity = max(0.0, ls_equity * (1.0 + ls_period_ret))
        ls_peak = max(ls_peak, ls_equity)
        if ls_peak > 0:
            ls_max_dd = max(ls_max_dd, (ls_peak - ls_equity) / ls_peak)
        ls_points.append({"date": bucket_labels[key], "equity": round(ls_equity, 4)})

        lo_period_ret = sum(lo_rets) / len(lo_rets)
        lo_bucket_returns.append(lo_period_ret)
        lo_equity = max(0.0, lo_equity * (1.0 + lo_period_ret))
        lo_peak = max(lo_peak, lo_equity)
        if lo_peak > 0:
            lo_max_dd = max(lo_max_dd, (lo_peak - lo_equity) / lo_peak)
        lo_points.append({"date": bucket_labels[key], "equity": round(lo_equity, 4)})

    periods_per_year: float | None = None
    if len(ls_bucket_returns) >= 2:
        if len(dated_buckets) >= 2:
            span_days = (dated_buckets[-1] - dated_buckets[0]).days
            if span_days >= 7:
                periods_per_year = min(
                    52.0,
                    max(1.0, (len(dated_buckets) - 1) * 365.25 / span_days),
                )
            else:
                periods_per_year = min(52.0, float(len(dated_buckets)))
        else:
            periods_per_year = min(52.0, float(len(ls_bucket_returns)))

    ls_sharpe = _calc_sharpe(ls_bucket_returns, periods_per_year)
    lo_sharpe = _calc_sharpe(lo_bucket_returns, periods_per_year)

    wins = [r for r in trade_net_returns if r > 0]
    losses = [r for r in trade_net_returns if r < 0]
    gross_win = sum(wins)
    gross_loss = abs(sum(losses))
    profit_factor = (
        round(gross_win / gross_loss, 4)
        if gross_loss > 0 and math.isfinite(gross_win / gross_loss)
        else None
    )
    payoff_ratio: float | None = None
    if wins and losses:
        avg_win = gross_win / len(wins)
        avg_loss = gross_loss / len(losses)
        if avg_loss > 0 and math.isfinite(avg_win / avg_loss):
            payoff_ratio = round(avg_win / avg_loss, 4)
    avg_cost_bps = (
        round(sum(trade_costs_bps) / len(trade_costs_bps), 2)
        if trade_costs_bps
        else None
    )

    return {
        "points": ls_points,
        "max_drawdown_pct": round(ls_max_dd * 100, 2),
        "sharpe": ls_sharpe,
        "trades": trades,
        "long_only_points": lo_points,
        "long_only_sharpe": lo_sharpe,
        "long_only_max_drawdown_pct": round(lo_max_dd * 100, 2),
        "profit_factor": profit_factor,
        "payoff_ratio": payoff_ratio,
        "avg_cost_bps": avg_cost_bps,
    }


def _public_call(call: dict[str, Any]) -> dict[str, Any]:
    verdict_id = call.get("verdict_id")
    if verdict_id is None and call.get("source") == "house":
        verdict_id = call.get("id")
    raw_change = call.get("change_pct")
    raw_excess = call.get("excess_return")
    return {
        "id": call.get("id"),
        "source": call.get("source"),
        "ticker": call.get("ticker"),
        "agent_name": call.get("agent_name"),
        "direction": call.get("direction"),
        "conviction": call.get("conviction"),
        "change_pct": float(raw_change) if _is_finite_real(raw_change) else None,
        "excess_return_pct": float(raw_excess) if _is_finite_real(raw_excess) else None,
        "correct": call.get("correct"),
        "created_at": call.get("created_at"),
        "signal_card_id": call.get("signal_card_id"),
        "verdict_id": verdict_id,
        "market": call.get("market"),
    }


def _in_range(created: Any, date_from: str | None, date_to: str | None) -> bool:
    if not date_from and not date_to:
        return True
    moment = _parse_dt(created)
    if moment is None:
        return False
    day = moment.date().isoformat()
    if date_from and day < date_from:
        return False
    if date_to and day > date_to:
        return False
    return True


async def build_performance(
    db: AsyncConnection,
    *,
    user_email: str | None = None,
    market: str | None = None,
    source: str = "all",
    agent: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    horizon: str | None = None,
) -> dict[str, Any]:
    """Load this user's calls and summarise them."""
    names = {
        int(row["id"]): row["name"]
        for row in (await db.execute(select(agents.c.id, agents.c.name))).mappings().all()
    }
    calls: list[dict[str, Any]] = []

    pred_q = (
        select(
            predictions.c.id,
            predictions.c.ticker,
            predictions.c.ai_direction,
            predictions.c.ai_predicted_change,
            predictions.c.price_at_report,
            predictions.c.change_1w_at_report,
            predictions.c.actual_change_1w,
            predictions.c.prediction_correct,
            predictions.c.probability_up,
            predictions.c.expected_move_pct,
            predictions.c.horizon_days,
            predictions.c.benchmark_return_5d,
            predictions.c.excess_return_5d,
            predictions.c.user_email,
            predictions.c.signal_card_id,
            predictions.c.model,
            signal_cards.c.agent_id,
            signal_cards.c.signal_type,
            signal_cards.c.validation_score,
            signal_cards.c.confidence,
            signal_cards.c.created_at,
            signal_cards.c.conviction,
            signal_cards.c.raw_pipeline_state,
        )
        .select_from(
            predictions.outerjoin(signal_cards, predictions.c.signal_card_id == signal_cards.c.id)
        )
    )
    if user_email:
        pred_q = pred_q.where(
            (predictions.c.user_email == user_email) | (predictions.c.user_email.is_(None))
        )
    prior_change_by_ticker_date: dict[tuple[str, str], float] = {}
    prior_ts_by_ticker_date: dict[tuple[str, str], str] = {}
    for row in (await db.execute(pred_q)).mappings().all():
        prompt_tokens, completion_tokens, model = _tokens(row["raw_pipeline_state"])
        created = _iso(row["created_at"])
        ticker_upper = str(row["ticker"] or "").upper()
        raw_prior = row["change_1w_at_report"]
        if ticker_upper and _is_finite_real(raw_prior):
            day_key = (created or "")[:10]
            ts_key = created or ""
            prev_ts = prior_ts_by_ticker_date.get((ticker_upper, day_key))
            if prev_ts is None or ts_key >= prev_ts:
                prior_ts_by_ticker_date[(ticker_upper, day_key)] = ts_key
                prior_change_by_ticker_date[(ticker_upper, day_key)] = float(raw_prior)
        calls.append({
            "id": int(row["id"]),
            "source": "analyst",
            "ticker": ticker_upper,
            "agent_id": row["agent_id"],
            "agent_name": names.get(int(row["agent_id"]), "Analyst") if row["agent_id"] is not None else "Analyst",
            "direction": row["ai_direction"],
            "conviction": row["conviction"],
            "probability_up": row["probability_up"],
            "expected_move_pct": row["expected_move_pct"],
            "change_pct": row["actual_change_1w"],
            "benchmark_return": row["benchmark_return_5d"],
            "excess_return": row["excess_return_5d"],
            "correct": _truthy(row["prediction_correct"]),
            "created_at": created,
            "signal_card_id": row["signal_card_id"],
            "verdict_id": None,
            "signal_type": row["signal_type"],
            "validation_status": row["validation_score"],
            "confidence": row["confidence"],
            "change_at_report": row["change_1w_at_report"],
            "market": market_of(ticker_upper),
            "model": row["model"] or model,
            "prompt_tokens": prompt_tokens,
            "completion_tokens": completion_tokens,
            "horizon_days": int(row["horizon_days"] or 5),
        })

    verdict_q = select(chief_verdicts)
    if user_email:
        verdict_q = verdict_q.where(
            (chief_verdicts.c.user_email == user_email) | (chief_verdicts.c.user_email.is_(None))
        )
    for row in (await db.execute(verdict_q)).mappings().all():
        action = str(row["action"] or "").upper()
        verdict_ticker = str(row["ticker"] or "").upper()
        verdict_created = _iso(row["created_at"])
        verdict_day = (verdict_created or "")[:10]
        prior_change = prior_change_by_ticker_date.get((verdict_ticker, verdict_day))
        if prior_change is None and verdict_day:
            prior_change = prior_change_by_ticker_date.get((verdict_ticker, ""))
        house_horizons = _loads_json(row.get("horizons"))
        scored_days = int(row.get("horizon_days") or 5)
        if isinstance(house_horizons, dict) and any(house_horizons.get(key) for key in ("short", "medium", "long")):
            for key, days in (("short", 5), ("medium", 63), ("long", 252)):
                block = house_horizons.get(key) or {}
                stance = str(block.get("stance") or "NO_EDGE").upper()
                scored = days == scored_days
                calls.append({
                    "id": int(row["id"]),
                    "verdict_id": int(row["id"]),
                    "source": "house",
                    "ticker": verdict_ticker,
                    "agent_id": None,
                    "agent_name": "House",
                    "direction": stance,
                    "conviction": block.get("conviction") or row["conviction"],
                    "probability_up": row.get("probability_up") if scored else None,
                    "expected_move_pct": row.get("expected_move_pct") if scored else None,
                    "change_pct": row["actual_change_1w"] if scored else None,
                    "benchmark_return": row.get("benchmark_return_5d") if scored else None,
                    "excess_return": row.get("excess_return_5d") if scored else None,
                    "correct": (None if stance == "NO_EDGE" else _truthy(row["verdict_correct"])) if scored else None,
                    "created_at": verdict_created,
                    "signal_card_id": None,
                    "signal_type": "house",
                    "validation_status": None,
                    "confidence": None,
                    "change_at_report": prior_change if scored else None,
                    "market": market_of(verdict_ticker),
                    "model": "",
                    "prompt_tokens": 0,
                    "completion_tokens": 0,
                    "horizon_days": days,
                })
            continue
        calls.append({
            "id": int(row["id"]),
            "verdict_id": int(row["id"]),
            "source": "house",
            "ticker": verdict_ticker,
            "agent_id": None,
            "agent_name": "House",
            "direction": action,
            "conviction": row["conviction"],
            "probability_up": row.get("probability_up"),
            "expected_move_pct": row.get("expected_move_pct"),
            "change_pct": row["actual_change_1w"],
            "benchmark_return": row.get("benchmark_return_5d"),
            "excess_return": row.get("excess_return_5d"),
            "correct": None if action == "NO_EDGE" else _truthy(row["verdict_correct"]),
            "created_at": verdict_created,
            "signal_card_id": None,
            "signal_type": "house",
            "validation_status": None,
            "confidence": None,
            "change_at_report": prior_change,
            "market": market_of(verdict_ticker),
            "model": "",
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "horizon_days": scored_days,
        })

    wanted_market = (market or "").strip().lower()
    wanted_source = (source or "all").strip().lower()
    wanted_agent = (agent or "").strip().lower()
    wanted_horizon = str(horizon or "all").strip().lower()
    horizon_days = {"5": 5, "63": 63, "252": 252}.get(wanted_horizon)
    filtered = []
    for call in calls:
        if wanted_market in {"us", "hk"} and call["market"] != wanted_market:
            continue
        if wanted_source in {"analyst", "house"} and call["source"] != wanted_source:
            continue
        if wanted_agent and wanted_agent not in str(call.get("agent_name") or "").lower():
            continue
        if not _in_range(call.get("created_at"), date_from, date_to):
            continue
        if not call.get("direction"):
            continue
        if horizon_days is not None and int(call.get("horizon_days") or 5) != horizon_days:
            continue
        filtered.append(call)
    report = summarize(filtered)
    report["horizon_trading_days"] = horizon_days
    report["filters"] = {
        "market": wanted_market or "all",
        "source": wanted_source,
        "agent": agent or "",
        "date_from": date_from,
        "date_to": date_to,
        "horizon": wanted_horizon if horizon_days else "all",
    }
    return report
