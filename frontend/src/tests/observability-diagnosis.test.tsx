import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ObservabilitySummary } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import {
  PIPELINE_SLA_PRESETS,
  computePipelineSlaForecast,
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

async function expandDeepTelemetry() {
  const toggle = await screen.findByTestId("obs-deep-telemetry-toggle");
  if (toggle.getAttribute("aria-expanded") !== "true") {
    fireEvent.click(toggle);
  }
  return toggle;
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

    await expandDeepTelemetry();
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

    await expandDeepTelemetry();
    await screen.findByText("No stages recorded.");
    expect(screen.queryByTestId("observability-bottleneck-banner")).not.toBeInTheDocument();
    expect(screen.queryByTestId("obs-toggle-fast-stages")).not.toBeInTheDocument();
  });
});

// ── 3. Institutional Copy Telemetry Brief, Print / PDF & Print Masthead ───────

describe("ObservabilityPage Copy Telemetry Brief, Print / PDF & print masthead", () => {
  it("exports default only, copies structured Markdown SLA brief + stage waterfall with 2s emerald confirmation, invokes window.print(), and renders <section> print masthead", async () => {
    const observabilityModule = await import("@/app/observability/page");
    expect(Object.keys(observabilityModule)).toEqual(["default"]);

    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    try {
      renderWithQueryClient(<ObservabilityPage />);

      await screen.findByTestId("observability-bottleneck-banner");

      const copyBtn = screen.getByTestId("observability-copy-brief-btn");
      const printBtn = screen.getByTestId("observability-print-btn");

      expect(copyBtn).toBeEnabled();
      expect(copyBtn).toHaveClass("al-chip-btn", "print:hidden");
      expect(copyBtn).toHaveTextContent("Copy Telemetry Brief");

      expect(copyBtn.nextElementSibling).toBe(printBtn);
      expect(printBtn).toBeEnabled();
      expect(printBtn).toHaveClass("al-chip-btn", "print:hidden");
      expect(printBtn).toHaveTextContent("Print / PDF");

      // Print-only institutional masthead uses <section> (never <header>)
      const masthead = screen.getByTestId("observability-print-masthead");
      expect(masthead.tagName).toBe("SECTION");
      expect(masthead).toHaveClass("al-print-block", "hidden", "print:block");
      expect(masthead).toHaveTextContent("MarketPulse · Pipeline Telemetry & RAG Health");
      expect(masthead.textContent).toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(masthead).toHaveTextContent("Window: All Recorded Runs");
      expect(masthead).toHaveTextContent("Runs: 18");
      expect(masthead).toHaveTextContent(
        "Diagnosis: validate reasoning (55% · 43.1s · 43% slot wait)",
      );

      // Print / PDF invokes window.print()
      fireEvent.click(printBtn);
      expect(printSpy).toHaveBeenCalledTimes(1);

      vi.useFakeTimers();

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const md = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(md).toMatch(
        /^# MarketPulse Pipeline Telemetry & SLA Brief \(All Recorded Runs · \d{4}-\d{2}-\d{2}\)/,
      );
      expect(md).toContain("| Metric | Value |");
      expect(md).toContain("| Total Runs | 18 |");
      expect(md).toContain("| Mean Pipeline Latency | 1m 18.5s (21,700 ms slot wait) |");
      expect(md).toContain(
        "| Verification Pass Rate | 94.0% first-pass (6% refetch rate · 2 stage failures) |",
      );
      expect(md).toContain(
        "| Active Bottleneck Stage / Status | validate reasoning (55% of stage time · 43.1s avg · 43% slot wait) |",
      );
      expect(md).toContain(
        "| RAG Hit / Grounding | 9.4 avg hits/run · 91% same-ticker precision · 6.2 articles/card |",
      );
      expect(md).toContain(
        "| Stage | Avg Duration | Share | Prompt / Completion Tokens | Failures |",
      );
      expect(md).toContain("| validate reasoning | 43.1s | 55% | 42,000 / 8,400 | 0 |");
      expect(md).toContain("| synthesize thesis | 24.4s | 31% | 31,000 / 6,100 | 0 |");
      expect(md).toContain("| fetch filings err | 0.0s | 0% | 0 / 0 | 2 |");
      expect(md).toContain(
        "> Generated by MarketPulse · Live Pipeline Observability & RAG Telemetry.",
      );

      // Emerald confirmation holds for 2s then reverts cleanly
      expect(copyBtn).toHaveTextContent("✓ Copied brief");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn).toHaveTextContent("✓ Copied brief");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Telemetry Brief");
    } finally {
      vi.useRealTimers();
      printSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("handles clipboard rejection via focused-textarea fallback with emerald confirmation, cleans up timers on unmount, and renders nominal empty-stage brief", async () => {
    mockFetchObservability.mockResolvedValue(
      makeSummary([], {
        runs: 4,
        refetch_rate: null,
        avg_retrieval_hits: null,
        avg_same_ticker_share: null,
        articles_per_card: null,
      }),
    );

    const writeText = vi.fn().mockRejectedValue(new Error("Clipboard permission denied"));
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const originalExecCommand = Object.getOwnPropertyDescriptor(document, "execCommand");
    const execCommandMock = vi.fn().mockReturnValue(false);
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      writable: true,
      value: execCommandMock,
    });

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { unmount } = renderWithQueryClient(<ObservabilityPage />);

      await expandDeepTelemetry();
      await screen.findByText("No stages recorded.");

      const masthead = screen.getByTestId("observability-print-masthead");
      expect(masthead).toHaveTextContent("Runs: 4");
      expect(masthead).toHaveTextContent("Diagnosis: Nominal (no bottleneck recorded)");

      const copyBtn = screen.getByTestId("observability-copy-brief-btn");

      vi.useFakeTimers();

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const md = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(md).toContain("| Total Runs | 4 |");
      expect(md).toContain("| Active Bottleneck Stage / Status | Nominal (no bottleneck recorded) |");
      expect(md).not.toContain("## Stage Waterfall");
      expect(md).not.toContain("| RAG Hit / Grounding |");

      expect(execCommandMock).toHaveBeenCalledWith("copy");
      expect(copyBtn).toHaveTextContent("✓ Copied brief");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      // Unmount mid-timer to verify clean timeout cleanup
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      errorSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
      if (originalExecCommand) {
        Object.defineProperty(document, "execCommand", originalExecCommand);
      } else {
        delete (document as unknown as Record<string, unknown>).execCommand;
      }
    }
  });
});

