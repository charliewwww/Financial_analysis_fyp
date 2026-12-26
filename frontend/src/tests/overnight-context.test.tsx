/**
 * Track 156A — 112th Vitest Suite:
 * OvernightContext pure helpers (ticker dedup & terminal status detection),
 * provider lifecycle, sequential fanout polling, cycleDelayMs guards, error
 * resilience, Stop control, localStorage reload resume, and unmount cancellation.
 */

import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  OVERNIGHT_DEFAULT_CYCLE_DELAY_MS,
  OvernightProvider,
  isTerminalRunStatus,
  normalizeOvernightTickers,
  useOvernight,
  type OvernightConfig,
} from "@/components/overnight/OvernightContext";
import type {
  PipelineRun,
  RunFanoutRequest,
  RunFanoutResponse,
  RunStatus,
} from "@/types/api";

const STORAGE_KEY = "marketpulse-overnight";

const { mockTriggerBoardRun, mockFetchRun } = vi.hoisted(() => ({
  mockTriggerBoardRun:
    vi.fn<(body: RunFanoutRequest) => Promise<RunFanoutResponse>>(),
  mockFetchRun: vi.fn<(runId: string) => Promise<PipelineRun>>(),
}));

vi.mock("@/lib/api", () => ({
  triggerBoardRun: mockTriggerBoardRun,
  fetchRun: mockFetchRun,
}));

function makeFanoutResponse(
  ticker: string,
  runIds: string[],
): RunFanoutResponse {
  return {
    ticker,
    sector_id: "ai_semiconductors",
    dry_run: false,
    runs: runIds.map((runId, idx) => ({
      run_id: runId,
      agent_id: idx + 1,
      agent_name: `Analyst ${idx + 1}`,
      status: "pending",
    })),
  };
}

function makePipelineRun(
  runId: string,
  status: RunStatus,
  ticker = "NVDA",
): PipelineRun {
  return {
    run_id: runId,
    ticker,
    sector_id: "ai_semiconductors",
    agent_id: 1,
    agent_name: "Analyst 1",
    status,
    current_node: status === "completed" ? null : "analyst",
    error: status === "failed" ? "Upstream failure" : null,
    created_at: "2026-06-01T00:00:00Z",
    started_at: "2026-06-01T00:00:01Z",
    finished_at:
      status === "completed" || status === "failed"
        ? "2026-06-01T00:00:10Z"
        : null,
    signal_card_id: status === "completed" ? 42 : null,
    node_executions: [],
  };
}

function createHarness() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <OvernightProvider>{children}</OvernightProvider>
      </QueryClientProvider>
    );
  }

  return { queryClient, invalidateSpy, Wrapper };
}

async function flushMicrotasks(rounds = 4): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await Promise.resolve();
  }
}

beforeEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  mockTriggerBoardRun.mockReset();
  mockFetchRun.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  vi.restoreAllMocks();
});

// ── 1. Pure helper: normalizeOvernightTickers ────────────────────────────────

describe("normalizeOvernightTickers", () => {
  it("trims whitespace, uppercases tickers, and deduplicates while preserving first-seen order", () => {
    expect(
      normalizeOvernightTickers([
        "nvda",
        "NVDA",
        " 0700.hk ",
        "aapl",
        "0700.HK",
        "  nvda\t",
      ]),
    ).toEqual(["NVDA", "0700.HK", "AAPL"]);
  });

  it("ignores empty and whitespace-only entries and returns [] when nothing valid remains", () => {
    expect(normalizeOvernightTickers([])).toEqual([]);
    expect(normalizeOvernightTickers(["", "   ", "\t\n"])).toEqual([]);
    expect(normalizeOvernightTickers(["", " msft ", "   ", "MSFT"])).toEqual([
      "MSFT",
    ]);
  });

  it("preserves international suffixes without mutating the source array", () => {
    const input = [" 9988.hk ", "7203.t", "azn.l", "btc-usd"] as const;
    const snapshot = [...input];

    expect(normalizeOvernightTickers(input)).toEqual([
      "9988.HK",
      "7203.T",
      "AZN.L",
      "BTC-USD",
    ]);
    expect([...input]).toEqual(snapshot);
  });
});

// ── 2. Pure helper: isTerminalRunStatus ──────────────────────────────────────

