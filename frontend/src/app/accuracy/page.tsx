"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BarChart3, Briefcase, Check, CheckCircle2, ChevronDown, Clock, Copy, Eye, Gavel, Printer, ShieldCheck, Star, Target, XCircle } from "lucide-react";

import { fetchAblation, fetchAccuracyStats, fetchChiefVerdictAccuracy, fetchReport, fetchReports, fetchSignals } from "@/lib/api";
import type { AccuracyStats, ChiefVerdictAccuracy, ChiefVerdictRecord, Prediction, ReportDetail, Signal, SignalTypeBreakdown } from "@/types/api";
import { sortAccuracyBySignalType } from "@/components/AccuracyStats";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/StateMessage";
import { MetricChip, Pill, type PillVariant } from "@/components/primitives";
import { ConvictionPips } from "@/components/IntuitionSignals";
import { HorizonBadges } from "@/components/HorizonCalls";
import { HubSubNav } from "@/components/HubSubNav";
import { BacktestProofStrip } from "@/components/BacktestProofStrip";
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
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { useMarket, marketForTicker, MARKET_LABELS, type MarketId } from "@/lib/market-context";
import { normalizePortfolioTicker, usePortfolioState } from "@/lib/portfolio-store";
import { usePinnedTickers } from "@/lib/pinned-tickers-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

const SIGNAL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "gray",
};

// Below this many matured checks, accuracy figures are too small a sample to be
// statistically meaningful — we surface a persistent caveat to say so.
const ACCURACY_SIGNIFICANCE_MIN = 30;
const DEFAULT_VISIBLE_AUDIT_ROWS = 10;

type SampleMaturityTier = "meaningful" | "early" | "pending";

interface SampleMaturityMeta {
  tier: SampleMaturityTier;
  scored: number;
  label: string;
  title: string;
  pillClassName: string;
}

function resolveSampleMaturity(
  rawScored: number | null | undefined,
): SampleMaturityMeta {
  const scored =
    typeof rawScored === "number" && Number.isFinite(rawScored)
      ? Math.max(0, Math.floor(rawScored))
      : 0;
  const formattedScored = scored.toLocaleString("en-US");
  if (scored >= ACCURACY_SIGNIFICANCE_MIN) {
    return {
      tier: "meaningful",
      scored,
      label: `Statistically meaningful · ${formattedScored} scored`,
      title: `Statistically meaningful sample (${formattedScored} scored calls >= ${ACCURACY_SIGNIFICANCE_MIN} threshold)`,
      pillClassName:
        "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300",
    };
  }
  if (scored > 0) {
    return {
      tier: "early",
      scored,
      label: `Early sample · ${formattedScored}/${ACCURACY_SIGNIFICANCE_MIN} scored`,
      title: `Early sample (${formattedScored}/${ACCURACY_SIGNIFICANCE_MIN} scored calls) — directional until ${ACCURACY_SIGNIFICANCE_MIN} checks settle`,
      pillClassName:
        "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
    };
  }
  return {
    tier: "pending",
    scored: 0,
    label: `Awaiting 5d settlement · 0/${ACCURACY_SIGNIFICANCE_MIN}`,
    title: `Awaiting 5-trading-day settlement (0/${ACCURACY_SIGNIFICANCE_MIN} scored calls)`,
    pillClassName:
      "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-200",
  };
}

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

function fmtMoney(value: number | null | undefined, ticker?: string | null): string {
  if (value == null || Number.isNaN(value)) return "-";
  const prefix = marketForTicker(ticker) === "hk" ? "HK$" : "$";
  return `${prefix}${value.toFixed(2)}`;
}

type OutcomeFilter = "all" | "hit" | "miss" | "pending";

const OUTCOME_FILTER_META: ReadonlyArray<{ id: OutcomeFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "hit", label: "Hits" },
  { id: "miss", label: "Misses" },
  { id: "pending", label: "Pending" },
];

const OUTCOME_FILTER_LABELS: Record<OutcomeFilter, string> = {
  all: "All",
  hit: "Hits",
  miss: "Misses",
  pending: "Pending",
};

const OUTCOME_EMPTY_NOUNS: Record<OutcomeFilter, string> = {
  all: "tracked",
  hit: "hit",
  miss: "missed",
  pending: "pending",
};

function sanitizeMdCell(value: string | null | undefined): string {
  if (!value) return "-";
  return value.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim() || "-";
}

function normalizeCanonicalTicker(raw: string | null | undefined): string {
  const norm = normalizePortfolioTicker(raw ?? "");
  if (!norm) return "";
  const hkShort = /^(\d{1,3})\.HK$/.exec(norm);
  if (hkShort) return `${hkShort[1].padStart(4, "0")}.HK`;
  const hkLeadingZero = /^0+(\d{4})\.HK$/.exec(norm);
  if (hkLeadingZero) return `${hkLeadingZero[1]}.HK`;
  return norm;
}

function matchesOutcomeFilter(
  correct: boolean | null | undefined,
  outcomeFilter: OutcomeFilter,
): boolean {
  if (outcomeFilter === "hit") return correct === true;
  if (outcomeFilter === "miss") return correct === false;
  if (outcomeFilter === "pending") return correct == null;
  return true;
}

function formatPredictionOutcomeLabel(prediction: Prediction): "HIT" | "MISS" | "PENDING" {
  if (prediction.prediction_correct === true) return "HIT";
  if (prediction.prediction_correct === false) return "MISS";
  return "PENDING";
}

function appendHouseCallsMarkdownTable(
  lines: string[],
  rows: readonly ChiefVerdictRecord[],
  emptyLine: string,
) {
  if (rows.length > 0) {
    lines.push(
      "| Ticker | Action | Conviction | Realized 1W | Outcome |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const rec of rows) {
      const realized =
        rec.actual_change_1w != null
          ? `${rec.actual_change_1w >= 0 ? "+" : ""}${rec.actual_change_1w.toFixed(1)}%`
          : "-";
      const outcome =
        rec.verdict_correct == null
          ? "Pending"
          : rec.verdict_correct
            ? "Hit"
            : "Miss";
      lines.push(
        `| ${sanitizeMdCell(rec.ticker)} | ${sanitizeMdCell(rec.action)} | ${rec.conviction}/5 | ${realized} | ${outcome} |`,
      );
    }
  } else {
    lines.push(emptyLine);
  }
}

