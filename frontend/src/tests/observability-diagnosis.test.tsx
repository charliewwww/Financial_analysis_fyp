import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ObservabilitySummary } from "@/lib/api";
import {
  diagnosePipelineBottleneck,
  partitionWaterfallStages,
} from "@/lib/observability-diagnosis";
import ObservabilityPage from "@/app/observability/page";

const mockFetchObservability = vi.fn();
const mockDownloadObservabilityCsv = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/observability",
}));

vi.mock("@/lib/api", () => ({
  fetchObservability: (...args: unknown[]) => mockFetchObservability(...args),
  downloadObservabilityCsv: (...args: unknown[]) => mockDownloadObservabilityCsv(...args),
}));

function renderWithQueryClient(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

function makeSummary(
  stages: ObservabilitySummary["stages"],
  overrides: Partial<ObservabilitySummary> = {},
): ObservabilitySummary {
  return {
    stages,
    runs: 18,
    refetch_count: 1,
    refetch_rate: 0.06,
    articles_per_card: 6.2,
    avg_retrieval_hits: 9.4,
    avg_same_ticker_share: 0.91,
    accuracy: [],
    empty: stages.length === 0,
    ...overrides,
  };
}

const REALISTIC_SUMMARY: ObservabilitySummary = makeSummary([
  {
    node_name: "validate_reasoning",
    n: 18,
    avg_seconds: 43.1,
    avg_slot_wait_ms: 18500,
    prompt_tokens: 42000,
    completion_tokens: 8400,
    failures: 0,
  },
  {
    node_name: "synthesize_thesis",
    n: 18,
    avg_seconds: 24.4,
    avg_slot_wait_ms: 3200,
    prompt_tokens: 31000,
    completion_tokens: 6100,
    failures: 0,
  },
  {
    node_name: "fetch_news",
    n: 18,
    avg_seconds: 10.9,
    avg_slot_wait_ms: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    failures: 0,
  },
  {
    node_name: "fetch_filings_err",
    n: 18,
    avg_seconds: 0.0,
    avg_slot_wait_ms: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    failures: 2,
  },
  {
    node_name: "rag_query",
    n: 18,
    avg_seconds: 0.03,
    avg_slot_wait_ms: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    failures: 0,
  },
  {
    node_name: "ingest_vectordb",
    n: 18,
    avg_seconds: 0.02,
    avg_slot_wait_ms: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    failures: 0,
  },
  {
    node_name: "fetch_prices",
    n: 18,
    avg_seconds: 0.0,
    avg_slot_wait_ms: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    failures: 0,
  },
]);

beforeEach(() => {
  mockFetchObservability.mockResolvedValue(REALISTIC_SUMMARY);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// ── 1. Pure Helpers: diagnosePipelineBottleneck & partitionWaterfallStages ────

describe("diagnosePipelineBottleneck", () => {
  it("returns null when there are no timed stages", () => {
    expect(diagnosePipelineBottleneck(makeSummary([]))).toBeNull();
    expect(
      diagnosePipelineBottleneck(
        makeSummary([
          {
            node_name: "fetch_prices",
            n: 5,
            avg_seconds: 0,
            avg_slot_wait_ms: 0,
            prompt_tokens: 0,
            completion_tokens: 0,
            failures: 0,
          },
          {
            node_name: "rag_query",
            n: 5,
            avg_seconds: null,
            avg_slot_wait_ms: null,
            prompt_tokens: null,
            completion_tokens: null,
            failures: null,
          },
        ]),
      ),
    ).toBeNull();
  });

  it("computes dominant stage share and slot-wait queue contention guidance when slotWaitSharePct >= 30", () => {
    const diagnosis = diagnosePipelineBottleneck(REALISTIC_SUMMARY);
    expect(diagnosis).not.toBeNull();
    expect(diagnosis?.topStageLabel).toBe("validate reasoning");
    expect(diagnosis?.topStageDurationS).toBe(43.1);
    // 43.1 / (43.1 + 24.4 + 10.9 + 0.03 + 0.02) = 43.1 / 78.45 = 54.94% -> 55%
    expect(diagnosis?.sharePct).toBe(55);
    // 18.5 / 43.1 = 42.92% -> 43%
    expect(diagnosis?.slotWaitSharePct).toBe(43);
    expect(diagnosis?.headline).toBe(
      "Top bottleneck: validate reasoning (55% of stage time · 43.1s avg)",
    );
    expect(diagnosis?.actionNote).toMatch(/43%/);
    expect(diagnosis?.actionNote).toMatch(/slot-wait|concurrency|queue/i);
  });

  it("returns null slotWaitSharePct when slot-wait telemetry is absent and provides calm model latency guidance", () => {
    const summary = makeSummary([
      {
        node_name: "synthesize_report",
        n: 10,
        avg_seconds: 30.0,
        avg_slot_wait_ms: null,
        prompt_tokens: 28000,
        completion_tokens: 5000,
        failures: 0,
      },
      {
        node_name: "fetch_prices",
        n: 10,
        avg_seconds: 10.0,
        avg_slot_wait_ms: null,
        prompt_tokens: 0,
        completion_tokens: 0,
        failures: 0,
      },
    ]);

    const diagnosis = diagnosePipelineBottleneck(summary);
    expect(diagnosis).not.toBeNull();
    expect(diagnosis?.topStageLabel).toBe("synthesize report");
    expect(diagnosis?.sharePct).toBe(75);
    expect(diagnosis?.slotWaitSharePct).toBeNull();
    expect(diagnosis?.headline).toBe(
      "Top bottleneck: synthesize report (75% of stage time · 30.0s avg)",
    );
    expect(diagnosis?.actionNote).toMatch(/model latency/i);
    expect(diagnosis?.actionNote).toMatch(/Settings/i);
    expect(diagnosis?.actionNote).toMatch(/Spend/i);
  });

  it("partitions sub-100ms zero-error zero-token stages while preserving 0.0s stages with errors or tokens", () => {
    const { primaryStages, fastStages } = partitionWaterfallStages(REALISTIC_SUMMARY.stages);
    expect(primaryStages.map((s) => s.stage.node_name)).toEqual([
      "validate_reasoning",
      "synthesize_thesis",
      "fetch_news",
      "fetch_filings_err",
    ]);
    expect(fastStages.map((s) => s.stage.node_name)).toEqual([
      "rag_query",
      "ingest_vectordb",
      "fetch_prices",
    ]);

    // Fallback when every stage is sub-100ms
    const allFast = partitionWaterfallStages([
      {
        node_name: "rag_query",
        n: 4,
        avg_seconds: 0.02,
        avg_slot_wait_ms: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
        failures: 0,
      },
    ]);
    expect(allFast.primaryStages).toHaveLength(1);
    expect(allFast.fastStages).toHaveLength(0);
  });
});

// ── 2. ObservabilityPage Banner & Sub-100ms Waterfall Collapsing ──────────────

describe("ObservabilityPage bottleneck diagnosis banner & sub-100ms collapse", () => {
  it("renders observability-bottleneck-banner with /settings and /spend links", async () => {
    renderWithQueryClient(<ObservabilityPage />);

    const banner = await screen.findByTestId("observability-bottleneck-banner");
    expect(banner).toHaveTextContent(
      "Top bottleneck: validate reasoning (55% of stage time · 43.1s avg)",
    );
    expect(banner).toHaveTextContent(/43% slot wait/i);
    expect(banner).toHaveTextContent(/slot-wait|concurrency/i);

    const settingsLink = within(banner).getByRole("link", {
      name: /tune models & concurrency/i,
    });
    expect(settingsLink).toHaveAttribute("href", "/settings");

    const spendLink = within(banner).getByRole("link", {
      name: /inspect spend/i,
    });
    expect(spendLink).toHaveAttribute("href", "/spend");
  });

  it("collapses sub-100ms 0.0s · 0 errors stages by default, keeps 0.0s stages with errors visible, and expands/collapses cleanly", async () => {
    renderWithQueryClient(<ObservabilityPage />);

    const primaryList = await screen.findByTestId("obs-primary-stages-list");

    // Primary stages stay visible, including 0.0s stage with errors > 0
    expect(within(primaryList).getByTestId("obs-stage-row-validate_reasoning")).toBeInTheDocument();
    expect(within(primaryList).getByTestId("obs-stage-row-synthesize_thesis")).toBeInTheDocument();
    expect(within(primaryList).getByTestId("obs-stage-row-fetch_news")).toBeInTheDocument();
    const errorStageRow = within(primaryList).getByTestId("obs-stage-row-fetch_filings_err");
    expect(errorStageRow).toBeInTheDocument();
    expect(errorStageRow).toHaveTextContent("2 failures");

    // Sub-100ms zero-error stages are collapsed by default
    expect(screen.queryByTestId("obs-stage-row-rag_query")).not.toBeInTheDocument();
    expect(screen.queryByTestId("obs-stage-row-ingest_vectordb")).not.toBeInTheDocument();
    expect(screen.queryByTestId("obs-stage-row-fetch_prices")).not.toBeInTheDocument();

    const toggleBtn = screen.getByTestId("obs-toggle-fast-stages");
    expect(toggleBtn.className).toContain("al-chip-btn");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn).toHaveTextContent("Show 3 sub-100ms stages (0.0s · 0 errors)");

    // Expand sub-100ms stages
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
    expect(toggleBtn).toHaveTextContent("Hide 3 sub-100ms stages");

    const fastList = screen.getByTestId("obs-fast-stages-list");
    expect(within(fastList).getByTestId("obs-stage-row-rag_query")).toBeInTheDocument();
    expect(within(fastList).getByTestId("obs-stage-row-ingest_vectordb")).toBeInTheDocument();
    expect(within(fastList).getByTestId("obs-stage-row-fetch_prices")).toBeInTheDocument();

    // Collapse back
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    expect(toggleBtn).toHaveTextContent("Show 3 sub-100ms stages (0.0s · 0 errors)");
    expect(screen.queryByTestId("obs-fast-stages-list")).not.toBeInTheDocument();
  });

  it("omits the bottleneck banner when no stages have recorded duration", async () => {
    mockFetchObservability.mockResolvedValue(makeSummary([]));
    renderWithQueryClient(<ObservabilityPage />);

    await screen.findByText("No stages recorded.");
    expect(screen.queryByTestId("observability-bottleneck-banner")).not.toBeInTheDocument();
    expect(screen.queryByTestId("obs-toggle-fast-stages")).not.toBeInTheDocument();
  });
});
