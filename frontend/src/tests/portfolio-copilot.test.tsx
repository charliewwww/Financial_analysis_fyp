/**
 * Unit & component tests for Cycle 68 Track 68A:
 * Personal Portfolio Co-Pilot (`portfolio-store`, `PortfolioCopilotPanel`, `/portfolio`).
 *
 * Covers:
 * - portfolio-store CRUD, sample HK/US loader, clear, and HKEX/US auto-currency detection
 * - evaluatePortfolioPrescriptions triggering STOP_AT_RISK, TRIM_PROTECT (overweight >25%,
 *   pre-earnings gain lock, bearish gain lock), ADD_PULLBACK, and HOLD + exact -3%/-5%
 *   overnight drawdown math on invested equity (excluding idle cash)
 * - recommendIdleCashDeployment authentic HKEX board-lot sizing (0700.HK 100 sh/lot,
 *   1299.HK 200 sh/lot), affordability filter, and >18% concentration / <=14d earnings penalties
 * - PortfolioCopilotPanel interactive flow: empty state -> Load Sample HK/US Portfolio ->
 *   HK$ <-> US$ currency toggle -> custom holding add/update -> Arm Stop & Arm Pullback syncing
 *   live with level-alerts-store -> Copy Plan (2s emerald "✓ Copied plan") -> Print / PDF +
 *   print-only <section data-testid="portfolio-print-masthead">
 * - Next.js 16 page export guard: Object.keys(await import("@/app/portfolio/page")) === ["default"]
 */

import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PortfolioCopilotPanel } from "@/components/PortfolioCopilotPanel";
import * as api from "@/lib/api";
import type { MarketCatalystItem } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  upsertSingleLevelAlert,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  buildPortfolioCopilotMarkdown,
  clearPortfolioState,
  evaluatePortfolioPrescriptions,
  getPortfolioState,
  HOLDING_THESIS_TAGS,
  loadSampleHkUsPortfolio,
  PORTFOLIO_CHANGE_EVENT,
  PORTFOLIO_HOLDINGS_CHANGE_EVENT,
  PORTFOLIO_STORAGE_KEY,
  recommendIdleCashDeployment,
  removePortfolioHolding,
  SAMPLE_HK_US_PORTFOLIO,
  setPortfolioIdleCash,
  updateHoldingThesis,
  upsertPortfolioHolding,
  type PortfolioState,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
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
    sma50?: number;
  },
): SignalCard {
  const {
    ticker,
    signal,
    spot,
    support,
    resistance,
    sma20,
    sma50,
    ...rest
  } = overrides;
  const currency = ticker.toUpperCase().endsWith(".HK") ? "HKD" : "USD";
  const price_snapshot =
    spot != null ? [{ ticker, price: spot, currency }] : [];
  const techRow: Record<string, unknown> = { ticker };
  if (spot != null) techRow.current_price = spot;
  if (support != null) techRow.support_level = support;
  if (resistance != null) techRow.resistance_level = resistance;
  if (sma20 != null) techRow.sma_20 = sma20;
  if (sma50 != null) techRow.sma_50 = sma50;
  const technical_snapshot =
    Object.keys(techRow).length > 1 ? [techRow] : [];

  return {
    id: 1,
    ticker,
    run_id: "run-1",
    agent_id: 1,
    signal,
    conviction: 4,
    one_line: `${ticker} thesis`,
    key_catalyst: "Earnings momentum",
    key_risk: rest.key_risk ?? null,
    confidence: 0.84,
    signal_type: "equity",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: null,
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot,
    technical_snapshot,
    created_at: "2026-12-22T00:00:00Z",
    status: "published",
    ...rest,
  };
}

function makeCatalyst(
  overrides: Partial<MarketCatalystItem> & { ticker: string },
): MarketCatalystItem {
  return {
    earnings_date: "2027-02-15",
    days_to_earnings: 45,
    is_earnings_estimate: true,
    eps_estimate_avg: 2.5,
    eps_estimate_low: 2.3,
    eps_estimate_high: 2.7,
    revenue_estimate_avg: 10_000_000_000,
    ex_dividend_date: null,
    dividend_date: null,
    days_to_dividend: null,
    event_risk_level: "clear",
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  resetPersonalRiskProfile();

  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeCard({
        id: 101,
        ticker: "0700.HK",
        signal: "BULLISH",
        spot: 390,
        sma20: 382,
        support: 365,
        resistance: 445,
        confidence: 0.88,
      }),
      makeCard({
        id: 102,
        ticker: "NVDA",
        signal: "BULLISH",
        spot: 148,
        sma20: 142,
        support: 134,
        resistance: 175,
        confidence: 0.86,
      }),
      makeCard({
        id: 103,
        ticker: "MSFT",
        signal: "NEUTRAL",
        spot: 442,
        sma20: 438,
        support: 420,
        resistance: 470,
        confidence: 0.78,
      }),
      makeCard({
        id: 104,
        ticker: "1299.HK",
        signal: "BULLISH",
        spot: 71,
        sma20: 69,
        support: 65,
        resistance: 82,
        confidence: 0.82,
      }),
      makeCard({
        id: 105,
        ticker: "9988.HK",
        signal: "BULLISH",
        spot: 96,
        sma20: 93,
        support: 86,
        resistance: 112,
        confidence: 0.9,
      }),
      makeCard({
        id: 106,
        ticker: "AVGO",
        signal: "BULLISH",
        spot: 195,
        sma20: 188,
        support: 174,
        resistance: 230,
        confidence: 0.87,
      }),
    ],
    total: 6,
    page: 1,
    page_size: 100,
  });

  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
    if (market === "hk") {
      return {
        market: { id: "hk", name: "Hong Kong", currency: "HKD" },
        scanned_at: 1766500000,
        count: 3,
        rows: [
          { ticker: "0700.HK", sectors: [], price: 395, change_1d_pct: 1.4, change_1w_pct: 3.1, volume: 12000000, error: null },
          { ticker: "1299.HK", sectors: [], price: 72, change_1d_pct: 0.8, change_1w_pct: 1.9, volume: 9000000, error: null },
          { ticker: "9988.HK", sectors: [], price: 98, change_1d_pct: 2.1, change_1w_pct: 4.0, volume: 18000000, error: null },
        ],
      };
    }
    return {
      market: { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766500000,
      count: 3,
      rows: [
        { ticker: "NVDA", sectors: [], price: 150, change_1d_pct: 1.8, change_1w_pct: 4.5, volume: 45000000, error: null },
        { ticker: "MSFT", sectors: [], price: 445, change_1d_pct: 0.5, change_1w_pct: 1.2, volume: 18000000, error: null },
        { ticker: "AVGO", sectors: [], price: 196, change_1d_pct: 1.2, change_1w_pct: 2.8, volume: 14000000, error: null },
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
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  resetPersonalRiskProfile();
  vi.clearAllMocks();
});

// ── 1. portfolio-store CRUD & Sample Loader ──────────────────────────────────

describe("portfolio-store CRUD, HKEX/US auto-currency & persistence", () => {
  it("upserts, auto-normalizes uppercase & HKD for *.HK, updates cash, loads sample, and clears cleanly", () => {
    const onChange = vi.fn();
    window.addEventListener(PORTFOLIO_CHANGE_EVENT, onChange);

    try {
      expect(getPortfolioState()).toEqual({
        holdings: [],
        idleCashUsd: 0,
        idleCashHkd: 0,
      });

      const hkHolding = upsertPortfolioHolding({
        ticker: " 0700.hk ",
        shares: 200,
        avgCost: 352,
        currency: "USD", // should be auto-overridden to HKD for *.HK
      });
      expect(hkHolding).not.toBeNull();
      expect(hkHolding?.ticker).toBe("0700.HK");
      expect(hkHolding?.currency).toBe("HKD");

      const usHolding = upsertPortfolioHolding({
        ticker: "nvda",
        shares: 15,
        avgCost: 136.5,
      });
      expect(usHolding?.ticker).toBe("NVDA");
      expect(usHolding?.currency).toBe("USD");

      // Upsert existing ticker updates in place without duplicating
      const updatedNvda = upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 25,
        avgCost: 140,
      });
      expect(updatedNvda?.id).toBe(usHolding?.id);
      expect(getPortfolioState().holdings).toHaveLength(2);
      expect(
        getPortfolioState().holdings.find((h) => h.ticker === "NVDA")?.shares,
      ).toBe(25);

      // Idle cash updates
      setPortfolioIdleCash({ idleCashUsd: 15000, idleCashHkd: 80000 });
      expect(getPortfolioState().idleCashUsd).toBe(15000);
      expect(getPortfolioState().idleCashHkd).toBe(80000);

      // Persisted in localStorage under exact storage key
      expect(window.localStorage.getItem(PORTFOLIO_STORAGE_KEY)).toContain(
        "0700.HK",
      );

      // Remove by ID
      removePortfolioHolding(hkHolding!.id);
      expect(getPortfolioState().holdings.map((h) => h.ticker)).toEqual([
        "NVDA",
      ]);

      // Load sample HK/US portfolio
      const sample = loadSampleHkUsPortfolio();
      expect(sample.holdings.map((h) => h.ticker)).toEqual([
        "0700.HK",
        "NVDA",
        "MSFT",
        "1299.HK",
      ]);
      expect(sample.idleCashUsd).toBe(12000);
      expect(sample.idleCashHkd).toBe(120000);
      expect(SAMPLE_HK_US_PORTFOLIO.holdings[0]).toMatchObject({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 352,
        currency: "HKD",
      });

      // Clear state removes localStorage key
      clearPortfolioState();
      expect(getPortfolioState().holdings).toHaveLength(0);
      expect(getPortfolioState().idleCashUsd).toBe(0);
      expect(window.localStorage.getItem(PORTFOLIO_STORAGE_KEY)).toBeNull();
      expect(onChange).toHaveBeenCalled();
    } finally {
      window.removeEventListener(PORTFOLIO_CHANGE_EVENT, onChange);
    }
  });
});

// ── 2. Prescription Engine & Overnight Drawdown Math ─────────────────────────

