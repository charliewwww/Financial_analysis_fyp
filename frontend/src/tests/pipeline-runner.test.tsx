/**
 * Track 149A — Unit & component tests for `PipelineRunner`:
 * - Pure helper `extractNodeDurationsSeconds` (explicit `duration_seconds`, timestamp deltas,
 *   canonical alias normalization, invalid/zero/negative/NaN/unknown filtering)
 * - Pure helper `buildPipelineRunTraceMarkdown` (completed run with ticker/durations/cost,
 *   failed run with error quote, pending run without ticker)
 * - `TriggerForm` (sector loading state, ticker uppercase + trim submission, disabled states,
 *   solid rose mutation error banner, opt-in `playDeskSound("tick")` on submit)
 * - `StreamView` wiring `durationsByNode` into `<PipelineTopology />` (`topology-stage-duration-*`)
 *   from both polled `run.node_executions` and live SSE events
 * - 1-click `Copy Trace` (`pipeline-runner-copy-trace-btn`, `print:hidden`) copying Markdown trace,
 *   playing `tick`, flipping to solid emerald single-SVG `<Check />` + `Copied` (zero duplicate `✓`)
 *   for 2000ms, ignoring failed clipboard writes, and cleaning up timers on unmount
 * - Solid calm-luxury Light/Dark brushed-gold running pill & crisp amber stream fallback callout
 * - Opt-in `playDeskSound("complete")` firing once on `running -> completed` transition
 *   (and NOT firing on `failed` or already-cached `completed` runs)
 * - Session runs switcher pills & `Open signal card` link when `signal_card_id` is present
 * - Strict zero `.al-glass`, zero `backdrop-blur`, zero `bg-background/50|60`, zero `text-amber-100`,
 *   and zero legacy blue running classes in DOM + source guards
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

import PipelineRunnerDefault, {
  PipelineRunner,
  buildPipelineRunTraceMarkdown,
  extractNodeDurationsSeconds,
} from "@/components/PipelineRunner";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { PIPELINE_STAGES, formatDuration } from "@/lib/pipeline-progress";
import * as tearSheet from "@/lib/tear-sheet";
import type { NodeExecution, PipelineRun, Sector } from "@/types/api";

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

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    fetchSectors: vi.fn(),
    triggerRun: vi.fn(),
    fetchRun: vi.fn(),
    sseStreamUrl: vi.fn((runId: string) => `/api/v1/runs/${runId}/stream`),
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

vi.mock("@/lib/tear-sheet", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/tear-sheet")>("@/lib/tear-sheet");
  return {
    ...actual,
    copyTextToClipboard: vi.fn(async () => true),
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

  triggerError() {
    this.onerror?.(new Event("error"));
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
  {
    id: "hk_china_tech",
    name: "HK China Tech",
    tickers: ["0700.HK", "9988.HK"],
  },
];

function makeRun(overrides: Partial<PipelineRun> = {}): PipelineRun {
  return {
    run_id: "run-alpha-1111",
    ticker: "NVDA",
    sector_id: "ai_semiconductors",
    status: "running",
    current_node: "analyze",
    error: null,
    created_at: "2026-05-01T10:00:00Z",
    started_at: "2026-05-01T10:00:02Z",
    finished_at: null,
    signal_card_id: null,
    node_executions: [
      {
        node: "fetch",
        status: "completed",
        started_at: "2026-05-01T10:00:02Z",
        finished_at: "2026-05-01T10:00:20Z",
        duration_seconds: 18,
        error: null,
      },
      {
        node: "summarize",
        status: "completed",
        started_at: "2026-05-01T10:00:20Z",
        finished_at: "2026-05-01T10:01:05Z",
        error: null,
      },
      {
        node: "analyze",
        status: "running",
        started_at: "2026-05-01T10:01:05Z",
        finished_at: null,
        error: null,
      },
    ],
    llm_prompt_tokens: 12000,
    llm_completion_tokens: 2500,
    llm_model: "gpt-4o-mini",
    ...overrides,
  };
}

describe("Track 149A — PipelineRunner pure helpers", () => {
  it("extractNodeDurationsSeconds extracts explicit duration_seconds and normalizes canonical stage aliases", () => {
    const nodes: NodeExecution[] = [
      {
        node: "fetch_news",
        status: "completed",
        started_at: null,
        finished_at: null,
        duration_seconds: 14.5,
        error: null,
      },
      {
        node_name: "summarize_brief",
        status: "completed",
        started_at: "2026-05-01T10:00:00Z",
        finished_at: "2026-05-01T10:00:30Z",
        duration_seconds: 22,
        error: null,
      },
      {
        node: "claim_validation",
        status: "completed",
        started_at: null,
        finished_at: null,
        duration_seconds: 48,
        error: null,
      },
    ];

    expect(extractNodeDurationsSeconds(nodes)).toEqual({
      fetch: 14.5,
      summarize: 22,
      validate: 48,
    });
  });

  it("extractNodeDurationsSeconds computes positive started_at -> finished_at deltas when duration_seconds is omitted", () => {
    const nodes: NodeExecution[] = [
      {
        node: "reflect",
        status: "completed",
        started_at: "2026-05-01T10:00:00.000Z",
        finished_at: "2026-05-01T10:00:32.500Z",
        error: null,
      },
      {
        node_name: "analyst_reasoning",
        status: "completed",
        started_at: "2026-05-01T10:01:00Z",
        finished_at: "2026-05-01T10:03:15Z",
        error: null,
      },
    ];

    expect(extractNodeDurationsSeconds(nodes)).toEqual({
      reflect: 32.5,
      analyze: 135,
    });
  });

  it("extractNodeDurationsSeconds ignores zero, negative, NaN, infinite, malformed timestamps, and unknown stages", () => {
    const nodes: NodeExecution[] = [
      {
        node: "fetch",
        status: "completed",
        started_at: null,
        finished_at: null,
        duration_seconds: 0,
        error: null,
      },
      {
        node: "summarize",
        status: "completed",
        started_at: null,
        finished_at: null,
        duration_seconds: -10,
        error: null,
      },
      {
        node: "reflect",
        status: "completed",
        started_at: null,
        finished_at: null,
        duration_seconds: Number.NaN,
        error: null,
      },
      {
        node: "analyze",
        status: "completed",
        started_at: null,
        finished_at: null,
        duration_seconds: Number.POSITIVE_INFINITY,
        error: null,
      },
      {
        node: "validate",
        status: "completed",
        started_at: "2026-05-01T10:02:00Z",
        finished_at: "2026-05-01T10:01:00Z",
        error: null,
      },
      {
        node: "score",
        status: "completed",
        started_at: "not-a-date",
        finished_at: "2026-05-01T10:01:00Z",
        error: null,
      },
      {
        node: "unknown_stage",
        status: "completed",
        started_at: null,
        finished_at: null,
        duration_seconds: 99,
        error: null,
      },
      {
        node: "save",
        status: "completed",
        started_at: null,
        finished_at: null,
        duration_seconds: 9,
        error: null,
      },
    ];

    expect(extractNodeDurationsSeconds(nodes)).toEqual({ save: 9 });
  });

  it("buildPipelineRunTraceMarkdown formats a completed run with ticker, API cost, and full 7-stage duration table", () => {
    const md = buildPipelineRunTraceMarkdown({
      runId: "run-9988-nvda",
      ticker: "nvda",
      status: "completed",
      progressPct: 100,
      stageStates: PIPELINE_STAGES.map((stage) => ({
        node: stage.id,
        status: "completed",
      })),
      durationsByNode: {
        fetch: 18,
        summarize: 45,
        reflect: 22,
        analyze: 135,
        validate: 50,
        score: 19,
        save: 12,
      },
      spendLabel: "$0.0124",
      error: null,
    });

    const lines = md.split("\n");
    expect(lines[0]).toBe("# MarketPulse Pipeline Run Trace — NVDA");
    expect(md).toContain("- **Run ID:** run-9988-nvda");
    expect(md).toContain("- **Status:** completed (100%)");
    expect(md).toContain("- **API Cost:** $0.0124");
    expect(md).toContain("| Stage | Status | Duration |");
    expect(md).toContain("| --- | --- | --- |");
    expect(md).toContain(`| Market intake | completed | ${formatDuration(18)} |`);
    expect(md).toContain(`| Analyst reasoning | completed | ${formatDuration(135)} |`);
    expect(md).toContain(`| Report packaging | completed | ${formatDuration(12)} |`);
    expect(md).not.toContain("> **Error:**");
  });

  it("buildPipelineRunTraceMarkdown formats a failed run with collapsed error blockquote and em-dash missing durations", () => {
    const md = buildPipelineRunTraceMarkdown({
      runId: "run-err-404",
      ticker: "0700.HK",
      status: "failed",
      progressPct: 43,
      stageStates: [
        { node: "fetch", status: "completed" },
        { node: "summarize", status: "completed" },
        { node: "reflect", status: "completed" },
        { node: "analyze", status: "failed" },
      ],
      durationsByNode: { fetch: 15, summarize: 30 },
      spendLabel: null,
      error: "Provider quota exceeded\n  please rotate key",
    });

    expect(md).toContain("# MarketPulse Pipeline Run Trace — 0700.HK");
    expect(md).toContain("- **Run ID:** run-err-404");
    expect(md).toContain("- **Status:** failed (43%)");
    expect(md).not.toContain("- **API Cost:**");
    expect(md).toContain(`| Market intake | completed | ${formatDuration(15)} |`);
    expect(md).toContain("| Analyst reasoning | failed | — |");
    expect(md).toContain("| Report packaging | pending | — |");
    expect(md).toContain("> **Error:** Provider quota exceeded please rotate key");
  });

  it("buildPipelineRunTraceMarkdown formats a pending run without ticker cleanly", () => {
    const md = buildPipelineRunTraceMarkdown({
      runId: "run-pending-1",
      ticker: null,
      status: "pending",
      progressPct: 0,
      stageStates: [],
    });

    const lines = md.split("\n");
    expect(lines[0]).toBe("# MarketPulse Pipeline Run Trace");
    expect(md).toContain("- **Run ID:** run-pending-1");
    expect(md).toContain("- **Status:** pending (0%)");
    expect(md).not.toContain("- **API Cost:**");
    expect(md).not.toContain("> **Error:**");
    for (const stage of PIPELINE_STAGES) {
      expect(md).toContain(`| ${stage.label} | pending | — |`);
    }
  });
});

describe("Track 149A — PipelineRunner component UI, SSE, Copy Trace, audio & craft guards", () => {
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
    MockEventSource.instances = [];
    (globalThis as unknown as { EventSource: typeof MockEventSource }).EventSource =
      MockEventSource;
    vi.mocked(api.fetchSectors).mockResolvedValue(SAMPLE_SECTORS);
    vi.mocked(api.triggerRun).mockResolvedValue({
      run_id: "run-alpha-1111",
      status: "pending",
      dry_run: false,
      agent_id: 1,
    });
    vi.mocked(api.fetchRun).mockResolvedValue(makeRun());
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
  });

  afterEach(() => {
    cleanup();
    for (const qc of activeQueryClients) {
      qc.clear();
    }
    activeQueryClients = [];
    (globalThis as unknown as { EventSource: typeof EventSource }).EventSource =
      originalEventSource;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("exports backward-compatible named and default PipelineRunner components", () => {
    expect(PipelineRunnerDefault).toBe(PipelineRunner);
  });

  it("TriggerForm displays loading sectors state, populates options, and enforces disabled states", async () => {
    let resolveSectors!: (value: Sector[]) => void;
    vi.mocked(api.fetchSectors).mockImplementationOnce(
      () =>
        new Promise<Sector[]>((resolve) => {
          resolveSectors = resolve;
        }),
    );

    renderRunner();

    const sectorSelect = screen.getByLabelText("Sector context") as HTMLSelectElement;
    const tickerInput = screen.getByLabelText("Ticker") as HTMLInputElement;
    const submitBtn = screen.getByRole("button", { name: /run analysis/i });

    expect(sectorSelect).toBeDisabled();
    expect(screen.getByText("Loading sectors...")).toBeInTheDocument();

    await act(async () => {
      resolveSectors(SAMPLE_SECTORS);
      await Promise.resolve();
    });

    await waitFor(() => expect(sectorSelect).not.toBeDisabled());
    expect(
      screen.getByRole("option", { name: "AI & Semiconductors" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "HK China Tech" }),
    ).toBeInTheDocument();

    // Empty or whitespace-only ticker disables submit
    fireEvent.change(tickerInput, { target: { value: "   " } });
    expect(submitBtn).toBeDisabled();

    // Restoring ticker enables submit; clearing sector disables submit
    fireEvent.change(tickerInput, { target: { value: "nvda" } });
    expect(submitBtn).not.toBeDisabled();
    fireEvent.change(sectorSelect, { target: { value: "" } });
    expect(submitBtn).toBeDisabled();
  });

  it("TriggerForm uppercases/trims ticker on submit, plays tick sound, and disables controls while pending", async () => {
    let resolveTrigger!: (value: {
      run_id: string;
      status: "pending";
      dry_run: boolean;
      agent_id: number;
    }) => void;
    vi.mocked(api.triggerRun).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveTrigger = resolve;
        }),
    );

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    const tickerInput = screen.getByLabelText("Ticker");
    const sectorSelect = screen.getByLabelText("Sector context");
    fireEvent.change(tickerInput, { target: { value: "  0700.hk  " } });
    fireEvent.change(sectorSelect, { target: { value: "hk_china_tech" } });

    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    await waitFor(() =>
      expect(api.triggerRun).toHaveBeenCalledWith({
        ticker: "0700.HK",
        sector_id: "hk_china_tech",
      }),
    );

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /queuing/i })).toBeDisabled(),
    );
    expect(tickerInput).toBeDisabled();

    await act(async () => {
      resolveTrigger({
        run_id: "run-hk-0700",
        status: "pending",
        dry_run: false,
        agent_id: 1,
      });
      await Promise.resolve();
    });

    await waitFor(() =>
      expect(screen.getByTestId("pipeline-runner-stream")).toBeInTheDocument(),
    );
  });

  it("TriggerForm shows crisp solid rose mutation error banner on failed run submission", async () => {
    vi.mocked(api.triggerRun).mockRejectedValueOnce(
      new Error("Worker queue saturated"),
    );

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const alert = await screen.findByTestId("pipeline-runner-trigger-error");
    expect(alert).toHaveTextContent("Worker queue saturated");
    expect(alert.className).toContain("bg-rose-50");
    expect(alert.className).toContain("text-rose-900");
    expect(alert.className).toContain("dark:bg-[#2c1419]");
    expect(alert.className).toContain("dark:text-rose-200");
  });

  it("StreamView wires durationsByNode into PipelineTopology from run.node_executions and falls back to live SSE node timestamps", async () => {
    // Part 1: Polled run.node_executions durations flow straight into PipelineTopology
    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const fetchDur = await screen.findByTestId("topology-stage-duration-fetch");
    expect(fetchDur).toHaveTextContent(formatDuration(18));

    const summarizeDur = screen.getByTestId("topology-stage-duration-summarize");
    // 20s -> 1m 05s = 45s delta
    expect(summarizeDur).toHaveTextContent(formatDuration(45));
    expect(screen.queryByTestId("topology-stage-duration-analyze")).toBeNull();

    // Brushed-gold running badge (zero legacy blue)
    const statusBadge = screen.getByTestId("pipeline-runner-status-badge");
    expect(statusBadge).toHaveTextContent("running");
    expect(statusBadge.className).toContain("border-[var(--al-gold)]");
    expect(statusBadge.className).toContain("bg-[#fef9eb]");
    expect(statusBadge.className).toContain("text-[#7c5a00]");
    expect(statusBadge.className).toContain("dark:bg-[#241d0c]");
    expect(statusBadge.className).toContain("dark:text-[#f5d57a]");
    expect(statusBadge.className).not.toContain("blue");

    // Part 2: SSE fallback when run has no node_executions yet
    cleanup();
    vi.mocked(api.fetchRun).mockResolvedValueOnce(
      makeRun({
        run_id: "run-sse-only",
        node_executions: [],
        current_node: "fetch",
      }),
    );
    vi.mocked(api.triggerRun).mockResolvedValueOnce({
      run_id: "run-sse-only",
      status: "pending",
      dry_run: false,
      agent_id: 1,
    });

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    await screen.findByTestId("pipeline-runner-stream");
    const es = MockEventSource.instances[MockEventSource.instances.length - 1];
    expect(es).toBeDefined();

    act(() => {
      es.emit("node_started", {
        event: "node_started",
        data: { node: "fetch", started_at: "2026-05-01T10:00:00Z" },
      });
      es.emit("node_completed", {
        event: "node_completed",
        data: { node: "fetch", finished_at: "2026-05-01T10:00:27Z" },
      });
    });

    expect(
      await screen.findByTestId("topology-stage-duration-fetch"),
    ).toHaveTextContent(formatDuration(27));
  });

  it("Copy Trace button copies Markdown trace, plays tick, shows single-SVG emerald Copied for 2000ms, and resets", async () => {
    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    await screen.findByTestId("topology-stage-duration-fetch");
    vi.mocked(deskAudio.playDeskSound).mockClear();

    const copyBtn = screen.getByTestId("pipeline-runner-copy-trace-btn");
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn).toHaveTextContent("Copy Trace");

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    const copiedMarkdown = vi.mocked(tearSheet.copyTextToClipboard).mock
      .calls[0][0];
    expect(copiedMarkdown).toContain("# MarketPulse Pipeline Run Trace — NVDA");
    expect(copiedMarkdown).toContain("- **Run ID:** run-alpha-1111");
    expect(copiedMarkdown).toContain("- **Status:** running (");
    expect(copiedMarkdown).toContain("- **API Cost:**");
    expect(copiedMarkdown).toContain(
      `| Market intake | completed | ${formatDuration(18)} |`,
    );
    expect(copiedMarkdown).toContain(
      `| Signal extraction | completed | ${formatDuration(45)} |`,
    );

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("border-emerald-600");

    // Still Copied at 1999ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    // Resets cleanly at 2000ms
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveTextContent("Copy Trace");
    expect(copyBtn.className).not.toContain("bg-emerald-600");
  });

  it("Copy Trace ignores failed clipboard writes and cleans up its 2000ms timer on unmount", async () => {
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValueOnce(false);

    const { unmount } = renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    await screen.findByTestId("pipeline-runner-stream");
    vi.mocked(deskAudio.playDeskSound).mockClear();

    const copyBtn = screen.getByTestId("pipeline-runner-copy-trace-btn");

    // Failed clipboard write does not flip state or play sound
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copy Trace");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();

    // Successful copy followed by immediate unmount clears the 2000ms timer cleanly
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied");

    clearTimeoutSpy.mockClear();
    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    }).not.toThrow();

    clearTimeoutSpy.mockRestore();
  });

  it("fires opt-in playDeskSound('complete') once on transition from running to completed and never twice", async () => {
    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    await screen.findByTestId("topology-stage-duration-fetch");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalledWith("complete");

    const es = MockEventSource.instances[MockEventSource.instances.length - 1];
    vi.mocked(api.fetchRun).mockResolvedValue(
      makeRun({
        status: "completed",
        finished_at: "2026-05-01T10:04:00Z",
        signal_card_id: 77,
      }),
    );

    act(() => {
      es.emit("pipeline_completed", {
        event: "pipeline_completed",
        data: {},
      });
    });

    await waitFor(() =>
      expect(screen.getByTestId("pipeline-runner-status-badge")).toHaveTextContent(
        "completed",
      ),
    );
    expect(
      vi
        .mocked(deskAudio.playDeskSound)
        .mock.calls.filter(([cue]) => cue === "complete"),
    ).toHaveLength(1);

    // Wait for invalidated run refetch to land and verify complete cue does NOT replay
    await screen.findByTestId("pipeline-runner-signal-card-link");
    expect(
      vi
        .mocked(deskAudio.playDeskSound)
        .mock.calls.filter(([cue]) => cue === "complete"),
    ).toHaveLength(1);
  });

  it("does NOT fire playDeskSound('complete') when a run transitions from running to failed", async () => {
    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    await screen.findByTestId("pipeline-runner-stream");
    const es = MockEventSource.instances[MockEventSource.instances.length - 1];

    vi.mocked(api.fetchRun).mockResolvedValue(
      makeRun({
        status: "failed",
        error: "Rate limit hit on provider",
      }),
    );

    act(() => {
      es.emit("pipeline_failed", {
        event: "pipeline_failed",
        data: { message: "Rate limit hit on provider" },
      });
    });

    const errBanner = await screen.findByTestId("pipeline-runner-run-error");
    expect(errBanner).toHaveTextContent("Rate limit hit on provider");
    expect(screen.getByTestId("pipeline-runner-status-badge")).toHaveTextContent(
      "failed",
    );
    expect(deskAudio.playDeskSound).not.toHaveBeenCalledWith("complete");
  });

  it("renders crisp Light/Dark amber stream issue callout when SSE drops to polling fallback", async () => {
    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    await screen.findByTestId("pipeline-runner-stream");
    const es = MockEventSource.instances[MockEventSource.instances.length - 1];

    act(() => {
      es.triggerError();
    });

    const issue = await screen.findByTestId("pipeline-runner-stream-issue");
    expect(issue).toHaveTextContent(/polling run status/i);
    expect(issue.className).toContain("border-amber-500/40");
    expect(issue.className).toContain("bg-amber-50");
    expect(issue.className).toContain("text-amber-900");
    expect(issue.className).toContain("dark:bg-[#2a2110]");
    expect(issue.className).toContain("dark:text-amber-200");
    expect(issue.className).not.toContain("text-amber-100");
    expect(screen.getByTestId("pipeline-runner-stream-badge")).toHaveTextContent(
      "polling fallback",
    );
    expect(es.closed).toBe(true);
  });

  it("renders Session runs switcher pills across multiple runs and Open signal card link when signal_card_id is present", async () => {
    vi.mocked(api.triggerRun)
      .mockResolvedValueOnce({
        run_id: "1111aaaa-first-run",
        status: "pending",
        dry_run: false,
        agent_id: 1,
      })
      .mockResolvedValueOnce({
        run_id: "2222bbbb-second-run",
        status: "pending",
        dry_run: false,
        agent_id: 1,
      });

    vi.mocked(api.fetchRun).mockImplementation(async (runId: string) => {
      if (runId === "1111aaaa-first-run") {
        return makeRun({
          run_id: "1111aaaa-first-run",
          ticker: "NVDA",
          status: "completed",
          signal_card_id: 512,
        });
      }
      return makeRun({
        run_id: "2222bbbb-second-run",
        ticker: "AMD",
        status: "running",
        signal_card_id: null,
      });
    });

    renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    // Queue first run (has signal_card_id = 512)
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    const cardLink = await screen.findByRole("link", {
      name: /open signal card/i,
    });
    expect(cardLink).toHaveAttribute("href", "/signals/512");
    expect(screen.queryByTestId("pipeline-runner-session-runs")).toBeNull();

    // Queue second run (signal_card_id = null -> hides link, shows Session runs switcher)
    fireEvent.change(screen.getByLabelText("Ticker"), {
      target: { value: "AMD" },
    });
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));

    await waitFor(() =>
      expect(screen.getByText("2222bbbb-second-run")).toBeInTheDocument(),
    );
    expect(screen.queryByRole("link", { name: /open signal card/i })).toBeNull();

    const sessionSection = screen.getByTestId("pipeline-runner-session-runs");
    const firstRunPill = within(sessionSection).getByRole("button", {
      name: "1111aaaa",
    });

    vi.mocked(deskAudio.playDeskSound).mockClear();
    fireEvent.click(firstRunPill);

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    await waitFor(() =>
      expect(screen.getByText("1111aaaa-first-run")).toBeInTheDocument(),
    );
    const restoredLink = await screen.findByRole("link", {
      name: /open signal card/i,
    });
    expect(restoredLink).toHaveAttribute("href", "/signals/512");
    // Session switcher now offers switching back to second run
    expect(
      within(screen.getByTestId("pipeline-runner-session-runs")).getByRole(
        "button",
        { name: "2222bbbb" },
      ),
    ).toBeInTheDocument();
  });

  it("enforces strict zero .al-glass, zero backdrop-blur, zero translucent bg-background/50|60, zero text-amber-100, and mobile-safe classes in DOM and source", async () => {
    vi.mocked(api.triggerRun)
      .mockResolvedValueOnce({
        run_id: "aaaa1111-craft",
        status: "pending",
        dry_run: false,
        agent_id: 1,
      })
      .mockResolvedValueOnce({
        run_id: "bbbb2222-craft",
        status: "pending",
        dry_run: false,
        agent_id: 1,
      });

    vi.mocked(api.fetchRun).mockResolvedValue(
      makeRun({
        run_id: "bbbb2222-craft",
        status: "running",
        error: "Sample diagnostic warning",
        signal_card_id: 42,
      }),
    );

    const { container } = renderRunner();
    await waitFor(() =>
      expect(screen.getByLabelText("Sector context")).not.toBeDisabled(),
    );

    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));
    await screen.findByText("aaaa1111-craft");
    fireEvent.click(screen.getByRole("button", { name: /run analysis/i }));
    await screen.findByText("bbbb2222-craft");

    // Trigger stream issue callout and Copy Trace emerald flip
    const es = MockEventSource.instances[MockEventSource.instances.length - 1];
    act(() => {
      es.triggerError();
    });
    await screen.findByTestId("pipeline-runner-stream-issue");

    await act(async () => {
      fireEvent.click(screen.getByTestId("pipeline-runner-copy-trace-btn"));
      await Promise.resolve();
    });

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");
    expect(container.innerHTML).not.toContain("bg-background/50");
    expect(container.innerHTML).not.toContain("bg-background/60");
    expect(container.innerHTML).not.toContain("text-amber-100");
    expect(container.textContent).not.toContain("✓✓");

    const root = screen.getByTestId("pipeline-runner");
    expect(root.className).toContain("min-w-0");
    expect(root.className).toContain("max-w-full");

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
  });
});
