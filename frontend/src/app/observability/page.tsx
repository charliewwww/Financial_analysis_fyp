"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Copy,
  Download,
  Flame,
  Gauge,
  Layers,
  Printer,
  RefreshCw,
  SlidersHorizontal,
  Target,
} from "lucide-react";

import * as api from "@/lib/api";
import type { ObservabilitySummary } from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  PIPELINE_SLA_PRESETS,
  computePipelineSlaForecast,
  diagnosePipelineBottleneck,
  formatStageDuration,
  formatStageLabel,
  partitionWaterfallStages,
  type IndexedObservabilityStage,
  type PipelineBottleneckDiagnosis,
  type PipelineSlaForecast,
} from "@/lib/observability-diagnosis";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";
import { ErrorState } from "@/components/StateMessage";
import { HubSubNav } from "@/components/HubSubNav";
import { PipelineTrustBar } from "@/components/PipelineTrustBar";
import { Pill, type PillVariant } from "@/components/primitives";
import { SYSTEM_SUB_NAV } from "@/lib/hub-nav";
import { Skeleton } from "@/components/ui/skeleton";

function hasApiExport(name: keyof typeof api): boolean {
  try {
    return typeof api[name] === "function";
  } catch {
    return false;
  }
}

const STAGE_TOKEN_COLORS = [
  "#b8860b", // Signature warm gold
  "#5a7ea6", // Muted slate-blue
  "#5c8a72", // Soft sage
  "#7d72a1", // Muted lavender-slate
  "#64748b", // Institutional slate
  "#a67c52", // Warm bronze
  "#4f8394", // Muted teal-slate
  "#9c6b78", // Dusty rose-slate
] as const;

const CANONICAL_HORIZONS = [
  { days: 5, label: "5d · Short", sub: "5 trading days" },
  { days: 63, label: "63d · Medium", sub: "1–3 months" },
  { days: 252, label: "252d · Long", sub: "6–12 months" },
] as const;

const ACTIVE_WINDOW_LABEL = "All Recorded Runs";
const DEFAULT_SLA_TARGET_SECONDS = 60;
const MIN_CUSTOM_SLA_SECONDS = 10;
const MAX_CUSTOM_SLA_SECONDS = 600;
const CUSTOM_SLA_STEP_SECONDS = 5;

function escapeMarkdownCell(text: string): string {
  return text.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

interface ObservabilityErrorBreakdownItem {
  error_class: string;
  count: number;
}

type ObservabilityStageWithPercentiles =
  ObservabilitySummary["stages"][number] & {
    p50_seconds?: number | null;
    p95_seconds?: number | null;
  };

type ObservabilitySummaryWithErrors = Omit<ObservabilitySummary, "stages"> & {
  error_breakdown?: ObservabilityErrorBreakdownItem[] | null;
  stages: ObservabilityStageWithPercentiles[];
};

const PRIVATE_PATH_RE =
  /(?:[A-Za-z]:\\Users\\[^\s"'`,;)]+|\/(?:Users|home)\/[^\s"'`,;)]+)/g;
const SECRET_TOKEN_RE =
  /(?:Bearer\s+[A-Za-z0-9._-]{8,}|(?:sk|pk|rk|ghp|gho|AIza)[A-Za-z0-9_-]{8,})/gi;

function sanitizeObservabilityReportText(raw: string): string {
  return raw
    .replace(PRIVATE_PATH_RE, "[redacted-path]")
    .replace(SECRET_TOKEN_RE, "[redacted-secret]")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeErrorBreakdown(
  summary: ObservabilitySummaryWithErrors,
): ObservabilityErrorBreakdownItem[] {
  const raw = summary.error_breakdown;
  if (!Array.isArray(raw)) return [];
  const items: ObservabilityErrorBreakdownItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const label =
      typeof entry.error_class === "string" && entry.error_class.trim()
        ? sanitizeObservabilityReportText(entry.error_class)
        : "unknown";
    const count =
      typeof entry.count === "number" && Number.isFinite(entry.count)
        ? Math.max(0, Math.round(entry.count))
        : 0;
    if (count > 0) {
      items.push({ error_class: label || "unknown", count });
    }
  }
  return items.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.error_class.localeCompare(b.error_class);
  });
}

function formatOptionalStageDuration(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return "—";
  }
  return formatStageDuration(value);
}

function buildObservabilityErrorReportMarkdown(
  summary: ObservabilitySummaryWithErrors,
  slaTargetSeconds: number,
): string {
  const snapshotDate = new Date().toISOString().slice(0, 10);
  const stages = summary.stages ?? [];
  const errorBreakdown = normalizeErrorBreakdown(summary);

  const failingStages = stages
    .map((stage) => {
      const errors =
        typeof stage.failures === "number" && Number.isFinite(stage.failures)
          ? Math.max(0, Math.round(stage.failures))
          : 0;
      const runs =
        typeof stage.n === "number" && Number.isFinite(stage.n)
          ? Math.max(0, Math.round(stage.n))
          : 0;
      const errorRatePct = runs > 0 ? Math.round((errors / runs) * 1000) / 10 : 0;
      return { stage, errors, runs, errorRatePct };
    })
    .filter((entry) => entry.errors > 0)
    .sort((a, b) => {
      if (b.errors !== a.errors) return b.errors - a.errors;
      if (b.errorRatePct !== a.errorRatePct) return b.errorRatePct - a.errorRatePct;
      return a.stage.node_name.localeCompare(b.stage.node_name);
    });

  const stageErrorSum = failingStages.reduce((sum, entry) => sum + entry.errors, 0);
  const breakdownErrorSum = errorBreakdown.reduce((sum, item) => sum + item.count, 0);
  const reportedFailures =
    typeof summary.total_stage_failures === "number" &&
    Number.isFinite(summary.total_stage_failures)
      ? Math.max(0, Math.round(summary.total_stage_failures))
      : 0;
  const totalStageErrors = Math.max(
    stageErrorSum,
    breakdownErrorSum,
    reportedFailures,
  );
  const reliabilityPct = resolveStageReliabilityPct(summary);
  const activePreset = PIPELINE_SLA_PRESETS.find(
    (preset) => preset.seconds === slaTargetSeconds,
  );
  const slaTargetText = activePreset
    ? activePreset.label
    : `${slaTargetSeconds}s Custom`;

  const failingStagesSummary =
    stages.length > 0
      ? `${failingStages.length.toLocaleString("en-US")} of ${stages.length.toLocaleString("en-US")} ${stages.length === 1 ? "stage" : "stages"}`
      : failingStages.length.toLocaleString("en-US");

  const lines: string[] = [
    `# MarketPulse Pipeline Error Report (${ACTIVE_WINDOW_LABEL} · ${snapshotDate})`,
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Total Stage Errors | ${totalStageErrors.toLocaleString("en-US")} |`,
    `| Failing Stages | ${escapeMarkdownCell(failingStagesSummary)} |`,
    `| Stage Reliability | ${reliabilityPct != null ? formatCompactPct(reliabilityPct) : "—"} |`,
    `| Active SLA Target | ${escapeMarkdownCell(slaTargetText)} |`,
    "",
    "## Top Error Classes",
    "",
  ];

  if (errorBreakdown.length > 0) {
    lines.push(
      "| Error Class | Count | Share |",
      "| --- | --- | --- |",
    );
    const shareDenominator = Math.max(breakdownErrorSum, totalStageErrors, 1);
    for (const item of errorBreakdown) {
      const sharePct = Math.round((item.count / shareDenominator) * 100);
      lines.push(
        `| \`${escapeMarkdownCell(item.error_class)}\` | ${item.count.toLocaleString("en-US")} | ${sharePct}% |`,
      );
    }
  } else {
    lines.push("_No error class breakdown recorded._");
  }

  lines.push("", "## Failing Stages", "");

  if (failingStages.length > 0) {
    lines.push(
      "| Stage | Errors | Runs | Error Rate | Avg | p50 | p95 |",
      "| --- | --- | --- | --- | --- | --- | --- |",
    );
    for (const entry of failingStages) {
      const stageName = escapeMarkdownCell(
        sanitizeObservabilityReportText(formatStageLabel(entry.stage.node_name)),
      );
      const avgText = formatOptionalStageDuration(entry.stage.avg_seconds);
      const p50Text = formatOptionalStageDuration(entry.stage.p50_seconds);
      const p95Text = formatOptionalStageDuration(entry.stage.p95_seconds);
      lines.push(
        `| ${stageName} | ${entry.errors.toLocaleString("en-US")} | ${entry.runs.toLocaleString("en-US")} | ${formatCompactPct(entry.errorRatePct)} | ${avgText} | ${p50Text} | ${p95Text} |`,
      );
    }
  } else {
    lines.push("_No failing stage rows recorded._");
  }

  lines.push(
    "",
    "> Generated by MarketPulse · Live Pipeline Observability & Error Telemetry.",
  );

  return lines.join("\n");
}

type StageFilterMode = "all" | "llm" | "slow" | "errors";
type StageSortMode = "order" | "duration" | "tokens";

