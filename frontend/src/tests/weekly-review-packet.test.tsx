import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TradeJournalPanel } from "@/components/TradeJournalPanel";
import {
  buildWeeklyReviewMarkdown,
  computeWeeklyReviewSummary,
  getLowestProcessPillarTip,
  getWeakestPillarAction,
  WeeklyReviewPacketCard,
  weeklyReviewFilename,
  type WeeklyReviewSummary,
} from "@/components/WeeklyReviewPacketCard";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import * as shareCardExport from "@/lib/share-card-export";
import {
  clearDisciplineHistory,
  computeDisciplineStreak,
  recordDailyDisciplineProgress,
  type DailyDisciplineRecord,
} from "@/lib/discipline-streak-store";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
  type PortfolioState,
} from "@/lib/portfolio-store";
import {
  DEFAULT_RISK_PROFILE,
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
  type PersonalRiskProfile,
} from "@/lib/risk-profile-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
  updateTradeJournalStatus,
  type TradeJournalEntry,
} from "@/lib/trade-journal-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMe: vi.fn(),
  fetchAuthConfig: vi.fn(),
  fetchWatchlist: vi.fn(),
  fetchAgents: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchSignals: vi.fn(),
  updateMe: vi.fn(),
}));

function makeRecord(stepsDone: number): DailyDisciplineRecord {
  const clamped = Math.max(0, Math.min(3, Math.floor(stepsDone)));
  return {
    stepsDone: clamped,
    completed: clamped >= 3,
    updatedAt: "2026-06-15T12:00:00.000Z",
  };
}

function makeJournalEntry(
  overrides: Partial<TradeJournalEntry> &
    Pick<TradeJournalEntry, "id" | "ticker" | "status">,
): TradeJournalEntry {
  return {
    createdAt: "2026-06-14T08:00:00Z",
    currencyPrefix: overrides.ticker.endsWith(".HK") ? "HK$" : "$",
    direction: "LONG",
    stance: "BULLISH",
    entryPrice: 200,
    stopPrice: 190,
    targetPrice: 225,
    plannedRr: 2.5,
    shares: 25,
    lots: overrides.ticker.endsWith(".HK") ? 1 : null,
    lotSize: overrides.ticker.endsWith(".HK") ? 100 : null,
    notional: 5000,
    riskAmount: 250,
    riskPct: 1.0,
    note: "Disciplined setup",
    lesson: null,
    ...overrides,
  };
}

const EMPTY_PORTFOLIO: PortfolioState = {
  holdings: [],
  idleCashUsd: 0,
  idleCashHkd: 0,
};

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearDisciplineHistory();
  clearTradeJournal();
  clearPortfolioState();
  clearAllLevelAlerts();
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766200000,
    count: 0,
    rows: [],
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearDisciplineHistory();
  clearTradeJournal();
  clearPortfolioState();
  clearAllLevelAlerts();
  vi.restoreAllMocks();
});

// ── 1. computeWeeklyReviewSummary pure tests ─────────────────────────────────

describe("computeWeeklyReviewSummary (4-pillar aggregation, process score & Grades A–D)", () => {
  it("scores an empty default account as Grade D with clean null/zero pillar metrics", () => {
    const streakSummary = computeDisciplineStreak({}, "2026-06-15");
    const summary = computeWeeklyReviewSummary({
      riskProfile: DEFAULT_RISK_PROFILE,
      streakSummary,
      journalEntries: [],
      portfolioState: EMPTY_PORTFOLIO,
    });

    expect(summary.processScore).toBe(10);
    expect(summary.grade).toBe("D");
    expect(summary.gradeLabel).toBe("Needs Structure");
    expect(summary.breakdown).toEqual({
      discipline: 0,
      riskRules: 10,
      journal: 0,
      portfolio: 0,
    });

    expect(summary.riskRules).toMatchObject({
      usAccountUsd: 25_000,
      hkAccountHkd: 250_000,
      defaultRiskPct: 1,
      maxSingleNameCapPct: 30,
      preferredBroker: "Futu / Moomoo",
      customized: false,
      usMaxLossPerTrade: 250,
      hkMaxLossPerTrade: 2_500,
    });
    expect(summary.discipline).toMatchObject({
      currentStreakDays: 0,
      completedLast7Days: 0,
      consistency30dPct: 0,
    });
    expect(summary.journal).toMatchObject({
      total: 0,
      openCount: 0,
      closedCount: 0,
      winRatePct: null,
      expectancyR: null,
      netR: null,
      withinRiskCapPct: null,
    });
    expect(summary.portfolio).toMatchObject({
      holdingsCount: 0,
      hkexHoldingsCount: 0,
      usHoldingsCount: 0,
      stopProtectedHoldingsCount: 0,
    });
  });

  it("scores a disciplined active account as Grade A (100/100) across all 4 pillars", () => {
    const history: Record<string, DailyDisciplineRecord> = {};
    // 22 completed days including a 7-day current streak ending 2026-06-15 -> 7/7 last 7d, 73% 30d
    for (let day = 25; day <= 31; day += 1) {
      history[`2026-05-${String(day).padStart(2, "0")}`] = makeRecord(3);
    }
    for (let day = 1; day <= 15; day += 1) {
      history[`2026-06-${String(day).padStart(2, "0")}`] = makeRecord(3);
    }

    const riskProfile: PersonalRiskProfile = {
      usAccountUsd: 50_000,
      hkAccountHkd: 500_000,
      defaultRiskPct: 1.0,
      maxSingleNameCapPct: 25,
      preferredBroker: "IBKR",
      customized: true,
    };

    const journalEntries: TradeJournalEntry[] = [
      makeJournalEntry({
        id: "a-1",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 2.5,
        riskPct: 1.0,
      }),
      makeJournalEntry({
        id: "a-2",
        ticker: "0700.HK",
        status: "stopped",
        entryPrice: 520,
        stopPrice: 495,
        targetPrice: 570,
        plannedRr: 2.0,
        riskPct: 0.75,
      }),
      makeJournalEntry({
        id: "a-3",
        ticker: "MSFT",
        status: "open",
        entryPrice: 420,
        stopPrice: 405,
        targetPrice: 450,
        plannedRr: 2.0,
        riskPct: 1.0,
      }),
    ];

    const portfolioState: PortfolioState = {
      holdings: [
        {
          id: "h-nvda",
          ticker: "NVDA",
          shares: 20,
          avgCost: 195,
          currency: "USD",
          addedAt: "2026-06-01T00:00:00Z",
        },
        {
          id: "h-0700",
          ticker: "0700.HK",
          shares: 200,
          avgCost: 510,
          currency: "HKD",
          addedAt: "2026-06-02T00:00:00Z",
        },
      ],
      idleCashUsd: 10_000,
      idleCashHkd: 80_000,
    };

    const summary = computeWeeklyReviewSummary({
      riskProfile,
      streakSummary: computeDisciplineStreak(history, "2026-06-15"),
      journalEntries,
      portfolioState,
    });

    expect(summary.processScore).toBe(100);
    expect(summary.grade).toBe("A");
    expect(summary.gradeLabel).toBe("Institutional Discipline");
    expect(summary.breakdown).toEqual({
      discipline: 30,
      riskRules: 20,
      journal: 30,
      portfolio: 20,
    });

    expect(summary.discipline.currentStreakDays).toBe(22);
    expect(summary.discipline.completedLast7Days).toBe(7);
    expect(summary.discipline.consistency30dPct).toBe(73);

    expect(summary.journal).toMatchObject({
      total: 3,
      openCount: 1,
      closedCount: 2,
      hitTargetCount: 1,
      stoppedCount: 1,
      winRatePct: 50,
      expectancyR: 0.75,
      netR: 1.5,
      withDefinedStopPct: 100,
      withinRiskCapPct: 100,
    });

    expect(summary.portfolio).toMatchObject({
      holdingsCount: 2,
      hkexHoldingsCount: 1,
      usHoldingsCount: 1,
      stopProtectedHoldingsCount: 2,
    });
  });

  it("distinguishes Grade B vs Grade C cleanly and penalizes oversized trades & missing stops", () => {
    const customRisk: PersonalRiskProfile = {
      usAccountUsd: 50_000,
      hkAccountHkd: 500_000,
      defaultRiskPct: 1.0,
      maxSingleNameCapPct: 30,
      preferredBroker: "SoFi / Saxo",
      customized: true,
    };

    // Grade B: 5/7 check-ins, 5d streak, 1 closed trade within cap, 2 dual-market holdings (1 stop-linked)
    const gradeBHistory: Record<string, DailyDisciplineRecord> = {
      "2026-06-11": makeRecord(3),
      "2026-06-12": makeRecord(3),
      "2026-06-13": makeRecord(3),
      "2026-06-14": makeRecord(3),
      "2026-06-15": makeRecord(3),
    };
    const gradeBSummary = computeWeeklyReviewSummary({
      riskProfile: customRisk,
      streakSummary: computeDisciplineStreak(gradeBHistory, "2026-06-15"),
      journalEntries: [
        makeJournalEntry({
          id: "b-1",
          ticker: "NVDA",
          status: "hit_target",
          plannedRr: 2.0,
          riskPct: 1.0,
        }),
      ],
      portfolioState: {
        holdings: [
          {
            id: "hb-1",
            ticker: "NVDA",
            shares: 10,
            avgCost: 190,
            currency: "USD",
            addedAt: "2026-06-01T00:00:00Z",
          },
          {
            id: "hb-2",
            ticker: "1299.HK",
            shares: 400,
            avgCost: 65,
            currency: "HKD",
            addedAt: "2026-06-01T00:00:00Z",
          },
        ],
        idleCashUsd: 5_000,
        idleCashHkd: 0,
      },
    });
    expect(gradeBSummary.processScore).toBeGreaterThanOrEqual(65);
    expect(gradeBSummary.processScore).toBeLessThan(85);
    expect(gradeBSummary.grade).toBe("B");

    // Grade C: 2/7 check-ins, oversized trade (> 1% cap) with invalid stop, 1 holding
    const gradeCHistory: Record<string, DailyDisciplineRecord> = {
      "2026-06-14": makeRecord(3),
      "2026-06-15": makeRecord(3),
    };
    const gradeCSummary = computeWeeklyReviewSummary({
      riskProfile: customRisk,
      streakSummary: computeDisciplineStreak(gradeCHistory, "2026-06-15"),
      journalEntries: [
        makeJournalEntry({
          id: "c-1",
          ticker: "TSLA",
          status: "stopped",
          entryPrice: 200,
          stopPrice: 200, // invalid stop
          riskPct: 3.0, // breaches 1.0% risk cap
        }),
      ],
      portfolioState: {
        holdings: [
          {
            id: "hc-1",
            ticker: "TSLA",
            shares: 10,
            avgCost: 200,
            currency: "USD",
            addedAt: "2026-06-01T00:00:00Z",
          },
        ],
        idleCashUsd: 0,
        idleCashHkd: 0,
      },
    });
    expect(gradeCSummary.journal.withinRiskCapPct).toBe(0);
    expect(gradeCSummary.journal.withDefinedStopPct).toBe(0);
    expect(gradeCSummary.processScore).toBeGreaterThanOrEqual(40);
    expect(gradeCSummary.processScore).toBeLessThan(65);
    expect(gradeCSummary.grade).toBe("C");
  });
});