describe("isTerminalRunStatus", () => {
  it("returns true for completed and failed across case and whitespace variations", () => {
    expect(isTerminalRunStatus("completed")).toBe(true);
    expect(isTerminalRunStatus("failed")).toBe(true);
    expect(isTerminalRunStatus("COMPLETED")).toBe(true);
    expect(isTerminalRunStatus("FAILED")).toBe(true);
    expect(isTerminalRunStatus("  Completed \t")).toBe(true);
    expect(isTerminalRunStatus(" Failed ")).toBe(true);
  });

  it("returns false for non-terminal and blank statuses", () => {
    expect(isTerminalRunStatus("running")).toBe(false);
    expect(isTerminalRunStatus("pending")).toBe(false);
    expect(isTerminalRunStatus("queued")).toBe(false);
    expect(isTerminalRunStatus("")).toBe(false);
    expect(isTerminalRunStatus("   ")).toBe(false);
  });
});

// ── 3. useOvernight() guard & initial state ──────────────────────────────────

describe("useOvernight() context contract", () => {
  it("throws a descriptive error when called outside <OvernightProvider>", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => renderHook(() => useOvernight())).toThrow(
      "useOvernight must be used within an OvernightProvider",
    );

    errorSpy.mockRestore();
  });

  it("exposes idle initial status and expected default cycle delay constant", () => {
    const { Wrapper } = createHarness();
    const { result } = renderHook(() => useOvernight(), { wrapper: Wrapper });

    expect(OVERNIGHT_DEFAULT_CYCLE_DELAY_MS).toBe(30_000);
    expect(result.current.status).toEqual({
      running: false,
      mode: null,
      label: null,
      tickers: [],
      currentTicker: null,
      currentIndex: 0,
      cycle: 0,
      completedRuns: 0,
      failedRuns: 0,
      startedAt: null,
      lastError: null,
    });
  });
});

// ── 4. start(), sequential polling, dedup, cycleDelayMs guards & loop mode ───

