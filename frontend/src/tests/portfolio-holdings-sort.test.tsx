/**
 * Unit & component tests for Cycle 157 Track 157A:
 * PortfolioCopilotPanel Holdings Sort Pills & `sortPortfolioHoldingRows` helper.
 *
 * Covers:
 * - Pure unit tests for `sortPortfolioHoldingRows`: "priority", "value",
 *   "worst_pnl" (with null/NaN/Infinity sink-to-bottom), "best_pnl" (with
 *   null/NaN/Infinity sink-to-bottom), "alpha", tie-breaking, non-mutation,
 *   and `HoldingPrescriptionRow` compatibility
 * - Component tests: hidden when < 2 holdings; visible for 2+ HK/US holdings;
 *   default Priority brushed-gold active state; interactive sorting across
 *   Largest, Worst %, Best %, A–Z, and Priority on both desktop & mobile;
 *   tactile `playDeskSound("tick")` only on inactive clicks; seamless
 *   composition with `holdingsFilter` & `Hide $` privacy mask; frozen row
 *   order during inline thesis edit; print:hidden and zero .al-glass /
 *   backdrop-blur craft invariants
 */

import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PortfolioCopilotPanel,
  sortPortfolioHoldingRows,
  type HoldingsSortMode,
  type PortfolioAction,
} from "@/components/PortfolioCopilotPanel";
import * as api from "@/lib/api";
import type { MarketCatalystItem } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  evaluatePortfolioPrescriptions,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
  type PortfolioState,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import type { Signal, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/portfolio",
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
}));

interface MockSortableRow {
  holding: { ticker: string };
  action: PortfolioAction;
  marketValueBase: number;
  pnlPct: number | null;
}

function makeMockRow(
  ticker: string,
  action: PortfolioAction,
  marketValueBase: number,
  pnlPct: number | null,
): MockSortableRow {
  return {
    holding: { ticker },
    action,
    marketValueBase,
    pnlPct,
  };
}

function makeCard(
  overrides: Partial<SignalCard> & {
    ticker: string;
    signal: Signal;
    spot?: number;
    support?: number;
    resistance?: number;
    sma20?: number;
  },
): SignalCard {
  const { ticker, signal, spot, support, resistance, sma20, ...rest } =
    overrides;
  const currency = ticker.toUpperCase().endsWith(".HK") ? "HKD" : "USD";
  const price_snapshot =
    spot != null ? [{ ticker, price: spot, currency }] : [];
  const techRow: Record<string, unknown> = { ticker };
  if (spot != null) techRow.current_price = spot;
  if (support != null) techRow.support_level = support;
  if (resistance != null) techRow.resistance_level = resistance;
  if (sma20 != null) techRow.sma_20 = sma20;
  const technical_snapshot =
    Object.keys(techRow).length > 1 ? [techRow] : [];

  return {
    id: 1,
    ticker,
    run_id: "run-sort-157",
    agent_id: 1,
    signal,
    conviction: 4,
    one_line: `${ticker} thesis`,
    key_catalyst: "Earnings momentum",
    key_risk: rest.key_risk ?? null,
    confidence: 0.85,
    signal_type: "equity",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: null,
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot,
    technical_snapshot,
    created_at: "2026-12-24T00:00:00Z",
    status: "published",
    ...rest,
  };
}

function makeCatalyst(
  overrides: Partial<MarketCatalystItem> & { ticker: string },
): MarketCatalystItem {
  return {
    earnings_date: "2027-02-15",
    days_to_earnings: 45,
    is_earnings_estimate: true,
    eps_estimate_avg: 2.5,
    eps_estimate_low: 2.3,
    eps_estimate_high: 2.7,
    revenue_estimate_avg: 10_000_000_000,
    ex_dividend_date: null,
    dividend_date: null,
    days_to_dividend: null,
    event_risk_level: "clear",
    ...overrides,
  };
}

