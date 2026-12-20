"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LineChart } from "lucide-react";

import { fetchPerformance, resolveOutcomes, type PerformanceBreakdown, type PerformanceCall } from "@/lib/api";
import { useMarket } from "@/lib/market-context";
import { ErrorState } from "@/components/StateMessage";
import { MetricChip, Pill, type PillVariant } from "@/components/primitives";
import { HubSubNav } from "@/components/HubSubNav";
import {
  BaselineComparisonChart,
  CalibrationPlot,
  EquityCurveChart,
  formatChartDate,
  OutcomeStreakRibbon,
} from "@/components/PerformanceCharts";
import { PERFORMANCE_SUB_NAV } from "@/lib/hub-nav";
import { Skeleton } from "@/components/ui/skeleton";

function pct(value: number | null | undefined, digits = 1): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${(value * 100).toFixed(digits)}%`;
}

function points(value: number | null | undefined, digits = 2): string {
  if (value == null || Number.isNaN(value)) return "—";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(digits)}%`;
}

function hitRateBarColor(hitRate: number | null | undefined): string {
  if (hitRate == null || !Number.isFinite(hitRate)) return "var(--al-on-surface-muted)";
  if (hitRate >= 0.6) return "var(--al-bullish)";
  if (hitRate >= 0.45) return "var(--al-amber-bold)";
  return "var(--al-bearish)";
}

