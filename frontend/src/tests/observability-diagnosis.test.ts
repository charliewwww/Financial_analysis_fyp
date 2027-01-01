import { describe, expect, it } from "vitest";

import type { ObservabilitySummary } from "@/lib/api";
import {
  PIPELINE_SLA_PRESETS,
  SUB_100MS_STAGE_THRESHOLD_S,
  computePipelineSlaForecast,
  diagnosePipelineBottleneck,
  formatStageDuration,
  formatStageLabel,
  partitionWaterfallStages,
  type ObservabilityStage,
} from "@/lib/observability-diagnosis";

function makeStage(
  overrides: Partial<ObservabilityStage> & { node_name: string },
): ObservabilityStage {
  return {
    n: 10,
    avg_seconds: 0,
    avg_slot_wait_ms: null,
    prompt_tokens: 0,
    completion_tokens: 0,
    failures: 0,
    ...overrides,
  };
}

function makeSummary(
  stages: ObservabilityStage[],
  overrides: Partial<ObservabilitySummary> = {},
): ObservabilitySummary {
  return {
    stages,
    runs: 12,
    refetch_count: 0,
    refetch_rate: 0.05,
    articles_per_card: 5.5,
    avg_retrieval_hits: 8.2,
    avg_same_ticker_share: 0.9,
    accuracy: [],
    empty: stages.length === 0,
    ...overrides,
  };
}

// ── 1. formatStageLabel ───────────────────────────────────────────────────────

describe("formatStageLabel", () => {
  it("replaces underscores and hyphens with single spaces", () => {
    expect(formatStageLabel("validate_reasoning")).toBe("validate reasoning");
    expect(formatStageLabel("fetch-sec-filings")).toBe("fetch sec filings");
    expect(formatStageLabel("synthesize_final-verdict")).toBe("synthesize final verdict");
  });

  it("collapses multiple consecutive separators into a single space", () => {
    expect(formatStageLabel("fetch__sec---filings")).toBe("fetch sec filings");
    expect(formatStageLabel("rag_-_query___stage")).toBe("rag query stage");
  });

  it("trims outer whitespace and separators and collapses internal whitespace runs", () => {
    expect(formatStageLabel("  validate_reasoning  ")).toBe("validate reasoning");
    expect(formatStageLabel("__fetch--news--")).toBe("fetch news");
    expect(formatStageLabel("  fetch_  _news   prices  ")).toBe("fetch news prices");
  });

  it("returns empty string for blank, separator-only, or malformed non-string inputs", () => {
    expect(formatStageLabel("")).toBe("");
    expect(formatStageLabel("   ")).toBe("");
    expect(formatStageLabel("___---")).toBe("");
    expect(formatStageLabel(null as unknown as string)).toBe("");
    expect(formatStageLabel(undefined as unknown as string)).toBe("");
  });
});

// ── 2. formatStageDuration ────────────────────────────────────────────────────

describe("formatStageDuration", () => {
  it("returns 0.0s for zero, negative, NaN, and non-finite durations", () => {
    expect(formatStageDuration(0)).toBe("0.0s");
    expect(formatStageDuration(-0)).toBe("0.0s");
    expect(formatStageDuration(-4.2)).toBe("0.0s");
    expect(formatStageDuration(Number.NaN)).toBe("0.0s");
    expect(formatStageDuration(Number.POSITIVE_INFINITY)).toBe("0.0s");
    expect(formatStageDuration(Number.NEGATIVE_INFINITY)).toBe("0.0s");
  });

  it("formats sub-minute positive durations to one decimal place", () => {
    expect(formatStageDuration(0.04)).toBe("0.0s");
    expect(formatStageDuration(0.4)).toBe("0.4s");
    expect(formatStageDuration(12.3)).toBe("12.3s");
    expect(formatStageDuration(59.94)).toBe("59.9s");
  });

  it("formats exact 60s and multi-minute durations cleanly", () => {
    expect(formatStageDuration(60)).toBe("1m 0.0s");
    expect(formatStageDuration(78.45)).toBe("1m 18.5s");
    expect(formatStageDuration(125.4)).toBe("2m 5.4s");
    expect(formatStageDuration(3661.2)).toBe("61m 1.2s");
  });

  it("carries minute boundaries cleanly instead of emitting 60.0s or 1m 60.0s", () => {
    expect(formatStageDuration(59.95)).toBe("1m 0.0s");
    expect(formatStageDuration(59.99)).toBe("1m 0.0s");
    expect(formatStageDuration(119.96)).toBe("2m 0.0s");
    expect(formatStageDuration(179.99)).toBe("3m 0.0s");
  });
});