describe("evaluatePortfolioPrescriptions (verdicts & -3%/-5% shock math)", () => {
  it("triggers STOP_AT_RISK (near stop & bearish deep loss), TRIM_PROTECT (>25% wt & pre-earnings gain), ADD_PULLBACK, and HOLD", () => {
    const state: PortfolioState = {
      holdings: [
        // 1) STOP_AT_RISK via <= 2.5% above extracted stop (spot 102 vs stop 100 -> 2.0%)
        {
          id: "h-stop",
          ticker: "AMD",
          shares: 50,
          avgCost: 110,
          currency: "USD",
          addedAt: "2026-10-01T00:00:00Z",
        },
        // 2) STOP_AT_RISK via <= -7% unrealized loss with BEARISH consensus (spot 90 vs avg 100 -> -10%)
        {
          id: "h-bear-loss",
          ticker: "INTC",
          shares: 50,
          avgCost: 100,
          currency: "USD",
          addedAt: "2026-10-02T00:00:00Z",
        },
        // 3) TRIM_PROTECT via > 25% weight concentration (300 sh @ $100 = $30,000 of ~$100,000 equity = 30%)
        {
          id: "h-overweight",
          ticker: "AAPL",
          shares: 300,
          avgCost: 95,
          currency: "USD",
          addedAt: "2026-10-03T00:00:00Z",
        },
        // 4) TRIM_PROTECT via upcoming earnings <= 14d AND unrealized gain >= +6% (spot 112 vs avg 100 -> +12%)
        {
          id: "h-earn-trim",
          ticker: "META",
          shares: 80,
          avgCost: 100,
          currency: "USD",
          addedAt: "2026-10-04T00:00:00Z",
        },
        // 5) ADD_PULLBACK via BULLISH + weight < 15% + no imminent earnings + R:R >= 1.5
        //    (spot 100, stop 90, resistance 125 -> R:R = 25/10 = 2.5)
        {
          id: "h-add",
          ticker: "NVDA",
          shares: 80,
          avgCost: 96,
          currency: "USD",
          addedAt: "2026-10-05T00:00:00Z",
        },
        // 6) HOLD default balanced posture (NEUTRAL, weight ~10%, well above stop)
        {
          id: "h-hold",
          ticker: "MSFT",
          shares: 100,
          avgCost: 100,
          currency: "USD",
          addedAt: "2026-10-06T00:00:00Z",
        },
      ],
      idleCashUsd: 26440,
      idleCashHkd: 0,
    };

    // Total invested USD:
    // AMD: 50 * 102 = 5,100
    // INTC: 50 * 90 = 4,500
    // AAPL: 300 * 100 = 30,000
    // META: 80 * 112 = 8,960
    // NVDA: 80 * 100 = 8,000
    // MSFT: 100 * 105 = 10,500
    // Invested = 67,060; Cash = 26,440; Total Equity = 93,500
    // AAPL weight = 30,000 / 93,500 = 32.1% (> 25%)
    // NVDA weight = 8,000 / 93,500 = 8.6% (< 15%)
    const cardsByTicker: Record<string, SignalCard[]> = {
      AMD: [
        makeCard({
          ticker: "AMD",
          signal: "BULLISH",
          spot: 108,
          support: 100,
          resistance: 130,
        }),
      ],
      INTC: [
        makeCard({
          ticker: "INTC",
          signal: "BEARISH",
          spot: 90,
        }),
      ],
      AAPL: [
        makeCard({
          ticker: "AAPL",
          signal: "BULLISH",
          spot: 100,
          support: 88,
          resistance: 118,
        }),
      ],
      META: [
        makeCard({
          ticker: "META",
          signal: "BULLISH",
          spot: 112,
          support: 98,
          resistance: 130,
        }),
      ],
      NVDA: [
        makeCard({
          ticker: "NVDA",
          signal: "BULLISH",
          spot: 100,
          sma20: 96,
          support: 90,
          resistance: 125,
        }),
      ],
      MSFT: [
        makeCard({
          ticker: "MSFT",
          signal: "NEUTRAL",
          spot: 105,
          support: 92,
          resistance: 115,
        }),
      ],
    };

    const liveQuotesByTicker: Record<string, number> = {
      AMD: 102,
      INTC: 90,
      AAPL: 100,
      META: 112,
      NVDA: 100,
      MSFT: 105,
    };

    const catalystsByTicker: Record<string, MarketCatalystItem> = {
      META: makeCatalyst({
        ticker: "META",
        days_to_earnings: 7,
        event_risk_level: "imminent",
      }),
      NVDA: makeCatalyst({
        ticker: "NVDA",
        days_to_earnings: 42,
      }),
    };

    const result = evaluatePortfolioPrescriptions({
      state,
      cardsByTicker,
      liveQuotesByTicker,
      catalystsByTicker,
      fxRate: 7.8,
    });

    const byTicker = new Map(result.rows.map((r) => [r.ticker, r]));

    expect(byTicker.get("AMD")?.action).toBe("STOP_AT_RISK");
    expect(byTicker.get("INTC")?.action).toBe("STOP_AT_RISK");
    expect(byTicker.get("AAPL")?.action).toBe("TRIM_PROTECT");
    expect(byTicker.get("META")?.action).toBe("TRIM_PROTECT");
    expect(byTicker.get("NVDA")?.action).toBe("ADD_PULLBACK");
    expect(byTicker.get("MSFT")?.action).toBe("HOLD");

    // Concentration alert strictly captures >25% single-name exposure
    expect(result.concentrationAlerts.map((a) => a.ticker)).toEqual(["AAPL"]);

    // Exact overnight -3% and -5% shock applies to invested equity ($67,060), excluding idle cash
    expect(result.investedUsd).toBe(67060);
    expect(result.totalEquityUsd).toBe(93500);
    expect(result.overnightShock3Usd).toBe(2011.8);
    expect(result.overnightShock5Usd).toBe(3353);
    expect(result.overnightShock3Hkd).toBeCloseTo(67060 * 7.8 * 0.03, 1);
    expect(result.overnightShock5Hkd).toBeCloseTo(67060 * 7.8 * 0.05, 1);

    // Markdown export contains tables & no paragraph walls
    const md = buildPortfolioCopilotMarkdown(
      result,
      [],
      "USD",
      7.8,
      new Date("2026-12-23T00:00:00Z"),
    );
    expect(md).toContain("# MarketPulse Personal Portfolio Co-Pilot (2026-12-23)");
    expect(md).toContain("| AMD |");
    expect(md).toContain("STOP AT RISK");
    expect(md).toContain("TRIM / PROTECT");
    expect(md).toContain("ADD PULLBACK");
  });

  it("triggers STOP_AT_RISK when spot breaches below stop and TRIM_PROTECT when BEARISH with >= +3% gain", () => {
    const state: PortfolioState = {
      holdings: [
        {
          id: "h-breach",
          ticker: "TSLA",
          shares: 10,
          avgCost: 240,
          currency: "USD",
          addedAt: "2026-10-01T00:00:00Z",
        },
        {
          id: "h-bear-gain",
          ticker: "0700.HK",
          shares: 100,
          avgCost: 350,
          currency: "HKD",
          addedAt: "2026-10-02T00:00:00Z",
        },
      ],
      idleCashUsd: 20000,
      idleCashHkd: 100000,
    };

    const result = evaluatePortfolioPrescriptions({
      state,
      cardsByTicker: {
        TSLA: [
          makeCard({
            ticker: "TSLA",
            signal: "BULLISH",
            spot: 235,
            support: 225,
            resistance: 270,
          }),
        ],
        "0700.HK": [
          makeCard({
            ticker: "0700.HK",
            signal: "BEARISH",
            spot: 368, // +5.1% gain vs avgCost 350
          }),
        ],
      },
      liveQuotesByTicker: {
        TSLA: 220, // breached below 225 support stop!
        "0700.HK": 368,
      },
      fxRate: 7.78,
    });

    const byTicker = new Map(result.rows.map((r) => [r.ticker, r]));
    expect(byTicker.get("TSLA")?.action).toBe("STOP_AT_RISK");
    expect(byTicker.get("TSLA")?.rationale).toMatch(/breached/i);
    expect(byTicker.get("0700.HK")?.action).toBe("TRIM_PROTECT");
    expect(byTicker.get("0700.HK")?.rationale).toMatch(/Bearish/i);
  });
});

// ── 3. Idle Cash Recommendations (HKEX Board Lots & Penalties) ───────────────

describe("recommendIdleCashDeployment (HKEX board lots & concentration penalty)", () => {
  it("penalizes setups with imminent earnings (<= 14d) behind clear diversified setups", () => {
    const state: PortfolioState = {
      holdings: [],
      idleCashUsd: 15000,
      idleCashHkd: 0,
    };

    const recs = recommendIdleCashDeployment({
      state,
      cardsByTicker: {
        META: [
          makeCard({
            ticker: "META",
            signal: "BULLISH",
            spot: 520,
            sma20: 510,
            support: 480,
            resistance: 600,
            confidence: 0.9,
          }),
        ],
        MSFT: [
          makeCard({
            ticker: "MSFT",
            signal: "BULLISH",
            spot: 430,
            sma20: 425,
            support: 400,
            resistance: 500,
            confidence: 0.85,
          }),
        ],
      },
      catalystsByTicker: {
        META: makeCatalyst({
          ticker: "META",
          days_to_earnings: 5,
          event_risk_level: "imminent",
        }),
        MSFT: makeCatalyst({
          ticker: "MSFT",
          days_to_earnings: 45,
          event_risk_level: "clear",
        }),
      },
      fxRate: 7.78,
    });

    expect(recs).toHaveLength(2);
    expect(recs[0].ticker).toBe("MSFT");
    expect(recs[1].ticker).toBe("META");
  });

  it("sizes authentic HKEX board lots (0700.HK 100 sh/lot, 1299.HK 200 sh/lot) and penalizes >18% weight", () => {
    const state: PortfolioState = {
      holdings: [
        {
          id: "h-nvda-heavy",
          ticker: "NVDA",
          shares: 100,
          avgCost: 150,
          currency: "USD",
          addedAt: "2026-11-01T00:00:00Z",
        },
      ],
      idleCashUsd: 10000,
      idleCashHkd: 120000,
    };

    const cardsByTicker: Record<string, SignalCard[]> = {
      // Already 30% weight -> penalized
      NVDA: [
        makeCard({
          ticker: "NVDA",
          signal: "BULLISH",
          spot: 150,
          sma20: 145,
          support: 135,
          resistance: 180,
          confidence: 0.9,
        }),
      ],
      // HKEX 0700.HK (100 sh/lot): entry 380 -> 1 lot = HK$38,000; 35% of 120k = 42,000 -> 1 lot (100 sh)
      "0700.HK": [
        makeCard({
          ticker: "0700.HK",
          signal: "BULLISH",
          spot: 390,
          sma20: 380,
          support: 355,
          resistance: 455,
          confidence: 0.88,
        }),
      ],
      // HKEX 1299.HK (200 sh/lot): entry 68 -> 1 lot = HK$13,600; 35% of 120k = 42,000 -> 3 lots (600 sh)
      "1299.HK": [
        makeCard({
          ticker: "1299.HK",
          signal: "BULLISH",
          spot: 70,
          sma20: 68,
          support: 62,
          resistance: 84,
          confidence: 0.86,
        }),
      ],
      // New US exposure: AVGO @ $200 pullback -> 35% of $10,000 = $3,500 -> 17 shares
      AVGO: [
        makeCard({
          ticker: "AVGO",
          signal: "BULLISH",
          spot: 205,
          sma20: 200,
          support: 185,
          resistance: 245,
          confidence: 0.89,
        }),
      ],
    };

    const recs = recommendIdleCashDeployment({
      state,
      cardsByTicker,
      fxRate: 7.78,
      existingWeightByTicker: {
        NVDA: 30, // > 18% weight -> heavily penalized, pushed out of top 3!
      },
    });

    expect(recs).toHaveLength(3);
    const tickers = recs.map((r) => r.ticker);
    expect(tickers).not.toContain("NVDA");
    expect(tickers).toContain("0700.HK");
    expect(tickers).toContain("1299.HK");
    expect(tickers).toContain("AVGO");

    const tencent = recs.find((r) => r.ticker === "0700.HK")!;
    expect(tencent.boardLotSize).toBe(100);
    expect(tencent.boardLots).toBe(1);
    expect(tencent.suggestedShares).toBe(100);
    expect(tencent.estimatedCost).toBe(38000);
    expect(tencent.currencyPrefix).toBe("HK$");
    expect(tencent.diversificationTag).toBe("Diversifies HKEX");

    const aia = recs.find((r) => r.ticker === "1299.HK")!;
    expect(aia.boardLotSize).toBe(200);
    expect(aia.boardLots).toBe(3);
    expect(aia.suggestedShares).toBe(600);
    expect(aia.estimatedCost).toBe(40800);

    const avgo = recs.find((r) => r.ticker === "AVGO")!;
    expect(avgo.boardLots).toBeNull();
    expect(avgo.suggestedShares).toBe(17);
    expect(avgo.estimatedCost).toBe(3400);
    expect(avgo.diversificationTag).toBe("New US Exposure");
  });

  it("filters out HKEX tickers when idleCashHkd cannot afford 1 board lot", () => {
    const state: PortfolioState = {
      holdings: [],
      idleCashUsd: 0,
      idleCashHkd: 20000, // cannot afford 1 lot of 0700.HK (100 * 380 = HK$38,000)
    };

    const recs = recommendIdleCashDeployment({
      state,
      cardsByTicker: {
        "0700.HK": [
          makeCard({
            ticker: "0700.HK",
            signal: "BULLISH",
            spot: 390,
            sma20: 380,
            support: 350,
            resistance: 450,
          }),
        ],
        "1299.HK": [
          makeCard({
            ticker: "1299.HK",
            signal: "BULLISH",
            spot: 70,
            sma20: 68,
            support: 62,
            resistance: 84,
          }),
        ],
      },
      fxRate: 7.78,
    });

    expect(recs.map((r) => r.ticker)).toEqual(["1299.HK"]);
    expect(recs[0].boardLots).toBe(1);
    expect(recs[0].suggestedShares).toBe(200);
  });
});

// ── 4. PortfolioCopilotPanel Interactive UI Tests ────────────────────────────