// ── 4. Cycle 78B: Zero-Glass Editorial Craft, Specular Hover & Desk Audio ─────

describe("Cycle 78B: ObservabilityPage zero-glass craft, magnetic specular hover, desk audio & default-only export", () => {
  it("exports strictly default only, renders zero .al-glass, applies .al-magnetic-card to KPI tiles and diagnosis panel respecting reduced motion, and fires opt-in tick on refresh/filter toggles", async () => {
    const observabilityModule = await import("@/app/observability/page");
    expect(Object.keys(observabilityModule)).toEqual(["default"]);
    expect(typeof observabilityModule.default).toBe("function");

    let reduceMotion = false;
    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches:
          query === "(prefers-reduced-motion: reduce)" ? reduceMotion : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    let rafId = 0;
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        rafId += 1;
        cb(rafId * 16);
        return rafId;
      });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { container } = renderWithQueryClient(<ObservabilityPage />);

      const banner = await screen.findByTestId("observability-bottleneck-banner");

      // Zero legacy .al-glass anywhere on /observability
      expect(container.querySelector(".al-glass")).toBeNull();

      // Top telemetry KPI tiles & diagnosis panel carry .al-magnetic-card on solid editorial surfaces
      for (const kpiId of [
        "obs-kpi-runs",
        "obs-kpi-refetch",
        "obs-kpi-articles",
        "obs-kpi-precision",
      ]) {
        const tile = screen.getByTestId(kpiId);
        expect(tile).toHaveClass("al-magnetic-card");
        expect(tile.className).toContain("bg-[var(--al-surface-card)]");
        expect(tile.className).toContain("border-[var(--al-outline)]");
        expect(tile.className).not.toContain("al-glass");
      }

      expect(banner).toHaveClass("al-magnetic-card");
      expect(banner.className).toContain("bg-[var(--al-surface-card)]");
      expect(banner.className).not.toContain("al-glass");

      // Magnetic pointer tracking writes --mx/--my and honors prefers-reduced-motion
      const runsTile = screen.getByTestId("obs-kpi-runs");
      vi.spyOn(runsTile, "getBoundingClientRect").mockReturnValue({
        left: 10,
        top: 20,
        right: 250,
        bottom: 140,
        width: 240,
        height: 120,
        x: 10,
        y: 20,
        toJSON: () => ({}),
      });
      fireEvent.mouseMove(runsTile, { clientX: 85, clientY: 70 });
      expect(runsTile.style.getPropertyValue("--mx")).toBe("75px");
      expect(runsTile.style.getPropertyValue("--my")).toBe("50px");

      reduceMotion = true;
      fireEvent.mouseMove(runsTile, { clientX: 160, clientY: 100 });
      expect(runsTile.style.getPropertyValue("--mx")).toBe("75px");
      expect(runsTile.style.getPropertyValue("--my")).toBe("50px");
      reduceMotion = false;

      // Refresh button fires opt-in playDeskSound("tick") and refetches telemetry
      soundSpy.mockClear();
      const callsBeforeRefresh = mockFetchObservability.mock.calls.length;
      fireEvent.click(screen.getByTestId("observability-refresh-btn"));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(mockFetchObservability.mock.calls.length).toBeGreaterThan(callsBeforeRefresh);

      // Sub-100ms stage filter toggle fires opt-in playDeskSound("tick")
      await expandDeepTelemetry();
      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("obs-toggle-fast-stages"));
      expect(soundSpy).toHaveBeenCalledWith("tick");
    } finally {
      soundSpy.mockRestore();
      rafSpy.mockRestore();
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: origMatchMedia,
      });
    }
  });
});

// ── 5. Cycle 104C: Pipeline SLA Latency Budget & Throughput Forecaster ────────

