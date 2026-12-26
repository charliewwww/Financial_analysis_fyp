/**
 * Unit & component tests for Cycle 187 Track 187C (201st Vitest suite):
 * Dual-Market Dividend Ledger Filter (`All / HKEX / US`) &
 * Interactive DRIP / Reinvestment Compounding Horizon Preview Strip (`1Y / 3Y / 5Y`)
 * in `PortfolioIncomeCard.tsx`.
 */

import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearPortfolioCatalystCache } from "@/components/PortfolioCatalystRadar";
import { PortfolioCopilotPanel } from "@/components/PortfolioCopilotPanel";
import {
  computePassiveCompoundingProjection,
  DRIP_HORIZON_OPTIONS,
  filterAndSortDividendLedgerRows,
  PortfolioIncomeCard,
  type DividendLedgerMarketFilter,
  type DripHorizonYears,
  type HoldingDividendBreakdownRow,
} from "@/components/PortfolioIncomeCard";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  loadSampleHkUsPortfolio,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/portfolio",
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
}));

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

function getRenderedLedgerTickers(): string[] {
  const list = screen.getByTestId("income-holding-breakdown-list");
  return Array.from(
    list.querySelectorAll("li[data-testid^='income-holding-row-']"),
  ).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace("income-holding-row-", ""),
  );
}

const DUAL_MARKET_BOOK = [
  { ticker: "SCHD", valueDisplay: 300_000, currency: "USD" as const }, // 3.5% gross, 30% WHT -> 2.45% net, +7,350
  { ticker: "0005.HK", valueDisplay: 100_000, currency: "HKD" as const }, // 5.8% gross, 0% HK -> 5.80% net, +5,800
  { ticker: "0941.HK", valueDisplay: 100_000, currency: "HKD" as const }, // 6.4% gross, 10% H-share -> 5.76% net, +5,760
  { ticker: "1299.HK", valueDisplay: 150_000, currency: "HKD" as const }, // 2.7% gross, 0% HK -> 2.70% net, +4,050
];

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPortfolioCatalystCache();
  clearTickerNotes();
  resetPersonalRiskProfile();

  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 100,
  });
  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => ({
    market:
      market === "hk"
        ? { id: "hk", name: "Hong Kong", currency: "HKD" }
        : { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766500000,
    count: 0,
    rows: [],
  }));
  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-24T00:00:00Z",
    source: "yfinance",
    cached: true,
  });
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-24T00:00:00Z",
    items: [],
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPortfolioCatalystCache();
  clearTickerNotes();
  resetPersonalRiskProfile();
});

// ── 1. Pure Unit Tests: Dual-Market Ledger Filter (4 tests) ──────────────────