describe("PortfolioCopilotPanel interactive flow", () => {
  it("renders empty state -> loads sample -> toggles HK$ <-> US$ -> adds holding -> arms stops/pullbacks -> copies plan & prints", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    render(<PortfolioCopilotPanel />);

    // Print masthead always present as a <section>
    const masthead = screen.getByTestId("portfolio-print-masthead");
    expect(masthead.tagName).toBe("SECTION");

    // Empty state shown initially
    expect(screen.getByTestId("portfolio-empty-state")).toBeInTheDocument();
    const loadSampleBtn = screen.getByTestId("portfolio-load-sample-btn");

    // 1-click Load Sample HK/US Portfolio
    fireEvent.click(loadSampleBtn);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-kpi-strip")).toBeInTheDocument();
    });
    expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-row-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-row-MSFT")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-row-1299.HK")).toBeInTheDocument();

    // Toggle HK$ Equiv <-> US$ Equiv
    const currencyToggle = screen.getByTestId("portfolio-currency-toggle");
    expect(currencyToggle).toHaveTextContent("HK$ Equiv");
    expect(screen.getByTestId("portfolio-kpi-total-value").textContent).toMatch(
      /^HK\$/,
    );

    fireEvent.click(currencyToggle);
    expect(currencyToggle).toHaveTextContent("US$ Equiv");
    expect(screen.getByTestId("portfolio-kpi-total-value").textContent).toMatch(
      /^\$/,
    );

    // Add a custom holding via inline quick-add form
    fireEvent.change(screen.getByTestId("portfolio-input-ticker"), {
      target: { value: "aapl" },
    });
    fireEvent.change(screen.getByTestId("portfolio-input-shares"), {
      target: { value: "20" },
    });
    fireEvent.change(screen.getByTestId("portfolio-input-avg-cost"), {
      target: { value: "215" },
    });
    fireEvent.submit(screen.getByTestId("portfolio-add-form"));

    expect(screen.getByTestId("portfolio-row-AAPL")).toBeInTheDocument();

    // Arm Stop on NVDA syncs live with level-alerts-store
    const armNvdaStopBtn = screen.getByTestId("portfolio-arm-stop-NVDA");
    expect(armNvdaStopBtn).toHaveTextContent("Arm Stop");
    fireEvent.click(armNvdaStopBtn);

    expect(armNvdaStopBtn).toHaveTextContent("Stop Armed");
    const persistedAlerts = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) || "[]",
    ) as LevelAlertRule[];
    expect(
      persistedAlerts.some(
        (rule) => rule.ticker === "NVDA" && rule.kind === "stop",
      ),
    ).toBe(true);

    // Idle cash recommendations render on Rebalance & DCA tab & Arm Pullback syncs live with level-alerts-store
    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    await waitFor(() => {
      expect(
        screen.getByTestId("portfolio-cash-recommendations"),
      ).toBeInTheDocument();
      expect(screen.getByTestId("portfolio-rec-arm-9988.HK")).toBeInTheDocument();
    });
    const armPullbackBtn = screen.getByTestId("portfolio-rec-arm-9988.HK");
    fireEvent.click(armPullbackBtn);
    expect(armPullbackBtn).toHaveTextContent("Pullback Armed");

    const alertsAfterPullback = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) || "[]",
    ) as LevelAlertRule[];
    expect(
      alertsAfterPullback.some(
        (rule) => rule.ticker === "9988.HK" && rule.kind === "entry",
      ),
    ).toBe(true);

    // Return to Holdings tab before checking removal of custom AAPL holding
    fireEvent.click(screen.getByTestId("portfolio-tab-holdings"));

    // Copy Plan -> 2s emerald "✓ Copied plan" via copyTextToClipboard
    vi.useFakeTimers();
    const copyBtn = screen.getByTestId("portfolio-copy-plan-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy.mock.calls[0][0]).toContain(
      "MarketPulse Personal Portfolio Co-Pilot",
    );
    expect(copyBtn).toHaveTextContent("✓ Copied plan");

    await act(async () => {
      vi.advanceTimersByTime(2100);
    });
    expect(copyBtn).toHaveTextContent("Copy Plan");
    vi.useRealTimers();

    // Print / PDF invokes window.print()
    fireEvent.click(screen.getByTestId("portfolio-print-btn"));
    expect(printSpy).toHaveBeenCalledTimes(1);

    // Inline idle cash editing updates KPI total live
    const usdCashInput = screen.getByTestId("portfolio-cash-usd-input");
    fireEvent.change(usdCashInput, { target: { value: "22000" } });
    expect(getPortfolioState().idleCashUsd).toBe(22000);

    // Removing custom AAPL holding updates list immediately
    fireEvent.click(screen.getByTestId("portfolio-remove-AAPL"));
    expect(screen.queryByTestId("portfolio-row-AAPL")).not.toBeInTheDocument();

    // Verify ZERO al-glass classes used in PortfolioCopilotPanel
    expect(
      screen.getByTestId("portfolio-copilot-panel").querySelector(".al-glass"),
    ).toBeNull();

    copySpy.mockRestore();
    printSpy.mockRestore();
  });

  it("handles offline API failures gracefully with 7.78 FX fallback", async () => {
    vi.mocked(api.fetchSignals).mockRejectedValue(new Error("Offline"));
    vi.mocked(api.fetchMarketQuotes).mockRejectedValue(new Error("Offline"));
    vi.mocked(api.fetchMarketFx).mockRejectedValue(new Error("Offline"));
    vi.mocked(api.fetchMarketCatalysts).mockRejectedValue(new Error("Offline"));

    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-kpi-strip")).toBeInTheDocument();
    });
    expect(screen.getByTestId("portfolio-currency-toggle")).toHaveTextContent(
      "@ 7.78",
    );
    expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
  });
});

// ── 5. Next.js 16 Route Export Rule Guard ────────────────────────────────────

describe("/portfolio page Next.js 16 export compliance", () => {
  it("exports strictly default only (zero named exports) and mounts PortfolioCopilotPanel", async () => {
    const pageModule = await import("@/app/portfolio/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);
    expect(typeof pageModule.default).toBe("function");

    const Page = pageModule.default;
    render(<Page />);
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-copilot-panel")).toBeInTheDocument();
      expect(api.fetchSignals).toHaveBeenCalled();
    });
  });
});

// ── 6. Cycle 79 Track 79A: Buy-Thesis Tags, Anti-Panic Notes & Arm All Stops ─