// ── 3. partitionWaterfallStages ───────────────────────────────────────────────

describe("partitionWaterfallStages", () => {
  it("splits primary (>= 0.1s) vs sub-100ms fast stages while preserving 1-based stageNumber", () => {
    expect(SUB_100MS_STAGE_THRESHOLD_S).toBe(0.1);

    const stages: ObservabilityStage[] = [
      makeStage({ node_name: "fetch_prices", avg_seconds: 0.02 }),
      makeStage({ node_name: "fetch_news", avg_seconds: 0.1 }), // exact 100ms threshold -> primary
      makeStage({ node_name: "rag_query", avg_seconds: 0.099 }),
      makeStage({ node_name: "synthesize_thesis", avg_seconds: 18.4, prompt_tokens: 12000 }),
      makeStage({ node_name: "persist_card", avg_seconds: 0 }),
    ];

    const { primaryStages, fastStages } = partitionWaterfallStages(stages);

    expect(primaryStages.map((item) => [item.stageNumber, item.stage.node_name])).toEqual([
      [2, "fetch_news"],
      [4, "synthesize_thesis"],
    ]);
    expect(fastStages.map((item) => [item.stageNumber, item.stage.node_name])).toEqual([
      [1, "fetch_prices"],
      [3, "rag_query"],
      [5, "persist_card"],
    ]);
  });

  it("keeps sub-100ms stages in primaryStages when failures > 0", () => {
    const stages: ObservabilityStage[] = [
      makeStage({ node_name: "validate_reasoning", avg_seconds: 14.0 }),
      makeStage({ node_name: "fetch_filings", avg_seconds: 0.0, failures: 1 }),
      makeStage({ node_name: "cache_lookup", avg_seconds: 0.01, failures: 0 }),
    ];

    const { primaryStages, fastStages } = partitionWaterfallStages(stages);

    expect(primaryStages.map((item) => [item.stageNumber, item.stage.node_name])).toEqual([
      [1, "validate_reasoning"],
      [2, "fetch_filings"],
    ]);
    expect(fastStages.map((item) => [item.stageNumber, item.stage.node_name])).toEqual([
      [3, "cache_lookup"],
    ]);
  });

  it("keeps sub-100ms stages in primaryStages when prompt_tokens or completion_tokens > 0", () => {
    const stages: ObservabilityStage[] = [
      makeStage({ node_name: "fetch_news", avg_seconds: 2.5 }),
      makeStage({ node_name: "prompt_only_fast", avg_seconds: 0.03, prompt_tokens: 250 }),
      makeStage({ node_name: "completion_only_fast", avg_seconds: 0.0, completion_tokens: 40 }),
      makeStage({ node_name: "pure_overhead", avg_seconds: 0.02 }),
    ];

    const { primaryStages, fastStages } = partitionWaterfallStages(stages);

    expect(primaryStages.map((item) => item.stage.node_name)).toEqual([
      "fetch_news",
      "prompt_only_fast",
      "completion_only_fast",
    ]);
    expect(fastStages.map((item) => item.stage.node_name)).toEqual(["pure_overhead"]);
  });

  it("falls back to showing every stage in primaryStages when all stages are sub-100ms zero-token zero-error", () => {
    const stages: ObservabilityStage[] = [
      makeStage({ node_name: "fetch_prices", avg_seconds: 0.02 }),
      makeStage({ node_name: "rag_query", avg_seconds: 0.05 }),
      makeStage({ node_name: "save_run", avg_seconds: 0.0 }),
    ];

    const { primaryStages, fastStages } = partitionWaterfallStages(stages);

    expect(primaryStages.map((item) => [item.stageNumber, item.stage.node_name])).toEqual([
      [1, "fetch_prices"],
      [2, "rag_query"],
      [3, "save_run"],
    ]);
    expect(fastStages).toEqual([]);
  });

  it("handles null, undefined, empty arrays, and malformed non-finite stage fields safely", () => {
    expect(partitionWaterfallStages(null)).toEqual({ primaryStages: [], fastStages: [] });
    expect(partitionWaterfallStages(undefined)).toEqual({ primaryStages: [], fastStages: [] });
    expect(partitionWaterfallStages([])).toEqual({ primaryStages: [], fastStages: [] });

    const dirtyStages: ObservabilityStage[] = [
      makeStage({
        node_name: "dirty_fast",
        avg_seconds: Number.NaN,
        prompt_tokens: -100,
        completion_tokens: Number.POSITIVE_INFINITY,
        failures: -2,
      }),
      makeStage({ node_name: "real_slow", avg_seconds: 3.4 }),
    ];

    const { primaryStages, fastStages } = partitionWaterfallStages(dirtyStages);
    expect(primaryStages.map((item) => [item.stageNumber, item.stage.node_name])).toEqual([
      [2, "real_slow"],
    ]);
    expect(fastStages.map((item) => [item.stageNumber, item.stage.node_name])).toEqual([
      [1, "dirty_fast"],
    ]);
  });
});