/**
 * Seeds a 4-holding HK/US portfolio (with $65k idle cash so weights stay <25%)
 * where every single sort mode yields a distinct deterministic order:
 * - Priority: ["1299.HK", "NVDA", "0700.HK", "MSFT"] (STOP_AT_RISK -> TRIM_PROTECT -> ADD_PULLBACK -> HOLD)
 * - Largest:  ["MSFT", "0700.HK", "NVDA", "1299.HK"] ($16,800 -> $10,026 -> $7,200 -> $4,113)
 * - Worst %:  ["1299.HK", "MSFT", "NVDA", "0700.HK"] (-20.0% -> +5.0% -> +20.0% -> +30.0%)
 * - Best %:   ["0700.HK", "NVDA", "MSFT", "1299.HK"] (+30.0% -> +20.0% -> +5.0% -> -20.0%)
 * - A–Z:      ["0700.HK", "1299.HK", "MSFT", "NVDA"]
 */
function seedDistinctSortPortfolio() {
  upsertPortfolioHolding({
    ticker: "MSFT",
    shares: 40,
    avgCost: 400,
    currency: "USD",
    thesisTag: "Compounder",
    note: "Enterprise cloud anchor",
  });
  upsertPortfolioHolding({
    ticker: "0700.HK",
    shares: 200,
    avgCost: 300,
    currency: "HKD",
    thesisTag: "Compounder",
    note: "HKEX gaming cash machine",
  });
  upsertPortfolioHolding({
    ticker: "NVDA",
    shares: 50,
    avgCost: 120,
    currency: "USD",
    thesisTag: "Swing",
    note: "Pre-earnings AI datacenter leader",
  });
  upsertPortfolioHolding({
    ticker: "1299.HK",
    shares: 500,
    avgCost: 80,
    currency: "HKD",
    thesisTag: "Dividend",
    note: "HKEX insurance drawdown review",
  });
  setPortfolioIdleCash({ idleCashUsd: 65000, idleCashHkd: 0 });
}

function getDesktopTickerOrder(container: HTMLElement): string[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>('[data-testid^="portfolio-row-"]'),
  ).map((el) => el.getAttribute("data-testid")!.replace("portfolio-row-", ""));
}

function getMobileTickerOrder(container: HTMLElement): string[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      '[data-testid^="portfolio-mobile-card-"]',
    ),
  ).map((el) =>
    el.getAttribute("data-testid")!.replace("portfolio-mobile-card-", ""),
  );
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  resetPersonalRiskProfile();

  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeCard({
        id: 201,
        ticker: "MSFT",
        signal: "NEUTRAL",
        spot: 420,
        support: 380,
        resistance: 450,
      }),
      makeCard({
        id: 202,
        ticker: "0700.HK",
        signal: "BULLISH",
        spot: 390,
        sma20: 375,
        support: 340,
        resistance: 480,
      }),
      makeCard({
        id: 203,
        ticker: "NVDA",
        signal: "BULLISH",
        spot: 144,
        support: 120,
        resistance: 180,
      }),
      makeCard({
        id: 204,
        ticker: "1299.HK",
        signal: "BEARISH",
        spot: 64,
      }),
    ],
    total: 4,
    page: 1,
    page_size: 100,
  });

  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
    if (market === "hk") {
      return {
        market: { id: "hk", name: "Hong Kong", currency: "HKD" },
        scanned_at: 1766500000,
        count: 2,
        rows: [
          {
            ticker: "0700.HK",
            sectors: [],
            price: 390,
            change_1d_pct: 2.1,
            change_1w_pct: 5.4,
            volume: 14000000,
            error: null,
          },
          {
            ticker: "1299.HK",
            sectors: [],
            price: 64,
            change_1d_pct: -2.8,
            change_1w_pct: -7.1,
            volume: 11000000,
            error: null,
          },
        ],
      };
    }
    return {
      market: { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766500000,
      count: 2,
      rows: [
        {
          ticker: "MSFT",
          sectors: [],
          price: 420,
          change_1d_pct: 0.4,
          change_1w_pct: 1.1,
          volume: 19000000,
          error: null,
        },
        {
          ticker: "NVDA",
          sectors: [],
          price: 144,
          change_1d_pct: 1.9,
          change_1w_pct: 4.8,
          volume: 42000000,
          error: null,
        },
      ],
    };
  });

  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-24T00:00:00Z",
    source: "yfinance",
    cached: true,
  });

  vi.mocked(api.fetchMarketCatalysts).mockImplementation(async (tickers) => {
    const items: MarketCatalystItem[] = [];
    for (const ticker of tickers) {
      if (ticker.toUpperCase() === "NVDA") {
        items.push(
          makeCatalyst({
            ticker: "NVDA",
            days_to_earnings: 5,
            event_risk_level: "imminent",
          }),
        );
      }
    }
    return {
      as_of: "2026-12-24T00:00:00Z",
      items,
    };
  });
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  resetPersonalRiskProfile();
  vi.clearAllMocks();
});