describe("Cycle 79 Track 79A: Buy-Thesis Tags, Anti-Panic Notes & 1-Click Arm All Stops", () => {
  it("persists thesis tags & anti-panic notes via updateHoldingThesis, supports inline Save/Enter/Escape editing, and reflects customized preferredBroker in Copy Plan Markdown", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    try {
      expect(HOLDING_THESIS_TAGS).toEqual([
        "Compounder",
        "Swing",
        "Dividend",
        "Turnaround",
        "Hedge",
      ]);

      // 100% backwards-compatible with legacy stored holdings lacking thesisTag/note
      window.localStorage.setItem(
        PORTFOLIO_STORAGE_KEY,
        JSON.stringify({
          holdings: [
            {
              id: "legacy-nvda",
              ticker: "NVDA",
              shares: 10,
              avgCost: 120,
              currency: "USD",
              addedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
          idleCashUsd: 5000,
          idleCashHkd: 0,
        }),
      );
      const legacyParsed = getPortfolioState();
      expect(legacyParsed.holdings).toHaveLength(1);
      expect(legacyParsed.holdings[0].ticker).toBe("NVDA");
      expect(legacyParsed.holdings[0].thesisTag).toBeUndefined();
      expect(legacyParsed.holdings[0].note).toBeUndefined();

      // updateHoldingThesis persists cleanly and dispatches PORTFOLIO_HOLDINGS_CHANGE_EVENT
      const onHoldingsChange = vi.fn();
      window.addEventListener(PORTFOLIO_HOLDINGS_CHANGE_EVENT, onHoldingsChange);
      try {
        const updated = updateHoldingThesis("nvda", {
          thesisTag: "Hedge",
          note: "AI supply-chain anchor",
        });
        expect(updated).toMatchObject({
          ticker: "NVDA",
          thesisTag: "Hedge",
          note: "AI supply-chain anchor",
        });
        expect(onHoldingsChange).toHaveBeenCalledTimes(1);
        expect(window.localStorage.getItem(PORTFOLIO_STORAGE_KEY)).toContain(
          '"thesisTag":"Hedge"',
        );

        // Partial update preserves untouched field
        const noteOnly = updateHoldingThesis("NVDA", {
          note: "Revised anti-panic thesis",
        });
        expect(noteOnly?.thesisTag).toBe("Hedge");
        expect(noteOnly?.note).toBe("Revised anti-panic thesis");
      } finally {
        window.removeEventListener(
          PORTFOLIO_HOLDINGS_CHANGE_EVENT,
          onHoldingsChange,
        );
      }

      // Load realistic 4-holding HK/US sample portfolio with crisp default tags & theses
      const sample = loadSampleHkUsPortfolio();
      expect(
        sample.holdings.find((h) => h.ticker === "0700.HK"),
      ).toMatchObject({
        thesisTag: "Compounder",
        note: "Core HKEX cash-flow & gaming moat",
      });
      expect(
        sample.holdings.find((h) => h.ticker === "1299.HK"),
      ).toMatchObject({
        thesisTag: "Dividend",
        note: "Defensive HK/Asia insurance anchor",
      });
      expect(sample.holdings.find((h) => h.ticker === "NVDA")).toMatchObject({
        thesisTag: "Compounder",
        note: "AI infrastructure capex leader",
      });
      expect(sample.holdings.find((h) => h.ticker === "MSFT")).toMatchObject({
        thesisTag: "Compounder",
        note: "Enterprise cloud & Copilot margin compounder",
      });

      render(<PortfolioCopilotPanel />);

      await waitFor(() => {
        expect(screen.getByTestId("portfolio-row-NVDA")).toBeInTheDocument();
      });

      // Default thesis tag badge + 1-line anti-panic caption displayed on rows
      expect(screen.getByTestId("portfolio-thesis-badge-NVDA")).toHaveTextContent(
        "Compounder",
      );
      expect(screen.getByTestId("portfolio-thesis-note-NVDA")).toHaveTextContent(
        "AI infrastructure capex leader",
      );

      // Edit trigger is print:hidden
      const editNvdaBtn = screen.getByTestId("portfolio-edit-thesis-NVDA");
      expect(editNvdaBtn.className).toContain("print:hidden");

      // Open editor -> modify tag & note -> Escape cancels cleanly with zero persistence/audio
      fireEvent.click(editNvdaBtn);
      fireEvent.click(screen.getByTestId("portfolio-thesis-tag-pill-NVDA-Swing"));
      const nvdaNoteInput = screen.getByTestId("portfolio-thesis-note-input-NVDA");
      fireEvent.change(nvdaNoteInput, {
        target: { value: "Temporary unsaved draft" },
      });
      fireEvent.keyDown(nvdaNoteInput, { key: "Escape" });

      expect(
        screen.queryByTestId("portfolio-thesis-note-input-NVDA"),
      ).not.toBeInTheDocument();
      expect(
        getPortfolioState().holdings.find((h) => h.ticker === "NVDA"),
      ).toMatchObject({
        thesisTag: "Compounder",
        note: "AI infrastructure capex leader",
      });
      expect(soundSpy).not.toHaveBeenCalledWith("tick");

      // Re-open editor -> select Swing + update note -> click Save -> persists & plays tick
      fireEvent.click(screen.getByTestId("portfolio-edit-thesis-NVDA"));
      fireEvent.click(screen.getByTestId("portfolio-thesis-tag-pill-NVDA-Swing"));
      fireEvent.change(screen.getByTestId("portfolio-thesis-note-input-NVDA"), {
        target: { value: "Blackwell rack ramp swing sleeve" },
      });
      fireEvent.click(screen.getByTestId("portfolio-thesis-save-NVDA"));

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(screen.getByTestId("portfolio-thesis-badge-NVDA")).toHaveTextContent(
        "Swing",
      );
      expect(screen.getByTestId("portfolio-thesis-note-NVDA")).toHaveTextContent(
        "Blackwell rack ramp swing sleeve",
      );
      expect(
        getPortfolioState().holdings.find((h) => h.ticker === "NVDA"),
      ).toMatchObject({
        thesisTag: "Swing",
        note: "Blackwell rack ramp swing sleeve",
      });

      // Open editor on 0700.HK -> pick Turnaround + press Enter -> saves & plays tick
      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("portfolio-edit-thesis-0700.HK"));
      fireEvent.click(
        screen.getByTestId("portfolio-thesis-tag-pill-0700.HK-Turnaround"),
      );
      const hkNoteInput = screen.getByTestId(
        "portfolio-thesis-note-input-0700.HK",
      );
      fireEvent.change(hkNoteInput, {
        target: { value: "Buyback yield + evergreen games cash flow" },
      });
      fireEvent.keyDown(hkNoteInput, { key: "Enter" });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(
        screen.getByTestId("portfolio-thesis-badge-0700.HK"),
      ).toHaveTextContent("Turnaround");
      expect(
        screen.getByTestId("portfolio-thesis-note-0700.HK"),
      ).toHaveTextContent("Buyback yield + evergreen games cash flow");

      // Personalized preferredBroker reflected in Copy Plan Markdown header when customized
      act(() => {
        savePersonalRiskProfile({ preferredBroker: "IBKR" });
      });

      await act(async () => {
        fireEvent.click(screen.getByTestId("portfolio-copy-plan-btn"));
      });
      expect(copySpy).toHaveBeenCalledTimes(1);
      const copiedMarkdown = copySpy.mock.calls[0][0];
      expect(copiedMarkdown.split("\n")[0]).toContain("IBKR");
      expect(copiedMarkdown).toContain("| Preferred Broker | IBKR |");
      expect(copiedMarkdown).toContain("[Swing] Blackwell rack ramp swing sleeve");
    } finally {
      soundSpy.mockRestore();
      copySpy.mockRestore();
    }
  });

  it("batch-arms all missing stops via 1-click Arm All Stops (N), syncs level-alerts-store, plays arm sound, updates exposure to 100% protected, and hides cleanly after 2s", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    // Omit signal support on 1299.HK to verify fallback stop calculation & live 75% -> 100% coverage jump
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({
          id: 701,
          ticker: "0700.HK",
          signal: "BULLISH",
          spot: 390,
          support: 365,
          resistance: 445,
        }),
        makeCard({
          id: 702,
          ticker: "NVDA",
          signal: "BULLISH",
          spot: 148,
          support: 134,
          resistance: 175,
        }),
        makeCard({
          id: 703,
          ticker: "MSFT",
          signal: "NEUTRAL",
          spot: 442,
          support: 420,
          resistance: 470,
        }),
        makeCard({
          id: 704,
          ticker: "1299.HK",
          signal: "BULLISH",
          spot: 71,
        }),
      ],
      total: 4,
      page: 1,
      page_size: 100,
    });

    try {
      loadSampleHkUsPortfolio();
      render(<PortfolioCopilotPanel />);

      await waitFor(() => {
        expect(screen.getByTestId("exposure-stop-coverage")).toHaveTextContent(
          "3 / 4 holdings protected",
        );
      });

      // Initially 0 of 4 holdings armed in level-alerts-store -> Arm All Stops (4)
      const armAllBtn = screen.getByTestId("portfolio-arm-all-stops-btn");
      expect(armAllBtn).toHaveTextContent("Arm All Stops (4)");
      expect(armAllBtn.className).toContain("print:hidden");
      expect(armAllBtn.className).toContain("al-gold-gradient");

      // Arm 1 individual stop first -> count drops dynamically to Arm All Stops (3)
      fireEvent.click(screen.getByTestId("portfolio-arm-stop-NVDA"));
      expect(screen.getByTestId("portfolio-arm-all-stops-btn")).toHaveTextContent(
        "Arm All Stops (3)",
      );

      soundSpy.mockClear();
      vi.useFakeTimers();

      // 1-click Arm All Stops (3) -> arms all remaining stops in one batch
      fireEvent.click(screen.getByTestId("portfolio-arm-all-stops-btn"));

      expect(soundSpy).toHaveBeenCalledWith("arm");
      expect(soundSpy).toHaveBeenCalledTimes(1);

      const persistedAlerts = JSON.parse(
        window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) || "[]",
      ) as LevelAlertRule[];

      for (const ticker of ["0700.HK", "NVDA", "MSFT", "1299.HK"]) {
        const stopRule = persistedAlerts.find(
          (rule) =>
            rule.ticker === ticker &&
            rule.kind === "stop" &&
            rule.direction === "below",
        );
        expect(stopRule).toBeDefined();
        expect(stopRule!.price).toBeGreaterThan(0);
      }

      // PortfolioExposureCard live updates to 4 / 4 holdings protected (100%)
      expect(screen.getByTestId("exposure-stop-coverage")).toHaveTextContent(
        "4 / 4 holdings protected",
      );
      expect(screen.getByTestId("exposure-stop-coverage")).toHaveTextContent(
        "(100%)",
      );

      // Button flips to emerald "✓ All Stops Armed" & disabled for 2s
      const armedAllBtn = screen.getByTestId("portfolio-arm-all-stops-btn");
      expect(armedAllBtn).toHaveTextContent("✓ All Stops Armed");
      expect(armedAllBtn).toBeDisabled();
      expect(armedAllBtn.style.backgroundColor).toBe("var(--al-green-bg)");

      // After 2s, hides cleanly since every holding is armed
      act(() => {
        vi.advanceTimersByTime(2100);
      });
      expect(
        screen.queryByTestId("portfolio-arm-all-stops-btn"),
      ).not.toBeInTheDocument();

      vi.useRealTimers();

      // Adding a new holding without a stop resurfaces Arm All Stops (1)
      fireEvent.change(screen.getByTestId("portfolio-input-ticker"), {
        target: { value: "AAPL" },
      });
      fireEvent.change(screen.getByTestId("portfolio-input-shares"), {
        target: { value: "10" },
      });
      fireEvent.change(screen.getByTestId("portfolio-input-avg-cost"), {
        target: { value: "210" },
      });
      fireEvent.submit(screen.getByTestId("portfolio-add-form"));

      expect(screen.getByTestId("portfolio-arm-all-stops-btn")).toHaveTextContent(
        "Arm All Stops (1)",
      );
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("uses zero .al-glass classes across PortfolioCopilotPanel including inline thesis editor and Arm All Stops controls", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    });

    // Open inline buy-thesis editor and CSV modal to inspect full rendered surface
    fireEvent.click(screen.getByTestId("portfolio-edit-thesis-0700.HK"));
    const thesisEditor = screen.getByTestId("portfolio-thesis-editor-0700.HK");
    expect(thesisEditor.className).toContain("bg-white");
    expect(thesisEditor.className).toContain("dark:bg-[#161e2e]");
    expect(thesisEditor.className).not.toContain("al-glass");
    expect(thesisEditor.className).not.toContain("backdrop-blur");

    fireEvent.click(screen.getByTestId("portfolio-import-csv-btn"));
    expect(screen.getByTestId("portfolio-import-csv-modal")).toBeInTheDocument();

    const panel = screen.getByTestId("portfolio-copilot-panel");
    expect(panel.querySelector(".al-glass")).toBeNull();
    expect(panel.innerHTML).not.toContain("al-glass");
  });

  it("freezes rendered holdings row order while inline buy-thesis editing is open during incoming live quote/signal updates, then restores live urgency sort on close", async () => {
    type SignalsResult = Awaited<ReturnType<typeof api.fetchSignals>>;
    type QuotesResult = Awaited<ReturnType<typeof api.fetchMarketQuotes>>;
    type FxResult = Awaited<ReturnType<typeof api.fetchMarketFx>>;
    type CatalystsResult = Awaited<ReturnType<typeof api.fetchMarketCatalysts>>;

    let resolveSignals!: (value: SignalsResult) => void;
    let resolveUsQuotes!: (value: QuotesResult) => void;
    let resolveHkQuotes!: (value: QuotesResult) => void;
    let resolveFx!: (value: FxResult) => void;
    const catalystResolvers: Array<(value: CatalystsResult) => void> = [];

    vi.mocked(api.fetchSignals).mockImplementation(
      () => new Promise<SignalsResult>((resolve) => { resolveSignals = resolve; }),
    );
    vi.mocked(api.fetchMarketQuotes).mockImplementation((market) =>
      new Promise<QuotesResult>((resolve) => {
        if (market === "hk") resolveHkQuotes = resolve;
        else resolveUsQuotes = resolve;
      }),
    );
    vi.mocked(api.fetchMarketFx).mockImplementation(
      () => new Promise<FxResult>((resolve) => { resolveFx = resolve; }),
    );
    vi.mocked(api.fetchMarketCatalysts).mockImplementation(
      () =>
        new Promise<CatalystsResult>((resolve) => {
          catalystResolvers.push(resolve);
        }),
    );

    loadSampleHkUsPortfolio();
    const { container } = render(<PortfolioCopilotPanel />);

    const getDesktopTickerOrder = () =>
      Array.from(
        container.querySelectorAll<HTMLElement>('[data-testid^="portfolio-row-"]'),
      ).map((el) =>
        el.getAttribute("data-testid")!.replace("portfolio-row-", ""),
      );

    const getMobileTickerOrder = () =>
      Array.from(
        container.querySelectorAll<HTMLElement>(
          '[data-testid^="portfolio-mobile-card-"]',
        ),
      ).map((el) =>
        el.getAttribute("data-testid")!.replace("portfolio-mobile-card-", ""),
      );

    // Capture initial pre-hydration row order (all HOLD, sorted by cost-basis weight)
    const initialOrder = getDesktopTickerOrder();
    expect(initialOrder).toHaveLength(4);
    expect(getMobileTickerOrder()).toEqual(initialOrder);
    // 1299.HK starts behind 0700.HK / NVDA / MSFT before live quotes arrive
    expect(initialOrder[0]).not.toBe("1299.HK");

    // Open inline thesis editor on the first holding before live quotes hydrate
    const editedTicker = initialOrder[0];
    fireEvent.click(screen.getByTestId(`portfolio-edit-thesis-${editedTicker}`));
    const noteInput = screen.getByTestId(
      `portfolio-thesis-note-input-${editedTicker}`,
    );
    fireEvent.change(noteInput, {
      target: { value: "Mid-edit anti-panic thesis draft" },
    });

    // Hydrate live signals & quotes that flip 1299.HK into STOP_AT_RISK (highest urgency!)
    // and shift relative weights across every holding
    await act(async () => {
      resolveSignals({
        items: [
          makeCard({
            id: 901,
            ticker: "0700.HK",
            signal: "BULLISH",
            spot: 390,
            support: 350,
            resistance: 445,
          }),
          makeCard({
            id: 902,
            ticker: "NVDA",
            signal: "BULLISH",
            spot: 155,
            support: 130,
            resistance: 185,
          }),
          makeCard({
            id: 903,
            ticker: "MSFT",
            signal: "NEUTRAL",
            spot: 445,
            support: 410,
            resistance: 475,
          }),
          makeCard({
            id: 904,
            ticker: "1299.HK",
            signal: "BULLISH",
            spot: 70,
            support: 65,
            resistance: 84,
          }),
        ],
        total: 4,
        page: 1,
        page_size: 100,
      });
      resolveHkQuotes({
        market: { id: "hk", name: "Hong Kong", currency: "HKD" },
        scanned_at: 1766500100,
        count: 2,
        rows: [
          {
            ticker: "0700.HK",
            sectors: [],
            price: 392,
            change_1d_pct: 0.6,
            change_1w_pct: 1.8,
            volume: 11000000,
            error: null,
          },
          {
            ticker: "1299.HK",
            sectors: [],
            price: 60, // Breached HK$65 support stop -> STOP_AT_RISK!
            change_1d_pct: -6.2,
            change_1w_pct: -8.5,
            volume: 15000000,
            error: null,
          },
        ],
      });
      resolveUsQuotes({
        market: { id: "us", name: "US Equities", currency: "USD" },
        scanned_at: 1766500100,
        count: 2,
        rows: [
          {
            ticker: "NVDA",
            sectors: [],
            price: 160, // +17.2% gain above $136.50 cost basis (R:R < 1.5 -> HOLD until earnings catalyst)
            change_1d_pct: 4.2,
            change_1w_pct: 9.1,
            volume: 55000000,
            error: null,
          },
          {
            ticker: "MSFT",
            sectors: [],
            price: 448,
            change_1d_pct: 0.4,
            change_1w_pct: 1.0,
            volume: 17000000,
            error: null,
          },
        ],
      });
      resolveFx({
        pair: "USDHKD",
        rate: 7.78,
        inverse_rate: 1 / 7.78,
        as_of: "2026-12-23T00:00:00Z",
        source: "yfinance",
        cached: true,
      });
    });

    // Confirm live quotes & STOP AT RISK verdict genuinely hydrated in place
    await waitFor(() => {
      const aiaRow = screen.getByTestId("portfolio-row-1299.HK");
      expect(aiaRow).toHaveTextContent("HK$60.00");
      expect(aiaRow).toHaveTextContent("STOP AT RISK");
    });

    // Row order MUST remain strictly frozen while the thesis editor is open
    expect(getDesktopTickerOrder()).toEqual(initialOrder);
    expect(getMobileTickerOrder()).toEqual(initialOrder);
    expect(
      screen.getByTestId(`portfolio-thesis-note-input-${editedTicker}`),
    ).toHaveValue("Mid-edit anti-panic thesis draft");

    // Closing via Save immediately unfreezes & restores live action-urgency sort (1299.HK first!)
    fireEvent.click(screen.getByTestId(`portfolio-thesis-save-${editedTicker}`));

    expect(
      screen.queryByTestId(`portfolio-thesis-editor-${editedTicker}`),
    ).not.toBeInTheDocument();
    expect(getDesktopTickerOrder()[0]).toBe("1299.HK");
    expect(getMobileTickerOrder()[0]).toBe("1299.HK");
    expect(
      screen.getByTestId(`portfolio-thesis-note-${editedTicker}`),
    ).toHaveTextContent("Mid-edit anti-panic thesis draft");

    // Verify Cancel path also freezes against incoming catalyst re-sorts and immediately restores order on Cancel
    const postSaveOrder = getDesktopTickerOrder();
    expect(postSaveOrder).toEqual(["1299.HK", "0700.HK", "MSFT", "NVDA"]);

    fireEvent.click(screen.getByTestId("portfolio-edit-thesis-0700.HK"));

    // Resolve catalyst hydration flagging NVDA earnings in 5d (+17.2% gain -> TRIM_PROTECT!)
    await act(async () => {
      for (const resolve of catalystResolvers.splice(0)) {
        resolve({
          as_of: "2026-12-23T00:00:00Z",
          items: [
            makeCatalyst({
              ticker: "NVDA",
              days_to_earnings: 5,
              event_risk_level: "imminent",
            }),
          ],
        });
      }
    });

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-NVDA")).toHaveTextContent(
        "TRIM / PROTECT",
      );
    });

    // Order stays frozen while 0700.HK editor is open (NVDA does NOT jump ahead!)
    expect(getDesktopTickerOrder()).toEqual(postSaveOrder);
    expect(getMobileTickerOrder()).toEqual(postSaveOrder);

    // Clicking Cancel immediately unfreezes & lifts TRIM_PROTECT NVDA to index 1
    fireEvent.click(screen.getByTestId("portfolio-thesis-cancel-0700.HK"));
    expect(
      screen.queryByTestId("portfolio-thesis-editor-0700.HK"),
    ).not.toBeInTheDocument();
    expect(getDesktopTickerOrder()).toEqual([
      "1299.HK",
      "NVDA",
      "0700.HK",
      "MSFT",
    ]);
    expect(getMobileTickerOrder()).toEqual([
      "1299.HK",
      "NVDA",
      "0700.HK",
      "MSFT",
    ]);
  });
});