describe("<OvernightProvider> execution, dedup, guards, and polling", () => {
  it("runs once mode end-to-end: deduplicates, persists, polls sequentially, tracks completed/failed counts, invalidates queries, and clears storage", async () => {
    vi.useFakeTimers();
    const { Wrapper, invalidateSpy } = createHarness();

    mockTriggerBoardRun.mockImplementation(async (body) => {
      if (body.ticker === "NVDA") {
        return makeFanoutResponse("NVDA", ["run-nvda-1", "run-nvda-2"]);
      }
      return makeFanoutResponse("0700.HK", ["run-hk-1"]);
    });

    const pollCounts: Record<string, number> = {};
    mockFetchRun.mockImplementation(async (runId) => {
      pollCounts[runId] = (pollCounts[runId] ?? 0) + 1;
      if (runId === "run-nvda-1") {
        return makePipelineRun(
          runId,
          pollCounts[runId] === 1 ? "running" : "completed",
          "NVDA",
        );
      }
      if (runId === "run-nvda-2") {
        return makePipelineRun(runId, "failed", "NVDA");
      }
      return makePipelineRun(runId, "completed", "0700.HK");
    });

    const { result } = renderHook(() => useOvernight(), { wrapper: Wrapper });

    await act(async () => {
      result.current.start({
        mode: "once",
        tickers: ["nvda", "NVDA", " 0700.hk ", "   "],
        agentIds: [1, 2],
        model: "gpt-4.1-mini",
        cycleDelayMs: 5_000,
        label: "US + HK Single Pass",
      });
      await flushMicrotasks();
    });

    // Persisted immediately with deduplicated tickers
    const persistedRaw = localStorage.getItem(STORAGE_KEY);
    expect(persistedRaw).not.toBeNull();
    const persisted = JSON.parse(persistedRaw!) as {
      config: OvernightConfig;
      startedAt: number;
    };
    expect(persisted.config.tickers).toEqual(["NVDA", "0700.HK"]);
    expect(persisted.config.cycleDelayMs).toBe(5_000);
    expect(typeof persisted.startedAt).toBe("number");

    // Sequential: only NVDA launched so far, 0700.HK waits for NVDA runs
    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(1);
    expect(mockTriggerBoardRun).toHaveBeenNthCalledWith(1, {
      ticker: "NVDA",
      agent_ids: [1, 2],
      model: "gpt-4.1-mini",
    });
    expect(result.current.status.running).toBe(true);
    expect(result.current.status.label).toBe("US + HK Single Pass");
    expect(result.current.status.tickers).toEqual(["NVDA", "0700.HK"]);
    expect(result.current.status.currentTicker).toBe("NVDA");
    expect(result.current.status.currentIndex).toBe(0);
    expect(result.current.status.cycle).toBe(1);

    // Poll 1 (4s): run-nvda-1 still running, run-nvda-2 failed
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_000);
      await flushMicrotasks();
    });
    expect(result.current.status.completedRuns).toBe(0);
    expect(result.current.status.failedRuns).toBe(1);
    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(1);

    // Poll 2 (8s): run-nvda-1 completes -> invalidates runs & signals -> launches 0700.HK
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_000);
      await flushMicrotasks();
    });
    expect(result.current.status.completedRuns).toBe(1);
    expect(result.current.status.failedRuns).toBe(1);
    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(2);
    expect(mockTriggerBoardRun).toHaveBeenNthCalledWith(2, {
      ticker: "0700.HK",
      agent_ids: [1, 2],
      model: "gpt-4.1-mini",
    });
    expect(result.current.status.currentTicker).toBe("0700.HK");
    expect(result.current.status.currentIndex).toBe(1);

    // Poll 3 (12s): run-hk-1 completes -> session finishes, clears localStorage
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_000);
      await flushMicrotasks();
    });

    expect(result.current.status.running).toBe(false);
    expect(result.current.status.currentTicker).toBeNull();
    expect(result.current.status.completedRuns).toBe(2);
    expect(result.current.status.failedRuns).toBe(1);
    expect(result.current.status.lastError).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["runs"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["signals"] });
  });

  it("ignores empty or blank-only ticker lists without persisting or triggering runs", async () => {
    const { Wrapper } = createHarness();
    const { result } = renderHook(() => useOvernight(), { wrapper: Wrapper });

    await act(async () => {
      result.current.start({
        mode: "once",
        tickers: ["", "   ", "\t"],
        cycleDelayMs: 1_000,
      });
      await flushMicrotasks();
    });

    expect(mockTriggerBoardRun).not.toHaveBeenCalled();
    expect(result.current.status.running).toBe(false);
    expect(result.current.status.tickers).toEqual([]);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("ignores duplicate start() calls while an overnight session is already active", async () => {
    vi.useFakeTimers();
    const { Wrapper } = createHarness();

    let resolveNvda!: (value: RunFanoutResponse) => void;
    mockTriggerBoardRun.mockImplementationOnce(
      () =>
        new Promise<RunFanoutResponse>((resolve) => {
          resolveNvda = resolve;
        }),
    );
    mockFetchRun.mockResolvedValue(makePipelineRun("r-1", "completed", "NVDA"));

    const { result } = renderHook(() => useOvernight(), { wrapper: Wrapper });

    await act(async () => {
      result.current.start({
        mode: "once",
        tickers: ["NVDA"],
        cycleDelayMs: 1_000,
        label: "First Session",
      });
      // Duplicate call while active must be ignored
      result.current.start({
        mode: "loop",
        tickers: ["MSFT", "AAPL"],
        cycleDelayMs: 500,
        label: "Ignored Duplicate",
      });
      await flushMicrotasks();
    });

    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(1);
    expect(mockTriggerBoardRun).toHaveBeenCalledWith({
      ticker: "NVDA",
      agent_ids: undefined,
      model: undefined,
    });
    expect(result.current.status.label).toBe("First Session");
    expect(result.current.status.tickers).toEqual(["NVDA"]);

    // Cleanly finish the first session
    await act(async () => {
      resolveNvda(makeFanoutResponse("NVDA", ["r-1"]));
      await flushMicrotasks();
      await vi.advanceTimersByTimeAsync(4_000);
      await flushMicrotasks();
    });

    expect(result.current.status.running).toBe(false);
    expect(result.current.status.completedRuns).toBe(1);
  });

  it("guards negative and non-finite cycleDelayMs values to OVERNIGHT_DEFAULT_CYCLE_DELAY_MS while allowing 0", async () => {
    vi.useFakeTimers();
    const { Wrapper } = createHarness();

    mockTriggerBoardRun.mockImplementation(async (body) =>
      makeFanoutResponse(body.ticker, []),
    );

    const { result } = renderHook(() => useOvernight(), { wrapper: Wrapper });

    // Negative cycleDelayMs -> clamped to default 30_000ms
    await act(async () => {
      result.current.start({
        mode: "loop",
        tickers: ["NVDA"],
        cycleDelayMs: -500,
      });
      await flushMicrotasks();
    });

    const persistedNegative = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as {
      config: OvernightConfig;
    };
    expect(persistedNegative.config.cycleDelayMs).toBe(
      OVERNIGHT_DEFAULT_CYCLE_DELAY_MS,
    );

    act(() => {
      result.current.stop();
    });
    await act(async () => {
      await flushMicrotasks();
    });

    // NaN / Infinity -> clamped to default 30_000ms
    await act(async () => {
      result.current.start({
        mode: "loop",
        tickers: ["AAPL"],
        cycleDelayMs: Number.NaN,
      });
      await flushMicrotasks();
    });

    const persistedNaN = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as {
      config: OvernightConfig;
    };
    expect(persistedNaN.config.cycleDelayMs).toBe(
      OVERNIGHT_DEFAULT_CYCLE_DELAY_MS,
    );

    act(() => {
      result.current.stop();
    });
    await act(async () => {
      await flushMicrotasks();
    });

    // 0 is finite and >= 0 -> preserved verbatim
    let resolveZero!: (value: RunFanoutResponse) => void;
    mockTriggerBoardRun.mockImplementationOnce(
      () =>
        new Promise<RunFanoutResponse>((resolve) => {
          resolveZero = resolve;
        }),
    );

    await act(async () => {
      result.current.start({
        mode: "once",
        tickers: ["MSFT"],
        cycleDelayMs: 0,
      });
      await flushMicrotasks();
    });

    const persistedZero = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as {
      config: OvernightConfig;
    };
    expect(persistedZero.config.cycleDelayMs).toBe(0);

    await act(async () => {
      resolveZero(makeFanoutResponse("MSFT", []));
      await flushMicrotasks();
    });
    expect(result.current.status.running).toBe(false);
  });

  it("retries transient fetchRun poll errors until the run reaches a terminal status", async () => {
    vi.useFakeTimers();
    const { Wrapper } = createHarness();

    mockTriggerBoardRun.mockResolvedValueOnce(
      makeFanoutResponse("NVDA", ["run-retry-1"]),
    );
    mockFetchRun
      .mockRejectedValueOnce(new Error("Temporary 502"))
      .mockResolvedValueOnce(makePipelineRun("run-retry-1", "completed", "NVDA"));

    const { result } = renderHook(() => useOvernight(), { wrapper: Wrapper });

    await act(async () => {
      result.current.start({
        mode: "once",
        tickers: ["NVDA"],
        cycleDelayMs: 1_000,
      });
      await flushMicrotasks();
    });

    // First poll throws -> keeps running and stays pending
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_000);
      await flushMicrotasks();
    });
    expect(result.current.status.running).toBe(true);
    expect(result.current.status.completedRuns).toBe(0);

    // Second poll succeeds -> completes cleanly
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_000);
      await flushMicrotasks();
    });
    expect(result.current.status.running).toBe(false);
    expect(result.current.status.completedRuns).toBe(1);
    expect(result.current.status.failedRuns).toBe(0);
  });

  it("cycles repeatedly in loop mode after cycleDelayMs until stopped", async () => {
    vi.useFakeTimers();
    const { Wrapper } = createHarness();

    let launchCount = 0;
    mockTriggerBoardRun.mockImplementation(async (body) => {
      launchCount += 1;
      return makeFanoutResponse(body.ticker, [`loop-run-${launchCount}`]);
    });
    mockFetchRun.mockImplementation(async (runId) =>
      makePipelineRun(runId, "completed", "NVDA"),
    );

    const { result } = renderHook(() => useOvernight(), { wrapper: Wrapper });

    await act(async () => {
      result.current.start({
        mode: "loop",
        tickers: ["NVDA"],
        cycleDelayMs: 2_000,
      });
      await flushMicrotasks();
    });

    // Cycle 1 completes after 4s poll
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_000);
      await flushMicrotasks();
    });
    expect(result.current.status.running).toBe(true);
    expect(result.current.status.cycle).toBe(1);
    expect(result.current.status.completedRuns).toBe(1);
    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(1);

    // Waiting 1s (< 2s cycleDelayMs) has not started cycle 2 yet
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
      await flushMicrotasks();
    });
    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(1);

    // Waiting another 1s (total 2s cycleDelayMs) starts cycle 2
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
      await flushMicrotasks();
    });
    expect(result.current.status.cycle).toBe(2);
    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(2);

    // Stop cleanly halts loop
    await act(async () => {
      result.current.stop();
      await flushMicrotasks();
    });
    expect(result.current.status.running).toBe(false);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