describe("Cycle 104C: Pipeline SLA Latency Budget & Throughput Forecaster", () => {
  it("exports canonical PIPELINE_SLA_PRESETS and classifies on_budget (<=85%), near_limit (85%-100%], and over_sla (>100%) accurately", () => {
    expect(PIPELINE_SLA_PRESETS).toEqual([
      { seconds: 30, label: "30s Fast", note: "Cloud / high-throughput" },
      { seconds: 60, label: "60s Standard", note: "Balanced 4-analyst board" },
      { seconds: 120, label: "120s Deep Local", note: "Zero-key local Ollama" },
    ]);

    // Exact 85% boundary -> on_budget (51s / 60s = 85%)
    const onBudget = computePipelineSlaForecast(
      [
        {
          node_name: "synthesize_thesis",
          n: 10,
          avg_seconds: 31.0,
          avg_slot_wait_ms: 0,
          prompt_tokens: 15000,
          completion_tokens: 3000,
          failures: 0,
        },
        {
          node_name: "fetch_news",
          n: 10,
          avg_seconds: 20.0,
          avg_slot_wait_ms: 0,
          prompt_tokens: 0,
          completion_tokens: 0,
          failures: 0,
        },
      ],
      60,
    );
    expect(onBudget.status).toBe("on_budget");
    expect(onBudget.totalAvgSeconds).toBe(51);
    expect(onBudget.budgetUtilizationPct).toBe(85);
    expect(onBudget.headroomSeconds).toBe(9);

    // Near limit: 54s / 60s = 90% and exact 100% boundary (60s / 60s)
    const nearLimit90 = computePipelineSlaForecast(
      [
        {
          node_name: "validate_reasoning",
          n: 10,
          avg_seconds: 54.0,
          avg_slot_wait_ms: 0,
          prompt_tokens: 20000,
          completion_tokens: 4000,
          failures: 0,
        },
      ],
      60,
    );
    expect(nearLimit90.status).toBe("near_limit");
    expect(nearLimit90.budgetUtilizationPct).toBe(90);
    expect(nearLimit90.headroomSeconds).toBe(6);

    const nearLimit100 = computePipelineSlaForecast(
      [
        {
          node_name: "validate_reasoning",
          n: 10,
          avg_seconds: 60.0,
          avg_slot_wait_ms: 0,
          prompt_tokens: 20000,
          completion_tokens: 4000,
          failures: 0,
        },
      ],
      60,
    );
    expect(nearLimit100.status).toBe("near_limit");
    expect(nearLimit100.budgetUtilizationPct).toBe(100);
    expect(nearLimit100.headroomSeconds).toBe(0);

    // Over SLA: REALISTIC_SUMMARY = 78.45s against 60s -> 130.75%, -18.45s headroom
    const overSla = computePipelineSlaForecast(REALISTIC_SUMMARY.stages, 60);
    expect(overSla.status).toBe("over_sla");
    expect(overSla.totalAvgSeconds).toBe(78.45);
    expect(overSla.budgetUtilizationPct).toBeCloseTo(130.75, 2);
    expect(overSla.headroomSeconds).toBe(-18.45);
  });

  it("computes sequential 1x & 2x concurrent hourly throughput and top budget consumer share accurately", () => {
    const forecast60 = computePipelineSlaForecast(REALISTIC_SUMMARY.stages, 60);
    // 3600 / 78.45 = 45.889 -> 45; (3600 * 2) / 78.45 = 91.778 -> 91
    expect(forecast60.boardsPerHourSequential).toBe(45);
    expect(forecast60.boardsPerHourConcurrent2x).toBe(91);
    expect(forecast60.slowestStageNode).toBe("validate_reasoning");
    expect(forecast60.slowestStageLabel).toBe("validate reasoning");
    expect(forecast60.slowestStageSeconds).toBe(43.1);
    // 43.1 / 60 * 100 = 71.83% -> 72%
    expect(forecast60.slowestStagePctOfBudget).toBe(72);

    // Same stages against 30s Fast -> slowest stage alone exceeds 100% of SLA (144%)
    const forecast30 = computePipelineSlaForecast(REALISTIC_SUMMARY.stages, 30);
    expect(forecast30.status).toBe("over_sla");
    expect(forecast30.headroomSeconds).toBe(-48.45);
    expect(forecast30.slowestStagePctOfBudget).toBe(144);

    // Same stages against 120s Deep Local -> on_budget (65.375%, +41.55s headroom, 36% top stage)
    const forecast120 = computePipelineSlaForecast(REALISTIC_SUMMARY.stages, 120);
    expect(forecast120.status).toBe("on_budget");
    expect(forecast120.headroomSeconds).toBe(41.55);
    expect(forecast120.slowestStagePctOfBudget).toBe(36);
  });

  it("handles empty stages, zero/null durations, and zero target safely", () => {
    const emptyForecast = computePipelineSlaForecast([], 60);
    expect(emptyForecast).toEqual({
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
    });

    const nullDurationForecast = computePipelineSlaForecast(
      [
        {
          node_name: "fetch_prices",
          n: 4,
          avg_seconds: null,
          avg_slot_wait_ms: null,
          prompt_tokens: null,
          completion_tokens: null,
          failures: 0,
        },
      ],
      60,
    );
    expect(nullDurationForecast.totalAvgSeconds).toBe(0);
    expect(nullDurationForecast.boardsPerHourSequential).toBe(0);
    expect(nullDurationForecast.boardsPerHourConcurrent2x).toBe(0);
    expect(nullDurationForecast.slowestStageLabel).toBeNull();

    const zeroTargetForecast = computePipelineSlaForecast(REALISTIC_SUMMARY.stages, 0);
    expect(zeroTargetForecast.budgetUtilizationPct).toBe(0);
    expect(zeroTargetForecast.slowestStagePctOfBudget).toBe(0);
    expect(Number.isFinite(zeroTargetForecast.headroomSeconds)).toBe(true);
  });

  it("mounts observability-sla-budget-card with default 60s SLA KPIs and omits it when stages are empty", async () => {
    const { unmount } = renderWithQueryClient(<ObservabilityPage />);

    await expandDeepTelemetry();
    const card = await screen.findByTestId("observability-sla-budget-card");
    expect(card).toBeInTheDocument();

    // Defaults to 60s Standard selected
    expect(screen.getByTestId("obs-sla-target-30")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("obs-sla-target-60")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("obs-sla-target-120")).toHaveAttribute("aria-pressed", "false");

    // Status pill & progressbar
    const statusPill = screen.getByTestId("obs-sla-status-pill");
    expect(statusPill).toHaveTextContent("OVER SLA");
    expect(statusPill).toHaveTextContent("+18.4s over");

    const progress = within(card).getByRole("progressbar");
    expect(progress).toHaveAttribute("aria-valuemin", "0");
    expect(progress).toHaveAttribute("aria-valuemax", "100");
    expect(progress).toHaveAttribute("aria-valuenow", "100");

    // 3 tabular KPI cells
    expect(screen.getByTestId("obs-sla-latency")).toHaveTextContent("78.5s / 60s");
    expect(screen.getByTestId("obs-sla-throughput")).toHaveTextContent("~45 / ~91 boards/hr");
    expect(screen.getByTestId("obs-sla-top-stage")).toHaveTextContent(
      "validate reasoning (72% of SLA)",
    );

    unmount();

    // Omit card cleanly when stages is empty
    mockFetchObservability.mockResolvedValue(makeSummary([]));
    renderWithQueryClient(<ObservabilityPage />);
    await expandDeepTelemetry();
    await screen.findByText("No stages recorded.");
    expect(screen.queryByTestId("observability-sla-budget-card")).not.toBeInTheDocument();
  });

  it("switches live between 30s, 60s, and 120s presets, updating status pill, utilization, top stage share, throughput, and firing playDeskSound('tick')", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQueryClient(<ObservabilityPage />);

      await expandDeepTelemetry();
      const card = await screen.findByTestId("observability-sla-budget-card");
      const btn30 = screen.getByTestId("obs-sla-target-30");
      const btn60 = screen.getByTestId("obs-sla-target-60");
      const btn120 = screen.getByTestId("obs-sla-target-120");
      const statusPill = screen.getByTestId("obs-sla-status-pill");
      const latencyCell = screen.getByTestId("obs-sla-latency");
      const throughputCell = screen.getByTestId("obs-sla-throughput");
      const topStageCell = screen.getByTestId("obs-sla-top-stage");
      const progress = within(card).getByRole("progressbar");

      // Switch to 120s Deep Local -> flips from OVER SLA to ON BUDGET
      soundSpy.mockClear();
      fireEvent.click(btn120);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(btn120).toHaveAttribute("aria-pressed", "true");
      expect(btn60).toHaveAttribute("aria-pressed", "false");
      expect(statusPill).toHaveTextContent("ON BUDGET");
      expect(statusPill).toHaveTextContent("41.5s headroom");
      expect(statusPill.className).toContain("emerald");
      expect(progress).toHaveAttribute("aria-valuenow", "65");
      expect(latencyCell).toHaveTextContent("78.5s / 120s");
      expect(throughputCell).toHaveTextContent("~45 / ~91 boards/hr");
      expect(topStageCell).toHaveTextContent("validate reasoning (36% of SLA)");

      // Switch to 30s Fast -> OVER SLA with +48.5s over and 144% top stage share
      soundSpy.mockClear();
      fireEvent.click(btn30);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(btn30).toHaveAttribute("aria-pressed", "true");
      expect(btn120).toHaveAttribute("aria-pressed", "false");
      expect(statusPill).toHaveTextContent("OVER SLA");
      expect(statusPill).toHaveTextContent("+48.5s over");
      expect(statusPill.className).toContain("red");
      expect(progress).toHaveAttribute("aria-valuenow", "100");
      expect(latencyCell).toHaveTextContent("78.5s / 30s");
      expect(topStageCell).toHaveTextContent("validate reasoning (144% of SLA)");

      // Switch back to 60s Standard
      soundSpy.mockClear();
      fireEvent.click(btn60);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(btn60).toHaveAttribute("aria-pressed", "true");
      expect(statusPill).toHaveTextContent("OVER SLA");
      expect(statusPill).toHaveTextContent("+18.4s over");
      expect(topStageCell).toHaveTextContent("validate reasoning (72% of SLA)");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("renders amber NEAR LIMIT status pill and accurate throughput when pipeline sits between 85% and 100% of SLA", async () => {
    // 54.0s total -> 90% of 60s SLA -> NEAR LIMIT, 6.0s headroom, ~66 / ~133 boards/hr
    mockFetchObservability.mockResolvedValue(
      makeSummary([
        {
          node_name: "synthesize_thesis",
          n: 12,
          avg_seconds: 36.0,
          avg_slot_wait_ms: 0,
          prompt_tokens: 24000,
          completion_tokens: 4800,
          failures: 0,
        },
        {
          node_name: "fetch_news",
          n: 12,
          avg_seconds: 18.0,
          avg_slot_wait_ms: 0,
          prompt_tokens: 0,
          completion_tokens: 0,
          failures: 0,
        },
      ]),
    );

    renderWithQueryClient(<ObservabilityPage />);

    await expandDeepTelemetry();
    const card = await screen.findByTestId("observability-sla-budget-card");
    const statusPill = screen.getByTestId("obs-sla-status-pill");

    expect(statusPill).toHaveTextContent("NEAR LIMIT");
    expect(statusPill).toHaveTextContent("6.0s headroom");
    expect(statusPill.className).toContain("amber");
    expect(within(card).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "90");
    expect(screen.getByTestId("obs-sla-latency")).toHaveTextContent("54.0s / 60s");
    expect(screen.getByTestId("obs-sla-throughput")).toHaveTextContent("~66 / ~133 boards/hr");
    expect(screen.getByTestId("obs-sla-top-stage")).toHaveTextContent(
      "synthesize thesis (60% of SLA)",
    );
  });

  it("enforces high-contrast brushed-gold preset styling (no .al-chip-btn), solid opaque surface (zero .al-glass / backdrop-blur), zero duplicate checkmarks, and strict default-only export", async () => {
    const observabilityModule = await import("@/app/observability/page");
    expect(Object.keys(observabilityModule)).toEqual(["default"]);
    expect(typeof observabilityModule.default).toBe("function");

    const { container } = renderWithQueryClient(<ObservabilityPage />);
    await expandDeepTelemetry();
    const card = await screen.findByTestId("observability-sla-budget-card");

    // Solid opaque museum-editorial surface: zero .al-glass, zero backdrop-blur
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");
    expect(card.className).toContain("border-[var(--al-outline)]");
    expect(card.className).not.toContain("al-glass");
    expect(card.className).not.toContain("backdrop-blur");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    // Active 60s button carries explicit high-contrast light & dark brushed-gold classes and NEVER .al-chip-btn
    const activeBtn = screen.getByTestId("obs-sla-target-60");
    expect(activeBtn.className).not.toContain("al-chip-btn");
    expect(activeBtn.className).toContain("border-[var(--al-gold)]");
    expect(activeBtn.className).toContain("bg-[#fef9eb]");
    expect(activeBtn.className).toContain("text-[#7c5a00]");
    expect(activeBtn.className).toContain("dark:bg-[#241d0c]");
    expect(activeBtn.className).toContain("dark:text-[#f5d57a]");

    // Inactive buttons carry solid neutral styling and NEVER .al-chip-btn
    const inactiveBtn = screen.getByTestId("obs-sla-target-120");
    expect(inactiveBtn.className).not.toContain("al-chip-btn");
    expect(inactiveBtn.className).toContain("bg-slate-50");
    expect(inactiveBtn.className).toContain("dark:bg-[#1e293b]");

    // KPI cells use solid bg-slate-50 dark:bg-[#1e293b]
    for (const kpiId of ["obs-sla-latency", "obs-sla-throughput", "obs-sla-top-stage"]) {
      const cell = screen.getByTestId(kpiId);
      expect(cell.className).toContain("bg-slate-50");
      expect(cell.className).toContain("dark:bg-[#1e293b]");
    }

    // Switch to 120s ON BUDGET and verify no duplicate literal checkmark alongside SVG icon
    fireEvent.click(inactiveBtn);
    const statusPill = screen.getByTestId("obs-sla-status-pill");
    expect(statusPill).toHaveTextContent("ON BUDGET");
    expect(statusPill.textContent).not.toContain("✓");
  });
});

// ── 6. Cycle 118C: SLA-Enriched Telemetry Brief & Stage Focus Filters / Sort ──

describe("Cycle 118C: SLA-enriched telemetry brief & waterfall stage focus filters/sort", () => {
  it("appends ## SLA Budget & Throughput Forecast right after ## Stage Waterfall and updates live for 30s (OVER SLA) vs 120s (ON BUDGET)", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      await screen.findByTestId("observability-sla-budget-card");

      const copyBtn = screen.getByTestId("observability-copy-brief-btn");

      // 1. Default 60s preset -> OVER SLA (+18.4s over), 131%, ~45 / ~91 boards/hr, 72% top stage
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      const md60 = String(writeText.mock.calls[0]?.[0] ?? "");
      const waterfallIdx = md60.indexOf("## Stage Waterfall");
      const slaIdx = md60.indexOf("## SLA Budget & Throughput Forecast");
      const footerIdx = md60.indexOf(
        "> Generated by MarketPulse · Live Pipeline Observability & RAG Telemetry.",
      );
      expect(waterfallIdx).toBeGreaterThan(-1);
      expect(slaIdx).toBeGreaterThan(waterfallIdx);
      expect(footerIdx).toBeGreaterThan(slaIdx);
      expect(md60).toContain("| Active SLA Target | 60s Standard |");
      expect(md60).toContain("| Status | OVER SLA · +18.4s over |");
      expect(md60).toContain("| Budget Utilization | 131% (78.5s / 60s) |");
      expect(md60).toContain(
        "| Estimated Throughput (1× / 2× Concurrency) | ~45 / ~91 boards/hr |",
      );
      expect(md60).toContain("| Top Budget Consumer | validate reasoning (72% of SLA) |");

      // 2. Switch to 30s Fast -> OVER SLA (+48.5s over), 262%, 144% top stage
      fireEvent.click(screen.getByTestId("obs-sla-target-30"));
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      const md30 = String(writeText.mock.calls[1]?.[0] ?? "");
      expect(md30).toContain("| Active SLA Target | 30s Fast |");
      expect(md30).toContain("| Status | OVER SLA · +48.5s over |");
      expect(md30).toContain("| Budget Utilization | 262% (78.5s / 30s) |");
      expect(md30).toContain(
        "| Estimated Throughput (1× / 2× Concurrency) | ~45 / ~91 boards/hr |",
      );
      expect(md30).toContain("| Top Budget Consumer | validate reasoning (144% of SLA) |");

      // 3. Switch to 120s Deep Local -> ON BUDGET (41.5s headroom), 65%, 36% top stage
      fireEvent.click(screen.getByTestId("obs-sla-target-120"));
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      const md120 = String(writeText.mock.calls[2]?.[0] ?? "");
      expect(md120).toContain("| Active SLA Target | 120s Deep Local |");
      expect(md120).toContain("| Status | ON BUDGET · 41.5s headroom |");
      expect(md120).toContain("| Budget Utilization | 65% (78.5s / 120s) |");
      expect(md120).toContain(
        "| Estimated Throughput (1× / 2× Concurrency) | ~45 / ~91 boards/hr |",
      );
      expect(md120).toContain("| Top Budget Consumer | validate reasoning (36% of SLA) |");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("includes NEAR LIMIT status & headroom in copied telemetry brief and omits SLA table when stages are empty", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      // 54s total vs 60s -> 90% NEAR LIMIT
      mockFetchObservability.mockResolvedValueOnce(
        makeSummary([
          {
            node_name: "synthesize_thesis",
            n: 12,
            avg_seconds: 36.0,
            avg_slot_wait_ms: 0,
            prompt_tokens: 24000,
            completion_tokens: 4800,
            failures: 0,
          },
          {
            node_name: "fetch_news",
            n: 12,
            avg_seconds: 18.0,
            avg_slot_wait_ms: 0,
            prompt_tokens: 0,
            completion_tokens: 0,
            failures: 0,
          },
        ]),
      );

      const { unmount } = renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      await screen.findByTestId("observability-sla-budget-card");

      await act(async () => {
        fireEvent.click(screen.getByTestId("observability-copy-brief-btn"));
      });

      const mdNear = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(mdNear).toContain("## SLA Budget & Throughput Forecast");
      expect(mdNear).toContain("| Status | NEAR LIMIT · 6.0s headroom |");
      expect(mdNear).toContain("| Budget Utilization | 90% (54.0s / 60s) |");
      expect(mdNear).toContain(
        "| Estimated Throughput (1× / 2× Concurrency) | ~66 / ~133 boards/hr |",
      );
      expect(mdNear).toContain("| Top Budget Consumer | synthesize thesis (60% of SLA) |");

      unmount();

      // Empty stages -> no SLA Forecast table emitted
      mockFetchObservability.mockResolvedValueOnce(makeSummary([]));
      renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      await screen.findByText("No stages recorded.");

      await act(async () => {
        fireEvent.click(screen.getByTestId("observability-copy-brief-btn"));
      });
      const mdEmpty = String(writeText.mock.calls[1]?.[0] ?? "");
      expect(mdEmpty).not.toContain("## SLA Budget & Throughput Forecast");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("renders filter chips with exact counts (All, LLM Only, Slow >=5s, With Errors) and filters waterfall rows while preserving original stage numbers", async () => {
    renderWithQueryClient(<ObservabilityPage />);

    await expandDeepTelemetry();
    const controls = await screen.findByTestId("obs-stage-controls");
    const filterGroup = within(controls).getByRole("group", {
      name: "Filter pipeline stages",
    });

    const allBtn = within(filterGroup).getByTestId("obs-stage-filter-all");
    const llmBtn = within(filterGroup).getByTestId("obs-stage-filter-llm");
    const slowBtn = within(filterGroup).getByTestId("obs-stage-filter-slow");
    const errBtn = within(filterGroup).getByTestId("obs-stage-filter-errors");

    expect(allBtn).toHaveTextContent("All (7)");
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(llmBtn).toHaveTextContent("LLM Only (2)");
    expect(llmBtn).toHaveAttribute("aria-pressed", "false");
    expect(slowBtn).toHaveTextContent("Slow ≥5s (3)");
    expect(errBtn).toHaveTextContent("With Errors (1)");

    // Filter: LLM Only -> validate_reasoning (01) + synthesize_thesis (02)
    fireEvent.click(llmBtn);
    expect(llmBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("obs-toggle-fast-stages")).not.toBeInTheDocument();

    let list = screen.getByTestId("obs-primary-stages-list");
    expect(list.children).toHaveLength(2);
    expect(within(list).getByTestId("obs-stage-row-validate_reasoning")).toHaveTextContent("01");
    expect(within(list).getByTestId("obs-stage-row-synthesize_thesis")).toHaveTextContent("02");
    expect(within(list).queryByTestId("obs-stage-row-fetch_news")).not.toBeInTheDocument();

    // Filter: Slow >=5s -> validate_reasoning (01), synthesize_thesis (02), fetch_news (03)
    fireEvent.click(slowBtn);
    expect(slowBtn).toHaveAttribute("aria-pressed", "true");
    list = screen.getByTestId("obs-primary-stages-list");
    expect(list.children).toHaveLength(3);
    expect(within(list).getByTestId("obs-stage-row-fetch_news")).toHaveTextContent("03");
    expect(within(list).queryByTestId("obs-stage-row-fetch_filings_err")).not.toBeInTheDocument();

    // Filter: With Errors -> fetch_filings_err retains original stage number 04
    fireEvent.click(errBtn);
    expect(errBtn).toHaveAttribute("aria-pressed", "true");
    list = screen.getByTestId("obs-primary-stages-list");
    expect(list.children).toHaveLength(1);
    const errRow = within(list).getByTestId("obs-stage-row-fetch_filings_err");
    expect(errRow).toHaveTextContent("04");
    expect(errRow).toHaveTextContent("2 failures");

    // Return to All -> restores default primary + collapsible sub-100ms toggle
    fireEvent.click(allBtn);
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("obs-toggle-fast-stages")).toBeInTheDocument();
  });

  it("hides With Errors chip when all stages have 0 failures, derives fallback to All on error-clearing refresh, and omits stage controls when stages are empty", async () => {
    const zeroErrorSummary = makeSummary([
      {
        node_name: "fetch_prices",
        n: 10,
        avg_seconds: 1.2,
        avg_slot_wait_ms: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
        failures: 0,
      },
      {
        node_name: "rag_query",
        n: 10,
        avg_seconds: 0.04,
        avg_slot_wait_ms: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
        failures: 0,
      },
    ]);

    // First load has 1 error stage -> select With Errors
    mockFetchObservability
      .mockResolvedValueOnce(REALISTIC_SUMMARY)
      .mockResolvedValueOnce(zeroErrorSummary);

    const { unmount } = renderWithQueryClient(<ObservabilityPage />);
    await expandDeepTelemetry();
    const errBtn = await screen.findByTestId("obs-stage-filter-errors");
    fireEvent.click(errBtn);
    expect(errBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("obs-primary-stages-list").children).toHaveLength(1);

    // Refresh loads zero-error telemetry -> derived effectiveStageFilter falls back to "all"
    fireEvent.click(screen.getByTestId("observability-refresh-btn"));

    await screen.findByText("All (2)");
    expect(screen.queryByTestId("obs-stage-filter-errors")).not.toBeInTheDocument();
    expect(screen.getByTestId("obs-stage-filter-all")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("obs-stage-row-fetch_prices")).toBeInTheDocument();
    expect(screen.getByTestId("obs-toggle-fast-stages")).toBeInTheDocument();

    unmount();

    // Empty stages -> omit obs-stage-controls completely
    mockFetchObservability.mockResolvedValueOnce(makeSummary([]));
    renderWithQueryClient(<ObservabilityPage />);
    await expandDeepTelemetry();
    await screen.findByText("No stages recorded.");
    expect(screen.queryByTestId("obs-stage-controls")).not.toBeInTheDocument();
  });

  it("shows calm solid empty filter state when 0 stages match (Slow >=5s (0)) and resets stage view on 1-click Reset Stage View", async () => {
    mockFetchObservability.mockResolvedValue(
      makeSummary([
        {
          node_name: "fetch_prices",
          n: 12,
          avg_seconds: 1.4,
          avg_slot_wait_ms: 0,
          prompt_tokens: 0,
          completion_tokens: 0,
          failures: 0,
        },
        {
          node_name: "rag_query",
          n: 12,
          avg_seconds: 0.03,
          avg_slot_wait_ms: 0,
          prompt_tokens: 0,
          completion_tokens: 0,
          failures: 0,
        },
      ]),
    );

    renderWithQueryClient(<ObservabilityPage />);
    await expandDeepTelemetry();
    const slowBtn = await screen.findByTestId("obs-stage-filter-slow");
    expect(slowBtn).toHaveTextContent("Slow ≥5s (0)");
    expect(screen.getByTestId("obs-stage-filter-llm")).toHaveTextContent("LLM Only (0)");
    expect(screen.queryByTestId("obs-stage-filter-errors")).not.toBeInTheDocument();

    fireEvent.click(slowBtn);
    const emptyState = screen.getByTestId("obs-stage-filter-empty");
    expect(emptyState).toBeInTheDocument();
    expect(emptyState.className).toContain("bg-slate-50");
    expect(emptyState.className).toContain("dark:bg-[#1e293b]");
    expect(emptyState.className).not.toContain("al-glass");
    expect(screen.queryByTestId("obs-primary-stages-list")).not.toBeInTheDocument();

    // 1-click Reset Stage View restores All + Pipeline Order + collapsible toggle
    fireEvent.click(screen.getByTestId("obs-stage-reset-btn"));
    expect(screen.queryByTestId("obs-stage-filter-empty")).not.toBeInTheDocument();
    expect(screen.getByTestId("obs-stage-filter-all")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("obs-stage-sort-order")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("obs-stage-row-fetch_prices")).toBeInTheDocument();
    expect(screen.getByTestId("obs-toggle-fast-stages")).toBeInTheDocument();
  });

  it("sorts accurately by Slowest First and Most Tokens with original-index tie-breaking, preserves original stage numbers, and restores obs-toggle-fast-stages on Pipeline Order", async () => {
    mockFetchObservability.mockResolvedValue(
      makeSummary([
        {
          node_name: "fetch_prices",
          n: 10,
          avg_seconds: 1.0,
          avg_slot_wait_ms: 0,
          prompt_tokens: 0,
          completion_tokens: 0,
          failures: 0,
        },
        {
          node_name: "fetch_news",
          n: 10,
          avg_seconds: 12.0,
          avg_slot_wait_ms: 0,
          prompt_tokens: 0,
          completion_tokens: 0,
          failures: 0,
        },
        {
          node_name: "synthesize_thesis",
          n: 10,
          avg_seconds: 12.0,
          avg_slot_wait_ms: 0,
          prompt_tokens: 35000,
          completion_tokens: 10000,
          failures: 0,
        },
        {
          node_name: "validate_reasoning",
          n: 10,
          avg_seconds: 28.0,
          avg_slot_wait_ms: 4000,
          prompt_tokens: 24000,
          completion_tokens: 6000,
          failures: 0,
        },
        {
          node_name: "audit_claims",
          n: 10,
          avg_seconds: 6.0,
          avg_slot_wait_ms: 0,
          prompt_tokens: 25000,
          completion_tokens: 5000,
          failures: 0,
        },
        {
          node_name: "rag_query",
          n: 10,
          avg_seconds: 0.02,
          avg_slot_wait_ms: 0,
          prompt_tokens: 0,
          completion_tokens: 0,
          failures: 0,
        },
      ]),
    );

    renderWithQueryClient(<ObservabilityPage />);
    await expandDeepTelemetry();
    await screen.findByTestId("obs-stage-controls");

    // Default Pipeline Order + All keeps rag_query collapsed behind obs-toggle-fast-stages
    expect(screen.getByTestId("obs-toggle-fast-stages")).toBeInTheDocument();
    expect(screen.queryByTestId("obs-stage-row-rag_query")).not.toBeInTheDocument();

    // Sort: Slowest First (ties broken by original index: fetch_news 02 before synthesize_thesis 03)
    fireEvent.click(screen.getByTestId("obs-stage-sort-duration"));
    expect(screen.getByTestId("obs-stage-sort-duration")).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByTestId("obs-toggle-fast-stages")).not.toBeInTheDocument();

    const durationRows = Array.from(
      screen.getByTestId("obs-primary-stages-list").children,
    );
    expect(durationRows.map((el) => el.getAttribute("data-testid"))).toEqual([
      "obs-stage-row-validate_reasoning",
      "obs-stage-row-fetch_news",
      "obs-stage-row-synthesize_thesis",
      "obs-stage-row-audit_claims",
      "obs-stage-row-fetch_prices",
      "obs-stage-row-rag_query",
    ]);
    // Original 2-digit DAG stage numbers are preserved
    expect(durationRows[0]).toHaveTextContent("04");
    expect(durationRows[1]).toHaveTextContent("02");
    expect(durationRows[2]).toHaveTextContent("03");
    expect(durationRows[5]).toHaveTextContent("06");

    // Sort: Most Tokens (ties broken by original index: validate_reasoning 04 before audit_claims 05)
    fireEvent.click(screen.getByTestId("obs-stage-sort-tokens"));
    expect(screen.getByTestId("obs-stage-sort-tokens")).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByTestId("obs-toggle-fast-stages")).not.toBeInTheDocument();

    const tokenRows = Array.from(
      screen.getByTestId("obs-primary-stages-list").children,
    );
    expect(tokenRows.map((el) => el.getAttribute("data-testid"))).toEqual([
      "obs-stage-row-synthesize_thesis",
      "obs-stage-row-validate_reasoning",
      "obs-stage-row-audit_claims",
      "obs-stage-row-fetch_prices",
      "obs-stage-row-fetch_news",
      "obs-stage-row-rag_query",
    ]);
    expect(tokenRows[0]).toHaveTextContent("03");
    expect(tokenRows[1]).toHaveTextContent("04");
    expect(tokenRows[2]).toHaveTextContent("05");

    // Return to Pipeline Order + All -> restores obs-toggle-fast-stages collapse cleanly
    fireEvent.click(screen.getByTestId("obs-stage-sort-order"));
    expect(screen.getByTestId("obs-stage-sort-order")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("obs-toggle-fast-stages")).toBeInTheDocument();
    expect(screen.queryByTestId("obs-stage-row-rag_query")).not.toBeInTheDocument();
  });

  it("fires playDeskSound('tick') on every filter, sort, and Reset Stage View click", async () => {
    mockFetchObservability.mockResolvedValue(
      makeSummary([
        {
          node_name: "fetch_prices",
          n: 8,
          avg_seconds: 1.5,
          avg_slot_wait_ms: 0,
          prompt_tokens: 0,
          completion_tokens: 0,
          failures: 0,
        },
        {
          node_name: "synthesize_thesis",
          n: 8,
          avg_seconds: 3.2,
          avg_slot_wait_ms: 0,
          prompt_tokens: 18000,
          completion_tokens: 3200,
          failures: 1,
        },
      ]),
    );

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQueryClient(<ObservabilityPage />);
      await expandDeepTelemetry();
      await screen.findByTestId("obs-stage-controls");

      const clickTargets = [
        "obs-stage-filter-llm",
        "obs-stage-filter-errors",
        "obs-stage-sort-duration",
        "obs-stage-sort-tokens",
        "obs-stage-sort-order",
        "obs-stage-filter-slow", // triggers empty state (0 slow stages)
        "obs-stage-reset-btn",
      ];

      for (const testId of clickTargets) {
        soundSpy.mockClear();
        fireEvent.click(screen.getByTestId(testId));
        expect(soundSpy).toHaveBeenCalledTimes(1);
        expect(soundSpy).toHaveBeenCalledWith("tick");
      }
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("enforces default-only export, print:hidden on stage controls, Light/Dark brushed-gold contrast pills, zero .al-glass/backdrop-blur, and mobile zero-overflow wrappers", async () => {
    const observabilityModule = await import("@/app/observability/page");
    expect(Object.keys(observabilityModule)).toEqual(["default"]);
    expect(typeof observabilityModule.default).toBe("function");

    const { container } = renderWithQueryClient(<ObservabilityPage />);
    await expandDeepTelemetry();
    const controls = await screen.findByTestId("obs-stage-controls");

    // print:hidden & solid editorial surface (zero .al-glass, zero backdrop-blur)
    expect(controls).toHaveClass("print:hidden");
    expect(controls.className).toContain("min-w-0");
    expect(controls.className).toContain("max-w-full");
    expect(controls.className).not.toContain("al-glass");
    expect(controls.className).not.toContain("backdrop-blur");
    expect(controls.innerHTML).not.toContain("backdrop-blur");
    expect(container.querySelector(".al-glass")).toBeNull();

    // Filter & sort groups carry accessible roles, labels, and flex-wrap mobile guards
    const filterGroup = within(controls).getByRole("group", {
      name: "Filter pipeline stages",
    });
    const sortGroup = within(controls).getByRole("group", {
      name: "Sort pipeline stages",
    });
    expect(filterGroup.className).toContain("flex-wrap");
    expect(filterGroup.className).toContain("min-w-0");
    expect(sortGroup.className).toContain("flex-wrap");
    expect(sortGroup.className).toContain("min-w-0");

    // Active filter & sort pills carry exact brushed-gold Light/Dark contrast classes
    for (const activeId of ["obs-stage-filter-all", "obs-stage-sort-order"]) {
      const btn = screen.getByTestId(activeId);
      expect(btn.className).toContain("border-[var(--al-gold)]");
      expect(btn.className).toContain("bg-[#fef9eb]");
      expect(btn.className).toContain("text-[#7c5a00]");
      expect(btn.className).toContain("dark:bg-[#241d0c]");
      expect(btn.className).toContain("dark:text-[#f5d57a]");
      expect(btn.className).not.toContain("al-chip-btn");
      expect(btn.textContent).not.toContain("✓");
    }

    // Inactive pills carry exact solid neutral contrast classes
    for (const inactiveId of ["obs-stage-filter-llm", "obs-stage-sort-duration"]) {
      const btn = screen.getByTestId(inactiveId);
      expect(btn.className).toContain("border-slate-200");
      expect(btn.className).toContain("bg-slate-50");
      expect(btn.className).toContain("text-slate-700");
      expect(btn.className).toContain("hover:border-slate-300");
      expect(btn.className).toContain("dark:border-slate-700");
      expect(btn.className).toContain("dark:bg-[#1e293b]");
      expect(btn.className).toContain("dark:text-slate-200");
      expect(btn.className).not.toContain("al-chip-btn");
    }
  });
});