// ── 7. Cycle 118 Track 118A: Holdings Quick Filter & Instant Search Strip ────

describe("Cycle 118 Track 118A: Holdings Quick Filter & Instant Search Strip", () => {
  it("renders filter bar only when holdings exist, displays accurate slice counts, and omits conditional chips with 0 count", async () => {
    // Empty portfolio -> filter bar MUST NOT render
    const { unmount } = render(<PortfolioCopilotPanel />);
    expect(
      screen.queryByTestId("portfolio-holdings-filter-bar"),
    ).not.toBeInTheDocument();
    unmount();

    // US-only profitable holdings (1 with armed stop, 1 without) -> omits HKEX and Underwater
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 120,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 10,
      avgCost: 400,
      currency: "USD",
    });
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 134,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 150,
    });

    const { unmount: unmountUsOnly } = render(<PortfolioCopilotPanel />);
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-NVDA")).toBeInTheDocument();
    });

    const usFilterBar = screen.getByTestId("portfolio-holdings-filter-bar");
    expect(usFilterBar).toBeInTheDocument();
    const usGroup = within(usFilterBar).getByRole("group", {
      name: "Filter holdings",
    });
    expect(within(usGroup).getByTestId("portfolio-filter-all")).toHaveTextContent(
      "All (2)",
    );
    expect(within(usGroup).getByTestId("portfolio-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(usGroup).getByTestId("portfolio-filter-us")).toHaveTextContent(
      "US (2)",
    );
    expect(
      within(usGroup).getByTestId("portfolio-filter-no-stop"),
    ).toHaveTextContent("No Stop (1)");
    expect(screen.queryByTestId("portfolio-filter-hk")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-filter-underwater"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-holdings-filtered-count"),
    ).not.toBeInTheDocument();
    unmountUsOnly();

    // Full sample HK/US portfolio (all 4 profitable on default mock quotes, 0 armed stops)
    clearPortfolioState();
    clearAllLevelAlerts();
    loadSampleHkUsPortfolio();

    render(<PortfolioCopilotPanel />);
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    });

    expect(screen.getByTestId("portfolio-filter-all")).toHaveTextContent(
      "All (4)",
    );
    expect(screen.getByTestId("portfolio-filter-hk")).toHaveTextContent(
      "HKEX (2)",
    );
    expect(screen.getByTestId("portfolio-filter-us")).toHaveTextContent(
      "US (2)",
    );
    expect(screen.getByTestId("portfolio-filter-no-stop")).toHaveTextContent(
      "No Stop (4)",
    );
    expect(
      screen.queryByTestId("portfolio-filter-underwater"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Current Holdings (4)" }),
    ).toBeInTheDocument();
  });

  it("filters both desktop rows and mobile cards by HKEX, US, Underwater, and No Stop with live Showing X of Y readout", async () => {
    // Make 1299.HK underwater (spot HK$60 vs avgCost HK$67.50)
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
              change_1d_pct: 1.4,
              change_1w_pct: 3.1,
              volume: 12000000,
              error: null,
            },
            {
              ticker: "1299.HK",
              sectors: [],
              price: 60,
              change_1d_pct: -3.2,
              change_1w_pct: -5.4,
              volume: 9000000,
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
            change_1w_pct: 4.5,
            volume: 45000000,
            error: null,
          },
          {
            ticker: "MSFT",
            sectors: [],
            price: 445,
            change_1d_pct: 0.5,
            change_1w_pct: 1.2,
            volume: 18000000,
            error: null,
          },
        ],
      };
    });

    loadSampleHkUsPortfolio();
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 134,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 150,
    });

    const { container } = render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(
        screen.getByTestId("portfolio-filter-underwater"),
      ).toHaveTextContent("Underwater (1)");
    });

    const getDesktopTickers = () =>
      Array.from(
        container.querySelectorAll<HTMLElement>('[data-testid^="portfolio-row-"]'),
      )
        .map((el) => el.getAttribute("data-testid")!.replace("portfolio-row-", ""))
        .sort();

    const getMobileTickers = () =>
      Array.from(
        container.querySelectorAll<HTMLElement>(
          '[data-testid^="portfolio-mobile-card-"]',
        ),
      )
        .map((el) =>
          el.getAttribute("data-testid")!.replace("portfolio-mobile-card-", ""),
        )
        .sort();

    // HKEX (2)
    fireEvent.click(screen.getByTestId("portfolio-filter-hk"));
    expect(screen.getByTestId("portfolio-filter-hk")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getDesktopTickers()).toEqual(["0700.HK", "1299.HK"]);
    expect(getMobileTickers()).toEqual(["0700.HK", "1299.HK"]);
    expect(
      screen.getByTestId("portfolio-holdings-filtered-count"),
    ).toHaveTextContent("Showing 2 of 4");
    expect(
      screen.getByRole("heading", { name: "Current Holdings (4)" }),
    ).toBeInTheDocument();

    // US (2)
    fireEvent.click(screen.getByTestId("portfolio-filter-us"));
    expect(getDesktopTickers()).toEqual(["MSFT", "NVDA"]);
    expect(getMobileTickers()).toEqual(["MSFT", "NVDA"]);
    expect(
      screen.getByTestId("portfolio-holdings-filtered-count"),
    ).toHaveTextContent("Showing 2 of 4");

    // Underwater (1)
    fireEvent.click(screen.getByTestId("portfolio-filter-underwater"));
    expect(getDesktopTickers()).toEqual(["1299.HK"]);
    expect(getMobileTickers()).toEqual(["1299.HK"]);
    expect(
      screen.getByTestId("portfolio-holdings-filtered-count"),
    ).toHaveTextContent("Showing 1 of 4");

    // No Stop (3) -> excludes armed NVDA
    fireEvent.click(screen.getByTestId("portfolio-filter-no-stop"));
    expect(screen.getByTestId("portfolio-filter-no-stop")).toHaveTextContent(
      "No Stop (3)",
    );
    expect(getDesktopTickers()).toEqual(["0700.HK", "1299.HK", "MSFT"]);
    expect(getMobileTickers()).toEqual(["0700.HK", "1299.HK", "MSFT"]);
    expect(
      screen.getByTestId("portfolio-holdings-filtered-count"),
    ).toHaveTextContent("Showing 3 of 4");

    // Back to All (4)
    fireEvent.click(screen.getByTestId("portfolio-filter-all"));
    expect(getDesktopTickers()).toEqual(["0700.HK", "1299.HK", "MSFT", "NVDA"]);
    expect(getMobileTickers()).toEqual(["0700.HK", "1299.HK", "MSFT", "NVDA"]);
    expect(
      screen.queryByTestId("portfolio-holdings-filtered-count"),
    ).not.toBeInTheDocument();
  });

  it("auto-falls back to All cleanly when active No Stop filter drops to 0 after arming all stops", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-filter-no-stop")).toHaveTextContent(
        "No Stop (4)",
      );
    });

    // Activate No Stop filter
    fireEvent.click(screen.getByTestId("portfolio-filter-no-stop"));
    expect(screen.getByTestId("portfolio-filter-no-stop")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("portfolio-filter-all")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(
      screen.getByTestId("portfolio-holdings-filtered-count"),
    ).toHaveTextContent("Showing 4 of 4");

    // Click Arm All Stops -> No Stop count hits 0, chip hides, effective filter auto-falls back to All
    fireEvent.click(screen.getByTestId("portfolio-arm-all-stops-btn"));

    expect(
      screen.queryByTestId("portfolio-filter-no-stop"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("portfolio-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.queryByTestId("portfolio-holdings-filtered-count"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-row-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-mobile-card-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-mobile-card-NVDA")).toBeInTheDocument();

    // Adding a new unarmed holding resurfaces No Stop (1) without snapping away from All (5)
    fireEvent.change(screen.getByTestId("portfolio-input-ticker"), {
      target: { value: "AAPL" },
    });
    fireEvent.change(screen.getByTestId("portfolio-input-shares"), {
      target: { value: "10" },
    });
    fireEvent.change(screen.getByTestId("portfolio-input-avg-cost"), {
      target: { value: "215" },
    });
    fireEvent.submit(screen.getByTestId("portfolio-add-form"));

    expect(screen.getByTestId("portfolio-filter-no-stop")).toHaveTextContent(
      "No Stop (1)",
    );
    expect(screen.getByTestId("portfolio-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-row-AAPL")).toBeInTheDocument();
  });

  it("filters case-insensitively across ticker, thesis tag, and thesis note, and clears cleanly via the clear button", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    });

    const searchInput = screen.getByTestId("portfolio-holdings-search");
    expect(
      screen.queryByTestId("portfolio-holdings-search-clear"),
    ).not.toBeInTheDocument();

    // Case-insensitive ticker search
    fireEvent.change(searchInput, { target: { value: "nvda" } });
    expect(screen.getByTestId("portfolio-row-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-mobile-card-NVDA")).toBeInTheDocument();
    expect(screen.queryByTestId("portfolio-row-0700.HK")).not.toBeInTheDocument();
    expect(screen.queryByTestId("portfolio-row-MSFT")).not.toBeInTheDocument();
    expect(
      screen.getByTestId("portfolio-holdings-filtered-count"),
    ).toHaveTextContent("Showing 1 of 4");
    expect(
      screen.getByTestId("portfolio-holdings-search-clear"),
    ).toBeInTheDocument();

    // Case-insensitive thesis tag search ("Dividend" -> 1299.HK)
    fireEvent.change(searchInput, { target: { value: "DIVIDEND" } });
    expect(screen.getByTestId("portfolio-row-1299.HK")).toBeInTheDocument();
    expect(
      screen.getByTestId("portfolio-mobile-card-1299.HK"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("portfolio-row-NVDA")).not.toBeInTheDocument();
    expect(
      screen.getByTestId("portfolio-holdings-filtered-count"),
    ).toHaveTextContent("Showing 1 of 4");

    // Case-insensitive thesis note search ("copilot" -> MSFT note)
    fireEvent.change(searchInput, { target: { value: "copilot" } });
    expect(screen.getByTestId("portfolio-row-MSFT")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-mobile-card-MSFT")).toBeInTheDocument();
    expect(screen.queryByTestId("portfolio-row-1299.HK")).not.toBeInTheDocument();

    // Clear search button resets input & restores all 4 rows
    fireEvent.click(screen.getByTestId("portfolio-holdings-search-clear"));
    expect(searchInput).toHaveValue("");
    expect(
      screen.queryByTestId("portfolio-holdings-search-clear"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-holdings-filtered-count"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-row-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-row-MSFT")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-row-1299.HK")).toBeInTheDocument();
  });

  it("shows solid empty-filter state with 1-click Reset Filters when combined filter and search yield 0 rows", async () => {
    loadSampleHkUsPortfolio();
    const { container } = render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    });

    // Combine HKEX filter + US-only search ("copilot") -> 0 matches
    fireEvent.click(screen.getByTestId("portfolio-filter-hk"));
    fireEvent.change(screen.getByTestId("portfolio-holdings-search"), {
      target: { value: "copilot" },
    });

    const emptyFilter = screen.getByTestId("portfolio-holdings-empty-filter");
    expect(emptyFilter).toBeInTheDocument();
    expect(
      screen.getByTestId("portfolio-holdings-filtered-count"),
    ).toHaveTextContent("Showing 0 of 4");
    expect(
      container.querySelectorAll('[data-testid^="portfolio-row-"]'),
    ).toHaveLength(0);
    expect(
      container.querySelectorAll('[data-testid^="portfolio-mobile-card-"]'),
    ).toHaveLength(0);
    expect(container.querySelector("table")).toBeNull();

    // 1-click Reset Filters restores default All filter, clears search, and brings back rows
    const resetBtn = screen.getByTestId("portfolio-holdings-reset-filter-btn");
    expect(resetBtn).toHaveTextContent("Reset Filters");
    fireEvent.click(resetBtn);

    expect(
      screen.queryByTestId("portfolio-holdings-empty-filter"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("portfolio-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("portfolio-holdings-search")).toHaveValue("");
    expect(
      screen.queryByTestId("portfolio-holdings-filtered-count"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-row-NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-row-MSFT")).toBeInTheDocument();
    expect(screen.getByTestId("portfolio-row-1299.HK")).toBeInTheDocument();
  });

  it("fires playDeskSound('tick') on filter chip selection, search clear, and Reset Filters", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      loadSampleHkUsPortfolio();
      render(<PortfolioCopilotPanel />);

      await waitFor(() => {
        expect(screen.getByTestId("portfolio-filter-hk")).toBeInTheDocument();
      });

      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("portfolio-filter-hk"));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(soundSpy).toHaveBeenCalledTimes(1);

      soundSpy.mockClear();
      fireEvent.change(screen.getByTestId("portfolio-holdings-search"), {
        target: { value: "nonexistent-ticker" },
      });
      fireEvent.click(screen.getByTestId("portfolio-holdings-search-clear"));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(soundSpy).toHaveBeenCalledTimes(1);

      soundSpy.mockClear();
      fireEvent.change(screen.getByTestId("portfolio-holdings-search"), {
        target: { value: "nonexistent-ticker" },
      });
      fireEvent.click(
        screen.getByTestId("portfolio-holdings-reset-filter-btn"),
      );
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(soundSpy).toHaveBeenCalledTimes(1);
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("preserves frozenRowOrder during inline thesis editing even when a holdings filter is active", async () => {
    loadSampleHkUsPortfolio();
    const { container } = render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("portfolio-filter-hk"));
    const getVisibleDesktopOrder = () =>
      Array.from(
        container.querySelectorAll<HTMLElement>('[data-testid^="portfolio-row-"]'),
      ).map((el) =>
        el.getAttribute("data-testid")!.replace("portfolio-row-", ""),
      );

    const beforeEditOrder = getVisibleDesktopOrder();
    expect(beforeEditOrder).toHaveLength(2);
    expect(beforeEditOrder).toContain("0700.HK");
    expect(beforeEditOrder).toContain("1299.HK");

    fireEvent.click(screen.getByTestId("portfolio-edit-thesis-0700.HK"));
    expect(
      screen.getByTestId("portfolio-thesis-editor-0700.HK"),
    ).toBeInTheDocument();
    expect(getVisibleDesktopOrder()).toEqual(beforeEditOrder);

    fireEvent.click(screen.getByTestId("portfolio-thesis-cancel-0700.HK"));
    expect(getVisibleDesktopOrder()).toEqual(beforeEditOrder);
  });

  it("enforces craft invariants: print:hidden, zero .al-glass/backdrop-blur, high-contrast Light/Dark gold active pills without .al-chip-btn, and mobile-safe search sizing", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(
        screen.getByTestId("portfolio-holdings-filter-bar"),
      ).toBeInTheDocument();
    });

    const filterBar = screen.getByTestId("portfolio-holdings-filter-bar");
    expect(filterBar.className).toContain("print:hidden");
    expect(filterBar.className).toContain("min-w-0");
    expect(filterBar.className).toContain("max-w-full");
    expect(filterBar.className).toContain("flex-col");
    expect(filterBar.className).toContain("sm:flex-row");
    expect(filterBar.className).not.toContain("al-glass");
    expect(filterBar.className).not.toContain("backdrop-blur");
    expect(filterBar.querySelector(".al-glass")).toBeNull();
    expect(filterBar.innerHTML).not.toContain("al-glass");
    expect(filterBar.innerHTML).not.toContain("backdrop-blur");

    // Active gold pill uses exact high-contrast Light & Dark tokens without .al-chip-btn
    const allChip = screen.getByTestId("portfolio-filter-all");
    const hkChip = screen.getByTestId("portfolio-filter-hk");
    expect(allChip.className).toContain("border-[var(--al-gold)]");
    expect(allChip.className).toContain("bg-[#fef9eb]");
    expect(allChip.className).toContain("text-[#7c5a00]");
    expect(allChip.className).toContain("dark:bg-[#241d0c]");
    expect(allChip.className).toContain("dark:text-[#f5d57a]");
    expect(allChip.className).not.toContain("al-chip-btn");
    expect(allChip.className).not.toContain("al-glass");

    // Inactive chip uses solid neutral Light & Dark tokens
    expect(hkChip.className).toContain("border-[var(--al-outline)]");
    expect(hkChip.className).toContain("bg-slate-50");
    expect(hkChip.className).toContain("text-slate-700");
    expect(hkChip.className).toContain("dark:bg-[#1e293b]");
    expect(hkChip.className).toContain("dark:text-slate-200");
    expect(hkChip.className).not.toContain("al-glass");

    // Search input & wrapper sizing inside flex-col sm:flex-row (no bare flex-1!)
    const searchInput = screen.getByTestId("portfolio-holdings-search");
    expect(searchInput).toHaveAttribute(
      "placeholder",
      "Search ticker or thesis...",
    );
    expect(searchInput).toHaveAttribute("aria-label", "Search holdings");
    expect(searchInput.className).toContain("min-h-9");
    expect(searchInput.className).toContain("shrink-0");
    expect(searchInput.className).toContain("sm:w-52");

    const searchWrapper = searchInput.parentElement!;
    expect(searchWrapper.className).toContain("w-full");
    expect(searchWrapper.className).toContain("min-h-9");
    expect(searchWrapper.className).toContain("shrink-0");
    expect(searchWrapper.className).toContain("sm:w-52");
    expect(searchWrapper.className).not.toMatch(/\bflex-1\b/);

    // Trigger empty state and verify solid surface & zero .al-glass/backdrop-blur
    fireEvent.change(searchInput, { target: { value: "zz-no-match" } });
    const emptyState = screen.getByTestId("portfolio-holdings-empty-filter");
    expect(emptyState.className).toContain("bg-[var(--al-surface-card)]");
    expect(emptyState.className).not.toContain("al-glass");
    expect(emptyState.className).not.toContain("backdrop-blur");
    expect(emptyState.innerHTML).not.toContain("al-glass");
    expect(emptyState.innerHTML).not.toContain("backdrop-blur");
  });
});

