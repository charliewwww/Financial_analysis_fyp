/**
 * Cycle 167 Track 167B (144th Vitest suite — 18 focused tests):
 * PortfolioRiskAllocator Candidate Table `Sized Only` Filter & 4-Lens Sort
 * - 7 pure unit tests for `filterAndSortAllocatedRows`
 * - 11 component tests for `allocator-table-controls`, `Sized Only (N)`,
 *   4-pill sort group (`Priority` / `Largest` / `Risk %` / `A–Z`), auto-disengage
 *   on `Skip In-Book` and account-size changes (zero `useEffect` warnings),
 *   simultaneous composition, canonical KPI/CTA preservation, `Hide $` privacy
 *   persistence, print/mobile hygiene, and zero `.al-glass` / `backdrop-blur` / `.al-chip-btn`.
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
    signal: "BULLISH",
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
 * Three US setups engineered so default US ($25,000, 1% = $250 risk budget) produces
 * four completely distinct DOM orders across Priority, Largest, Risk %, and A–Z:
 * - MSFT (Priority #1): spot $500, stop $410 ($90 risk/sh) -> 2 sh, $1,000 notional, $180 risk (0.72%)
 * - NVDA (Priority #2): spot $1,000, stop $930 ($70 risk/sh) -> 3 sh, $3,000 notional, $210 risk (0.84%)
 * - AAPL (Priority #3): spot $250, stop $200 ($50 risk/sh) -> 5 sh, $1,250 notional, $250 risk (1.00%)
 */
function makeMsftRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 701,
    ticker: "MSFT",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "MSFT", price: 500, currency: "USD" }],
    technical_snapshot: [{ ticker: "MSFT", support: 410, sma50: 405 }],
  });
  return {
    ticker: "MSFT",
    name: "Microsoft",
    signal: "BULLISH",
    conviction: 4,
    confidencePct: 80,
    leadCardId: card.id,
    cards: [card],
  };
}

function makeNvdaRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 702,
    ticker: "NVDA",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "NVDA", price: 1000, currency: "USD" }],
    technical_snapshot: [{ ticker: "NVDA", support: 930, sma50: 920 }],
  });
  return {
    ticker: "NVDA",
    name: "NVIDIA",
    signal: "BULLISH",
    conviction: 5,
    confidencePct: 86,
    leadCardId: card.id,
    cards: [card],
  };
}

function makeAaplRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 703,
    ticker: "AAPL",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "AAPL", price: 250, currency: "USD" }],
    technical_snapshot: [{ ticker: "AAPL", support: 200, sma50: 195 }],
  });
  return {
    ticker: "AAPL",
    name: "Apple",
    signal: "BULLISH",
    conviction: 4,
    confidencePct: 82,
    leadCardId: card.id,
    cards: [card],
  };
}

function makeMissingStopRow(ticker = "ZZZ", name = "Missing Stop Co"): AllocatorWatchlistRow {
  return {
    ticker,
    name,
    signal: "BULLISH",
    conviction: 3,
    confidencePct: 70,
    leadCardId: null,
    cards: [],
  };
}

/**
 * Two HKEX setups where default HK$250k (1% = HK$2,500 risk budget) creates a mixed state:
 * - 9988.HK: spot HK$100, stop HK$95 (100/lot, HK$500 risk/lot) -> 500 sh (5 lots) => sized
 * - 0700.HK: spot HK$520, stop HK$490 (100/lot, HK$3,000 risk/lot > HK$2,500) => below_one_lot
 * Raising account to HK$500k (1% = HK$5,000) sizes 0700.HK to 100 sh (1 lot) => all sized!
 */
function makeHkBabaRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 801,
    ticker: "9988.HK",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "9988.HK", price: 100, currency: "HKD" }],
    technical_snapshot: [{ ticker: "9988.HK", support: 95, sma50: 92 }],
  });
  return {
    ticker: "9988.HK",
    name: "Alibaba 阿里巴巴",
    signal: "BULLISH",
    conviction: 4,
    confidencePct: 81,
    leadCardId: card.id,
    cards: [card],
  };
}

