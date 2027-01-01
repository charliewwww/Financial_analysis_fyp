/**
 * Cycle 162 Track 162A (129th Vitest suite — 18 focused tests):
 * PortfolioStressSimulator Per-Holding Impact Breakdown `At Risk Only` Filter & 3-Lens Sort
 * - 7 pure unit tests for `filterAndSortStressBreakdownRows`
 * - 11 component tests for `stress-breakdown-controls`, `At Risk (N)`, 3-pill sort group,
 *   auto-disengage on shock reset, `Hide $` privacy mask persistence, print/mobile hygiene,
 *   and zero `.al-glass` / `backdrop-blur` enforcement.
 */

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  filterAndSortStressBreakdownRows,
  PortfolioStressSimulator,
  type HoldingStressBreakdownRow,
  type PortfolioStressRowInput,
} from "@/components/PortfolioStressSimulator";
import * as deskAudio from "@/lib/desk-audio";

function makeBreakdownRow(
  overrides: Partial<HoldingStressBreakdownRow> & { ticker: string },
): HoldingStressBreakdownRow {
  const isHk = overrides.ticker.endsWith(".HK");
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

// ── 1. Pure Unit Tests for filterAndSortStressBreakdownRows (7 tests) ────────

describe("filterAndSortStressBreakdownRows (pure unit tests)", () => {
  const mixedRows: HoldingStressBreakdownRow[] = [
    makeBreakdownRow({
      ticker: "MSFT",
      deltaDisplay: -770,
      shockPct: -3,
      stopStatus: "safe",
      stopPrice: 410,
    }),
    makeBreakdownRow({
      ticker: "NVDA",
      deltaDisplay: -2450,
      shockPct: -3,
      stopStatus: "no_stop",
      stopPrice: null,
    }),
    makeBreakdownRow({
      ticker: "0700.HK",
      deltaDisplay: -7000,
      shockPct: -10,
      stopStatus: "breached",
      stopPrice: 318,
    }),
    makeBreakdownRow({
      ticker: "1299.HK",
      deltaDisplay: -1500,
      shockPct: -10,
      stopStatus: "breached",
      stopPrice: 65,
    }),
    makeBreakdownRow({
      ticker: "AAPL",
      deltaDisplay: 420,
      shockPct: 2,
      stopStatus: "safe",
      stopPrice: 195,
    }),
  ];

  it("1. sorts by worst_impact by default and when explicitly specified (ascending deltaDisplay)", () => {
    const implicit = filterAndSortStressBreakdownRows(mixedRows);
    const explicit = filterAndSortStressBreakdownRows(mixedRows, {
      sortBy: "worst_impact",
    });

    const expected = ["0700.HK", "NVDA", "1299.HK", "MSFT", "AAPL"];
    expect(implicit.map((r) => r.ticker)).toEqual(expected);
    expect(explicit.map((r) => r.ticker)).toEqual(expected);
  });

  it("2. sorts by stop_risk strictly breached -> no_stop -> safe, tie-breaking ascending deltaDisplay", () => {
    const extraNoStop = makeBreakdownRow({
      ticker: "TSLA",
      deltaDisplay: -4100,
      shockPct: -8,
      stopStatus: "no_stop",
      stopPrice: null,
    });

    const sorted = filterAndSortStressBreakdownRows([...mixedRows, extraNoStop], {
      sortBy: "stop_risk",
    });

    expect(sorted.map((r) => `${r.ticker}:${r.stopStatus}`)).toEqual([
      "0700.HK:breached",
      "1299.HK:breached",
      "TSLA:no_stop",
      "NVDA:no_stop",
      "MSFT:safe",
      "AAPL:safe",
    ]);
  });

  it("3. sorts by alpha ascending using ticker.localeCompare regardless of impact or stop status", () => {
    const sorted = filterAndSortStressBreakdownRows(mixedRows, {
      sortBy: "alpha",
    });

    expect(sorted.map((r) => r.ticker)).toEqual([
      "0700.HK",
      "1299.HK",
      "AAPL",
      "MSFT",
      "NVDA",
    ]);
  });

  it("4. filters to breached + no_stop only when atRiskOnly is true and composes with all 3 sort modes", () => {
    const worstImpact = filterAndSortStressBreakdownRows(mixedRows, {
      atRiskOnly: true,
      sortBy: "worst_impact",
    });
    const stopRisk = filterAndSortStressBreakdownRows(mixedRows, {
      atRiskOnly: true,
      sortBy: "stop_risk",
    });
    const alpha = filterAndSortStressBreakdownRows(mixedRows, {
      atRiskOnly: true,
      sortBy: "alpha",
    });

    expect(worstImpact.map((r) => r.ticker)).toEqual([
      "0700.HK",
      "NVDA",
      "1299.HK",
    ]);
    expect(worstImpact.every((r) => r.stopStatus !== "safe")).toBe(true);

    expect(stopRisk.map((r) => r.ticker)).toEqual([
      "0700.HK",
      "1299.HK",
      "NVDA",
    ]);
    expect(alpha.map((r) => r.ticker)).toEqual(["0700.HK", "1299.HK", "NVDA"]);
  });

  it("5. applies deterministic tie-breakers (within 1e-9 deltaDisplay -> shockPct -> ticker, and stop_risk delta -> ticker)", () => {
    const tiedWorstImpact: HoldingStressBreakdownRow[] = [
      makeBreakdownRow({
        ticker: "NVDA",
        deltaDisplay: -1000,
        shockPct: -5,
        stopStatus: "no_stop",
      }),
      makeBreakdownRow({
        ticker: "MSFT",
        deltaDisplay: -1000 + 5e-10, // within 1e-9 epsilon -> tie-break by shockPct (-10 < -5)
        shockPct: -10,
        stopStatus: "safe",
      }),
      makeBreakdownRow({
        ticker: "0700.HK",
        deltaDisplay: -1000 - 4e-10, // tied delta & tied shockPct (-10) -> tie-break by ticker
        shockPct: -10,
        stopStatus: "breached",
      }),
      makeBreakdownRow({
        ticker: "AAPL",
        deltaDisplay: -1000,
        shockPct: -5,
        stopStatus: "safe",
      }),
    ];

    expect(
      filterAndSortStressBreakdownRows(tiedWorstImpact, {
        sortBy: "worst_impact",
      }).map((r) => r.ticker),
    ).toEqual(["0700.HK", "MSFT", "AAPL", "NVDA"]);

    const tiedStopRisk: HoldingStressBreakdownRow[] = [
      makeBreakdownRow({
        ticker: "NVDA",
        deltaDisplay: -2000,
        shockPct: -4,
        stopStatus: "breached",
      }),
      makeBreakdownRow({
        ticker: "0700.HK",
        deltaDisplay: -2000 + 2e-10,
        shockPct: -12,
        stopStatus: "breached",
      }),
      makeBreakdownRow({
        ticker: "MSFT",
        deltaDisplay: -500,
        shockPct: -2,
        stopStatus: "no_stop",
      }),
      makeBreakdownRow({
        ticker: "AAPL",
        deltaDisplay: -500 - 3e-10,
        shockPct: -8,
        stopStatus: "no_stop",
      }),
    ];

    expect(
      filterAndSortStressBreakdownRows(tiedStopRisk, {
        sortBy: "stop_risk",
      }).map((r) => r.ticker),
    ).toEqual(["0700.HK", "NVDA", "AAPL", "MSFT"]);
  });

  it("6. handles empty arrays and all-safe atRiskOnly no-match cleanly with fresh arrays", () => {
    const emptyInput: HoldingStressBreakdownRow[] = [];
    const emptyResult = filterAndSortStressBreakdownRows(emptyInput, {
      atRiskOnly: true,
      sortBy: "stop_risk",
    });
    expect(emptyResult).toEqual([]);
    expect(emptyResult).not.toBe(emptyInput);

    const allSafe = [
      makeBreakdownRow({ ticker: "MSFT", stopStatus: "safe" }),
      makeBreakdownRow({ ticker: "AAPL", stopStatus: "safe" }),
    ];
    const noMatch = filterAndSortStressBreakdownRows(allSafe, {
      atRiskOnly: true,
      sortBy: "alpha",
    });
    expect(noMatch).toEqual([]);
    expect(noMatch).not.toBe(allSafe);
  });

  it("7. never mutates deeply frozen input rows and always returns a fresh array reference", () => {
    const frozenInput = Object.freeze([
      Object.freeze(
        makeBreakdownRow({
          ticker: "NVDA",
          deltaDisplay: -200,
          stopStatus: "safe",
        }),
      ),
      Object.freeze(
        makeBreakdownRow({
          ticker: "0700.HK",
          deltaDisplay: -900,
          stopStatus: "breached",
        }),
      ),
      Object.freeze(
        makeBreakdownRow({
          ticker: "AAPL",
          deltaDisplay: -400,
          stopStatus: "no_stop",
        }),
      ),
    ]);

    const originalOrder = frozenInput.map((r) => r.ticker);

    const r1 = filterAndSortStressBreakdownRows(frozenInput);
    const r2 = filterAndSortStressBreakdownRows(frozenInput, {
      sortBy: "stop_risk",
    });
    const r3 = filterAndSortStressBreakdownRows(frozenInput, {
      atRiskOnly: true,
      sortBy: "alpha",
    });

    expect(r1).not.toBe(frozenInput);
    expect(r2).not.toBe(frozenInput);
    expect(r3).not.toBe(frozenInput);
    expect(frozenInput.map((r) => r.ticker)).toEqual(originalOrder);
    expect(r1.map((r) => r.ticker)).toEqual(["0700.HK", "AAPL", "NVDA"]);
    expect(r3.map((r) => r.ticker)).toEqual(["0700.HK", "AAPL"]);
  });
});

// ── 2. Component Tests inside PortfolioStressSimulator (11 tests) ────────────

describe("PortfolioStressSimulator Per-Holding Breakdown Filter & 3-Lens Sort (component tests)", () => {
  // Under HK Tech Selloff (US -3%, HKEX -10%, FX 7.84):
  // - 0700.HK: spot 350 -> 315 <= 318 (breached), delta -HK$7,000
  // - NVDA: spot 140 -> 135.80 (no_stop), delta approx -HK$2,453
  // - MSFT: spot 440 -> 426.80 > 410 (safe), delta approx -HK$771
  const mixedPortfolioRows: PortfolioStressRowInput[] = [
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

  // All holdings carry stop-loss levels so 0% = all safe, -8% = mixed (1 breached), -15% = all breached
  const allProtectedRows: PortfolioStressRowInput[] = [
    {
      ticker: "0700.HK",
      currency: "HKD",
      currencyPrefix: "HK$",
      shares: 200,
      avgCost: 340,
      spotPrice: 350, // -8% -> 322 > 318 (safe); -10% -> 315 <= 318 (breached)
      stopPrice: 318,
    },
    {
      ticker: "MSFT",
      currency: "USD",
      currencyPrefix: "$",
      shares: 10,
      avgCost: 420,
      spotPrice: 440, // -8% -> 404.80 <= 410 (breached)
      stopPrice: 410,
    },
    {
      ticker: "AAPL",
      currency: "USD",
      currencyPrefix: "$",
      shares: 25,
      avgCost: 200,
      spotPrice: 220, // -8% -> 202.40 > 195 (safe); -15% -> 187 <= 195 (breached)
      stopPrice: 195,
    },
  ];

  it("8. hides stress-breakdown-controls while collapsed and reveals them only when expanded", () => {
    render(
      <PortfolioStressSimulator
        rows={mixedPortfolioRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    expect(
      screen.queryByTestId("stress-breakdown-controls"),
    ).not.toBeInTheDocument();

    const toggle = screen.getByTestId("stress-holding-breakdown-toggle");
    fireEvent.click(toggle);
    expect(screen.getByTestId("stress-breakdown-controls")).toBeInTheDocument();
    expect(
      screen.getByTestId("stress-breakdown-sort-group"),
    ).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(
      screen.queryByTestId("stress-breakdown-controls"),
    ).not.toBeInTheDocument();
  });

  it("9. hides stress-breakdown-controls when fewer than 2 valid breakdown rows exist", () => {
    const singleValidRow: PortfolioStressRowInput[] = [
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
        ticker: "IGNORED",
        currency: "USD",
        currencyPrefix: "$",
        shares: 0,
        avgCost: 100,
        spotPrice: 100,
        stopPrice: null,
      },
    ];

    render(
      <PortfolioStressSimulator
        rows={singleValidRow}
        idleCashUsd={0}
        idleCashHkd={20000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));
    expect(
      screen.getByTestId("stress-holding-breakdown-table"),
    ).toBeInTheDocument();
    expect(getRenderedBreakdownTickers()).toEqual(["0700.HK"]);
    expect(
      screen.queryByTestId("stress-breakdown-controls"),
    ).not.toBeInTheDocument();
  });

  it("10. renders At Risk (N) pill strictly for mixed risk statuses and hides it when all safe or all at-risk", () => {
    const { rerender } = render(
      <PortfolioStressSimulator
        rows={allProtectedRows}
        idleCashUsd={5000}
        idleCashHkd={20000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));

    // All safe at 0% -> At Risk hidden, sort group still visible
    expect(
      screen.getByTestId("stress-breakdown-sort-group"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("stress-breakdown-atrisk-toggle"),
    ).not.toBeInTheDocument();

    // Shock to -15% -> ALL 3 stops breached (all at risk) -> At Risk still hidden
    fireEvent.change(screen.getByTestId("portfolio-shock-slider"), {
      target: { value: "-15" },
    });
    expect(
      screen.queryByTestId("stress-breakdown-atrisk-toggle"),
    ).not.toBeInTheDocument();

    // Shock to -8% -> 1 breached (MSFT) + 2 safe -> mixed -> At Risk (1) shown!
    fireEvent.change(screen.getByTestId("portfolio-shock-slider"), {
      target: { value: "-8" },
    });
    const atRiskBtn = screen.getByTestId("stress-breakdown-atrisk-toggle");
    expect(atRiskBtn).toHaveTextContent("At Risk (1)");
    expect(atRiskBtn).toHaveAttribute("aria-pressed", "false");

    // Re-render with all unprotected (all no_stop -> all at risk) -> At Risk hidden
    const allUnprotected: PortfolioStressRowInput[] = allProtectedRows.map(
      (r) => ({ ...r, stopPrice: null }),
    );
    rerender(
      <PortfolioStressSimulator
        rows={allUnprotected}
        idleCashUsd={5000}
        idleCashHkd={20000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );
    expect(
      screen.queryByTestId("stress-breakdown-atrisk-toggle"),
    ).not.toBeInTheDocument();
  });

  it("11. filters to breached + no-stop rows with Showing X of Y readout, brushed-gold active class, and tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioStressSimulator
        rows={mixedPortfolioRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));
    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));
    soundSpy.mockClear();

    const atRiskToggle = screen.getByTestId("stress-breakdown-atrisk-toggle");
    expect(atRiskToggle).toHaveTextContent("At Risk (2)");
    expect(atRiskToggle).toHaveAttribute("aria-pressed", "false");
    expect(atRiskToggle.className).toContain("border-[var(--al-outline)]");
    expect(atRiskToggle.className).toContain("bg-slate-50");
    expect(atRiskToggle.className).toContain("dark:bg-[#1e293b]");
    expect(
      screen.queryByTestId("stress-breakdown-count"),
    ).not.toBeInTheDocument();
    expect(getRenderedBreakdownTickers()).toEqual([
      "0700.HK",
      "NVDA",
      "MSFT",
    ]);

    // Enable At Risk Only
    fireEvent.click(atRiskToggle);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(atRiskToggle).toHaveAttribute("aria-pressed", "true");
    expect(atRiskToggle.className).toContain("border-[var(--al-gold)]");
    expect(atRiskToggle.className).toContain("bg-[#fef9eb]");
    expect(atRiskToggle.className).toContain("text-[#7c5a00]");
    expect(atRiskToggle.className).toContain("dark:bg-[#241d0c]");
    expect(atRiskToggle.className).toContain("dark:text-[#f5d57a]");
    expect(atRiskToggle.className).not.toContain("al-chip-btn");

    expect(screen.getByTestId("stress-breakdown-count")).toHaveTextContent(
      "Showing 2 of 3",
    );
    expect(getRenderedBreakdownTickers()).toEqual(["0700.HK", "NVDA"]);
    expect(
      screen.queryByTestId("stress-holding-row-MSFT"),
    ).not.toBeInTheDocument();

    // Toggle At Risk Only back OFF
    fireEvent.click(atRiskToggle);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(atRiskToggle).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.queryByTestId("stress-breakdown-count"),
    ).not.toBeInTheDocument();
    expect(getRenderedBreakdownTickers()).toEqual([
      "0700.HK",
      "NVDA",
      "MSFT",
    ]);
  });

  it("12. auto-disengages At Risk filter cleanly when shock resets to 0% or breaches all rows (zero setState-in-effect)", () => {
    render(
      <PortfolioStressSimulator
        rows={allProtectedRows}
        idleCashUsd={5000}
        idleCashHkd={20000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));

    // Shock to -8% -> MSFT breached, 0700.HK & AAPL safe -> engage At Risk (1)
    fireEvent.change(screen.getByTestId("portfolio-shock-slider"), {
      target: { value: "-8" },
    });
    fireEvent.click(screen.getByTestId("stress-breakdown-atrisk-toggle"));
    expect(screen.getByTestId("stress-breakdown-count")).toHaveTextContent(
      "Showing 1 of 3",
    );
    expect(getRenderedBreakdownTickers()).toEqual(["MSFT"]);

    // Reset to 0% -> all 3 rows become Safe -> At Risk auto-disengages cleanly!
    fireEvent.click(screen.getByTestId("portfolio-stress-reset-btn"));
    expect(
      screen.queryByTestId("stress-breakdown-atrisk-toggle"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("stress-breakdown-count"),
    ).not.toBeInTheDocument();
    expect(getRenderedBreakdownTickers()).toEqual([
      "0700.HK",
      "AAPL",
      "MSFT",
    ]);

    // Shock to -15% -> all 3 rows breached -> still disengaged, all 3 visible
    fireEvent.change(screen.getByTestId("portfolio-shock-slider"), {
      target: { value: "-15" },
    });
    expect(
      screen.queryByTestId("stress-breakdown-atrisk-toggle"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("stress-breakdown-count"),
    ).not.toBeInTheDocument();
    expect(getRenderedBreakdownTickers()).toHaveLength(3);
  });

  it("13. switches Worst Hit / Stop Risk / A–Z sort lenses cleanly and suppresses tick sound when clicking already-active pill", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    // 4-holding portfolio where Worst Hit, Stop Risk, and A–Z produce 3 distinct DOM orders under US AI Correction
    // US AI Correction: US -12%, HKEX -4%, FX 7.80
    // - NVDA: delta approx -12,824, no_stop
    // - MSFT: 440 -> 387.20 <= 410 (breached), delta approx -4,033
    // - 0700.HK: 350 -> 336 > 318 (safe), delta -2,800
    // - 1299.HK: 70 -> 67.20 <= 68 (breached), delta -1,400
    const fourRows: PortfolioStressRowInput[] = [
      ...mixedPortfolioRows,
      {
        ticker: "1299.HK",
        currency: "HKD",
        currencyPrefix: "HK$",
        shares: 500,
        avgCost: 66,
        spotPrice: 70,
        stopPrice: 68,
      },
    ];

    render(
      <PortfolioStressSimulator
        rows={fourRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-scenario-us-ai"));
    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));
    soundSpy.mockClear();

    const sortGroup = screen.getByTestId("stress-breakdown-sort-group");
    expect(sortGroup).toHaveAttribute("role", "group");
    expect(sortGroup).toHaveAttribute(
      "aria-label",
      "Sort per-holding stress impact",
    );

    const worstBtn = screen.getByTestId("stress-breakdown-sort-worst_impact");
    const riskBtn = screen.getByTestId("stress-breakdown-sort-stop_risk");
    const alphaBtn = screen.getByTestId("stress-breakdown-sort-alpha");

    expect(worstBtn).toHaveTextContent("Worst Hit");
    expect(riskBtn).toHaveTextContent("Stop Risk");
    expect(alphaBtn).toHaveTextContent("A–Z");

    // Default active: Worst Hit
    expect(worstBtn).toHaveAttribute("aria-pressed", "true");
    expect(riskBtn).toHaveAttribute("aria-pressed", "false");
    expect(alphaBtn).toHaveAttribute("aria-pressed", "false");
    expect(worstBtn.className).toContain("border-[var(--al-gold)]");
    expect(worstBtn.className).toContain("bg-[#fef9eb]");
    expect(worstBtn.className).toContain("dark:bg-[#241d0c]");
    expect(getRenderedBreakdownTickers()).toEqual([
      "NVDA",
      "MSFT",
      "0700.HK",
      "1299.HK",
    ]);

    // Clicking already-active Worst Hit suppresses sound
    fireEvent.click(worstBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to Stop Risk: breached (MSFT, 1299.HK) -> no_stop (NVDA) -> safe (0700.HK)
    fireEvent.click(riskBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(riskBtn).toHaveAttribute("aria-pressed", "true");
    expect(worstBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedBreakdownTickers()).toEqual([
      "MSFT",
      "1299.HK",
      "NVDA",
      "0700.HK",
    ]);

    // Clicking already-active Stop Risk suppresses sound
    fireEvent.click(riskBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switch to A–Z
    fireEvent.click(alphaBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(alphaBtn).toHaveAttribute("aria-pressed", "true");
    expect(riskBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedBreakdownTickers()).toEqual([
      "0700.HK",
      "1299.HK",
      "MSFT",
      "NVDA",
    ]);

    // Switch back to Worst Hit
    fireEvent.click(worstBtn);
    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(worstBtn).toHaveAttribute("aria-pressed", "true");
    expect(getRenderedBreakdownTickers()).toEqual([
      "NVDA",
      "MSFT",
      "0700.HK",
      "1299.HK",
    ]);
  });

  it("14. composes At Risk filter simultaneously with A–Z and Stop Risk sort modes", () => {
    const fourRows: PortfolioStressRowInput[] = [
      ...mixedPortfolioRows,
      {
        ticker: "1299.HK",
        currency: "HKD",
        currencyPrefix: "HK$",
        shares: 500,
        avgCost: 66,
        spotPrice: 70,
        stopPrice: 68,
      },
    ];

    render(
      <PortfolioStressSimulator
        rows={fourRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    // Under US AI Correction: MSFT & 1299.HK breached, NVDA no_stop, 0700.HK safe -> 3 at risk of 4
    fireEvent.click(screen.getByTestId("stress-scenario-us-ai"));
    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));

    fireEvent.click(screen.getByTestId("stress-breakdown-atrisk-toggle"));
    expect(screen.getByTestId("stress-breakdown-count")).toHaveTextContent(
      "Showing 3 of 4",
    );
    expect(getRenderedBreakdownTickers()).toEqual(["NVDA", "MSFT", "1299.HK"]);

    // Compose with A–Z
    fireEvent.click(screen.getByTestId("stress-breakdown-sort-alpha"));
    expect(screen.getByTestId("stress-breakdown-count")).toHaveTextContent(
      "Showing 3 of 4",
    );
    expect(getRenderedBreakdownTickers()).toEqual(["1299.HK", "MSFT", "NVDA"]);
    expect(
      screen.queryByTestId("stress-holding-row-0700.HK"),
    ).not.toBeInTheDocument();

    // Compose with Stop Risk
    fireEvent.click(screen.getByTestId("stress-breakdown-sort-stop_risk"));
    expect(screen.getByTestId("stress-breakdown-count")).toHaveTextContent(
      "Showing 3 of 4",
    );
    expect(getRenderedBreakdownTickers()).toEqual(["MSFT", "1299.HK", "NVDA"]);
  });

  it("15. preserves worstHitRow (Save Note CTA) and total holding count when filtering or sorting breakdown", () => {
    render(
      <PortfolioStressSimulator
        rows={mixedPortfolioRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    // Under US AI Correction, NVDA is worst-hit (breakdownRows[0])
    fireEvent.click(screen.getByTestId("stress-scenario-us-ai"));
    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));

    expect(screen.getByTestId("stress-save-note-btn")).toHaveTextContent(
      "Save NVDA Note",
    );
    expect(
      screen.getByTestId("stress-holding-breakdown-toggle"),
    ).toHaveTextContent("Per-Holding Impact (3)");

    // Switch sort to A–Z and filter to At Risk -> Save Note CTA still targets true worstHitRow (NVDA)
    fireEvent.click(screen.getByTestId("stress-breakdown-sort-alpha"));
    fireEvent.click(screen.getByTestId("stress-breakdown-atrisk-toggle"));

    expect(getRenderedBreakdownTickers()).toEqual(["MSFT", "NVDA"]);
    expect(screen.getByTestId("stress-save-note-btn")).toHaveTextContent(
      "Save NVDA Note",
    );
    expect(
      screen.getByTestId("stress-holding-breakdown-toggle"),
    ).toHaveTextContent("Per-Holding Impact (3)");
  });

  it("16. maintains Hide $ privacy mask with zero raw dollar delta leaks while filtering and sorting", () => {
    render(
      <PortfolioStressSimulator
        rows={mixedPortfolioRows}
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
    fireEvent.click(screen.getByTestId("stress-breakdown-atrisk-toggle"));

    for (const sortMode of ["worst_impact", "stop_risk", "alpha"] as const) {
      fireEvent.click(screen.getByTestId(`stress-breakdown-sort-${sortMode}`));
      const table = screen.getByTestId("stress-holding-breakdown-table");
      const controls = screen.getByTestId("stress-breakdown-controls");

      const delta0700 = screen.getByTestId("stress-holding-delta-0700.HK");
      const deltaNvda = screen.getByTestId("stress-holding-delta-NVDA");
      expect(delta0700).toHaveAttribute("data-masked", "true");
      expect(delta0700).toHaveTextContent("•••• (-10.0%)");
      expect(deltaNvda).toHaveAttribute("data-masked", "true");
      expect(deltaNvda).toHaveTextContent("•••• (-3.0%)");

      expect(table.textContent).not.toContain("7,000");
      expect(table.textContent).not.toContain("2,453");
      expect(controls.textContent).not.toContain("HK$");
      expect(controls.textContent).not.toContain("$");
    }

    // Disabling Hide $ reveals exact dollar deltas while keeping At Risk + A–Z active
    fireEvent.click(maskToggle);
    expect(getRenderedBreakdownTickers()).toEqual(["0700.HK", "NVDA"]);
    expect(screen.getByTestId("stress-holding-delta-0700.HK")).toHaveTextContent(
      "-HK$7,000 (-10.0%)",
    );
    expect(screen.getByTestId("stress-holding-delta-NVDA")).toHaveTextContent(
      "-HK$2,453 (-3.0%)",
    );
  });

  it("17. applies print:hidden / al-print-hide suppression and mobile-safe wrapping classes to breakdown controls", () => {
    render(
      <PortfolioStressSimulator
        rows={mixedPortfolioRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));
    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));

    const controls = screen.getByTestId("stress-breakdown-controls");
    expect(controls.className).toContain("al-print-hide");
    expect(controls.className).toContain("print:hidden");
    expect(controls.className).toContain("min-w-0");
    expect(controls.className).toContain("max-w-full");
    expect(controls.className).toContain("flex-wrap");

    const sortGroup = screen.getByTestId("stress-breakdown-sort-group");
    expect(sortGroup.className).toContain("min-w-0");
    expect(sortGroup.className).toContain("max-w-full");
    expect(sortGroup.className).toContain("flex-wrap");

    for (const testId of [
      "stress-breakdown-atrisk-toggle",
      "stress-breakdown-sort-worst_impact",
      "stress-breakdown-sort-stop_risk",
      "stress-breakdown-sort-alpha",
    ]) {
      const btn = screen.getByTestId(testId);
      expect(btn.className).toContain("max-w-full");
    }
  });

  it("18. enforces zero .al-glass, zero backdrop-blur, and zero .al-chip-btn on brushed-gold breakdown controls", () => {
    const { container } = render(
      <PortfolioStressSimulator
        rows={mixedPortfolioRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));
    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));
    fireEvent.click(screen.getByTestId("stress-breakdown-atrisk-toggle"));
    fireEvent.click(screen.getByTestId("stress-breakdown-sort-stop_risk"));

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toMatch(/\bal-glass\b|backdrop-blur/);

    for (const testId of [
      "stress-breakdown-atrisk-toggle",
      "stress-breakdown-sort-worst_impact",
      "stress-breakdown-sort-stop_risk",
      "stress-breakdown-sort-alpha",
    ]) {
      const btn = screen.getByTestId(testId);
      expect(btn.className).not.toContain("al-chip-btn");
    }
  });
});
