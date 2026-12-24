import type { ObservabilitySummary } from "@/lib/api";

export type ObservabilityStage = ObservabilitySummary["stages"][number];

export interface PipelineBottleneckDiagnosis {
  topStageNode: string;
  topStageLabel: string;
  topStageDurationS: number;
  sharePct: number;
  slotWaitSharePct: number | null;
  headline: string;
  actionNote: string;
}

export interface IndexedObservabilityStage {
  stage: ObservabilityStage;
  stageNumber: number;
}

export interface PartitionedWaterfallStages {
  primaryStages: IndexedObservabilityStage[];
  fastStages: IndexedObservabilityStage[];
}

export const SUB_100MS_STAGE_THRESHOLD_S = 0.1;

const LLM_STAGE_NAME_RE =
  /reason|validat|synth|analy|verdict|llm|chat|draft|report|summar|criti|debate|plan|dossier|thesis/i;

export function formatStageLabel(nodeName: string): string {
  if (typeof nodeName !== "string") return "";
  return nodeName.replace(/[_\s-]+/g, " ").trim();
}

export function formatStageDuration(seconds: number): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) {
    return "0.0s";
  }
  const roundedTenths = Math.round(seconds * 10);
  if (Number.isFinite(roundedTenths) && roundedTenths >= 600) {
    const mins = Math.floor(roundedTenths / 600);
    const remSeconds = (roundedTenths - mins * 600) / 10;
    return `${mins}m ${remSeconds.toFixed(1)}s`;
  }
  if (seconds >= 60) {
    const mins = Math.floor(seconds / 60);
    const rem = seconds - mins * 60;
    return `${mins}m ${rem.toFixed(1)}s`;
  }
  return `${seconds.toFixed(1)}s`;
}

function finiteNonNegative(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return value === 0 ? 0 : value;
}

function roundTo4Decimals(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const scaled = value * 10000;
  const rounded = Number.isFinite(scaled) ? Math.round(scaled) / 10000 : value;
  return rounded === 0 ? 0 : rounded;
}

function stageTotalTokens(stage: ObservabilityStage): number {
  const prompt = finiteNonNegative(stage.prompt_tokens) ?? 0;
  const completion = finiteNonNegative(stage.completion_tokens) ?? 0;
  return prompt + completion;
}

/**
 * Partition pipeline stages so meaningful latency, error, or token-bearing
 * stages stay immediately visible while sub-100ms zero-error / zero-token
 * overhead rows can be collapsed cleanly behind a toggle.
 */
export function partitionWaterfallStages(
  stages: readonly ObservabilityStage[] | null | undefined,
): PartitionedWaterfallStages {
  if (!Array.isArray(stages) || stages.length === 0) {
    return { primaryStages: [], fastStages: [] };
  }

  const indexed: IndexedObservabilityStage[] = [];
  for (let idx = 0; idx < stages.length; idx += 1) {
    const stage = stages[idx];
    if (!stage || typeof stage !== "object") continue;
    indexed.push({ stage, stageNumber: idx + 1 });
  }

  if (indexed.length === 0) {
    return { primaryStages: [], fastStages: [] };
  }

  const primaryStages: IndexedObservabilityStage[] = [];
  const fastStages: IndexedObservabilityStage[] = [];

  for (const item of indexed) {
    const avgDuration = finiteNonNegative(item.stage.avg_seconds) ?? 0;
    const errors = finiteNonNegative(item.stage.failures) ?? 0;
    const tokens = stageTotalTokens(item.stage);

    if (avgDuration >= SUB_100MS_STAGE_THRESHOLD_S || errors > 0 || tokens > 0) {
      primaryStages.push(item);
    } else {
      fastStages.push(item);
    }
  }

  // Fallback to showing everything if all stages are sub-100ms overhead.
  if (primaryStages.length === 0) {
    return { primaryStages: indexed, fastStages: [] };
  }

  return { primaryStages, fastStages };
}

/**
 * Derive a concise, plain-English bottleneck diagnosis from pipeline stage
 * telemetry. Returns `null` when no stages have positive recorded duration.
 */
