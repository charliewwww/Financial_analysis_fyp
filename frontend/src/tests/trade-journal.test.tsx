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
import { TradeJournalPanel } from "@/components/TradeJournalPanel";
import * as api from "@/lib/api";
import type { MarketCatalystItem } from "@/lib/api";
import { MarketProvider } from "@/lib/market-context";
import {
  addTradeJournalEntry,
  buildTradeJournalCsv,
  clearTradeJournal,
  computeJournalDisciplineStats,
  readTradeJournal,
  removeTradeJournalEntry,
  TRADE_JOURNAL_CHANGE_EVENT,
  TRADE_JOURNAL_STORAGE_KEY,
  updateTradeJournalStatus,
  type TradeJournalEntry,
} from "@/lib/trade-journal-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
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
  clearPlannerCatalystCache();
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-20T00:00:00Z",
    items: [],
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
  clearTradeJournal();
  clearPlannerCatalystCache();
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
      "ID,Created At,Ticker,Currency,Direction,Stance,Status,Entry Price,Stop Price,Target Price,Planned R:R,Shares,HKEX Lots,Lot Size,Notional,Risk Amount,Risk %,Note",
    );
    // Formula starting with '=' is prefixed with single quote and wrapped because of comma/quotes
    expect(lines[1]).toContain(
      `"'=CMD|"" /C calc""!A0, ""watch"" support"`,
    );
    // Formula starting with '+' and embedded newline is neutralized & RFC-4180 quoted
    expect(csv).toContain(`"'+SUM(A1:A5)\n@HYPERLINK"`);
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

    // Initial KPIs
    expect(screen.getByTestId("journal-kpi-total")).toHaveTextContent("2");
    expect(screen.getByTestId("journal-kpi-stop-pct")).toHaveTextContent("100%");
    expect(screen.getByTestId("journal-kpi-avg-rr")).toHaveTextContent("2.5:1");
    expect(screen.getByTestId("journal-kpi-win-rate")).toHaveTextContent("—");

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
