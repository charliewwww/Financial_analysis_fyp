/**
 * Unit & integration tests for Cycle 74 Track 74A:
 * - Smart Portfolio Exposure & Concentration Guard (`PortfolioExposureCard.tsx`)
 * - Privacy-Safe Shareable 1200×630 Portfolio Health PNG Card integration
 * - Live mounting & interaction inside `PortfolioCopilotPanel.tsx`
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

import { PortfolioCopilotPanel } from "@/components/PortfolioCopilotPanel";
import {
  buildPortfolioExposureBriefMarkdown,
  computePortfolioExposure,
  PortfolioExposureCard,
  type PortfolioExposureRowInput,
} from "@/components/PortfolioExposureCard";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  loadSampleHkUsPortfolio,
} from "@/lib/portfolio-store";
import {
  readPersonalRiskProfile,
  resetPersonalRiskProfile,
} from "@/lib/risk-profile-store";
import * as shareCardExport from "@/lib/share-card-export";
import * as tearSheet from "@/lib/tear-sheet";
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

  return {
    id: 1,
    ticker,
    run_id: "run-74a",
    agent_id: 1,
    signal,
    conviction: 4,
    one_line: `${ticker} thesis`,
    key_catalyst: "Momentum",
    key_risk: null,
    confidence: 0.85,
    signal_type: "equity",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: null,
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot,
    technical_snapshot: Object.keys(techRow).length > 1 ? [techRow] : [],
    created_at: "2026-12-23T00:00:00Z",
    status: "published",
    ...rest,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearPortfolioState();
  clearAllLevelAlerts();

  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeCard({
        id: 301,
        ticker: "0700.HK",
        signal: "BULLISH",
        spot: 390,
        sma20: 382,
        support: 365,
        resistance: 445,
      }),
      makeCard({
        id: 302,
        ticker: "NVDA",
        signal: "BULLISH",
        spot: 150,
        sma20: 145,
        support: 135,
        resistance: 180,
      }),
      makeCard({
        id: 303,
        ticker: "MSFT",
        signal: "NEUTRAL",
        spot: 445,
        support: 420,
        resistance: 475,
      }),
      // Intentionally omit support for 1299.HK to verify 3 / 4 stop coverage until user arms it!
      makeCard({
        id: 304,
        ticker: "1299.HK",
        signal: "BULLISH",
        spot: 72,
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
            price: 395,
            change_1d_pct: 1.2,
            change_1w_pct: 2.5,
            volume: 10_000_000,
            error: null,
          },
          {
            ticker: "1299.HK",
            sectors: [],
            price: 72,
            change_1d_pct: 0.6,
            change_1w_pct: 1.4,
            volume: 8_000_000,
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
          ticker: "NVDA",
          sectors: [],
          price: 150,
          change_1d_pct: 1.8,
          change_1w_pct: 4.1,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: [],
          price: 445,
          change_1d_pct: 0.5,
          change_1w_pct: 1.0,
          volume: 16_000_000,
          error: null,
        },
      ],
    };
  });

  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-23T00:00:00Z",
    source: "yfinance",
    cached: true,
  });

  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-23T00:00:00Z",
    items: [],
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearPortfolioState();
  clearAllLevelAlerts();
});

// ── 1. Pure Math: HKEX / US / Cash Split, Concentration >30%, Stop Coverage ─

describe("computePortfolioExposure math", () => {
  it("computes exact HKEX/US/Cash split, % of total & invested equity, >30% cap detection, stop coverage, and Compare Top 2 URL", () => {
    // Total Equity (USD):
    // 0700.HK: $35,000 (35.0% total, 43.8% invested) -> ABOVE 30% CAP
    // NVDA:    $25,000 (25.0% total, 31.3% invested)
    // 1299.HK: $10,000 (10.0% total, 12.5% invested)
    // MSFT:    $10,000 (10.0% total, 12.5% invested)
    // Cash:    $20,000 ($10,000 USD + HK$78,000 @ 7.80 = $10,000 -> 20.0%)
    // HKEX = 45.0%, US = 35.0%, Cash = 20.0%
    const rows: PortfolioExposureRowInput[] = [
      {
        ticker: "1299.HK",
        currency: "HKD",
        marketValueUsd: 10_000,
        marketValueHkd: 78_000,
        unrealizedPnlPct: 2.1,
        stopPrice: null,
      },
      {
        ticker: "0700.HK",
        currency: "HKD",
        marketValueUsd: 35_000,
        marketValueHkd: 273_000,
        unrealizedPnlPct: 11.4,
        stopPrice: 360,
      },
      {
        ticker: "MSFT",
        currency: "USD",
        marketValueUsd: 10_000,
        marketValueHkd: 78_000,
        unrealizedPnlPct: 4.0,
        stopPrice: 410,
      },
      {
        ticker: "NVDA",
        currency: "USD",
        marketValueUsd: 25_000,
        marketValueHkd: 195_000,
        unrealizedPnlPct: 14.2,
        stopPrice: 132,
      },
    ];

    const result = computePortfolioExposure({
      rows,
      idleCashUsd: 10_000,
      idleCashHkd: 78_000,
      displayCurrency: "USD",
      fxRate: 7.8,
    });

    expect(result.hkexPct).toBe(45);
    expect(result.usPct).toBe(35);
    expect(result.cashPct).toBe(20);
    expect(result.totalEquityDisplay).toBe(100_000);
    expect(result.investedValueDisplay).toBe(80_000);
    expect(result.overnightShock5Pct).toBe(4.0); // 80% invested * 5% = 4.0%

    // Ranked descending by market value: 0700.HK (#1), NVDA (#2)
    expect(result.rankedHoldings.map((h) => h.ticker)).toEqual([
      "0700.HK",
      "NVDA",
      "1299.HK",
      "MSFT",
    ]);
    expect(result.rankedHoldings[0].weightOfTotalPct).toBe(35);
    expect(result.rankedHoldings[0].weightOfInvestedPct).toBe(43.8);
    expect(result.rankedHoldings[0].exceedsCap).toBe(true);
    expect(result.rankedHoldings[1].weightOfTotalPct).toBe(25);
    expect(result.rankedHoldings[1].weightOfInvestedPct).toBe(31.3);
    expect(result.rankedHoldings[1].exceedsCap).toBe(false);

    // Over-cap detection (>30%) & Stop coverage (3/4 = 75%)
    expect(result.overCapHoldings.map((h) => h.ticker)).toEqual(["0700.HK"]);
    expect(result.protectedCount).toBe(3);
    expect(result.totalHoldingsCount).toBe(4);
    expect(result.stopCoveragePct).toBe(75);

    // 1-click Compare Top 2 link targets largest & 2nd largest holdings
    expect(result.top2Tickers).toEqual(["0700.HK", "NVDA"]);
    expect(result.compareTop2Href).toBe(
      "/tickers?ticker=0700.HK&compare=NVDA",
    );
  });

  it("treats exactly 30.0% single-name exposure as balanced (<= 30%) and returns null compareTop2Href for single holding", () => {
    const singleHolding: PortfolioExposureRowInput[] = [
      {
        ticker: "NVDA",
        currency: "USD",
        marketValueUsd: 30_000,
        marketValueHkd: 233_400,
        unrealizedPnlPct: 5.0,
        stopPrice: 130,
      },
    ];

    const result = computePortfolioExposure({
      rows: singleHolding,
      idleCashUsd: 70_000,
      idleCashHkd: 0,
      displayCurrency: "USD",
      fxRate: 7.78,
    });

    expect(result.hkexPct).toBe(0);
    expect(result.usPct).toBe(30);
    expect(result.cashPct).toBe(70);
    expect(result.overCapHoldings).toHaveLength(0);
    expect(result.maxHolding?.weightOfTotalPct).toBe(30);
    expect(result.compareTop2Href).toBeNull();
    expect(result.protectedCount).toBe(1);
    expect(result.totalHoldingsCount).toBe(1);
  });
});

// ── 1B. Pure Markdown Brief Builder (Privacy-Respecting) ────────────────────

describe("buildPortfolioExposureBriefMarkdown", () => {
  const sampleRows: PortfolioExposureRowInput[] = [
    {
      ticker: "0700.HK",
      currency: "HKD",
      marketValueUsd: 35_000,
      marketValueHkd: 273_000,
      unrealizedPnlPct: 11.4,
      stopPrice: 360,
    },
    {
      ticker: "NVDA",
      currency: "USD",
      marketValueUsd: 25_000,
      marketValueHkd: 195_000,
      unrealizedPnlPct: 14.2,
      stopPrice: 132,
    },
    {
      ticker: "MSFT",
      currency: "USD",
      marketValueUsd: 10_000,
      marketValueHkd: 78_000,
      unrealizedPnlPct: 4.0,
      stopPrice: null,
    },
    {
      ticker: "1299.HK",
      currency: "HKD",
      marketValueUsd: 10_000,
      marketValueHkd: 78_000,
      unrealizedPnlPct: 2.1,
      stopPrice: 68,
    },
  ];

  it("omits exact $ / HK$ dollar values when maskBalances=true (and by default) while rendering full % weights, cap guard, stop coverage, and OVER CAP ledger", () => {
    const exposure = computePortfolioExposure({
      rows: sampleRows,
      idleCashUsd: 10_000,
      idleCashHkd: 78_000,
      displayCurrency: "USD",
      fxRate: 7.8,
      maxSingleNameCapPct: 30,
    });

    const maskedDefault = buildPortfolioExposureBriefMarkdown({
      exposure,
      displayCurrency: "USD",
      singleNameCapPct: 30,
      fxRate: 7.8,
    });
    const maskedExplicit = buildPortfolioExposureBriefMarkdown({
      exposure,
      displayCurrency: "USD",
      maskBalances: true,
      singleNameCapPct: 30,
      fxRate: 7.8,
    });

    expect(maskedDefault).toBe(maskedExplicit);
    expect(maskedExplicit).toContain(
      "# MarketPulse Portfolio Exposure & Concentration Brief",
    );
    expect(maskedExplicit).toContain("Masked (% only)");
    expect(maskedExplicit).not.toContain("$");
    expect(maskedExplicit).not.toContain("HK$");
    expect(maskedExplicit).not.toContain("100,000");
    expect(maskedExplicit).not.toContain("35,000");

    // Market Split bullets
    expect(maskedExplicit).toContain("HKEX Equity: 45.0%");
    expect(maskedExplicit).toContain("US Equity: 35.0%");
    expect(maskedExplicit).toContain("Idle Cash: 20.0%");

    // Concentration Guard + Stop Coverage
    expect(maskedExplicit).toContain("Max single-name cap: 30%");
    expect(maskedExplicit).toContain("0700.HK (35.0%)");
    expect(maskedExplicit).toContain("3/4 holdings protected (75%)");

    // Single-Name Weight Ledger
    expect(maskedExplicit).toContain(
      "| 0700.HK | HKEX | 35.0% | 43.8% | Protected | OVER CAP |",
    );
    expect(maskedExplicit).toContain(
      "| NVDA | US | 25.0% | 31.3% | Protected | Within cap |",
    );
    expect(maskedExplicit).toContain(
      "| MSFT | US | 10.0% | 12.5% | Unprotected | Within cap |",
    );
  });

  it("includes whole-number USD and HKD money amounts alongside % weights when maskBalances=false and prints Balanced summary when within cap", () => {
    const exposureUsd = computePortfolioExposure({
      rows: sampleRows,
      idleCashUsd: 10_000,
      idleCashHkd: 78_000,
      displayCurrency: "USD",
      fxRate: 7.8,
      maxSingleNameCapPct: 35,
    });

    const unmaskedUsd = buildPortfolioExposureBriefMarkdown({
      exposure: exposureUsd,
      displayCurrency: "USD",
      maskBalances: false,
      singleNameCapPct: 35,
      fxRate: 7.8,
    });

    expect(unmaskedUsd).toContain("Total Equity: $100,000");
    expect(unmaskedUsd).toContain("HKEX Equity: $45,000 (45.0%");
    expect(unmaskedUsd).toContain("US Equity: $35,000 (35.0%");
    expect(unmaskedUsd).toContain("Idle Cash: $20,000 (20.0%)");
    expect(unmaskedUsd).toContain("Max single-name cap: 35%");
    expect(unmaskedUsd).toContain("Balanced — all holdings within cap");
    expect(unmaskedUsd).toContain(
      "| 0700.HK | HKEX | $35,000 | 35.0% | 43.8% | Protected | Within cap |",
    );
    expect(unmaskedUsd).not.toContain("OVER CAP");

    const exposureHkd = computePortfolioExposure({
      rows: sampleRows,
      idleCashUsd: 10_000,
      idleCashHkd: 78_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      maxSingleNameCapPct: 20,
    });

    const unmaskedHkd = buildPortfolioExposureBriefMarkdown({
      exposure: exposureHkd,
      displayCurrency: "HKD",
      maskBalances: false,
      singleNameCapPct: 20,
      fxRate: 7.8,
    });

    expect(unmaskedHkd).toContain("Total Equity: HK$780,000");
    expect(unmaskedHkd).toContain("HKEX Equity: HK$351,000 (45.0%");
    expect(unmaskedHkd).toContain("Max single-name cap: 20%");
    expect(unmaskedHkd).toContain("0700.HK (35.0%), NVDA (25.0%)");
    expect(unmaskedHkd).toContain(
      "| NVDA | US | HK$195,000 | 25.0% | 31.3% | Protected | OVER CAP |",
    );
  });
});

// ── 2. PortfolioExposureCard Component Interactions & Privacy-Safe Share ─────

describe("PortfolioExposureCard component", () => {
  const concentratedRows: PortfolioExposureRowInput[] = [
    {
      ticker: "0700.HK",
      currency: "HKD",
      marketValueUsd: 34_200,
      marketValueHkd: 266_076,
      unrealizedPnlPct: 12.4,
      stopPrice: 360,
    },
    {
      ticker: "NVDA",
      currency: "USD",
      marketValueUsd: 25_800,
      marketValueHkd: 200_724,
      unrealizedPnlPct: 9.1,
      stopPrice: 132,
    },
    {
      ticker: "MSFT",
      currency: "USD",
      marketValueUsd: 20_000,
      marketValueHkd: 155_600,
      unrealizedPnlPct: 2.5,
      stopPrice: null,
    },
  ];

  const balancedRows: PortfolioExposureRowInput[] = [
    {
      ticker: "0700.HK",
      currency: "HKD",
      marketValueUsd: 25_000,
      marketValueHkd: 194_500,
      unrealizedPnlPct: 8.0,
      stopPrice: 360,
    },
    {
      ticker: "NVDA",
      currency: "USD",
      marketValueUsd: 25_000,
      marketValueHkd: 194_500,
      unrealizedPnlPct: 6.5,
      stopPrice: 132,
    },
    {
      ticker: "MSFT",
      currency: "USD",
      marketValueUsd: 20_000,
      marketValueHkd: 155_600,
      unrealizedPnlPct: 3.1,
      stopPrice: 415,
    },
  ];

  it("renders amber >30% concentration warning, interactive bucket breakdown, Compare Top 2 link, zero al-glass, and privacy-safe Share Health PNG with 2s emerald confirmation", async () => {
    vi.useFakeTimers();

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const downloadSpy = vi
      .spyOn(shareCardExport, "downloadPortfolioHealthShareCardPng")
      .mockResolvedValue(true);

    const { unmount } = render(
      <PortfolioExposureCard
        rows={concentratedRows}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.78}
        unrealizedPnlDisplay={8_450}
        unrealizedPnlPct={9.2}
      />,
    );

    const card = screen.getByTestId("portfolio-exposure-card");
    expect(card).toBeInTheDocument();
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");
    expect(card.className).not.toContain("al-glass");
    expect(card.className).not.toContain("backdrop-blur");
    expect(card.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");

    // Market & Cash Split percentages
    expect(screen.getByTestId("exposure-pct-hkex")).toHaveTextContent("34.2%");
    expect(screen.getByTestId("exposure-pct-us")).toHaveTextContent("45.8%");
    expect(screen.getByTestId("exposure-pct-cash")).toHaveTextContent("20.0%");

    // Concentration warning (>30% single-name cap)
    const warning = screen.getByTestId("exposure-concentration-warning");
    expect(warning).toHaveTextContent(
      "0700.HK 34.2% · Above 30% single-name cap",
    );
    expect(
      screen.queryByTestId("exposure-concentration-balanced"),
    ).not.toBeInTheDocument();

    // Stop Protection Coverage (2 / 3 holdings protected)
    expect(screen.getByTestId("exposure-stop-coverage")).toHaveTextContent(
      "2 / 3 holdings protected",
    );

    // 1-click Compare Top 2 link
    const compareLink = screen.getByTestId("exposure-compare-top2-link");
    expect(compareLink).toHaveTextContent("Compare Top 2");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=NVDA",
    );

    // Interactive bucket hover & focus shows exact bucket breakdown
    fireEvent.mouseEnter(screen.getByTestId("exposure-bucket-hkex"));
    expect(screen.getByTestId("exposure-bucket-detail")).toHaveTextContent(
      "HKEX Equity · $34,200 (34.2%) · 0700.HK",
    );
    fireEvent.mouseLeave(screen.getByTestId("exposure-bucket-hkex"));
    fireEvent.focus(screen.getByTestId("exposure-bucket-us"));
    expect(screen.getByTestId("exposure-bucket-detail")).toHaveTextContent(
      "US Equity · $45,800 (45.8%) · NVDA, MSFT",
    );

    // Hide $ (% only) toggle defaults to true (aria-pressed="true")
    const maskToggle = screen.getByTestId("portfolio-share-mask-toggle");
    expect(maskToggle).toHaveTextContent("Hide $ (% only)");
    expect(maskToggle).toHaveAttribute("aria-pressed", "true");
    expect(maskToggle.closest(".print\\:hidden")).not.toBeNull();

    // Share Health triggers downloadPortfolioHealthShareCardPng with maskBalances: true, plays tick, and flips to emerald "✓ Saved PNG" for 2s
    const shareBtn = screen.getByTestId("portfolio-share-card-btn");
    expect(shareBtn).toHaveTextContent("Share Health");
    expect(shareBtn.closest(".print\\:hidden")).not.toBeNull();

    await act(async () => {
      fireEvent.click(shareBtn);
    });

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(downloadSpy).toHaveBeenCalledTimes(1);
    expect(downloadSpy.mock.calls[0][0]).toMatchObject({
      displayCurrency: "USD",
      maskBalances: true,
      hkexPct: 34.2,
      usPct: 45.8,
      cashPct: 20,
      protectedCount: 2,
      totalHoldingsCount: 3,
    });
    expect(shareBtn).toHaveTextContent("✓ Saved PNG");
    expect(shareBtn.style.backgroundColor).toBe("var(--al-green-bg)");

    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(shareBtn).toHaveTextContent("✓ Saved PNG");

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(shareBtn).toHaveTextContent("Share Health");

    // Toggle Hide $ (% only) off -> aria-pressed="false" -> Share Health sends maskBalances: false
    fireEvent.click(maskToggle);
    expect(maskToggle).toHaveAttribute("aria-pressed", "false");

    await act(async () => {
      fireEvent.click(shareBtn);
    });
    expect(downloadSpy).toHaveBeenCalledTimes(2);
    expect(downloadSpy.mock.calls[1][0].maskBalances).toBe(false);
    expect(shareBtn).toHaveTextContent("✓ Saved PNG");

    // Unmount safely before 2s timer completes
    unmount();
    act(() => {
      vi.advanceTimersByTime(2500);
    });
  });

  it("renders calm Balanced badge when every position is <= 30% and hides Compare Top 2 when only 1 holding exists", () => {
    const { rerender } = render(
      <PortfolioExposureCard
        rows={balancedRows}
        idleCashUsd={30_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.78}
        unrealizedPnlDisplay={4_200}
        unrealizedPnlPct={6.0}
      />,
    );

    expect(
      screen.queryByTestId("exposure-concentration-warning"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("exposure-concentration-balanced"),
    ).toHaveTextContent("Balanced · Max single-name 25.0%");
    expect(screen.getByTestId("exposure-stop-coverage")).toHaveTextContent(
      "3 / 3 holdings protected",
    );
    expect(screen.getByTestId("exposure-compare-top2-link")).toBeInTheDocument();

    // Only 1 holding -> Compare Top 2 link hidden
    rerender(
      <PortfolioExposureCard
        rows={[balancedRows[0]]}
        idleCashUsd={75_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.78}
        unrealizedPnlDisplay={2_000}
        unrealizedPnlPct={8.0}
      />,
    );
    expect(
      screen.queryByTestId("exposure-compare-top2-link"),
    ).not.toBeInTheDocument();
  });

  it("tunes single-name cap live (20% / 25% / 30% / 35%), persists to risk-profile-store, toggles concentration guard & over-cap holding badges, and enforces high-contrast editorial pills", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioExposureCard
        rows={concentratedRows}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.78}
        unrealizedPnlDisplay={8_450}
        unrealizedPnlPct={9.2}
      />,
    );

    // Quick-tuner group renders all 4 presets with 30% active by default
    const tuner = screen.getByTestId("exposure-cap-tuner");
    expect(tuner).toHaveAttribute("role", "group");
    expect(tuner).toHaveAttribute(
      "aria-label",
      "Single-name concentration cap presets",
    );

    const preset20 = screen.getByTestId("exposure-cap-preset-20");
    const preset25 = screen.getByTestId("exposure-cap-preset-25");
    const preset30 = screen.getByTestId("exposure-cap-preset-30");
    const preset35 = screen.getByTestId("exposure-cap-preset-35");

    expect(preset20).toHaveAttribute("aria-pressed", "false");
    expect(preset25).toHaveAttribute("aria-pressed", "false");
    expect(preset30).toHaveAttribute("aria-pressed", "true");
    expect(preset35).toHaveAttribute("aria-pressed", "false");

    // Verify Dark/Light high-contrast solid editorial pills (never .al-chip-btn + data-active)
    expect(preset30.className).not.toContain("al-chip-btn");
    expect(preset30.className).toContain("bg-[#fef9eb]");
    expect(preset30.className).toContain("text-[#7c5a00]");
    expect(preset30.className).toContain("dark:bg-[#241d0c]");
    expect(preset30.className).toContain("dark:text-[#f5d57a]");
    expect(preset20.className).toContain("dark:bg-[#1e293b]");
    expect(preset20.className).toContain("dark:text-slate-300");

    // Verify Hide $ (% only) toggle also uses explicit high-contrast solid brushed-gold classes
    const maskToggle = screen.getByTestId("portfolio-share-mask-toggle");
    expect(maskToggle).toHaveAttribute("aria-pressed", "true");
    expect(maskToggle).toHaveAttribute("data-active", "true");
    expect(maskToggle.className).not.toContain("al-chip-btn");
    expect(maskToggle.className).toContain("bg-[#fef9eb]");
    expect(maskToggle.className).toContain("text-[#7c5a00]");
    expect(maskToggle.className).toContain("dark:bg-[#241d0c]");
    expect(maskToggle.className).toContain("dark:text-[#f5d57a]");

    // At 30% cap: 0700.HK (34.2%) is OVER CAP, NVDA (25.8%) is within cap
    expect(screen.getByTestId("exposure-weight-0700.HK")).toHaveAttribute(
      "data-over-cap",
      "true",
    );
    expect(
      screen.getByTestId("exposure-over-cap-badge-0700.HK"),
    ).toHaveTextContent("OVER CAP");
    expect(screen.getByTestId("exposure-weight-NVDA")).toHaveAttribute(
      "data-over-cap",
      "false",
    );
    expect(
      screen.queryByTestId("exposure-over-cap-badge-NVDA"),
    ).not.toBeInTheDocument();

    // Tighten cap to 20% -> persists to risk-profile-store, plays tick, flags both 0700.HK (34.2%) & NVDA (25.8%)
    fireEvent.click(preset20);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(readPersonalRiskProfile().maxSingleNameCapPct).toBe(20);
    expect(preset20).toHaveAttribute("aria-pressed", "true");
    expect(preset30).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByTestId("exposure-concentration-warning"),
    ).toHaveTextContent(
      "0700.HK 34.2% · Above 20% single-name cap (+1 more)",
    );
    expect(screen.getByTestId("exposure-weight-NVDA")).toHaveAttribute(
      "data-over-cap",
      "true",
    );
    expect(
      screen.getByTestId("exposure-over-cap-badge-NVDA"),
    ).toHaveTextContent("OVER CAP");

    // Relax cap to 35% -> persists 35%, flips banner to Balanced & clears all OVER CAP badges
    fireEvent.click(preset35);
    expect(readPersonalRiskProfile().maxSingleNameCapPct).toBe(35);
    expect(preset35).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.queryByTestId("exposure-concentration-warning"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("exposure-concentration-balanced"),
    ).toHaveTextContent("Balanced · Max single-name 34.2% (≤35% cap)");
    expect(screen.getByTestId("exposure-weight-0700.HK")).toHaveAttribute(
      "data-over-cap",
      "false",
    );
    expect(
      screen.queryByTestId("exposure-over-cap-badge-0700.HK"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("exposure-over-cap-badge-NVDA"),
    ).not.toBeInTheDocument();
  });

  it("copies privacy-respecting Markdown brief via Copy Brief button with clean single-check Copied feedback (no duplicate ✓) and cleans up timer on unmount", async () => {
    vi.useFakeTimers();

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { unmount } = render(
      <PortfolioExposureCard
        rows={concentratedRows}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.78}
        unrealizedPnlDisplay={8_450}
        unrealizedPnlPct={9.2}
      />,
    );

    const copyBtn = screen.getByTestId("exposure-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Brief");
    expect(copyBtn.closest(".print\\:hidden")).not.toBeNull();

    // 1. Default masked mode (Hide $ (% only) ON) -> copies % only Markdown brief
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const maskedMarkdown = copySpy.mock.calls[0][0];
    expect(maskedMarkdown).toContain(
      "# MarketPulse Portfolio Exposure & Concentration Brief",
    );
    expect(maskedMarkdown).toContain("Masked (% only)");
    expect(maskedMarkdown).not.toContain("$");
    expect(maskedMarkdown).toContain("HKEX Equity: 34.2%");
    expect(maskedMarkdown).toContain("2/3 holdings protected (67%)");
    expect(maskedMarkdown).toContain("OVER CAP");

    expect(soundSpy).toHaveBeenCalledWith("tick");
    // Single Lucide <Check /> icon + "Copied" text — NO duplicate literal "✓ "!
    expect(copyBtn.textContent).toBe("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelector("svg")).not.toBeNull();

    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(copyBtn.textContent).toBe("Copied");

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(copyBtn).toHaveTextContent("Copy Brief");

    // 2. Toggle Hide $ (% only) OFF -> copies unmasked Markdown brief with whole-number $ amounts
    const maskToggle = screen.getByTestId("portfolio-share-mask-toggle");
    fireEvent.click(maskToggle);
    expect(maskToggle).toHaveAttribute("aria-pressed", "false");
    expect(maskToggle).toHaveAttribute("data-active", "false");
    expect(maskToggle.className).toContain("dark:bg-[#1e293b]");

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(copySpy).toHaveBeenCalledTimes(2);
    const unmaskedMarkdown = copySpy.mock.calls[1][0];
    expect(unmaskedMarkdown).toContain("Total Equity: $100,000");
    expect(unmaskedMarkdown).toContain("HKEX Equity: $34,200 (34.2%");
    expect(unmaskedMarkdown).toContain("US Equity: $45,800 (45.8%");
    expect(unmaskedMarkdown).toContain("Idle Cash: $20,000 (20.0%)");
    expect(copyBtn.textContent).toBe("Copied");

    // Unmount before 2s confirmation timer expires -> cleans up cleanly
    unmount();
    act(() => {
      vi.advanceTimersByTime(2500);
    });
  });
});

// ── 3. Integration inside PortfolioCopilotPanel ──────────────────────────────

describe("PortfolioExposureCard integration inside PortfolioCopilotPanel", () => {
  it("hides exposure card when portfolio is empty, mounts when holdings exist, updates stop coverage live on Arm Stop, and exports PNG card", async () => {
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-panel-health");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);

    try {
      render(<PortfolioCopilotPanel />);

      // Hidden when empty
      expect(
        screen.queryByTestId("portfolio-exposure-card"),
      ).not.toBeInTheDocument();

      // Load Sample HK/US Portfolio -> Exposure card mounts cleanly
      act(() => {
        loadSampleHkUsPortfolio();
      });

      await waitFor(() => {
        expect(
          screen.getByTestId("portfolio-exposure-card"),
        ).toBeInTheDocument();
      });

      // Initially 3/4 holdings have signal stops (1299.HK has no signal support in our mock);
      // wait for async signal card hydration on slower CI runners before asserting stop coverage.
      await waitFor(() => {
        expect(screen.getByTestId("exposure-stop-coverage")).toHaveTextContent(
          "3 / 4 holdings protected",
        );
      });

      // Arm Stop on 1299.HK -> live updates Stop Coverage to 4 / 4 holdings protected!
      fireEvent.click(screen.getByTestId("portfolio-arm-stop-1299.HK"));
      await waitFor(() => {
        expect(screen.getByTestId("exposure-stop-coverage")).toHaveTextContent(
          "4 / 4 holdings protected",
        );
      });

      // Compare Top 2 link is present with two largest sample holdings
      const compareLink = screen.getByTestId("exposure-compare-top2-link");
      expect(compareLink.getAttribute("href")).toMatch(
        /^\/tickers\?ticker=.+&compare=.+$/,
      );

      // End-to-end Share Health click triggers actual SVG/PNG download + flips to ✓ Saved PNG
      const shareBtn = screen.getByTestId("portfolio-share-card-btn");
      await act(async () => {
        fireEvent.click(shareBtn);
      });
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");

      // Zero al-glass anywhere in PortfolioCopilotPanel
      expect(
        screen.getByTestId("portfolio-copilot-panel").querySelector(".al-glass"),
      ).toBeNull();
    } finally {
      getContextSpy.mockRestore();
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
    }
  });
});
