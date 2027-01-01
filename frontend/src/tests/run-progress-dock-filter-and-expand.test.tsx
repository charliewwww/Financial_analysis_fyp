/**
 * Cycle 184 — Track 184C:
 * RunProgressDock pure ticker grouping/filtering helpers, conditional status
 * filter strip, conditional "Show all N" / "Show first 12" expansion toggle,
 * derived effective-filter fallback, audio tick cues, and solid opaque guards.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  RunProgressDock,
  RUN_DOCK_DEFAULT_VISIBLE_TICKERS,
  groupDockRunsByTicker,
  filterDockTickerGroups,
  type DockTickerGroup,
} from "@/components/RunProgressDock";
import { emitRunProgressStart } from "@/lib/run-dock-events";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import type { RunStatus, RunSummary } from "@/types/api";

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

const SAMPLE_TICKERS = [
  "NVDA",
  "0700.HK",
  "MSFT",
  "AAPL",
  "LLY",
  "TSM",
  "META",
  "AMZN",
  "GOOGL",
  "9988.HK",
  "3690.HK",
  "AVGO",
  "AMD",
  "ASML",
  "ORCL",
  "CRM",
  "NFLX",
  "1211.HK",
] as const;

function makeRun(
  ticker: string,
  status: RunStatus,
  index = 0,
  overrides: Partial<RunSummary> = {},
): RunSummary {
  const nowIso = new Date().toISOString();
  const isActive = status === "pending" || status === "running";
  return {
    run_id: `run-${ticker}-${status}-${index}`,
    ticker,
    sector_id: ticker.endsWith(".HK") ? "china_internet" : "ai_semiconductors",
    agent_id: index + 1,
    agent_name: `Desk Analyst ${index + 1}`,
    status,
    current_node: status === "pending" ? "starting" : status === "running" ? "analyze" : "publish",
    error: status === "failed" ? `Provider timeout on ${ticker}` : null,
    created_at: nowIso,
    started_at: nowIso,
    finished_at: isActive ? null : nowIso,
    signal_card_id: status === "completed" ? 100 + index : null,
    ...overrides,
  };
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

function mockRunsResponse(items: RunSummary[]) {
  vi.mocked(api.fetchRuns).mockResolvedValue({
    items,
    total: items.length,
    page: 1,
    page_size: 48,
  });
}

describe("RunProgressDock pure grouping & filtering helpers", () => {
  it("exports RUN_DOCK_DEFAULT_VISIBLE_TICKERS as 12 and handles empty input cleanly", () => {
    expect(RUN_DOCK_DEFAULT_VISIBLE_TICKERS).toBe(12);
    expect(groupDockRunsByTicker([])).toEqual([]);
    expect(filterDockTickerGroups([], "all")).toEqual([]);
    expect(filterDockTickerGroups([], "running")).toEqual([]);
  });

  it("groups runs by exact ticker preserving first-seen insertion order across US and HK symbols", () => {
    const runs: RunSummary[] = [
      makeRun("0700.HK", "completed", 1),
      makeRun("NVDA", "running", 2),
      makeRun("0700.HK", "completed", 3),
      makeRun("MSFT", "failed", 4),
      makeRun("NVDA", "completed", 5),
    ];

    const groups = groupDockRunsByTicker(runs);
    expect(groups.map((g) => g.ticker)).toEqual(["0700.HK", "NVDA", "MSFT"]);
    expect(groups[0].rows).toHaveLength(2);
    expect(groups[1].rows).toHaveLength(2);
    expect(groups[2].rows).toHaveLength(1);
  });

  it("assigns priority status running > failed > ready and aligns current row with highest-priority status", () => {
    const mixedRunning = [
      makeRun("NVDA", "completed", 1),
      makeRun("NVDA", "failed", 2),
      makeRun("NVDA", "running", 3),
    ];
    const mixedFailed = [
      makeRun("0700.HK", "completed", 1),
      makeRun("0700.HK", "failed", 2),
    ];
    const allReady = [
      makeRun("MSFT", "completed", 1),
      makeRun("MSFT", "completed", 2),
    ];

    const groups = groupDockRunsByTicker([
      ...mixedRunning,
      ...mixedFailed,
      ...allReady,
    ]);

    expect(groups[0]).toMatchObject({
      ticker: "NVDA",
      status: "running",
      current: mixedRunning[2],
    });
    expect(groups[0].activeRows).toHaveLength(1);
    expect(groups[0].failedRows).toHaveLength(1);

    expect(groups[1]).toMatchObject({
      ticker: "0700.HK",
      status: "failed",
      current: mixedFailed[1],
    });
    expect(groups[1].activeRows).toHaveLength(0);
    expect(groups[1].failedRows).toHaveLength(1);

    expect(groups[2]).toMatchObject({
      ticker: "MSFT",
      status: "ready",
      current: allReady[0],
    });
    expect(groups[2].activeRows).toHaveLength(0);
    expect(groups[2].failedRows).toHaveLength(0);
  });

  it("treats both pending and running runs as activeRows with running status", () => {
    const runs = [
      makeRun("LLY", "pending", 1),
      makeRun("TSM", "running", 2),
      makeRun("LLY", "completed", 3),
    ];
    const groups = groupDockRunsByTicker(runs);

    expect(groups[0].ticker).toBe("LLY");
    expect(groups[0].status).toBe("running");
    expect(groups[0].activeRows).toHaveLength(1);
    expect(groups[0].current?.status).toBe("pending");

    expect(groups[1].ticker).toBe("TSM");
    expect(groups[1].status).toBe("running");
    expect(groups[1].activeRows).toHaveLength(1);
    expect(groups[1].current?.status).toBe("running");
  });

  it("filterDockTickerGroups returns all groups by default and for 'all' without mutating input", () => {
    const groups: readonly DockTickerGroup[] = groupDockRunsByTicker([
      makeRun("NVDA", "running", 1),
      makeRun("0700.HK", "completed", 2),
      makeRun("MSFT", "failed", 3),
    ]);

    const defaultResult = filterDockTickerGroups(groups);
    const explicitAll = filterDockTickerGroups(groups, "all");

    expect(defaultResult).toEqual(groups);
    expect(explicitAll).toEqual(groups);
    expect(explicitAll).not.toBe(groups);
  });

  it("filterDockTickerGroups filters strictly by running, failed, and ready statuses", () => {
    const groups = groupDockRunsByTicker([
      makeRun("NVDA", "running", 1),
      makeRun("0700.HK", "completed", 2),
      makeRun("MSFT", "failed", 3),
      makeRun("AAPL", "pending", 4),
      makeRun("LLY", "completed", 5),
    ]);

    expect(filterDockTickerGroups(groups, "running").map((g) => g.ticker)).toEqual([
      "NVDA",
      "AAPL",
    ]);
    expect(filterDockTickerGroups(groups, "ready").map((g) => g.ticker)).toEqual([
      "0700.HK",
      "LLY",
    ]);
    expect(filterDockTickerGroups(groups, "failed").map((g) => g.ticker)).toEqual([
      "MSFT",
    ]);
  });
});

describe("RunProgressDock conditional ticker status filter strip", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    mockRunsResponse([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("omits run-dock-status-filter for single-status batches (all running, all ready, or all failed)", async () => {
    // 1. All running
    mockRunsResponse([makeRun("NVDA", "running", 1), makeRun("MSFT", "pending", 2)]);
    const runningView = renderDock();
    await screen.findByTestId("run-progress-dock");
    expect(screen.queryByTestId("run-dock-status-filter")).toBeNull();
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(2);
    runningView.unmount();

    // 2. All ready (expand compact pill first)
    mockRunsResponse([makeRun("NVDA", "completed", 1), makeRun("0700.HK", "completed", 2)]);
    const readyView = renderDock();
    await screen.findByTestId("run-dock-compact-pill");
    fireEvent.click(screen.getByTestId("run-dock-expand-btn"));
    expect(screen.queryByTestId("run-dock-status-filter")).toBeNull();
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(2);
    readyView.unmount();

    // 3. All failed
    mockRunsResponse([makeRun("NVDA", "failed", 1), makeRun("MSFT", "failed", 2)]);
    const failedView = renderDock();
    await screen.findByTestId("run-progress-dock");
    expect(screen.queryByTestId("run-dock-status-filter")).toBeNull();
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(2);
    failedView.unmount();
  });

  it("renders run-dock-status-filter with role='group', aria-label, mobile-safe wrapping, and only present status pills", async () => {
    mockRunsResponse([
      makeRun("NVDA", "running", 1),
      makeRun("0700.HK", "running", 2),
      makeRun("MSFT", "failed", 3),
    ]);

    renderDock();
    const strip = await screen.findByTestId("run-dock-status-filter");
    expect(strip).toHaveAttribute("role", "group");
    expect(strip).toHaveAttribute("aria-label", "Filter batch tickers by status");
    expect(strip.className).toContain("print:hidden");
    expect(strip.className).toContain("min-w-0");
    expect(strip.className).toContain("max-w-full");
    expect(strip.className).toContain("flex-wrap");

    expect(screen.getByTestId("run-dock-filter-all")).toHaveTextContent("All (3)");
    expect(screen.getByTestId("run-dock-filter-running")).toHaveTextContent("Running (2)");
    expect(screen.getByTestId("run-dock-filter-failed")).toHaveTextContent("Failed (1)");
    expect(screen.queryByTestId("run-dock-filter-ready")).toBeNull();
  });

  it("renders all 4 pills with exact unique-ticker counts when running, ready, and failed tickers coexist", async () => {
    mockRunsResponse([
      makeRun("NVDA", "running", 1),
      makeRun("NVDA", "completed", 2), // Same ticker stays grouped as 1 running ticker
      makeRun("0700.HK", "completed", 3),
      makeRun("AAPL", "completed", 4),
      makeRun("MSFT", "failed", 5),
    ]);

    renderDock();
    await screen.findByTestId("run-dock-status-filter");

    expect(screen.getByTestId("run-dock-filter-all")).toHaveTextContent("All (4)");
    expect(screen.getByTestId("run-dock-filter-running")).toHaveTextContent("Running (1)");
    expect(screen.getByTestId("run-dock-filter-ready")).toHaveTextContent("Ready (2)");
    expect(screen.getByTestId("run-dock-filter-failed")).toHaveTextContent("Failed (1)");
  });

  it("filters rendered run-dock-ticker-row elements cleanly across All, Running, Ready, and Failed pills", async () => {
    mockRunsResponse([
      makeRun("NVDA", "running", 1),
      makeRun("0700.HK", "completed", 2),
      makeRun("AAPL", "completed", 3),
      makeRun("MSFT", "failed", 4),
    ]);

    renderDock();
    await screen.findByTestId("run-dock-status-filter");

    // Initially All (4)
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(4);

    // Filter Running
    fireEvent.click(screen.getByTestId("run-dock-filter-running"));
    const runningRows = screen.getAllByTestId("run-dock-ticker-row");
    expect(runningRows).toHaveLength(1);
    expect(runningRows[0]).toHaveAttribute("data-ticker-status", "running");
    expect(runningRows[0]).toHaveTextContent("NVDA");

    // Filter Ready
    fireEvent.click(screen.getByTestId("run-dock-filter-ready"));
    const readyRows = screen.getAllByTestId("run-dock-ticker-row");
    expect(readyRows).toHaveLength(2);
    for (const row of readyRows) {
      expect(row).toHaveAttribute("data-ticker-status", "ready");
    }

    // Filter Failed
    fireEvent.click(screen.getByTestId("run-dock-filter-failed"));
    const failedRows = screen.getAllByTestId("run-dock-ticker-row");
    expect(failedRows).toHaveLength(1);
    expect(failedRows[0]).toHaveAttribute("data-ticker-status", "failed");
    expect(failedRows[0]).toHaveTextContent("MSFT");

    // Back to All
    fireEvent.click(screen.getByTestId("run-dock-filter-all"));
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(4);
  });

  it("sets aria-pressed, data-active, and high-contrast Light/Dark brushed-gold active styling vs inactive slate styling", async () => {
    mockRunsResponse([
      makeRun("NVDA", "running", 1),
      makeRun("MSFT", "failed", 2),
    ]);

    renderDock();
    await screen.findByTestId("run-dock-status-filter");

    const allPill = screen.getByTestId("run-dock-filter-all");
    const failedPill = screen.getByTestId("run-dock-filter-failed");

    expect(allPill).toHaveAttribute("aria-pressed", "true");
    expect(allPill).toHaveAttribute("data-active", "true");
    expect(allPill.className).toContain("border-[var(--al-gold)]");
    expect(allPill.className).toContain("bg-[#fef9eb]");
    expect(allPill.className).toContain("text-[#7c5a00]");
    expect(allPill.className).toContain("dark:bg-[#241d0c]");
    expect(allPill.className).toContain("dark:text-[#f5d57a]");

    expect(failedPill).toHaveAttribute("aria-pressed", "false");
    expect(failedPill).toHaveAttribute("data-active", "false");
    expect(failedPill.className).toContain("border-slate-200");
    expect(failedPill.className).toContain("bg-slate-50");
    expect(failedPill.className).toContain("dark:border-slate-700");

    fireEvent.click(failedPill);
    expect(failedPill).toHaveAttribute("aria-pressed", "true");
    expect(failedPill).toHaveAttribute("data-active", "true");
    expect(failedPill.className).toContain("bg-[#fef9eb]");
    expect(allPill).toHaveAttribute("aria-pressed", "false");
    expect(allPill).toHaveAttribute("data-active", "false");
    expect(allPill.className).toContain("bg-slate-50");
  });

  it("fires playDeskSound('tick') strictly on actual filter changes and stays silent when clicking the active pill", async () => {
    mockRunsResponse([
      makeRun("NVDA", "running", 1),
      makeRun("0700.HK", "completed", 2),
      makeRun("MSFT", "failed", 3),
    ]);

    renderDock();
    await screen.findByTestId("run-dock-status-filter");

    const allPill = screen.getByTestId("run-dock-filter-all");
    const runningPill = screen.getByTestId("run-dock-filter-running");

    // Clicking already-active All pill does NOT fire tick
    fireEvent.click(allPill);
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();

    // Switching All -> Running fires tick once
    fireEvent.click(runningPill);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenLastCalledWith("tick");

    // Clicking already-active Running pill does NOT fire tick again
    fireEvent.click(runningPill);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);

    // Switching Running -> All fires tick
    fireEvent.click(allPill);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(2);
    expect(deskAudio.playDeskSound).toHaveBeenLastCalledWith("tick");
  });

  it("falls back cleanly to effective 'all' filter without empty-list flicker when the selected status count drops to 0 across polls", async () => {
    mockRunsResponse([
      makeRun("NVDA", "running", 1),
      makeRun("0700.HK", "completed", 2),
      makeRun("MSFT", "failed", 3),
    ]);

    const { queryClient } = renderDock();
    await screen.findByTestId("run-dock-status-filter");

    // Select Running (1)
    fireEvent.click(screen.getByTestId("run-dock-filter-running"));
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(1);
    expect(screen.getByTestId("run-dock-filter-running")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Next poll: NVDA finishes -> 0 running, 2 ready, 1 failed (dock stays expanded because failed > 0)
    mockRunsResponse([
      makeRun("NVDA", "completed", 1),
      makeRun("0700.HK", "completed", 2),
      makeRun("MSFT", "failed", 3),
    ]);
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["runs", "dock"] });
    });

    // Running pill disappears and effective filter falls back to All (3)
    await waitFor(() => {
      expect(screen.queryByTestId("run-dock-filter-running")).toBeNull();
    });
    expect(screen.getByTestId("run-dock-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("run-dock-filter-all")).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(3);
    expect(screen.getByTestId("run-dock-filter-ready")).toHaveTextContent("Ready (2)");
    expect(screen.getByTestId("run-dock-filter-failed")).toHaveTextContent("Failed (1)");

    // Clicking already-effective All pill stays silent (no spurious tick)
    const tickCallsBefore = vi
      .mocked(deskAudio.playDeskSound)
      .mock.calls.filter(([cue]) => cue === "tick").length;
    fireEvent.click(screen.getByTestId("run-dock-filter-all"));
    const tickCallsAfter = vi
      .mocked(deskAudio.playDeskSound)
      .mock.calls.filter(([cue]) => cue === "tick").length;
    expect(tickCallsAfter).toBe(tickCallsBefore);
  });
});

describe("RunProgressDock conditional Show all N / Show first 12 expansion toggle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    mockRunsResponse([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("hides run-dock-expand-list-btn cleanly when filtered ticker count is at or below 12", async () => {
    const twelveRuns = SAMPLE_TICKERS.slice(0, 12).map((ticker, idx) =>
      makeRun(ticker, "running", idx),
    );
    mockRunsResponse(twelveRuns);

    renderDock();
    await screen.findByTestId("run-progress-dock");

    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(12);
    expect(screen.queryByTestId("run-dock-expand-list-btn")).toBeNull();
  });

  it("caps initial visible ticker rows at 12 when batch has 15 tickers and displays Show all 15 tickers (+3 more)", async () => {
    const fifteenRuns = SAMPLE_TICKERS.slice(0, 15).map((ticker, idx) =>
      makeRun(ticker, "running", idx),
    );
    mockRunsResponse(fifteenRuns);

    renderDock();
    await screen.findByTestId("run-progress-dock");

    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(12);
    const expandBtn = screen.getByTestId("run-dock-expand-list-btn");
    expect(expandBtn).toHaveAttribute("aria-expanded", "false");
    expect(expandBtn).toHaveTextContent("Show all 15 tickers (+3 more)");
    expect(screen.queryByTestId("run-dock-ticker-link-ORCL")).toBeNull();
  });

  it("toggles between expanded (all 15 rows, Show first 12) and collapsed (12 rows) while firing playDeskSound('tick')", async () => {
    const fifteenRuns = SAMPLE_TICKERS.slice(0, 15).map((ticker, idx) =>
      makeRun(ticker, "running", idx),
    );
    mockRunsResponse(fifteenRuns);

    renderDock();
    const expandBtn = await screen.findByTestId("run-dock-expand-list-btn");

    // Expand to all 15
    fireEvent.click(expandBtn);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenLastCalledWith("tick");
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(15);
    expect(screen.getByTestId("run-dock-ticker-link-ORCL")).toBeInTheDocument();
    expect(expandBtn).toHaveAttribute("aria-expanded", "true");
    expect(expandBtn).toHaveTextContent("Show first 12");

    // Collapse back to 12
    fireEvent.click(expandBtn);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(2);
    expect(deskAudio.playDeskSound).toHaveBeenLastCalledWith("tick");
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(12);
    expect(screen.queryByTestId("run-dock-ticker-link-ORCL")).toBeNull();
    expect(expandBtn).toHaveAttribute("aria-expanded", "false");
    expect(expandBtn).toHaveTextContent("Show all 15 tickers (+3 more)");
  });

  it("hides run-dock-expand-list-btn when narrowing a >12-ticker mixed batch to a <=12 subset and restores it on All", async () => {
    const mixedRuns = [
      ...SAMPLE_TICKERS.slice(0, 10).map((ticker, idx) =>
        makeRun(ticker, "running", idx),
      ),
      ...SAMPLE_TICKERS.slice(10, 15).map((ticker, idx) =>
        makeRun(ticker, "failed", 10 + idx),
      ),
    ];
    mockRunsResponse(mixedRuns);

    renderDock();
    await screen.findByTestId("run-dock-status-filter");

    // Under All (15), toggle is shown
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(12);
    expect(screen.getByTestId("run-dock-expand-list-btn")).toHaveTextContent(
      "Show all 15 tickers (+3 more)",
    );

    // Narrow to Failed (5) -> toggle hides cleanly
    fireEvent.click(screen.getByTestId("run-dock-filter-failed"));
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(5);
    expect(screen.queryByTestId("run-dock-expand-list-btn")).toBeNull();

    // Narrow to Running (10) -> toggle stays hidden
    fireEvent.click(screen.getByTestId("run-dock-filter-running"));
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(10);
    expect(screen.queryByTestId("run-dock-expand-list-btn")).toBeNull();

    // Return to All (15) -> toggle reappears
    fireEvent.click(screen.getByTestId("run-dock-filter-all"));
    expect(screen.getByTestId("run-dock-expand-list-btn")).toHaveTextContent(
      "Show all 15 tickers (+3 more)",
    );
  });

  it("updates expansion toggle counts dynamically when a filtered status subset itself exceeds 12 tickers", async () => {
    const largeMixed = [
      ...SAMPLE_TICKERS.slice(0, 14).map((ticker, idx) =>
        makeRun(ticker, "running", idx),
      ),
      ...SAMPLE_TICKERS.slice(14, 16).map((ticker, idx) =>
        makeRun(ticker, "failed", 14 + idx),
      ),
    ];
    mockRunsResponse(largeMixed);

    renderDock();
    await screen.findByTestId("run-dock-status-filter");

    expect(screen.getByTestId("run-dock-expand-list-btn")).toHaveTextContent(
      "Show all 16 tickers (+4 more)",
    );

    // Filter to Running (14) -> button updates to +2 more
    fireEvent.click(screen.getByTestId("run-dock-filter-running"));
    const expandBtn = screen.getByTestId("run-dock-expand-list-btn");
    expect(expandBtn).toHaveTextContent("Show all 14 tickers (+2 more)");
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(12);

    // Expand Running (14) -> renders all 14 running rows
    fireEvent.click(expandBtn);
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(14);
    expect(expandBtn).toHaveTextContent("Show first 12");
  });
});

describe("RunProgressDock lifecycle resets, print/mobile hygiene & solid surface guards", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    mockRunsResponse([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("resets statusFilter and showAllTickers cleanly when a brand-new optimistic batch launches", async () => {
    const initialMixed = [
      ...SAMPLE_TICKERS.slice(0, 13).map((ticker, idx) =>
        makeRun(ticker, "completed", idx),
      ),
      makeRun("ASML", "failed", 13),
    ];
    mockRunsResponse(initialMixed);

    renderDock();
    await screen.findByTestId("run-dock-status-filter");

    // Expand all 14 tickers and select Ready filter
    fireEvent.click(screen.getByTestId("run-dock-expand-list-btn"));
    expect(screen.getByTestId("run-dock-expand-list-btn")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    fireEvent.click(screen.getByTestId("run-dock-filter-ready"));
    expect(screen.getByTestId("run-dock-filter-ready")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Launch a fresh optimistic batch -> filter resets to All and expansion resets to collapsed
    act(() => {
      emitRunProgressStart({ tickers: ["ORCL"], analystCount: 1 });
    });

    expect(screen.getByTestId("run-dock-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("run-dock-expand-list-btn")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(12);
  });

  it("enforces print:hidden, mobile-safe sizing, zero duplicate checkmarks, and solid opaque classes in DOM and source", async () => {
    const mixedRuns = [
      ...SAMPLE_TICKERS.slice(0, 13).map((ticker, idx) =>
        makeRun(ticker, "running", idx),
      ),
      makeRun("ASML", "failed", 13),
    ];
    mockRunsResponse(mixedRuns);

    const { container } = renderDock();
    const strip = await screen.findByTestId("run-dock-status-filter");
    const expandBtn = screen.getByTestId("run-dock-expand-list-btn");

    expect(strip.className).toContain("print:hidden");
    expect(strip.className).toContain("min-w-0");
    expect(strip.className).toContain("max-w-full");
    expect(expandBtn.className).toContain("print:hidden");
    expect(expandBtn.className).toContain("min-w-0");
    expect(expandBtn.className).toContain("max-w-full");
    expect(strip.textContent).not.toContain("✓");
    expect(expandBtn.textContent).not.toContain("✓");

    // Expand and switch filter to exercise every interactive DOM state
    fireEvent.click(expandBtn);
    fireEvent.click(screen.getByTestId("run-dock-filter-failed"));

    const forbiddenGlassToken = ["al", "glass"].join("-");
    const forbiddenBlurToken = ["backdrop", "blur"].join("-");
    expect(container.innerHTML).not.toContain(forbiddenGlassToken);
    expect(container.innerHTML).not.toContain(forbiddenBlurToken);

    const dockSource = fs.readFileSync(
      path.resolve(__dirname, "../components/RunProgressDock.tsx"),
      "utf8",
    );
    expect(dockSource).not.toContain(forbiddenGlassToken);
    expect(dockSource).not.toContain(forbiddenBlurToken);
  });
});
