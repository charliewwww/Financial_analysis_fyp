/**
 * Track 151C — Landmark 100th Vitest Suite:
 * OvernightDock & hub-nav contract, routing integrity, Markdown summary export,
 * tactile desk audio cues, Copy Summary lifecycle, and zero-glass/zero-blur guards.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { findActiveHubSubNavHref, type HubSubNavItem } from "@/components/HubSubNav";
import {
  OvernightDock,
  buildOvernightDockMarkdown,
  hasOvernightDockBatch,
} from "@/components/overnight/OvernightDock";
import type { OvernightStatus } from "@/components/overnight/OvernightContext";
import * as deskAudio from "@/lib/desk-audio";
import {
  DESK_SUB_NAV,
  PERFORMANCE_SUB_NAV,
  RESEARCH_SUB_NAV,
  SYSTEM_SUB_NAV,
} from "@/lib/hub-nav";
import * as tearSheet from "@/lib/tear-sheet";

const IDLE_STATUS: OvernightStatus = {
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
};

const { mockUseOvernight } = vi.hoisted(() => ({
  mockUseOvernight: vi.fn(() => ({
    status: {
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
    } as OvernightStatus,
    start: vi.fn(),
    stop: vi.fn(),
  })),
}));

vi.mock("@/components/overnight/OvernightContext", () => ({
  useOvernight: () => mockUseOvernight(),
}));

function makeStatus(overrides: Partial<OvernightStatus> = {}): OvernightStatus {
  return {
    ...IDLE_STATUS,
    ...overrides,
  };
}

function assertDomZeroGlassOrBlur(container: HTMLElement) {
  expect(container.querySelector(".al-glass")).toBeNull();
  const elements = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(/\bal-glass\b/);
    expect(cls).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
  }
}

beforeEach(() => {
  vi.useRealTimers();
  mockUseOvernight.mockReturnValue({
    status: makeStatus(),
    start: vi.fn(),
    stop: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── 1. hub-nav.ts contract & routing integrity ───────────────────────────────

describe("hub-nav.ts contract & routing integrity", () => {
  const ALL_HUB_GROUPS: ReadonlyArray<{
    name: string;
    items: readonly HubSubNavItem[];
  }> = [
    { name: "DESK_SUB_NAV", items: DESK_SUB_NAV },
    { name: "RESEARCH_SUB_NAV", items: RESEARCH_SUB_NAV },
    { name: "PERFORMANCE_SUB_NAV", items: PERFORMANCE_SUB_NAV },
    { name: "SYSTEM_SUB_NAV", items: SYSTEM_SUB_NAV },
  ];

  it("defines non-empty labels & descriptions and unique '/'-prefixed hrefs with zero trailing slashes across all 4 hubs", () => {
    const globalHrefs = new Set<string>();

    for (const group of ALL_HUB_GROUPS) {
      expect(group.items.length, `${group.name} must be non-empty`).toBeGreaterThan(0);
      const localHrefs = new Set<string>();

      for (const item of group.items) {
        expect(item.label.trim().length, `${group.name} label`).toBeGreaterThan(0);
        expect(
          item.description?.trim().length ?? 0,
          `${group.name}:${item.href} description`,
        ).toBeGreaterThan(0);
        expect(item.href.startsWith("/")).toBe(true);
        expect(item.href).not.toMatch(/\/$/);
        expect(item.href).not.toMatch(/\s/);
        expect(localHrefs.has(item.href)).toBe(false);
        expect(globalHrefs.has(item.href)).toBe(false);
        localHrefs.add(item.href);
        globalHrefs.add(item.href);
      }
    }

    expect(globalHrefs.size).toBe(10);
  });

  it("resolves every hub-nav item cleanly via findActiveHubSubNavHref for exact paths and trailing slashes", () => {
    for (const group of ALL_HUB_GROUPS) {
      for (const item of group.items) {
        expect(findActiveHubSubNavHref(item.href, group.items)).toBe(item.href);
        expect(findActiveHubSubNavHref(`${item.href}/`, group.items)).toBe(item.href);
      }
    }
  });

  it("resolves nested detail routes cleanly across Desk, Research, Performance, and System hubs", () => {
    expect(findActiveHubSubNavHref("/tickers/NVDA", DESK_SUB_NAV)).toBe("/tickers");
    expect(findActiveHubSubNavHref("/tickers/0700.HK", DESK_SUB_NAV)).toBe("/tickers");
    expect(findActiveHubSubNavHref("/list/hkex", DESK_SUB_NAV)).toBe("/list");
    expect(findActiveHubSubNavHref("/sectors/ai_semiconductors", DESK_SUB_NAV)).toBe(
      "/sectors",
    );

    expect(findActiveHubSubNavHref("/signals/99", RESEARCH_SUB_NAV)).toBe("/signals");
    expect(findActiveHubSubNavHref("/reports/42", RESEARCH_SUB_NAV)).toBe("/reports");

    expect(findActiveHubSubNavHref("/performance/32-cell", PERFORMANCE_SUB_NAV)).toBe(
      "/performance",
    );
    expect(findActiveHubSubNavHref("/accuracy/ablation", PERFORMANCE_SUB_NAV)).toBe(
      "/accuracy",
    );

    expect(findActiveHubSubNavHref("/observability/rag", SYSTEM_SUB_NAV)).toBe(
      "/observability",
    );
    expect(findActiveHubSubNavHref("/spend/runs", SYSTEM_SUB_NAV)).toBe("/spend");
    expect(findActiveHubSubNavHref("/settings/providers", SYSTEM_SUB_NAV)).toBe(
      "/settings",
    );
  });

  it("enforces segment-boundary isolation and prevents cross-hub false matches", () => {
    expect(findActiveHubSubNavHref("/tickers-archive", DESK_SUB_NAV)).toBeNull();
    expect(findActiveHubSubNavHref("/reports2", RESEARCH_SUB_NAV)).toBeNull();
    expect(findActiveHubSubNavHref("/signals-v2", RESEARCH_SUB_NAV)).toBeNull();
    expect(findActiveHubSubNavHref("/settings-beta", SYSTEM_SUB_NAV)).toBeNull();

    // Cross-hub routes never falsely activate sibling hubs
    expect(findActiveHubSubNavHref("/reports/42", DESK_SUB_NAV)).toBeNull();
    expect(findActiveHubSubNavHref("/tickers/NVDA", RESEARCH_SUB_NAV)).toBeNull();
    expect(findActiveHubSubNavHref("/settings", PERFORMANCE_SUB_NAV)).toBeNull();
    expect(findActiveHubSubNavHref("/performance", SYSTEM_SUB_NAV)).toBeNull();
  });
});

// ── 2. buildOvernightDockMarkdown pure helper suite ──────────────────────────

describe("buildOvernightDockMarkdown", () => {
  it("returns empty string for null, undefined, or idle overnight status", () => {
    expect(hasOvernightDockBatch(null)).toBe(false);
    expect(hasOvernightDockBatch(undefined)).toBe(false);
    expect(hasOvernightDockBatch(IDLE_STATUS)).toBe(false);

    expect(buildOvernightDockMarkdown(null)).toBe("");
    expect(buildOvernightDockMarkdown(undefined)).toBe("");
    expect(buildOvernightDockMarkdown(IDLE_STATUS)).toBe("");
    expect(
      buildOvernightDockMarkdown(
        makeStatus({
          running: false,
          mode: "once",
          tickers: ["NVDA"],
          completedRuns: 0,
          failedRuns: 0,
          lastError: null,
        }),
      ),
    ).toBe("");
  });

  it("builds structured Markdown for an active running overnight loop batch", () => {
    const startedAt = 1_700_000_000_000;
    const status = makeStatus({
      running: true,
      mode: "loop",
      label: "Watchlist Night Sweep",
      tickers: ["NVDA", "0700.HK", "MSFT"],
      currentTicker: "0700.HK",
      currentIndex: 1,
      cycle: 2,
      completedRuns: 4,
      failedRuns: 0,
      startedAt,
      lastError: null,
    });

    const md = buildOvernightDockMarkdown(status, { nowMs: startedAt + 125_000 });

    expect(md).toContain("# MarketPulse Overnight Batch Summary");
    expect(md).toContain("- **Session:** Watchlist Night Sweep");
    expect(md).toContain("- **Status:** Running");
    expect(md).toContain("- **Mode:** Loop · Cycle 2");
    expect(md).toContain("- **Runs:** 4 completed · 0 failed (4 total)");
    expect(md).toContain("- **Queue:** 2/3 tickers (current: 0700.HK)");
    expect(md).toContain("- **Elapsed:** 2m 5s");
    expect(md).toContain("## Watchlist Queue");
    expect(md).toContain("| 1 | NVDA | Processed |");
    expect(md).toContain("| 2 | 0700.HK | Analysing |");
    expect(md).toContain("| 3 | MSFT | Processed |");
    expect(md).not.toContain("Last Error");
  });

  it("builds structured Markdown for a cleanly completed single-pass batch", () => {
    const startedAt = 1_700_000_000_000;
    const status = makeStatus({
      running: false,
      mode: "once",
      label: null,
      tickers: ["NVDA", "AAPL"],
      currentTicker: null,
      currentIndex: 1,
      cycle: 1,
      completedRuns: 8,
      failedRuns: 0,
      startedAt,
      lastError: null,
    });

    const md = buildOvernightDockMarkdown(status, { nowMs: startedAt + 3_720_000 });

    expect(md).toContain("# MarketPulse Overnight Batch Summary");
    expect(md).toContain("- **Session:** Overnight single pass");
    expect(md).toContain("- **Status:** Completed");
    expect(md).toContain("- **Mode:** Single pass");
    expect(md).toContain("- **Runs:** 8 completed · 0 failed (8 total)");
    expect(md).toContain("- **Queue:** 2 tickers");
    expect(md).toContain("- **Elapsed:** 1h 2m");
    expect(md).toContain("| 1 | NVDA | Completed |");
    expect(md).toContain("| 2 | AAPL | Completed |");
    expect(md).not.toContain("Last Error");
  });

  it("builds structured Markdown for failed and partial batches with error callout and table escaping", () => {
    const startedAt = 1_700_000_000_000;

    const failedStatus = makeStatus({
      running: false,
      mode: "once",
      tickers: ["NVDA", "0700.HK"],
      completedRuns: 0,
      failedRuns: 2,
      startedAt,
      lastError: "Provider   rate limit\nexceeded",
    });
    const failedMd = buildOvernightDockMarkdown(failedStatus, {
      nowMs: startedAt + 42_000,
    });
    expect(failedMd).toContain("- **Status:** Failed");
    expect(failedMd).toContain("- **Runs:** 0 completed · 2 failed (2 total)");
    expect(failedMd).toContain("- **Elapsed:** 42s");
    expect(failedMd).toContain("| 1 | NVDA | Failed |");
    expect(failedMd).toContain("| 2 | 0700.HK | Failed |");
    expect(failedMd).toContain("> **Last Error:** Provider rate limit exceeded");

    const partialStatus = makeStatus({
      running: false,
      mode: "loop",
      label: "HK | US Overnight",
      tickers: ["NVDA", "9988.HK"],
      cycle: 1,
      completedRuns: 3,
      failedRuns: 1,
      startedAt: null,
      lastError: "Transient timeout on 9988.HK",
    });
    const partialMd = buildOvernightDockMarkdown(partialStatus);
    expect(partialMd).toContain("- **Status:** Partial");
    expect(partialMd).toContain("- **Runs:** 3 completed · 1 failed (4 total)");
    expect(partialMd).toContain("- **Elapsed:** —");
    expect(partialMd).toContain("| 1 | NVDA | Partial / Stopped |");
    expect(partialMd).toContain("| 2 | 9988.HK | Partial / Stopped |");
    expect(partialMd).toContain("> **Last Error:** Transient timeout on 9988.HK");
  });
});

// ── 3. <OvernightDock /> component behavior & microinteractions ──────────────

describe("<OvernightDock /> component behavior", () => {
  it("stays hidden when idle with no active or completed overnight job", () => {
    mockUseOvernight.mockReturnValue({
      status: IDLE_STATUS,
      start: vi.fn(),
      stop: vi.fn(),
    });

    const { container } = render(<OvernightDock />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId("overnight-dock")).not.toBeInTheDocument();
    expect(screen.queryByTestId("overnight-dock-pill")).not.toBeInTheDocument();
  });

  it("renders active running expanded card, collapses to pill and re-expands with playDeskSound('tick')", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    mockUseOvernight.mockReturnValue({
      status: makeStatus({
        running: true,
        mode: "loop",
        label: "Overnight Core Desk",
        tickers: ["NVDA", "0700.HK"],
        currentTicker: "NVDA",
        currentIndex: 0,
        cycle: 1,
        completedRuns: 2,
        failedRuns: 0,
        startedAt: Date.now() - 35_000,
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });

    render(<OvernightDock />);

    // Defaults to expanded while actively running
    const dock = screen.getByTestId("overnight-dock");
    expect(dock).toHaveClass(
      "print:hidden",
      "max-w-[calc(100vw-2rem)]",
      "bg-white",
      "dark:bg-[#161e2e]",
    );
    expect(screen.getByText("Overnight Core Desk")).toBeInTheDocument();
    expect(screen.getByText("NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("overnight-dock-copy-btn")).toBeInTheDocument();

    const collapseBtn = screen.getByTestId("overnight-dock-toggle-btn");
    expect(collapseBtn).toHaveAttribute("aria-expanded", "true");

    // Collapse to compact pill -> fires tick
    fireEvent.click(collapseBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("overnight-dock")).not.toBeInTheDocument();

    const pill = screen.getByTestId("overnight-dock-pill");
    expect(pill).toHaveClass(
      "print:hidden",
      "max-w-[calc(100vw-2rem)]",
      "bg-white",
      "dark:bg-[#161e2e]",
    );
    expect(pill).toHaveTextContent("NVDA · 1/2");

    // Expand back -> fires tick
    const expandBtn = screen.getByTestId("overnight-dock-toggle-btn");
    expect(expandBtn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(expandBtn);
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(playSpy).toHaveBeenLastCalledWith("tick");
    expect(screen.getByTestId("overnight-dock")).toBeInTheDocument();
  });

  it("renders a cleanly completed batch as a compact pill by default, expands with tick, and dismisses cleanly", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    mockUseOvernight.mockReturnValue({
      status: makeStatus({
        running: false,
        mode: "once",
        tickers: ["NVDA", "MSFT"],
        completedRuns: 6,
        failedRuns: 0,
        startedAt: Date.now() - 90_000,
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });

    render(<OvernightDock />);

    // Defaults to compact completed pill
    const pill = screen.getByTestId("overnight-dock-pill");
    expect(pill).toHaveTextContent("Overnight batch complete");
    expect(pill).toHaveTextContent("6 done");

    // Expand to view full completed summary + Copy Summary control
    fireEvent.click(screen.getByTestId("overnight-dock-toggle-btn"));
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("overnight-dock")).toBeInTheDocument();
    expect(screen.getByTestId("overnight-dock-copy-btn")).toBeInTheDocument();

    // Dismiss hides the finished dock completely
    fireEvent.click(screen.getByTestId("overnight-dock-dismiss-btn"));
    expect(screen.queryByTestId("overnight-dock")).not.toBeInTheDocument();
    expect(screen.queryByTestId("overnight-dock-pill")).not.toBeInTheDocument();
  });

  it("overnight-dock-copy-btn copies Markdown, fires tick, flips to emerald single-SVG Check + Copied without '✓', and resets at 2000ms", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-01T08:00:00Z"));

    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const activeStatus = makeStatus({
      running: true,
      mode: "loop",
      label: "US + HK Night Loop",
      tickers: ["NVDA", "0700.HK"],
      currentTicker: "NVDA",
      currentIndex: 0,
      cycle: 2,
      completedRuns: 3,
      failedRuns: 0,
      startedAt: Date.now() - 65_000,
    });

    mockUseOvernight.mockReturnValue({
      status: activeStatus,
      start: vi.fn(),
      stop: vi.fn(),
    });

    render(<OvernightDock />);

    const copyBtn = screen.getByTestId("overnight-dock-copy-btn");
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn).toHaveTextContent("Copy Summary");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith(buildOvernightDockMarkdown(activeStatus));
    expect(playSpy).toHaveBeenCalledWith("tick");

    // Solid emerald single-SVG <Check /> + "Copied" with zero literal "✓"
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("text-emerald-700");
    expect(copyBtn.className).toContain("dark:bg-emerald-950/60");
    expect(copyBtn.className).toContain("dark:text-emerald-300");

    // Still Copied at 1999ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    // Resets back to Copy Summary at 2000ms
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveTextContent("Copy Summary");
  });

  it("overnight-dock-copy-btn ignores failed clipboard writes cleanly", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(false);
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    mockUseOvernight.mockReturnValue({
      status: makeStatus({
        running: true,
        mode: "once",
        tickers: ["NVDA"],
        currentTicker: "NVDA",
        currentIndex: 0,
        cycle: 1,
        startedAt: Date.now() - 10_000,
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });

    render(<OvernightDock />);
    const copyBtn = screen.getByTestId("overnight-dock-copy-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Copy Summary");
    expect(copyBtn.className).not.toContain("bg-emerald-50");
    expect(playSpy).not.toHaveBeenCalled();
  });

  it("cleans up the 2000ms copy reset timer on unmount without errors", async () => {
    vi.useFakeTimers();
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    mockUseOvernight.mockReturnValue({
      status: makeStatus({
        running: true,
        mode: "once",
        tickers: ["AAPL"],
        currentTicker: "AAPL",
        currentIndex: 0,
        cycle: 1,
        startedAt: Date.now() - 5_000,
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });

    const { unmount } = render(<OvernightDock />);
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    await act(async () => {
      fireEvent.click(screen.getByTestId("overnight-dock-copy-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("overnight-dock-copy-btn")).toHaveTextContent("Copied");

    clearTimeoutSpy.mockClear();
    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    }).not.toThrow();
  });

  it("fires ref-gated playDeskSound('complete') once on running->completed transition, never on mount, and never on failure", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const startedAt = Date.now() - 60_000;

    // 1. Mounting already completed MUST NOT fire "complete"
    mockUseOvernight.mockReturnValue({
      status: makeStatus({
        running: false,
        mode: "once",
        tickers: ["NVDA"],
        completedRuns: 4,
        failedRuns: 0,
        startedAt,
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });

    const firstRender = render(<OvernightDock />);
    expect(playSpy).not.toHaveBeenCalledWith("complete");
    firstRender.unmount();

    // 2. Mounting running -> running progress -> cleanly completed fires "complete" ONCE
    const runningStatus = makeStatus({
      running: true,
      mode: "once",
      tickers: ["NVDA", "0700.HK"],
      currentTicker: "NVDA",
      currentIndex: 0,
      cycle: 1,
      completedRuns: 0,
      failedRuns: 0,
      startedAt,
    });
    mockUseOvernight.mockReturnValue({
      status: runningStatus,
      start: vi.fn(),
      stop: vi.fn(),
    });

    const { rerender } = render(<OvernightDock />);
    expect(playSpy).not.toHaveBeenCalledWith("complete");

    // Still running after first ticker completes -> still silent
    mockUseOvernight.mockReturnValue({
      status: makeStatus({
        ...runningStatus,
        currentTicker: "0700.HK",
        currentIndex: 1,
        completedRuns: 2,
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });
    rerender(<OvernightDock />);
    expect(playSpy).not.toHaveBeenCalledWith("complete");

    // Transition cleanly from running -> completed
    mockUseOvernight.mockReturnValue({
      status: makeStatus({
        ...runningStatus,
        running: false,
        currentTicker: null,
        completedRuns: 4,
        failedRuns: 0,
        lastError: null,
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });
    rerender(<OvernightDock />);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("complete");

    // Subsequent completed re-render does NOT re-fire
    rerender(<OvernightDock />);
    expect(playSpy).toHaveBeenCalledTimes(1);

    // 3. New running batch transitioning to failed/partial MUST NOT fire "complete"
    mockUseOvernight.mockReturnValue({
      status: makeStatus({
        running: true,
        mode: "once",
        tickers: ["MSFT"],
        currentTicker: "MSFT",
        currentIndex: 0,
        cycle: 1,
        completedRuns: 0,
        failedRuns: 0,
        startedAt: startedAt + 10_000,
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });
    rerender(<OvernightDock />);

    mockUseOvernight.mockReturnValue({
      status: makeStatus({
        running: false,
        mode: "once",
        tickers: ["MSFT"],
        currentTicker: null,
        currentIndex: 0,
        cycle: 1,
        completedRuns: 1,
        failedRuns: 1,
        startedAt: startedAt + 10_000,
        lastError: "Upstream timeout",
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });
    rerender(<OvernightDock />);
    expect(playSpy).toHaveBeenCalledTimes(1);
  });

  it("invokes stop() and suppresses the completion chime when user manually halts an active batch", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const stopMock = vi.fn();
    const startedAt = Date.now() - 20_000;

    mockUseOvernight.mockReturnValue({
      status: makeStatus({
        running: true,
        mode: "loop",
        tickers: ["NVDA", "AAPL"],
        currentTicker: "AAPL",
        currentIndex: 1,
        cycle: 1,
        completedRuns: 2,
        failedRuns: 0,
        startedAt,
      }),
      start: vi.fn(),
      stop: stopMock,
    });

    const { rerender } = render(<OvernightDock />);
    fireEvent.click(screen.getByRole("button", { name: "Stop overnight session" }));
    expect(stopMock).toHaveBeenCalledTimes(1);

    // Simulate context updating running -> false after manual Stop
    mockUseOvernight.mockReturnValue({
      status: makeStatus({
        running: false,
        mode: "loop",
        tickers: ["NVDA", "AAPL"],
        currentTicker: null,
        currentIndex: 1,
        cycle: 1,
        completedRuns: 2,
        failedRuns: 0,
        startedAt,
      }),
      start: vi.fn(),
      stop: stopMock,
    });
    rerender(<OvernightDock />);
    expect(playSpy).not.toHaveBeenCalledWith("complete");
  });
});

// ── 4. Static + DOM zero .al-glass & zero backdrop-blur guards ───────────────

describe("<OvernightDock /> zero .al-glass & zero backdrop-blur guards", () => {
  it("renders zero .al-glass and zero backdrop-blur across active, pill, completed, and failed DOM states", () => {
    const startedAt = Date.now() - 45_000;

    // 1. Active expanded + collapsed active pill
    mockUseOvernight.mockReturnValue({
      status: makeStatus({
        running: true,
        mode: "loop",
        tickers: ["NVDA", "0700.HK"],
        currentTicker: "NVDA",
        currentIndex: 0,
        cycle: 2,
        completedRuns: 3,
        failedRuns: 0,
        startedAt,
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });

    const { container, rerender } = render(<OvernightDock />);
    assertDomZeroGlassOrBlur(container);

    fireEvent.click(screen.getByTestId("overnight-dock-toggle-btn"));
    expect(screen.getByTestId("overnight-dock-pill")).toBeInTheDocument();
    assertDomZeroGlassOrBlur(container);

    // 2. Cleanly completed pill + expanded completed card
    mockUseOvernight.mockReturnValue({
      status: makeStatus({
        running: false,
        mode: "once",
        tickers: ["NVDA", "0700.HK"],
        completedRuns: 4,
        failedRuns: 0,
        startedAt,
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });
    rerender(<OvernightDock />);
    expect(screen.getByTestId("overnight-dock-pill")).toBeInTheDocument();
    assertDomZeroGlassOrBlur(container);

    fireEvent.click(screen.getByTestId("overnight-dock-toggle-btn"));
    expect(screen.getByTestId("overnight-dock")).toBeInTheDocument();
    assertDomZeroGlassOrBlur(container);

    // 3. Failed/error expanded state
    mockUseOvernight.mockReturnValue({
      status: makeStatus({
        running: false,
        mode: "once",
        tickers: ["NVDA"],
        completedRuns: 0,
        failedRuns: 2,
        startedAt,
        lastError: "Provider quota exceeded",
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });
    rerender(<OvernightDock />);
    expect(screen.getByTestId("overnight-dock-error")).toBeInTheDocument();
    assertDomZeroGlassOrBlur(container);
  });

  it("enforces zero .al-glass, zero backdrop-blur, solid opaque tokens, and print:hidden statically in OvernightDock.tsx", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/overnight/OvernightDock.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");

    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
    expect(source).toContain(
      "border-[var(--al-outline)] bg-white shadow-xl dark:bg-[#161e2e]",
    );
    expect(source).toContain("print:hidden");
    expect(source).toContain("max-w-[calc(100vw-2rem)]");
  });
});