function buildAccuracyAuditMarkdown(params: {
  market: MarketId;
  snapshotDate: string;
  stats: AccuracyStats | null;
  chiefVerdict: ChiefVerdictAccuracy | null;
  ablation: AblationResultPayload | null;
  selectedReport: ReportDetail | null;
  outcomeFilter: OutcomeFilter;
  visiblePredictions: Prediction[];
  myBookOnly?: boolean;
  pinnedOnly?: boolean;
  visibleHouseCalls?: ChiefVerdictRecord[];
}): string {
  const {
    market,
    snapshotDate,
    stats,
    chiefVerdict,
    ablation,
    selectedReport,
    outcomeFilter,
    visiblePredictions,
    myBookOnly = false,
    pinnedOnly = false,
    visibleHouseCalls,
  } = params;
  const marketScopeLabel =
    market === "hk" ? "Hong Kong (HKEX)" : "US Equities (US)";
  const filterLabel = OUTCOME_FILTER_LABELS[outcomeFilter];
  const scopeLabel =
    myBookOnly && pinnedOnly
      ? "My Book & Pinned Only"
      : myBookOnly
        ? "My Book Only"
        : pinnedOnly
          ? "Pinned Only"
          : "";
  const scopeHeaderSuffix = scopeLabel ? ` · **Scope: ${scopeLabel}**` : "";
  const emptyScopePrefix =
    myBookOnly && pinnedOnly
      ? "My Book & Pinned "
      : myBookOnly
        ? "My Book "
        : pinnedOnly
          ? "Pinned "
          : "";
  const effectiveHouseCalls =
    visibleHouseCalls ??
    (chiefVerdict?.recent ?? []).filter((rec) =>
      matchesOutcomeFilter(rec.verdict_correct, outcomeFilter),
    );
  const pendingTotal = stats
    ? typeof stats.pending_predictions === "number" &&
      Number.isFinite(stats.pending_predictions)
      ? stats.pending_predictions
      : stats.unchecked
    : 0;
  const scoredSuffix =
    stats &&
    typeof stats.scored_rate_pct === "number" &&
    Number.isFinite(stats.scored_rate_pct)
      ? ` · ${stats.scored_rate_pct.toFixed(1)}% scored`
      : "";
  const directionalSuffix =
    stats &&
    typeof stats.directional_share_pct === "number" &&
    Number.isFinite(stats.directional_share_pct)
      ? ` · ${stats.directional_share_pct.toFixed(1)}% directional`
      : "";
  const sampleMaturity = stats ? resolveSampleMaturity(stats.checked) : null;
  const lines: string[] = [
    "# MarketPulse Institutional Accuracy Audit",
    "",
    `**Market:** ${marketScopeLabel} · **Date:** ${snapshotDate} · **Outcome Filter:** ${filterLabel}${scopeHeaderSuffix}`,
    "",
    "## Overall Prediction Accuracy",
    `- **Overall Accuracy:** ${fmtPct(stats?.direction_accuracy_pct)}${stats ? ` (${stats.direction_correct.toLocaleString("en-US")} correct${directionalSuffix})` : ""}`,
    `- **Checked / Total Calls:** ${stats ? `${stats.checked.toLocaleString("en-US")}/${stats.total.toLocaleString("en-US")} (${pendingTotal.toLocaleString("en-US")} pending${scoredSuffix})` : "-"}`,
    `- **Sample Maturity:** ${sampleMaturity ? sampleMaturity.label : "-"}`,
    `- **Avg Abs Error (1W):** ${fmtPct(stats?.avg_absolute_error_pct, 2)}`,
  ];

  const chiefHitRatePct =
    chiefVerdict && chiefVerdict.hit_rate != null && Number.isFinite(chiefVerdict.hit_rate)
      ? chiefVerdict.hit_rate * 100
      : null;

  lines.push(
    "",
    "## Chief Strategist Verdict Track Record",
    `- **Chief Verdict Hit Rate:** ${fmtPct(chiefHitRatePct)}${chiefVerdict ? ` (${chiefVerdict.correct.toLocaleString("en-US")}/${chiefVerdict.checked.toLocaleString("en-US")} matured · ${chiefVerdict.total.toLocaleString("en-US")} total)` : ""}`,
    `- **Action Mix:** ${chiefVerdict ? `${chiefVerdict.buy_calls} BUY · ${chiefVerdict.sell_calls} SELL · ${chiefVerdict.hold_calls} HOLD` : "-"}`,
  );

  if (selectedReport && chiefVerdict && chiefVerdict.recent.length > 0) {
    lines.push("");
    appendHouseCallsMarkdownTable(
      lines,
      effectiveHouseCalls,
      `- No ${emptyScopePrefix}${OUTCOME_EMPTY_NOUNS[outcomeFilter]} house calls visible for the current filter.`,
    );
  }

  const signalTypeRows = Object.entries(stats?.by_signal_type ?? {})
    .filter(([, value]) => value.total > 0)
    .sort((a, b) => {
      const accA = a[1].accuracy_pct ?? -1;
      const accB = b[1].accuracy_pct ?? -1;
      if (accB !== accA) return accB - accA;
      return b[1].total - a[1].total;
    });

  lines.push("", "## Signal Type Breakdown");
  if (signalTypeRows.length > 0) {
    lines.push(
      "| Signal Type | Hit Rate | Correct / Total |",
      "| --- | --- | --- |",
    );
    for (const [type, value] of signalTypeRows) {
      const cleanType = sanitizeMdCell(type.replace(/_/g, " ").toLowerCase());
      const rate = value.accuracy_pct == null ? "pending" : `${value.accuracy_pct.toFixed(1)}%`;
      lines.push(`| ${cleanType} | ${rate} | ${value.correct}/${value.total} |`);
    }
  } else {
    lines.push("- No signal-type breakdown recorded yet.");
  }

  lines.push(
    "",
    "## Validation & Ablation Study",
    `- **Reports Analyzed:** ${ablation ? (ablation.total_reports_analyzed ?? 0).toLocaleString("en-US") : "-"}`,
    `- **Retry Rate:** ${fmtPct(ablation?.retry_rate_pct)}`,
    `- **Discrepancy Reduction:** ${fmtPct(ablation?.discrepancy_reduction_pct)}`,
    `- **Avg Citation Rate:** ${fmtPct(ablation?.avg_citation_rate_pct)}`,
  );

  const scopeHeadingSuffix = scopeLabel ? ` · Scope: ${scopeLabel}` : "";
  const shownRowCount = selectedReport
    ? visiblePredictions.length
    : effectiveHouseCalls.length;
  const reportHeading = selectedReport
    ? `${sanitizeMdCell(selectedReport.sector_name)} (Filter: ${filterLabel}${scopeHeadingSuffix} · ${shownRowCount} shown)`
    : `Filter: ${filterLabel}${scopeHeadingSuffix} · ${shownRowCount} shown`;

  lines.push("", `## Audited Predictions — ${reportHeading}`);
  if (visiblePredictions.length > 0) {
    lines.push(
      "| Ticker | Direction | Price Path | Expected Move | Realized 1W | Outcome |",
      "| --- | --- | --- | --- | --- | --- |",
    );
    for (const prediction of visiblePredictions) {
      const direction = (prediction.ai_direction ?? "NEUTRAL").toUpperCase();
      const priceStart = fmtMoney(prediction.price_at_report, prediction.ticker);
      const priceEnd =
        prediction.price_1w_later != null
          ? fmtMoney(prediction.price_1w_later, prediction.ticker)
          : "awaiting";
      const expected = sanitizeMdCell(prediction.ai_predicted_change);
      const realized =
        prediction.actual_change_1w != null
          ? `${prediction.actual_change_1w >= 0 ? "+" : ""}${prediction.actual_change_1w.toFixed(1)}%`
          : "-";
      const outcome = formatPredictionOutcomeLabel(prediction);
      lines.push(
        `| ${sanitizeMdCell(prediction.ticker)} | ${direction} | ${priceStart} -> ${priceEnd} | ${expected} | ${realized} | ${outcome} |`,
      );
    }
  } else if (!selectedReport && chiefVerdict && chiefVerdict.recent.length > 0) {
    appendHouseCallsMarkdownTable(
      lines,
      effectiveHouseCalls,
      `- No ${emptyScopePrefix}${OUTCOME_EMPTY_NOUNS[outcomeFilter]} house calls visible for the current filter.`,
    );
  } else {
    lines.push(
      `- No ${emptyScopePrefix}${OUTCOME_EMPTY_NOUNS[outcomeFilter]} predictions visible for the current filter.`,
    );
  }

  lines.push(
    "",
    "> Directional calibration audit generated by MarketPulse — not financial advice.",
  );

  return lines.join("\n");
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
  isInBook = false,
  isPinned = false,
}: {
  prediction: Prediction;
  onInspect: (cardId: number, outcomeContext: SignalQuickInspectOutcomeContext) => void;
  isInBook?: boolean;
  isPinned?: boolean;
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

  const outcomeKey =
    prediction.prediction_correct === true
      ? "hit"
      : prediction.prediction_correct === false
        ? "miss"
        : "pending";

  return (
    <article
      data-testid={`accuracy-prediction-card-${prediction.id}`}
      data-outcome={outcomeKey}
      className="flex min-w-0 flex-col rounded-xl border p-4"
      style={{ borderColor: "var(--al-outline)" }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <div className="font-mono text-lg font-bold">{prediction.ticker}</div>
            {isInBook ? (
              <span
                data-testid={`accuracy-pred-in-book-${prediction.id}`}
                data-ticker={normalizeCanonicalTicker(prediction.ticker)}
                title="Held in portfolio"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              >
                <Briefcase className="size-2.5 shrink-0" aria-hidden="true" />
                <span>In Book</span>
              </span>
            ) : null}
            {isPinned ? (
              <span
                data-testid="accuracy-pinned-badge"
                data-ticker={normalizeCanonicalTicker(prediction.ticker)}
                title="Pinned stock idea"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              >
                <Star className="size-2.5 shrink-0 fill-current" aria-hidden="true" />
                <span>Pinned</span>
              </span>
            ) : null}
          </div>
          <div className="mt-1 text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
            {fmtMoney(prediction.price_at_report, prediction.ticker)} at report
            {prediction.price_1w_later != null ? ` -> ${fmtMoney(prediction.price_1w_later, prediction.ticker)}` : " -> awaiting"}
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
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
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
      className="al-metric-chip al-magnetic-card min-w-0 max-w-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] shadow-[var(--al-shadow-premium)]"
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
    <section
      data-testid="accuracy-timeline-section"
      className="min-w-0 space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]"
    >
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
        <div className="rounded-xl border p-4 text-sm leading-6" style={{ borderColor: "var(--al-outline)", color: "var(--al-on-surface-muted)" }}>
          Scores activate once 7-day checks mature.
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
  if (reports.length <= 1) return null;

  return (
    <section
      data-testid="accuracy-report-selector"
      className="min-w-0 max-w-full space-y-3 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5"
    >
      <div>
        <div className="al-eyebrow">Report ledger</div>
        <h2 className="mt-1 text-lg">Select report</h2>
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
              className={cn(
                "min-w-[230px] shrink-0 cursor-pointer rounded-xl border px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                active
                  ? "border-[var(--al-gold)] bg-[#fef9eb] dark:bg-[#241d0c]"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-card)] hover:border-[var(--al-gold)]",
              )}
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

function AblationStudy({
  data,
  isLoading,
  isError,
  error,
  onRetry,
}: {
  data: AblationResultPayload | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  if (isLoading) return <Skeleton className="h-44 w-full rounded-2xl" />;
  if (isError)
    return (
      <ErrorState
        title="Failed to load validation study"
        detail={String(error)}
        onRetry={onRetry}
      />
    );
  if (!data) return null;

  const result = data;

  return (
    <section
      data-testid="accuracy-ablation-section"
      className="min-w-0 space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]"
    >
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

type SignalTypePageSortMode = "accuracy" | "total" | "alpha";

const SIGNAL_TYPE_PAGE_SORT_OPTIONS: ReadonlyArray<{
  id: SignalTypePageSortMode;
  label: string;
}> = [
  { id: "accuracy", label: "Hit Rate %" },
  { id: "total", label: "Volume" },
  { id: "alpha", label: "A–Z" },
];

function buildSignalTypeBreakdownMarkdown(
  rows: ReadonlyArray<[string, SignalTypeBreakdown]>,
  sortMode: SignalTypePageSortMode,
): string {
  const sortLabel =
    SIGNAL_TYPE_PAGE_SORT_OPTIONS.find((opt) => opt.id === sortMode)?.label ??
    "Hit Rate %";
  const lines: string[] = [
    "# MarketPulse Hit Rate by Signal Type",
    "",
    `**Sorted by:** ${sortLabel}`,
    "",
    "| Signal Type | Hit Rate | Correct / Total | Tier |",
    "| --- | --- | --- | --- |",
  ];
  for (const [type, value] of rows) {
    const cleanType = sanitizeMdCell(type.replace(/_/g, " ").toLowerCase());
    const pct = value.accuracy_pct;
    const rate =
      pct == null || !Number.isFinite(pct) ? "pending" : `${pct.toFixed(1)}%`;
    const tier = hitRateVisual(pct).tierLabel;
    lines.push(
      `| ${cleanType} | ${rate} | ${value.correct}/${value.total} | ${tier} |`,
    );
  }
  return lines.join("\n");
}

function SignalTypeBreakdownSection({ byType }: { byType: Record<string, SignalTypeBreakdown> }) {
  const [sortMode, setSortMode] = useState<SignalTypePageSortMode>("accuracy");
  const [copiedBreakdown, setCopiedBreakdown] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const copyRequestSeqRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      copyRequestSeqRef.current += 1;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const activeEntries = useMemo(
    () => Object.entries(byType).filter(([, value]) => value.total > 0),
    [byType],
  );

  const rows = useMemo(() => {
    if (sortMode === "alpha") {
      return activeEntries.slice().sort((a, b) => {
        const cmp = a[0].toLowerCase().localeCompare(b[0].toLowerCase());
        if (cmp !== 0) return cmp;
        return a[0].localeCompare(b[0]);
      });
    }
    return sortAccuracyBySignalType(activeEntries, sortMode);
  }, [activeEntries, sortMode]);

  if (!rows.length) return null;

  function handleSelectSortMode(nextMode: SignalTypePageSortMode) {
    setSortMode(nextMode);
    playDeskSound("tick");
    copyRequestSeqRef.current += 1;
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    setCopiedBreakdown(false);
  }

  async function handleCopyBreakdown() {
    const requestSeq = ++copyRequestSeqRef.current;
    const markdown = buildSignalTypeBreakdownMarkdown(rows, sortMode);
    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }
    if (
      !copied ||
      !isMountedRef.current ||
      requestSeq !== copyRequestSeqRef.current
    ) {
      return;
    }
    playDeskSound("tick");
    setCopiedBreakdown(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      if (isMountedRef.current) {
        setCopiedBreakdown(false);
      }
    }, 1800);
  }

  return (
    <section
      data-testid="accuracy-page-signal-type-section"
      className="min-w-0 max-w-full space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]"
    >
      <div className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="al-eyebrow">Where the edge lives</div>
          <h2 className="mt-1 text-lg">Hit rate by signal type</h2>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3 text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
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

          <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {rows.length > 1 ? (
              <div
                data-testid="accuracy-page-type-sort-bar"
                role="group"
                aria-label="Sort signal type hit rates"
                className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
                {SIGNAL_TYPE_PAGE_SORT_OPTIONS.map((option) => {
                  const isActive = sortMode === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      data-testid={`accuracy-page-type-sort-${option.id}`}
                      aria-pressed={isActive}
                      data-active={isActive ? "true" : "false"}
                      onClick={() => handleSelectSortMode(option.id)}
                      className={cn(
                        "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        isActive
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-slate-50 text-slate-600 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#0f172a] dark:text-slate-300 dark:hover:text-white",
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            ) : null}

            <button
              type="button"
              data-testid="accuracy-page-copy-breakdown-btn"
              data-copied={copiedBreakdown ? "true" : "false"}
              onClick={() => void handleCopyBreakdown()}
              aria-label={
                copiedBreakdown
                  ? "Copied signal type hit rate breakdown"
                  : "Copy signal type hit rate breakdown as Markdown"
              }
              title="Copy sorted signal type breakdown as Markdown"
              className={cn(
                "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                copiedBreakdown
                  ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-600 dark:text-white"
                  : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#0f172a] dark:text-slate-200 dark:hover:text-white",
              )}
            >
              {copiedBreakdown ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy Breakdown</span>
                </>
              )}
            </button>
          </div>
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
              data-testid={`accuracy-page-signal-type-row-${type}`}
              data-signal-type={type}
              className="min-w-0 max-w-full space-y-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3.5"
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
                  className="pointer-events-none absolute inset-y-0 left-1/2 w-[1px] bg-slate-300 dark:bg-slate-600"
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
    <details
      data-testid="accuracy-methodology-details"
      className="rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]"
    >
      <summary className="cursor-pointer text-sm font-semibold">
        How outcomes are scored
      </summary>
      <div className="mt-3 space-y-2 text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
        <p>
          Calls are timestamped at report price and scored automatically once{" "}
          <span className="font-semibold">7 days</span> elapse.
        </p>
        <p>
          <span className="font-semibold text-green-600 dark:text-green-400">Correct</span>{" "}
          means BULLISH rose, BEARISH fell, or NEUTRAL stayed within ±2% (directional calibration, not a fee-adjusted backtest).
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
  isInBook = false,
  isPinned = false,
}: {
  record: ChiefVerdictRecord;
  onInspect: (
    ticker: string,
    verdictId: number,
    outcomeContext: HouseVerdictOutcomeContext,
  ) => void;
  isInBook?: boolean;
  isPinned?: boolean;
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
    <div
      data-testid={`accuracy-house-row-${record.id}`}
      className="grid min-w-0 gap-2.5 rounded-xl border p-3 sm:grid-cols-[minmax(140px,auto)_1fr_auto] sm:items-center"
      style={{ borderColor: "var(--al-outline)" }}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="font-mono text-sm font-bold">{record.ticker}</span>
        <Pill variant={VERDICT_ACTION_VARIANT[(record.action || "").toUpperCase()] ?? "gray"}>{record.action}</Pill>
        {isInBook ? (
          <span
            data-testid={`accuracy-house-in-book-${record.id}`}
            data-ticker={normalizeCanonicalTicker(record.ticker)}
            title="Held in portfolio"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
          >
            <Briefcase className="size-2.5 shrink-0" aria-hidden="true" />
            <span>In Book</span>
          </span>
        ) : null}
        {isPinned ? (
          <span
            data-testid="accuracy-pinned-badge"
            data-ticker={normalizeCanonicalTicker(record.ticker)}
            title="Pinned stock idea"
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
          >
            <Star className="size-2.5 shrink-0 fill-current" aria-hidden="true" />
            <span>Pinned</span>
          </span>
        ) : null}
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
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-[11px] font-semibold text-[#7c5a00] transition-colors hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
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

function OutcomeFilterBar({
  outcomeFilter,
  counts,
  onSelect,
  ownedMatchCount,
  myBookOnly,
  onToggleMyBookOnly,
  pinnedMatchCount,
  pinnedOnly,
  onTogglePinnedOnly,
}: {
  outcomeFilter: OutcomeFilter;
  counts: Record<OutcomeFilter, number>;
  onSelect: (filter: OutcomeFilter) => void;
  ownedMatchCount: number;
  myBookOnly: boolean;
  onToggleMyBookOnly: () => void;
  pinnedMatchCount: number;
  pinnedOnly: boolean;
  onTogglePinnedOnly: () => void;
}) {
  return (
    <div
      data-testid="accuracy-outcome-filter-bar"
      role="group"
      aria-label="Filter predictions by outcome"
      className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
    >
      {OUTCOME_FILTER_META.map((chip) => {
        const isActive = outcomeFilter === chip.id;
        const count = counts[chip.id];
        return (
          <button
            key={chip.id}
            type="button"
            data-testid={`accuracy-filter-${chip.id}`}
            data-active={isActive ? "true" : "false"}
            aria-pressed={isActive}
            onClick={() => onSelect(chip.id)}
            className={cn(
              "inline-flex shrink-0 max-w-full cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              isActive
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#1e293b] dark:text-slate-200 dark:hover:text-white",
            )}
          >
            {chip.label} ({count})
          </button>
        );
      })}

      {ownedMatchCount > 0 || pinnedMatchCount > 0 ? (
        <span
          aria-hidden="true"
          className="hidden h-4 w-px shrink-0 bg-[var(--al-outline)] sm:inline-block"
        />
      ) : null}

      {ownedMatchCount > 0 ? (
        <button
          type="button"
          data-testid="accuracy-my-book-filter-btn"
          data-active={myBookOnly ? "true" : "false"}
          aria-pressed={myBookOnly}
          onClick={onToggleMyBookOnly}
          title={
            myBookOnly
              ? "Show all house calls and report predictions"
              : `Filter house calls & report predictions to your held positions (${ownedMatchCount})`
          }
          className={cn(
            "al-print-hide print:hidden inline-flex shrink-0 max-w-full cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
            myBookOnly
              ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#1e293b] dark:text-slate-200 dark:hover:text-white",
          )}
        >
          <Briefcase className="size-3 shrink-0" aria-hidden="true" />
          <span>{`My Book (${ownedMatchCount})`}</span>
        </button>
      ) : null}

      {pinnedMatchCount > 0 ? (
        <button
          type="button"
          data-testid="accuracy-pinned-filter-btn"
          data-active={pinnedOnly ? "true" : "false"}
          aria-pressed={pinnedOnly}
          onClick={onTogglePinnedOnly}
          title={
            pinnedOnly
              ? "Show all house calls and report predictions"
              : `Filter house calls & report predictions to your pinned tickers (${pinnedMatchCount})`
          }
          className={cn(
            "al-print-hide print:hidden inline-flex shrink-0 max-w-full cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
            pinnedOnly
              ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)] hover:text-slate-900 dark:bg-[#1e293b] dark:text-slate-200 dark:hover:text-white",
          )}
        >
          <Star
            className={cn("size-3.5 shrink-0", pinnedOnly && "fill-current")}
            aria-hidden="true"
          />
          <span>{`Pinned (${pinnedMatchCount})`}</span>
        </button>
      ) : null}
    </div>
  );
}

function HouseCallSection({
  market,
  data,
  isLoading,
  isError,
  onInspectHouse,
  showOutcomeFilter,
  outcomeFilter,
  onSelectOutcomeFilter,
  ownedTickerSet,
  ownedMatchCount,
  myBookOnly,
  onToggleMyBookOnly,
  pinnedTickerSet,
  pinnedMatchCount,
  pinnedOnly,
  onTogglePinnedOnly,
  onResetFilters,
}: {
  market: MarketId;
  data: ChiefVerdictAccuracy | undefined;
  isLoading: boolean;
  isError: boolean;
  onInspectHouse: (
    ticker: string,
    verdictId: number,
    outcomeContext: HouseVerdictOutcomeContext,
  ) => void;
  showOutcomeFilter: boolean;
  outcomeFilter: OutcomeFilter;
  onSelectOutcomeFilter: (filter: OutcomeFilter) => void;
  ownedTickerSet: ReadonlySet<string>;
  ownedMatchCount: number;
  myBookOnly: boolean;
  onToggleMyBookOnly: () => void;
  pinnedTickerSet: ReadonlySet<string>;
  pinnedMatchCount: number;
  pinnedOnly: boolean;
  onTogglePinnedOnly: () => void;
  onResetFilters: () => void;
}) {
  const [expandedHouseForFilter, setExpandedHouseForFilter] = useState<string | null>(null);

  if (isLoading) return <Skeleton className="h-44 w-full rounded-2xl" />;
  if (isError || !data) return null;

  const hitRatePct = data.hit_rate != null ? data.hit_rate * 100 : null;
  const hitRate = hitRatePct != null ? `${hitRatePct.toFixed(0)}%` : "-";
  const visual = hitRateVisual(hitRatePct);

  let personalScopedRecent = data.recent;
  if (myBookOnly) {
    personalScopedRecent = personalScopedRecent.filter((rec) =>
      ownedTickerSet.has(normalizeCanonicalTicker(rec.ticker)),
    );
  }
  if (pinnedOnly) {
    personalScopedRecent = personalScopedRecent.filter((rec) =>
      pinnedTickerSet.has(normalizeCanonicalTicker(rec.ticker)),
    );
  }

  let houseHits = 0;
  let houseMisses = 0;
  let housePending = 0;
  for (const rec of personalScopedRecent) {
    if (rec.verdict_correct === true) houseHits += 1;
    else if (rec.verdict_correct === false) houseMisses += 1;
    else housePending += 1;
  }
  const houseOutcomeCounts: Record<OutcomeFilter, number> = {
    all: personalScopedRecent.length,
    hit: houseHits,
    miss: houseMisses,
    pending: housePending,
  };
  const visibleRecent = personalScopedRecent.filter((rec) =>
    matchesOutcomeFilter(rec.verdict_correct, outcomeFilter),
  );
  const houseFilterSignature = `${market}|${outcomeFilter}|${myBookOnly ? "book" : "all"}|${pinnedOnly ? "pin" : "all"}`;
  const showAllHouse = expandedHouseForFilter === houseFilterSignature;
  const hasMoreHouse = visibleRecent.length > DEFAULT_VISIBLE_AUDIT_ROWS;
  const displayedRecent =
    hasMoreHouse && !showAllHouse
      ? visibleRecent.slice(0, DEFAULT_VISIBLE_AUDIT_ROWS)
      : visibleRecent;

  return (
    <section
      data-testid="accuracy-house-calls-section"
      className="min-w-0 space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]"
      style={{ borderColor: "var(--al-gold)" }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="al-eyebrow">Chief Strategist</div>
          <h2 className="mt-1 text-lg">House Call track record</h2>
          <p
            data-testid="accuracy-house-subtitle"
            className="mt-1 text-sm leading-6"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Chief Strategist verdicts scored at 1W.
          </p>
        </div>
        <Gavel className="size-5 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
        <MetricChip label="House calls" value={data.total.toLocaleString("en-US")} sub={`${data.buy_calls} buy · ${data.sell_calls} sell · ${data.hold_calls} hold`} />
        <MetricChip label="Matured" value={`${data.checked}/${data.total}`} sub={`${data.total - data.checked} pending`} />
        <MetricChip label="Verdict hit rate" value={hitRate} sub={`${data.correct} correct`} />
        <MetricChip label="Pending checks" value={(data.total - data.checked).toLocaleString("en-US")} sub="awaiting 1W close" />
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
        <div className="space-y-3">
          {showOutcomeFilter ? (
            <OutcomeFilterBar
              outcomeFilter={outcomeFilter}
              counts={houseOutcomeCounts}
              onSelect={onSelectOutcomeFilter}
              ownedMatchCount={ownedMatchCount}
              myBookOnly={myBookOnly}
              onToggleMyBookOnly={onToggleMyBookOnly}
              pinnedMatchCount={pinnedMatchCount}
              pinnedOnly={pinnedOnly}
              onTogglePinnedOnly={onTogglePinnedOnly}
            />
          ) : null}

          {displayedRecent.length > 0 ? (
            <>
              <div className="space-y-2">
                {displayedRecent.map((record) => {
                  const canonical = normalizeCanonicalTicker(record.ticker);
                  return (
                    <HouseCallRow
                      key={record.id}
                      record={record}
                      onInspect={onInspectHouse}
                      isInBook={ownedTickerSet.has(canonical)}
                      isPinned={pinnedTickerSet.has(canonical)}
                    />
                  );
                })}
              </div>

              {hasMoreHouse ? (
                <div
                  data-testid={
                    showOutcomeFilter
                      ? "accuracy-ledger-pagination-bar"
                      : "accuracy-house-pagination-bar"
                  }
                  className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-2.5 text-xs text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a] print:hidden"
                >
                  <span className="font-mono font-semibold tabular-nums">
                    Showing {displayedRecent.length} of {visibleRecent.length}
                  </span>
                  <button
                    type="button"
                    data-testid={
                      showOutcomeFilter
                        ? "accuracy-ledger-toggle-all"
                        : "accuracy-house-toggle-all"
                    }
                    aria-expanded={showAllHouse}
                    onClick={() => {
                      playDeskSound("tick");
                      setExpandedHouseForFilter((prev) =>
                        prev === houseFilterSignature ? null : houseFilterSignature,
                      );
                    }}
                    className="inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-white px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#faf0cf] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#171207] dark:text-[#f5d57a] dark:hover:bg-[#312610]"
                  >
                    <span>
                      {showAllHouse
                        ? `Show top ${DEFAULT_VISIBLE_AUDIT_ROWS}`
                        : `Show all ${visibleRecent.length}`}
                    </span>
                    <ChevronDown
                      className={cn(
                        "size-3.5 shrink-0 transition-transform duration-150",
                        showAllHouse && "rotate-180",
                      )}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <div
              data-testid={
                showOutcomeFilter
                  ? "accuracy-outcome-empty"
                  : "accuracy-house-outcome-empty"
              }
              className="flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-5 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-sm font-semibold text-[var(--al-on-surface)]">
                  {myBookOnly && pinnedOnly
                    ? outcomeFilter === "all"
                      ? "No held & pinned house calls in this view"
                      : `No ${OUTCOME_EMPTY_NOUNS[outcomeFilter]} house calls for My Book & Pinned in this view`
                    : myBookOnly
                      ? outcomeFilter === "all"
                        ? "No held-book house calls in this view"
                        : `No ${OUTCOME_EMPTY_NOUNS[outcomeFilter]} house calls for My Book in this view`
                      : pinnedOnly
                        ? outcomeFilter === "all"
                          ? "No pinned house calls in this view"
                          : `No ${OUTCOME_EMPTY_NOUNS[outcomeFilter]} house calls for Pinned in this view`
                        : `No ${OUTCOME_EMPTY_NOUNS[outcomeFilter]} house calls in this view`}
                </p>
                <p className="text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
                  Reset filters to view all {data.recent.length.toLocaleString("en-US")}{" "}
                  {data.recent.length === 1 ? "verdict" : "verdicts"}.
                </p>
              </div>
              <button
                type="button"
                data-testid={
                  showOutcomeFilter
                    ? "accuracy-filter-reset-btn"
                    : "accuracy-house-filter-reset-btn"
                }
                onClick={onResetFilters}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
              >
                Show All
              </button>
            </div>
          )}
        </div>
      ) : (
        <p className="text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
          No house calls recorded yet.
        </p>
      )}
    </section>
  );
}

export default function AccuracyPage() {
  const { market } = useMarket();
  const portfolioState = usePortfolioState();
  const pinnedTickers = usePinnedTickers();
  const [selectedReportId, setSelectedReportId] = useState<number | null>(null);
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>("all");
  const [myBookFilterMarket, setMyBookFilterMarket] = useState<MarketId | null>(null);
  const [pinnedFilterMarket, setPinnedFilterMarket] = useState<MarketId | null>(null);
  const [expandedLedgerForFilter, setExpandedLedgerForFilter] = useState<string | null>(null);
  const [showDeepAudit, setShowDeepAudit] = useState(false);
  const [copiedAudit, setCopiedAudit] = useState(false);
  const isMountedRef = useRef(true);
  const copyAuditTimerRef = useRef<number | null>(null);
  const [inspectedSignal, setInspectedSignal] = useState<{
    cardId: number;
    outcomeContext: SignalQuickInspectOutcomeContext;
  } | null>(null);
  const [inspectedHouseVerdict, setInspectedHouseVerdict] = useState<{
    ticker: string;
    verdictId: number | null;
    outcomeContext: HouseVerdictOutcomeContext;
  } | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyAuditTimerRef.current !== null) {
        window.clearTimeout(copyAuditTimerRef.current);
        copyAuditTimerRef.current = null;
      }
    };
  }, []);

  const marketScope =
    (market as string) === "all" || !market ? undefined : market;
  const stats = useQuery({
    queryKey: ["accuracy", marketScope ?? "all"],
    queryFn: () =>
      marketScope !== undefined
        ? fetchAccuracyStats(marketScope)
        : fetchAccuracyStats(),
    placeholderData: (previousData) => previousData,
  });
  const chiefVerdict = useQuery({
    queryKey: ["chief-verdict-accuracy", market],
    queryFn: () => fetchChiefVerdictAccuracy(market),
    staleTime: 60_000,
  });
  const ablation = useQuery({
    queryKey: ["ablation"],
    queryFn: fetchAblation,
    staleTime: 5 * 60_000,
  });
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

  const ownedTickerSet = useMemo(() => {
    const set = new Set<string>();
    for (const holding of portfolioState.holdings) {
      if (!Number.isFinite(holding.shares) || holding.shares <= 0) continue;
      const canonical = normalizeCanonicalTicker(holding.ticker);
      if (canonical) set.add(canonical);
    }
    return set;
  }, [portfolioState.holdings]);

  const ownedMatchCount = useMemo(() => {
    if (ownedTickerSet.size === 0) return 0;
    let count = 0;
    for (const rec of chiefVerdict.data?.recent ?? []) {
      const canonical = normalizeCanonicalTicker(rec.ticker);
      if (canonical && ownedTickerSet.has(canonical)) count += 1;
    }
    for (const prediction of selectedReport?.predictions ?? []) {
      const canonical = normalizeCanonicalTicker(prediction.ticker);
      if (canonical && ownedTickerSet.has(canonical)) count += 1;
    }
    return count;
  }, [ownedTickerSet, chiefVerdict.data?.recent, selectedReport]);

  const effectiveMyBookOnly =
    myBookFilterMarket === market && ownedMatchCount > 0;

  const pinnedTickerSet = useMemo(() => {
    const set = new Set<string>();
    for (const rawTicker of pinnedTickers) {
      const canonical = normalizeCanonicalTicker(rawTicker);
      if (canonical) set.add(canonical);
    }
    return set;
  }, [pinnedTickers]);

  const pinnedMatchCount = useMemo(() => {
    if (pinnedTickerSet.size === 0) return 0;
    let count = 0;
    for (const rec of chiefVerdict.data?.recent ?? []) {
      const canonical = normalizeCanonicalTicker(rec.ticker);
      if (canonical && pinnedTickerSet.has(canonical)) count += 1;
    }
    for (const prediction of selectedReport?.predictions ?? []) {
      const canonical = normalizeCanonicalTicker(prediction.ticker);
      if (canonical && pinnedTickerSet.has(canonical)) count += 1;
    }
    return count;
  }, [pinnedTickerSet, chiefVerdict.data?.recent, selectedReport]);

  const pinnedOnly = pinnedFilterMarket === market;
  const effectivePinnedOnly = pinnedOnly && pinnedMatchCount > 0;

  const personalScopedPredictions = useMemo(() => {
    let list = selectedReport?.predictions ?? [];
    if (effectiveMyBookOnly) {
      list = list.filter((prediction) =>
        ownedTickerSet.has(normalizeCanonicalTicker(prediction.ticker)),
      );
    }
    if (effectivePinnedOnly) {
      list = list.filter((prediction) =>
        pinnedTickerSet.has(normalizeCanonicalTicker(prediction.ticker)),
      );
    }
    return list;
  }, [
    selectedReport,
    effectiveMyBookOnly,
    ownedTickerSet,
    effectivePinnedOnly,
    pinnedTickerSet,
  ]);

  const outcomeCounts = useMemo(() => {
    let hit = 0;
    let miss = 0;
    let pending = 0;
    for (const prediction of personalScopedPredictions) {
      if (prediction.prediction_correct === true) hit += 1;
      else if (prediction.prediction_correct === false) miss += 1;
      else pending += 1;
    }
    return { all: personalScopedPredictions.length, hit, miss, pending };
  }, [personalScopedPredictions]);

  const filteredPredictions = useMemo(
    () =>
      personalScopedPredictions.filter((prediction) =>
        matchesOutcomeFilter(prediction.prediction_correct, outcomeFilter),
      ),
    [personalScopedPredictions, outcomeFilter],
  );

  const ledgerFilterSignature = `${market}|${selectedReport?.id ?? "none"}|${outcomeFilter}|${effectiveMyBookOnly ? "book" : "all"}|${effectivePinnedOnly ? "pin" : "all"}`;
  const showAllPredictions = expandedLedgerForFilter === ledgerFilterSignature;
  const hasMorePredictions = filteredPredictions.length > DEFAULT_VISIBLE_AUDIT_ROWS;
  const displayedPredictions =
    hasMorePredictions && !showAllPredictions
      ? filteredPredictions.slice(0, DEFAULT_VISIBLE_AUDIT_ROWS)
      : filteredPredictions;

  const visibleHouseCalls = useMemo(() => {
    let scoped = chiefVerdict.data?.recent ?? [];
    if (effectiveMyBookOnly) {
      scoped = scoped.filter((rec) =>
        ownedTickerSet.has(normalizeCanonicalTicker(rec.ticker)),
      );
    }
    if (effectivePinnedOnly) {
      scoped = scoped.filter((rec) =>
        pinnedTickerSet.has(normalizeCanonicalTicker(rec.ticker)),
      );
    }
    return scoped.filter((rec) =>
      matchesOutcomeFilter(rec.verdict_correct, outcomeFilter),
    );
  }, [
    chiefVerdict.data?.recent,
    effectiveMyBookOnly,
    ownedTickerSet,
    effectivePinnedOnly,
    pinnedTickerSet,
    outcomeFilter,
  ]);

  function handleSelectOutcomeFilter(next: OutcomeFilter) {
    if (next !== outcomeFilter) {
      playDeskSound("tick");
      setOutcomeFilter(next);
    }
  }

  function handleToggleMyBookOnly() {
    if (ownedMatchCount === 0 && !effectiveMyBookOnly) return;
    playDeskSound("tick");
    setMyBookFilterMarket(effectiveMyBookOnly ? null : market);
  }

  function handleTogglePinnedOnly() {
    if (pinnedMatchCount === 0 && !effectivePinnedOnly) return;
    playDeskSound("tick");
    setPinnedFilterMarket(effectivePinnedOnly ? null : market);
  }

  function handleResetFilters() {
    if (outcomeFilter !== "all" || effectiveMyBookOnly || effectivePinnedOnly) {
      playDeskSound("tick");
    }
    setOutcomeFilter("all");
    setMyBookFilterMarket(null);
    setPinnedFilterMarket(null);
  }

  async function handleCopyAudit() {
    const markdown = buildAccuracyAuditMarkdown({
      market,
      snapshotDate: new Date().toISOString().slice(0, 10),
      stats: stats.data ?? null,
      chiefVerdict: chiefVerdict.data ?? null,
      ablation: (ablation.data as AblationResultPayload | undefined) ?? null,
      selectedReport,
      outcomeFilter,
      visiblePredictions: filteredPredictions,
      myBookOnly: effectiveMyBookOnly,
      pinnedOnly: effectivePinnedOnly,
      visibleHouseCalls,
    });
    playDeskSound("tick");
    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }
    if (!isMountedRef.current) return;
    if (copied) {
      setCopiedAudit(true);
      if (copyAuditTimerRef.current !== null) {
        window.clearTimeout(copyAuditTimerRef.current);
      }
      copyAuditTimerRef.current = window.setTimeout(() => {
        if (!isMountedRef.current) return;
        setCopiedAudit(false);
        copyAuditTimerRef.current = null;
      }, 2000);
    }
  }

  function handlePrintAudit() {
    playDeskSound("tick");
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  const loading = stats.isLoading || reportList.isLoading || reportDetails.isLoading;
  const printDateStamp = new Date().toISOString().slice(0, 10);
  const printMarketLabel = market === "hk" ? "Hong Kong (HKEX)" : "US Equities";
  const chiefHitRatePct =
    chiefVerdict.data && chiefVerdict.data.hit_rate != null && Number.isFinite(chiefVerdict.data.hit_rate)
      ? chiefVerdict.data.hit_rate * 100
      : null;
  const pendingCount =
    typeof stats.data?.pending_predictions === "number" &&
    Number.isFinite(stats.data.pending_predictions)
      ? stats.data.pending_predictions
      : (stats.data?.unchecked ?? 0);
  const scoredRatePct =
    typeof stats.data?.scored_rate_pct === "number" &&
    Number.isFinite(stats.data.scored_rate_pct)
      ? stats.data.scored_rate_pct
      : null;
  const directionalSharePct =
    typeof stats.data?.directional_share_pct === "number" &&
    Number.isFinite(stats.data.directional_share_pct)
      ? stats.data.directional_share_pct
      : null;
  const sampleMaturity = stats.data
    ? resolveSampleMaturity(stats.data.checked)
    : null;

  return (
    <div className="min-w-0 max-w-full space-y-6 overflow-x-clip">
      {/* Print-Only Institutional Audit Masthead (uses <section> so @media print preserves it) */}
      <section
        data-testid="accuracy-print-masthead"
        aria-label="Trust Ledger institutional accuracy audit print masthead"
        className="hidden print:block al-print-block mb-4 border-b-2 border-[#b8860b] pb-3"
      >
        <div
          aria-hidden="true"
          data-testid="accuracy-print-masthead-gold-bar"
          className="mb-2 h-[3px] w-full"
          style={{ backgroundColor: "#b8860b" }}
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse · Trust Ledger &amp; Accuracy Audit
          </div>
          <span
            data-testid="accuracy-print-date"
            suppressHydrationWarning
            className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]"
          >
            {printDateStamp}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Market:
            </strong>{" "}
            {printMarketLabel} ({MARKET_LABELS[market].short})
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Checked:
            </strong>{" "}
            {stats.data
              ? `${stats.data.checked.toLocaleString("en-US")}/${stats.data.total.toLocaleString("en-US")}`
              : "-"}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Accuracy:
            </strong>{" "}
            {fmtPct(stats.data?.direction_accuracy_pct)}
          </span>
          {chiefHitRatePct != null ? (
            <>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-semibold text-[var(--al-on-surface)]">
                  House Verdicts:
                </strong>{" "}
                {fmtPct(chiefHitRatePct)}
              </span>
            </>
          ) : null}
          {selectedReport ? (
            <>
              <span aria-hidden="true">·</span>
              <span>
                <strong className="font-semibold text-[var(--al-on-surface)]">
                  Filter:
                </strong>{" "}
                {OUTCOME_FILTER_LABELS[outcomeFilter]} ({filteredPredictions.length})
              </span>
            </>
          ) : null}
          {effectiveMyBookOnly ? (
            <>
              <span aria-hidden="true">·</span>
              <span data-testid="accuracy-print-my-book-scope">
                <strong className="font-semibold text-[var(--al-on-surface)]">
                  Scope:
                </strong>{" "}
                My Book Only
              </span>
            </>
          ) : null}
          {effectivePinnedOnly ? (
            <>
              <span aria-hidden="true">·</span>
              <span data-testid="accuracy-print-pinned-scope">
                <strong className="font-semibold text-[var(--al-on-surface)]">
                  {effectiveMyBookOnly ? "Filter:" : "Scope:"}
                </strong>{" "}
                Pinned Only
              </span>
            </>
          ) : null}
        </div>
      </section>

      <HubSubNav
        items={PERFORMANCE_SUB_NAV}
        ariaLabel="Performance navigation"
        className="al-print-hide print:hidden"
      />
      <header className="flex min-w-0 max-w-full flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="al-eyebrow">Prediction Tracker</div>
          <h1 className="mt-1 text-3xl md:text-4xl">Trust Ledger</h1>
          <p
            data-testid="accuracy-header-subtitle"
            className="mt-2 max-w-2xl text-sm leading-6"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Verified signal outcomes and validation audit.
          </p>
          {sampleMaturity ? (
            <div
              data-testid="accuracy-sample-maturity-strip"
              className="mt-2.5 flex min-w-0 max-w-full flex-wrap items-center gap-2"
            >
              <span
                data-testid="accuracy-sample-maturity-pill"
                data-maturity-tier={sampleMaturity.tier}
                data-scored={String(sampleMaturity.scored)}
                title={sampleMaturity.title}
                className={cn(
                  "inline-flex min-w-0 max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold tabular-nums",
                  sampleMaturity.pillClassName,
                )}
              >
                {sampleMaturity.tier === "meaningful" ? (
                  <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                )}
                {sampleMaturity.tier === "early" ? (
                  <span className="truncate">
                    <span>Early</span>{" "}
                    <span>
                      sample · {sampleMaturity.scored.toLocaleString("en-US")}/
                      {ACCURACY_SIGNIFICANCE_MIN} scored
                    </span>
                  </span>
                ) : (
                  <span className="truncate">{sampleMaturity.label}</span>
                )}
              </span>
            </div>
          ) : null}
        </div>
        <div
          data-testid="accuracy-header-actions"
          role="group"
          aria-label="Institutional accuracy audit export actions"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-2 self-start md:self-auto"
        >
          <button
            type="button"
            data-testid="accuracy-copy-audit-btn"
            onClick={() => void handleCopyAudit()}
            title="Copy structured Markdown institutional accuracy & ablation audit brief"
            className={cn(
              "inline-flex shrink-0 max-w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              copiedAudit
                ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[var(--al-hover)]",
            )}
            style={
              copiedAudit
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                  }
                : undefined
            }
          >
            {copiedAudit ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copied Audit</span>
              </>
            ) : (
              <>
                <Copy
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Copy Audit</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="accuracy-print-btn"
            onClick={handlePrintAudit}
            title="Print or save Trust Ledger audit brief as PDF"
            className="inline-flex shrink-0 max-w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-3 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:bg-[var(--al-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
          >
            <Printer
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span>Print / PDF</span>
          </button>

          <Pill variant="gold" className="shrink-0">outcome ledger</Pill>
        </div>
      </header>

      <BacktestProofStrip />

      {stats.isError ? (
        <ErrorState
          title="Failed to load accuracy stats"
          detail={String(stats.error)}
          onRetry={() => stats.refetch()}
        />
      ) : null}

      {stats.data && stats.data.checked === 0 && stats.data.total > 0 ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900 dark:border-amber-700 dark:bg-[#241d0c] dark:text-amber-100">
          Outcomes score once 7-day checks mature.
        </section>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
        <MagneticAccuracyKpiCard
          label="Total predictions"
          value={(stats.data?.total ?? 0).toLocaleString("en-US")}
          sub="tracked calls"
        />
        <MagneticAccuracyKpiCard
          label="Matured checks"
          value={stats.data ? `${stats.data.checked}/${stats.data.total}` : "-"}
          sub={
            scoredRatePct != null ? (
              <span data-testid="accuracy-page-scored-rate" className="tabular-nums">
                {`${scoredRatePct.toFixed(1)}% scored · ${pendingCount.toLocaleString("en-US")} pending`}
              </span>
            ) : (
              `${pendingCount.toLocaleString("en-US")} pending`
            )
          }
        />
        <MagneticAccuracyKpiCard
          label="Direction accuracy"
          value={fmtPct(stats.data?.direction_accuracy_pct)}
          sub={
            directionalSharePct != null ? (
              <span data-testid="accuracy-page-directional-share" className="tabular-nums">
                {`${stats.data?.direction_correct ?? 0} correct · ${directionalSharePct.toFixed(1)}% directional`}
              </span>
            ) : (
              `${stats.data?.direction_correct ?? 0} correct`
            )
          }
        />
        <MagneticAccuracyKpiCard
          label="Avg abs error"
          value={fmtPct(stats.data?.avg_absolute_error_pct, 2)}
          sub="1W realized move"
        />
      </section>

      {stats.data && stats.data.checked > 0 && stats.data.checked < ACCURACY_SIGNIFICANCE_MIN ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900 dark:border-amber-700 dark:bg-[#241d0c] dark:text-amber-100">
          Early sample (
          <span className="font-semibold tabular-nums">
            {stats.data.checked}/{ACCURACY_SIGNIFICANCE_MIN}
          </span>{" "}
          matured checks) — track record still forming.
        </section>
      ) : null}

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-52 w-full rounded-2xl" />
        </div>
      ) : (
        <>
          <ReportSelector
            reports={reportsWithPredictions}
            selectedId={selectedReport?.id ?? null}
            setSelectedId={setSelectedReportId}
          />

          {selectedReport ? (
            <section
              data-testid="accuracy-predictions-section"
              className="min-w-0 space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="al-eyebrow">Outcome ledger</div>
                  <h2 className="mt-1 text-xl">{selectedReport.sector_name}</h2>
                  <p className="mt-1 text-sm" style={{ color: "var(--al-on-surface-muted)" }}>{fmtDate(selectedReport.created_at)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <MetricChip label="Accuracy" value={selectedStats?.accuracy == null ? "pending" : `${selectedStats.accuracy.toFixed(1)}%`} />
                  <MetricChip label="Checked" value={selectedStats ? `${selectedStats.checked}/${selectedReport.predictions.length}` : "-"} />
                  <MetricChip label="Pending" value={selectedStats?.pending ?? 0} />
                </div>
              </div>

              <OutcomeFilterBar
                outcomeFilter={outcomeFilter}
                counts={outcomeCounts}
                onSelect={handleSelectOutcomeFilter}
                ownedMatchCount={ownedMatchCount}
                myBookOnly={effectiveMyBookOnly}
                onToggleMyBookOnly={handleToggleMyBookOnly}
                pinnedMatchCount={pinnedMatchCount}
                pinnedOnly={effectivePinnedOnly}
                onTogglePinnedOnly={handleTogglePinnedOnly}
              />

              {displayedPredictions.length > 0 ? (
                <>
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {displayedPredictions.map((prediction) => {
                      const canonical = normalizeCanonicalTicker(prediction.ticker);
                      return (
                        <PredictionCard
                          key={prediction.id}
                          prediction={prediction}
                          isInBook={ownedTickerSet.has(canonical)}
                          isPinned={pinnedTickerSet.has(canonical)}
                          onInspect={(cardId, outcomeContext) => {
                            setInspectedHouseVerdict(null);
                            setInspectedSignal({ cardId, outcomeContext });
                          }}
                        />
                      );
                    })}
                  </div>

                  {hasMorePredictions ? (
                    <div
                      data-testid="accuracy-ledger-pagination-bar"
                      className="al-print-hide flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-2.5 text-xs text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a] print:hidden"
                    >
                      <span className="font-mono font-semibold tabular-nums">
                        Showing {displayedPredictions.length} of {filteredPredictions.length}
                      </span>
                      <button
                        type="button"
                        data-testid="accuracy-ledger-toggle-all"
                        aria-expanded={showAllPredictions}
                        onClick={() => {
                          playDeskSound("tick");
                          setExpandedLedgerForFilter((prev) =>
                            prev === ledgerFilterSignature ? null : ledgerFilterSignature,
                          );
                        }}
                        className="inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-white px-3 py-1 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#faf0cf] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#171207] dark:text-[#f5d57a] dark:hover:bg-[#312610]"
                      >
                        <span>
                          {showAllPredictions
                            ? `Show top ${DEFAULT_VISIBLE_AUDIT_ROWS}`
                            : `Show all ${filteredPredictions.length}`}
                        </span>
                        <ChevronDown
                          className={cn(
                            "size-3.5 shrink-0 transition-transform duration-150",
                            showAllPredictions && "rotate-180",
                          )}
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  ) : null}
                </>
              ) : (
                <div
                  data-testid="accuracy-outcome-empty"
                  className="flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-[var(--al-on-surface)]">
                      {effectiveMyBookOnly && effectivePinnedOnly
                        ? outcomeFilter === "all"
                          ? "No held & pinned predictions in this report"
                          : `No ${OUTCOME_EMPTY_NOUNS[outcomeFilter]} predictions for My Book & Pinned in this report`
                        : effectiveMyBookOnly
                          ? outcomeFilter === "all"
                            ? "No held-book predictions in this report"
                            : `No ${OUTCOME_EMPTY_NOUNS[outcomeFilter]} predictions for My Book in this report`
                          : effectivePinnedOnly
                            ? outcomeFilter === "all"
                              ? "No pinned predictions in this report"
                              : `No ${OUTCOME_EMPTY_NOUNS[outcomeFilter]} predictions for Pinned in this report`
                            : `No ${OUTCOME_EMPTY_NOUNS[outcomeFilter]} predictions in this report`}
                    </p>
                    <p className="text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
                      Reset filters to view all {selectedReport.predictions.length.toLocaleString("en-US")}{" "}
                      {selectedReport.predictions.length === 1 ? "call" : "calls"}.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="accuracy-filter-reset-btn"
                    onClick={handleResetFilters}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2e2510]"
                  >
                    Show All
                  </button>
                </div>
              )}
            </section>
          ) : (
            <section className="rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 text-sm leading-6 shadow-[var(--al-shadow-premium)]" style={{ color: "var(--al-on-surface-muted)" }}>
              No report predictions recorded yet.
            </section>
          )}
        </>
      )}

      <HouseCallSection
        market={market}
        data={chiefVerdict.data}
        isLoading={chiefVerdict.isLoading}
        isError={chiefVerdict.isError}
        onInspectHouse={(ticker, verdictId, outcomeContext) => {
          setInspectedSignal(null);
          setInspectedHouseVerdict({ ticker, verdictId, outcomeContext });
        }}
        showOutcomeFilter={!loading && !selectedReport}
        outcomeFilter={outcomeFilter}
        onSelectOutcomeFilter={handleSelectOutcomeFilter}
        ownedTickerSet={ownedTickerSet}
        ownedMatchCount={ownedMatchCount}
        myBookOnly={effectiveMyBookOnly}
        onToggleMyBookOnly={handleToggleMyBookOnly}
        pinnedTickerSet={pinnedTickerSet}
        pinnedMatchCount={pinnedMatchCount}
        pinnedOnly={effectivePinnedOnly}
        onTogglePinnedOnly={handleTogglePinnedOnly}
        onResetFilters={handleResetFilters}
      />

      {/* Expandable Deep Audit & Ablation Drawer */}
      <section
        data-testid="accuracy-deep-audit-section"
        aria-label="Deep Audit & Validation Breakdowns"
        className="min-w-0 max-w-full space-y-4"
      >
        <button
          type="button"
          data-testid="accuracy-deep-audit-toggle"
          aria-expanded={showDeepAudit}
          data-active={showDeepAudit ? "true" : "false"}
          onClick={() => {
            playDeskSound("tick");
            setShowDeepAudit((prev) => !prev);
          }}
          className={cn(
            "al-print-hide flex w-full min-w-0 max-w-full cursor-pointer flex-wrap items-center justify-between gap-2.5 rounded-[var(--al-radius-card)] border px-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] sm:px-5 print:hidden",
            showDeepAudit
              ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)] shadow-[var(--al-shadow-premium)] hover:border-[var(--al-gold)]",
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <ShieldCheck
              className="size-4 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span className="min-w-0 truncate text-sm font-semibold">
              Deep Audit &amp; Ablation · Signal Types, Timeline &amp; Validation
            </span>
          </div>
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold",
              showDeepAudit
                ? "border-[var(--al-gold)] bg-white text-[#7c5a00] dark:bg-[#171207] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]",
            )}
          >
            <span>{showDeepAudit ? "Hide" : "Expand"}</span>
            <ChevronDown
              className={cn(
                "size-3.5 shrink-0 transition-transform duration-150",
                showDeepAudit && "rotate-180",
              )}
              aria-hidden="true"
            />
          </span>
        </button>

        {showDeepAudit ? (
          <div
            data-testid="accuracy-deep-audit-content"
            className="min-w-0 max-w-full space-y-5"
          >
            {stats.data && Object.keys(stats.data.by_signal_type).length > 0 ? (
              <SignalTypeBreakdownSection byType={stats.data.by_signal_type} />
            ) : null}

            <AblationStudy
              data={ablation.data as AblationResultPayload | undefined}
              isLoading={ablation.isLoading}
              isError={ablation.isError}
              error={ablation.error}
              onRetry={() => {
                void ablation.refetch();
              }}
            />

            {!loading ? <AccuracyTimeline reports={reportsWithPredictions} /> : null}

            <section
              data-testid="accuracy-active-signals-section"
              className="min-w-0 space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]"
            >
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
                        className="al-card-interactive group flex min-w-0 flex-col gap-3 rounded-xl border bg-[var(--al-surface-elevated)] p-4"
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
                            Open memo to inspect full thesis.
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
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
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

            <ScoringMethodology />
          </div>
        ) : null}
      </section>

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