// ── 2. buildWeeklyReviewMarkdown pure tests ──────────────────────────────────

describe("buildWeeklyReviewMarkdown (Notion / Obsidian / Apple Notes packet)", () => {
  it("renders structured Markdown tables across all 4 pillars and a 3-point Sunday Pre-Market Checklist", () => {
    const history: Record<string, DailyDisciplineRecord> = {
      "2026-06-13": makeRecord(3),
      "2026-06-14": makeRecord(3),
      "2026-06-15": makeRecord(3),
    };
    const summary = computeWeeklyReviewSummary({
      riskProfile: {
        usAccountUsd: 75_000,
        hkAccountHkd: 600_000,
        defaultRiskPct: 1.5,
        maxSingleNameCapPct: 25,
        preferredBroker: "IBKR",
        customized: true,
      },
      streakSummary: computeDisciplineStreak(history, "2026-06-15"),
      journalEntries: [
        makeJournalEntry({
          id: "md-1",
          ticker: "NVDA",
          status: "hit_target",
          plannedRr: 2.6,
          riskPct: 1.0,
        }),
        makeJournalEntry({
          id: "md-2",
          ticker: "0700.HK",
          status: "stopped",
          entryPrice: 520,
          stopPrice: 495,
          plannedRr: 2.0,
          riskPct: 1.5,
        }),
        makeJournalEntry({
          id: "md-3",
          ticker: "AAPL",
          status: "open",
          plannedRr: 2.2,
          riskPct: 1.0,
        }),
      ],
      portfolioState: {
        holdings: [
          {
            id: "mp-1",
            ticker: "0700.HK",
            shares: 200,
            avgCost: 500,
            currency: "HKD",
            addedAt: "2026-06-01T00:00:00Z",
          },
          {
            id: "mp-2",
            ticker: "NVDA",
            shares: 30,
            avgCost: 190,
            currency: "USD",
            addedAt: "2026-06-02T00:00:00Z",
          },
          {
            id: "mp-3",
            ticker: "9988.HK",
            shares: 500,
            avgCost: 95,
            currency: "HKD",
            addedAt: "2026-06-03T00:00:00Z",
          },
        ],
        idleCashUsd: 12_500,
        idleCashHkd: 95_000,
      },
    });

    const md = buildWeeklyReviewMarkdown(
      summary,
      new Date("2026-12-23T09:30:00Z"),
    );

    expect(md).toContain(
      "# MarketPulse — Weekly Execution & Discipline Review (2026-12-23)",
    );
    expect(md).toContain(
      `**Weekly Process Score:** ${summary.processScore}/100 · **Grade ${summary.grade}**`,
    );

    // Risk Rules table
    expect(md).toContain("## 1. Personal Risk Rules");
    expect(md).toContain("| US Account Equity | $75,000 |");
    expect(md).toContain("| HKEX Account Equity | HK$600,000 |");
    expect(md).toContain(
      "| Risk per Trade | 1.5% ($1,125 US / HK$9,000 HKEX max loss) |",
    );
    expect(md).toContain("| Max Single-Name Cap | 25% |");
    expect(md).toContain("| Preferred Broker | IBKR |");

    // Discipline Streak table
    expect(md).toContain("## 2. Sleep-Well Discipline Streak");
    expect(md).toContain("| Current Streak | 3d |");
    expect(md).toContain("| Last 7d Consistency | 3/7 |");
    expect(md).toContain("| 30-Day Completion Rate | 10% (3/30 days) |");

    // Trade Journal Autopsy table
    expect(md).toContain("## 3. Trade Journal Autopsy");
    expect(md).toContain("| Logged Plans | 3 total (1 open · 2 closed) |");
    expect(md).toContain("| Closed Win Rate | 50% (1/2 hit target) |");
    expect(md).toContain("| Realized Expectancy | +0.80R |");
    expect(md).toContain("| Net Realized R | +1.60R |");

    // Portfolio Snapshot table
    expect(md).toContain("## 4. Portfolio Snapshot");
    expect(md).toContain("| Total Holdings | 3 |");
    expect(md).toContain("| Market Split | HKEX 2 · US 1 |");

    // Exactly 3 Sunday Pre-Market Checklist task items
    expect(md).toContain("## 5. Sunday Pre-Market Checklist");
    const checklistItems = md
      .split("\n")
      .filter((line) => line.startsWith("- [ ] "));
    expect(checklistItems).toHaveLength(3);
    expect(checklistItems[0]).toContain("1.5%");
    expect(checklistItems[0]).toContain("IBKR");
    expect(checklistItems[1]).toContain("25%");
    expect(checklistItems[1]).toContain("2 HKEX · 1 US");

    expect(weeklyReviewFilename("2026-12-23")).toBe(
      "marketpulse-weekly-review-2026-12-23.md",
    );
  });
});

