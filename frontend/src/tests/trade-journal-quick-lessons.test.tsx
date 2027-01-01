/**
 * Unit & integration tests for Cycle 182 Track 182C:
 * TradeJournalPanel Quick-Lesson Starter Chips & Conditional `With Lesson (N)` Filter
 * (187th Vitest Suite — 20 focused tests)
 *
 * Covers:
 * - Pure `JOURNAL_QUICK_LESSON_PRESETS` (5 institutional post-trade lesson starters)
 *   and `hasJournalLesson` predicate.
 * - 1-tap Quick-Lesson Starter Pills inside `journal-manual-log-modal`
 *   (`journal-manual-lesson-presets`): active/inactive brushed-gold Light/Dark states,
 *   toggle-off to empty, switching, bidirectional input sync, tick audio, and persistence.
 * - Conditional `With Lesson (N)` ledger filter (`journal-filter-with-lesson`):
 *   currency-scoped counting, inline lesson live updates, desktop & mobile filtering,
 *   composition with status/In Book/outcome/search/sort filters, derived auto-clear
 *   when count drops to 0, Reset/Show all/Clear/manual-save resets, Copy Brief + Hide $,
 *   print hiding, mobile wrapping, and strict solid-surface editorial craft.
 */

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
  clearTradeJournalFxCache,
  hasJournalLesson,
  JOURNAL_QUICK_LESSON_PRESETS,
  TradeJournalPanel,
} from "@/components/TradeJournalPanel";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
  readTradeJournal,
  type TradeJournalEntry,
} from "@/lib/trade-journal-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMe: vi.fn(),
  fetchAuthConfig: vi.fn(),
  fetchWatchlist: vi.fn(),
  fetchAgents: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchSignals: vi.fn(),
  updateMe: vi.fn(),
}));

const FORBIDDEN_GLASS_CLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR_UTILITY = ["backdrop", "blur"].join("-");

function makeEntry(
  overrides: Partial<TradeJournalEntry> & { id: string; ticker: string },
): TradeJournalEntry {
  return {
    createdAt: "2026-12-20T08:00:00Z",
    currencyPrefix: overrides.ticker.endsWith(".HK") ? "HK$" : "$",
    direction: "LONG",
    stance: "BULLISH",
    entryPrice: 100,
    stopPrice: 95,
    targetPrice: 115,
    plannedRr: 3,
    shares: 50,
    lots: null,
    lotSize: null,
    notional: 5000,
    riskAmount: 250,
    riskPct: 1,
    note: "Clean technical setup",
    lesson: null,
    status: "planned",
    ...overrides,
  };
}

function getDesktopRowIds(): string[] {
  const table = screen.getByTestId("journal-desktop-table");
  return Array.from(
    table.querySelectorAll<HTMLElement>("tr[data-testid^='journal-row-']"),
  ).map((row) =>
    (row.getAttribute("data-testid") ?? "").replace("journal-row-", ""),
  );
}

function getMobileCardIds(): string[] {
  const cards = screen.getByTestId("journal-mobile-cards");
  return Array.from(
    cards.querySelectorAll<HTMLElement>(
      "article[data-testid^='journal-mobile-card-']",
    ),
  ).map((card) =>
    (card.getAttribute("data-testid") ?? "").replace("journal-mobile-card-", ""),
  );
}

function fillValidUsManualForm(ticker = "NVDA") {
  fireEvent.change(screen.getByTestId("journal-manual-ticker"), {
    target: { value: ticker },
  });
  fireEvent.change(screen.getByTestId("journal-manual-shares"), {
    target: { value: "25" },
  });
  fireEvent.change(screen.getByTestId("journal-manual-entry"), {
    target: { value: "200" },
  });
  fireEvent.change(screen.getByTestId("journal-manual-stop"), {
    target: { value: "190" },
  });
  fireEvent.change(screen.getByTestId("journal-manual-target"), {
    target: { value: "225" },
  });
}

beforeEach(() => {
  window.localStorage.clear();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearPortfolioState();
  resetPersonalRiskProfile();
  clearTradeJournalFxCache();
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766200000,
    count: 0,
    rows: [],
  });
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearPortfolioState();
  resetPersonalRiskProfile();
  clearTradeJournalFxCache();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Pure presets & hasJournalLesson helper (4 tests) ──────────────────────

