"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BarChart3, CheckCircle2, Clock, Eye, Gavel, ShieldCheck, Target, XCircle } from "lucide-react";

import { fetchAblation, fetchAccuracyStats, fetchChiefVerdictAccuracy, fetchReport, fetchReports, fetchSignals } from "@/lib/api";
import type { ChiefVerdictRecord, Prediction, ReportDetail, Signal, SignalTypeBreakdown } from "@/types/api";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/StateMessage";
import { MetricChip, Pill, type PillVariant } from "@/components/primitives";
import { ConvictionPips } from "@/components/IntuitionSignals";
import { HorizonBadges } from "@/components/HorizonCalls";
import { HubSubNav } from "@/components/HubSubNav";
import { PERFORMANCE_SUB_NAV } from "@/lib/hub-nav";
import {
  SignalQuickInspectDrawer,
  type SignalQuickInspectOutcomeContext,
} from "@/components/SignalQuickInspectDrawer";
import {
  HouseVerdictInspectDrawer,
  type HouseVerdictOutcomeContext,
} from "@/components/HouseVerdictInspectDrawer";
import { stripCitationTags } from "@/lib/citations";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { useMarket, marketForTicker, MARKET_LABELS } from "@/lib/market-context";

const SIGNAL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "gray",
};

// Below this many matured checks, accuracy figures are too small a sample to be
// statistically meaningful — we surface a persistent caveat to say so.
const ACCURACY_SIGNIFICANCE_MIN = 30;

interface AblationResultPayload {
  total_reports_analyzed?: number;
  reports_with_pipeline_state?: number;
  retry_rate_pct?: number;
  avg_discrepancies_before?: number;
  avg_discrepancies_after?: number;
  discrepancy_reduction_pct?: number;
  intervention_rate_pct?: number;
  avg_citation_rate_pct?: number;
  status_counts?: Record<string, number>;
  summary_bullets?: string[];
}