// ── 3. WeeklyReviewPacketCard UI, Controls & Live Store Updates ──────────────

describe("WeeklyReviewPacketCard component", () => {
  it("renders solid opaque magnetic card (zero al-glass), AnimatedNumber score, Grade badge, 4 pillars, and print:hidden controls", () => {
    savePersonalRiskProfile({
      usAccountUsd: 50_000,
      hkAccountHkd: 400_000,
      defaultRiskPct: 1.0,
      maxSingleNameCapPct: 25,
      preferredBroker: "IBKR",
    });
    recordDailyDisciplineProgress("2026-06-14", 3);
    recordDailyDisciplineProgress("2026-06-15", 3);
    addTradeJournalEntry(
      makeJournalEntry({
        id: "ui-1",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 2.4,
        riskPct: 1.0,
      }),
    );
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 510,
      currency: "HKD",
    });

    render(<WeeklyReviewPacketCard todayHktKey="2026-06-15" />);

    const card = screen.getByTestId("weekly-review-packet-card");
    expect(card).toHaveAttribute("id", "weekly-review-packet");
    expect(card.className).toContain("scroll-mt-24");
    expect(card.className).toContain("al-magnetic-card");
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");
    expect(card.className).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    // Score & Grade badge
    expect(
      screen.getByTestId("weekly-review-process-score").textContent,
    ).toMatch(/^\d+\/100$/);
    expect(
      screen.getByTestId("weekly-review-grade-badge").textContent,
    ).toMatch(/^Grade [ABCD]$/);

    // 4 Pillars rendered with real-time store data
    expect(screen.getByTestId("weekly-review-pillar-risk")).toHaveTextContent(
      "$50,000 · HK$400,000",
    );
    expect(screen.getByTestId("weekly-review-pillar-risk")).toHaveTextContent(
      "Risk 1.0% · Cap 25%",
    );
    expect(screen.getByTestId("weekly-review-pillar-risk")).toHaveTextContent(
      "IBKR",
    );

    expect(
      screen.getByTestId("weekly-review-pillar-discipline"),
    ).toHaveTextContent("2d streak");
    expect(
      screen.getByTestId("weekly-review-pillar-discipline"),
    ).toHaveTextContent("Last 7d: 2/7");

    expect(
      screen.getByTestId("weekly-review-pillar-journal"),
    ).toHaveTextContent("1 total · 0 open · 1 closed");
    expect(
      screen.getByTestId("weekly-review-pillar-journal"),
    ).toHaveTextContent("Win 100%");
    expect(
      screen.getByTestId("weekly-review-pillar-journal"),
    ).toHaveTextContent("+2.40R");

    expect(
      screen.getByTestId("weekly-review-pillar-portfolio"),
    ).toHaveTextContent("1 holding");
    expect(
      screen.getByTestId("weekly-review-pillar-portfolio"),
    ).toHaveTextContent("HKEX 1 · US 0");

    // Controls container + buttons are print:hidden
    const actionsBar = screen.getByTestId("weekly-review-actions");
    expect(actionsBar.className).toContain("print:hidden");
    expect(
      screen.getByTestId("weekly-review-copy-btn").className,
    ).toContain("print:hidden");
    expect(
      screen.getByTestId("weekly-review-download-btn").className,
    ).toContain("print:hidden");
    expect(
      screen.getByTestId("weekly-review-print-btn").className,
    ).toContain("print:hidden");
  });

  it("handles Copy Weekly Review (complete cue + 2s single-check Copied Review + unmount-safe timer), Download .md (tick cue + marketpulse-weekly-review-*.md + single-check Saved .md), and Print / PDF", async () => {
    vi.useFakeTimers();

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-weekly-review");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const downloads: string[] = [];
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const fixedNow = new Date("2026-12-23T08:00:00Z");
      const { unmount } = render(
        <WeeklyReviewPacketCard todayHktKey="2026-12-23" now={fixedNow} />,
      );

      // 1. Copy Weekly Review
      const copyBtn = screen.getByTestId("weekly-review-copy-btn");
      expect(copyBtn).toHaveTextContent("Copy Weekly Review");

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const copiedMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(copiedMd).toContain(
        "# MarketPulse — Weekly Execution & Discipline Review (2026-12-23)",
      );
      expect(copiedMd).toContain("## 5. Sunday Pre-Market Checklist");
      expect(copyBtn.textContent).toBe("Copied Review");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn.textContent).toBe("Copied Review");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Weekly Review");

      // 2. Download .md
      const downloadBtn = screen.getByTestId("weekly-review-download-btn");
      expect(downloadBtn).toHaveTextContent("Download .md");

      act(() => {
        fireEvent.click(downloadBtn);
      });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(downloads).toEqual(["marketpulse-weekly-review-2026-12-23.md"]);
      expect(downloadBtn.textContent).toBe("Saved .md");
      expect(downloadBtn.textContent).not.toContain("✓");
      expect(downloadBtn.style.backgroundColor).toBe("var(--al-green-bg)");

      act(() => {
        vi.advanceTimersByTime(1050);
      });
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith(
        "blob:mock-weekly-review",
      );

      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(downloadBtn).toHaveTextContent("Download .md");

      // 3. Print / PDF
      const printBtn = screen.getByTestId("weekly-review-print-btn");
      fireEvent.click(printBtn);
      expect(printSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // 4. Unmount mid-timer leaves zero React warnings
      await act(async () => {
        fireEvent.click(copyBtn);
        fireEvent.click(downloadBtn);
      });
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      errorSpy.mockRestore();
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
      printSpy.mockRestore();
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });

  it("updates live when risk profile, discipline streak, journal entries, and portfolio holdings change", () => {
    render(<WeeklyReviewPacketCard todayHktKey="2026-06-15" />);

    expect(screen.getByTestId("weekly-review-process-score")).toHaveTextContent(
      "10/100",
    );
    expect(screen.getByTestId("weekly-review-grade-badge")).toHaveTextContent(
      "Grade D",
    );

    // 1. Customize risk profile -> score rises by +10 (20/100)
    act(() => {
      savePersonalRiskProfile({
        usAccountUsd: 100_000,
        hkAccountHkd: 800_000,
        defaultRiskPct: 1.0,
        maxSingleNameCapPct: 25,
        preferredBroker: "IBKR",
      });
    });
    expect(screen.getByTestId("weekly-review-process-score")).toHaveTextContent(
      "20/100",
    );
    expect(screen.getByTestId("weekly-review-pillar-risk")).toHaveTextContent(
      "$100,000 · HK$800,000",
    );

    // 2. Log 7-day Sleep-Well streak -> discipline jumps
    act(() => {
      for (let day = 9; day <= 15; day += 1) {
        recordDailyDisciplineProgress(
          `2026-06-${String(day).padStart(2, "0")}`,
          3,
        );
      }
    });
    expect(
      screen.getByTestId("weekly-review-pillar-discipline"),
    ).toHaveTextContent("7d streak");
    expect(
      screen.getByTestId("weekly-review-pillar-discipline"),
    ).toHaveTextContent("Last 7d: 7/7");
    expect(screen.getByTestId("weekly-review-grade-badge")).toHaveTextContent(
      "Grade C",
    );

    // 3. Log & close journal trades within risk cap + add matching holdings -> climbs to Grade A
    act(() => {
      addTradeJournalEntry(
        makeJournalEntry({
          id: "live-1",
          ticker: "NVDA",
          status: "open",
          plannedRr: 2.5,
          riskPct: 1.0,
        }),
      );
      addTradeJournalEntry(
        makeJournalEntry({
          id: "live-2",
          ticker: "0700.HK",
          status: "hit_target",
          entryPrice: 520,
          stopPrice: 495,
          plannedRr: 2.0,
          riskPct: 1.0,
        }),
      );
      addTradeJournalEntry(
        makeJournalEntry({
          id: "live-3",
          ticker: "MSFT",
          status: "planned",
          plannedRr: 2.2,
          riskPct: 0.5,
        }),
      );
      updateTradeJournalStatus("live-1", "hit_target");
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 20,
        avgCost: 200,
        currency: "USD",
      });
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 100,
        avgCost: 520,
        currency: "HKD",
      });
    });

    expect(
      screen.getByTestId("weekly-review-pillar-journal"),
    ).toHaveTextContent("3 total · 1 open · 2 closed");
    expect(
      screen.getByTestId("weekly-review-pillar-portfolio"),
    ).toHaveTextContent("2 holdings");
    expect(
      screen.getByTestId("weekly-review-pillar-portfolio"),
    ).toHaveTextContent("HKEX 1 · US 1");
    expect(screen.getByTestId("weekly-review-grade-badge")).toHaveTextContent(
      "Grade A",
    );
  });

  it("getLowestProcessPillarTip returns Grade A Maintained at >=95, targets lowest completion ratio otherwise, and breaks ties deterministically", () => {
    const baseSummary = computeWeeklyReviewSummary({
      riskProfile: DEFAULT_RISK_PROFILE,
      streakSummary: computeDisciplineStreak({}, "2026-06-15"),
      journalEntries: [],
      portfolioState: EMPTY_PORTFOLIO,
    });

    const withBreakdown = (
      breakdown: WeeklyReviewSummary["breakdown"],
      processScore?: number,
    ): WeeklyReviewSummary => ({
      ...baseSummary,
      processScore:
        processScore ??
        breakdown.discipline +
          breakdown.riskRules +
          breakdown.journal +
          breakdown.portfolio,
      breakdown,
    });

    // 1. >= 95 returns exact Grade A Maintained payload
    expect(
      getLowestProcessPillarTip(
        withBreakdown(
          { discipline: 30, riskRules: 20, journal: 30, portfolio: 20 },
          100,
        ),
      ),
    ).toEqual({
      pillar: null,
      title: "Grade A Maintained",
      tip: "All 4 pillars operating at institutional discipline.",
    });
    expect(
      getLowestProcessPillarTip(
        withBreakdown(
          { discipline: 28, riskRules: 20, journal: 28, portfolio: 19 },
          95,
        ),
      ),
    ).toEqual({
      pillar: null,
      title: "Grade A Maintained",
      tip: "All 4 pillars operating at institutional discipline.",
    });

    // 2. Deterministic tie-break order: discipline -> riskRules -> journal -> portfolio
    const tiedAtZero = getLowestProcessPillarTip(
      withBreakdown({ discipline: 0, riskRules: 10, journal: 0, portfolio: 0 }),
    );
    expect(tiedAtZero.pillar).toBe("discipline");
    expect(tiedAtZero.tip.length).toBeGreaterThan(10);

    // 3. Targets each lowest pillar accurately by completion ratio (never picks maxed-out 20/20 over 24/30)
    expect(
      getLowestProcessPillarTip(
        withBreakdown({
          discipline: 30,
          riskRules: 10,
          journal: 30,
          portfolio: 20,
        }),
      ).pillar,
    ).toBe("riskRules");

    expect(
      getLowestProcessPillarTip(
        withBreakdown({
          discipline: 30,
          riskRules: 20,
          journal: 12,
          portfolio: 20,
        }),
      ).pillar,
    ).toBe("journal");

    expect(
      getLowestProcessPillarTip(
        withBreakdown({
          discipline: 30,
          riskRules: 20,
          journal: 30,
          portfolio: 8,
        }),
      ).pillar,
    ).toBe("portfolio");

    // 26/30 (86.7%) must be picked ahead of maxed-out 20/20 (100%)
    expect(
      getLowestProcessPillarTip(
        withBreakdown({
          discipline: 26,
          riskRules: 20,
          journal: 26,
          portfolio: 20,
        }),
      ).pillar,
    ).toBe("discipline");
  });

  it("renders visual 4-pillar breakdown bars (2×2 responsive grid, AnimatedNumber scores, zero al-glass) and live next-upgrade coaching callout", () => {
    render(<WeeklyReviewPacketCard todayHktKey="2026-06-15" />);

    const barsSection = screen.getByTestId("weekly-review-pillar-bars");
    expect(barsSection).toBeInTheDocument();
    expect(barsSection.innerHTML).not.toContain("al-glass");
    expect(barsSection.innerHTML).not.toContain("backdrop-blur");

    // 2×2 responsive grid container exists
    const grid = barsSection.querySelector(".grid-cols-1.sm\\:grid-cols-2");
    expect(grid).not.toBeNull();

    // All 4 pillar rows & progressbars rendered with exact scores
    expect(
      screen.getByTestId("weekly-review-pillar-score-discipline"),
    ).toHaveTextContent("0/30");
    expect(
      screen.getByTestId("weekly-review-pillar-score-riskRules"),
    ).toHaveTextContent("10/20");
    expect(
      screen.getByTestId("weekly-review-pillar-score-journal"),
    ).toHaveTextContent("0/30");
    expect(
      screen.getByTestId("weekly-review-pillar-score-portfolio"),
    ).toHaveTextContent("0/20");

    expect(
      screen.getByTestId("weekly-review-pillar-fill-discipline").style.width,
    ).toBe("0%");
    expect(
      screen.getByTestId("weekly-review-pillar-fill-riskRules").style.width,
    ).toBe("50%");

    // Coaching callout targets lowest pillar (discipline on empty account)
    const upgradeCallout = screen.getByTestId("weekly-review-next-upgrade");
    expect(upgradeCallout).toHaveTextContent("Fastest Upgrade to Next Grade");
    expect(upgradeCallout).toHaveTextContent("Sleep-Well Discipline");

    // Populate all 4 pillars to 100/100 Grade A -> bars hit 100% and callout flips to Grade A Maintained
    act(() => {
      savePersonalRiskProfile({
        usAccountUsd: 80_000,
        hkAccountHkd: 640_000,
        defaultRiskPct: 1.0,
        maxSingleNameCapPct: 25,
        preferredBroker: "IBKR",
      });
      for (let day = 25; day <= 31; day += 1) {
        recordDailyDisciplineProgress(
          `2026-05-${String(day).padStart(2, "0")}`,
          3,
        );
      }
      for (let day = 1; day <= 15; day += 1) {
        recordDailyDisciplineProgress(
          `2026-06-${String(day).padStart(2, "0")}`,
          3,
        );
      }
      addTradeJournalEntry(
        makeJournalEntry({
          id: "bars-1",
          ticker: "NVDA",
          status: "hit_target",
          plannedRr: 2.5,
          riskPct: 1.0,
        }),
      );
      addTradeJournalEntry(
        makeJournalEntry({
          id: "bars-2",
          ticker: "0700.HK",
          status: "hit_target",
          entryPrice: 520,
          stopPrice: 495,
          plannedRr: 2.0,
          riskPct: 1.0,
        }),
      );
      addTradeJournalEntry(
        makeJournalEntry({
          id: "bars-3",
          ticker: "MSFT",
          status: "open",
          plannedRr: 2.0,
          riskPct: 0.75,
        }),
      );
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 25,
        avgCost: 195,
        currency: "USD",
      });
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 510,
        currency: "HKD",
      });
    });

    expect(
      screen.getByTestId("weekly-review-pillar-score-discipline"),
    ).toHaveTextContent("30/30");
    expect(
      screen.getByTestId("weekly-review-pillar-score-riskRules"),
    ).toHaveTextContent("20/20");
    expect(
      screen.getByTestId("weekly-review-pillar-score-journal"),
    ).toHaveTextContent("30/30");
    expect(
      screen.getByTestId("weekly-review-pillar-score-portfolio"),
    ).toHaveTextContent("20/20");
    expect(
      screen.getByTestId("weekly-review-pillar-fill-discipline").style.width,
    ).toBe("100%");
    expect(upgradeCallout).toHaveTextContent("Grade A Maintained");
    expect(upgradeCallout).toHaveTextContent(
      "All 4 pillars operating at institutional discipline.",
    );
  });

  it("wires weekly-review-share-card-btn (print:hidden) to privacy-safe PNG export, playDeskSound('complete'), 2s emerald single-check Card Saved, and unmount-safe timer cleanup", async () => {
    vi.useFakeTimers();

    savePersonalRiskProfile({
      usAccountUsd: 123_456,
      hkAccountHkd: 987_654,
      defaultRiskPct: 1.0,
      maxSingleNameCapPct: 25,
      preferredBroker: "IBKR",
    });
    recordDailyDisciplineProgress("2026-12-22", 3);
    recordDailyDisciplineProgress("2026-12-23", 3);
    addTradeJournalEntry(
      makeJournalEntry({
        id: "share-1",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 2.4,
        riskPct: 1.0,
      }),
    );
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 195,
      currency: "USD",
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const downloadPngSpy = vi
      .spyOn(shareCardExport, "downloadShareCardPng")
      .mockResolvedValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const fixedNow = new Date("2026-12-23T08:00:00Z");
      const { unmount } = render(
        <WeeklyReviewPacketCard todayHktKey="2026-12-23" now={fixedNow} />,
      );

      const shareBtn = screen.getByTestId("weekly-review-share-card-btn");
      expect(shareBtn).toBeInTheDocument();
      expect(shareBtn).toHaveTextContent("Share Card");
      expect(shareBtn.className).toContain("print:hidden");
      expect(shareBtn.className).toContain("al-print-hide");

      await act(async () => {
        fireEvent.click(shareBtn);
      });

      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(downloadPngSpy).toHaveBeenCalledTimes(1);

      const [exportedSvg, exportedFilename] = downloadPngSpy.mock.calls[0] ?? [
        "",
        "",
      ];
      expect(exportedFilename).toBe(
        shareCardExport.shareCardFilename(
          "weekly-review",
          "2026-12-23",
          fixedNow,
        ),
      );
      expect(exportedSvg).toContain('viewBox="0 0 1200 630"');
      expect(exportedSvg).toContain("WEEKLY EXECUTIVE REVIEW · PRIVACY-SAFE");
      expect(exportedSvg).toContain("2d");
      expect(exportedSvg).toContain("1/1 protected");
      expect(exportedSvg).toContain("1.0% cap");
      expect(exportedSvg).toContain("Broker · IBKR");

      // Strict privacy guard: ZERO private account dollar balances in exported SVG!
      expect(exportedSvg).not.toContain("123,456");
      expect(exportedSvg).not.toContain("987,654");
      expect(exportedSvg).not.toContain("$");
      expect(exportedSvg).not.toContain("HK$");

      // Emerald 2s single-check confirmation state (zero literal "✓")
      expect(shareBtn.textContent).toBe("Card Saved");
      expect(shareBtn.textContent).not.toContain("✓");
      expect(shareBtn.style.backgroundColor).toBe("var(--al-green-bg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(shareBtn.textContent).toBe("Card Saved");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(shareBtn).toHaveTextContent("Share Card");

      // Unmount mid-timer emits zero React warnings
      await act(async () => {
        fireEvent.click(shareBtn);
      });
      expect(shareBtn.textContent).toBe("Card Saved");
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      errorSpy.mockRestore();
    }
  });

  it("maintains mobile-safe wrapping classes and zero .al-glass across pillar bars, coaching callout, and action controls", () => {
    render(<WeeklyReviewPacketCard todayHktKey="2026-06-15" />);

    const card = screen.getByTestId("weekly-review-packet-card");
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    const bars = screen.getByTestId("weekly-review-pillar-bars");
    expect(bars.className).toContain("min-w-0");
    expect(bars.className).toContain("max-w-full");

    const upgrade = screen.getByTestId("weekly-review-next-upgrade");
    expect(upgrade.className).toContain("min-w-0");
    expect(upgrade.className).toContain("max-w-full");

    const actions = screen.getByTestId("weekly-review-actions");
    expect(actions.className).toContain("flex-wrap");
    expect(actions.className).toContain("print:hidden");
    expect(
      screen.getByTestId("weekly-review-share-card-btn").className,
    ).toContain("print:hidden");
  });

  it("buildWeeklyReviewMarkdown masks account balances, max-loss $, and idle cash with •••• when options.maskBalances=true while preserving %, R, streaks, and holding counts", () => {
    const history: Record<string, DailyDisciplineRecord> = {
      "2026-06-13": makeRecord(3),
      "2026-06-14": makeRecord(3),
      "2026-06-15": makeRecord(3),
    };
    const summary = computeWeeklyReviewSummary({
      riskProfile: {
        usAccountUsd: 88_000,
        hkAccountHkd: 720_000,
        defaultRiskPct: 1.5,
        maxSingleNameCapPct: 25,
        preferredBroker: "IBKR",
        customized: true,
      },
      streakSummary: computeDisciplineStreak(history, "2026-06-15"),
      journalEntries: [
        makeJournalEntry({
          id: "mask-1",
          ticker: "NVDA",
          status: "hit_target",
          plannedRr: 2.6,
          riskPct: 1.0,
        }),
        makeJournalEntry({
          id: "mask-2",
          ticker: "0700.HK",
          status: "stopped",
          entryPrice: 520,
          stopPrice: 495,
          plannedRr: 2.0,
          riskPct: 1.5,
        }),
      ],
      portfolioState: {
        holdings: [
          {
            id: "mp-h1",
            ticker: "0700.HK",
            shares: 200,
            avgCost: 500,
            currency: "HKD",
            addedAt: "2026-06-01T00:00:00Z",
          },
          {
            id: "mp-h2",
            ticker: "NVDA",
            shares: 30,
            avgCost: 190,
            currency: "USD",
            addedAt: "2026-06-02T00:00:00Z",
          },
        ],
        idleCashUsd: 14_500,
        idleCashHkd: 112_000,
      },
    });

    const maskedMd = buildWeeklyReviewMarkdown(summary, "2026-12-23", {
      maskBalances: true,
    });

    // Strict privacy: ZERO dollar or HK$ amounts anywhere in masked Markdown
    expect(maskedMd).not.toContain("$");
    expect(maskedMd).not.toContain("HK$");
    expect(maskedMd).not.toContain("88,000");
    expect(maskedMd).not.toContain("720,000");
    expect(maskedMd).not.toContain("1,320");
    expect(maskedMd).not.toContain("10,800");
    expect(maskedMd).not.toContain("14,500");
    expect(maskedMd).not.toContain("112,000");

    // Masked balance cells use ••••
    expect(maskedMd).toContain("| US Account Equity | •••• |");
    expect(maskedMd).toContain("| HKEX Account Equity | •••• |");
    expect(maskedMd).toContain(
      "| Risk per Trade | 1.5% (•••• US / •••• HKEX max loss) |",
    );
    expect(maskedMd).toContain("| Idle Cash | •••• US · •••• HKEX |");
    expect(maskedMd).toContain("1.5% risk limit (•••• US / •••• HKEX) on IBKR");

    // Non-dollar metrics preserved 100%
    expect(maskedMd).toContain(
      "# MarketPulse — Weekly Execution & Discipline Review (2026-12-23)",
    );
    expect(maskedMd).toContain(
      `**Weekly Process Score:** ${summary.processScore}/100 · **Grade ${summary.grade}**`,
    );
    expect(maskedMd).toContain("| Max Single-Name Cap | 25% |");
    expect(maskedMd).toContain("| Current Streak | 3d |");
    expect(maskedMd).toContain("| Last 7d Consistency | 3/7 |");
    expect(maskedMd).toContain("| Realized Expectancy | +0.80R |");
    expect(maskedMd).toContain("| Net Realized R | +1.60R |");
    expect(maskedMd).toContain("| Total Holdings | 2 |");
    expect(maskedMd).toContain("| Market Split | HKEX 1 · US 1 |");
  });

  it("weekly-review-privacy-toggle flips aria-pressed, applies brushed-gold active styling, plays tick sound, and masks on-screen Pillar 1 balances to •••• while preserving % and R", () => {
    savePersonalRiskProfile({
      usAccountUsd: 65_000,
      hkAccountHkd: 520_000,
      defaultRiskPct: 1.5,
      maxSingleNameCapPct: 25,
      preferredBroker: "IBKR",
    });
    recordDailyDisciplineProgress("2026-06-15", 3);
    addTradeJournalEntry(
      makeJournalEntry({
        id: "priv-1",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 2.5,
        riskPct: 1.0,
      }),
    );

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<WeeklyReviewPacketCard todayHktKey="2026-06-15" />);

    const toggle = screen.getByTestId("weekly-review-privacy-toggle");
    const riskPillar = screen.getByTestId("weekly-review-pillar-risk");
    const balancesEl = screen.getByTestId("weekly-review-pillar-risk-balances");
    const journalPillar = screen.getByTestId("weekly-review-pillar-journal");

    // Default state: unmasked
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(toggle).toHaveTextContent("Hide $");
    expect(toggle.className).toContain("print:hidden");
    expect(toggle.className).not.toContain("al-glass");
    expect(toggle.className).not.toContain("bg-[#fef9eb]");
    expect(balancesEl).toHaveAttribute("data-masked", "false");
    expect(balancesEl).toHaveTextContent("$65,000 · HK$520,000");

    // Click to mask balances
    fireEvent.click(toggle);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(toggle.className).toContain("border-[var(--al-gold)]");
    expect(toggle.className).toContain("bg-[#fef9eb]");
    expect(toggle.className).toContain("text-[#7c5a00]");
    expect(toggle.className).toContain("dark:bg-[#241d0c]");
    expect(toggle.className).toContain("dark:text-[#f5d57a]");
    expect(balancesEl).toHaveAttribute("data-masked", "true");
    expect(balancesEl).toHaveTextContent("•••• · ••••");
    expect(riskPillar.textContent).not.toContain("$65,000");
    expect(riskPillar.textContent).not.toContain("HK$520,000");

    // % risk rules, broker, and journal R-multiples remain fully visible
    expect(riskPillar).toHaveTextContent("Risk 1.5% · Cap 25%");
    expect(riskPillar).toHaveTextContent("IBKR");
    expect(journalPillar).toHaveTextContent("Win 100%");
    expect(journalPillar).toHaveTextContent("+2.50R");

    // Toggle back off -> restores balances
    soundSpy.mockClear();
    fireEvent.click(toggle);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(balancesEl).toHaveAttribute("data-masked", "false");
    expect(balancesEl).toHaveTextContent("$65,000 · HK$520,000");
  });

  it("wires Hide $ privacy state into both Copy Weekly Review and Download .md Markdown exports", async () => {
    savePersonalRiskProfile({
      usAccountUsd: 92_000,
      hkAccountHkd: 740_000,
      defaultRiskPct: 1.0,
      maxSingleNameCapPct: 25,
      preferredBroker: "IBKR",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 195,
      currency: "USD",
    });

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const createdBlobs: Blob[] = [];
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj) => {
        if (obj instanceof Blob) createdBlobs.push(obj);
        return "blob:mock-masked-md";
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    try {
      const fixedNow = new Date("2026-12-23T08:00:00Z");
      const { unmount } = render(
        <WeeklyReviewPacketCard todayHktKey="2026-12-23" now={fixedNow} />,
      );

      // Turn on Hide $
      fireEvent.click(screen.getByTestId("weekly-review-privacy-toggle"));

      // Copy Weekly Review exports masked Markdown
      await act(async () => {
        fireEvent.click(screen.getByTestId("weekly-review-copy-btn"));
      });
      const copiedMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(copiedMd).toContain("| US Account Equity | •••• |");
      expect(copiedMd).toContain("| HKEX Account Equity | •••• |");
      expect(copiedMd).toContain("| Idle Cash | •••• US · •••• HKEX |");
      expect(copiedMd).toContain("1.0% (•••• US / •••• HKEX max loss)");
      expect(copiedMd).not.toContain("$");
      expect(copiedMd).not.toContain("HK$");
      expect(copiedMd).not.toContain("92,000");
      expect(copiedMd).not.toContain("740,000");

      // Download .md exports masked Markdown Blob
      act(() => {
        fireEvent.click(screen.getByTestId("weekly-review-download-btn"));
      });
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(createdBlobs).toHaveLength(1);

      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }

    const downloadedMd = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(createdBlobs[0]!);
    });
    expect(downloadedMd).toContain("| US Account Equity | •••• |");
    expect(downloadedMd).toContain("| HKEX Account Equity | •••• |");
    expect(downloadedMd).toContain("| Idle Cash | •••• US · •••• HKEX |");
    expect(downloadedMd).toContain("1.0% risk limit (•••• US / •••• HKEX)");
    expect(downloadedMd).not.toContain("$");
    expect(downloadedMd).not.toContain("HK$");
    expect(downloadedMd).not.toContain("92,000");
    expect(downloadedMd).not.toContain("740,000");
  });

  it("getWeakestPillarAction maps all 4 pillars to exact 1-click destinations and returns null for null", () => {
    expect(getWeakestPillarAction("discipline")).toEqual({
      href: "#discipline-heatmap",
      label: "Log Check-In →",
    });
    expect(getWeakestPillarAction("riskRules")).toEqual({
      href: "#risk-defaults",
      label: "Tune Risk Rules →",
    });
    expect(getWeakestPillarAction("journal")).toEqual({
      href: "#trade-journal",
      label: "Log Trade Plan →",
    });
    expect(getWeakestPillarAction("portfolio")).toEqual({
      href: "/portfolio",
      label: "Open Portfolio →",
    });
    expect(getWeakestPillarAction(null)).toBeNull();
  });

  it("renders weekly-review-fix-pillar-link with exact href, label, brushed-gold styling, and print:hidden for every weakest pillar", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // 1. Empty account -> discipline is lowest (0/30)
    render(<WeeklyReviewPacketCard todayHktKey="2026-06-15" />);
    let link = screen.getByTestId("weekly-review-fix-pillar-link");
    expect(link).toHaveAttribute("href", "#discipline-heatmap");
    expect(link).toHaveTextContent("Log Check-In →");
    expect(link.className).toContain("print:hidden");
    expect(link.className).toContain("border-[var(--al-gold)]");
    expect(link.className).toContain("bg-[#fef9eb]");
    expect(link.className).toContain("text-[#7c5a00]");
    expect(link.className).toContain("dark:bg-[#241d0c]");
    expect(link.className).toContain("dark:text-[#f5d57a]");
    expect(link.className).not.toContain("al-glass");

    fireEvent.click(link);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // 2. Max discipline (30/30) -> journal is lowest (0/30 vs riskRules 10/20, tie with portfolio 0/20 breaks to journal)
    act(() => {
      for (let day = 25; day <= 31; day += 1) {
        recordDailyDisciplineProgress(
          `2026-05-${String(day).padStart(2, "0")}`,
          3,
        );
      }
      for (let day = 1; day <= 15; day += 1) {
        recordDailyDisciplineProgress(
          `2026-06-${String(day).padStart(2, "0")}`,
          3,
        );
      }
    });
    link = screen.getByTestId("weekly-review-fix-pillar-link");
    expect(link).toHaveAttribute("href", "#trade-journal");
    expect(link).toHaveTextContent("Log Trade Plan →");

    // 3. Max journal (30/30) -> portfolio is lowest (0/20 vs riskRules 10/20)
    act(() => {
      addTradeJournalEntry(
        makeJournalEntry({
          id: "cta-1",
          ticker: "NVDA",
          status: "hit_target",
          plannedRr: 2.5,
          riskPct: 1.0,
        }),
      );
      addTradeJournalEntry(
        makeJournalEntry({
          id: "cta-2",
          ticker: "0700.HK",
          status: "hit_target",
          entryPrice: 520,
          stopPrice: 495,
          plannedRr: 2.0,
          riskPct: 1.0,
        }),
      );
      addTradeJournalEntry(
        makeJournalEntry({
          id: "cta-3",
          ticker: "MSFT",
          status: "open",
          plannedRr: 2.0,
          riskPct: 1.0,
        }),
      );
    });
    link = screen.getByTestId("weekly-review-fix-pillar-link");
    expect(link).toHaveAttribute("href", "/portfolio");
    expect(link).toHaveTextContent("Open Portfolio →");

    // 4. Max portfolio (20/20) while riskRules stays default (10/20) -> riskRules is lowest
    act(() => {
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 20,
        avgCost: 195,
        currency: "USD",
      });
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 510,
        currency: "HKD",
      });
    });
    link = screen.getByTestId("weekly-review-fix-pillar-link");
    expect(link).toHaveAttribute("href", "#risk-defaults");
    expect(link).toHaveTextContent("Tune Risk Rules →");
  });

  it("hides weekly-review-fix-pillar-link when all 4 pillars reach Grade A Maintained (100/100)", () => {
    savePersonalRiskProfile({
      usAccountUsd: 80_000,
      hkAccountHkd: 640_000,
      defaultRiskPct: 1.0,
      maxSingleNameCapPct: 25,
      preferredBroker: "IBKR",
    });
    for (let day = 25; day <= 31; day += 1) {
      recordDailyDisciplineProgress(
        `2026-05-${String(day).padStart(2, "0")}`,
        3,
      );
    }
    for (let day = 1; day <= 15; day += 1) {
      recordDailyDisciplineProgress(
        `2026-06-${String(day).padStart(2, "0")}`,
        3,
      );
    }
    addTradeJournalEntry(
      makeJournalEntry({
        id: "ga-1",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 2.5,
        riskPct: 1.0,
      }),
    );
    addTradeJournalEntry(
      makeJournalEntry({
        id: "ga-2",
        ticker: "0700.HK",
        status: "hit_target",
        entryPrice: 520,
        stopPrice: 495,
        plannedRr: 2.0,
        riskPct: 1.0,
      }),
    );
    addTradeJournalEntry(
      makeJournalEntry({
        id: "ga-3",
        ticker: "MSFT",
        status: "open",
        plannedRr: 2.0,
        riskPct: 0.75,
      }),
    );
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 25,
      avgCost: 195,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 510,
      currency: "HKD",
    });

    render(<WeeklyReviewPacketCard todayHktKey="2026-06-15" />);

    expect(screen.getByTestId("weekly-review-process-score")).toHaveTextContent(
      "100/100",
    );
    expect(screen.getByTestId("weekly-review-next-upgrade")).toHaveTextContent(
      "Grade A Maintained",
    );
    expect(
      screen.queryByTestId("weekly-review-fix-pillar-link"),
    ).not.toBeInTheDocument();
  });

  it("renders zero .al-glass tokens and single-check confirmations (zero duplicate ✓) across Copy, Download .md, and Share Card buttons with unmount clearTimeout safety", async () => {
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const downloadPngSpy = vi
      .spyOn(shareCardExport, "downloadShareCardPng")
      .mockResolvedValue(true);
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-single-check");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    try {
      const { unmount } = render(
        <WeeklyReviewPacketCard
          todayHktKey="2026-12-23"
          now={new Date("2026-12-23T08:00:00Z")}
        />,
      );

      const card = screen.getByTestId("weekly-review-packet-card");
      expect(card.className).not.toContain("al-glass");
      expect(card.innerHTML).not.toContain("al-glass");
      expect(card.innerHTML).not.toContain("backdrop-blur");

      const copyBtn = screen.getByTestId("weekly-review-copy-btn");
      const downloadBtn = screen.getByTestId("weekly-review-download-btn");
      const shareBtn = screen.getByTestId("weekly-review-share-card-btn");

      await act(async () => {
        fireEvent.click(copyBtn);
        fireEvent.click(downloadBtn);
        fireEvent.click(shareBtn);
      });

      expect(downloadPngSpy).toHaveBeenCalledTimes(1);

      // Single-check emerald confirmations: Lucide <Check /> SVG + clean label with ZERO literal "✓"
      expect(copyBtn.textContent).toBe("Copied Review");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();

      expect(downloadBtn.textContent).toBe("Saved .md");
      expect(downloadBtn.textContent).not.toContain("✓");
      expect(downloadBtn.querySelector("svg")).not.toBeNull();

      expect(shareBtn.textContent).toBe("Card Saved");
      expect(shareBtn.textContent).not.toContain("✓");
      expect(shareBtn.querySelector("svg")).not.toBeNull();

      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
      downloadPngSpy.mockRestore();
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });
});