describe("JOURNAL_QUICK_LESSON_PRESETS & hasJournalLesson (pure helpers)", () => {
  it("exports exactly 5 institutional quick-lesson presets with exact ids, labels, texts, <=160 chars, and zero raw dollar amounts", () => {
    expect(JOURNAL_QUICK_LESSON_PRESETS).toHaveLength(5);
    expect(JOURNAL_QUICK_LESSON_PRESETS).toEqual([
      {
        id: "pullback",
        label: "Waited for pullback",
        text: "Waited for pullback to key support before entry.",
      },
      {
        id: "honored_stop",
        label: "Honored hard stop",
        text: "Honored hard stop without moving risk.",
      },
      {
        id: "scaled_2r",
        label: "Scaled out at 2R",
        text: "Scaled partial profits into strength at 2R.",
      },
      {
        id: "earnings_size",
        label: "Sized for earnings",
        text: "Halved position size ahead of binary earnings.",
      },
      {
        id: "fomo_chase",
        label: "Chased — FOMO",
        text: "Chased extended breakout — wait for retest next time.",
      },
    ]);

    for (const preset of JOURNAL_QUICK_LESSON_PRESETS) {
      expect(preset.text.length).toBeLessThanOrEqual(160);
      expect(preset.text).not.toContain("$");
      expect(preset.text).not.toContain("HK$");
      expect(preset.label).not.toContain("$");
    }
  });

  it("hasJournalLesson returns true for trimmed non-empty lessons including single-char and padded strings", () => {
    expect(hasJournalLesson({ lesson: "Honored hard stop." })).toBe(true);
    expect(hasJournalLesson({ lesson: "   Waited for pullback   " })).toBe(
      true,
    );
    expect(hasJournalLesson({ lesson: "\tA\n" })).toBe(true);
    expect(
      hasJournalLesson(
        makeEntry({
          id: "hl-1",
          ticker: "NVDA",
          lesson: JOURNAL_QUICK_LESSON_PRESETS[0].text,
        }),
      ),
    ).toBe(true);
  });

  it("hasJournalLesson returns false for null, undefined, empty string, and whitespace-only strings", () => {
    expect(hasJournalLesson({ lesson: null })).toBe(false);
    expect(hasJournalLesson({ lesson: undefined })).toBe(false);
    expect(hasJournalLesson({})).toBe(false);
    expect(hasJournalLesson({ lesson: "" })).toBe(false);
    expect(hasJournalLesson({ lesson: "   " })).toBe(false);
    expect(hasJournalLesson({ lesson: "\t\r\n  " })).toBe(false);
  });

  it("hasJournalLesson safely handles malformed non-string runtime values without throwing", () => {
    expect(
      hasJournalLesson({ lesson: 42 as unknown as string }),
    ).toBe(false);
    expect(
      hasJournalLesson({ lesson: { text: "bad" } as unknown as string }),
    ).toBe(false);
    expect(
      hasJournalLesson({ lesson: [] as unknown as string }),
    ).toBe(false);
  });
});

// ── 2. Quick-Lesson Starter Chips in Manual Trade Modal (6 tests) ────────────

