/**
 * Unit & integration tests for Cycle 82 Track 82B:
 * Idle Cash Yield & Dry Powder Runway Card (`PortfolioIncomeCard.tsx`) on `/portfolio`.
 *
 * Covers:
 * - Pure `computeIdleCashRunway` across HK$ and US$, 0% / 3.8% / 4.5% APY,
 *   daily/monthly/annual yield math, `cashPctOfPortfolio`, and disciplined dry-powder
 *   runway math (`defaultRiskPct` / `8%` stop distance + 25% equity-per-setup cap)
 * - Standalone `PortfolioIncomeCard`: solid Light/Dark `.al-magnetic-card` surface,
 *   ZERO `.al-glass`, `print:hidden`, responsive `min-w-0 max-w-full`, eyebrow &
 *   anti-FOMO anchor, interactive APY preset pills (`Bank 0.5%`, `Futu/IBKR MMF 3.8%`,
 *   `T-Bill 4.5%`) with `playDeskSound("tick")`, slider updates, and reactive risk profile
 * - Live mount inside `PortfolioCopilotPanel`: positioned directly below
 *   `PortfolioRebalanceCard`, switches live between HK$ and US$, reacts to saved
 *   `defaultRiskPct`, and hides cleanly when empty OR when both idle cash balances are 0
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
  buildPassiveIncomeBriefMarkdown,
  CASH_YIELD_PRESETS,
  computeIdleCashRunway,
  computePerHoldingDividendBreakdown,
  computePortfolioDividendReality,
  DEFAULT_CASH_YIELD_PCT,
  getHoldingDividendProfile,
  INCOME_BRIEF_COPY_FEEDBACK_MS,
  PortfolioIncomeCard,
} from "@/components/PortfolioIncomeCard";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  loadSampleHkUsPortfolio,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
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
  },
): SignalCard {
  const { ticker, signal, spot, support, resistance, ...rest } = overrides;
  const currency = ticker.toUpperCase().endsWith(".HK") ? "HKD" : "USD";
  const price_snapshot =
    spot != null ? [{ ticker, price: spot, currency }] : [];
  const techRow: Record<string, unknown> = { ticker };
  if (spot != null) techRow.current_price = spot;
  if (support != null) techRow.support_level = support;
  if (resistance != null) techRow.resistance_level = resistance;

  return {
    id: 1,
    ticker,
    run_id: "run-82b",
    agent_id: 1,
    signal,
    conviction: 4,
    one_line: `${ticker} thesis`,
    key_catalyst: "Earnings momentum",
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
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPortfolioCatalystCache();
  resetPersonalRiskProfile();

  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeCard({
        id: 821,
        ticker: "0700.HK",
        signal: "BULLISH",
        spot: 395,
        support: 365,
        resistance: 445,
      }),
      makeCard({
        id: 822,
        ticker: "NVDA",
        signal: "BULLISH",
        spot: 150,
        support: 135,
        resistance: 180,
      }),
      makeCard({
        id: 823,
        ticker: "MSFT",
        signal: "NEUTRAL",
        spot: 445,
        support: 420,
        resistance: 475,
      }),
      makeCard({
        id: 824,
        ticker: "1299.HK",
        signal: "BULLISH",
        spot: 72,
        support: 65,
        resistance: 84,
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
            change_1d_pct: 1.1,
            change_1w_pct: 2.3,
            volume: 10_000_000,
            error: null,
          },
          {
            ticker: "1299.HK",
            sectors: [],
            price: 72,
            change_1d_pct: 0.7,
            change_1w_pct: 1.5,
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
          change_1w_pct: 4.0,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: [],
          price: 445,
          change_1d_pct: 0.4,
          change_1w_pct: 1.1,
          volume: 15_000_000,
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
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPortfolioCatalystCache();
  resetPersonalRiskProfile();
});

// ── 1. Pure Financial Computation (`computeIdleCashRunway`) ──────────────────

describe("computeIdleCashRunway & CASH_YIELD_PRESETS", () => {
  it("exports the exact 3 institutional APY presets", () => {
    expect(CASH_YIELD_PRESETS).toEqual([
      { id: "bank", label: "Bank 0.5%", apyPct: 0.5 },
      { id: "mmf", label: "Futu/IBKR MMF 3.8%", apyPct: 3.8 },
      { id: "tbill", label: "T-Bill 4.5%", apyPct: 4.5 },
    ]);
    expect(DEFAULT_CASH_YIELD_PCT).toBe(3.8);
  });

  it("computes exact HK$ and US$ idle cash totals, 0% vs 3.8% vs 4.5% APY yields, and dry-powder runway", () => {
    // HKD mode: $12,000 USD * 7.80 + HK$120,000 = HK$213,600
    // Total equity = HK$406,857 -> cashPct = 52.5%
    // At 1.0% risk, 8% stop -> ticket = 406,857 * 0.01 / 0.08 = 50,857.13 (12.5% of equity, uncapped)
    // runwaySetups = Math.floor(213,600 / 50,857.125) = 4 full setups!
    const hkdMmf = computeIdleCashRunway({
      idleCashUsd: 12_000,
      idleCashHkd: 120_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      annualYieldPct: 3.8,
      totalPortfolioEquityDisplay: 406_857,
      defaultRiskPct: 1.0,
    });

    expect(hkdMmf).toMatchObject({
      displayCurrency: "HKD",
      displayPrefix: "HK$",
      idleCashDisplay: 213_600,
      annualYieldPct: 3.8,
      annualYieldDisplay: 8_116.8, // 213,600 * 0.038
      monthlyYieldDisplay: 676.4, // 8,116.8 / 12
      dailyYieldDisplay: 22.24, // 8,116.8 / 365
      cashPctOfPortfolio: 52.5,
      defaultRiskPct: 1.0,
      avgStopDistancePct: 8,
      typicalTicketDisplay: 50_857.13,
      typicalTicketCapped: false,
      runwaySetups: 4,
    });

    // 0% APY produces strictly zero yield while preserving reserve & runway
    const hkdZero = computeIdleCashRunway({
      idleCashUsd: 12_000,
      idleCashHkd: 120_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      annualYieldPct: 0,
      totalPortfolioEquityDisplay: 406_857,
      defaultRiskPct: 1.0,
    });
    expect(hkdZero.annualYieldDisplay).toBe(0);
    expect(hkdZero.monthlyYieldDisplay).toBe(0);
    expect(hkdZero.dailyYieldDisplay).toBe(0);
    expect(hkdZero.runwaySetups).toBe(4);

    // USD mode at 4.5% T-Bill APY: $20,000 USD + HK$78,000 / 7.8 = $30,000 USD
    // Equity $100,000 -> 30.0% cash; 0.5% risk @ 8% stop -> ticket = $6,250 -> 4 full setups!
    const usdTbill = computeIdleCashRunway({
      idleCashUsd: 20_000,
      idleCashHkd: 78_000,
      displayCurrency: "USD",
      fxRate: 7.8,
      annualYieldPct: 4.5,
      totalPortfolioEquityDisplay: 100_000,
      defaultRiskPct: 0.5,
    });

    expect(usdTbill).toMatchObject({
      displayCurrency: "USD",
      displayPrefix: "US$",
      idleCashDisplay: 30_000,
      annualYieldDisplay: 1_350, // 30,000 * 0.045
      monthlyYieldDisplay: 112.5, // 1,350 / 12
      dailyYieldDisplay: 3.7, // 1,350 / 365 = 3.6986 -> 3.70
      cashPctOfPortfolio: 30.0,
      typicalTicketDisplay: 6_250,
      typicalTicketCapped: false,
      runwaySetups: 4,
    });
  });

  it("caps position ticket at 25% of portfolio equity when risk/stop exceeds 25%, and handles zero cash cleanly", () => {
    // 3.0% risk / 8% stop = 37.5% uncapped -> capped at 25% of $100,000 = $25,000/setup
    // With $60,000 idle cash -> Math.floor(60,000 / 25,000) = 2 full setups!
    const capped = computeIdleCashRunway({
      idleCashUsd: 60_000,
      idleCashHkd: 0,
      displayCurrency: "USD",
      fxRate: 7.78,
      annualYieldPct: 3.8,
      totalPortfolioEquityDisplay: 100_000,
      defaultRiskPct: 3.0,
      avgStopDistancePct: 8,
    });

    expect(capped.typicalTicketDisplay).toBe(25_000);
    expect(capped.typicalTicketCapped).toBe(true);
    expect(capped.runwaySetups).toBe(2);

    // Zero cash returns clean zeros with no NaN / Infinity
    const emptyCash = computeIdleCashRunway({
      idleCashUsd: 0,
      idleCashHkd: 0,
      displayCurrency: "HKD",
      fxRate: 7.78,
      annualYieldPct: 3.8,
      totalPortfolioEquityDisplay: 300_000,
      defaultRiskPct: 1.0,
    });

    expect(emptyCash.idleCashDisplay).toBe(0);
    expect(emptyCash.annualYieldDisplay).toBe(0);
    expect(emptyCash.monthlyYieldDisplay).toBe(0);
    expect(emptyCash.cashPctOfPortfolio).toBe(0);
    expect(emptyCash.runwaySetups).toBe(0);
  });
});

// ── 2. Standalone PortfolioIncomeCard Component Tests ────────────────────────

describe("PortfolioIncomeCard component", () => {
  it("renders Calm-Luxury .al-magnetic-card surface (zero .al-glass, print:hidden, mobile-safe), updates on presets & slider with tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    // Match prompt headline figures: HK$214,039 reserve (52.5% of HK$407,693 book) at 3.8% -> +HK$8,133 / yr, ≈ HK$678 / mo
    render(
      <PortfolioIncomeCard
        idleCashUsd={0}
        idleCashHkd={214_039}
        displayCurrency="HKD"
        fxRate={7.78}
        totalPortfolioEquityDisplay={407_693}
      />,
    );

    const card = screen.getByTestId("portfolio-income-card");
    expect(card).toBeInTheDocument();

    // Solid opaque Light/Dark .al-magnetic-card, print:hidden, responsive 390px safe, ZERO .al-glass!
    expect(card.className).toContain("al-magnetic-card");
    expect(card.className).toContain("print:hidden");
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");
    expect(card.className).not.toContain("al-glass");
    expect(card.className).not.toContain("backdrop-blur");
    expect(card.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");

    // Eyebrow & anti-FOMO psychological anchor
    expect(card).toHaveTextContent(
      "PATIENCE PAYS · IDLE CASH YIELD & DRY POWDER RUNWAY",
    );
    expect(screen.getByTestId("portfolio-income-anchor")).toHaveTextContent(
      "Waiting for A+ pullbacks isn't wasted time — your dry powder earns steady monthly yield while protecting capital.",
    );

    // Default 3.8% APY KPIs
    expect(screen.getByTestId("portfolio-cash-yield-readout")).toHaveTextContent(
      "3.8% APY",
    );
    expect(
      (screen.getByTestId("portfolio-cash-yield-slider") as HTMLInputElement)
        .value,
    ).toBe("3.8");
    expect(screen.getByTestId("portfolio-income-kpi-annual")).toHaveTextContent(
      "+HK$8,133 / yr",
    );
    expect(screen.getByTestId("portfolio-income-kpi-monthly")).toHaveTextContent(
      "≈ HK$678 / mo",
    );
    expect(screen.getByTestId("portfolio-income-kpi-reserve")).toHaveTextContent(
      "HK$214,039",
    );
    expect(screen.getByTestId("portfolio-income-kpi-cash-pct")).toHaveTextContent(
      "52.5% of book",
    );
    expect(screen.getByTestId("portfolio-income-kpi-runway")).toHaveTextContent(
      "4 full setups",
    );

    // Click "Bank 0.5%" preset -> updates slider + yield & plays desk "tick" sound
    fireEvent.click(screen.getByTestId("portfolio-cash-yield-preset-bank"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("portfolio-cash-yield-readout")).toHaveTextContent(
      "0.5% APY",
    );
    expect(screen.getByTestId("portfolio-income-kpi-annual")).toHaveTextContent(
      "+HK$1,070 / yr",
    );
    expect(screen.getByTestId("portfolio-income-kpi-monthly")).toHaveTextContent(
      "≈ HK$89 / mo",
    );

    // Click "T-Bill 4.5%" preset -> updates slider + yield & plays desk "tick" sound
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("portfolio-cash-yield-preset-tbill"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("portfolio-cash-yield-readout")).toHaveTextContent(
      "4.5% APY",
    );
    expect(screen.getByTestId("portfolio-income-kpi-annual")).toHaveTextContent(
      "+HK$9,632 / yr",
    );
    expect(screen.getByTestId("portfolio-income-kpi-monthly")).toHaveTextContent(
      "≈ HK$803 / mo",
    );

    // Drag APY slider to 0.0% -> yields drop to HK$0 / yr
    const slider = screen.getByTestId("portfolio-cash-yield-slider");
    fireEvent.change(slider, { target: { value: "0" } });
    expect(screen.getByTestId("portfolio-cash-yield-readout")).toHaveTextContent(
      "0.0% APY",
    );
    expect(screen.getByTestId("portfolio-income-kpi-annual")).toHaveTextContent(
      "HK$0 / yr",
    );

    // Drag APY slider to 5.5% max -> updates cleanly
    fireEvent.change(slider, { target: { value: "5.5" } });
    expect(screen.getByTestId("portfolio-cash-yield-readout")).toHaveTextContent(
      "5.5% APY",
    );
    expect(screen.getByTestId("portfolio-income-kpi-annual")).toHaveTextContent(
      "+HK$11,772 / yr",
    );
  });

  it("returns null when both idleCashUsd and idleCashHkd are 0", () => {
    const { container } = render(
      <PortfolioIncomeCard
        idleCashUsd={0}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.78}
        totalPortfolioEquityDisplay={50_000}
      />,
    );
    expect(container.firstChild).toBeNull();
  });
});

// ── 3. Integration Inside PortfolioCopilotPanel ──────────────────────────────

describe("PortfolioIncomeCard integration inside PortfolioCopilotPanel", () => {
  it("mounts directly below PortfolioRebalanceCard when idle cash > 0, reacts to HK$/US$ toggle & saved risk profile, and hides when both idle cash balances are 0", async () => {
    render(<PortfolioCopilotPanel />);

    // Hidden when portfolio is empty
    expect(
      screen.queryByTestId("portfolio-income-card"),
    ).not.toBeInTheDocument();

    // Load Sample HK/US Portfolio (has $12,000 USD + HK$120,000 HKD idle cash)
    act(() => {
      loadSampleHkUsPortfolio();
    });

    const rebalanceCard = await screen.findByTestId("portfolio-rebalance-card");
    const incomeCard = await screen.findByTestId("portfolio-income-card");
    const stressCard = await screen.findByTestId("portfolio-stress-simulator");

    // Verify exact DOM order: PortfolioRebalanceCard -> PortfolioIncomeCard -> PortfolioStressSimulator
    expect(
      rebalanceCard.compareDocumentPosition(incomeCard) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      incomeCard.compareDocumentPosition(stressCard) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Wait for live quotes & FX (7.78) to settle: HK$120,000 + $12,000 * 7.78 = HK$213,360
    await waitFor(() => {
      expect(
        screen.getByTestId("portfolio-income-kpi-reserve"),
      ).toHaveTextContent("HK$213,360");
    });

    // Toggle HK$ -> US$ display currency updates reserve & yield cleanly to US$
    fireEvent.click(screen.getByTestId("portfolio-currency-toggle"));
    expect(
      screen.getByTestId("portfolio-income-kpi-reserve").textContent,
    ).toMatch(/^US\$/);
    expect(
      screen.getByTestId("portfolio-income-kpi-annual").textContent,
    ).toMatch(/^\+US\$/);

    // Updating saved personal risk profile (1.0% -> 0.5%) doubles setup runway live!
    const runwayBefore =
      screen.getByTestId("portfolio-income-kpi-runway").textContent;
    act(() => {
      savePersonalRiskProfile({ defaultRiskPct: 0.5 });
    });
    expect(screen.getByTestId("portfolio-income-kpi-ticket")).toHaveTextContent(
      "0.5% risk",
    );
    expect(
      screen.getByTestId("portfolio-income-kpi-runway").textContent,
    ).not.toBe(runwayBefore);

    // Zeroing both idle cash balances hides PortfolioIncomeCard cleanly while holdings remain!
    act(() => {
      setPortfolioIdleCash({ idleCashUsd: 0, idleCashHkd: 0 });
    });
    expect(
      screen.queryByTestId("portfolio-income-card"),
    ).not.toBeInTheDocument();

    // Adding a holding with zero idle cash stays hidden, then adding HKD idle cash shows it again
    await act(async () => {
      upsertPortfolioHolding({
        ticker: "AAPL",
        shares: 10,
        avgCost: 210,
        currency: "USD",
      });
    });
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-AAPL")).toBeInTheDocument();
    });
    expect(
      screen.queryByTestId("portfolio-income-card"),
    ).not.toBeInTheDocument();

    await act(async () => {
      setPortfolioIdleCash({ idleCashHkd: 80_000 });
    });
    expect(screen.getByTestId("portfolio-income-card")).toBeInTheDocument();
    expect(
      screen.getByTestId("portfolio-income-kpi-reserve"),
    ).toHaveTextContent("US$10,283"); // HK$80,000 / 7.78
  });
});

// ── 4. Cycle 96B: HK/US Dividend & Tax Reality Engine ────────────────────────

describe("HK/US Dividend & Tax Reality Engine (Cycle 96B)", () => {
  it("resolves canonical US 30% WHT, HK local 0%, H-Share 10%, non-dividend growth, and unknown fallback profiles", () => {
    // US equities: 30% W-8BEN withholding
    expect(getHoldingDividendProfile("NVDA", "USD")).toEqual({
      estYieldPct: 0.03,
      jurisdiction: "us_30",
      withholdingRatePct: 30,
    });
    expect(getHoldingDividendProfile("msft", "USD")).toEqual({
      estYieldPct: 0.75,
      jurisdiction: "us_30",
      withholdingRatePct: 30,
    });
    expect(getHoldingDividendProfile("JPM", "USD")).toEqual({
      estYieldPct: 2.2,
      jurisdiction: "us_30",
      withholdingRatePct: 30,
    });
    expect(getHoldingDividendProfile("XOM", "USD")).toEqual({
      estYieldPct: 3.3,
      jurisdiction: "us_30",
      withholdingRatePct: 30,
    });

    // HKEX local & Cayman-exempt blue chips: 0% HK dividend tax (including 3-digit normalization)
    expect(getHoldingDividendProfile("0005.HK", "HKD")).toEqual({
      estYieldPct: 5.8,
      jurisdiction: "hk_local_0",
      withholdingRatePct: 0,
    });
    expect(getHoldingDividendProfile("1299.HK", "HKD")).toEqual({
      estYieldPct: 2.7,
      jurisdiction: "hk_local_0",
      withholdingRatePct: 0,
    });
    expect(getHoldingDividendProfile("700.hk", "HKD")).toEqual({
      estYieldPct: 1.0,
      jurisdiction: "hk_local_0",
      withholdingRatePct: 0,
    });
    expect(getHoldingDividendProfile("9988.HK", "HKD")).toEqual({
      estYieldPct: 1.2,
      jurisdiction: "hk_local_0",
      withholdingRatePct: 0,
    });

    // HKEX H-Share / Mainland China-domiciled: 10% PRC Enterprise Income Tax WHT
    expect(getHoldingDividendProfile("0941.HK", "HKD")).toEqual({
      estYieldPct: 6.4,
      jurisdiction: "hk_hshare_10",
      withholdingRatePct: 10,
    });
    expect(getHoldingDividendProfile("1398.HK", "HKD")).toEqual({
      estYieldPct: 6.8,
      jurisdiction: "hk_hshare_10",
      withholdingRatePct: 10,
    });
    expect(getHoldingDividendProfile("2318.HK", "HKD")).toEqual({
      estYieldPct: 5.5,
      jurisdiction: "hk_hshare_10",
      withholdingRatePct: 10,
    });

    // Non-dividend growth equities
    expect(getHoldingDividendProfile("TSLA", "USD")).toEqual({
      estYieldPct: 0,
      jurisdiction: "us_30",
      withholdingRatePct: 30,
    });
    expect(getHoldingDividendProfile("AMZN", "USD")).toEqual({
      estYieldPct: 0,
      jurisdiction: "us_30",
      withholdingRatePct: 30,
    });
    expect(getHoldingDividendProfile("META", "USD")).toEqual({
      estYieldPct: 0,
      jurisdiction: "us_30",
      withholdingRatePct: 30,
    });

    // Unknown fallbacks: 1.2% HKEX local 0% vs 0.5% US 30%
    expect(getHoldingDividendProfile("9997.HK", "HKD")).toEqual({
      estYieldPct: 1.2,
      jurisdiction: "hk_local_0",
      withholdingRatePct: 0,
    });
    expect(getHoldingDividendProfile("ACME", "USD")).toEqual({
      estYieldPct: 0.5,
      jurisdiction: "us_30",
      withholdingRatePct: 30,
    });
  });

  it("computes exact 30% US WHT vs 0% HK local vs 10% H-share tax reality and toggles applyHkResidentTax ON/OFF cleanly", () => {
    const mixedHoldings = [
      // US 30% WHT: 100,000 * 2.2% = 2,200 gross -> 660 tax
      { ticker: "JPM", valueDisplay: 100_000, currency: "USD" as const },
      // HK local 0%: 100,000 * 5.8% = 5,800 gross -> 0 tax
      { ticker: "0005.HK", valueDisplay: 100_000, currency: "HKD" as const },
      // HK H-share 10%: 100,000 * 6.4% = 6,400 gross -> 640 tax
      { ticker: "0941.HK", valueDisplay: 100_000, currency: "HKD" as const },
      // Non-dividend US growth: 0 gross
      { ticker: "TSLA", valueDisplay: 50_000, currency: "USD" as const },
    ];

    const withHkTax = computePortfolioDividendReality(
      mixedHoldings,
      6_000,
      true,
    );
    expect(withHkTax).toEqual({
      grossAnnualDividendsDisplay: 14_400,
      estTaxWithheldDisplay: 1_300,
      netAnnualDividendsDisplay: 13_100,
      effectiveTaxRatePct: 9.0,
      combinedNetAnnualIncomeDisplay: 19_100,
      combinedNetMonthlyIncomeDisplay: 1_591.67,
      usDividendsGrossDisplay: 2_200,
      hkDividendsGrossDisplay: 12_200,
    });

    const preTax = computePortfolioDividendReality(mixedHoldings, 6_000, false);
    expect(preTax).toEqual({
      grossAnnualDividendsDisplay: 14_400,
      estTaxWithheldDisplay: 0,
      netAnnualDividendsDisplay: 14_400,
      effectiveTaxRatePct: 0,
      combinedNetAnnualIncomeDisplay: 20_400,
      combinedNetMonthlyIncomeDisplay: 1_700,
      usDividendsGrossDisplay: 2_200,
      hkDividendsGrossDisplay: 12_200,
    });

    // Zero-dividend holdings only: dividend fields are 0 while combined equals idle cash interest
    const zeroDiv = computePortfolioDividendReality(
      [
        { ticker: "TSLA", valueDisplay: 50_000, currency: "USD" },
        { ticker: "AMZN", valueDisplay: 40_000, currency: "USD" },
      ],
      3_600,
      true,
    );
    expect(zeroDiv).toEqual({
      grossAnnualDividendsDisplay: 0,
      estTaxWithheldDisplay: 0,
      netAnnualDividendsDisplay: 0,
      effectiveTaxRatePct: 0,
      combinedNetAnnualIncomeDisplay: 3_600,
      combinedNetMonthlyIncomeDisplay: 300,
      usDividendsGrossDisplay: 0,
      hkDividendsGrossDisplay: 0,
    });
  });

  it("renders solid income-dividend-tax-strip inside PortfolioIncomeCard with high-contrast dark gold toggle, tick audio, APY slider sync, and zero .al-glass", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    // Idle cash HK$200,000 @ 3.8% default = HK$7,600 / yr
    // MSFT HK$200,000 @ 0.75% = HK$1,500 gross (-30% US WHT = -HK$450 -> HK$1,050 net)
    // 1299.HK HK$100,000 @ 2.7% = HK$2,700 gross (0% HK local -> HK$2,700 net)
    // Total: gross HK$4,200, tax HK$450, net HK$3,750; combined HK$11,350 / yr, ≈ HK$946 / mo
    const { rerender } = render(
      <PortfolioIncomeCard
        idleCashUsd={0}
        idleCashHkd={200_000}
        displayCurrency="HKD"
        fxRate={7.78}
        totalPortfolioEquityDisplay={500_000}
        holdings={[
          { ticker: "MSFT", valueDisplay: 200_000, currency: "USD" },
          { ticker: "1299.HK", valueDisplay: 100_000, currency: "HKD" },
        ]}
      />,
    );

    const card = screen.getByTestId("portfolio-income-card");
    const strip = screen.getByTestId("income-dividend-tax-strip");
    expect(strip).toBeInTheDocument();
    expect(strip.className).not.toContain("al-glass");
    expect(strip.className).not.toContain("backdrop-blur");
    expect(card.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");

    // High-contrast brushed-gold active styling in Light & Dark mode + print:hidden + aria-pressed
    const toggle = screen.getByTestId("income-tax-mode-toggle");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(toggle).toHaveTextContent("HK Resident Tax (30% US / 0% HK)");
    expect(toggle.className).toContain("print:hidden");
    expect(toggle.className).toContain("border-[var(--al-gold)]");
    expect(toggle.className).toContain("bg-[#fef9eb]");
    expect(toggle.className).toContain("text-[#7c5a00]");
    expect(toggle.className).toContain("dark:bg-[#241d0c]");
    expect(toggle.className).toContain("dark:text-[#f5d57a]");

    // Initial tax-adjusted KPIs & footnote
    expect(screen.getByTestId("income-dividend-net-annual")).toHaveTextContent(
      "+HK$3,750 / yr",
    );
    expect(screen.getByTestId("income-dividend-tax-caption")).toHaveTextContent(
      "Gross HK$4,200 · -HK$450 (-30% US WHT)",
    );
    expect(screen.getByTestId("income-combined-annual")).toHaveTextContent(
      "+HK$11,350 / yr",
    );
    expect(screen.getByTestId("income-combined-monthly")).toHaveTextContent(
      "≈ HK$946 / mo",
    );
    expect(
      screen.getByTestId("income-dividend-tax-footnote"),
    ).toHaveTextContent(
      "Illustrative trailing yield estimates; US stocks apply 30% W-8BEN withholding vs 0% HK local / 10% H-share.",
    );

    // Toggle HK Resident Tax OFF -> plays desk "tick", shows gross pre-tax & raises combined totals
    fireEvent.click(toggle);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("income-dividend-net-annual")).toHaveTextContent(
      "+HK$4,200 / yr",
    );
    expect(screen.getByTestId("income-dividend-tax-caption")).toHaveTextContent(
      "Gross pre-tax",
    );
    expect(screen.getByTestId("income-combined-annual")).toHaveTextContent(
      "+HK$11,800 / yr",
    );
    expect(screen.getByTestId("income-combined-monthly")).toHaveTextContent(
      "≈ HK$983 / mo",
    );

    // Toggle back ON & adjust idle cash APY slider -> combined annual/monthly updates live
    soundSpy.mockClear();
    fireEvent.click(toggle);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-pressed", "true");

    const slider = screen.getByTestId("portfolio-cash-yield-slider");
    fireEvent.change(slider, { target: { value: "5.0" } });
    // Idle cash yield = HK$200,000 * 5.0% = HK$10,000 -> combined = HK$13,750 / yr, ≈ HK$1,146 / mo
    expect(screen.getByTestId("income-combined-annual")).toHaveTextContent(
      "+HK$13,750 / yr",
    );
    expect(screen.getByTestId("income-combined-monthly")).toHaveTextContent(
      "≈ HK$1,146 / mo",
    );

    // Non-dividend holdings only -> hides dividend strip while keeping idle cash card mounted
    rerender(
      <PortfolioIncomeCard
        idleCashUsd={0}
        idleCashHkd={200_000}
        displayCurrency="HKD"
        fxRate={7.78}
        totalPortfolioEquityDisplay={250_000}
        holdings={[{ ticker: "TSLA", valueDisplay: 50_000, currency: "USD" }]}
      />,
    );
    expect(screen.getByTestId("portfolio-income-card")).toBeInTheDocument();
    expect(
      screen.queryByTestId("income-dividend-tax-strip"),
    ).not.toBeInTheDocument();
  });

  it("mounts income-dividend-tax-strip inside PortfolioCopilotPanel with sample holdings + idle cash and hides cleanly when idle cash is 0", async () => {
    render(<PortfolioCopilotPanel />);

    expect(
      screen.queryByTestId("income-dividend-tax-strip"),
    ).not.toBeInTheDocument();

    act(() => {
      loadSampleHkUsPortfolio();
    });

    const strip = await screen.findByTestId("income-dividend-tax-strip");
    expect(strip).toBeInTheDocument();

    // Sample portfolio has 0700.HK, 1299.HK (0% HK local) + NVDA, MSFT (30% US WHT)
    await waitFor(() => {
      expect(
        screen.getByTestId("income-dividend-tax-caption"),
      ).toHaveTextContent("-30% US WHT");
    });

    const netBeforeToggle = screen.getByTestId(
      "income-dividend-net-annual",
    ).textContent;
    fireEvent.click(screen.getByTestId("income-tax-mode-toggle"));
    expect(screen.getByTestId("income-dividend-tax-caption")).toHaveTextContent(
      "Gross pre-tax",
    );
    expect(
      screen.getByTestId("income-dividend-net-annual").textContent,
    ).not.toBe(netBeforeToggle);

    // Switching display currency HK$ -> US$ updates dividend & combined passive figures cleanly to US$
    fireEvent.click(screen.getByTestId("portfolio-currency-toggle"));
    expect(
      screen.getByTestId("income-dividend-net-annual").textContent,
    ).toMatch(/^\+US\$/);
    expect(screen.getByTestId("income-combined-annual").textContent).toMatch(
      /^\+US\$/,
    );

    // Zeroing both idle cash balances still hides PortfolioIncomeCard & dividend strip cleanly
    act(() => {
      setPortfolioIdleCash({ idleCashUsd: 0, idleCashHkd: 0 });
    });
    expect(
      screen.queryByTestId("portfolio-income-card"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("income-dividend-tax-strip"),
    ).not.toBeInTheDocument();
  });
});

// ── 5. Cycle 102B: Expandable Per-Holding Ledger & 1-Click Copy Income Brief ─

describe("Cycle 102B: Per-Holding Dividend & Tax Jurisdiction Ledger + Copy Income Brief", () => {
  it("computes ranked computePerHoldingDividendBreakdown across 0% HK Local, 10% H-Share, 30% US W-8BEN, tax-off mode, tie-breaking, and invalid entries", () => {
    const holdings = [
      // 30% US W-8BEN: 100,000 * 2.2% = 2,200 gross -> 660 WHT -> 1,540 net (tax ON) / 2,200 (tax OFF)
      { ticker: "jpm", valueDisplay: 100_000, currency: "USD" as const },
      // 0% HK Local: 180,000 * 1.0% = 1,800 gross -> 0 WHT -> 1,800 net
      { ticker: "700.hk", valueDisplay: 180_000, currency: "HKD" as const },
      // 10% H-Share: 100,000 * 6.4% = 6,400 gross -> 640 WHT -> 5,760 net
      { ticker: "0941.HK", valueDisplay: 100_000, currency: "HKD" as const },
      // 0% HK Local: 100,000 * 5.8% = 5,800 gross -> 0 WHT -> 5,800 net
      { ticker: "0005.HK", valueDisplay: 100_000, currency: "HKD" as const },
      // Two zero-yield holdings to verify alphabetical ticker tie-breaker (AMZN before TSLA)
      { ticker: "TSLA", valueDisplay: 50_000, currency: "USD" as const },
      { ticker: "AMZN", valueDisplay: 50_000, currency: "USD" as const },
      // Invalid zero/negative/blank entries should be ignored cleanly
      { ticker: "NVDA", valueDisplay: 0, currency: "USD" as const },
      { ticker: "   ", valueDisplay: 10_000, currency: "USD" as const },
    ];

    const taxOn = computePerHoldingDividendBreakdown(holdings, true);
    expect(taxOn.map((item) => item.ticker)).toEqual([
      "0005.HK", // 5,800 net
      "0941.HK", // 5,760 net
      "0700.HK", // 1,800 net
      "JPM", // 1,540 net
      "AMZN", // 0 net (tie -> alphabetical)
      "TSLA", // 0 net
    ]);

    expect(taxOn[0]).toEqual({
      ticker: "0005.HK",
      valueDisplay: 100_000,
      estYieldPct: 5.8,
      jurisdiction: "hk_local_0",
      jurisdictionLabel: "HK Local (0%)",
      withholdingRatePct: 0,
      grossAnnualDisplay: 5_800,
      taxWithheldDisplay: 0,
      netAnnualDisplay: 5_800,
    });

    expect(taxOn[1]).toEqual({
      ticker: "0941.HK",
      valueDisplay: 100_000,
      estYieldPct: 6.4,
      jurisdiction: "hk_hshare_10",
      jurisdictionLabel: "H-Share (10%)",
      withholdingRatePct: 10,
      grossAnnualDisplay: 6_400,
      taxWithheldDisplay: 640,
      netAnnualDisplay: 5_760,
    });

    expect(taxOn[3]).toEqual({
      ticker: "JPM",
      valueDisplay: 100_000,
      estYieldPct: 2.2,
      jurisdiction: "us_30",
      jurisdictionLabel: "US W-8BEN (30%)",
      withholdingRatePct: 30,
      grossAnnualDisplay: 2_200,
      taxWithheldDisplay: 660,
      netAnnualDisplay: 1_540,
    });

    // Tax OFF: withholding drops to 0 and rankings reorder dynamically (0941.HK > 0005.HK > JPM > 0700.HK)
    const taxOff = computePerHoldingDividendBreakdown(holdings, false);
    expect(taxOff.map((item) => item.ticker)).toEqual([
      "0941.HK", // 6,400 gross
      "0005.HK", // 5,800 gross
      "JPM", // 2,200 gross (now beats 0700.HK!)
      "0700.HK", // 1,800 gross
      "AMZN",
      "TSLA",
    ]);
    for (const row of taxOff) {
      expect(row.withholdingRatePct).toBe(0);
      expect(row.taxWithheldDisplay).toBe(0);
      expect(row.netAnnualDisplay).toBe(row.grossAnnualDisplay);
    }
    expect(taxOff.find((r) => r.ticker === "JPM")?.jurisdictionLabel).toBe(
      "US W-8BEN (30%)",
    );
  });

  it("builds a complete Markdown passive-income brief with Idle Cash MMF Yield, Dividend Cashflow, and per-holding table (HKD tax-ON, USD tax-OFF, and empty holdings)", () => {
    const holdings = [
      { ticker: "0005.HK", valueDisplay: 100_000, currency: "HKD" as const },
      { ticker: "0941.HK", valueDisplay: 100_000, currency: "HKD" as const },
      { ticker: "JPM", valueDisplay: 100_000, currency: "USD" as const },
    ];
    const runway = computeIdleCashRunway({
      idleCashUsd: 12_000,
      idleCashHkd: 120_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      annualYieldPct: 3.8,
      totalPortfolioEquityDisplay: 513_600,
      defaultRiskPct: 1.0,
    });
    const dividendSummary = computePortfolioDividendReality(
      holdings,
      runway.annualYieldDisplay,
      true,
    );
    const perHoldingBreakdown = computePerHoldingDividendBreakdown(
      holdings,
      true,
    );

    const mdHkd = buildPassiveIncomeBriefMarkdown({
      runway,
      dividendSummary,
      perHoldingBreakdown,
      applyTaxReality: true,
      displayCurrency: "HKD",
    });

    expect(mdHkd).toContain(
      "# MarketPulse Passive Income & Dry-Powder Cashflow Brief",
    );
    expect(mdHkd).toContain("3.8% APY");
    expect(mdHkd).toContain("+HK$8,117 / yr");
    expect(mdHkd).toContain("≈ HK$676 / mo");
    expect(mdHkd).toContain("3 full setups");
    expect(mdHkd).toContain("+HK$14,400 / yr");
    expect(mdHkd).toContain("-HK$1,300 / yr (9.0% effective WHT)");
    expect(mdHkd).toContain("+HK$13,100 / yr");
    expect(mdHkd).toContain("+HK$21,217 / yr");
    expect(mdHkd).toContain("≈ HK$1,768 / mo");
    expect(mdHkd).toContain(
      "| Ticker | Est. Yield | Tax Jurisdiction | Net Annual Dividend |",
    );
    expect(mdHkd).toContain("| 0005.HK | 5.8% | HK Local (0%) | +HK$5,800 / yr |");
    expect(mdHkd).toContain("| 0941.HK | 6.4% | H-Share (10%) | +HK$5,760 / yr |");
    expect(mdHkd).toContain("| JPM | 2.2% | US W-8BEN (30%) | +HK$1,540 / yr |");

    // USD mode with tax OFF + empty holdings fallback
    const usdRunway = computeIdleCashRunway({
      idleCashUsd: 25_000,
      idleCashHkd: 0,
      displayCurrency: "USD",
      fxRate: 7.8,
      annualYieldPct: 4.5,
      totalPortfolioEquityDisplay: 100_000,
      defaultRiskPct: 1.0,
    });
    const usdDivEmpty = computePortfolioDividendReality(
      [],
      usdRunway.annualYieldDisplay,
      false,
    );
    const mdUsdEmpty = buildPassiveIncomeBriefMarkdown({
      runway: usdRunway,
      dividendSummary: usdDivEmpty,
      perHoldingBreakdown: [],
      applyTaxReality: false,
      displayCurrency: "USD",
    });

    expect(mdUsdEmpty).toContain("Display Currency:** USD (US$)");
    expect(mdUsdEmpty).toContain("Tax off — gross pre-tax");
    expect(mdUsdEmpty).toContain("4.5% APY");
    expect(mdUsdEmpty).toContain("+US$1,125 / yr");
    expect(mdUsdEmpty).toContain(
      "_No equity holdings included — idle cash yield only._",
    );
  });

  it("renders collapsed per-holding dividend & tax ledger by default, toggles open/closed with tick audio, displays solid jurisdiction pills, and switches pills to Tax off when tax mode is OFF", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioIncomeCard
        idleCashUsd={0}
        idleCashHkd={200_000}
        displayCurrency="HKD"
        fxRate={7.78}
        totalPortfolioEquityDisplay={550_000}
        holdings={[
          { ticker: "JPM", valueDisplay: 100_000, currency: "USD" },
          { ticker: "0005.HK", valueDisplay: 100_000, currency: "HKD" },
          { ticker: "0941.HK", valueDisplay: 100_000, currency: "HKD" },
        ]}
      />,
    );

    const toggle = screen.getByTestId("income-holding-breakdown-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByTestId("income-holding-breakdown-list"),
    ).not.toBeInTheDocument();

    // Expand ledger
    fireEvent.click(toggle);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    const list = screen.getByTestId("income-holding-breakdown-list");
    expect(list).toBeInTheDocument();
    expect(list.className).toContain("bg-white");
    expect(list.className).toContain("dark:bg-[#161e2e]");
    expect(list.className).toContain("border");
    expect(list.className).toContain("rounded-xl");
    expect(list.className).not.toContain("al-glass");

    // Verify descending net-dividend order: 0005.HK (5,800) -> 0941.HK (5,760) -> JPM (1,540)
    const renderedRows = list.querySelectorAll("li[data-testid^='income-holding-row-']");
    expect(Array.from(renderedRows).map((el) => el.getAttribute("data-testid"))).toEqual([
      "income-holding-row-0005.HK",
      "income-holding-row-0941.HK",
      "income-holding-row-JPM",
    ]);

    // Verify exact Tax Jurisdiction pill copy & Light/Dark color classes
    const hkPill = screen.getByTestId("income-holding-jurisdiction-0005.HK");
    expect(hkPill).toHaveTextContent("0% HK Local");
    expect(hkPill.className).toContain("bg-emerald-50");
    expect(hkPill.className).toContain("dark:bg-emerald-950");

    const hsharePill = screen.getByTestId("income-holding-jurisdiction-0941.HK");
    expect(hsharePill).toHaveTextContent("10% H-Share");
    expect(hsharePill.className).toContain("bg-amber-50");
    expect(hsharePill.className).toContain("dark:bg-amber-950");

    const usPill = screen.getByTestId("income-holding-jurisdiction-JPM");
    expect(usPill).toHaveTextContent("30% US W-8BEN");
    expect(usPill.className).toContain("bg-slate-100");
    expect(usPill.className).toContain("dark:bg-slate-800");

    expect(screen.getByTestId("income-holding-yield-0005.HK")).toHaveTextContent("5.8%");
    expect(screen.getByTestId("income-holding-net-0005.HK")).toHaveTextContent("+HK$5,800 / yr");
    expect(screen.getByTestId("income-holding-net-0941.HK")).toHaveTextContent("+HK$5,760 / yr");
    expect(screen.getByTestId("income-holding-net-JPM")).toHaveTextContent("+HK$1,540 / yr");

    // Flip tax reality OFF -> pills show "Tax off", JPM & 0941.HK jump to gross, 0941.HK moves to #1
    fireEvent.click(screen.getByTestId("income-tax-mode-toggle"));
    expect(screen.getByTestId("income-holding-jurisdiction-0005.HK")).toHaveTextContent("Tax off");
    expect(screen.getByTestId("income-holding-jurisdiction-0941.HK")).toHaveTextContent("Tax off");
    expect(screen.getByTestId("income-holding-jurisdiction-JPM")).toHaveTextContent("Tax off");
    expect(screen.getByTestId("income-holding-net-0941.HK")).toHaveTextContent("+HK$6,400 / yr");
    expect(screen.getByTestId("income-holding-net-JPM")).toHaveTextContent("+HK$2,200 / yr");

    const reorderedRows = list.querySelectorAll("li[data-testid^='income-holding-row-']");
    expect(Array.from(reorderedRows).map((el) => el.getAttribute("data-testid"))).toEqual([
      "income-holding-row-0941.HK",
      "income-holding-row-0005.HK",
      "income-holding-row-JPM",
    ]);

    // Collapse ledger back
    soundSpy.mockClear();
    fireEvent.click(toggle);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByTestId("income-holding-breakdown-list"),
    ).not.toBeInTheDocument();
  });

  it("copies Markdown passive-income brief via income-copy-brief-btn with tick audio, single-check emerald Copied Brief confirmation (NO literal checkmark), and 2s revert", async () => {
    vi.useFakeTimers();
    try {
      const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText },
        configurable: true,
      });

      render(
        <PortfolioIncomeCard
          idleCashUsd={10_000}
          idleCashHkd={120_000}
          displayCurrency="HKD"
          fxRate={7.8}
          totalPortfolioEquityDisplay={498_000}
          holdings={[
            { ticker: "0005.HK", valueDisplay: 100_000, currency: "HKD" },
            { ticker: "MSFT", valueDisplay: 200_000, currency: "USD" },
          ]}
        />,
      );

      const copyBtn = screen.getByTestId("income-copy-brief-btn");
      expect(copyBtn).toHaveClass("print:hidden");
      expect(copyBtn).toHaveTextContent("Copy Income Brief");

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(writeText).toHaveBeenCalledTimes(1);
      const copiedMarkdown = writeText.mock.calls[0][0] as string;
      expect(copiedMarkdown).toContain(
        "# MarketPulse Passive Income & Dry-Powder Cashflow Brief",
      );
      expect(copiedMarkdown).toContain("3.8% APY");
      expect(copiedMarkdown).toContain("| 0005.HK | 5.8% | HK Local (0%) | +HK$5,800 / yr |");
      expect(copiedMarkdown).toContain("| MSFT | 0.75% | US W-8BEN (30%) | +HK$1,050 / yr |");

      // Single <Check /> icon + "Copied Brief" in solid emerald confirmation, ZERO literal "✓"
      expect(copyBtn).toHaveTextContent("Copied Brief");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(copyBtn.className).toContain("bg-emerald-50");
      expect(copyBtn.className).toContain("text-emerald-800");
      expect(copyBtn.className).toContain("dark:bg-emerald-950");
      expect(copyBtn.className).toContain("dark:text-emerald-300");

      // Still confirmed just before 2s
      act(() => {
        vi.advanceTimersByTime(INCOME_BRIEF_COPY_FEEDBACK_MS - 100);
      });
      expect(copyBtn).toHaveTextContent("Copied Brief");

      // Reverts cleanly at 2s
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Income Brief");
    } finally {
      vi.useRealTimers();
    }
  });

  it("cleans up the Copy Income Brief 2s confirmation timer cleanly on unmount", async () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText },
        configurable: true,
      });

      const { unmount } = render(
        <PortfolioIncomeCard
          idleCashUsd={10_000}
          idleCashHkd={0}
          displayCurrency="USD"
          fxRate={7.78}
          totalPortfolioEquityDisplay={50_000}
          holdings={[{ ticker: "JPM", valueDisplay: 40_000, currency: "USD" }]}
        />,
      );

      await act(async () => {
        fireEvent.click(screen.getByTestId("income-copy-brief-btn"));
      });
      expect(screen.getByTestId("income-copy-brief-btn")).toHaveTextContent(
        "Copied Brief",
      );

      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(INCOME_BRIEF_COPY_FEEDBACK_MS + 500);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("enforces high-contrast Light & Dark brushed-gold active styles on cash yield presets and tax toggle with zero .al-chip-btn clash, zero .al-glass, and mobile-safe layout", () => {
    const { container } = render(
      <PortfolioIncomeCard
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        displayCurrency="HKD"
        fxRate={7.78}
        totalPortfolioEquityDisplay={500_000}
        holdings={[
          { ticker: "0005.HK", valueDisplay: 100_000, currency: "HKD" },
          { ticker: "0941.HK", valueDisplay: 100_000, currency: "HKD" },
          { ticker: "MSFT", valueDisplay: 100_000, currency: "USD" },
        ]}
      />,
    );

    const card = screen.getByTestId("portfolio-income-card");
    const mmfBtn = screen.getByTestId("portfolio-cash-yield-preset-mmf");
    const bankBtn = screen.getByTestId("portfolio-cash-yield-preset-bank");
    const tbillBtn = screen.getByTestId("portfolio-cash-yield-preset-tbill");
    const taxToggle = screen.getByTestId("income-tax-mode-toggle");

    // Active MMF preset (3.8%) & active Tax toggle use explicit high-contrast brushed-gold Light/Dark classes
    for (const activeBtn of [mmfBtn, taxToggle]) {
      expect(activeBtn).toHaveAttribute("data-active", "true");
      expect(activeBtn).toHaveAttribute("aria-pressed", "true");
      expect(activeBtn.className).toContain("border-[var(--al-gold)]");
      expect(activeBtn.className).toContain("bg-[#fef9eb]");
      expect(activeBtn.className).toContain("text-[#7c5a00]");
      expect(activeBtn.className).toContain("dark:bg-[#241d0c]");
      expect(activeBtn.className).toContain("dark:text-[#f5d57a]");
      expect(activeBtn.className).not.toContain("al-chip-btn");
    }

    // Switching active preset transfers explicit high-contrast gold classes cleanly
    fireEvent.click(tbillBtn);
    expect(tbillBtn).toHaveAttribute("data-active", "true");
    expect(tbillBtn.className).toContain("border-[var(--al-gold)]");
    expect(tbillBtn.className).toContain("bg-[#fef9eb]");
    expect(tbillBtn.className).toContain("dark:bg-[#241d0c]");
    expect(tbillBtn.className).toContain("dark:text-[#f5d57a]");
    expect(mmfBtn).toHaveAttribute("data-active", "false");
    expect(mmfBtn.className).not.toContain("bg-[#fef9eb]");
    expect(bankBtn.className).not.toContain("al-chip-btn");

    // Expand ledger and confirm zero .al-glass & zero .al-chip-btn anywhere inside PortfolioIncomeCard
    fireEvent.click(screen.getByTestId("income-holding-breakdown-toggle"));
    const list = screen.getByTestId("income-holding-breakdown-list");
    expect(list.className).toContain("min-w-0");
    expect(list.className).toContain("max-w-full");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector(".al-chip-btn")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("al-chip-btn");
    expect(card.innerHTML).not.toContain("backdrop-blur");
  });

  it("integrates expandable holding ledger and Copy Income Brief seamlessly inside PortfolioCopilotPanel with live HK$/US$ sync", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(<PortfolioCopilotPanel />);
    act(() => {
      loadSampleHkUsPortfolio();
    });

    const toggle = await screen.findByTestId("income-holding-breakdown-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(toggle);
    const list = await screen.findByTestId("income-holding-breakdown-list");
    expect(list).toBeInTheDocument();
    expect(
      screen.getByTestId("income-holding-jurisdiction-1299.HK"),
    ).toHaveTextContent("0% HK Local");
    expect(
      screen.getByTestId("income-holding-jurisdiction-MSFT"),
    ).toHaveTextContent("30% US W-8BEN");

    // Switch currency HK$ -> US$ and copy brief -> Markdown reflects US$ figures
    fireEvent.click(screen.getByTestId("portfolio-currency-toggle"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("income-copy-brief-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const md = writeText.mock.calls[0][0] as string;
    expect(md).toContain("Display Currency:** USD (US$)");
    expect(md).toContain("1299.HK");
    expect(md).toContain("MSFT");
  });
});