// ── 4. diagnosePipelineBottleneck ─────────────────────────────────────────────

describe("diagnosePipelineBottleneck", () => {
  it("returns null for null, undefined, empty stages, or stages with only non-positive/non-finite durations", () => {
    expect(diagnosePipelineBottleneck(null)).toBeNull();
    expect(diagnosePipelineBottleneck(undefined)).toBeNull();
    expect(diagnosePipelineBottleneck(makeSummary([]))).toBeNull();
    expect(
      diagnosePipelineBottleneck(
        makeSummary([
          makeStage({ node_name: "zero_stage", avg_seconds: 0 }),
          makeStage({ node_name: "null_stage", avg_seconds: null }),
          makeStage({ node_name: "neg_stage", avg_seconds: -12.5 }),
          makeStage({ node_name: "nan_stage", avg_seconds: Number.NaN }),
          makeStage({ node_name: "inf_stage", avg_seconds: Number.POSITIVE_INFINITY }),
        ]),
      ),
    ).toBeNull();
  });

  it("identifies a dominant LLM stage with minimal queue wait and produces LLM-bound actionNote", () => {
    const summary = makeSummary([
      makeStage({
        node_name: "synthesize_thesis",
        avg_seconds: 32.0,
        avg_slot_wait_ms: 1500, // 1.5 / 32 = 4.68% -> 5% (<30%)
        prompt_tokens: 24000,
        completion_tokens: 4500,
      }),
      makeStage({ node_name: "fetch_news", avg_seconds: 8.0, avg_slot_wait_ms: 0 }),
    ]);

    const result = diagnosePipelineBottleneck(summary);
    expect(result).not.toBeNull();
    expect(result?.topStageNode).toBe("synthesize_thesis");
    expect(result?.topStageLabel).toBe("synthesize thesis");
    expect(result?.topStageDurationS).toBe(32.0);
    expect(result?.sharePct).toBe(80);
    expect(result?.slotWaitSharePct).toBe(5);
    expect(result?.headline).toBe(
      "Top bottleneck: synthesize thesis (80% of stage time · 32.0s avg)",
    );
    expect(result?.actionNote).toContain("Active LLM model latency in synthesize thesis");
    expect(result?.actionNote).toMatch(/Settings/);
    expect(result?.actionNote).toMatch(/Spend/);
  });

  it("identifies a dominant non-LLM data/retrieval stage and produces data I/O actionNote", () => {
    const summary = makeSummary(
      [
        makeStage({
          node_name: "fetch_sec_filings",
          avg_seconds: 18.0,
          avg_slot_wait_ms: null,
          prompt_tokens: 0,
          completion_tokens: 0,
        }),
        makeStage({
          node_name: "synthesize_thesis",
          avg_seconds: 6.0,
          avg_slot_wait_ms: null,
          prompt_tokens: 18000,
          completion_tokens: 3000,
        }),
      ],
      { refetch_rate: 0.4 }, // high refetch should NOT trigger LLM branch on a non-LLM stage
    );

    const result = diagnosePipelineBottleneck(summary);
    expect(result).not.toBeNull();
    expect(result?.topStageNode).toBe("fetch_sec_filings");
    expect(result?.topStageLabel).toBe("fetch sec filings");
    expect(result?.sharePct).toBe(75);
    expect(result?.slotWaitSharePct).toBeNull();
    expect(result?.actionNote).toContain(
      "fetch sec filings is a data or retrieval stage driving most pipeline runtime",
    );
    expect(result?.actionNote).toMatch(/upstream feed responsiveness/i);
  });

  it("treats a zero-token stage matching LLM node naming regex as an LLM stage", () => {
    const summary = makeSummary([
      makeStage({
        node_name: "debate_bull_bear",
        avg_seconds: 22.0,
        prompt_tokens: 0,
        completion_tokens: 0,
      }),
      makeStage({ node_name: "fetch_prices", avg_seconds: 2.0 }),
    ]);

    const result = diagnosePipelineBottleneck(summary);
    expect(result?.actionNote).toContain("Active LLM model latency in debate bull bear");
  });

  it("breaks exact avg_seconds ties by higher total token volume and keeps earlier stage on full tie", () => {
    const tokenTieSummary = makeSummary([
      makeStage({
        node_name: "fetch_news",
        avg_seconds: 15.0,
        prompt_tokens: 0,
        completion_tokens: 0,
      }),
      makeStage({
        node_name: "draft_brief",
        avg_seconds: 15.0,
        prompt_tokens: 8000,
        completion_tokens: 2000, // 10,000
      }),
      makeStage({
        node_name: "validate_reasoning",
        avg_seconds: 15.0,
        prompt_tokens: 9000,
        completion_tokens: 3000, // 12,000 -> wins tie!
      }),
    ]);

    const winner = diagnosePipelineBottleneck(tokenTieSummary);
    expect(winner?.topStageNode).toBe("validate_reasoning");
    expect(winner?.sharePct).toBe(33);

    // Equal duration and equal token volume -> keeps first stage deterministically
    const fullTieSummary = makeSummary([
      makeStage({
        node_name: "first_analyst",
        avg_seconds: 10.0,
        prompt_tokens: 5000,
        completion_tokens: 1000,
      }),
      makeStage({
        node_name: "second_analyst",
        avg_seconds: 10.0,
        prompt_tokens: 4000,
        completion_tokens: 2000,
      }),
    ]);

    const fullTieWinner = diagnosePipelineBottleneck(fullTieSummary);
    expect(fullTieWinner?.topStageNode).toBe("first_analyst");
    expect(fullTieWinner?.sharePct).toBe(50);
  });

  it("clamps sharePct to [0, 100] and ignores invalid durations in total stage time", () => {
    const single = diagnosePipelineBottleneck(
      makeSummary([
        makeStage({ node_name: "validate_reasoning", avg_seconds: 12.5, prompt_tokens: 4000 }),
        makeStage({ node_name: "corrupted_neg", avg_seconds: -50 }),
        makeStage({ node_name: "corrupted_nan", avg_seconds: Number.NaN }),
      ]),
    );

    expect(single?.sharePct).toBe(100);
    expect(single?.topStageDurationS).toBe(12.5);
  });

  it("computes slotWaitSharePct from top stage when present and clamps extreme slot wait to 100%", () => {
    const summary = makeSummary([
      makeStage({
        node_name: "validate_reasoning",
        avg_seconds: 10.0,
        avg_slot_wait_ms: 15000, // 15s wait on 10s stage -> 150% -> clamped to 100%
        prompt_tokens: 15000,
      }),
      makeStage({ node_name: "fetch_news", avg_seconds: 10.0, avg_slot_wait_ms: 0 }),
    ]);

    const result = diagnosePipelineBottleneck(summary);
    expect(result?.slotWaitSharePct).toBe(100);
    expect(result?.actionNote).toMatch(/^100% of this stage is spent waiting/);
  });

  it("falls back to totalSlotWaitMs / totalStageSeconds when only non-top stages report positive slot wait", () => {
    const summary = makeSummary([
      makeStage({
        node_name: "fetch_filings",
        avg_seconds: 30.0,
        avg_slot_wait_ms: 0,
      }),
      makeStage({
        node_name: "validate_reasoning",
        avg_seconds: 10.0,
        avg_slot_wait_ms: 8000, // 8s / 40s total = 20%
        prompt_tokens: 10000,
      }),
    ]);

    const result = diagnosePipelineBottleneck(summary);
    expect(result?.topStageNode).toBe("fetch_filings");
    expect(result?.slotWaitSharePct).toBe(20);
  });

  it("returns slotWaitSharePct === 0 when slot wait is recorded as zero, and null when omitted or invalid", () => {
    const allZero = diagnosePipelineBottleneck(
      makeSummary([
        makeStage({ node_name: "synthesize_thesis", avg_seconds: 20.0, avg_slot_wait_ms: 0 }),
        makeStage({ node_name: "fetch_news", avg_seconds: 5.0, avg_slot_wait_ms: 0 }),
      ]),
    );
    expect(allZero?.slotWaitSharePct).toBe(0);

    const omittedOrInvalid = diagnosePipelineBottleneck(
      makeSummary([
        makeStage({ node_name: "synthesize_thesis", avg_seconds: 20.0, avg_slot_wait_ms: null }),
        makeStage({ node_name: "fetch_news", avg_seconds: 5.0, avg_slot_wait_ms: -200 }),
        makeStage({ node_name: "fetch_prices", avg_seconds: 1.0, avg_slot_wait_ms: Number.NaN }),
      ]),
    );
    expect(omittedOrInvalid?.slotWaitSharePct).toBeNull();
  });

  it("emits distinct high slot-wait actionNote for 0 failures, singular failure, and plural failures", () => {
    const noFailures = diagnosePipelineBottleneck(
      makeSummary([
        makeStage({
          node_name: "validate_reasoning",
          avg_seconds: 20.0,
          avg_slot_wait_ms: 6000, // exact 30% threshold
          prompt_tokens: 10000,
          failures: 0,
        }),
      ]),
    );
    expect(noFailures?.slotWaitSharePct).toBe(30);
    expect(noFailures?.actionNote).toContain(
      "30% of this stage is spent waiting in the LLM concurrency slot-wait queue rather than active compute",
    );

    const oneFailure = diagnosePipelineBottleneck(
      makeSummary([
        makeStage({
          node_name: "validate_reasoning",
          avg_seconds: 20.0,
          avg_slot_wait_ms: 9000, // 45%
          prompt_tokens: 10000,
          failures: 1,
        }),
      ]),
    );
    expect(oneFailure?.actionNote).toContain("45% of this stage is spent in LLM concurrency slot-wait queue contention");
    expect(oneFailure?.actionNote).toContain("1 recorded failure.");

    const multiFailures = diagnosePipelineBottleneck(
      makeSummary([
        makeStage({
          node_name: "validate_reasoning",
          avg_seconds: 20.0,
          avg_slot_wait_ms: 9000,
          prompt_tokens: 10000,
          failures: 3,
        }),
      ]),
    );
    expect(multiFailures?.actionNote).toContain("3 recorded failures.");
  });

  it("emits distinct retry/failure and high-refetch actionNotes with clamped refetch percentage", () => {
    const singularFailure = diagnosePipelineBottleneck(
      makeSummary([
        makeStage({
          node_name: "synthesize_thesis",
          avg_seconds: 25.0,
          avg_slot_wait_ms: 2000, // 8% (<30%)
          prompt_tokens: 12000,
          failures: 1,
        }),
      ]),
    );
    expect(singularFailure?.actionNote).toContain("1 recorded retry/failure in synthesize thesis");

    const pluralFailures = diagnosePipelineBottleneck(
      makeSummary([
        makeStage({
          node_name: "synthesize_thesis",
          avg_seconds: 25.0,
          avg_slot_wait_ms: 0,
          prompt_tokens: 12000,
          failures: 4,
        }),
      ]),
    );
    expect(pluralFailures?.actionNote).toContain("4 recorded retries/failures in synthesize thesis");

    // Refetch rate at exact 0.15 boundary does NOT trigger high-refetch branch (> 0.15 required)
    const boundaryRefetch = diagnosePipelineBottleneck(
      makeSummary(
        [
          makeStage({
            node_name: "synthesize_thesis",
            avg_seconds: 25.0,
            prompt_tokens: 12000,
          }),
        ],
        { refetch_rate: 0.15 },
      ),
    );
    expect(boundaryRefetch?.actionNote).toContain("Active LLM model latency in synthesize thesis");

    // Elevated refetch rate > 0.15 on LLM stage triggers high-refetch guidance
    const highRefetch = diagnosePipelineBottleneck(
      makeSummary(
        [
          makeStage({
            node_name: "synthesize_thesis",
            avg_seconds: 25.0,
            prompt_tokens: 12000,
          }),
        ],
        { refetch_rate: 0.28 },
      ),
    );
    expect(highRefetch?.actionNote).toContain(
      "Elevated evidence refetch rate (28%) is amplifying synthesize thesis latency and retries",
    );

    // Malformed refetch_rate > 1 clamps cleanly to 100%
    const clampedRefetch = diagnosePipelineBottleneck(
      makeSummary(
        [
          makeStage({
            node_name: "synthesize_thesis",
            avg_seconds: 25.0,
            prompt_tokens: 12000,
          }),
        ],
        { refetch_rate: 1.75 },
      ),
    );
    expect(clampedRefetch?.actionNote).toContain("Elevated evidence refetch rate (100%)");
  });
});

