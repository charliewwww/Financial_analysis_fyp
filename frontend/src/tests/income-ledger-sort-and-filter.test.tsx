/**
 * Unit & component tests for Cycle 161 Track 161C (128th Vitest suite):
 * PortfolioIncomeCard Dividend Ledger 0% Tax-Free Filter & Net Cash / Net Yield % Sort.
 *
 * Covers:
 * - Pure `filterAndSortDividendLedgerRows` (7 unit tests):
 *   `net_cash` ordering, `net_yield` effective after-tax yield ordering,
 *   tax-off gross yield ordering, strict `hk_local_0` tax-free filtering,
 *   deterministic tie-breaking, empty/singleton/no-match arrays, and non-mutation.
 * - `PortfolioIncomeCard` interactive dividend ledger controls (11 component tests):
 *   expanded-only & >= 2 rows mounting, conditional `0% Tax-Free (N)` pill on mixed
 *   vs homogeneous books, brushed-gold Light/Dark active styling + `"tick"` audio,
 *   clean auto-disengage when holdings change (zero `setState`-in-effect),
 *   `Sort: Net Cash` <-> `Sort: Net Yield %` toggling & row reordering, composition
 *   with `0% Tax-Free`, HK Resident Tax toggle, and `Hide $` privacy mask (zero leaks),
 *   `print:hidden` / mobile-safe classes, and zero `.al-glass` / zero `backdrop-blur`.
 */

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  computePerHoldingDividendBreakdown,
  filterAndSortDividendLedgerRows,
  PortfolioIncomeCard,
  type DividendLedgerSortMode,
  type HoldingDividendBreakdownRow,
} from "@/components/PortfolioIncomeCard";
import * as deskAudio from "@/lib/desk-audio";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";

function makeRow(
  overrides: Partial<HoldingDividendBreakdownRow> & {
    ticker: string;
    jurisdiction: HoldingDividendBreakdownRow["jurisdiction"];
  },
): HoldingDividendBreakdownRow {
  const { ticker, jurisdiction, ...rest } = overrides;
  const defaultWht =
    jurisdiction === "hk_local_0"
      ? 0
      : jurisdiction === "hk_hshare_10"
        ? 10
        : 30;
  const defaultLabel =
    jurisdiction === "hk_local_0"
      ? "HK Local (0%)"
      : jurisdiction === "hk_hshare_10"
        ? "H-Share (10%)"
        : "US W-8BEN (30%)";
  const valueDisplay = rest.valueDisplay ?? 100_000;
  const estYieldPct = rest.estYieldPct ?? 3.0;
  const withholdingRatePct = rest.withholdingRatePct ?? defaultWht;
  const grossAnnualDisplay =
    rest.grossAnnualDisplay ??
    Math.round(valueDisplay * (estYieldPct / 100) * 100) / 100;
  const taxWithheldDisplay =
    rest.taxWithheldDisplay ??
    Math.round(grossAnnualDisplay * (withholdingRatePct / 100) * 100) / 100;
  const netAnnualDisplay =
    rest.netAnnualDisplay ??
    Math.round((grossAnnualDisplay - taxWithheldDisplay) * 100) / 100;

  return {
    ticker,
    valueDisplay,
    estYieldPct,
    jurisdiction,
    jurisdictionLabel: rest.jurisdictionLabel ?? defaultLabel,
    withholdingRatePct,
    grossAnnualDisplay,
    taxWithheldDisplay,
    netAnnualDisplay,
  };
}

function getRenderedLedgerTickers(container?: HTMLElement): string[] {
  const root = container ?? screen.getByTestId("income-holding-breakdown-list");
  return Array.from(
    root.querySelectorAll("li[data-testid^='income-holding-row-']"),
  ).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace("income-holding-row-", ""),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  resetPersonalRiskProfile();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  resetPersonalRiskProfile();
});

// ── 1. Pure Unit Tests: filterAndSortDividendLedgerRows (7 tests) ────────────