function fmtPct(value: number | null | undefined, digits = 1): string {
  if (value == null || Number.isNaN(value)) return "-";
  return `${value.toFixed(digits)}%`;
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function fmtMoney(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "-";
  return `$${value.toFixed(2)}`;
}

function hitRateVisual(pct: number | null | undefined): {
  barColor: string;
  fgColor: string;
  variant: PillVariant;
  tierLabel: string;
} {
  if (pct == null || !Number.isFinite(pct)) {
    return {
      barColor: "var(--al-on-surface-muted)",
      fgColor: "var(--al-on-surface-muted)",
      variant: "gray",
      tierLabel: "Pending",
    };
  }
  if (pct >= 60) {
    return {
      barColor: "var(--al-bullish)",
      fgColor: "var(--al-green-fg)",
      variant: "green",
      tierLabel: "Strong",
    };
  }
  if (pct >= 45) {
    return {
      barColor: "var(--al-amber-bold)",
      fgColor: "var(--al-amber-fg)",
      variant: "amber",
      tierLabel: "Mid",
    };
  }
  return {
    barColor: "var(--al-bearish)",
    fgColor: "var(--al-red-fg)",
    variant: "red",
    tierLabel: "Weak",
  };
}

function reportAccuracy(report: ReportDetail) {
  const checked = report.predictions.filter((prediction) => prediction.prediction_correct != null);
  const correct = checked.filter((prediction) => prediction.prediction_correct).length;
  const pending = report.predictions.length - checked.length;
  return {
    checked: checked.length,
    correct,
    pending,
    accuracy: checked.length ? Math.round((correct / checked.length) * 1000) / 10 : null,
  };
}

function buildPredictionOutcomeContext(
  prediction: Prediction,
): SignalQuickInspectOutcomeContext {
  const benchmarkTicker = marketForTicker(prediction.ticker) === "hk" ? "^HSI" : "SPY";
  if (prediction.prediction_correct == null) {
    return {
      label: "PENDING",
      variant: "gray",
      returnPct: prediction.actual_change_1w,
      benchmarkTicker,
    };
  }
  return {
    label: prediction.prediction_correct ? "HIT" : "MISS",
    variant: prediction.prediction_correct ? "green" : "red",
    returnPct: prediction.actual_change_1w,
    benchmarkTicker,
  };
}

function PredictionCard({
  prediction,
  onInspect,
}: {
  prediction: Prediction;
  onInspect: (cardId: number, outcomeContext: SignalQuickInspectOutcomeContext) => void;
}) {
  const direction = (prediction.ai_direction ?? "NEUTRAL").toUpperCase() as Signal;
  const result =
    prediction.prediction_correct == null
      ? { label: "pending", variant: "gray" as PillVariant, Icon: Clock }
      : prediction.prediction_correct
        ? { label: "correct", variant: "green" as PillVariant, Icon: CheckCircle2 }
        : { label: "missed", variant: "red" as PillVariant, Icon: XCircle };
  const ResultIcon = result.Icon;
  const actualChange = prediction.actual_change_1w;
  const cleanReasoning = stripCitationTags(prediction.ai_reasoning);
  const cleanRisk = stripCitationTags(prediction.ai_risk);
  const signalCardId = prediction.signal_card_id;

  return (
    <article className="flex min-w-0 flex-col rounded-xl border p-4" style={{ borderColor: "var(--al-outline)" }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-mono text-lg font-bold">{prediction.ticker}</div>
          <div className="mt-1 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            {fmtMoney(prediction.price_at_report)} at report
            {prediction.price_1w_later != null ? ` -> ${fmtMoney(prediction.price_1w_later)}` : " -> awaiting"}
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-1.5">
          <Pill variant={SIGNAL_VARIANT[direction] ?? "gray"}>{direction.toLowerCase()}</Pill>
          <Pill variant={result.variant}>
            <ResultIcon className="size-3" aria-hidden />
            {result.label}
          </Pill>
        </div>
      </div>

      {prediction.ai_predicted_change ? (
        <div className="mt-3 text-sm font-semibold">Expected move: {prediction.ai_predicted_change}</div>
      ) : null}

      {actualChange != null ? (
        <div className="mt-3 flex items-center gap-3 text-xs">
          <div className="bar-track flex-1">
            <div
              className={actualChange >= 0 ? "bar-fill bar-bullish" : "bar-fill bar-bearish"}
              style={{ width: `${Math.min(100, Math.max(8, Math.abs(actualChange) * 8))}%` }}
            />
          </div>
          <span
            className="tabular-nums font-semibold"
            style={{ color: actualChange >= 0 ? "var(--al-bullish)" : "var(--al-bearish)" }}
          >
            {actualChange >= 0 ? "+" : ""}{actualChange.toFixed(1)}%
          </span>
        </div>
      ) : null}

      {cleanReasoning ? (
        <p className="mt-3 line-clamp-3 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
          {cleanReasoning}
        </p>
      ) : null}
      {cleanRisk ? (
        <p className="mt-2 line-clamp-2 text-xs text-amber-600 dark:text-amber-400">Risk: {cleanRisk}</p>
      ) : null}

      {signalCardId != null ? (
        <div
          className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs"
          style={{ borderColor: "var(--al-outline)" }}
        >
          <Link
            href={`/signals/${signalCardId}`}
            className="inline-flex items-center gap-1 font-semibold hover:underline"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Full Memo
            <ArrowRight className="size-3" aria-hidden />
          </Link>
          <button
            type="button"
            onClick={() =>
              onInspect(signalCardId, buildPredictionOutcomeContext(prediction))
            }
            aria-label={`Inspect ${prediction.ticker} prediction`}
            title={`Quick inspect ${prediction.ticker} thesis & citations`}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            style={{
              borderColor: "var(--al-outline)",
              backgroundColor: "var(--al-surface-elevated)",
              color: "var(--al-on-surface)",
            }}
          >
            <Eye className="size-3 shrink-0" aria-hidden="true" />
            <span>Inspect</span>
          </button>
        </div>
      ) : null}
    </article>
  );
}

function MagneticAccuracyKpiCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
}) {
  const magneticProps = useMagneticPointerProps<HTMLDivElement>();
  return (
    <div
      data-testid="accuracy-kpi-card"
      {...magneticProps}
      className="al-metric-chip al-magnetic-card min-w-0 border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
    >
      <span className="al-metric-chip-label">{label}</span>
      <span className="al-metric-chip-value">{value}</span>
      {sub ? <span className="al-metric-chip-sub">{sub}</span> : null}
    </div>
  );
}