describe("filterAndSortDividendLedgerRows dual-market filtering (pure unit tests)", () => {
  const sampleRows: readonly HoldingDividendBreakdownRow[] = Object.freeze([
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
      valueDisplay: 100_000,
      estYieldPct: 6.4,
      netAnnualDisplay: 5_760,
    }),
    makeRow({
      ticker: "JPM",
      jurisdiction: "us_30",
      valueDisplay: 200_000,
      estYieldPct: 2.2,
      netAnnualDisplay: 3_080,
    }),
  ]);

  it("1. keeps omitted market and market:'all' 100% identical without mutating input", () => {
    const omittedCash = filterAndSortDividendLedgerRows(sampleRows, {
      taxFreeOnly: false,
      sortBy: "net_cash",
    });
    const explicitAllCash = filterAndSortDividendLedgerRows(sampleRows, {
      taxFreeOnly: false,
      sortBy: "net_cash",
      market: "all",
    });

    expect(explicitAllCash).toEqual(omittedCash);
    expect(explicitAllCash.map((r) => r.ticker)).toEqual([
      "SCHD",
      "0005.HK",
      "0941.HK",
      "JPM",
    ]);
    expect(explicitAllCash).not.toBe(sampleRows);

    const omittedYield = filterAndSortDividendLedgerRows(sampleRows, {
      taxFreeOnly: false,
      sortBy: "net_yield",
    });
    const explicitAllYield = filterAndSortDividendLedgerRows(sampleRows, {
      taxFreeOnly: false,
      sortBy: "net_yield",
      market: "all",
    });
    expect(explicitAllYield).toEqual(omittedYield);
  });

  it("2. filters market:'hk' to hk_local_0, hk_hshare_10, and .HK suffix rows while supporting net_cash and net_yield sorting", () => {
    const rowsWithSuffixEdge: HoldingDividendBreakdownRow[] = [
      ...sampleRows,
      makeRow({
        ticker: "9988.hk",
        jurisdiction: "us_30",
        valueDisplay: 50_000,
        estYieldPct: 1.2,
        withholdingRatePct: 0,
        netAnnualDisplay: 600,
      }),
    ];

    const hkByCash = filterAndSortDividendLedgerRows(rowsWithSuffixEdge, {
      taxFreeOnly: false,
      sortBy: "net_cash",
      market: "hk",
    });
    expect(hkByCash.map((r) => r.ticker)).toEqual([
      "0005.HK",
      "0941.HK",
      "9988.hk",
    ]);

    const hkByYield = filterAndSortDividendLedgerRows(sampleRows, {
      taxFreeOnly: false,
      sortBy: "net_yield",
      market: "hk",
    });
    // 0005.HK 5.80% net > 0941.HK 5.76% net
    expect(hkByYield.map((r) => r.ticker)).toEqual(["0005.HK", "0941.HK"]);
  });

  it("3. filters market:'us' strictly to us_30 rows without .HK suffix across net_cash and net_yield modes", () => {
    const rowsWithHkEdge: HoldingDividendBreakdownRow[] = [
      ...sampleRows,
      makeRow({
        ticker: "KO",
        jurisdiction: "us_30",
        valueDisplay: 50_000,
        estYieldPct: 3.0,
        netAnnualDisplay: 1_050,
      }),
      makeRow({
        ticker: "0700.HK",
        jurisdiction: "us_30",
        valueDisplay: 200_000,
        estYieldPct: 1.0,
        netAnnualDisplay: 1_400,
      }),
    ];

    const usByCash = filterAndSortDividendLedgerRows(rowsWithHkEdge, {
      taxFreeOnly: false,
      sortBy: "net_cash",
      market: "us",
    });
    expect(usByCash.map((r) => r.ticker)).toEqual(["SCHD", "JPM", "KO"]);

    const usByYield = filterAndSortDividendLedgerRows(rowsWithHkEdge, {
      taxFreeOnly: false,
      sortBy: "net_yield",
      market: "us",
    });
    // SCHD 2.45% net > KO 2.10% net > JPM 1.54% net
    expect(usByYield.map((r) => r.ticker)).toEqual(["SCHD", "KO", "JPM"]);
  });

  it("4. composes taxFreeOnly with market:'hk' (hk_local_0 only) and market:'us' (empty array)", () => {
    const hkTaxFree = filterAndSortDividendLedgerRows(sampleRows, {
      taxFreeOnly: true,
      sortBy: "net_cash",
      market: "hk",
    });
    expect(hkTaxFree.map((r) => r.ticker)).toEqual(["0005.HK"]);

    const usTaxFree = filterAndSortDividendLedgerRows(sampleRows, {
      taxFreeOnly: true,
      sortBy: "net_cash",
      market: "us",
    });
    expect(usTaxFree).toEqual([]);
  });
});

// ── 2. Pure Unit Tests: DRIP Compounding Projection (4 tests) ────────────────

