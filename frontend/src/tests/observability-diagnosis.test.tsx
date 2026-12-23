import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ObservabilitySummary } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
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