// ── 1. Pure Unit Tests: sortPortfolioHoldingRows ─────────────────────────────

describe("sortPortfolioHoldingRows (pure helper)", () => {
  it("sorts by priority: action urgency -> descending marketValueBase -> ticker A–Z", () => {
    const input = [
      makeMockRow("MSFT", "HOLD", 15000, 4.2),
      makeMockRow("AAPL", "HOLD", 15000, 12.0),
      makeMockRow("NVDA", "ADD_PULLBACK", 8000, 15.5),
      makeMockRow("0700.HK", "TRIM_PROTECT", 11000, 18.2),
      makeMockRow("9988.HK", "STOP_AT_RISK", 4000, -14.0),
      makeMockRow("1299.HK", "STOP_AT_RISK", 9500, -9.5),
      makeMockRow("TSM", "HOLD", 22000, 6.0),
    ];

    const sorted = sortPortfolioHoldingRows(input, "priority");
    expect(sorted.map((r) => r.holding.ticker)).toEqual([
      "1299.HK", // STOP_AT_RISK, 9500
      "9988.HK", // STOP_AT_RISK, 4000
      "0700.HK", // TRIM_PROTECT, 11000
      "NVDA", // ADD_PULLBACK, 8000
      "TSM", // HOLD, 22000
      "AAPL", // HOLD, 15000 (A before M)
      "MSFT", // HOLD, 15000
    ]);
  });

  it("sorts by value: descending marketValueBase regardless of action, tie-breaking by ticker A–Z", () => {
    const input = [
      makeMockRow("NVDA", "STOP_AT_RISK", 5000, -12.0),
      makeMockRow("MSFT", "HOLD", 12000, 3.0),
      makeMockRow("0700.HK", "TRIM_PROTECT", 12000, 19.0),
      makeMockRow("AAPL", "ADD_PULLBACK", 18500, 7.5),
      makeMockRow("1299.HK", "HOLD", 2500, -2.0),
    ];

    const sorted = sortPortfolioHoldingRows(input, "value");
    expect(sorted.map((r) => r.holding.ticker)).toEqual([
      "AAPL", // 18500
      "0700.HK", // 12000 ("0700.HK" < "MSFT")
      "MSFT", // 12000
      "NVDA", // 5000
      "1299.HK", // 2500
    ]);
  });

  it("sorts by worst_pnl: ascending pnlPct with null/NaN/Infinity cleanly sunk to bottom and value tie-break", () => {
    const input = [
      makeMockRow("AAPL", "HOLD", 9000, 14.2),
      makeMockRow("NULL_SMALL", "HOLD", 3000, null),
      makeMockRow("1299.HK", "STOP_AT_RISK", 6000, -18.5),
      makeMockRow("NAN_ROW", "HOLD", 7500, Number.NaN),
      makeMockRow("NVDA", "HOLD", 4000, -5.0),
      makeMockRow("0700.HK", "HOLD", 11000, -5.0),
      makeMockRow("INF_ROW", "HOLD", 12000, Number.POSITIVE_INFINITY),
      makeMockRow("MSFT", "HOLD", 8000, 0),
    ];

    const sorted = sortPortfolioHoldingRows(input, "worst_pnl");
    expect(sorted.map((r) => r.holding.ticker)).toEqual([
      "1299.HK", // -18.5%
      "0700.HK", // -5.0% (11000 > 4000)
      "NVDA", // -5.0%
      "MSFT", // 0%
      "AAPL", // +14.2%
      "INF_ROW", // non-finite -> bottom, 12000
      "NAN_ROW", // non-finite -> bottom, 7500
      "NULL_SMALL", // null -> bottom, 3000
    ]);
  });

  it("sorts by best_pnl: descending pnlPct with null/non-finite cleanly sunk to bottom and value tie-break", () => {
    const input = [
      makeMockRow("1299.HK", "STOP_AT_RISK", 6000, -18.5),
      makeMockRow("NULL_BIG", "HOLD", 15000, null),
      makeMockRow("NVDA", "HOLD", 5000, 22.0),
      makeMockRow("0700.HK", "HOLD", 10000, 22.0),
      makeMockRow("NEG_INF", "HOLD", 2000, Number.NEGATIVE_INFINITY),
      makeMockRow("MSFT", "HOLD", 8000, 4.5),
    ];

    const sorted = sortPortfolioHoldingRows(input, "best_pnl");
    expect(sorted.map((r) => r.holding.ticker)).toEqual([
      "0700.HK", // +22.0% (10000 > 5000)
      "NVDA", // +22.0%
      "MSFT", // +4.5%
      "1299.HK", // -18.5%
      "NULL_BIG", // null -> bottom, 15000
      "NEG_INF", // non-finite -> bottom, 2000
    ]);
  });

  it("sorts by alpha: alphabetical by holding.ticker via localeCompare", () => {
    const input = [
      makeMockRow("NVDA", "HOLD", 5000, 10),
      makeMockRow("1299.HK", "HOLD", 8000, -5),
      makeMockRow("MSFT", "HOLD", 12000, 4),
      makeMockRow("0700.HK", "HOLD", 9000, 18),
      makeMockRow("AAPL", "HOLD", 7000, 2),
    ];

    const sorted = sortPortfolioHoldingRows(input, "alpha");
    expect(sorted.map((r) => r.holding.ticker)).toEqual([
      "0700.HK",
      "1299.HK",
      "AAPL",
      "MSFT",
      "NVDA",
    ]);
  });

  it("never mutates input arrays (even frozen readonly inputs) and returns fresh copies for empty/singleton inputs", () => {
    const original = Object.freeze([
      makeMockRow("NVDA", "HOLD", 4000, 25),
      makeMockRow("0700.HK", "STOP_AT_RISK", 9000, -12),
      makeMockRow("MSFT", "TRIM_PROTECT", 14000, 8),
    ]);
    const snapshot = original.map((r) => r.holding.ticker);

    const modes: HoldingsSortMode[] = [
      "priority",
      "value",
      "worst_pnl",
      "best_pnl",
      "alpha",
    ];
    for (const mode of modes) {
      const result = sortPortfolioHoldingRows(original, mode);
      expect(result).not.toBe(original);
      expect(original.map((r) => r.holding.ticker)).toEqual(snapshot);
    }

    const empty: readonly MockSortableRow[] = Object.freeze([]);
    const emptyRes = sortPortfolioHoldingRows(empty, "priority");
    expect(emptyRes).toEqual([]);
    expect(emptyRes).not.toBe(empty);

    const single = Object.freeze([makeMockRow("AAPL", "HOLD", 5000, 3.2)]);
    const singleRes = sortPortfolioHoldingRows(single, "value");
    expect(singleRes).toEqual(single);
    expect(singleRes).not.toBe(single);
  });

  it("sorts real HoldingPrescriptionRow records from evaluatePortfolioPrescriptions seamlessly", () => {
    const state: PortfolioState = {
      holdings: [
        {
          id: "h-msft",
          ticker: "MSFT",
          shares: 40,
          avgCost: 400,
          currency: "USD",
          addedAt: "2026-10-01T00:00:00Z",
        },
        {
          id: "h-hk",
          ticker: "0700.HK",
          shares: 200,
          avgCost: 300,
          currency: "HKD",
          addedAt: "2026-10-02T00:00:00Z",
        },
        {
          id: "h-aia",
          ticker: "1299.HK",
          shares: 500,
          avgCost: 80,
          currency: "HKD",
          addedAt: "2026-10-03T00:00:00Z",
        },
      ],
      idleCashUsd: 60000,
      idleCashHkd: 0,
    };

    const evaluation = evaluatePortfolioPrescriptions({
      state,
      liveQuotesByTicker: { MSFT: 420, "0700.HK": 390, "1299.HK": 64 },
      fxRate: 7.78,
    });

    expect(
      sortPortfolioHoldingRows(evaluation.rows, "value").map((r) => r.ticker),
    ).toEqual(["MSFT", "0700.HK", "1299.HK"]);
    expect(
      sortPortfolioHoldingRows(evaluation.rows, "worst_pnl").map(
        (r) => r.ticker,
      ),
    ).toEqual(["1299.HK", "MSFT", "0700.HK"]);
    expect(
      sortPortfolioHoldingRows(evaluation.rows, "best_pnl").map(
        (r) => r.ticker,
      ),
    ).toEqual(["0700.HK", "MSFT", "1299.HK"]);
    expect(
      sortPortfolioHoldingRows(evaluation.rows, "alpha").map((r) => r.ticker),
    ).toEqual(["0700.HK", "1299.HK", "MSFT"]);
  });
});

