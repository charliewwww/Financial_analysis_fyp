/**
 * Unit & component tests for Cycle 183 Track 183A:
 * ProfileNotebookCard per-row Copy / Ask Chat actions, exported pure helpers
 * (`buildNotebookRowAskPrompt`, `resolveNotebookComparePair`), and conditional
 * Compare Top 2 link (`notebook-compare-top2-btn`).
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildNotebookRowAskPrompt,
  ProfileNotebookCard,
  resolveNotebookComparePair,
} from "@/components/ProfileNotebookCard";
import * as api from "@/lib/api";
import * as chatEvents from "@/lib/chat-events";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  saveTickerNote,
  type TickerNoteEntry,
} from "@/lib/ticker-notes-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
}));

const FORBIDDEN_GLASS_TOKEN = ["al", "glass"].join("-");
const FORBIDDEN_BLUR_TOKEN = ["backdrop", "blur"].join("-");
const FORBIDDEN_GLASS_RE = new RegExp(`\\b${FORBIDDEN_GLASS_TOKEN}\\b`);
const FORBIDDEN_BLUR_RE = new RegExp(`\\b${FORBIDDEN_BLUR_TOKEN}\\b`);

beforeEach(() => {
  window.localStorage.clear();
  clearTickerNotes();
  clearPortfolioState();
  clearPinnedTickers();
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766500000,
    count: 0,
    rows: [],
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
  clearTickerNotes();
  clearPortfolioState();
  clearPinnedTickers();
  vi.restoreAllMocks();
});

// ── 1. Pure Helper: buildNotebookRowAskPrompt (3 tests) ──────────────────────

describe("buildNotebookRowAskPrompt pure helper", () => {
  it("builds the exact stress-test prompt for US and HKEX notes, trimming whitespace and flattening line breaks", () => {
    expect(
      buildNotebookRowAskPrompt({
        ticker: "NVDA",
        note: "  Add only on 20d SMA pullback  ",
      }),
    ).toBe(
      'Stress-test my thesis note on NVDA: "Add only on 20d SMA pullback" — what live evidence supports or invalidates it today?',
    );

    expect(
      buildNotebookRowAskPrompt({
        ticker: "0700.HK",
        note: "Core HKEX compounder\nAccumulate near HK$480",
      }),
    ).toBe(
      'Stress-test my thesis note on 0700.HK: "Core HKEX compounder Accumulate near HK$480" — what live evidence supports or invalidates it today?',
    );
  });

  it("normalizes unpadded HKEX codes and handles blank note text cleanly without empty quotes", () => {
    expect(
      buildNotebookRowAskPrompt({
        ticker: " 700.hk ",
        note: "Hold through buyback cadence",
      }),
    ).toBe(
      'Stress-test my thesis note on 0700.HK: "Hold through buyback cadence" — what live evidence supports or invalidates it today?',
    );

    expect(
      buildNotebookRowAskPrompt({
        ticker: "700",
        note: "   ",
      }),
    ).toBe(
      "Stress-test my thesis on 0700.HK — what live evidence supports or invalidates it today?",
    );
  });

  it("never mutates frozen input entries", () => {
    const frozenEntry = Object.freeze({
      ticker: "LLY",
      note: "Keep under 1% risk budget",
    });

    const prompt = buildNotebookRowAskPrompt(frozenEntry);
    expect(prompt).toBe(
      'Stress-test my thesis note on LLY: "Keep under 1% risk budget" — what live evidence supports or invalidates it today?',
    );
    expect(frozenEntry).toEqual({
      ticker: "LLY",
      note: "Keep under 1% risk budget",
    });
  });
});

// ── 2. Pure Helper: resolveNotebookComparePair (4 tests) ─────────────────────

describe("resolveNotebookComparePair pure helper", () => {
  it("returns null when fewer than 2 entries exist", () => {
    expect(resolveNotebookComparePair([])).toBeNull();
    expect(resolveNotebookComparePair([{ ticker: "NVDA" }])).toBeNull();
  });

  it("returns null when duplicate tickers or equivalent HKEX aliases collapse to fewer than 2 distinct symbols", () => {
    expect(
      resolveNotebookComparePair([{ ticker: "nvda" }, { ticker: "NVDA" }]),
    ).toBeNull();

    expect(
      resolveNotebookComparePair([
        { ticker: "700" },
        { ticker: "700.hk" },
        { ticker: "0700.HK" },
      ]),
    ).toBeNull();

    expect(
      resolveNotebookComparePair([{ ticker: "   " }, { ticker: "0700.HK" }]),
    ).toBeNull();
  });

  it("selects the first 2 distinct tickers in entries order with exact href and label", () => {
    const entries: Pick<TickerNoteEntry, "ticker">[] = [
      { ticker: "0700.HK" },
      { ticker: "700" }, // duplicate alias of 0700.HK — skipped
      { ticker: "NVDA" },
      { ticker: "LLY" },
    ];

    expect(resolveNotebookComparePair(entries)).toEqual({
      primary: "0700.HK",
      secondary: "NVDA",
      href: "/tickers?ticker=0700.HK&compare=NVDA",
      label: "Compare 0700.HK vs NVDA",
    });
  });

  it("URL-encodes special ticker symbols and never mutates frozen input arrays", () => {
    const frozenEntries = Object.freeze([
      Object.freeze({ ticker: "BRK/B" }),
      Object.freeze({ ticker: "9988.HK" }),
      Object.freeze({ ticker: "MSFT" }),
    ]);

    const pair = resolveNotebookComparePair(frozenEntries);
    expect(pair).toEqual({
      primary: "BRK/B",
      secondary: "9988.HK",
      href: "/tickers?ticker=BRK%2FB&compare=9988.HK",
      label: "Compare BRK/B vs 9988.HK",
    });
    expect(frozenEntries.map((item) => item.ticker)).toEqual([
      "BRK/B",
      "9988.HK",
      "MSFT",
    ]);
  });
});

// ── 3. Conditional Compare Top 2 Link (5 tests) ──────────────────────────────

describe("ProfileNotebookCard conditional Compare Top 2 link", () => {
  it("hides notebook-compare-top2-btn for 0 or 1 note and renders beside notebook-blitz-btn with Scale icon and solid editorial styling for 2+ notes", () => {
    render(<ProfileNotebookCard />);
    expect(screen.queryByTestId("notebook-compare-top2-btn")).toBeNull();

    act(() => {
      saveTickerNote(
        "NVDA",
        "Hold above 50d SMA",
        new Date("2026-12-23T09:00:00.000Z"),
      );
    });
    expect(screen.queryByTestId("notebook-compare-top2-btn")).toBeNull();

    act(() => {
      saveTickerNote(
        "0700.HK",
        "Accumulate near HK$480",
        new Date("2026-12-24T09:00:00.000Z"),
      );
    });

    const blitzBtn = screen.getByTestId("notebook-blitz-btn");
    const compareLink = screen.getByTestId("notebook-compare-top2-btn");

    expect(compareLink.tagName).toBe("A");
    expect(blitzBtn.nextElementSibling).toBe(compareLink);
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=NVDA",
    );
    expect(compareLink).toHaveTextContent("Compare 0700.HK vs NVDA");
    expect(compareLink.querySelector("svg")).not.toBeNull();
    expect(compareLink.className).toContain("al-print-hide");
    expect(compareLink.className).toContain("print:hidden");
    expect(compareLink.className).toContain("bg-white");
    expect(compareLink.className).toContain("dark:bg-[#161e2e]");
    expect(compareLink.className).toContain("border-[var(--al-outline)]");
    expect(compareLink.className).not.toContain("al-chip-btn");
  });

  it('fires playDeskSound("tick") when notebook-compare-top2-btn is clicked', () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    saveTickerNote(
      "0700.HK",
      "HKEX flagship",
      new Date("2026-12-24T09:00:00.000Z"),
    );
    saveTickerNote(
      "NVDA",
      "AI compute leader",
      new Date("2026-12-23T09:00:00.000Z"),
    );

    render(<ProfileNotebookCard />);
    soundSpy.mockClear();

    const compareLink = screen.getByTestId("notebook-compare-top2-btn");
    const preventNav = (event: Event) => event.preventDefault();
    compareLink.addEventListener("click", preventNav);
    try {
      fireEvent.click(compareLink);
    } finally {
      compareLink.removeEventListener("click", preventNav);
    }
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("dynamically updates Compare Top 2 across Market, In Book, and Pinned filters and hides when < 2 rows are visible", () => {
    saveTickerNote(
      "0700.HK",
      "HKEX internet leader",
      new Date("2026-12-24T10:00:00.000Z"),
    );
    saveTickerNote(
      "NVDA",
      "US GPU leader",
      new Date("2026-12-23T10:00:00.000Z"),
    );
    saveTickerNote(
      "9988.HK",
      "HKEX cloud margin watch",
      new Date("2026-12-22T10:00:00.000Z"),
    );
    saveTickerNote(
      "LLY",
      "US GLP-1 pipeline",
      new Date("2026-12-21T10:00:00.000Z"),
    );

    upsertPortfolioHolding({
      ticker: "9988.HK",
      shares: 100,
      avgCost: 84,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "LLY",
      shares: 5,
      avgCost: 810,
      currency: "USD",
    });

    // Only 1 pinned note -> Pinned filter should hide Compare Top 2
    togglePinnedTicker("NVDA");

    render(<ProfileNotebookCard />);

    // Default All (newest): 0700.HK vs NVDA
    expect(screen.getByTestId("notebook-compare-top2-btn")).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=NVDA",
    );

    // HKEX filter: 0700.HK vs 9988.HK
    fireEvent.click(screen.getByTestId("notebook-filter-hk"));
    expect(screen.getByTestId("notebook-compare-top2-btn")).toHaveTextContent(
      "Compare 0700.HK vs 9988.HK",
    );
    expect(screen.getByTestId("notebook-compare-top2-btn")).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=9988.HK",
    );

    // US filter: NVDA vs LLY
    fireEvent.click(screen.getByTestId("notebook-filter-us"));
    expect(screen.getByTestId("notebook-compare-top2-btn")).toHaveTextContent(
      "Compare NVDA vs LLY",
    );

    // In Book filter: 9988.HK vs LLY
    fireEvent.click(screen.getByTestId("notebook-filter-in-book"));
    expect(screen.getByTestId("notebook-compare-top2-btn")).toHaveTextContent(
      "Compare 9988.HK vs LLY",
    );

    // Pinned filter (1 pinned note): hides Compare Top 2 cleanly
    fireEvent.click(screen.getByTestId("notebook-filter-pinned"));
    expect(screen.queryByTestId("notebook-compare-top2-btn")).toBeNull();

    // Pin a 2nd note live -> Compare Top 2 reappears immediately for the 2 pinned notes
    act(() => {
      togglePinnedTicker("LLY");
    });
    expect(screen.getByTestId("notebook-compare-top2-btn")).toHaveTextContent(
      "Compare NVDA vs LLY",
    );
  });

  it("dynamically updates Compare Top 2 on live Search filtering and hides when fewer than 2 rows match", () => {
    saveTickerNote(
      "0700.HK",
      "Cloud gaming catalyst",
      new Date("2026-12-24T09:00:00.000Z"),
    );
    saveTickerNote(
      "NVDA",
      "AI data-center compute",
      new Date("2026-12-23T09:00:00.000Z"),
    );
    saveTickerNote(
      "MSFT",
      "Cloud enterprise AI margin",
      new Date("2026-12-22T09:00:00.000Z"),
    );

    render(<ProfileNotebookCard />);

    const searchInput = screen.getByTestId("notebook-search-input");

    // "cloud" matches 0700.HK and MSFT -> Compare 0700.HK vs MSFT
    fireEvent.change(searchInput, { target: { value: "cloud" } });
    expect(screen.getByTestId("notebook-compare-top2-btn")).toHaveTextContent(
      "Compare 0700.HK vs MSFT",
    );
    expect(screen.getByTestId("notebook-compare-top2-btn")).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=MSFT",
    );

    // Narrow to 1 match -> Compare Top 2 hides
    fireEvent.change(searchInput, { target: { value: "NVDA" } });
    expect(screen.queryByTestId("notebook-compare-top2-btn")).toBeNull();

    // Narrow to 0 matches -> Compare Top 2 stays hidden
    fireEvent.change(searchInput, { target: { value: "unmatched-xyz" } });
    expect(screen.queryByTestId("notebook-compare-top2-btn")).toBeNull();

    // Clearing search restores Compare 0700.HK vs NVDA
    fireEvent.click(screen.getByTestId("notebook-search-clear"));
    expect(screen.getByTestId("notebook-compare-top2-btn")).toHaveTextContent(
      "Compare 0700.HK vs NVDA",
    );
  });

  it("dynamically updates Compare Top 2 across all 4 Sort lenses (Newest, A–Z, Pinned First, Longest)", () => {
    saveTickerNote(
      "NVDA",
      "Short note",
      new Date("2026-12-24T10:00:00.000Z"),
    );
    saveTickerNote(
      "LLY",
      "Medium-length GLP-1 pipeline conviction note.",
      new Date("2026-12-23T10:00:00.000Z"),
    );
    saveTickerNote(
      "0700.HK",
      "Very detailed HKEX gaming and WeChat cash-flow thesis with clear HK$480 support trigger.",
      new Date("2026-12-22T10:00:00.000Z"),
    );
    saveTickerNote(
      "AAPL",
      "Medium services moat note.",
      new Date("2026-12-21T10:00:00.000Z"),
    );

    togglePinnedTicker("AAPL");
    togglePinnedTicker("0700.HK");

    render(<ProfileNotebookCard />);

    // 1. Newest: NVDA vs LLY
    expect(screen.getByTestId("notebook-compare-top2-btn")).toHaveTextContent(
      "Compare NVDA vs LLY",
    );

    // 2. A–Z: 0700.HK vs AAPL
    fireEvent.click(screen.getByTestId("notebook-sort-alpha"));
    expect(screen.getByTestId("notebook-compare-top2-btn")).toHaveTextContent(
      "Compare 0700.HK vs AAPL",
    );
    expect(screen.getByTestId("notebook-compare-top2-btn")).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=AAPL",
    );

    // 3. Pinned First: 0700.HK (Dec 22 pinned) vs AAPL (Dec 21 pinned)
    fireEvent.click(screen.getByTestId("notebook-sort-pinned"));
    expect(screen.getByTestId("notebook-compare-top2-btn")).toHaveTextContent(
      "Compare 0700.HK vs AAPL",
    );

    // 4. Longest: 0700.HK vs LLY
    fireEvent.click(screen.getByTestId("notebook-sort-longest"));
    expect(screen.getByTestId("notebook-compare-top2-btn")).toHaveTextContent(
      "Compare 0700.HK vs LLY",
    );
    expect(screen.getByTestId("notebook-compare-top2-btn")).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=LLY",
    );
  });
});

// ── 4. Per-Row 1-Click Copy (4 tests) ────────────────────────────────────────

describe("ProfileNotebookCard per-row Copy action", () => {
  it('copies "[TICKER] note" via copyTextToClipboard, plays complete cue, flips ONLY that row to solid emerald <Check /> + Copied for 2s with zero literal ✓', async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    saveTickerNote(
      "0700.HK",
      "Accumulate near HK$480",
      new Date("2026-12-24T09:00:00.000Z"),
    );
    saveTickerNote(
      "NVDA",
      "Wait for 20d SMA retest",
      new Date("2026-12-23T09:00:00.000Z"),
    );

    render(<ProfileNotebookCard />);

    const hkCopyBtn = screen.getByTestId("notebook-copy-row-0700.HK");
    const nvdaCopyBtn = screen.getByTestId("notebook-copy-row-NVDA");

    expect(hkCopyBtn).toHaveAttribute("aria-label", "Copy 0700.HK note");
    expect(hkCopyBtn.textContent).toBe("Copy");
    expect(nvdaCopyBtn.textContent).toBe("Copy");

    await act(async () => {
      fireEvent.click(hkCopyBtn);
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith("[0700.HK] Accumulate near HK$480");
    expect(soundSpy).toHaveBeenCalledWith("complete");

    // ONLY 0700.HK row flips to solid emerald Check + Copied with zero literal ✓
    expect(hkCopyBtn).toHaveAttribute("aria-label", "Copied 0700.HK note");
    expect(hkCopyBtn.textContent).toBe("Copied");
    expect(hkCopyBtn.textContent).not.toContain("✓");
    expect(hkCopyBtn.querySelector("svg")).not.toBeNull();
    expect(hkCopyBtn.className).toContain("bg-emerald-50");
    expect(hkCopyBtn.className).toContain("text-emerald-800");
    expect(hkCopyBtn.className).toContain("dark:bg-[#0f2922]");
    expect(hkCopyBtn.className).toContain("dark:text-emerald-200");

    // Sibling NVDA row stays untouched
    expect(nvdaCopyBtn).toHaveAttribute("aria-label", "Copy NVDA note");
    expect(nvdaCopyBtn.textContent).toBe("Copy");
    expect(nvdaCopyBtn.className).not.toContain("bg-emerald-50");

    // Persists through 1900ms and reverts cleanly at 2000ms
    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(hkCopyBtn.textContent).toBe("Copied");

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(hkCopyBtn.textContent).toBe("Copy");
    expect(hkCopyBtn).toHaveAttribute("aria-label", "Copy 0700.HK note");
  });

  it("transfers the emerald Copied state cleanly when a second row is copied before the first 2s window expires", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    saveTickerNote("0700.HK", "HKEX thesis", new Date("2026-12-24T09:00:00.000Z"));
    saveTickerNote("NVDA", "US GPU thesis", new Date("2026-12-23T09:00:00.000Z"));

    render(<ProfileNotebookCard />);

    const hkCopyBtn = screen.getByTestId("notebook-copy-row-0700.HK");
    const nvdaCopyBtn = screen.getByTestId("notebook-copy-row-NVDA");

    await act(async () => {
      fireEvent.click(hkCopyBtn);
    });
    expect(hkCopyBtn.textContent).toBe("Copied");

    // 1000ms later, copy NVDA -> NVDA becomes Copied, 0700.HK reverts immediately
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    await act(async () => {
      fireEvent.click(nvdaCopyBtn);
    });

    expect(copySpy).toHaveBeenLastCalledWith("[NVDA] US GPU thesis");
    expect(hkCopyBtn.textContent).toBe("Copy");
    expect(nvdaCopyBtn.textContent).toBe("Copied");

    // 1200ms after NVDA click (past 0700.HK's original 2s deadline), NVDA is still Copied
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(nvdaCopyBtn.textContent).toBe("Copied");

    // Remaining 850ms expires NVDA cleanly
    act(() => {
      vi.advanceTimersByTime(850);
    });
    expect(nvdaCopyBtn.textContent).toBe("Copy");
  });

  it("falls back gracefully when copyTextToClipboard returns false or rejects without throwing or firing complete audio", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Clipboard denied"));
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    saveTickerNote("NVDA", "Hold above 50d SMA");

    render(<ProfileNotebookCard />);
    const copyBtn = screen.getByTestId("notebook-copy-row-NVDA");

    // 1. Returns false
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).not.toHaveBeenCalledWith("complete");
    expect(copyBtn.textContent).toBe("Copy");
    expect(copyBtn).toHaveAttribute("aria-label", "Copy NVDA note");

    // 2. Rejects with error
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).not.toHaveBeenCalledWith("complete");
    expect(copyBtn.textContent).toBe("Copy");
    expect(copyBtn.className).not.toContain("bg-emerald-50");
  });

  it("cleans up the row-copy timeout on unmount with zero React warnings and resets state if the copied row is deleted", async () => {
    vi.useFakeTimers();
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    saveTickerNote("0700.HK", "HKEX core", new Date("2026-12-24T09:00:00.000Z"));
    saveTickerNote("NVDA", "US AI core", new Date("2026-12-23T09:00:00.000Z"));

    try {
      const { unmount } = render(<ProfileNotebookCard />);

      // Copy 0700.HK then delete it -> timer clears cleanly
      await act(async () => {
        fireEvent.click(screen.getByTestId("notebook-copy-row-0700.HK"));
      });
      expect(screen.getByTestId("notebook-copy-row-0700.HK").textContent).toBe(
        "Copied",
      );

      clearTimeoutSpy.mockClear();
      fireEvent.click(screen.getByTestId("notebook-delete-btn-0700.HK"));
      expect(clearTimeoutSpy).toHaveBeenCalled();

      // Copy NVDA then unmount mid-timer -> clearTimeout runs & zero console errors
      await act(async () => {
        fireEvent.click(screen.getByTestId("notebook-copy-row-NVDA"));
      });
      expect(screen.getByTestId("notebook-copy-row-NVDA").textContent).toBe(
        "Copied",
      );

      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      clearTimeoutSpy.mockRestore();
    }
  });
});

// ── 5. Per-Row Ask Chat & Craft Invariants (4 tests) ─────────────────────────

describe("ProfileNotebookCard per-row Ask Chat & craft invariants", () => {
  it('calls openEvidenceChat with { ticker, prompt } and plays "tick" audio for US and HKEX rows', () => {
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const dispatchedDetails: Array<
      OpenEvidenceChatDetail & { prompt?: string }
    > = [];
    const onOpenChat = (event: Event) => {
      dispatchedDetails.push(
        (event as CustomEvent<OpenEvidenceChatDetail & { prompt?: string }>)
          .detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);

    saveTickerNote(
      "0700.HK",
      "Accumulate near HK$480",
      new Date("2026-12-24T09:00:00.000Z"),
    );
    saveTickerNote(
      "NVDA",
      "Hold above 50d SMA",
      new Date("2026-12-23T09:00:00.000Z"),
    );

    try {
      render(<ProfileNotebookCard />);
      soundSpy.mockClear();

      fireEvent.click(screen.getByTestId("notebook-ask-row-0700.HK"));
      const expectedHkPrompt = buildNotebookRowAskPrompt({
        ticker: "0700.HK",
        note: "Accumulate near HK$480",
      });
      expect(openChatSpy).toHaveBeenCalledWith({
        ticker: "0700.HK",
        prompt: expectedHkPrompt,
      });
      expect(soundSpy).toHaveBeenCalledWith("tick");

      fireEvent.click(screen.getByTestId("notebook-ask-row-NVDA"));
      const expectedNvdaPrompt = buildNotebookRowAskPrompt({
        ticker: "NVDA",
        note: "Hold above 50d SMA",
      });
      expect(openChatSpy).toHaveBeenLastCalledWith({
        ticker: "NVDA",
        prompt: expectedNvdaPrompt,
      });
      expect(soundSpy).toHaveBeenCalledTimes(2);

      expect(dispatchedDetails).toEqual([
        { ticker: "0700.HK", prompt: expectedHkPrompt },
        { ticker: "NVDA", prompt: expectedNvdaPrompt },
      ]);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);
    }
  });

  it("renders accessible Ask Chat label + icon, hides row Copy/Ask Chat during inline Edit, and uses updated note text after saving", () => {
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");

    saveTickerNote("NVDA", "Initial thesis", new Date("2026-12-24T09:00:00.000Z"));
    render(<ProfileNotebookCard />);

    const askBtn = screen.getByTestId("notebook-ask-row-NVDA");
    expect(askBtn).toHaveAttribute(
      "aria-label",
      "Stress-test NVDA note in Evidence Chat",
    );
    expect(askBtn).toHaveTextContent("Ask Chat");
    expect(askBtn.querySelector("svg")).not.toBeNull();

    // Entering Edit mode hides the non-editing action bar (including Copy & Ask Chat)
    fireEvent.click(screen.getByTestId("notebook-edit-btn-NVDA"));
    expect(screen.queryByTestId("notebook-copy-row-NVDA")).toBeNull();
    expect(screen.queryByTestId("notebook-ask-row-NVDA")).toBeNull();

    // Saving updated text restores Copy & Ask Chat and Ask Chat uses the updated note
    fireEvent.change(screen.getByTestId("notebook-edit-input-NVDA"), {
      target: { value: "Trim 25% into parabolic resistance" },
    });
    fireEvent.click(screen.getByTestId("notebook-edit-save-NVDA"));

    expect(screen.getByTestId("notebook-copy-row-NVDA")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("notebook-ask-row-NVDA"));
    expect(openChatSpy).toHaveBeenCalledWith({
      ticker: "NVDA",
      prompt: buildNotebookRowAskPrompt({
        ticker: "NVDA",
        note: "Trim 25% into parabolic resistance",
      }),
    });
  });

  it("places Pin, Copy, Ask Chat, Edit, Delete, and Desk as direct siblings with zero nested interactive controls", () => {
    saveTickerNote("0700.HK", "Core HKEX holding");
    render(<ProfileNotebookCard />);

    const row = screen.getByTestId("notebook-row-0700.HK");
    const pinBtn = within(row).getByTestId("notebook-pin-btn-0700.HK");
    const copyBtn = within(row).getByTestId("notebook-copy-row-0700.HK");
    const askBtn = within(row).getByTestId("notebook-ask-row-0700.HK");
    const editBtn = within(row).getByTestId("notebook-edit-btn-0700.HK");
    const deleteBtn = within(row).getByTestId("notebook-delete-btn-0700.HK");
    const deskLink = within(row).getByTestId("notebook-desk-link-0700.HK");

    const actionBar = pinBtn.parentElement;
    expect(actionBar).not.toBeNull();
    for (const control of [copyBtn, askBtn, editBtn, deleteBtn, deskLink]) {
      expect(control.parentElement).toBe(actionBar);
    }

    // Zero nested interactive controls (no button inside anchor or anchor inside button)
    for (const anchor of row.querySelectorAll("a")) {
      expect(anchor.querySelector("button")).toBeNull();
    }
    for (const button of row.querySelectorAll("button")) {
      expect(button.querySelector("a")).toBeNull();
    }
  });

  it("enforces zero forbidden glass/blur tokens, single useEffect without setState, zero duplicate checkmarks, print:hidden, and mobile-safe wrap classes", async () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/ProfileNotebookCard.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(source).not.toMatch(FORBIDDEN_BLUR_RE);

    const effectMatches =
      source.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    expect(effectMatches.length).toBe(1);
    for (const effectBlock of effectMatches) {
      expect(effectBlock).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }

    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    saveTickerNote("0700.HK", "Core HKEX holding");
    saveTickerNote("NVDA", "Core US AI holding");

    const { container } = render(<ProfileNotebookCard />);

    // Flip 0700.HK row Copy into active emerald state to verify active DOM too
    await act(async () => {
      fireEvent.click(screen.getByTestId("notebook-copy-row-0700.HK"));
    });

    expect(container.innerHTML).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(container.innerHTML).not.toMatch(FORBIDDEN_BLUR_RE);

    for (const el of container.querySelectorAll("button, a, span")) {
      if (el.querySelector("svg")) {
        expect(el.textContent ?? "").not.toContain("✓");
        expect(el.textContent ?? "").not.toContain("★");
      }
    }

    const compareLink = screen.getByTestId("notebook-compare-top2-btn");
    const copyBtn = screen.getByTestId("notebook-copy-row-0700.HK");
    const askBtn = screen.getByTestId("notebook-ask-row-0700.HK");

    for (const ctrl of [compareLink, copyBtn, askBtn]) {
      expect(ctrl.className).toContain("al-print-hide");
      expect(ctrl.className).toContain("print:hidden");
      expect(ctrl.className).toContain("whitespace-nowrap");
      expect(ctrl.className).not.toContain("al-chip-btn");
      expect(ctrl.className).not.toMatch(FORBIDDEN_GLASS_RE);
      expect(ctrl.className).not.toMatch(FORBIDDEN_BLUR_RE);
    }

    // Mobile-safe parents
    for (const parent of [compareLink.parentElement, copyBtn.parentElement]) {
      expect(parent?.className).toContain("min-w-0");
      expect(parent?.className).toContain("max-w-full");
      expect(parent?.className).toContain("flex-wrap");
    }
  });
});