function makeHkTencentBelowLotAt250kRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 802,
    ticker: "0700.HK",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "0700.HK", price: 520, currency: "HKD" }],
    technical_snapshot: [{ ticker: "0700.HK", support: 490, sma50: 485 }],
  });
  return {
    ticker: "0700.HK",
    name: "Tencent 騰訊",
    signal: "BULLISH",
    conviction: 4,
    confidencePct: 83,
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

// ── 1. Pure Unit Tests for filterAndSortAllocatedRows (7 tests) ──────────────

describe("filterAndSortAllocatedRows (pure unit tests)", () => {
  const sampleRows: AllocatedPositionRow[] = [
    makeAllocatedRow({
      ticker: "MSFT",
      notional: 2400,
      riskPctOfAccount: 0.72,
      status: "sized",
    }),
    makeAllocatedRow({
      ticker: "0700.HK",
      notional: 0,
      riskPctOfAccount: 0,
      shares: 0,
      status: "below_one_lot",
    }),
    makeAllocatedRow({
      ticker: "NVDA",
      notional: 8500,
      riskPctOfAccount: 0.84,
      status: "sized",
    }),
    makeAllocatedRow({
      ticker: "BRK.A",
      notional: 0,
      riskPctOfAccount: 0,
      shares: 0,
      status: "capital_exhausted",
    }),
    makeAllocatedRow({
      ticker: "AAPL",
      notional: 4100,
      riskPctOfAccount: 1.0,
      status: "sized",
    }),
    makeAllocatedRow({
      ticker: "TSLA",
      notional: 0,
      riskPctOfAccount: 0,
      shares: 0,
      stop: null,
      status: "missing_levels",
    }),
  ];

  it("1. preserves allocation engine order in a fresh array under default mode and omitted options", () => {
    const implicit = filterAndSortAllocatedRows(sampleRows);
    const explicit = filterAndSortAllocatedRows(sampleRows, {
      sortBy: "default",
    });

    const expected = ["MSFT", "0700.HK", "NVDA", "BRK.A", "AAPL", "TSLA"];
    expect(implicit.map((r) => r.ticker)).toEqual(expected);
    expect(explicit.map((r) => r.ticker)).toEqual(expected);
    expect(implicit).not.toBe(sampleRows);
    expect(explicit).not.toBe(sampleRows);
  });

  it("2. sorts by descending notional under 'notional' mode with zero-notional rows trailing cleanly", () => {
    const sorted = filterAndSortAllocatedRows(sampleRows, {
      sortBy: "notional",
    });

    expect(sorted.map((r) => r.ticker)).toEqual([
      "NVDA", // 8500
      "AAPL", // 4100
      "MSFT", // 2400
      "0700.HK", // 0 -> alpha tie-break
      "BRK.A", // 0
      "TSLA", // 0
    ]);
  });

  it("3. sorts by descending riskPctOfAccount under 'risk' mode independently of notional order", () => {
    const sorted = filterAndSortAllocatedRows(sampleRows, {
      sortBy: "risk",
    });

    expect(sorted.map((r) => r.ticker)).toEqual([
      "AAPL", // 1.00%
      "NVDA", // 0.84%
      "MSFT", // 0.72%
      "0700.HK", // 0% -> alpha tie-break
      "BRK.A", // 0%
      "TSLA", // 0%
    ]);
  });

  it("4. sorts ascending by ticker.localeCompare under 'alpha' mode across US and HKEX symbols", () => {
    const sorted = filterAndSortAllocatedRows(sampleRows, {
      sortBy: "alpha",
    });

    expect(sorted.map((r) => r.ticker)).toEqual([
      "0700.HK",
      "AAPL",
      "BRK.A",
      "MSFT",
      "NVDA",
      "TSLA",
    ]);
  });

  it("5. filters strictly to status === 'sized' when sizedOnly is true (excluding below_one_lot, capital_exhausted, missing_levels) across all 4 sort lenses", () => {
    const byDefault = filterAndSortAllocatedRows(sampleRows, {
      sizedOnly: true,
      sortBy: "default",
    });
    const byNotional = filterAndSortAllocatedRows(sampleRows, {
      sizedOnly: true,
      sortBy: "notional",
    });
    const byRisk = filterAndSortAllocatedRows(sampleRows, {
      sizedOnly: true,
      sortBy: "risk",
    });
    const byAlpha = filterAndSortAllocatedRows(sampleRows, {
      sizedOnly: true,
      sortBy: "alpha",
    });

    for (const list of [byDefault, byNotional, byRisk, byAlpha]) {
      expect(list).toHaveLength(3);
      expect(list.every((r) => r.status === "sized")).toBe(true);
    }

    expect(byDefault.map((r) => r.ticker)).toEqual(["MSFT", "NVDA", "AAPL"]);
    expect(byNotional.map((r) => r.ticker)).toEqual(["NVDA", "AAPL", "MSFT"]);
    expect(byRisk.map((r) => r.ticker)).toEqual(["AAPL", "NVDA", "MSFT"]);
    expect(byAlpha.map((r) => r.ticker)).toEqual(["AAPL", "MSFT", "NVDA"]);
  });

  it("6. applies deterministic tie-breakers for notional and risk modes and handles empty or all-unsized arrays", () => {
    // Notional tie -> descending riskPctOfAccount -> ascending ticker
    const notionalTies: AllocatedPositionRow[] = [
      makeAllocatedRow({ ticker: "MSFT", notional: 5000, riskPctOfAccount: 0.8 }),
      makeAllocatedRow({ ticker: "NVDA", notional: 5000, riskPctOfAccount: 1.0 }),
      makeAllocatedRow({ ticker: "AAPL", notional: 5000, riskPctOfAccount: 0.8 }),
      makeAllocatedRow({ ticker: "0700.HK", notional: 5000, riskPctOfAccount: 1.0 }),
    ];
    expect(
      filterAndSortAllocatedRows(notionalTies, { sortBy: "notional" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["0700.HK", "NVDA", "AAPL", "MSFT"]);

    // Risk % tie -> descending notional -> ascending ticker
    const riskTies: AllocatedPositionRow[] = [
      makeAllocatedRow({ ticker: "MSFT", notional: 3000, riskPctOfAccount: 1.0 }),
      makeAllocatedRow({ ticker: "NVDA", notional: 6000, riskPctOfAccount: 1.0 }),
      makeAllocatedRow({ ticker: "AAPL", notional: 6000, riskPctOfAccount: 1.0 }),
      makeAllocatedRow({ ticker: "0700.HK", notional: 3000, riskPctOfAccount: 1.0 }),
    ];
    expect(
      filterAndSortAllocatedRows(riskTies, { sortBy: "risk" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["AAPL", "NVDA", "0700.HK", "MSFT"]);

    // Empty array -> fresh empty array
    const emptyInput: AllocatedPositionRow[] = [];
    const emptyResult = filterAndSortAllocatedRows(emptyInput, {
      sizedOnly: true,
      sortBy: "notional",
    });
    expect(emptyResult).toEqual([]);
    expect(emptyResult).not.toBe(emptyInput);

    // All unsized with sizedOnly: true -> fresh empty array
    const allUnsized = [
      makeAllocatedRow({ ticker: "0700.HK", status: "below_one_lot", notional: 0, riskPctOfAccount: 0 }),
      makeAllocatedRow({ ticker: "TSLA", status: "missing_levels", notional: 0, riskPctOfAccount: 0 }),
    ];
    expect(
      filterAndSortAllocatedRows(allUnsized, {
        sizedOnly: true,
        sortBy: "alpha",
      }),
    ).toEqual([]);
  });

  it("7. never mutates deeply frozen input arrays or frozen row objects across all modes", () => {
    const frozenInput = Object.freeze(
      sampleRows.map((row) => Object.freeze({ ...row })),
    );
    const originalOrder = frozenInput.map((r) => r.ticker);

    const modes: AllocatorTableSortMode[] = [
      "default",
      "notional",
      "risk",
      "alpha",
    ];
    for (const sortBy of modes) {
      for (const sizedOnly of [false, true]) {
        const result = filterAndSortAllocatedRows(frozenInput, {
          sizedOnly,
          sortBy,
        });
        expect(result).not.toBe(frozenInput);
        expect(frozenInput.map((r) => r.ticker)).toEqual(originalOrder);
      }
    }
  });
});

// ── 2. Component Tests for PortfolioRiskAllocator Controls (11 tests) ────────

describe("PortfolioRiskAllocator table filter & 4-lens sort controls (component tests)", () => {
  it("8. hides allocator-table-controls when fewer than 2 rows are listed (0 or 1 row) and shows it at >= 2 rows", () => {
    const { rerender } = render(
      <PortfolioRiskAllocator rows={[]} market="us" />,
    );
    expect(
      screen.queryByTestId("allocator-table-controls"),
    ).not.toBeInTheDocument();

    rerender(<PortfolioRiskAllocator rows={[makeMsftRow()]} market="us" />);
    expect(
      screen.queryByTestId("allocator-table-controls"),
    ).not.toBeInTheDocument();

    rerender(
      <PortfolioRiskAllocator
        rows={[makeMsftRow(), makeNvdaRow()]}
        market="us"
      />,
    );
    expect(screen.getByTestId("allocator-table-controls")).toBeInTheDocument();
    expect(screen.getByTestId("allocator-sort-group")).toBeInTheDocument();
  });

  it("9. renders Sized Only (N) toggle ONLY when mixed sized and unsized rows exist (hidden when all sized or 0 sized)", () => {
    // 1. All rows sized -> sort group visible, Sized Only omitted
    const { rerender } = render(
      <PortfolioRiskAllocator
        rows={[makeMsftRow(), makeNvdaRow(), makeAaplRow()]}
        market="us"
      />,
    );
    expect(screen.getByTestId("allocator-table-controls")).toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-filter-sized-only"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-table-count"),
    ).not.toBeInTheDocument();

    // 2. Zero rows sized -> sort group visible, Sized Only omitted
    rerender(
      <PortfolioRiskAllocator
        rows={[
          makeMissingStopRow("AAA", "Alpha Missing"),
          makeMissingStopRow("BBB", "Beta Missing"),
        ]}
        market="us"
      />,
    );
    expect(screen.getByTestId("allocator-table-controls")).toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-filter-sized-only"),
    ).not.toBeInTheDocument();

    // 3. Mixed (2 sized + 1 missing_levels) -> Sized Only (2) shown, count badge hidden until clicked
    rerender(
      <PortfolioRiskAllocator
        rows={[makeMsftRow(), makeNvdaRow(), makeMissingStopRow("ZZZ")]}
        market="us"
      />,
    );
    const sizedBtn = screen.getByTestId("allocator-filter-sized-only");
    expect(sizedBtn).toHaveTextContent("Sized Only (2)");
    expect(sizedBtn).toHaveAttribute("aria-pressed", "false");
    expect(sizedBtn).toHaveAttribute("data-active", "false");
    expect(
      screen.queryByTestId("allocator-table-count"),
    ).not.toBeInTheDocument();
  });

  it("10. toggles Sized Only (N) to hide unsized rows on desktop & mobile, display Showing X of Y, apply brushed-gold active state, and fire tick sound", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockImplementation(() => false);

    render(
      <PortfolioRiskAllocator
        rows={[makeMsftRow(), makeMissingStopRow("ZZZ"), makeNvdaRow()]}
        market="us"
      />,
    );

    const sizedBtn = screen.getByTestId("allocator-filter-sized-only");
    expect(getDesktopRowTickers()).toEqual(["MSFT", "ZZZ", "NVDA"]);
    expect(getMobileRowTickers()).toEqual(["MSFT", "ZZZ", "NVDA"]);

    // Activate Sized Only (2)
    fireEvent.click(sizedBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(sizedBtn).toHaveAttribute("aria-pressed", "true");
    expect(sizedBtn).toHaveAttribute("data-active", "true");
    expect(sizedBtn.className).toContain("border-[var(--al-gold)]");
    expect(sizedBtn.className).toContain("bg-[#fef9eb]");
    expect(sizedBtn.className).toContain("text-[#7c5a00]");
    expect(sizedBtn.className).toContain("dark:bg-[#241d0c]");
    expect(sizedBtn.className).toContain("dark:text-[#f5d57a]");

    expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
      "Showing 2 of 3",
    );
    expect(getDesktopRowTickers()).toEqual(["MSFT", "NVDA"]);
    expect(getMobileRowTickers()).toEqual(["MSFT", "NVDA"]);
    expect(screen.queryByTestId("allocator-row-ZZZ")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-mobile-row-ZZZ"),
    ).not.toBeInTheDocument();

    // Toggle Sized Only OFF -> restores all 3 rows & hides Showing count
    fireEvent.click(sizedBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(sizedBtn).toHaveAttribute("aria-pressed", "false");
    expect(sizedBtn).toHaveAttribute("data-active", "false");
    expect(
      screen.queryByTestId("allocator-table-count"),
    ).not.toBeInTheDocument();
    expect(getDesktopRowTickers()).toEqual(["MSFT", "ZZZ", "NVDA"]);
    expect(getMobileRowTickers()).toEqual(["MSFT", "ZZZ", "NVDA"]);
  });

  it("11. auto-disengages Sized Only cleanly when toggling Skip In-Book removes the unsized row (zero console/useEffect warnings)", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    // Mark the missing-stop ticker as already held in portfolio
    upsertPortfolioHolding({
      ticker: "ZZZ",
      shares: 10,
      avgCost: 100,
      currency: "USD",
    });

    render(
      <PortfolioRiskAllocator
        rows={[makeMsftRow(), makeNvdaRow(), makeMissingStopRow("ZZZ")]}
        market="us"
      />,
    );

    // Engage Sized Only (2) -> Showing 2 of 3
    fireEvent.click(screen.getByTestId("allocator-filter-sized-only"));
    expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
      "Showing 2 of 3",
    );
    expect(getDesktopRowTickers()).toEqual(["MSFT", "NVDA"]);

    // Click Skip In-Book (1) -> ZZZ skipped -> remaining 2 rows are BOTH sized -> mixed status eliminated!
    fireEvent.click(screen.getByTestId("allocator-skip-inbook-btn"));
    expect(
      screen.queryByTestId("allocator-filter-sized-only"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-table-count"),
    ).not.toBeInTheDocument();
    // Sort strip remains rendered for the 2 sized rows
    expect(screen.getByTestId("allocator-table-controls")).toBeInTheDocument();
    expect(getDesktopRowTickers()).toEqual(["MSFT", "NVDA"]);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("12. auto-disengages Sized Only cleanly when changing account size makes all HKEX rows sized OR zero US rows sized", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    // Part A: HKEX at default HK$250k -> 9988.HK sized, 0700.HK below_one_lot
    const view1 = render(
      <PortfolioRiskAllocator
        rows={[makeHkBabaRow(), makeHkTencentBelowLotAt250kRow()]}
        market="hk"
      />,
    );

    const hkSizedBtn = screen.getByTestId("allocator-filter-sized-only");
    expect(hkSizedBtn).toHaveTextContent("Sized Only (1)");
    fireEvent.click(hkSizedBtn);
    expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
      "Showing 1 of 2",
    );
    expect(getDesktopRowTickers()).toEqual(["9988.HK"]);

    // Raise account size to HK$500k -> 0700.HK becomes sized -> all 2 rows sized -> auto-disengages!
    fireEvent.click(screen.getByTestId("allocator-account-preset-500000"));
    expect(
      screen.queryByTestId("allocator-filter-sized-only"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-table-count"),
    ).not.toBeInTheDocument();
    expect(getDesktopRowTickers()).toEqual(["9988.HK", "0700.HK"]);
    view1.unmount();

    // Part B: US mixed rows -> engage Sized Only (1) -> lower custom account size to $1,000
    // (1% = $10 risk < MSFT's $90 risk/sh -> capital_exhausted, 0 sized rows) -> auto-disengages (no blank table!)
    render(
      <PortfolioRiskAllocator
        rows={[makeMsftRow(), makeMissingStopRow("ZZZ")]}
        market="us"
      />,
    );
    fireEvent.click(screen.getByTestId("allocator-filter-sized-only"));
    expect(getDesktopRowTickers()).toEqual(["MSFT"]);

    fireEvent.change(screen.getByTestId("allocator-account-input"), {
      target: { value: "1000" },
    });
    expect(
      screen.queryByTestId("allocator-filter-sized-only"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-table-count"),
    ).not.toBeInTheDocument();
    expect(getDesktopRowTickers()).toEqual(["MSFT", "ZZZ"]);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("13. reorders desktop & mobile rows across Priority, Largest, Risk %, and A–Z and suppresses tick sound on already-active click", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockImplementation(() => false);

    render(
      <PortfolioRiskAllocator
        rows={[makeMsftRow(), makeNvdaRow(), makeAaplRow()]}
        market="us"
      />,
    );

    const sortGroup = screen.getByTestId("allocator-sort-group");
    expect(sortGroup).toHaveAttribute("role", "group");
    expect(sortGroup).toHaveAttribute(
      "aria-label",
      "Sort allocation candidates",
    );
    expect(sortGroup).toHaveTextContent("Sort:");

    const defaultBtn = screen.getByTestId("allocator-sort-default");
    const notionalBtn = screen.getByTestId("allocator-sort-notional");
    const riskBtn = screen.getByTestId("allocator-sort-risk");
    const alphaBtn = screen.getByTestId("allocator-sort-alpha");

    expect(defaultBtn).toHaveTextContent("Priority");
    expect(notionalBtn).toHaveTextContent("Largest");
    expect(riskBtn).toHaveTextContent("Risk %");
    expect(alphaBtn).toHaveTextContent("A–Z");

    // Default Priority active initially
    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");
    expect(defaultBtn).toHaveAttribute("data-active", "true");
    expect(getDesktopRowTickers()).toEqual(["MSFT", "NVDA", "AAPL"]);
    expect(getMobileRowTickers()).toEqual(["MSFT", "NVDA", "AAPL"]);

    // Clicking already-active Priority suppresses audio
    fireEvent.click(defaultBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to Largest (notional desc: NVDA $3,000 -> AAPL $1,250 -> MSFT $1,000)
    fireEvent.click(notionalBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(notionalBtn).toHaveAttribute("aria-pressed", "true");
    expect(notionalBtn).toHaveAttribute("data-active", "true");
    expect(defaultBtn).toHaveAttribute("aria-pressed", "false");
    expect(defaultBtn).toHaveAttribute("data-active", "false");
    expect(getDesktopRowTickers()).toEqual(["NVDA", "AAPL", "MSFT"]);
    expect(getMobileRowTickers()).toEqual(["NVDA", "AAPL", "MSFT"]);

    // Clicking already-active Largest suppresses audio
    fireEvent.click(notionalBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switch to Risk % (riskPctOfAccount desc: AAPL 1.00% -> NVDA 0.84% -> MSFT 0.72%)
    fireEvent.click(riskBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(riskBtn).toHaveAttribute("aria-pressed", "true");
    expect(riskBtn).toHaveAttribute("data-active", "true");
    expect(getDesktopRowTickers()).toEqual(["AAPL", "NVDA", "MSFT"]);
    expect(getMobileRowTickers()).toEqual(["AAPL", "NVDA", "MSFT"]);

    // Switch to A–Z (AAPL -> MSFT -> NVDA)
    fireEvent.click(alphaBtn);
    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(alphaBtn).toHaveAttribute("aria-pressed", "true");
    expect(alphaBtn).toHaveAttribute("data-active", "true");
    expect(getDesktopRowTickers()).toEqual(["AAPL", "MSFT", "NVDA"]);
    expect(getMobileRowTickers()).toEqual(["AAPL", "MSFT", "NVDA"]);

    // Switch back to Priority (MSFT -> NVDA -> AAPL)
    fireEvent.click(defaultBtn);
    expect(soundSpy).toHaveBeenCalledTimes(4);
    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");
    expect(getDesktopRowTickers()).toEqual(["MSFT", "NVDA", "AAPL"]);
  });

  it("14. composes Sized Only simultaneously with A–Z, Largest, and Risk % sort modes", () => {
    render(
      <PortfolioRiskAllocator
        rows={[
          makeMsftRow(),
          makeMissingStopRow("ZZZ"),
          makeNvdaRow(),
          makeAaplRow(),
        ]}
        market="us"
      />,
    );

    const sizedBtn = screen.getByTestId("allocator-filter-sized-only");
    expect(sizedBtn).toHaveTextContent("Sized Only (3)");

    // Engage Sized Only (3) + A–Z simultaneously
    fireEvent.click(sizedBtn);
    fireEvent.click(screen.getByTestId("allocator-sort-alpha"));

    expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
      "Showing 3 of 4",
    );
    expect(getDesktopRowTickers()).toEqual(["AAPL", "MSFT", "NVDA"]);
    expect(getMobileRowTickers()).toEqual(["AAPL", "MSFT", "NVDA"]);
    expect(screen.queryByTestId("allocator-row-ZZZ")).not.toBeInTheDocument();

    // Switch to Largest while Sized Only stays ON
    fireEvent.click(screen.getByTestId("allocator-sort-notional"));
    expect(screen.getByTestId("allocator-table-count")).toHaveTextContent(
      "Showing 3 of 4",
    );
    expect(getDesktopRowTickers()).toEqual(["NVDA", "AAPL", "MSFT"]);

    // Switch to Risk % while Sized Only stays ON
    fireEvent.click(screen.getByTestId("allocator-sort-risk"));
    expect(getDesktopRowTickers()).toEqual(["AAPL", "NVDA", "MSFT"]);

    // Disengage Sized Only -> ZZZ returns at the bottom of Risk % order
    fireEvent.click(sizedBtn);
    expect(
      screen.queryByTestId("allocator-table-count"),
    ).not.toBeInTheDocument();
    expect(getDesktopRowTickers()).toEqual(["AAPL", "NVDA", "MSFT", "ZZZ"]);
  });

  it("15. keeps top KPI totals, Arm Sized Stops, Log Sized Plans, Copy Order Ticket, and Save Note canonical on summary while filtering and sorting", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <PortfolioRiskAllocator
        rows={[
          makeMsftRow(),
          makeNvdaRow(),
          makeMissingStopRow("ZZZ"),
          makeAaplRow(),
        ]}
        market="us"
      />,
    );

    // Filter to Sized Only (3) and sort A–Z (AAPL first visually, whereas MSFT is canonical #1)
    fireEvent.click(screen.getByTestId("allocator-filter-sized-only"));
    fireEvent.click(screen.getByTestId("allocator-sort-alpha"));
    expect(getDesktopRowTickers()).toEqual(["AAPL", "MSFT", "NVDA"]);

    // Top KPIs still reflect canonical full summary (3 / 4 listed, $5,250 deployed)
    expect(screen.getByTestId("allocator-kpi-sized")).toHaveTextContent(
      "3 / 4 listed",
    );
    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "$5,250",
    );

    // Action buttons operate canonically on summary
    expect(screen.getByTestId("allocator-arm-stops-btn")).toHaveTextContent(
      "Arm Sized Stops (3)",
    );
    expect(screen.getByTestId("allocator-log-journal-btn")).toHaveTextContent(
      "Log Sized Plans (3)",
    );
    expect(screen.getByTestId("allocator-save-note-btn")).toHaveTextContent(
      "Save MSFT Note",
    );

    fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    const ticket = writeText.mock.calls[0][0] as string;
    expect(ticket.indexOf("| MSFT |")).toBeGreaterThan(-1);
    expect(ticket.indexOf("| NVDA |")).toBeGreaterThan(
      ticket.indexOf("| MSFT |"),
    );
    expect(ticket.indexOf("| AAPL |")).toBeGreaterThan(
      ticket.indexOf("| NVDA |"),
    );
    expect(ticket).toContain("Needs technical stop (run desk): ZZZ");
  });

  it("16. preserves Hide $ privacy mask with zero raw dollar leaks in controls or rows while sorting by Largest", () => {
    render(
      <PortfolioRiskAllocator
        rows={[
          makeMsftRow(),
          makeNvdaRow(),
          makeAaplRow(),
          makeMissingStopRow("ZZZ"),
        ]}
        market="us"
      />,
    );

    // Engage Hide $ privacy mask
    fireEvent.click(screen.getByTestId("allocator-privacy-toggle-btn"));
    fireEvent.click(screen.getByTestId("allocator-filter-sized-only"));

    // Sort by Largest while masked -> order is still accurately computed, zero raw dollar leaks!
    fireEvent.click(screen.getByTestId("allocator-sort-notional"));
    expect(getDesktopRowTickers()).toEqual(["NVDA", "AAPL", "MSFT"]);
    expect(getMobileRowTickers()).toEqual(["NVDA", "AAPL", "MSFT"]);

    const controls = screen.getByTestId("allocator-table-controls");
    const desktopTable = screen.getByTestId("allocator-desktop-table");
    const mobileCards = screen.getByTestId("allocator-mobile-cards");

    expect(controls.textContent).not.toContain("$");
    expect(controls.textContent).not.toContain("HK$");

    for (const container of [desktopTable, mobileCards]) {
      expect(container.textContent).toContain("••••");
      expect(container.textContent).not.toContain("$3,000");
      expect(container.textContent).not.toContain("$1,250");
      expect(container.textContent).not.toContain("-$250");
      expect(container.textContent).not.toContain("-$210");
      expect(container.textContent).not.toContain("-$180");
    }

    // Per-row notional & risk masking (while public spot prices remain readable)
    expect(screen.getByTestId("allocator-row-MSFT").textContent).not.toContain(
      "$1,000",
    );
    expect(screen.getByTestId("allocator-row-NVDA")).toHaveTextContent(
      "$1,000.00",
    );
    expect(screen.getByTestId("allocator-mobile-notional-NVDA")).toHaveTextContent(
      "Notional ••••",
    );
    expect(screen.getByTestId("allocator-mobile-notional-AAPL")).toHaveTextContent(
      "Notional ••••",
    );
    expect(screen.getByTestId("allocator-mobile-notional-MSFT")).toHaveTextContent(
      "Notional ••••",
    );
    expect(screen.getByTestId("allocator-mobile-risk-NVDA")).toHaveTextContent(
      "Risk •••• · 0.84%",
    );

    // Disabling Hide $ reveals raw dollars while preserving Largest order + Sized Only filter
    fireEvent.click(screen.getByTestId("allocator-privacy-toggle-btn"));
    expect(getDesktopRowTickers()).toEqual(["NVDA", "AAPL", "MSFT"]);
    expect(screen.getByTestId("allocator-row-NVDA")).toHaveTextContent("$3,000");
    expect(screen.getByTestId("allocator-row-AAPL")).toHaveTextContent("$1,250");
    expect(screen.getByTestId("allocator-row-MSFT")).toHaveTextContent("$1,000");
  });

  it("17. applies print:hidden / al-print-hide suppression and mobile-safe wrapping classes to table controls and pills", () => {
    render(
      <PortfolioRiskAllocator
        rows={[makeMsftRow(), makeNvdaRow(), makeMissingStopRow("ZZZ")]}
        market="us"
      />,
    );

    const controls = screen.getByTestId("allocator-table-controls");
    expect(controls.className).toContain("al-print-hide");
    expect(controls.className).toContain("print:hidden");
    expect(controls.className).toContain("min-w-0");
    expect(controls.className).toContain("max-w-full");
    expect(controls.className).toContain("flex-wrap");

    const sortGroup = screen.getByTestId("allocator-sort-group");
    expect(sortGroup.className).toContain("min-w-0");
    expect(sortGroup.className).toContain("max-w-full");
    expect(sortGroup.className).toContain("flex-wrap");

    for (const testId of [
      "allocator-filter-sized-only",
      "allocator-sort-default",
      "allocator-sort-notional",
      "allocator-sort-risk",
      "allocator-sort-alpha",
    ]) {
      const pill = screen.getByTestId(testId);
      expect(pill.className).toContain("max-w-full");
      expect(pill.className).toContain("shrink-0");
      expect(pill.className).toContain("whitespace-nowrap");
    }
  });

  it("18. enforces zero .al-glass, zero backdrop-blur, and zero .al-chip-btn on brushed-gold filter and sort pills", () => {
    const componentPath = path.resolve(
      __dirname,
      "../components/PortfolioRiskAllocator.tsx",
    );
    const source = fs.readFileSync(componentPath, "utf8");
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);

    const { container } = render(
      <PortfolioRiskAllocator
        rows={[makeMsftRow(), makeNvdaRow(), makeMissingStopRow("ZZZ")]}
        market="us"
      />,
    );

    fireEvent.click(screen.getByTestId("allocator-filter-sized-only"));
    fireEvent.click(screen.getByTestId("allocator-sort-risk"));

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toMatch(/\bal-glass\b|backdrop-blur/);

    const activePills = [
      "allocator-filter-sized-only",
      "allocator-sort-risk",
    ];
    const inactivePills = [
      "allocator-sort-default",
      "allocator-sort-notional",
      "allocator-sort-alpha",
    ];

    for (const testId of [...activePills, ...inactivePills]) {
      const btn = screen.getByTestId(testId);
      expect(btn.className).not.toContain("al-chip-btn");
    }

    for (const testId of activePills) {
      const btn = screen.getByTestId(testId);
      expect(btn.className).toContain("border-[var(--al-gold)]");
      expect(btn.className).toContain("bg-[#fef9eb]");
      expect(btn.className).toContain("text-[#7c5a00]");
      expect(btn.className).toContain("dark:bg-[#241d0c]");
      expect(btn.className).toContain("dark:text-[#f5d57a]");
    }
  });
});