// ── 2. Component Tests: PortfolioCopilotPanel Sort Pill Bar ──────────────────

describe("PortfolioCopilotPanel Holdings Sort Pill Bar", () => {
  it("hides the sort pill bar when 0 holdings or only 1 holding exist", async () => {
    const { unmount } = render(<PortfolioCopilotPanel />);
    expect(
      screen.queryByTestId("portfolio-holdings-sort-bar"),
    ).not.toBeInTheDocument();
    unmount();

    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });

    render(<PortfolioCopilotPanel />);
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    });
    expect(
      screen.getByTestId("portfolio-holdings-filter-bar"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-holdings-sort-bar"),
    ).not.toBeInTheDocument();
  });

  it("renders all 5 sort pills for 2+ HK/US holdings and defaults to brushed-gold Priority (aria-pressed='true')", async () => {
    seedDistinctSortPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(
        screen.getByTestId("portfolio-holdings-sort-bar"),
      ).toBeInTheDocument();
    });

    const sortBar = screen.getByTestId("portfolio-holdings-sort-bar");
    expect(within(sortBar).getByText("Sort")).toBeInTheDocument();

    const priorityBtn = screen.getByTestId("portfolio-sort-priority");
    const valueBtn = screen.getByTestId("portfolio-sort-value");
    const worstBtn = screen.getByTestId("portfolio-sort-worst_pnl");
    const bestBtn = screen.getByTestId("portfolio-sort-best_pnl");
    const alphaBtn = screen.getByTestId("portfolio-sort-alpha");

    expect(priorityBtn).toHaveTextContent("Priority");
    expect(valueBtn).toHaveTextContent("Largest");
    expect(worstBtn).toHaveTextContent("Worst %");
    expect(bestBtn).toHaveTextContent("Best %");
    expect(alphaBtn).toHaveTextContent("A–Z");

    // Default active brushed-gold Light/Dark tokens on Priority
    expect(priorityBtn).toHaveAttribute("aria-pressed", "true");
    expect(priorityBtn.className).toContain("border-[var(--al-gold)]");
    expect(priorityBtn.className).toContain("bg-[#fef9eb]");
    expect(priorityBtn.className).toContain("text-[#7c5a00]");
    expect(priorityBtn.className).toContain("dark:bg-[#241d0c]");
    expect(priorityBtn.className).toContain("dark:text-[#f5d57a]");

    // Inactive solid editorial tokens on the other 4 pills
    for (const btn of [valueBtn, worstBtn, bestBtn, alphaBtn]) {
      expect(btn).toHaveAttribute("aria-pressed", "false");
      expect(btn.className).toContain("border-[var(--al-outline)]");
      expect(btn.className).toContain("bg-white");
      expect(btn.className).toContain("dark:bg-[#161e2e]");
    }
  });

  it("reorders desktop rows and mobile cards accurately when clicking Largest", async () => {
    seedDistinctSortPortfolio();
    const { container } = render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(getDesktopTickerOrder(container)).toEqual([
        "1299.HK",
        "NVDA",
        "0700.HK",
        "MSFT",
      ]);
    });

    const largestBtn = screen.getByTestId("portfolio-sort-value");
    fireEvent.click(largestBtn);

    expect(largestBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("portfolio-sort-priority")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(largestBtn.className).toContain("border-[var(--al-gold)]");
    expect(largestBtn.className).toContain("bg-[#fef9eb]");
    expect(largestBtn.className).toContain("dark:bg-[#241d0c]");

    expect(getDesktopTickerOrder(container)).toEqual([
      "MSFT",
      "0700.HK",
      "NVDA",
      "1299.HK",
    ]);
    expect(getMobileTickerOrder(container)).toEqual([
      "MSFT",
      "0700.HK",
      "NVDA",
      "1299.HK",
    ]);
  });

  it("reorders desktop rows and mobile cards accurately when clicking Worst %", async () => {
    seedDistinctSortPortfolio();
    const { container } = render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toHaveTextContent(
        "HK$390.00",
      );
    });

    fireEvent.click(screen.getByTestId("portfolio-sort-worst_pnl"));

    expect(screen.getByTestId("portfolio-sort-worst_pnl")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getDesktopTickerOrder(container)).toEqual([
      "1299.HK",
      "MSFT",
      "NVDA",
      "0700.HK",
    ]);
    expect(getMobileTickerOrder(container)).toEqual([
      "1299.HK",
      "MSFT",
      "NVDA",
      "0700.HK",
    ]);
  });

  it("reorders desktop rows and mobile cards accurately when clicking Best %", async () => {
    seedDistinctSortPortfolio();
    const { container } = render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toHaveTextContent(
        "HK$390.00",
      );
    });

    fireEvent.click(screen.getByTestId("portfolio-sort-best_pnl"));

    expect(screen.getByTestId("portfolio-sort-best_pnl")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getDesktopTickerOrder(container)).toEqual([
      "0700.HK",
      "NVDA",
      "MSFT",
      "1299.HK",
    ]);
    expect(getMobileTickerOrder(container)).toEqual([
      "0700.HK",
      "NVDA",
      "MSFT",
      "1299.HK",
    ]);
  });

  it("reorders desktop rows and mobile cards accurately on A–Z and restores Priority urgency order on return", async () => {
    seedDistinctSortPortfolio();
    const { container } = render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(getDesktopTickerOrder(container)).toEqual([
        "1299.HK",
        "NVDA",
        "0700.HK",
        "MSFT",
      ]);
    });

    fireEvent.click(screen.getByTestId("portfolio-sort-alpha"));
    expect(screen.getByTestId("portfolio-sort-alpha")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getDesktopTickerOrder(container)).toEqual([
      "0700.HK",
      "1299.HK",
      "MSFT",
      "NVDA",
    ]);
    expect(getMobileTickerOrder(container)).toEqual([
      "0700.HK",
      "1299.HK",
      "MSFT",
      "NVDA",
    ]);

    fireEvent.click(screen.getByTestId("portfolio-sort-priority"));
    expect(screen.getByTestId("portfolio-sort-priority")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getDesktopTickerOrder(container)).toEqual([
      "1299.HK",
      "NVDA",
      "0700.HK",
      "MSFT",
    ]);
    expect(getMobileTickerOrder(container)).toEqual([
      "1299.HK",
      "NVDA",
      "0700.HK",
      "MSFT",
    ]);
  });

  it("fires playDeskSound('tick') when selecting an inactive sort pill and stays silent when re-clicking the active pill", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      seedDistinctSortPortfolio();
      render(<PortfolioCopilotPanel />);

      await waitFor(() => {
        expect(
          screen.getByTestId("portfolio-holdings-sort-bar"),
        ).toBeInTheDocument();
      });

      // Re-clicking default active Priority -> strictly silent
      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("portfolio-sort-priority"));
      expect(soundSpy).not.toHaveBeenCalled();

      // Clicking inactive Largest -> fires tick once
      fireEvent.click(screen.getByTestId("portfolio-sort-value"));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(soundSpy).toHaveBeenCalledTimes(1);

      // Re-clicking already-active Largest -> strictly silent
      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("portfolio-sort-value"));
      expect(soundSpy).not.toHaveBeenCalled();

      // Clicking inactive Best % -> fires tick once
      fireEvent.click(screen.getByTestId("portfolio-sort-best_pnl"));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(soundSpy).toHaveBeenCalledTimes(1);
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("combines cleanly with holdingsFilter and Hide $ privacy mask without leaking dollar balances", async () => {
    seedDistinctSortPortfolio();
    const { container } = render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toHaveTextContent(
        "HK$390.00",
      );
    });

    // Enable Hide $ privacy mask
    fireEvent.click(screen.getByTestId("portfolio-privacy-toggle-btn"));
    expect(
      screen.getByTestId("portfolio-holding-value-0700.HK"),
    ).toHaveTextContent("Val ••••");
    expect(
      screen.getByTestId("portfolio-holding-pnl-0700.HK"),
    ).toHaveTextContent("•••• (+30.0%)");

    // Sort by Best % -> ["0700.HK", "NVDA", "MSFT", "1299.HK"] while keeping values masked
    fireEvent.click(screen.getByTestId("portfolio-sort-best_pnl"));
    expect(getDesktopTickerOrder(container)).toEqual([
      "0700.HK",
      "NVDA",
      "MSFT",
      "1299.HK",
    ]);
    expect(
      screen.getByTestId("portfolio-holding-value-MSFT"),
    ).toHaveTextContent("Val ••••");

    // Combine with HKEX filter -> preserves Best % order among HKEX rows (0700.HK +30% before 1299.HK -20%)
    fireEvent.click(screen.getByTestId("portfolio-filter-hk"));
    expect(getDesktopTickerOrder(container)).toEqual(["0700.HK", "1299.HK"]);
    expect(getMobileTickerOrder(container)).toEqual(["0700.HK", "1299.HK"]);

    // Switch to Worst % while HKEX filter & Hide $ remain active -> flips HKEX rows to 1299.HK before 0700.HK
    fireEvent.click(screen.getByTestId("portfolio-sort-worst_pnl"));
    expect(getDesktopTickerOrder(container)).toEqual(["1299.HK", "0700.HK"]);
    expect(getMobileTickerOrder(container)).toEqual(["1299.HK", "0700.HK"]);
    expect(
      screen.getByTestId("portfolio-holding-value-1299.HK"),
    ).toHaveTextContent("Val ••••");
    expect(
      screen.getByTestId("portfolio-holding-pnl-1299.HK"),
    ).toHaveTextContent("•••• (-20.0%)");

    // Switch to US filter while Worst % stays active -> MSFT (+5%) before NVDA (+20%)
    fireEvent.click(screen.getByTestId("portfolio-filter-us"));
    expect(getDesktopTickerOrder(container)).toEqual(["MSFT", "NVDA"]);
  });

  it("preserves frozenRowOrder during inline thesis editing and enforces print:hidden & zero .al-glass / backdrop-blur invariants", async () => {
    seedDistinctSortPortfolio();
    const { container } = render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(getDesktopTickerOrder(container)).toEqual([
        "1299.HK",
        "NVDA",
        "0700.HK",
        "MSFT",
      ]);
    });

    // Craft & print invariants on sort bar
    const sortBar = screen.getByTestId("portfolio-holdings-sort-bar");
    expect(sortBar.className).toContain("print:hidden");
    expect(sortBar.className).toContain("flex");
    expect(sortBar.className).toContain("flex-wrap");
    expect(sortBar.className).toContain("items-center");
    expect(sortBar.className).toContain("gap-1.5");
    expect(sortBar.className).toContain("min-w-0");
    expect(sortBar.className).toContain("max-w-full");
    expect(sortBar.className).not.toContain("al-glass");
    expect(sortBar.className).not.toContain("backdrop-blur");
    expect(sortBar.querySelector(".al-glass")).toBeNull();
    expect(sortBar.innerHTML).not.toContain("al-glass");
    expect(sortBar.innerHTML).not.toContain("backdrop-blur");
    expect(sortBar.innerHTML).not.toContain("al-chip-btn");

    // Open inline thesis editor on 1299.HK (locks frozenRowOrder to current Priority order)
    fireEvent.click(screen.getByTestId("portfolio-edit-thesis-1299.HK"));
    expect(
      screen.getByTestId("portfolio-thesis-editor-1299.HK"),
    ).toBeInTheDocument();

    // Clicking Best % mid-edit MUST NOT jump rows while thesis editor is open
    fireEvent.click(screen.getByTestId("portfolio-sort-best_pnl"));
    expect(screen.getByTestId("portfolio-sort-best_pnl")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getDesktopTickerOrder(container)).toEqual([
      "1299.HK",
      "NVDA",
      "0700.HK",
      "MSFT",
    ]);
    expect(getMobileTickerOrder(container)).toEqual([
      "1299.HK",
      "NVDA",
      "0700.HK",
      "MSFT",
    ]);

    // Closing the thesis editor immediately releases the freeze into Best % order
    fireEvent.click(screen.getByTestId("portfolio-thesis-cancel-1299.HK"));
    expect(getDesktopTickerOrder(container)).toEqual([
      "0700.HK",
      "NVDA",
      "MSFT",
      "1299.HK",
    ]);
    expect(getMobileTickerOrder(container)).toEqual([
      "0700.HK",
      "NVDA",
      "MSFT",
      "1299.HK",
    ]);
  });
});
