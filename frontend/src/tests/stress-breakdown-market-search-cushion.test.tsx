/**
 * Cycle 187 Track 187B (200th Bicentennial Vitest Suite Landmark — 20 tests):
 * PortfolioStressSimulator Per-Holding Stress Impact Breakdown:
 * - Dual-Market Filter (`All / HKEX / US`) with conditional visibility & auto-disengage
 * - Per-Holding Ticker Search Input (including HKEX numeric shorthand) & 390px mobile stacking
 * - Graceful Empty State with 1-click `Reset Filters`
 * - Live Shock-to-Stop Cushion Readout (`+X.X% to stop` / `0.0% at stop` / `-X.X% past stop`)
 */

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  computeStopCushionPct,
  filterAndSortStressBreakdownRows,
  PortfolioStressSimulator,
  type HoldingStressBreakdownRow,
  type PortfolioStressRowInput,
  type StressBreakdownMarketFilter,
} from "@/components/PortfolioStressSimulator";
import * as deskAudio from "@/lib/desk-audio";

function makeBreakdownRow(
  overrides: Partial<HoldingStressBreakdownRow> & { ticker: string },
): HoldingStressBreakdownRow {
  const isHk = overrides.ticker.toUpperCase().endsWith(".HK");
  return {
    market: isHk ? "hk" : "us",
    localPrefix: isHk ? "HK$" : "$",
    shares: 100,
    baseSpot: 100,
    stressedSpot: 95,
    shockPct: -5,
    baseValueDisplay: 10000,
    stressedValueDisplay: 9500,
    deltaDisplay: -500,
    stopPrice: 90,
    stopStatus: "safe",
    ...overrides,
  };
}