export function diagnosePipelineBottleneck(
  summary: ObservabilitySummary | null | undefined,
): PipelineBottleneckDiagnosis | null {
  if (!summary || !Array.isArray(summary.stages) || summary.stages.length === 0) {
    return null;
  }

  const validStages = summary.stages.filter(
    (stage): stage is ObservabilityStage => stage != null && typeof stage === "object",
  );
  const timedStages = validStages.filter(
    (stage) =>
      typeof stage.avg_seconds === "number" &&
      Number.isFinite(stage.avg_seconds) &&
      stage.avg_seconds > 0,
  );
  if (timedStages.length === 0) {
    return null;
  }

  let totalStageSeconds = 0;
  let topStage = timedStages[0];
  let topStageDurationS = timedStages[0].avg_seconds as number;

  for (const stage of timedStages) {
    const dur = stage.avg_seconds as number;
    totalStageSeconds += dur;
    if (
      dur > topStageDurationS ||
      (dur === topStageDurationS && stageTotalTokens(stage) > stageTotalTokens(topStage))
    ) {
      topStage = stage;
      topStageDurationS = dur;
    }
  }

  if (!Number.isFinite(totalStageSeconds) || totalStageSeconds <= 0 || topStageDurationS <= 0) {
    return null;
  }

  const sharePct = Math.min(100, Math.max(0, Math.round((topStageDurationS / totalStageSeconds) * 100)));
  const topStageNode = typeof topStage.node_name === "string" ? topStage.node_name : "";
  const topStageLabel = formatStageLabel(topStageNode);

  // Determine slot-wait share if slot-wait telemetry is present.
  const anySlotWaitField = validStages.some(
    (stage) => finiteNonNegative(stage.avg_slot_wait_ms) !== null,
  );
  const topSlotWaitMs = finiteNonNegative(topStage.avg_slot_wait_ms);
  const totalSlotWaitMs = validStages.reduce(
    (sum, stage) => sum + (finiteNonNegative(stage.avg_slot_wait_ms) ?? 0),
    0,
  );

  let slotWaitSharePct: number | null = null;
  if (anySlotWaitField) {
    if (topSlotWaitMs !== null && topSlotWaitMs > 0) {
      slotWaitSharePct = Math.min(
        100,
        Math.max(0, Math.round(((topSlotWaitMs / 1000) / topStageDurationS) * 100)),
      );
    } else if (totalSlotWaitMs > 0) {
      slotWaitSharePct = Math.min(
        100,
        Math.max(0, Math.round(((totalSlotWaitMs / 1000) / totalStageSeconds) * 100)),
      );
    } else {
      slotWaitSharePct = 0;
    }
  }

  const headline = `Top bottleneck: ${topStageLabel} (${sharePct}% of stage time · ${formatStageDuration(topStageDurationS)} avg)`;

  const topStageTokens = stageTotalTokens(topStage);
  const topStageFailures = finiteNonNegative(topStage.failures) ?? 0;
  const isLlmStage = topStageTokens > 0 || LLM_STAGE_NAME_RE.test(topStageNode);
  const refetchRate =
    typeof summary.refetch_rate === "number" && Number.isFinite(summary.refetch_rate)
      ? Math.min(1, Math.max(0, summary.refetch_rate))
      : null;
  const highRefetch = refetchRate !== null && refetchRate > 0.15;

  let actionNote: string;
  if (slotWaitSharePct !== null && slotWaitSharePct >= 30) {
    actionNote =
      topStageFailures > 0
        ? `${slotWaitSharePct}% of this stage is spent in LLM concurrency slot-wait queue contention alongside ${topStageFailures} recorded ${topStageFailures === 1 ? "failure" : "failures"}. Raise concurrency limits or switch to a faster provider tier in Settings, and inspect token spend before scaling parallel batches.`
        : `${slotWaitSharePct}% of this stage is spent waiting in the LLM concurrency slot-wait queue rather than active compute. Tune model concurrency or pick a higher-throughput provider tier in Settings to clear the queue.`;
  } else if (topStageFailures > 0) {
    actionNote = `Model latency and ${topStageFailures} recorded ${topStageFailures === 1 ? "retry/failure" : "retries/failures"} in ${topStageLabel} are stretching pipeline runtime. Review model selection in Settings or inspect retry token volume in Spend.`;
  } else if (highRefetch && isLlmStage) {
    actionNote = `Elevated evidence refetch rate (${Math.round(refetchRate * 100)}%) is amplifying ${topStageLabel} latency and retries. Consider a faster model in Settings or inspect retry token volume in Spend.`;
  } else if (isLlmStage) {
    actionNote = `Active LLM model latency in ${topStageLabel} accounts for most pipeline runtime with minimal queue wait. Try a lower-latency model in Settings or inspect prompt/completion token volume in Spend.`;
  } else {
    actionNote = `${topStageLabel} is a data or retrieval stage driving most pipeline runtime rather than LLM tokens. Check upstream feed responsiveness, or review batch concurrency in Settings.`;
  }

  return {
    topStageNode,
    topStageLabel,
    topStageDurationS,
    sharePct,
    slotWaitSharePct,
    headline,
    actionNote,
  };
}