describe("ManualTradeEntryModal Quick-Lesson Starter Chips", () => {
  it("renders journal-manual-lesson-presets group with accessible role/label and all 5 inactive preset buttons inside journal-manual-log-modal", () => {
    render(<TradeJournalPanel />);
    fireEvent.click(screen.getByTestId("journal-manual-log-btn"));

    const modal = screen.getByTestId("journal-manual-log-modal");
    const group = within(modal).getByTestId("journal-manual-lesson-presets");
    expect(group).toHaveAttribute("role", "group");
    expect(group).toHaveAttribute(
      "aria-label",
      "Quick post-trade lesson starters",
    );

    const buttons = within(group).getAllByRole("button");
    expect(buttons).toHaveLength(5);

    for (const preset of JOURNAL_QUICK_LESSON_PRESETS) {
      const btn = within(group).getByTestId(
        `journal-manual-lesson-preset-${preset.id}`,
      );
      expect(btn).toHaveTextContent(preset.label);
      expect(btn).toHaveAttribute("aria-pressed", "false");
      expect(btn).toHaveAttribute("data-active", "false");
      expect(btn).toHaveAttribute("title", preset.text);
    }
  });

  it("populates journal-manual-lesson, flips aria-pressed/data-active and brushed-gold Light/Dark styling, and fires tick sound on 1-tap click", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<TradeJournalPanel />);
    fireEvent.click(screen.getByTestId("journal-manual-log-btn"));
    soundSpy.mockClear();

    const preset = JOURNAL_QUICK_LESSON_PRESETS[0];
    const btn = screen.getByTestId(
      `journal-manual-lesson-preset-${preset.id}`,
    );

    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(screen.getByTestId("journal-manual-lesson")).toHaveValue(
      preset.text,
    );
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-active", "true");
    expect(btn.className).toContain("border-[var(--al-gold)]");
    expect(btn.className).toContain("bg-[#fef9eb]");
    expect(btn.className).toContain("text-[#7c5a00]");
    expect(btn.className).toContain("dark:bg-[#241d0c]");
    expect(btn.className).toContain("dark:text-[#f5d57a]");
  });

  it("toggles back to empty lesson cleanly when clicking an already-active preset chip and plays tick sound", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<TradeJournalPanel />);
    fireEvent.click(screen.getByTestId("journal-manual-log-btn"));
    soundSpy.mockClear();

    const preset = JOURNAL_QUICK_LESSON_PRESETS[1];
    const btn = screen.getByTestId(
      `journal-manual-lesson-preset-${preset.id}`,
    );

    fireEvent.click(btn);
    expect(screen.getByTestId("journal-manual-lesson")).toHaveValue(
      preset.text,
    );
    expect(btn).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(btn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(screen.getByTestId("journal-manual-lesson")).toHaveValue("");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-active", "false");
    expect(btn.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(btn.className).not.toContain("bg-[#fef9eb]");
  });

  it("switches cleanly between presets so only the newly selected preset is active and updates character count live", () => {
    render(<TradeJournalPanel />);
    fireEvent.click(screen.getByTestId("journal-manual-log-btn"));

    const modal = screen.getByTestId("journal-manual-log-modal");
    const first = JOURNAL_QUICK_LESSON_PRESETS[2];
    const second = JOURNAL_QUICK_LESSON_PRESETS[4];
    const firstBtn = screen.getByTestId(
      `journal-manual-lesson-preset-${first.id}`,
    );
    const secondBtn = screen.getByTestId(
      `journal-manual-lesson-preset-${second.id}`,
    );

    fireEvent.click(firstBtn);
    expect(firstBtn).toHaveAttribute("aria-pressed", "true");
    expect(secondBtn).toHaveAttribute("aria-pressed", "false");
    expect(modal).toHaveTextContent(`${first.text.length}/160`);

    fireEvent.click(secondBtn);
    expect(firstBtn).toHaveAttribute("aria-pressed", "false");
    expect(firstBtn).toHaveAttribute("data-active", "false");
    expect(secondBtn).toHaveAttribute("aria-pressed", "true");
    expect(secondBtn).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("journal-manual-lesson")).toHaveValue(
      second.text,
    );
    expect(modal).toHaveTextContent(`${second.text.length}/160`);
  });

  it("synchronizes active state bidirectionally when typing exact preset text (even padded with spaces) or customizing away", () => {
    render(<TradeJournalPanel />);
    fireEvent.click(screen.getByTestId("journal-manual-log-btn"));

    const preset = JOURNAL_QUICK_LESSON_PRESETS[3];
    const lessonInput = screen.getByTestId("journal-manual-lesson");
    const presetBtn = screen.getByTestId(
      `journal-manual-lesson-preset-${preset.id}`,
    );

    fireEvent.change(lessonInput, {
      target: { value: `  ${preset.text}  ` },
    });
    expect(presetBtn).toHaveAttribute("aria-pressed", "true");
    expect(presetBtn).toHaveAttribute("data-active", "true");

    fireEvent.change(lessonInput, {
      target: { value: `${preset.text} Added note.` },
    });
    expect(presetBtn).toHaveAttribute("aria-pressed", "false");
    expect(presetBtn).toHaveAttribute("data-active", "false");
  });

  it("persists a 1-tap preset lesson into localStorage on submit and immediately reveals With Lesson (1) on the ledger", () => {
    render(<TradeJournalPanel />);
    expect(
      screen.queryByTestId("journal-filter-with-lesson"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("journal-manual-log-btn"));
    fillValidUsManualForm("NVDA");

    const preset = JOURNAL_QUICK_LESSON_PRESETS[0];
    fireEvent.click(
      screen.getByTestId(`journal-manual-lesson-preset-${preset.id}`),
    );
    fireEvent.click(screen.getByTestId("journal-manual-submit-btn"));

    expect(
      screen.queryByTestId("journal-manual-log-modal"),
    ).not.toBeInTheDocument();

    const stored = readTradeJournal();
    expect(stored).toHaveLength(1);
    expect(stored[0].ticker).toBe("NVDA");
    expect(stored[0].lesson).toBe(preset.text);

    const withLessonBtn = screen.getByTestId("journal-filter-with-lesson");
    expect(withLessonBtn).toHaveTextContent("With Lesson (1)");
    expect(withLessonBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByTestId(`journal-lesson-input-${stored[0].id}`),
    ).toHaveValue(preset.text);
  });
});