describe("DRIP_HORIZON_OPTIONS & computePassiveCompoundingProjection (pure unit tests)", () => {
  it("5. exports exact 1Y/3Y/5Y options and computes exact monthly compounding math with monotonic horizon growth", () => {
    expect(DRIP_HORIZON_OPTIONS).toEqual([
      { years: 1, label: "1Y" },
      { years: 3, label: "3Y" },
      { years: 5, label: "5Y" },
    ]);

    // 100,000 capital @ 6.0% annual yield compounded monthly
    const p1 = computePassiveCompoundingProjection({
      startingCapitalDisplay: 100_000,
      annualYieldPct: 6,
      years: 1,
    });
    const p3 = computePassiveCompoundingProjection({
      startingCapitalDisplay: 100_000,
      annualYieldPct: 6,
      years: 3,
    });
    const p5 = computePassiveCompoundingProjection({
      startingCapitalDisplay: 100_000,
      annualYieldPct: 6,
      years: 5,
    });

    expect(p1).toEqual({
      years: 1,
      annualYieldPct: 6,
      simpleTotalIncomeDisplay: 6_000,
      dripTotalIncomeDisplay: 6_167.78,
      dripBonusDisplay: 167.78,
      projectedEndCapitalDisplay: 106_167.78,
      projectedMonthlyIncomeDisplay: 530.84,
    });

    expect(p3).toEqual({
      years: 3,
      annualYieldPct: 6,
      simpleTotalIncomeDisplay: 18_000,
      dripTotalIncomeDisplay: 19_668.05,
      dripBonusDisplay: 1_668.05,
      projectedEndCapitalDisplay: 119_668.05,
      projectedMonthlyIncomeDisplay: 598.34,
    });

    expect(p5).toEqual({
      years: 5,
      annualYieldPct: 6,
      simpleTotalIncomeDisplay: 30_000,
      dripTotalIncomeDisplay: 34_885.02,
      dripBonusDisplay: 4_885.02,
      projectedEndCapitalDisplay: 134_885.02,
      projectedMonthlyIncomeDisplay: 674.43,
    });

    // Strict accounting identity & monotonic growth across 1Y < 3Y < 5Y
    for (const p of [p1, p3, p5]) {
      expect(
        Math.round((p.simpleTotalIncomeDisplay + p.dripBonusDisplay) * 100) /
          100,
      ).toBe(p.dripTotalIncomeDisplay);
      expect(
        Math.round((100_000 + p.dripTotalIncomeDisplay) * 100) / 100,
      ).toBe(p.projectedEndCapitalDisplay);
    }
    expect(p1.dripTotalIncomeDisplay).toBeLessThan(p3.dripTotalIncomeDisplay);
    expect(p3.dripTotalIncomeDisplay).toBeLessThan(p5.dripTotalIncomeDisplay);
    expect(p1.dripBonusDisplay).toBeLessThan(p3.dripBonusDisplay);
    expect(p3.dripBonusDisplay).toBeLessThan(p5.dripBonusDisplay);
    expect(p1.projectedMonthlyIncomeDisplay).toBeLessThan(
      p3.projectedMonthlyIncomeDisplay,
    );
    expect(p3.projectedMonthlyIncomeDisplay).toBeLessThan(
      p5.projectedMonthlyIncomeDisplay,
    );
  });

  it("6. safely clamps zero/negative/non-finite capital and yields outside [0, 100]", () => {
    const zeroYield = computePassiveCompoundingProjection({
      startingCapitalDisplay: 250_000,
      annualYieldPct: 0,
      years: 5,
    });
    expect(zeroYield).toEqual({
      years: 5,
      annualYieldPct: 0,
      simpleTotalIncomeDisplay: 0,
      dripTotalIncomeDisplay: 0,
      dripBonusDisplay: 0,
      projectedEndCapitalDisplay: 250_000,
      projectedMonthlyIncomeDisplay: 0,
    });

    const negativeAndNaN = computePassiveCompoundingProjection({
      startingCapitalDisplay: -50_000,
      annualYieldPct: Number.NaN,
      years: 3,
    });
    expect(negativeAndNaN).toEqual({
      years: 3,
      annualYieldPct: 0,
      simpleTotalIncomeDisplay: 0,
      dripTotalIncomeDisplay: 0,
      dripBonusDisplay: 0,
      projectedEndCapitalDisplay: 0,
      projectedMonthlyIncomeDisplay: 0,
    });

    const infiniteInputs = computePassiveCompoundingProjection({
      startingCapitalDisplay: Number.POSITIVE_INFINITY,
      annualYieldPct: Number.POSITIVE_INFINITY,
      years: 1,
    });
    expect(infiniteInputs).toEqual({
      years: 1,
      annualYieldPct: 0,
      simpleTotalIncomeDisplay: 0,
      dripTotalIncomeDisplay: 0,
      dripBonusDisplay: 0,
      projectedEndCapitalDisplay: 0,
      projectedMonthlyIncomeDisplay: 0,
    });

    // Yield > 100% is safely clamped to 100%
    const clampedHigh = computePassiveCompoundingProjection({
      startingCapitalDisplay: 10_000,
      annualYieldPct: 185,
      years: 1,
    });
    expect(clampedHigh.annualYieldPct).toBe(100);
    expect(clampedHigh.simpleTotalIncomeDisplay).toBe(10_000);
    expect(clampedHigh.dripTotalIncomeDisplay).toBeGreaterThan(10_000);
    expect(clampedHigh.dripBonusDisplay).toBeGreaterThan(0);

    // Negative yield clamps to 0%
    const clampedNegYield = computePassiveCompoundingProjection({
      startingCapitalDisplay: 50_000,
      annualYieldPct: -4.2,
      years: 5,
    });
    expect(clampedNegYield.annualYieldPct).toBe(0);
    expect(clampedNegYield.dripTotalIncomeDisplay).toBe(0);
    expect(clampedNegYield.projectedEndCapitalDisplay).toBe(50_000);
  });

  it("7. reflects accelerating compounding bonus as yield rises from 0.5% Bank to 3.8% MMF to 4.5% T-Bill", () => {
    const bank = computePassiveCompoundingProjection({
      startingCapitalDisplay: 200_000,
      annualYieldPct: 0.5,
      years: 5,
    });
    const mmf = computePassiveCompoundingProjection({
      startingCapitalDisplay: 200_000,
      annualYieldPct: 3.8,
      years: 5,
    });
    const tbill = computePassiveCompoundingProjection({
      startingCapitalDisplay: 200_000,
      annualYieldPct: 4.5,
      years: 5,
    });

    expect(bank.dripBonusDisplay).toBeGreaterThan(0);
    expect(mmf.dripBonusDisplay).toBeGreaterThan(bank.dripBonusDisplay * 30);
    expect(tbill.dripBonusDisplay).toBeGreaterThan(mmf.dripBonusDisplay);
    expect(mmf.simpleTotalIncomeDisplay).toBe(38_000);
    expect(mmf.dripTotalIncomeDisplay).toBe(41_777.33);
    expect(mmf.dripBonusDisplay).toBe(3_777.33);
  });

  it("8. grows Year-N projected monthly income pace strictly above Year-0 simple monthly pace for positive yield", () => {
    const capital = 500_000;
    const yieldPct = 4.2;
    const year0Monthly = (capital * (yieldPct / 100)) / 12;

    const horizons: readonly DripHorizonYears[] = [1, 3, 5];
    for (const years of horizons) {
      const projection = computePassiveCompoundingProjection({
        startingCapitalDisplay: capital,
        annualYieldPct: yieldPct,
        years,
      });
      expect(projection.projectedMonthlyIncomeDisplay).toBeGreaterThan(
        year0Monthly,
      );
    }
  });
});

