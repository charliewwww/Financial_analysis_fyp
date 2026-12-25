/**
 * Cycle 197 — Track 197B (228th Vitest Suite):
 * Live Engine Health Preflight Banner + 1-Click `Retry Run` Stream Recovery
 * inside `PipelineRunner.tsx`.
 *
 * Covers:
 * - Pure helper `classifyClientPipelineError` across all 5 diagnosis buckets + edge cases
 * - Live `Engine Ready` / `Engine Offline` preflight bar inside `TriggerForm`
 *   (`pipeline-runner-health-bar`, `pipeline-runner-health-refresh`, Settings link,
 *   always-clickable `Run analysis`, silent error handling, partial-mock guard)
 * - 1-click `Retry Run` recovery inside `StreamView` (`pipeline-runner-error-hint`,
 *   `pipeline-runner-retry-btn`, `pipeline-runner-retry-error`, seamless replacement
 *   `activeRunId` stream switch, query invalidation, in-flight lock, partial-mock guard)
 * - Concise copy diet & strict calm-luxury Light/Dark, print, mobile 390x844, and
 *   no-nested-interactive / no-PII craft guards
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PipelineRunner,
  classifyClientPipelineError,
} from "@/components/PipelineRunner";
import * as deskAudio from "@/lib/desk-audio";
import type {
  PipelineHealthResponse,
  PipelineRun,
  RetryFailedRunsResponse,
  Sector,
} from "@/types/api";

const apiControl = vi.hoisted(() => ({
  exposeHealth: true,
  exposeRetry: true,
  fetchSectors: vi.fn(),
  triggerRun: vi.fn(),
  fetchRun: vi.fn(),
  sseStreamUrl: vi.fn((runId: string) => `/api/v1/runs/${runId}/stream`),
  fetchPipelineHealth: vi.fn(),
  retryFailedPipelineRuns: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      {...rest}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", () => ({
  get fetchSectors() {
    return apiControl.fetchSectors;
  },
  get triggerRun() {
    return apiControl.triggerRun;
  },
  get fetchRun() {
    return apiControl.fetchRun;
  },
  get sseStreamUrl() {
    return apiControl.sseStreamUrl;
  },
  get fetchPipelineHealth() {
    return apiControl.exposeHealth ? apiControl.fetchPipelineHealth : undefined;
  },
  get retryFailedPipelineRuns() {
    return apiControl.exposeRetry ? apiControl.retryFailedPipelineRuns : undefined;
  },
}));

vi.mock("@/lib/desk-audio", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/desk-audio")>("@/lib/desk-audio");
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  withCredentials: boolean;
  closed = false;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  private listeners = new Map<string, Set<(ev: MessageEvent) => void>>();

  constructor(url: string, init?: EventSourceInit) {
    this.url = url;
    this.withCredentials = Boolean(init?.withCredentials);
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (ev: MessageEvent) => void) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type)?.add(listener);
  }

  removeEventListener(type: string, listener: (ev: MessageEvent) => void) {
    this.listeners.get(type)?.delete(listener);
  }

  emit(type: string, payload: unknown) {
    const event = new MessageEvent(type, { data: JSON.stringify(payload) });
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }

  close() {
    this.closed = true;
  }
}

const SAMPLE_SECTORS: Sector[] = [
  {
    id: "ai_semiconductors",
    name: "AI & Semiconductors",
    tickers: ["NVDA", "AMD", "TSM"],
  },
];

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 28,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

function makeRun(overrides: Partial<PipelineRun> = {}): PipelineRun {
  return {
    run_id: "fail-run-1111",
    ticker: "NVDA",
    sector_id: "ai_semiconductors",
    status: "running",
    current_node: "analyze",
    error: null,
    created_at: "2026-06-01T10:00:00Z",
    started_at: "2026-06-01T10:00:02Z",
    finished_at: null,
    signal_card_id: null,
    node_executions: [],
    llm_prompt_tokens: 1200,
    llm_completion_tokens: 300,
    llm_model: "qwen3.5:9b",
    ...overrides,
  };
}

function makeRetryResponse(
  overrides: Partial<RetryFailedRunsResponse> = {},
): RetryFailedRunsResponse {
  return {
    retried_count: 1,
    skipped_count: 0,
    runs: [
      {
        run_id: "retry-run-2222",
        ticker: "NVDA",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
      },
    ],
    ...overrides,
  };
}

// ── 1. Pure helper: classifyClientPipelineError (6 tests) ────────────────────

describe("Cycle 197B — classifyClientPipelineError pure helper", () => {
  it("classifies provider offline, WinError 10061, Ollama, and connection errors as Engine offline", () => {
    const expected = {
      label: "Engine offline",
      hint: "Start Ollama or switch provider in Settings.",
    };
    expect(
      classifyClientPipelineError("[WinError 10061] No connection could be made"),
    ).toEqual(expected);
    expect(classifyClientPipelineError("Provider offline on port 11434")).toEqual(
      expected,
    );
    expect(classifyClientPipelineError("Ollama server unreachable")).toEqual(
      expected,
    );
    expect(classifyClientPipelineError("ECONNREFUSED connection refused")).toEqual(
      expected,
    );
    expect(classifyClientPipelineError("Lost network connection to host")).toEqual(
      expected,
    );
  });

  it("classifies 429, rate limit, quota, and overloaded errors as Rate limit", () => {
    const expected = {
      label: "Rate limit",
      hint: "Wait 30s or switch to a free/local model.",
    };
    expect(classifyClientPipelineError("HTTP 429 Too Many Requests")).toEqual(
      expected,
    );
    expect(classifyClientPipelineError("Rate limit hit on provider")).toEqual(
      expected,
    );
    expect(classifyClientPipelineError("Provider quota exceeded")).toEqual(
      expected,
    );
    expect(classifyClientPipelineError("Upstream model overloaded")).toEqual(
      expected,
    );
  });

  it("classifies 401, 403, API key, and unauthorized errors as Invalid API key", () => {
    const expected = {
      label: "Invalid API key",
      hint: "Verify your key in Settings.",
    };
    expect(classifyClientPipelineError("Error 401 Unauthorized")).toEqual(
      expected,
    );
    expect(classifyClientPipelineError("403 Forbidden for workspace")).toEqual(
      expected,
    );
    expect(classifyClientPipelineError("Missing or invalid api_key")).toEqual(
      expected,
    );
    expect(classifyClientPipelineError("API key rejected by upstream")).toEqual(
      expected,
    );
  });

  it("classifies timeout and timed out errors (including connection timed out) as Timeout", () => {
    const expected = {
      label: "Timeout",
      hint: "Retry or pick a faster model.",
    };
    expect(classifyClientPipelineError("Request timed out after 60s")).toEqual(
      expected,
    );
    expect(classifyClientPipelineError("LLM completion timeout")).toEqual(
      expected,
    );
    expect(classifyClientPipelineError("Connection timed out waiting for peer")).toEqual(
      expected,
    );
  });

  it("falls back to Run failed for null, undefined, empty, whitespace, and unknown messages", () => {
    const expected = {
      label: "Run failed",
      hint: "Retry or check Engine Health in Settings.",
    };
    expect(classifyClientPipelineError(null)).toEqual(expected);
    expect(classifyClientPipelineError(undefined)).toEqual(expected);
    expect(classifyClientPipelineError("")).toEqual(expected);
    expect(classifyClientPipelineError("   \n\t  ")).toEqual(expected);
    expect(classifyClientPipelineError("Unexpected schema mismatch")).toEqual(
      expected,
    );
  });

  it("handles mixed-case and multi-line messages cleanly", () => {
    expect(
      classifyClientPipelineError("TRACE:\n  OLLAMA daemon\n  OFFLINE"),
    ).toEqual({
      label: "Engine offline",
      hint: "Start Ollama or switch provider in Settings.",
    });
    expect(
      classifyClientPipelineError("Provider error\nCODE 429\nRATE-LIMIT"),
    ).toEqual({
      label: "Rate limit",
      hint: "Wait 30s or switch to a free/local model.",
    });
  });
});

// ── 2 & 3 & 4. PipelineRunner component tests (14 tests) ─────────────────────

describe("Cycle 197B — PipelineRunner Live Health Preflight & 1-Click Retry Run", () => {
  const originalEventSource = globalThis.EventSource;
  let activeQueryClients: QueryClient[] = [];

  function renderRunner(queryClient?: QueryClient) {
    const qc =
      queryClient ??
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: 0 },
          mutations: { retry: false },
        },
      });
    activeQueryClients.push(qc);
    return {
      queryClient: qc,
      ...render(
        <QueryClientProvider client={qc}>
          <PipelineRunner />
        </QueryClientProvider>,
      ),
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    apiControl.exposeHealth = true;
    apiControl.exposeRetry = true;
    MockEventSource.instances = [];
    (globalThis as unknown as { EventSource: typeof MockEventSource }).EventSource =
      MockEventSource;

    apiControl.fetchSectors.mockResolvedValue(SAMPLE_SECTORS);
    apiControl.fetchPipelineHealth.mockResolvedValue(makeHealth());
    apiControl.triggerRun.mockResolvedValue({
      run_id: "fail-run-1111",
      status: "pending",
      dry_run: false,
      agent_id: 1,
    });
    apiControl.fetchRun.mockResolvedValue(
      makeRun({
        run_id: "fail-run-1111",
        status: "failed",
        error: "[WinError 10061] Ollama connection refused",
      }),
    );
    apiControl.retryFailedPipelineRuns.mockResolvedValue(makeRetryResponse());
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
  });

  afterEach(() => {
    cleanup();
    for (const qc of activeQueryClients) {
      qc.clear();
    }
    activeQueryClients = [];
    (globalThis as unknown as { EventSource: typeof EventSource }).EventSource =
      originalEventSource;
    vi.restoreAllMocks();
  });

  async function launchRunFromForm() {
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));
    await screen.findByTestId("pipeline-runner-stream");
  }

  // Test 7
  it("renders solid emerald Engine Ready preflight bar with model badge and refresh button", async () => {
    renderRunner();

    const bar = await screen.findByTestId("pipeline-runner-health-bar");
    expect(apiControl.fetchPipelineHealth).toHaveBeenCalledWith(false);
    expect(bar).toHaveAttribute("data-engine-ok", "true");
    expect(bar).toHaveTextContent("Engine Ready");
    expect(bar.className).toContain("al-print-hide");
    expect(bar.className).toContain("print:hidden");
    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(bar.className).toContain("flex-wrap");
    expect(bar.className).toContain("bg-emerald-50");
    expect(bar.className).toContain("dark:bg-[#0f2922]");

    const modelBadge = screen.getByTestId("pipeline-runner-health-model");
    expect(modelBadge).toHaveTextContent("qwen3.5:9b");
    expect(screen.queryByTestId("pipeline-runner-health-settings")).toBeNull();

    const refreshBtn = screen.getByTestId("pipeline-runner-health-refresh");
    expect(refreshBtn).toHaveAttribute("aria-label", "Recheck engine health");
  });

  // Test 8
  it("renders solid rose Engine Offline preflight bar with concise hint, Settings link, and refresh button", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({
        ok: false,
        category: "provider_offline",
        label: "Engine Offline",
        hint: "Start Ollama or switch provider in Settings.",
      }),
    );

    renderRunner();

    const bar = await screen.findByTestId("pipeline-runner-health-bar");
    expect(bar).toHaveAttribute("data-engine-ok", "false");
    expect(bar).toHaveTextContent("Engine Offline");
    expect(bar).toHaveTextContent("Start Ollama or switch provider in Settings.");
    expect(bar.className).toContain("bg-rose-50");
    expect(bar.className).toContain("dark:bg-[#2c1419]");

    const settingsLink = screen.getByTestId("pipeline-runner-health-settings");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings");
    expect(settingsLink.closest("button")).toBeNull();

    expect(
      screen.getByTestId("pipeline-runner-health-refresh"),
    ).toBeInTheDocument();
  });

  // Test 9
  it("keeps Run analysis button clickable and submittable even when Engine Offline", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({
        ok: false,
        hint: "Ollama not reachable.",
      }),
    );

    renderRunner();

    await screen.findByTestId("pipeline-runner-health-bar");
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    const submitBtn = screen.getByRole("button", { name: /run analysis/i });
    expect(submitBtn).not.toBeDisabled();

    fireEvent.click(submitBtn);
    await waitFor(() =>
      expect(apiControl.triggerRun).toHaveBeenCalledWith({
        ticker: "NVDA",
        sector_id: "ai_semiconductors",
      }),
    );
  });

  // Test 10
  it("Recheck engine health button plays tick, forces fetchPipelineHealth(true), and updates Offline -> Ready", async () => {
    let resolveRefresh!: (value: PipelineHealthResponse) => void;
    apiControl.fetchPipelineHealth
      .mockResolvedValueOnce(
        makeHealth({
          ok: false,
          hint: "Start Ollama.",
        }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<PipelineHealthResponse>((resolve) => {
            resolveRefresh = resolve;
          }),
      );

    renderRunner();

    const bar = await screen.findByTestId("pipeline-runner-health-bar");
    expect(bar).toHaveAttribute("data-engine-ok", "false");
    vi.mocked(deskAudio.playDeskSound).mockClear();

    const refreshBtn = screen.getByTestId("pipeline-runner-health-refresh");
    fireEvent.click(refreshBtn);

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(apiControl.fetchPipelineHealth).toHaveBeenCalledWith(true);
    expect(refreshBtn).toBeDisabled();

    await act(async () => {
      resolveRefresh(makeHealth({ ok: true, model: "llama3.3:8b" }));
      await Promise.resolve();
    });

    await waitFor(() =>
      expect(
        screen.getByTestId("pipeline-runner-health-bar"),
      ).toHaveAttribute("data-engine-ok", "true"),
    );
    expect(screen.getByTestId("pipeline-runner-health-model")).toHaveTextContent(
      "llama3.3:8b",
    );
    expect(refreshBtn).not.toBeDisabled();
  });

  // Test 11
  it("handles fetchPipelineHealth rejections silently on initial load and preserves snapshot on refresh error", async () => {
    // Part A: Initial load rejection renders cleanly without health bar or crash
    apiControl.fetchPipelineHealth.mockRejectedValueOnce(
      new Error("Backend unreachable"),
    );
    renderRunner();

    await waitFor(() =>
      expect(apiControl.fetchPipelineHealth).toHaveBeenCalledWith(false),
    );
    expect(screen.queryByTestId("pipeline-runner-health-bar")).toBeNull();

    // Part B: Refresh failure preserves existing Ready snapshot
    cleanup();
    apiControl.fetchPipelineHealth
      .mockResolvedValueOnce(makeHealth({ ok: true, model: "qwen3.5:9b" }))
      .mockRejectedValueOnce(new Error("Transient timeout"));

    renderRunner();
    const bar = await screen.findByTestId("pipeline-runner-health-bar");
    expect(bar).toHaveAttribute("data-engine-ok", "true");

    fireEvent.click(screen.getByTestId("pipeline-runner-health-refresh"));

    await waitFor(() =>
      expect(
        screen.getByTestId("pipeline-runner-health-refresh"),
      ).not.toBeDisabled(),
    );
    expect(screen.getByTestId("pipeline-runner-health-bar")).toHaveAttribute(
      "data-engine-ok",
      "true",
    );
    expect(screen.getByTestId("pipeline-runner-health-model")).toHaveTextContent(
      "qwen3.5:9b",
    );
  });

  // Test 12
  it("guards safely when api.fetchPipelineHealth is missing in a partial mock", async () => {
    apiControl.exposeHealth = false;

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    expect(apiControl.fetchPipelineHealth).not.toHaveBeenCalled();
    expect(screen.queryByTestId("pipeline-runner-health-bar")).toBeNull();
    expect(
      screen.getByRole("button", { name: /run analysis/i }),
    ).not.toBeDisabled();
  });

  // Test 13
  it("shows classified diagnosis chip and brushed-gold Retry Run button only on failed runs, hiding them on running/completed", async () => {
    apiControl.fetchRun.mockResolvedValueOnce(
      makeRun({
        run_id: "fail-run-1111",
        status: "running",
        error: null,
      }),
    );

    renderRunner();
    await launchRunFromForm();

    // While running: neither diagnosis chip nor retry button renders
    expect(screen.queryByTestId("pipeline-runner-error-hint")).toBeNull();
    expect(screen.queryByTestId("pipeline-runner-retry-btn")).toBeNull();

    // Transition to failed via SSE pipeline_failed event
    const es = MockEventSource.instances[MockEventSource.instances.length - 1];
    apiControl.fetchRun.mockResolvedValue(
      makeRun({
        run_id: "fail-run-1111",
        status: "failed",
        error: "HTTP 429 rate limit exceeded",
      }),
    );

    act(() => {
      es.emit("pipeline_failed", {
        event: "pipeline_failed",
        data: { message: "HTTP 429 rate limit exceeded" },
      });
    });

    const hint = await screen.findByTestId("pipeline-runner-error-hint");
    expect(hint).toHaveTextContent("Rate limit");
    expect(hint).toHaveTextContent("Wait 30s or switch to a free/local model.");

    const retryBtn = screen.getByTestId("pipeline-runner-retry-btn");
    expect(retryBtn).toHaveTextContent("Retry Run");
    expect(retryBtn.className).toContain("al-print-hide");
    expect(retryBtn.className).toContain("print:hidden");
    expect(retryBtn.className).toContain("border-[var(--al-gold)]");
    expect(retryBtn.className).toContain("bg-[#fef9eb]");
    expect(retryBtn.className).toContain("text-[#7c5a00]");
    expect(retryBtn.className).toContain("dark:bg-[#241d0c]");
    expect(retryBtn.className).toContain("dark:text-[#f5d57a]");
    expect(retryBtn.querySelectorAll("svg")).toHaveLength(1);
  });

  // Test 14
  it("Retry Run calls retryFailedPipelineRuns, plays tick, invalidates runs & pipeline-trust, and streams replacement run_id", async () => {
    apiControl.fetchRun.mockImplementation(async (runId: string) => {
      if (runId === "retry-run-2222") {
        return makeRun({
          run_id: "retry-run-2222",
          status: "running",
          current_node: "fetch",
          error: null,
        });
      }
      return makeRun({
        run_id: "fail-run-1111",
        status: "failed",
        error: "[WinError 10061] No connection could be made",
      });
    });

    const { queryClient } = renderRunner();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    await launchRunFromForm();

    const retryBtn = await screen.findByTestId("pipeline-runner-retry-btn");
    const firstEs = MockEventSource.instances[MockEventSource.instances.length - 1];
    vi.mocked(deskAudio.playDeskSound).mockClear();

    await act(async () => {
      fireEvent.click(retryBtn);
      await Promise.resolve();
    });

    expect(apiControl.retryFailedPipelineRuns).toHaveBeenCalledWith({
      run_ids: ["fail-run-1111"],
    });
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["runs"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["pipeline-trust"] });

    // Active stream switched seamlessly to replacement run_id
    await waitFor(() =>
      expect(screen.getByText("retry-run-2222")).toBeInTheDocument(),
    );
    expect(firstEs.closed).toBe(true);
    const nextEs = MockEventSource.instances[MockEventSource.instances.length - 1];
    expect(nextEs.url).toBe("/api/v1/runs/retry-run-2222/stream");

    // Failed run remains reachable in Session runs history
    const sessionRuns = screen.getByTestId("pipeline-runner-session-runs");
    expect(
      within(sessionRuns).getByRole("button", { name: "fail-run" }),
    ).toBeInTheDocument();
  });

  // Test 15
  it("shows clean inline pipeline-runner-retry-error alert without throwing when retryFailedPipelineRuns rejects", async () => {
    apiControl.retryFailedPipelineRuns.mockRejectedValueOnce(
      new Error("Provider still offline"),
    );

    renderRunner();
    await launchRunFromForm();

    const retryBtn = await screen.findByTestId("pipeline-runner-retry-btn");
    fireEvent.click(retryBtn);

    const errAlert = await screen.findByTestId("pipeline-runner-retry-error");
    expect(errAlert).toHaveAttribute("role", "alert");
    expect(errAlert).toHaveTextContent("Provider still offline");
    expect(screen.getByText("fail-run-1111")).toBeInTheDocument();
  });

  // Test 16
  it("shows clean inline retry error without switching stream when retry response has empty runs array", async () => {
    apiControl.retryFailedPipelineRuns.mockResolvedValueOnce(
      makeRetryResponse({ retried_count: 0, skipped_count: 1, runs: [] }),
    );

    renderRunner();
    await launchRunFromForm();

    const retryBtn = await screen.findByTestId("pipeline-runner-retry-btn");
    fireEvent.click(retryBtn);

    const errAlert = await screen.findByTestId("pipeline-runner-retry-error");
    expect(errAlert).toHaveTextContent(/no replacement run queued/i);
    expect(screen.getByText("fail-run-1111")).toBeInTheDocument();
  });

  // Test 17
  it("locks Retry Run while in-flight and handles missing retryFailedPipelineRuns export safely", async () => {
    // Part A: In-flight lock prevents double submit
    let resolveRetry!: (value: RetryFailedRunsResponse) => void;
    apiControl.retryFailedPipelineRuns.mockImplementationOnce(
      () =>
        new Promise<RetryFailedRunsResponse>((resolve) => {
          resolveRetry = resolve;
        }),
    );

    renderRunner();
    await launchRunFromForm();

    const retryBtn = await screen.findByTestId("pipeline-runner-retry-btn");
    fireEvent.click(retryBtn);
    fireEvent.click(retryBtn);

    expect(apiControl.retryFailedPipelineRuns).toHaveBeenCalledTimes(1);
    expect(retryBtn).toBeDisabled();
    expect(retryBtn).toHaveTextContent("Retrying…");

    await act(async () => {
      resolveRetry(makeRetryResponse());
      await Promise.resolve();
    });

    // Part B: Missing export in partial mock fails gracefully without throwing
    cleanup();
    apiControl.exposeRetry = false;
    renderRunner();
    await launchRunFromForm();

    const guardedRetryBtn = await screen.findByTestId("pipeline-runner-retry-btn");
    fireEvent.click(guardedRetryBtn);

    const unavailableAlert = await screen.findByTestId(
      "pipeline-runner-retry-error",
    );
    expect(unavailableAlert).toHaveTextContent(/retry is unavailable/i);
  });

  // Test 18
  it("renders fallback Run failed diagnosis chip and Retry Run button even when failed run error is null", async () => {
    apiControl.fetchRun.mockResolvedValueOnce(
      makeRun({
        run_id: "fail-run-1111",
        status: "failed",
        error: null,
      }),
    );

    renderRunner();
    await launchRunFromForm();

    const hint = await screen.findByTestId("pipeline-runner-error-hint");
    expect(hint).toHaveTextContent("Run failed");
    expect(hint).toHaveTextContent("Retry or check Engine Health in Settings.");
    expect(screen.getByTestId("pipeline-runner-retry-btn")).toBeInTheDocument();
    expect(screen.queryByTestId("pipeline-runner-run-error")).toBeNull();
  });

  // Test 19
  it("enforces concise 4-8 word copy diet across CardDescriptions and helper labels", async () => {
    renderRunner();
    await launchRunFromForm();

    const triggerDesc = screen.getByText(
      "Queue a ticker run and stream stages live.",
    );
    const streamDesc = screen.getByText(
      "Live stage stream with automatic polling fallback.",
    );
    const topologyNote = screen.getByText("7 stages: intake to report");
    const emptyEventsNote = screen.getByText("Waiting for first node event.");

    for (const el of [triggerDesc, streamDesc, topologyNote, emptyEventsNote]) {
      const words = (el.textContent ?? "").trim().split(/\s+/).filter(Boolean);
      expect(words.length).toBeGreaterThanOrEqual(4);
      expect(words.length).toBeLessThanOrEqual(8);
    }
  });

  // Test 20
  it("enforces zero .al-glass, zero backdrop-blur, mobile-safe classes, zero nested interactive controls, and zero local paths", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({
        ok: false,
        hint: "Start Ollama or switch provider in Settings.",
      }),
    );
    apiControl.retryFailedPipelineRuns.mockRejectedValueOnce(
      new Error("Engine offline"),
    );

    const { container } = renderRunner();
    await screen.findByTestId("pipeline-runner-health-bar");
    await launchRunFromForm();

    const retryBtn = await screen.findByTestId("pipeline-runner-retry-btn");
    fireEvent.click(retryBtn);
    await screen.findByTestId("pipeline-runner-retry-error");

    // DOM craft & mobile guards
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");
    expect(container.innerHTML).not.toContain("bg-background/50");
    expect(container.innerHTML).not.toContain("bg-background/60");
    expect(container.innerHTML).not.toContain("text-amber-100");
    expect(container.textContent).not.toContain("✓✓");
    expect(
      container.querySelectorAll("button a, a button, button button, a a"),
    ).toHaveLength(0);

    const healthBar = screen.getByTestId("pipeline-runner-health-bar");
    const errorHint = screen.getByTestId("pipeline-runner-error-hint");
    for (const node of [healthBar, errorHint]) {
      expect(node.className).toContain("min-w-0");
      expect(node.className).toContain("max-w-full");
      expect(node.className).toContain("flex-wrap");
    }

    // Source guards
    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/PipelineRunner.tsx"),
      "utf8",
    );
    expect(source).not.toContain("al-glass");
    expect(source).not.toContain("backdrop-blur");
    expect(source).not.toContain("bg-background/50");
    expect(source).not.toContain("bg-background/60");
    expect(source).not.toContain("text-amber-100");
    expect(source).not.toContain("bg-blue-");
    expect(source).not.toContain("text-blue-");
    expect(source).not.toContain("border-blue-");
    expect(source).not.toMatch(/C:[\\/]+Users[\\/]+/i);
  });
});
