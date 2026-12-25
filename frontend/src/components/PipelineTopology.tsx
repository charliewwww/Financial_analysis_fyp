"use client";

import { type ReactNode } from "react";
import { CheckCircle2, Circle, Loader2, XCircle } from "lucide-react";

import {
  PIPELINE_STAGES,
  formatDuration,
  type PipelineStageId,
} from "@/lib/pipeline-progress";
import { cn } from "@/lib/utils";

export type NodeStatus = "pending" | "running" | "completed" | "failed";

export interface TopologyNodeState {
  node: PipelineStageId | string;
  status: NodeStatus;
}

export interface PipelineTopologySummary {
  totalStages: number;
  completedCount: number;
  runningCount: number;
  failedCount: number;
  runningStageLabel: string | null;
  failedStageLabel: string | null;
  pct: number;
}

export interface PipelineTopologyProps {
  states: readonly TopologyNodeState[];
  compact?: boolean;
  durationsByNode?: Readonly<Record<string, number | null | undefined>>;
}

export interface TopologySummaryPillModel {
  tone: NodeStatus;
  label: string;
  totalDurationSeconds: number | null;
}

const STATUS_STYLE: Record<NodeStatus, string> = {
  pending:
    "border-[var(--al-outline)] bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#0f172a] dark:text-slate-300",
  running:
    "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] ring-1 ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]",
  completed:
    "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0f2922] dark:text-emerald-200",
  failed:
    "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2c1419] dark:text-rose-200",
};

const SUMMARY_STATUS_PILL_STYLE: Record<NodeStatus, string> = {
  pending:
    "border-[var(--al-outline)] bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-[#0f172a] dark:text-slate-300",
  running:
    "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] ring-1 ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]",
  completed:
    "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0f2922] dark:text-emerald-200",
  failed:
    "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2c1419] dark:text-rose-200",
};

const STAGE_SUMMARY_PILL_STYLE: Record<NodeStatus, string> = {
  pending:
    "border-[var(--al-outline)] bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-[#0f172a] dark:text-slate-200",
  running:
    "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
  completed:
    "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-[#0f2922] dark:text-emerald-200",
  failed:
    "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-[#2c1419] dark:text-rose-200",
};

const STAGE_ACCENT_BORDER_STYLE: Record<NodeStatus, string> = {
  pending: "border-[var(--al-outline)] dark:border-slate-700",
  running: "border-[var(--al-gold)]",
  completed: "border-emerald-300 dark:border-emerald-800",
  failed: "border-rose-300 dark:border-rose-800",
};

/**
 * Summarizes topology stage states strictly against `PIPELINE_STAGES` so
 * duplicate entries collapse (last-write-wins) and unknown node IDs never skew counts.
 */
export function summarizePipelineTopology(
  states: readonly TopologyNodeState[],
): PipelineTopologySummary {
  const byId = new Map<string, NodeStatus>();
  for (const state of states) {
    byId.set(state.node, state.status);
  }

  const totalStages = PIPELINE_STAGES.length;
  let completedCount = 0;
  let runningCount = 0;
  let failedCount = 0;
  let runningStageLabel: string | null = null;
  let failedStageLabel: string | null = null;

  for (const stage of PIPELINE_STAGES) {
    const status = byId.get(stage.id) ?? "pending";
    if (status === "completed") {
      completedCount += 1;
    } else if (status === "running") {
      runningCount += 1;
      if (runningStageLabel === null) {
        runningStageLabel = stage.label;
      }
    } else if (status === "failed") {
      failedCount += 1;
      if (failedStageLabel === null) {
        failedStageLabel = stage.label;
      }
    }
  }

  const pct =
    totalStages === 0
      ? 0
      : completedCount === totalStages
        ? 100
        : Math.max(
            0,
            Math.min(
              99,
              Math.round(((completedCount + runningCount * 0.4) / totalStages) * 100),
            ),
          );

  return {
    totalStages,
    completedCount,
    runningCount,
    failedCount,
    runningStageLabel,
    failedStageLabel,
    pct,
  };
}

/**
 * Resolves the ultra-concise Stage Status Summary Pill model (solid tone, copy,
 * and total finite positive duration summed strictly across `PIPELINE_STAGES`).
 */
