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
  CASH_YIELD_PRESETS,
  computeIdleCashRunway,
  DEFAULT_CASH_YIELD_PCT,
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