export type PipelineSlaTargetSeconds = 30 | 60 | 120;

export type PipelineSlaStatus = "on_budget" | "near_limit" | "over_sla";

export interface PipelineSlaPreset {
  seconds: PipelineSlaTargetSeconds;
  label: string;
  note: string;
}

export const PIPELINE_SLA_PRESETS: readonly PipelineSlaPreset[] = [
  { seconds: 30, label: "30s Fast", note: "Cloud / high-throughput" },
  { seconds: 60, label: "60s Standard", note: "Balanced 4-analyst board" },
  { seconds: 120, label: "120s Deep Local", note: "Zero-key local Ollama" },
] as const;

export interface PipelineSlaForecast {
  targetSeconds: number;
  totalAvgSeconds: number;
  budgetUtilizationPct: number;
  headroomSeconds: number;
  status: PipelineSlaStatus;
  boardsPerHourSequential: number;
  boardsPerHourConcurrent2x: number;
  slowestStageNode: string | null;
  slowestStageLabel: string | null;
  slowestStageSeconds: number;
  slowestStagePctOfBudget: number;
}

/**
 * Evaluate average multi-agent pipeline stage durations against a target SLA
 * budget, returning utilization, headroom/overage, sequential & 2x concurrent
 * hourly board throughput capacity, and the top budget-consuming stage.
 */
export function computePipelineSlaForecast(
  stages: readonly ObservabilityStage[] | null | undefined,
  targetSeconds: number,
): PipelineSlaForecast {
  const safeTarget =
    typeof targetSeconds === "number" && Number.isFinite(targetSeconds) && targetSeconds > 0
      ? targetSeconds
      : 0;
  const list = Array.isArray(stages) ? stages : [];

  let rawTotal = 0;
  let slowestStage: ObservabilityStage | null = null;
  let slowestSeconds = 0;

  for (const stage of list) {
    if (!stage || typeof stage !== "object") continue;
    const avg = finiteNonNegative(stage.avg_seconds) ?? 0;
    rawTotal += avg;
    if (
      avg > 0 &&
      (slowestStage === null ||
        avg > slowestSeconds ||
        (avg === slowestSeconds && stageTotalTokens(stage) > stageTotalTokens(slowestStage)))
    ) {
      slowestStage = stage;
      slowestSeconds = avg;
    }
  }

  const totalAvgSeconds = roundTo4Decimals(rawTotal);
  const rawUtil =
    safeTarget > 0
      ? Number.isFinite(totalAvgSeconds * 100)
        ? (totalAvgSeconds * 100) / safeTarget
        : (totalAvgSeconds / safeTarget) * 100
      : 0;
  const budgetUtilizationPct = Number.isFinite(rawUtil) ? rawUtil : 0;
  const headroomSeconds = roundTo4Decimals(safeTarget - totalAvgSeconds);

  let status: PipelineSlaStatus = "on_budget";
  if (budgetUtilizationPct > 100) {
    status = "over_sla";
  } else if (budgetUtilizationPct > 85) {
    status = "near_limit";
  }

  const seqRate = totalAvgSeconds > 0 ? Math.floor(3600 / totalAvgSeconds) : 0;
  const conc2xRate = totalAvgSeconds > 0 ? Math.floor((3600 * 2) / totalAvgSeconds) : 0;
  const boardsPerHourSequential = Number.isFinite(seqRate) ? seqRate : 0;
  const boardsPerHourConcurrent2x = Number.isFinite(conc2xRate) ? conc2xRate : 0;

  const slowestStageNode = slowestStage
    ? typeof slowestStage.node_name === "string"
      ? slowestStage.node_name
      : ""
    : null;
  const slowestStageLabel = slowestStage ? formatStageLabel(slowestStage.node_name) : null;
  const rawSlowestPct =
    slowestStage && safeTarget > 0
      ? Number.isFinite(slowestSeconds * 100)
        ? Math.round((slowestSeconds * 100) / safeTarget)
        : Math.round((slowestSeconds / safeTarget) * 100)
      : 0;
  const slowestStagePctOfBudget = Number.isFinite(rawSlowestPct) ? rawSlowestPct : 0;

  return {
    targetSeconds: safeTarget,
    totalAvgSeconds,
    budgetUtilizationPct,
    headroomSeconds,
    status,
    boardsPerHourSequential,
    boardsPerHourConcurrent2x,
    slowestStageNode,
    slowestStageLabel,
    slowestStageSeconds: slowestSeconds,
    slowestStagePctOfBudget,
  };
}