function getRenderedBreakdownTickers(): string[] {
  const table = screen.getByTestId("stress-holding-breakdown-table");
  return Array.from(
    table.querySelectorAll<HTMLElement>('[data-testid^="stress-holding-row-"]'),
  ).map((el) => el.dataset.testid?.replace("stress-holding-row-", "") ?? "");
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── 1. Pure Unit Tests for computeStopCushionPct (4 tests) ───────────────────

describe("computeStopCushionPct (pure unit tests)", () => {
  it("1. computes positive cushion above stop, 0 exactly at stop, and negative % past stop rounded to 1 decimal", () => {
    expect(computeStopCushionPct(426.8, 410)).toBe(4.1);
    expect(computeStopCushionPct(318, 318)).toBe(0);
    expect(computeStopCushionPct(315, 318)).toBe(-0.9);
    expect(computeStopCushionPct(0, 100)).toBe(-100);
  });

  it("2. normalizes -0 to +0 when stressedSpot is fractionally below stop within rounding window", () => {
    const result = computeStopCushionPct(317.99, 318);
    expect(result).toBe(0);
    expect(Object.is(result, 0)).toBe(true);
    expect(Object.is(result, -0)).toBe(false);
  });

  it("3. returns null for missing, non-positive, or non-finite stopPrice and negative or non-finite stressedSpot", () => {
    expect(computeStopCushionPct(100, null)).toBeNull();
    expect(computeStopCushionPct(100, 0)).toBeNull();
    expect(computeStopCushionPct(100, -50)).toBeNull();
    expect(computeStopCushionPct(100, Number.NaN)).toBeNull();
    expect(computeStopCushionPct(100, Number.POSITIVE_INFINITY)).toBeNull();
    expect(computeStopCushionPct(-1, 100)).toBeNull();
    expect(computeStopCushionPct(Number.NaN, 100)).toBeNull();
    expect(computeStopCushionPct(Number.POSITIVE_INFINITY, 100)).toBeNull();
  });

  it("4. maintains 1-decimal precision across sub-dollar stops and large HKEX share prices", () => {
    expect(computeStopCushionPct(0.55, 0.5)).toBe(10);
    expect(computeStopCushionPct(350, 318)).toBe(10.1);
    expect(computeStopCushionPct(97.9, 100)).toBe(-2.1);
  });
});

// ── 2. Pure Unit Tests for filterAndSortStressBreakdownRows Extensions (5 tests)

describe("filterAndSortStressBreakdownRows market & ticker search extensions", () => {
  const mixedRows: HoldingStressBreakdownRow[] = [
    makeBreakdownRow({
      ticker: "0700.HK",
      market: "hk",
      deltaDisplay: -7000,
      shockPct: -10,
      stopStatus: "breached",
      stopPrice: 318,
    }),
    makeBreakdownRow({
      ticker: "0005.HK",
      market: "hk",
      deltaDisplay: -900,
      shockPct: -4,
      stopStatus: "safe",
      stopPrice: 60,
    }),
    makeBreakdownRow({
      ticker: "9988.HK",
      market: "hk",
      deltaDisplay: -3200,
      shockPct: -8,
      stopStatus: "no_stop",
      stopPrice: null,
    }),
    makeBreakdownRow({
      ticker: "NVDA",
      market: "us",
      deltaDisplay: -2450,
      shockPct: -3,
      stopStatus: "no_stop",
      stopPrice: null,
    }),
    makeBreakdownRow({
      ticker: "MSFT",
      market: "us",
      deltaDisplay: -770,
      shockPct: -3,
      stopStatus: "safe",
      stopPrice: 410,
    }),
  ];

  it("5. filters strictly by market (hk / us) while preserving backwards-compatible defaults when omitted", () => {
    const defaultResult = filterAndSortStressBreakdownRows(mixedRows);
    const explicitAll = filterAndSortStressBreakdownRows(mixedRows, {
      market: "all",
      query: "",
    });
    expect(defaultResult.map((r) => r.ticker)).toEqual([
      "0700.HK",
      "9988.HK",
      "NVDA",
      "0005.HK",
      "MSFT",
    ]);
    expect(explicitAll.map((r) => r.ticker)).toEqual(
      defaultResult.map((r) => r.ticker),
    );

    const hkOnly = filterAndSortStressBreakdownRows(mixedRows, {
      market: "hk",
    });
    expect(hkOnly.map((r) => r.ticker)).toEqual([
      "0700.HK",
      "9988.HK",
      "0005.HK",
    ]);
    expect(hkOnly.every((r) => r.market === "hk")).toBe(true);

    const usOnly = filterAndSortStressBreakdownRows(mixedRows, {
      market: "us",
    });
    expect(usOnly.map((r) => r.ticker)).toEqual(["NVDA", "MSFT"]);
    expect(usOnly.every((r) => r.market === "us")).toBe(true);
  });

  it("6. matches ticker search case-insensitively with whitespace trimming and ignores blank queries", () => {
    expect(
      filterAndSortStressBreakdownRows(mixedRows, { query: "  nvda  " }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["NVDA"]);

    expect(
      filterAndSortStressBreakdownRows(mixedRows, { query: "msf" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["MSFT"]);

    expect(
      filterAndSortStressBreakdownRows(mixedRows, { query: ".hk" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["0700.HK", "9988.HK", "0005.HK"]);

    expect(
      filterAndSortStressBreakdownRows(mixedRows, { query: "   " }),
    ).toHaveLength(5);
  });

  it("7. supports HKEX numeric shorthand (1–4 digit padding, leading-zero stripping, Futu zero-prefix) without false positives", () => {
    expect(
      filterAndSortStressBreakdownRows(mixedRows, { query: "700" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["0700.HK"]);

    expect(
      filterAndSortStressBreakdownRows(mixedRows, { query: "9988" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["9988.HK"]);

    expect(
      filterAndSortStressBreakdownRows(mixedRows, { query: "5" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["0005.HK"]);

    expect(
      filterAndSortStressBreakdownRows(mixedRows, { query: "005" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["0005.HK"]);

    expect(
      filterAndSortStressBreakdownRows(mixedRows, { query: "5.hk" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["0005.HK"]);

    expect(
      filterAndSortStressBreakdownRows(mixedRows, { query: "00700" }).map(
        (r) => r.ticker,
      ),
    ).toEqual(["0700.HK"]);

    // 007 maps to 0007.HK and must NOT falsely match 0700.HK
    expect(
      filterAndSortStressBreakdownRows(mixedRows, { query: "007" }),
    ).toEqual([]);
  });

  it("8. composes market + atRiskOnly + query + all 3 sort modes and returns empty array on zero-match stacks", () => {
    const hkAtRiskAlpha = filterAndSortStressBreakdownRows(mixedRows, {
      market: "hk",
      atRiskOnly: true,
      sortBy: "alpha",
    });
    expect(hkAtRiskAlpha.map((r) => r.ticker)).toEqual(["0700.HK", "9988.HK"]);

    const hkAtRiskStopRisk = filterAndSortStressBreakdownRows(mixedRows, {
      market: "hk",
      atRiskOnly: true,
      sortBy: "stop_risk",
    });
    expect(hkAtRiskStopRisk.map((r) => r.ticker)).toEqual([
      "0700.HK",
      "9988.HK",
    ]);

    const hkQueryMatch = filterAndSortStressBreakdownRows(mixedRows, {
      market: "hk",
      atRiskOnly: true,
      query: "9988",
      sortBy: "worst_impact",
    });
    expect(hkQueryMatch.map((r) => r.ticker)).toEqual(["9988.HK"]);

    // Conflicting market + query yields clean empty list
    expect(
      filterAndSortStressBreakdownRows(mixedRows, {
        market: "us",
        query: "700",
      }),
    ).toEqual([]);
  });

  it("9. never mutates deeply frozen input rows and always returns a fresh array reference", () => {
    const frozenInput = Object.freeze(
      mixedRows.map((row) => Object.freeze({ ...row })),
    );
    const originalOrder = frozenInput.map((r) => r.ticker);

    const out1 = filterAndSortStressBreakdownRows(frozenInput, {
      market: "hk",
      query: "700",
    });
    const out2 = filterAndSortStressBreakdownRows(frozenInput, {
      market: "us",
      atRiskOnly: true,
      sortBy: "alpha",
    });

    expect(out1).not.toBe(frozenInput);
    expect(out2).not.toBe(frozenInput);
    expect(frozenInput.map((r) => r.ticker)).toEqual(originalOrder);
    expect(out1.map((r) => r.ticker)).toEqual(["0700.HK"]);
    expect(out2.map((r) => r.ticker)).toEqual(["NVDA"]);
  });
});

// ── 3. Component Tests inside PortfolioStressSimulator (11 tests) ────────────

describe("PortfolioStressSimulator dual-market filter, ticker search & stop cushion", () => {
  // 4-holding dual-market portfolio (2 HKEX + 2 US):
  // Under HK Tech Selloff (US -3%, HKEX -10%, FX 7.84):
  // - 0700.HK: spot 350 -> 315 <= 318 (breached, -0.9% past stop), delta -HK$7,000
  // - 0005.HK: spot 70 -> 63 > 58 (safe, +8.6% to stop), delta -HK$2,800
  // - NVDA: spot 140 -> 135.80 (no_stop, no cushion), delta approx -HK$2,453
  // - MSFT: spot 440 -> 426.80 > 410 (safe, +4.1% to stop), delta approx -HK$771
  const dualMarketRows: PortfolioStressRowInput[] = [
    {
      ticker: "0700.HK",
      currency: "HKD",
      currencyPrefix: "HK$",
      shares: 200,
      avgCost: 340,
      spotPrice: 350,
      stopPrice: 318,
    },
    {
      ticker: "0005.HK",
      currency: "HKD",
      currencyPrefix: "HK$",
      shares: 400,
      avgCost: 65,
      spotPrice: 70,
      stopPrice: 58,
    },
    {
      ticker: "NVDA",
      currency: "USD",
      currencyPrefix: "$",
      shares: 100,
      avgCost: 130,
      spotPrice: 140,
      stopPrice: null,
    },
    {
      ticker: "MSFT",
      currency: "USD",
      currencyPrefix: "$",
      shares: 10,
      avgCost: 420,
      spotPrice: 440,
      stopPrice: 410,
    },
  ];

  const usOnlyRows: PortfolioStressRowInput[] = [
    {
      ticker: "NVDA",
      currency: "USD",
      currencyPrefix: "$",
      shares: 100,
      avgCost: 130,
      spotPrice: 140,
      stopPrice: null,
    },
    {
      ticker: "MSFT",
      currency: "USD",
      currencyPrefix: "$",
      shares: 10,
      avgCost: 420,
      spotPrice: 440,
      stopPrice: 410,
    },
    {
      ticker: "AAPL",
      currency: "USD",
      currencyPrefix: "$",
      shares: 20,
      avgCost: 190,
      spotPrice: 200,
      stopPrice: 180,
    },
  ];

  const hkOnlyRows: PortfolioStressRowInput[] = [
    {
      ticker: "0700.HK",
      currency: "HKD",
      currencyPrefix: "HK$",
      shares: 200,
      avgCost: 340,
      spotPrice: 350,
      stopPrice: 318,
    },
    {
      ticker: "0005.HK",
      currency: "HKD",
      currencyPrefix: "HK$",
      shares: 400,
      avgCost: 65,
      spotPrice: 70,
      stopPrice: 58,
    },
  ];

  it("10. renders dual-market filter (All / HKEX / US) with exact counts, ARIA semantics, brushed-gold active styling, and tick audio strictly on change", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioStressSimulator
        rows={dualMarketRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));
    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));
    soundSpy.mockClear();

    const marketGroup = screen.getByTestId("stress-breakdown-market-filter");
    expect(marketGroup).toHaveAttribute("role", "group");
    expect(marketGroup).toHaveAttribute(
      "aria-label",
      "Filter stress breakdown by market",
    );

    const allBtn = screen.getByTestId("stress-breakdown-market-all");
    const hkBtn = screen.getByTestId("stress-breakdown-market-hk");
    const usBtn = screen.getByTestId("stress-breakdown-market-us");

    expect(allBtn).toHaveTextContent("All (4)");
    expect(hkBtn).toHaveTextContent("HKEX (2)");
    expect(usBtn).toHaveTextContent("US (2)");

    // Default active: All
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("data-active", "true");
    expect(hkBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkBtn).toHaveAttribute("data-active", "false");
    expect(usBtn).toHaveAttribute("aria-pressed", "false");
    expect(usBtn).toHaveAttribute("data-active", "false");

    expect(allBtn.className).toContain("border-[var(--al-gold)]");
    expect(allBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn.className).toContain("text-[#7c5a00]");
    expect(allBtn.className).toContain("dark:bg-[#241d0c]");
    expect(allBtn.className).toContain("dark:text-[#f5d57a]");
    expect(
      screen.queryByTestId("stress-breakdown-count"),
    ).not.toBeInTheDocument();

    // Clicking already-active All suppresses tick sound
    fireEvent.click(allBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to HKEX
    fireEvent.click(hkBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(hkBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkBtn).toHaveAttribute("data-active", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("stress-breakdown-count")).toHaveTextContent(
      "Showing 2 of 4",
    );
    expect(getRenderedBreakdownTickers()).toEqual(["0700.HK", "0005.HK"]);

    // Clicking already-active HKEX suppresses tick sound
    fireEvent.click(hkBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switch to US
    fireEvent.click(usBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(usBtn).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("stress-breakdown-count")).toHaveTextContent(
      "Showing 2 of 4",
    );
    expect(getRenderedBreakdownTickers()).toEqual(["NVDA", "MSFT"]);

    // Switch back to All -> hides Showing X of Y count badge
    fireEvent.click(allBtn);
    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(
      screen.queryByTestId("stress-breakdown-count"),
    ).not.toBeInTheDocument();
    expect(getRenderedBreakdownTickers()).toHaveLength(4);
  });

  it("11. hides dual-market filter for single-market portfolios and auto-disengages cleanly when rows narrow to one market", () => {
    const { rerender } = render(
      <PortfolioStressSimulator
        rows={usOnlyRows}
        idleCashUsd={5000}
        idleCashHkd={0}
        displayCurrency="USD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));
    expect(
      screen.queryByTestId("stress-breakdown-market-filter"),
    ).not.toBeInTheDocument();
    expect(getRenderedBreakdownTickers()).toEqual(["AAPL", "MSFT", "NVDA"]);

    // Rerender as HKEX-only -> still hidden
    rerender(
      <PortfolioStressSimulator
        rows={hkOnlyRows}
        idleCashUsd={0}
        idleCashHkd={20000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );
    expect(
      screen.queryByTestId("stress-breakdown-market-filter"),
    ).not.toBeInTheDocument();
    expect(getRenderedBreakdownTickers()).toEqual(["0005.HK", "0700.HK"]);

    // Rerender as dual-market, select HKEX, then narrow to US-only -> auto-disengages cleanly!
    rerender(
      <PortfolioStressSimulator
        rows={dualMarketRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );
    fireEvent.click(screen.getByTestId("stress-breakdown-market-hk"));
    expect(getRenderedBreakdownTickers()).toEqual(["0005.HK", "0700.HK"]);

    rerender(
      <PortfolioStressSimulator
        rows={usOnlyRows}
        idleCashUsd={5000}
        idleCashHkd={0}
        displayCurrency="USD"
        liveFxRate={7.78}
      />,
    );
    expect(
      screen.queryByTestId("stress-breakdown-market-filter"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("stress-breakdown-empty-state"),
    ).not.toBeInTheDocument();
    expect(getRenderedBreakdownTickers()).toEqual(["AAPL", "MSFT", "NVDA"]);
  });

  it("12. renders ticker search input strictly when expanded with >= 3 rows and hides it for 2-row breakdowns", () => {
    const { rerender } = render(
      <PortfolioStressSimulator
        rows={hkOnlyRows}
        idleCashUsd={0}
        idleCashHkd={20000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));
    expect(screen.getByTestId("stress-breakdown-controls")).toBeInTheDocument();
    expect(
      screen.queryByTestId("stress-breakdown-search-input"),
    ).not.toBeInTheDocument();

    rerender(
      <PortfolioStressSimulator
        rows={dualMarketRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );
    expect(
      screen.getByTestId("stress-breakdown-search-input"),
    ).toBeInTheDocument();
  });

  it("13. filters live via ticker search with HK numeric shorthand, clear button, Escape key, and Showing X of Y badge", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioStressSimulator
        rows={dualMarketRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));
    soundSpy.mockClear();

    const searchInput = screen.getByTestId(
      "stress-breakdown-search-input",
    ) as HTMLInputElement;
    expect(
      screen.queryByTestId("stress-breakdown-search-clear"),
    ).not.toBeInTheDocument();

    // HKEX shorthand "700" matches 0700.HK
    fireEvent.change(searchInput, { target: { value: "700" } });
    expect(getRenderedBreakdownTickers()).toEqual(["0700.HK"]);
    expect(screen.getByTestId("stress-breakdown-count")).toHaveTextContent(
      "Showing 1 of 4",
    );
    expect(
      screen.getByTestId("stress-breakdown-search-clear"),
    ).toBeInTheDocument();

    // HKEX single-digit shorthand "5" matches 0005.HK
    fireEvent.change(searchInput, { target: { value: "5" } });
    expect(getRenderedBreakdownTickers()).toEqual(["0005.HK"]);
    expect(screen.getByTestId("stress-breakdown-count")).toHaveTextContent(
      "Showing 1 of 4",
    );

    // Clear button resets query, restores all 4 rows, and plays tick
    fireEvent.click(screen.getByTestId("stress-breakdown-search-clear"));
    expect(searchInput.value).toBe("");
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByTestId("stress-breakdown-search-clear"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("stress-breakdown-count"),
    ).not.toBeInTheDocument();
    expect(getRenderedBreakdownTickers()).toHaveLength(4);

    // Type lowercase US substring and press Escape to clear
    fireEvent.change(searchInput, { target: { value: "nv" } });
    expect(getRenderedBreakdownTickers()).toEqual(["NVDA"]);
    fireEvent.keyDown(searchInput, { key: "Escape" });
    expect(searchInput.value).toBe("");
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(getRenderedBreakdownTickers()).toHaveLength(4);
  });

  it("14. shows graceful empty state inside breakdown table when stacked filters match 0 rows and 1-click Reset Filters clears all filters", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioStressSimulator
        rows={dualMarketRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));
    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));

    // Stack HKEX + At Risk + search "NVDA" -> 0 rows match
    fireEvent.click(screen.getByTestId("stress-breakdown-market-hk"));
    fireEvent.click(screen.getByTestId("stress-breakdown-atrisk-toggle"));
    fireEvent.change(screen.getByTestId("stress-breakdown-search-input"), {
      target: { value: "NVDA" },
    });
    soundSpy.mockClear();

    expect(screen.getByTestId("stress-breakdown-count")).toHaveTextContent(
      "Showing 0 of 4",
    );
    const table = screen.getByTestId("stress-holding-breakdown-table");
    const emptyState = screen.getByTestId("stress-breakdown-empty-state");
    expect(table).toContainElement(emptyState);
    expect(getRenderedBreakdownTickers()).toEqual([]);

    // 1-click Reset Filters clears market, At Risk, and search and fires tick
    const resetBtn = screen.getByTestId("stress-breakdown-reset-filters-btn");
    expect(resetBtn).toHaveTextContent("Reset Filters");
    fireEvent.click(resetBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByTestId("stress-breakdown-empty-state"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("stress-breakdown-count"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("stress-breakdown-market-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("stress-breakdown-atrisk-toggle")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(
      (screen.getByTestId("stress-breakdown-search-input") as HTMLInputElement)
        .value,
    ).toBe("");
    expect(getRenderedBreakdownTickers()).toHaveLength(4);
  });

  it("15. renders live shock-to-stop cushion (+X.X% to stop, 0.0% at stop, -X.X% past stop) and omits cushion on no_stop rows", () => {
    const cushionRows: PortfolioStressRowInput[] = [
      {
        ticker: "0700.HK",
        currency: "HKD",
        currencyPrefix: "HK$",
        shares: 200,
        avgCost: 340,
        spotPrice: 350, // at -10% -> 315 vs stop 318 -> -0.9% past stop (breached)
        stopPrice: 318,
      },
      {
        ticker: "AAPL",
        currency: "USD",
        currencyPrefix: "$",
        shares: 20,
        avgCost: 190,
        spotPrice: 200, // at -10% -> 180 vs stop 180 -> 0.0% at stop (breached)
        stopPrice: 180,
      },
      {
        ticker: "0005.HK",
        currency: "HKD",
        currencyPrefix: "HK$",
        shares: 400,
        avgCost: 65,
        spotPrice: 70, // at -10% -> 63 vs stop 58 -> +8.6% to stop (safe)
        stopPrice: 58,
      },
      {
        ticker: "NVDA",
        currency: "USD",
        currencyPrefix: "$",
        shares: 50,
        avgCost: 130,
        spotPrice: 140, // no_stop -> no cushion badge
        stopPrice: null,
      },
    ];

    render(
      <PortfolioStressSimulator
        rows={cushionRows}
        idleCashUsd={5000}
        idleCashHkd={20000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("portfolio-shock-preset--10"));
    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));

    expect(
      screen.getByTestId("stress-holding-cushion-0700.HK"),
    ).toHaveTextContent("-0.9% past stop");
    expect(screen.getByTestId("stress-holding-cushion-AAPL")).toHaveTextContent(
      "0.0% at stop",
    );
    expect(
      screen.getByTestId("stress-holding-cushion-0005.HK"),
    ).toHaveTextContent("+8.6% to stop");

    // No Stop rows MUST NOT render a cushion badge
    expect(screen.getByTestId("stress-holding-stop-NVDA")).toHaveTextContent(
      "No Stop",
    );
    expect(
      screen.queryByTestId("stress-holding-cushion-NVDA"),
    ).not.toBeInTheDocument();

    // Cushion captions use tabular-nums for aligned mono numbers
    expect(
      screen.getByTestId("stress-holding-cushion-0700.HK").className,
    ).toContain("tabular-nums");
  });

  it("16. live-updates shock-to-stop cushion readouts across macro scenarios and Reset to 0%", () => {
    render(
      <PortfolioStressSimulator
        rows={dualMarketRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));

    // Baseline 0%
    expect(
      screen.getByTestId("stress-holding-cushion-0700.HK"),
    ).toHaveTextContent("+10.1% to stop");
    expect(screen.getByTestId("stress-holding-cushion-MSFT")).toHaveTextContent(
      "+7.3% to stop",
    );

    // HK Tech Selloff (US -3% / HKEX -10%)
    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));
    expect(
      screen.getByTestId("stress-holding-cushion-0700.HK"),
    ).toHaveTextContent("-0.9% past stop");
    expect(screen.getByTestId("stress-holding-cushion-MSFT")).toHaveTextContent(
      "+4.1% to stop",
    );

    // US AI Correction (US -12% / HKEX -4%)
    fireEvent.click(screen.getByTestId("stress-scenario-us-ai"));
    expect(
      screen.getByTestId("stress-holding-cushion-0700.HK"),
    ).toHaveTextContent("+5.7% to stop");
    expect(screen.getByTestId("stress-holding-cushion-MSFT")).toHaveTextContent(
      "-5.6% past stop",
    );

    // Reset to 0% restores baseline cushion readouts
    fireEvent.click(screen.getByTestId("portfolio-stress-reset-btn"));
    expect(
      screen.getByTestId("stress-holding-cushion-0700.HK"),
    ).toHaveTextContent("+10.1% to stop");
    expect(screen.getByTestId("stress-holding-cushion-MSFT")).toHaveTextContent(
      "+7.3% to stop",
    );
  });

  it("17. keeps % cushion informative under Hide $ privacy mask ON and OFF with zero dollar leaks in controls or masked deltas", () => {
    render(
      <PortfolioStressSimulator
        rows={dualMarketRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    const maskToggle = screen.getByTestId("stress-share-mask-toggle");
    expect(maskToggle).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));
    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));

    // Hide $ ON: cushions stay crisp %, deltas stay masked, controls leak zero $ / HK$
    expect(
      screen.getByTestId("stress-holding-cushion-0700.HK"),
    ).toHaveTextContent("-0.9% past stop");
    expect(screen.getByTestId("stress-holding-cushion-MSFT")).toHaveTextContent(
      "+4.1% to stop",
    );
    expect(screen.getByTestId("stress-holding-delta-0700.HK")).toHaveTextContent(
      "•••• (-10.0%)",
    );
    const controlsText =
      screen.getByTestId("stress-breakdown-controls").textContent ?? "";
    expect(controlsText).not.toContain("HK$");
    expect(controlsText).not.toContain("$");

    // Hide $ OFF: exact cash deltas reveal while cushions remain identical
    fireEvent.click(maskToggle);
    expect(screen.getByTestId("stress-holding-delta-0700.HK")).toHaveTextContent(
      "-HK$7,000 (-10.0%)",
    );
    expect(
      screen.getByTestId("stress-holding-cushion-0700.HK"),
    ).toHaveTextContent("-0.9% past stop");
    expect(screen.getByTestId("stress-holding-cushion-MSFT")).toHaveTextContent(
      "+4.1% to stop",
    );
  });

  it("18. preserves worstHitRow Save Note CTA and total Per-Holding Impact count when filtering by market or search", () => {
    render(
      <PortfolioStressSimulator
        rows={dualMarketRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    // Under HK Tech Selloff, 0700.HK is true worst-hit
    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));
    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));

    fireEvent.click(screen.getByTestId("stress-breakdown-market-us"));
    fireEvent.change(screen.getByTestId("stress-breakdown-search-input"), {
      target: { value: "MSFT" },
    });

    expect(getRenderedBreakdownTickers()).toEqual(["MSFT"]);
    expect(screen.getByTestId("stress-save-note-btn")).toHaveTextContent(
      "Save 0700.HK Note",
    );
    expect(
      screen.getByTestId("stress-holding-breakdown-toggle"),
    ).toHaveTextContent("Per-Holding Impact (4)");
  });

  it("19. enforces 390px mobile stacking classes on controls & search wrapper and print suppression across new UI", () => {
    render(
      <PortfolioStressSimulator
        rows={dualMarketRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));

    const controls = screen.getByTestId("stress-breakdown-controls");
    expect(controls.className).toContain("al-print-hide");
    expect(controls.className).toContain("print:hidden");
    expect(controls.className).toContain("flex-col");
    expect(controls.className).toContain("sm:flex-row");
    expect(controls.className).toContain("sm:flex-wrap");
    expect(controls.className).toContain("min-w-0");
    expect(controls.className).toContain("max-w-full");

    const searchInput = screen.getByTestId("stress-breakdown-search-input");
    const searchWrapper = searchInput.parentElement;
    expect(searchWrapper).not.toBeNull();
    expect(searchWrapper!.className).toContain("relative");
    expect(searchWrapper!.className).toContain("w-full");
    expect(searchWrapper!.className).toContain("min-w-0");
    expect(searchWrapper!.className).toContain("max-w-full");
    expect(searchWrapper!.className).toContain("sm:w-44");

    const marketGroup = screen.getByTestId("stress-breakdown-market-filter");
    expect(marketGroup.className).toContain("min-w-0");
    expect(marketGroup.className).toContain("max-w-full");
    expect(marketGroup.className).toContain("flex-wrap");

    for (const id of [
      "all",
      "hk",
      "us",
    ] as readonly StressBreakdownMarketFilter[]) {
      const btn = screen.getByTestId(`stress-breakdown-market-${id}`);
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).toContain("whitespace-nowrap");
    }
  });

  it("20. enforces zero forbidden glass/blur tokens, zero al-chip-btn on brushed-gold controls, and clean row-count shrink without hidden query lock-out", () => {
    const forbiddenGlassToken = ["al", "glass"].join("-");
    const forbiddenBlurToken = ["backdrop", "blur"].join("-");
    const forbiddenRegex = new RegExp(
      `\\b${forbiddenGlassToken}\\b|${forbiddenBlurToken}`,
    );

    const { container, rerender } = render(
      <PortfolioStressSimulator
        rows={dualMarketRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));
    fireEvent.click(screen.getByTestId("stress-breakdown-market-hk"));
    fireEvent.change(screen.getByTestId("stress-breakdown-search-input"), {
      target: { value: "NOMATCH" },
    });

    expect(
      screen.getByTestId("stress-breakdown-empty-state"),
    ).toBeInTheDocument();
    expect(container.querySelector(`.${forbiddenGlassToken}`)).toBeNull();
    expect(container.innerHTML).not.toMatch(forbiddenRegex);

    for (const testId of [
      "stress-breakdown-market-all",
      "stress-breakdown-market-hk",
      "stress-breakdown-market-us",
      "stress-breakdown-reset-filters-btn",
    ]) {
      expect(screen.getByTestId(testId).className).not.toContain("al-chip-btn");
    }

    // Shrinking rows from 4 -> 2 hides search input AND auto-disengages hidden query so rows never stay stuck empty
    rerender(
      <PortfolioStressSimulator
        rows={hkOnlyRows}
        idleCashUsd={0}
        idleCashHkd={20000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );
    expect(
      screen.queryByTestId("stress-breakdown-search-input"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("stress-breakdown-empty-state"),
    ).not.toBeInTheDocument();
    expect(getRenderedBreakdownTickers()).toEqual(["0005.HK", "0700.HK"]);
  });
});
