/**
 * Cycle 180 Track 180B (181st Vitest suite — 20 focused tests):
 * - Pure non-mutating `filterAndSortExposureHoldings` helper
 * - Conditional Dual-Market Filter (`All / HKEX / US`) & 3-Lens Sort (`Largest / A–Z / Market`)
 *   inside `PortfolioExposureCard` Single-Name Weights
 * - Empty-filter dashed fallback with `Reset filters`, derived state safety, desk audio,
 *   existing controls coexistence, privacy hygiene, and solid editorial craft invariants
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  computePortfolioExposure,
  filterAndSortExposureHoldings,
  PortfolioExposureCard,
  type ExposureHoldingWeight,
  type PortfolioExposureRowInput,
} from "@/components/PortfolioExposureCard";
import * as deskAudio from "@/lib/desk-audio";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as shareCardExport from "@/lib/share-card-export";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, getTickerNote } from "@/lib/ticker-notes-store";

// Mixed HKEX + US portfolio: total equity $100,000 ($85k invested + $15k cash)
// NVDA (US):    35.0% -> OVER CAP at 30%
// 0700.HK (HK): 25.0% -> within cap at 30%, OVER CAP at 20%
// MSFT (US):    15.0% -> within cap
// 1299.HK (HK): 10.0% -> within cap
const mixedUsOverCapRows: PortfolioExposureRowInput[] = [
  {
    ticker: "NVDA",
    currency: "USD",
    marketValueUsd: 35_000,
    marketValueHkd: 273_000,
    unrealizedPnlPct: 14.5,
    stopPrice: 132,
  },
  {
    ticker: "0700.HK",
    currency: "HKD",
    marketValueUsd: 25_000,
    marketValueHkd: 195_000,
    unrealizedPnlPct: 8.2,
    stopPrice: 365,
  },
  {
    ticker: "MSFT",
    currency: "USD",
    marketValueUsd: 15_000,
    marketValueHkd: 117_000,
    unrealizedPnlPct: 4.1,
    stopPrice: 410,
  },
  {
    ticker: "1299.HK",
    currency: "HKD",
    marketValueUsd: 10_000,
    marketValueHkd: 78_000,
    unrealizedPnlPct: 2.3,
    stopPrice: 68,
  },
];

const usOnlyRows: PortfolioExposureRowInput[] = [
  {
    ticker: "NVDA",
    currency: "USD",
    marketValueUsd: 40_000,
    marketValueHkd: 312_000,
    unrealizedPnlPct: 12.0,
    stopPrice: 132,
  },
  {
    ticker: "AAPL",
    currency: "USD",
    marketValueUsd: 30_000,
    marketValueHkd: 234_000,
    unrealizedPnlPct: 6.4,
    stopPrice: 210,
  },
  {
    ticker: "MSFT",
    currency: "USD",
    marketValueUsd: 15_000,
    marketValueHkd: 117_000,
    unrealizedPnlPct: 3.0,
    stopPrice: 410,
  },
];

const hkOnlyRows: PortfolioExposureRowInput[] = [
  {
    ticker: "0700.HK",
    currency: "HKD",
    marketValueUsd: 45_000,
    marketValueHkd: 351_000,
    unrealizedPnlPct: 9.5,
    stopPrice: 365,
  },
  {
    ticker: "1299.HK",
    currency: "HKD",
    marketValueUsd: 25_000,
    marketValueHkd: 195_000,
    unrealizedPnlPct: 4.0,
    stopPrice: 68,
  },
];

function readRenderedWeightTickers(): string[] {
  const container = screen.getByTestId("exposure-holding-weights");
  const chips = container.querySelectorAll<HTMLElement>(
    "[data-testid^='exposure-weight-']",
  );
  return Array.from(chips).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace("exposure-weight-", ""),
  );
}

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearTickerNotes();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearTickerNotes();
});

// ── 1. Pure Helper Tests (7 tests) ───────────────────────────────────────────

describe("filterAndSortExposureHoldings pure helper", () => {
  const sampleWeights: readonly ExposureHoldingWeight[] = [
    {
      ticker: "MSFT",
      market: "US",
      weightOfTotalPct: 15,
      weightOfInvestedPct: 17.6,
      exceedsCap: false,
    },
    {
      ticker: "NVDA",
      market: "US",
      weightOfTotalPct: 35,
      weightOfInvestedPct: 41.2,
      exceedsCap: true,
    },
    {
      ticker: "1299.HK",
      market: "HKEX",
      weightOfTotalPct: 15,
      weightOfInvestedPct: 17.6,
      exceedsCap: false,
    },
    {
      ticker: "0700.HK",
      market: "HKEX",
      weightOfTotalPct: 25,
      weightOfInvestedPct: 29.4,
      exceedsCap: false,
    },
  ];

  it("1. defaults to all markets, largest weightOfTotalPct first with alphabetical tie-breaker, without mutating input array", () => {
    const snapshot = sampleWeights.map((item) => ({ ...item }));
    const result = filterAndSortExposureHoldings(sampleWeights);

    expect(result).not.toBe(sampleWeights);
    expect(sampleWeights).toEqual(snapshot);
    expect(result.map((h) => h.ticker)).toEqual([
      "NVDA",
      "0700.HK",
      "1299.HK",
      "MSFT",
    ]);
  });

  it("2. filters strictly by marketFilter ('hkex' keeps HKEX only, 'us' keeps US only, 'all' keeps both)", () => {
    const hkOnly = filterAndSortExposureHoldings(sampleWeights, {
      marketFilter: "hkex",
    });
    expect(hkOnly.map((h) => h.ticker)).toEqual(["0700.HK", "1299.HK"]);
    expect(hkOnly.every((h) => h.market === "HKEX")).toBe(true);

    const usOnly = filterAndSortExposureHoldings(sampleWeights, {
      marketFilter: "us",
    });
    expect(usOnly.map((h) => h.ticker)).toEqual(["NVDA", "MSFT"]);
    expect(usOnly.every((h) => h.market === "US")).toBe(true);

    const allMarkets = filterAndSortExposureHoldings(sampleWeights, {
      marketFilter: "all",
    });
    expect(allMarkets).toHaveLength(4);
  });

  it("3. filters by overCapOnly and composes cleanly with marketFilter (including empty intersection)", () => {
    const overCapAll = filterAndSortExposureHoldings(sampleWeights, {
      overCapOnly: true,
    });
    expect(overCapAll.map((h) => h.ticker)).toEqual(["NVDA"]);

    const overCapUs = filterAndSortExposureHoldings(sampleWeights, {
      overCapOnly: true,
      marketFilter: "us",
    });
    expect(overCapUs.map((h) => h.ticker)).toEqual(["NVDA"]);

    const overCapHkEmpty = filterAndSortExposureHoldings(sampleWeights, {
      overCapOnly: true,
      marketFilter: "hkex",
    });
    expect(overCapHkEmpty).toEqual([]);
  });

  it("4. sorts alphabetically ('alpha') using ticker.localeCompare across mixed HKEX (.HK) and US symbols", () => {
    const result = filterAndSortExposureHoldings(sampleWeights, {
      sortBy: "alpha",
    });
    expect(result.map((h) => h.ticker)).toEqual([
      "0700.HK",
      "1299.HK",
      "MSFT",
      "NVDA",
    ]);
  });

  it("5. sorts by 'market' grouping HKEX before US, then weightOfTotalPct descending, then ticker alphabetically", () => {
    const tiedWeights: ExposureHoldingWeight[] = [
      { ticker: "NVDA", market: "US", weightOfTotalPct: 35, exceedsCap: true },
      { ticker: "MSFT", market: "US", weightOfTotalPct: 20, exceedsCap: false },
      { ticker: "AAPL", market: "US", weightOfTotalPct: 20, exceedsCap: false },
      {
        ticker: "9988.HK",
        market: "HKEX",
        weightOfTotalPct: 12,
        exceedsCap: false,
      },
      {
        ticker: "0700.HK",
        market: "HKEX",
        weightOfTotalPct: 12,
        exceedsCap: false,
      },
      {
        ticker: "1299.HK",
        market: "HKEX",
        weightOfTotalPct: 18,
        exceedsCap: false,
      },
    ];

    const result = filterAndSortExposureHoldings(tiedWeights, {
      sortBy: "market",
    });
    expect(result.map((h) => h.ticker)).toEqual([
      "1299.HK",
      "0700.HK",
      "9988.HK",
      "NVDA",
      "AAPL",
      "MSFT",
    ]);
  });

  it("6. handles empty input arrays and non-finite weightOfTotalPct values safely without throwing or mutating", () => {
    const emptyInput: ExposureHoldingWeight[] = [];
    const emptyOut = filterAndSortExposureHoldings(emptyInput, {
      overCapOnly: true,
      marketFilter: "hkex",
      sortBy: "market",
    });
    expect(emptyOut).toEqual([]);
    expect(emptyOut).not.toBe(emptyInput);

    const weirdWeights: ExposureHoldingWeight[] = [
      {
        ticker: "ZZZ",
        market: "US",
        weightOfTotalPct: Number.NaN,
        exceedsCap: false,
      },
      {
        ticker: "AAA",
        market: "US",
        weightOfTotalPct: Number.POSITIVE_INFINITY,
        exceedsCap: false,
      },
      { ticker: "NVDA", market: "US", weightOfTotalPct: 12.5, exceedsCap: false },
    ];
    const sorted = filterAndSortExposureHoldings(weirdWeights, {
      sortBy: "largest",
    });
    expect(sorted.map((h) => h.ticker)).toEqual(["NVDA", "AAA", "ZZZ"]);
  });

  it("7. works seamlessly with full computePortfolioExposure rankedHoldings output while preserving extra fields", () => {
    const exposure = computePortfolioExposure({
      rows: mixedUsOverCapRows,
      idleCashUsd: 15_000,
      idleCashHkd: 0,
      displayCurrency: "USD",
      fxRate: 7.8,
      maxSingleNameCapPct: 30,
    });

    const marketSorted = filterAndSortExposureHoldings(
      exposure.rankedHoldings,
      { sortBy: "market" },
    );
    expect(marketSorted.map((h) => h.ticker)).toEqual([
      "0700.HK",
      "1299.HK",
      "NVDA",
      "MSFT",
    ]);
    expect(marketSorted[0].currency).toBe("HKD");
    expect(marketSorted[0].weightOfInvestedPct).toBeGreaterThan(0);
    expect(marketSorted[2].exceedsCap).toBe(true);
  });
});

// ── 2. Conditional Rendering & Derived State (4 tests) ───────────────────────

describe("PortfolioExposureCard conditional market filter & sort bar", () => {
  it("8. renders exposure-weights-market-filter (All/HKEX/US counts) and exposure-weights-sort-bar (Largest/A–Z/Market) for mixed HKEX+US books", () => {
    render(
      <PortfolioExposureCard
        rows={mixedUsOverCapRows}
        idleCashUsd={15_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_500}
        unrealizedPnlPct={10.0}
      />,
    );

    const marketGroup = screen.getByTestId("exposure-weights-market-filter");
    expect(marketGroup).toHaveAttribute("role", "group");
    expect(marketGroup).toHaveAttribute(
      "aria-label",
      "Filter single-name weights by market",
    );
    expect(screen.getByTestId("exposure-market-all")).toHaveTextContent(
      "All (4)",
    );
    expect(screen.getByTestId("exposure-market-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("exposure-market-all")).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(screen.getByTestId("exposure-market-hkex")).toHaveTextContent(
      "HKEX (2)",
    );
    expect(screen.getByTestId("exposure-market-hkex")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("exposure-market-us")).toHaveTextContent("US (2)");

    const sortGroup = screen.getByTestId("exposure-weights-sort-bar");
    expect(sortGroup).toHaveAttribute("role", "group");
    expect(sortGroup).toHaveAttribute("aria-label", "Sort single-name weights");
    expect(screen.getByTestId("exposure-sort-largest")).toHaveTextContent(
      "Largest",
    );
    expect(screen.getByTestId("exposure-sort-largest")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("exposure-sort-largest")).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(screen.getByTestId("exposure-sort-alpha")).toHaveTextContent("A–Z");
    expect(screen.getByTestId("exposure-sort-market")).toHaveTextContent(
      "Market",
    );
  });

  it("9. hides exposure-weights-market-filter on single-market US-only or HKEX-only books while keeping exposure-weights-sort-bar visible when holdings > 1", () => {
    const { rerender } = render(
      <PortfolioExposureCard
        rows={usOnlyRows}
        idleCashUsd={15_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={5_000}
        unrealizedPnlPct={6.0}
      />,
    );

    expect(
      screen.queryByTestId("exposure-weights-market-filter"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("exposure-weights-sort-bar")).toBeInTheDocument();
    expect(readRenderedWeightTickers()).toEqual(["NVDA", "AAPL", "MSFT"]);

    rerender(
      <PortfolioExposureCard
        rows={hkOnlyRows}
        idleCashUsd={0}
        idleCashHkd={234_000}
        displayCurrency="HKD"
        fxRate={7.8}
        unrealizedPnlDisplay={38_000}
        unrealizedPnlPct={7.5}
      />,
    );

    expect(
      screen.queryByTestId("exposure-weights-market-filter"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("exposure-weights-sort-bar")).toBeInTheDocument();
    expect(readRenderedWeightTickers()).toEqual(["0700.HK", "1299.HK"]);
  });

  it("10. hides both market filter and sort bar when only 1 holding exists (and hides card completely on 0 rows)", () => {
    const { rerender } = render(
      <PortfolioExposureCard
        rows={[usOnlyRows[0]]}
        idleCashUsd={60_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={4_000}
        unrealizedPnlPct={10.0}
      />,
    );

    expect(
      screen.queryByTestId("exposure-weights-market-filter"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("exposure-weights-sort-bar"),
    ).not.toBeInTheDocument();
    expect(readRenderedWeightTickers()).toEqual(["NVDA"]);

    rerender(
      <PortfolioExposureCard
        rows={[]}
        idleCashUsd={60_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={0}
        unrealizedPnlPct={0}
      />,
    );
    expect(
      screen.queryByTestId("portfolio-exposure-card"),
    ).not.toBeInTheDocument();
  });

  it("11. falls back cleanly via purely derived effectiveMarketFilter when a mixed book rerenders into a single-market book (zero empty trap)", () => {
    const { rerender } = render(
      <PortfolioExposureCard
        rows={mixedUsOverCapRows}
        idleCashUsd={15_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_500}
        unrealizedPnlPct={10.0}
      />,
    );

    // Filter to HKEX while mixed book is mounted
    fireEvent.click(screen.getByTestId("exposure-market-hkex"));
    expect(readRenderedWeightTickers()).toEqual(["0700.HK", "1299.HK"]);

    // Rerender with US-only holdings -> effectiveMarketFilter resolves to "all" so US chips render immediately
    rerender(
      <PortfolioExposureCard
        rows={usOnlyRows}
        idleCashUsd={15_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={5_000}
        unrealizedPnlPct={6.0}
      />,
    );

    expect(
      screen.queryByTestId("exposure-weights-market-filter"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("exposure-weights-empty-filter"),
    ).not.toBeInTheDocument();
    expect(readRenderedWeightTickers()).toEqual(["NVDA", "AAPL", "MSFT"]);
  });
});

// ── 3. Live Filtering, 3-Lens Sorting, Empty-Filter Fallback & Audio (6 tests) ─

describe("PortfolioExposureCard live market filtering, 3-lens sorting, and empty-filter fallback", () => {
  it("12. filters single-name weight chips live between All, HKEX, and US while updating aria-pressed, data-active, and brushed-gold Light/Dark styling", () => {
    render(
      <PortfolioExposureCard
        rows={mixedUsOverCapRows}
        idleCashUsd={15_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_500}
        unrealizedPnlPct={10.0}
      />,
    );

    const allBtn = screen.getByTestId("exposure-market-all");
    const hkBtn = screen.getByTestId("exposure-market-hkex");
    const usBtn = screen.getByTestId("exposure-market-us");

    // Initial All (4)
    expect(readRenderedWeightTickers()).toEqual([
      "NVDA",
      "0700.HK",
      "MSFT",
      "1299.HK",
    ]);

    // Click HKEX (2)
    fireEvent.click(hkBtn);
    expect(readRenderedWeightTickers()).toEqual(["0700.HK", "1299.HK"]);
    expect(hkBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkBtn).toHaveAttribute("data-active", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(allBtn).toHaveAttribute("data-active", "false");
    expect(hkBtn.className).toContain("border-[var(--al-gold)]");
    expect(hkBtn.className).toContain("bg-[#fef9eb]");
    expect(hkBtn.className).toContain("text-[#7c5a00]");
    expect(hkBtn.className).toContain("dark:bg-[#241d0c]");
    expect(hkBtn.className).toContain("dark:text-[#f5d57a]");
    expect(allBtn.className).toContain("bg-slate-50");
    expect(allBtn.className).toContain("dark:bg-[#1e293b]");

    // Click US (2)
    fireEvent.click(usBtn);
    expect(readRenderedWeightTickers()).toEqual(["NVDA", "MSFT"]);
    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkBtn).toHaveAttribute("aria-pressed", "false");

    // Click All (4)
    fireEvent.click(allBtn);
    expect(readRenderedWeightTickers()).toEqual([
      "NVDA",
      "0700.HK",
      "MSFT",
      "1299.HK",
    ]);
  });

  it("13. reorders visible holding chips live across Largest, A–Z, and Market (HKEX before US, largest within each market)", () => {
    render(
      <PortfolioExposureCard
        rows={mixedUsOverCapRows}
        idleCashUsd={15_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_500}
        unrealizedPnlPct={10.0}
      />,
    );

    const largestBtn = screen.getByTestId("exposure-sort-largest");
    const alphaBtn = screen.getByTestId("exposure-sort-alpha");
    const marketBtn = screen.getByTestId("exposure-sort-market");

    // Default Largest
    expect(readRenderedWeightTickers()).toEqual([
      "NVDA",
      "0700.HK",
      "MSFT",
      "1299.HK",
    ]);

    // Switch to A–Z
    fireEvent.click(alphaBtn);
    expect(alphaBtn).toHaveAttribute("aria-pressed", "true");
    expect(alphaBtn).toHaveAttribute("data-active", "true");
    expect(largestBtn).toHaveAttribute("aria-pressed", "false");
    expect(readRenderedWeightTickers()).toEqual([
      "0700.HK",
      "1299.HK",
      "MSFT",
      "NVDA",
    ]);

    // Switch to Market (HKEX largest -> US largest)
    fireEvent.click(marketBtn);
    expect(marketBtn).toHaveAttribute("aria-pressed", "true");
    expect(marketBtn).toHaveAttribute("data-active", "true");
    expect(alphaBtn).toHaveAttribute("aria-pressed", "false");
    expect(readRenderedWeightTickers()).toEqual([
      "0700.HK",
      "1299.HK",
      "NVDA",
      "MSFT",
    ]);

    // Back to Largest
    fireEvent.click(largestBtn);
    expect(largestBtn).toHaveAttribute("aria-pressed", "true");
    expect(readRenderedWeightTickers()).toEqual([
      "NVDA",
      "0700.HK",
      "MSFT",
      "1299.HK",
    ]);
  });

  it("14. composes Over Cap Only with market filter and renders exposure-weights-empty-filter when intersection is empty", () => {
    render(
      <PortfolioExposureCard
        rows={mixedUsOverCapRows}
        idleCashUsd={15_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_500}
        unrealizedPnlPct={10.0}
      />,
    );

    // At default 30% cap, only NVDA (US 35%) exceeds cap.
    fireEvent.click(screen.getByTestId("exposure-weights-overcap-filter"));
    expect(readRenderedWeightTickers()).toEqual(["NVDA"]);

    // Combine with HKEX -> empty intersection -> crisp dashed fallback appears
    fireEvent.click(screen.getByTestId("exposure-market-hkex"));
    expect(readRenderedWeightTickers()).toEqual([]);

    const emptyBox = screen.getByTestId("exposure-weights-empty-filter");
    expect(emptyBox).toHaveAttribute("role", "status");
    expect(emptyBox).toHaveTextContent(
      "No holdings match the active weight filters.",
    );
    expect(emptyBox.className).toContain("border-dashed");
    expect(
      within(emptyBox).getByTestId("exposure-weights-reset-btn"),
    ).toHaveTextContent("Reset filters");

    // Switching market to US immediately shows NVDA again without empty state
    fireEvent.click(screen.getByTestId("exposure-market-us"));
    expect(
      screen.queryByTestId("exposure-weights-empty-filter"),
    ).not.toBeInTheDocument();
    expect(readRenderedWeightTickers()).toEqual(["NVDA"]);
  });

  it("15. Reset filters button clears overCapOnly and resets marketFilter to 'all', plays desk tick, and preserves active sort mode", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioExposureCard
        rows={mixedUsOverCapRows}
        idleCashUsd={15_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_500}
        unrealizedPnlPct={10.0}
      />,
    );

    // Activate A–Z sort, Over Cap Only, and HKEX filter -> empty state
    fireEvent.click(screen.getByTestId("exposure-sort-alpha"));
    fireEvent.click(screen.getByTestId("exposure-weights-overcap-filter"));
    fireEvent.click(screen.getByTestId("exposure-market-hkex"));
    expect(
      screen.getByTestId("exposure-weights-empty-filter"),
    ).toBeInTheDocument();

    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("exposure-weights-reset-btn"));

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByTestId("exposure-weights-empty-filter"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("exposure-weights-overcap-filter"),
    ).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("exposure-market-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // Active A–Z sort mode is preserved cleanly
    expect(screen.getByTestId("exposure-sort-alpha")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(readRenderedWeightTickers()).toEqual([
      "0700.HK",
      "1299.HK",
      "MSFT",
      "NVDA",
    ]);
  });

  it("16. plays playDeskSound('tick') ONLY when switching to a different market filter or sort pill and stays silent when re-clicking the active pill", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioExposureCard
        rows={mixedUsOverCapRows}
        idleCashUsd={15_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_500}
        unrealizedPnlPct={10.0}
      />,
    );

    // Clicking already-active All or Largest stays silent
    fireEvent.click(screen.getByTestId("exposure-market-all"));
    fireEvent.click(screen.getByTestId("exposure-sort-largest"));
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching market All -> HKEX fires 1 tick; re-clicking HKEX stays silent
    fireEvent.click(screen.getByTestId("exposure-market-hkex"));
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    fireEvent.click(screen.getByTestId("exposure-market-hkex"));
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switching sort Largest -> A–Z fires 1 tick; re-clicking A–Z stays silent
    fireEvent.click(screen.getByTestId("exposure-sort-alpha"));
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    fireEvent.click(screen.getByTestId("exposure-sort-alpha"));
    expect(soundSpy).toHaveBeenCalledTimes(2);

    // Switching sort A–Z -> Market fires 1 tick; re-clicking Market stays silent
    fireEvent.click(screen.getByTestId("exposure-sort-market"));
    expect(soundSpy).toHaveBeenCalledTimes(3);
    fireEvent.click(screen.getByTestId("exposure-sort-market"));
    expect(soundSpy).toHaveBeenCalledTimes(3);
  });

  it("17. updates over-cap intersection live when tuning cap presets (20% / 30% / 35%) and auto-recovers from empty-filter", () => {
    render(
      <PortfolioExposureCard
        rows={mixedUsOverCapRows}
        idleCashUsd={15_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_500}
        unrealizedPnlPct={10.0}
      />,
    );

    // Start at 30% cap + Over Cap Only + HKEX -> empty state (0700.HK is 25% <= 30%)
    fireEvent.click(screen.getByTestId("exposure-weights-overcap-filter"));
    fireEvent.click(screen.getByTestId("exposure-market-hkex"));
    expect(
      screen.getByTestId("exposure-weights-empty-filter"),
    ).toBeInTheDocument();

    // Lower cap to 20% -> 0700.HK (25%) becomes over cap -> immediately appears!
    fireEvent.click(screen.getByTestId("exposure-cap-preset-20"));
    expect(
      screen.queryByTestId("exposure-weights-empty-filter"),
    ).not.toBeInTheDocument();
    expect(readRenderedWeightTickers()).toEqual(["0700.HK"]);

    // Raise cap to 35% -> 0 over-cap holdings -> Over Cap Only auto-deactivates, both HKEX holdings appear!
    fireEvent.click(screen.getByTestId("exposure-cap-preset-35"));
    expect(
      screen.queryByTestId("exposure-weights-overcap-filter"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("exposure-weights-empty-filter"),
    ).not.toBeInTheDocument();
    expect(readRenderedWeightTickers()).toEqual(["0700.HK", "1299.HK"]);
  });
});

// ── 4. Coexistence, Privacy & Editorial Craft Guardrails (3 tests) ───────────

describe("PortfolioExposureCard coexistence, privacy hygiene, and editorial craft invariants", () => {
  it("18. preserves per-holding Trim → chips under active market filter & sort mode and fires onSimulateTrim(ticker)", () => {
    const onSimulateTrim = vi.fn();

    render(
      <PortfolioExposureCard
        rows={mixedUsOverCapRows}
        idleCashUsd={15_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_500}
        unrealizedPnlPct={10.0}
        onSimulateTrim={onSimulateTrim}
      />,
    );

    // Lower cap to 20% so both NVDA (35%) and 0700.HK (25%) have Trim → chips
    fireEvent.click(screen.getByTestId("exposure-cap-preset-20"));
    fireEvent.click(screen.getByTestId("exposure-sort-market"));
    fireEvent.click(screen.getByTestId("exposure-market-hkex"));

    expect(readRenderedWeightTickers()).toEqual(["0700.HK", "1299.HK"]);
    fireEvent.click(screen.getByTestId("exposure-trim-chip-0700.HK"));
    expect(onSimulateTrim).toHaveBeenCalledTimes(1);
    expect(onSimulateTrim).toHaveBeenCalledWith("0700.HK");

    // Switch to US -> NVDA Trim → chip remains intact and wired
    fireEvent.click(screen.getByTestId("exposure-market-us"));
    fireEvent.click(screen.getByTestId("exposure-trim-chip-NVDA"));
    expect(onSimulateTrim).toHaveBeenCalledTimes(2);
    expect(onSimulateTrim).toHaveBeenLastCalledWith("NVDA");
  });

  it("19. keeps Hide $ privacy mask, Copy Brief, Save Exposure Note, and Share Health PNG 100% intact under active filter & sort", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const shareSpy = vi
      .spyOn(shareCardExport, "downloadPortfolioHealthShareCardPng")
      .mockResolvedValue(true);

    render(
      <PortfolioExposureCard
        rows={mixedUsOverCapRows}
        idleCashUsd={15_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_500}
        unrealizedPnlPct={10.0}
      />,
    );

    // Activate HKEX filter + A–Z sort locally
    fireEvent.click(screen.getByTestId("exposure-market-hkex"));
    fireEvent.click(screen.getByTestId("exposure-sort-alpha"));

    // Hide $ (% only) remains ON by default and weight chips leak zero $ / HK$
    expect(screen.getByTestId("portfolio-share-mask-toggle")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const weightsEl = screen.getByTestId("exposure-holding-weights");
    expect(weightsEl.textContent).not.toContain("$");
    expect(weightsEl.textContent).not.toContain("HK$");

    // Copy Brief still exports full privacy-safe canonical ledger
    await act(async () => {
      fireEvent.click(screen.getByTestId("exposure-copy-btn"));
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedBrief = copySpy.mock.calls[0][0];
    expect(copiedBrief).toContain("NVDA");
    expect(copiedBrief).toContain("0700.HK");
    expect(copiedBrief).not.toContain("$");

    // Save Note still persists canonical top-holding (NVDA) note privacy-safely
    fireEvent.click(screen.getByTestId("exposure-save-note-btn"));
    expect(getTickerNote("NVDA")?.note).toContain("[Exposure] NVDA 35.0%");
    expect(getTickerNote("NVDA")?.note).not.toContain("$");

    // Share Health PNG still exports masked portfolio health card
    await act(async () => {
      fireEvent.click(screen.getByTestId("portfolio-share-card-btn"));
    });
    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(shareSpy.mock.calls[0][0].maskBalances).toBe(true);
    expect(shareSpy.mock.calls[0][0].totalHoldingsCount).toBe(4);
  });

  it("20. enforces museum-editorial craft invariants: high-contrast solid brushed-gold pills, zero forbidden glass/blur tokens, zero setState in useEffect, print:hidden, and mobile wrap safety", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/PortfolioExposureCard.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");

    const forbiddenGlassToken = "al-" + "glass";
    const forbiddenBlurToken = "backdrop-" + "blur";
    expect(source).not.toContain(forbiddenGlassToken);
    expect(source).not.toContain(forbiddenBlurToken);
    expect(source).not.toContain("✓ ✓");

    // Zero setState inside any useEffect block
    const effects = source.match(/useEffect\([\s\S]*?\}, \[[^\]]*\]\);/g) ?? [];
    expect(effects.length).toBeGreaterThan(0);
    for (const block of effects) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\(/);
    }

    render(
      <PortfolioExposureCard
        rows={mixedUsOverCapRows}
        idleCashUsd={15_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={8_500}
        unrealizedPnlPct={10.0}
      />,
    );

    const marketGroup = screen.getByTestId("exposure-weights-market-filter");
    const sortGroup = screen.getByTestId("exposure-weights-sort-bar");

    for (const group of [marketGroup, sortGroup]) {
      expect(group).toHaveClass(
        "al-print-hide",
        "print:hidden",
        "flex",
        "min-w-0",
        "max-w-full",
        "flex-wrap",
      );
      const buttons = within(group).getAllByRole("button");
      expect(buttons).toHaveLength(3);
      for (const btn of buttons) {
        expect(btn.className).not.toContain("al-chip-btn");
        expect(btn.className).not.toContain(forbiddenGlassToken);
        expect(btn.className).not.toContain(forbiddenBlurToken);
        const isActive = btn.getAttribute("data-active") === "true";
        if (isActive) {
          expect(btn.className).toContain("border-[var(--al-gold)]");
          expect(btn.className).toContain("bg-[#fef9eb]");
          expect(btn.className).toContain("text-[#7c5a00]");
          expect(btn.className).toContain("dark:bg-[#241d0c]");
          expect(btn.className).toContain("dark:text-[#f5d57a]");
        } else {
          expect(btn.className).toContain("border-[var(--al-outline)]");
          expect(btn.className).toContain("bg-slate-50");
          expect(btn.className).toContain("text-slate-600");
          expect(btn.className).toContain("dark:bg-[#1e293b]");
          expect(btn.className).toContain("dark:text-slate-300");
        }
      }
    }
  });
});
