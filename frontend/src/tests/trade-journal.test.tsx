/**
 * Unit & integration tests for Cycle 38B:
 * Personal Trade Plan Journal & Live Earnings Event-Risk Guard
 *
 * Covers:
 * - trade-journal-store.ts CRUD, persistence, computeJournalDisciplineStats,
 *   and RFC-4180 + formula-safe buildTradeJournalCsv
 * - TradeDisciplinePlanner live earnings/dividend catalyst pill (`planner-catalyst-pill`),
 *   Earnings Gap Guard (`planner-earnings-guard`, days_to_earnings <= 14),
 *   1-click Halve Risk (`planner-halve-risk-btn`, 2% -> 1% -> 0.5% -> 0.25% floor)
 *   recalculating US shares & HKEX board lots live
 * - 1-click Log to Journal (`planner-log-journal-btn`) saving authentic HKEX lots
 *   into localStorage["marketpulse-trade-journal-v1"], flipping to "✓ Logged to Journal"
 *   for 2.5s with clean timer revert, and linking to /profile#trade-journal
 * - TradeJournalPanel KPI strip, inline status updates updating Win Rate live (100% -> 50%),
 *   status filtering, RFC-4180 CSV export, single removal & Clear all
 * - /profile ProfilePage mounting TradeJournalPanel cleanly without regressions
 */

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
  clearPlannerCatalystCache,
  TradeDisciplinePlanner,
  type TradeDisciplinePlannerProps,
} from "@/components/TradeDisciplinePlanner";
import {
  buildJournalAutopsyNoteSummary,
  buildJournalCumulativeRSeries,
  buildJournalEdgeAutopsyMarkdown,
  buildTradeJournalBriefMarkdown,
  clearTradeJournalFxCache,
  computeJournalEdgeAutopsy,
  computeJournalStreakStats,
  normalizeManualTradeInput,
  TradeJournalPanel,
  type JournalEdgeAutopsySummary,
} from "@/components/TradeJournalPanel";
import * as api from "@/lib/api";
import type { MarketCatalystItem } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  LEVEL_ALERTS_STORAGE_KEY,
  clearAllLevelAlerts,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  readPersonalRiskProfile,
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import {
  TICKER_NOTE_MAX_LENGTH,
  clearTickerNotes,
  getTickerNote,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  buildTradeJournalCsv,
  clearTradeJournal,
  computeAggregatedOpenPnl,
  computeEntryRealizedR,
  computeJournalDisciplineStats,
  computeOpenUnrealizedPnl,
  readTradeJournal,
  removeTradeJournalEntry,
  TRADE_JOURNAL_CHANGE_EVENT,
  TRADE_JOURNAL_STORAGE_KEY,
  updateTradeJournalLesson,
  updateTradeJournalStatus,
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

function makeCatalyst(
  overrides: Partial<MarketCatalystItem> = {},
): MarketCatalystItem {
  return {
    ticker: "NVDA",
    earnings_date: "2026-02-24",
    days_to_earnings: 66,
    is_earnings_estimate: true,
    eps_estimate_avg: 2.87,
    eps_estimate_low: 2.75,
    eps_estimate_high: 3.01,
    revenue_estimate_avg: 38_000_000_000,
    ex_dividend_date: null,
    dividend_date: null,
    days_to_dividend: null,
    event_risk_level: "clear",
    ...overrides,
  };
}

function renderPlanner(overrides: Partial<TradeDisciplinePlannerProps> = {}) {
  const props: TradeDisciplinePlannerProps = {
    ticker: "NVDA",
    currencyPrefix: "$",
    spot: 200,
    sma20: 195,
    sma50: 192,
    support: 190,
    resistance: 220,
    rsi14: 54.2,
    consensusSignal: "BULLISH",
    evidenceScorePct: 88,
    ...overrides,
  };
  return render(<TradeDisciplinePlanner {...props} />);
}

beforeEach(() => {
  window.localStorage.clear();
  clearTradeJournal();
  clearAllLevelAlerts();
  resetPersonalRiskProfile();
  clearPlannerCatalystCache();
  clearTradeJournalFxCache();
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-20T00:00:00Z",
    items: [],
  });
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
  clearTradeJournal();
  clearAllLevelAlerts();
  resetPersonalRiskProfile();
  clearPlannerCatalystCache();
  clearTradeJournalFxCache();
  vi.clearAllMocks();
});

// ── 1. trade-journal-store.ts pure helpers & CRUD ────────────────────────────

describe("trade-journal-store (CRUD, KPI stats & RFC-4180 CSV)", () => {
  it("persists entries, updates statuses, dispatches change events, and removes/clears cleanly", () => {
    const onChange = vi.fn();
    window.addEventListener(TRADE_JOURNAL_CHANGE_EVENT, onChange);

    try {
      expect(readTradeJournal()).toHaveLength(0);

      const first = addTradeJournalEntry({
        id: "plan-1",
        ticker: "nvda",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 220,
        plannedRr: 2,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1,
        note: "Spot entry · Technical support floor",
        status: "planned",
      });

      const second = addTradeJournalEntry({
        id: "plan-2",
        ticker: "0700.hk",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 520,
        stopPrice: 495,
        targetPrice: 570,
        plannedRr: 2,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 52000,
        riskAmount: 2500,
        riskPct: 1,
        note: "1 HKEX board lot",
        status: "open",
      });

      expect(first.ticker).toBe("NVDA");
      expect(second.ticker).toBe("0700.HK");
      expect(second.currencyPrefix).toBe("HK$");
      expect(second.lots).toBe(1);
      expect(second.lotSize).toBe(100);

      // Most recent entry prepended first
      const stored = readTradeJournal();
      expect(stored.map((e) => e.id)).toEqual(["plan-2", "plan-1"]);
      expect(window.localStorage.getItem(TRADE_JOURNAL_STORAGE_KEY)).toContain(
        "0700.HK",
      );

      // Status update
      updateTradeJournalStatus("plan-1", "hit_target");
      expect(readTradeJournal().find((e) => e.id === "plan-1")?.status).toBe(
        "hit_target",
      );

      // Single removal
      removeTradeJournalEntry("plan-2");
      expect(readTradeJournal().map((e) => e.id)).toEqual(["plan-1"]);

      // Clear all
      clearTradeJournal();
      expect(readTradeJournal()).toHaveLength(0);
      expect(window.localStorage.getItem(TRADE_JOURNAL_STORAGE_KEY)).toBeNull();
      expect(onChange).toHaveBeenCalledTimes(5);
    } finally {
      window.removeEventListener(TRADE_JOURNAL_CHANGE_EVENT, onChange);
    }
  });

  it("computes accurate journal discipline KPIs (winRatePct, avgPlannedRr, withDefinedStopPct, avgRiskPct)", () => {
    expect(computeJournalDisciplineStats([])).toEqual({
      total: 0,
      openCount: 0,
      closedCount: 0,
      winRatePct: null,
      avgPlannedRr: null,
      withDefinedStopPct: null,
      avgRiskPct: null,
      expectancyR: null,
      totalRealizedR: null,
    });

    const entries: TradeJournalEntry[] = [
      {
        id: "1",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 220,
        plannedRr: 2.0,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1.0,
        note: "Clean breakout",
        status: "hit_target",
      },
      {
        id: "2",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 520,
        stopPrice: 495,
        targetPrice: 595,
        plannedRr: 3.0,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 52000,
        riskAmount: 2500,
        riskPct: 1.0,
        note: "Earnings hold",
        status: "hit_target",
      },
      {
        id: "3",
        createdAt: "2026-12-20T08:00:00Z",
        ticker: "MSFT",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "NEUTRAL",
        entryPrice: 400,
        stopPrice: 388,
        targetPrice: 424,
        plannedRr: 2.0,
        shares: 10,
        lots: null,
        lotSize: null,
        notional: 4000,
        riskAmount: 120,
        riskPct: 0.5,
        note: "Stopped on macro print",
        status: "stopped",
      },
      {
        id: "4",
        createdAt: "2026-12-20T09:00:00Z",
        ticker: "TSLA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "MIXED",
        entryPrice: 300,
        stopPrice: 300, // invalid / undefined stop
        targetPrice: null,
        plannedRr: null,
        shares: 0,
        lots: null,
        lotSize: null,
        notional: 0,
        riskAmount: 0,
        riskPct: 0.5,
        note: "Waiting for pullback",
        status: "planned",
      },
    ];

    const stats = computeJournalDisciplineStats(entries);
    expect(stats.total).toBe(4);
    expect(stats.openCount).toBe(1);
    expect(stats.closedCount).toBe(3);
    // 2 hit_target / 3 closed = 66.7%
    expect(stats.winRatePct).toBeCloseTo(66.7, 1);
    // (2.0 + 3.0 + 2.0) / 3 = 2.33
    expect(stats.avgPlannedRr).toBeCloseTo(2.33, 2);
    // 3 of 4 have valid directional stop = 75%
    expect(stats.withDefinedStopPct).toBe(75);
    // (1.0 + 1.0 + 0.5 + 0.5) / 4 = 0.75
    expect(stats.avgRiskPct).toBe(0.75);
    // Realized R: (+2.0 + 3.0 - 1.0) = +4.0 net, 4 / 3 = +1.33R expectancy
    expect(stats.totalRealizedR).toBe(4);
    expect(stats.expectancyR).toBe(1.33);
  });

  it("builds strict RFC-4180 CSV with double-quote escaping, CRLF endings, and formula neutralization", () => {
    const entries: TradeJournalEntry[] = [
      {
        id: "csv-1",
        createdAt: "2026-12-20T10:00:00Z",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 520,
        stopPrice: 495,
        targetPrice: 570,
        plannedRr: 2.0,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 52000,
        riskAmount: 2500,
        riskPct: 1,
        note: '=CMD|" /C calc"!A0, "watch" support',
        status: "planned",
      },
      {
        id: "csv-2",
        createdAt: "2026-12-20T11:00:00Z",
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 220,
        plannedRr: 2.0,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 0.5,
        note: "+SUM(A1:A5)\n@HYPERLINK",
        status: "open",
      },
    ];

    const csv = buildTradeJournalCsv(entries);
    const lines = csv.split("\r\n");

    expect(lines[0]).toBe(
      "ID,Created At,Ticker,Currency,Direction,Stance,Status,Entry Price,Stop Price,Target Price,Planned R:R,Shares,HKEX Lots,Lot Size,Notional,Risk Amount,Risk %,Note,Lesson",
    );
    // Formula starting with '=' is prefixed with single quote and wrapped because of comma/quotes
    expect(lines[1]).toContain(
      `"'=CMD|"" /C calc""!A0, ""watch"" support"`,
    );
    // Formula starting with '+' and embedded newline is neutralized & RFC-4180 quoted
    expect(csv).toContain(`"'+SUM(A1:A5)\n@HYPERLINK"`);
  });

  it("computes open unrealized P&L for LONG & SHORT trades with nearStop/nearTarget cues and returns null unless open", () => {
    const longOpen: TradeJournalEntry = {
      id: "pnl-long",
      createdAt: "2026-12-20T10:00:00Z",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 140,
      stopPrice: 130,
      targetPrice: 160,
      plannedRr: 2,
      shares: 40,
      lots: null,
      lotSize: null,
      notional: 5600,
      riskAmount: 400,
      riskPct: 1,
      note: "Pullback entry",
      status: "open",
    };

    // LONG gain (mid-range, not near stop or target)
    expect(computeOpenUnrealizedPnl(longOpen, 148)).toEqual({
      pnlAmount: 320,
      pnlPct: 5.71,
      rMultiple: 0.8,
      nearStop: false,
      nearTarget: false,
    });

    // LONG loss within 2% of stop (130 * 1.02 = 132.6)
    expect(computeOpenUnrealizedPnl(longOpen, 132)).toEqual({
      pnlAmount: -320,
      pnlPct: -5.71,
      rMultiple: -0.8,
      nearStop: true,
      nearTarget: false,
    });

    // LONG crossed past stop
    expect(computeOpenUnrealizedPnl(longOpen, 128)).toEqual({
      pnlAmount: -480,
      pnlPct: -8.57,
      rMultiple: -1.2,
      nearStop: true,
      nearTarget: false,
    });

    // LONG within 2% of target (160 * 0.98 = 156.8) and crossed past target
    expect(computeOpenUnrealizedPnl(longOpen, 157)).toEqual({
      pnlAmount: 680,
      pnlPct: 12.14,
      rMultiple: 1.7,
      nearStop: false,
      nearTarget: true,
    });
    expect(computeOpenUnrealizedPnl(longOpen, 165)).toEqual({
      pnlAmount: 1000,
      pnlPct: 17.86,
      rMultiple: 2.5,
      nearStop: false,
      nearTarget: true,
    });

    // SHORT gain when price drops + nearTarget (180 * 1.02 = 183.6)
    const shortOpen: TradeJournalEntry = {
      ...longOpen,
      id: "pnl-short",
      ticker: "TSLA",
      direction: "SHORT",
      stance: "BEARISH",
      entryPrice: 200,
      stopPrice: 210,
      targetPrice: 180,
      shares: 25,
    };

    expect(computeOpenUnrealizedPnl(shortOpen, 182)).toEqual({
      pnlAmount: 450,
      pnlPct: 9,
      rMultiple: 1.13,
      nearStop: false,
      nearTarget: true,
    });

    // SHORT loss within 2% of stop (210 * 0.98 = 205.8) and crossed past stop
    expect(computeOpenUnrealizedPnl(shortOpen, 207)).toEqual({
      pnlAmount: -175,
      pnlPct: -3.5,
      rMultiple: -0.44,
      nearStop: true,
      nearTarget: false,
    });
    expect(computeOpenUnrealizedPnl(shortOpen, 212)).toEqual({
      pnlAmount: -300,
      pnlPct: -6,
      rMultiple: -0.75,
      nearStop: true,
      nearTarget: false,
    });

    // Zero riskAmount yields null rMultiple cleanly without division by zero
    expect(
      computeOpenUnrealizedPnl({ ...longOpen, riskAmount: 0 }, 148),
    ).toEqual({
      pnlAmount: 320,
      pnlPct: 5.71,
      rMultiple: null,
      nearStop: false,
      nearTarget: false,
    });

    // Returns null for non-open statuses or invalid live prices
    expect(
      computeOpenUnrealizedPnl({ ...longOpen, status: "planned" }, 148),
    ).toBeNull();
    expect(
      computeOpenUnrealizedPnl({ ...longOpen, status: "hit_target" }, 165),
    ).toBeNull();
    expect(
      computeOpenUnrealizedPnl({ ...longOpen, status: "stopped" }, 128),
    ).toBeNull();
    expect(
      computeOpenUnrealizedPnl({ ...longOpen, status: "skipped" }, 148),
    ).toBeNull();
    expect(computeOpenUnrealizedPnl(longOpen, null)).toBeNull();
    expect(computeOpenUnrealizedPnl(longOpen, undefined)).toBeNull();
    expect(computeOpenUnrealizedPnl(longOpen, 0)).toBeNull();
    expect(computeOpenUnrealizedPnl(longOpen, -10)).toBeNull();
    expect(
      computeOpenUnrealizedPnl({ ...longOpen, shares: 0 }, 148),
    ).toBeNull();
  });

  it("persists post-trade lessons via updateTradeJournalLesson (trimming, 240-char cap, change event) and exports Lesson column formula-safely", () => {
    const onChange = vi.fn();
    window.addEventListener(TRADE_JOURNAL_CHANGE_EVENT, onChange);

    try {
      // Simulate backwards-compatible legacy entry stored without `lesson`
      window.localStorage.setItem(
        TRADE_JOURNAL_STORAGE_KEY,
        JSON.stringify([
          {
            id: "legacy-1",
            createdAt: "2026-12-20T09:00:00Z",
            ticker: "NVDA",
            currencyPrefix: "$",
            direction: "LONG",
            stance: "BULLISH",
            entryPrice: 140,
            stopPrice: 130,
            targetPrice: 160,
            plannedRr: 2,
            shares: 40,
            lots: null,
            lotSize: null,
            notional: 5600,
            riskAmount: 400,
            riskPct: 1,
            note: "Legacy stored plan",
            status: "hit_target",
          },
        ]),
      );

      const loaded = readTradeJournal();
      expect(loaded).toHaveLength(1);
      expect(loaded[0]?.lesson).toBeNull();

      // Persist trimmed lesson and verify event + returned array
      const updated = updateTradeJournalLesson(
        "legacy-1",
        '  =HYPERLINK("http://evil"), waited for 20d SMA pullback  ',
      );
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(updated[0]?.lesson).toBe(
        '=HYPERLINK("http://evil"), waited for 20d SMA pullback',
      );
      expect(readTradeJournal()[0]?.lesson).toBe(
        '=HYPERLINK("http://evil"), waited for 20d SMA pullback',
      );

      // Verify RFC-4180 formula-safe CSV export of the final Lesson column
      const csv = buildTradeJournalCsv(readTradeJournal());
      const [header, row] = csv.split("\r\n");
      expect(header.endsWith(",Note,Lesson")).toBe(true);
      expect(row.endsWith(`,"'=HYPERLINK(""http://evil""), waited for 20d SMA pullback"`)).toBe(
        true,
      );

      // 240-char cap
      const oversized = `  ${"x".repeat(260)}  `;
      const capped = updateTradeJournalLesson("legacy-1", oversized);
      expect(capped[0]?.lesson).toHaveLength(240);
      expect(onChange).toHaveBeenCalledTimes(2);

      // Clearing lesson with whitespace sets it back to null
      const cleared = updateTradeJournalLesson("legacy-1", "   ");
      expect(cleared[0]?.lesson).toBeNull();
      expect(onChange).toHaveBeenCalledTimes(3);
    } finally {
      window.removeEventListener(TRADE_JOURNAL_CHANGE_EVENT, onChange);
    }
  });

  it("computes aggregated open unrealized P&L strictly separated by USD vs HKD and ignores non-open trades", () => {
    const entries: TradeJournalEntry[] = [
      {
        id: "agg-nvda",
        createdAt: "2026-12-20T10:00:00Z",
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 140,
        stopPrice: 130,
        targetPrice: 160,
        plannedRr: 2,
        shares: 40,
        lots: null,
        lotSize: null,
        notional: 5600,
        riskAmount: 400,
        riskPct: 1,
        note: "Open USD long",
        status: "open",
      },
      {
        id: "agg-hk",
        createdAt: "2026-12-20T10:05:00Z",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 500,
        stopPrice: 495,
        targetPrice: 525,
        plannedRr: 5,
        shares: 200,
        lots: 2,
        lotSize: 100,
        notional: 100000,
        riskAmount: 1000,
        riskPct: 0.5,
        note: "Open HKEX 2-lot",
        status: "open",
      },
      {
        id: "agg-planned",
        createdAt: "2026-12-20T10:10:00Z",
        ticker: "AAPL",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 220,
        plannedRr: 2,
        shares: 50,
        lots: null,
        lotSize: null,
        notional: 10000,
        riskAmount: 500,
        riskPct: 1,
        note: "Planned — must be ignored",
        status: "planned",
      },
      {
        id: "agg-closed",
        createdAt: "2026-12-20T10:15:00Z",
        ticker: "MSFT",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 400,
        stopPrice: 380,
        targetPrice: 440,
        plannedRr: 2,
        shares: 10,
        lots: null,
        lotSize: null,
        notional: 4000,
        riskAmount: 200,
        riskPct: 1,
        note: "Closed — must be ignored",
        status: "hit_target",
      },
      {
        id: "agg-missing-quote",
        createdAt: "2026-12-20T10:20:00Z",
        ticker: "9988.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 100,
        stopPrice: 92,
        targetPrice: 116,
        plannedRr: 2,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 10000,
        riskAmount: 800,
        riskPct: 1,
        note: "Open without quote",
        status: "open",
      },
    ];

    // NVDA: (148 - 140) * 40 = +$320.00; 0700.HK: (497 - 500) * 200 = -HK$600.00
    expect(
      computeAggregatedOpenPnl(entries, {
        NVDA: 148,
        "0700.HK": 497,
        AAPL: 250,
        MSFT: 500,
      }),
    ).toEqual({
      usdPnl: 320,
      hkdPnl: -600,
      openWithQuoteCount: 2,
    });

    // Adding a second open USD SHORT trade sums ONLY into usdPnl (never into hkdPnl)
    const withShortUsd: TradeJournalEntry[] = [
      ...entries,
      {
        id: "agg-short-tsla",
        createdAt: "2026-12-20T10:25:00Z",
        ticker: "TSLA",
        currencyPrefix: "$",
        direction: "SHORT",
        stance: "BEARISH",
        entryPrice: 200,
        stopPrice: 210,
        targetPrice: 180,
        plannedRr: 2,
        shares: 20,
        lots: null,
        lotSize: null,
        notional: 4000,
        riskAmount: 200,
        riskPct: 1,
        note: "Open SHORT",
        status: "open",
      },
    ];
    // TSLA SHORT: (200 - 190) * 20 = +$200 -> USD total = +$520, HKD stays -HK$600
    expect(
      computeAggregatedOpenPnl(withShortUsd, {
        NVDA: 148,
        TSLA: 190,
        "0700.HK": 497,
      }),
    ).toEqual({
      usdPnl: 520,
      hkdPnl: -600,
      openWithQuoteCount: 3,
    });

    // Empty / non-open / missing quotes -> nulls & 0 count
    expect(computeAggregatedOpenPnl([], { NVDA: 148 })).toEqual({
      usdPnl: null,
      hkdPnl: null,
      openWithQuoteCount: 0,
    });
    expect(computeAggregatedOpenPnl(entries, { AAPL: 250 })).toEqual({
      usdPnl: null,
      hkdPnl: null,
      openWithQuoteCount: 0,
    });
  });

  it("computes computeEntryRealizedR across all statuses and plannedRr edge cases", () => {
    const base: TradeJournalEntry = {
      id: "r-base",
      createdAt: "2026-12-20T10:00:00Z",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 225,
      plannedRr: 2.5,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 250,
      riskPct: 1,
      note: "Breakout",
      status: "hit_target",
    };

    expect(computeEntryRealizedR({ ...base, status: "hit_target", plannedRr: 2.5 })).toBe(2.5);
    expect(computeEntryRealizedR({ ...base, status: "hit_target", plannedRr: 2.345 })).toBe(2.35);
    expect(computeEntryRealizedR({ ...base, status: "hit_target", plannedRr: null })).toBe(1);
    expect(computeEntryRealizedR({ ...base, status: "hit_target", plannedRr: 0 })).toBe(1);
    expect(computeEntryRealizedR({ ...base, status: "hit_target", plannedRr: -2 })).toBe(1);
    expect(computeEntryRealizedR({ ...base, status: "hit_target", plannedRr: Number.NaN })).toBe(1);

    expect(computeEntryRealizedR({ ...base, status: "stopped", plannedRr: 2.5 })).toBe(-1);
    expect(computeEntryRealizedR({ ...base, status: "stopped", plannedRr: null })).toBe(-1);

    expect(computeEntryRealizedR({ ...base, status: "open" })).toBeNull();
    expect(computeEntryRealizedR({ ...base, status: "planned" })).toBeNull();
    expect(computeEntryRealizedR({ ...base, status: "skipped" })).toBeNull();
  });

  it("computes realized expectancyR and totalRealizedR in computeJournalDisciplineStats across positive, breakeven, negative, and unclosed sets", () => {
    const makeEntry = (
      id: string,
      status: TradeJournalEntry["status"],
      plannedRr: number | null,
    ): TradeJournalEntry => ({
      id,
      createdAt: "2026-12-20T10:00:00Z",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: plannedRr != null ? 200 + 10 * plannedRr : null,
      plannedRr,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 250,
      riskPct: 1,
      note: "Setup",
      status,
    });

    // 2 wins at +2.5R + 1 stop at -1.0R (+ 1 open ignored) -> expectancyR: 1.33, totalRealizedR: 4
    const positive = computeJournalDisciplineStats([
      makeEntry("w1", "hit_target", 2.5),
      makeEntry("w2", "hit_target", 2.5),
      makeEntry("s1", "stopped", 2.5),
      makeEntry("o1", "open", 3.0),
    ]);
    expect(positive.closedCount).toBe(3);
    expect(positive.expectancyR).toBe(1.33);
    expect(positive.totalRealizedR).toBe(4);

    // Breakeven: 1 win at +1.0R + 1 stop at -1.0R -> 0R expectancy & 0R net
    const breakeven = computeJournalDisciplineStats([
      makeEntry("w-even", "hit_target", 1),
      makeEntry("s-even", "stopped", 2),
    ]);
    expect(breakeven.expectancyR).toBe(0);
    expect(breakeven.totalRealizedR).toBe(0);

    // Negative: 1 win without plannedRr (+1.0R fallback) + 2 stops (-2.0R) -> -0.33R expectancy, -1R net
    const negative = computeJournalDisciplineStats([
      makeEntry("w-fallback", "hit_target", null),
      makeEntry("s-neg-1", "stopped", 2),
      makeEntry("s-neg-2", "stopped", 2),
    ]);
    expect(negative.expectancyR).toBe(-0.33);
    expect(negative.totalRealizedR).toBe(-1);

    // Zero closed trades -> both expectancyR & totalRealizedR are null
    const unclosed = computeJournalDisciplineStats([
      makeEntry("p1", "planned", 2.5),
      makeEntry("o2", "open", 2.0),
      makeEntry("sk1", "skipped", 3.0),
    ]);
    expect(unclosed.closedCount).toBe(0);
    expect(unclosed.expectancyR).toBeNull();
    expect(unclosed.totalRealizedR).toBeNull();
  });
});

// ── 2. TradeDisciplinePlanner Earnings Guard & Log to Journal ────────────────

describe("TradeDisciplinePlanner (Catalyst Pill, Earnings Gap Guard & Log to Journal)", () => {
  it("renders planner-catalyst-pill with live earnings date & consensus EPS and omits gap guard when >14d away", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-02-24",
          days_to_earnings: 66,
          eps_estimate_avg: 2.87,
          event_risk_level: "clear",
        }),
      ],
    });

    renderPlanner({ ticker: "NVDA" });

    const pill = await screen.findByTestId("planner-catalyst-pill");
    expect(pill).toHaveTextContent("Next Earnings: Feb 24 (66d) · Est. EPS $2.87");
    expect(
      screen.queryByTestId("planner-earnings-guard"),
    ).not.toBeInTheDocument();
  });

  it("renders upcoming dividend pill when earnings_date is null", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "0005.HK",
          earnings_date: null,
          days_to_earnings: null,
          eps_estimate_avg: null,
          dividend_date: "2026-12-23",
          days_to_dividend: 3,
          event_risk_level: "dividend_soon",
        }),
      ],
    });

    renderPlanner({
      ticker: "0005.HK",
      currencyPrefix: "HK$",
      spot: 75,
      sma20: 73,
      sma50: 70,
      support: 70,
      resistance: 85,
    });

    const pill = await screen.findByTestId("planner-catalyst-pill");
    expect(pill).toHaveTextContent("Dividend: Dec 23 (3d)");
    expect(
      screen.queryByTestId("planner-earnings-guard"),
    ).not.toBeInTheDocument();
  });

  it("shows Earnings Gap Guard when days_to_earnings <= 14 and 1-click Halve Risk recalculates US shares & HKEX lots down to 0.25% floor", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-26",
          days_to_earnings: 6,
          eps_estimate_avg: 2.87,
          event_risk_level: "imminent",
        }),
      ],
    });

    renderPlanner({ ticker: "NVDA" });

    const guard = await screen.findByTestId("planner-earnings-guard");
    expect(guard).toHaveTextContent(
      "Earnings in 6d (Dec 26) — overnight gap risk elevated. Consider halving risk or waiting for print.",
    );

    // Default 1% risk = $250 / $10 = 25 shares
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "25 shares (20.0%)",
    );

    const halveBtn = screen.getByTestId("planner-halve-risk-btn");
    expect(halveBtn).toHaveTextContent("Halve Risk (0.5%)");

    // 1st click: 1% -> 0.5% ($125 / $10 = 12 shares)
    fireEvent.click(halveBtn);
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "12 shares (9.6%)",
    );
    expect(halveBtn).toHaveTextContent("Halve Risk (0.25%)");

    // 2nd click: 0.5% -> 0.25% floor ($62.50 / $10 = 6 shares)
    fireEvent.click(halveBtn);
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "6 shares (4.8%)",
    );
    expect(halveBtn).toBeDisabled();
    expect(halveBtn).toHaveTextContent("Risk Floor (0.25%)");

    const storedSizer = JSON.parse(
      window.localStorage.getItem("marketpulse-trade-sizer") ?? "{}",
    ) as { riskPct?: number };
    expect(storedSizer.riskPct).toBe(0.25);

    // HKEX lots verification: 0700.HK on HK$500k @ 1% = 2 lots -> Halve Risk (0.5%) = 1 lot
    cleanup();
    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 25_000, accountHkd: 500_000, riskPct: 1 }),
    );
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2026-12-28",
          days_to_earnings: 8,
          eps_estimate_avg: 6.45,
          event_risk_level: "approaching",
        }),
      ],
    });

    renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
    });

    await screen.findByTestId("planner-earnings-guard");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "200 sh (2 lots) · 20.8%",
    );

    fireEvent.click(screen.getByTestId("planner-halve-risk-btn"));
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "100 sh (1 lot) · 10.4%",
    );
  });

  it("logs an authentic HKEX board-lot setup (0700.HK) to localStorage, flips to Logged to Journal for 2.5s, and links to /profile#trade-journal", () => {
    vi.useFakeTimers();

    renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 58,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
    });

    const logBtn = screen.getByTestId("planner-log-journal-btn");
    expect(logBtn).toHaveTextContent("Log to Journal");

    fireEvent.click(logBtn);

    // Flips immediately to emerald confirmation + surfaces link to /profile#trade-journal
    expect(logBtn).toHaveTextContent("✓ Logged to Journal");
    const journalLink = screen.getByTestId("planner-journal-link");
    expect(journalLink).toHaveAttribute("href", "/profile#trade-journal");

    // Verify authentic HKEX lot persistence in localStorage["marketpulse-trade-journal-v1"]
    const raw = window.localStorage.getItem(TRADE_JOURNAL_STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw ?? "[]") as TradeJournalEntry[];
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 520,
      stopPrice: 495,
      targetPrice: 570,
      plannedRr: 2,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 52000,
      riskAmount: 2500,
      riskPct: 1,
      status: "planned",
    });

    // Holds confirmation for ~2.5s then reverts cleanly
    act(() => {
      vi.advanceTimersByTime(2400);
    });
    expect(logBtn).toHaveTextContent("✓ Logged to Journal");

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(logBtn).toHaveTextContent("Log to Journal");
  });
});