describe("filterAndSortDividendLedgerRows (pure unit tests)", () => {
  it("1. sorts descending by netAnnualDisplay under default net_cash mode", () => {
    const rows: HoldingDividendBreakdownRow[] = [
      makeRow({
        ticker: "1299.HK",
        jurisdiction: "hk_local_0",
        valueDisplay: 100_000,
        estYieldPct: 2.7,
        netAnnualDisplay: 2_700,
      }),
      makeRow({
        ticker: "SCHD",
        jurisdiction: "us_30",
        valueDisplay: 300_000,
        estYieldPct: 3.5,
        netAnnualDisplay: 7_350,
      }),
      makeRow({
        ticker: "0005.HK",
        jurisdiction: "hk_local_0",
        valueDisplay: 100_000,
        estYieldPct: 5.8,
        netAnnualDisplay: 5_800,
      }),
      makeRow({
        ticker: "0941.HK",
        jurisdiction: "hk_hshare_10",
        valueDisplay: 200_000,
        estYieldPct: 6.4,
        netAnnualDisplay: 11_520,
      }),
    ];

    const sorted = filterAndSortDividendLedgerRows(rows, {
      taxFreeOnly: false,
      sortBy: "net_cash",
    });

    expect(sorted.map((r) => r.ticker)).toEqual([
      "0941.HK", // 11,520
      "SCHD", // 7,350
      "0005.HK", // 5,800
      "1299.HK", // 2,700
    ]);
  });

  it("2. sorts by effective after-tax net yield under net_yield mode so 0% HK 0005.HK beats higher-gross 30% US and 10% H-share rows", () => {
    const rows: HoldingDividendBreakdownRow[] = [
      // Higher gross US 7.0% @ 30% WHT -> 4.90% effective net yield (huge cash $14,700)
      makeRow({
        ticker: "USHI",
        jurisdiction: "us_30",
        valueDisplay: 300_000,
        estYieldPct: 7.0,
        withholdingRatePct: 30,
        netAnnualDisplay: 14_700,
      }),
      // H-share 6.4% @ 10% WHT -> 5.76% effective net yield ($11,520)
      makeRow({
        ticker: "0941.HK",
        jurisdiction: "hk_hshare_10",
        valueDisplay: 200_000,
        estYieldPct: 6.4,
        withholdingRatePct: 10,
        netAnnualDisplay: 11_520,
      }),
      // HK local 5.8% @ 0% WHT -> 5.80% effective net yield (smaller cash $5,800 -> #1!)
      makeRow({
        ticker: "0005.HK",
        jurisdiction: "hk_local_0",
        valueDisplay: 100_000,
        estYieldPct: 5.8,
        withholdingRatePct: 0,
        netAnnualDisplay: 5_800,
      }),
      // US 3.5% @ 30% WHT -> 2.45% effective net yield
      makeRow({
        ticker: "SCHD",
        jurisdiction: "us_30",
        valueDisplay: 250_000,
        estYieldPct: 3.5,
        withholdingRatePct: 30,
        netAnnualDisplay: 6_125,
      }),
      // HK local 2.7% @ 0% WHT -> 2.70% effective net yield (beats 3.5% gross US SCHD!)
      makeRow({
        ticker: "1299.HK",
        jurisdiction: "hk_local_0",
        valueDisplay: 100_000,
        estYieldPct: 2.7,
        withholdingRatePct: 0,
        netAnnualDisplay: 2_700,
      }),
    ];

    const sorted = filterAndSortDividendLedgerRows(rows, {
      taxFreeOnly: false,
      sortBy: "net_yield",
    });

    expect(sorted.map((r) => r.ticker)).toEqual([
      "0005.HK", // 5.80% net
      "0941.HK", // 5.76% net
      "USHI", // 4.90% net (despite 7.0% gross & $14.7k cash!)
      "1299.HK", // 2.70% net (beats SCHD 3.5% gross!)
      "SCHD", // 2.45% net
    ]);
  });

  it("3. uses gross yield under net_yield mode when withholdingRatePct is 0 (tax-off rows from computePerHoldingDividendBreakdown)", () => {
    const breakdownTaxOff = computePerHoldingDividendBreakdown(
      [
        { ticker: "0005.HK", valueDisplay: 100_000, currency: "HKD" },
        { ticker: "0941.HK", valueDisplay: 100_000, currency: "HKD" },
        { ticker: "SCHD", valueDisplay: 100_000, currency: "USD" },
        { ticker: "1299.HK", valueDisplay: 100_000, currency: "HKD" },
      ],
      false,
    );

    const sorted = filterAndSortDividendLedgerRows(breakdownTaxOff, {
      taxFreeOnly: false,
      sortBy: "net_yield",
    });

    expect(sorted.map((r) => r.ticker)).toEqual([
      "0941.HK", // 6.4%
      "0005.HK", // 5.8%
      "SCHD", // 3.5%
      "1299.HK", // 2.7%
    ]);
  });

  it("4. filters strictly to hk_local_0 rows when taxFreeOnly is true, excluding both us_30 and hk_hshare_10", () => {
    const rows: HoldingDividendBreakdownRow[] = [
      makeRow({
        ticker: "0941.HK",
        jurisdiction: "hk_hshare_10",
        valueDisplay: 200_000,
        estYieldPct: 6.4,
      }),
      makeRow({
        ticker: "1299.HK",
        jurisdiction: "hk_local_0",
        valueDisplay: 300_000,
        estYieldPct: 2.7,
      }),
      makeRow({
        ticker: "SCHD",
        jurisdiction: "us_30",
        valueDisplay: 250_000,
        estYieldPct: 3.5,
      }),
      makeRow({
        ticker: "0005.HK",
        jurisdiction: "hk_local_0",
        valueDisplay: 100_000,
        estYieldPct: 5.8,
      }),
    ];

    const byCash = filterAndSortDividendLedgerRows(rows, {
      taxFreeOnly: true,
      sortBy: "net_cash",
    });
    expect(byCash.map((r) => r.ticker)).toEqual(["1299.HK", "0005.HK"]);
    expect(byCash.every((r) => r.jurisdiction === "hk_local_0")).toBe(true);

    const byYield = filterAndSortDividendLedgerRows(rows, {
      taxFreeOnly: true,
      sortBy: "net_yield",
    });
    expect(byYield.map((r) => r.ticker)).toEqual(["0005.HK", "1299.HK"]);
  });

  it("5. applies deterministic secondary and alphabetical A-Z tie-breaking in both net_cash and net_yield modes", () => {
    // Equal netAnnualDisplay (3,000): higher net yield breaks tie; equal both -> ticker A-Z
    const netCashTies: HoldingDividendBreakdownRow[] = [
      makeRow({
        ticker: "ZZZ.HK",
        jurisdiction: "hk_local_0",
        valueDisplay: 100_000,
        estYieldPct: 3.0,
        netAnnualDisplay: 3_000,
      }),
      makeRow({
        ticker: "AAA.HK",
        jurisdiction: "hk_local_0",
        valueDisplay: 100_000,
        estYieldPct: 3.0,
        netAnnualDisplay: 3_000,
      }),
      makeRow({
        ticker: "HIY.HK",
        jurisdiction: "hk_local_0",
        valueDisplay: 50_000,
        estYieldPct: 6.0,
        netAnnualDisplay: 3_000,
      }),
    ];

    expect(
      filterAndSortDividendLedgerRows(netCashTies, {
        taxFreeOnly: false,
        sortBy: "net_cash",
      }).map((r) => r.ticker),
    ).toEqual(["HIY.HK", "AAA.HK", "ZZZ.HK"]);

    // Equal effective net yield (4.0%): higher netAnnualDisplay breaks tie; equal both -> ticker A-Z
    const netYieldTies: HoldingDividendBreakdownRow[] = [
      makeRow({
        ticker: "BBB.HK",
        jurisdiction: "hk_local_0",
        valueDisplay: 100_000,
        estYieldPct: 4.0,
        netAnnualDisplay: 4_000,
      }),
      makeRow({
        ticker: "AAA.HK",
        jurisdiction: "hk_local_0",
        valueDisplay: 100_000,
        estYieldPct: 4.0,
        netAnnualDisplay: 4_000,
      }),
      makeRow({
        ticker: "BIG.HK",
        jurisdiction: "hk_local_0",
        valueDisplay: 250_000,
        estYieldPct: 4.0,
        netAnnualDisplay: 10_000,
      }),
    ];

    expect(
      filterAndSortDividendLedgerRows(netYieldTies, {
        taxFreeOnly: false,
        sortBy: "net_yield",
      }).map((r) => r.ticker),
    ).toEqual(["BIG.HK", "AAA.HK", "BBB.HK"]);
  });

  it("6. handles empty arrays, singleton arrays, and taxFreeOnly with zero hk_local_0 matches cleanly", () => {
    expect(
      filterAndSortDividendLedgerRows([], {
        taxFreeOnly: false,
        sortBy: "net_cash",
      }),
    ).toEqual([]);
    expect(
      filterAndSortDividendLedgerRows([], {
        taxFreeOnly: true,
        sortBy: "net_yield",
      }),
    ).toEqual([]);

    const single = [
      makeRow({
        ticker: "0005.HK",
        jurisdiction: "hk_local_0",
        estYieldPct: 5.8,
      }),
    ];
    const singleOut = filterAndSortDividendLedgerRows(single, {
      taxFreeOnly: true,
      sortBy: "net_yield",
    });
    expect(singleOut).toEqual(single);
    expect(singleOut).not.toBe(single);

    const usOnly = [
      makeRow({ ticker: "JPM", jurisdiction: "us_30", estYieldPct: 2.2 }),
      makeRow({
        ticker: "0941.HK",
        jurisdiction: "hk_hshare_10",
        estYieldPct: 6.4,
      }),
    ];
    expect(
      filterAndSortDividendLedgerRows(usOnly, {
        taxFreeOnly: true,
        sortBy: "net_cash",
      }),
    ).toEqual([]);
  });

  it("7. never mutates the input array across any filter or sort combination", () => {
    const input = Object.freeze([
      makeRow({
        ticker: "JPM",
        jurisdiction: "us_30",
        valueDisplay: 100_000,
        estYieldPct: 2.2,
      }),
      makeRow({
        ticker: "0005.HK",
        jurisdiction: "hk_local_0",
        valueDisplay: 100_000,
        estYieldPct: 5.8,
      }),
      makeRow({
        ticker: "0941.HK",
        jurisdiction: "hk_hshare_10",
        valueDisplay: 100_000,
        estYieldPct: 6.4,
      }),
    ]);

    const modes: readonly DividendLedgerSortMode[] = ["net_cash", "net_yield"];
    for (const sortBy of modes) {
      for (const taxFreeOnly of [false, true]) {
        const result = filterAndSortDividendLedgerRows(input, {
          taxFreeOnly,
          sortBy,
        });
        expect(result).not.toBe(input);
        expect(input.map((r) => r.ticker)).toEqual([
          "JPM",
          "0005.HK",
          "0941.HK",
        ]);
      }
    }
  });
});