function buildObservabilityTelemetryMarkdown(
  summary: ObservabilitySummary,
  diagnosis: PipelineBottleneckDiagnosis | null,
  slaForecast?: PipelineSlaForecast | null,
  slaTargetSeconds?: number,
): string {
  const snapshotDate = new Date().toISOString().slice(0, 10);
  const runs = summary.runs ?? 0;
  const stages = summary.stages ?? [];
  const totalAvgDuration = stages.reduce((sum, s) => sum + (s.avg_seconds ?? 0), 0);
  const totalSlotWaitMs = stages.reduce((sum, s) => sum + (s.avg_slot_wait_ms ?? 0), 0);
  const totalFailures = stages.reduce((sum, s) => sum + (s.failures ?? 0), 0);
  const totalStageExecs = stages.reduce((sum, s) => sum + (s.n ?? 0), 0);

  const latencyValue =
    stages.length > 0 && totalAvgDuration > 0
      ? `${formatStageDuration(totalAvgDuration)}${
          totalSlotWaitMs > 0
            ? ` (${Math.round(totalSlotWaitMs).toLocaleString("en-US")} ms slot wait)`
            : ""
        }`
      : stages.length > 0
        ? "0.0s"
        : "—";

  let verificationPassValue = "—";
  if (summary.refetch_rate != null && Number.isFinite(summary.refetch_rate)) {
    const clampedRefetch = Math.min(1, Math.max(0, summary.refetch_rate));
    const firstPassPct = ((1 - clampedRefetch) * 100).toFixed(1);
    const refetchPct = (clampedRefetch * 100).toFixed(0);
    const errorSuffix =
      totalFailures > 0
        ? ` · ${totalFailures.toLocaleString("en-US")} stage ${totalFailures === 1 ? "failure" : "failures"}`
        : " · 0 stage errors";
    verificationPassValue = `${firstPassPct}% first-pass (${refetchPct}% refetch rate${errorSuffix})`;
  } else if (totalStageExecs > 0) {
    const stagePassPct = (
      (Math.max(0, totalStageExecs - totalFailures) / totalStageExecs) *
      100
    ).toFixed(1);
    verificationPassValue = `${stagePassPct}% stage pass (${
      totalFailures === 0
        ? "0 errors"
        : `${totalFailures.toLocaleString("en-US")} ${totalFailures === 1 ? "failure" : "failures"}`
    })`;
  }

  const bottleneckValue = diagnosis
    ? `${diagnosis.topStageLabel} (${diagnosis.sharePct}% of stage time · ${formatStageDuration(diagnosis.topStageDurationS)} avg${
        diagnosis.slotWaitSharePct !== null
          ? ` · ${diagnosis.slotWaitSharePct}% slot wait`
          : ""
      })`
    : "Nominal (no bottleneck recorded)";

  const ragParts: string[] = [];
  if (summary.avg_retrieval_hits != null && Number.isFinite(summary.avg_retrieval_hits)) {
    ragParts.push(`${num(summary.avg_retrieval_hits)} avg hits/run`);
  }
  if (
    summary.avg_same_ticker_share != null &&
    Number.isFinite(summary.avg_same_ticker_share)
  ) {
    ragParts.push(`${(summary.avg_same_ticker_share * 100).toFixed(0)}% same-ticker precision`);
  }
  if (summary.articles_per_card != null && Number.isFinite(summary.articles_per_card)) {
    ragParts.push(`${num(summary.articles_per_card)} articles/card`);
  }

  const lines: string[] = [
    `# MarketPulse Pipeline Telemetry & SLA Brief (${ACTIVE_WINDOW_LABEL} · ${snapshotDate})`,
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Total Runs | ${runs.toLocaleString("en-US")} |`,
    `| Mean Pipeline Latency | ${escapeMarkdownCell(latencyValue)} |`,
    `| Verification Pass Rate | ${escapeMarkdownCell(verificationPassValue)} |`,
    `| Active Bottleneck Stage / Status | ${escapeMarkdownCell(bottleneckValue)} |`,
  ];

  if (ragParts.length > 0) {
    lines.push(`| RAG Hit / Grounding | ${escapeMarkdownCell(ragParts.join(" · "))} |`);
  }

  if (stages.length > 0) {
    lines.push(
      "",
      "## Stage Waterfall",
      "",
      "| Stage | Avg Duration | Share | Prompt / Completion Tokens | Failures |",
      "| --- | --- | --- | --- | --- |",
    );

    for (const stage of stages) {
      const avgSec = stage.avg_seconds ?? 0;
      const durationText =
        stage.avg_seconds == null ? "—" : formatStageDuration(stage.avg_seconds);
      const shareText =
        totalAvgDuration > 0 && avgSec > 0
          ? `${Math.round((avgSec / totalAvgDuration) * 100)}%`
          : "0%";
      const prompt = stage.prompt_tokens ?? 0;
      const completion = stage.completion_tokens ?? 0;
      const tokensText = `${prompt.toLocaleString("en-US")} / ${completion.toLocaleString("en-US")}`;
      const failuresText = (stage.failures ?? 0).toLocaleString("en-US");

      lines.push(
        `| ${escapeMarkdownCell(formatStageLabel(stage.node_name))} | ${durationText} | ${shareText} | ${tokensText} | ${failuresText} |`,
      );
    }
  }

  if (slaForecast) {
    const activeTarget = slaTargetSeconds ?? slaForecast.targetSeconds;
    const activePreset = PIPELINE_SLA_PRESETS.find((p) => p.seconds === activeTarget);
    const targetText = activePreset ? activePreset.label : `${activeTarget}s Custom`;
    const statusLabel =
      slaForecast.status === "on_budget"
        ? "ON BUDGET"
        : slaForecast.status === "near_limit"
          ? "NEAR LIMIT"
          : "OVER SLA";
    const headroomText =
      slaForecast.headroomSeconds >= 0
        ? `${slaForecast.headroomSeconds.toFixed(1)}s headroom`
        : `+${Math.abs(slaForecast.headroomSeconds).toFixed(1)}s over`;
    const utilizationText = `${Math.round(slaForecast.budgetUtilizationPct)}% (${slaForecast.totalAvgSeconds.toFixed(1)}s / ${activeTarget}s)`;
    const throughputText =
      slaForecast.totalAvgSeconds > 0
        ? `~${slaForecast.boardsPerHourSequential.toLocaleString("en-US")} / ~${slaForecast.boardsPerHourConcurrent2x.toLocaleString("en-US")} boards/hr`
        : "0 / 0 boards/hr";
    const topConsumerText = slaForecast.slowestStageLabel
      ? `${slaForecast.slowestStageLabel} (${slaForecast.slowestStagePctOfBudget}% of SLA)`
      : "No timed stage (0% of SLA)";

    lines.push(
      "",
      "## SLA Budget & Throughput Forecast",
      "",
      "| Metric | Value |",
      "| --- | --- |",
      `| Active SLA Target | ${escapeMarkdownCell(targetText)} |`,
      `| Status | ${escapeMarkdownCell(`${statusLabel} · ${headroomText}`)} |`,
      `| Budget Utilization | ${escapeMarkdownCell(utilizationText)} |`,
      `| Estimated Throughput (1× / 2× Concurrency) | ${escapeMarkdownCell(throughputText)} |`,
      `| Top Budget Consumer | ${escapeMarkdownCell(topConsumerText)} |`,
    );
  }

  lines.push(
    "",
    "> Generated by MarketPulse · Live Pipeline Observability & RAG Telemetry.",
  );

  return lines.join("\n");
}

function copyWithFocusedTextareaFallback(text: string): boolean {
  if (typeof document === "undefined" || !text) return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "0";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  document.body.appendChild(textarea);
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return typeof document.execCommand === "function"
      ? document.execCommand("copy")
      : false;
  } catch {
    return false;
  } finally {
    if (textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

function num(value: number | null | undefined, digits = 1): string {
  if (value == null || Number.isNaN(value)) return "—";
  return value.toFixed(digits);
}

type StageReliabilityTone = "emerald" | "gold" | "rose";

interface TopFailingStageInfo {
  node_name: string;
  failures: number;
  n: number;
  failure_rate_pct: number;
}

function formatCompactPct(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

function resolveStageReliabilityPct(summary: ObservabilitySummary): number | null {
  if (
    typeof summary.stage_reliability_pct === "number" &&
    Number.isFinite(summary.stage_reliability_pct)
  ) {
    return Math.max(0, Math.min(100, Math.round(summary.stage_reliability_pct * 10) / 10));
  }
  const totalRuns =
    typeof summary.total_stage_runs === "number" && Number.isFinite(summary.total_stage_runs)
      ? Math.max(0, summary.total_stage_runs)
      : summary.stages.reduce((sum, s) => sum + Math.max(0, s.n ?? 0), 0);
  if (totalRuns <= 0) return null;
  const totalFailures =
    typeof summary.total_stage_failures === "number" &&
    Number.isFinite(summary.total_stage_failures)
      ? Math.max(0, summary.total_stage_failures)
      : summary.stages.reduce((sum, s) => sum + Math.max(0, s.failures ?? 0), 0);
  return Math.round((Math.max(0, totalRuns - totalFailures) / totalRuns) * 1000) / 10;
}

function stageReliabilityToneFor(pct: number): StageReliabilityTone {
  if (pct >= 95) return "emerald";
  if (pct >= 85) return "gold";
  return "rose";
}

function resolveTopFailingStage(summary: ObservabilitySummary): TopFailingStageInfo | null {
  const provided = summary.top_failing_stage;
  if (provided && provided.node_name && provided.failures > 0) {
    const rate = Number.isFinite(provided.failure_rate_pct)
      ? Math.round(provided.failure_rate_pct * 10) / 10
      : provided.n > 0
        ? Math.round((provided.failures / provided.n) * 1000) / 10
        : 0;
    return {
      node_name: provided.node_name,
      failures: provided.failures,
      n: provided.n,
      failure_rate_pct: rate,
    };
  }
  const candidates: TopFailingStageInfo[] = [];
  for (const stage of summary.stages) {
    const failures = Math.max(0, stage.failures ?? 0);
    if (failures <= 0) continue;
    const n = Math.max(0, stage.n ?? 0);
    const failure_rate_pct = n > 0 ? Math.round((failures / n) * 1000) / 10 : 0;
    candidates.push({
      node_name: stage.node_name,
      failures,
      n,
      failure_rate_pct,
    });
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => {
    if (b.failures !== a.failures) return b.failures - a.failures;
    if (b.failure_rate_pct !== a.failure_rate_pct) {
      return b.failure_rate_pct - a.failure_rate_pct;
    }
    return a.node_name.localeCompare(b.node_name);
  });
  return candidates[0] ?? null;
}

function hitRateVisual(pct: number | null): {
  barColor: string;
  fgColor: string;
  variant: PillVariant;
  status: string;
} {
  if (pct == null || !Number.isFinite(pct)) {
    return {
      barColor: "var(--al-on-surface-muted)",
      fgColor: "var(--al-on-surface-muted)",
      variant: "gray",
      status: "Pending",
    };
  }
  if (pct >= 60) {
    return {
      barColor: "var(--al-bullish)",
      fgColor: "var(--al-green-fg)",
      variant: "green",
      status: "Strong",
    };
  }
  if (pct >= 45) {
    return {
      barColor: "var(--al-amber-bold)",
      fgColor: "var(--al-amber-fg)",
      variant: "amber",
      status: "Mixed",
    };
  }
  return {
    barColor: "var(--al-bearish)",
    fgColor: "var(--al-red-fg)",
    variant: "red",
    status: "Weak",
  };
}

interface HealthGaugeProps {
  label: string;
  value: string;
  sub: string;
  progressPct: number;
  barColor: string;
  pillLabel: string;
  pillVariant: PillVariant;
  ariaLabel: string;
  testId?: string;
}

function HealthGaugeCard({
  label,
  value,
  sub,
  progressPct,
  barColor,
  pillLabel,
  pillVariant,
  ariaLabel,
  testId,
}: HealthGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(progressPct) ? progressPct : 0));
  const magneticProps = useMagneticPointerProps<HTMLDivElement>();

  return (
    <div
      data-testid={testId}
      {...magneticProps}
      className="al-magnetic-card relative flex min-w-0 flex-col justify-between gap-3 overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)]"
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[1.5px]"
        style={{ backgroundColor: barColor }}
      />
      <div className="flex min-w-0 items-center justify-between gap-1.5">
        <span
          className="min-w-0 truncate text-xs font-semibold"
          style={{ color: "var(--al-on-surface-muted)" }}
          title={label}
        >
          {label}
        </span>
        <Pill
          variant={pillVariant}
          className="shrink-0 px-2 py-0.5 text-[10px] leading-tight normal-case"
        >
          {pillLabel}
        </Pill>
      </div>
      <div className="space-y-2">
        <div className="text-2xl font-extrabold tracking-tight tabular-nums">{value}</div>
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
          role="progressbar"
          aria-label={ariaLabel}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(clamped)}
        >
          <div
            className="al-bar-fill-smooth h-full rounded-full"
            style={{
              width: `${clamped.toFixed(1)}%`,
              backgroundColor: barColor,
            }}
          />
        </div>
        <div className="text-[11px] leading-4" style={{ color: "var(--al-on-surface-muted)" }}>
          {sub}
        </div>
      </div>
    </div>
  );
}

function buildHealthGauges(data: ObservabilitySummary): HealthGaugeProps[] {
  const runs = data.runs ?? 0;
  const runsGauge: HealthGaugeProps = {
    label: "Runs with stats",
    value: runs.toLocaleString("en-US"),
    sub:
      data.refetch_count > 0
        ? `${data.refetch_count.toLocaleString("en-US")} refetch${data.refetch_count === 1 ? "" : "es"} recorded`
        : "Tracked pipeline runs",
    progressPct: Math.min(100, (runs / 20) * 100),
    barColor: runs >= 10 ? "var(--al-gold)" : runs > 0 ? "var(--al-on-surface-muted)" : "var(--al-outline)",
    pillLabel: runs >= 10 ? "Active sample" : runs > 0 ? "Warming up" : "No runs",
    pillVariant: "gray",
    ariaLabel: `Runs with stats: ${runs}`,
    testId: "obs-kpi-runs",
  };

  const refetchRate = data.refetch_rate;
  const refetchPct = refetchRate == null ? 0 : refetchRate * 100;
  const refetchHealthy = refetchRate != null && refetchRate <= 0.15;
  const refetchModerate = refetchRate != null && refetchRate > 0.15 && refetchRate <= 0.3;
  const refetchGauge: HealthGaugeProps = {
    label: "Refetch rate",
    value: refetchRate == null ? "—" : `${refetchPct.toFixed(0)}%`,
    sub: refetchRate == null ? "Awaiting runs" : "Target ≤ 15% retries",
    progressPct: refetchRate == null ? 0 : Math.min(100, Math.max(refetchPct > 0 ? 4 : 0, refetchPct)),
    barColor:
      refetchRate == null
        ? "var(--al-outline)"
        : refetchHealthy
          ? "var(--al-on-surface-muted)"
          : refetchModerate
            ? "var(--al-amber-bold)"
            : "var(--al-bearish)",
    pillLabel:
      refetchRate == null
        ? "Pending"
        : refetchHealthy
          ? "Healthy"
          : refetchModerate
            ? "Elevated"
            : "High retry",
    pillVariant:
      refetchRate == null
        ? "gray"
        : refetchHealthy
          ? "gray"
          : refetchModerate
            ? "amber"
            : "red",
    ariaLabel: `Refetch rate: ${refetchRate == null ? "unavailable" : `${refetchPct.toFixed(0)}%`}`,
    testId: "obs-kpi-refetch",
  };

  const articles = data.articles_per_card;
  const articlesRich = articles != null && articles >= 5;
  const articlesMod = articles != null && articles >= 2 && articles < 5;
  const articlesGauge: HealthGaugeProps = {
    label: "Articles per card",
    value: num(articles),
    sub:
      data.avg_retrieval_hits != null
        ? `Avg ${num(data.avg_retrieval_hits)} hits / run`
        : "Sources per card",
    progressPct: articles == null ? 0 : Math.min(100, (articles / 10) * 100),
    barColor:
      articles == null
        ? "var(--al-outline)"
        : articlesRich
          ? "var(--al-gold)"
          : articlesMod
            ? "var(--al-amber-bold)"
            : "var(--al-bearish)",
    pillLabel:
      articles == null
        ? "Pending"
        : articlesRich
          ? "Rich coverage"
          : articlesMod
            ? "Moderate"
            : "Thin feed",
    pillVariant:
      articles == null ? "gray" : articlesRich ? "gray" : articlesMod ? "amber" : "red",
    ariaLabel: `Articles per card: ${num(articles)}`,
    testId: "obs-kpi-articles",
  };

  const precision = data.avg_same_ticker_share;
  const precisionPct = precision == null ? 0 : precision * 100;
  const precisionHigh = precision != null && precision >= 0.8;
  const precisionMid = precision != null && precision >= 0.55 && precision < 0.8;
  const precisionGauge: HealthGaugeProps = {
    label: "Same-ticker precision",
    value: precision == null ? "—" : `${precisionPct.toFixed(0)}%`,
    sub: precision == null ? "Awaiting retrieval" : "Target ≥ 80% direct match",
    progressPct: precision == null ? 0 : precisionPct,
    barColor:
      precision == null
        ? "var(--al-outline)"
        : precisionHigh
          ? "var(--al-gold)"
          : precisionMid
            ? "var(--al-amber-bold)"
            : "var(--al-bearish)",
    pillLabel:
      precision == null
        ? "Pending"
        : precisionHigh
          ? "High precision"
          : precisionMid
            ? "Mixed focus"
            : "Noisy feed",
    pillVariant:
      precision == null ? "gray" : precisionHigh ? "gray" : precisionMid ? "amber" : "red",
    ariaLabel: `Same-ticker precision: ${precision == null ? "unavailable" : `${precisionPct.toFixed(0)}%`}`,
    testId: "obs-kpi-precision",
  };

  return [runsGauge, refetchGauge, articlesGauge, precisionGauge];
}

function HorizonAccuracySection({
  accuracy,
}: {
  accuracy: ObservabilitySummary["accuracy"];
}) {
  const grouped = useMemo(() => {
    const map = new Map<
      number,
      {
        days: number;
        label: string;
        sub: string;
        rows: ObservabilitySummary["accuracy"];
        totalN: number;
        totalCorrect: number;
      }
    >();

    for (const preset of CANONICAL_HORIZONS) {
      map.set(preset.days, {
        days: preset.days,
        label: preset.label,
        sub: preset.sub,
        rows: [],
        totalN: 0,
        totalCorrect: 0,
      });
    }

    for (const row of accuracy) {
      const existing = map.get(row.horizon_days);
      if (existing) {
        existing.rows.push(row);
        existing.totalN += row.n;
        existing.totalCorrect += row.correct;
      } else {
        map.set(row.horizon_days, {
          days: row.horizon_days,
          label: `${row.horizon_days}d · Custom`,
          sub: `${row.horizon_days} trading days`,
          rows: [row],
          totalN: row.n,
          totalCorrect: row.correct,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => a.days - b.days);
  }, [accuracy]);

  return (
    <section
      data-testid="obs-horizon-accuracy-section"
      className="min-w-0 max-w-full space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-premium)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="al-eyebrow">Calibration</div>
          <h2 className="mt-1 text-lg">Accuracy by horizon</h2>
        </div>
        <Target className="size-5 shrink-0" aria-hidden style={{ color: "var(--al-gold)" }} />
      </div>

      {accuracy.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
          No scored calls yet — windows pending.
        </p>
      ) : null}

      <div className="grid gap-3 md:grid-cols-3">
        {grouped.map((bucket) => {
          const hitPct = bucket.totalN > 0 ? (bucket.totalCorrect / bucket.totalN) * 100 : null;
          const visual = hitRateVisual(hitPct);

          return (
            <article
              key={bucket.days}
              className="relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-4"
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[2px]"
                style={{ backgroundColor: visual.barColor }}
              />

              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-heading text-sm font-extrabold tracking-tight text-[var(--al-on-surface)]">
                    {bucket.label}
                  </div>
                  <div className="text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
                    {bucket.sub}
                  </div>
                </div>
                <Pill variant={visual.variant} className="normal-case">
                  {visual.status}
                </Pill>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 tabular-nums">
                  <span
                    className="text-2xl font-extrabold tracking-tight"
                    style={{ color: hitPct == null ? "var(--al-on-surface-muted)" : visual.fgColor }}
                  >
                    {hitPct == null ? "—" : `${hitPct.toFixed(1)}%`}
                  </span>
                  <span className="text-xs font-medium" style={{ color: "var(--al-on-surface-muted)" }}>
                    {bucket.totalN > 0
                      ? `${bucket.totalCorrect.toLocaleString("en-US")} / ${bucket.totalN.toLocaleString("en-US")} correct`
                      : "Pending window"}
                  </span>
                </div>

                <div
                  className="h-2 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
                  role="progressbar"
                  aria-label={`${bucket.label} hit rate`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={hitPct == null ? 0 : Math.round(hitPct)}
                >
                  <div
                    className="al-bar-fill-smooth h-full rounded-full"
                    style={{
                      width: `${hitPct == null ? 0 : Math.min(100, Math.max(0, hitPct)).toFixed(1)}%`,
                      backgroundColor: visual.barColor,
                    }}
                  />
                </div>
              </div>

              {bucket.rows.length > 0 ? (
                <div
                  className="mt-auto space-y-1.5 border-t pt-2.5"
                  style={{ borderColor: "var(--al-outline)" }}
                >
                  {bucket.rows.map((row) => {
                    const rowPct = row.n > 0 ? (row.correct / row.n) * 100 : null;
                    const rowVisual = hitRateVisual(rowPct);
                    const dirLabel = row.direction || "unset";
                    return (
                      <div key={`${row.horizon_days}-${dirLabel}`} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium uppercase tracking-wide text-[var(--al-on-surface-muted)]">
                            {dirLabel}
                          </span>
                          <span className="shrink-0 tabular-nums">
                            <span className="font-semibold" style={{ color: rowVisual.fgColor }}>
                              {rowPct == null ? "—" : `${rowPct.toFixed(0)}%`}
                            </span>{" "}
                            <span style={{ color: "var(--al-on-surface-muted)" }}>
                              ({row.correct.toLocaleString("en-US")}/{row.n.toLocaleString("en-US")})
                            </span>
                          </span>
                        </div>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]">
                          <div
                            className="al-bar-fill-smooth h-full rounded-full"
                            style={{
                              width: `${rowPct == null ? 0 : Math.min(100, Math.max(0, rowPct)).toFixed(1)}%`,
                              backgroundColor: rowVisual.barColor,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div
                  className="mt-auto border-t pt-2 text-[11px]"
                  style={{ borderColor: "var(--al-outline)", color: "var(--al-on-surface-muted)" }}
                >
                  Awaiting window close.
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

export default function ObservabilityPage() {
  const queryClient = useQueryClient();
  const [hoveredTokenStage, setHoveredTokenStage] = useState<string | null>(null);
  const [showFastStages, setShowFastStages] = useState(false);
  const [showDeepTelemetry, setShowDeepTelemetry] = useState(false);
  const [stageFilter, setStageFilter] = useState<StageFilterMode>("all");
  const [stageSort, setStageSort] = useState<StageSortMode>("order");
  const [slaTargetSeconds, setSlaTargetSeconds] = useState<number>(DEFAULT_SLA_TARGET_SECONDS);
  const [customSlaDraft, setCustomSlaDraft] = useState<string | null>(null);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [copiedErrors, setCopiedErrors] = useState(false);
  const copyBriefTimerRef = useRef<number | null>(null);
  const copyErrorsTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const diagnosisMagneticProps = useMagneticPointerProps<HTMLElement>();
  const waterfallKpiMagneticProps = useMagneticPointerProps<HTMLDivElement>();

  const canMountPipelineTrustBar =
    hasApiExport("fetchPipelineTrust") && hasApiExport("fetchPipelineHealth");

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyBriefTimerRef.current !== null) {
        window.clearTimeout(copyBriefTimerRef.current);
        copyBriefTimerRef.current = null;
      }
      if (copyErrorsTimerRef.current !== null) {
        window.clearTimeout(copyErrorsTimerRef.current);
        copyErrorsTimerRef.current = null;
      }
    };
  }, []);

  const report = useQuery({
    queryKey: ["observability"],
    queryFn: () => api.fetchObservability(),
  });

  const isExportDisabled = report.isLoading || !report.data;

  if (report.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (report.isError || !report.data) {
    return <ErrorState detail="The operator report could not be loaded." onRetry={() => report.refetch()} />;
  }

  const data = report.data as ObservabilitySummaryWithErrors;
  const stages = data.stages;
  const errorBreakdown = normalizeErrorBreakdown(data);
  const stageFailuresSum = stages.reduce(
    (sum, s) =>
      sum +
      (typeof s.failures === "number" && Number.isFinite(s.failures)
        ? Math.max(0, Math.round(s.failures))
        : 0),
    0,
  );
  const totalStageErrors =
    typeof data.total_stage_failures === "number" &&
    Number.isFinite(data.total_stage_failures)
      ? Math.max(stageFailuresSum, Math.max(0, Math.round(data.total_stage_failures)))
      : stageFailuresSum;
  const hasCopyableErrors = totalStageErrors > 0 || errorBreakdown.length > 0;
  const healthGauges = buildHealthGauges(data);
  const diagnosis = diagnosePipelineBottleneck(data);
  const slaForecast = computePipelineSlaForecast(stages, slaTargetSeconds);
  const slaClampedPct = Math.min(100, Math.max(0, slaForecast.budgetUtilizationPct));
  const isCustomSlaTarget = !PIPELINE_SLA_PRESETS.some(
    (preset) => preset.seconds === slaTargetSeconds,
  );
  const customSlaInputValue = customSlaDraft ?? String(slaTargetSeconds);
  const targetPaceBoardsPerHour =
    slaTargetSeconds > 0 ? Math.floor(3600 / slaTargetSeconds) : 0;
  const printDateStamp = new Date().toISOString().slice(0, 10);

  function handleCustomSlaChange(rawValue: string) {
    setCustomSlaDraft(rawValue);
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return;
    if (parsed >= MIN_CUSTOM_SLA_SECONDS && parsed <= MAX_CUSTOM_SLA_SECONDS) {
      const rounded = Math.round(parsed);
      if (rounded !== slaTargetSeconds) {
        setSlaTargetSeconds(rounded);
        playDeskSound("tick");
      }
    }
  }

  function commitCustomSlaDraft() {
    if (customSlaDraft === null) return;
    const trimmed = customSlaDraft.trim();
    if (!trimmed) {
      setCustomSlaDraft(null);
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setCustomSlaDraft(null);
      return;
    }
    const clamped = Math.min(
      MAX_CUSTOM_SLA_SECONDS,
      Math.max(MIN_CUSTOM_SLA_SECONDS, Math.round(parsed)),
    );
    setCustomSlaDraft(null);
    if (clamped !== slaTargetSeconds) {
      setSlaTargetSeconds(clamped);
      playDeskSound("tick");
    }
  }

  async function handleCopyTelemetryBrief() {
    if (isExportDisabled) return;
    playDeskSound("tick");
    const markdown = buildObservabilityTelemetryMarkdown(
      data,
      diagnosis,
      stages.length > 0 ? slaForecast : null,
      slaTargetSeconds,
    );
    if (!markdown) return;

    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }

    if (!copied) {
      copyWithFocusedTextareaFallback(markdown);
    }

    if (!isMountedRef.current) return;
    setCopiedBrief(true);
    if (copyBriefTimerRef.current !== null) {
      window.clearTimeout(copyBriefTimerRef.current);
    }
    copyBriefTimerRef.current = window.setTimeout(() => {
      if (!isMountedRef.current) return;
      setCopiedBrief(false);
      copyBriefTimerRef.current = null;
    }, 2000);
  }

  async function handleCopyErrors() {
    if (isExportDisabled || !hasCopyableErrors) return;
    const markdown = buildObservabilityErrorReportMarkdown(
      data,
      slaTargetSeconds,
    );
    if (!markdown) return;

    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }

    if (!copied || !isMountedRef.current) return;
    playDeskSound("tick");
    setCopiedErrors(true);
    if (copyErrorsTimerRef.current !== null) {
      window.clearTimeout(copyErrorsTimerRef.current);
    }
    copyErrorsTimerRef.current = window.setTimeout(() => {
      copyErrorsTimerRef.current = null;
      if (!isMountedRef.current) return;
      setCopiedErrors(false);
    }, 2000);
  }

  function handlePrintTelemetry() {
    if (isExportDisabled) return;
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  const { primaryStages, fastStages } = partitionWaterfallStages(stages);
  const indexedStages: IndexedObservabilityStage[] = stages.map((stage, idx) => ({
    stage,
    stageNumber: idx + 1,
  }));
  const totalStageCount = indexedStages.length;
  const llmStageCount = indexedStages.filter(
    ({ stage }) => (stage.prompt_tokens ?? 0) + (stage.completion_tokens ?? 0) > 0,
  ).length;
  const slowStageCount = indexedStages.filter(
    ({ stage }) => (stage.avg_seconds ?? 0) >= 5,
  ).length;
  const errorStageCount = indexedStages.filter(
    ({ stage }) => (stage.failures ?? 0) > 0,
  ).length;
  const effectiveStageFilter: StageFilterMode =
    stageFilter === "errors" && errorStageCount === 0 ? "all" : stageFilter;
  const isDefaultStageView = effectiveStageFilter === "all" && stageSort === "order";

  const filteredSortedStages: IndexedObservabilityStage[] = (() => {
    const filtered = indexedStages.filter(({ stage }) => {
      if (effectiveStageFilter === "llm") {
        return (stage.prompt_tokens ?? 0) + (stage.completion_tokens ?? 0) > 0;
      }
      if (effectiveStageFilter === "slow") {
        return (stage.avg_seconds ?? 0) >= 5;
      }
      if (effectiveStageFilter === "errors") {
        return (stage.failures ?? 0) > 0;
      }
      return true;
    });

    if (stageSort === "duration") {
      return [...filtered].sort((a, b) => {
        const diff = (b.stage.avg_seconds ?? 0) - (a.stage.avg_seconds ?? 0);
        return diff !== 0 ? diff : a.stageNumber - b.stageNumber;
      });
    }
    if (stageSort === "tokens") {
      return [...filtered].sort((a, b) => {
        const tokensB = (b.stage.prompt_tokens ?? 0) + (b.stage.completion_tokens ?? 0);
        const tokensA = (a.stage.prompt_tokens ?? 0) + (a.stage.completion_tokens ?? 0);
        const diff = tokensB - tokensA;
        return diff !== 0 ? diff : a.stageNumber - b.stageNumber;
      });
    }
    return filtered;
  })();

  const stageFilterOptions: Array<{
    id: StageFilterMode;
    testId: string;
    label: string;
  }> = [
    { id: "all", testId: "obs-stage-filter-all", label: `All (${totalStageCount})` },
    { id: "llm", testId: "obs-stage-filter-llm", label: `LLM Only (${llmStageCount})` },
    { id: "slow", testId: "obs-stage-filter-slow", label: `Slow ≥5s (${slowStageCount})` },
    ...(errorStageCount > 0
      ? [
          {
            id: "errors" as const,
            testId: "obs-stage-filter-errors",
            label: `With Errors (${errorStageCount})`,
          },
        ]
      : []),
  ];

  const stageSortOptions: Array<{
    id: StageSortMode;
    testId: string;
    label: string;
  }> = [
    { id: "order", testId: "obs-stage-sort-order", label: "Pipeline Order" },
    { id: "duration", testId: "obs-stage-sort-duration", label: "Slowest First" },
    { id: "tokens", testId: "obs-stage-sort-tokens", label: "Most Tokens" },
  ];
  const maxStageSeconds = stages.reduce(
    (max, s) => Math.max(max, s.avg_seconds ?? 0),
    0,
  );
  const totalAvgDuration = stages.reduce((sum, s) => sum + (s.avg_seconds ?? 0), 0);
  const totalSlotWaitMs = stages.reduce((sum, s) => sum + (s.avg_slot_wait_ms ?? 0), 0);
  const totalFailures = stages.reduce((sum, s) => sum + (s.failures ?? 0), 0);
  const stageReliabilityPct = resolveStageReliabilityPct(data);
  const stageReliabilityTone =
    stageReliabilityPct != null ? stageReliabilityToneFor(stageReliabilityPct) : null;
  const topFailingStage = resolveTopFailingStage(data);

  let bottleneckNode: string | null = null;
  if (maxStageSeconds > 0) {
    const slowest = stages.find((s) => (s.avg_seconds ?? 0) === maxStageSeconds);
    bottleneckNode = slowest?.node_name ?? null;
  }

  const tokenBreakdown = stages
    .map((stage) => {
      const prompt = stage.prompt_tokens ?? 0;
      const completion = stage.completion_tokens ?? 0;
      return {
        node_name: stage.node_name,
        prompt,
        completion,
        total: prompt + completion,
      };
    })
    .sort((a, b) => b.total - a.total);

  const totalTokensAll = tokenBreakdown.reduce((sum, item) => sum + item.total, 0);
  const activeTokenStages = tokenBreakdown
    .filter((item) => item.total > 0)
    .map((item, idx) => ({
      ...item,
      sharePct: totalTokensAll > 0 ? (item.total / totalTokensAll) * 100 : 0,
      color: STAGE_TOKEN_COLORS[idx % STAGE_TOKEN_COLORS.length],
    }));
  const zeroTokenStageCount = tokenBreakdown.length - activeTokenStages.length;
  const inspectedTokenStage =
    activeTokenStages.find((s) => s.node_name === hoveredTokenStage) ?? null;

  const renderStageRow = ({ stage, stageNumber }: IndexedObservabilityStage) => {
    const avgSec = stage.avg_seconds ?? 0;
    const slotWaitMs = stage.avg_slot_wait_ms ?? 0;
    const slotWaitSec = slotWaitMs / 1000;
    const promptTokens = stage.prompt_tokens ?? 0;
    const completionTokens = stage.completion_tokens ?? 0;
    const stageTokens = promptTokens + completionTokens;
    const failures = stage.failures ?? 0;
    const isBottleneck = bottleneckNode != null && stage.node_name === bottleneckNode;

    const effectiveMaxSec = Math.max(maxStageSeconds, slotWaitSec);
    const effectiveStageSec = avgSec > 0 ? avgSec : slotWaitSec;
    const barWidthPct =
      effectiveMaxSec > 0
        ? effectiveStageSec > 0
          ? Math.max(3, Math.min(100, (effectiveStageSec / effectiveMaxSec) * 100))
          : 0
        : 0;

    const slotOverlayPct =
      slotWaitMs > 0 && effectiveStageSec > 0
        ? Math.min(100, Math.max(4, (slotWaitSec / effectiveStageSec) * 100))
        : 0;

    const latencySharePct =
      totalAvgDuration > 0 && avgSec > 0 ? (avgSec / totalAvgDuration) * 100 : 0;

    return (
      <div
        key={stage.node_name}
        data-testid={`obs-stage-row-${stage.node_name}`}
        className={cn(
          "min-w-0 space-y-2.5 rounded-xl border p-3.5 transition-colors",
          isBottleneck
            ? "border-[var(--al-gold)] bg-[#fef9eb] dark:bg-[#241d0c]"
            : failures > 0
              ? "border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-[#2a1219]"
              : "border-[var(--al-outline)] bg-slate-50 dark:bg-[#0f172a]",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex h-5 min-w-[1.5rem] shrink-0 items-center justify-center rounded-md border px-1 font-mono text-[10px] font-bold tabular-nums",
                isBottleneck
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-[var(--al-gray-bg)] text-[var(--al-on-surface-muted)]",
              )}
            >
              {String(stageNumber).padStart(2, "0")}
            </span>
            <span
              className="break-words font-mono text-sm font-bold text-[var(--al-on-surface)]"
              title={stage.node_name}
            >
              {formatStageLabel(stage.node_name)}
            </span>
            {isBottleneck ? (
              <Pill variant="gold" className="normal-case">
                <Flame className="size-3 shrink-0" aria-hidden />
                Bottleneck
              </Pill>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-extrabold tabular-nums text-[var(--al-on-surface)]">
              {stage.avg_seconds == null ? "—" : `${num(stage.avg_seconds)}s`}
            </span>
            {failures === 0 ? (
              <Pill variant="gray" className="normal-case">
                <CheckCircle2 className="size-3 shrink-0" aria-hidden />
                0 errors
              </Pill>
            ) : (
              <Pill variant="red" className="normal-case">
                <AlertTriangle className="size-3 shrink-0" aria-hidden />
                {failures.toLocaleString("en-US")} {failures === 1 ? "failure" : "failures"}
              </Pill>
            )}
          </div>
        </div>

        {/* Proportional Latency Bar with Slot-Wait Overlay */}
        <div
          className="relative h-3 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
          role="progressbar"
          aria-label={`${stage.node_name} latency ${num(stage.avg_seconds)} seconds`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(barWidthPct)}
          title={`${stage.node_name}: avg ${num(stage.avg_seconds)}s · slot wait ${num(stage.avg_slot_wait_ms, 0)} ms`}
        >
          {barWidthPct > 0 ? (
            <div
              className="al-bar-fill-smooth relative h-full overflow-hidden rounded-full"
              style={{
                width: `${barWidthPct.toFixed(1)}%`,
                background: isBottleneck
                  ? "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)"
                  : failures > 0
                    ? "var(--al-bearish)"
                    : "linear-gradient(90deg, #475569 0%, #64748b 100%)",
              }}
            >
              {slotWaitMs > 0 ? (
                <div
                  aria-label={`Slot wait ${num(stage.avg_slot_wait_ms, 0)} ms`}
                  title={`Slot wait overlay: ${num(stage.avg_slot_wait_ms, 0)} ms`}
                  className="absolute inset-y-0 left-0 border-r border-amber-300"
                  style={{
                    width: `${slotOverlayPct.toFixed(1)}%`,
                    backgroundImage:
                      "repeating-linear-gradient(-45deg, #fbbf24 0 4px, #d97706 4px 8px)",
                  }}
                />
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Metrics Footer Strip */}
        <div
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs tabular-nums"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              Avg <strong className="text-[var(--al-on-surface)]">{stage.avg_seconds == null ? "—" : `${num(stage.avg_seconds)}s`}</strong>
            </span>
            <span>
              Slot wait <strong className="text-[var(--al-on-surface)]">{num(stage.avg_slot_wait_ms, 0)} ms</strong>
            </span>
            <span
              title={`Prompt: ${promptTokens.toLocaleString("en-US")} · Completion: ${completionTokens.toLocaleString("en-US")}`}
            >
              Tokens <strong className="text-[var(--al-on-surface)]">{stageTokens.toLocaleString("en-US")}</strong>
            </span>
          </div>
          <div className="flex items-center gap-3">
            {latencySharePct > 0 ? (
              <span>{latencySharePct.toFixed(0)}% of pipeline time</span>
            ) : null}
            {stage.n > 0 ? <span>n={stage.n.toLocaleString("en-US")}</span> : null}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-w-0 max-w-full space-y-6 overflow-x-clip">
      {/* Print-Only Institutional Telemetry Masthead (uses <section> so @media print preserves it) */}
      <section
        data-testid="observability-print-masthead"
        aria-label="Pipeline telemetry and RAG health print masthead"
        className="al-print-block hidden border-b-2 border-[var(--al-gold)] pb-3 mb-4 print:block"
      >
        <div
          aria-hidden="true"
          className="mb-2 h-[2px] w-full"
          style={{ backgroundColor: "var(--al-gold)" }}
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse · Pipeline Telemetry &amp; RAG Health
          </div>
          <span
            suppressHydrationWarning
            className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]"
          >
            {printDateStamp}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Window:
            </strong>{" "}
            {ACTIVE_WINDOW_LABEL}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Runs:
            </strong>{" "}
            {(data.runs ?? 0).toLocaleString("en-US")}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Diagnosis:
            </strong>{" "}
            {diagnosis
              ? `${diagnosis.topStageLabel} (${diagnosis.sharePct}% · ${formatStageDuration(diagnosis.topStageDurationS)}${diagnosis.slotWaitSharePct !== null ? ` · ${diagnosis.slotWaitSharePct}% slot wait` : ""})`
              : "Nominal (no bottleneck recorded)"}
          </span>
        </div>
      </section>

      <HubSubNav
        items={SYSTEM_SUB_NAV}
        ariaLabel="System navigation"
        className="al-print-hide print:hidden"
      />

      <header className="flex min-w-0 max-w-full flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="al-eyebrow">Operator</div>
          <h1 className="mt-1 text-3xl md:text-4xl">Observability</h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
            Live pipeline health, stage latency, and retrieval telemetry.
          </p>
          {stageReliabilityPct != null || topFailingStage != null ? (
            <div className="mt-2.5 flex min-w-0 max-w-full flex-wrap items-center gap-2">
              {stageReliabilityPct != null && stageReliabilityTone != null ? (
                <span
                  data-testid="observability-stage-reliability-pill"
                  data-tone={stageReliabilityTone}
                  className={cn(
                    "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold tabular-nums",
                    stageReliabilityTone === "emerald"
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
                      : stageReliabilityTone === "gold"
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200",
                  )}
                >
                  {stageReliabilityTone === "emerald" ? (
                    <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{formatCompactPct(stageReliabilityPct)} stage reliability</span>
                </span>
              ) : null}
              {topFailingStage != null ? (
                <span
                  data-testid="observability-top-failing-stage-pill"
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-xs font-bold tabular-nums text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
                >
                  <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    Top failing stage: {formatStageLabel(topFailingStage.node_name)} (
                    {topFailingStage.failures.toLocaleString("en-US")}/
                    {topFailingStage.n.toLocaleString("en-US")} ·{" "}
                    {formatCompactPct(topFailingStage.failure_rate_pct)})
                  </span>
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            data-testid="observability-refresh-btn"
            onClick={() => {
              playDeskSound("tick");
              void report.refetch();
              if (canMountPipelineTrustBar) {
                void queryClient.invalidateQueries({ queryKey: ["pipeline-trust"] });
                void queryClient.invalidateQueries({ queryKey: ["pipeline-health"] });
              }
            }}
            disabled={report.isFetching}
            title="Refresh pipeline telemetry"
            className="al-chip-btn al-print-hide max-w-full shrink-0 whitespace-nowrap print:hidden disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
          >
            <RefreshCw
              className={`size-3.5 shrink-0 ${report.isFetching ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            data-testid="observability-stage-csv-btn"
            aria-label="Export stage metrics CSV"
            title="Export stage metrics CSV"
            className="al-chip-btn max-w-full shrink-0 whitespace-nowrap print:hidden"
            onClick={() =>
              api.downloadObservabilityCsv(
                "/observability/stage-metrics.csv",
                "run_stage_metrics.csv",
              )
            }
          >
            <Download className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Stage CSV</span>
          </button>
          <button
            type="button"
            data-testid="observability-runs-csv-btn"
            aria-label="Export run stats CSV"
            title="Export run stats CSV"
            className="al-chip-btn max-w-full shrink-0 whitespace-nowrap print:hidden"
            onClick={() =>
              api.downloadObservabilityCsv("/observability/run-stats.csv", "run_stats.csv")
            }
          >
            <Download className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Run Stats CSV</span>
          </button>
          {hasCopyableErrors ? (
            <button
              type="button"
              data-testid="observability-copy-errors-btn"
              onClick={handleCopyErrors}
              disabled={isExportDisabled}
              aria-label={
                copiedErrors
                  ? "Copied pipeline error report"
                  : "Copy pipeline error report"
              }
              title="Copy structured Markdown pipeline error report"
              className={cn(
                "al-print-hide inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors print:hidden disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                copiedErrors
                  ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-600 dark:text-white"
                  : "border-rose-300 bg-rose-50 text-rose-800 hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
              )}
            >
              {copiedErrors ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copied Errors</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy Errors</span>
                </>
              )}
            </button>
          ) : null}
          <button
            type="button"
            data-testid="observability-copy-brief-btn"
            onClick={handleCopyTelemetryBrief}
            disabled={isExportDisabled}
            title="Copy structured Markdown pipeline telemetry and SLA brief"
            className={cn(
              "al-chip-btn al-print-hide max-w-full shrink-0 whitespace-nowrap print:hidden disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              copiedBrief &&
                "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300",
            )}
            style={
              copiedBrief
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                  }
                : undefined
            }
          >
            {copiedBrief ? (
              <span>✓ Copied brief</span>
            ) : (
              <>
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copy Telemetry Brief</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="observability-print-btn"
            onClick={handlePrintTelemetry}
            disabled={isExportDisabled}
            title="Print or save Pipeline Telemetry & RAG Health sheet as PDF"
            className="al-chip-btn al-print-hide max-w-full shrink-0 whitespace-nowrap print:hidden disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
          >
            <Printer className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Print / PDF</span>
          </button>
        </div>
      </header>

      {/* Live Pipeline Trust Command Center (Above the Fold) */}
      {canMountPipelineTrustBar ? <PipelineTrustBar /> : null}

      {data.empty ? (
        <p
          data-testid="observability-empty-notice"
          className="rounded-xl border border-[var(--al-outline)] bg-white px-3.5 py-2.5 text-sm text-[var(--al-on-surface-muted)] dark:bg-[#161e2e]"
        >
          No stage metrics yet — awaiting next run.
        </p>
      ) : null}

      {/* Retrieval Quality Health Gauges */}
      <section aria-label="Retrieval quality health gauges" className="grid min-w-0 max-w-full gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {healthGauges.map((gauge) => (
          <HealthGaugeCard key={gauge.label} {...gauge} />
        ))}
      </section>

      {/* Actionable Pipeline Bottleneck Diagnosis Strip */}
      {diagnosis ? (
        <section
          data-testid="observability-bottleneck-banner"
          aria-label="Pipeline bottleneck diagnosis"
          {...diagnosisMagneticProps}
          className="al-magnetic-card relative min-w-0 max-w-full overflow-hidden rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:px-5"
          style={{
            borderLeft:
              diagnosis.slotWaitSharePct !== null && diagnosis.slotWaitSharePct >= 30
                ? "3px solid var(--al-amber-bold)"
                : "3px solid var(--al-gold)",
          }}
        >
          <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="al-eyebrow inline-flex items-center gap-1.5">
                  <SlidersHorizontal
                    className="size-3 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden
                  />
                  Pipeline Bottleneck Diagnosis
                </span>
                {totalAvgDuration > 0 ? (
                  <Pill variant="gray" className="normal-case tabular-nums">
                    {formatStageDuration(totalAvgDuration)} total · {stages.length}{" "}
                    {stages.length === 1 ? "stage" : "stages"}
                  </Pill>
                ) : null}
                {diagnosis.slotWaitSharePct !== null ? (
                  <Pill
                    variant={diagnosis.slotWaitSharePct >= 30 ? "amber" : "gray"}
                    className="normal-case tabular-nums"
                  >
                    {diagnosis.slotWaitSharePct}% slot wait
                  </Pill>
                ) : null}
                {totalFailures > 0 ? (
                  <Pill variant="red" className="normal-case tabular-nums">
                    {totalFailures.toLocaleString("en-US")}{" "}
                    {totalFailures === 1 ? "failure" : "failures"}
                  </Pill>
                ) : null}
              </div>
              <p className="break-words text-sm font-bold leading-snug text-[var(--al-on-surface)] sm:text-[15px]">
                {diagnosis.headline}
              </p>
              <p
                className="break-words text-xs leading-5"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {diagnosis.actionNote}
              </p>
            </div>

            <div className="flex min-w-0 flex-wrap items-center gap-2 lg:shrink-0">
              <Link
                href="/settings"
                className="al-chip-btn max-w-full whitespace-normal text-left no-underline"
              >
                Tune Models &amp; Concurrency →
              </Link>
              <Link
                href="/spend"
                className="al-chip-btn max-w-full whitespace-normal text-left no-underline"
              >
                Inspect Spend →
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {/* Progressive Disclosure: Deep Telemetry, SLA Planner & Horizon Accuracy */}
      <section
        data-testid="obs-deep-telemetry-section"
        aria-label="Deep telemetry and SLA planner"
        className="min-w-0 max-w-full space-y-5"
      >
        <button
          type="button"
          data-testid="obs-deep-telemetry-toggle"
          aria-expanded={showDeepTelemetry}
          aria-controls="obs-deep-telemetry-content"
          onClick={() => {
            playDeskSound("tick");
            setShowDeepTelemetry((prev) => !prev);
          }}
          className={cn(
            "al-print-hide print:hidden flex w-full min-w-0 max-w-full cursor-pointer flex-wrap items-center justify-between gap-2.5 rounded-[var(--al-radius-card)] border bg-white px-4 py-3 text-left shadow-[var(--al-shadow-premium)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e]",
            showDeepTelemetry
              ? "border-[var(--al-gold)]"
              : "border-[var(--al-outline)] hover:border-[var(--al-gold)]",
          )}
        >
          <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <Layers
              className="size-4 shrink-0 text-[var(--al-gold)]"
              aria-hidden="true"
            />
            <span className="text-sm font-bold tracking-tight text-[var(--al-on-surface)]">
              Deep Telemetry &amp; SLA Planner
            </span>
            <span
              data-testid="obs-deep-telemetry-summary"
              className="min-w-0 text-xs font-medium tabular-nums text-[var(--al-on-surface-muted)]"
            >
              {stages.length > 0
                ? `SLA Planner · ${stages.length} ${stages.length === 1 ? "Stage" : "Stages"} · Token Share · Horizon Accuracy`
                : "SLA Planner · Stage Waterfall · Horizon Accuracy"}
            </span>
          </span>

          <span
            data-testid="obs-deep-telemetry-badge"
            className={cn(
              "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
              showDeepTelemetry
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] dark:bg-[#1e293b] dark:text-slate-200",
            )}
          >
            <span>{showDeepTelemetry ? "Hide" : "Expand"}</span>
            <ChevronDown
              className={cn(
                "size-3.5 shrink-0 transition-transform duration-150",
                showDeepTelemetry && "rotate-180",
              )}
              aria-hidden="true"
            />
          </span>
        </button>

        {showDeepTelemetry ? (
          <div
            id="obs-deep-telemetry-content"
            data-testid="obs-deep-telemetry-content"
            className="min-w-0 max-w-full space-y-6"
          >
            {/* Interactive Pipeline SLA Latency Budget & Throughput Forecaster */}
            {stages.length > 0 ? (
              <section
                data-testid="observability-sla-budget-card"
                aria-label="Pipeline SLA latency budget and throughput forecaster"
                className="min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-5 shadow-xs space-y-4"
              >
                <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="al-eyebrow inline-flex items-center gap-1.5">
                      <Gauge
                        className="size-3.5 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden="true"
                      />
                      <span>SLA Latency Budget</span>
                    </div>
                    <h2 className="text-base font-extrabold tracking-tight text-[var(--al-on-surface)] sm:text-lg">
                      Target End-to-End Board SLA
                    </h2>
                    <p
                      className="text-xs leading-5"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      Benchmark pipeline latency against cloud or local SLA.
                    </p>
                  </div>

            <div
              data-testid="obs-sla-status-pill"
              className={`inline-flex max-w-full shrink-0 flex-wrap items-center gap-1.5 self-start rounded-full border px-3 py-1.5 text-xs font-bold tabular-nums ${
                slaForecast.status === "on_budget"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-[#062e22] dark:text-emerald-300"
                  : slaForecast.status === "near_limit"
                    ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-[#2b1f06] dark:text-amber-300"
                    : "border-red-300 bg-red-50 text-red-800 dark:border-red-700 dark:bg-[#2e0c10] dark:text-red-300"
              }`}
            >
              {slaForecast.status === "on_budget" ? (
                <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
              ) : slaForecast.status === "near_limit" ? (
                <Clock className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {slaForecast.status === "on_budget"
                  ? "ON BUDGET"
                  : slaForecast.status === "near_limit"
                    ? "NEAR LIMIT"
                    : "OVER SLA"}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {slaForecast.headroomSeconds >= 0
                  ? `${slaForecast.headroomSeconds.toFixed(1)}s headroom`
                  : `+${Math.abs(slaForecast.headroomSeconds).toFixed(1)}s over`}
              </span>
            </div>
          </div>

          {/* Selectable SLA Preset Buttons */}
          <div
            role="group"
            aria-label="Target SLA latency presets"
            className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3"
          >
            {PIPELINE_SLA_PRESETS.map((preset) => {
              const isActive = slaTargetSeconds === preset.seconds;
              return (
                <button
                  key={preset.seconds}
                  type="button"
                  data-testid={`obs-sla-target-${preset.seconds}`}
                  aria-pressed={isActive}
                  onClick={() => {
                    playDeskSound("tick");
                    setSlaTargetSeconds(preset.seconds);
                    setCustomSlaDraft(null);
                  }}
                  className={`flex min-w-0 max-w-full cursor-pointer flex-col items-start gap-0.5 rounded-xl border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] ${
                    isActive
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-[#273449]"
                  }`}
                >
                  <span className="text-xs font-extrabold tracking-tight">
                    {preset.label}
                  </span>
                  <span className="text-[11px] leading-4 opacity-85">
                    {preset.note}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Custom SLA Target Direct Input */}
          <div
            data-testid="obs-sla-custom-group"
            className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3.5 py-2.5 dark:bg-[#1e293b]"
          >
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5">
              <label
                htmlFor="obs-sla-custom-input"
                className="text-xs font-semibold text-[var(--al-on-surface)]"
              >
                Custom target (10–600s)
              </label>
              <div className="relative inline-flex w-28 max-w-full shrink-0 items-center">
                <input
                  id="obs-sla-custom-input"
                  type="number"
                  inputMode="numeric"
                  min={MIN_CUSTOM_SLA_SECONDS}
                  max={MAX_CUSTOM_SLA_SECONDS}
                  step={CUSTOM_SLA_STEP_SECONDS}
                  data-testid="obs-sla-custom-input"
                  aria-label="Custom SLA latency target in seconds"
                  value={customSlaInputValue}
                  onChange={(event) => handleCustomSlaChange(event.target.value)}
                  onBlur={() => commitCustomSlaDraft()}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      commitCustomSlaDraft();
                    } else if (event.key === "Escape") {
                      setCustomSlaDraft(null);
                    }
                  }}
                  className={`w-full rounded-lg border py-1.5 pl-2.5 pr-7 font-mono text-xs font-bold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] ${
                    isCustomSlaTarget
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-slate-300 bg-white text-slate-900 hover:border-slate-400 focus-visible:border-[var(--al-gold)] dark:border-slate-600 dark:bg-[#0f172a] dark:text-slate-100 dark:hover:border-slate-500"
                  }`}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 font-mono text-[11px] font-semibold"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  s
                </span>
              </div>
            </div>

            {isCustomSlaTarget ? (
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                <span
                  data-testid="obs-sla-custom-active-badge"
                  className="inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                >
                  Custom · {slaTargetSeconds}s
                </span>
                <button
                  type="button"
                  data-testid="obs-sla-custom-reset-btn"
                  onClick={() => {
                    playDeskSound("tick");
                    setSlaTargetSeconds(DEFAULT_SLA_TARGET_SECONDS);
                    setCustomSlaDraft(null);
                  }}
                  className="inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-slate-600 dark:bg-[#0f172a] dark:text-slate-200 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
                >
                  Reset {DEFAULT_SLA_TARGET_SECONDS}s
                </button>
              </div>
            ) : null}
          </div>

          {/* SLA Budget Utilization Progress Meter */}
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
              <span className="font-semibold text-[var(--al-on-surface)]">
                SLA Budget Utilization
              </span>
              <span style={{ color: "var(--al-on-surface-muted)" }}>
                <strong className="font-bold text-[var(--al-on-surface)]">
                  {Math.round(slaForecast.budgetUtilizationPct)}%
                </strong>{" "}
                of {slaTargetSeconds}s target ({slaForecast.totalAvgSeconds.toFixed(1)}s avg)
              </span>
            </div>
            <div
              data-testid="obs-sla-progressbar"
              className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
              role="progressbar"
              aria-label={`Pipeline SLA budget utilization (${Math.round(slaForecast.budgetUtilizationPct)}%)`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(slaClampedPct)}
            >
              <div
                className={`al-bar-fill-smooth h-full rounded-full ${
                  slaForecast.status === "on_budget"
                    ? "bg-emerald-600 dark:bg-emerald-500"
                    : slaForecast.status === "near_limit"
                      ? "bg-amber-500 dark:bg-amber-400"
                      : "bg-red-600 dark:bg-red-500"
                }`}
                style={{ width: `${slaClampedPct.toFixed(1)}%` }}
              />
            </div>
          </div>

          {/* 3 Compact Tabular KPI Cells */}
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
            <div
              data-testid="obs-sla-latency"
              className="min-w-0 space-y-1 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5"
            >
              <div
                className="text-[10px] font-bold uppercase tracking-[0.08em]"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Board Latency vs SLA
              </div>
              <div className="font-heading text-base font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)] sm:text-lg">
                {slaForecast.totalAvgSeconds.toFixed(1)}s / {slaTargetSeconds}s
              </div>
              <div
                className="text-[11px] leading-4 tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {slaForecast.headroomSeconds >= 0
                  ? `${slaForecast.headroomSeconds.toFixed(1)}s remaining headroom`
                  : `+${Math.abs(slaForecast.headroomSeconds).toFixed(1)}s above target`}
              </div>
            </div>

            <div
              data-testid="obs-sla-throughput"
              className="min-w-0 space-y-1 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5"
            >
              <div
                className="text-[10px] font-bold uppercase tracking-[0.08em]"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Throughput (1× / 2× Concurrency)
              </div>
              <div className="font-heading text-base font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)] sm:text-lg">
                {slaForecast.totalAvgSeconds > 0
                  ? `~${slaForecast.boardsPerHourSequential.toLocaleString("en-US")} / ~${slaForecast.boardsPerHourConcurrent2x.toLocaleString("en-US")} boards/hr`
                  : "0 / 0 boards/hr"}
              </div>
              <div
                className="text-[11px] leading-4 tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Target pace ~{targetPaceBoardsPerHour.toLocaleString("en-US")}/hr
              </div>
            </div>

            <div
              data-testid="obs-sla-top-stage"
              className="min-w-0 space-y-1 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3.5"
            >
              <div
                className="text-[10px] font-bold uppercase tracking-[0.08em]"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Top Budget Consumer
              </div>
              <div className="break-words font-heading text-sm font-extrabold leading-snug tracking-tight tabular-nums text-[var(--al-on-surface)] sm:text-base">
                {slaForecast.slowestStageLabel
                  ? `${slaForecast.slowestStageLabel} (${slaForecast.slowestStagePctOfBudget}% of SLA)`
                  : "No timed stage (0% of SLA)"}
              </div>
              <div
                className="text-[11px] leading-4 tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {slaForecast.slowestStageLabel
                  ? `${formatStageDuration(slaForecast.slowestStageSeconds)} avg`
                  : "Awaiting stage timing"}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Pipeline Latency Waterfall + Stacked Token Distribution */}
      <section className="min-w-0 max-w-full space-y-5 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="al-eyebrow flex items-center gap-1.5">
              <Activity className="size-3.5 shrink-0" style={{ color: "var(--al-gold)" }} aria-hidden />
              Pipeline Latency Waterfall
            </div>
            <h2 className="mt-1 text-lg sm:text-xl">Stage time and cost</h2>
            <p className="mt-1 text-xs leading-5" style={{ color: "var(--al-on-surface-muted)" }}>
              Stage duration vs slowest; amber shows slot wait.
            </p>
          </div>

          {/* Total Pipeline Avg Duration KPI Header */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:shrink-0">
            <div
              {...waterfallKpiMagneticProps}
              className="al-magnetic-card flex min-w-0 flex-col justify-between rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-2.5 dark:bg-[#241d0c]"
            >
              <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.08em]" style={{ color: "var(--al-gold)" }}>
                <Clock className="size-3 shrink-0" aria-hidden />
                Total Pipeline Avg Duration
              </span>
              <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                <span className="font-heading text-xl font-extrabold tracking-tight text-[var(--al-on-surface)]">
                  {stages.length > 0 ? formatStageDuration(totalAvgDuration) : "—"}
                </span>
                {stages.length > 0 ? (
                  <span className="text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
                    across {stages.length} stage{stages.length === 1 ? "" : "s"}
                  </span>
                ) : null}
              </div>
            </div>

            <div
              {...waterfallKpiMagneticProps}
              className="al-magnetic-card flex min-w-0 flex-col justify-between rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3.5 py-2.5"
            >
              <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.08em]" style={{ color: "var(--al-on-surface-muted)" }}>
                <Coins className="size-3 shrink-0" aria-hidden />
                Total Stage Tokens
              </span>
              <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                <span className="font-heading text-xl font-extrabold tracking-tight text-[var(--al-on-surface)]">
                  {totalTokensAll.toLocaleString("en-US")}
                </span>
                <span className="text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
                  slot wait {num(totalSlotWaitMs, 0)} ms
                </span>
              </div>
            </div>

            <div
              {...waterfallKpiMagneticProps}
              className="al-magnetic-card flex min-w-0 flex-col justify-between rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3.5 py-2.5"
            >
              <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.08em]" style={{ color: "var(--al-on-surface-muted)" }}>
                <Gauge className="size-3 shrink-0" aria-hidden />
                Reliability
              </span>
              <div className="mt-1.5 flex items-center">
                {totalFailures === 0 ? (
                  <Pill variant="gray" className="normal-case">
                    <CheckCircle2 className="size-3 shrink-0" aria-hidden />
                    0 errors
                  </Pill>
                ) : (
                  <Pill variant="red" className="normal-case">
                    <AlertTriangle className="size-3 shrink-0" aria-hidden />
                    {totalFailures.toLocaleString("en-US")} {totalFailures === 1 ? "failure" : "failures"}
                  </Pill>
                )}
              </div>
            </div>
          </div>
        </div>

        {stages.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--al-on-surface-muted)" }}>
            No stages recorded.
          </p>
        ) : (
          <>
            {/* Waterfall Stage Focus Filters & Sort Modes */}
            <div
              data-testid="obs-stage-controls"
              className="al-print-hide flex min-w-0 max-w-full flex-col gap-2.5 rounded-xl border border-[var(--al-outline)] bg-white p-3 dark:bg-[#161e2e] lg:flex-row lg:items-center lg:justify-between print:hidden"
            >
              <div
                role="group"
                aria-label="Filter pipeline stages"
                className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
                <span
                  className="mr-1 text-[10px] font-bold uppercase tracking-[0.08em]"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Filter
                </span>
                {stageFilterOptions.map((option) => {
                  const isActive = effectiveStageFilter === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      data-testid={option.testId}
                      aria-pressed={isActive}
                      onClick={() => {
                        playDeskSound("tick");
                        setStageFilter(option.id);
                      }}
                      className={`inline-flex max-w-full cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] ${
                        isActive
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-200"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              <div
                role="group"
                aria-label="Sort pipeline stages"
                className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
              >
                <span
                  className="mr-1 text-[10px] font-bold uppercase tracking-[0.08em]"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Sort
                </span>
                {stageSortOptions.map((option) => {
                  const isActive = stageSort === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      data-testid={option.testId}
                      aria-pressed={isActive}
                      onClick={() => {
                        playDeskSound("tick");
                        setStageSort(option.id);
                      }}
                      className={`inline-flex max-w-full cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] ${
                        isActive
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-200"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Legend strip */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]" style={{ color: "var(--al-on-surface-muted)" }}>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-3.5 rounded-sm bg-slate-500 dark:bg-slate-400" aria-hidden />
                Stage compute
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-3.5 rounded-sm"
                  style={{ background: "linear-gradient(90deg, var(--al-gold), var(--al-gold-light))" }}
                  aria-hidden
                />
                Bottleneck stage
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block h-2.5 w-3.5 rounded-sm border border-amber-500"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(-45deg, #fbbf24 0 3px, #d97706 3px 6px)",
                  }}
                  aria-hidden
                />
                Slot wait overlay
              </span>
            </div>

            {/* Stage Waterfall Rows */}
            {isDefaultStageView ? (
              <>
                <div className="space-y-2.5" data-testid="obs-primary-stages-list">
                  {primaryStages.map((item) => renderStageRow(item))}
                </div>

                {fastStages.length > 0 ? (
                  <div className="min-w-0 space-y-2.5 pt-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="obs-toggle-fast-stages"
                        aria-expanded={showFastStages}
                        onClick={() => {
                          playDeskSound("tick");
                          setShowFastStages((prev) => !prev);
                        }}
                        className="al-chip-btn max-w-full whitespace-normal text-left"
                      >
                        {showFastStages ? (
                          <>
                            <ChevronUp className="size-3.5 shrink-0" aria-hidden />
                            <span>
                              Hide {fastStages.length} sub-100ms{" "}
                              {fastStages.length === 1 ? "stage" : "stages"}
                            </span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="size-3.5 shrink-0" aria-hidden />
                            <span>
                              Show {fastStages.length} sub-100ms{" "}
                              {fastStages.length === 1 ? "stage" : "stages"} (0.0s · 0 errors)
                            </span>
                          </>
                        )}
                      </button>
                    </div>

                    {showFastStages ? (
                      <div className="space-y-2.5" data-testid="obs-fast-stages-list">
                        {fastStages.map((item) => renderStageRow(item))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : filteredSortedStages.length > 0 ? (
              <div className="space-y-2.5" data-testid="obs-primary-stages-list">
                {filteredSortedStages.map((item) => renderStageRow(item))}
              </div>
            ) : (
              <div
                data-testid="obs-stage-filter-empty"
                className="flex min-w-0 max-w-full flex-col items-start justify-between gap-3 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-4 dark:bg-[#1e293b] sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-bold text-[var(--al-on-surface)]">
                    No matching stages
                  </p>
                  <p
                    className="text-xs leading-5"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    Switch filters or reset stage view.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="obs-stage-reset-btn"
                  onClick={() => {
                    playDeskSound("tick");
                    setStageFilter("all");
                    setStageSort("order");
                  }}
                  className="inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-bold text-[#7c5a00] transition-colors hover:bg-[#fcf2d4] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                >
                  Reset Stage View
                </button>
              </div>
            )}

            {/* Stacked Token Distribution Bar */}
            <div
              className="space-y-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-4"
              onMouseLeave={() => setHoveredTokenStage(null)}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="size-4 shrink-0" style={{ color: "var(--al-gold)" }} aria-hidden />
                  <h3 className="text-sm font-bold text-[var(--al-on-surface)]">
                    Token Distribution by Stage
                  </h3>
                </div>
                <div className="text-xs tabular-nums" style={{ color: "var(--al-on-surface-muted)" }}>
                  {inspectedTokenStage ? (
                    <span>
                      <strong className="text-[var(--al-on-surface)]">
                        {formatStageLabel(inspectedTokenStage.node_name)}
                      </strong>{" "}
                      · {inspectedTokenStage.total.toLocaleString("en-US")} tok ({inspectedTokenStage.sharePct.toFixed(1)}%)
                    </span>
                  ) : (
                    <span>
                      Total <strong className="text-[var(--al-on-surface)]">{totalTokensAll.toLocaleString("en-US")}</strong> tokens
                    </span>
                  )}
                </div>
              </div>

              {activeTokenStages.length === 0 ? (
                <p className="text-xs" style={{ color: "var(--al-on-surface-muted)" }}>
                  No stage token usage recorded.
                </p>
              ) : (
                <>
                  <div
                    className="flex h-3.5 w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
                    role="img"
                    aria-label="Token share stacked bar across pipeline stages"
                  >
                    {activeTokenStages.map((item) => {
                      const dimmed =
                        hoveredTokenStage != null && hoveredTokenStage !== item.node_name;
                      return (
                        <button
                          key={item.node_name}
                          type="button"
                          onMouseEnter={() => setHoveredTokenStage(item.node_name)}
                          onFocus={() => setHoveredTokenStage(item.node_name)}
                          onBlur={() => setHoveredTokenStage(null)}
                          title={`${item.node_name}: ${item.total.toLocaleString("en-US")} tokens (${item.sharePct.toFixed(1)}%) — prompt ${item.prompt.toLocaleString("en-US")}, completion ${item.completion.toLocaleString("en-US")}`}
                          aria-label={`${item.node_name}: ${item.sharePct.toFixed(1)}% token share`}
                          className="h-full border-r border-white transition-opacity duration-150 last:border-r-0 focus:outline-none dark:border-slate-900"
                          style={{
                            width: `${item.sharePct.toFixed(2)}%`,
                            minWidth: "4px",
                            backgroundColor: item.color,
                            opacity: dimmed ? 0.35 : 1,
                          }}
                        />
                      );
                    })}
                  </div>

                  {/* Compact Legend with % share */}
                  <div className="flex flex-wrap gap-2">
                    {activeTokenStages.map((item) => {
                      const active = hoveredTokenStage === item.node_name;
                      return (
                        <button
                          key={item.node_name}
                          type="button"
                          onMouseEnter={() => setHoveredTokenStage(item.node_name)}
                          onFocus={() => setHoveredTokenStage(item.node_name)}
                          onBlur={() => setHoveredTokenStage(null)}
                          title={`Prompt: ${item.prompt.toLocaleString("en-US")} · Completion: ${item.completion.toLocaleString("en-US")}`}
                          className={cn(
                            "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors",
                            active
                              ? "bg-[#fef9eb] dark:bg-[#241d0c]"
                              : "border-[var(--al-outline)] bg-white dark:bg-[#161e2e]",
                          )}
                          style={active ? { borderColor: item.color } : undefined}
                        >
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: item.color }}
                            aria-hidden
                          />
                          <span className="truncate font-medium text-[var(--al-on-surface)]">
                            {formatStageLabel(item.node_name)}
                          </span>
                          <span className="shrink-0 font-mono font-bold tabular-nums text-[var(--al-on-surface)]">
                            {item.sharePct.toFixed(1)}%
                          </span>
                          <span
                            className="hidden shrink-0 tabular-nums sm:inline"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            ({item.total.toLocaleString("en-US")})
                          </span>
                        </button>
                      );
                    })}
                    {zeroTokenStageCount > 0 ? (
                      <span
                        className="inline-flex items-center rounded-full border border-dashed px-2.5 py-1 text-[11px]"
                        style={{ borderColor: "var(--al-outline)", color: "var(--al-on-surface-muted)" }}
                      >
                        +{zeroTokenStageCount} non-LLM stage{zeroTokenStageCount === 1 ? "" : "s"} (0%)
                      </span>
                    ) : null}
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </section>

      {/* Horizon Accuracy Cards */}
      <HorizonAccuracySection accuracy={data.accuracy} />
          </div>
        ) : null}
      </section>
    </div>
  );
}