function AccuracyTimeline({ reports }: { reports: ReportDetail[] }) {
  const rows = reports.map((report) => ({ report, ...reportAccuracy(report) })).filter((row) => row.report.predictions.length > 0);

  return (
    <section className="min-w-0 space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="al-eyebrow">Accuracy over time</div>
          <h2 className="mt-1 text-lg">Per-report prediction score</h2>
        </div>
        <BarChart3 className="size-5 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
      </div>

      {rows.some((row) => row.accuracy != null) ? (
        <div className="space-y-3">
          {rows.slice(0, 12).map((row) => {
            const visual = hitRateVisual(row.accuracy);
            const pctValue = row.accuracy == null ? 0 : Math.max(0, Math.min(100, row.accuracy));
            return (
              <div key={row.report.id} className="grid min-w-0 gap-2 sm:grid-cols-[170px_1fr_110px] sm:items-center">
                <div className="min-w-0">
                  <Link href={`/reports/${row.report.id}`} className="block truncate text-sm font-semibold hover:underline">
                    {row.report.sector_name}
                  </Link>
                  <div className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>{fmtDate(row.report.created_at)}</div>
                </div>
                <div
                  className="bar-track h-2.5"
                  role="progressbar"
                  aria-label={`${row.report.sector_name} report accuracy`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(pctValue)}
                >
                  <div
                    className="bar-fill al-bar-fill-smooth"
                    style={{ width: `${pctValue.toFixed(1)}%`, backgroundColor: visual.barColor }}
                  />
                </div>
                <div className="text-right text-sm font-semibold tabular-nums" style={{ color: visual.fgColor }}>
                  {row.accuracy == null ? "pending" : `${row.accuracy.toFixed(1)}%`}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border p-5 text-sm leading-6" style={{ borderColor: "var(--al-outline)", color: "var(--al-on-surface-muted)" }}>
          Accuracy tracking activates after predictions mature. Run analyses now; one week later, the system can score the actual price path against the AI call.
        </div>
      )}
    </section>
  );
}

function ReportSelector({
  reports,
  selectedId,
  setSelectedId,
}: {
  reports: ReportDetail[];
  selectedId: number | null;
  setSelectedId: (id: number) => void;
}) {
  if (!reports.length) return null;

  return (
    <section className="min-w-0 max-w-full space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]">
      <div>
        <div className="al-eyebrow">Report ledger</div>
        <h2 className="mt-1 text-lg">Predictions by report</h2>
      </div>
      <div className="flex max-w-full gap-2 overflow-x-auto pb-1">
        {reports.map((report) => {
          const stats = reportAccuracy(report);
          const active = selectedId === report.id;
          const visual = hitRateVisual(stats.accuracy);
          return (
            <button
              key={report.id}
              type="button"
              onClick={() => setSelectedId(report.id)}
              className="min-w-[230px] shrink-0 rounded-xl border px-3 py-3 text-left transition"
              style={{
                borderColor: active ? "var(--al-gold)" : "var(--al-outline)",
                background: active ? "rgba(200,169,81,0.10)" : "transparent",
              }}
            >
              <div className="text-sm font-semibold">{report.sector_name}</div>
              <div className="mt-1 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>{fmtDate(report.created_at)}</div>
              <div className="mt-3 flex gap-1.5">
                <Pill variant={visual.variant}>
                  {stats.accuracy == null ? "pending" : `${stats.accuracy.toFixed(1)}%`}
                </Pill>
                <Pill variant="gray">{report.predictions.length} calls</Pill>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function AblationStudy() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["ablation"],
    queryFn: fetchAblation,
    staleTime: 5 * 60_000,
  });

  if (isLoading) return <Skeleton className="h-44 w-full rounded-2xl" />;
  if (isError)
    return (
      <ErrorState
        title="Failed to load validation study"
        detail={String(error)}
        onRetry={() => refetch()}
      />
    );
  if (!data) return null;

  const result = data as AblationResultPayload;

  return (
    <section className="min-w-0 space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="al-eyebrow">Validation impact</div>
          <h2 className="mt-1 text-lg">Numerical claim checking</h2>
        </div>
        <ShieldCheck className="size-5 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
        <MetricChip label="Reports" value={(result.total_reports_analyzed ?? 0).toLocaleString("en-US")} />
        <MetricChip label="Retry rate" value={fmtPct(result.retry_rate_pct)} />
        <MetricChip label="Discrepancy cut" value={fmtPct(result.discrepancy_reduction_pct)} />
        <MetricChip label="Citation rate" value={fmtPct(result.avg_citation_rate_pct)} />
      </div>
      {result.summary_bullets?.length ? (
        <div className="grid gap-2 md:grid-cols-2">
          {result.summary_bullets.slice(0, 4).map((bullet) => (
            <div key={bullet} className="rounded-xl border p-3 text-sm leading-6" style={{ borderColor: "var(--al-outline)", color: "var(--al-on-surface-muted)" }}>
              {bullet}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function SignalTypeBreakdownSection({ byType }: { byType: Record<string, SignalTypeBreakdown> }) {
  const rows = Object.entries(byType)
    .filter(([, value]) => value.total > 0)
    .sort((a, b) => {
      const accA = a[1].accuracy_pct ?? -1;
      const accB = b[1].accuracy_pct ?? -1;
      if (accB !== accA) return accB - accA;
      return b[1].total - a[1].total;
    });
  if (!rows.length) return null;

  return (
    <section className="min-w-0 space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="al-eyebrow">Where the edge lives</div>
          <h2 className="mt-1 text-lg">Hit rate by signal type</h2>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ backgroundColor: "var(--al-bullish)" }} aria-hidden />
            ≥60% Strong
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ backgroundColor: "var(--al-amber-bold)" }} aria-hidden />
            45–59% Mid
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ backgroundColor: "var(--al-bearish)" }} aria-hidden />
            &lt;45% Weak
          </span>
          <Target className="size-4 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
        </div>
      </div>

      <div className="space-y-2.5">
        {rows.map(([type, value]) => {
          const pct = value.accuracy_pct;
          const clampedPct = pct == null || !Number.isFinite(pct) ? 0 : Math.max(0, Math.min(100, pct));
          const visual = hitRateVisual(pct);
          const cleanLabel = type.replace(/_/g, " ").toLowerCase();

          return (
            <div
              key={type}
              className="min-w-0 space-y-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/65 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-semibold capitalize text-[var(--al-on-surface)]">
                    {cleanLabel}
                  </span>
                  <Pill variant={visual.variant} className="normal-case">
                    {visual.tierLabel}
                  </Pill>
                </div>

                <div className="shrink-0 text-right text-sm tabular-nums">
                  <span className="font-bold" style={{ color: visual.fgColor }}>
                    {pct == null ? "pending" : `${pct.toFixed(1)}%`}
                  </span>
                  <span className="ml-1.5 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                    ({value.correct.toLocaleString("en-US")}/{value.total.toLocaleString("en-US")})
                  </span>
                </div>
              </div>

              <div
                className="relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
                role="progressbar"
                aria-label={`${cleanLabel} hit rate`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(clampedPct)}
              >
                <div
                  className="al-bar-fill-smooth h-full rounded-full"
                  style={{
                    width: `${clampedPct.toFixed(1)}%`,
                    backgroundColor: visual.barColor,
                  }}
                />
                <span
                  aria-hidden="true"
                  title="50% coin-flip reference"
                  className="pointer-events-none absolute inset-y-0 left-1/2 w-[1px] bg-slate-400/50 dark:bg-slate-500/60"
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function ScoringMethodology() {
  return (
    <details className="rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]">
      <summary className="cursor-pointer text-sm font-semibold">
        How outcomes are scored
      </summary>
      <div className="mt-3 space-y-2 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
        <p>
          Every directional call is stored with the price at the time of the report. A background job
          runs daily and, once a prediction is at least <span className="font-semibold">7 days</span> old,
          records the current price as the realised ~1-week move.
        </p>
        <p>
          A call counts as <span className="font-semibold text-green-600 dark:text-green-400">correct</span> when a
          BULLISH call rose, a BEARISH call fell, or a NEUTRAL call moved less than 2% either way. The figures
          here are a directional hit-rate, not a tradeable backtest — they ignore position sizing, fees, and
          slippage, and a one-week horizon is short. Read them as evidence of calibration, not a return claim.
        </p>
      </div>
    </details>
  );
}

const VERDICT_ACTION_VARIANT: Record<string, PillVariant> = {
  BUY: "green",
  SELL: "red",
  HOLD: "amber",
  NO_EDGE: "gray",
};

function buildHouseRecordOutcomeContext(
  record: ChiefVerdictRecord,
): HouseVerdictOutcomeContext {
  const benchmarkTicker = marketForTicker(record.ticker) === "hk" ? "^HSI" : "SPY";
  const label =
    record.verdict_correct == null
      ? "PENDING"
      : record.verdict_correct
        ? "HIT"
        : "MISS";
  const variant: "green" | "red" | "gray" =
    record.verdict_correct == null
      ? "gray"
      : record.verdict_correct
        ? "green"
        : "red";
  return {
    label,
    variant,
    action: record.action,
    conviction: record.conviction,
    returnPct: record.actual_change_1w,
    benchmarkTicker,
    excessPct: null,
    createdAt: record.created_at,
  };
}

function HouseCallRow({
  record,
  onInspect,
}: {
  record: ChiefVerdictRecord;
  onInspect: (
    ticker: string,
    verdictId: number,
    outcomeContext: HouseVerdictOutcomeContext,
  ) => void;
}) {
  const result =
    record.verdict_correct == null
      ? { label: "pending", variant: "gray" as PillVariant, Icon: Clock }
      : record.verdict_correct
        ? { label: "correct", variant: "green" as PillVariant, Icon: CheckCircle2 }
        : { label: "missed", variant: "red" as PillVariant, Icon: XCircle };
  const ResultIcon = result.Icon;
  const change = record.actual_change_1w;
  const cleanSummary = stripCitationTags(record.deciding_reason || record.summary) || "—";

  return (
    <div className="grid min-w-0 gap-2.5 rounded-xl border p-3 sm:grid-cols-[120px_1fr_auto] sm:items-center" style={{ borderColor: "var(--al-outline)" }}>
      <div className="flex items-center gap-2">
        <span className="font-mono text-sm font-bold">{record.ticker}</span>
        <Pill variant={VERDICT_ACTION_VARIANT[(record.action || "").toUpperCase()] ?? "gray"}>{record.action}</Pill>
      </div>
      <div className="min-w-0 space-y-1">
        <p className="line-clamp-2 text-sm leading-6" style={{ color: "var(--al-on-surface)" }}>
          {cleanSummary}
        </p>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
          <span>{fmtDate(record.created_at)}</span>
          <ConvictionPips conviction={record.conviction} signal={record.action} size="sm" />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {change != null ? (
          <span className="text-sm font-semibold tabular-nums" style={{ color: change >= 0 ? "var(--al-bullish)" : "var(--al-bearish)" }}>
            {change >= 0 ? "+" : ""}{change.toFixed(1)}%
          </span>
        ) : null}
        <Pill variant={result.variant}>
          <ResultIcon className="size-3" aria-hidden />
          {result.label}
        </Pill>
        <button
          type="button"
          onClick={() =>
            onInspect(
              record.ticker,
              record.id,
              buildHouseRecordOutcomeContext(record),
            )
          }
          aria-label={`Inspect ${record.ticker} house verdict`}
          title={`Inspect ${record.ticker} Chief Strategist house verdict`}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
          style={{
            borderColor: "color-mix(in srgb, var(--al-gold) 48%, var(--al-outline))",
            backgroundColor:
              "color-mix(in srgb, var(--al-gold) 13%, var(--al-surface-elevated))",
            color: "var(--al-on-surface)",
          }}
        >
          <Gavel
            className="size-3 shrink-0"
            style={{ color: "var(--al-gold)" }}
            aria-hidden="true"
          />
          <span>Inspect</span>
        </button>
      </div>
    </div>
  );
}

function HouseCallSection({
  onInspectHouse,
}: {
  onInspectHouse: (
    ticker: string,
    verdictId: number,
    outcomeContext: HouseVerdictOutcomeContext,
  ) => void;
}) {
  const { market } = useMarket();
  const { data, isLoading, isError } = useQuery({
    queryKey: ["chief-verdict-accuracy", market],
    queryFn: () => fetchChiefVerdictAccuracy(market),
    staleTime: 60_000,
  });

  if (isLoading) return <Skeleton className="h-44 w-full rounded-2xl" />;
  if (isError || !data) return null;

  const hitRatePct = data.hit_rate != null ? data.hit_rate * 100 : null;
  const hitRate = hitRatePct != null ? `${hitRatePct.toFixed(0)}%` : "-";
  const visual = hitRateVisual(hitRatePct);

  return (
    <section
      className="min-w-0 space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]"
      style={{ borderColor: "var(--al-gold)" }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="al-eyebrow">Chief Strategist</div>
          <h2 className="mt-1 text-lg">House Call track record</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
            The desk&apos;s own auto-generated BUY / SELL / HOLD verdicts, scored against the actual one-week move.
          </p>
        </div>
        <Gavel className="size-5 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
        <MetricChip label="House calls" value={data.total.toLocaleString("en-US")} sub={`${data.buy_calls} buy · ${data.sell_calls} sell · ${data.hold_calls} hold`} />
        <MetricChip label="Matured" value={`${data.checked}/${data.total}`} sub={`${data.total - data.checked} pending`} />
        <MetricChip label="Verdict hit rate" value={hitRate} sub={`${data.correct} correct`} />
        <MetricChip label="Pending checks" value={(data.total - data.checked).toLocaleString("en-US")} sub="awaiting the 5-day close" />
      </div>

      {hitRatePct != null ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium" style={{ color: "var(--al-on-surface-muted)" }}>
              House call directional hit rate
            </span>
            <span className="font-semibold tabular-nums" style={{ color: visual.fgColor }}>
              {hitRatePct.toFixed(1)}% ({data.correct}/{data.checked})
            </span>
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
            role="progressbar"
            aria-label="House call hit rate"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(hitRatePct)}
          >
            <div
              className="al-bar-fill-smooth h-full rounded-full"
              style={{ width: `${Math.min(100, Math.max(0, hitRatePct)).toFixed(1)}%`, backgroundColor: visual.barColor }}
            />
          </div>
        </div>
      ) : null}

      {data.recent.length ? (
        <div className="space-y-2">
          {data.recent.map((record) => (
            <HouseCallRow
              key={record.id}
              record={record}
              onInspect={onInspectHouse}
            />
          ))}
        </div>
      ) : (
        <p className="text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
          No house calls yet. Run an analyst board for a ticker and the Chief Strategist will issue and record its verdict automatically.
        </p>
      )}
    </section>
  );
}

export default function AccuracyPage() {
  const { market } = useMarket();
  const [selectedReportId, setSelectedReportId] = useState<number | null>(null);
  const [inspectedSignal, setInspectedSignal] = useState<{
    cardId: number;
    outcomeContext: SignalQuickInspectOutcomeContext;
  } | null>(null);
  const [inspectedHouseVerdict, setInspectedHouseVerdict] = useState<{
    ticker: string;
    verdictId: number | null;
    outcomeContext: HouseVerdictOutcomeContext;
  } | null>(null);

  const stats = useQuery({ queryKey: ["accuracy"], queryFn: fetchAccuracyStats });
  const signals = useQuery({ queryKey: ["signals", { page_size: 50, market }], queryFn: () => fetchSignals({ page_size: 50, market }) });
  const reportList = useQuery({ queryKey: ["reports", { page_size: 25 }], queryFn: () => fetchReports({ page_size: 25 }) });

  const reportIds = useMemo(() => reportList.data?.items.map((report) => report.id) ?? [], [reportList.data?.items]);
  const reportDetails = useQuery({
    queryKey: ["reports", "prediction-details", reportIds],
    queryFn: () => Promise.all(reportIds.map((id) => fetchReport(id))),
    enabled: reportIds.length > 0,
  });

  const reportsWithPredictions = useMemo(
    () =>
      (reportDetails.data ?? [])
        .map((report) => ({
          ...report,
          predictions: report.predictions.filter((p) => marketForTicker(p.ticker) === market),
        }))
        .filter((report) => report.predictions.length > 0),
    [reportDetails.data, market]
  );
  const selectedReport = reportsWithPredictions.find((report) => report.id === selectedReportId) ?? reportsWithPredictions[0] ?? null;
  const activeSignals = signals.data?.items.filter((signal) => signal.status === "active") ?? [];
  const selectedStats = selectedReport ? reportAccuracy(selectedReport) : null;

  const loading = stats.isLoading || reportList.isLoading || reportDetails.isLoading;

  return (
    <div className="min-w-0 max-w-full space-y-6">
      <HubSubNav items={PERFORMANCE_SUB_NAV} ariaLabel="Performance navigation" />
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="al-eyebrow">Prediction Tracker</div>
          <h1 className="mt-1 text-3xl md:text-4xl">Trust Ledger</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
            Every directional call should become a trackable prediction with a price, a horizon, and a later outcome. This page is an audit trail, not a proof claim, until checks mature.{" "}
            <Link href="/performance" className="underline" style={{ color: "var(--al-gold)" }}>
              Open the performance view
            </Link>{" "}
            for hit rate against baselines, calibration, and a paper portfolio.
          </p>
        </div>
        <Pill variant="gold" className="self-start md:self-auto">outcome ledger</Pill>
      </header>

      {stats.isError ? (
        <ErrorState
          title="Failed to load accuracy stats"
          detail={String(stats.error)}
          onRetry={() => stats.refetch()}
        />
      ) : null}

      {stats.data && stats.data.checked === 0 && stats.data.total > 0 ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100">
          Predictions exist, but none have matured into verified outcomes yet. Treat this page as a tracking ledger, not proof of model accuracy, until the weekly verification job checks real price movement.
        </section>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
        <MagneticAccuracyKpiCard label="Total predictions" value={(stats.data?.total ?? 0).toLocaleString("en-US")} sub="all tracked rows" />
        <MagneticAccuracyKpiCard label="Matured checks" value={stats.data ? `${stats.data.checked}/${stats.data.total}` : "-"} sub={`${stats.data?.unchecked ?? 0} pending`} />
        <MagneticAccuracyKpiCard label="Verified direction accuracy" value={fmtPct(stats.data?.direction_accuracy_pct)} sub={`${stats.data?.direction_correct ?? 0} correct calls`} />
        <MagneticAccuracyKpiCard label="Avg abs error" value={fmtPct(stats.data?.avg_absolute_error_pct, 2)} sub="actual weekly move" />
      </section>

      {stats.data && stats.data.checked > 0 && stats.data.checked < ACCURACY_SIGNIFICANCE_MIN ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-100">
          Only <span className="font-semibold tabular-nums">{stats.data.checked}</span> prediction
          {stats.data.checked === 1 ? " has" : "s have"} matured so far — too few to be statistically
          meaningful. With a sample this small, the accuracy figure above can swing a lot from a single call
          and should be read as an early signal, not a track record. Significance grows as the count climbs
          past ~{ACCURACY_SIGNIFICANCE_MIN}.
        </section>
      ) : null}

      <ScoringMethodology />

      {stats.data && Object.keys(stats.data.by_signal_type).length > 0 ? (
        <SignalTypeBreakdownSection byType={stats.data.by_signal_type} />
      ) : null}

      <HouseCallSection
        onInspectHouse={(ticker, verdictId, outcomeContext) => {
          setInspectedSignal(null);
          setInspectedHouseVerdict({ ticker, verdictId, outcomeContext });
        }}
      />

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-52 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      ) : (
        <>
          <AccuracyTimeline reports={reportsWithPredictions} />
          <ReportSelector reports={reportsWithPredictions} selectedId={selectedReport?.id ?? null} setSelectedId={setSelectedReportId} />

          {selectedReport ? (
            <section className="min-w-0 space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="al-eyebrow">Selected report</div>
                  <h2 className="mt-1 text-xl">{selectedReport.sector_name}</h2>
                  <p className="mt-1 text-sm" style={{ color: "var(--al-on-surface-muted)" }}>{fmtDate(selectedReport.created_at)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <MetricChip label="Accuracy" value={selectedStats?.accuracy == null ? "pending" : `${selectedStats.accuracy.toFixed(1)}%`} />
                  <MetricChip label="Checked" value={selectedStats ? `${selectedStats.checked}/${selectedReport.predictions.length}` : "-"} />
                  <MetricChip label="Pending" value={selectedStats?.pending ?? 0} />
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {selectedReport.predictions.map((prediction) => (
                  <PredictionCard
                    key={prediction.id}
                    prediction={prediction}
                    onInspect={(cardId, outcomeContext) => {
                      setInspectedHouseVerdict(null);
                      setInspectedSignal({ cardId, outcomeContext });
                    }}
                  />
                ))}
              </div>
            </section>
          ) : (
            <section className="rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 text-sm leading-6 shadow-[var(--al-shadow-premium)]" style={{ color: "var(--al-on-surface-muted)" }}>
              No report-level predictions yet. New signal-card runs will now persist prediction rows, so this page should begin filling after the next successful analysis.
            </section>
          )}
        </>
      )}

      <section className="min-w-0 space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="al-eyebrow">Active signal cards</div>
            <h2 className="mt-1 text-lg">Awaiting verification · {MARKET_LABELS[market].short}</h2>
          </div>
          <Target className="size-5 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
        </div>
        {activeSignals.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {activeSignals.slice(0, 9).map((signal) => {
              const cleanOneLine = stripCitationTags(signal.one_line);
              const benchmarkTicker =
                marketForTicker(signal.ticker) === "hk" ? "^HSI" : "SPY";
              return (
                <article
                  key={signal.id}
                  className="al-card-interactive group flex min-w-0 flex-col gap-3 rounded-xl border bg-[var(--al-surface-elevated)]/70 p-4"
                  style={{ borderColor: "var(--al-outline)" }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/signals/${signal.id}`}
                          className="font-mono text-base font-bold tracking-tight text-[var(--al-on-surface)] hover:text-[var(--al-gold)] hover:underline"
                        >
                          {signal.ticker}
                        </Link>
                        {signal.signal_type ? (
                          <span
                            className="truncate rounded-md border px-1.5 py-0.5 text-[10px] font-semibold capitalize"
                            style={{
                              borderColor: "var(--al-outline)",
                              color: "var(--al-on-surface-muted)",
                              backgroundColor: "var(--al-surface-card)",
                            }}
                          >
                            {signal.signal_type.replace(/_/g, " ").toLowerCase()}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                        {fmtDate(signal.created_at)}
                      </div>
                    </div>
                    <Pill variant={SIGNAL_VARIANT[signal.signal]} className="shrink-0">
                      {signal.signal.toLowerCase()}
                    </Pill>
                  </div>

                  {/* Intuition Signal Strip: ConvictionPips + HorizonBadges */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 border-y py-2"
                    style={{ borderColor: "var(--al-outline)" }}
                  >
                    <ConvictionPips
                      conviction={signal.conviction}
                      stated={signal.conviction_stated}
                      signal={signal.signal}
                      size="sm"
                    />
                    <HorizonBadges horizons={signal.horizons} />
                  </div>

                  {cleanOneLine ? (
                    <p className="line-clamp-3 text-sm leading-6 text-[var(--al-on-surface)]">
                      {cleanOneLine}
                    </p>
                  ) : (
                    <p className="text-xs italic" style={{ color: "var(--al-on-surface-muted)" }}>
                      Open signal card to inspect full thesis and evidence.
                    </p>
                  )}

                  <div
                    className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1 text-xs"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    <Link
                      href={`/signals/${signal.id}`}
                      className="inline-flex items-center gap-1 font-medium transition-colors hover:text-[var(--al-gold)]"
                    >
                      <span>Full Memo</span>
                      <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setInspectedHouseVerdict(null);
                        setInspectedSignal({
                          cardId: signal.id,
                          outcomeContext: {
                            label: "PENDING",
                            variant: "gray",
                            benchmarkTicker,
                          },
                        });
                      }}
                      aria-label={`Inspect ${signal.ticker} signal`}
                      title={`Quick inspect ${signal.ticker} thesis & citations`}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                      style={{
                        borderColor: "var(--al-outline)",
                        backgroundColor: "var(--al-surface-card)",
                        color: "var(--al-on-surface)",
                      }}
                    >
                      <Eye className="size-3 shrink-0" aria-hidden="true" />
                      <span>Inspect</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>No active signal cards yet.</p>
        )}
      </section>

      <AblationStudy />

      <SignalQuickInspectDrawer
        cardId={inspectedSignal?.cardId ?? null}
        outcomeContext={inspectedSignal?.outcomeContext ?? null}
        onClose={() => setInspectedSignal(null)}
      />

      <HouseVerdictInspectDrawer
        ticker={inspectedHouseVerdict?.ticker ?? null}
        verdictId={inspectedHouseVerdict?.verdictId ?? null}
        outcomeContext={inspectedHouseVerdict?.outcomeContext ?? null}
        onClose={() => setInspectedHouseVerdict(null)}
      />
    </div>
  );
}