// ── 4. ProfilePage mount order & strict Next.js 16 export default ────────────

describe("ProfilePage mounts WeeklyReviewPacketCard cleanly between DisciplineHeatmapCard and TradeJournalPanel", () => {
  it("exports ONLY default and mounts weekly-review-packet-card in exact visual order", async () => {
    const profileMod = await import("@/app/profile/page");
    expect(Object.keys(profileMod)).toEqual(["default"]);
    const ProfilePage = profileMod.default;

    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "trader@fund.io",
      username: "Alex Chan",
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: "2026-06-15T08:00:00Z",
      created_at: "2026-01-10T08:00:00Z",
      updated_at: "2026-06-15T08:00:00Z",
    });
    vi.mocked(api.fetchAuthConfig).mockResolvedValue({
      google_configured: true,
      dev_login_available: false,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      horizon_trading_days: 5,
      meaningful_min: 30,
      meaningful: false,
      counts: { calls: 0, scored: 0, pending: 0, correct: 0 },
      hit_rate: null,
      directional_hit_rate: null,
      wilson_low: null,
      wilson_high: null,
      p_value_vs_coin: null,
      significant: false,
      avg_followed_return_pct: null,
      median_followed_return_pct: null,
      avg_excess_followed_pct: null,
      baselines: {
        coin_flip: 0.5,
        always_up: null,
        momentum: null,
        benchmark_avg_pct: null,
      },
      brier_score: null,
      information_coefficient: null,
      calibration: [],
      by_agent: [],
      by_source: [],
      by_market: [],
      equity_curve: [],
      max_drawdown_pct: 0,
      sharpe: null,
      turnover: 0,
      cost_per_correct_usd: null,
      estimated_cost_usd: null,
      alerts: [],
      latest: {},
      calls: [],
    });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <ProfilePage />
        </MarketProvider>
      </QueryClientProvider>,
    );

    const heatmap = await screen.findByTestId("discipline-heatmap-card");
    const packet = await screen.findByTestId("weekly-review-packet-card");
    const journal = await screen.findByTestId("trade-journal-panel");

    expect(
      Boolean(
        heatmap.compareDocumentPosition(packet) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      Boolean(
        packet.compareDocumentPosition(journal) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
  });
});