// ── 3. Component Tests: Dual-Market Ledger Filter & Empty State (6 tests) ────

describe("PortfolioIncomeCard Dual-Market Dividend Ledger Filter (component tests)", () => {
  it("9. renders income-ledger-market-filter ONLY on dual-market books and hides it on all-HK or all-US books", () => {
    const { rerender } = render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={828_000}
        holdings={DUAL_MARKET_BOOK}
      />,
    );

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));

    const marketGroup = screen.getByTestId("income-ledger-market-filter");
    expect(marketGroup).toHaveAttribute("role", "group");
    expect(marketGroup).toHaveAttribute(
      "aria-label",
      "Filter dividend ledger by market",
    );
    expect(screen.getByTestId("income-ledger-market-all")).toHaveTextContent(
      "All (4)",
    );
    expect(screen.getByTestId("income-ledger-market-hk")).toHaveTextContent(
      "HKEX (3)",
    );
    expect(screen.getByTestId("income-ledger-market-us")).toHaveTextContent(
      "US (1)",
    );

    // HK Local + H-Share only -> single market (HKEX only) -> hides market filter, keeps 0% Tax-Free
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
    expect(
      screen.queryByTestId("income-ledger-market-filter"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("income-ledger-taxfree-toggle"),
    ).toBeInTheDocument();

    // US-only book -> hides market filter, keeps sort toggle
    rerender(
      <PortfolioIncomeCard
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={120_000}
        holdings={[
          { ticker: "SCHD", valueDisplay: 50_000, currency: "USD" },
          { ticker: "JPM", valueDisplay: 50_000, currency: "USD" },
        ]}
      />,
    );
    expect(
      screen.queryByTestId("income-ledger-market-filter"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("income-ledger-sort-toggle")).toBeInTheDocument();
  });

  it("10. switches All / HKEX / US with brushed-gold Light/Dark styling, count badge, and tick sound strictly on change", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={828_000}
        holdings={DUAL_MARKET_BOOK}
      />,
    );

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));
    soundSpy.mockClear();

    const allBtn = screen.getByTestId("income-ledger-market-all");
    const hkBtn = screen.getByTestId("income-ledger-market-hk");
    const usBtn = screen.getByTestId("income-ledger-market-us");

    // Default active: All -> re-clicking All fires ZERO audio!
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("data-active", "true");
    expect(
      screen.queryByTestId("income-ledger-filter-count"),
    ).not.toBeInTheDocument();
    fireEvent.click(allBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to HKEX
    fireEvent.click(hkBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(hkBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkBtn).toHaveAttribute("data-active", "true");
    expect(hkBtn.className).toContain("border-[var(--al-gold)]");
    expect(hkBtn.className).toContain("bg-[#fef9eb]");
    expect(hkBtn.className).toContain("text-[#7c5a00]");
    expect(hkBtn.className).toContain("dark:bg-[#241d0c]");
    expect(hkBtn.className).toContain("dark:text-[#f5d57a]");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedLedgerTickers()).toEqual([
      "0005.HK",
      "0941.HK",
      "1299.HK",
    ]);
    expect(screen.getByTestId("income-ledger-filter-count")).toHaveTextContent(
      "Showing 3 of 4",
    );

    // Re-clicking active HKEX fires ZERO audio!
    soundSpy.mockClear();
    fireEvent.click(hkBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to US
    fireEvent.click(usBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(usBtn).toHaveAttribute("data-active", "true");
    expect(getRenderedLedgerTickers()).toEqual(["SCHD"]);
    expect(screen.getByTestId("income-ledger-filter-count")).toHaveTextContent(
      "Showing 1 of 4",
    );

    // Switch back to All -> restores all 4 rows and hides count badge
    soundSpy.mockClear();
    fireEvent.click(allBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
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

  it("11. composes HKEX market filter cleanly with Sort: Net Yield % and HK Resident Tax toggle", () => {
    render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={828_000}
        holdings={DUAL_MARKET_BOOK}
      />,
    );

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));
    fireEvent.click(screen.getByTestId("income-ledger-market-hk"));
    fireEvent.click(screen.getByTestId("income-ledger-sort-toggle"));

    // Tax ON, Net Yield %: 0005.HK (5.80%) > 0941.HK (5.76% net) > 1299.HK (2.70%)
    expect(getRenderedLedgerTickers()).toEqual([
      "0005.HK",
      "0941.HK",
      "1299.HK",
    ]);

    // Toggle Tax OFF -> 0941.HK (6.4% gross) jumps above 0005.HK (5.8% gross)
    fireEvent.click(screen.getByTestId("income-tax-mode-toggle"));
    expect(getRenderedLedgerTickers()).toEqual([
      "0941.HK",
      "0005.HK",
      "1299.HK",
    ]);
  });

  it("12. renders graceful empty state when both 0% Tax-Free and US are active, and 1-click Reset Ledger Filters restores all rows with tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={828_000}
        holdings={DUAL_MARKET_BOOK}
      />,
    );

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));
    fireEvent.click(screen.getByTestId("income-ledger-taxfree-toggle"));
    fireEvent.click(screen.getByTestId("income-ledger-market-us"));

    expect(screen.getByTestId("income-ledger-filter-count")).toHaveTextContent(
      "Showing 0 of 4",
    );
    expect(getRenderedLedgerTickers()).toEqual([]);

    const emptyState = screen.getByTestId("income-ledger-empty-state");
    expect(emptyState).toBeInTheDocument();
    const resetBtn = screen.getByTestId("income-ledger-reset-btn");
    expect(resetBtn).toHaveTextContent("Reset Ledger Filters");

    soundSpy.mockClear();
    fireEvent.click(resetBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByTestId("income-ledger-empty-state"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("income-ledger-filter-count"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("income-ledger-market-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("income-ledger-taxfree-toggle")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(getRenderedLedgerTickers()).toEqual([
      "SCHD",
      "0005.HK",
      "0941.HK",
      "1299.HK",
    ]);
  });

  it("13. auto-disengages market filter cleanly without setState-in-effect when holdings become single-market", () => {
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
        holdings={DUAL_MARKET_BOOK}
      />,
    );

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));
    fireEvent.click(screen.getByTestId("income-ledger-market-us"));
    expect(getRenderedLedgerTickers()).toEqual(["SCHD"]);

    // Rerender with HKEX-only holdings -> market filter auto-disengages so HKEX rows display cleanly
    rerender(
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

    expect(
      screen.queryByTestId("income-ledger-market-filter"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("income-ledger-empty-state"),
    ).not.toBeInTheDocument();
    expect(getRenderedLedgerTickers()).toEqual(["0005.HK", "1299.HK"]);
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("14. preserves Hide $ privacy mask with zero currency leaks across HKEX, US, and empty ledger filter states", () => {
    render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={828_000}
        holdings={DUAL_MARKET_BOOK}
      />,
    );

    fireEvent.click(screen.getByTestId("income-privacy-toggle-btn"));
    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));

    const assertMasked = () => {
      const cardText =
        screen.getByTestId("portfolio-income-card").textContent ?? "";
      expect(cardText).not.toMatch(/(?:HK|US)\$\s?[\d,]+/);
      expect(cardText).not.toMatch(/\$\s?[\d,]+/);
    };

    const markets: readonly DividendLedgerMarketFilter[] = ["hk", "us", "all"];
    for (const market of markets) {
      fireEvent.click(screen.getByTestId(`income-ledger-market-${market}`));
      assertMasked();
    }

    // Empty state under Hide $ also leaks zero currency figures
    fireEvent.click(screen.getByTestId("income-ledger-taxfree-toggle"));
    fireEvent.click(screen.getByTestId("income-ledger-market-us"));
    expect(screen.getByTestId("income-ledger-empty-state")).toBeInTheDocument();
    assertMasked();
  });
});