// ── 5. Error resilience & stop() control ─────────────────────────────────────

describe("<OvernightProvider> error resilience and stop()", () => {
  it("records lastError on triggerBoardRun rejection and continues to the next ticker without crashing", async () => {
    vi.useFakeTimers();
    const { Wrapper } = createHarness();

    mockTriggerBoardRun
      .mockRejectedValueOnce(new Error("Rate limit exceeded"))
      .mockRejectedValueOnce("non-error failure")
      .mockResolvedValueOnce(makeFanoutResponse("0700.HK", ["run-hk-ok"]));
    mockFetchRun.mockResolvedValueOnce(
      makePipelineRun("run-hk-ok", "completed", "0700.HK"),
    );

    const { result } = renderHook(() => useOvernight(), { wrapper: Wrapper });

    await act(async () => {
      result.current.start({
        mode: "once",
        tickers: ["NVDA", "MSFT", "0700.HK"],
        cycleDelayMs: 1_000,
      });
      await flushMicrotasks();
    });

    // Both failed tickers recorded lastError (the second with fallback string) and loop moved to 0700.HK
    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(3);
    expect(result.current.status.lastError).toBe("Failed to launch MSFT.");
    expect(result.current.status.currentTicker).toBe("0700.HK");

    // Finish polling 0700.HK
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_000);
      await flushMicrotasks();
    });

    expect(result.current.status.running).toBe(false);
    expect(result.current.status.completedRuns).toBe(1);
    expect(result.current.status.lastError).toBe("Failed to launch MSFT.");
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("stop() immediately sets running: false, clears localStorage, and prevents further ticker launches", async () => {
    vi.useFakeTimers();
    const { Wrapper } = createHarness();

    mockTriggerBoardRun.mockResolvedValue(
      makeFanoutResponse("NVDA", ["run-stop-1"]),
    );
    mockFetchRun.mockResolvedValue(
      makePipelineRun("run-stop-1", "running", "NVDA"),
    );

    const { result } = renderHook(() => useOvernight(), { wrapper: Wrapper });

    await act(async () => {
      result.current.start({
        mode: "once",
        tickers: ["NVDA", "AAPL", "MSFT"],
        cycleDelayMs: 1_000,
      });
      await flushMicrotasks();
    });

    expect(result.current.status.running).toBe(true);
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull();
    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(1);

    // Stop mid-wait before polling finishes or AAPL/MSFT launch
    act(() => {
      result.current.stop();
    });

    expect(result.current.status.running).toBe(false);
    expect(result.current.status.currentTicker).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

    // Advancing time triggers zero further polls or ticker launches
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
      await flushMicrotasks();
    });

    expect(mockFetchRun).not.toHaveBeenCalled();
    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(1);
  });
});

