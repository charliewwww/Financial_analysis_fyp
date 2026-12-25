/**
 * Cycle 194 — Track 194B (219th Vitest Suite):
 * Pipeline Trust & Health API client, ultra-concise <PipelineTrustBar />
 * (3 honest live percentages + live engine check + 1-click retry), and
 * RunProgressDock 1-click failed-run recovery.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  PipelineTrustBar,
  formatTrustPct,
  type PipelineTrustBarProps,
} from "@/components/PipelineTrustBar";
import { RunProgressDock } from "@/components/RunProgressDock";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearLlmCreds, writeLlmCreds } from "@/lib/llm-creds";
import type {
  PipelineHealthResponse,
  PipelineTrustSummary,
  RetryFailedRunsResponse,
  RunSummary,
} from "@/types/api";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    fetchPipelineTrust: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    retryFailedPipelineRuns: vi.fn(),
    fetchRuns: vi.fn(),
  };
});

vi.mock("@/lib/desk-audio", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/desk-audio")>("@/lib/desk-audio");
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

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
    avg_excess_return_pct: 2.4,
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
    latency_ms: 42,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

function makeFailedRun(runId: string, ticker: string): RunSummary {
  const nowIso = new Date().toISOString();
  return {
    run_id: runId,
    ticker,
    sector_id: ticker.endsWith(".HK") ? "china_internet" : "ai_semiconductors",
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    status: "failed",
    current_node: "analyze",
    error: "Connection refused to Ollama engine",
    created_at: nowIso,
    started_at: nowIso,
    finished_at: nowIso,
    signal_card_id: null,
  };
}

function renderTrustBar(props: PipelineTrustBarProps = {}) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={qc}>
      <PipelineTrustBar {...props} />
    </QueryClientProvider>,
  );
  return { ...utils, queryClient: qc };
}

function renderDock() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={qc}>
      <RunProgressDock />
    </QueryClientProvider>,
  );
  return { ...utils, queryClient: qc };
}

describe("formatTrustPct pure helper", () => {
  it("formats null, undefined, NaN, Infinity as em-dash and normalizes zero safely", () => {
    expect(formatTrustPct(null)).toBe("—");
    expect(formatTrustPct(undefined)).toBe("—");
    expect(formatTrustPct(Number.NaN)).toBe("—");
    expect(formatTrustPct(Number.POSITIVE_INFINITY)).toBe("—");
    expect(formatTrustPct(0)).toBe("0%");
    expect(formatTrustPct(-0)).toBe("0%");
  });

  it("formats integer percentages without .0 and fractional values to one decimal", () => {
    expect(formatTrustPct(95)).toBe("95%");
    expect(formatTrustPct(95.0)).toBe("95%");
    expect(formatTrustPct(100)).toBe("100%");
    expect(formatTrustPct(99.96)).toBe("100%");
    expect(formatTrustPct(95.5)).toBe("95.5%");
    expect(formatTrustPct(66.6667)).toBe("66.7%");
  });
});

describe("Pipeline Trust & Recovery API client helpers", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    clearLlmCreds();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    clearLlmCreds();
  });

  it("fetchPipelineTrust requests /api/v1/pipeline/trust and appends ?market=us or ?market=hk when provided", async () => {
    const actualApi = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
    const fetchMock = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify(makeTrustSummary()), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock;

    await actualApi.fetchPipelineTrust();
    await actualApi.fetchPipelineTrust("us");
    await actualApi.fetchPipelineTrust("hk");

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(/\/api\/v1\/pipeline\/trust$/);
    expect(String(fetchMock.mock.calls[1]?.[0])).toMatch(
      /\/api\/v1\/pipeline\/trust\?market=us$/,
    );
    expect(String(fetchMock.mock.calls[2]?.[0])).toMatch(
      /\/api\/v1\/pipeline\/trust\?market=hk$/,
    );
  });

  it("fetchPipelineHealth requests /api/v1/pipeline/health?force=false by default and ?force=true when forced", async () => {
    const actualApi = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
    const fetchMock = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify(makeHealth()), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock;

    await actualApi.fetchPipelineHealth();
    await actualApi.fetchPipelineHealth(true);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(
      /\/api\/v1\/pipeline\/health\?force=false$/,
    );
    expect(String(fetchMock.mock.calls[1]?.[0])).toMatch(
      /\/api\/v1\/pipeline\/health\?force=true$/,
    );
  });

  it("retryFailedPipelineRuns POSTs to /api/v1/pipeline/runs/retry-failed and merges saved BYO credentials via withLlmCreds", async () => {
    const actualApi = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
    writeLlmCreds({
      apiKey: "sk-test-byo-key",
      baseUrl: "https://api.example.com/v1",
      model: "gpt-4o-mini",
    });

    const responsePayload: RetryFailedRunsResponse = {
      retried_count: 2,
      skipped_count: 0,
      runs: [
        { run_id: "new-1", ticker: "NVDA", agent_id: 1, agent_name: "Supply Chain Analyst" },
        { run_id: "new-2", ticker: "0700.HK", agent_id: 2, agent_name: "Macro Analyst" },
      ],
    };
    const fetchMock = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify(responsePayload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock;

    const result = await actualApi.retryFailedPipelineRuns({
      run_ids: ["fail-1", "fail-2"],
      limit: 5,
    });

    expect(result.retried_count).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toMatch(/\/api\/v1\/pipeline\/runs\/retry-failed$/);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({
      run_ids: ["fail-1", "fail-2"],
      limit: 5,
      api_key: "sk-test-byo-key",
      base_url: "https://api.example.com/v1",
      model: "gpt-4o-mini",
    });
  });
});

describe("PipelineTrustBar component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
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
    vi.useRealTimers();
  });

  it("renders solid-opaque card with 3 tabular-nums KPI tiles, Engine Ready badge, and strictly <45 visible words", async () => {
    renderTrustBar();

    const bar = await screen.findByTestId("pipeline-trust-bar");
    expect(bar.className).toContain("rounded-[var(--al-radius-card)]");
    expect(bar.className).toContain("border-[var(--al-outline)]");
    expect(bar.className).toContain("bg-white");
    expect(bar.className).toContain("dark:bg-[#161e2e]");
    expect(bar.className).toContain("shadow-[var(--al-shadow-premium)]");

    const engineBadge = await screen.findByTestId("pipeline-engine-status");
    expect(engineBadge).toHaveAttribute("data-engine-ok", "true");
    expect(engineBadge).toHaveTextContent("Engine Ready");

    const judgementTile = screen.getByTestId("trust-kpi-judgement");
    expect(judgementTile).toHaveTextContent("Judgement Rate");
    expect(judgementTile).toHaveTextContent("95%");
    expect(judgementTile).toHaveTextContent("19/20 runs");

    const accuracyTile = screen.getByTestId("trust-kpi-accuracy");
    expect(accuracyTile).toHaveTextContent("Verified Accuracy");
    expect(accuracyTile).toHaveTextContent("75.5%");
    expect(accuracyTile).toHaveTextContent("9/12 5d calls");

    const reliabilityTile = screen.getByTestId("trust-kpi-reliability");
    expect(reliabilityTile).toHaveTextContent("Reliability");
    expect(reliabilityTile).toHaveTextContent("100%");
    expect(reliabilityTile).toHaveTextContent("20/20 clean");

    const visibleWords = (bar.textContent ?? "")
      .trim()
      .split(/\s+/)
      .filter((w) => w.length > 0);
    expect(visibleWords.length).toBeLessThan(45);
  });

  it("renders clean empty and pending micro-subtexts when no runs or scored calls exist", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        judgement_rate_pct: null,
        judged_runs: 0,
        completed_runs: 0,
        accuracy_pct: null,
        accuracy_correct: 0,
        accuracy_scored: 0,
        accuracy_pending: 5,
        reliability_pct: null,
        terminal_runs: 0,
        failed_runs: 0,
      }),
    );

    renderTrustBar();

    const judgementTile = await screen.findByTestId("trust-kpi-judgement");
    expect(judgementTile).toHaveTextContent("—");
    expect(judgementTile).toHaveTextContent("No runs yet");

    const accuracyTile = screen.getByTestId("trust-kpi-accuracy");
    expect(accuracyTile).toHaveTextContent("—");
    expect(accuracyTile).toHaveTextContent("5 pending");

    const reliabilityTile = screen.getByTestId("trust-kpi-reliability");
    expect(reliabilityTile).toHaveTextContent("—");
    expect(reliabilityTile).toHaveTextContent("No runs yet");
  });

  it("passes market prop through to fetchPipelineTrust and supports compact mode and className", async () => {
    const viewUs = renderTrustBar({
      market: "us",
      compact: true,
      className: "custom-trust-class",
    });

    const usBar = await screen.findByTestId("pipeline-trust-bar");
    expect(api.fetchPipelineTrust).toHaveBeenCalledWith("us");
    expect(usBar).toHaveAttribute("data-compact", "true");
    expect(usBar.className).toContain("custom-trust-class");
    viewUs.unmount();

    renderTrustBar({ market: "hk" });
    await screen.findByTestId("pipeline-trust-bar");
    expect(api.fetchPipelineTrust).toHaveBeenCalledWith("hk");
  });

  it("returns null gracefully when fetchPipelineTrust fails or is unavailable", async () => {
    vi.mocked(api.fetchPipelineTrust).mockRejectedValue(
      new Error("Backend unreachable"),
    );

    const { container } = renderTrustBar();
    await waitFor(() => {
      expect(api.fetchPipelineTrust).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByTestId("pipeline-trust-bar")).toBeNull();
    expect(container.firstChild).toBeNull();
  });

  it("renders Engine Offline badge with fix hint and /settings link with zero nested interactive elements", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({
        ok: false,
        category: "engine_offline",
        label: "Engine Offline",
        hint: "Start Ollama or switch provider.",
      }),
    );

    const { container } = renderTrustBar();

    const badge = await screen.findByTestId("pipeline-engine-status");
    expect(badge).toHaveAttribute("data-engine-ok", "false");
    expect(badge).toHaveTextContent("Engine Offline");
    expect(badge).toHaveTextContent("Start Ollama or switch provider.");

    const settingsLink = screen.getByRole("link", { name: "Settings" });
    expect(settingsLink).toHaveAttribute("href", "/settings");

    // Zero nested interactive elements (<a> inside <button> or <button> inside <a>)
    expect(container.querySelector("button a, a button, button button, a a")).toBeNull();
  });

  it("refreshes engine health on 1-click refresh button with force=true and plays tick cue", async () => {
    vi.mocked(api.fetchPipelineHealth)
      .mockResolvedValueOnce(
        makeHealth({
          ok: false,
          label: "Engine Offline",
          hint: "Start Ollama.",
        }),
      )
      .mockResolvedValueOnce(makeHealth({ ok: true, label: "Engine Ready", hint: "" }));

    renderTrustBar();

    const badge = await screen.findByTestId("pipeline-engine-status");
    expect(badge).toHaveTextContent("Engine Offline");

    const refreshBtn = screen.getByTestId("pipeline-health-refresh-btn");
    expect(refreshBtn).toHaveAttribute("aria-label", "Check engine health");

    fireEvent.click(refreshBtn);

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

  it("hides retry CTA and failure hint strip completely when failed_runs is 0", async () => {
    renderTrustBar();

    await screen.findByTestId("pipeline-trust-bar");
    expect(screen.queryByTestId("pipeline-trust-retry-btn")).toBeNull();
    expect(screen.queryByTestId("pipeline-trust-failure-hint")).toBeNull();
  });

  it("renders top failure cause strip, calm failed subtext, and brushed-gold Retry Failed CTA when failed_runs > 0", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        reliability_pct: 85,
        completed_runs: 17,
        terminal_runs: 20,
        failed_runs: 3,
        recent_failed_run_ids: ["fail-1", "fail-2", "fail-3"],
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

    renderTrustBar();

    const retryBtn = await screen.findByTestId("pipeline-trust-retry-btn");
    expect(retryBtn).toHaveTextContent("Retry Failed (3)");
    expect(retryBtn.className).toContain("al-print-hide");
    expect(retryBtn.className).toContain("print:hidden");
    expect(retryBtn.className).toContain("border-[var(--al-gold)]");
    expect(retryBtn.className).toContain("bg-[#fef9eb]");
    expect(retryBtn.className).toContain("text-[#7c5a00]");
    expect(retryBtn.className).toContain("dark:bg-[#241d0c]");
    expect(retryBtn.className).toContain("dark:text-[#f5d57a]");

    const reliabilityTile = screen.getByTestId("trust-kpi-reliability");
    expect(reliabilityTile).toHaveTextContent("85%");
    expect(reliabilityTile).toHaveTextContent("3 failed");

    const hintStrip = screen.getByTestId("pipeline-trust-failure-hint");
    expect(hintStrip).toHaveTextContent(
      "Top error: Engine offline (3) — Start Ollama or switch provider in Settings.",
    );
  });

  it("retries failed runs on click, invalidates runs & pipeline-trust, plays complete cue, and shows single-check emerald Retried feedback", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 3,
        recent_failed_run_ids: ["fail-1", "fail-2", "fail-3"],
        top_failures: [
          {
            category: "timeout",
            label: "Request timeout",
            count: 3,
            hint: "Retry when load drops.",
          },
        ],
      }),
    );

    const { queryClient } = renderTrustBar();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const retryBtn = await screen.findByTestId("pipeline-trust-retry-btn");
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(api.retryFailedPipelineRuns).toHaveBeenCalledWith({
        run_ids: ["fail-1", "fail-2", "fail-3"],
      });
    });

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("complete");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["runs"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["pipeline-trust"] });

    await waitFor(() => {
      expect(retryBtn).toHaveTextContent("Retried 3");
    });
    expect(retryBtn.className).toContain("emerald");
    expect(retryBtn.textContent).not.toContain("✓");
    expect(retryBtn.querySelectorAll("svg")).toHaveLength(1);
  });

  it("shows clean inline retry error message when retryFailedPipelineRuns rejects", async () => {
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 2,
        recent_failed_run_ids: ["fail-1", "fail-2"],
      }),
    );
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValue(
      new Error("Provider offline — start Ollama first."),
    );

    renderTrustBar();

    const retryBtn = await screen.findByTestId("pipeline-trust-retry-btn");
    fireEvent.click(retryBtn);

    const errorBanner = await screen.findByTestId("pipeline-trust-retry-error");
    expect(errorBanner).toHaveAttribute("role", "alert");
    expect(errorBanner).toHaveTextContent(
      "Provider offline — start Ollama first.",
    );
    expect(deskAudio.playDeskSound).not.toHaveBeenCalledWith("complete");
  });
});

describe("RunProgressDock 1-click failed-run recovery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 48,
    });
    vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
      retried_count: 2,
      skipped_count: 0,
      runs: [
        { run_id: "r-new-1", ticker: "NVDA", agent_id: 1, agent_name: "Supply Chain Analyst" },
        { run_id: "r-new-2", ticker: "0700.HK", agent_id: 1, agent_name: "Supply Chain Analyst" },
      ],
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("renders brushed-gold Retry Failed (N) button when failed runs exist and omits it when 0 runs failed", async () => {
    // 0 failed runs (all running) -> button omitted
    const nowIso = new Date().toISOString();
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        {
          run_id: "r-ok-1",
          ticker: "NVDA",
          sector_id: "ai_semiconductors",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "running",
          current_node: "analyze",
          error: null,
          created_at: nowIso,
          started_at: nowIso,
          finished_at: null,
          signal_card_id: null,
        },
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });
    const runningView = renderDock();
    await screen.findByTestId("run-progress-dock");
    expect(screen.queryByTestId("dock-retry-failed-btn")).toBeNull();
    runningView.unmount();

    // 2 failed runs -> button rendered with brushed-gold & print-hidden styling
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [makeFailedRun("r-fail-1", "NVDA"), makeFailedRun("r-fail-2", "0700.HK")],
      total: 2,
      page: 1,
      page_size: 48,
    });
    renderDock();
    const retryBtn = await screen.findByTestId("dock-retry-failed-btn");
    expect(retryBtn).toHaveTextContent("Retry Failed (2)");
    expect(retryBtn.className).toContain("al-print-hide");
    expect(retryBtn.className).toContain("print:hidden");
    expect(retryBtn.className).toContain("border-[var(--al-gold)]");
    expect(retryBtn.className).toContain("bg-[#fef9eb]");
    expect(retryBtn.className).toContain("text-[#7c5a00]");
    expect(retryBtn.className).toContain("dark:bg-[#241d0c]");
    expect(retryBtn.className).toContain("dark:text-[#f5d57a]");
  });

  it("retries failed runs from RunProgressDock, plays tick sound, invalidates runs, and shows single-check emerald feedback", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [makeFailedRun("r-fail-1", "NVDA"), makeFailedRun("r-fail-2", "0700.HK")],
      total: 2,
      page: 1,
      page_size: 48,
    });

    const { queryClient } = renderDock();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const retryBtn = await screen.findByTestId("dock-retry-failed-btn");
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(api.retryFailedPipelineRuns).toHaveBeenCalledWith({
        run_ids: ["r-fail-1", "r-fail-2"],
      });
    });
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["runs"] });

    const feedback = await screen.findByTestId("dock-retry-feedback");
    expect(feedback).toHaveTextContent("Retried 2 runs");
    expect(feedback.className).toContain("emerald");
    expect(feedback.textContent).not.toContain("✓");
    expect(feedback.querySelectorAll("svg")).toHaveLength(1);
  });

  it("displays clean inline error inside RunProgressDock when retry fails because provider is still offline", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [makeFailedRun("r-fail-offline", "NVDA")],
      total: 1,
      page: 1,
      page_size: 48,
    });
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValue(
      new Error("Ollama is offline — check Settings."),
    );

    renderDock();
    const retryBtn = await screen.findByTestId("dock-retry-failed-btn");
    fireEvent.click(retryBtn);

    const errBox = await screen.findByTestId("dock-retry-error");
    expect(errBox).toHaveAttribute("role", "alert");
    expect(errBox).toHaveTextContent("Ollama is offline — check Settings.");
  });
});

describe("Lifecycle cleanup and solid museum-editorial guardrails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(api.fetchPipelineTrust).mockResolvedValue(
      makeTrustSummary({
        failed_runs: 1,
        recent_failed_run_ids: ["fail-clean-1"],
      }),
    );
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
    vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
      retried_count: 1,
      skipped_count: 0,
      runs: [],
    });
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [makeFailedRun("fail-clean-1", "NVDA")],
      total: 1,
      page: 1,
      page_size: 48,
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("clears retry feedback timers cleanly on unmount in both PipelineTrustBar and RunProgressDock", async () => {
    // 1. PipelineTrustBar timer cleanup
    const trustView = renderTrustBar();
    const trustRetryBtn = await screen.findByTestId("pipeline-trust-retry-btn");
    vi.useFakeTimers();
    const trustClearSpy = vi.spyOn(globalThis, "clearTimeout");
    await act(async () => {
      fireEvent.click(trustRetryBtn);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(trustRetryBtn).toHaveTextContent("Retried 1");
    trustClearSpy.mockClear();
    trustView.unmount();
    expect(trustClearSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    }).not.toThrow();
    trustClearSpy.mockRestore();

    // 2. RunProgressDock timer cleanup
    vi.useRealTimers();
    const dockView = renderDock();
    const dockRetryBtn = await screen.findByTestId("dock-retry-failed-btn");
    vi.useFakeTimers();
    const dockClearSpy = vi.spyOn(globalThis, "clearTimeout");
    await act(async () => {
      fireEvent.click(dockRetryBtn);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByTestId("dock-retry-feedback")).toHaveTextContent("Retried 1 run");
    dockClearSpy.mockClear();
    dockView.unmount();
    expect(dockClearSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    }).not.toThrow();
    dockClearSpy.mockRestore();
  });

  it("enforces zero forbidden glass/blur tokens, mobile-safe classes, print hiding, and zero setState in useEffect", async () => {
    const forbiddenGlassToken = ["al", "glass"].join("-");
    const forbiddenBlurToken = ["backdrop", "blur"].join("-");

    const trustView = renderTrustBar();
    const bar = await screen.findByTestId("pipeline-trust-bar");
    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(trustView.container.innerHTML).not.toContain(forbiddenGlassToken);
    expect(trustView.container.innerHTML).not.toContain(forbiddenBlurToken);
    trustView.unmount();

    const dockView = renderDock();
    await screen.findByTestId("dock-retry-failed-btn");
    expect(dockView.container.innerHTML).not.toContain(forbiddenGlassToken);
    expect(dockView.container.innerHTML).not.toContain(forbiddenBlurToken);
    dockView.unmount();

    const trustSource = fs.readFileSync(
      path.resolve(__dirname, "../components/PipelineTrustBar.tsx"),
      "utf8",
    );
    const dockSource = fs.readFileSync(
      path.resolve(__dirname, "../components/RunProgressDock.tsx"),
      "utf8",
    );

    expect(trustSource).not.toContain(forbiddenGlassToken);
    expect(trustSource).not.toContain(forbiddenBlurToken);
    expect(dockSource).not.toContain(forbiddenGlassToken);
    expect(dockSource).not.toContain(forbiddenBlurToken);

    // Verify PipelineTrustBar never calls setState inside useEffect
    const effectBlocks = trustSource.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });
});