export function resolvePipelineTopologySummaryPill(
  summary: PipelineTopologySummary,
  durationsByNode?: Readonly<Record<string, number | null | undefined>>,
): TopologySummaryPillModel {
  let durationSum = 0;
  for (const stage of PIPELINE_STAGES) {
    const raw = durationsByNode?.[stage.id];
    if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
      durationSum += raw;
    }
  }
  const totalDurationSeconds = durationSum > 0 ? durationSum : null;

  if (summary.failedStageLabel) {
    return {
      tone: "failed",
      label: `Failed at ${summary.failedStageLabel}`,
      totalDurationSeconds,
    };
  }
  if (summary.runningStageLabel) {
    return {
      tone: "running",
      label: `Running ${summary.runningStageLabel}…`,
      totalDurationSeconds,
    };
  }
  if (
    summary.completedCount === summary.totalStages &&
    summary.totalStages > 0
  ) {
    return {
      tone: "completed",
      label:
        totalDurationSeconds !== null
          ? `All ${summary.totalStages} stages clean · ${formatDuration(totalDurationSeconds)}`
          : `All ${summary.totalStages} stages clean`,
      totalDurationSeconds,
    };
  }
  if (summary.completedCount > 0) {
    return {
      tone: "pending",
      label: `${summary.completedCount}/${summary.totalStages} stages done`,
      totalDurationSeconds,
    };
  }
  return {
    tone: "pending",
    label: `Ready · ${summary.totalStages} stages`,
    totalDurationSeconds,
  };
}

function StatusIcon({ status }: { status: NodeStatus }) {
  if (status === "completed") {
    return (
      <CheckCircle2
        className="size-4 text-emerald-600 dark:text-emerald-400"
        aria-hidden
      />
    );
  }
  if (status === "failed") {
    return (
      <XCircle
        className="size-4 text-rose-600 dark:text-rose-400"
        aria-hidden
      />
    );
  }
  if (status === "running") {
    return (
      <Loader2
        className="size-4 animate-spin text-[#7c5a00] dark:text-[#f5d57a]"
        aria-hidden
      />
    );
  }
  return <Circle className="size-4 opacity-70" aria-hidden />;
}