// ── 5. PIPELINE_SLA_PRESETS & computePipelineSlaForecast ──────────────────────

describe("PIPELINE_SLA_PRESETS and computePipelineSlaForecast", () => {
  it("exports canonical 30s, 60s, and 120s SLA presets in ascending order", () => {
    expect(PIPELINE_SLA_PRESETS).toEqual([
      { seconds: 30, label: "30s Fast", note: "Cloud / high-throughput" },
      { seconds: 60, label: "60s Standard", note: "Balanced 4-analyst board" },
      { seconds: 120, label: "120s Deep Local", note: "Zero-key local Ollama" },
    ]);
  });

  it("classifies on_budget (<=85%), near_limit (85%-100%], and over_sla (>100%) accurately without floating-point drift or -0", () => {
    // Floating-point tricky exact 85% boundary: 0.255 / 0.3 = 85% -> on_budget
    const fpBoundary = computePipelineSlaForecast(
      [makeStage({ node_name: "fast_stage", avg_seconds: 0.255 })],
      0.3,
    );
    expect(fpBoundary.budgetUtilizationPct).toBe(85);
    expect(fpBoundary.status).toBe("on_budget");

    // Exact 85% on 60s preset (sum of 3 float stages = 51.0)
    const exact85 = computePipelineSlaForecast(
      [
        makeStage({ node_name: "stage_a", avg_seconds: 17.1 }),
        makeStage({ node_name: "stage_b", avg_seconds: 17.1 }),
        makeStage({ node_name: "stage_c", avg_seconds: 16.8 }),
      ],
      60,
    );
    expect(exact85.totalAvgSeconds).toBe(51);
    expect(exact85.budgetUtilizationPct).toBe(85);
    expect(exact85.headroomSeconds).toBe(9);
    expect(exact85.status).toBe("on_budget");

    // Exact 100% boundary -> near_limit with +0 headroom (not -0)
    const exact100 = computePipelineSlaForecast(
      [makeStage({ node_name: "validate_reasoning", avg_seconds: 60.00001 })],
      60,
    );
    expect(exact100.totalAvgSeconds).toBe(60);
    expect(exact100.budgetUtilizationPct).toBe(100);
    expect(Object.is(exact100.headroomSeconds, 0)).toBe(true);
    expect(exact100.status).toBe("near_limit");

    // Over SLA (> 100%)
    const overSla = computePipelineSlaForecast(
      [makeStage({ node_name: "validate_reasoning", avg_seconds: 75.25 })],
      60,
    );
    expect(overSla.status).toBe("over_sla");
    expect(overSla.budgetUtilizationPct).toBeCloseTo(125.4167, 3);
    expect(overSla.headroomSeconds).toBe(-15.25);
  });

  it("computes sequential 1x & concurrent 2x hourly board throughput and slowestStagePctOfBudget across presets", () => {
    const stages: ObservabilityStage[] = [
      makeStage({ node_name: "validate_reasoning", avg_seconds: 40.0, prompt_tokens: 20000 }),
      makeStage({ node_name: "synthesize_thesis", avg_seconds: 20.0, prompt_tokens: 12000 }),
      makeStage({ node_name: "fetch_news", avg_seconds: 12.0 }),
    ]; // total = 72s -> 1x = 50 boards/hr, 2x = 100 boards/hr

    const at30 = computePipelineSlaForecast(stages, 30);
    expect(at30.boardsPerHourSequential).toBe(50);
    expect(at30.boardsPerHourConcurrent2x).toBe(100);
    expect(at30.status).toBe("over_sla");
    expect(at30.slowestStageNode).toBe("validate_reasoning");
    expect(at30.slowestStageLabel).toBe("validate reasoning");
    expect(at30.slowestStageSeconds).toBe(40);
    expect(at30.slowestStagePctOfBudget).toBe(133); // round(40 / 30 * 100)

    const at120 = computePipelineSlaForecast(stages, 120);
    expect(at120.status).toBe("on_budget");
    expect(at120.headroomSeconds).toBe(48);
    expect(at120.budgetUtilizationPct).toBe(60);
    expect(at120.slowestStagePctOfBudget).toBe(33); // round(40 / 120 * 100)
    expect(at120.boardsPerHourSequential).toBe(50);
    expect(at120.boardsPerHourConcurrent2x).toBe(100);
  });

  it("breaks slowest-stage duration ties by total token volume and ignores invalid durations", () => {
    const forecast = computePipelineSlaForecast(
      [
        makeStage({ node_name: "fetch_filings", avg_seconds: 18.0, prompt_tokens: 0 }),
        makeStage({
          node_name: "synthesize_thesis",
          avg_seconds: 18.0,
          prompt_tokens: 14000,
          completion_tokens: 3500,
        }),
        makeStage({ node_name: "invalid_neg", avg_seconds: -25 }),
        makeStage({ node_name: "invalid_nan", avg_seconds: Number.NaN }),
        makeStage({ node_name: "invalid_inf", avg_seconds: Number.POSITIVE_INFINITY }),
      ],
      60,
    );

    expect(forecast.totalAvgSeconds).toBe(36);
    expect(forecast.slowestStageNode).toBe("synthesize_thesis");
    expect(forecast.slowestStageLabel).toBe("synthesize thesis");
    expect(forecast.slowestStageSeconds).toBe(18);
    expect(forecast.slowestStagePctOfBudget).toBe(30);
    expect(forecast.boardsPerHourSequential).toBe(100);
    expect(forecast.boardsPerHourConcurrent2x).toBe(200);
  });

  it("handles null, undefined, empty stages, and zero/null stage durations safely", () => {
    const expectedEmpty = {
      targetSeconds: 60,
      totalAvgSeconds: 0,
      budgetUtilizationPct: 0,
      headroomSeconds: 60,
      status: "on_budget",
      boardsPerHourSequential: 0,
      boardsPerHourConcurrent2x: 0,
      slowestStageNode: null,
      slowestStageLabel: null,
      slowestStageSeconds: 0,
      slowestStagePctOfBudget: 0,
    };

    expect(computePipelineSlaForecast(null, 60)).toEqual(expectedEmpty);
    expect(computePipelineSlaForecast(undefined, 60)).toEqual(expectedEmpty);
    expect(computePipelineSlaForecast([], 60)).toEqual(expectedEmpty);
    expect(
      computePipelineSlaForecast(
        [
          makeStage({ node_name: "fetch_prices", avg_seconds: 0 }),
          makeStage({ node_name: "rag_query", avg_seconds: null }),
        ],
        60,
      ),
    ).toEqual(expectedEmpty);
  });

  it("handles zero, negative, NaN, and Infinity SLA targets defensively without NaN/Infinity outputs", () => {
    const stages = [makeStage({ node_name: "validate_reasoning", avg_seconds: 24.0 })];

    for (const badTarget of [0, -60, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const forecast = computePipelineSlaForecast(stages, badTarget);
      expect(forecast.targetSeconds).toBe(0);
      expect(forecast.totalAvgSeconds).toBe(24);
      expect(forecast.budgetUtilizationPct).toBe(0);
      expect(forecast.headroomSeconds).toBe(-24);
      expect(forecast.status).toBe("on_budget");
      expect(forecast.slowestStagePctOfBudget).toBe(0);
      expect(forecast.boardsPerHourSequential).toBe(150);
      expect(forecast.boardsPerHourConcurrent2x).toBe(300);
      expect(Number.isFinite(forecast.budgetUtilizationPct)).toBe(true);
      expect(Number.isFinite(forecast.headroomSeconds)).toBe(true);
    }
  });
});