// ── 5. TradeJournalPanel Zero .al-glass, Magnetic KPIs & Audio Craft ─────────

describe("TradeJournalPanel specular craft & tactile desk audio cues", () => {
  it("replaces legacy .al-glass with solid editorial surface, applies .al-magnetic-card to all 4 KPI cards, and fires opt-in desk audio cues", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      addTradeJournalEntry(
        makeJournalEntry({
          id: "tj-nvda",
          ticker: "NVDA",
          status: "open",
          plannedRr: 2.5,
          riskPct: 1.0,
        }),
      );
      addTradeJournalEntry(
        makeJournalEntry({
          id: "tj-hk",
          ticker: "0700.HK",
          status: "open",
          entryPrice: 520,
          stopPrice: 495,
          targetPrice: 570,
          plannedRr: 2.0,
          riskPct: 1.0,
        }),
      );

      render(<TradeJournalPanel />);

      // Zero .al-glass anywhere in TradeJournalPanel
      const panel = screen.getByTestId("trade-journal-panel");
      expect(panel.className).not.toContain("al-glass");
      expect(panel.className).toContain("bg-[var(--al-surface-card)]");
      expect(panel.className).toContain("border-[var(--al-outline)]");
      expect(panel.querySelector(".al-glass")).toBeNull();

      // All 4 top KPI cards carry .al-magnetic-card and track pointer vars cleanly
      const kpiIds = [
        "journal-kpi-total",
        "journal-kpi-stop-pct",
        "journal-kpi-avg-rr",
        "journal-kpi-win-rate",
      ] as const;
      for (const id of kpiIds) {
        expect(screen.getByTestId(id).className).toContain("al-magnetic-card");
      }

      // Respects prefers-reduced-motion: reduce on magnetic KPI hover
      const originalMatchMedia = window.matchMedia;
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: query === "(prefers-reduced-motion: reduce)",
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      });
      try {
        const totalKpi = screen.getByTestId("journal-kpi-total");
        fireEvent.mouseMove(totalKpi, { clientX: 48, clientY: 24 });
        expect(totalKpi.style.getPropertyValue("--mx")).toBe("");
        expect(totalKpi.style.getPropertyValue("--my")).toBe("");
      } finally {
        Object.defineProperty(window, "matchMedia", {
          configurable: true,
          writable: true,
          value: originalMatchMedia,
        });
      }

      // 1. Arm Stop -> playDeskSound("arm")
      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("journal-arm-stop-btn-tj-nvda"));
      expect(soundSpy).toHaveBeenCalledWith("arm");

      // 2. Hit +2.5R quick button -> playDeskSound("complete")
      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("journal-quick-hit-tj-nvda"));
      expect(soundSpy).toHaveBeenCalledWith("complete");

      // 3. Undo -> playDeskSound("tick")
      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("journal-undo-btn"));
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // 4. Stopped -1R quick button -> playDeskSound("tick")
      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("journal-quick-stop-tj-hk"));
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // 5. Inline status select -> Hit Target fires playDeskSound("complete")
      soundSpy.mockClear();
      fireEvent.change(screen.getByTestId("journal-status-select-tj-nvda"), {
        target: { value: "hit_target" },
      });
      expect(soundSpy).toHaveBeenCalledWith("complete");

      // 6. Currency scope filters -> playDeskSound("tick")
      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("journal-currency-usd"));
      expect(soundSpy).toHaveBeenCalledWith("tick");

      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("journal-currency-all"));
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // 7. Copy Brief -> playDeskSound("tick")
      soundSpy.mockClear();
      await act(async () => {
        fireEvent.click(screen.getByTestId("journal-copy-brief-btn"));
      });
      expect(soundSpy).toHaveBeenCalledWith("tick");
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });
});