// ── 8. Cycle 126 Track 126A: Master 1-Click Hide $ Privacy Mask ──────────────

describe("Cycle 126 Track 126A: Master 1-Click Hide $ Privacy Mask", () => {
  function buildPrivacySampleEvaluationAndRecs() {
    const state: PortfolioState = {
      holdings: [
        {
          id: "priv-hk",
          ticker: "0700.HK",
          shares: 200,
          avgCost: 352,
          currency: "HKD",
          thesisTag: "Compounder",
          note: "Core HKEX cash-flow moat",
          addedAt: "2026-10-01T00:00:00Z",
        },
        {
          id: "priv-us",
          ticker: "NVDA",
          shares: 15,
          avgCost: 136.5,
          currency: "USD",
          thesisTag: "Swing",
          note: "AI infrastructure rack ramp",
          addedAt: "2026-10-02T00:00:00Z",
        },
      ],
      idleCashUsd: 12000,
      idleCashHkd: 120000,
    };

    const cardsByTicker: Record<string, SignalCard[]> = {
      "0700.HK": [
        makeCard({
          id: 1261,
          ticker: "0700.HK",
          signal: "BULLISH",
          spot: 395,
          sma20: 382,
          support: 365,
          resistance: 445,
          confidence: 0.88,
        }),
      ],
      NVDA: [
        makeCard({
          id: 1262,
          ticker: "NVDA",
          signal: "BULLISH",
          spot: 150,
          sma20: 142,
          support: 134,
          resistance: 175,
          confidence: 0.86,
        }),
      ],
      "9988.HK": [
        makeCard({
          id: 1263,
          ticker: "9988.HK",
          signal: "BULLISH",
          spot: 98,
          sma20: 93,
          support: 86,
          resistance: 112,
          confidence: 0.9,
        }),
      ],
      AVGO: [
        makeCard({
          id: 1264,
          ticker: "AVGO",
          signal: "BULLISH",
          spot: 196,
          sma20: 188,
          support: 174,
          resistance: 230,
          confidence: 0.87,
        }),
      ],
    };

    const liveQuotesByTicker: Record<string, number> = {
      "0700.HK": 395,
      NVDA: 150,
      "9988.HK": 98,
      AVGO: 196,
    };

    const evaluation = evaluatePortfolioPrescriptions({
      state,
      cardsByTicker,
      liveQuotesByTicker,
      fxRate: 7.78,
    });

    const recommendations = recommendIdleCashDeployment({
      state,
      cardsByTicker,
      liveQuotesByTicker,
      fxRate: 7.78,
      existingWeightByTicker: evaluation.weightByTicker,
    });

    return { evaluation, recommendations };
  }

  it("redacts all personal dollar totals, P&L $, overnight stress $, market values, and ticket outlays to [Hidden] in buildPortfolioCopilotMarkdown({ hideMoney: true }) while keeping % metrics, unit prices, shares/lots, actions, and thesis tags", () => {
    const { evaluation, recommendations } = buildPrivacySampleEvaluationAndRecs();
    expect(recommendations.length).toBeGreaterThanOrEqual(2);

    const md = buildPortfolioCopilotMarkdown(
      evaluation,
      recommendations,
      "HKD",
      7.78,
      new Date("2026-12-24T00:00:00Z"),
      { preferredBroker: "Futu / Moomoo", hideMoney: true },
    );

    // Privacy note & broker header preserved
    expect(md.split("\n")[0]).toBe(
      "# MarketPulse Personal Portfolio Co-Pilot (2026-12-24) · Futu / Moomoo",
    );
    expect(md).toContain(
      "> Privacy mask active — personal dollar balances redacted.",
    );
    expect(md).toContain("| Preferred Broker | Futu / Moomoo |");

    // Executive summary dollar totals strictly redacted to [Hidden] while % & FX remain readable
    expect(md).toContain("| Total Portfolio Value | [Hidden] (@ 7.78 USD/HKD) |");
    expect(md).toContain(
      `| Invested Equity / Idle Cash | [Hidden] (${evaluation.investedPct.toFixed(1)}%) / [Hidden] (${evaluation.cashPct.toFixed(1)}%) |`,
    );
    expect(md).toContain(
      `| Total Unrealized P&L | [Hidden] (+${evaluation.totalUnrealizedPnlPct.toFixed(1)}%) |`,
    );
    expect(md).toContain(
      "| Overnight Sleep-Well Shock (-3% / -5%) | [Hidden] / [Hidden] on invested equity |",
    );

    // Per-holding Market Value & Unrealized P&L $ redacted while shares, unit prices, % returns, weights, actions, stops, and thesis tags remain readable
    expect(md).toContain("| 0700.HK | 200 | HK$352.00 | HK$395.00 | [Hidden] | [Hidden] (+12.2%) |");
    expect(md).toContain("| NVDA | 15 | $136.50 | $150.00 | [Hidden] | [Hidden] (+9.9%) |");
    expect(md).toContain("[Compounder] Core HKEX cash-flow moat");
    expect(md).toContain("[Swing] AI infrastructure rack ramp");
    expect(md).toContain("HK$365.00");
    expect(md).toContain("$134.00");
    expect(md).toMatch(/HOLD|ADD PULLBACK|TRIM \/ PROTECT|STOP AT RISK/);

    // Idle Cash Deployment table redacts Est. Cost to [Hidden] while preserving sizing & unit entry/stop
    const babaRec = recommendations.find((r) => r.ticker === "9988.HK")!;
    expect(md).toContain(
      `| 9988.HK | ${babaRec.diversificationTag} | ${babaRec.boardLots} lots (${babaRec.suggestedShares.toLocaleString("en-US")} sh) | [Hidden] | HK$93.00 | HK$86.00 |`,
    );

    // Zero personal dollar balances leaked anywhere in redacted Markdown
    expect(md).not.toContain("HK$79,000");
    expect(md).not.toContain("+HK$8,600.00");
    expect(md).not.toContain("$2,250");
    expect(md).not.toContain("+$202.50");
    expect(md).not.toContain("HK$309,865");
    expect(md).not.toContain("HK$213,360");
    expect(md).not.toContain(
      `HK$${Math.round(babaRec.estimatedCost).toLocaleString("en-US")}`,
    );
  });

  it("keeps buildPortfolioCopilotMarkdown 100% backward-compatible when hideMoney is omitted or false", () => {
    const { evaluation, recommendations } = buildPrivacySampleEvaluationAndRecs();

    const mdOmitted = buildPortfolioCopilotMarkdown(
      evaluation,
      recommendations,
      "HKD",
      7.78,
      new Date("2026-12-24T00:00:00Z"),
    );
    const mdFalse = buildPortfolioCopilotMarkdown(
      evaluation,
      recommendations,
      "HKD",
      7.78,
      new Date("2026-12-24T00:00:00Z"),
      { hideMoney: false },
    );

    expect(mdOmitted).toBe(mdFalse);
    expect(mdOmitted).not.toContain("[Hidden]");
    expect(mdOmitted).not.toContain("Privacy mask active");
    expect(mdOmitted).toContain("HK$79,000");
    expect(mdOmitted).toContain("+HK$8,600.00 (+12.2%)");
    expect(mdOmitted).toContain("$2,250");
    expect(mdOmitted).toContain("+$202.50 (+9.9%)");
    const babaRec = recommendations.find((r) => r.ticker === "9988.HK")!;
    expect(mdOmitted).toContain(
      `HK$${babaRec.estimatedCost.toLocaleString("en-US")}`,
    );
  });

  it("hides portfolio-privacy-toggle-btn when portfolio is completely empty, shows it when idle cash or holdings exist, and defaults to Hide $ with aria-pressed=false", async () => {
    const { unmount } = render(<PortfolioCopilotPanel />);
    expect(
      screen.queryByTestId("portfolio-privacy-toggle-btn"),
    ).not.toBeInTheDocument();
    unmount();

    // Idle cash only (0 holdings) -> toggle button IS visible to mask cash summary & rec outlays
    setPortfolioIdleCash({ idleCashUsd: 10000, idleCashHkd: 0 });
    const { unmount: unmountCashOnly } = render(<PortfolioCopilotPanel />);
    const cashOnlyBtn = screen.getByTestId("portfolio-privacy-toggle-btn");
    expect(cashOnlyBtn).toHaveTextContent("Hide $");
    expect(cashOnlyBtn).toHaveAttribute("aria-pressed", "false");
    expect(cashOnlyBtn).toHaveAttribute("data-hidden", "false");
    unmountCashOnly();

    // Sample holdings + cash -> default Hide $ state and craft attributes
    clearPortfolioState();
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-kpi-strip")).toBeInTheDocument();
    });

    const toggleBtn = screen.getByTestId("portfolio-privacy-toggle-btn");
    expect(toggleBtn).toHaveTextContent("Hide $");
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(toggleBtn).toHaveAttribute("data-hidden", "false");
    expect(toggleBtn.className).toContain("al-print-hide");
    expect(toggleBtn.className).toContain("print:hidden");
    expect(toggleBtn.className).not.toContain("al-glass");
    expect(toggleBtn.className).not.toContain("backdrop-blur");
    expect(toggleBtn.className).not.toContain("al-chip-btn");
  });

  it("toggles to high-contrast Light/Dark brushed-gold Show $ pill with aria-pressed=true, data-hidden=true, and fires playDeskSound('tick')", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      loadSampleHkUsPortfolio();
      render(<PortfolioCopilotPanel />);

      await waitFor(() => {
        expect(screen.getByTestId("portfolio-kpi-strip")).toBeInTheDocument();
      });

      soundSpy.mockClear();
      const toggleBtn = screen.getByTestId("portfolio-privacy-toggle-btn");
      fireEvent.click(toggleBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(toggleBtn).toHaveTextContent("Show $");
      expect(toggleBtn).toHaveAttribute("aria-pressed", "true");
      expect(toggleBtn).toHaveAttribute("data-hidden", "true");
      expect(toggleBtn.className).toContain("border-[var(--al-gold)]");
      expect(toggleBtn.className).toContain("bg-[#fef9eb]");
      expect(toggleBtn.className).toContain("text-[#7c5a00]");
      expect(toggleBtn.className).toContain("dark:bg-[#241d0c]");
      expect(toggleBtn.className).toContain("dark:text-[#f5d57a]");
      expect(toggleBtn.className).not.toContain("al-glass");
      expect(toggleBtn.className).not.toContain("backdrop-blur");

      // Toggle back off -> fires tick again and returns to Hide $
      soundSpy.mockClear();
      fireEvent.click(toggleBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(toggleBtn).toHaveTextContent("Hide $");
      expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
      expect(toggleBtn).toHaveAttribute("data-hidden", "false");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("masks all 4 executive KPI tiles, inline cash inputs, and print masthead Total Equity with •••• while keeping % returns, % invested, % cash, and -3%/-5% labels readable", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toHaveTextContent(
        "HK$395.00",
      );
    });

    fireEvent.click(screen.getByTestId("portfolio-privacy-toggle-btn"));

    // KPI 1: Total Portfolio Value & secondary currency equivalent masked, % invested kept
    expect(screen.getByTestId("portfolio-kpi-total-value")).toHaveTextContent(
      /^••••$/,
    );
    const totalSub = screen.getByTestId("portfolio-kpi-total-sub");
    expect(totalSub).toHaveTextContent("≈ •••• @ 7.78");
    expect(totalSub.textContent).toMatch(/\d+% invested/);
    expect(totalSub.textContent).not.toMatch(/\$[\d,]+/);

    // KPI 2: Unrealized P&L $ and cost basis masked, % return kept
    expect(screen.getByTestId("portfolio-kpi-unrealized-pnl")).toHaveTextContent(
      /^••••$/,
    );
    const pnlSub = screen.getByTestId("portfolio-kpi-unrealized-pnl-sub");
    expect(pnlSub.textContent).toMatch(/[+-]\d+\.\d%/);
    expect(pnlSub).toHaveTextContent("vs •••• cost");
    expect(pnlSub.textContent).not.toMatch(/HK\$[\d,]+|\$[\d,]+/);

    // KPI 3: Idle Cash $ and USD/HKD inputs masked, % cash pill kept
    expect(screen.getByTestId("portfolio-kpi-idle-cash")).toHaveTextContent(
      /^••••$/,
    );
    const kpiStripText = screen.getByTestId("portfolio-kpi-strip").textContent ?? "";
    expect(kpiStripText).toMatch(/\d+\.\d% cash/);
    const usdInput = screen.getByTestId("portfolio-cash-usd-input");
    const hkdInput = screen.getByTestId("portfolio-cash-hkd-input");
    expect(usdInput).toHaveAttribute("type", "text");
    expect(usdInput).toHaveValue("••••");
    expect(usdInput).toBeDisabled();
    expect(hkdInput).toHaveAttribute("type", "text");
    expect(hkdInput).toHaveValue("••••");
    expect(hkdInput).toBeDisabled();

    // KPI 4: Overnight -3% and -5% shock dollar figures masked, percentage labels kept
    const shockEl = screen.getByTestId("portfolio-kpi-overnight-shock");
    expect(shockEl).toHaveTextContent("-3% shock");
    expect(shockEl).toHaveTextContent("-5% shock");
    expect(shockEl.textContent).toContain("••••");
    expect(shockEl.textContent).not.toMatch(/HK\$[\d,]+|\$[\d,]+/);

    // Print masthead Total Equity masked while Hide $ is active
    expect(screen.getByTestId("portfolio-print-total-equity")).toHaveTextContent(
      /^••••$/,
    );
  });

  it("masks desktop & mobile holding market values and unrealized P&L $ while preserving ticker, action pill, shares & HKEX lots, unit prices, % return, % weight, thesis tag, and Stop Armed badge", async () => {
    loadSampleHkUsPortfolio();
    upsertSingleLevelAlert({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      kind: "stop",
      label: "Hard Stop",
      price: 365,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 395,
    });

    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toHaveTextContent(
        "HK$395.00",
      );
      expect(screen.getByTestId("portfolio-row-NVDA")).toHaveTextContent(
        "$150.00",
      );
    });

    // Verify unmasked dollar values & P&L exist prior to masking
    expect(screen.getByTestId("portfolio-holding-value-0700.HK")).toHaveTextContent(
      "Val HK$79,000",
    );
    expect(screen.getByTestId("portfolio-holding-pnl-0700.HK")).toHaveTextContent(
      "+HK$8,600.00 (+12.2%)",
    );
    expect(
      screen.getByTestId("portfolio-mobile-value-0700.HK"),
    ).toHaveTextContent("Val HK$79,000");
    expect(
      screen.getByTestId("portfolio-mobile-pnl-0700.HK"),
    ).toHaveTextContent("+HK$8,600.00 (+12.2%)");

    // Activate privacy mask
    fireEvent.click(screen.getByTestId("portfolio-privacy-toggle-btn"));

    // Desktop 0700.HK row: Market Value & P&L $ masked, tactical info 100% readable
    const hkDesktopRow = screen.getByTestId("portfolio-row-0700.HK");
    expect(screen.getByTestId("portfolio-holding-value-0700.HK")).toHaveTextContent(
      "Val ••••",
    );
    expect(screen.getByTestId("portfolio-holding-pnl-0700.HK")).toHaveTextContent(
      "•••• (+12.2%)",
    );
    expect(hkDesktopRow.textContent).not.toContain("HK$79,000");
    expect(hkDesktopRow.textContent).not.toContain("+HK$8,600.00");
    expect(hkDesktopRow).toHaveTextContent("0700.HK");
    expect(hkDesktopRow).toHaveTextContent("200 sh");
    expect(hkDesktopRow).toHaveTextContent("(2 lots)");
    expect(hkDesktopRow).toHaveTextContent("@ HK$352.00");
    expect(hkDesktopRow).toHaveTextContent("HK$395.00");
    expect(hkDesktopRow).toHaveTextContent("Compounder");
    expect(hkDesktopRow).toHaveTextContent("Stop Armed");
    expect(hkDesktopRow.textContent).toMatch(/\d+\.\d%/);
    expect(hkDesktopRow.textContent).toMatch(
      /HOLD|TRIM \/ PROTECT|ADD PULLBACK|STOP AT RISK/,
    );

    // Mobile 0700.HK card: Market Value & P&L $ masked, tactical info 100% readable
    const hkMobileCard = screen.getByTestId("portfolio-mobile-card-0700.HK");
    expect(
      screen.getByTestId("portfolio-mobile-value-0700.HK"),
    ).toHaveTextContent("Val ••••");
    expect(
      screen.getByTestId("portfolio-mobile-pnl-0700.HK"),
    ).toHaveTextContent("•••• (+12.2%)");
    expect(hkMobileCard.textContent).not.toContain("HK$79,000");
    expect(hkMobileCard.textContent).not.toContain("+HK$8,600.00");
    expect(hkMobileCard).toHaveTextContent("0700.HK");
    expect(hkMobileCard).toHaveTextContent("200 sh (2 lots)");
    expect(hkMobileCard).toHaveTextContent("@ HK$352.00");
    expect(hkMobileCard).toHaveTextContent("Spot HK$395.00");
    expect(hkMobileCard).toHaveTextContent("Compounder");
    expect(hkMobileCard).toHaveTextContent("Stop Armed");

    // Desktop & Mobile NVDA row: US dollar values & P&L masked, unit prices & % preserved
    expect(screen.getByTestId("portfolio-holding-value-NVDA")).toHaveTextContent(
      "Val ••••",
    );
    expect(screen.getByTestId("portfolio-holding-pnl-NVDA")).toHaveTextContent(
      "•••• (+9.9%)",
    );
    expect(
      screen.getByTestId("portfolio-mobile-value-NVDA"),
    ).toHaveTextContent("Val ••••");
    expect(screen.getByTestId("portfolio-mobile-pnl-NVDA")).toHaveTextContent(
      "•••• (+9.9%)",
    );
    expect(screen.getByTestId("portfolio-row-NVDA")).toHaveTextContent("$136.50");
    expect(screen.getByTestId("portfolio-row-NVDA")).toHaveTextContent("$150.00");
  });

  it("masks Idle Cash Deployment recommendation dollar outlays and cash header summary to •••• while preserving ticker, lots/shares, pullback entry, R:R, and % upside", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-rec-card-9988.HK")).toBeInTheDocument();
      expect(screen.getByTestId("portfolio-rec-card-AVGO")).toBeInTheDocument();
    });

    // Confirm real dollar cash & ticket estimates render before masking
    expect(screen.getByTestId("portfolio-rec-cash-summary")).toHaveTextContent(
      "US Cash: $12,000",
    );
    expect(screen.getByTestId("portfolio-rec-cash-summary")).toHaveTextContent(
      "HK Cash: HK$120,000",
    );
    expect(screen.getByTestId("portfolio-rec-cost-9988.HK")).toHaveTextContent(
      /Est\. HK\$[\d,]+/,
    );
    expect(screen.getByTestId("portfolio-rec-cost-AVGO")).toHaveTextContent(
      /Est\. \$[\d,]+/,
    );

    // Enable privacy mask
    fireEvent.click(screen.getByTestId("portfolio-privacy-toggle-btn"));

    // Cash header summary masked
    const recSummary = screen.getByTestId("portfolio-rec-cash-summary");
    expect(recSummary).toHaveTextContent("US Cash: ••••");
    expect(recSummary).toHaveTextContent("HK Cash: ••••");
    expect(recSummary.textContent).not.toContain("$12,000");
    expect(recSummary.textContent).not.toContain("HK$120,000");

    // 9988.HK recommendation card masked outlay, tactical fields intact
    const babaCard = screen.getByTestId("portfolio-rec-card-9988.HK");
    expect(screen.getByTestId("portfolio-rec-cost-9988.HK")).toHaveTextContent(
      /^Est\. ••••$/,
    );
    expect(babaCard).toHaveTextContent("9988.HK");
    expect(babaCard).toHaveTextContent(/lots \(400 sh · 100\/lot\)/);
    expect(babaCard).toHaveTextContent("Entry HK$93.00");
    expect(babaCard).toHaveTextContent("Stop HK$86.00");
    expect(babaCard).toHaveTextContent("2.7:1 R:R");
    expect(babaCard).toHaveTextContent("+20.4% upside");

    // AVGO recommendation card masked outlay, tactical fields intact
    const avgoCard = screen.getByTestId("portfolio-rec-card-AVGO");
    expect(screen.getByTestId("portfolio-rec-cost-AVGO")).toHaveTextContent(
      /^Est\. ••••$/,
    );
    expect(avgoCard).toHaveTextContent("AVGO");
    expect(avgoCard).toHaveTextContent("22 shares");
    expect(avgoCard).toHaveTextContent("Entry $188.00");
    expect(avgoCard).toHaveTextContent("Stop $174.00");
    expect(avgoCard).toHaveTextContent("3.0:1 R:R");
    expect(avgoCard).toHaveTextContent("+22.3% upside");
  });

  it("restores exact dollar readouts and editable numeric cash inputs cleanly when toggling Show $ back off", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toHaveTextContent(
        "HK$395.00",
      );
    });

    const beforeTotal = screen.getByTestId("portfolio-kpi-total-value").textContent;
    const beforePnl = screen.getByTestId("portfolio-kpi-unrealized-pnl").textContent;
    const beforeIdleCash = screen.getByTestId("portfolio-kpi-idle-cash").textContent;
    const beforeShock = screen.getByTestId("portfolio-kpi-overnight-shock").textContent;
    const beforePrintEquity = screen.getByTestId("portfolio-print-total-equity").textContent;
    const beforeHkVal = screen.getByTestId("portfolio-holding-value-0700.HK").textContent;
    const beforeHkPnl = screen.getByTestId("portfolio-holding-pnl-0700.HK").textContent;

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-rec-card-9988.HK")).toBeInTheDocument();
    });
    const beforeRecCost = screen.getByTestId("portfolio-rec-cost-9988.HK").textContent;

    // Mask ON
    const toggleBtn = screen.getByTestId("portfolio-privacy-toggle-btn");
    fireEvent.click(toggleBtn);
    expect(screen.getByTestId("portfolio-kpi-total-value")).toHaveTextContent("••••");
    expect(screen.getByTestId("portfolio-rec-cost-9988.HK")).toHaveTextContent("••••");
    fireEvent.click(screen.getByTestId("portfolio-tab-holdings"));
    expect(screen.getByTestId("portfolio-holding-value-0700.HK")).toHaveTextContent("••••");

    // Mask OFF -> exact restoration across all surfaces
    fireEvent.click(toggleBtn);
    expect(screen.getByTestId("portfolio-kpi-total-value").textContent).toBe(
      beforeTotal,
    );
    expect(screen.getByTestId("portfolio-kpi-unrealized-pnl").textContent).toBe(
      beforePnl,
    );
    expect(screen.getByTestId("portfolio-kpi-idle-cash").textContent).toBe(
      beforeIdleCash,
    );
    expect(screen.getByTestId("portfolio-kpi-overnight-shock").textContent).toBe(
      beforeShock,
    );
    expect(screen.getByTestId("portfolio-print-total-equity").textContent).toBe(
      beforePrintEquity,
    );
    expect(screen.getByTestId("portfolio-holding-value-0700.HK").textContent).toBe(
      beforeHkVal,
    );
    expect(screen.getByTestId("portfolio-holding-pnl-0700.HK").textContent).toBe(
      beforeHkPnl,
    );
    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    expect(screen.getByTestId("portfolio-rec-cost-9988.HK").textContent).toBe(
      beforeRecCost,
    );

    const usdInput = screen.getByTestId("portfolio-cash-usd-input");
    expect(usdInput).toHaveAttribute("type", "number");
    expect(usdInput).not.toBeDisabled();
    expect(usdInput).toHaveValue(12000);
  });

  it("emits privacy-redacted [Hidden] Markdown when clicking Copy Plan while Hide $ is active without leaking personal dollar balances", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    try {
      loadSampleHkUsPortfolio();
      render(<PortfolioCopilotPanel />);

      await waitFor(() => {
        expect(screen.getByTestId("portfolio-row-0700.HK")).toHaveTextContent(
          "HK$395.00",
        );
      });
      fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
      await waitFor(() => {
        expect(screen.getByTestId("portfolio-rec-card-9988.HK")).toBeInTheDocument();
      });

      // Enable Hide $ then click Copy Plan
      fireEvent.click(screen.getByTestId("portfolio-privacy-toggle-btn"));
      await act(async () => {
        fireEvent.click(screen.getByTestId("portfolio-copy-plan-btn"));
      });

      expect(copySpy).toHaveBeenCalledTimes(1);
      const copiedMd = copySpy.mock.calls[0][0];

      expect(copiedMd).toContain(
        "> Privacy mask active — personal dollar balances redacted.",
      );
      expect(copiedMd).toContain("| Total Portfolio Value | [Hidden] (@ 7.78 USD/HKD) |");
      expect(copiedMd).toContain(
        "| Overnight Sleep-Well Shock (-3% / -5%) | [Hidden] / [Hidden] on invested equity |",
      );
      expect(copiedMd).toContain(
        "| 0700.HK | 200 | HK$352.00 | HK$395.00 | [Hidden] | [Hidden] (+12.2%) |",
      );
      expect(copiedMd).toContain(
        "| NVDA | 15 | $136.50 | $150.00 | [Hidden] | [Hidden] (+9.9%) |",
      );
      expect(copiedMd).toContain("[Compounder] Core HKEX cash-flow & gaming moat");
      expect(copiedMd).toContain("| 9988.HK |");
      expect(copiedMd).toContain("| [Hidden] | HK$93.00 |");

      // Confirm personal dollar balances did NOT leak into clipboard Markdown
      expect(copiedMd).not.toContain("HK$79,000");
      expect(copiedMd).not.toContain("+HK$8,600.00");
      expect(copiedMd).not.toContain("$2,250");
      expect(copiedMd).not.toContain("+$202.50");
      expect(copiedMd).not.toContain("HK$37,200");
      expect(copiedMd).not.toContain("HK$213,360");

      // Toggle Hide $ off and copy again -> full unredacted balances return
      copySpy.mockClear();
      fireEvent.click(screen.getByTestId("portfolio-privacy-toggle-btn"));
      await act(async () => {
        fireEvent.click(screen.getByTestId("portfolio-copy-plan-btn"));
      });
      expect(copySpy).toHaveBeenCalledTimes(1);
      const unredactedMd = copySpy.mock.calls[0][0];
      expect(unredactedMd).not.toContain("[Hidden]");
      expect(unredactedMd).toContain("HK$79,000");
      expect(unredactedMd).toContain("+HK$8,600.00 (+12.2%)");
    } finally {
      copySpy.mockRestore();
    }
  });
});