// ── 3. TradeJournalPanel Interactive Ledger ──────────────────────────────────

describe("TradeJournalPanel (KPIs, live win rate, filters, CSV export & removal)", () => {
  it("renders KPI discipline stats, transitions planned -> hit_target updating Win Rate live to 100%, filters, exports CSV, and removes/clears cleanly", () => {
    const first = addTradeJournalEntry({
      id: "entry-nvda",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 220,
      plannedRr: 2.0,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 250,
      riskPct: 1.0,
      note: "Spot entry · Support $190.00",
      status: "planned",
    });

    const second = addTradeJournalEntry({
      id: "entry-hk",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 520,
      stopPrice: 495,
      targetPrice: 595,
      plannedRr: 3.0,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 52000,
      riskAmount: 2500,
      riskPct: 1.0,
      note: "HKEX 1-lot Tencent setup",
      status: "skipped",
    });

    render(<TradeJournalPanel />);

    // Initial KPIs & mobile-safe non-truncating subtitles
    const totalTile = screen.getByTestId("journal-kpi-total");
    const stopTile = screen.getByTestId("journal-kpi-stop-pct");
    const avgRrTile = screen.getByTestId("journal-kpi-avg-rr");
    const winRateTile = screen.getByTestId("journal-kpi-win-rate");

    expect(totalTile).toHaveTextContent("2");
    expect(stopTile).toHaveTextContent("100%");
    expect(avgRrTile).toHaveTextContent("2.5:1");
    expect(winRateTile).toHaveTextContent("—");

    const avgRrSubtitle = within(avgRrTile).getByText("Target asymmetry");
    expect(avgRrSubtitle).toHaveAttribute(
      "title",
      "Base target reward-to-risk asymmetry",
    );
    expect(avgRrSubtitle.className).not.toContain("truncate");
    expect(avgRrSubtitle.className).toContain("leading-snug");

    const totalSubtitle = within(totalTile).getByText("1 active · 0 closed");
    expect(totalSubtitle.className).not.toContain("truncate");
    expect(totalSubtitle.className).toContain("leading-snug");

    const stopSubtitle = within(stopTile).getByText("Avg 1.0% risk/trade");
    expect(stopSubtitle.className).not.toContain("truncate");
    expect(stopSubtitle.className).toContain("leading-snug");

    const winRateSubtitle = within(winRateTile).getByText("Mark closed trades");
    expect(winRateSubtitle.className).not.toContain("truncate");
    expect(winRateSubtitle.className).toContain("leading-snug");

    // Ticker links route directly to #trade-discipline-planner
    const desktopTable = screen.getByTestId("journal-desktop-table");
    const hkLink = within(desktopTable).getByRole("link", { name: /0700\.HK/i });
    expect(hkLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK#trade-discipline-planner",
    );
    expect(screen.getByTestId(`journal-row-${second.id}`)).toHaveTextContent(
      "100 sh (1 lot)",
    );

    // Transition NVDA from planned -> hit_target -> Closed Win Rate jumps live to 100%
    const nvdaStatusSelect = screen.getByTestId(
      `journal-status-select-${first.id}`,
    );
    fireEvent.change(nvdaStatusSelect, { target: { value: "hit_target" } });
    expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent("100%");
    expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent(
      "1/1 hit target",
    );

    // Filter pills: Closed shows only NVDA, Skipped shows only 0700.HK
    fireEvent.click(screen.getByTestId("journal-filter-closed"));
    expect(screen.getByTestId(`journal-row-${first.id}`)).toBeInTheDocument();
    expect(
      screen.queryByTestId(`journal-row-${second.id}`),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("journal-filter-skipped"));
    expect(screen.getByTestId(`journal-row-${second.id}`)).toBeInTheDocument();
    expect(
      screen.queryByTestId(`journal-row-${first.id}`),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("journal-filter-all"));
    expect(screen.getByTestId(`journal-row-${first.id}`)).toBeInTheDocument();
    expect(screen.getByTestId(`journal-row-${second.id}`)).toBeInTheDocument();

    // Export CSV triggers Blob URL download
    const createObjectURL = vi.fn(() => "blob:mock-journal-csv");
    const revokeObjectURL = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      fireEvent.click(screen.getByTestId("journal-export-csv-btn"));
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
    } finally {
      clickSpy.mockRestore();
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }

    // Remove single entry
    fireEvent.click(screen.getByTestId(`journal-remove-btn-${second.id}`));
    expect(
      screen.queryByTestId(`journal-row-${second.id}`),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("journal-kpi-total")).toHaveTextContent("1");

    // Clear all returns to empty state
    fireEvent.click(screen.getByTestId("journal-clear-btn"));
    expect(screen.getByTestId("journal-empty-state")).toBeInTheDocument();
    expect(screen.getByTestId("journal-export-csv-btn")).toBeDisabled();
    expect(screen.getByTestId("journal-clear-btn")).toBeDisabled();
  });

  it("lazily hydrates live unrealized P&L (with Near stop cue) ONLY when entries are Open and persists inline 1-line post-trade lessons", async () => {
    addTradeJournalEntry({
      id: "live-nvda",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 140,
      stopPrice: 130,
      targetPrice: 160,
      plannedRr: 2,
      shares: 40,
      lots: null,
      lotSize: null,
      notional: 5600,
      riskAmount: 400,
      riskPct: 1,
      note: "20d SMA reclaim",
      status: "planned",
    });

    addTradeJournalEntry({
      id: "live-hk",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 500,
      stopPrice: 495,
      targetPrice: 525,
      plannedRr: 5,
      shares: 200,
      lots: 2,
      lotSize: 100,
      notional: 100000,
      riskAmount: 1000,
      riskPct: 0.5,
      note: "HKEX 2-lot pullback",
      status: "planned",
    });

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
      if (market === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1766200000,
          count: 1,
          rows: [
            {
              ticker: "0700.HK",
              sectors: ["hk_tech"],
              price: 497,
              change_1d_pct: -0.8,
              change_1w_pct: -1.4,
              volume: 12000000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "US Equities", currency: "USD" },
        scanned_at: 1766200000,
        count: 1,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["ai_semiconductors"],
            price: 148,
            change_1d_pct: 2.1,
            change_1w_pct: 5.4,
            volume: 45000000,
            error: null,
          },
        ],
      };
    });

    render(<TradeJournalPanel />);

    // Zero quote fetches while no entries are Open
    expect(api.fetchMarketQuotes).not.toHaveBeenCalled();
    expect(screen.queryByTestId("journal-live-pnl-NVDA")).not.toBeInTheDocument();

    // Flip NVDA from planned -> open -> hydrates US quote and displays +$320.00 (+5.7%)
    fireEvent.change(screen.getByTestId("journal-status-select-live-nvda"), {
      target: { value: "open" },
    });

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    });
    const nvdaPnlPill = await screen.findByTestId("journal-live-pnl-NVDA");
    expect(nvdaPnlPill).toHaveTextContent("Live +$320.00 (+5.7%)");
    expect(
      screen.getByTestId("journal-mobile-live-pnl-NVDA"),
    ).toHaveTextContent("Live +$320.00 (+5.7%)");

    // Flip 0700.HK from planned -> open -> hydrates HK quote, renders negative HK$ P&L + Near stop cue
    fireEvent.change(screen.getByTestId("journal-status-select-live-hk"), {
      target: { value: "open" },
    });

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("hk");
    });
    const hkPnlPill = await screen.findByTestId("journal-live-pnl-0700.HK");
    expect(hkPnlPill).toHaveTextContent("Live -HK$600.00 (-0.6%)");
    expect(hkPnlPill).toHaveTextContent("Near stop");
    expect(
      screen.getByTestId("journal-mobile-live-pnl-0700.HK"),
    ).toHaveTextContent("Live -HK$600.00 (-0.6%)");

    // Inline 1-line post-trade lesson saves on blur and persists to localStorage + CSV export
    const nvdaLessonInput = screen.getByTestId("journal-lesson-input-live-nvda");
    fireEvent.change(nvdaLessonInput, {
      target: { value: "Waited for 20d SMA pullback before adding size" },
    });
    fireEvent.blur(nvdaLessonInput);

    expect(
      readTradeJournal().find((e) => e.id === "live-nvda")?.lesson,
    ).toBe("Waited for 20d SMA pullback before adding size");
    expect(nvdaLessonInput).toHaveValue(
      "Waited for 20d SMA pullback before adding size",
    );
    expect(
      screen.getByTestId("journal-mobile-lesson-input-live-nvda"),
    ).toHaveValue("Waited for 20d SMA pullback before adding size");

    // Inline lesson also saves on Enter
    const hkLessonInput = screen.getByTestId("journal-lesson-input-live-hk");
    fireEvent.change(hkLessonInput, {
      target: { value: "Respect HK$495 hard stop into HKEX lunch" },
    });
    fireEvent.keyDown(hkLessonInput, { key: "Enter" });

    expect(
      readTradeJournal().find((e) => e.id === "live-hk")?.lesson,
    ).toBe("Respect HK$495 hard stop into HKEX lunch");
    expect(buildTradeJournalCsv(readTradeJournal())).toContain(
      "Waited for 20d SMA pullback before adding size",
    );
  });

  it("renders clean separator before Near stop, quote-freshness tooltip, and currency-separated journal-open-pnl-summary", async () => {
    addTradeJournalEntry({
      id: "qa-nvda",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 140,
      stopPrice: 130,
      targetPrice: 160,
      plannedRr: 2,
      shares: 40,
      lots: null,
      lotSize: null,
      notional: 5600,
      riskAmount: 400,
      riskPct: 1,
      note: "Open USD trade",
      status: "open",
    });

    addTradeJournalEntry({
      id: "qa-hk-flat",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 341,
      stopPrice: 336,
      targetPrice: 365,
      plannedRr: 4.8,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 34100,
      riskAmount: 500,
      riskPct: 0.5,
      note: "After-hours flat quote near stop",
      status: "open",
    });

    addTradeJournalEntry({
      id: "qa-hk-loss",
      ticker: "9988.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 100,
      stopPrice: 94,
      targetPrice: 112,
      plannedRr: 2,
      shares: 200,
      lots: 2,
      lotSize: 100,
      notional: 20000,
      riskAmount: 1200,
      riskPct: 0.5,
      note: "Open HKEX pullback",
      status: "open",
    });

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
      if (market === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1766200000,
          count: 2,
          rows: [
            {
              ticker: "0700.HK",
              sectors: ["hk_tech"],
              price: 341, // 0.0% P&L and within 2% of 336 stop -> Near stop
              change_1d_pct: 0,
              change_1w_pct: 0,
              volume: 10000000,
              error: null,
            },
            {
              ticker: "9988.HK",
              sectors: ["hk_tech"],
              price: 97, // -HK$600.00
              change_1d_pct: -1.5,
              change_1w_pct: -2.0,
              volume: 14000000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "US Equities", currency: "USD" },
        scanned_at: 1766200000,
        count: 1,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["ai_semiconductors"],
            price: 148, // +$320.00
            change_1d_pct: 2.1,
            change_1w_pct: 5.4,
            volume: 45000000,
            error: null,
          },
        ],
      };
    });

    render(<TradeJournalPanel />);

    // Clean separator & spacing before R-Multiple and Near stop (no concatenated "0.0%)Near stop")
    const flatHkBadge = await screen.findByTestId("journal-live-pnl-0700.HK");
    expect(flatHkBadge.textContent).toBe("Live HK$0.00 (0.0%) · 0.0R · Near stop");
    expect(flatHkBadge.textContent).not.toContain("0.0%)Near stop");
    expect(flatHkBadge).toHaveAttribute(
      "title",
      "Live quote HK$341.00 · after-hours quotes may match entry spot",
    );

    const mobileFlatHkBadge = screen.getByTestId(
      "journal-mobile-live-pnl-0700.HK",
    );
    expect(mobileFlatHkBadge.textContent).toBe(
      "Live HK$0.00 (0.0%) · 0.0R · Near stop",
    );
    expect(mobileFlatHkBadge).toHaveAttribute(
      "title",
      "Live quote HK$341.00 · after-hours quotes may match entry spot",
    );

    // Aggregated open unrealized P&L KPI summary keeps USD (+$320.00) & HKD (-HK$600.00) separate
    const summary = await screen.findByTestId("journal-open-pnl-summary");
    expect(summary).toHaveTextContent("Open P&L: +$320.00 · -HK$600.00");
    expect(summary).toHaveTextContent("3 open trades");
    expect(screen.getByTestId("journal-open-pnl-usd")).toHaveTextContent(
      "+$320.00",
    );
    expect(screen.getByTestId("journal-open-pnl-hkd")).toHaveTextContent(
      "-HK$600.00",
    );
  });

  it("arms directional LONG (below) and SHORT (above) stops from Planned/Open journal rows, hides on closed rows, and resets when alerts clear", async () => {
    addTradeJournalEntry({
      id: "arm-long",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 140,
      stopPrice: 130,
      targetPrice: 160,
      plannedRr: 2,
      shares: 40,
      lots: null,
      lotSize: null,
      notional: 5600,
      riskAmount: 400,
      riskPct: 1,
      note: "Open long setup",
      status: "open",
    });

    addTradeJournalEntry({
      id: "arm-short",
      ticker: "TSLA",
      currencyPrefix: "$",
      direction: "SHORT",
      stance: "BEARISH",
      entryPrice: 200,
      stopPrice: 210,
      targetPrice: 180,
      plannedRr: 2,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 250,
      riskPct: 1,
      note: "Planned bearish breakdown",
      status: "planned",
    });

    addTradeJournalEntry({
      id: "arm-closed",
      ticker: "AAPL",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 220,
      stopPrice: 210,
      targetPrice: 240,
      plannedRr: 2,
      shares: 15,
      lots: null,
      lotSize: null,
      notional: 3300,
      riskAmount: 150,
      riskPct: 0.6,
      note: "Already hit target",
      status: "hit_target",
    });

    addTradeJournalEntry({
      id: "arm-skipped",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "NEUTRAL",
      entryPrice: 520,
      stopPrice: 495,
      targetPrice: 570,
      plannedRr: 2,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 52000,
      riskAmount: 2500,
      riskPct: 1,
      note: "Skipped",
      status: "skipped",
    });

    render(<TradeJournalPanel />);
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    });

    // Closed & skipped rows omit Arm Stop cleanly (desktop & mobile)
    expect(
      screen.queryByTestId("journal-arm-stop-btn-arm-closed"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("journal-mobile-arm-stop-btn-arm-closed"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("journal-arm-stop-btn-arm-skipped"),
    ).not.toBeInTheDocument();

    // Open LONG & Planned SHORT rows render Arm Stop buttons on desktop & mobile
    const longBtn = screen.getByTestId("journal-arm-stop-btn-arm-long");
    const longMobileBtn = screen.getByTestId(
      "journal-mobile-arm-stop-btn-arm-long",
    );
    const shortBtn = screen.getByTestId("journal-arm-stop-btn-arm-short");
    const shortMobileBtn = screen.getByTestId(
      "journal-mobile-arm-stop-btn-arm-short",
    );

    expect(longBtn).toHaveTextContent("Arm Stop");
    expect(longBtn).toHaveAttribute("data-armed", "false");
    expect(longMobileBtn).toHaveTextContent("Arm Stop");
    expect(shortBtn).toHaveTextContent("Arm Stop");
    expect(shortBtn).toHaveAttribute("data-armed", "false");
    expect(shortMobileBtn).toHaveTextContent("Arm Stop");

    // 1. Click Arm Stop on LONG (NVDA) -> arms direction: "below" with armedSpot: 140
    fireEvent.click(longBtn);

    expect(longBtn).toHaveTextContent("Stop Armed");
    expect(longBtn).toHaveAttribute("data-armed", "true");
    expect(longMobileBtn).toHaveTextContent("Stop Armed");
    expect(longMobileBtn).toHaveAttribute("data-armed", "true");

    // 2. Click Arm Stop on SHORT (TSLA) -> arms direction: "above" with armedSpot: 200
    fireEvent.click(shortBtn);

    expect(shortBtn).toHaveTextContent("Stop Armed");
    expect(shortBtn).toHaveAttribute("data-armed", "true");
    expect(shortMobileBtn).toHaveTextContent("Stop Armed");
    expect(shortMobileBtn).toHaveAttribute("data-armed", "true");

    const storedAlerts = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(storedAlerts).toHaveLength(2);
    expect(storedAlerts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "NVDA:stop",
          ticker: "NVDA",
          kind: "stop",
          direction: "below",
          price: 130,
          armedSpot: 140,
          currencyPrefix: "$",
        }),
        expect.objectContaining({
          id: "TSLA:stop",
          ticker: "TSLA",
          kind: "stop",
          direction: "above",
          price: 210,
          armedSpot: 200,
          currencyPrefix: "$",
        }),
      ]),
    );

    // 3. Clearing alerts resets buttons cleanly back to Arm Stop
    act(() => {
      clearAllLevelAlerts();
    });

    expect(longBtn).toHaveTextContent("Arm Stop");
    expect(longBtn).toHaveAttribute("data-armed", "false");
    expect(shortBtn).toHaveTextContent("Arm Stop");
    expect(shortBtn).toHaveAttribute("data-armed", "false");
  });

  it("scopes rows, KPI stats, live Open P&L summary, and CSV export by All / USD ($) / HKD (HK$) currency filter and offers 1-click Show All Currencies reset when empty", async () => {
    addTradeJournalEntry({
      id: "cur-nvda-open",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 140,
      stopPrice: 130,
      targetPrice: 160,
      plannedRr: 2.0,
      shares: 40,
      lots: null,
      lotSize: null,
      notional: 5600,
      riskAmount: 400,
      riskPct: 1.0,
      note: "USD open breakout",
      status: "open",
    });

    addTradeJournalEntry({
      id: "cur-aapl-win",
      ticker: "AAPL",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 240,
      plannedRr: 4.0,
      shares: 20,
      lots: null,
      lotSize: null,
      notional: 4000,
      riskAmount: 200,
      riskPct: 1.0,
      note: "USD target hit",
      status: "hit_target",
    });

    addTradeJournalEntry({
      id: "cur-hk-open",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 500,
      stopPrice: 495,
      targetPrice: 525,
      plannedRr: 5.0,
      shares: 200,
      lots: 2,
      lotSize: 100,
      notional: 100000,
      riskAmount: 1000,
      riskPct: 0.5,
      note: "HKEX 2-lot open",
      status: "open",
    });

    addTradeJournalEntry({
      id: "cur-hk-stop",
      ticker: "9988.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "NEUTRAL",
      entryPrice: 100,
      stopPrice: 95,
      targetPrice: 110,
      plannedRr: 2.0,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 10000,
      riskAmount: 500,
      riskPct: 0.5,
      note: "HKEX stopped out",
      status: "stopped",
    });

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
      if (market === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1766200000,
          count: 1,
          rows: [
            {
              ticker: "0700.HK",
              sectors: ["hk_tech"],
              price: 497, // (497 - 500) * 200 = -HK$600.00
              change_1d_pct: -0.6,
              change_1w_pct: -1.1,
              volume: 12000000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "US Equities", currency: "USD" },
        scanned_at: 1766200000,
        count: 1,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["ai_semiconductors"],
            price: 148, // (148 - 140) * 40 = +$320.00
            change_1d_pct: 2.1,
            change_1w_pct: 5.4,
            volume: 45000000,
            error: null,
          },
        ],
      };
    });

    render(<TradeJournalPanel />);

    // Wait for both US & HK live quotes to populate aggregated Open P&L summary
    const summary = await screen.findByTestId("journal-open-pnl-summary");
    expect(summary).toHaveTextContent("Open P&L: +$320.00 · -HK$600.00");
    expect(summary).toHaveTextContent("2 open trades");

    const currencyGroup = screen.getByTestId("journal-currency-filter");
    const allBtn = within(currencyGroup).getByTestId("journal-currency-all");
    const usdBtn = within(currencyGroup).getByTestId("journal-currency-usd");
    const hkdBtn = within(currencyGroup).getByTestId("journal-currency-hkd");

    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveTextContent("All 4");
    expect(usdBtn).toHaveAttribute("aria-pressed", "false");
    expect(usdBtn).toHaveTextContent("USD ($) 2");
    expect(hkdBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkdBtn).toHaveTextContent("HKD (HK$) 2");

    // Combined KPIs under All
    expect(screen.getByTestId("journal-kpi-total")).toHaveTextContent("4");
    expect(screen.getByTestId("journal-kpi-avg-rr")).toHaveTextContent("3.3:1");
    expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent("50%");
    expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent(
      "1/2 hit target",
    );

    const capturedCsvTexts: string[] = [];
    const capturedDownloads: string[] = [];
    const OriginalBlob = globalThis.Blob;
    const blobSpy = vi.spyOn(globalThis, "Blob").mockImplementation(
      class MockBlob extends OriginalBlob {
        constructor(parts?: BlobPart[], options?: BlobPropertyBag) {
          super(parts, options);
          if (Array.isArray(parts)) {
            capturedCsvTexts.push(parts.map((part) => String(part)).join(""));
          }
        }
      },
    );

    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:mock-scoped-csv");
    URL.revokeObjectURL = vi.fn();
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        capturedDownloads.push(this.download);
      });

    try {
      // 1. Switch to USD ($): filters rows, KPIs, Open P&L summary, and CSV export strictly to USD
      fireEvent.click(usdBtn);
      expect(usdBtn).toHaveAttribute("aria-pressed", "true");
      expect(allBtn).toHaveAttribute("aria-pressed", "false");

      expect(screen.getByTestId("journal-row-cur-nvda-open")).toBeInTheDocument();
      expect(screen.getByTestId("journal-row-cur-aapl-win")).toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-cur-hk-open"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-cur-hk-stop"),
      ).not.toBeInTheDocument();

      expect(screen.getByTestId("journal-kpi-total")).toHaveTextContent("2");
      expect(screen.getByTestId("journal-kpi-avg-rr")).toHaveTextContent("3.0:1");
      expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent("100%");
      expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent(
        "1/1 hit target",
      );
      expect(screen.getByTestId("journal-open-pnl-usd")).toHaveTextContent(
        "+$320.00",
      );
      expect(
        screen.queryByTestId("journal-open-pnl-hkd"),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("journal-open-pnl-summary")).toHaveTextContent(
        "1 open trade",
      );

      fireEvent.click(screen.getByTestId("journal-export-csv-btn"));
      expect(capturedCsvTexts).toHaveLength(1);
      expect(capturedDownloads[0]).toMatch(
        /^marketpulse-trade-journal-usd-\d{4}-\d{2}-\d{2}\.csv$/,
      );
      expect(capturedCsvTexts[0]).toContain("NVDA");
      expect(capturedCsvTexts[0]).toContain("AAPL");
      expect(capturedCsvTexts[0]).not.toContain("0700.HK");
      expect(capturedCsvTexts[0]).not.toContain("9988.HK");

      // 2. Switch to HKD (HK$): filters rows, KPIs, Open P&L summary, and CSV export strictly to HKD
      fireEvent.click(hkdBtn);
      expect(hkdBtn).toHaveAttribute("aria-pressed", "true");
      expect(usdBtn).toHaveAttribute("aria-pressed", "false");

      expect(screen.getByTestId("journal-row-cur-hk-open")).toBeInTheDocument();
      expect(screen.getByTestId("journal-row-cur-hk-stop")).toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-cur-nvda-open"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-cur-aapl-win"),
      ).not.toBeInTheDocument();

      expect(screen.getByTestId("journal-kpi-total")).toHaveTextContent("2");
      expect(screen.getByTestId("journal-kpi-avg-rr")).toHaveTextContent("3.5:1");
      expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent("0%");
      expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent(
        "0/1 hit target",
      );
      expect(screen.getByTestId("journal-open-pnl-hkd")).toHaveTextContent(
        "-HK$600.00",
      );
      expect(
        screen.queryByTestId("journal-open-pnl-usd"),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("journal-open-pnl-summary")).toHaveTextContent(
        "1 open trade",
      );

      fireEvent.click(screen.getByTestId("journal-export-csv-btn"));
      expect(capturedCsvTexts).toHaveLength(2);
      expect(capturedDownloads[1]).toMatch(
        /^marketpulse-trade-journal-hkd-\d{4}-\d{2}-\d{2}\.csv$/,
      );
      expect(capturedCsvTexts[1]).toContain("0700.HK");
      expect(capturedCsvTexts[1]).toContain("9988.HK");
      expect(capturedCsvTexts[1]).not.toContain("NVDA");
      expect(capturedCsvTexts[1]).not.toContain("AAPL");

      // 3. Switch back to All -> restores all 4 rows and combined Open P&L
      fireEvent.click(allBtn);
      expect(allBtn).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByTestId("journal-kpi-total")).toHaveTextContent("4");
      expect(screen.getByTestId("journal-open-pnl-usd")).toHaveTextContent(
        "+$320.00",
      );
      expect(screen.getByTestId("journal-open-pnl-hkd")).toHaveTextContent(
        "-HK$600.00",
      );

      // 4. Remove both HKD entries -> HKD slice is empty while USD entries exist -> calm empty state + Show All Currencies reset
      fireEvent.click(screen.getByTestId("journal-remove-btn-cur-hk-open"));
      fireEvent.click(screen.getByTestId("journal-remove-btn-cur-hk-stop"));
      fireEvent.click(hkdBtn);

      await waitFor(() => {
        expect(
          screen.getByTestId("journal-currency-empty"),
        ).toHaveTextContent("No HKD (HK$) trade plans logged yet");
      });
      expect(screen.getByTestId("journal-kpi-total")).toHaveTextContent("0");
      expect(
        screen.queryByTestId("journal-open-pnl-summary"),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("journal-export-csv-btn")).toBeDisabled();

      const resetBtn = within(
        screen.getByTestId("journal-currency-empty"),
      ).getByRole("button", {
        name: "Show All Currencies",
      });
      fireEvent.click(resetBtn);

      expect(allBtn).toHaveAttribute("aria-pressed", "true");
      expect(
        screen.queryByTestId("journal-currency-empty"),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("journal-kpi-total")).toHaveTextContent("2");
      expect(screen.getByTestId("journal-row-cur-nvda-open")).toBeInTheDocument();
      expect(screen.getByTestId("journal-open-pnl-usd")).toHaveTextContent(
        "+$320.00",
      );
      expect(screen.getByTestId("journal-export-csv-btn")).not.toBeDisabled();
    } finally {
      blobSpy.mockRestore();
      clickSpy.mockRestore();
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }
  });

  it("lazily renders unified HKD/USD combined Open P&L strip when both USD and HKD open trades exist, toggles HK$ <-> US$, hides on single-currency scope, and caches FX", async () => {
    addTradeJournalEntry({
      id: "fx-nvda-open",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 140,
      stopPrice: 130,
      targetPrice: 160,
      plannedRr: 2,
      shares: 40,
      lots: null,
      lotSize: null,
      notional: 5600,
      riskAmount: 400,
      riskPct: 1,
      note: "Open USD NVDA",
      status: "open",
    });

    addTradeJournalEntry({
      id: "fx-hk-open",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 500,
      stopPrice: 490,
      targetPrice: 530,
      plannedRr: 3,
      shares: 200,
      lots: 2,
      lotSize: 100,
      notional: 100000,
      riskAmount: 2000,
      riskPct: 1,
      note: "Open HKEX 0700.HK",
      status: "open",
    });

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
      if (market === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1766200000,
          count: 1,
          rows: [
            {
              ticker: "0700.HK",
              sectors: ["hk_tech"],
              price: 503.13, // (503.13 - 500) * 200 = +HK$626.00
              change_1d_pct: 0.6,
              change_1w_pct: 1.4,
              volume: 12000000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "US Equities", currency: "USD" },
        scanned_at: 1766200000,
        count: 1,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["ai_semiconductors"],
            price: 148, // (148 - 140) * 40 = +$320.00
            change_1d_pct: 2.1,
            change_1w_pct: 5.4,
            volume: 45000000,
            error: null,
          },
        ],
      };
    });

    vi.mocked(api.fetchMarketFx).mockResolvedValue({
      pair: "USDHKD",
      rate: 7.78,
      inverse_rate: 0.1285,
      as_of: "2026-12-20T09:00:00Z",
      source: "yfinance",
      cached: false,
    });

    render(<TradeJournalPanel />);

    // Combined HKD default: 320 * 7.78 + 626 = +HK$3,115.60
    const unifiedStrip = await screen.findByTestId("journal-unified-pnl");
    expect(unifiedStrip).toHaveTextContent(
      "Combined ≈ +HK$3,115.60 @ 7.78 USD/HKD",
    );
    expect(screen.getByTestId("journal-unified-pnl-value")).toHaveStyle({
      color: "var(--al-green-fg)",
    });

    const toggleBtn = screen.getByTestId("journal-unified-currency-toggle");
    expect(toggleBtn).toHaveTextContent("HK$ Equiv");
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");

    // Flip to US$ Equiv: 320 + 626 / 7.78 = +$400.46
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveTextContent("US$ Equiv");
    expect(toggleBtn).toHaveAttribute("aria-pressed", "true");
    expect(unifiedStrip).toHaveTextContent(
      "Combined ≈ +$400.46 @ 7.78 USD/HKD",
    );

    // Flip back to HK$ Equiv
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveTextContent("HK$ Equiv");
    expect(unifiedStrip).toHaveTextContent(
      "Combined ≈ +HK$3,115.60 @ 7.78 USD/HKD",
    );

    // Scoping to USD ($) or HKD (HK$) alone hides the unified strip cleanly
    fireEvent.click(screen.getByTestId("journal-currency-usd"));
    expect(screen.queryByTestId("journal-unified-pnl")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("journal-currency-hkd"));
    expect(screen.queryByTestId("journal-unified-pnl")).not.toBeInTheDocument();

    // Switching back to All restores unified strip without a duplicate FX fetch
    fireEvent.click(screen.getByTestId("journal-currency-all"));
    expect(screen.getByTestId("journal-unified-pnl")).toHaveTextContent(
      "Combined ≈ +HK$3,115.60 @ 7.78 USD/HKD",
    );
    expect(api.fetchMarketFx).toHaveBeenCalledTimes(1);
  });

  it("skips FX fetch for single-currency open journals and omits unified strip silently when fetchMarketFx rejects", async () => {
    // 1. Only USD open trade -> fetchMarketFx is never invoked
    addTradeJournalEntry({
      id: "fx-only-usd",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 140,
      stopPrice: 130,
      targetPrice: 160,
      plannedRr: 2,
      shares: 40,
      lots: null,
      lotSize: null,
      notional: 5600,
      riskAmount: 400,
      riskPct: 1,
      note: "USD only",
      status: "open",
    });

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
      if (market === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1766200000,
          count: 1,
          rows: [
            {
              ticker: "0700.HK",
              sectors: ["hk_tech"],
              price: 497, // -HK$600.00
              change_1d_pct: -0.6,
              change_1w_pct: -1.1,
              volume: 10000000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "US Equities", currency: "USD" },
        scanned_at: 1766200000,
        count: 1,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["ai_semiconductors"],
            price: 135, // -$200.00
            change_1d_pct: -2.0,
            change_1w_pct: -3.5,
            volume: 45000000,
            error: null,
          },
        ],
      };
    });

    vi.mocked(api.fetchMarketFx).mockRejectedValueOnce(new Error("FX unavailable"));

    render(<TradeJournalPanel />);

    await screen.findByTestId("journal-open-pnl-usd");
    expect(api.fetchMarketFx).not.toHaveBeenCalled();
    expect(screen.queryByTestId("journal-unified-pnl")).not.toBeInTheDocument();

    // 2. Add open HKD trade while fetchMarketFx rejects -> omits unified strip silently with zero error banner
    act(() => {
      addTradeJournalEntry({
        id: "fx-add-hk",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 500,
        stopPrice: 495,
        targetPrice: 525,
        plannedRr: 5,
        shares: 200,
        lots: 2,
        lotSize: 100,
        notional: 100000,
        riskAmount: 1000,
        riskPct: 0.5,
        note: "Open HKD",
        status: "open",
      });
    });

    await screen.findByTestId("journal-open-pnl-hkd");
    await waitFor(() => {
      expect(api.fetchMarketFx).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByTestId("journal-open-pnl-summary")).toHaveTextContent(
      "Open P&L: -$200.00 · -HK$600.00",
    );
    expect(screen.queryByTestId("journal-unified-pnl")).not.toBeInTheDocument();

    // 3. When FX resolves with negative combined P&L (-200 * 7.78 - 600 = -HK$2,156.00), renders crimson styling
    cleanup();
    clearTradeJournalFxCache();
    vi.mocked(api.fetchMarketFx).mockResolvedValueOnce({
      pair: "USDHKD",
      rate: 7.78,
      inverse_rate: 0.1285,
      as_of: "2026-12-20T09:05:00Z",
      source: "fallback",
      cached: true,
    });

    render(<TradeJournalPanel />);
    const negStrip = await screen.findByTestId("journal-unified-pnl");
    expect(negStrip).toHaveTextContent("Combined ≈ -HK$2,156.00 @ 7.78 USD/HKD");
    expect(screen.getByTestId("journal-unified-pnl-value")).toHaveStyle({
      color: "var(--al-red-fg)",
    });
  });

  it("renders live open R-Multiples (+1.4R / -0.5R), closed realized R badges (+2.5R / -1.0R), and currency-scoped realized expectancy KPI", async () => {
    // Open USD trade: entry 200, live 214, 25 sh -> +$350.00 / $250 risk = +1.4R
    addTradeJournalEntry({
      id: "r-open-usd",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 225,
      plannedRr: 2.5,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 250,
      riskPct: 1,
      note: "Open USD momentum",
      status: "open",
    });

    // Open HKD trade: entry 500, live 497.5, 200 sh -> -HK$500.00 / HK$1,000 risk = -0.5R
    addTradeJournalEntry({
      id: "r-open-hk",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 500,
      stopPrice: 495,
      targetPrice: 505,
      plannedRr: 1,
      shares: 200,
      lots: 2,
      lotSize: 100,
      notional: 100000,
      riskAmount: 1000,
      riskPct: 0.5,
      note: "Open HKEX 2-lot",
      status: "open",
    });

    // 2 USD wins at +2.5R + 1 USD stop at -1.0R -> USD expectancy = +1.33R, +4.0R net
    addTradeJournalEntry({
      id: "r-win-1",
      ticker: "AAPL",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 225,
      plannedRr: 2.5,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 250,
      riskPct: 1,
      note: "USD win 1",
      status: "hit_target",
    });

    addTradeJournalEntry({
      id: "r-win-2",
      ticker: "MSFT",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 400,
      stopPrice: 390,
      targetPrice: 425,
      plannedRr: 2.5,
      shares: 20,
      lots: null,
      lotSize: null,
      notional: 8000,
      riskAmount: 200,
      riskPct: 1,
      note: "USD win 2",
      status: "hit_target",
    });

    addTradeJournalEntry({
      id: "r-stop-usd",
      ticker: "META",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "NEUTRAL",
      entryPrice: 500,
      stopPrice: 485,
      targetPrice: 530,
      plannedRr: 2,
      shares: 10,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 150,
      riskPct: 0.6,
      note: "USD stop honored",
      status: "stopped",
    });

    // 1 HKD stop at -1.0R -> HKD expectancy = -1.0R, -1.0R net; All = (+2.5+2.5-1-1)/4 = +0.75R, +3.0R net
    addTradeJournalEntry({
      id: "r-stop-hk",
      ticker: "9988.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "NEUTRAL",
      entryPrice: 100,
      stopPrice: 95,
      targetPrice: 110,
      plannedRr: 2,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 10000,
      riskAmount: 500,
      riskPct: 0.5,
      note: "HKD stop honored",
      status: "stopped",
    });

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
      if (market === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1766200000,
          count: 1,
          rows: [
            {
              ticker: "0700.HK",
              sectors: ["hk_tech"],
              price: 497.5, // -HK$500.00 / HK$1,000 = -0.5R
              change_1d_pct: -0.5,
              change_1w_pct: -1.0,
              volume: 12000000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "US Equities", currency: "USD" },
        scanned_at: 1766200000,
        count: 1,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["ai_semiconductors"],
            price: 214, // +$350.00 / $250 = +1.4R
            change_1d_pct: 2.5,
            change_1w_pct: 7.0,
            volume: 45000000,
            error: null,
          },
        ],
      };
    });

    vi.mocked(api.fetchMarketFx).mockResolvedValueOnce({
      pair: "USDHKD",
      rate: 7.78,
      inverse_rate: 0.1285,
      as_of: "2026-12-20T09:10:00Z",
      source: "yfinance",
      cached: true,
    });

    render(<TradeJournalPanel />);

    // 1. Live Open rows display signed R-Multiple cleanly with explicit spacing (desktop & mobile)
    await screen.findByTestId("journal-unified-pnl");
    const nvdaLivePill = await screen.findByTestId("journal-live-pnl-NVDA");
    expect(nvdaLivePill.textContent).toBe("Live +$350.00 (+7.0%) · +1.4R");
    expect(nvdaLivePill.textContent).not.toContain("+$350.00+1.4R");
    expect(within(nvdaLivePill).getByText("+1.4R").className).toContain(
      "whitespace-nowrap",
    );
    expect(
      screen.getByTestId("journal-mobile-live-pnl-NVDA").textContent,
    ).toBe("Live +$350.00 (+7.0%) · +1.4R");

    const hkLivePill = await screen.findByTestId("journal-live-pnl-0700.HK");
    expect(hkLivePill).toHaveTextContent("Live -HK$500.00 (-0.5%) · -0.5R");
    expect(
      screen.getByTestId("journal-mobile-live-pnl-0700.HK"),
    ).toHaveTextContent("Live -HK$500.00 (-0.5%) · -0.5R");

    // 2. Closed rows render single-line realized R-Multiple badges (emerald win / crimson stop); open rows omit them
    const winBadge = screen.getByTestId("journal-realized-r-r-win-1");
    expect(winBadge.textContent).toBe("+2.5R");
    expect(winBadge).toHaveAttribute("aria-label", "Realized +2.5R");
    expect(winBadge).toHaveAttribute(
      "title",
      "Realized outcome: +2.5R (target reached)",
    );
    expect(winBadge.className).toContain("whitespace-nowrap");
    expect(winBadge.className).toContain("shrink-0");
    expect(winBadge).toHaveStyle({
      backgroundColor: "var(--al-green-bg)",
      color: "var(--al-green-fg)",
    });
    const mobileWinBadge = screen.getByTestId(
      "journal-mobile-realized-r-r-win-1",
    );
    expect(mobileWinBadge.textContent).toBe("+2.5R");
    expect(mobileWinBadge).toHaveAttribute("aria-label", "Realized +2.5R");
    expect(mobileWinBadge.className).toContain("whitespace-nowrap");

    const stopBadge = screen.getByTestId("journal-realized-r-r-stop-usd");
    expect(stopBadge.textContent).toBe("-1.0R");
    expect(stopBadge).toHaveAttribute("aria-label", "Realized -1.0R");
    expect(stopBadge).toHaveAttribute(
      "title",
      "Realized outcome: -1.0R (hard stop honored)",
    );
    expect(stopBadge.className).toContain("whitespace-nowrap");
    expect(stopBadge.className).toContain("shrink-0");
    expect(stopBadge).toHaveStyle({
      backgroundColor: "var(--al-red-bg)",
      color: "var(--al-red-fg)",
    });
    const mobileStopBadge = screen.getByTestId(
      "journal-mobile-realized-r-r-stop-usd",
    );
    expect(mobileStopBadge.textContent).toBe("-1.0R");
    expect(mobileStopBadge).toHaveAttribute("aria-label", "Realized -1.0R");
    expect(mobileStopBadge.className).toContain("whitespace-nowrap");

    expect(
      screen.queryByTestId("journal-realized-r-r-open-usd"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("journal-mobile-realized-r-r-open-usd"),
    ).not.toBeInTheDocument();

    // 3. Realized Expectancy KPI under All, USD ($), HKD (HK$), and live breakeven transition
    const expectancyAll = screen.getByTestId("journal-kpi-expectancy");
    expect(expectancyAll).toHaveTextContent("Exp +0.75R · +3.0R net");
    expect(expectancyAll).toHaveAttribute(
      "title",
      "Realized Expectancy: +0.75R avg per closed trade (+3.0R net)",
    );
    expect(expectancyAll.className).not.toContain("truncate");
    expect(expectancyAll.className).toContain("flex-wrap");
    expect(expectancyAll).toHaveStyle({ color: "var(--al-green-fg)" });

    // Switch to USD ($): 2 wins (+2.5R) + 1 stop (-1.0R) -> +1.33R expectancy · +4.0R net
    fireEvent.click(screen.getByTestId("journal-currency-usd"));
    const expectancyUsd = screen.getByTestId("journal-kpi-expectancy");
    expect(expectancyUsd).toHaveTextContent("Exp +1.33R · +4.0R net");
    expect(expectancyUsd).toHaveStyle({ color: "var(--al-green-fg)" });

    // Switch to HKD (HK$): 1 stop (-1.0R) -> -1.0R expectancy · -1.0R net (crimson)
    fireEvent.click(screen.getByTestId("journal-currency-hkd"));
    const expectancyHkd = screen.getByTestId("journal-kpi-expectancy");
    expect(expectancyHkd).toHaveTextContent("Exp -1.0R · -1.0R net");
    expect(expectancyHkd).toHaveStyle({ color: "var(--al-red-fg)" });

    // Flip 0700.HK (plannedRr: 1) from open -> hit_target -> HKD expectancy becomes 0.0R (muted)
    fireEvent.change(screen.getByTestId("journal-status-select-r-open-hk"), {
      target: { value: "hit_target" },
    });
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(3);
    });
    const expectancyEven = screen.getByTestId("journal-kpi-expectancy");
    expect(expectancyEven).toHaveTextContent("Exp 0.0R · 0.0R net");
    expect(expectancyEven).toHaveStyle({ color: "var(--al-on-surface-muted)" });
    const openHkRealized = screen.getByTestId("journal-realized-r-r-open-hk");
    expect(openHkRealized.textContent).toBe("+1.0R");
    expect(openHkRealized).toHaveAttribute("aria-label", "Realized +1.0R");
    expect(openHkRealized.className).toContain("whitespace-nowrap");
  });

  it("builds deterministic Markdown Trade Discipline Ledger via buildTradeJournalBriefMarkdown with escaped pipe lessons and conditional Realized Expectancy", () => {
    const entries: TradeJournalEntry[] = [
      {
        id: "md-open-nvda",
        createdAt: "2026-12-20T08:00:00Z",
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 225,
        plannedRr: 2.5,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1,
        note: "Spot entry | support $190",
        lesson: "Wait for 20d SMA | keep hard stop\nnever widen",
        status: "open",
      },
      {
        id: "md-win-aapl",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "AAPL",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 225,
        plannedRr: 2.5,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1,
        note: "Breakout hold | disciplined exit",
        lesson: null,
        status: "hit_target",
      },
      {
        id: "md-stop-hk",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "NEUTRAL",
        entryPrice: 500,
        stopPrice: 490,
        targetPrice: 520,
        plannedRr: 2,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 50000,
        riskAmount: 1000,
        riskPct: 0.5,
        note: "HKEX 1-lot setup",
        lesson: "Gap down | respected HKEX stop",
        status: "stopped",
      },
    ];

    const markdown = buildTradeJournalBriefMarkdown(entries, {
      currencyFilter: "all",
      statusFilter: "all",
      livePricesByTicker: { NVDA: 214 },
      now: new Date("2026-12-20T09:00:00Z"),
    });

    expect(markdown).toContain(
      "# MarketPulse Personal Trade Journal (All Currencies · All · 2026-12-20)",
    );
    expect(markdown).toContain("| Metric | Value |");
    expect(markdown).toContain("| Logged Plans | 3 (1 active · 2 closed) |");
    expect(markdown).toContain(
      "| Defined Stop % | 100% (Avg 0.83% risk/trade) |",
    );
    expect(markdown).toContain("| Avg Planned R:R | 2.3:1 |");
    expect(markdown).toContain("| Closed Win Rate | 50% (1/2 hit target) |");
    expect(markdown).toContain(
      "| Realized Expectancy | +0.75R avg (+1.5R net) |",
    );
    expect(markdown).toContain(
      "| Ticker | Side | Entry | Stop | Target | Size | Status | R / Outcome | Lesson |",
    );
    expect(markdown).toContain(
      "| NVDA | LONG | $200.00 | $190.00 | $225.00 | 25 shares | Open | Live +$350.00 (+7.0%) · +1.4R | Wait for 20d SMA \\| keep hard stop never widen |",
    );
    expect(markdown).toContain(
      "| AAPL | LONG | $200.00 | $190.00 | $225.00 | 25 shares | Hit Target | +2.5R | Breakout hold \\| disciplined exit |",
    );
    expect(markdown).toContain(
      "| 0700.HK | LONG | HK$500.00 | HK$490.00 | HK$520.00 | 100 sh (1 lot) | Stopped | -1.0R | Gap down \\| respected HKEX stop |",
    );
    expect(markdown).toContain(
      "> Generated by MarketPulse · Personal Trade Plan & Discipline Ledger · Not financial advice.",
    );

    // When no closed trades exist, Realized Expectancy row is cleanly omitted
    const openOnlyMarkdown = buildTradeJournalBriefMarkdown([entries[0]], {
      currencyFilter: "usd",
      statusFilter: "active",
      now: new Date("2026-12-20T09:00:00Z"),
    });
    expect(openOnlyMarkdown).toContain(
      "# MarketPulse Personal Trade Journal (USD ($) · Active (Planned/Open) · 2026-12-20)",
    );
    expect(openOnlyMarkdown).toContain("| Closed Win Rate | — |");
    expect(openOnlyMarkdown).not.toContain("| Realized Expectancy |");
  });

  it("mounts Copy Brief (currency-scoped Markdown + clipboard fallback + emerald 2s confirmation), Print / PDF, and <section> print masthead, and disables cleanly when empty", async () => {
    const originalClipboard = navigator.clipboard;
    const originalExecCommand = Object.getOwnPropertyDescriptor(
      document,
      "execCommand",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const execCommandMock = vi.fn().mockReturnValue(true);
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: execCommandMock,
    });

    try {
      // 1. Empty state disables Copy Brief & Print / PDF cleanly and renders <section> print masthead
      const emptyRender = render(<TradeJournalPanel />);
      const emptyCopyBtn = screen.getByTestId("journal-copy-brief-btn");
      const emptyPrintBtn = screen.getByTestId("journal-print-btn");
      expect(emptyCopyBtn).toBeDisabled();
      expect(emptyPrintBtn).toBeDisabled();
      expect(emptyCopyBtn.className).toContain("al-chip-btn");
      expect(emptyCopyBtn.className).toContain("print:hidden");
      expect(emptyPrintBtn.className).toContain("al-chip-btn");
      expect(emptyPrintBtn.className).toContain("print:hidden");
      expect(emptyCopyBtn.parentElement?.className).toContain("flex-wrap");
      expect(emptyCopyBtn.parentElement?.className).toContain("min-w-0");
      expect(emptyCopyBtn.parentElement?.className).toContain("max-w-full");

      const emptyMasthead = screen.getByTestId("journal-print-masthead");
      expect(emptyMasthead.tagName).toBe("SECTION");
      expect(emptyMasthead.className).toContain("al-print-block");
      expect(emptyMasthead.className).toContain("hidden");
      expect(emptyMasthead.className).toContain("print:block");
      expect(emptyMasthead).toHaveTextContent(
        "MarketPulse · Personal Trade Plan & Discipline Ledger",
      );
      expect(emptyMasthead).toHaveTextContent("All Currencies");
      expect(emptyMasthead).toHaveTextContent("0 plans");
      emptyRender.unmount();

      // 2. Populate USD + HKD entries (including open + closed + pipe-delimited lessons)
      addTradeJournalEntry({
        id: "brief-nvda-open",
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 225,
        plannedRr: 2.5,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1,
        note: "Open USD breakout",
        lesson: "Waited for 20d SMA | honored hard stop",
        status: "open",
      });

      addTradeJournalEntry({
        id: "brief-aapl-win",
        ticker: "AAPL",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 225,
        plannedRr: 2.5,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1,
        note: "USD target hit",
        lesson: "Scaled out cleanly | zero chasing",
        status: "hit_target",
      });

      addTradeJournalEntry({
        id: "brief-hk-stop",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "NEUTRAL",
        entryPrice: 500,
        stopPrice: 490,
        targetPrice: 520,
        plannedRr: 2,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 50000,
        riskAmount: 1000,
        riskPct: 0.5,
        note: "HKEX 1-lot pullback",
        lesson: "Lunch gap risk | cut at HK$490",
        status: "stopped",
      });

      vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
        market: { id: "us", name: "US Equities", currency: "USD" },
        scanned_at: 1766200000,
        count: 1,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["ai_semiconductors"],
            price: 214, // +$350.00 / $250 risk = +1.4R
            change_1d_pct: 2.5,
            change_1w_pct: 7.0,
            volume: 45000000,
            error: null,
          },
        ],
      });

      const { unmount } = render(<TradeJournalPanel />);
      await screen.findByTestId("journal-live-pnl-NVDA");

      const copyBtn = screen.getByTestId("journal-copy-brief-btn");
      const printBtn = screen.getByTestId("journal-print-btn");
      const masthead = screen.getByTestId("journal-print-masthead");
      expect(copyBtn).not.toBeDisabled();
      expect(printBtn).not.toBeDisabled();
      expect(masthead.textContent).toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(masthead).toHaveTextContent("All Currencies");
      expect(masthead).toHaveTextContent("3 plans");

      // Print / PDF invokes window.print()
      fireEvent.click(printBtn);
      expect(printSpy).toHaveBeenCalledTimes(1);

      // Filtering to Skipped (0 visible entries) disables both Copy Brief & Print / PDF
      fireEvent.click(screen.getByTestId("journal-filter-skipped"));
      expect(copyBtn).toBeDisabled();
      expect(printBtn).toBeDisabled();
      expect(masthead).toHaveTextContent("Skipped");
      expect(masthead).toHaveTextContent("0 plans of 3");

      // Return to All and switch to USD ($) scope
      fireEvent.click(screen.getByTestId("journal-filter-all"));
      fireEvent.click(screen.getByTestId("journal-currency-usd"));
      expect(masthead).toHaveTextContent("USD ($)");
      expect(masthead).toHaveTextContent("2 plans");

      vi.useFakeTimers();

      // 3. Copy Brief under USD ($) copies scoped Markdown + live R + expectancy + escaped lesson & flips to emerald
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const usdBrief = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(usdBrief).toMatch(
        /^# MarketPulse Personal Trade Journal \(USD \(\$\) · All · \d{4}-\d{2}-\d{2}\)/,
      );
      expect(usdBrief).toContain(
        "| Realized Expectancy | +2.5R avg (+2.5R net) |",
      );
      expect(usdBrief).toContain("NVDA");
      expect(usdBrief).toContain("Live +$350.00 (+7.0%) · +1.4R");
      expect(usdBrief).toContain("Waited for 20d SMA \\| honored hard stop");
      expect(usdBrief).toContain("AAPL");
      expect(usdBrief).toContain("+2.5R");
      expect(usdBrief).toContain("Scaled out cleanly \\| zero chasing");
      expect(usdBrief).not.toContain("0700.HK");
      expect(usdBrief).toContain(
        "> Generated by MarketPulse · Personal Trade Plan & Discipline Ledger · Not financial advice.",
      );

      expect(copyBtn).toHaveTextContent("✓ Copied brief");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      // Confirmation reverts cleanly after 2000ms
      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(copyBtn).toHaveTextContent("Copy Brief");

      // 4. Switch to HKD (HK$) + reject navigator.clipboard.writeText -> fallback execCommand + emerald confirmation
      fireEvent.click(screen.getByTestId("journal-currency-hkd"));
      expect(masthead).toHaveTextContent("HKD (HK$)");
      expect(masthead).toHaveTextContent("1 plan");

      writeTextMock.mockRejectedValueOnce(new Error("Clipboard blocked"));
      execCommandMock.mockReturnValueOnce(false).mockReturnValueOnce(true);

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      const hkdBrief = String(writeTextMock.mock.calls[1]?.[0] ?? "");
      expect(hkdBrief).toMatch(
        /^# MarketPulse Personal Trade Journal \(HKD \(HK\$\) · All · \d{4}-\d{2}-\d{2}\)/,
      );
      expect(hkdBrief).toContain(
        "| Realized Expectancy | -1.0R avg (-1.0R net) |",
      );
      expect(hkdBrief).toContain("0700.HK");
      expect(hkdBrief).toContain("100 sh (1 lot)");
      expect(hkdBrief).toContain("-1.0R");
      expect(hkdBrief).toContain("Lunch gap risk \\| cut at HK$490");
      expect(hkdBrief).not.toContain("NVDA");
      expect(hkdBrief).not.toContain("AAPL");
      expect(execCommandMock).toHaveBeenCalledTimes(2);
      expect(execCommandMock).toHaveBeenCalledWith("copy");
      expect(copyBtn).toHaveTextContent("✓ Copied brief");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      // 5. Unmounting mid-timer clears timeout cleanly with zero React warnings
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      printSpy.mockRestore();
      errorSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
      if (originalExecCommand) {
        Object.defineProperty(document, "execCommand", originalExecCommand);
      } else {
        delete (document as { execCommand?: unknown }).execCommand;
      }
    }
  });

  it("renders 1-click Fill -> Open on planned rows (desktop & mobile), updates status select, activates live quotes, and shows 5s inline Undo banner", async () => {
    addTradeJournalEntry({
      id: "ql-hk-planned",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 500,
      stopPrice: 490,
      targetPrice: 521,
      plannedRr: 2.1,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 50000,
      riskAmount: 1000,
      riskPct: 1,
      note: "HKEX commuter breakout setup",
      status: "planned",
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValueOnce({
      market: { id: "hk", name: "Hong Kong", currency: "HKD" },
      scanned_at: 1766200000,
      count: 1,
      rows: [
        {
          ticker: "0700.HK",
          sectors: ["hk_tech"],
          price: 510, // +HK$1,000.00 / HK$1,000 risk = +1.0R
          change_1d_pct: 2.0,
          change_1w_pct: 4.0,
          volume: 15000000,
          error: null,
        },
      ],
    });

    render(<TradeJournalPanel />);

    // Planned row renders Fill -> Open on both desktop & mobile, and NO Hit/Stopped buttons
    const desktopQuickOpen = screen.getByTestId(
      "journal-quick-open-ql-hk-planned",
    );
    const mobileQuickOpen = screen.getByTestId(
      "journal-mobile-quick-open-ql-hk-planned",
    );
    expect(desktopQuickOpen).toHaveTextContent("Fill → Open");
    expect(mobileQuickOpen).toHaveTextContent("Fill → Open");
    expect(desktopQuickOpen.className).toContain("al-chip-btn");
    expect(desktopQuickOpen.className).toContain("print:hidden");
    expect(desktopQuickOpen.className).toContain("whitespace-nowrap");
    expect(mobileQuickOpen.className).toContain("print:hidden");
    expect(desktopQuickOpen.parentElement?.className).toContain("min-w-0");
    expect(desktopQuickOpen.parentElement?.className).toContain("max-w-full");
    expect(desktopQuickOpen.parentElement?.className).toContain("flex-wrap");
    expect(mobileQuickOpen.parentElement?.className).toContain("min-w-0");
    expect(mobileQuickOpen.parentElement?.className).toContain("max-w-full");
    expect(mobileQuickOpen.parentElement?.className).toContain("flex-wrap");

    expect(
      screen.queryByTestId("journal-quick-hit-ql-hk-planned"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("journal-quick-stop-ql-hk-planned"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("journal-undo-banner")).not.toBeInTheDocument();

    // Click desktop Fill -> Open -> transitions planned -> open, activates live quotes, shows Undo banner
    fireEvent.click(desktopQuickOpen);

    expect(screen.getByTestId("journal-status-select-ql-hk-planned")).toHaveValue(
      "open",
    );
    expect(
      screen.getByTestId("journal-mobile-status-select-ql-hk-planned"),
    ).toHaveValue("open");
    expect(
      readTradeJournal().find((e) => e.id === "ql-hk-planned")?.status,
    ).toBe("open");

    const undoBanner = screen.getByTestId("journal-undo-banner");
    expect(undoBanner).toHaveAttribute("role", "status");
    expect(undoBanner).toHaveAttribute("aria-live", "polite");
    expect(undoBanner.className).toContain("print:hidden");
    expect(undoBanner).toHaveTextContent("Updated 0700.HK: Planned → Open");

    // Live quote hydration kicks in immediately upon moving to open
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("hk");
    });
    expect(
      await screen.findByTestId("journal-live-pnl-0700.HK"),
    ).toHaveTextContent("Live +HK$1,000.00 (+2.0%) · +1.0R");

    // Open row now shows Hit +2.1R & Stopped -1R (desktop & mobile) and removes Fill -> Open
    expect(
      screen.queryByTestId("journal-quick-open-ql-hk-planned"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("journal-quick-hit-ql-hk-planned"),
    ).toHaveTextContent("Hit +2.1R");
    expect(
      screen.getByTestId("journal-mobile-quick-hit-ql-hk-planned"),
    ).toHaveTextContent("Hit +2.1R");
    expect(
      screen.getByTestId("journal-quick-stop-ql-hk-planned"),
    ).toHaveTextContent("Stopped -1R");
    expect(
      screen.getByTestId("journal-mobile-quick-stop-ql-hk-planned"),
    ).toHaveTextContent("Stopped -1R");

    // Clicking Undo restores exact prior status ("planned") and dismisses banner
    fireEvent.click(screen.getByTestId("journal-undo-btn"));
    expect(screen.getByTestId("journal-status-select-ql-hk-planned")).toHaveValue(
      "planned",
    );
    expect(
      readTradeJournal().find((e) => e.id === "ql-hk-planned")?.status,
    ).toBe("planned");
    expect(screen.queryByTestId("journal-undo-banner")).not.toBeInTheDocument();
    expect(
      screen.getByTestId("journal-quick-open-ql-hk-planned"),
    ).toHaveTextContent("Fill → Open");

    // Clicking mobile Fill -> Open also works cleanly
    fireEvent.click(screen.getByTestId("journal-mobile-quick-open-ql-hk-planned"));
    expect(screen.getByTestId("journal-status-select-ql-hk-planned")).toHaveValue(
      "open",
    );
    expect(screen.getByTestId("journal-undo-banner")).toHaveTextContent(
      "Updated 0700.HK: Planned → Open",
    );
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(2);
    });
  });

  it("transitions open rows via 1-click Hit +XR / Hit Target and Stopped -1R updating Win Rate & Realized Expectancy live, supports Undo/auto-dismiss, and hides chips on closed rows", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      addTradeJournalEntry({
        id: "ql-open-rr",
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 225,
        plannedRr: 2.5,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1,
        note: "Open breakout with planned R:R",
        status: "open",
      });

      addTradeJournalEntry({
        id: "ql-open-no-rr",
        ticker: "AAPL",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 180,
        stopPrice: 170,
        targetPrice: null,
        plannedRr: null,
        shares: 20,
        lots: null,
        lotSize: null,
        notional: 3600,
        riskAmount: 200,
        riskPct: 0.8,
        note: "Open trade without target price",
        status: "open",
      });

      addTradeJournalEntry({
        id: "ql-closed-hit",
        ticker: "MSFT",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 400,
        stopPrice: 390,
        targetPrice: 420,
        plannedRr: 2.0,
        shares: 10,
        lots: null,
        lotSize: null,
        notional: 4000,
        riskAmount: 100,
        riskPct: 0.5,
        note: "Already closed target hit",
        status: "hit_target",
      });

      addTradeJournalEntry({
        id: "ql-closed-stop",
        ticker: "META",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "NEUTRAL",
        entryPrice: 500,
        stopPrice: 490,
        targetPrice: 520,
        plannedRr: 2.0,
        shares: 10,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 100,
        riskPct: 0.5,
        note: "Already closed stop",
        status: "stopped",
      });

      addTradeJournalEntry({
        id: "ql-closed-skip",
        ticker: "9988.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "NEUTRAL",
        entryPrice: 100,
        stopPrice: 95,
        targetPrice: 110,
        plannedRr: 2.0,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 10000,
        riskAmount: 500,
        riskPct: 0.5,
        note: "Skipped setup",
        status: "skipped",
      });

      vi.useFakeTimers();
      const { unmount } = render(<TradeJournalPanel />);

      // Closed/skipped rows render zero quick-lifecycle buttons (desktop & mobile)
      for (const closedId of [
        "ql-closed-hit",
        "ql-closed-stop",
        "ql-closed-skip",
      ]) {
        expect(
          screen.queryByTestId(`journal-quick-open-${closedId}`),
        ).not.toBeInTheDocument();
        expect(
          screen.queryByTestId(`journal-quick-hit-${closedId}`),
        ).not.toBeInTheDocument();
        expect(
          screen.queryByTestId(`journal-quick-stop-${closedId}`),
        ).not.toBeInTheDocument();
        expect(
          screen.queryByTestId(`journal-mobile-quick-open-${closedId}`),
        ).not.toBeInTheDocument();
        expect(
          screen.queryByTestId(`journal-mobile-quick-hit-${closedId}`),
        ).not.toBeInTheDocument();
        expect(
          screen.queryByTestId(`journal-mobile-quick-stop-${closedId}`),
        ).not.toBeInTheDocument();
      }

      // Open rows render Hit +2.5R (with plannedRr) / Hit Target (without plannedRr) and Stopped -1R
      const nvdaHitBtn = screen.getByTestId("journal-quick-hit-ql-open-rr");
      const nvdaStopBtn = screen.getByTestId("journal-quick-stop-ql-open-rr");
      const aaplHitBtn = screen.getByTestId("journal-quick-hit-ql-open-no-rr");
      const aaplMobileStopBtn = screen.getByTestId(
        "journal-mobile-quick-stop-ql-open-no-rr",
      );

      expect(nvdaHitBtn).toHaveTextContent("Hit +2.5R");
      expect(nvdaHitBtn).toHaveStyle({ color: "var(--al-green-fg)" });
      expect(nvdaHitBtn.className).toContain("print:hidden");
      expect(nvdaStopBtn).toHaveTextContent("Stopped -1R");
      expect(nvdaStopBtn).toHaveStyle({ color: "var(--al-red-fg)" });
      expect(nvdaStopBtn.className).toContain("print:hidden");
      expect(aaplHitBtn).toHaveTextContent("Hit Target");
      expect(aaplMobileStopBtn).toHaveTextContent("Stopped -1R");

      // Initial closed KPIs: 1 hit (+2.0R) + 1 stop (-1.0R) -> 50% win rate, Exp +0.5R · +1.0R net
      expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent(
        "50%",
      );
      expect(screen.getByTestId("journal-kpi-expectancy")).toHaveTextContent(
        "Exp +0.5R · +1.0R net",
      );

      // 1. Click Hit +2.5R on NVDA -> Win Rate jumps to 66.7% (2/3), Expectancy jumps to +1.17R · +3.5R net
      fireEvent.click(nvdaHitBtn);

      expect(screen.getByTestId("journal-status-select-ql-open-rr")).toHaveValue(
        "hit_target",
      );
      expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent(
        "66.7%",
      );
      expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent(
        "2/3 hit target",
      );
      expect(screen.getByTestId("journal-kpi-expectancy")).toHaveTextContent(
        "Exp +1.17R · +3.5R net",
      );
      expect(screen.getByTestId("journal-undo-banner")).toHaveTextContent(
        "Updated NVDA: Open → Hit Target",
      );
      // Now that NVDA is closed, its quick-lifecycle chips disappear cleanly
      expect(
        screen.queryByTestId("journal-quick-hit-ql-open-rr"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-quick-stop-ql-open-rr"),
      ).not.toBeInTheDocument();

      // 2. Click Undo -> reverts NVDA back to open, KPIs revert to 50% / Exp +0.5R · +1.0R net, banner hides
      fireEvent.click(screen.getByTestId("journal-undo-btn"));
      expect(screen.getByTestId("journal-status-select-ql-open-rr")).toHaveValue(
        "open",
      );
      expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent(
        "50%",
      );
      expect(screen.getByTestId("journal-kpi-expectancy")).toHaveTextContent(
        "Exp +0.5R · +1.0R net",
      );
      expect(
        screen.queryByTestId("journal-undo-banner"),
      ).not.toBeInTheDocument();
      expect(
        screen.getByTestId("journal-quick-hit-ql-open-rr"),
      ).toHaveTextContent("Hit +2.5R");

      // 3. Click Mobile Stopped -1R on AAPL -> Win Rate becomes 33.3% (1/3), Expectancy becomes 0.0R · 0.0R net
      fireEvent.click(aaplMobileStopBtn);
      expect(
        screen.getByTestId("journal-status-select-ql-open-no-rr"),
      ).toHaveValue("stopped");
      expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent(
        "33.3%",
      );
      expect(screen.getByTestId("journal-kpi-expectancy")).toHaveTextContent(
        "Exp 0.0R · 0.0R net",
      );
      expect(screen.getByTestId("journal-undo-banner")).toHaveTextContent(
        "Updated AAPL: Open → Stopped",
      );

      // Banner stays visible for ~5s then auto-dismisses cleanly
      act(() => {
        vi.advanceTimersByTime(4900);
      });
      expect(screen.getByTestId("journal-undo-banner")).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(
        screen.queryByTestId("journal-undo-banner"),
      ).not.toBeInTheDocument();

      // 4. Trigger quick transition then dismiss manually with × button, then trigger & unmount mid-timer cleanly
      fireEvent.click(screen.getByTestId("journal-quick-hit-ql-open-rr"));
      expect(screen.getByTestId("journal-undo-banner")).toBeInTheDocument();
      fireEvent.click(screen.getByTestId("journal-undo-dismiss-btn"));
      expect(
        screen.queryByTestId("journal-undo-banner"),
      ).not.toBeInTheDocument();

      // Revert NVDA via select so we can test unmount mid-timer cleanly
      fireEvent.change(screen.getByTestId("journal-status-select-ql-open-rr"), {
        target: { value: "open" },
      });
      fireEvent.click(screen.getByTestId("journal-quick-stop-ql-open-rr"));
      expect(screen.getByTestId("journal-undo-banner")).toBeInTheDocument();

      unmount();
      act(() => {
        vi.advanceTimersByTime(5500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      errorSpy.mockRestore();
    }
  });

  it("keeps desktop table overflow-free for Open rows (no min-w-[740px]/min-w-[210px] minimums, wrapping LivePnlBadge & quick-lifecycle buttons)", async () => {
    addTradeJournalEntry({
      id: "open-layout-hk",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 500,
      stopPrice: 495,
      targetPrice: 514,
      plannedRr: 2.8,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 50000,
      riskAmount: 500,
      riskPct: 0.5,
      note: "HKEX breakout entry near tight stop",
      status: "open",
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValueOnce({
      market: { id: "hk", name: "Hong Kong", currency: "HKD" },
      scanned_at: 1766200000,
      count: 1,
      rows: [
        {
          ticker: "0700.HK",
          sectors: ["hk_tech"],
          price: 500, // 0.0% P&L and within 2% of 495 stop -> Near stop
          change_1d_pct: 0,
          change_1w_pct: 0,
          volume: 10000000,
          error: null,
        },
      ],
    });

    render(<TradeJournalPanel />);

    const livePnlBadge = await screen.findByTestId("journal-live-pnl-0700.HK");
    expect(livePnlBadge.textContent).toBe(
      "Live HK$0.00 (0.0%) · 0.0R · Near stop",
    );
    expect(livePnlBadge.className).toContain("flex-wrap");
    expect(livePnlBadge.className).toContain("whitespace-normal");
    expect(livePnlBadge.className).toContain("max-w-full");

    const desktopWrapper = screen.getByTestId("journal-desktop-table");
    expect(desktopWrapper.className).toContain("overflow-x-auto");
    const table = within(desktopWrapper).getByRole("table");
    expect(table.className).toContain("min-w-0");
    expect(table.className).not.toContain("min-w-[740px]");

    // Tight desktop padding on headers & cells
    const headers = within(table).getAllByRole("columnheader");
    expect(headers[0]?.className).toContain("px-3");
    expect(headers[1]?.className).toContain("px-2.5");
    expect(headers[5]?.className).toContain("px-2");

    // Lesson input tightened to min-w-[140px] max-w-[210px] (no min-w-[210px]/max-w-[300px])
    const lessonInput = screen.getByTestId(
      "journal-lesson-input-open-layout-hk",
    );
    const lessonWrap = lessonInput.parentElement;
    expect(lessonWrap?.className).toContain("min-w-[140px]");
    expect(lessonWrap?.className).toContain("max-w-[210px]");
    expect(lessonWrap?.className).not.toContain("min-w-[210px]");
    expect(lessonWrap?.className).not.toContain("max-w-[300px]");

    // Open quick-lifecycle controls wrap tightly with gap-1
    const hitBtn = screen.getByTestId("journal-quick-hit-open-layout-hk");
    const stopBtn = screen.getByTestId("journal-quick-stop-open-layout-hk");
    expect(hitBtn).toHaveTextContent("Hit +2.8R");
    expect(stopBtn).toHaveTextContent("Stopped -1R");
    expect(hitBtn.parentElement).toBe(stopBtn.parentElement);
    expect(hitBtn.parentElement?.className).toContain("flex-wrap");
    expect(hitBtn.parentElement?.className).toContain("gap-1");
    expect(hitBtn.parentElement?.className).toContain("min-w-0");
    expect(hitBtn.parentElement?.className).toContain("max-w-full");
  });
});

// ── 4. /profile ProfilePage integration ──────────────────────────────────────

describe("ProfilePage TradeJournalPanel mount", () => {
  it("mounts TradeJournalPanel (#trade-journal) cleanly on /profile and displays logged plans", async () => {
    addTradeJournalEntry({
      id: "profile-plan-1",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 520,
      stopPrice: 495,
      targetPrice: 570,
      plannedRr: 2,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 52000,
      riskAmount: 2500,
      riskPct: 1,
      note: "Logged from Decision Desk",
      status: "planned",
    });

    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "commuter@desk.io",
      username: "HK Commuter",
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: null,
      created_at: "2026-06-01T00:00:00Z",
      updated_at: null,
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

    const { default: ProfilePage } = await import("@/app/profile/page");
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

    fireEvent.click(await screen.findByTestId("profile-tab-journal"));
    const panel = await screen.findByTestId("trade-journal-panel");
    expect(panel).toHaveAttribute("id", "trade-journal");
    await waitFor(() => {
      expect(within(panel).getByTestId("journal-kpi-total")).toHaveTextContent(
        "1",
      );
    });
    expect(
      within(panel).getByTestId("journal-row-profile-plan-1"),
    ).toHaveTextContent("0700.HK");
  });
});

// ── 5. Institutional Cumulative Realized R-Curve (Cycle 65C) ─────────────────

describe("Cumulative Realized R-Curve (buildJournalCumulativeRSeries & journal-r-curve)", () => {
  function makeCurveEntry(
    overrides: Partial<TradeJournalEntry> & Pick<TradeJournalEntry, "id" | "ticker" | "status">,
  ): TradeJournalEntry {
    return {
      createdAt: "2026-12-18T08:00:00Z",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 220,
      plannedRr: 2,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 250,
      riskPct: 1,
      note: "Setup",
      lesson: null,
      ...overrides,
    };
  }

  it("builds chronological cumulative R series with deterministic id tie-breaks, peakR, maxDrawdownR, and ignores unclosed entries", () => {
    // Empty input returns clean 0R baseline only
    expect(buildJournalCumulativeRSeries([])).toEqual({
      points: [
        {
          index: 0,
          ticker: "Start",
          deltaR: 0,
          cumulativeR: 0,
          status: "baseline",
        },
      ],
      closedCount: 0,
      netR: 0,
      peakR: 0,
      maxDrawdownR: 0,
    });

    // Out-of-order entries with equal-timestamp tie-break and planned/open/skipped noise
    const mixed: TradeJournalEntry[] = [
      makeCurveEntry({
        id: "t-c",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        createdAt: "2026-12-19T08:00:00Z",
        status: "hit_target",
        plannedRr: 2.0,
      }),
      makeCurveEntry({
        id: "t-open",
        ticker: "TSLA",
        createdAt: "2026-12-17T08:00:00Z",
        status: "open",
        plannedRr: 4.0,
      }),
      makeCurveEntry({
        id: "t-b",
        ticker: "META",
        createdAt: "2026-12-19T08:00:00Z",
        status: "stopped",
        plannedRr: 3.0,
      }),
      makeCurveEntry({
        id: "t-planned",
        ticker: "MSFT",
        createdAt: "2026-12-18T09:00:00Z",
        status: "planned",
        plannedRr: 2.5,
      }),
      makeCurveEntry({
        id: "t-a",
        ticker: "NVDA",
        createdAt: "2026-12-18T08:00:00Z",
        status: "hit_target",
        plannedRr: 2.5,
      }),
      makeCurveEntry({
        id: "t-skipped",
        ticker: "9988.HK",
        currencyPrefix: "HK$",
        createdAt: "2026-12-20T08:00:00Z",
        status: "skipped",
        plannedRr: 2.0,
      }),
    ];
    const originalOrder = mixed.map((entry) => entry.id);

    const summary = buildJournalCumulativeRSeries(mixed);
    // Input array is never mutated
    expect(mixed.map((entry) => entry.id)).toEqual(originalOrder);

    expect(summary).toEqual({
      points: [
        { index: 0, ticker: "Start", deltaR: 0, cumulativeR: 0, status: "baseline" },
        { index: 1, ticker: "NVDA", deltaR: 2.5, cumulativeR: 2.5, status: "hit_target" },
        { index: 2, ticker: "META", deltaR: -1, cumulativeR: 1.5, status: "stopped" },
        { index: 3, ticker: "0700.HK", deltaR: 2, cumulativeR: 3.5, status: "hit_target" },
      ],
      closedCount: 3,
      netR: 3.5,
      peakR: 3.5,
      maxDrawdownR: -1,
    });

    // Monotonic wins produce maxDrawdownR === 0 (strictly +0, never -0)
    const monotonic = buildJournalCumulativeRSeries([
      makeCurveEntry({
        id: "w-2",
        ticker: "AAPL",
        createdAt: "2026-12-19T08:00:00Z",
        status: "hit_target",
        plannedRr: 1.55,
      }),
      makeCurveEntry({
        id: "w-1",
        ticker: "NVDA",
        createdAt: "2026-12-18T08:00:00Z",
        status: "hit_target",
        plannedRr: 2.25,
      }),
    ]);
    expect(monotonic.closedCount).toBe(2);
    expect(monotonic.netR).toBe(3.8);
    expect(monotonic.peakR).toBe(3.8);
    expect(Object.is(monotonic.maxDrawdownR, 0)).toBe(true);

    // Consecutive stops keep peakR at 0 and track full negative maxDrawdownR
    const losingStreak = buildJournalCumulativeRSeries([
      makeCurveEntry({
        id: "l-1",
        ticker: "NVDA",
        createdAt: "2026-12-18T08:00:00Z",
        status: "stopped",
      }),
      makeCurveEntry({
        id: "l-2",
        ticker: "META",
        createdAt: "2026-12-19T08:00:00Z",
        status: "stopped",
      }),
    ]);
    expect(losingStreak.closedCount).toBe(2);
    expect(losingStreak.netR).toBe(-2);
    expect(losingStreak.peakR).toBe(0);
    expect(losingStreak.maxDrawdownR).toBe(-2);
  });

  it("hides journal-r-curve when fewer than 2 closed trades exist and renders SVG polyline, nodes, tooltips, and metrics once 2+ closed trades exist", () => {
    // 0 closed trades (planned + open + skipped only) -> hidden
    addTradeJournalEntry({
      id: "rc-planned",
      createdAt: "2026-12-18T08:00:00Z",
      ticker: "MSFT",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 400,
      stopPrice: 390,
      targetPrice: 420,
      plannedRr: 2,
      shares: 10,
      lots: null,
      lotSize: null,
      notional: 4000,
      riskAmount: 100,
      riskPct: 0.5,
      note: "Planned",
      status: "planned",
    });

    const { unmount } = render(<TradeJournalPanel />);
    expect(screen.queryByTestId("journal-r-curve")).not.toBeInTheDocument();

    // 1 closed trade -> still hidden
    act(() => {
      addTradeJournalEntry({
        id: "rc-win-1",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 225,
        plannedRr: 2.5,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1,
        note: "First closed win",
        status: "hit_target",
      });
    });
    expect(screen.queryByTestId("journal-r-curve")).not.toBeInTheDocument();

    // Add 2nd (stop) and 3rd (win) closed trades -> renders full sparkline strip
    act(() => {
      addTradeJournalEntry({
        id: "rc-stop-2",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "META",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "NEUTRAL",
        entryPrice: 500,
        stopPrice: 490,
        targetPrice: 520,
        plannedRr: 2,
        shares: 10,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 100,
        riskPct: 0.5,
        note: "Second closed stop",
        status: "stopped",
      });
      addTradeJournalEntry({
        id: "rc-win-3",
        createdAt: "2026-12-20T08:00:00Z",
        ticker: "AAPL",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 220,
        stopPrice: 210,
        targetPrice: 240,
        plannedRr: 2,
        shares: 20,
        lots: null,
        lotSize: null,
        notional: 4400,
        riskAmount: 200,
        riskPct: 0.8,
        note: "Third closed win",
        status: "hit_target",
      });
    });

    const curve = screen.getByTestId("journal-r-curve");
    expect(curve).toBeInTheDocument();
    expect(curve.className).toContain("al-print-block");
    expect(curve.className).toContain("min-w-0");
    expect(curve.className).toContain("max-w-full");
    expect(curve).toHaveTextContent("Cumulative R-Curve");

    // Positioned cleanly between KPI strip and filter bar
    const kpiStrip = screen.getByTestId("journal-kpi-strip");
    const filterBar = screen.getByTestId("journal-currency-filter");
    expect(
      Boolean(
        kpiStrip.compareDocumentPosition(curve) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      Boolean(
        curve.compareDocumentPosition(filterBar) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    const netBadge = screen.getByTestId("journal-r-curve-net");
    expect(netBadge).toHaveTextContent("+3.50R");
    expect(netBadge).toHaveStyle({ color: "var(--al-green-fg)" });

    const meta = screen.getByTestId("journal-r-curve-meta");
    expect(meta).toHaveTextContent("3 closed · Peak +3.5R · Max DD -1.0R");

    const svg = within(curve).getByRole("img", {
      name: "Cumulative realized R-multiple equity curve",
    });
    expect(svg).toHaveAttribute("viewBox", "0 0 360 68");

    const baseline = svg.querySelector("line");
    expect(baseline).not.toBeNull();
    expect(baseline).toHaveAttribute("stroke", "var(--al-outline)");
    expect(baseline).toHaveAttribute("stroke-dasharray", "3 3");

    const polyline = svg.querySelector("polyline");
    expect(polyline).not.toBeNull();
    expect(polyline).toHaveAttribute("stroke", "var(--al-gold)");
    expect(polyline).toHaveAttribute("fill", "none");
    // 4 points: Start (0R) + 3 closed trades
    expect(
      polyline?.getAttribute("points")?.trim().split(/\s+/).length,
    ).toBe(4);

    const circles = Array.from(svg.querySelectorAll("circle"));
    expect(circles).toHaveLength(3);
    expect(circles[0]).toHaveAttribute("r", "3.2");
    expect(circles[0]).toHaveAttribute("fill", "var(--al-green-fg)");
    expect(circles[0]?.querySelector("title")?.textContent).toBe(
      "NVDA: +2.50R (Cum +2.50R)",
    );
    expect(circles[1]).toHaveAttribute("fill", "var(--al-red-fg)");
    expect(circles[1]?.querySelector("title")?.textContent).toBe(
      "META: -1.00R (Cum +1.50R)",
    );
    expect(circles[2]).toHaveAttribute("fill", "var(--al-green-fg)");
    expect(circles[2]?.querySelector("title")?.textContent).toBe(
      "AAPL: +2.00R (Cum +3.50R)",
    );

    unmount();
  });

  it("updates journal-r-curve live when switching currency scope (All / USD / HKD) and clicking 1-click Hit +XR / Stopped -1R / Undo", async () => {
    addTradeJournalEntry({
      id: "sc-usd-win",
      createdAt: "2026-12-18T08:00:00Z",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 225,
      plannedRr: 2.5,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 250,
      riskPct: 1,
      note: "USD closed win",
      status: "hit_target",
    });

    addTradeJournalEntry({
      id: "sc-usd-stop",
      createdAt: "2026-12-19T08:00:00Z",
      ticker: "META",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "NEUTRAL",
      entryPrice: 500,
      stopPrice: 490,
      targetPrice: 520,
      plannedRr: 2,
      shares: 10,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 100,
      riskPct: 0.5,
      note: "USD closed stop",
      status: "stopped",
    });

    addTradeJournalEntry({
      id: "sc-usd-open",
      createdAt: "2026-12-20T08:00:00Z",
      ticker: "AAPL",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 220,
      stopPrice: 210,
      targetPrice: 240,
      plannedRr: 2,
      shares: 20,
      lots: null,
      lotSize: null,
      notional: 4400,
      riskAmount: 200,
      riskPct: 0.8,
      note: "USD open trade",
      status: "open",
    });

    addTradeJournalEntry({
      id: "sc-hk-stop",
      createdAt: "2026-12-19T12:00:00Z",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "NEUTRAL",
      entryPrice: 500,
      stopPrice: 490,
      targetPrice: 520,
      plannedRr: 2,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 50000,
      riskAmount: 1000,
      riskPct: 0.5,
      note: "HKD closed stop",
      status: "stopped",
    });

    addTradeJournalEntry({
      id: "sc-hk-open",
      createdAt: "2026-12-20T12:00:00Z",
      ticker: "9988.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 100,
      stopPrice: 95,
      targetPrice: 105,
      plannedRr: 1,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 10000,
      riskAmount: 500,
      riskPct: 0.5,
      note: "HKD open trade",
      status: "open",
    });

    render(<TradeJournalPanel />);
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(2);
    });

    // 1. All scope: NVDA (+2.5R) -> META (-1.0R) -> 0700.HK (-1.0R) => +0.50R net, Peak +2.5R, Max DD -2.0R
    expect(screen.getByTestId("journal-r-curve-net")).toHaveTextContent("+0.50R");
    expect(screen.getByTestId("journal-r-curve-meta")).toHaveTextContent(
      "3 closed · Peak +2.5R · Max DD -2.0R",
    );
    expect(
      screen.getByTestId("journal-r-curve").querySelectorAll("circle"),
    ).toHaveLength(3);

    // 2. Switch to USD ($): 2 closed (+2.5R, -1.0R => +1.50R net, Peak +2.5R, Max DD -1.0R)
    fireEvent.click(screen.getByTestId("journal-currency-usd"));
    expect(screen.getByTestId("journal-r-curve-net")).toHaveTextContent("+1.50R");
    expect(screen.getByTestId("journal-r-curve-meta")).toHaveTextContent(
      "2 closed · Peak +2.5R · Max DD -1.0R",
    );
    expect(
      screen.getByTestId("journal-r-curve").querySelectorAll("circle"),
    ).toHaveLength(2);

    // 3. Click 1-click Hit +2.0R on AAPL -> curve grows to 3 closed (+3.50R net, Peak +3.5R, Max DD -1.0R)
    await act(async () => {
      fireEvent.click(screen.getByTestId("journal-quick-hit-sc-usd-open"));
    });
    expect(screen.getByTestId("journal-r-curve-net")).toHaveTextContent("+3.50R");
    expect(screen.getByTestId("journal-r-curve-meta")).toHaveTextContent(
      "3 closed · Peak +3.5R · Max DD -1.0R",
    );
    const usdCirclesAfterHit = screen
      .getByTestId("journal-r-curve")
      .querySelectorAll("circle");
    expect(usdCirclesAfterHit).toHaveLength(3);
    expect(usdCirclesAfterHit[2]?.querySelector("title")?.textContent).toBe(
      "AAPL: +2.00R (Cum +3.50R)",
    );

    // 4. Click Undo -> reverts live back to 2 closed (+1.50R net)
    await act(async () => {
      fireEvent.click(screen.getByTestId("journal-undo-btn"));
    });
    expect(screen.getByTestId("journal-r-curve-net")).toHaveTextContent("+1.50R");
    expect(screen.getByTestId("journal-r-curve-meta")).toHaveTextContent(
      "2 closed · Peak +2.5R · Max DD -1.0R",
    );
    expect(
      screen.getByTestId("journal-r-curve").querySelectorAll("circle"),
    ).toHaveLength(2);

    // 5. Switch to HKD (HK$): only 1 closed trade -> curve hides cleanly
    fireEvent.click(screen.getByTestId("journal-currency-hkd"));
    expect(screen.queryByTestId("journal-r-curve")).not.toBeInTheDocument();

    // 6. Click Hit +1.0R on 9988.HK -> 2 HKD closed trades (-1.0R + 1.0R = 0.00R muted) -> curve appears
    await act(async () => {
      fireEvent.click(screen.getByTestId("journal-quick-hit-sc-hk-open"));
    });
    const flatNet = screen.getByTestId("journal-r-curve-net");
    expect(flatNet).toHaveTextContent("0.00R");
    expect(flatNet).toHaveStyle({ color: "var(--al-on-surface-muted)" });
    expect(screen.getByTestId("journal-r-curve-meta")).toHaveTextContent(
      "2 closed · Peak 0.0R · Max DD -1.0R",
    );

    // 7. Click Undo -> drops back to 1 HKD closed trade -> curve hides again
    await act(async () => {
      fireEvent.click(screen.getByTestId("journal-undo-btn"));
    });
    expect(screen.queryByTestId("journal-r-curve")).not.toBeInTheDocument();

    // 8. Click Stopped -1R on 9988.HK -> 2 HKD stops (-2.00R crimson, Peak 0.0R, Max DD -2.0R)
    await act(async () => {
      fireEvent.click(screen.getByTestId("journal-quick-stop-sc-hk-open"));
    });
    const negNet = screen.getByTestId("journal-r-curve-net");
    expect(negNet).toHaveTextContent("-2.00R");
    expect(negNet).toHaveStyle({ color: "var(--al-red-fg)" });
    expect(screen.getByTestId("journal-r-curve-meta")).toHaveTextContent(
      "2 closed · Peak 0.0R · Max DD -2.0R",
    );
  });
});

// ── 6. Personal Edge & Mistake Autopsy Coach (Cycle 69B) ─────────────────────

describe("Personal Edge & Mistake Autopsy Coach (computeJournalEdgeAutopsy & journal-edge-autopsy)", () => {
  function makeAutopsyEntry(
    overrides: Partial<TradeJournalEntry> &
      Pick<TradeJournalEntry, "id" | "ticker" | "status">,
  ): TradeJournalEntry {
    return {
      createdAt: "2026-12-20T08:00:00Z",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 225,
      plannedRr: 2.5,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 250,
      riskPct: 1,
      note: "Disciplined setup",
      lesson: null,
      ...overrides,
    };
  }

  it("gates cleanly on < 2 closed trades and computes accurate Discipline Grades A through D without mutating input", () => {
    expect(computeJournalEdgeAutopsy([])).toBeNull();
    expect(
      computeJournalEdgeAutopsy([
        makeAutopsyEntry({ id: "g-planned", ticker: "NVDA", status: "planned" }),
        makeAutopsyEntry({ id: "g-open", ticker: "AAPL", status: "open" }),
        makeAutopsyEntry({ id: "g-skipped", ticker: "META", status: "skipped" }),
        makeAutopsyEntry({ id: "g-one-win", ticker: "MSFT", status: "hit_target" }),
      ]),
    ).toBeNull();

    // Grade A: expectancyR >= 0.8 AND withDefinedStopPct === 100
    const gradeAEntries: TradeJournalEntry[] = [
      makeAutopsyEntry({
        id: "a-1",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 2.4,
        riskPct: 1.0,
      }),
      makeAutopsyEntry({
        id: "a-2",
        ticker: "AAPL",
        status: "hit_target",
        plannedRr: 2.0,
        riskPct: 0.8,
      }),
    ];
    const orderBefore = gradeAEntries.map((e) => e.id);
    const gradeA = computeJournalEdgeAutopsy(gradeAEntries);
    expect(gradeAEntries.map((e) => e.id)).toEqual(orderBefore);
    expect(gradeA).not.toBeNull();
    expect(gradeA?.closedCount).toBe(2);
    expect(gradeA?.edgeGrade).toBe("A");
    expect(gradeA?.insights.some((i) => i.title === "Strong Asymmetric Edge" && i.kind === "strength")).toBe(
      true,
    );
    expect(gradeA?.insights.some((i) => i.title === "Sleep-Well Sizing" && i.kind === "strength")).toBe(
      true,
    );

    // Grade B via missing stop even when expectancyR >= 0.8
    const gradeBMissingStop = computeJournalEdgeAutopsy([
      makeAutopsyEntry({
        id: "b-stop-1",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 2.5,
        entryPrice: 200,
        stopPrice: 190,
      }),
      makeAutopsyEntry({
        id: "b-stop-2",
        ticker: "MSFT",
        status: "hit_target",
        plannedRr: 2.5,
        entryPrice: 400,
        stopPrice: 400, // invalid / undefined stop -> 50% stops defined
      }),
    ]);
    expect(gradeBMissingStop?.edgeGrade).toBe("B");
    expect(gradeBMissingStop?.insights[0]).toMatchObject({
      kind: "rule",
      title: "Enforce Hard Stops",
    });

    // Grade B via moderate expectancy (0.25 <= expectancyR < 0.8)
    const gradeBModerate = computeJournalEdgeAutopsy([
      makeAutopsyEntry({
        id: "b-mod-1",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 2.0,
      }),
      makeAutopsyEntry({
        id: "b-mod-2",
        ticker: "META",
        status: "stopped",
        plannedRr: 2.0,
      }),
    ]);
    // (+2.0 - 1.0) / 2 = +0.5R -> Grade B
    expect(gradeBModerate?.edgeGrade).toBe("B");

    // Grade C: 0 <= expectancyR < 0.25 + low planned R:R rule (< 2.0:1)
    const gradeC = computeJournalEdgeAutopsy([
      makeAutopsyEntry({
        id: "c-1",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 1.2,
        riskPct: 1.0,
      }),
      makeAutopsyEntry({
        id: "c-2",
        ticker: "AAPL",
        status: "stopped",
        plannedRr: 1.2,
        riskPct: 1.0,
      }),
    ]);
    // (+1.2 - 1.0) / 2 = +0.1R -> Grade C
    expect(gradeC?.edgeGrade).toBe("C");
    expect(gradeC?.insights[0]).toMatchObject({
      kind: "rule",
      title: "Raise Minimum R:R Floor",
    });
    expect(gradeC?.insights[0]?.prescription).toContain("1.2:1");
    expect(gradeC?.insights[0]?.prescription).toContain("≥2.0:1");

    // Grade D: expectancyR < 0
    const gradeD = computeJournalEdgeAutopsy([
      makeAutopsyEntry({ id: "d-1", ticker: "NVDA", status: "stopped" }),
      makeAutopsyEntry({ id: "d-2", ticker: "META", status: "stopped" }),
    ]);
    expect(gradeD?.edgeGrade).toBe("D");
  });

  it("diagnoses HKEX vs US market edge/leaks, LONG vs SHORT asymmetry, oversized >1.5% risk leaks, and caps output to top 3 signals", () => {
    // 1. Positive HKEX Edge vs US (both positive, HKEX outperforms)
    const hkexStrength = computeJournalEdgeAutopsy([
      makeAutopsyEntry({
        id: "hk-s1",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        status: "hit_target",
        plannedRr: 3.0,
        riskPct: 1.0,
      }),
      makeAutopsyEntry({
        id: "us-s1",
        ticker: "NVDA",
        currencyPrefix: "$",
        status: "hit_target",
        plannedRr: 1.5,
        riskPct: 1.0,
      }),
    ]);
    expect(hkexStrength?.insights[0]).toMatchObject({
      id: "market-edge",
      kind: "strength",
      title: "HKEX Edge",
    });
    expect(hkexStrength?.insights[0]?.metric).toContain("HKEX +3.0R");
    expect(hkexStrength?.insights[0]?.metric).toContain("US +1.5R");

    // 2. Positive US Edge vs HKEX
    const usStrength = computeJournalEdgeAutopsy([
      makeAutopsyEntry({
        id: "us-s2",
        ticker: "NVDA",
        currencyPrefix: "$",
        status: "hit_target",
        plannedRr: 2.8,
        riskPct: 1.0,
      }),
      makeAutopsyEntry({
        id: "hk-s2",
        ticker: "9988.HK",
        currencyPrefix: "HK$",
        status: "hit_target",
        plannedRr: 1.4,
        riskPct: 1.0,
      }),
    ]);
    expect(usStrength?.insights[0]).toMatchObject({
      id: "market-edge",
      kind: "strength",
      title: "US Edge",
    });

    // 3. One market negative + other positive -> Market Leak + Oversized Risk Leak
    const marketAndRiskLeak = computeJournalEdgeAutopsy([
      makeAutopsyEntry({
        id: "ml-hk-win",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        status: "hit_target",
        plannedRr: 2.5,
        riskPct: 1.0,
      }),
      makeAutopsyEntry({
        id: "ml-us-stop",
        ticker: "TSLA",
        currencyPrefix: "$",
        status: "stopped",
        plannedRr: 2.5,
        riskPct: 2.0, // oversized > 1.5%
      }),
    ]);
    expect(marketAndRiskLeak?.insights[0]).toMatchObject({
      id: "risk-sizing",
      kind: "leak",
      title: "Oversized Risk Leak",
    });
    expect(marketAndRiskLeak?.insights[0]?.prescription).toContain(
      "cap per-trade risk at 1.0%",
    );
    expect(marketAndRiskLeak?.insights[1]).toMatchObject({
      id: "market-edge",
      kind: "leak",
      title: "US Market Leak",
    });
    expect(marketAndRiskLeak?.insights[1]?.prescription).toContain("US");

    // 4. LONG vs SHORT asymmetry leak
    const directionLeak = computeJournalEdgeAutopsy([
      makeAutopsyEntry({
        id: "dir-long",
        ticker: "NVDA",
        direction: "LONG",
        status: "hit_target",
        plannedRr: 2.5,
        riskPct: 1.0,
      }),
      makeAutopsyEntry({
        id: "dir-short",
        ticker: "TSLA",
        direction: "SHORT",
        entryPrice: 200,
        stopPrice: 210,
        targetPrice: 175,
        status: "stopped",
        plannedRr: 2.5,
        riskPct: 1.0,
      }),
    ]);
    expect(directionLeak?.insights[0]).toMatchObject({
      id: "direction-edge",
      kind: "leak",
      title: "Short-Side Leak",
    });

    // 5. All 4 dimensions active -> capped at strictly top 3 highest-signal insights (leaks prioritized)
    const fourSignals = computeJournalEdgeAutopsy([
      makeAutopsyEntry({
        id: "cap-hk-long-win",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        status: "hit_target",
        plannedRr: 1.5,
        riskPct: 1.0,
      }),
      makeAutopsyEntry({
        id: "cap-us-short-stop",
        ticker: "TSLA",
        currencyPrefix: "$",
        direction: "SHORT",
        entryPrice: 200,
        stopPrice: 210,
        targetPrice: 185,
        status: "stopped",
        plannedRr: 1.5,
        riskPct: 2.0,
      }),
    ]);
    expect(fourSignals?.insights).toHaveLength(3);
    expect(fourSignals?.insights.map((i) => i.kind)).toEqual([
      "leak",
      "leak",
      "leak",
    ]);
    expect(fourSignals?.insights.map((i) => i.id)).toEqual([
      "risk-sizing",
      "market-edge",
      "direction-edge",
    ]);
  });

  it("renders journal-edge-autopsy cleanly below journal-r-curve, updates dynamically on currency scope switches and Hit/Stopped/Undo", async () => {
    // 1 closed trade -> autopsy card stays hidden
    addTradeJournalEntry({
      id: "au-us-win-1",
      createdAt: "2026-12-18T08:00:00Z",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 225,
      plannedRr: 2.5,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 250,
      riskPct: 1.0,
      note: "Disciplined US win",
      status: "hit_target",
    });

    render(<TradeJournalPanel />);
    expect(screen.queryByTestId("journal-edge-autopsy")).not.toBeInTheDocument();

    // Add 2nd closed US stop (oversized >1.5% risk), open US trade, closed HKEX win, and open HKEX trade
    act(() => {
      addTradeJournalEntry({
        id: "au-us-stop-2",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "META",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "NEUTRAL",
        entryPrice: 500,
        stopPrice: 490,
        targetPrice: 525,
        plannedRr: 2.5,
        shares: 20,
        lots: null,
        lotSize: null,
        notional: 10000,
        riskAmount: 500,
        riskPct: 2.0, // oversized leak
        note: "Oversized US stop",
        status: "stopped",
      });
      addTradeJournalEntry({
        id: "au-us-open-3",
        createdAt: "2026-12-20T08:00:00Z",
        ticker: "AAPL",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 220,
        stopPrice: 210,
        targetPrice: 245,
        plannedRr: 2.5,
        shares: 20,
        lots: null,
        lotSize: null,
        notional: 4400,
        riskAmount: 200,
        riskPct: 1.0,
        note: "Open US breakout",
        status: "open",
      });
      addTradeJournalEntry({
        id: "au-hk-win-1",
        createdAt: "2026-12-19T10:00:00Z",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 500,
        stopPrice: 490,
        targetPrice: 525,
        plannedRr: 2.5,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 50000,
        riskAmount: 1000,
        riskPct: 1.0,
        note: "Disciplined HKEX win",
        status: "hit_target",
      });
      addTradeJournalEntry({
        id: "au-hk-open-2",
        createdAt: "2026-12-20T10:00:00Z",
        ticker: "9988.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 100,
        stopPrice: 95,
        targetPrice: 112.5,
        plannedRr: 2.5,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 10000,
        riskAmount: 500,
        riskPct: 1.0,
        note: "Open HKEX setup",
        status: "open",
      });
    });

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(2);
    });

    // 1. All scope: 3 closed (+2.5R US, -1.0R US, +2.5R HKEX -> Exp +1.33R, 100% stops -> Grade A)
    const autopsy = screen.getByTestId("journal-edge-autopsy");
    expect(autopsy).toBeInTheDocument();
    expect(autopsy.className).toContain("al-print-block");
    expect(autopsy.className).toContain("min-w-0");
    expect(autopsy.className).toContain("max-w-full");
    expect(autopsy.className).not.toContain("al-glass");
    expect(autopsy).toHaveTextContent("Personal Edge & Mistake Autopsy");

    // Verify DOM placement: strictly below journal-r-curve and above filter bar
    const rCurve = screen.getByTestId("journal-r-curve");
    const filterBar = screen.getByTestId("journal-currency-filter");
    expect(
      Boolean(
        rCurve.compareDocumentPosition(autopsy) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      Boolean(
        autopsy.compareDocumentPosition(filterBar) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    // Responsive 1-to-3 column grid
    const grid = autopsy.querySelector(".md\\:grid-cols-3");
    expect(grid).not.toBeNull();
    expect(grid?.className).toContain("grid-cols-1");
    expect(grid?.className).toContain("gap-2");

    // Grade A + Oversized Risk Leak + HKEX Edge surfaced cleanly
    expect(screen.getByTestId("journal-edge-grade")).toHaveTextContent(
      "Discipline Grade A",
    );
    expect(
      screen.getByTestId("journal-autopsy-insight-risk-sizing"),
    ).toHaveTextContent("Oversized Risk Leak");
    expect(
      screen.getByTestId("journal-autopsy-tag-risk-sizing"),
    ).toHaveTextContent("LEAK");
    expect(
      screen.getByTestId("journal-autopsy-insight-market-edge"),
    ).toHaveTextContent("HKEX Edge");
    expect(
      screen.getByTestId("journal-autopsy-tag-market-edge"),
    ).toHaveTextContent("EDGE");

    // 2. Switch to USD ($): 2 closed (+2.5R, -1.0R -> Exp +0.75R -> Grade B), market comparison removed
    fireEvent.click(screen.getByTestId("journal-currency-usd"));
    expect(screen.getByTestId("journal-edge-grade")).toHaveTextContent(
      "Discipline Grade B",
    );
    expect(
      screen.queryByTestId("journal-autopsy-insight-market-edge"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("journal-autopsy-insight-risk-sizing"),
    ).toHaveTextContent("Oversized Risk Leak");

    // 3. Click 1-click Hit +2.5R on AAPL -> USD expectancy jumps to +1.33R -> Grade A live!
    await act(async () => {
      fireEvent.click(screen.getByTestId("journal-quick-hit-au-us-open-3"));
    });
    expect(screen.getByTestId("journal-edge-grade")).toHaveTextContent(
      "Discipline Grade A",
    );

    // 4. Click Undo -> reverts live back to Grade B
    await act(async () => {
      fireEvent.click(screen.getByTestId("journal-undo-btn"));
    });
    expect(screen.getByTestId("journal-edge-grade")).toHaveTextContent(
      "Discipline Grade B",
    );

    // 5. Switch to HKD (HK$): only 1 closed HKEX trade -> autopsy hides cleanly
    fireEvent.click(screen.getByTestId("journal-currency-hkd"));
    expect(screen.queryByTestId("journal-edge-autopsy")).not.toBeInTheDocument();

    // 6. Click Stopped -1R on 9988.HK -> 2 HKD closed (+2.5R, -1.0R -> Exp +0.75R -> Grade B)
    await act(async () => {
      fireEvent.click(screen.getByTestId("journal-quick-stop-au-hk-open-2"));
    });
    expect(screen.getByTestId("journal-edge-autopsy")).toBeInTheDocument();
    expect(screen.getByTestId("journal-edge-grade")).toHaveTextContent(
      "Discipline Grade B",
    );

    // 7. Click Undo -> back to 1 HKD closed -> autopsy hides cleanly again
    await act(async () => {
      fireEvent.click(screen.getByTestId("journal-undo-btn"));
    });
    expect(screen.queryByTestId("journal-edge-autopsy")).not.toBeInTheDocument();
  });

  it("exports Personal Edge & Mistake Autopsy bullets in buildTradeJournalBriefMarkdown and Copy Brief when >= 2 closed trades exist", async () => {
    const entries: TradeJournalEntry[] = [
      makeAutopsyEntry({
        id: "md-au-hk",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        status: "hit_target",
        plannedRr: 2.5,
        riskPct: 1.0,
      }),
      makeAutopsyEntry({
        id: "md-au-us",
        ticker: "TSLA",
        currencyPrefix: "$",
        status: "stopped",
        plannedRr: 2.5,
        riskPct: 2.0,
      }),
    ];

    // Pure helper includes compact autopsy block when >= 2 closed trades
    const brief = buildTradeJournalBriefMarkdown(entries, {
      currencyFilter: "all",
      statusFilter: "all",
      now: new Date("2026-12-23T10:00:00Z"),
    });
    expect(brief).toContain("### Personal Edge & Mistake Autopsy");
    expect(brief).toContain("- **Discipline Grade B** (2 closed trades)");
    expect(brief).toContain("**[LEAK] Oversized Risk Leak**");
    expect(brief).toContain("**[LEAK] US Market Leak**");
    expect(brief).toContain("**[EDGE] Strong Asymmetric Edge**");

    // Pure helper omits autopsy block when < 2 closed trades
    const singleClosedBrief = buildTradeJournalBriefMarkdown([entries[0]], {
      currencyFilter: "hkd",
      statusFilter: "all",
      now: new Date("2026-12-23T10:00:00Z"),
    });
    expect(singleClosedBrief).not.toContain(
      "### Personal Edge & Mistake Autopsy",
    );

    // Component Copy Brief integration across currency scopes
    const originalClipboard = navigator.clipboard;
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      for (const entry of entries) {
        addTradeJournalEntry(entry);
      }

      render(<TradeJournalPanel />);
      const copyBtn = screen.getByTestId("journal-copy-brief-btn");

      // Under All scope (2 closed) -> exported brief includes autopsy section
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const allCopied = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(allCopied).toContain("### Personal Edge & Mistake Autopsy");
      expect(allCopied).toContain("**[LEAK] Oversized Risk Leak**");
      expect(allCopied).toContain("**[LEAK] US Market Leak**");

      // Switch to USD scope (only 1 closed) -> exported brief cleanly omits autopsy section
      fireEvent.click(screen.getByTestId("journal-currency-usd"));
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(writeTextMock).toHaveBeenCalledTimes(2);
      const usdCopied = String(writeTextMock.mock.calls[1]?.[0] ?? "");
      expect(usdCopied).not.toContain("### Personal Edge & Mistake Autopsy");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });
});

// ── 7. Cycle 87B: Journal Search, Outcome/Mistake Filters & Streak Telemetry ─

describe("Cycle 87B: Journal Search, Outcome/Mistake Filters & Streak Telemetry", () => {
  function makeStreakEntry(
    overrides: Partial<TradeJournalEntry> &
      Pick<TradeJournalEntry, "id" | "ticker" | "status">,
  ): TradeJournalEntry {
    return {
      createdAt: "2026-12-20T08:00:00Z",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 225,
      plannedRr: 2.5,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 250,
      riskPct: 1.0,
      note: "Spot entry · Support floor",
      lesson: null,
      ...overrides,
    };
  }

  it("computes win streaks, loss streaks, best win streak across interspersed losses, adherence math, and empty list cleanly in computeJournalStreakStats", () => {
    // 1. Empty list
    expect(computeJournalStreakStats([])).toEqual({
      closedCount: 0,
      currentStreakType: null,
      currentStreakCount: 0,
      bestWinStreak: 0,
      disciplinedCount: 0,
      oversizedCount: 0,
      totalCount: 0,
      adherencePct: 100,
    });

    // 2. Unclosed entries only + riskPct boundary (1.5 disciplined vs 1.51 oversized)
    const unclosedOnly: TradeJournalEntry[] = [
      makeStreakEntry({
        id: "u-1",
        ticker: "NVDA",
        status: "planned",
        riskPct: 1.5,
      }),
      makeStreakEntry({
        id: "u-2",
        ticker: "AAPL",
        status: "open",
        riskPct: 1.51,
      }),
      makeStreakEntry({
        id: "u-3",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        status: "skipped",
        riskPct: 0.75,
      }),
    ];
    expect(computeJournalStreakStats(unclosedOnly)).toEqual({
      closedCount: 0,
      currentStreakType: null,
      currentStreakCount: 0,
      bestWinStreak: 0,
      disciplinedCount: 2,
      oversizedCount: 1,
      totalCount: 3,
      adherencePct: 67,
    });

    // 3. Out-of-order closed entries with interspersed loss: [W, W, W, L, W, W] + non-mutating check
    const interspersed: TradeJournalEntry[] = [
      makeStreakEntry({
        id: "s-6",
        ticker: "NVDA",
        createdAt: "2026-12-23T10:00:00Z",
        status: "hit_target",
        riskPct: 1.0,
      }),
      makeStreakEntry({
        id: "s-4",
        ticker: "TSLA",
        createdAt: "2026-12-21T10:00:00Z",
        status: "stopped",
        riskPct: 2.0,
      }),
      makeStreakEntry({
        id: "s-2",
        ticker: "MSFT",
        createdAt: "2026-12-19T10:00:00Z",
        status: "hit_target",
        riskPct: 1.0,
      }),
      makeStreakEntry({
        id: "s-5",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        createdAt: "2026-12-22T10:00:00Z",
        status: "hit_target",
        riskPct: 1.25,
      }),
      makeStreakEntry({
        id: "s-1",
        ticker: "AAPL",
        createdAt: "2026-12-18T10:00:00Z",
        status: "hit_target",
        riskPct: 0.8,
      }),
      makeStreakEntry({
        id: "s-3",
        ticker: "META",
        createdAt: "2026-12-20T10:00:00Z",
        status: "hit_target",
        riskPct: 1.5,
      }),
      makeStreakEntry({
        id: "s-open",
        ticker: "GOOGL",
        createdAt: "2026-12-23T12:00:00Z",
        status: "open",
        riskPct: 1.0,
      }),
    ];
    const originalIds = interspersed.map((e) => e.id);
    const stats = computeJournalStreakStats(interspersed);
    expect(interspersed.map((e) => e.id)).toEqual(originalIds);
    expect(stats).toEqual({
      closedCount: 6,
      currentStreakType: "win",
      currentStreakCount: 2,
      bestWinStreak: 3,
      disciplinedCount: 6,
      oversizedCount: 1,
      totalCount: 7,
      adherencePct: 86,
    });

    // 4. Trailing loss streak preserves earlier bestWinStreak
    const trailingLosses: TradeJournalEntry[] = [
      makeStreakEntry({
        id: "l-1",
        ticker: "NVDA",
        createdAt: "2026-12-18T08:00:00Z",
        status: "hit_target",
        riskPct: 1.0,
      }),
      makeStreakEntry({
        id: "l-2",
        ticker: "AAPL",
        createdAt: "2026-12-19T08:00:00Z",
        status: "hit_target",
        riskPct: 1.0,
      }),
      makeStreakEntry({
        id: "l-3",
        ticker: "META",
        createdAt: "2026-12-20T08:00:00Z",
        status: "stopped",
        riskPct: 2.0,
      }),
      makeStreakEntry({
        id: "l-4",
        ticker: "TSLA",
        createdAt: "2026-12-21T08:00:00Z",
        status: "stopped",
        riskPct: 2.5,
      }),
    ];
    expect(computeJournalStreakStats(trailingLosses)).toEqual({
      closedCount: 4,
      currentStreakType: "loss",
      currentStreakCount: 2,
      bestWinStreak: 2,
      disciplinedCount: 2,
      oversizedCount: 2,
      totalCount: 4,
      adherencePct: 50,
    });

    // 5. Pure loss streak yields bestWinStreak === 0
    const pureLosses = trailingLosses.slice(2);
    expect(computeJournalStreakStats(pureLosses)).toEqual({
      closedCount: 2,
      currentStreakType: "loss",
      currentStreakCount: 2,
      bestWinStreak: 0,
      disciplinedCount: 0,
      oversizedCount: 2,
      totalCount: 2,
      adherencePct: 0,
    });
  });

  it("filters journal entries live via journal-search-input across ticker, lesson, thesis/anchor note, direction, and status, and clears cleanly via journal-search-clear", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      // Empty journal hides search/filter bar cleanly
      const emptyView = render(<TradeJournalPanel />);
      expect(
        screen.queryByTestId("journal-search-filter-row"),
      ).not.toBeInTheDocument();
      emptyView.unmount();

      addTradeJournalEntry({
        id: "srch-nvda",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 225,
        plannedRr: 2.5,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1.0,
        note: "Spot entry · Support $190 anchor",
        lesson: "Waited patiently for 20d SMA reclaim",
        status: "hit_target",
      });

      addTradeJournalEntry({
        id: "srch-hk",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 520,
        stopPrice: 495,
        targetPrice: 570,
        plannedRr: 2.0,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 52000,
        riskAmount: 2500,
        riskPct: 1.0,
        note: "HKEX board lot pullback",
        lesson: "Sized 1 lot cleanly into Tencent earnings",
        status: "planned",
      });

      addTradeJournalEntry({
        id: "srch-tsla",
        createdAt: "2026-12-20T08:00:00Z",
        ticker: "TSLA",
        currencyPrefix: "$",
        direction: "SHORT",
        stance: "BEARISH",
        entryPrice: 250,
        stopPrice: 265,
        targetPrice: 220,
        plannedRr: 2.0,
        shares: 15,
        lots: null,
        lotSize: null,
        notional: 3750,
        riskAmount: 225,
        riskPct: 1.8,
        note: "Resistance rejection fade",
        lesson: "Honored hard stop above resistance",
        status: "stopped",
      });

      render(<TradeJournalPanel />);

      const searchInput = screen.getByTestId("journal-search-input");
      expect(searchInput).toHaveAttribute(
        "placeholder",
        "Search ticker, lesson, or anchor...",
      );
      expect(searchInput).toHaveAttribute("aria-label", "Search trade journal");
      expect(
        screen.queryByTestId("journal-search-clear"),
      ).not.toBeInTheDocument();

      // 1. Ticker match (trimmed & case-insensitive)
      fireEvent.change(searchInput, { target: { value: "  nvda  " } });
      expect(screen.getByTestId("journal-row-srch-nvda")).toBeInTheDocument();
      expect(
        screen.getByTestId("journal-mobile-card-srch-nvda"),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-srch-hk"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-srch-tsla"),
      ).not.toBeInTheDocument();

      const clearBtn = screen.getByTestId("journal-search-clear");
      expect(clearBtn).toBeInTheDocument();

      // 2. Lesson substring match
      fireEvent.change(searchInput, { target: { value: "20d sma" } });
      expect(screen.getByTestId("journal-row-srch-nvda")).toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-srch-hk"),
      ).not.toBeInTheDocument();

      // 3. Anchor / thesis note substring match
      fireEvent.change(searchInput, { target: { value: "hkex board lot" } });
      expect(screen.getByTestId("journal-row-srch-hk")).toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-srch-nvda"),
      ).not.toBeInTheDocument();

      // 4. Direction match
      fireEvent.change(searchInput, { target: { value: "short" } });
      expect(screen.getByTestId("journal-row-srch-tsla")).toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-srch-nvda"),
      ).not.toBeInTheDocument();

      // 5. Status match
      fireEvent.change(searchInput, { target: { value: "hit_target" } });
      expect(screen.getByTestId("journal-row-srch-nvda")).toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-srch-tsla"),
      ).not.toBeInTheDocument();

      // 6. Clear button resets input, fires subtle tick, and restores all 3 rows
      soundSpy.mockClear();
      fireEvent.click(clearBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(searchInput).toHaveValue("");
      expect(
        screen.queryByTestId("journal-search-clear"),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("journal-row-srch-nvda")).toBeInTheDocument();
      expect(screen.getByTestId("journal-row-srch-hk")).toBeInTheDocument();
      expect(screen.getByTestId("journal-row-srch-tsla")).toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("filters by Outcome & Mistake chips (Wins (+R), Losses (-R), Oversized (>1.5%)) with live counts, subtle conditional amber tint, and opt-in playDeskSound('tick')", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      addTradeJournalEntry({
        id: "oc-win-1",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 225,
        plannedRr: 2.5,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1.5, // exact 1.5% boundary -> NOT oversized
        note: "Disciplined win at 1.5% cap",
        status: "hit_target",
      });

      addTradeJournalEntry({
        id: "oc-win-2",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 500,
        stopPrice: 490,
        targetPrice: 525,
        plannedRr: 2.5,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 50000,
        riskAmount: 1000,
        riskPct: 1.0,
        note: "Disciplined HKEX win",
        status: "hit_target",
      });

      addTradeJournalEntry({
        id: "oc-loss-over",
        createdAt: "2026-12-20T08:00:00Z",
        ticker: "TSLA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "NEUTRAL",
        entryPrice: 250,
        stopPrice: 240,
        targetPrice: 270,
        plannedRr: 2.0,
        shares: 40,
        lots: null,
        lotSize: null,
        notional: 10000,
        riskAmount: 400,
        riskPct: 2.0, // oversized (>1.5%)
        note: "Oversized breakout stop",
        status: "stopped",
      });

      addTradeJournalEntry({
        id: "oc-plan",
        createdAt: "2026-12-21T08:00:00Z",
        ticker: "AAPL",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 220,
        stopPrice: 210,
        targetPrice: 245,
        plannedRr: 2.5,
        shares: 20,
        lots: null,
        lotSize: null,
        notional: 4400,
        riskAmount: 200,
        riskPct: 0.8,
        note: "Planned pullback",
        status: "planned",
      });

      render(<TradeJournalPanel />);

      const bar = screen.getByTestId("journal-outcome-filter-bar");
      const allChip = within(bar).getByTestId("journal-outcome-all");
      const winsChip = within(bar).getByTestId("journal-outcome-wins");
      const lossesChip = within(bar).getByTestId("journal-outcome-losses");
      const oversizedChip = within(bar).getByTestId(
        "journal-outcome-oversized",
      );

      expect(allChip).toHaveTextContent("All Outcomes");
      expect(allChip).toHaveAttribute("aria-pressed", "true");
      expect(winsChip).toHaveTextContent("Wins (+R) 2");
      expect(lossesChip).toHaveTextContent("Losses (-R) 1");
      expect(oversizedChip).toHaveTextContent("Oversized (>1.5%) 1");

      // 1. Click Wins (+R) -> plays tick, emerald active style, shows only hit_target rows
      soundSpy.mockClear();
      fireEvent.click(winsChip);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(winsChip).toHaveAttribute("aria-pressed", "true");
      expect(winsChip).toHaveStyle({
        backgroundColor: "var(--al-green-bg)",
        color: "var(--al-green-fg)",
      });
      expect(screen.getByTestId("journal-row-oc-win-1")).toBeInTheDocument();
      expect(screen.getByTestId("journal-row-oc-win-2")).toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-oc-loss-over"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-oc-plan"),
      ).not.toBeInTheDocument();

      // 2. Click Losses (-R) -> plays tick, calm neutral style, shows only stopped rows
      soundSpy.mockClear();
      fireEvent.click(lossesChip);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(lossesChip).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByTestId("journal-row-oc-loss-over")).toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-oc-win-1"),
      ).not.toBeInTheDocument();

      // 3. Click Oversized (>1.5%) with count > 0 -> subtle amber tint active, matches only >1.5%
      soundSpy.mockClear();
      fireEvent.click(oversizedChip);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(oversizedChip).toHaveAttribute("aria-pressed", "true");
      expect(oversizedChip).toHaveStyle({
        backgroundColor: "var(--al-amber-bg)",
        color: "var(--al-amber-fg)",
      });
      expect(screen.getByTestId("journal-row-oc-loss-over")).toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-oc-win-1"),
      ).not.toBeInTheDocument();

      // 4. Switch to HKD (HK$) where oversized count === 0 -> amber tint cleanly removed
      fireEvent.click(screen.getByTestId("journal-currency-hkd"));
      expect(oversizedChip).toHaveTextContent("Oversized (>1.5%) 0");
      expect(oversizedChip.style.backgroundColor).toBe("");

      // 5. Return to All currency & All Outcomes -> plays tick and restores all 4 rows
      fireEvent.click(screen.getByTestId("journal-currency-all"));
      soundSpy.mockClear();
      fireEvent.click(allChip);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(allChip).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByTestId("journal-row-oc-win-1")).toBeInTheDocument();
      expect(screen.getByTestId("journal-row-oc-win-2")).toBeInTheDocument();
      expect(screen.getByTestId("journal-row-oc-loss-over")).toBeInTheDocument();
      expect(screen.getByTestId("journal-row-oc-plan")).toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("recovers from composed empty filter/search states in 1 click via journal-reset-search-filters (clearing search, outcome filter, and status filter)", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      addTradeJournalEntry({
        id: "rec-win",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 225,
        plannedRr: 2.5,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1.0,
        note: "Closed breakout",
        status: "hit_target",
      });

      addTradeJournalEntry({
        id: "rec-planned",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "AAPL",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 220,
        stopPrice: 210,
        targetPrice: 245,
        plannedRr: 2.5,
        shares: 20,
        lots: null,
        lotSize: null,
        notional: 4400,
        riskAmount: 200,
        riskPct: 1.0,
        note: "Planned setup",
        status: "planned",
      });

      render(<TradeJournalPanel />);

      // Compose Active status filter + Wins (+R) outcome filter + non-matching search query -> 0 visible rows
      fireEvent.click(screen.getByTestId("journal-filter-active"));
      fireEvent.click(screen.getByTestId("journal-outcome-wins"));
      fireEvent.change(screen.getByTestId("journal-search-input"), {
        target: { value: "nonexistent-ticker" },
      });

      expect(screen.getByTestId("journal-filter-empty")).toHaveTextContent(
        "No trade plans match your current search or outcome filter.",
      );
      const resetBtn = screen.getByTestId("journal-reset-search-filters");
      expect(resetBtn).toHaveTextContent("Reset search & filters");

      // 1-click Reset clears search, resets outcome filter to "all", AND resets status filter to "all"
      soundSpy.mockClear();
      fireEvent.click(resetBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");

      expect(screen.getByTestId("journal-search-input")).toHaveValue("");
      expect(screen.getByTestId("journal-outcome-all")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(screen.getByTestId("journal-filter-all")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(screen.getByTestId("journal-row-rec-win")).toBeInTheDocument();
      expect(screen.getByTestId("journal-row-rec-planned")).toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("renders journal-streak-strip cleanly and updates live across 1-click Hit +XR, Stopped -1R, Undo, oversized quick-toggle, and currency scope switches", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      // 1. Disciplined planned-only entry -> streak strip stays hidden (0 closed & 0 oversized)
      addTradeJournalEntry({
        id: "st-planned-ok",
        createdAt: "2026-12-17T08:00:00Z",
        ticker: "MSFT",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 400,
        stopPrice: 390,
        targetPrice: 420,
        plannedRr: 2.0,
        shares: 10,
        lots: null,
        lotSize: null,
        notional: 4000,
        riskAmount: 100,
        riskPct: 1.0,
        note: "Disciplined planned setup",
        status: "planned",
      });

      render(<TradeJournalPanel />);
      expect(
        screen.queryByTestId("journal-streak-strip"),
      ).not.toBeInTheDocument();

      // 2. Add 1 closed win + 2 open trades (one oversized >1.5%) + 1 closed HKD loss
      act(() => {
        addTradeJournalEntry({
          id: "st-win-1",
          createdAt: "2026-12-18T08:00:00Z",
          ticker: "NVDA",
          currencyPrefix: "$",
          direction: "LONG",
          stance: "BULLISH",
          entryPrice: 200,
          stopPrice: 190,
          targetPrice: 225,
          plannedRr: 2.5,
          shares: 25,
          lots: null,
          lotSize: null,
          notional: 5000,
          riskAmount: 250,
          riskPct: 1.0,
          note: "Initial win",
          status: "hit_target",
        });
        addTradeJournalEntry({
          id: "st-open-1",
          createdAt: "2026-12-19T08:00:00Z",
          ticker: "AAPL",
          currencyPrefix: "$",
          direction: "LONG",
          stance: "BULLISH",
          entryPrice: 220,
          stopPrice: 210,
          targetPrice: 245,
          plannedRr: 2.5,
          shares: 20,
          lots: null,
          lotSize: null,
          notional: 4400,
          riskAmount: 200,
          riskPct: 1.0,
          note: "Open USD breakout",
          status: "open",
        });
        addTradeJournalEntry({
          id: "st-open-over",
          createdAt: "2026-12-20T08:00:00Z",
          ticker: "TSLA",
          currencyPrefix: "$",
          direction: "LONG",
          stance: "NEUTRAL",
          entryPrice: 250,
          stopPrice: 240,
          targetPrice: 270,
          plannedRr: 2.0,
          shares: 40,
          lots: null,
          lotSize: null,
          notional: 10000,
          riskAmount: 400,
          riskPct: 2.2, // oversized
          note: "Open oversized trade",
          status: "open",
        });
        addTradeJournalEntry({
          id: "st-hk-loss",
          createdAt: "2026-12-17T10:00:00Z",
          ticker: "0700.HK",
          currencyPrefix: "HK$",
          direction: "LONG",
          stance: "NEUTRAL",
          entryPrice: 500,
          stopPrice: 490,
          targetPrice: 520,
          plannedRr: 2.0,
          shares: 100,
          lots: 1,
          lotSize: 100,
          notional: 50000,
          riskAmount: 1000,
          riskPct: 1.0,
          note: "Early HKEX stop",
          status: "stopped",
        });
      });

      await waitFor(() => {
        expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
      });

      // Under All scope: closed sequence oldest->newest is [0700.HK L, NVDA W] -> 1W Streak, Best: 1W, 4/5 sized <=1.5% (80%)
      const strip = screen.getByTestId("journal-streak-strip");
      expect(strip).toBeInTheDocument();
      const currentStreak = screen.getByTestId("journal-current-streak");
      expect(currentStreak).toHaveTextContent("1W Streak");
      expect(currentStreak).toHaveStyle({
        backgroundColor: "var(--al-green-bg)",
        color: "var(--al-green-fg)",
      });
      expect(screen.getByTestId("journal-best-streak")).toHaveTextContent(
        "Best: 1W",
      );
      expect(screen.getByTestId("journal-size-discipline")).toHaveTextContent(
        "Size Discipline: 4/5 sized ≤1.5% (80%)",
      );

      // Clicking oversized warning chip inside streak strip toggles Oversized (>1.5%) filter directly
      const oversizedToggle = screen.getByTestId("journal-streak-oversized-btn");
      expect(oversizedToggle).toHaveTextContent("1 oversized (>1.5%)");
      soundSpy.mockClear();
      fireEvent.click(oversizedToggle);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(screen.getByTestId("journal-outcome-oversized")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(screen.getByTestId("journal-row-st-open-over")).toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-st-open-1"),
      ).not.toBeInTheDocument();

      // Click again to toggle off
      fireEvent.click(oversizedToggle);
      expect(screen.getByTestId("journal-outcome-all")).toHaveAttribute(
        "aria-pressed",
        "true",
      );

      // 3. Click 1-click Hit +2.5R on AAPL -> live upgrades to 2W Streak & Best: 2W
      await act(async () => {
        fireEvent.click(screen.getByTestId("journal-quick-hit-st-open-1"));
      });
      expect(screen.getByTestId("journal-current-streak")).toHaveTextContent(
        "2W Streak",
      );
      expect(screen.getByTestId("journal-best-streak")).toHaveTextContent(
        "Best: 2W",
      );

      // 4. Click 1-click Stopped -1R on TSLA -> live flips to 1L Streak (calm amber) while preserving Best: 2W
      await act(async () => {
        fireEvent.click(screen.getByTestId("journal-quick-stop-st-open-over"));
      });
      const lossStreak = screen.getByTestId("journal-current-streak");
      expect(lossStreak).toHaveTextContent("1L Streak");
      expect(lossStreak).toHaveStyle({
        backgroundColor: "var(--al-amber-bg)",
        color: "var(--al-amber-fg)",
      });
      expect(screen.getByTestId("journal-best-streak")).toHaveTextContent(
        "Best: 2W",
      );

      // 5. Click Undo -> reverts TSLA back to open -> streak restores live to 2W Streak (emerald)
      await act(async () => {
        fireEvent.click(screen.getByTestId("journal-undo-btn"));
      });
      expect(screen.getByTestId("journal-current-streak")).toHaveTextContent(
        "2W Streak",
      );
      expect(screen.getByTestId("journal-current-streak")).toHaveStyle({
        backgroundColor: "var(--al-green-bg)",
        color: "var(--al-green-fg)",
      });

      // 6. Switch to HKD (HK$) scope -> 1 closed stop, 1/1 sized <=1.5% (100%), zero oversized toggle
      fireEvent.click(screen.getByTestId("journal-currency-hkd"));
      expect(screen.getByTestId("journal-current-streak")).toHaveTextContent(
        "1L Streak",
      );
      expect(screen.getByTestId("journal-best-streak")).toHaveTextContent(
        "Best: 0W",
      );
      expect(screen.getByTestId("journal-size-discipline")).toHaveTextContent(
        "Size Discipline: 1/1 sized ≤1.5% (100%)",
      );
      expect(
        screen.queryByTestId("journal-streak-oversized-btn"),
      ).not.toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("enforces zero .al-glass, museum-editorial solid surfaces, print:hidden on interactive filter controls, and mobile-safe wrapping across Cycle 87B additions", () => {
    addTradeJournalEntry({
      id: "craft-win",
      createdAt: "2026-12-18T08:00:00Z",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 225,
      plannedRr: 2.5,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 250,
      riskPct: 1.0,
      note: "Clean support hold",
      status: "hit_target",
    });

    addTradeJournalEntry({
      id: "craft-over",
      createdAt: "2026-12-19T08:00:00Z",
      ticker: "TSLA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "NEUTRAL",
      entryPrice: 250,
      stopPrice: 240,
      targetPrice: 275,
      plannedRr: 2.5,
      shares: 30,
      lots: null,
      lotSize: null,
      notional: 7500,
      riskAmount: 300,
      riskPct: 2.0,
      note: "Oversized setup",
      status: "stopped",
    });

    const { container } = render(<TradeJournalPanel />);

    // 100% zero .al-glass anywhere in the rendered TradeJournalPanel DOM
    expect(container.querySelector(".al-glass")).toBeNull();

    // Streak strip uses solid museum-editorial card surface & mobile-safe wrapping
    const streakStrip = screen.getByTestId("journal-streak-strip");
    expect(streakStrip.className).toContain("bg-[var(--al-surface-card)]");
    expect(streakStrip.className).toContain("border-[var(--al-outline)]");
    expect(streakStrip.className).toContain("flex-wrap");
    expect(streakStrip.className).toContain("min-w-0");
    expect(streakStrip.className).toContain("max-w-full");
    expect(streakStrip.className).not.toContain("al-glass");

    const streakOversizedBtn = screen.getByTestId("journal-streak-oversized-btn");
    expect(streakOversizedBtn.className).toContain("print:hidden");

    // Search & outcome filter row carries print:hidden, solid surface, and wrapping
    const searchRow = screen.getByTestId("journal-search-filter-row");
    expect(searchRow.className).toContain("print:hidden");
    expect(searchRow.className).toContain("bg-[var(--al-surface-card)]");
    expect(searchRow.className).toContain("flex-wrap");
    expect(searchRow.className).toContain("min-w-0");
    expect(searchRow.className).toContain("max-w-full");
    expect(searchRow.className).not.toContain("al-glass");

    const searchInput = screen.getByTestId("journal-search-input");
    expect(searchInput.className).toContain("print:hidden");
    expect(searchInput.className).toContain("min-w-0");

    const outcomeBar = screen.getByTestId("journal-outcome-filter-bar");
    expect(outcomeBar.className).toContain("print:hidden");
    expect(outcomeBar.className).toContain("flex-wrap");
    expect(outcomeBar.className).toContain("min-w-0");
    for (const id of ["all", "wins", "losses", "oversized"] as const) {
      const chip = screen.getByTestId(`journal-outcome-${id}`);
      expect(chip.className).toContain("print:hidden");
      expect(chip.className).toContain("whitespace-nowrap");
    }

    // Trigger empty search -> verify clear button & reset button also carry print:hidden
    fireEvent.change(searchInput, { target: { value: "no-match-xyz" } });
    expect(screen.getByTestId("journal-search-clear").className).toContain(
      "print:hidden",
    );
    expect(
      screen.getByTestId("journal-reset-search-filters").className,
    ).toContain("print:hidden");
  });

  it("renders size-discipline-only journal-streak-strip when oversized trades exist without closed trades, stays chronologically aligned with R-curve tie-breaks, and resets search/outcome state on Clear", () => {
    // 1. Chronological tie-break alignment with buildJournalCumulativeRSeries
    const tiedEntries: TradeJournalEntry[] = [
      makeStreakEntry({
        id: "z-win",
        ticker: "NVDA",
        createdAt: "2026-12-20T08:00:00Z",
        status: "hit_target",
        riskPct: 1.0,
      }),
      makeStreakEntry({
        id: "a-loss",
        ticker: "META",
        createdAt: "2026-12-20T08:00:00Z",
        status: "stopped",
        riskPct: 1.0,
      }),
    ];
    const rSeries = buildJournalCumulativeRSeries(tiedEntries);
    const streakFromTied = computeJournalStreakStats(tiedEntries);
    const lastCurvePoint = rSeries.points[rSeries.points.length - 1];
    expect(lastCurvePoint?.status).toBe("hit_target");
    expect(streakFromTied.currentStreakType).toBe("win");
    expect(streakFromTied.currentStreakCount).toBe(1);
    expect(streakFromTied.bestWinStreak).toBe(1);

    // 2. Oversized planned entry with 0 closed trades -> shows Size Discipline & oversized toggle, omits Current/Best Streak pills
    addTradeJournalEntry({
      id: "over-only-1",
      createdAt: "2026-12-21T08:00:00Z",
      ticker: "TSLA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 250,
      stopPrice: 240,
      targetPrice: 275,
      plannedRr: 2.5,
      shares: 40,
      lots: null,
      lotSize: null,
      notional: 10000,
      riskAmount: 400,
      riskPct: 2.0,
      note: "Oversized planned entry",
      status: "planned",
    });

    render(<TradeJournalPanel />);

    expect(screen.getByTestId("journal-streak-strip")).toBeInTheDocument();
    expect(
      screen.queryByTestId("journal-current-streak"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("journal-best-streak")).not.toBeInTheDocument();
    expect(screen.getByTestId("journal-size-discipline")).toHaveTextContent(
      "Size Discipline: 0/1 sized ≤1.5% (0%)",
    );
    expect(
      screen.getByTestId("journal-streak-oversized-btn"),
    ).toHaveTextContent("1 oversized (>1.5%)");

    // 3. Set active search + outcome filter, click Clear, then log a new entry -> stale filters do not hide the fresh entry
    fireEvent.change(screen.getByTestId("journal-search-input"), {
      target: { value: "tsla" },
    });
    fireEvent.click(screen.getByTestId("journal-outcome-oversized"));
    fireEvent.click(screen.getByTestId("journal-clear-btn"));
    expect(screen.getByTestId("journal-empty-state")).toBeInTheDocument();

    act(() => {
      addTradeJournalEntry({
        id: "fresh-after-clear",
        createdAt: "2026-12-22T08:00:00Z",
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 225,
        plannedRr: 2.5,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1.0,
        note: "Fresh disciplined setup",
        status: "planned",
      });
    });

    expect(screen.getByTestId("journal-search-input")).toHaveValue("");
    expect(screen.getByTestId("journal-outcome-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByTestId("journal-row-fresh-after-clear"),
    ).toBeInTheDocument();
  });
});

// ── Cycle 99 Track 99A: Quick Manual Trade Entry Modal & Pure Normalizer ─────

describe("Cycle 99A: normalizeManualTradeInput pure helper", () => {
  it("smart-normalizes HKEX numeric codes and US exchange-prefixed tickers with exact sizing & risk cap math", () => {
    // 1. Bare numeric HKEX code "700" -> "0700.HK" with HK$ & 100-share board lot
    const hkBare = normalizeManualTradeInput({
      ticker: "700",
      direction: "LONG",
      shares: "100",
      entryPrice: "500",
      stopPrice: "480",
      targetPrice: "560",
      status: "open",
      lesson: "  Futu fill at 20d SMA support  ",
      accountSize: 250_000,
    });

    expect(hkBare.valid).toBe(true);
    expect(hkBare.errors).toEqual([]);
    expect(hkBare.error).toBeNull();
    expect(hkBare.ticker).toBe("0700.HK");
    expect(hkBare.currencyPrefix).toBe("HK$");
    expect(hkBare.isHk).toBe(true);
    expect(hkBare.direction).toBe("LONG");
    expect(hkBare.status).toBe("open");
    expect(hkBare.shares).toBe(100);
    expect(hkBare.notional).toBe(50_000);
    expect(hkBare.riskPerShare).toBe(20);
    expect(hkBare.rewardPerShare).toBe(60);
    expect(hkBare.maxLoss).toBe(2_000);
    expect(hkBare.rewardTarget).toBe(6_000);
    expect(hkBare.rrRatio).toBe(3);
    expect(hkBare.actualRiskPct).toBe(0.8);
    expect(hkBare.exceededRiskCap).toBe(false);
    expect(hkBare.lotSize).toBe(100);
    expect(hkBare.lots).toBe(1);
    expect(hkBare.lesson).toBe("Futu fill at 20d SMA support");

    // 2. 5-digit padded HKEX "00700", lowercase "0700.hk", "HK.00700", "5" -> "0005.HK"
    for (const rawSym of ["00700", "0700.hk", "HK.00700", "HKEX:700"]) {
      const res = normalizeManualTradeInput({
        ticker: rawSym,
        shares: 200,
        entryPrice: 520,
        stopPrice: 500,
        targetPrice: 560,
      });
      expect(res.valid).toBe(true);
      expect(res.ticker).toBe("0700.HK");
      expect(res.currencyPrefix).toBe("HK$");
      expect(res.lots).toBe(2);
      expect(res.lotSize).toBe(100);
    }

    const hsbc = normalizeManualTradeInput({
      ticker: "5",
      shares: 400,
      entryPrice: 70,
      stopPrice: 66,
      targetPrice: 82,
    });
    expect(hsbc.valid).toBe(true);
    expect(hsbc.ticker).toBe("0005.HK");
    expect(hsbc.currencyPrefix).toBe("HK$");
    expect(hsbc.lotSize).toBe(400);
    expect(hsbc.lots).toBe(1);

    // 3. Lowercase US ticker "nvda" and exchange-prefixed "US.AAPL"
    const nvda = normalizeManualTradeInput({
      ticker: "nvda",
      shares: 25,
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 225,
      accountSize: 25_000,
    });
    expect(nvda.valid).toBe(true);
    expect(nvda.ticker).toBe("NVDA");
    expect(nvda.currencyPrefix).toBe("$");
    expect(nvda.isHk).toBe(false);
    expect(nvda.lotSize).toBeNull();
    expect(nvda.lots).toBeNull();
    expect(nvda.riskPerShare).toBe(10);
    expect(nvda.maxLoss).toBe(250);
    expect(nvda.rewardTarget).toBe(625);
    expect(nvda.rrRatio).toBe(2.5);
    expect(nvda.actualRiskPct).toBe(1);
    expect(nvda.exceededRiskCap).toBe(false);

    const aapl = normalizeManualTradeInput({
      ticker: "US.AAPL",
      shares: 10,
      entryPrice: 220,
      stopPrice: 210,
      targetPrice: 240,
    });
    expect(aapl.valid).toBe(true);
    expect(aapl.ticker).toBe("AAPL");
    expect(aapl.currencyPrefix).toBe("$");
    expect(aapl.actualRiskPct).toBeNull();
    expect(aapl.exceededRiskCap).toBe(false);
  });

  it("validates SHORT directional geometry (target < entry < stop) and enforces 1.5% risk cap boundary", () => {
    const shortValid = normalizeManualTradeInput({
      ticker: "TSLA",
      direction: "SHORT",
      shares: 40,
      entryPrice: 250,
      stopPrice: 260,
      targetPrice: 220,
      accountSize: 25_000,
    });

    expect(shortValid.valid).toBe(true);
    expect(shortValid.direction).toBe("SHORT");
    expect(shortValid.riskPerShare).toBe(10);
    expect(shortValid.rewardPerShare).toBe(30);
    expect(shortValid.maxLoss).toBe(400);
    expect(shortValid.rewardTarget).toBe(1_200);
    expect(shortValid.rrRatio).toBe(3);
    // 400 / 25000 = 1.6% > 1.5% cap
    expect(shortValid.actualRiskPct).toBe(1.6);
    expect(shortValid.exceededRiskCap).toBe(true);

    // Exact 1.5% boundary -> NOT exceeded (375 / 25000 = 1.5%)
    const atBoundary = normalizeManualTradeInput({
      ticker: "TSLA",
      direction: "SHORT",
      shares: 37.5,
      entryPrice: 250,
      stopPrice: 260,
      targetPrice: 220,
      accountSize: 25_000,
    });
    expect(atBoundary.actualRiskPct).toBe(1.5);
    expect(atBoundary.exceededRiskCap).toBe(false);
  });

  it("returns clean validation error strings for invalid tickers, non-positive numbers, and broken LONG/SHORT geometry", () => {
    // Empty / invalid ticker & zero/negative numbers
    const emptyInvalid = normalizeManualTradeInput({
      ticker: "   ",
      shares: 0,
      entryPrice: -10,
      stopPrice: Number.NaN,
      targetPrice: Number.POSITIVE_INFINITY,
    });
    expect(emptyInvalid.valid).toBe(false);
    expect(emptyInvalid.errors).toEqual([
      "Enter a valid ticker symbol (e.g. 0700.HK, 700, or NVDA).",
      "Shares must be greater than 0.",
      "Entry price must be greater than 0.",
      "Stop loss must be greater than 0.",
      "Target price must be greater than 0.",
    ]);
    expect(emptyInvalid.error).toBe(
      "Enter a valid ticker symbol (e.g. 0700.HK, 700, or NVDA).",
    );

    // LONG geometry violations: stop >= entry and target <= entry
    const badLong = normalizeManualTradeInput({
      ticker: "NVDA",
      direction: "LONG",
      shares: 10,
      entryPrice: 200,
      stopPrice: 205,
      targetPrice: 195,
    });
    expect(badLong.valid).toBe(false);
    expect(badLong.errors).toContain(
      "For LONG trades, stop loss must be below entry price.",
    );
    expect(badLong.errors).toContain(
      "For LONG trades, target price must be above entry price.",
    );
    expect(badLong.riskPerShare).toBeNull();
    expect(badLong.maxLoss).toBeNull();
    expect(badLong.rewardTarget).toBeNull();
    expect(badLong.rrRatio).toBeNull();

    // SHORT geometry violations: stop <= entry and target >= entry
    const badShort = normalizeManualTradeInput({
      ticker: "TSLA",
      direction: "SHORT",
      shares: 10,
      entryPrice: 200,
      stopPrice: 195,
      targetPrice: 210,
    });
    expect(badShort.valid).toBe(false);
    expect(badShort.errors).toContain(
      "For SHORT trades, stop loss must be above entry price.",
    );
    expect(badShort.errors).toContain(
      "For SHORT trades, target price must be below entry price.",
    );
    expect(badShort.rrRatio).toBeNull();

    // Lesson trimmed & capped at 160 chars
    const longLesson = normalizeManualTradeInput({
      ticker: "AAPL",
      shares: 10,
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 220,
      lesson: "x".repeat(220),
    });
    expect(longLesson.valid).toBe(true);
    expect(longLesson.lesson).toHaveLength(160);
  });
});

describe("Cycle 99A: TradeJournalPanel Quick Manual Trade Entry modal", () => {
  it("opens from an empty journal, enforces 100% solid opaque styling (zero .al-glass / zero backdrop-blur), shows live R:R preview & geometry validation, logs 700 -> 0700.HK with lesson, persists & plays complete sound", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { container } = render(<TradeJournalPanel />);

      // Empty state initially; + Log Trade button is enabled right in the header
      expect(screen.getByTestId("journal-empty-state")).toBeInTheDocument();
      const logBtn = screen.getByTestId("journal-manual-log-btn");
      expect(logBtn).not.toBeDisabled();
      expect(logBtn.className).toContain("print:hidden");

      // Open modal from empty state
      fireEvent.click(logBtn);
      const modal = screen.getByTestId("journal-manual-log-modal");
      expect(modal).toBeInTheDocument();
      expect(modal).toHaveAttribute("role", "dialog");
      expect(modal).toHaveAttribute("aria-modal", "true");

      // Solid opaque surface invariants: zero .al-glass, zero backdrop-blur, z-[75], isolation: isolate
      expect(modal.className).toContain("bg-white");
      expect(modal.className).toContain("dark:bg-[#161e2e]");
      expect(modal.className).not.toContain("al-glass");
      expect(modal.className).not.toContain("backdrop-blur");
      expect(modal.style.isolation).toBe("isolate");
      expect(modal.parentElement?.className).toContain("z-[75]");

      const backdrop = screen.getByTestId("journal-manual-log-backdrop");
      expect(backdrop.className).not.toContain("backdrop-blur");
      expect(document.body.querySelector(".al-glass")).toBeNull();
      expect(container.querySelector(".al-glass")).toBeNull();

      // Verify explicit high-contrast brushed-gold active styling on LONG / SHORT direction toggle
      const longBtn = screen.getByTestId("journal-manual-direction-long");
      const shortBtn = screen.getByTestId("journal-manual-direction-short");
      expect(longBtn).toHaveAttribute("aria-pressed", "true");
      expect(longBtn.className).toContain("border-[var(--al-gold)]");
      expect(longBtn.className).toContain("bg-[#fef9eb]");
      expect(longBtn.className).toContain("text-[#7c5a00]");
      expect(longBtn.className).toContain("dark:bg-[#241d0c]");
      expect(longBtn.className).toContain("dark:text-[#f5d57a]");
      expect(longBtn.className).not.toContain("al-chip-btn");
      expect(shortBtn).toHaveAttribute("aria-pressed", "false");

      // Enter HKEX numeric shorthand "700" + invalid LONG stop above entry -> inline error appears live
      fireEvent.change(screen.getByTestId("journal-manual-ticker"), {
        target: { value: "700" },
      });
      fireEvent.change(screen.getByTestId("journal-manual-shares"), {
        target: { value: "100" },
      });
      fireEvent.change(screen.getByTestId("journal-manual-entry"), {
        target: { value: "500" },
      });
      fireEvent.change(screen.getByTestId("journal-manual-stop"), {
        target: { value: "515" },
      });
      fireEvent.change(screen.getByTestId("journal-manual-target"), {
        target: { value: "560" },
      });

      const preview = screen.getByTestId("journal-manual-preview");
      expect(preview).toHaveTextContent("HKEX · HK$");
      expect(preview).toHaveTextContent("1 lot × 100");
      expect(screen.getByTestId("journal-manual-detected-ticker")).toHaveTextContent(
        "0700.HK · HK$",
      );
      expect(screen.getByTestId("journal-manual-error")).toHaveTextContent(
        "For LONG trades, stop loss must be below entry price.",
      );

      // Attempting submit with invalid geometry keeps modal open & writes nothing
      fireEvent.click(screen.getByTestId("journal-manual-submit-btn"));
      expect(screen.getByTestId("journal-manual-log-modal")).toBeInTheDocument();
      expect(readTradeJournal()).toHaveLength(0);

      // Fix stop to 480 -> inline error disappears & live R:R preview updates to -HK$2,000 / +HK$6,000 / 3.0:1
      fireEvent.change(screen.getByTestId("journal-manual-stop"), {
        target: { value: "480" },
      });
      expect(
        screen.queryByTestId("journal-manual-error"),
      ).not.toBeInTheDocument();
      expect(preview).toHaveTextContent("-HK$2,000");
      expect(preview).toHaveTextContent("+HK$6,000");
      expect(preview).toHaveTextContent("3.0:1");

      // Select status "Hit Target (+R)" and add a post-trade lesson
      fireEvent.change(screen.getByTestId("journal-manual-status"), {
        target: { value: "hit_target" },
      });
      fireEvent.change(screen.getByTestId("journal-manual-lesson"), {
        target: { value: "Executed on Futu after 20d SMA reclaim" },
      });

      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("journal-manual-submit-btn"));

      // Modal closes, plays "complete" sound, persists normalized entry + lesson
      expect(
        screen.queryByTestId("journal-manual-log-modal"),
      ).not.toBeInTheDocument();
      expect(soundSpy).toHaveBeenCalledWith("complete");

      const persisted = readTradeJournal();
      expect(persisted).toHaveLength(1);
      expect(persisted[0]).toMatchObject({
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 500,
        stopPrice: 480,
        targetPrice: 560,
        plannedRr: 3,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 50_000,
        riskAmount: 2_000,
        riskPct: 0.8,
        status: "hit_target",
        lesson: "Executed on Futu after 20d SMA reclaim",
      });

      // Journal UI immediately updates: empty state gone, row & KPIs rendered
      expect(
        screen.queryByTestId("journal-empty-state"),
      ).not.toBeInTheDocument();
      expect(
        screen.getByTestId(`journal-row-${persisted[0].id}`),
      ).toHaveTextContent("0700.HK");
      expect(
        screen.getByTestId(`journal-lesson-input-${persisted[0].id}`),
      ).toHaveValue("Executed on Futu after 20d SMA reclaim");
      expect(screen.getByTestId("journal-kpi-total")).toHaveTextContent("1");
      expect(screen.getByTestId("journal-kpi-avg-rr")).toHaveTextContent(
        "3.0:1",
      );
      expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent(
        "100%",
      );
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("opens from a populated journal, updates R-curve, streak, and Edge Autopsy live after logging a SHORT trade, and closes cleanly on Escape and backdrop click", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      // Seed 1 closed LONG win so logging a 2nd closed trade activates R-curve + Edge Autopsy
      addTradeJournalEntry({
        id: "seed-closed-1",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 225,
        plannedRr: 2.5,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1.0,
        note: "Seeded winner",
        status: "hit_target",
      });

      render(<TradeJournalPanel />);

      // Before 2nd closed trade: R-curve and Edge Autopsy are absent
      expect(screen.queryByTestId("journal-r-curve")).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-edge-autopsy"),
      ).not.toBeInTheDocument();

      // 1. Open modal -> Escape closes cleanly
      fireEvent.click(screen.getByTestId("journal-manual-log-btn"));
      expect(screen.getByTestId("journal-manual-log-modal")).toBeInTheDocument();
      fireEvent.keyDown(window, { key: "Escape" });
      expect(
        screen.queryByTestId("journal-manual-log-modal"),
      ).not.toBeInTheDocument();

      // 2. Open modal -> backdrop click closes cleanly
      fireEvent.click(screen.getByTestId("journal-manual-log-btn"));
      expect(screen.getByTestId("journal-manual-log-modal")).toBeInTheDocument();
      fireEvent.click(screen.getByTestId("journal-manual-log-backdrop"));
      expect(
        screen.queryByTestId("journal-manual-log-modal"),
      ).not.toBeInTheDocument();

      // 3. Re-open modal and log a SHORT US trade (US.AAPL -> AAPL) as Stopped (-1R)
      fireEvent.click(screen.getByTestId("journal-manual-log-btn"));
      fireEvent.click(screen.getByTestId("journal-manual-direction-short"));
      expect(
        screen.getByTestId("journal-manual-direction-short"),
      ).toHaveAttribute("aria-pressed", "true");
      expect(
        screen.getByTestId("journal-manual-direction-short").className,
      ).toContain("bg-[#fef9eb]");

      fireEvent.change(screen.getByTestId("journal-manual-ticker"), {
        target: { value: "US.AAPL" },
      });
      fireEvent.change(screen.getByTestId("journal-manual-shares"), {
        target: { value: "50" },
      });
      fireEvent.change(screen.getByTestId("journal-manual-entry"), {
        target: { value: "220" },
      });
      fireEvent.change(screen.getByTestId("journal-manual-stop"), {
        target: { value: "230" },
      });
      fireEvent.change(screen.getByTestId("journal-manual-target"), {
        target: { value: "200" },
      });
      fireEvent.change(screen.getByTestId("journal-manual-status"), {
        target: { value: "stopped" },
      });
      fireEvent.change(screen.getByTestId("journal-manual-lesson"), {
        target: { value: "Avoid shorting into pre-market gap strength" },
      });

      // Max risk = 50 * 10 = $500 on default $25,000 US account = 2.0% -> >1.5% cap warning!
      const preview = screen.getByTestId("journal-manual-preview");
      expect(preview).toHaveTextContent("-$500");
      expect(preview).toHaveTextContent("+$1,000");
      expect(preview).toHaveTextContent("2.0:1");
      expect(
        screen.getByTestId("journal-manual-risk-cap-warning"),
      ).toHaveTextContent(">1.5% cap");

      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("journal-manual-submit-btn"));
      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(
        screen.queryByTestId("journal-manual-log-modal"),
      ).not.toBeInTheDocument();

      // Immediately updates journal list, R-curve, streak strip, and Edge Autopsy!
      const persisted = readTradeJournal();
      expect(persisted).toHaveLength(2);
      expect(persisted[0]).toMatchObject({
        ticker: "AAPL",
        currencyPrefix: "$",
        direction: "SHORT",
        status: "stopped",
        riskAmount: 500,
        riskPct: 2,
        lesson: "Avoid shorting into pre-market gap strength",
      });

      expect(screen.getByTestId("journal-r-curve")).toBeInTheDocument();
      expect(screen.getByTestId("journal-r-curve-net")).toHaveTextContent(
        "+1.50R",
      );
      expect(screen.getByTestId("journal-streak-strip")).toBeInTheDocument();
      expect(screen.getByTestId("journal-current-streak")).toHaveTextContent(
        "1L Streak",
      );
      expect(
        screen.getByTestId("journal-streak-oversized-btn"),
      ).toHaveTextContent("1 oversized (>1.5%)");
      expect(screen.getByTestId("journal-edge-autopsy")).toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });
});

// ── Cycle 116B: Edge Autopsy 1-Click Copy (.md) & 0.5% Defensive Risk Cap ───

describe("Cycle 116B: Edge Autopsy 1-Click Copy (.md) & 0.5% Defensive Risk Cap", () => {
  function seedLeakJournalEntries() {
    addTradeJournalEntry({
      id: "c116b-hk-win",
      createdAt: "2026-12-18T08:00:00Z",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 500,
      stopPrice: 490,
      targetPrice: 525,
      plannedRr: 2.5,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 50_000,
      riskAmount: 1_000,
      riskPct: 1.0,
      note: "Disciplined HKEX winner",
      status: "hit_target",
    });

    addTradeJournalEntry({
      id: "c116b-us-leak",
      createdAt: "2026-12-19T08:00:00Z",
      ticker: "TSLA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "NEUTRAL",
      entryPrice: 250,
      stopPrice: 240,
      targetPrice: 275,
      plannedRr: 2.5,
      shares: 50,
      lots: null,
      lotSize: null,
      notional: 12_500,
      riskAmount: 500,
      riskPct: 2.0, // >1.5% oversized risk leak + US market leak
      note: "Oversized US stop",
      status: "stopped",
    });
  }

  function seedCleanGradeAEntries() {
    addTradeJournalEntry({
      id: "c116b-clean-1",
      createdAt: "2026-12-18T08:00:00Z",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 225,
      plannedRr: 2.5,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 5_000,
      riskAmount: 250,
      riskPct: 1.0,
      note: "Clean support breakout",
      status: "hit_target",
    });

    addTradeJournalEntry({
      id: "c116b-clean-2",
      createdAt: "2026-12-19T08:00:00Z",
      ticker: "AAPL",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 220,
      stopPrice: 210,
      targetPrice: 245,
      plannedRr: 2.5,
      shares: 20,
      lots: null,
      lotSize: null,
      notional: 4_400,
      riskAmount: 200,
      riskPct: 0.8,
      note: "Disciplined pullback win",
      status: "hit_target",
    });
  }

  it("buildJournalEdgeAutopsyMarkdown formats heading (with & without scopeLabel), closed count, and EDGE/LEAK/RULE prescription bullets", () => {
    const sampleSummary: JournalEdgeAutopsySummary = {
      closedCount: 5,
      edgeGrade: "B",
      insights: [
        {
          id: "risk-sizing",
          kind: "leak",
          title: "Oversized Risk Leak",
          metric: ">1.5% risk -1.0R vs ≤1.0% +2.5R",
          prescription:
            "Trades risking >1.5% avg -1.0R — cap per-trade risk at 1.0%.",
        },
        {
          id: "market-edge",
          kind: "strength",
          title: "HKEX Edge",
          metric: "HKEX +2.5R (100%) vs US +0.5R (50%)",
          prescription:
            "Press HKEX setups as primary edge while refining US entries.",
        },
        {
          id: "asymmetry-discipline",
          kind: "rule",
          title: "Raise Minimum R:R Floor",
          metric: "Avg planned R:R 1.6:1 · Exp +0.4R",
          prescription:
            "Avg planned R:R 1.6:1 — require ≥2.0:1 setups before entry.",
        },
      ],
    };

    const baseMd = buildJournalEdgeAutopsyMarkdown(sampleSummary);
    expect(baseMd).toBe(
      [
        "# Personal Edge & Mistake Autopsy Coach — Grade B",
        "",
        "Based on 5 closed trades",
        "",
        "- **[LEAK] Oversized Risk Leak** (>1.5% risk -1.0R vs ≤1.0% +2.5R) — Prescription: Trades risking >1.5% avg -1.0R — cap per-trade risk at 1.0%.",
        "- **[EDGE] HKEX Edge** (HKEX +2.5R (100%) vs US +0.5R (50%)) — Prescription: Press HKEX setups as primary edge while refining US entries.",
        "- **[RULE] Raise Minimum R:R Floor** (Avg planned R:R 1.6:1 · Exp +0.4R) — Prescription: Avg planned R:R 1.6:1 — require ≥2.0:1 setups before entry.",
      ].join("\n"),
    );

    const scopedMd = buildJournalEdgeAutopsyMarkdown(sampleSummary, "HKEX");
    expect(scopedMd.split("\n")[0]).toBe(
      "# Personal Edge & Mistake Autopsy Coach — Grade B (HKEX)",
    );
    expect(scopedMd).toContain("Based on 5 closed trades");

    // Whitespace-only scopeLabel is ignored cleanly
    const blankScopeMd = buildJournalEdgeAutopsyMarkdown(sampleSummary, "   ");
    expect(blankScopeMd.split("\n")[0]).toBe(
      "# Personal Edge & Mistake Autopsy Coach — Grade B",
    );
  });

  it("journal-copy-autopsy-btn copies coaching Markdown, plays tick, shows Check + Copied with zero duplicate checkmark, and resets after 1800ms", async () => {
    const originalClipboard = navigator.clipboard;
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      vi.useFakeTimers();
      seedLeakJournalEntries();

      render(<TradeJournalPanel />);
      const copyBtn = screen.getByTestId("journal-copy-autopsy-btn");
      expect(copyBtn).toHaveTextContent("Copy Autopsy");
      expect(copyBtn.className).toContain("print:hidden");

      const expectedSummary = computeJournalEdgeAutopsy(readTradeJournal());
      expect(expectedSummary).not.toBeNull();

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(writeTextMock.mock.calls[0]?.[0]).toBe(
        buildJournalEdgeAutopsyMarkdown(expectedSummary!),
      );

      // Flips to <Check /> icon + "Copied" with ZERO duplicate "✓ " text prefix
      expect(copyBtn).toHaveTextContent("Copied");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      // Still "Copied" just before 1800ms
      act(() => {
        vi.advanceTimersByTime(1750);
      });
      expect(copyBtn).toHaveTextContent("Copied");

      // Resets cleanly after 1800ms
      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(copyBtn).toHaveTextContent("Copy Autopsy");
    } finally {
      vi.useRealTimers();
      soundSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("journal-copy-autopsy-btn clears pending 1800ms timeout cleanly on unmount", async () => {
    const originalClipboard = navigator.clipboard;
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      vi.useFakeTimers();
      const setTimeoutSpy = vi.spyOn(window, "setTimeout");
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      seedLeakJournalEntries();
      const { unmount } = render(<TradeJournalPanel />);

      setTimeoutSpy.mockClear();
      const copyBtn = screen.getByTestId("journal-copy-autopsy-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("Copied");

      const timerIdx = setTimeoutSpy.mock.calls.findIndex(
        (call) => call[1] === 1800,
      );
      expect(timerIdx).toBeGreaterThanOrEqual(0);
      const pendingTimerId = setTimeoutSpy.mock.results[timerIdx]?.value;
      expect(pendingTimerId).toBeDefined();

      clearTimeoutSpy.mockClear();
      unmount();

      expect(clearTimeoutSpy).toHaveBeenCalledWith(pendingTimerId);

      act(() => {
        vi.advanceTimersByTime(2000);
      });
      setTimeoutSpy.mockRestore();
      clearTimeoutSpy.mockRestore();
    } finally {
      vi.useRealTimers();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("journal-apply-defensive-risk-btn renders when a leak exists & defaultRiskPct > 0.5, tightens risk-profile-store to 0.5, plays complete, and flips live to journal-defensive-cap-active", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      savePersonalRiskProfile({
        usAccountUsd: 50_000,
        hkAccountHkd: 400_000,
        defaultRiskPct: 1.5,
        maxSingleNameCapPct: 25,
        preferredBroker: "IBKR",
      });
      seedLeakJournalEntries();

      render(<TradeJournalPanel />);

      const applyBtn = screen.getByTestId("journal-apply-defensive-risk-btn");
      expect(applyBtn).toHaveTextContent("Apply 0.5% Defensive Cap");
      expect(applyBtn.className).toContain("print:hidden");
      expect(applyBtn.className).toContain("border-[var(--al-gold)]");
      expect(applyBtn.className).toContain("bg-[#fef9eb]");
      expect(applyBtn.className).toContain("text-[#7c5a00]");
      expect(applyBtn.className).toContain("dark:bg-[#241d0c]");
      expect(applyBtn.className).toContain("dark:text-[#f5d57a]");
      expect(
        screen.queryByTestId("journal-defensive-cap-active"),
      ).not.toBeInTheDocument();

      fireEvent.click(applyBtn);

      expect(soundSpy).toHaveBeenCalledWith("complete");

      const updatedProfile = readPersonalRiskProfile();
      expect(updatedProfile).toMatchObject({
        usAccountUsd: 50_000,
        hkAccountHkd: 400_000,
        defaultRiskPct: 0.5,
        maxSingleNameCapPct: 25,
        preferredBroker: "IBKR",
        customized: true,
      });

      expect(
        screen.queryByTestId("journal-apply-defensive-risk-btn"),
      ).not.toBeInTheDocument();

      const activePill = screen.getByTestId("journal-defensive-cap-active");
      expect(activePill).toHaveTextContent("0.5% Defensive Cap Active");
      expect(activePill.textContent).not.toContain("✓");
      expect(activePill.querySelector("svg")).not.toBeNull();
      expect(activePill.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(activePill.style.color).toBe("var(--al-green-fg)");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("renders journal-defensive-cap-active immediately when a leak exists & defaultRiskPct <= 0.5 and syncs live on external risk profile changes", () => {
    savePersonalRiskProfile({ defaultRiskPct: 0.5 });
    seedLeakJournalEntries();

    render(<TradeJournalPanel />);

    expect(
      screen.queryByTestId("journal-apply-defensive-risk-btn"),
    ).not.toBeInTheDocument();
    const activePill = screen.getByTestId("journal-defensive-cap-active");
    expect(activePill).toHaveTextContent("0.5% Defensive Cap Active");
    expect(activePill.textContent).not.toContain("✓");

    // 0.25% floor stays in active defensive cap state
    act(() => {
      savePersonalRiskProfile({ defaultRiskPct: 0.25 });
    });
    expect(
      screen.getByTestId("journal-defensive-cap-active"),
    ).toBeInTheDocument();

    // Raising defaultRiskPct back above 0.5% flips live back to the brushed-gold action button
    act(() => {
      savePersonalRiskProfile({ defaultRiskPct: 1.0 });
    });
    expect(
      screen.queryByTestId("journal-defensive-cap-active"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("journal-apply-defensive-risk-btn"),
    ).toHaveTextContent("Apply 0.5% Defensive Cap");
  });

  it("hides defensive cap action & pill when edgeAutopsy has zero leaks (Grade A clean edge) while keeping Copy Autopsy available", () => {
    savePersonalRiskProfile({ defaultRiskPct: 1.0 });
    seedCleanGradeAEntries();

    render(<TradeJournalPanel />);

    expect(screen.getByTestId("journal-edge-autopsy")).toBeInTheDocument();
    expect(screen.getByTestId("journal-edge-grade")).toHaveTextContent(
      "Discipline Grade A",
    );
    expect(screen.getByTestId("journal-copy-autopsy-btn")).toBeInTheDocument();
    expect(
      screen.queryByTestId("journal-apply-defensive-risk-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("journal-defensive-cap-active"),
    ).not.toBeInTheDocument();

    // Even when risk is already <= 0.5%, clean Grade A edge with zero leaks stays uncluttered
    act(() => {
      savePersonalRiskProfile({ defaultRiskPct: 0.5 });
    });
    expect(
      screen.queryByTestId("journal-apply-defensive-risk-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("journal-defensive-cap-active"),
    ).not.toBeInTheDocument();
  });

  it("enforces zero .al-glass tokens and mobile-safe wrapping across JournalEdgeAutopsyCard controls in both action and active-cap states", () => {
    seedLeakJournalEntries();

    const { container } = render(<TradeJournalPanel />);

    expect(container.querySelector(".al-glass")).toBeNull();

    const autopsy = screen.getByTestId("journal-edge-autopsy");
    expect(autopsy.className).toContain("min-w-0");
    expect(autopsy.className).toContain("max-w-full");
    expect(autopsy.className).not.toContain("al-glass");

    const applyBtn = screen.getByTestId("journal-apply-defensive-risk-btn");
    const copyBtn = screen.getByTestId("journal-copy-autopsy-btn");
    expect(applyBtn.parentElement?.className).toContain("flex-wrap");
    expect(applyBtn.parentElement?.className).toContain("min-w-0");
    expect(applyBtn.parentElement?.className).toContain("max-w-full");
    expect(applyBtn.className).toContain("max-w-full");
    expect(applyBtn.className).toContain("print:hidden");
    expect(applyBtn.className).not.toContain("al-glass");
    expect(copyBtn.className).toContain("max-w-full");
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn.className).not.toContain("al-glass");

    fireEvent.click(applyBtn);

    expect(container.querySelector(".al-glass")).toBeNull();
    const activePill = screen.getByTestId("journal-defensive-cap-active");
    expect(activePill.className).toContain("max-w-full");
    expect(activePill.className).not.toContain("al-glass");
  });
});

// ── Cycle 124B: 1-Click Hide $ Privacy Mask & Masked Markdown Brief ─────────

describe("Cycle 124B: 1-Click Hide $ Privacy Mask & Masked Markdown Brief", () => {
  function makePrivacyTestEntries(): TradeJournalEntry[] {
    return [
      {
        id: "c124b-nvda-open",
        createdAt: "2026-12-20T08:00:00Z",
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 225,
        plannedRr: 2.5,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1,
        note: "Open USD breakout",
        lesson: "Waited for 20d SMA | kept hard stop",
        status: "open",
      },
      {
        id: "c124b-hk-win",
        createdAt: "2026-12-19T08:00:00Z",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 520,
        stopPrice: 510,
        targetPrice: 545,
        plannedRr: 2.5,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 52000,
        riskAmount: 1000,
        riskPct: 1,
        note: "HKEX disciplined breakout",
        lesson: "Held full target | zero early trim",
        status: "hit_target",
      },
      {
        id: "c124b-tsla-stop",
        createdAt: "2026-12-18T08:00:00Z",
        ticker: "TSLA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "NEUTRAL",
        entryPrice: 280,
        stopPrice: 270,
        targetPrice: 305,
        plannedRr: 2.5,
        shares: 50,
        lots: null,
        lotSize: null,
        notional: 14000,
        riskAmount: 500,
        riskPct: 2,
        note: "Oversized US entry",
        lesson: "Cut cleanly at stop | cap risk at 1%",
        status: "stopped",
      },
    ];
  }

  function mockMixedOpenQuotesAndFx() {
    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
      if (market === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1766200000,
          count: 1,
          rows: [
            {
              ticker: "0700.HK",
              sectors: ["hk_tech"],
              price: 497, // (497 - 500) * 200 = -HK$600.00 (-0.6%)
              change_1d_pct: -0.6,
              change_1w_pct: -1.1,
              volume: 12000000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "US Equities", currency: "USD" },
        scanned_at: 1766200000,
        count: 1,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["ai_semiconductors"],
            price: 148, // (148 - 140) * 40 = +$320.00 (+5.7%)
            change_1d_pct: 2.1,
            change_1w_pct: 5.7,
            volume: 45000000,
            error: null,
          },
        ],
      };
    });

    vi.mocked(api.fetchMarketFx).mockResolvedValue({
      pair: "USDHKD",
      rate: 7.8,
      inverse_rate: 0.1282,
      as_of: "2026-12-24T00:00:00Z",
      source: "yfinance",
      cached: false,
    });
  }

  function seedMixedOpenPositions() {
    addTradeJournalEntry({
      id: "c124b-mix-usd",
      createdAt: "2026-12-20T09:00:00Z",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 140,
      stopPrice: 130,
      targetPrice: 160,
      plannedRr: 2,
      shares: 40,
      lots: null,
      lotSize: null,
      notional: 5600,
      riskAmount: 400,
      riskPct: 1,
      note: "Open USD NVDA",
      status: "open",
    });

    addTradeJournalEntry({
      id: "c124b-mix-hk",
      createdAt: "2026-12-20T09:05:00Z",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 500,
      stopPrice: 495,
      targetPrice: 525,
      plannedRr: 5,
      shares: 200,
      lots: 2,
      lotSize: 100,
      notional: 100000,
      riskAmount: 1000,
      riskPct: 0.5,
      note: "Open HKEX 2-lot",
      status: "open",
    });
  }

  it("buildTradeJournalBriefMarkdown with hideMoney: true masks dollar notional, max risk, and open P&L to [Hidden] while preserving prices, shares, R-multiples, win rate, expectancy, Edge Autopsy, and lessons", () => {
    const entries = makePrivacyTestEntries();
    const masked = buildTradeJournalBriefMarkdown(entries, {
      currencyFilter: "all",
      statusFilter: "all",
      livePricesByTicker: { NVDA: 214 }, // +$350.00 (+7.0%) · +1.4R
      now: new Date("2026-12-24T00:00:00Z"),
      hideMoney: true,
    });

    expect(masked).toContain(
      "| Dollar Sizing & P&L | [Hidden] (Privacy Mask Active) |",
    );
    expect(masked).toContain(
      "| NVDA | LONG | $200.00 | $190.00 | $225.00 | 25 shares · Notional [Hidden] · Risk [Hidden] (1.0%) | Open | Live [Hidden] (+7.0%) · +1.4R | Waited for 20d SMA \\| kept hard stop |",
    );
    expect(masked).toContain(
      "| 0700.HK | LONG | HK$520.00 | HK$510.00 | HK$545.00 | 100 sh (1 lot) · Notional [Hidden] · Risk [Hidden] (1.0%) | Hit Target | +2.5R | Held full target \\| zero early trim |",
    );
    expect(masked).toContain(
      "| TSLA | LONG | $280.00 | $270.00 | $305.00 | 50 shares · Notional [Hidden] · Risk [Hidden] (2.0%) | Stopped | -1.0R | Cut cleanly at stop \\| cap risk at 1% |",
    );

    // Discipline percentages, R-multiples & Edge Autopsy remain intact
    expect(masked).toContain("| Defined Stop % | 100% (Avg 1.33% risk/trade) |");
    expect(masked).toContain("| Closed Win Rate | 50% (1/2 hit target) |");
    expect(masked).toContain(
      "| Realized Expectancy | +0.75R avg (+1.5R net) |",
    );
    expect(masked).toContain("- **Discipline Grade B** (2 closed trades)");

    // Raw dollar sizing & P&L totals must NEVER leak
    expect(masked).not.toContain("+$350.00");
    expect(masked).not.toContain("$5,000");
    expect(masked).not.toContain("$250");
    expect(masked).not.toContain("HK$52,000");
    expect(masked).not.toContain("HK$1,000");
    expect(masked).not.toContain("$14,000");
    expect(masked).not.toContain("$500");
  });

  it("buildTradeJournalBriefMarkdown stays 100% backward-compatible when hideMoney is omitted or false", () => {
    const entries = makePrivacyTestEntries();
    const omitted = buildTradeJournalBriefMarkdown(entries, {
      currencyFilter: "all",
      statusFilter: "all",
      livePricesByTicker: { NVDA: 214 },
      now: new Date("2026-12-24T00:00:00Z"),
    });
    const explicitFalse = buildTradeJournalBriefMarkdown(entries, {
      currencyFilter: "all",
      statusFilter: "all",
      livePricesByTicker: { NVDA: 214 },
      now: new Date("2026-12-24T00:00:00Z"),
      hideMoney: false,
    });

    expect(explicitFalse).toBe(omitted);
    expect(omitted).toContain("| 25 shares | Open | Live +$350.00 (+7.0%) · +1.4R |");
    expect(omitted).not.toContain("[Hidden]");
    expect(omitted).not.toContain("Dollar Sizing & P&L");
  });

  it("hides journal-privacy-toggle-btn when the journal is empty and mounts it in the header toolbar with default Hide $ solid non-glass styling when entries exist", () => {
    const emptyRender = render(<TradeJournalPanel />);
    expect(
      screen.queryByTestId("journal-privacy-toggle-btn"),
    ).not.toBeInTheDocument();
    emptyRender.unmount();

    addTradeJournalEntry(makePrivacyTestEntries()[1]);
    const { container } = render(<TradeJournalPanel />);

    const btn = screen.getByTestId("journal-privacy-toggle-btn");
    expect(btn).toHaveTextContent("Hide $");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-hidden", "false");
    expect(btn.querySelector("svg")).not.toBeNull();
    expect(btn.className).toContain("print:hidden");
    expect(btn.className).toContain("max-w-full");
    expect(btn.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(btn.className).not.toContain("al-glass");
    expect(btn.className).not.toContain("backdrop-blur");
    expect(btn.parentElement?.className).toContain("flex-wrap");
    expect(btn.parentElement?.className).toContain("min-w-0");
    expect(btn.parentElement?.className).toContain("max-w-full");
    expect(container.querySelector(".al-glass")).toBeNull();
  });

  it("toggles journal-privacy-toggle-btn between Hide $ and Show $ with high-contrast Light & Dark brushed-gold active pill styling and plays tick sound", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      addTradeJournalEntry(makePrivacyTestEntries()[1]);
      const { container } = render(<TradeJournalPanel />);

      const btn = screen.getByTestId("journal-privacy-toggle-btn");
      expect(btn).toHaveTextContent("Hide $");
      expect(btn).toHaveAttribute("aria-pressed", "false");
      expect(btn).toHaveAttribute("data-hidden", "false");

      // Activate privacy mask
      fireEvent.click(btn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(btn).toHaveTextContent("Show $");
      expect(btn).toHaveAttribute("aria-pressed", "true");
      expect(btn).toHaveAttribute("data-hidden", "true");
      expect(btn.className).toContain("border-[var(--al-gold)]");
      expect(btn.className).toContain("bg-[#fef9eb]");
      expect(btn.className).toContain("text-[#7c5a00]");
      expect(btn.className).toContain("dark:bg-[#241d0c]");
      expect(btn.className).toContain("dark:text-[#f5d57a]");
      expect(btn.className).not.toContain("al-glass");
      expect(btn.className).not.toContain("backdrop-blur");
      expect(container.querySelector(".al-glass")).toBeNull();

      // Deactivate privacy mask
      soundSpy.mockClear();
      fireEvent.click(btn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(btn).toHaveTextContent("Hide $");
      expect(btn).toHaveAttribute("aria-pressed", "false");
      expect(btn).toHaveAttribute("data-hidden", "false");
      expect(btn.className).toContain("bg-[var(--al-surface-elevated)]");
      expect(btn.className).not.toContain("bg-[#fef9eb]");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("masks desktop & mobile row notional, max risk $, and per-row live open P&L $ to •••• while preserving prices, shares, risk %, live % & R, Win Rate, Expectancy, Streak, Adherence %, R-Curve, and Edge Autopsy Grade", async () => {
    for (const entry of makePrivacyTestEntries()) {
      addTradeJournalEntry(entry);
    }

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766200000,
      count: 1,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["ai_semiconductors"],
          price: 214, // +$350.00 (+7.0%) · +1.4R
          change_1d_pct: 2.5,
          change_1w_pct: 7.0,
          volume: 45000000,
          error: null,
        },
      ],
    });

    render(<TradeJournalPanel />);
    await screen.findByTestId("journal-live-pnl-NVDA");

    // Pre-mask sanity checks
    expect(screen.getByTestId("journal-notional-c124b-nvda-open")).toHaveTextContent(
      "$5,000",
    );
    expect(screen.getByTestId("journal-risk-c124b-nvda-open")).toHaveTextContent(
      "-$250 · 1.0%",
    );
    expect(screen.getByTestId("journal-live-pnl-NVDA")).toHaveTextContent(
      "Live +$350.00 (+7.0%)",
    );

    // Toggle Hide $
    fireEvent.click(screen.getByTestId("journal-privacy-toggle-btn"));

    // Desktop & mobile row notional masked, shares kept
    expect(screen.getByTestId("journal-notional-c124b-nvda-open")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("journal-notional-c124b-hk-win")).toHaveTextContent(
      "••••",
    );
    expect(
      screen.getByTestId("journal-mobile-notional-c124b-nvda-open"),
    ).toHaveTextContent("25 shares · ••••");
    expect(
      screen.getByTestId("journal-mobile-notional-c124b-hk-win"),
    ).toHaveTextContent("100 sh (1 lot) · ••••");

    // Desktop & mobile max risk $ masked, % risk kept
    expect(screen.getByTestId("journal-risk-c124b-nvda-open")).toHaveTextContent(
      "•••• · 1.0%",
    );
    expect(screen.getByTestId("journal-risk-c124b-hk-win")).toHaveTextContent(
      "•••• · 1.0%",
    );
    expect(
      screen.getByTestId("journal-mobile-risk-c124b-nvda-open"),
    ).toHaveTextContent("•••• · 1.0%");
    expect(
      screen.getByTestId("journal-mobile-risk-c124b-tsla-stop"),
    ).toHaveTextContent("•••• · 2.0%");

    // Per-row open P&L $ masked on desktop & mobile, % return & live R kept
    const desktopLive = screen.getByTestId("journal-live-pnl-NVDA");
    expect(desktopLive).toHaveTextContent("Live •••• (+7.0%)");
    expect(desktopLive).toHaveTextContent("+1.4R");
    expect(desktopLive).not.toHaveTextContent("+$350.00");

    const mobileLive = screen.getByTestId("journal-mobile-live-pnl-NVDA");
    expect(mobileLive).toHaveTextContent("Live •••• (+7.0%)");
    expect(mobileLive).toHaveTextContent("+1.4R");
    expect(mobileLive).not.toHaveTextContent("+$350.00");

    // Entry / Stop / Target prices remain visible in rows
    const nvdaRow = screen.getByTestId("journal-row-c124b-nvda-open");
    expect(nvdaRow).toHaveTextContent("$200.00");
    expect(nvdaRow).toHaveTextContent("$190.00");
    expect(nvdaRow).toHaveTextContent("$225.00");
    expect(nvdaRow).toHaveTextContent("25 shares");
    expect(nvdaRow).not.toHaveTextContent("$5,000");
    expect(nvdaRow).not.toHaveTextContent("-$250");

    // Realized R, Win Rate, Expectancy, Streak, Adherence %, R-Curve, Edge Autopsy Grade all stay 100% visible
    expect(screen.getByTestId("journal-realized-r-c124b-hk-win")).toHaveTextContent(
      "+2.5R",
    );
    expect(
      screen.getByTestId("journal-realized-r-c124b-tsla-stop"),
    ).toHaveTextContent("-1.0R");
    expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent("50%");
    expect(screen.getByTestId("journal-kpi-expectancy")).toHaveTextContent(
      "Exp +0.75R",
    );
    expect(screen.getByTestId("journal-size-discipline")).toHaveTextContent(
      "2/3 sized ≤1.5% (67%)",
    );
    expect(screen.getByTestId("journal-current-streak")).toHaveTextContent(
      "1W Streak",
    );
    expect(screen.getByTestId("journal-r-curve-net")).toHaveTextContent(
      "+1.50R",
    );
    expect(screen.getByTestId("journal-edge-grade")).toHaveTextContent(
      "Discipline Grade B",
    );
  });

  it("masks single-currency Aggregated Open P&L banner (USD and HKD scopes) to •••• while keeping open trade counts visible", async () => {
    seedMixedOpenPositions();
    mockMixedOpenQuotesAndFx();

    render(<TradeJournalPanel />);
    await screen.findByTestId("journal-open-pnl-summary");

    // Switch to USD-only scope
    fireEvent.click(screen.getByTestId("journal-currency-usd"));
    expect(screen.getByTestId("journal-open-pnl-usd")).toHaveTextContent(
      "+$320.00",
    );

    fireEvent.click(screen.getByTestId("journal-privacy-toggle-btn"));
    expect(screen.getByTestId("journal-open-pnl-usd")).toHaveTextContent("••••");
    expect(screen.getByTestId("journal-open-pnl-summary")).toHaveTextContent(
      "1 open trade · live quotes",
    );
    expect(
      screen.getByTestId("journal-open-pnl-summary"),
    ).not.toHaveTextContent("+$320.00");

    // Switch to HKD-only scope while Hide $ stays active
    fireEvent.click(screen.getByTestId("journal-currency-hkd"));
    expect(screen.getByTestId("journal-open-pnl-hkd")).toHaveTextContent("••••");
    expect(screen.getByTestId("journal-open-pnl-summary")).toHaveTextContent(
      "1 open trade · live quotes",
    );
    expect(
      screen.getByTestId("journal-open-pnl-summary"),
    ).not.toHaveTextContent("-HK$600.00");
  });

  it("masks mixed-currency Aggregated Open P&L (USD, HKD, and unified FX Combined readout) in both HK$ Equiv and US$ Equiv modes", async () => {
    seedMixedOpenPositions();
    mockMixedOpenQuotesAndFx();

    render(<TradeJournalPanel />);
    const unified = await screen.findByTestId("journal-unified-pnl");
    // 320 * 7.80 - 600 = +HK$1,896.00
    expect(screen.getByTestId("journal-unified-pnl-value")).toHaveTextContent(
      "+HK$1,896.00",
    );

    fireEvent.click(screen.getByTestId("journal-privacy-toggle-btn"));

    expect(screen.getByTestId("journal-open-pnl-usd")).toHaveTextContent("••••");
    expect(screen.getByTestId("journal-open-pnl-hkd")).toHaveTextContent("••••");
    expect(screen.getByTestId("journal-unified-pnl-value")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("journal-open-pnl-summary")).toHaveTextContent(
      "2 open trades · live quotes",
    );
    expect(unified).toHaveTextContent("@ 7.80 USD/HKD");
    expect(unified).not.toHaveTextContent("+HK$1,896.00");

    // Flipping unified FX equivalent to US$ Equiv keeps value masked without leaking converted USD figure
    fireEvent.click(screen.getByTestId("journal-unified-currency-toggle"));
    expect(
      screen.getByTestId("journal-unified-currency-toggle"),
    ).toHaveTextContent("US$ Equiv");
    expect(screen.getByTestId("journal-unified-pnl-value")).toHaveTextContent(
      "••••",
    );
    expect(unified).not.toHaveTextContent("+$243.08");
  });

  it("toggling Show $ back off restores exact dollar notional, max risk, per-row live P&L, and aggregated/unified Open P&L readouts cleanly", async () => {
    seedMixedOpenPositions();
    mockMixedOpenQuotesAndFx();

    render(<TradeJournalPanel />);
    await screen.findByTestId("journal-unified-pnl");

    const toggleBtn = screen.getByTestId("journal-privacy-toggle-btn");
    const panel = screen.getByTestId("trade-journal-panel");

    // Turn Hide $ ON
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveTextContent("Show $");
    expect(screen.getByTestId("journal-open-pnl-usd")).toHaveTextContent("••••");
    expect(screen.getByTestId("journal-open-pnl-hkd")).toHaveTextContent("••••");
    expect(screen.getByTestId("journal-unified-pnl-value")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("journal-notional-c124b-mix-usd")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("journal-risk-c124b-mix-usd")).toHaveTextContent(
      "•••• · 1.0%",
    );
    expect(screen.getByTestId("journal-live-pnl-NVDA")).toHaveTextContent(
      "Live •••• (+5.7%)",
    );

    // Turn Show $ back OFF -> all exact dollar readouts restored
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveTextContent("Hide $");
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(toggleBtn).toHaveAttribute("data-hidden", "false");
    expect(screen.getByTestId("journal-open-pnl-usd")).toHaveTextContent(
      "+$320.00",
    );
    expect(screen.getByTestId("journal-open-pnl-hkd")).toHaveTextContent(
      "-HK$600.00",
    );
    expect(screen.getByTestId("journal-unified-pnl-value")).toHaveTextContent(
      "+HK$1,896.00",
    );
    expect(screen.getByTestId("journal-notional-c124b-mix-usd")).toHaveTextContent(
      "$5,600",
    );
    expect(screen.getByTestId("journal-risk-c124b-mix-usd")).toHaveTextContent(
      "-$400 · 1.0%",
    );
    expect(screen.getByTestId("journal-live-pnl-NVDA")).toHaveTextContent(
      "Live +$320.00 (+5.7%)",
    );
    expect(panel.textContent).not.toContain("••••");
  });

  it("clicking Copy Brief while Hide $ is active copies [Hidden]-masked Markdown without leaking raw dollar totals, and reverts cleanly when Show $ is toggled off", async () => {
    const originalClipboard = navigator.clipboard;
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      for (const entry of makePrivacyTestEntries()) {
        addTradeJournalEntry(entry);
      }

      vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
        market: { id: "us", name: "US Equities", currency: "USD" },
        scanned_at: 1766200000,
        count: 1,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["ai_semiconductors"],
            price: 214, // +$350.00 (+7.0%) · +1.4R
            change_1d_pct: 2.5,
            change_1w_pct: 7.0,
            volume: 45000000,
            error: null,
          },
        ],
      });

      render(<TradeJournalPanel />);
      await screen.findByTestId("journal-live-pnl-NVDA");

      const privacyBtn = screen.getByTestId("journal-privacy-toggle-btn");
      const copyBtn = screen.getByTestId("journal-copy-brief-btn");

      // Activate Hide $ then click Copy Brief
      fireEvent.click(privacyBtn);
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const maskedBrief = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(maskedBrief).toContain(
        "| Dollar Sizing & P&L | [Hidden] (Privacy Mask Active) |",
      );
      expect(maskedBrief).toContain("Notional [Hidden] · Risk [Hidden] (1.0%)");
      expect(maskedBrief).toContain("Live [Hidden] (+7.0%) · +1.4R");
      expect(maskedBrief).toContain("$200.00");
      expect(maskedBrief).toContain("$190.00");
      expect(maskedBrief).toContain("$225.00");
      expect(maskedBrief).toContain("25 shares");
      expect(maskedBrief).toContain("+2.5R");
      expect(maskedBrief).toContain("-1.0R");
      expect(maskedBrief).toContain("Waited for 20d SMA \\| kept hard stop");
      expect(maskedBrief).not.toContain("+$350.00");
      expect(maskedBrief).not.toContain("$5,000");
      expect(maskedBrief).not.toContain("$250");
      expect(maskedBrief).not.toContain("HK$52,000");
      expect(maskedBrief).not.toContain("HK$1,000");
      expect(maskedBrief).not.toContain("$14,000");
      expect(maskedBrief).not.toContain("$500");

      // Toggle Show $ back off and copy again -> unmasked brief restored
      fireEvent.click(privacyBtn);
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeTextMock).toHaveBeenCalledTimes(2);
      const unmaskedBrief = String(writeTextMock.mock.calls[1]?.[0] ?? "");
      expect(unmaskedBrief).toContain("Live +$350.00 (+7.0%) · +1.4R");
      expect(unmaskedBrief).not.toContain("[Hidden]");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });
});

// ── Cycle 138C: Journal Autopsy Save Lesson & Portfolio In-Book Filter ──────

describe("Cycle 138C: Journal Autopsy Save Lesson & Portfolio In-Book Filter", () => {
  beforeEach(() => {
    clearTickerNotes();
    clearPortfolioState();
  });

  afterEach(() => {
    cleanup();
    clearTickerNotes();
    clearPortfolioState();
  });

  function seedC138CClosedLeakEntries(options?: { latestHkex?: boolean }) {
    const latestHkex = options?.latestHkex === true;
    addTradeJournalEntry({
      id: "c138c-hk-win",
      createdAt: latestHkex ? "2026-12-22T09:00:00Z" : "2026-12-18T09:00:00Z",
      ticker: latestHkex ? "700.hk" : "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 520,
      stopPrice: 510,
      targetPrice: 545,
      plannedRr: 2.5,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 52000,
      riskAmount: 1000,
      riskPct: 1.0,
      note: "HKEX disciplined breakout",
      status: "hit_target",
    });

    addTradeJournalEntry({
      id: "c138c-us-stop",
      createdAt: latestHkex ? "2026-12-18T09:00:00Z" : "2026-12-22T09:00:00Z",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "NEUTRAL",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 225,
      plannedRr: 2.5,
      shares: 40,
      lots: null,
      lotSize: null,
      notional: 8000,
      riskAmount: 400,
      riskPct: 2.0,
      note: "Oversized US entry",
      status: "stopped",
    });
  }

  it("buildJournalAutopsyNoteSummary prioritizes leak insights first, includes Grade, closed count, Exp +X.XXR & Win Rate %, and falls back cleanly when no leaks or optional stats exist", () => {
    const leakSecondSummary: JournalEdgeAutopsySummary = {
      closedCount: 5,
      edgeGrade: "B",
      expectancyR: 0.75,
      winRatePct: 60,
      insights: [
        {
          id: "market-edge",
          kind: "strength",
          title: "HKEX Edge",
          metric: "HKEX +2.5R (100%) vs US +0.5R (50%)",
          prescription:
            "Press HKEX setups as primary edge while refining US entries.",
        },
        {
          id: "risk-sizing",
          kind: "leak",
          title: "Oversized Risk Leak",
          metric: ">1.5% risk -1.0R vs ≤1.0% +2.5R",
          prescription: "Cap per-trade risk at 1.0%.",
        },
      ],
    };

    const withLeak = buildJournalAutopsyNoteSummary({
      summary: leakSecondSummary,
      ticker: "700.hk",
    });
    expect(withLeak.startsWith("[Journal Autopsy]")).toBe(true);
    expect(withLeak).toContain("0700.HK");
    expect(withLeak).toContain("Grade B");
    expect(withLeak).toContain("5 closed");
    expect(withLeak).toContain("Exp +0.75R");
    expect(withLeak).toContain("60% win");
    expect(withLeak).toContain("Oversized Risk Leak");
    expect(withLeak).toContain("Cap per-trade risk at 1.0%.");
    expect(withLeak).not.toContain("HKEX Edge");
    expect(withLeak).not.toContain("$");
    expect(withLeak).not.toContain("HK$");
    expect(withLeak.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

    // Zero leaks + omitted expectancyR / winRatePct falls back to first insight cleanly
    const strengthOnlySummary: JournalEdgeAutopsySummary = {
      closedCount: 4,
      edgeGrade: "A",
      insights: [
        {
          id: "asymmetry-discipline",
          kind: "strength",
          title: "Strong Asymmetric Edge",
          metric: "Exp +1.5R · 100% stops defined",
          prescription: "Stay selective for ≥2.0:1 setups.",
        },
      ],
    };

    const withoutLeak = buildJournalAutopsyNoteSummary({
      summary: strengthOnlySummary,
      ticker: "nvda",
    });
    expect(withoutLeak.startsWith("[Journal Autopsy]")).toBe(true);
    expect(withoutLeak).toContain("NVDA");
    expect(withoutLeak).toContain("Grade A");
    expect(withoutLeak).toContain("4 closed");
    expect(withoutLeak).toContain("Strong Asymmetric Edge");
    expect(withoutLeak).toContain("Stay selective for ≥2.0:1 setups.");
    expect(withoutLeak).not.toContain("Exp ");
    expect(withoutLeak).not.toContain("% win");
    expect(withoutLeak).not.toContain("NaN");
  });

  it("buildJournalAutopsyNoteSummary strips all raw $ and HK$ dollar amounts and enforces strict <= 200 char single-line ellipsis cap", () => {
    const noisyLongSummary: JournalEdgeAutopsySummary = {
      closedCount: 12,
      edgeGrade: "D",
      expectancyR: -0.45,
      winRatePct: 33.3,
      insights: [
        {
          id: "risk-sizing",
          kind: "leak",
          title: "Oversized $10,000 / HK$52,000 Risk Leak",
          metric: "Lost -$1,250.50 and +HK$8,400.00",
          prescription:
            "Cut raw $5,000 US tickets and HK$100,000 HKEX board lots\nimmediately across every single breakout trade until your weekly rolling expectancy recovers firmly above positive territory for at least ten consecutive disciplined executions.",
        },
      ],
    };

    const result = buildJournalAutopsyNoteSummary({
      summary: noisyLongSummary,
      ticker: "$NVDA",
    });

    expect(result.startsWith("[Journal Autopsy]")).toBe(true);
    expect(result).toContain("NVDA");
    expect(result).toContain("Grade D");
    expect(result).toContain("12 closed");
    expect(result).toContain("Exp -0.45R");
    expect(result).toContain("33.3% win");
    expect(result).not.toContain("$");
    expect(result).not.toContain("HK$");
    expect(result).not.toContain("10,000");
    expect(result).not.toContain("52,000");
    expect(result).not.toContain("5,000");
    expect(result).not.toContain("100,000");
    expect(result).not.toMatch(/[\r\n]/);
    expect(result.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(result.endsWith("…")).toBe(true);
  });

  it("journal-save-autopsy-note-btn saves privacy-safe lesson to US latestAnalyzedTicker, plays complete sound, flips to single-SVG emerald Saved NVDA (no literal ✓), and reverts after 2000ms", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    vi.useFakeTimers();

    try {
      seedC138CClosedLeakEntries({ latestHkex: false });
      render(<TradeJournalPanel />);

      const saveBtn = screen.getByTestId("journal-save-autopsy-note-btn");
      expect(saveBtn).toHaveTextContent("Save Lesson");
      expect(saveBtn.className).toContain("al-print-hide");
      expect(saveBtn.className).toContain("print:hidden");
      expect(saveBtn.className).not.toContain("al-glass");
      expect(saveBtn.className).not.toContain("backdrop-blur");

      const expectedSummary = computeJournalEdgeAutopsy(readTradeJournal());
      expect(expectedSummary).not.toBeNull();
      const expectedNote = buildJournalAutopsyNoteSummary({
        summary: expectedSummary!,
        ticker: "NVDA",
      });

      fireEvent.click(saveBtn);

      expect(soundSpy).toHaveBeenCalledWith("complete");

      const saved = getTickerNote("NVDA");
      expect(saved).not.toBeNull();
      expect(saved?.ticker).toBe("NVDA");
      expect(saved?.note).toBe(expectedNote);
      expect(saved?.note).toContain("[Journal Autopsy]");
      expect(saved?.note).toContain("Grade B");
      expect(saved?.note).toContain("2 closed");
      expect(saved?.note).toContain("Exp +0.75R");
      expect(saved?.note).toContain("50% win");
      expect(saved?.note).not.toContain("$");
      expect(saved?.note).not.toContain("HK$");
      expect(saved?.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

      // Emerald confirmation with single Lucide <Check /> SVG and ZERO literal ✓
      expect(saveBtn).toHaveTextContent("Saved NVDA");
      expect(saveBtn.textContent).not.toContain("✓");
      expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(saveBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(saveBtn.style.color).toBe("var(--al-green-fg)");

      // Still active at 1999ms, reverts cleanly at 2000ms
      act(() => {
        vi.advanceTimersByTime(1999);
      });
      expect(saveBtn).toHaveTextContent("Saved NVDA");

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(saveBtn).toHaveTextContent("Save Lesson");
      expect(saveBtn.style.backgroundColor).toBe("");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("journal-save-autopsy-note-btn targets canonical HKEX .HK latestAnalyzedTicker (ignoring newer open trades) and auto-resets via scoped key when analyzed summary changes", () => {
    vi.useFakeTimers();

    seedC138CClosedLeakEntries({ latestHkex: true });
    // Newer OPEN trade must NOT override latestAnalyzedTicker (which tracks closed trades only)
    addTradeJournalEntry({
      id: "c138c-newer-open",
      createdAt: "2026-12-23T12:00:00Z",
      ticker: "AAPL",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 220,
      stopPrice: 210,
      targetPrice: 240,
      plannedRr: 2.0,
      shares: 20,
      lots: null,
      lotSize: null,
      notional: 4400,
      riskAmount: 200,
      riskPct: 1.0,
      note: "Open trade should not hijack closed latestAnalyzedTicker",
      status: "open",
    });

    render(<TradeJournalPanel />);

    const saveBtn = screen.getByTestId("journal-save-autopsy-note-btn");
    fireEvent.click(saveBtn);

    expect(saveBtn).toHaveTextContent("Saved 0700.HK");
    expect(saveBtn.textContent).not.toContain("✓");
    expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);

    const savedHk = getTickerNote("0700.HK");
    expect(savedHk).not.toBeNull();
    expect(savedHk?.ticker).toBe("0700.HK");
    expect(savedHk?.note).toContain("[Journal Autopsy]");
    expect(savedHk?.note).toContain("0700.HK");
    expect(savedHk?.note).not.toContain("HK$");
    expect(savedHk?.note).not.toContain("$");
    expect(getTickerNote("AAPL")).toBeNull();

    // Adding a newer closed trade changes the scoped key (ticker:closedCount:edgeGrade) -> auto-resets immediately
    act(() => {
      addTradeJournalEntry({
        id: "c138c-new-closed-msft",
        createdAt: "2026-12-24T01:00:00Z",
        ticker: "MSFT",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 400,
        stopPrice: 390,
        targetPrice: 430,
        plannedRr: 3.0,
        shares: 10,
        lots: null,
        lotSize: null,
        notional: 4000,
        riskAmount: 100,
        riskPct: 0.8,
        note: "Clean MSFT closed win",
        status: "hit_target",
      });
    });

    expect(screen.getByTestId("journal-save-autopsy-note-btn")).toHaveTextContent(
      "Save Lesson",
    );
  });

  it("journal-save-autopsy-note-btn clears its pending 2000ms timeout cleanly on unmount", () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    try {
      seedC138CClosedLeakEntries({ latestHkex: false });
      const { unmount } = render(<TradeJournalPanel />);

      fireEvent.click(screen.getByTestId("journal-save-autopsy-note-btn"));
      expect(
        screen.getByTestId("journal-save-autopsy-note-btn"),
      ).toHaveTextContent("Saved NVDA");

      clearTimeoutSpy.mockClear();
      unmount();

      expect(clearTimeoutSpy).toHaveBeenCalled();
      expect(() => {
        act(() => {
          vi.advanceTimersByTime(3000);
        });
      }).not.toThrow();
    } finally {
      clearTimeoutSpy.mockRestore();
    }
  });

  it("journal-filter-in-book hides when 0 held journal matches exist and appears with exact count for US + HKEX short-code normalized holdings (700.hk -> 0700.HK)", async () => {
    addTradeJournalEntry({
      id: "c138c-book-nvda",
      createdAt: "2026-12-20T09:00:00Z",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 220,
      plannedRr: 2.0,
      shares: 25,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 250,
      riskPct: 1.0,
      note: "NVDA journal setup",
      status: "open",
    });
    addTradeJournalEntry({
      id: "c138c-book-hk",
      createdAt: "2026-12-20T09:05:00Z",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 500,
      stopPrice: 490,
      targetPrice: 525,
      plannedRr: 2.5,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 50000,
      riskAmount: 1000,
      riskPct: 1.0,
      note: "Tencent HKEX setup",
      status: "hit_target",
    });
    addTradeJournalEntry({
      id: "c138c-book-tsla",
      createdAt: "2026-12-20T09:10:00Z",
      ticker: "TSLA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "NEUTRAL",
      entryPrice: 260,
      stopPrice: 250,
      targetPrice: 280,
      plannedRr: 2.0,
      shares: 20,
      lots: null,
      lotSize: null,
      notional: 5200,
      riskAmount: 200,
      riskPct: 1.0,
      note: "Unheld TSLA plan",
      status: "planned",
    });

    render(<TradeJournalPanel />);
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalled();
    });

    // 0 holdings -> hidden
    expect(
      screen.queryByTestId("journal-filter-in-book"),
    ).not.toBeInTheDocument();

    // Unrelated holding -> still 0 matches -> hidden
    act(() => {
      upsertPortfolioHolding({
        ticker: "MSFT",
        shares: 10,
        avgCost: 420,
        currency: "USD",
      });
    });
    expect(
      screen.queryByTestId("journal-filter-in-book"),
    ).not.toBeInTheDocument();

    // Add US + short-code HKEX holding ("700.hk" -> canonical "0700.HK")
    act(() => {
      upsertPortfolioHolding({
        ticker: "nvda",
        shares: 15,
        avgCost: 195,
        currency: "USD",
      });
      upsertPortfolioHolding({
        ticker: "700.hk",
        shares: 200,
        avgCost: 480,
        currency: "HKD",
      });
    });

    const inBookBtn = screen.getByTestId("journal-filter-in-book");
    expect(inBookBtn).toHaveTextContent("In Book (2)");
    expect(inBookBtn).toHaveAttribute("aria-pressed", "false");
    expect(inBookBtn).toHaveAttribute("data-active", "false");
    expect(inBookBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(inBookBtn.className).toContain("bg-slate-50");
  });

  it("journal-filter-in-book toggles brushed-gold active pill, plays tick sound, filters journal rows, and composes cleanly with status filter tabs", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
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

      addTradeJournalEntry({
        id: "c138c-comp-nvda-open",
        createdAt: "2026-12-21T08:00:00Z",
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 225,
        plannedRr: 2.5,
        shares: 25,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 250,
        riskPct: 1.0,
        note: "Held open NVDA",
        status: "open",
      });
      addTradeJournalEntry({
        id: "c138c-comp-hk-closed",
        createdAt: "2026-12-21T08:05:00Z",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 510,
        stopPrice: 495,
        targetPrice: 540,
        plannedRr: 2.0,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 51000,
        riskAmount: 1500,
        riskPct: 1.0,
        note: "Held closed 0700.HK",
        status: "hit_target",
      });
      addTradeJournalEntry({
        id: "c138c-comp-tsla-open",
        createdAt: "2026-12-21T08:10:00Z",
        ticker: "TSLA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "NEUTRAL",
        entryPrice: 250,
        stopPrice: 240,
        targetPrice: 270,
        plannedRr: 2.0,
        shares: 20,
        lots: null,
        lotSize: null,
        notional: 5000,
        riskAmount: 200,
        riskPct: 1.0,
        note: "Unheld open TSLA",
        status: "open",
      });
      addTradeJournalEntry({
        id: "c138c-comp-meta-closed",
        createdAt: "2026-12-21T08:15:00Z",
        ticker: "META",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 600,
        stopPrice: 580,
        targetPrice: 640,
        plannedRr: 2.0,
        shares: 10,
        lots: null,
        lotSize: null,
        notional: 6000,
        riskAmount: 200,
        riskPct: 1.0,
        note: "Unheld closed META",
        status: "hit_target",
      });

      render(<TradeJournalPanel />);
      await waitFor(() => {
        expect(api.fetchMarketQuotes).toHaveBeenCalled();
      });

      const inBookBtn = screen.getByTestId("journal-filter-in-book");
      expect(inBookBtn).toHaveTextContent("In Book (2)");

      // Activate In Book filter
      fireEvent.click(inBookBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(inBookBtn).toHaveAttribute("aria-pressed", "true");
      expect(inBookBtn).toHaveAttribute("data-active", "true");
      expect(inBookBtn.className).toContain("border-[var(--al-gold)]");
      expect(inBookBtn.className).toContain("bg-[#fef9eb]");
      expect(inBookBtn.className).toContain("text-[#7c5a00]");
      expect(inBookBtn.className).toContain("dark:bg-[#241d0c]");
      expect(inBookBtn.className).toContain("dark:text-[#f5d57a]");

      expect(
        screen.getByTestId("journal-row-c138c-comp-nvda-open"),
      ).toBeInTheDocument();
      expect(
        screen.getByTestId("journal-row-c138c-comp-hk-closed"),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-c138c-comp-tsla-open"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-c138c-comp-meta-closed"),
      ).not.toBeInTheDocument();

      // Compose with Closed status tab -> ONLY 0700.HK remains
      fireEvent.click(screen.getByTestId("journal-filter-closed"));
      expect(
        screen.getByTestId("journal-row-c138c-comp-hk-closed"),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-c138c-comp-nvda-open"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-c138c-comp-meta-closed"),
      ).not.toBeInTheDocument();

      // Compose with Active (Planned/Open) status tab -> ONLY NVDA remains
      fireEvent.click(screen.getByTestId("journal-filter-active"));
      expect(
        screen.getByTestId("journal-row-c138c-comp-nvda-open"),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-c138c-comp-hk-closed"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("journal-row-c138c-comp-tsla-open"),
      ).not.toBeInTheDocument();

      // Toggle In Book off -> both Active entries (NVDA + TSLA) reappear
      soundSpy.mockClear();
      fireEvent.click(inBookBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(inBookBtn).toHaveAttribute("aria-pressed", "false");
      expect(inBookBtn).toHaveAttribute("data-active", "false");
      expect(
        screen.getByTestId("journal-row-c138c-comp-nvda-open"),
      ).toBeInTheDocument();
      expect(
        screen.getByTestId("journal-row-c138c-comp-tsla-open"),
      ).toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("journal-filter-in-book auto-clears cleanly when portfolio holdings are removed (zero stale empty filter state)", async () => {
    upsertPortfolioHolding({
      ticker: "700.hk",
      shares: 100,
      avgCost: 500,
      currency: "HKD",
    });

    addTradeJournalEntry({
      id: "c138c-auto-hk",
      createdAt: "2026-12-21T08:00:00Z",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 510,
      stopPrice: 495,
      targetPrice: 540,
      plannedRr: 2.0,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 51000,
      riskAmount: 1500,
      riskPct: 1.0,
      note: "Held 0700.HK",
      status: "open",
    });
    addTradeJournalEntry({
      id: "c138c-auto-tsla",
      createdAt: "2026-12-21T08:05:00Z",
      ticker: "TSLA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "NEUTRAL",
      entryPrice: 250,
      stopPrice: 240,
      targetPrice: 270,
      plannedRr: 2.0,
      shares: 20,
      lots: null,
      lotSize: null,
      notional: 5000,
      riskAmount: 200,
      riskPct: 1.0,
      note: "Unheld TSLA",
      status: "open",
    });

    render(<TradeJournalPanel />);
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalled();
    });

    fireEvent.click(screen.getByTestId("journal-filter-in-book"));
    expect(screen.getByTestId("journal-row-c138c-auto-hk")).toBeInTheDocument();
    expect(
      screen.queryByTestId("journal-row-c138c-auto-tsla"),
    ).not.toBeInTheDocument();

    // Clearing portfolio holdings auto-clears effectiveInBookOnly so all rows restore immediately
    act(() => {
      clearPortfolioState();
    });

    expect(
      screen.queryByTestId("journal-filter-in-book"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("journal-row-c138c-auto-hk")).toBeInTheDocument();
    expect(
      screen.getByTestId("journal-row-c138c-auto-tsla"),
    ).toBeInTheDocument();
  });

  it("enforces zero .al-glass, zero backdrop-blur, print:hidden, whitespace-nowrap, and mobile-safe flex-wrap across Cycle 138C controls", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 195,
      currency: "USD",
    });
    seedC138CClosedLeakEntries({ latestHkex: false });

    const { container } = render(<TradeJournalPanel />);

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("backdrop-blur");

    const saveBtn = screen.getByTestId("journal-save-autopsy-note-btn");
    expect(saveBtn.className).toContain("al-print-hide");
    expect(saveBtn.className).toContain("print:hidden");
    expect(saveBtn.className).toContain("whitespace-nowrap");
    expect(saveBtn.className).toContain("max-w-full");
    expect(saveBtn.className).not.toContain("al-glass");
    expect(saveBtn.className).not.toContain("backdrop-blur");
    expect(saveBtn.parentElement?.className).toContain("min-w-0");
    expect(saveBtn.parentElement?.className).toContain("max-w-full");
    expect(saveBtn.parentElement?.className).toContain("flex-wrap");

    const inBookBtn = screen.getByTestId("journal-filter-in-book");
    expect(inBookBtn.className).toContain("al-print-hide");
    expect(inBookBtn.className).toContain("print:hidden");
    expect(inBookBtn.className).toContain("whitespace-nowrap");
    expect(inBookBtn.className).toContain("max-w-full");
    expect(inBookBtn.className).not.toContain("al-glass");
    expect(inBookBtn.className).not.toContain("backdrop-blur");
    expect(inBookBtn.parentElement?.className).toContain("min-w-0");
    expect(inBookBtn.parentElement?.className).toContain("max-w-full");
    expect(inBookBtn.parentElement?.className).toContain("flex-wrap");

    // Toggle active states and re-verify zero glass / backdrop-blur
    fireEvent.click(inBookBtn);
    fireEvent.click(saveBtn);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("backdrop-blur");
  });
});
