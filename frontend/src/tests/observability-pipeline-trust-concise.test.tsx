/**
 * Cycle 196 — Track 196B (225th Vitest Suite):
 * Live Pipeline Trust Command Center & Concise Progressive Disclosure on
 * `/observability` (`src/app/observability/page.tsx`).
 *
 * Verifies:
 * 1. Strict Next.js 16 default-only export on `src/app/observability/page.tsx`.
 * 2. Concise header copy diet ("Live pipeline health, stage latency, and retrieval
 *    telemetry.") and compact accessible CSV / Brief / Print action bar.
 * 3. Above-the-fold `<PipelineTrustBar />` directly beneath header showing live
 *    Judgement Rate %, Verified Accuracy %, Reliability %, Engine Ready/Offline,
 *    1-click Engine Health refresh, 1-click Retry Failed recovery, and Refresh sync.
 * 4. Core Pipeline Health above the fold (4 KPI gauges + Stage Latency / Bottleneck
 *    Diagnosis summary pills) paired with collapsible `Deep Telemetry & SLA Planner`
 *    drawer (`obs-deep-telemetry-section` / `obs-deep-telemetry-toggle`) collapsed
 *    by default, revealing 100% of SLA Planner, Stage Waterfall, Token Share, and
 *    Horizon Accuracy controls cleanly on demand.
 * 5. Concise initial visible word count (< 260 words) and lean button count (<= 10),
 *    solid-opaque Light/Dark brushed-gold active tokens, mobile 390x844 overflow
 *    safety, zero nested interactive controls, zero duplicate checkmarks, zero
 *    .al-glass / backdrop-blur, and zero setState in useEffect.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "@/lib/api";
import type { ObservabilitySummary } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import type {
  PipelineHealthResponse,
  PipelineTrustSummary,
} from "@/types/api";
import ObservabilityPage from "@/app/observability/page";

vi.mock("next/navigation", () => ({
  usePathname: () => "/observability",
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", () => ({
  fetchObservability: vi.fn(),
  downloadObservabilityCsv: vi.fn(),
  fetchPipelineTrust: vi.fn(),
  fetchPipelineHealth: vi.fn(),
  retryFailedPipelineRuns: vi.fn(),
}));

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

function renderObservability() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    ...render(
      <QueryClientProvider client={queryClient}>
        <ObservabilityPage />
      </QueryClientProvider>,
    ),
    queryClient,
  };
}

function makeSummary(
  overrides: Partial<ObservabilitySummary> = {},
): ObservabilitySummary {
  const stages: ObservabilitySummary["stages"] = [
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
  ];
  return {
    stages,
    runs: 18,
    refetch_count: 1,
    refetch_rate: 0.06,
    articles_per_card: 6.2,
    avg_retrieval_hits: 9.4,
    avg_same_ticker_share: 0.91,
    accuracy: [
      { horizon_days: 5, direction: "BULLISH", n: 8, correct: 6 },
      { horizon_days: 5, direction: "BEARISH", n: 4, correct: 3 },
    ],
    empty: false,
    ...overrides,
  };
}

function makeTrustSummary(
  overrides: Partial<PipelineTrustSummary> = {},
): PipelineTrustSummary {
  return {
    judgement_rate_pct: 95,
    judged_runs: 19,
    completed_runs: 20,
    directional_rate_pct: 80,
    directional_cards: 16,
    total_cards: 20,
    reliability_pct: 100,
    terminal_runs: 20,
    failed_runs: 0,
    active_runs: 0,
    accuracy_pct: 75.5,
    accuracy_correct: 9,
    accuracy_scored: 12,
    accuracy_pending: 4,
    avg_excess_return_pct: 2.3,
    top_failures: [],
    recent_failed_run_ids: [],
    provider_name: "ollama",
    provider_model: "qwen2.5:14b",
    ...overrides,
  };
}

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen2.5:14b",
    latency_ms: 38,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

function countVisibleWords(container: HTMLElement): number {
  const clone = container.cloneNode(true) as HTMLElement;
  // Exclude print-only masthead that is hidden on screen (`hidden print:block`)
  clone.querySelectorAll('[data-testid="observability-print-masthead"]').forEach((n) => n.remove());
  return (clone.textContent ?? "")
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0).length;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
  vi.mocked(api.fetchObservability).mockResolvedValue(makeSummary());
  vi.mocked(api.fetchPipelineTrust).mockResolvedValue(makeTrustSummary());
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
  vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
    retried_count: 3,
    skipped_count: 0,
    runs: [],
  });
});

afterEach(() => {
  cleanup();
});

describe("Cycle 196B — Live Pipeline Trust Command Center & Concise Progressive Disclosure on /observability", () => {
  it("1. enforces strict Next.js 16 default-only export on src/app/observability/page.tsx", async () => {
    const mod = await import("@/app/observability/page");
    expect(Object.keys(mod)).toEqual(["default"]);
    expect(typeof mod.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/observability/page.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|interface|type|enum|\{)/m,
    );
    expect(source).toMatch(/^\s*export\s+default\s+function\s+ObservabilityPage/m);
  });

  it("2. renders concise header copy diet and crisp accessible CSV / Refresh / Brief / Print action bar", async () => {
    renderObservability();

    const header = (await screen.findByRole("heading", { level: 1, name: "Observability" }))
      .closest("header") as HTMLElement;
    expect(header).toBeInTheDocument();
    expect(within(header).getByText("Operator")).toBeInTheDocument();
    expect(
      within(header).getByText(
        "Live pipeline health, stage latency, and retrieval telemetry.",
      ),
    ).toBeInTheDocument();

    // Verbose legacy multi-sentence subtitle removed
    expect(
      within(header).queryByText(/This is an operations view, not financial advice/i),
    ).not.toBeInTheDocument();

    const stageCsvBtn = within(header).getByTestId("observability-stage-csv-btn");
    const runsCsvBtn = within(header).getByTestId("observability-runs-csv-btn");
    expect(stageCsvBtn).toHaveAttribute("aria-label", "Export stage metrics CSV");
    expect(stageCsvBtn).toHaveTextContent("Stage CSV");
    expect(runsCsvBtn).toHaveAttribute("aria-label", "Export run stats CSV");
    expect(runsCsvBtn).toHaveTextContent("Run Stats CSV");

    fireEvent.click(stageCsvBtn);
    expect(api.downloadObservabilityCsv).toHaveBeenCalledWith(
      "/observability/stage-metrics.csv",
      "run_stage_metrics.csv",
    );

    fireEvent.click(runsCsvBtn);
    expect(api.downloadObservabilityCsv).toHaveBeenCalledWith(
      "/observability/run-stats.csv",
      "run_stats.csv",
    );

    expect(within(header).getByTestId("observability-refresh-btn")).toHaveTextContent(
      "Refresh",
    );
    expect(within(header).getByTestId("observability-copy-brief-btn")).toHaveTextContent(
      "Copy Telemetry Brief",
    );
    expect(within(header).getByTestId("observability-print-btn")).toHaveTextContent(
      "Print / PDF",
    );
  });

  it("3. mounts <PipelineTrustBar /> directly beneath concise header before KPI gauges, bottleneck diagnosis, and Deep Telemetry", async () => {
    renderObservability();

    const heading = await screen.findByRole("heading", { level: 1, name: "Observability" });
    const header = heading.closest("header") as HTMLElement;
    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    const kpiSection = screen.getByRole("region", {
      name: "Retrieval quality health gauges",
    });
    const bottleneckBanner = screen.getByTestId("observability-bottleneck-banner");
    const deepSection = screen.getByTestId("obs-deep-telemetry-section");

    // Exact vertical order: Header -> PipelineTrustBar -> KPI Gauges -> Bottleneck Summary -> Deep Telemetry
    expect(
      header.compareDocumentPosition(trustBar) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      trustBar.compareDocumentPosition(kpiSection) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      kpiSection.compareDocumentPosition(bottleneckBanner) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      bottleneckBanner.compareDocumentPosition(deepSection) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(within(trustBar).getByTestId("trust-kpi-judgement")).toHaveTextContent("95%");
    expect(within(trustBar).getByTestId("trust-kpi-accuracy")).toHaveTextContent("75.5%");
    expect(within(trustBar).getByTestId("trust-kpi-reliability")).toHaveTextContent(
      "100%",
    );
    expect(
      await within(trustBar).findByTestId("pipeline-engine-status"),
    ).toHaveTextContent("Engine Ready");
  });

  it("4. queries system-wide pipeline trust (no market filter) and cached engine health on mount", async () => {
    renderObservability();

    await screen.findByTestId("pipeline-trust-bar");
    await waitFor(() => {
      expect(api.fetchPipelineTrust).toHaveBeenCalledWith(undefined);
    });
    await waitFor(() => {
      expect(api.fetchPipelineHealth).toHaveBeenCalledWith(false);
    });
  });

  it("5. surfaces Engine Offline warning, top failure strip, and 1-click Retry Failed recovery right at the top of /observability", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({
        ok: false,
        category: "engine_offline",
        label: "Engine Offline",
        hint: "Start Ollama or switch provider.",
      }),
    );
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        reliability_pct: 85,
        completed_runs: 17,
        terminal_runs: 20,
        failed_runs: 3,
        recent_failed_run_ids: ["fail-obs-1", "fail-obs-2", "fail-obs-3"],
        top_failures: [
          {
            category: "engine_offline",
            label: "Engine offline",
            count: 3,
            hint: "Start Ollama or switch provider in Settings.",
          },
        ],
      }),
    );

    renderObservability();

    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    const statusBadge = await within(trustBar).findByTestId("pipeline-engine-status");
    expect(statusBadge).toHaveAttribute("data-engine-ok", "false");
    expect(statusBadge).toHaveTextContent("Engine Offline");
    expect(within(trustBar).getByRole("link", { name: "Settings" })).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(within(trustBar).getByTestId("pipeline-trust-failure-hint")).toHaveTextContent(
      "Top error: Engine offline (3)",
    );

    const retryBtn = within(trustBar).getByTestId("pipeline-trust-retry-btn");
    expect(retryBtn).toHaveTextContent("Retry Failed (3)");

    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(api.retryFailedPipelineRuns).toHaveBeenCalledWith({
        run_ids: ["fail-obs-1", "fail-obs-2", "fail-obs-3"],
      });
    });
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("complete");
    await waitFor(() => {
      expect(retryBtn).toHaveTextContent("Retried 3");
    });
    expect(retryBtn.textContent).not.toContain("✓");
  });

  it("6. refreshes live engine health with force=true from PipelineTrustBar and plays tick cue", async () => {
    vi.mocked(api.fetchPipelineHealth)
      .mockResolvedValueOnce(
        makeHealth({
          ok: false,
          label: "Engine Offline",
          hint: "Start Ollama.",
        }),
      )
      .mockResolvedValueOnce(makeHealth({ ok: true, label: "Engine Ready", hint: "" }));

    renderObservability();

    const statusBadge = await screen.findByTestId("pipeline-engine-status");
    expect(statusBadge).toHaveTextContent("Engine Offline");

    vi.mocked(deskAudio.playDeskSound).mockClear();
    fireEvent.click(screen.getByTestId("pipeline-health-refresh-btn"));

    await waitFor(() => {
      expect(api.fetchPipelineHealth).toHaveBeenCalledWith(true);
    });
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    await waitFor(() => {
      expect(screen.getByTestId("pipeline-engine-status")).toHaveTextContent(
        "Engine Ready",
      );
    });
  });

  it("7. page-level Refresh button plays tick, refetches observability, and invalidates pipeline-trust & pipeline-health queries", async () => {
    vi.mocked(api.fetchPipelineTrust)
      .mockResolvedValueOnce(makeTrustSummary({ judgement_rate_pct: 90 }))
      .mockResolvedValueOnce(makeTrustSummary({ judgement_rate_pct: 98 }));

    renderObservability();

    expect(await screen.findByTestId("trust-kpi-judgement")).toHaveTextContent("90%");
    const obsCallsBefore = vi.mocked(api.fetchObservability).mock.calls.length;

    vi.mocked(deskAudio.playDeskSound).mockClear();
    fireEvent.click(screen.getByTestId("observability-refresh-btn"));

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    await waitFor(() => {
      expect(vi.mocked(api.fetchObservability).mock.calls.length).toBeGreaterThan(
        obsCallsBefore,
      );
    });
    await waitFor(() => {
      expect(screen.getByTestId("trust-kpi-judgement")).toHaveTextContent("98%");
    });
  });

  it("8. degrades cleanly with zero console errors when pipeline trust/health endpoints reject", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(api.fetchPipelineTrust).mockRejectedValue(new Error("Trust offline"));
    vi.mocked(api.fetchPipelineHealth).mockRejectedValue(new Error("Health offline"));

    try {
      renderObservability();

      await screen.findByTestId("observability-bottleneck-banner");
      await waitFor(() => {
        expect(api.fetchPipelineTrust).toHaveBeenCalledTimes(1);
      });

      expect(screen.queryByTestId("pipeline-trust-bar")).not.toBeInTheDocument();
      expect(screen.getByTestId("obs-kpi-runs")).toBeInTheDocument();
      expect(screen.getByTestId("obs-deep-telemetry-toggle")).toBeInTheDocument();
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("9. keeps Core Pipeline Health KPIs and Stage Latency / Bottleneck Diagnosis summary pills immediately visible above the fold", async () => {
    renderObservability();

    await screen.findByTestId("obs-kpi-runs");

    expect(screen.getByTestId("obs-kpi-runs")).toHaveTextContent("18");
    expect(screen.getByTestId("obs-kpi-refetch")).toHaveTextContent("6%");
    expect(screen.getByTestId("obs-kpi-refetch")).toHaveTextContent("Target ≤ 15% retries");
    expect(screen.getByTestId("obs-kpi-articles")).toHaveTextContent("6.2");
    expect(screen.getByTestId("obs-kpi-precision")).toHaveTextContent("91%");
    expect(screen.getByTestId("obs-kpi-precision")).toHaveTextContent(
      "Target ≥ 80% direct match",
    );

    const banner = screen.getByTestId("observability-bottleneck-banner");
    expect(banner).toHaveTextContent("1m 18.5s total · 7 stages");
    expect(banner).toHaveTextContent("43% slot wait");
    expect(banner).toHaveTextContent("2 failures");
    expect(banner).toHaveTextContent(
      "Top bottleneck: validate reasoning (55% of stage time · 43.1s avg)",
    );
    expect(
      within(banner).getByRole("link", { name: /Tune Models & Concurrency/i }),
    ).toHaveAttribute("href", "/settings");
    expect(within(banner).getByRole("link", { name: /Inspect Spend/i })).toHaveAttribute(
      "href",
      "/spend",
    );
  });

  it("10. keeps Deep Telemetry & SLA Planner drawer collapsed by default with unmounted heavy secondary sections", async () => {
    renderObservability();

    const section = await screen.findByTestId("obs-deep-telemetry-section");
    const toggle = within(section).getByTestId("obs-deep-telemetry-toggle");

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "obs-deep-telemetry-content");
    expect(toggle.className).toContain("al-print-hide");
    expect(toggle.className).toContain("print:hidden");
    expect(toggle.className).toContain("bg-white");
    expect(toggle.className).toContain("dark:bg-[#161e2e]");
    expect(toggle).toHaveTextContent("Deep Telemetry & SLA Planner");
    expect(within(toggle).getByTestId("obs-deep-telemetry-summary")).toHaveTextContent(
      "SLA Planner · 7 Stages · Token Share · Horizon Accuracy",
    );
    expect(within(toggle).getByTestId("obs-deep-telemetry-badge")).toHaveTextContent(
      "Expand",
    );

    // Heavy secondary deep-dive sections stay unmounted until expanded
    expect(screen.queryByTestId("obs-deep-telemetry-content")).not.toBeInTheDocument();
    expect(screen.queryByTestId("observability-sla-budget-card")).not.toBeInTheDocument();
    expect(screen.queryByTestId("obs-stage-controls")).not.toBeInTheDocument();
    expect(screen.queryByTestId("obs-primary-stages-list")).not.toBeInTheDocument();
    expect(screen.queryByTestId("obs-horizon-accuracy-section")).not.toBeInTheDocument();
  });

  it("11. expands and collapses Deep Telemetry drawer on click, firing tick cue and applying Light/Dark brushed-gold active badge", async () => {
    renderObservability();

    const toggle = await screen.findByTestId("obs-deep-telemetry-toggle");

    vi.mocked(deskAudio.playDeskSound).mockClear();
    fireEvent.click(toggle);

    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    const badge = within(toggle).getByTestId("obs-deep-telemetry-badge");
    expect(badge).toHaveTextContent("Hide");
    for (const token of [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    ]) {
      expect(badge.className).toContain(token);
    }

    const content = screen.getByTestId("obs-deep-telemetry-content");
    expect(within(content).getByTestId("observability-sla-budget-card")).toBeInTheDocument();
    expect(within(content).getByTestId("obs-stage-controls")).toBeInTheDocument();
    expect(within(content).getByTestId("obs-primary-stages-list")).toBeInTheDocument();
    expect(within(content).getByTestId("obs-horizon-accuracy-section")).toBeInTheDocument();

    // Collapse back cleanly
    vi.mocked(deskAudio.playDeskSound).mockClear();
    fireEvent.click(toggle);

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(within(toggle).getByTestId("obs-deep-telemetry-badge")).toHaveTextContent(
      "Expand",
    );
    expect(screen.queryByTestId("obs-deep-telemetry-content")).not.toBeInTheDocument();
  });

  it("12. preserves 100% interactive SLA Capacity Planner presets and custom target input inside expanded Deep Telemetry", async () => {
    renderObservability();

    fireEvent.click(await screen.findByTestId("obs-deep-telemetry-toggle"));

    const card = screen.getByTestId("observability-sla-budget-card");
    expect(card).toHaveTextContent(
      "Benchmark pipeline latency against cloud or local SLA.",
    );

    // Switch preset to 120s Deep Local -> ON BUDGET
    fireEvent.click(within(card).getByTestId("obs-sla-target-120"));
    expect(within(card).getByTestId("obs-sla-status-pill")).toHaveTextContent("ON BUDGET");

    // Enter custom 90s target -> NEAR LIMIT (78.45 / 90 = 87%)
    const customInput = within(card).getByTestId("obs-sla-custom-input");
    fireEvent.change(customInput, { target: { value: "90" } });
    expect(within(card).getByTestId("obs-sla-custom-active-badge")).toHaveTextContent(
      "Custom · 90s",
    );
    expect(within(card).getByTestId("obs-sla-status-pill")).toHaveTextContent("NEAR LIMIT");
  });

  it("13. preserves 100% interactive Stage Waterfall filters, sort modes, sub-100ms toggle, and Token Distribution inside expanded Deep Telemetry", async () => {
    renderObservability();

    fireEvent.click(await screen.findByTestId("obs-deep-telemetry-toggle"));

    // Filter to LLM Only
    fireEvent.click(screen.getByTestId("obs-stage-filter-llm"));
    expect(screen.getByTestId("obs-primary-stages-list").children).toHaveLength(2);

    // Return to All and expand sub-100ms fast stages
    fireEvent.click(screen.getByTestId("obs-stage-filter-all"));
    fireEvent.click(screen.getByTestId("obs-toggle-fast-stages"));
    expect(screen.getByTestId("obs-fast-stages-list")).toBeInTheDocument();

    // Sort by Most Tokens
    fireEvent.click(screen.getByTestId("obs-stage-sort-tokens"));
    expect(screen.getByTestId("obs-stage-sort-tokens")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Token Distribution bar remains interactive
    expect(screen.getByText("Token Distribution by Stage")).toBeInTheDocument();
  });

  it("14. renders Horizon Accuracy calibration buckets with live scored percentages and concise pending labels inside expanded Deep Telemetry", async () => {
    renderObservability();

    fireEvent.click(await screen.findByTestId("obs-deep-telemetry-toggle"));

    const horizonSection = screen.getByTestId("obs-horizon-accuracy-section");
    expect(within(horizonSection).getByText("Accuracy by horizon")).toBeInTheDocument();
    expect(within(horizonSection).getByText("5d · Short")).toBeInTheDocument();
    expect(within(horizonSection).getByText("75.0%")).toBeInTheDocument();
    expect(within(horizonSection).getByText("9 / 12 correct")).toBeInTheDocument();
    expect(within(horizonSection).getByText("63d · Medium")).toBeInTheDocument();
    expect(within(horizonSection).getByText("252d · Long")).toBeInTheDocument();
    expect(within(horizonSection).getAllByText("Awaiting window close.")).toHaveLength(2);
  });

  it("15. Copy Telemetry Brief exports full Markdown (KPIs + Stage Waterfall + SLA Forecast) even while Deep Telemetry drawer is collapsed", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      renderObservability();
      await screen.findByTestId("observability-bottleneck-banner");

      // Confirm drawer is collapsed
      expect(screen.getByTestId("obs-deep-telemetry-toggle")).toHaveAttribute(
        "aria-expanded",
        "false",
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("observability-copy-brief-btn"));
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const md = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(md).toContain("# MarketPulse Pipeline Telemetry & SLA Brief");
      expect(md).toContain("## Stage Waterfall");
      expect(md).toContain("## SLA Budget & Throughput Forecast");
      expect(screen.getByTestId("observability-copy-brief-btn")).toHaveTextContent(
        "✓ Copied brief",
      );
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("16. renders concise empty-telemetry experience cleanly in both collapsed and expanded drawer states", async () => {
    vi.mocked(api.fetchObservability).mockResolvedValue(
      makeSummary({
        stages: [],
        runs: 0,
        refetch_count: 0,
        refetch_rate: null,
        articles_per_card: null,
        avg_retrieval_hits: null,
        avg_same_ticker_share: null,
        accuracy: [],
        empty: true,
      }),
    );

    renderObservability();

    expect(await screen.findByTestId("observability-empty-notice")).toHaveTextContent(
      "No stage metrics yet — awaiting next run.",
    );
    expect(screen.queryByTestId("observability-bottleneck-banner")).not.toBeInTheDocument();

    const toggle = screen.getByTestId("obs-deep-telemetry-toggle");
    expect(within(toggle).getByTestId("obs-deep-telemetry-summary")).toHaveTextContent(
      "SLA Planner · Stage Waterfall · Horizon Accuracy",
    );

    fireEvent.click(toggle);
    expect(screen.getByText("No stages recorded.")).toBeInTheDocument();
    expect(screen.getByText("No scored calls yet — windows pending.")).toBeInTheDocument();
    expect(screen.queryByTestId("observability-sla-budget-card")).not.toBeInTheDocument();
  });

  it("17. slashes initial visible word count (< 180 words) and button count (<= 10) vs expanded Deep Telemetry", async () => {
    const { container } = renderObservability();

    await screen.findByTestId("pipeline-trust-bar");
    await screen.findByTestId("pipeline-engine-status");
    await screen.findByTestId("observability-bottleneck-banner");

    const collapsedWords = countVisibleWords(container);
    const collapsedButtons = container.querySelectorAll("button").length;

    expect(collapsedWords).toBeGreaterThan(60);
    expect(collapsedWords).toBeLessThan(180);
    expect(collapsedButtons).toBeGreaterThanOrEqual(6);
    expect(collapsedButtons).toBeLessThanOrEqual(10);

    // Expanding adds secondary SLA, Waterfall, Token Share, and Horizon Accuracy telemetry
    fireEvent.click(screen.getByTestId("obs-deep-telemetry-toggle"));
    const expandedWords = countVisibleWords(container);
    const expandedButtons = container.querySelectorAll("button").length;

    expect(expandedWords).toBeGreaterThan(collapsedWords + 140);
    expect(expandedButtons).toBeGreaterThan(collapsedButtons + 10);
  });

  it("18. enforces zero nested interactive controls and zero duplicate checkmarks in both collapsed and expanded states", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 2,
        recent_failed_run_ids: ["f1", "f2"],
      }),
    );

    const { container } = renderObservability();

    await screen.findByTestId("pipeline-trust-retry-btn");
    await screen.findByTestId("observability-bottleneck-banner");

    // Collapsed checks
    expect(
      container.querySelector("button a, a button, button button, a a"),
    ).toBeNull();
    const toggle = screen.getByTestId("obs-deep-telemetry-toggle");
    expect(toggle.querySelector("a, button")).toBeNull();
    expect(container.textContent ?? "").not.toContain("✓✓");

    // Expanded checks
    fireEvent.click(toggle);
    expect(
      container.querySelector("button a, a button, button button, a a"),
    ).toBeNull();
    expect(container.textContent ?? "").not.toContain("✓✓");
  });

  it("19. enforces mobile 390x844 zero-overflow classes (min-w-0 max-w-full) across all core sections and expanded Deep Telemetry", async () => {
    const { container } = renderObservability();

    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    const rootEl = container.firstElementChild as HTMLElement;
    const header = screen
      .getByRole("heading", { level: 1, name: "Observability" })
      .closest("header") as HTMLElement;
    const kpiSection = screen.getByRole("region", {
      name: "Retrieval quality health gauges",
    });
    const bottleneckBanner = screen.getByTestId("observability-bottleneck-banner");
    const deepSection = screen.getByTestId("obs-deep-telemetry-section");
    const deepToggle = screen.getByTestId("obs-deep-telemetry-toggle");

    for (const el of [
      rootEl,
      header,
      trustBar,
      kpiSection,
      bottleneckBanner,
      deepSection,
      deepToggle,
    ]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }

    fireEvent.click(deepToggle);
    const deepContent = screen.getByTestId("obs-deep-telemetry-content");
    const slaCard = screen.getByTestId("observability-sla-budget-card");
    const horizonSection = screen.getByTestId("obs-horizon-accuracy-section");
    for (const el of [deepContent, slaCard, horizonSection]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }
  });

  it("20. enforces permanent solid-surface, zero-setState-in-useEffect, zero-private-paths, and safe hasApiExport guard invariants in source", () => {
    const forbiddenGlass = ["al", "glass"].join("-");
    const forbiddenBlur = ["backdrop", "blur"].join("-");
    const forbiddenWinPath = ["C:", "Users"].join("\\");

    const pageSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/observability/page.tsx"),
      "utf8",
    );

    expect(pageSource).not.toContain(forbiddenGlass);
    expect(pageSource).not.toContain(forbiddenBlur);
    expect(pageSource).not.toContain(forbiddenWinPath);
    expect(pageSource).not.toContain("/Users/");

    // Safe export guard prevents partial-mock crashes on legacy tests
    expect(pageSource).toContain("hasApiExport");
    expect(pageSource).toContain('hasApiExport("fetchPipelineTrust")');
    expect(pageSource).toContain('hasApiExport("fetchPipelineHealth")');

    // Zero setState calls inside any useEffect block
    const effectBlocks =
      pageSource.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });
});
