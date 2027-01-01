/**
 * Cycle 190 Track 190A (208th Vitest suite — 20 focused tests):
 * PortfolioRiskAllocator Conditional Side Filter (All / Long / Short) &
 * Candidate Search Input (US/HKEX ticker, name & HKEX numeric shorthand +
 * mobile-safe stacking + graceful empty filter state with 1-click Reset Filters).
 * - 7 pure unit tests for extended `filterAndSortAllocatedRows`
 * - 4 component tests for conditional `allocator-side-filter`
 * - 6 component tests for conditional `allocator-search-input`, HKEX shorthand,
 *   empty filter state & canonical full-basket integrity
 * - 3 privacy, 390px mobile stacking, print-hygiene & solid-surface guardrail tests
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PortfolioRiskAllocator,
  clearPortfolioAllocatorCache,
  filterAndSortAllocatedRows,
  type AllocatedPositionRow,
  type AllocatorTableSideFilter,
  type AllocatorTableSortMode,
  type AllocatorWatchlistRow,
} from "@/components/PortfolioRiskAllocator";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/list",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchSignalCard: vi.fn(),
}));

function makeAllocatedRow(
  overrides: Partial<AllocatedPositionRow> & { ticker: string },
): AllocatedPositionRow {
  const isHk = overrides.ticker.endsWith(".HK");
  return {
    name: overrides.ticker,
    signal: overrides.side === "SHORT" ? "BEARISH" : "BULLISH",
    side: "LONG",
    conviction: 4,
    confidencePct: 80,
    spot: 100,
    stop: 90,
    target: 120,
    plannedRr: 2,
    stopBasis: "Support",
    stopDistancePct: 10,
    riskPerShare: 10,
    boardLotSize: isHk ? 100 : null,
    lots: isHk ? 1 : null,
    shares: 10,
    notional: 1000,
    weightPct: 4,
    maxRisk: 100,
    riskPctOfAccount: 0.4,
    oneLotCost: isHk ? 10000 : null,
    oneLotRisk: isHk ? 1000 : null,
    isCapitalCapped: false,
    earningsHaircutApplied: false,
    status: "sized",
    ...overrides,
  };
}

function makeCard(
  overrides: Partial<SignalCard> & { id: number; ticker: string },
): SignalCard {
  return {
    run_id: `run-${overrides.id}`,
    agent_id: 1,
    signal: "BULLISH",
    signal_type: "equity",
    confidence: 0.82,
    conviction: 4,
    conviction_stated: true,
    one_line: "Clean trend above support.",
    key_catalyst: "Earnings momentum remains solid.",
    key_risk: "Loss of support invalidates setup.",
    validation_score: "verified",
    supply_chain_impact: null,
    sources: null,
    numerical_claims: null,
    sector_context: null,
    created_at: "2026-12-20T08:00:00Z",
    status: "active",
    price_snapshot: [{ ticker: overrides.ticker, price: 200, currency: "USD" }],
    technical_snapshot: [{ ticker: overrides.ticker, support: 190, sma50: 185 }],
    ...overrides,
  };
}

/**
 * US LONG fixtures at default $25,000, 1% ($250 risk budget):
 * - MSFT: spot $500, stop $410 ($90 risk/sh) -> 2 sh, $1,000 notional, $180 risk (0.72%)
 * - NVDA: spot $1,000, stop $930 ($70 risk/sh) -> 3 sh, $3,000 notional, $210 risk (0.84%)
 * - AAPL: spot $250, stop $200 ($50 risk/sh) -> 5 sh, $1,250 notional, $250 risk (1.00%)
 */
function makeMsftLongRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 901,
    ticker: "MSFT",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "MSFT", price: 500, currency: "USD" }],
    technical_snapshot: [{ ticker: "MSFT", support: 410, sma50: 405 }],
  });
  return {
    ticker: "MSFT",
    name: "Microsoft Corp",
    signal: "BULLISH",
    conviction: 4,
    confidencePct: 80,
    leadCardId: card.id,
    cards: [card],
  };
}

function makeNvdaLongRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 902,
    ticker: "NVDA",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "NVDA", price: 1000, currency: "USD" }],
    technical_snapshot: [{ ticker: "NVDA", support: 930, sma50: 920 }],
  });
  return {
    ticker: "NVDA",
    name: "NVIDIA Corp",
    signal: "BULLISH",
    conviction: 5,
    confidencePct: 86,
    leadCardId: card.id,
    cards: [card],
  };
}

function makeAaplLongRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 903,
    ticker: "AAPL",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "AAPL", price: 250, currency: "USD" }],
    technical_snapshot: [{ ticker: "AAPL", support: 200, sma50: 195 }],
  });
  return {
    ticker: "AAPL",
    name: "Apple Inc",
    signal: "BULLISH",
    conviction: 4,
    confidencePct: 82,
    leadCardId: card.id,
    cards: [card],
  };
}

/**
 * US SHORT fixtures at default $25,000, 1% ($250 risk budget):
 * - TSLA: spot $200, resistance $225 ($25 risk/sh) -> 10 sh, $2,000 notional, $250 risk (1.00%)
 * - LLY: spot $800, resistance $840 ($40 risk/sh) -> 6 sh, $4,800 notional, $240 risk (0.96%)
 */
function makeTslaShortRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 904,
    ticker: "TSLA",
    signal: "BEARISH",
    price_snapshot: [{ ticker: "TSLA", price: 200, currency: "USD" }],
    technical_snapshot: [{ ticker: "TSLA", resistance: 225, sma50: 230 }],
  });
  return {
    ticker: "TSLA",
    name: "Tesla Inc",
    signal: "BEARISH",
    conviction: 4,
    confidencePct: 79,
    leadCardId: card.id,
    cards: [card],
  };
}

function makeLlyShortRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 905,
    ticker: "LLY",
    signal: "BEARISH",
    price_snapshot: [{ ticker: "LLY", price: 800, currency: "USD" }],
    technical_snapshot: [{ ticker: "LLY", resistance: 840, sma50: 850 }],
  });
  return {
    ticker: "LLY",
    name: "Eli Lilly",
    signal: "BEARISH",
    conviction: 4,
    confidencePct: 81,
    leadCardId: card.id,
    cards: [card],
  };
}

function makeMissingStopShortRow(
  ticker = "GME",
  name = "GameStop Corp",
): AllocatorWatchlistRow {
  return {
    ticker,
    name,
    signal: "BEARISH",
    conviction: 3,
    confidencePct: 68,
    leadCardId: null,
    cards: [],
  };
}

/** HKEX fixtures (2 LONG + 1 SHORT) */
function makeHkTencentLongRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 911,
    ticker: "0700.HK",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "0700.HK", price: 340, currency: "HKD" }],
    technical_snapshot: [{ ticker: "0700.HK", support: 332, sma50: 325 }],
  });
  return {
    ticker: "0700.HK",
    name: "Tencent 騰訊",
    signal: "BULLISH",
    conviction: 5,
    confidencePct: 84,
    leadCardId: card.id,
    cards: [card],
  };
}

function makeHkBabaShortRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 912,
    ticker: "9988.HK",
    signal: "BEARISH",
    price_snapshot: [{ ticker: "9988.HK", price: 100, currency: "HKD" }],
    technical_snapshot: [{ ticker: "9988.HK", resistance: 105, sma50: 108 }],
  });
  return {
    ticker: "9988.HK",
    name: "Alibaba 阿里巴巴",
    signal: "BEARISH",
    conviction: 4,
    confidencePct: 80,
    leadCardId: card.id,
    cards: [card],
  };
}

function makeHkHsbcLongRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 913,
    ticker: "0005.HK",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "0005.HK", price: 70, currency: "HKD" }],
    technical_snapshot: [{ ticker: "0005.HK", support: 67, sma50: 66 }],
  });
  return {
    ticker: "0005.HK",
    name: "HSBC Holdings 滙豐",
    signal: "BULLISH",
    conviction: 3,
    confidencePct: 77,
    leadCardId: card.id,
    cards: [card],
  };
}

function getDesktopRowTickers(): string[] {
  const table = screen.getByTestId("allocator-desktop-table");
  return Array.from(
    table.querySelectorAll<HTMLElement>('[data-testid^="allocator-row-"]'),
  ).map((el) => el.dataset.testid?.replace("allocator-row-", "") ?? "");
}

function getMobileRowTickers(): string[] {
  const mobile = screen.getByTestId("allocator-mobile-cards");
  return Array.from(
    mobile.querySelectorAll<HTMLElement>(
      '[data-testid^="allocator-mobile-row-"]',
    ),
  ).map((el) => el.dataset.testid?.replace("allocator-mobile-row-", "") ?? "");
}

beforeEach(() => {
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearTradeJournal();
  clearPortfolioState();
  clearTickerNotes();
  resetPersonalRiskProfile();
  clearPortfolioAllocatorCache();
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-20T09:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 0,
    inverse_rate: 0,
    as_of: "2026-12-20T09:00:00Z",
    source: "yfinance",
    cached: false,
  });
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearTradeJournal();
  clearPortfolioState();
  clearTickerNotes();
  resetPersonalRiskProfile();
  clearPortfolioAllocatorCache();
  vi.restoreAllMocks();
});

// ── Part A: Pure Unit Tests for Extended filterAndSortAllocatedRows (7 tests) ─