export function PipelineTopology({
  states,
  compact = false,
  durationsByNode,
}: PipelineTopologyProps): ReactNode {
  const byId = new Map<string, NodeStatus>();
  for (const state of states) {
    byId.set(state.node, state.status);
  }
  const summary = summarizePipelineTopology(states);
  const summaryPill = resolvePipelineTopologySummaryPill(
    summary,
    durationsByNode,
  );

  const progressTone: "gold" | "emerald" | "rose" =
    summary.failedCount > 0
      ? "rose"
      : summary.completedCount === summary.totalStages && summary.totalStages > 0
        ? "emerald"
        : "gold";

  const progressFillClass =
    progressTone === "emerald"
      ? "bg-emerald-600 dark:bg-emerald-500"
      : progressTone === "rose"
        ? "bg-rose-600 dark:bg-rose-500"
        : "bg-[var(--al-gold)]";

  let statusLabel = "Awaiting start";
  let summaryStatusTone: NodeStatus = "pending";

  if (summary.failedStageLabel && summary.runningStageLabel) {
    statusLabel = `Running: ${summary.runningStageLabel} · Failed: ${summary.failedStageLabel}`;
    summaryStatusTone = "failed";
  } else if (summary.failedStageLabel) {
    statusLabel = `Failed: ${summary.failedStageLabel}`;
    summaryStatusTone = "failed";
  } else if (summary.runningStageLabel) {
    statusLabel = `Running: ${summary.runningStageLabel}`;
    summaryStatusTone = "running";
  } else if (
    summary.completedCount === summary.totalStages &&
    summary.totalStages > 0
  ) {
    statusLabel = "Pipeline complete";
    summaryStatusTone = "completed";
  } else if (summary.completedCount > 0) {
    statusLabel = "In progress";
    summaryStatusTone = "pending";
  }

  return (
    <div
      data-testid="pipeline-topology"
      className={cn(
        "min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-white shadow-xs dark:border-slate-700 dark:bg-[#161e2e]",
        compact ? "space-y-3 p-3" : "space-y-3.5 p-4",
      )}
    >
      <div
        data-testid="pipeline-topology-summary"
        data-tone={progressTone}
        role="progressbar"
        aria-label="Pipeline topology progress"
        aria-valuenow={summary.pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="min-w-0 max-w-full space-y-1.5"
      >
        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold tabular-nums text-foreground">
              {summary.completedCount}/{summary.totalStages} stages completed
            </span>
            <span
              data-testid="pipeline-topology-summary-status"
              data-status={summaryStatusTone}
              className={cn(
                "inline-flex min-w-0 max-w-full items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-tight",
                SUMMARY_STATUS_PILL_STYLE[summaryStatusTone],
              )}
            >
              <span className="truncate">{statusLabel}</span>
            </span>
            <span
              data-testid="pipeline-topology-summary-pill"
              data-status={summaryPill.tone}
              className={cn(
                "inline-flex min-w-0 max-w-full items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-tight tabular-nums",
                STAGE_SUMMARY_PILL_STYLE[summaryPill.tone],
              )}
            >
              <span className="truncate">{summaryPill.label}</span>
            </span>
          </div>
          <span
            data-testid="pipeline-topology-summary-pct"
            className="shrink-0 font-mono text-xs font-semibold tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {summary.pct}%
          </span>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            data-testid="pipeline-topology-progress-fill"
            data-tone={progressTone}
            className={cn(
              "h-full rounded-full transition-all duration-300",
              progressFillClass,
            )}
            style={{ width: `${summary.pct}%` }}
          />
        </div>
      </div>

      <ol
        className={cn(
          "grid min-w-0 max-w-full gap-2",
          compact
            ? "sm:grid-cols-2 xl:grid-cols-7"
            : "md:grid-cols-2 xl:grid-cols-7",
        )}
      >
        {PIPELINE_STAGES.map((stage, index) => {
          const status = byId.get(stage.id) ?? "pending";
          const rawDuration = durationsByNode?.[stage.id];
          const formattedDuration =
            typeof rawDuration === "number" &&
            Number.isFinite(rawDuration) &&
            rawDuration > 0
              ? formatDuration(rawDuration)
              : null;

          return (
            <li key={stage.id} className="min-w-0 max-w-full">
              <div
                data-testid={`topology-stage-${stage.id}`}
                data-status={status}
                className={cn(
                  "flex h-full min-h-28 min-w-0 max-w-full gap-3 rounded-xl border p-3 transition-colors",
                  compact && "min-h-24 p-2.5",
                  STATUS_STYLE[status],
                )}
                aria-label={`${stage.label}: ${status}`}
              >
                <div className="mt-0.5 flex shrink-0 flex-col items-center gap-2">
                  <StatusIcon status={status} />
                  <span className="font-mono text-[10px] tabular-nums opacity-70">
                    {index + 1}
                  </span>
                </div>
                <div className="flex min-w-0 max-w-full flex-1 flex-col">
                  <div className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-1.5">
                    <div className="min-w-0 max-w-full break-words text-xs font-semibold uppercase leading-4 tracking-wide">
                      {stage.label}
                    </div>
                    {formattedDuration ? (
                      <span
                        data-testid={`topology-stage-duration-${stage.id}`}
                        className={cn(
                          "inline-flex min-w-0 max-w-full shrink-0 items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums",
                          STAGE_ACCENT_BORDER_STYLE[status],
                        )}
                      >
                        {formattedDuration}
                      </span>
                    ) : null}
                  </div>
                  <div
                    data-testid={`topology-stage-desc-${stage.id}`}
                    className="mt-1 min-w-0 max-w-full break-words text-[11px] leading-4 opacity-85"
                  >
                    {stage.description}
                  </div>
                  {!compact ? (
                    <div
                      data-testid={`topology-stage-output-${stage.id}`}
                      className={cn(
                        "mt-2 min-w-0 max-w-full break-words rounded-lg border px-2 py-1 text-[11px] leading-4 opacity-90",
                        STAGE_ACCENT_BORDER_STYLE[status],
                      )}
                    >
                      {stage.output}
                    </div>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
