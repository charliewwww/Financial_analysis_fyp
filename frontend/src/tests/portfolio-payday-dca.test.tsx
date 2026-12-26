/**
 * Unit & integration tests for Cycle 90 Track 90A:
 * Monthly Payday DCA Allocator (`PortfolioPaydayDcaCard.tsx`) mounted inside
 * `PortfolioCopilotPanel.tsx` directly below `PortfolioIncomeCard`.
 *
 * Covers:
 * - Pure `computePaydayDcaPlan` across all 3 strategies (`underweight`, `nontech`,
 *   `conviction`), `maxSingleNameCapPct` capping & water-filling, HKEX board-lot
 *   snapping (`0700.HK` 100 sh/lot -> `save_for_lot` progress on HK$10,000 vs 1 lot
 *   on HK$40,000), US integer shares, and cross-currency USD/HKD FX conversion
 * - `buildPaydayDcaMarkdown` table output with ISO date, broker, cap guard, and statuses
 * - Standalone `PortfolioPaydayDcaCard`: hidden when empty, solid `.al-magnetic-card`
 *   surface with ZERO `.al-glass`, responsive 390px safety, strategy pills + deposit
 *   preset chips + custom input, `payday-copy-btn` 2s emerald `✓ Copied` + `playDeskSound("tick")`
 * - Integration inside `PortfolioCopilotPanel`: hidden when empty, mounted directly
 *   below `PortfolioIncomeCard` and above `PortfolioStressSimulator`, reacts live to
 *   HK$/US$ toggle & saved personal risk profile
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
  buildPaydayDcaMarkdown,
  buildPaydayDcaNoteSummary,
  computeAnnualizedPaydayPace,
  computeBlendedPaydayUpdates,
  computePaydayDcaPlan,
  PAYDAY_UNDO_DURATION_MS,
  PortfolioPaydayDcaCard,
  type PaydayDcaHoldingInput,
  type PaydayDcaStrategy,
} from "@/components/PortfolioPaydayDcaCard";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  getPortfolioState,
  loadSampleHkUsPortfolio,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
  type PortfolioHolding,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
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
    run_id: "run-90a",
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
  clearTickerNotes();
  resetPersonalRiskProfile();

  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeCard({
        id: 901,
        ticker: "0700.HK",
        signal: "BULLISH",
        conviction: 4.5,
        spot: 395,
        support: 365,
        resistance: 445,
      }),
      makeCard({
        id: 902,
        ticker: "NVDA",
        signal: "BULLISH",
        conviction: 5,
        spot: 150,
        support: 135,
        resistance: 180,
      }),
      makeCard({
        id: 903,
        ticker: "MSFT",
        signal: "NEUTRAL",
        conviction: 3,
        spot: 445,
        support: 420,
        resistance: 475,
      }),
      makeCard({
        id: 904,
        ticker: "1299.HK",
        signal: "BULLISH",
        conviction: 4,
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
  vi.useRealTimers();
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

// ── 1. Pure Math Engine (`computePaydayDcaPlan`) ─────────────────────────────

describe("computePaydayDcaPlan pure math engine", () => {
  it("allocates inversely to current weight under 'underweight' and snaps US positions to integer shares", () => {
    const holdings: PaydayDcaHoldingInput[] = [
      { ticker: "NVDA", shares: 10, spotPrice: 100, currency: "USD" }, // $1,000 (10%)
      { ticker: "MSFT", shares: 10, spotPrice: 200, currency: "USD" }, // $2,000 (20%)
      { ticker: "JPM", shares: 35, spotPrice: 200, currency: "USD" }, // $7,000 (70%) -> capped at 50%
    ];

    // Total equity = $10,000 + $1,500 deposit = $11,500; cap 50% = $5,750
    // JPM ($7,000 > $5,750) -> capped!
    // Eligible: NVDA (10% -> score 1/10 = 0.10) vs MSFT (20% -> score 1/20 = 0.05) -> 2:1 ratio!
    // NVDA gets $1,000 -> 10 shares @ $100 = $1,000
    // MSFT gets $500 -> 2 shares @ $200 = $400 ($100 leftover carry-over)
    const plan = computePaydayDcaPlan({
      holdings,
      depositDisplay: 1_500,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 50,
    });

    const byTicker = new Map(plan.rows.map((r) => [r.ticker, r]));
    const nvda = byTicker.get("NVDA")!;
    const msft = byTicker.get("MSFT")!;
    const jpm = byTicker.get("JPM")!;

    expect(nvda.status).toBe("buy");
    expect(nvda.targetBudgetDisplay).toBe(1_000);
    expect(nvda.suggestedShares).toBe(10);
    expect(nvda.suggestedLots).toBeNull();
    expect(nvda.actualSpendLocal).toBe(1_000);
    expect(nvda.actualSpendDisplay).toBe(1_000);

    expect(msft.status).toBe("buy");
    expect(msft.targetBudgetDisplay).toBe(500);
    expect(msft.suggestedShares).toBe(2);
    expect(msft.actualSpendLocal).toBe(400);
    expect(msft.actualSpendDisplay).toBe(400);

    expect(jpm.status).toBe("capped");
    expect(jpm.suggestedShares).toBe(0);
    expect(jpm.targetBudgetDisplay).toBe(0);

    expect(plan.allocatedDisplay).toBe(1_400);
    expect(plan.unallocatedDisplay).toBe(100);
    expect(plan.deploymentPct).toBe(93.3);
  });

  it("boosts non-Tech holdings 3x under 'nontech' and falls back smoothly to underweight when all holdings are Tech", () => {
    const mixedHoldings: PaydayDcaHoldingInput[] = [
      { ticker: "NVDA", shares: 50, spotPrice: 100, currency: "USD" }, // Tech $5,000
      { ticker: "JPM", shares: 25, spotPrice: 200, currency: "USD" }, // Non-Tech $5,000
    ];

    // Cap 75% so both have ample room; deposit $4,000
    // Non-Tech (JPM) gets 3x weight vs Tech (NVDA) 1x -> JPM $3,000 (15 sh), NVDA $1,000 (10 sh)
    const mixedPlan = computePaydayDcaPlan({
      holdings: mixedHoldings,
      depositDisplay: 4_000,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "nontech",
      maxSingleNameCapPct: 75,
    });

    const mixedMap = new Map(mixedPlan.rows.map((r) => [r.ticker, r]));
    expect(mixedMap.get("JPM")?.isTechCluster).toBe(false);
    expect(mixedMap.get("NVDA")?.isTechCluster).toBe(true);
    expect(mixedMap.get("JPM")?.targetBudgetDisplay).toBe(3_000);
    expect(mixedMap.get("JPM")?.suggestedShares).toBe(15);
    expect(mixedMap.get("NVDA")?.targetBudgetDisplay).toBe(1_000);
    expect(mixedMap.get("NVDA")?.suggestedShares).toBe(10);

    // All-Tech fallback -> behaves identically to underweight!
    const allTechHoldings: PaydayDcaHoldingInput[] = [
      { ticker: "NVDA", shares: 20, spotPrice: 100, currency: "USD" }, // 20%
      { ticker: "MSFT", shares: 20, spotPrice: 400, currency: "USD" }, // 80%
    ];
    const allTechPlan = computePaydayDcaPlan({
      holdings: allTechHoldings,
      depositDisplay: 2_000,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "nontech",
      maxSingleNameCapPct: 95,
    });
    const techMap = new Map(allTechPlan.rows.map((r) => [r.ticker, r]));
    // 1/20 vs 1/80 -> 4:1 ratio -> NVDA gets $1,600, MSFT gets $400
    expect(techMap.get("NVDA")?.targetBudgetDisplay).toBe(1_600);
    expect(techMap.get("MSFT")?.targetBudgetDisplay).toBe(400);
  });

  it("skips BEARISH holdings under 'conviction' when non-bearish exist and weights by (conviction ?? 2.5) * (BULLISH ? 1.5 : 1.0)", () => {
    const holdings: PaydayDcaHoldingInput[] = [
      {
        ticker: "NVDA",
        shares: 20,
        spotPrice: 100,
        currency: "USD",
        signal: "BULLISH",
        conviction: 4, // score = 4 * 1.5 = 6.0
      },
      {
        ticker: "JPM",
        shares: 20,
        spotPrice: 100,
        currency: "USD",
        signal: "NEUTRAL",
        conviction: null, // fallback 2.5 * 1.0 = 2.5
      },
      {
        ticker: "INTC",
        shares: 20,
        spotPrice: 100,
        currency: "USD",
        signal: "BEARISH",
        conviction: 5, // skipped!
      },
    ];

    const plan = computePaydayDcaPlan({
      holdings,
      depositDisplay: 1_700,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "conviction",
      maxSingleNameCapPct: 60,
    });

    const byTicker = new Map(plan.rows.map((r) => [r.ticker, r]));
    // Total score = 6.0 + 2.5 = 8.5 -> NVDA gets 6/8.5 * 1700 = $1,200 (12 sh); JPM gets 2.5/8.5 * 1700 = $500 (5 sh)
    expect(byTicker.get("INTC")?.status).toBe("skipped_bearish");
    expect(byTicker.get("INTC")?.suggestedShares).toBe(0);
    expect(byTicker.get("INTC")?.targetBudgetDisplay).toBe(0);
    expect(byTicker.get("NVDA")?.targetBudgetDisplay).toBe(1_200);
    expect(byTicker.get("NVDA")?.suggestedShares).toBe(12);
    expect(byTicker.get("JPM")?.targetBudgetDisplay).toBe(500);
    expect(byTicker.get("JPM")?.suggestedShares).toBe(5);
    expect(plan.allocatedDisplay).toBe(1_700);
    expect(plan.unallocatedDisplay).toBe(0);

    // Fallback when ALL holdings are BEARISH -> allocates without skipping all
    const allBearish = computePaydayDcaPlan({
      holdings: [
        {
          ticker: "INTC",
          shares: 10,
          spotPrice: 50,
          currency: "USD",
          signal: "BEARISH",
          conviction: 3,
        },
        {
          ticker: "AMD",
          shares: 10,
          spotPrice: 50,
          currency: "USD",
          signal: "BEARISH",
          conviction: 1,
        },
      ],
      depositDisplay: 400,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "conviction",
      maxSingleNameCapPct: 80,
    });
    const bearMap = new Map(allBearish.rows.map((r) => [r.ticker, r]));
    expect(bearMap.get("INTC")?.status).toBe("buy");
    expect(bearMap.get("INTC")?.targetBudgetDisplay).toBe(300);
    expect(bearMap.get("AMD")?.targetBudgetDisplay).toBe(100);
  });

  it("enforces HKEX board-lot multiples for 0700.HK (100 sh/lot): save_for_lot on HK$10,000 vs 1 full lot on HK$40,000", () => {
    const tencentOnly: PaydayDcaHoldingInput[] = [
      {
        ticker: "0700.HK",
        shares: 100,
        spotPrice: 390,
        currency: "HKD",
        boardLot: 100,
      },
    ];

    // On HK$10,000 paycheck: 1 lot costs HK$39,000 -> save_for_lot (26% of 1 lot)
    const smallPayday = computePaydayDcaPlan({
      holdings: tencentOnly,
      depositDisplay: 10_000,
      displayCurrency: "HKD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 100,
    });

    expect(smallPayday.rows).toHaveLength(1);
    const smallRow = smallPayday.rows[0];
    expect(smallRow.isHkex).toBe(true);
    expect(smallRow.boardLot).toBe(100);
    expect(smallRow.status).toBe("save_for_lot");
    expect(smallRow.suggestedShares).toBe(0);
    expect(smallRow.suggestedLots).toBe(0);
    expect(smallRow.lotProgressPct).toBe(26); // Math.round(10000 / 39000 * 100)
    expect(smallRow.note).toContain("Save ~4 paydays (26% of 1 lot)");
    expect(smallPayday.allocatedDisplay).toBe(0);
    expect(smallPayday.unallocatedDisplay).toBe(10_000);
    expect(smallPayday.deploymentPct).toBe(0);

    // On HK$40,000 bonus paycheck: buys 1 full HKEX lot (100 shares = HK$39,000), HK$1,000 carry-over
    const largePayday = computePaydayDcaPlan({
      holdings: tencentOnly,
      depositDisplay: 40_000,
      displayCurrency: "HKD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 100,
    });

    const largeRow = largePayday.rows[0];
    expect(largeRow.status).toBe("buy");
    expect(largeRow.suggestedShares).toBe(100);
    expect(largeRow.suggestedLots).toBe(1);
    expect(largeRow.actualSpendLocal).toBe(39_000);
    expect(largeRow.actualSpendDisplay).toBe(39_000);
    expect(largeRow.lotProgressPct).toBeNull();
    expect(largePayday.allocatedDisplay).toBe(39_000);
    expect(largePayday.unallocatedDisplay).toBe(1_000);
    expect(largePayday.deploymentPct).toBe(97.5);
  });

  it("water-fills cap room cleanly so no holding breaches maxSingleNameCapPct", () => {
    const holdings: PaydayDcaHoldingInput[] = [
      {
        ticker: "NVDA",
        shares: 25,
        spotPrice: 100,
        currency: "USD",
        signal: "BULLISH",
        conviction: 5,
      }, // $2,500
      {
        ticker: "MSFT",
        shares: 10,
        spotPrice: 100,
        currency: "USD",
        signal: "NEUTRAL",
        conviction: 2,
      }, // $1,000
      {
        ticker: "JPM",
        shares: 65,
        spotPrice: 100,
        currency: "USD",
        signal: "BULLISH",
        conviction: 4,
      }, // $6,500 -> already > 25% cap
    ];

    // Current = $10,000 + $2,000 deposit = $12,000 post-equity; 25% cap = $3,000 max per stock
    // JPM capped (0 room), NVDA room = $500, MSFT room = $2,000
    // Water-filling clamps NVDA at $500 (5 sh) and routes remaining $1,500 (15 sh) to MSFT!
    const plan = computePaydayDcaPlan({
      holdings,
      depositDisplay: 2_000,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "conviction",
      maxSingleNameCapPct: 25,
    });

    const byTicker = new Map(plan.rows.map((r) => [r.ticker, r]));
    expect(byTicker.get("JPM")?.status).toBe("capped");
    expect(byTicker.get("NVDA")?.targetBudgetDisplay).toBe(500);
    expect(byTicker.get("NVDA")?.suggestedShares).toBe(5);
    expect(byTicker.get("NVDA")?.postBuyWeightPct).toBeLessThanOrEqual(25);
    expect(byTicker.get("MSFT")?.targetBudgetDisplay).toBe(1_500);
    expect(byTicker.get("MSFT")?.suggestedShares).toBe(15);
    expect(byTicker.get("MSFT")?.postBuyWeightPct).toBeLessThanOrEqual(25);
    expect(plan.allocatedDisplay).toBe(2_000);
    expect(plan.unallocatedDisplay).toBe(0);
  });

  it("handles cross-currency HKD/USD conversion cleanly and falls back when deposit is 0", () => {
    const holdings: PaydayDcaHoldingInput[] = [
      { ticker: "1299.HK", shares: 200, spotPrice: 70, currency: "HKD" }, // HK$14,000 = $1,794.87 @ 7.8
      { ticker: "NVDA", shares: 10, spotPrice: 150, currency: "USD" }, // $1,500 = HK$11,700
    ];

    // HK$25,000 deposit @ fx 7.8, cap 80%: both buy cleanly across HKEX 200-sh lot & US integer shares
    const plan = computePaydayDcaPlan({
      holdings,
      depositDisplay: 25_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "nontech",
      maxSingleNameCapPct: 80,
    });

    const byTicker = new Map(plan.rows.map((r) => [r.ticker, r]));
    // 1299.HK is Financials (3x weight -> HK$18,750 -> 1 lot of 200 sh = HK$14,000)
    // NVDA is Tech (1x weight -> HK$6,250 = $801.28 -> 5 sh @ $150 = $750 = HK$5,850)
    expect(byTicker.get("1299.HK")?.suggestedLots).toBe(1);
    expect(byTicker.get("1299.HK")?.suggestedShares).toBe(200);
    expect(byTicker.get("1299.HK")?.actualSpendDisplay).toBe(14_000);
    expect(byTicker.get("NVDA")?.suggestedShares).toBe(5);
    expect(byTicker.get("NVDA")?.actualSpendLocal).toBe(750);
    expect(byTicker.get("NVDA")?.actualSpendDisplay).toBe(5_850);
    expect(plan.allocatedDisplay).toBe(19_850);
    expect(plan.unallocatedDisplay).toBe(5_150);

    // Zero deposit produces zero allocation with no NaN
    const zeroPlan = computePaydayDcaPlan({
      holdings,
      depositDisplay: 0,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "underweight",
      maxSingleNameCapPct: 80,
    });
    expect(zeroPlan.allocatedDisplay).toBe(0);
    expect(zeroPlan.unallocatedDisplay).toBe(0);
    expect(zeroPlan.deploymentPct).toBe(0);
  });
});

// ── 2. Markdown Exporter (`buildPaydayDcaMarkdown`) ──────────────────────────

describe("buildPaydayDcaMarkdown", () => {
  it("produces a clean Markdown report with ISO date, strategy, broker, cap guard, and table rows", () => {
    const plan = computePaydayDcaPlan({
      holdings: [
        {
          ticker: "0700.HK",
          shares: 100,
          spotPrice: 390,
          currency: "HKD",
          boardLot: 100,
          signal: "BULLISH",
          conviction: 4,
        },
        {
          ticker: "NVDA",
          shares: 10,
          spotPrice: 150,
          currency: "USD",
          signal: "BULLISH",
          conviction: 5,
        },
        {
          ticker: "INTC",
          shares: 10,
          spotPrice: 30,
          currency: "USD",
          signal: "BEARISH",
          conviction: 2,
        },
      ],
      depositDisplay: 10_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "conviction",
      maxSingleNameCapPct: 90,
    });

    const md = buildPaydayDcaMarkdown(
      plan,
      "HK$",
      "Futu / Moomoo",
      new Date("2026-12-23T08:00:00Z"),
    );

    expect(md).toContain("# MarketPulse Monthly Payday DCA Plan (2026-12-23)");
    expect(md).toContain("Strategy: **Top Conviction**");
    expect(md).toContain("Cap Guard: **≤90%**");
    expect(md).toContain("Broker: **Futu / Moomoo**");
    expect(md).toContain(
      "| Ticker | Sector | Action | Size | Est. Spend | Post Wt | Note |",
    );
    expect(md).toContain("| NVDA |");
    expect(md).toContain("| 0700.HK |");
    expect(md).toContain("SAVE FOR LOT");
    expect(md).toContain("| INTC |");
    expect(md).toContain("SKIPPED");
  });
});

// ── 3. Standalone Component (`PortfolioPaydayDcaCard`) ───────────────────────

describe("PortfolioPaydayDcaCard component", () => {
  const sampleHoldings: PaydayDcaHoldingInput[] = [
    {
      ticker: "0700.HK",
      shares: 100,
      spotPrice: 390,
      currency: "HKD",
      boardLot: 100,
      signal: "BULLISH",
      conviction: 4,
    },
    {
      ticker: "1299.HK",
      shares: 400,
      spotPrice: 70,
      currency: "HKD",
      boardLot: 200,
      signal: "BULLISH",
      conviction: 4,
    },
    {
      ticker: "NVDA",
      shares: 15,
      spotPrice: 150,
      currency: "USD",
      signal: "BULLISH",
      conviction: 5,
    },
    {
      ticker: "INTC",
      shares: 40,
      spotPrice: 25,
      currency: "USD",
      signal: "BEARISH",
      conviction: 2,
    },
  ];

  it("returns null when holdings are empty", () => {
    const { container } = render(
      <PortfolioPaydayDcaCard
        holdings={[]}
        displayCurrency="HKD"
        fxRate={7.78}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders solid .al-magnetic-card (zero .al-glass), switches strategies & deposit presets/input with tick audio, and displays save_for_lot progress", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioPaydayDcaCard
        holdings={sampleHoldings}
        displayCurrency="HKD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    const card = screen.getByTestId("portfolio-payday-dca-card");
    expect(card).toBeInTheDocument();
    expect(card).toHaveAttribute("id", "portfolio-payday-dca");

    // Solid opaque surface + magnetic hover + responsive mobile-safe + ZERO legacy .al-glass
    expect(card.className).toContain("al-magnetic-card");
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");
    expect(card.className).not.toContain("al-glass");
    expect(card.className).not.toContain("backdrop-blur");
    expect(card.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");

    // Default HKD deposit is 10000
    const depositInput = screen.getByTestId(
      "payday-deposit-input",
    ) as HTMLInputElement;
    expect(depositInput.value).toBe("10000");

    // All 4 holding rows render
    expect(screen.getByTestId("payday-row-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("payday-row-1299.HK")).toBeInTheDocument();
    expect(screen.getByTestId("payday-row-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("payday-row-INTC")).toBeInTheDocument();

    // Click HK$25K preset chip -> updates input & plays tick audio
    fireEvent.click(screen.getByTestId("payday-preset-25000"));
    expect(depositInput.value).toBe("25000");
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Type custom deposit HK$50000
    fireEvent.change(depositInput, { target: { value: "50000" } });
    expect(depositInput.value).toBe("50000");

    // Switch to Balance Non-Tech strategy -> plays tick & routes 3x to Financials (1299.HK)
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("payday-mode-nontech"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("payday-mode-nontech")).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(screen.getByTestId("payday-row-1299.HK")).toHaveAttribute(
      "data-status",
      "buy",
    );

    // Switch to Top Conviction strategy -> skips BEARISH INTC cleanly
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("payday-mode-bullish"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("payday-row-INTC")).toHaveAttribute(
      "data-status",
      "skipped_bearish",
    );
    expect(screen.getByTestId("payday-row-INTC")).toHaveTextContent(
      "Skipped · Bearish",
    );

    // Broker fee awareness footer renders
    expect(screen.getByTestId("payday-fee-footer")).toHaveTextContent(
      "Futu / Moomoo",
    );
  });

  it("copies Markdown plan via payday-copy-btn with playDeskSound('tick') and 2s emerald ✓ Copied confirmation", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioPaydayDcaCard
        holdings={sampleHoldings}
        displayCurrency="HKD"
        fxRate={7.78}
      />,
    );

    const copyBtn = screen.getByTestId("payday-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Payday Plan");
    expect(copyBtn.className).toContain("print:hidden");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMarkdown = copySpy.mock.calls[0][0];
    expect(copiedMarkdown).toContain("# MarketPulse Monthly Payday DCA Plan");
    expect(copiedMarkdown).toContain("| Ticker | Sector | Action |");
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveTextContent("✓ Copied");

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(copyBtn).toHaveTextContent("Copy Payday Plan");
  });
});

// ── 4. Integration Inside PortfolioCopilotPanel ──────────────────────────────

describe("PortfolioPaydayDcaCard integration inside PortfolioCopilotPanel", () => {
  it("hides when empty, mounts directly below PortfolioIncomeCard when holdings exist, reacts to HK$/US$ toggle & risk profile, and stays visible at $0 idle cash", async () => {
    render(<PortfolioCopilotPanel />);

    // Hidden when portfolio is empty
    expect(
      screen.queryByTestId("portfolio-payday-dca-card"),
    ).not.toBeInTheDocument();

    // Load Sample HK/US Portfolio -> switch to Rebalance & DCA tab
    act(() => {
      loadSampleHkUsPortfolio();
    });

    fireEvent.click(await screen.findByTestId("portfolio-tab-rebalance"));
    const rebalanceCard = await screen.findByTestId("portfolio-rebalance-card");
    const paydayCard = await screen.findByTestId("portfolio-payday-dca-card");
    const cashRecSection = await screen.findByTestId(
      "portfolio-cash-recommendations",
    );

    // Verify exact DOM order inside Rebalance & DCA tab: PortfolioRebalanceCard -> PortfolioPaydayDcaCard -> Best Use of Idle Cash
    expect(
      rebalanceCard.compareDocumentPosition(paydayCard) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      paydayCard.compareDocumentPosition(cashRecSection) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Wait for live quotes & signals to hydrate
    await waitFor(() => {
      expect(screen.getByTestId("payday-row-NVDA")).toBeInTheDocument();
      expect(screen.getByTestId("payday-row-0700.HK")).toBeInTheDocument();
    });

    // Default HKD mode -> deposit defaults to 10000 and cap guard defaults to ≤30%
    const depositInput = screen.getByTestId(
      "payday-deposit-input",
    ) as HTMLInputElement;
    expect(depositInput.value).toBe("10000");
    expect(screen.getByTestId("payday-kpi-cap")).toHaveTextContent("≤30%");

    // Toggle HK$ -> US$ display currency updates default payday deposit cleanly to 1500 & USD presets!
    fireEvent.click(screen.getByTestId("portfolio-currency-toggle"));
    expect(
      (screen.getByTestId("payday-deposit-input") as HTMLInputElement).value,
    ).toBe("1500");
    expect(screen.getByTestId("payday-preset-1500")).toHaveTextContent("$1.5K");

    // Updating saved personal risk profile (cap 45%, IBKR) updates Cap Guard & fee footer live!
    act(() => {
      savePersonalRiskProfile({
        maxSingleNameCapPct: 45,
        preferredBroker: "IBKR",
      });
    });
    expect(screen.getByTestId("payday-kpi-cap")).toHaveTextContent("≤45%");
    expect(screen.getByTestId("payday-fee-footer")).toHaveTextContent("IBKR");

    // Zeroing idle cash hides PortfolioIncomeCard, while PortfolioPaydayDcaCard remains visible for payday planning
    act(() => {
      setPortfolioIdleCash({ idleCashUsd: 0, idleCashHkd: 0 });
    });
    expect(
      screen.queryByTestId("portfolio-income-card"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("portfolio-payday-dca-card")).toBeInTheDocument();

    // Clearing all holdings hides PortfolioPaydayDcaCard cleanly
    act(() => {
      clearPortfolioState();
    });
    expect(
      screen.queryByTestId("portfolio-payday-dca-card"),
    ).not.toBeInTheDocument();
  });

  it("supports end-to-end 1-click Record Payday Fill + Undo inside PortfolioCopilotPanel with zero .al-glass", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    loadSampleHkUsPortfolio();

    const baselineByTicker = new Map(
      getPortfolioState().holdings.map((h) => [h.ticker, { ...h }]),
    );

    const { container } = render(<PortfolioCopilotPanel />);

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    await waitFor(() => {
      expect(screen.getByTestId("payday-row-NVDA")).toBeInTheDocument();
      expect(screen.getByTestId("payday-apply-plan-btn")).not.toBeDisabled();
    });

    fireEvent.click(screen.getByTestId("payday-apply-plan-btn"));

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(screen.getByTestId("payday-undo-banner")).toBeInTheDocument();
    expect(screen.getByTestId("payday-undo-btn")).toBeInTheDocument();

    // At least one holding has increased shares with preserved thesisTag & note
    const afterFillHoldings = getPortfolioState().holdings;
    const touched = afterFillHoldings.filter((h) => {
      const base = baselineByTicker.get(h.ticker);
      return base != null && h.shares > base.shares;
    });
    expect(touched.length).toBeGreaterThanOrEqual(1);
    for (const h of touched) {
      const base = baselineByTicker.get(h.ticker)!;
      expect(h.thesisTag).toBe(base.thesisTag);
      expect(h.note).toBe(base.note);
      expect(h.id).toBe(base.id);
      expect(h.addedAt).toBe(base.addedAt);
    }

    // Undo restores every holding identically to baseline
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("payday-undo-btn"));

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("payday-undo-banner")).not.toBeInTheDocument();
    for (const h of getPortfolioState().holdings) {
      const base = baselineByTicker.get(h.ticker)!;
      expect(h.shares).toBe(base.shares);
      expect(h.avgCost).toBe(base.avgCost);
      expect(h.thesisTag).toBe(base.thesisTag);
      expect(h.note).toBe(base.note);
    }

    expect(container.querySelector(".al-glass")).toBeNull();
  });
});

// ── 5. Cycle 103A: 1-Click Record Payday Fill + 5-Second Undo Restore ────────

describe("Cycle 103A: computeBlendedPaydayUpdates & Record Payday Fill + Undo", () => {
  it("computes exact weighted blended average cost in local currency, preserves thesisTag/note/id/addedAt, and skips non-buy rows", () => {
    const storeHoldings: PortfolioHolding[] = [
      {
        id: "h-nvda",
        ticker: " nvda ",
        shares: 15,
        avgCost: 136.5,
        currency: "USD",
        thesisTag: "Compounder",
        note: "AI infrastructure capex leader",
        addedAt: "2026-02-02T14:30:00.000Z",
      },
      {
        id: "h-1299",
        ticker: "1299.hk",
        shares: 1000,
        avgCost: 68.5,
        currency: "HKD",
        thesisTag: "Dividend",
        note: "Defensive HK/Asia insurance anchor",
        addedAt: "2026-03-04T01:45:00.000Z",
      },
      {
        id: "h-0700",
        ticker: "0700.HK",
        shares: 100,
        avgCost: 352.0,
        currency: "HKD",
        thesisTag: "Compounder",
        note: "Core HKEX gaming moat",
        addedAt: "2026-01-15T01:30:00.000Z",
      },
      {
        id: "h-intc",
        ticker: "INTC",
        shares: 40,
        avgCost: 28.0,
        currency: "USD",
        thesisTag: "Turnaround",
        note: "Foundry turnaround watch",
        addedAt: "2026-04-01T14:30:00.000Z",
      },
      {
        id: "h-msft",
        ticker: "MSFT",
        shares: 30,
        avgCost: 410.0,
        currency: "USD",
        thesisTag: "Compounder",
        note: "Already above cap guard",
        addedAt: "2026-01-05T14:30:00.000Z",
      },
    ];

    const spotInputs: PaydayDcaHoldingInput[] = [
      {
        ticker: "1299.HK",
        shares: 1000,
        spotPrice: 72,
        currency: "HKD",
        boardLot: 200,
        signal: "BULLISH",
        conviction: 4,
      },
      {
        ticker: "NVDA",
        shares: 15,
        spotPrice: 150,
        currency: "USD",
        signal: "BULLISH",
        conviction: 5,
      },
      {
        ticker: "0700.HK",
        shares: 100,
        spotPrice: 390,
        currency: "HKD",
        boardLot: 100,
        signal: "NEUTRAL",
        conviction: 2,
      },
      {
        ticker: "INTC",
        shares: 40,
        spotPrice: 25,
        currency: "USD",
        signal: "BEARISH",
        conviction: 2,
      },
      {
        ticker: "MSFT",
        shares: 30,
        spotPrice: 450,
        currency: "USD",
        signal: "BULLISH",
        conviction: 4,
      },
    ];

    // Top conviction with HK$40,000 @ FX 7.8, cap 35%:
    // - MSFT is capped (>35% of post-buy equity)
    // - INTC is skipped_bearish
    // - 0700.HK is save_for_lot (budget < 1 lot HK$39,000)
    // - 1299.HK (1 lot = 200 sh) and NVDA (integer US shares) are "buy" rows
    const plan = computePaydayDcaPlan({
      holdings: spotInputs,
      depositDisplay: 40_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "conviction",
      maxSingleNameCapPct: 35,
    });

    const rowMap = new Map(plan.rows.map((r) => [r.ticker, r]));
    expect(rowMap.get("MSFT")?.status).toBe("capped");
    expect(rowMap.get("INTC")?.status).toBe("skipped_bearish");
    expect(rowMap.get("0700.HK")?.status).toBe("save_for_lot");
    expect(rowMap.get("NVDA")?.status).toBe("buy");
    expect(rowMap.get("1299.HK")?.status).toBe("buy");

    const result = computeBlendedPaydayUpdates(storeHoldings, plan, spotInputs);
    expect(result.totalAddedCount).toBe(2);
    expect(result.updates).toHaveLength(2);

    const byTicker = new Map(result.updates.map((u) => [u.ticker, u]));
    expect(byTicker.has("MSFT")).toBe(false);
    expect(byTicker.has("INTC")).toBe(false);
    expect(byTicker.has("0700.HK")).toBe(false);

    const nvdaRow = rowMap.get("NVDA")!;
    const nvdaUpdate = byTicker.get("NVDA")!;
    const expectedNvdaShares = 15 + nvdaRow.suggestedShares;
    const expectedNvdaAvg =
      Math.round(
        ((15 * 136.5 + nvdaRow.suggestedShares * 150) / expectedNvdaShares +
          Number.EPSILON) *
          100,
      ) / 100;

    expect(nvdaUpdate).toEqual({
      id: "h-nvda",
      ticker: "NVDA",
      prevShares: 15,
      addedShares: nvdaRow.suggestedShares,
      newShares: expectedNvdaShares,
      prevAvgCost: 136.5,
      newAvgCost: expectedNvdaAvg,
      currency: "USD",
      thesisTag: "Compounder",
      note: "AI infrastructure capex leader",
      addedAt: "2026-02-02T14:30:00.000Z",
    });

    const aiaRow = rowMap.get("1299.HK")!;
    const aiaUpdate = byTicker.get("1299.HK")!;
    const expectedAiaShares = 1000 + aiaRow.suggestedShares;
    const expectedAiaAvg =
      Math.round(
        ((1000 * 68.5 + aiaRow.suggestedShares * 72) / expectedAiaShares +
          Number.EPSILON) *
          100,
      ) / 100;

    expect(aiaUpdate).toEqual({
      id: "h-1299",
      ticker: "1299.HK",
      prevShares: 1000,
      addedShares: aiaRow.suggestedShares,
      newShares: expectedAiaShares,
      prevAvgCost: 68.5,
      newAvgCost: expectedAiaAvg,
      currency: "HKD",
      thesisTag: "Dividend",
      note: "Defensive HK/Asia insurance anchor",
      addedAt: "2026-03-04T01:45:00.000Z",
    });
  });

  it("clicks payday-apply-plan-btn to blend shares into portfolio-store, plays 'complete', and displays single-check emerald confirmation + Undo", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    upsertPortfolioHolding({
      id: "pf-nvda-1",
      ticker: "NVDA",
      shares: 10,
      avgCost: 120.0,
      currency: "USD",
      thesisTag: "Compounder",
      note: "Core AI compute compounder",
      addedAt: "2026-02-01T14:30:00.000Z",
    });
    upsertPortfolioHolding({
      id: "pf-msft-1",
      ticker: "MSFT",
      shares: 10,
      avgCost: 400.0,
      currency: "USD",
      thesisTag: "Compounder",
      note: "Cloud operating leverage",
      addedAt: "2026-02-10T14:30:00.000Z",
    });

    const holdingsInput: PaydayDcaHoldingInput[] = [
      { ticker: "NVDA", shares: 10, spotPrice: 150, currency: "USD" },
      { ticker: "MSFT", shares: 10, spotPrice: 440, currency: "USD" },
    ];

    render(
      <PortfolioPaydayDcaCard
        holdings={holdingsInput}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={80}
      />,
    );

    const applyBtn = screen.getByTestId("payday-apply-plan-btn");
    expect(applyBtn).not.toBeDisabled();
    expect(applyBtn.className).toContain("print:hidden");
    expect(applyBtn).toHaveTextContent("Record Payday Fill");

    fireEvent.click(applyBtn);

    expect(soundSpy).toHaveBeenCalledWith("complete");

    // Verify blended holdings in portfolio-store with preserved thesisTag, note, id, addedAt
    const expectedPlan = computePaydayDcaPlan({
      holdings: holdingsInput,
      depositDisplay: 1_500,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 80,
    });
    const nvdaAdded = expectedPlan.rows.find((r) => r.ticker === "NVDA")!.suggestedShares;
    const msftAdded = expectedPlan.rows.find((r) => r.ticker === "MSFT")!.suggestedShares;
    expect(nvdaAdded).toBeGreaterThan(0);

    const updatedStore = new Map(
      getPortfolioState().holdings.map((h) => [h.ticker, h]),
    );
    const nvdaAfter = updatedStore.get("NVDA")!;
    expect(nvdaAfter.shares).toBe(10 + nvdaAdded);
    expect(nvdaAfter.avgCost).toBe(
      Math.round(((10 * 120 + nvdaAdded * 150) / (10 + nvdaAdded) + Number.EPSILON) * 100) /
        100,
    );
    expect(nvdaAfter.thesisTag).toBe("Compounder");
    expect(nvdaAfter.note).toBe("Core AI compute compounder");
    expect(nvdaAfter.id).toBe("pf-nvda-1");
    expect(nvdaAfter.addedAt).toBe("2026-02-01T14:30:00.000Z");

    const msftAfter = updatedStore.get("MSFT")!;
    if (msftAdded > 0) {
      expect(msftAfter.shares).toBe(10 + msftAdded);
      expect(msftAfter.thesisTag).toBe("Compounder");
      expect(msftAfter.note).toBe("Cloud operating leverage");
    }

    // Verify single-check emerald confirmation banner (zero duplicate ✓ characters) + Undo button
    const undoBanner = screen.getByTestId("payday-undo-banner");
    expect(undoBanner).toBeInTheDocument();
    expect(undoBanner.className).toContain("print:hidden");
    const expectedCount = (nvdaAdded > 0 ? 1 : 0) + (msftAdded > 0 ? 1 : 0);
    expect(undoBanner).toHaveTextContent(
      `Recorded fill across ${expectedCount} ${expectedCount === 1 ? "holding" : "holdings"}`,
    );
    expect(undoBanner.textContent).not.toContain("✓");
    expect(undoBanner.textContent).not.toContain("✔");
    const statusIconCount = undoBanner.querySelectorAll("div > svg").length;
    expect(statusIconCount).toBe(1);
    expect(screen.getByTestId("payday-undo-btn")).toHaveTextContent("Undo");
  });

  it("restores every touched holding's exact prior shares, avgCost, thesisTag, and note on Undo click and plays 'tick'", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    upsertPortfolioHolding({
      id: "pf-nvda-undo",
      ticker: "NVDA",
      shares: 12,
      avgCost: 118.25,
      currency: "USD",
      thesisTag: "Compounder",
      note: "Hold through Blackwell ramp",
      addedAt: "2026-01-20T14:30:00.000Z",
    });
    upsertPortfolioHolding({
      id: "pf-1299-undo",
      ticker: "1299.HK",
      shares: 400,
      avgCost: 65.5,
      currency: "HKD",
      thesisTag: "Dividend",
      note: "Steady HK insurance dividend",
      addedAt: "2026-01-25T01:30:00.000Z",
    });
    upsertPortfolioHolding({
      id: "pf-untouched",
      ticker: "0700.HK",
      shares: 100,
      avgCost: 350.0,
      currency: "HKD",
      thesisTag: "Compounder",
      note: "Untouched lot-constrained position",
      addedAt: "2026-01-10T01:30:00.000Z",
    });

    const holdingsInput: PaydayDcaHoldingInput[] = [
      { ticker: "NVDA", shares: 12, spotPrice: 150, currency: "USD" },
      {
        ticker: "1299.HK",
        shares: 400,
        spotPrice: 70,
        currency: "HKD",
        boardLot: 200,
      },
      {
        ticker: "0700.HK",
        shares: 100,
        spotPrice: 395,
        currency: "HKD",
        boardLot: 100,
      },
    ];

    render(
      <PortfolioPaydayDcaCard
        holdings={holdingsInput}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={60}
      />,
    );

    // Select HK$25K + Non-Tech mode so both 1299.HK (1 lot = 200 sh) and NVDA buy while 0700.HK stays save_for_lot
    fireEvent.click(screen.getByTestId("payday-preset-25000"));
    fireEvent.click(screen.getByTestId("payday-mode-nontech"));
    soundSpy.mockClear();

    fireEvent.click(screen.getByTestId("payday-apply-plan-btn"));
    expect(soundSpy).toHaveBeenCalledWith("complete");

    const afterApply = new Map(
      getPortfolioState().holdings.map((h) => [h.ticker, h]),
    );
    expect(afterApply.get("NVDA")!.shares).toBeGreaterThan(12);
    expect(afterApply.get("1299.HK")!.shares).toBeGreaterThan(400);
    expect(afterApply.get("0700.HK")!.shares).toBe(100);

    // Click Undo -> restores exact prior snapshot & plays 'tick' & dismisses banner immediately
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("payday-undo-btn"));

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("payday-undo-banner")).not.toBeInTheDocument();
    expect(screen.queryByTestId("payday-undo-btn")).not.toBeInTheDocument();

    const restored = new Map(
      getPortfolioState().holdings.map((h) => [h.ticker, h]),
    );
    expect(restored.get("NVDA")).toEqual({
      id: "pf-nvda-undo",
      ticker: "NVDA",
      shares: 12,
      avgCost: 118.25,
      currency: "USD",
      thesisTag: "Compounder",
      note: "Hold through Blackwell ramp",
      addedAt: "2026-01-20T14:30:00.000Z",
    });
    expect(restored.get("1299.HK")).toEqual({
      id: "pf-1299-undo",
      ticker: "1299.HK",
      shares: 400,
      avgCost: 65.5,
      currency: "HKD",
      thesisTag: "Dividend",
      note: "Steady HK insurance dividend",
      addedAt: "2026-01-25T01:30:00.000Z",
    });
    expect(restored.get("0700.HK")).toEqual({
      id: "pf-untouched",
      ticker: "0700.HK",
      shares: 100,
      avgCost: 350.0,
      currency: "HKD",
      thesisTag: "Compounder",
      note: "Untouched lot-constrained position",
      addedAt: "2026-01-10T01:30:00.000Z",
    });
  });

  it("auto-dismisses the Undo banner after 5 seconds and clears pending undo timeout cleanly on unmount", () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

      upsertPortfolioHolding({
        id: "pf-nvda-timer",
        ticker: "NVDA",
        shares: 10,
        avgCost: 130,
        currency: "USD",
      });

      const holdingsInput: PaydayDcaHoldingInput[] = [
        { ticker: "NVDA", shares: 10, spotPrice: 150, currency: "USD" },
      ];

      const { unmount } = render(
        <PortfolioPaydayDcaCard
          holdings={holdingsInput}
          displayCurrency="USD"
          fxRate={7.78}
          maxSingleNameCapPct={100}
        />,
      );

      // Part 1: Auto-dismiss at exactly 5000ms
      fireEvent.click(screen.getByTestId("payday-apply-plan-btn"));
      expect(screen.getByTestId("payday-undo-banner")).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(PAYDAY_UNDO_DURATION_MS - 1);
      });
      expect(screen.getByTestId("payday-undo-banner")).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(screen.queryByTestId("payday-undo-banner")).not.toBeInTheDocument();

      // Part 2: Pending undo timeout is cleaned up on unmount via clearTimeout
      clearTimeoutSpy.mockClear();
      fireEvent.click(screen.getByTestId("payday-apply-plan-btn"));
      expect(screen.getByTestId("payday-undo-banner")).toBeInTheDocument();

      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(PAYDAY_UNDO_DURATION_MS * 2);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("disables payday-apply-plan-btn when buyRows is empty, applies high-contrast brushed-gold active pills, and keeps zero .al-glass", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    // Single HKEX holding where default HK$10,000 < 1 lot (HK$39,000) -> 0 buy rows!
    const lotConstrainedHoldings: PaydayDcaHoldingInput[] = [
      {
        ticker: "0700.HK",
        shares: 100,
        spotPrice: 390,
        currency: "HKD",
        boardLot: 100,
      },
    ];

    const { container } = render(
      <PortfolioPaydayDcaCard
        holdings={lotConstrainedHoldings}
        displayCurrency="HKD"
        fxRate={7.78}
        maxSingleNameCapPct={100}
      />,
    );

    const applyBtn = screen.getByTestId("payday-apply-plan-btn");
    expect(applyBtn).toBeDisabled();
    fireEvent.click(applyBtn);
    expect(soundSpy).not.toHaveBeenCalledWith("complete");
    expect(screen.queryByTestId("payday-undo-banner")).not.toBeInTheDocument();

    // Audit active deposit preset pill & active strategy pill brushed-gold Light/Dark styling
    const activePreset = screen.getByTestId("payday-preset-10000");
    expect(activePreset).toHaveAttribute("data-active", "true");
    expect(activePreset.className).toContain("border-[var(--al-gold)]");
    expect(activePreset.className).toContain("bg-[#fef9eb]");
    expect(activePreset.className).toContain("text-[#7c5a00]");
    expect(activePreset.className).toContain("dark:bg-[#241d0c]");
    expect(activePreset.className).toContain("dark:text-[#f5d57a]");
    expect(activePreset.className).not.toContain("al-chip-btn");

    const activeStrategy = screen.getByTestId("payday-mode-underweight");
    expect(activeStrategy).toHaveAttribute("data-active", "true");
    expect(activeStrategy.className).toContain("border-[var(--al-gold)]");
    expect(activeStrategy.className).toContain("bg-[#fef9eb]");
    expect(activeStrategy.className).toContain("text-[#7c5a00]");
    expect(activeStrategy.className).toContain("dark:bg-[#241d0c]");
    expect(activeStrategy.className).toContain("dark:text-[#f5d57a]");
    expect(activeStrategy.className).not.toContain("al-chip-btn");

    // Zero .al-glass anywhere in the card DOM
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
  });
});

// ── 6. Cycle 121B: 12-Month Payday Pace Strip & 1-Click Hide $ Privacy Mask ──

describe("Cycle 121B: 12-Month Payday Pace Strip & 1-Click Hide $ Privacy Mask", () => {
  const mixedHoldings: PaydayDcaHoldingInput[] = [
    {
      ticker: "0700.HK",
      shares: 100,
      spotPrice: 390,
      currency: "HKD",
      boardLot: 100,
      signal: "BULLISH",
      conviction: 4,
    },
    {
      ticker: "1299.HK",
      shares: 400,
      spotPrice: 70,
      currency: "HKD",
      boardLot: 200,
      signal: "BULLISH",
      conviction: 4,
    },
    {
      ticker: "NVDA",
      shares: 15,
      spotPrice: 150,
      currency: "USD",
      signal: "BULLISH",
      conviction: 5,
    },
    {
      ticker: "INTC",
      shares: 40,
      spotPrice: 25,
      currency: "USD",
      signal: "BEARISH",
      conviction: 2,
    },
  ];

  it("computeAnnualizedPaydayPace computes exact 12-month totals and buy cadence across HKD, USD, and 0-deposit edge cases", () => {
    // 1. HKD cross-currency plan: HK$25,000/mo -> HK$300,000/yr deposit, 2 buys/mo -> 24 buys/yr
    const hkdPlan = computePaydayDcaPlan({
      holdings: [
        { ticker: "1299.HK", shares: 200, spotPrice: 70, currency: "HKD" },
        { ticker: "NVDA", shares: 10, spotPrice: 150, currency: "USD" },
      ],
      depositDisplay: 25_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "nontech",
      maxSingleNameCapPct: 80,
    });
    const hkdPace = computeAnnualizedPaydayPace(hkdPlan);
    expect(hkdPace).toEqual({
      annualDepositDisplay: 300_000,
      annualDeployedDisplay: 238_200, // 19,850 * 12
      annualCarryOverDisplay: 61_800, // 5,150 * 12
      deploymentPct: hkdPlan.deploymentPct,
      buyOrdersPerMonth: 2,
      projectedAnnualOrders: 24,
    });

    // 2. USD plan: $1,500/mo -> $18,000/yr deposit, 2 buys/mo -> 24 buys/yr
    const usdPlan = computePaydayDcaPlan({
      holdings: [
        { ticker: "NVDA", shares: 10, spotPrice: 100, currency: "USD" },
        { ticker: "MSFT", shares: 10, spotPrice: 200, currency: "USD" },
        { ticker: "JPM", shares: 35, spotPrice: 200, currency: "USD" },
      ],
      depositDisplay: 1_500,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 50,
    });
    const usdPace = computeAnnualizedPaydayPace(usdPlan);
    expect(usdPace).toEqual({
      annualDepositDisplay: 18_000,
      annualDeployedDisplay: 16_800, // 1,400 * 12
      annualCarryOverDisplay: 1_200, // 100 * 12
      deploymentPct: 93.3,
      buyOrdersPerMonth: 2,
      projectedAnnualOrders: 24,
    });

    // 3. Zero-deposit edge case -> all zeroes, zero NaN
    const zeroPlan = computePaydayDcaPlan({
      holdings: mixedHoldings,
      depositDisplay: 0,
      displayCurrency: "HKD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 50,
    });
    const zeroPace = computeAnnualizedPaydayPace(zeroPlan);
    expect(zeroPace).toEqual({
      annualDepositDisplay: 0,
      annualDeployedDisplay: 0,
      annualCarryOverDisplay: 0,
      deploymentPct: 0,
      buyOrdersPerMonth: 0,
      projectedAnnualOrders: 0,
    });
  });

  it("renders payday-annual-pace-strip directly above payday-fee-footer, reacts live to HK$5K -> HK$25K presets & currency switch, and hides when deposit is 0", () => {
    const { rerender } = render(
      <PortfolioPaydayDcaCard
        holdings={mixedHoldings}
        displayCurrency="HKD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    const paceStrip = screen.getByTestId("payday-annual-pace-strip");
    const feeFooter = screen.getByTestId("payday-fee-footer");

    // Positioned directly above payday-fee-footer
    expect(
      paceStrip.compareDocumentPosition(feeFooter) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(paceStrip.nextElementSibling).toBe(feeFooter);

    // Solid surface classes + 12-Mo Payday Pace label
    expect(paceStrip.className).toContain("bg-slate-50");
    expect(paceStrip.className).toContain("dark:bg-[#1e293b]");
    expect(paceStrip.className).toContain("border-[var(--al-outline)]");
    expect(paceStrip.className).toContain("rounded-xl");
    expect(paceStrip.className).toContain("px-3.5");
    expect(paceStrip.className).toContain("py-2.5");
    expect(paceStrip).toHaveTextContent("12-Mo Payday Pace");

    // Default HK$10K -> HK$120,000/yr deposit
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "HK$120,000",
    );

    // Switch to HK$5K preset -> HK$60,000/yr deposit
    fireEvent.click(screen.getByTestId("payday-preset-5000"));
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "HK$60,000",
    );
    const plan5k = computePaydayDcaPlan({
      holdings: mixedHoldings,
      depositDisplay: 5_000,
      displayCurrency: "HKD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 50,
    });
    const pace5k = computeAnnualizedPaydayPace(plan5k);
    expect(screen.getByTestId("payday-annual-deployed")).toHaveTextContent(
      `HK$${Math.round(pace5k.annualDeployedDisplay).toLocaleString("en-US")}`,
    );
    expect(paceStrip).toHaveTextContent(`${pace5k.deploymentPct.toFixed(1)}%`);
    expect(paceStrip).toHaveTextContent(`${pace5k.projectedAnnualOrders} buys/yr`);

    // Switch to HK$25K preset -> HK$300,000/yr deposit
    fireEvent.click(screen.getByTestId("payday-preset-25000"));
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "HK$300,000",
    );
    const plan25k = computePaydayDcaPlan({
      holdings: mixedHoldings,
      depositDisplay: 25_000,
      displayCurrency: "HKD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 50,
    });
    const pace25k = computeAnnualizedPaydayPace(plan25k);
    expect(screen.getByTestId("payday-annual-deployed")).toHaveTextContent(
      `HK$${Math.round(pace25k.annualDeployedDisplay).toLocaleString("en-US")}`,
    );
    expect(paceStrip).toHaveTextContent(`${pace25k.deploymentPct.toFixed(1)}%`);
    expect(paceStrip).toHaveTextContent(`${pace25k.projectedAnnualOrders} buys/yr`);

    // Switch display currency to USD -> defaults to $1,500/mo -> $18,000/yr deposit
    rerender(
      <PortfolioPaydayDcaCard
        holdings={mixedHoldings}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "$18,000",
    );

    // Clear deposit to 0 -> strip hides cleanly
    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "0" },
    });
    expect(
      screen.queryByTestId("payday-annual-pace-strip"),
    ).not.toBeInTheDocument();
  });

  it("toggles 1-click Hide $ privacy mask with brushed-gold active styling, tick audio, calm •••• masking across KPIs/rows/pace/fees, while preserving % and share/lot counts", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioPaydayDcaCard
        holdings={mixedHoldings}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={60}
      />,
    );

    // Select HK$35K + Non-Tech so we have HKEX buy (1299.HK: 1 lot), US cross-currency buy (NVDA), and HKEX save_for_lot (0700.HK)
    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "35000" },
    });
    fireEvent.click(screen.getByTestId("payday-mode-nontech"));
    soundSpy.mockClear();

    const toggleBtn = screen.getByTestId("payday-privacy-toggle-btn");
    const copyBtn = screen.getByTestId("payday-copy-btn");

    // Placed right beside Copy Payday Plan + print:hidden + inactive solid neutral surface
    expect(toggleBtn.nextElementSibling).toBe(copyBtn);
    expect(toggleBtn.className).toContain("al-print-hide");
    expect(toggleBtn.className).toContain("print:hidden");
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(toggleBtn).toHaveTextContent("Hide $");
    expect(toggleBtn.className).toContain("border-[var(--al-outline)]");
    expect(toggleBtn.className).toContain("bg-slate-50");
    expect(toggleBtn.className).toContain("dark:bg-[#1e293b]");

    // Capture expected percentages & counts before masking
    const expectedPlan = computePaydayDcaPlan({
      holdings: mixedHoldings,
      depositDisplay: 35_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "nontech",
      maxSingleNameCapPct: 60,
    });
    const expectedPace = computeAnnualizedPaydayPace(expectedPlan);
    const nvdaRowData = expectedPlan.rows.find((r) => r.ticker === "NVDA")!;
    const aiaRowData = expectedPlan.rows.find((r) => r.ticker === "1299.HK")!;
    const tencentRowData = expectedPlan.rows.find(
      (r) => r.ticker === "0700.HK",
    )!;
    expect(nvdaRowData.status).toBe("buy");
    expect(aiaRowData.status).toBe("buy");
    expect(tencentRowData.status).toBe("save_for_lot");

    // Toggle Hide $ ON
    fireEvent.click(toggleBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggleBtn).toHaveAttribute("aria-pressed", "true");
    expect(toggleBtn).toHaveAttribute("data-active", "true");
    expect(toggleBtn).toHaveTextContent("Show $");
    expect(toggleBtn.className).toContain("border-[var(--al-gold)]");
    expect(toggleBtn.className).toContain("bg-[#fef9eb]");
    expect(toggleBtn.className).toContain("text-[#7c5a00]");
    expect(toggleBtn.className).toContain("dark:bg-[#241d0c]");
    expect(toggleBtn.className).toContain("dark:text-[#f5d57a]");

    // KPIs masked to ••••, Cap Guard % preserved
    expect(screen.getByTestId("payday-kpi-allocated")).toHaveTextContent("••••");
    expect(screen.getByTestId("payday-kpi-unallocated")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("payday-kpi-cap")).toHaveTextContent("≤60%");
    expect(screen.getByTestId("payday-kpi-grid")).toHaveTextContent(
      `${expectedPlan.deploymentPct.toFixed(1)}% deployed`,
    );

    // 12-Mo Payday Pace dollar totals masked to ••••, % & buys/yr preserved
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("payday-annual-deployed")).toHaveTextContent(
      "••••",
    );
    const paceStrip = screen.getByTestId("payday-annual-pace-strip");
    expect(paceStrip).toHaveTextContent(
      `(${expectedPace.deploymentPct.toFixed(1)}%)`,
    );
    expect(paceStrip).toHaveTextContent(
      `${expectedPace.projectedAnnualOrders} buys/yr`,
    );

    // Per-row spend amounts (local & display) masked to •••• while share/lot counts & weights remain visible
    const nvdaRowEl = screen.getByTestId("payday-row-NVDA");
    expect(nvdaRowEl).toHaveTextContent("••••");
    expect(nvdaRowEl).toHaveTextContent("≈ ••••");
    expect(nvdaRowEl).toHaveTextContent(
      `+${nvdaRowData.suggestedShares} ${nvdaRowData.suggestedShares === 1 ? "share" : "shares"}`,
    );
    expect(nvdaRowEl).toHaveTextContent(
      `${nvdaRowData.currentWeightPct.toFixed(1)}% → ${nvdaRowData.postBuyWeightPct.toFixed(1)}%`,
    );
    expect(nvdaRowEl.textContent).not.toMatch(/(?:HK\$|\$)\s?[\d,]+/);

    const aiaRowEl = screen.getByTestId("payday-row-1299.HK");
    expect(aiaRowEl).toHaveTextContent("••••");
    expect(aiaRowEl).toHaveTextContent(
      `+${aiaRowData.suggestedLots} ${aiaRowData.suggestedLots === 1 ? "lot" : "lots"} (${aiaRowData.suggestedShares} sh)`,
    );
    expect(aiaRowEl).toHaveTextContent(
      `${aiaRowData.currentWeightPct.toFixed(1)}% → ${aiaRowData.postBuyWeightPct.toFixed(1)}%`,
    );
    expect(aiaRowEl.textContent).not.toMatch(/(?:HK\$|\$)\s?[\d,]+/);

    const tencentRowEl = screen.getByTestId("payday-row-0700.HK");
    expect(tencentRowEl).toHaveTextContent(
      `Save for 1 lot (${tencentRowData.lotProgressPct}%)`,
    );

    // Fee footer masks dollar fee to •••• while preserving % drag & broker
    const feeFooter = screen.getByTestId("payday-fee-footer");
    expect(feeFooter).toHaveTextContent("1-way buy fees: ••••");
    expect(feeFooter).toHaveTextContent("% drag");
    expect(feeFooter.textContent).not.toMatch(/(?:HK\$|\$)\s?[\d,]+/);

    // Toggle Hide $ OFF -> restores dollar amounts & plays tick
    soundSpy.mockClear();
    fireEvent.click(toggleBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(toggleBtn).toHaveTextContent("Hide $");
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "HK$420,000",
    );
    expect(screen.getByTestId("payday-kpi-allocated").textContent).toMatch(
      /HK\$[\d,]+/,
    );
    expect(screen.getByTestId("payday-fee-footer").textContent).toMatch(
      /HK\$[\d,]+\.\d{2}/,
    );
  });

  it("extends buildPaydayDcaMarkdown with hideMoney: true ([Hidden], zero raw dollar figures leaked) across both input-object and positional-options signatures", () => {
    const plan = computePaydayDcaPlan({
      holdings: mixedHoldings,
      depositDisplay: 35_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "nontech",
      maxSingleNameCapPct: 60,
    });
    const fixedDate = new Date("2026-12-24T08:00:00Z");

    // Default (hideMoney omitted / false) -> contains real figures & zero [Hidden]
    const visibleMd = buildPaydayDcaMarkdown({
      plan,
      displayPrefix: "HK$",
      brokerLabel: "IBKR",
      now: fixedDate,
      estimatedFeesDisplay: 42.5,
      feeDragPct: 0.21,
    });
    expect(visibleMd).toContain("HK$35,000");
    expect(visibleMd).toContain("HK$420,000");
    expect(visibleMd).toContain("HK$42.50");
    expect(visibleMd).not.toContain("[Hidden]");

    // Object input with hideMoney: true -> replaces every dollar figure with [Hidden]
    const maskedObjMd = buildPaydayDcaMarkdown({
      plan,
      displayPrefix: "HK$",
      brokerLabel: "IBKR",
      now: fixedDate,
      hideMoney: true,
      estimatedFeesDisplay: 42.5,
      feeDragPct: 0.21,
    });
    expect(maskedObjMd).toContain("# MarketPulse Monthly Payday DCA Plan (2026-12-24)");
    expect(maskedObjMd).toContain("Strategy: **Balance Non-Tech**");
    expect(maskedObjMd).toContain("Cap Guard: **≤60%**");
    expect(maskedObjMd).toContain("Broker: **IBKR**");
    expect(maskedObjMd).toContain(
      `Deposit: **[Hidden]** · Deployable Now: **[Hidden]** (${plan.deploymentPct.toFixed(1)}%) · Carry-Over Cash: **[Hidden]**`,
    );
    expect(maskedObjMd).toContain("Privacy Mask: **Enabled ([Hidden])**");
    expect(maskedObjMd).toContain(
      `12-Mo Payday Pace: **[Hidden]**/yr deposit · **[Hidden]**/yr deployed (${plan.deploymentPct.toFixed(1)}%)`,
    );
    expect(maskedObjMd).toContain(
      "Est. 1-Way Fees (IBKR): **[Hidden]** (0.21% drag)",
    );
    expect(maskedObjMd).toContain("| [Hidden] |");
    // Share/lot counts and percentages preserved
    expect(maskedObjMd).toContain("1 lot (200 sh)");
    expect(maskedObjMd).toContain("sh |");
    expect(maskedObjMd).toContain("SAVE FOR LOT");

    // Strict zero-leak check: ZERO raw currency figures anywhere in masked Markdown!
    expect(maskedObjMd).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);
    expect(maskedObjMd).not.toContain("35,000");
    expect(maskedObjMd).not.toContain("420,000");
    expect(maskedObjMd).not.toContain("14,000");
    expect(maskedObjMd).not.toContain("42.50");

    // Positional signature with trailing options object { hideMoney: true } also matches
    const maskedPosMd = buildPaydayDcaMarkdown(
      plan,
      "HK$",
      "IBKR",
      fixedDate,
      { hideMoney: true, estimatedFeesDisplay: 42.5, feeDragPct: 0.21 },
    );
    expect(maskedPosMd).toBe(maskedObjMd);
  });

  it("wires active Hide $ state into Copy Payday Plan clipboard Markdown without leaking dollar amounts", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioPaydayDcaCard
        holdings={mixedHoldings}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={60}
      />,
    );

    fireEvent.click(screen.getByTestId("payday-preset-25000"));
    fireEvent.click(screen.getByTestId("payday-mode-nontech"));
    fireEvent.click(screen.getByTestId("payday-privacy-toggle-btn"));

    await act(async () => {
      fireEvent.click(screen.getByTestId("payday-copy-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMasked = copySpy.mock.calls[0][0];
    expect(copiedMasked).toContain("[Hidden]");
    expect(copiedMasked).toContain("Balance Non-Tech");
    expect(copiedMasked).toContain("12-Mo Payday Pace");
    expect(copiedMasked).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);
    expect(copiedMasked).not.toContain("25,000");
    expect(copiedMasked).not.toContain("300,000");

    // Toggle Hide $ OFF and copy again -> unmasked dollar amounts return
    fireEvent.click(screen.getByTestId("payday-privacy-toggle-btn"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("payday-copy-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(2);
    const copiedVisible = copySpy.mock.calls[1][0];
    expect(copiedVisible).not.toContain("[Hidden]");
    expect(copiedVisible).toContain("HK$25,000");
    expect(copiedVisible).toContain("HK$300,000");
  });

  it("integrates 12-Mo Payday Pace strip and Hide $ privacy mask cleanly inside PortfolioCopilotPanel across HK$/US$ toggle", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    await waitFor(() => {
      expect(screen.getByTestId("payday-annual-pace-strip")).toBeInTheDocument();
    });

    // HKD default: HK$10K/mo -> HK$120,000/yr
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "HK$120,000",
    );

    // Toggle panel display currency to US$ -> $1,500/mo -> $18,000/yr
    fireEvent.click(screen.getByTestId("portfolio-currency-toggle"));
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "$18,000",
    );

    // Toggle Hide $ inside PortfolioCopilotPanel -> masks pace & KPIs cleanly
    fireEvent.click(screen.getByTestId("payday-privacy-toggle-btn"));
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("payday-annual-deployed")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("payday-kpi-allocated")).toHaveTextContent("••••");
  });

  it("enforces hard craft invariants: zero .al-glass / backdrop-blur, print:hidden controls, mobile overflow guards, and zero duplicate checkmarks", () => {
    const { container } = render(
      <PortfolioPaydayDcaCard
        holdings={mixedHoldings}
        displayCurrency="HKD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    const card = screen.getByTestId("portfolio-payday-dca-card");
    const paceStrip = screen.getByTestId("payday-annual-pace-strip");
    const privacyBtn = screen.getByTestId("payday-privacy-toggle-btn");

    // Zero .al-glass or backdrop-blur anywhere in the rendered card
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    // Print hygiene on privacy toggle and action buttons
    expect(privacyBtn.className).toContain("al-print-hide");
    expect(privacyBtn.className).toContain("print:hidden");

    // Responsive 390px horizontal-overflow safety on new strip & card
    expect(paceStrip.className).toContain("min-w-0");
    expect(paceStrip.className).toContain("max-w-full");
    expect(paceStrip.className).toContain("flex-wrap");

    // Zero duplicate checkmarks in idle or privacy-masked state
    expect(card.textContent).not.toContain("✓✓");
    expect(card.textContent).not.toContain("✔");
    fireEvent.click(privacyBtn);
    expect(card.textContent).not.toContain("✓✓");
    expect(card.textContent).not.toContain("✔");
  });

  it("handles 0-buy save_for_lot plans cleanly in payday-annual-pace-strip and empty-row masked Markdown", () => {
    const lotConstrained: PaydayDcaHoldingInput[] = [
      {
        ticker: "0700.HK",
        shares: 100,
        spotPrice: 390,
        currency: "HKD",
        boardLot: 100,
      },
    ];

    render(
      <PortfolioPaydayDcaCard
        holdings={lotConstrained}
        displayCurrency="HKD"
        fxRate={7.78}
        maxSingleNameCapPct={100}
      />,
    );

    // HK$10K/mo < 1 lot of 0700.HK -> 0 buys/yr, 0.0%, HK$120,000/yr deposit, HK$0/yr deployed
    const paceStrip = screen.getByTestId("payday-annual-pace-strip");
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "HK$120,000",
    );
    expect(screen.getByTestId("payday-annual-deployed")).toHaveTextContent(
      "HK$0",
    );
    expect(paceStrip).toHaveTextContent("(0.0%)");
    expect(paceStrip).toHaveTextContent("0 buys/yr");

    // Masking still preserves 0.0% and 0 buys/yr while hiding both dollar totals
    fireEvent.click(screen.getByTestId("payday-privacy-toggle-btn"));
    expect(screen.getByTestId("payday-annual-deposit")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("payday-annual-deployed")).toHaveTextContent(
      "••••",
    );
    expect(paceStrip).toHaveTextContent("(0.0%)");
    expect(paceStrip).toHaveTextContent("0 buys/yr");

    // Empty-holdings masked Markdown via positional 4th-arg options object stays leak-free
    const emptyPlan = computePaydayDcaPlan({
      holdings: [],
      depositDisplay: 10_000,
      displayCurrency: "HKD",
      strategy: "underweight",
    });
    const emptyMaskedMd = buildPaydayDcaMarkdown(
      emptyPlan,
      "HK$",
      "Futu / Moomoo",
      { hideMoney: true, now: new Date("2026-12-24T00:00:00Z") },
    );
    expect(emptyMaskedMd).toContain("Privacy Mask: **Enabled ([Hidden])**");
    expect(emptyMaskedMd).toContain(
      "_No portfolio holdings available for payday allocation._",
    );
    expect(emptyMaskedMd).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);
  });
});

// ── 7. Cycle 136C: buildPaydayDcaNoteSummary & 1-Click Save Plan Note ────────

describe("Cycle 136C: buildPaydayDcaNoteSummary & 1-Click Save Plan Note", () => {
  const usHoldings: PaydayDcaHoldingInput[] = [
    { ticker: "NVDA", shares: 10, spotPrice: 100, currency: "USD" }, // $1,000 (10%)
    { ticker: "MSFT", shares: 10, spotPrice: 200, currency: "USD" }, // $2,000 (20%)
    { ticker: "JPM", shares: 35, spotPrice: 200, currency: "USD" }, // $7,000 (70%) -> capped at 50%
  ];

  const mixedHkUsHoldings: PaydayDcaHoldingInput[] = [
    {
      ticker: "0700.HK",
      shares: 100,
      spotPrice: 390,
      currency: "HKD",
      boardLot: 100,
      signal: "BULLISH",
      conviction: 4,
    },
    {
      ticker: "1299.HK",
      shares: 400,
      spotPrice: 70,
      currency: "HKD",
      boardLot: 200,
      signal: "BULLISH",
      conviction: 4,
    },
    {
      ticker: "NVDA",
      shares: 15,
      spotPrice: 150,
      currency: "USD",
      signal: "BULLISH",
      conviction: 5,
    },
    {
      ticker: "INTC",
      shares: 40,
      spotPrice: 25,
      currency: "USD",
      signal: "BEARISH",
      conviction: 2,
    },
  ];

  it("buildPaydayDcaNoteSummary formats US whole-share plans with strategy prefix, share count, weight shift, exact $ spend, and deployment %", () => {
    const plan = computePaydayDcaPlan({
      holdings: usHoldings,
      depositDisplay: 1_500,
      displayCurrency: "USD",
      fxRate: 7.78,
      strategy: "underweight",
      maxSingleNameCapPct: 50,
    });
    const topBuyRow = plan.rows.find(
      (r) => r.status === "buy" && r.suggestedShares > 0,
    )!;
    expect(topBuyRow.ticker).toBe("NVDA");
    expect(topBuyRow.suggestedLots).toBeNull();

    const summary = buildPaydayDcaNoteSummary({
      plan,
      topBuyRow,
      displayPrefix: "$",
      hideMoney: false,
    });

    expect(summary).toContain("[Payday DCA · Rebalance Underweight]");
    expect(summary).toContain("NVDA");
    expect(summary).toContain("Buy 10 sh");
    expect(summary).not.toContain("lot");
    expect(summary).toContain(
      `${topBuyRow.currentWeightPct.toFixed(1)}% → ${topBuyRow.postBuyWeightPct.toFixed(1)}%`,
    );
    expect(summary).toContain("Spend $1,000");
    expect(summary).toContain(`Deployed ${plan.deploymentPct.toFixed(1)}%`);
    expect(summary).not.toMatch(/[\r\n]/);
    expect(summary.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
  });

  it("buildPaydayDcaNoteSummary includes singular/plural HKEX board-lot counts and exact HK$ spend", () => {
    // 1 lot of 1299.HK (200 sh/lot) under Balance Non-Tech
    const oneLotPlan = computePaydayDcaPlan({
      holdings: [
        {
          ticker: "1299.HK",
          shares: 200,
          spotPrice: 70,
          currency: "HKD",
          boardLot: 200,
        },
        { ticker: "NVDA", shares: 10, spotPrice: 150, currency: "USD" },
      ],
      depositDisplay: 25_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "nontech",
      maxSingleNameCapPct: 80,
    });
    const aiaTop = oneLotPlan.rows.find(
      (r) => r.status === "buy" && r.suggestedShares > 0,
    )!;
    expect(aiaTop.ticker).toBe("1299.HK");
    expect(aiaTop.suggestedLots).toBe(1);

    const oneLotNote = buildPaydayDcaNoteSummary({
      plan: oneLotPlan,
      topBuyRow: aiaTop,
      displayPrefix: "HK$",
      hideMoney: false,
    });
    expect(oneLotNote).toContain("[Payday DCA · Balance Non-Tech]");
    expect(oneLotNote).toContain("1299.HK");
    expect(oneLotNote).toContain("Buy 200 sh (1 lot)");
    expect(oneLotNote).toContain(
      `${aiaTop.currentWeightPct.toFixed(1)}% → ${aiaTop.postBuyWeightPct.toFixed(1)}%`,
    );
    expect(oneLotNote).toContain("Spend HK$14,000");
    expect(oneLotNote).toContain(
      `Deployed ${oneLotPlan.deploymentPct.toFixed(1)}%`,
    );

    // 2 lots of 0700.HK (100 sh/lot -> 200 sh) under Top Conviction
    const twoLotPlan = computePaydayDcaPlan({
      holdings: [
        {
          ticker: "0700.HK",
          shares: 100,
          spotPrice: 390,
          currency: "HKD",
          boardLot: 100,
          signal: "BULLISH",
          conviction: 5,
        },
      ],
      depositDisplay: 80_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "conviction",
      maxSingleNameCapPct: 100,
    });
    const tencentTop = twoLotPlan.rows[0]!;
    expect(tencentTop.suggestedLots).toBe(2);

    const twoLotNote = buildPaydayDcaNoteSummary({
      plan: twoLotPlan,
      topBuyRow: tencentTop,
      displayPrefix: "HK$",
      hideMoney: false,
    });
    expect(twoLotNote).toContain("[Payday DCA · Top Conviction]");
    expect(twoLotNote).toContain("0700.HK");
    expect(twoLotNote).toContain("Buy 200 sh (2 lots)");
    expect(twoLotNote).toContain("Spend HK$78,000");
    expect(twoLotNote).toContain("Deployed 97.5%");
  });

  it("buildPaydayDcaNoteSummary strips all raw $/HK$ amounts when hideMoney is true and enforces strict <=200 char ellipsis cap", () => {
    const plan = computePaydayDcaPlan({
      holdings: [
        {
          ticker: "1299.HK",
          shares: 200,
          spotPrice: 70,
          currency: "HKD",
          boardLot: 200,
        },
        { ticker: "NVDA", shares: 10, spotPrice: 150, currency: "USD" },
      ],
      depositDisplay: 25_000,
      displayCurrency: "HKD",
      fxRate: 7.8,
      strategy: "nontech",
      maxSingleNameCapPct: 80,
    });
    const topBuyRow = plan.rows.find(
      (r) => r.status === "buy" && r.suggestedShares > 0,
    )!;

    const maskedNote = buildPaydayDcaNoteSummary({
      plan,
      topBuyRow,
      displayPrefix: "HK$",
      hideMoney: true,
    });

    expect(maskedNote).toContain("[Payday DCA · Balance Non-Tech]");
    expect(maskedNote).toContain("Buy 200 sh (1 lot)");
    expect(maskedNote).toContain(
      `${topBuyRow.currentWeightPct.toFixed(1)}% → ${topBuyRow.postBuyWeightPct.toFixed(1)}%`,
    );
    expect(maskedNote).toContain(
      `Spend [Hidden] · Deployed ${plan.deploymentPct.toFixed(1)}%`,
    );
    expect(maskedNote).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);
    expect(maskedNote).not.toContain("$");
    expect(maskedNote).not.toContain("14,000");

    // Strict <= 200 char cap with clean single-line `…` truncation
    const oversizedStrategy =
      `${"Ultra-Long Institutional Rebalance Discipline ".repeat(5)}\nMultiline` as PaydayDcaStrategy;
    const truncatedNote = buildPaydayDcaNoteSummary({
      plan: { ...plan, strategy: oversizedStrategy },
      topBuyRow: { ...topBuyRow, ticker: "1299.HK\nEXTRA" },
      displayPrefix: "HK$",
      hideMoney: false,
    });
    expect(truncatedNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(truncatedNote.endsWith("…")).toBe(true);
    expect(truncatedNote).not.toMatch(/[\r\n]/);
  });

  it("hides payday-save-note-btn when 0 buy rows exist (save_for_lot / capped / skipped_bearish / 0 deposit) and reveals it right beside payday-copy-btn once a buy row appears", () => {
    // 1. All save_for_lot (0700.HK lot = HK$39,000 > default HK$10,000)
    const { rerender } = render(
      <PortfolioPaydayDcaCard
        holdings={[
          {
            ticker: "0700.HK",
            shares: 100,
            spotPrice: 390,
            currency: "HKD",
            boardLot: 100,
            signal: "BULLISH",
            conviction: 4,
          },
        ]}
        displayCurrency="HKD"
        fxRate={7.78}
        maxSingleNameCapPct={100}
      />,
    );
    expect(
      screen.queryByTestId("payday-save-note-btn"),
    ).not.toBeInTheDocument();

    // Increase deposit to HK$40,000 -> 1 lot buy row appears -> Save Note button renders right beside Copy Payday Plan
    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "40000" },
    });
    const copyBtn = screen.getByTestId("payday-copy-btn");
    const saveNoteBtn = screen.getByTestId("payday-save-note-btn");
    expect(saveNoteBtn).toBeInTheDocument();
    expect(copyBtn.nextElementSibling).toBe(saveNoteBtn);

    // 2. Mix of capped + skipped_bearish + save_for_lot -> 0 buy rows under Top Conviction
    rerender(
      <PortfolioPaydayDcaCard
        holdings={[
          {
            ticker: "MSFT",
            shares: 50,
            spotPrice: 400,
            currency: "USD",
            signal: "BULLISH",
            conviction: 5,
          }, // $20,000 (already > 20% cap)
          {
            ticker: "INTC",
            shares: 10,
            spotPrice: 30,
            currency: "USD",
            signal: "BEARISH",
            conviction: 2,
          }, // skipped_bearish in conviction mode
          {
            ticker: "0700.HK",
            shares: 100,
            spotPrice: 390,
            currency: "HKD",
            boardLot: 100,
            signal: "BULLISH",
            conviction: 4,
          }, // HK$39,000/lot -> save_for_lot on small deposit
        ]}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={20}
      />,
    );
    fireEvent.click(screen.getByTestId("payday-mode-bullish"));
    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "500" },
    });
    expect(
      screen.queryByTestId("payday-save-note-btn"),
    ).not.toBeInTheDocument();

    // 3. Zero deposit -> 0 buy rows -> hidden
    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "0" },
    });
    expect(
      screen.queryByTestId("payday-save-note-btn"),
    ).not.toBeInTheDocument();
  });

  it("saves US top buy plan note on click, plays 'complete', flips to single-SVG emerald Saved (zero literal ✓), and reverts after 2000ms", () => {
    vi.useFakeTimers();
    try {
      const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

      render(
        <PortfolioPaydayDcaCard
          holdings={usHoldings}
          displayCurrency="USD"
          fxRate={7.78}
          maxSingleNameCapPct={50}
        />,
      );

      const saveBtn = screen.getByTestId("payday-save-note-btn");
      expect(saveBtn).toHaveAttribute("data-saved", "false");
      expect(saveBtn).toHaveTextContent("Save Note");
      expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(saveBtn.textContent).not.toContain("✓");

      fireEvent.click(saveBtn);

      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn).toHaveTextContent("Saved");
      expect(saveBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(saveBtn.style.color).toBe("var(--al-green-fg)");
      expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(saveBtn.textContent).not.toContain("✓");
      expect(saveBtn.textContent).not.toContain("✔");

      // Persisted under top buy ticker NVDA
      const expectedPlan = computePaydayDcaPlan({
        holdings: usHoldings,
        depositDisplay: 1_500,
        displayCurrency: "USD",
        fxRate: 7.78,
        strategy: "underweight",
        maxSingleNameCapPct: 50,
      });
      const expectedTopBuy = expectedPlan.rows.find(
        (r) => r.status === "buy" && r.suggestedShares > 0,
      )!;
      const savedEntry = getTickerNote("NVDA");
      expect(savedEntry).not.toBeNull();
      expect(savedEntry!.note).toBe(
        buildPaydayDcaNoteSummary({
          plan: expectedPlan,
          topBuyRow: expectedTopBuy,
          displayPrefix: "$",
          hideMoney: false,
        }),
      );
      expect(savedEntry!.note).toContain("[Payday DCA · Rebalance Underweight]");
      expect(savedEntry!.note).toContain("Buy 10 sh");
      expect(savedEntry!.note).toContain("Spend $1,000");
      expect(getTickerNote("MSFT")).toBeNull();

      // Reverts cleanly at exactly 2000ms
      act(() => {
        vi.advanceTimersByTime(1999);
      });
      expect(saveBtn).toHaveAttribute("data-saved", "true");

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(saveBtn).toHaveAttribute("data-saved", "false");
      expect(saveBtn).toHaveTextContent("Save Note");
    } finally {
      vi.useRealTimers();
    }
  });

  it("saves under HKEX .HK top buy ticker with board-lot count and HK$ spend", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioPaydayDcaCard
        holdings={[
          {
            ticker: "1299.HK",
            shares: 200,
            spotPrice: 70,
            currency: "HKD",
            boardLot: 200,
          },
          { ticker: "NVDA", shares: 10, spotPrice: 150, currency: "USD" },
        ]}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={80}
      />,
    );

    fireEvent.click(screen.getByTestId("payday-preset-25000"));
    fireEvent.click(screen.getByTestId("payday-mode-nontech"));
    soundSpy.mockClear();

    const saveBtn = screen.getByTestId("payday-save-note-btn");
    fireEvent.click(saveBtn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(saveBtn).toHaveAttribute("data-saved", "true");

    const savedHkNote = getTickerNote("1299.HK");
    expect(savedHkNote).not.toBeNull();
    expect(savedHkNote!.note).toContain("[Payday DCA · Balance Non-Tech]");
    expect(savedHkNote!.note).toContain("1299.HK");
    expect(savedHkNote!.note).toContain("Buy 200 sh (1 lot)");
    expect(savedHkNote!.note).toContain("Spend HK$14,000");
    expect(getTickerNote("NVDA")).toBeNull();
  });

  it("respects Hide $ toggle when saving note (zero $/HK$ leaked) and auto-resets confirmation when privacy mask toggles", () => {
    render(
      <PortfolioPaydayDcaCard
        holdings={mixedHkUsHoldings}
        displayCurrency="HKD"
        fxRate={7.8}
        maxSingleNameCapPct={60}
      />,
    );

    // Set HK$35,000 + Non-Tech so 1299.HK buys 1 full lot (HK$14,000) as top buy row
    fireEvent.change(screen.getByTestId("payday-deposit-input"), {
      target: { value: "35000" },
    });
    fireEvent.click(screen.getByTestId("payday-mode-nontech"));

    // Enable Hide $ before saving
    const privacyBtn = screen.getByTestId("payday-privacy-toggle-btn");
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");

    const saveBtn = screen.getByTestId("payday-save-note-btn");
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");

    const maskedEntry = getTickerNote("1299.HK");
    expect(maskedEntry).not.toBeNull();
    expect(maskedEntry!.note).toContain("Spend [Hidden]");
    expect(maskedEntry!.note).toContain("Deployed ");
    expect(maskedEntry!.note).not.toMatch(/(?:HK\$|US\$|\$)\s?[\d,]+/);
    expect(maskedEntry!.note).not.toContain("$");

    // Toggling Hide $ OFF immediately auto-resets Saved state via scoped key (zero useEffect setState)
    fireEvent.click(privacyBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "false");
    expect(saveBtn).toHaveTextContent("Save Note");

    // Re-saving unmasked restores exact HK$ spend
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    const openEntry = getTickerNote("1299.HK");
    expect(openEntry!.note).toContain("Spend HK$14,000");
    expect(openEntry!.note).not.toContain("[Hidden]");
  });

  it("auto-resets Saved confirmation on strategy or deposit switch and cleans up pending timeout on unmount", () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

      const { unmount } = render(
        <PortfolioPaydayDcaCard
          holdings={mixedHkUsHoldings}
          displayCurrency="HKD"
          fxRate={7.8}
          maxSingleNameCapPct={60}
        />,
      );

      fireEvent.click(screen.getByTestId("payday-preset-25000"));
      const saveBtn = screen.getByTestId("payday-save-note-btn");

      // 1. Save -> switch strategy -> auto-resets immediately before 2000ms
      fireEvent.click(saveBtn);
      expect(saveBtn).toHaveAttribute("data-saved", "true");

      fireEvent.click(screen.getByTestId("payday-mode-nontech"));
      expect(saveBtn).toHaveAttribute("data-saved", "false");
      expect(saveBtn).toHaveTextContent("Save Note");

      // 2. Save -> change deposit -> auto-resets immediately before 2000ms
      fireEvent.click(saveBtn);
      expect(saveBtn).toHaveAttribute("data-saved", "true");

      fireEvent.change(screen.getByTestId("payday-deposit-input"), {
        target: { value: "30000" },
      });
      expect(saveBtn).toHaveAttribute("data-saved", "false");
      expect(saveBtn).toHaveTextContent("Save Note");

      // 3. Save -> unmount while timer pending -> clearTimeout cleans up timer
      clearTimeoutSpy.mockClear();
      fireEvent.click(saveBtn);
      expect(saveBtn).toHaveAttribute("data-saved", "true");

      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(4000);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("enforces solid non-glass styling, zero backdrop-blur, print:hidden, mobile wrap safety, and zero duplicate checkmarks on payday-save-note-btn", () => {
    const { container } = render(
      <PortfolioPaydayDcaCard
        holdings={usHoldings}
        displayCurrency="USD"
        fxRate={7.78}
        maxSingleNameCapPct={50}
      />,
    );

    const card = screen.getByTestId("portfolio-payday-dca-card");
    const saveBtn = screen.getByTestId("payday-save-note-btn");

    expect(saveBtn.className).toContain("al-chip-btn");
    expect(saveBtn.className).toContain("al-print-hide");
    expect(saveBtn.className).toContain("print:hidden");
    expect(saveBtn.className).toContain("shrink-0");
    expect(saveBtn.className).toContain("whitespace-nowrap");
    expect(saveBtn.className).not.toContain("al-glass");
    expect(saveBtn.className).not.toContain("backdrop-blur");

    // Parent action bar preserves mobile-safe wrap & print hygiene
    const actionBar = saveBtn.parentElement!;
    expect(actionBar.className).toContain("min-w-0");
    expect(actionBar.className).toContain("max-w-full");
    expect(actionBar.className).toContain("flex-wrap");
    expect(actionBar.className).toContain("print:hidden");

    // Idle & Saved states keep zero .al-glass, zero backdrop-blur, and zero literal ✓/✔
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(saveBtn.textContent).not.toContain("✓");
    expect(saveBtn.textContent).not.toContain("✔");
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");
  });
});