describe("filterAndSortAllocatedRows side & search extensions (pure unit tests)", () => {
  const sampleRows: AllocatedPositionRow[] = [
    makeAllocatedRow({
      ticker: "MSFT",
      name: "Microsoft Corp",
      side: "LONG",
      notional: 1000,
      riskPctOfAccount: 0.72,
      status: "sized",
    }),
    makeAllocatedRow({
      ticker: "TSLA",
      name: "Tesla Inc",
      side: "SHORT",
      notional: 2000,
      riskPctOfAccount: 1.0,
      status: "sized",
    }),
    makeAllocatedRow({
      ticker: "0700.HK",
      name: "Tencent 騰訊",
      side: "LONG",
      notional: 34000,
      riskPctOfAccount: 0.85,
      status: "sized",
    }),
    makeAllocatedRow({
      ticker: "0007.HK",
      name: "Hoifu Energy",
      side: "SHORT",
      notional: 0,
      riskPctOfAccount: 0,
      shares: 0,
      status: "below_one_lot",
    }),
    makeAllocatedRow({
      ticker: "0005.HK",
      name: "HSBC Holdings 滙豐",
      side: "LONG",
      notional: 28000,
      riskPctOfAccount: 0.6,
      status: "sized",
    }),
    makeAllocatedRow({
      ticker: "GME",
      name: "GameStop Corp",
      side: "SHORT",
      notional: 0,
      riskPctOfAccount: 0,
      shares: 0,
      stop: null,
      status: "missing_levels",
    }),
  ];

  it("1. keeps 100% identical default order in a fresh array when side and query are omitted or blank", () => {
    const expected = ["MSFT", "TSLA", "0700.HK", "0007.HK", "0005.HK", "GME"];
    const omitted = filterAndSortAllocatedRows(sampleRows);
    const blank = filterAndSortAllocatedRows(sampleRows, {
      side: "all",
      query: "   \t  ",
      sizedOnly: false,
      sortBy: "default",
    });

    expect(omitted.map((r) => r.ticker)).toEqual(expected);
    expect(blank.map((r) => r.ticker)).toEqual(expected);
    expect(omitted).not.toBe(sampleRows);
    expect(blank).not.toBe(sampleRows);
  });

  it("2. filters strictly by side ('long' keeps LONG, 'short' keeps SHORT, 'all' keeps both)", () => {
    const longs = filterAndSortAllocatedRows(sampleRows, { side: "long" });
    const shorts = filterAndSortAllocatedRows(sampleRows, { side: "short" });
    const all = filterAndSortAllocatedRows(sampleRows, { side: "all" });

    expect(longs.map((r) => r.ticker)).toEqual(["MSFT", "0700.HK", "0005.HK"]);
    expect(longs.every((r) => r.side === "LONG")).toBe(true);

    expect(shorts.map((r) => r.ticker)).toEqual(["TSLA", "0007.HK", "GME"]);
    expect(shorts.every((r) => r.side === "SHORT")).toBe(true);

    expect(all).toHaveLength(sampleRows.length);
  });

  it("3. matches trimmed, case-insensitive ticker symbols and English/CJK company names", () => {
    expect(
      filterAndSortAllocatedRows(sampleRows, { query: "  msft " }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["MSFT"]);

    expect(
      filterAndSortAllocatedRows(sampleRows, { query: "microsoft" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["MSFT"]);

    expect(
      filterAndSortAllocatedRows(sampleRows, { query: "騰訊" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["0700.HK"]);

    expect(
      filterAndSortAllocatedRows(sampleRows, { query: "CORP" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["MSFT", "GME"]);
  });

  it("4. resolves canonical HKEX numeric shorthand (700 / 0700 / 00700 / HKEX:700) without false-matching 007 to 0700.HK", () => {
    for (const q of ["700", "0700", "00700", "700.hk", "00700.HK", "HKEX:700"]) {
      expect(
        filterAndSortAllocatedRows(sampleRows, { query: q }).map(
          (r) => r.ticker,
        ),
      ).toEqual(["0700.HK"]);
    }

    // "007" and "007.HK" strictly match 0007.HK and NEVER false-match 0700.HK
    expect(
      filterAndSortAllocatedRows(sampleRows, { query: "007" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["0007.HK"]);
    expect(
      filterAndSortAllocatedRows(sampleRows, { query: "007.HK" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["0007.HK"]);
    expect(
      filterAndSortAllocatedRows(
        [makeAllocatedRow({ ticker: "0700.HK", name: "Tencent 騰訊" })],
        { query: "007" },
      ),
    ).toEqual([]);

    // Leading-zero 5-digit HSBC shorthand and unpadded row ticker normalization
    expect(
      filterAndSortAllocatedRows(sampleRows, { query: "00005" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["0005.HK"]);
    expect(
      filterAndSortAllocatedRows(
        [
          makeAllocatedRow({ ticker: "700.HK", name: "Tencent" }),
          makeAllocatedRow({ ticker: "9988.HK", name: "Alibaba" }),
        ],
        { query: "0700" },
      ).map((r) => r.ticker),
    ).toEqual(["700.HK"]);
  });

  it("5. composes side, query, sizedOnly, and all 4 sort lenses cleanly", () => {
    const composedByNotional = filterAndSortAllocatedRows(sampleRows, {
      side: "long",
      sizedOnly: true,
      query: ".hk",
      sortBy: "notional",
    });
    expect(composedByNotional.map((r) => r.ticker)).toEqual([
      "0700.HK",
      "0005.HK",
    ]);

    const composedByAlpha = filterAndSortAllocatedRows(sampleRows, {
      side: "long",
      sizedOnly: true,
      query: ".hk",
      sortBy: "alpha",
    });
    expect(composedByAlpha.map((r) => r.ticker)).toEqual([
      "0005.HK",
      "0700.HK",
    ]);

    const composedShortSized = filterAndSortAllocatedRows(sampleRows, {
      side: "short",
      sizedOnly: true,
      sortBy: "risk",
    });
    expect(composedShortSized.map((r) => r.ticker)).toEqual(["TSLA"]);
  });

  it("6. returns fresh empty arrays cleanly on non-matching intersections, empty inputs, and blank row names", () => {
    const emptyInput: AllocatedPositionRow[] = [];
    const emptyRes = filterAndSortAllocatedRows(emptyInput, {
      side: "long",
      query: "NVDA",
    });
    expect(emptyRes).toEqual([]);
    expect(emptyRes).not.toBe(emptyInput);

    // Side + search conflict (TSLA is SHORT, filtering side=long)
    expect(
      filterAndSortAllocatedRows(sampleRows, { side: "long", query: "TSLA" }),
    ).toEqual([]);

    // Blank row name should not throw
    const blankNameRows = [
      makeAllocatedRow({ ticker: "NVDA", name: "", side: "LONG" }),
    ];
    expect(
      filterAndSortAllocatedRows(blankNameRows, { query: "nvda" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["NVDA"]);
    expect(
      filterAndSortAllocatedRows(blankNameRows, { query: "ZZZZ" }),
    ).toEqual([]);
  });

  it("7. never mutates deeply frozen inputs or row objects across all side/query/sort combinations", () => {
    const frozenInput = Object.freeze(
      sampleRows.map((row) => Object.freeze({ ...row })),
    );
    const originalOrder = frozenInput.map((r) => r.ticker);

    const sides: AllocatorTableSideFilter[] = ["all", "long", "short"];
    const sorts: AllocatorTableSortMode[] = [
      "default",
      "notional",
      "risk",
      "alpha",
    ];
    const queries = ["", "700", "corp", "007"];

    for (const side of sides) {
      for (const sortBy of sorts) {
        for (const query of queries) {
          const result = filterAndSortAllocatedRows(frozenInput, {
            side,
            sortBy,
            query,
            sizedOnly: false,
          });
          expect(result).not.toBe(frozenInput);
          expect(frozenInput.map((r) => r.ticker)).toEqual(originalOrder);
        }
      }
    }
  });
});

// ── Part B: Conditional Side Filter Component Tests (4 tests) ────────────────

describe("PortfolioRiskAllocator conditional side filter (component tests)", () => {
  it("8. hides allocator-side-filter when all rows share one side or < 2 rows exist, and renders All/Long/Short counts ONLY on mixed sides", () => {
    // 1 row -> entire controls hidden
    const { rerender } = render(
      <PortfolioRiskAllocator rows={[makeMsftLongRow()]} market="us" />,
    );
    expect(
      screen.queryByTestId("allocator-side-filter"),
    ).not.toBeInTheDocument();

    // 2 LONG rows -> controls shown, side filter hidden
    rerender(
      <PortfolioRiskAllocator
        rows={[makeMsftLongRow(), makeNvdaLongRow()]}
        market="us"
      />,
    );
    expect(screen.getByTestId("allocator-table-controls")).toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-side-filter"),
    ).not.toBeInTheDocument();

    // 2 SHORT rows -> controls shown, side filter hidden
    rerender(
      <PortfolioRiskAllocator
        rows={[makeTslaShortRow(), makeLlyShortRow()]}
        market="us"
      />,
    );
    expect(screen.getByTestId("allocator-table-controls")).toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-side-filter"),
    ).not.toBeInTheDocument();

    // Mixed (2 LONG + 1 SHORT) -> side filter rendered with exact ARIA & counts
    rerender(
      <PortfolioRiskAllocator
        rows={[makeMsftLongRow(), makeNvdaLongRow(), makeTslaShortRow()]}
        market="us"
      />,
    );
    const sideGroup = screen.getByTestId("allocator-side-filter");
    expect(sideGroup).toHaveAttribute("role", "group");
    expect(sideGroup).toHaveAttribute(
      "aria-label",
      "Filter allocation candidates by side",
    );
    expect(screen.getByTestId("allocator-side-all")).toHaveTextContent(
      "All (3)",
    );
    expect(screen.getByTestId("allocator-side-long")).toHaveTextContent(
      "Long (2)",
    );
    expect(screen.getByTestId("allocator-side-short")).toHaveTextContent(
      "Short (1)",
    );
  });

  it("9. filters desktop & mobile rows on Long/Short/All clicks with brushed-gold active state and plays tick sound strictly on change", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockImplementation(() => false);

    render(
      <PortfolioRiskAllocator
        rows={[
          makeMsftLongRow(),
          makeTslaShortRow(),
          makeNvdaLongRow(),
          makeLlyShortRow(),
        ]}
        market="us"
      />,
    );

    const allBtn = screen.getByTestId("allocator-side-all");
    const longBtn = screen.getByTestId("allocator-side-long");
    const shortBtn = screen.getByTestId("allocator-side-short");

    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("data-active", "true");
    expect(screen.queryByTestId("allocator-table-count")).not.toBeInTheDocument();

    // Clicking already-active All does NOT fire sound
    fireEvent.click(allBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to Long (2)
    fireEvent.click(longBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(longBtn).toHaveAttribute("aria-pressed", "true");
    expect(longBtn).toHaveAttribute("data-active", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(allBtn).toHaveAttribute("data-active", "false");
    expect(longBtn.className).toContain("border-[var(--al-gold)]");
    expect(longBtn.className).toContain("bg-[#fef9eb]");
    expect(longBtn.className).toContain("text-[#7c5a00]");
    expect(longBtn.className).toContain("dark:bg-[#241d0c]");
    expect(longBtn.className).toContain("dark:text-[#f5d57a]");
    expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
      "Showing 2 of 4",
    );
    expect(getDesktopRowTickers()).toEqual(["MSFT", "NVDA"]);
    expect(getMobileRowTickers()).toEqual(["MSFT", "NVDA"]);

    // Clicking already-active Long does NOT fire sound
    fireEvent.click(longBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switch to Short (2)
    fireEvent.click(shortBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(shortBtn).toHaveAttribute("aria-pressed", "true");
    expect(shortBtn).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
      "Showing 2 of 4",
    );
    expect(getDesktopRowTickers()).toEqual(["TSLA", "LLY"]);
    expect(getMobileRowTickers()).toEqual(["TSLA", "LLY"]);

    // Switch back to All (4) -> restores rows & hides count badge
    fireEvent.click(allBtn);
    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByTestId("allocator-table-count")).not.toBeInTheDocument();
    expect(getDesktopRowTickers()).toEqual(["MSFT", "TSLA", "NVDA", "LLY"]);
    expect(getMobileRowTickers()).toEqual(["MSFT", "TSLA", "NVDA", "LLY"]);
  });

  it("10. auto-disengages active side filter cleanly when Skip In-Book removes the only SHORT row (zero console/useEffect warnings)", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    upsertPortfolioHolding({
      ticker: "TSLA",
      shares: 5,
      avgCost: 205,
      currency: "USD",
    });

    render(
      <PortfolioRiskAllocator
        rows={[makeMsftLongRow(), makeNvdaLongRow(), makeTslaShortRow()]}
        market="us"
      />,
    );

    fireEvent.click(screen.getByTestId("allocator-side-short"));
    expect(getDesktopRowTickers()).toEqual(["TSLA"]);
    expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
      "Showing 1 of 3",
    );

    // Skip In-Book removes TSLA -> remaining 2 rows are both LONG -> mixed sides gone!
    fireEvent.click(screen.getByTestId("allocator-skip-inbook-btn"));
    expect(
      screen.queryByTestId("allocator-side-filter"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-table-count"),
    ).not.toBeInTheDocument();
    expect(getDesktopRowTickers()).toEqual(["MSFT", "NVDA"]);
    expect(getMobileRowTickers()).toEqual(["MSFT", "NVDA"]);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("11. displays Showing X of Y when Side Filter is active even when all rows are sized (Sized Only toggle absent)", () => {
    render(
      <PortfolioRiskAllocator
        rows={[makeMsftLongRow(), makeTslaShortRow()]}
        market="us"
      />,
    );

    // 2 sized rows -> Sized Only absent, Search absent (< 3 rows), Side Filter visible
    expect(
      screen.queryByTestId("allocator-filter-sized-only"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-search-input"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("allocator-side-filter")).toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-table-count"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("allocator-side-short"));
    expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
      "Showing 1 of 2",
    );
    expect(getDesktopRowTickers()).toEqual(["TSLA"]);
  });
});

// ── Part C: Conditional Candidate Search & Empty Filter State (6 tests) ──────

describe("PortfolioRiskAllocator candidate search & graceful empty state (component tests)", () => {
  it("12. renders search input ONLY when displayRowList.length >= 3 and auto-disengages cleanly when Skip In-Book drops rows below 3", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    // Mark AAPL held in portfolio before mount
    upsertPortfolioHolding({
      ticker: "AAPL",
      shares: 10,
      avgCost: 240,
      currency: "USD",
    });

    // 2 rows -> no search input
    const { rerender } = render(
      <PortfolioRiskAllocator
        rows={[makeMsftLongRow(), makeNvdaLongRow()]}
        market="us"
      />,
    );
    expect(
      screen.queryByTestId("allocator-search-input"),
    ).not.toBeInTheDocument();

    // 3 rows -> search input appears
    rerender(
      <PortfolioRiskAllocator
        rows={[makeMsftLongRow(), makeNvdaLongRow(), makeAaplLongRow()]}
        market="us"
      />,
    );

    const searchInput = screen.getByTestId("allocator-search-input");
    fireEvent.change(searchInput, { target: { value: "MSFT" } });
    expect(getDesktopRowTickers()).toEqual(["MSFT"]);
    expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
      "Showing 1 of 3",
    );

    // Skip In-Book drops 3 rows -> 2 rows -> search hides & effectiveSearchQuery resets to ""
    fireEvent.click(screen.getByTestId("allocator-skip-inbook-btn"));
    expect(
      screen.queryByTestId("allocator-search-input"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-table-count"),
    ).not.toBeInTheDocument();
    expect(getDesktopRowTickers()).toEqual(["MSFT", "NVDA"]);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("13. filters live by US ticker & company name, toggles count badge, and clears via clear button & Escape with tick audio", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockImplementation(() => false);

    render(
      <PortfolioRiskAllocator
        rows={[makeMsftLongRow(), makeNvdaLongRow(), makeAaplLongRow()]}
        market="us"
      />,
    );

    const input = screen.getByTestId("allocator-search-input");
    expect(
      screen.queryByTestId("allocator-search-clear"),
    ).not.toBeInTheDocument();

    // Escape on empty input does NOT play sound
    fireEvent.keyDown(input, { key: "Escape" });
    expect(soundSpy).not.toHaveBeenCalled();

    // Whitespace-only shows clear button but does NOT activate count badge or hide rows
    fireEvent.change(input, { target: { value: "   " } });
    expect(screen.getByTestId("allocator-search-clear")).toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-table-count"),
    ).not.toBeInTheDocument();
    expect(getDesktopRowTickers()).toEqual(["MSFT", "NVDA", "AAPL"]);

    // Search by company name ("apple")
    fireEvent.change(input, { target: { value: "apple" } });
    expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
      "Showing 1 of 3",
    );
    expect(getDesktopRowTickers()).toEqual(["AAPL"]);
    expect(getMobileRowTickers()).toEqual(["AAPL"]);

    // Clear button resets query & fires tick
    fireEvent.click(screen.getByTestId("allocator-search-clear"));
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(input).toHaveValue("");
    expect(
      screen.queryByTestId("allocator-search-clear"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-table-count"),
    ).not.toBeInTheDocument();
    expect(getDesktopRowTickers()).toEqual(["MSFT", "NVDA", "AAPL"]);

    // Search by ticker ("nvda") then press Escape to clear with tick
    fireEvent.change(input, { target: { value: "nvda" } });
    expect(getDesktopRowTickers()).toEqual(["NVDA"]);
    fireEvent.keyDown(input, { key: "Escape" });
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(input).toHaveValue("");
    expect(getDesktopRowTickers()).toEqual(["MSFT", "NVDA", "AAPL"]);
  });

  it("14. resolves HKEX numeric shorthand (700 / 0700 / 00700) & CJK names live without false-matching 007 to 0700.HK", () => {
    render(
      <PortfolioRiskAllocator
        rows={[
          makeHkTencentLongRow(),
          makeHkBabaShortRow(),
          makeHkHsbcLongRow(),
        ]}
        market="hk"
      />,
    );

    const input = screen.getByTestId("allocator-search-input");

    for (const q of ["700", "0700", "00700", "騰訊"]) {
      fireEvent.change(input, { target: { value: q } });
      expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
        "Showing 1 of 3",
      );
      expect(getDesktopRowTickers()).toEqual(["0700.HK"]);
      expect(getMobileRowTickers()).toEqual(["0700.HK"]);
    }

    // "007" must NOT false-match 0700.HK -> shows graceful empty filter state
    fireEvent.change(input, { target: { value: "007" } });
    expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
      "Showing 0 of 3",
    );
    expect(screen.getByTestId("allocator-table-empty")).toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-desktop-table"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-mobile-cards"),
    ).not.toBeInTheDocument();
  });

  it("15. renders allocator-table-empty on zero-match filter intersections and 1-click Reset Filters clears sizedOnly, sideFilter & searchQuery with tick", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockImplementation(() => false);

    // 2 sized LONG + 1 unsized SHORT (GME)
    render(
      <PortfolioRiskAllocator
        rows={[
          makeMsftLongRow(),
          makeNvdaLongRow(),
          makeMissingStopShortRow("GME", "GameStop Corp"),
        ]}
        market="us"
      />,
    );

    // Choose A–Z sort, then engage Sized Only + Short + search query -> 0 matches
    fireEvent.click(screen.getByTestId("allocator-sort-alpha"));
    fireEvent.click(screen.getByTestId("allocator-filter-sized-only"));
    fireEvent.click(screen.getByTestId("allocator-side-short"));
    fireEvent.change(screen.getByTestId("allocator-search-input"), {
      target: { value: "GME" },
    });

    expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
      "Showing 0 of 3",
    );
    const emptyCard = screen.getByTestId("allocator-table-empty");
    expect(emptyCard).toBeInTheDocument();
    expect(emptyCard).toHaveTextContent("GME");
    expect(
      screen.queryByTestId("allocator-desktop-table"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-mobile-cards"),
    ).not.toBeInTheDocument();

    soundSpy.mockClear();

    // 1-click Reset Filters clears sizedOnly, sideFilter, and searchQuery with tick
    const resetBtn = screen.getByTestId("allocator-table-reset-btn");
    expect(resetBtn).toHaveTextContent("Reset Filters");
    fireEvent.click(resetBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByTestId("allocator-table-empty"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-table-count"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("allocator-search-input")).toHaveValue("");
    expect(screen.getByTestId("allocator-side-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("allocator-filter-sized-only")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    // Preserves A–Z sort order across all restored rows (GME -> MSFT -> NVDA)
    expect(getDesktopRowTickers()).toEqual(["GME", "MSFT", "NVDA"]);
    expect(getMobileRowTickers()).toEqual(["GME", "MSFT", "NVDA"]);
  });

  it("16. composes Search + Side Filter + Sized Only + Sort simultaneously and resets search/side cleanly on market switch", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const { rerender } = render(
      <PortfolioRiskAllocator
        rows={[
          makeMsftLongRow(),
          makeNvdaLongRow(),
          makeAaplLongRow(),
          makeTslaShortRow(),
          makeMissingStopShortRow("GME", "GameStop Corp"),
        ]}
        market="us"
      />,
    );

    // Search "corp" matches MSFT (LONG, sized), NVDA (LONG, sized), GME (SHORT, missing)
    fireEvent.change(screen.getByTestId("allocator-search-input"), {
      target: { value: "corp" },
    });
    expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
      "Showing 3 of 5",
    );
    expect(getDesktopRowTickers()).toEqual(["MSFT", "NVDA", "GME"]);

    // Add Side = Long + Sized Only + Sort = Largest -> NVDA ($3,000) before MSFT ($1,000)
    fireEvent.click(screen.getByTestId("allocator-side-long"));
    fireEvent.click(screen.getByTestId("allocator-filter-sized-only"));
    fireEvent.click(screen.getByTestId("allocator-sort-notional"));

    expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
      "Showing 2 of 5",
    );
    expect(getDesktopRowTickers()).toEqual(["NVDA", "MSFT"]);
    expect(getMobileRowTickers()).toEqual(["NVDA", "MSFT"]);

    // Switch market from US to HK -> searchQuery & sideFilter reset cleanly for HK basket
    rerender(
      <PortfolioRiskAllocator
        rows={[
          makeHkTencentLongRow(),
          makeHkBabaShortRow(),
          makeHkHsbcLongRow(),
        ]}
        market="hk"
      />,
    );

    expect(screen.getByTestId("allocator-search-input")).toHaveValue("");
    expect(screen.getByTestId("allocator-side-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getDesktopRowTickers()).toHaveLength(3);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("17. keeps full-basket KPIs, Arm Stops, Log Plans, Export CSV, Copy Order Ticket, and Save Note canonical even while filtered to 1 row or 0 rows", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <PortfolioRiskAllocator
        rows={[
          makeMsftLongRow(),
          makeNvdaLongRow(),
          makeTslaShortRow(),
          makeMissingStopShortRow("GME", "GameStop Corp"),
        ]}
        market="us"
      />,
    );

    // Narrow to 1 SHORT row (TSLA) via Side + Search
    fireEvent.click(screen.getByTestId("allocator-side-short"));
    fireEvent.change(screen.getByTestId("allocator-search-input"), {
      target: { value: "TSLA" },
    });
    expect(getDesktopRowTickers()).toEqual(["TSLA"]);

    // Full-basket KPIs still report all 3 sized setups ($1,000 + $3,000 + $2,000 = $6,000)
    expect(screen.getByTestId("allocator-kpi-sized")).toHaveTextContent(
      "3 / 4 listed",
    );
    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "$6,000",
    );
    expect(screen.getByTestId("allocator-arm-stops-btn")).toHaveTextContent(
      "Arm Sized Stops (3)",
    );
    expect(screen.getByTestId("allocator-log-journal-btn")).toHaveTextContent(
      "Log Sized Plans (3)",
    );
    expect(screen.getByTestId("allocator-export-csv-btn")).not.toBeDisabled();
    expect(screen.getByTestId("allocator-save-note-btn")).toHaveTextContent(
      "Save MSFT Note",
    );

    // Narrow further to 0 visible rows -> canonical actions & Copy Order Ticket still export full basket!
    fireEvent.change(screen.getByTestId("allocator-search-input"), {
      target: { value: "NOMATCH" },
    });
    expect(screen.getByTestId("allocator-table-empty")).toBeInTheDocument();
    expect(screen.getByTestId("allocator-kpi-sized")).toHaveTextContent(
      "3 / 4 listed",
    );
    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "$6,000",
    );
    expect(screen.getByTestId("allocator-arm-stops-btn")).toHaveTextContent(
      "Arm Sized Stops (3)",
    );
    expect(screen.getByTestId("allocator-log-journal-btn")).toHaveTextContent(
      "Log Sized Plans (3)",
    );
    expect(screen.getByTestId("allocator-export-csv-btn")).not.toBeDisabled();

    fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    const ticket = writeText.mock.calls[0][0] as string;
    expect(ticket).toContain("| MSFT |");
    expect(ticket).toContain("| NVDA |");
    expect(ticket).toContain("| TSLA |");
    expect(ticket).toContain("Needs technical stop (run desk): GME");
  });
});

// ── Part D: Privacy, Mobile 390px Stacking, Print & Guardrails (3 tests) ─────

describe("PortfolioRiskAllocator search & side filter privacy, mobile & craft guardrails", () => {
  it("18. preserves Hide $ privacy mask with zero raw dollar leaks in controls, empty state, and filtered rows", () => {
    render(
      <PortfolioRiskAllocator
        rows={[makeMsftLongRow(), makeNvdaLongRow(), makeTslaShortRow()]}
        market="us"
      />,
    );

    fireEvent.click(screen.getByTestId("allocator-privacy-toggle-btn"));
    fireEvent.click(screen.getByTestId("allocator-side-long"));
    fireEvent.change(screen.getByTestId("allocator-search-input"), {
      target: { value: "NVDA" },
    });

    const controls = screen.getByTestId("allocator-table-controls");
    expect(controls.textContent).not.toContain("$");
    expect(controls.textContent).not.toContain("HK$");

    expect(screen.getByTestId("allocator-row-NVDA").textContent).not.toContain(
      "$3,000",
    );
    expect(screen.getByTestId("allocator-mobile-notional-NVDA")).toHaveTextContent(
      "Notional ••••",
    );

    // Empty filter state also leaks zero currency symbols
    fireEvent.change(screen.getByTestId("allocator-search-input"), {
      target: { value: "ZZZZ" },
    });
    const emptyState = screen.getByTestId("allocator-table-empty");
    expect(emptyState.textContent).not.toContain("$");
    expect(emptyState.textContent).not.toContain("HK$");
  });

  it("19. enforces 390px mobile stacking classes on controls & search wrapper plus print suppression", () => {
    render(
      <PortfolioRiskAllocator
        rows={[makeMsftLongRow(), makeNvdaLongRow(), makeTslaShortRow()]}
        market="us"
      />,
    );

    const controls = screen.getByTestId("allocator-table-controls");
    expect(controls.className).toContain("al-print-hide");
    expect(controls.className).toContain("print:hidden");
    expect(controls.className).toContain("min-w-0");
    expect(controls.className).toContain("max-w-full");
    expect(controls.className).toContain("flex-col");
    expect(controls.className).toContain("sm:flex-row");
    expect(controls.className).toContain("sm:flex-wrap");

    const searchWrapper = screen.getByTestId("allocator-search-wrapper");
    expect(searchWrapper.className).toContain("relative");
    expect(searchWrapper.className).toContain("w-full");
    expect(searchWrapper.className).toContain("min-w-0");
    expect(searchWrapper.className).toContain("max-w-full");
    expect(searchWrapper.className).toContain("sm:w-44");

    const searchInput = screen.getByTestId("allocator-search-input");
    expect(searchInput.className).toContain("w-full");
    expect(searchInput.className).toContain("min-w-0");
    expect(searchInput.className).toContain("max-w-full");

    for (const testId of [
      "allocator-side-all",
      "allocator-side-long",
      "allocator-side-short",
    ]) {
      const btn = screen.getByTestId(testId);
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).toContain("shrink-0");
      expect(btn.className).toContain("whitespace-nowrap");
    }

    // Trigger empty filter state and verify responsive mobile-safe classes on reset button
    fireEvent.change(searchInput, { target: { value: "NOMATCH" } });
    const emptyState = screen.getByTestId("allocator-table-empty");
    expect(emptyState.className).toContain("min-w-0");
    expect(emptyState.className).toContain("max-w-full");
    const resetBtn = screen.getByTestId("allocator-table-reset-btn");
    expect(resetBtn.className).toContain("max-w-full");
    expect(resetBtn.className).toContain("shrink-0");
    expect(resetBtn.className).toContain("whitespace-nowrap");
  });

  it("20. enforces solid editorial surfaces with zero banned frosted-glass or blur tokens and zero .al-chip-btn on brushed-gold controls", () => {
    const bannedGlassToken = ["al", "glass"].join("-");
    const bannedBlurToken = ["backdrop", "blur"].join("-");
    const bannedGlassRegex = new RegExp(`\\b${bannedGlassToken}\\b`);
    const bannedBlurRegex = new RegExp(`\\b${bannedBlurToken}\\b`);

    const componentPath = path.resolve(
      __dirname,
      "../components/PortfolioRiskAllocator.tsx",
    );
    const source = fs.readFileSync(componentPath, "utf8");
    expect(source).not.toMatch(bannedGlassRegex);
    expect(source).not.toMatch(bannedBlurRegex);

    const { container } = render(
      <PortfolioRiskAllocator
        rows={[makeMsftLongRow(), makeNvdaLongRow(), makeTslaShortRow()]}
        market="us"
      />,
    );

    fireEvent.click(screen.getByTestId("allocator-side-short"));
    const searchInput = screen.getByTestId("allocator-search-input");
    expect(searchInput.className).toContain("bg-slate-50");
    expect(searchInput.className).toContain("dark:bg-[#1e293b]");

    // Trigger empty state too so Reset Filters button is inspected
    fireEvent.change(searchInput, { target: { value: "NOMATCH" } });

    expect(container.querySelector(`.${bannedGlassToken}`)).toBeNull();
    expect(container.innerHTML).not.toMatch(bannedGlassRegex);
    expect(container.innerHTML).not.toMatch(bannedBlurRegex);

    for (const testId of [
      "allocator-side-all",
      "allocator-side-long",
      "allocator-side-short",
      "allocator-table-reset-btn",
    ]) {
      const btn = screen.getByTestId(testId);
      expect(btn.className).not.toContain("al-chip-btn");
    }

    for (const testId of [
      "allocator-side-short",
      "allocator-table-reset-btn",
    ]) {
      const btn = screen.getByTestId(testId);
      expect(btn.className).toContain("border-[var(--al-gold)]");
      expect(btn.className).toContain("bg-[#fef9eb]");
      expect(btn.className).toContain("text-[#7c5a00]");
      expect(btn.className).toContain("dark:bg-[#241d0c]");
      expect(btn.className).toContain("dark:text-[#f5d57a]");
    }
  });
});