// ── 4. Component Tests: Interactive DRIP Compounding Strip (6 tests) ─────────

describe("PortfolioIncomeCard DRIP Compounding Horizon Preview Strip (component tests)", () => {
  it("15. renders income-drip-strip right above income-milestone-strip with 5Y default and all 3 opaque DRIP mini-tiles", () => {
    render(
      <PortfolioIncomeCard
        idleCashUsd={0}
        idleCashHkd={200_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={200_000}
      />,
    );

    const dripStrip = screen.getByTestId("income-drip-strip");
    const milestoneStrip = screen.getByTestId("income-milestone-strip");

    expect(
      dripStrip.compareDocumentPosition(milestoneStrip) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(dripStrip).toHaveTextContent(
      "COMPOUNDING PREVIEW · DRIP & MMF REINVESTMENT",
    );
    expect(dripStrip).toHaveTextContent("Reinvested Passive Cashflow Horizon");

    const horizonGroup = screen.getByRole("group", {
      name: "Reinvestment compounding horizon",
    });
    expect(horizonGroup).toBeInTheDocument();
    expect(screen.getByTestId("income-drip-horizon-1")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("income-drip-horizon-3")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("income-drip-horizon-5")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("income-drip-horizon-5")).toHaveAttribute(
      "data-active",
      "true",
    );

    // 200,000 HKD @ 3.8% default MMF APY over 5Y -> +HK$41,777 total, +HK$3,777 bonus, ≈ HK$766 / mo
    expect(dripStrip).toHaveTextContent("5Y Reinvested Income");
    expect(dripStrip).toHaveTextContent("Compounding Bonus");
    expect(dripStrip).toHaveTextContent("Year-5 Monthly Pace");
    expect(screen.getByTestId("income-drip-total")).toHaveTextContent(
      "+HK$41,777",
    );
    expect(screen.getByTestId("income-drip-total-caption")).toHaveTextContent(
      "Simple HK$38,000 · at 3.8% net yield",
    );
    expect(screen.getByTestId("income-drip-bonus")).toHaveTextContent(
      "+HK$3,777",
    );
    expect(screen.getByTestId("income-drip-monthly")).toHaveTextContent(
      "≈ HK$766 / mo",
    );
  });

  it("16. switches 1Y / 3Y / 5Y horizons with brushed-gold active styling, exact math updates, and tick sound strictly on change", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioIncomeCard
        idleCashUsd={0}
        idleCashHkd={200_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={200_000}
      />,
    );

    const h1 = screen.getByTestId("income-drip-horizon-1");
    const h3 = screen.getByTestId("income-drip-horizon-3");
    const h5 = screen.getByTestId("income-drip-horizon-5");

    // Re-clicking default active 5Y emits ZERO audio
    fireEvent.click(h5);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to 1Y (200,000 @ 3.8% -> simple 7,600, drip 7,734, bonus 134, monthly ≈ 658)
    fireEvent.click(h1);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(h1).toHaveAttribute("aria-pressed", "true");
    expect(h1).toHaveAttribute("data-active", "true");
    expect(h1.className).toContain("border-[var(--al-gold)]");
    expect(h1.className).toContain("bg-[#fef9eb]");
    expect(h1.className).toContain("text-[#7c5a00]");
    expect(h1.className).toContain("dark:bg-[#241d0c]");
    expect(h1.className).toContain("dark:text-[#f5d57a]");
    expect(screen.getByTestId("income-drip-strip")).toHaveTextContent(
      "1Y Reinvested Income",
    );
    expect(screen.getByTestId("income-drip-strip")).toHaveTextContent(
      "Year-1 Monthly Pace",
    );
    expect(screen.getByTestId("income-drip-total")).toHaveTextContent(
      "+HK$7,734",
    );
    expect(screen.getByTestId("income-drip-bonus")).toHaveTextContent(
      "+HK$134",
    );
    expect(screen.getByTestId("income-drip-monthly")).toHaveTextContent(
      "≈ HK$658 / mo",
    );

    // Re-clicking active 1Y emits ZERO audio
    soundSpy.mockClear();
    fireEvent.click(h1);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to 3Y (200,000 @ 3.8% -> simple 22,800, drip 24,110, bonus 1,310, monthly ≈ 710)
    fireEvent.click(h3);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(h3).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("income-drip-strip")).toHaveTextContent(
      "3Y Reinvested Income",
    );
    expect(screen.getByTestId("income-drip-strip")).toHaveTextContent(
      "Year-3 Monthly Pace",
    );
    expect(screen.getByTestId("income-drip-total")).toHaveTextContent(
      "+HK$24,110",
    );
    expect(screen.getByTestId("income-drip-bonus")).toHaveTextContent(
      "+HK$1,310",
    );
    expect(screen.getByTestId("income-drip-monthly")).toHaveTextContent(
      "≈ HK$710 / mo",
    );
  });

  it("17. reacts live to APY presets, APY slider (including 0.0%), and HK Resident Tax toggle in dividend+MMF portfolio mode", () => {
    render(
      <PortfolioIncomeCard
        idleCashUsd={0}
        idleCashHkd={200_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={500_000}
        holdings={[
          { ticker: "SCHD", valueDisplay: 200_000, currency: "USD" }, // 3.5% -> 7,000 gross / 4,900 net
          { ticker: "0005.HK", valueDisplay: 100_000, currency: "HKD" }, // 5.8% -> 5,800 net
        ]}
      />,
    );

    // Initial: 200k cash @ 3.8% (7,600) + 10,700 net div = 18,300 / 500,000 = 3.66% blended yield
    const initialTotal =
      screen.getByTestId("income-drip-total").textContent ?? "";
    expect(screen.getByTestId("income-drip-total-caption")).toHaveTextContent(
      "at 3.7% net yield",
    );

    // Toggle HK Resident Tax OFF -> net div rises to 12,800 -> combined 20,400 / 500,000 = 4.08% -> higher DRIP total!
    fireEvent.click(screen.getByTestId("income-tax-mode-toggle"));
    const preTaxTotal =
      screen.getByTestId("income-drip-total").textContent ?? "";
    expect(preTaxTotal).not.toBe(initialTotal);
    expect(screen.getByTestId("income-drip-total-caption")).toHaveTextContent(
      "at 4.1% net yield",
    );

    // Click T-Bill 4.5% preset -> increases blended yield & DRIP total further
    fireEvent.click(screen.getByTestId("portfolio-cash-yield-preset-tbill"));
    expect(screen.getByTestId("income-drip-total").textContent).not.toBe(
      preTaxTotal,
    );

    // Drag APY slider to 0.0% in idle-cash-only card -> DRIP outputs cleanly zero out
    cleanup();
    render(
      <PortfolioIncomeCard
        idleCashUsd={0}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={100_000}
      />,
    );
    fireEvent.change(screen.getByTestId("portfolio-cash-yield-slider"), {
      target: { value: "0" },
    });
    expect(screen.getByTestId("income-drip-total")).toHaveTextContent("+HK$0");
    expect(screen.getByTestId("income-drip-bonus")).toHaveTextContent("+HK$0");
    expect(screen.getByTestId("income-drip-monthly")).toHaveTextContent(
      "≈ HK$0 / mo",
    );
  });

  it("18. updates DRIP strip currency prefixes live between HK$ and US$ inside PortfolioCopilotPanel while preserving selected horizon", async () => {
    render(<PortfolioCopilotPanel />);
    act(() => {
      loadSampleHkUsPortfolio();
    });

    fireEvent.click(await screen.findByTestId("portfolio-tab-income"));
    const dripStrip = await screen.findByTestId("income-drip-strip");
    expect(dripStrip).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId("income-drip-total").textContent).toMatch(
        /^\+HK\$/,
      );
    });

    // Switch to 3Y horizon, then toggle portfolio display currency HK$ -> US$
    fireEvent.click(screen.getByTestId("income-drip-horizon-3"));
    expect(screen.getByTestId("income-drip-horizon-3")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.click(screen.getByTestId("portfolio-currency-toggle"));
    expect(screen.getByTestId("income-drip-horizon-3")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("income-drip-total").textContent).toMatch(
      /^\+US\$/,
    );
    expect(screen.getByTestId("income-drip-bonus").textContent).toMatch(
      /^\+US\$/,
    );
    expect(screen.getByTestId("income-drip-monthly").textContent).toMatch(
      /^≈ US\$/,
    );
  });

  it("19. strictly masks all 3 DRIP tiles and captions to •••• under Hide $ with zero $, HK$, or US$ currency leaks across 1Y/3Y/5Y", () => {
    render(
      <PortfolioIncomeCard
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={863_600}
        holdings={DUAL_MARKET_BOOK}
      />,
    );

    fireEvent.click(screen.getByTestId("income-privacy-toggle-btn"));

    const dripStrip = screen.getByTestId("income-drip-strip");
    for (const years of [5, 3, 1] as const) {
      fireEvent.click(screen.getByTestId(`income-drip-horizon-${years}`));

      expect(screen.getByTestId("income-drip-total")).toHaveTextContent("••••");
      expect(screen.getByTestId("income-drip-bonus")).toHaveTextContent("••••");
      expect(screen.getByTestId("income-drip-monthly")).toHaveTextContent(
        "•••• / mo",
      );
      expect(screen.getByTestId("income-drip-total-caption")).toHaveTextContent(
        /Simple •••• · at \d+\.\d% net yield/,
      );
      expect(
        screen.getByTestId("income-drip-monthly-caption"),
      ).toHaveTextContent("End capital ••••");

      const stripText = dripStrip.textContent ?? "";
      expect(stripText).not.toContain("$");
      expect(stripText).not.toContain("HK$");
      expect(stripText).not.toContain("US$");
    }

    // Disabling Hide $ restores full formatted currency amounts cleanly
    fireEvent.click(screen.getByTestId("income-privacy-toggle-btn"));
    expect(screen.getByTestId("income-drip-total").textContent).toMatch(
      /^\+HK\$/,
    );
    expect(screen.getByTestId("income-drip-bonus").textContent).toMatch(
      /^\+HK\$/,
    );
    expect(screen.getByTestId("income-drip-monthly").textContent).toMatch(
      /^≈ HK\$/,
    );
  });

  it("20. enforces solid opaque surfaces, mobile wrap safety, print-hidden interactive controls, and zero legacy glass or blur classes", () => {
    const legacyGlassToken = ["al", "glass"].join("-");
    const legacyBlurToken = ["backdrop", "blur"].join("-");

    const { container } = render(
      <PortfolioIncomeCard
        idleCashUsd={10_000}
        idleCashHkd={100_000}
        displayCurrency="HKD"
        fxRate={7.8}
        totalPortfolioEquityDisplay={828_000}
        holdings={DUAL_MARKET_BOOK}
      />,
    );

    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));

    const card = screen.getByTestId("portfolio-income-card");
    const marketFilter = screen.getByTestId("income-ledger-market-filter");
    const dripStrip = screen.getByTestId("income-drip-strip");
    const dripTotalTile = screen.getByTestId("income-drip-total").parentElement!;
    const dripBonusTile = screen.getByTestId("income-drip-bonus").parentElement!;
    const dripMonthlyTile =
      screen.getByTestId("income-drip-monthly").parentElement!;

    // Solid opaque Light/Dark tiles & mobile overflow safety
    expect(dripStrip.className).toContain("bg-slate-50");
    expect(dripStrip.className).toContain("dark:bg-[#1e293b]");
    expect(dripStrip.className).toContain("min-w-0");
    expect(dripStrip.className).toContain("max-w-full");

    for (const tile of [dripTotalTile, dripBonusTile, dripMonthlyTile]) {
      expect(tile.className).toContain("bg-white");
      expect(tile.className).toContain("dark:bg-[#161e2e]");
      expect(tile.className).toContain("min-w-0");
    }

    expect(marketFilter.className).toContain("min-w-0");
    expect(marketFilter.className).toContain("max-w-full");
    expect(marketFilter.className).toContain("flex-wrap");

    // Horizon group carries print:hidden & al-print-hide
    const horizonGroup = screen.getByRole("group", {
      name: "Reinvestment compounding horizon",
    });
    expect(horizonGroup.className).toContain("print:hidden");
    expect(horizonGroup.className).toContain("al-print-hide");

    // Trigger empty state and verify zero forbidden tokens across every state
    fireEvent.click(screen.getByTestId("income-ledger-taxfree-toggle"));
    fireEvent.click(screen.getByTestId("income-ledger-market-us"));

    expect(container.querySelector(`.${legacyGlassToken}`)).toBeNull();
    expect(container.querySelector(".al-chip-btn[data-active]")).toBeNull();
    expect(card.innerHTML).not.toContain(legacyGlassToken);
    expect(card.innerHTML).not.toContain(legacyBlurToken);
    expect(card.textContent).not.toContain("✓");
  });
});