// ── 6. Reload resume from localStorage & clean unmount cancellation ──────────

describe("<OvernightProvider> reload resume and unmount cancellation", () => {
  it("auto-resumes a pre-populated valid localStorage session on mount with normalized deduplicated tickers and guarded cycleDelayMs", async () => {
    vi.useFakeTimers();
    const startedAt = 1_750_000_000_000;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        config: {
          mode: "once",
          tickers: ["nvda", "NVDA", " 0700.hk ", "  "],
          cycleDelayMs: -100,
          label: "Resumed Night Sweep",
        },
        startedAt,
      }),
    );

    mockTriggerBoardRun.mockImplementation(async (body) =>
      makeFanoutResponse(body.ticker, [`resumed-${body.ticker}`]),
    );
    mockFetchRun.mockImplementation(async (runId) =>
      makePipelineRun(runId, "completed"),
    );

    const { Wrapper } = createHarness();
    const { result } = renderHook(() => useOvernight(), { wrapper: Wrapper });

    // Microtask resume runs cleanly after mount
    await act(async () => {
      await flushMicrotasks();
    });

    expect(result.current.status.running).toBe(true);
    expect(result.current.status.label).toBe("Resumed Night Sweep");
    expect(result.current.status.startedAt).toBe(startedAt);
    expect(result.current.status.tickers).toEqual(["NVDA", "0700.HK"]);
    expect(result.current.status.currentTicker).toBe("NVDA");
    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(1);

    // Re-persisted config reflects deduplicated tickers + default cycleDelayMs
    const persisted = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as {
      config: OvernightConfig;
    };
    expect(persisted.config.tickers).toEqual(["NVDA", "0700.HK"]);
    expect(persisted.config.cycleDelayMs).toBe(
      OVERNIGHT_DEFAULT_CYCLE_DELAY_MS,
    );

    // Finish both deduplicated tickers
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_000);
      await flushMicrotasks();
      await vi.advanceTimersByTimeAsync(4_000);
      await flushMicrotasks();
    });

    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(2);
    expect(result.current.status.running).toBe(false);
    expect(result.current.status.completedRuns).toBe(2);
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("safely ignores and removes malformed JSON or empty ticker arrays in localStorage on mount", async () => {
    // Case A: malformed JSON
    localStorage.setItem(STORAGE_KEY, "{broken-json");
    const harnessA = createHarness();
    const viewA = renderHook(() => useOvernight(), {
      wrapper: harnessA.Wrapper,
    });

    await act(async () => {
      await flushMicrotasks();
    });

    expect(viewA.result.current.status.running).toBe(false);
    expect(mockTriggerBoardRun).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    viewA.unmount();

    // Case B: valid JSON with empty / blank-only ticker array
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        config: { mode: "once", tickers: ["", "   "], cycleDelayMs: 5_000 },
        startedAt: Date.now(),
      }),
    );
    const harnessB = createHarness();
    const viewB = renderHook(() => useOvernight(), {
      wrapper: harnessB.Wrapper,
    });

    await act(async () => {
      await flushMicrotasks();
    });

    expect(viewB.result.current.status.running).toBe(false);
    expect(mockTriggerBoardRun).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    viewB.unmount();
  });

  it("halts polling and cancels pending work cleanly when <OvernightProvider> unmounts mid-session", async () => {
    vi.useFakeTimers();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    // Scenario 1: unmount while sleeping inside waitForRuns
    mockTriggerBoardRun.mockResolvedValueOnce(
      makeFanoutResponse("NVDA", ["unmount-run-1"]),
    );
    mockFetchRun.mockResolvedValue(
      makePipelineRun("unmount-run-1", "running", "NVDA"),
    );

    const harness1 = createHarness();
    const view1 = renderHook(() => useOvernight(), {
      wrapper: harness1.Wrapper,
    });

    await act(async () => {
      view1.result.current.start({
        mode: "once",
        tickers: ["NVDA", "AAPL"],
        cycleDelayMs: 1_000,
      });
      await flushMicrotasks();
    });

    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(1);
    clearTimeoutSpy.mockClear();

    view1.unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
      await flushMicrotasks();
    });

    expect(mockFetchRun).not.toHaveBeenCalled();
    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(1);

    // Scenario 2: unmount while triggerBoardRun promise is still in flight
    let resolveInFlight!: (value: RunFanoutResponse) => void;
    mockTriggerBoardRun.mockImplementationOnce(
      () =>
        new Promise<RunFanoutResponse>((resolve) => {
          resolveInFlight = resolve;
        }),
    );

    localStorage.clear();
    const harness2 = createHarness();
    const view2 = renderHook(() => useOvernight(), {
      wrapper: harness2.Wrapper,
    });

    await act(async () => {
      view2.result.current.start({
        mode: "once",
        tickers: ["MSFT", "0700.HK"],
        cycleDelayMs: 1_000,
      });
      await flushMicrotasks();
    });

    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(2);
    view2.unmount();

    await act(async () => {
      resolveInFlight(makeFanoutResponse("MSFT", ["unmount-run-2"]));
      await flushMicrotasks();
      await vi.advanceTimersByTimeAsync(10_000);
      await flushMicrotasks();
    });

    expect(mockFetchRun).not.toHaveBeenCalled();
    expect(mockTriggerBoardRun).toHaveBeenCalledTimes(2);
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