function BreakdownTable({ title, rows }: { title: string; rows: PerformanceBreakdown[] }) {
  if (!rows.length) return null;
  return (
    <section className="al-glass min-w-0 space-y-3.5 p-5">
      <h2 className="text-lg">{title}</h2>
      <div className="space-y-3">
        {rows.map((row) => {
          const pctValue =
            row.hit_rate == null || !Number.isFinite(row.hit_rate)
              ? 0
              : Math.max(0, Math.min(100, row.hit_rate * 100));
          const fillColor = hitRateBarColor(row.hit_rate);
          return (
            <div key={row.key} className="space-y-1.5 text-sm">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
                <div className="truncate font-medium">{row.key}</div>
                <div className="shrink-0 tabular-nums text-xs">
                  <span
                    className="font-semibold"
                    style={{
                      color:
                        row.hit_rate == null
                          ? "var(--al-on-surface-muted)"
                          : "var(--al-on-surface)",
                    }}
                  >
                    {row.hit_rate == null ? "—" : pct(row.hit_rate)}
                  </span>{" "}
                  <span style={{ color: "var(--al-on-surface-muted)" }}>
                    ({row.correct}/{row.n})
                  </span>
                </div>
              </div>
              <div
                className="bar-track"
                role="progressbar"
                aria-label={`${row.key} hit rate`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(pctValue)}
              >
                <div
                  className="bar-fill al-bar-fill-smooth"
                  style={{
                    width: `${pctValue.toFixed(1)}%`,
                    backgroundColor: fillColor,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function resultPill(call: PerformanceCall): { label: string; variant: PillVariant } {
  if (call.correct == null && call.change_pct == null) return { label: "pending", variant: "gray" };
  if (call.correct == null) return { label: "unscored", variant: "gray" };
  return call.correct ? { label: "hit", variant: "green" } : { label: "miss", variant: "red" };
}

export default function PerformancePage() {
  const { market } = useMarket();
  const queryClient = useQueryClient();
  const [source, setSource] = useState("all");
  const [horizon, setHorizon] = useState("all");
  const [agent, setAgent] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const report = useQuery({
    queryKey: ["performance", { market, source, horizon, agent, dateFrom, dateTo }],
    queryFn: () =>
      fetchPerformance({
        market,
        source,
        horizon,
        agent: agent || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      }),
  });

  const resolve = useMutation({
    mutationFn: resolveOutcomes,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["performance"] });
      queryClient.invalidateQueries({ queryKey: ["performance-latest"] });
      queryClient.invalidateQueries({ queryKey: ["accuracy"] });
    },
  });

  if (report.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (report.isError || !report.data) {
    return <ErrorState detail="The performance report could not be loaded." onRetry={() => report.refetch()} />;
  }

  const data = report.data;
  const lastEquity = data.equity_curve.at(-1)?.equity ?? 1;

  return (
    <div className="space-y-6">
      <HubSubNav items={PERFORMANCE_SUB_NAV} ariaLabel="Performance navigation" />
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="al-eyebrow">Evaluation</div>
          <h1 className="mt-1 text-3xl md:text-4xl">Performance</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
            {horizon === "all"
              ? "Each horizon is scored on its own close (5, 63, or 252 trading days)."
              : horizon === "5"
                ? "Short calls are scored on the close 5 trading days later."
                : "Medium and long calls stay pending until that window closes."}{" "}
            Compared with {market === "hk" ? "the Hang Seng" : "SPY"} for US names and the Hang Seng for Hong Kong names.
            A number is treated as meaningful only after {data.meaningful_min} scored calls. This is a track
            record, not financial advice.
          </p>
        </div>
        <button
          type="button"
          onClick={() => resolve.mutate()}
          disabled={resolve.isPending}
          className="al-gold-gradient rounded-full px-5 py-2 text-sm font-semibold disabled:opacity-60"
        >
          {resolve.isPending ? "Scoring…" : "Resolve now"}
        </button>
      </header>

      {resolve.isError ? (
        <p className="text-sm text-red-600">Scoring did not finish. Try again in a moment.</p>
      ) : null}
      {resolve.data ? (
        <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
          Scored {resolve.data.predictions_resolved} analyst calls and {resolve.data.verdicts_resolved} house calls.
        </p>
      ) : null}

      <section
        aria-label="Performance filters"
        className="al-glass flex flex-col gap-3 p-3.5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-2.5">
          {/* Horizon filter group */}
          <div
            role="group"
            aria-label="Filter by horizon"
            className="flex flex-wrap items-center gap-1.5"
          >
            <span className="al-eyebrow mr-1 shrink-0">Horizon</span>
            {([
              ["all", "All horizons"],
              ["5", "Short · 5d"],
              ["63", "Medium · 3m"],
              ["252", "Long · 1y"],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setHorizon(value)}
                aria-pressed={horizon === value}
                data-active={horizon === value}
                className="al-chip-btn"
              >
                {label}
              </button>
            ))}
          </div>

          <span
            aria-hidden="true"
            className="hidden h-5 w-px shrink-0 bg-[var(--al-outline)] sm:inline-block"
          />

          {/* Desk / Source filter group */}
          <div
            role="group"
            aria-label="Filter by desk source"
            className="flex flex-wrap items-center gap-1.5"
          >
            <span className="al-eyebrow mr-1 shrink-0">Desk</span>
            {([
              ["all", "All"],
              ["analyst", "Analyst"],
              ["house", "House"],
            ] as const).map(([item, label]) => (
              <button
                key={item}
                type="button"
                onClick={() => setSource(item)}
                aria-pressed={source === item}
                data-active={source === item}
                className="al-chip-btn"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--al-outline)]/70 pt-2.5">
          <input
            value={agent}
            onChange={(event) => setAgent(event.target.value)}
            placeholder="Analyst name"
            aria-label="Filter by analyst name"
            className="min-w-0 max-w-full rounded-full border bg-[var(--al-surface-elevated)] px-3 py-1.5 text-xs text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus:border-[var(--al-gold)]/55 focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25"
            style={{ borderColor: "var(--al-outline)" }}
          />
          <input
            type="date"
            value={dateFrom}
            onChange={(event) => setDateFrom(event.target.value)}
            aria-label="Start date"
            className="min-w-0 max-w-full rounded-full border bg-[var(--al-surface-elevated)] px-3 py-1.5 text-xs text-[var(--al-on-surface)] focus:border-[var(--al-gold)]/55 focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25"
            style={{ borderColor: "var(--al-outline)" }}
          />
          <input
            type="date"
            value={dateTo}
            onChange={(event) => setDateTo(event.target.value)}
            aria-label="End date"
            className="min-w-0 max-w-full rounded-full border bg-[var(--al-surface-elevated)] px-3 py-1.5 text-xs text-[var(--al-on-surface)] focus:border-[var(--al-gold)]/55 focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25"
            style={{ borderColor: "var(--al-outline)" }}
          />
        </div>
      </section>

      {!data.meaningful ? (
        <p className="rounded-xl border px-4 py-3 text-sm" style={{ borderColor: "var(--al-outline)" }}>
          {data.counts.scored} scored call{data.counts.scored === 1 ? "" : "s"} so far
          {data.counts.pending ? `, ${data.counts.pending} still inside the horizon` : ""}. Hit rate is shown,
          and it is not treated as a stable edge until {data.meaningful_min} calls have matured.
        </p>
      ) : null}

      {data.alerts.map((alert) => (
        <p key={alert} className="rounded-xl border px-4 py-3 text-sm text-amber-700 dark:text-amber-300" style={{ borderColor: "var(--al-outline)" }}>
          {alert}
        </p>
      ))}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <MetricChip
          label="Active Dir. Hit"
          hint="Hit rate on active directional BUY/SELL/BULLISH/BEARISH calls only — excludes flat HOLD/NEUTRAL and NO_EDGE abstentions."
          value={pct(data.directional_hit_rate ?? data.hit_rate)}
          sub={
            data.counts.directional_scored != null
              ? `${data.counts.directional_correct ?? 0}/${data.counts.directional_scored} active`
              : `${data.counts.correct}/${data.counts.scored} scored`
          }
        />
        <MetricChip
          label="Coverage"
          hint="Share of resolved calls where the analyst took an active directional view vs holding or abstaining."
          value={pct(data.coverage_rate, 0)}
          sub={
            data.counts.abstained
              ? `${data.counts.abstained} NO_EDGE · ${data.counts.neutral_scored ?? 0} hold`
              : `${data.counts.neutral_scored ?? 0} range-bound`
          }
        />
        <MetricChip label="Overall Hit" value={pct(data.hit_rate)} sub={`${data.counts.correct}/${data.counts.scored} total`} />
        <MetricChip
          label="95% interval"
          value={data.wilson_low == null ? "—" : `${pct(data.wilson_low, 0)}–${pct(data.wilson_high, 0)}`}
          sub={data.significant ? "Differs from a coin flip" : "Not yet significant"}
        />
        <MetricChip label="Followed return" value={points(data.avg_followed_return_pct)} sub="Average, long or short the call" />
        <MetricChip label="Excess vs benchmark" value={points(data.avg_excess_followed_pct)} sub="Same window as the index" />
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="al-glass min-w-0 space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <LineChart className="size-4 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
              <h2 className="text-lg">Baselines</h2>
            </div>
            <span
              className="rounded-full border px-2.5 py-0.5 tabular-nums font-mono text-[11px] font-semibold"
              style={{ borderColor: "var(--al-outline)", color: "var(--al-on-surface-muted)" }}
            >
              Benchmark move {points(data.baselines.benchmark_avg_pct)}
            </span>
          </div>
          <BaselineComparisonChart
            activeHitRate={data.directional_hit_rate ?? null}
            overallHitRate={data.hit_rate}
            wilsonLow={data.directional_wilson_low ?? data.wilson_low}
            wilsonHigh={data.directional_wilson_high ?? data.wilson_high}
            baselines={data.baselines}
            significant={data.significant}
            meaningful={data.meaningful}
          />
        </section>

        <section className="al-glass min-w-0 space-y-4 p-5">
          <div className="space-y-1">
            <h2 className="text-lg">House paper portfolio</h2>
            <p className="text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
              Equal weight on each house call, in order. Buy and sell calls pay 10 bps. Ending equity{" "}
              <span className="tabular-nums font-mono font-semibold" style={{ color: "var(--al-on-surface)" }}>
                {lastEquity.toFixed(3)}×
              </span>
              , max drawdown {data.max_drawdown_pct.toFixed(1)}%, trades {data.turnover}
              {data.sharpe != null ? `, Sharpe ${data.sharpe.toFixed(2)}` : ""}.
            </p>
          </div>
          <EquityCurveChart
            points={data.equity_curve}
            maxDrawdownPct={data.max_drawdown_pct}
          />
        </section>
      </div>

      <section className="al-glass min-w-0 space-y-3 p-5">
        <h2 className="text-lg">Recent outcome streak</h2>
        <OutcomeStreakRibbon calls={data.calls} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <BreakdownTable title="By analyst" rows={data.by_agent} />
        <BreakdownTable title="House vs analysts" rows={data.by_source} />
        <section className="al-glass min-w-0 space-y-4 p-5">
          <div className="space-y-1">
            <h2 className="text-lg">Calibration</h2>
            <p className="text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
              Brier score {data.brier_score ?? "—"}. Information coefficient {data.information_coefficient ?? "—"}.
              {data.cost_per_correct_usd != null
                ? ` About $${data.cost_per_correct_usd.toFixed(3)} of recorded model cost per correct call.`
                : " Model cost appears here once runs record token totals. The Spend page has the full bill."}
            </p>
          </div>
          <CalibrationPlot
            buckets={data.calibration}
            brierScore={data.brier_score}
          />
        </section>
        <BreakdownTable title="By market" rows={data.by_market} />
      </div>

      <section className="al-glass min-w-0 space-y-3 p-5">
        <h2 className="text-lg">Calls</h2>
        <div className="space-y-2">
          {data.calls.length === 0 ? (
            <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
              No directional calls in this filter yet.
            </p>
          ) : (
            data.calls.map((call, index) => {
              const result = resultPill(call);
              const rowKey = `${call.source}-${call.id}-${index}`;
              const inner = (
                <div className="al-row-interactive grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border px-3.5 py-2.5" style={{ borderColor: "var(--al-outline)" }}>
                  <div className="min-w-0">
                    <div className="font-mono text-sm font-semibold">{call.ticker}</div>
                    <div className="truncate text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                      {call.source === "house" ? "House" : call.agent_name || "Analyst"} · {call.direction}
                      {call.created_at
                        ? ` · ${formatChartDate(call.created_at)}`
                        : ""}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {call.change_pct != null ? (
                      <span className="text-xs tabular-nums">{points(call.change_pct, 1)}</span>
                    ) : null}
                    <Pill variant={result.variant}>{result.label}</Pill>
                  </div>
                </div>
              );
              return call.signal_card_id ? (
                <Link key={rowKey} href={`/signals/${call.signal_card_id}`}>
                  {inner}
                </Link>
              ) : (
                <div key={rowKey}>{inner}</div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