// ── 2. Component Tests: Interactive Dividend Ledger Controls (11 tests) ──────

describe("PortfolioIncomeCard Dividend Ledger Filter & Sort Controls (component tests)", () => {
  const mixedBook = [
    { ticker: "SCHD", valueDisplay: 300_000, currency: "USD" as const }, // 3.5% gross, 30% WHT -> 2.45% net, +7,350 net
    { ticker: "0005.HK", valueDisplay: 100_000, currency: "HKD" as const }, // 5.8% gross, 0% HK -> 5.80% net, +5,800 net
    { ticker: "1299.HK", valueDisplay: 150_000, currency: "HKD" as const }, // 2.7% gross, 0% HK -> 2.70% net, +4,050 net
    { ticker: "0941.HK", valueDisplay: 100_000, currency: "HKD" as const }, // 6.4% gross, 10% H-share -> 5.76% net, +5,760 net
  ];

  it("8. renders income-ledger-controls inside expanded ledger when >= 2 rows exist, and omits it when collapsed or on a single holding", () => {
    const { rerender } = render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={828_000}
        holdings={mixedBook}
      />,
    );

    // Collapsed by default -> controls not mounted
    expect(
      screen.queryByTestId("income-ledger-controls"),
    ).not.toBeInTheDocument();

    // Expand -> controls mounted inside income-holding-breakdown-list
    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));
    const list = screen.getByTestId("income-holding-breakdown-list");
    const controls = screen.getByTestId("income-ledger-controls");
    expect(list).toContainElement(controls);
    expect(
      screen.getByTestId("income-ledger-taxfree-toggle"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("income-ledger-sort-toggle")).toBeInTheDocument();

    // Single holding -> hides controls cleanly even while expanded
    rerender(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={278_000}
        holdings={[{ ticker: "0005.HK", valueDisplay: 100_000, currency: "HKD" }]}
      />,
    );
    expect(
      screen.getByTestId("income-holding-breakdown-list"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("income-ledger-controls"),
    ).not.toBeInTheDocument();
  });

  it("9. displays 0% Tax-Free (N) pill with exact hk_local_0 count on mixed HK+US and HK+H-Share books", () => {
    const { rerender } = render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={828_000}
        holdings={mixedBook}
      />,
    );

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));
    const taxFreePill = screen.getByTestId("income-ledger-taxfree-toggle");
    expect(taxFreePill).toHaveTextContent("0% Tax-Free (2)");
    expect(taxFreePill).toHaveAttribute("aria-pressed", "false");
    expect(taxFreePill).toHaveAttribute("data-active", "false");

    // HK Local (1) + H-Share (1) -> also mixed tax jurisdictions!
    rerender(
      <PortfolioIncomeCard
        idleCashUsd={0}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={300_000}
        holdings={[
          { ticker: "0005.HK", valueDisplay: 100_000, currency: "HKD" },
          { ticker: "0941.HK", valueDisplay: 100_000, currency: "HKD" },
        ]}
      />,
    );
    expect(screen.getByTestId("income-ledger-taxfree-toggle")).toHaveTextContent(
      "0% Tax-Free (1)",
    );
  });

  it("10. hides 0% Tax-Free pill on homogeneous all-HK-local, all-US, and all-H-Share books while preserving sort toggle", () => {
    // Homogeneous all-HK-local book
    const { rerender } = render(
      <PortfolioIncomeCard
        idleCashUsd={0}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={350_000}
        holdings={[
          { ticker: "0005.HK", valueDisplay: 100_000, currency: "HKD" },
          { ticker: "1299.HK", valueDisplay: 150_000, currency: "HKD" },
        ]}
      />,
    );

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));
    expect(screen.getByTestId("income-ledger-controls")).toBeInTheDocument();
    expect(
      screen.queryByTestId("income-ledger-taxfree-toggle"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("income-ledger-sort-toggle")).toBeInTheDocument();

    // Homogeneous all-US book
    rerender(
      <PortfolioIncomeCard
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={120_000}
        holdings={[
          { ticker: "JPM", valueDisplay: 50_000, currency: "USD" },
          { ticker: "SCHD", valueDisplay: 50_000, currency: "USD" },
        ]}
      />,
    );
    expect(
      screen.queryByTestId("income-ledger-taxfree-toggle"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("income-ledger-sort-toggle")).toBeInTheDocument();

    // Homogeneous all-H-Share book
    rerender(
      <PortfolioIncomeCard
        idleCashUsd={0}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={300_000}
        holdings={[
          { ticker: "0941.HK", valueDisplay: 100_000, currency: "HKD" },
          { ticker: "1398.HK", valueDisplay: 100_000, currency: "HKD" },
        ]}
      />,
    );
    expect(
      screen.queryByTestId("income-ledger-taxfree-toggle"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("income-ledger-sort-toggle")).toBeInTheDocument();
  });

  it("11. filters strictly to hk_local_0 rows on 0% Tax-Free click with brushed-gold Light/Dark active styling & tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={828_000}
        holdings={mixedBook}
      />,
    );

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));
    soundSpy.mockClear();

    expect(getRenderedLedgerTickers()).toEqual([
      "SCHD",
      "0005.HK",
      "0941.HK",
      "1299.HK",
    ]);

    const taxFreePill = screen.getByTestId("income-ledger-taxfree-toggle");
    fireEvent.click(taxFreePill);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(taxFreePill).toHaveAttribute("aria-pressed", "true");
    expect(taxFreePill).toHaveAttribute("data-active", "true");
    expect(taxFreePill.className).toContain("border-[var(--al-gold)]");
    expect(taxFreePill.className).toContain("bg-[#fef9eb]");
    expect(taxFreePill.className).toContain("text-[#7c5a00]");
    expect(taxFreePill.className).toContain("dark:bg-[#241d0c]");
    expect(taxFreePill.className).toContain("dark:text-[#f5d57a]");

    // Strictly hk_local_0 rows remain (SCHD us_30 & 0941.HK hk_hshare_10 excluded)
    expect(getRenderedLedgerTickers()).toEqual(["0005.HK", "1299.HK"]);
    expect(screen.getByTestId("income-ledger-filter-count")).toHaveTextContent(
      "Showing 2 of 4",
    );

    // Toggle off -> restores full book with tick audio
    soundSpy.mockClear();
    fireEvent.click(taxFreePill);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(taxFreePill).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedLedgerTickers()).toEqual([
      "SCHD",
      "0005.HK",
      "0941.HK",
      "1299.HK",
    ]);
    expect(
      screen.queryByTestId("income-ledger-filter-count"),
    ).not.toBeInTheDocument();
  });

  it("12. auto-disengages 0% Tax-Free filter cleanly when holdings change from mixed to homogeneous (zero setState-in-effect)", () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    const { rerender } = render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={828_000}
        holdings={mixedBook}
      />,
    );

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));
    fireEvent.click(screen.getByTestId("income-ledger-taxfree-toggle"));
    expect(getRenderedLedgerTickers()).toEqual(["0005.HK", "1299.HK"]);

    // Holdings change to all-US -> filter auto-disengages so both US rows appear instead of an empty list!
    rerender(
      <PortfolioIncomeCard
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={120_000}
        holdings={[
          { ticker: "JPM", valueDisplay: 50_000, currency: "USD" },
          { ticker: "SCHD", valueDisplay: 50_000, currency: "USD" },
        ]}
      />,
    );

    expect(
      screen.queryByTestId("income-ledger-taxfree-toggle"),
    ).not.toBeInTheDocument();
    expect(getRenderedLedgerTickers()).toEqual(["SCHD", "JPM"]);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("13. toggles Sort: Net Cash <-> Sort: Net Yield % with brushed-gold active state, tick audio, and after-tax yield reordering", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={828_000}
        holdings={mixedBook}
      />,
    );

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));
    soundSpy.mockClear();

    const sortPill = screen.getByTestId("income-ledger-sort-toggle");
    expect(sortPill).toHaveTextContent("Sort: Net Cash");
    expect(sortPill).toHaveAttribute("aria-pressed", "false");
    expect(sortPill).toHaveAttribute("data-active", "false");
    expect(getRenderedLedgerTickers()).toEqual([
      "SCHD", // 7,350 net cash
      "0005.HK", // 5,800 net cash
      "0941.HK", // 5,760 net cash
      "1299.HK", // 4,050 net cash
    ]);

    // Switch to Net Yield %
    fireEvent.click(sortPill);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(sortPill).toHaveTextContent("Sort: Net Yield %");
    expect(sortPill).toHaveAttribute("aria-pressed", "true");
    expect(sortPill).toHaveAttribute("data-active", "true");
    expect(sortPill.className).toContain("border-[var(--al-gold)]");
    expect(sortPill.className).toContain("bg-[#fef9eb]");
    expect(sortPill.className).toContain("text-[#7c5a00]");
    expect(sortPill.className).toContain("dark:bg-[#241d0c]");
    expect(sortPill.className).toContain("dark:text-[#f5d57a]");

    // 0005.HK (5.80%) > 0941.HK (5.76% net) > 1299.HK (2.70% net) > SCHD (2.45% net despite 3.5% gross!)
    expect(getRenderedLedgerTickers()).toEqual([
      "0005.HK",
      "0941.HK",
      "1299.HK",
      "SCHD",
    ]);
    expect(screen.getByTestId("income-holding-net-yield-SCHD")).toHaveTextContent(
      "net 2.45%",
    );
    expect(
      screen.getByTestId("income-holding-net-yield-0941.HK"),
    ).toHaveTextContent("net 5.76%");
    expect(
      screen.queryByTestId("income-holding-net-yield-0005.HK"),
    ).not.toBeInTheDocument();

    // Toggle back to Net Cash
    soundSpy.mockClear();
    fireEvent.click(sortPill);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(sortPill).toHaveTextContent("Sort: Net Cash");
    expect(sortPill).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedLedgerTickers()).toEqual([
      "SCHD",
      "0005.HK",
      "0941.HK",
      "1299.HK",
    ]);
  });

  it("14. composes 0% Tax-Free filter and Sort: Net Yield % simultaneously", () => {
    render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={1_178_000}
        holdings={[
          { ticker: "1299.HK", valueDisplay: 300_000, currency: "HKD" }, // 2.7% -> 8,100 net
          { ticker: "0005.HK", valueDisplay: 100_000, currency: "HKD" }, // 5.8% -> 5,800 net
          { ticker: "SCHD", valueDisplay: 400_000, currency: "USD" }, // 3.5% -> 9,800 net
          { ticker: "0941.HK", valueDisplay: 200_000, currency: "HKD" }, // 6.4% -> 11,520 net
        ]}
      />,
    );

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));

    // Filter to 0% Tax-Free (Net Cash order -> 1299.HK $8,100 before 0005.HK $5,800)
    fireEvent.click(screen.getByTestId("income-ledger-taxfree-toggle"));
    expect(getRenderedLedgerTickers()).toEqual(["1299.HK", "0005.HK"]);

    // Switch to Net Yield % -> 0005.HK (5.8%) flips ahead of 1299.HK (2.7%)
    fireEvent.click(screen.getByTestId("income-ledger-sort-toggle"));
    expect(getRenderedLedgerTickers()).toEqual(["0005.HK", "1299.HK"]);
  });

  it("15. composes cleanly with HK Resident Tax toggle under Sort: Net Yield %", () => {
    render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={828_000}
        holdings={mixedBook}
      />,
    );

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));
    fireEvent.click(screen.getByTestId("income-ledger-sort-toggle"));

    // Tax ON: 0005.HK (5.80%) > 0941.HK (5.76% net) > 1299.HK (2.70%) > SCHD (2.45% net)
    expect(getRenderedLedgerTickers()).toEqual([
      "0005.HK",
      "0941.HK",
      "1299.HK",
      "SCHD",
    ]);

    // Flip HK Resident Tax OFF -> gross yields take over: 0941.HK (6.4%) > 0005.HK (5.8%) > SCHD (3.5%) > 1299.HK (2.7%)
    fireEvent.click(screen.getByTestId("income-tax-mode-toggle"));
    expect(getRenderedLedgerTickers()).toEqual([
      "0941.HK",
      "0005.HK",
      "SCHD",
      "1299.HK",
    ]);
    expect(
      screen.queryByTestId("income-holding-net-yield-SCHD"),
    ).not.toBeInTheDocument();

    // Flip HK Resident Tax back ON -> after-tax yield order immediately restored
    fireEvent.click(screen.getByTestId("income-tax-mode-toggle"));
    expect(getRenderedLedgerTickers()).toEqual([
      "0005.HK",
      "0941.HK",
      "1299.HK",
      "SCHD",
    ]);
  });

  it("16. maintains 100% Hide $ privacy mask compatibility across 0% Tax-Free and Sort: Net Yield % toggles with zero dollar leaks", () => {
    render(
      <PortfolioIncomeCard
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={863_600}
        holdings={mixedBook}
      />,
    );

    // Enable Hide $ privacy mask first, then expand ledger and exercise both lens controls
    fireEvent.click(screen.getByTestId("income-privacy-toggle-btn"));
    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));

    const assertZeroDollarLeaks = () => {
      const cardText =
        screen.getByTestId("portfolio-income-card").textContent ?? "";
      expect(cardText).not.toMatch(/(?:HK|US)\$\s?[\d,]+/);
      for (const secretFigure of [
        "12,000",
        "120,000",
        "213,600",
        "300,000",
        "150,000",
        "100,000",
        "7,350",
        "5,800",
        "5,760",
        "4,050",
        "3,150",
        "640",
      ]) {
        expect(cardText).not.toContain(secretFigure);
      }
    };

    assertZeroDollarLeaks();

    // Toggle Net Yield % while masked -> reorders cleanly, exposes net % yield, leaks zero $
    fireEvent.click(screen.getByTestId("income-ledger-sort-toggle"));
    expect(getRenderedLedgerTickers()).toEqual([
      "0005.HK",
      "0941.HK",
      "1299.HK",
      "SCHD",
    ]);
    expect(screen.getByTestId("income-holding-value-0005.HK")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("income-holding-net-SCHD")).toHaveTextContent(
      "•••• / yr",
    );
    expect(screen.getByTestId("income-holding-net-yield-SCHD")).toHaveTextContent(
      "net 2.45%",
    );
    assertZeroDollarLeaks();

    // Toggle 0% Tax-Free while masked -> filters cleanly, leaks zero $
    fireEvent.click(screen.getByTestId("income-ledger-taxfree-toggle"));
    expect(getRenderedLedgerTickers()).toEqual(["0005.HK", "1299.HK"]);
    expect(screen.getByTestId("income-holding-net-1299.HK")).toHaveTextContent(
      "•••• / yr",
    );
    assertZeroDollarLeaks();
  });

  it("17. carries print:hidden, al-print-hide, and mobile-safe wrap classes on income-ledger-controls and pills", () => {
    render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={828_000}
        holdings={mixedBook}
      />,
    );

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));

    const controls = screen.getByTestId("income-ledger-controls");
    const taxFreePill = screen.getByTestId("income-ledger-taxfree-toggle");
    const sortPill = screen.getByTestId("income-ledger-sort-toggle");

    expect(controls.className).toContain("print:hidden");
    expect(controls.className).toContain("al-print-hide");
    expect(controls.className).toContain("flex");
    expect(controls.className).toContain("min-w-0");
    expect(controls.className).toContain("max-w-full");
    expect(controls.className).toContain("flex-wrap");
    expect(controls.className).toContain("items-center");
    expect(controls.className).toContain("gap-1.5");

    expect(taxFreePill.className).toContain("min-w-0");
    expect(taxFreePill.className).toContain("max-w-full");
    expect(sortPill.className).toContain("min-w-0");
    expect(sortPill.className).toContain("max-w-full");
  });

  it("18. enforces solid opaque surfaces with zero .al-glass, zero backdrop-blur, and zero .al-chip-btn[data-active] clash across all toggle states", () => {
    const { container } = render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={828_000}
        holdings={mixedBook}
      />,
    );

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));

    const card = screen.getByTestId("portfolio-income-card");
    const controls = screen.getByTestId("income-ledger-controls");
    const taxFreePill = screen.getByTestId("income-ledger-taxfree-toggle");
    const sortPill = screen.getByTestId("income-ledger-sort-toggle");

    const assertSurfaceHygiene = () => {
      expect(controls.className).toContain("bg-slate-50");
      expect(controls.className).toContain("dark:bg-[#1e293b]");
      expect(taxFreePill.className).not.toContain("al-chip-btn");
      expect(sortPill.className).not.toContain("al-chip-btn");
      expect(container.querySelector(".al-glass")).toBeNull();
      expect(container.querySelector(".al-chip-btn[data-active]")).toBeNull();
      expect(card.innerHTML).not.toContain("al-glass");
      expect(card.innerHTML).not.toContain("backdrop-blur");
    };

    assertSurfaceHygiene();

    // Activate 0% Tax-Free
    fireEvent.click(taxFreePill);
    assertSurfaceHygiene();

    // Activate Sort: Net Yield % as well
    fireEvent.click(sortPill);
    assertSurfaceHygiene();
  });
});