// ── 3. Conditional `With Lesson (N)` Ledger Filter (7 tests) ─────────────────

describe("TradeJournalPanel conditional With Lesson (N) filter", () => {
  it("hides journal-filter-with-lesson when 0 entries or only blank lessons exist, and reveals it live when a lesson is added inline", () => {
    render(<TradeJournalPanel />);
    expect(
      screen.queryByTestId("journal-filter-with-lesson"),
    ).not.toBeInTheDocument();

    act(() => {
      addTradeJournalEntry(
        makeEntry({ id: "wl-null", ticker: "NVDA", lesson: null }),
      );
      addTradeJournalEntry(
        makeEntry({ id: "wl-blank", ticker: "AAPL", lesson: "   " }),
      );
    });
    expect(
      screen.queryByTestId("journal-filter-with-lesson"),
    ).not.toBeInTheDocument();

    const lessonInput = screen.getByTestId("journal-lesson-input-wl-null");
    fireEvent.change(lessonInput, {
      target: { value: "Honored hard stop without moving risk." },
    });
    fireEvent.keyDown(lessonInput, { key: "Enter" });

    const withLessonBtn = screen.getByTestId("journal-filter-with-lesson");
    expect(withLessonBtn).toHaveTextContent("With Lesson (1)");
    expect(withLessonBtn).toHaveAttribute("aria-pressed", "false");
    expect(withLessonBtn).toHaveAttribute("data-active", "false");
  });

  it("computes With Lesson (N) accurately across the active currency scope (All vs USD vs HKD) and hides when a scope has 0 lessons", () => {
    addTradeJournalEntry(
      makeEntry({
        id: "cur-us-1",
        ticker: "NVDA",
        currencyPrefix: "$",
        lesson: "Waited for pullback to key support before entry.",
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "cur-us-2",
        ticker: "AAPL",
        currencyPrefix: "$",
        lesson: "Scaled partial profits into strength at 2R.",
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "cur-hk-none",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        lesson: null,
      }),
    );

    render(<TradeJournalPanel />);

    // All scope: 2 entries with lessons
    expect(screen.getByTestId("journal-filter-with-lesson")).toHaveTextContent(
      "With Lesson (2)",
    );

    // USD scope: 2 entries with lessons
    fireEvent.click(screen.getByTestId("journal-currency-usd"));
    expect(screen.getByTestId("journal-filter-with-lesson")).toHaveTextContent(
      "With Lesson (2)",
    );

    // HKD scope: 0 entries with lessons -> filter pill hidden
    fireEvent.click(screen.getByTestId("journal-currency-hkd"));
    expect(
      screen.queryByTestId("journal-filter-with-lesson"),
    ).not.toBeInTheDocument();

    // Add a lesson to the HKD entry -> With Lesson (1) appears under HKD, and (3) under All
    const hkInput = screen.getByTestId("journal-lesson-input-cur-hk-none");
    fireEvent.change(hkInput, {
      target: { value: "Halved position size ahead of binary earnings." },
    });
    fireEvent.keyDown(hkInput, { key: "Enter" });
    expect(screen.getByTestId("journal-filter-with-lesson")).toHaveTextContent(
      "With Lesson (1)",
    );

    fireEvent.click(screen.getByTestId("journal-currency-all"));
    expect(screen.getByTestId("journal-filter-with-lesson")).toHaveTextContent(
      "With Lesson (3)",
    );
  });

  it("toggles brushed-gold active styling, aria-pressed/data-active, fires tick sound, and filters both desktop rows and mobile cards", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    addTradeJournalEntry(
      makeEntry({
        id: "flt-no-lesson",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "TSLA",
        lesson: null,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "flt-with-lesson-1",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "NVDA",
        lesson: "Honored hard stop without moving risk.",
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "flt-with-lesson-2",
        createdAt: "2026-12-20T08:00:00Z",
        ticker: "0700.HK",
        lesson: "Waited for pullback to key support before entry.",
      }),
    );

    render(<TradeJournalPanel />);
    soundSpy.mockClear();

    expect(getDesktopRowIds()).toEqual([
      "flt-with-lesson-2",
      "flt-with-lesson-1",
      "flt-no-lesson",
    ]);

    const btn = screen.getByTestId("journal-filter-with-lesson");
    expect(btn).toHaveTextContent("With Lesson (2)");

    fireEvent.click(btn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-active", "true");
    expect(btn.className).toContain("border-[var(--al-gold)]");
    expect(btn.className).toContain("bg-[#fef9eb]");
    expect(btn.className).toContain("text-[#7c5a00]");
    expect(btn.className).toContain("dark:bg-[#241d0c]");
    expect(btn.className).toContain("dark:text-[#f5d57a]");

    expect(getDesktopRowIds()).toEqual([
      "flt-with-lesson-2",
      "flt-with-lesson-1",
    ]);
    expect(getMobileCardIds()).toEqual([
      "flt-with-lesson-2",
      "flt-with-lesson-1",
    ]);

    fireEvent.click(btn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-active", "false");
    expect(getDesktopRowIds()).toEqual([
      "flt-with-lesson-2",
      "flt-with-lesson-1",
      "flt-no-lesson",
    ]);
  });

  it("composes seamlessly with status tabs, In Book (N), outcome pills, search query, and R-multiple sort", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 20,
      avgCost: 190,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "700.hk",
      shares: 100,
      avgCost: 500,
      currency: "HKD",
    });

    addTradeJournalEntry(
      makeEntry({
        id: "cmp-nvda-win",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 3.5,
        riskPct: 1.0,
        lesson: "Scaled partial profits into strength at 2R.",
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "cmp-hk-win",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "0700.HK",
        status: "hit_target",
        plannedRr: 2.0,
        riskPct: 1.2,
        lesson: "Scaled partial profits into strength at 2R.",
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "cmp-nvda-stop-nolesson",
        createdAt: "2026-12-20T08:00:00Z",
        ticker: "NVDA",
        status: "stopped",
        plannedRr: 2.0,
        riskPct: 2.2,
        lesson: null,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "cmp-tsla-stop-lesson",
        createdAt: "2026-12-21T08:00:00Z",
        ticker: "TSLA",
        status: "stopped",
        plannedRr: 2.0,
        riskPct: 2.5,
        lesson: "Chased extended breakout — wait for retest next time.",
      }),
    );

    render(<TradeJournalPanel />);

    // Activate With Lesson (3) + Closed + Best +R sort
    fireEvent.click(screen.getByTestId("journal-filter-with-lesson"));
    fireEvent.click(screen.getByTestId("journal-filter-closed"));
    fireEvent.click(screen.getByTestId("journal-sort-best_r"));
    expect(getDesktopRowIds()).toEqual([
      "cmp-nvda-win",
      "cmp-hk-win",
      "cmp-tsla-stop-lesson",
    ]);

    // Compose with In Book (3) -> drops unheld TSLA
    fireEvent.click(screen.getByTestId("journal-filter-in-book"));
    expect(getDesktopRowIds()).toEqual(["cmp-nvda-win", "cmp-hk-win"]);

    // Compose with Wins (+R) + search "0700" -> isolates 0700.HK cleanly
    fireEvent.click(screen.getByTestId("journal-outcome-wins"));
    fireEvent.change(screen.getByTestId("journal-search-input"), {
      target: { value: "0700" },
    });
    expect(getDesktopRowIds()).toEqual(["cmp-hk-win"]);
  });

  it("auto-clears effectiveWithLessonOnly cleanly with zero stale empty filter state when the last lesson is erased inline or currency scope has 0 lessons", () => {
    addTradeJournalEntry(
      makeEntry({
        id: "ac-us-lesson",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "NVDA",
        currencyPrefix: "$",
        lesson: "Honored hard stop without moving risk.",
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "ac-us-plain",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "AAPL",
        currencyPrefix: "$",
        lesson: null,
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "ac-hk-plain",
        createdAt: "2026-12-20T08:00:00Z",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        lesson: null,
      }),
    );

    render(<TradeJournalPanel />);

    // Enable With Lesson (1) -> only NVDA visible
    fireEvent.click(screen.getByTestId("journal-filter-with-lesson"));
    expect(getDesktopRowIds()).toEqual(["ac-us-lesson"]);

    // Switch to HKD scope (0 lessons in HKD) -> pill hides AND 0700.HK is immediately shown (no stale empty state!)
    fireEvent.click(screen.getByTestId("journal-currency-hkd"));
    expect(
      screen.queryByTestId("journal-filter-with-lesson"),
    ).not.toBeInTheDocument();
    expect(getDesktopRowIds()).toEqual(["ac-hk-plain"]);

    // Switch back to All -> erase NVDA's lesson inline -> pill disappears & all 3 rows immediately visible
    fireEvent.click(screen.getByTestId("journal-currency-all"));
    const input = screen.getByTestId("journal-lesson-input-ac-us-lesson");
    fireEvent.change(input, { target: { value: "   " } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(
      screen.queryByTestId("journal-filter-with-lesson"),
    ).not.toBeInTheDocument();
    expect(getDesktopRowIds()).toEqual([
      "ac-hk-plain",
      "ac-us-plain",
      "ac-us-lesson",
    ]);
  });

  it("resets withLessonOnly cleanly via Reset search & filters, Show all (N), Clear journal, and when logging a lesson-less manual trade", () => {
    addTradeJournalEntry(
      makeEntry({
        id: "rst-closed-lesson",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "NVDA",
        status: "hit_target",
        lesson: "Scaled partial profits into strength at 2R.",
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "rst-planned-plain",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "AAPL",
        status: "planned",
        lesson: null,
      }),
    );

    render(<TradeJournalPanel />);

    // 1. With Lesson + Active tab -> empty state -> Show all (2) resets withLessonOnly
    fireEvent.click(screen.getByTestId("journal-filter-with-lesson"));
    fireEvent.click(screen.getByTestId("journal-filter-active"));
    expect(screen.getByTestId("journal-filter-empty")).toHaveTextContent(
      "No trade plans with a lesson match this status filter yet.",
    );
    fireEvent.click(screen.getByRole("button", { name: /Show all \(2\)/i }));
    expect(screen.getByTestId("journal-filter-with-lesson")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(getDesktopRowIds()).toEqual([
      "rst-planned-plain",
      "rst-closed-lesson",
    ]);

    // 2. With Lesson + non-matching search -> journal-reset-search-filters resets withLessonOnly
    fireEvent.click(screen.getByTestId("journal-filter-with-lesson"));
    fireEvent.change(screen.getByTestId("journal-search-input"), {
      target: { value: "zzzz-missing" },
    });
    fireEvent.click(screen.getByTestId("journal-reset-search-filters"));
    expect(screen.getByTestId("journal-filter-with-lesson")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(getDesktopRowIds()).toEqual([
      "rst-planned-plain",
      "rst-closed-lesson",
    ]);

    // 3. With Lesson active + logging a lesson-less manual trade -> auto-resets so new trade is immediately visible
    fireEvent.click(screen.getByTestId("journal-filter-with-lesson"));
    expect(getDesktopRowIds()).toEqual(["rst-closed-lesson"]);
    fireEvent.click(screen.getByTestId("journal-manual-log-btn"));
    fillValidUsManualForm("MSFT");
    fireEvent.click(screen.getByTestId("journal-manual-submit-btn"));
    expect(screen.getByTestId("journal-filter-with-lesson")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(getDesktopRowIds()).toHaveLength(3);

    // 4. Clear journal resets withLessonOnly so re-added entries aren't stuck filtered
    fireEvent.click(screen.getByTestId("journal-filter-with-lesson"));
    fireEvent.click(screen.getByTestId("journal-clear-btn"));
    act(() => {
      addTradeJournalEntry(
        makeEntry({
          id: "post-clear-lesson",
          ticker: "AMD",
          lesson: "Honored hard stop without moving risk.",
        }),
      );
      addTradeJournalEntry(
        makeEntry({ id: "post-clear-plain", ticker: "META", lesson: null }),
      );
    });
    expect(screen.getByTestId("journal-filter-with-lesson")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(getDesktopRowIds()).toEqual([
      "post-clear-plain",
      "post-clear-lesson",
    ]);
  });

  it("exports only filtered lesson-bearing entries in Copy Brief (.md) while honoring the Hide $ privacy mask", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    addTradeJournalEntry(
      makeEntry({
        id: "exp-with-lesson",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 2.5,
        notional: 8000,
        riskAmount: 400,
        lesson: "Waited for pullback to key support before entry.",
      }),
    );
    addTradeJournalEntry(
      makeEntry({
        id: "exp-no-lesson",
        ticker: "TSLA",
        status: "stopped",
        notional: 6000,
        riskAmount: 300,
        lesson: null,
      }),
    );

    render(<TradeJournalPanel />);

    fireEvent.click(screen.getByTestId("journal-filter-with-lesson"));
    fireEvent.click(screen.getByTestId("journal-privacy-toggle-btn"));

    await act(async () => {
      fireEvent.click(screen.getByTestId("journal-copy-brief-btn"));
    });

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const markdown = String(writeTextMock.mock.calls[0]?.[0] ?? "");
    expect(markdown).toContain("| NVDA |");
    expect(markdown).toContain(
      "Waited for pullback to key support before entry.",
    );
    expect(markdown).not.toContain("| TSLA |");
    expect(markdown).toContain("Privacy Mask Active");
    expect(markdown).not.toContain("$8,000");
  });
});

// ── 4. Craft, Print, Mobile & Zero-Forbidden-Tokens Guards (3 tests) ─────────

describe("Cycle 182C UI craft, print, mobile-safe & zero-forbidden-token guards", () => {
  it("enforces mobile-safe flex-wrap/min-w-0/max-w-full, brushed-gold active/solid inactive tokens, zero legacy chip-btn, and zero duplicate checkmarks on preset chips", () => {
    render(<TradeJournalPanel />);
    fireEvent.click(screen.getByTestId("journal-manual-log-btn"));

    const group = screen.getByTestId("journal-manual-lesson-presets");
    expect(group.className).toContain("flex");
    expect(group.className).toContain("min-w-0");
    expect(group.className).toContain("max-w-full");
    expect(group.className).toContain("flex-wrap");
    expect(group.className).toContain("items-center");
    expect(group.className).toContain("gap-1.5");

    for (const preset of JOURNAL_QUICK_LESSON_PRESETS) {
      const btn = screen.getByTestId(
        `journal-manual-lesson-preset-${preset.id}`,
      );
      expect(btn.className).not.toContain("al-chip-btn");
      expect(btn.className).toContain("border-[var(--al-outline)]");
      expect(btn.className).toContain("bg-[var(--al-surface-elevated)]");
      expect(btn.className).toContain("text-[var(--al-on-surface-muted)]");
      expect(btn.textContent).not.toContain("✓");
      expect(btn.querySelectorAll("svg")).toHaveLength(0);

      fireEvent.click(btn);
      expect(btn.className).not.toContain("al-chip-btn");
      expect(btn.className).toContain("border-[var(--al-gold)]");
      expect(btn.className).toContain("bg-[#fef9eb]");
      expect(btn.className).toContain("text-[#7c5a00]");
      expect(btn.className).toContain("dark:bg-[#241d0c]");
      expect(btn.className).toContain("dark:text-[#f5d57a]");
      expect(btn.textContent).not.toContain("✓");
    }
  });

  it("enforces al-print-hide, print:hidden, single NotebookPen SVG (zero literal checkmarks), mobile-safe wrapping, and solid tokens on journal-filter-with-lesson", () => {
    addTradeJournalEntry(
      makeEntry({
        id: "craft-wl",
        ticker: "NVDA",
        lesson: "Honored hard stop without moving risk.",
      }),
    );

    render(<TradeJournalPanel />);

    const btn = screen.getByTestId("journal-filter-with-lesson");
    expect(btn.className).toContain("al-print-hide");
    expect(btn.className).toContain("print:hidden");
    expect(btn.className).toContain("whitespace-nowrap");
    expect(btn.className).toContain("max-w-full");
    expect(btn.className).not.toContain("al-chip-btn");
    expect(btn.className).toContain("border-[var(--al-outline)]");
    expect(btn.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(btn.className).toContain("text-[var(--al-on-surface-muted)]");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);
    expect(btn.textContent).not.toContain("✓");

    expect(btn.parentElement?.className).toContain("min-w-0");
    expect(btn.parentElement?.className).toContain("max-w-full");
    expect(btn.parentElement?.className).toContain("flex-wrap");

    fireEvent.click(btn);
    expect(btn.className).toContain("border-[var(--al-gold)]");
    expect(btn.className).toContain("bg-[#fef9eb]");
    expect(btn.className).toContain("text-[#7c5a00]");
    expect(btn.className).toContain("dark:bg-[#241d0c]");
    expect(btn.className).toContain("dark:text-[#f5d57a]");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);
    expect(btn.textContent).not.toContain("✓");
  });

  it("enforces zero forbidden translucent or blur utility classes across manual modal presets and ledger With Lesson filter in all states", () => {
    addTradeJournalEntry(
      makeEntry({
        id: "guard-wl",
        ticker: "NVDA",
        lesson: "Waited for pullback to key support before entry.",
      }),
    );

    const { container } = render(<TradeJournalPanel />);

    const withLessonBtn = screen.getByTestId("journal-filter-with-lesson");
    expect(withLessonBtn.className).not.toContain(FORBIDDEN_GLASS_CLASS);
    expect(withLessonBtn.className).not.toContain(FORBIDDEN_BLUR_UTILITY);

    fireEvent.click(withLessonBtn);
    expect(container.innerHTML).not.toContain(FORBIDDEN_GLASS_CLASS);
    expect(container.innerHTML).not.toContain(FORBIDDEN_BLUR_UTILITY);

    fireEvent.click(screen.getByTestId("journal-manual-log-btn"));
    const modal = screen.getByTestId("journal-manual-log-modal");
    const presetsGroup = within(modal).getByTestId(
      "journal-manual-lesson-presets",
    );

    for (const preset of JOURNAL_QUICK_LESSON_PRESETS) {
      const chip = within(presetsGroup).getByTestId(
        `journal-manual-lesson-preset-${preset.id}`,
      );
      expect(chip.className).not.toContain(FORBIDDEN_GLASS_CLASS);
      expect(chip.className).not.toContain(FORBIDDEN_BLUR_UTILITY);
      fireEvent.click(chip);
      expect(chip.className).not.toContain(FORBIDDEN_GLASS_CLASS);
      expect(chip.className).not.toContain(FORBIDDEN_BLUR_UTILITY);
    }

    expect(modal.innerHTML).not.toContain(FORBIDDEN_GLASS_CLASS);
    expect(modal.innerHTML).not.toContain(FORBIDDEN_BLUR_UTILITY);
  });
});
