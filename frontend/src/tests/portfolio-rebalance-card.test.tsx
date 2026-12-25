/**
 * Unit & integration tests for Cycle 76 Track 76A:
 * Interactive Position Trim / Add & Break-Even Rebalance Simulator (`PortfolioRebalanceCard.tsx`)
 *
 * Covers:
 * - Pure helpers (`computeRebalancePreview`, `computeTrimPresetShares`,
 *   `computeAddCashPresetShares`, `resolveEffectiveBoardLot`) for US & HKEX holdings:
 *   board-lot snapping (0700.HK 100/lot, 1299.HK 200/lot), <2 lots graceful fallback,
 *   Trim 25%/50%/100%, effective break-even cushion & House Money, Add blended avg cost,
 *   break-even move %, and >30% single-name concentration cap flag
 * - Standalone `PortfolioRebalanceCard` component: holding pill switching + tick cue,
 *   Trim <-> Add mode toggle, presets & custom numeric input, amber >30% cap banner,
 *   print:hidden + solid Light/Dark surface + zero al-glass, Apply + complete cue +
 *   5-second Undo banner lifecycle
 * - Full integration inside `PortfolioCopilotPanel`: hidden when empty, mounted right
 *   below `PortfolioCatalystRadar`, Apply Trim & Apply Add persisting holding shares,
 *   blended avgCost & idle cash to `portfolio-store`, Trim 100% closing a holding, and
 *   1-click Undo restoring the exact prior portfolio snapshot
 */

import fs from "node:fs";
import path from "node:path";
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
  buildRebalanceBrokerOrderTicket,
  buildRebalanceNoteSummary,
  computeAddCashPresetShares,
  computeRebalancePreview,
  computeTrimPresetShares,
  PortfolioRebalanceCard,
  REBALANCE_COPY_FEEDBACK_MS,
  REBALANCE_SAVE_NOTE_FEEDBACK_MS,
  REBALANCE_UNDO_DURATION_MS,
  resolveEffectiveBoardLot,
  solveRebalanceForTargetWeight,
  type RebalanceHoldingInput,
} from "@/components/PortfolioRebalanceCard";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  getPortfolioState,
  loadSampleHkUsPortfolio,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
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
    run_id: "run-76a",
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

const NVDA_HOLDING: RebalanceHoldingInput = {
  id: "h-nvda",
  ticker: "NVDA",
  shares: 100,
  avgCost: 100,
  spotPrice: 150,
  currency: "USD",
  market: "US",
  boardLot: null,
};

const TENCENT_HOLDING: RebalanceHoldingInput = {
  id: "h-0700",
  ticker: "0700.HK",
  shares: 200,
  avgCost: 350,
  spotPrice: 400,
  currency: "HKD",
  market: "HKEX",
  boardLot: 100,
};

const AIA_HOLDING: RebalanceHoldingInput = {
  id: "h-1299",
  ticker: "1299.HK",
  shares: 1000,
  avgCost: 68,
  spotPrice: 72,
  currency: "HKD",
  market: "HKEX",
  boardLot: 200,
};

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPortfolioCatalystCache();
  clearTickerNotes();

  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeCard({
        id: 501,
        ticker: "0700.HK",
        signal: "BULLISH",
        spot: 395,
        support: 365,
        resistance: 445,
      }),
      makeCard({
        id: 502,
        ticker: "NVDA",
        signal: "BULLISH",
        spot: 150,
        support: 135,
        resistance: 180,
      }),
      makeCard({
        id: 503,
        ticker: "MSFT",
        signal: "NEUTRAL",
        spot: 445,
        support: 420,
        resistance: 475,
      }),
      makeCard({
        id: 504,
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
    items: [
      {
        ticker: "NVDA",
        earnings_date: "2026-12-31",
        days_to_earnings: 8,
        is_earnings_estimate: false,
        eps_estimate_avg: 0.94,
        eps_estimate_low: null,
        eps_estimate_high: null,
        revenue_estimate_avg: null,
        ex_dividend_date: null,
        dividend_date: null,
        days_to_dividend: null,
        event_risk_level: "imminent",
      },
    ],
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPortfolioCatalystCache();
  clearTickerNotes();
});

// ── 1. Pure Rebalance & Board-Lot Math ───────────────────────────────────────

describe("computeRebalancePreview & board-lot preset math", () => {
  it("computes exact US Trim 25%/50%/100%, effective break-even cushion, house money, and clamps above holding.shares", () => {
    expect(resolveEffectiveBoardLot(NVDA_HOLDING)).toBeNull();
    expect(computeTrimPresetShares(NVDA_HOLDING, 0.25)).toBe(25);
    expect(computeTrimPresetShares(NVDA_HOLDING, 0.5)).toBe(50);
    expect(computeTrimPresetShares(NVDA_HOLDING, 1)).toBe(100);

    // Trim 50% of 100 sh @ $100 avg, spot $150, total equity $50,000 USD
    const trim50 = computeRebalancePreview({
      holding: NVDA_HOLDING,
      mode: "trim",
      actionShares: 50,
      totalPortfolioEquityDisplay: 50_000,
      fxRate: 7.78,
      displayCurrency: "USD",
    });

    expect(trim50).toMatchObject({
      mode: "trim",
      actionShares: 50,
      cashFreedLocal: 7500, // 50 * 150
      realizedPnlLocal: 2500, // (150 - 100) * 50
      remainingShares: 50,
      effectiveBreakEvenPrice: 50, // (100*100 - 7500) / 50 = $50.00!
      isHouseMoney: false,
      newWeightPct: 15, // (50*150) / 50000 = 15.0%
      canApply: true,
    });

    // House money check: winner doubled ($100 -> $200), trim 50% -> $0.00 net break-even
    const houseMoney = computeRebalancePreview({
      holding: { ...NVDA_HOLDING, spotPrice: 200 },
      mode: "trim",
      actionShares: 50,
      totalPortfolioEquityDisplay: 50_000,
      fxRate: 7.78,
      displayCurrency: "USD",
    });
    expect(houseMoney.effectiveBreakEvenPrice).toBe(0);
    expect(houseMoney.isHouseMoney).toBe(true);

    // Trim > holding.shares clamps cleanly to 100% exit (remainingShares = 0, breakEven = null)
    const trimOver = computeRebalancePreview({
      holding: NVDA_HOLDING,
      mode: "trim",
      actionShares: 250,
      totalPortfolioEquityDisplay: 50_000,
      fxRate: 7.78,
      displayCurrency: "USD",
    });
    expect(trimOver.actionShares).toBe(100);
    expect(trimOver.remainingShares).toBe(0);
    expect(trimOver.effectiveBreakEvenPrice).toBeNull();
    expect(trimOver.newWeightPct).toBe(0);
    expect(trimOver.cashFreedLocal).toBe(15_000);
    expect(trimOver.realizedPnlLocal).toBe(5_000);
  });

  it("snaps HKEX Trim 25%/50%/100% to authentic board lots when >=2 lots and falls back gracefully when <2 lots", () => {
    // 1299.HK: 1000 sh = 5 lots of 200
    expect(resolveEffectiveBoardLot(AIA_HOLDING)).toBe(200);
    expect(computeTrimPresetShares(AIA_HOLDING, 0.25)).toBe(200); // 1 lot
    expect(computeTrimPresetShares(AIA_HOLDING, 0.5)).toBe(400); // 2 lots
    expect(computeTrimPresetShares(AIA_HOLDING, 1)).toBe(1000); // 5 lots

    // 0700.HK: 200 sh = 2 lots of 100
    expect(resolveEffectiveBoardLot(TENCENT_HOLDING)).toBe(100);
    expect(computeTrimPresetShares(TENCENT_HOLDING, 0.25)).toBe(100); // min 1 lot
    expect(computeTrimPresetShares(TENCENT_HOLDING, 0.5)).toBe(100); // 1 lot
    expect(computeTrimPresetShares(TENCENT_HOLDING, 1)).toBe(200); // 2 lots

    // Single-lot HKEX holding (< 2 lots: 100 sh of 0700.HK) -> graceful non-zero fallback!
    const singleLotTencent: RebalanceHoldingInput = {
      ...TENCENT_HOLDING,
      shares: 100,
    };
    expect(computeTrimPresetShares(singleLotTencent, 0.25)).toBe(25);
    expect(computeTrimPresetShares(singleLotTencent, 0.5)).toBe(50);
    expect(computeTrimPresetShares(singleLotTencent, 1)).toBe(100);
  });

  it("snaps HKEX Add mode down to whole board lots, computes blended avg cost & break-even move %, and flags >30% concentration cap", () => {
    // HKEX Add idle-cash presets: 1299.HK @ HK$72, lot=200 (1 lot = HK$14,400), idle HK$120,000
    expect(computeAddCashPresetShares(AIA_HOLDING, 120_000, 0.1)).toBe(0); // HK$12k < 1 lot
    expect(computeAddCashPresetShares(AIA_HOLDING, 120_000, 0.25)).toBe(400); // HK$30k -> 2 lots
    expect(computeAddCashPresetShares(AIA_HOLDING, 120_000, 0.5)).toBe(800); // HK$60k -> 4 lots

    // Custom odd input (250 sh) on 0700.HK (lot=100) snaps down to 200 sh (2 lots)
    // Current: 200 sh @ HK$350, spot HK$400; Add 200 sh -> 400 sh @ HK$375 avg, value HK$160,000
    // Total equity HK$450,000 -> newWeightPct = 160000 / 450000 = 35.6% (> 30% cap!)
    const hkAdd = computeRebalancePreview({
      holding: TENCENT_HOLDING,
      mode: "add",
      actionShares: 250,
      totalPortfolioEquityDisplay: 450_000,
      fxRate: 7.78,
      displayCurrency: "HKD",
    });

    expect(hkAdd).toMatchObject({
      mode: "add",
      actionShares: 200,
      boardLots: 2,
      wasSnappedToBoardLot: true,
      cashSpentLocal: 80_000,
      newShares: 400,
      newAvgCost: 375, // (350*200 + 400*200) / 400
      breakEvenMovePct: -6.25, // ((375 - 400) / 400) * 100
      newWeightPct: 35.6,
      exceedsConcentrationCap: true,
      canApply: true,
    });

    // Sub-1-lot custom input (50 sh) on 0700.HK snaps down to 0 and disables Apply
    const subLot = computeRebalancePreview({
      holding: TENCENT_HOLDING,
      mode: "add",
      actionShares: 50,
      totalPortfolioEquityDisplay: 450_000,
      fxRate: 7.78,
      displayCurrency: "HKD",
    });
    expect(subLot.actionShares).toBe(0);
    expect(subLot.wasSnappedToBoardLot).toBe(true);
    expect(subLot.canApply).toBe(false);

    // US averaging down on a drawdown: 10 sh @ $150, spot $100, add 10 sh -> avg $125, breakEvenMove +25%
    const usAvgDown = computeRebalancePreview({
      holding: {
        ...NVDA_HOLDING,
        shares: 10,
        avgCost: 150,
        spotPrice: 100,
      },
      mode: "add",
      actionShares: 10,
      totalPortfolioEquityDisplay: 20_000,
      fxRate: 7.78,
      displayCurrency: "USD",
    });
    expect(usAvgDown).toMatchObject({
      actionShares: 10,
      cashSpentLocal: 1000,
      newShares: 20,
      newAvgCost: 125,
      breakEvenMovePct: 25,
      newWeightPct: 10, // $2,000 / $20,000
      exceedsConcentrationCap: false,
      canApply: true,
    });
  });
});

// ── 2. Standalone PortfolioRebalanceCard Component Tests ─────────────────────

describe("PortfolioRebalanceCard component", () => {
  it("switches holdings & Trim/Add modes with desk tick audio, shows >30% amber cap warning, enforces solid Light/Dark print:hidden surface with zero al-glass, and fires Apply + 5s Undo", () => {
    vi.useFakeTimers();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const onApply = vi.fn();
    const onUndo = vi.fn();

    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING, NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
        onApplyRebalance={onApply}
        onUndoRebalance={onUndo}
      />,
    );

    const card = screen.getByTestId("portfolio-rebalance-card");
    expect(card).toBeInTheDocument();

    // Solid opaque Light/Dark surface, print:hidden, responsive min-w-0 max-w-full, ZERO al-glass
    expect(card.className).toContain("print:hidden");
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");
    expect(card.className).not.toContain("al-glass");
    expect(card.className).not.toContain("backdrop-blur");
    expect(card.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");

    // Default holding is 0700.HK (200 sh @ HK$350, spot HK$400), Trim mode, 25% preset -> 100 sh (1 lot)
    expect(screen.getByTestId("rebalance-shares-input")).toHaveValue(100);
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent(
      "+HK$40,000",
    );
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "+HK$5,000.00",
    );
    expect(screen.getByTestId("rebalance-kpi-breakeven")).toHaveTextContent(
      "HK$300.00",
    );

    // Switch holding to NVDA -> plays tick
    fireEvent.click(screen.getByTestId("rebalance-holding-NVDA"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("rebalance-shares-input")).toHaveValue(25);

    // Switch back to 0700.HK and switch mode to Add (Average In)
    fireEvent.click(screen.getByTestId("rebalance-holding-0700.HK"));
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    expect(screen.getByTestId("rebalance-mode-add")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Enter odd share count 250 -> snaps down to 200 sh (2 lots) & triggers >30% amber cap warning!
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "250" },
    });
    expect(
      screen.getByTestId("rebalance-board-lot-snap-note"),
    ).toHaveTextContent("Snapped down to 200 sh (2 lots)");
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "HK$375.00",
    );
    const capWarning = screen.getByTestId("rebalance-concentration-warning");
    expect(capWarning).toHaveTextContent("35.6%");
    expect(capWarning).toHaveTextContent(">30%");
    expect(capWarning.style.backgroundColor).toBe("var(--al-amber-bg)");

    // Apply Add -> calls onApplyRebalance, plays "complete", shows 5-second Undo banner
    const applyBtn = screen.getByTestId("rebalance-apply-btn");
    expect(applyBtn).toHaveTextContent("Apply Add");
    fireEvent.click(applyBtn);

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "add",
        ticker: "0700.HK",
        actionShares: 200,
        newShares: 400,
        newAvgCost: 375,
        cashDeltaLocal: -80_000,
      }),
    );
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(screen.getByTestId("rebalance-undo-btn")).toBeInTheDocument();

    // Advance 4.9s -> still visible; advance past 5s -> auto-dismisses cleanly
    act(() => {
      vi.advanceTimersByTime(REBALANCE_UNDO_DURATION_MS - 100);
    });
    expect(screen.getByTestId("rebalance-undo-btn")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(screen.queryByTestId("rebalance-undo-btn")).not.toBeInTheDocument();

    // Click Apply again and immediately click Undo -> invokes onUndoRebalance & dismisses
    fireEvent.click(applyBtn);
    const undoBtn = screen.getByTestId("rebalance-undo-btn");
    fireEvent.click(undoBtn);
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("rebalance-undo-btn")).not.toBeInTheDocument();
  });
});

// ── 3. Integration Inside PortfolioCopilotPanel ──────────────────────────────

describe("PortfolioRebalanceCard integration inside PortfolioCopilotPanel", () => {
  it("stays hidden when empty, mounts directly below PortfolioCatalystRadar, updates holding shares & idle cash on Apply Trim / Apply Add, and restores exact prior state on 1-click Undo", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(<PortfolioCopilotPanel />);

    // Hidden when portfolio is empty
    expect(
      screen.queryByTestId("portfolio-rebalance-card"),
    ).not.toBeInTheDocument();

    // Load Sample HK/US Portfolio -> NVDA 15 sh @ $136.50, idleCashUsd $12,000, idleCashHkd HK$120,000
    act(() => {
      loadSampleHkUsPortfolio();
    });

    // Wait for live quotes ($150 NVDA, HK$395 0700.HK) to settle on Holdings tab
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-NVDA")).toHaveTextContent(
        "$150.00",
      );
    });

    // Switch to Rebalance & DCA tab -> mounts PortfolioRebalanceCard above PortfolioPaydayDcaCard
    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    const rebalanceCard = await screen.findByTestId("portfolio-rebalance-card");
    const paydayCard = await screen.findByTestId("portfolio-payday-dca-card");

    expect(
      rebalanceCard.compareDocumentPosition(paydayCard) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Select NVDA in rebalance card, click Trim 50% (15 sh -> trim 8 sh @ $150 = +$1,200 cash, 7 sh left)
    fireEvent.click(screen.getByTestId("rebalance-holding-NVDA"));
    fireEvent.click(screen.getByTestId("rebalance-preset-trim-50"));
    expect(screen.getByTestId("rebalance-shares-input")).toHaveValue(8);

    // Apply Trim -> persists 7 sh NVDA & $13,200 idle USD cash + shows 5s Undo banner
    fireEvent.click(screen.getByTestId("rebalance-apply-btn"));
    expect(soundSpy).toHaveBeenCalledWith("complete");

    await waitFor(() => {
      const stateAfterTrim = getPortfolioState();
      const nvdaAfter = stateAfterTrim.holdings.find(
        (h) => h.ticker === "NVDA",
      );
      expect(nvdaAfter?.shares).toBe(7);
      expect(nvdaAfter?.avgCost).toBe(136.5);
      expect(stateAfterTrim.idleCashUsd).toBe(13_200);
    });

    expect(screen.getByTestId("rebalance-undo-btn")).toBeInTheDocument();

    // Click 1-click Undo -> restores EXACT previous state (15 sh NVDA @ $136.50, $12,000 idle USD cash)!
    fireEvent.click(screen.getByTestId("rebalance-undo-btn"));

    await waitFor(() => {
      const restored = getPortfolioState();
      const nvdaRestored = restored.holdings.find((h) => h.ticker === "NVDA");
      expect(nvdaRestored?.shares).toBe(15);
      expect(nvdaRestored?.avgCost).toBe(136.5);
      expect(restored.idleCashUsd).toBe(12_000);
      expect(restored.idleCashHkd).toBe(120_000);
      expect(restored.holdings).toHaveLength(4);
    });

    expect(screen.queryByTestId("rebalance-undo-btn")).not.toBeInTheDocument();

    // Switch back to Holdings tab briefly to verify restored 15 sh row, then back to Rebalance & DCA
    fireEvent.click(screen.getByTestId("portfolio-tab-holdings"));
    expect(screen.getByTestId("portfolio-row-NVDA")).toHaveTextContent("15 sh");
    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    fireEvent.click(screen.getByTestId("rebalance-holding-NVDA"));

    // Switch to Add (Average In), click +25% Cash ($3,000 / $150 = 20 sh) -> Apply Add -> Undo
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.click(screen.getByTestId("rebalance-preset-add-25"));
    expect(screen.getByTestId("rebalance-shares-input")).toHaveValue(20);

    fireEvent.click(screen.getByTestId("rebalance-apply-btn"));

    await waitFor(() => {
      const stateAfterAdd = getPortfolioState();
      const nvdaAdded = stateAfterAdd.holdings.find((h) => h.ticker === "NVDA");
      expect(nvdaAdded?.shares).toBe(35); // 15 + 20
      expect(nvdaAdded?.avgCost).toBe(144.21); // (136.5*15 + 3000)/35
      expect(stateAfterAdd.idleCashUsd).toBe(9_000); // 12,000 - 3,000
    });

    fireEvent.click(screen.getByTestId("rebalance-undo-btn"));

    await waitFor(() => {
      const restoredAfterAdd = getPortfolioState();
      const nvdaRestored = restoredAfterAdd.holdings.find(
        (h) => h.ticker === "NVDA",
      );
      expect(nvdaRestored?.shares).toBe(15);
      expect(nvdaRestored?.avgCost).toBe(136.5);
      expect(restoredAfterAdd.idleCashUsd).toBe(12_000);
    });
  });

  it("supports Trim 100% closing the sole holding while keeping the 5-second Undo button reachable to restore it", async () => {
    act(() => {
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 10,
        avgCost: 130,
        currency: "USD",
      });
      setPortfolioIdleCash({ idleCashUsd: 5_000, idleCashHkd: 0 });
    });

    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-NVDA")).toHaveTextContent(
        "$150.00",
      );
    });

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    fireEvent.click(screen.getByTestId("rebalance-preset-trim-100"));
    fireEvent.click(screen.getByTestId("rebalance-apply-btn"));

    await waitFor(() => {
      const closed = getPortfolioState();
      expect(closed.holdings).toHaveLength(0);
      expect(closed.idleCashUsd).toBe(6_500); // 5,000 + 10*150
    });

    // Undo button remains visible for 5 seconds even after closing the sole holding
    const undoBtn = screen.getByTestId("rebalance-undo-btn");
    fireEvent.click(undoBtn);

    await waitFor(() => {
      const restored = getPortfolioState();
      expect(restored.holdings).toHaveLength(1);
      expect(restored.holdings[0].ticker).toBe("NVDA");
      expect(restored.holdings[0].shares).toBe(10);
      expect(restored.idleCashUsd).toBe(5_000);
    });
  });
});

// ── 4. Cycle 100 Track 100B: Target-Weight 1-Click Share Solver Math ─────────

describe("solveRebalanceForTargetWeight pure solver", () => {
  it("solves exact US trim (snapping up to stay <= target) and US add (snapping down to never overshoot)", () => {
    // NVDA 100 sh @ $150 = $15,000 on $50,000 equity (30.0%) -> target 20% ($10,000)
    // Raw trim = $5,000 / $150 = 33.33 -> snaps UP to 34 sh -> remaining 66 sh ($9,900 = 19.8% <= 20%)
    const usTrim20 = solveRebalanceForTargetWeight({
      currentShares: 100,
      executionPrice: 150,
      currentPositionValueDisplay: 15_000,
      totalEquityDisplay: 50_000,
      targetWeightPct: 20,
      boardLotSize: null,
      fxRate: 7.78,
      holdingCurrency: "USD",
      displayCurrency: "USD",
    });
    expect(usTrim20).toEqual({
      mode: "trim",
      deltaShares: 34,
      resultingWeightPct: 19.8,
      alreadyAtTarget: false,
    });

    // Exact integer trim: 30% -> 15% ($7,500) = exactly 50 sh
    const usTrim15 = solveRebalanceForTargetWeight({
      currentShares: 100,
      executionPrice: 150,
      currentPositionValueDisplay: 15_000,
      totalEquityDisplay: 50_000,
      targetWeightPct: 15,
      boardLotSize: null,
      fxRate: 7.78,
      holdingCurrency: "USD",
      displayCurrency: "USD",
    });
    expect(usTrim15).toEqual({
      mode: "trim",
      deltaShares: 50,
      resultingWeightPct: 15,
      alreadyAtTarget: false,
    });

    // US Add: 20 sh @ $150 = $3,000 on $50,000 equity (6.0%) -> target 10% ($5,000)
    // Raw add = $2,000 / $150 = 13.33 -> snaps DOWN to 13 sh -> 33 sh ($4,950 = 9.9%)
    const usAdd10 = solveRebalanceForTargetWeight({
      currentShares: 20,
      executionPrice: 150,
      currentPositionValueDisplay: 3_000,
      totalEquityDisplay: 50_000,
      targetWeightPct: 10,
      boardLotSize: null,
      fxRate: 7.78,
      holdingCurrency: "USD",
      displayCurrency: "USD",
    });
    expect(usAdd10).toEqual({
      mode: "add",
      deltaShares: 13,
      resultingWeightPct: 9.9,
      alreadyAtTarget: false,
    });
  });

  it("snaps 0700.HK (100 sh/lot) up to whole board lots when trimming to cap and down when adding", () => {
    // 0700.HK: 400 sh @ HK$400 = HK$160k on HK$500k equity (32.0%) -> cap 25% (HK$125k)
    // Raw trim = 87.5 sh -> snaps UP to 1 lot (100 sh) -> 300 sh (HK$120k = 24.0% <= 25%)
    const hkTrimToCap = solveRebalanceForTargetWeight({
      currentShares: 400,
      executionPrice: 400,
      currentPositionValueDisplay: 160_000,
      totalEquityDisplay: 500_000,
      targetWeightPct: 25,
      boardLotSize: 100,
      fxRate: 7.78,
      holdingCurrency: "HKD",
      displayCurrency: "HKD",
    });
    expect(hkTrimToCap).toEqual({
      mode: "trim",
      deltaShares: 100,
      resultingWeightPct: 24,
      alreadyAtTarget: false,
    });

    // 0700.HK: 200 sh @ HK$400 = HK$80k on HK$500k equity (16.0%) -> cap 25% (HK$125k)
    // Raw add = 112.5 sh -> snaps DOWN to 1 lot (100 sh) -> 300 sh (HK$120k = 24.0%)
    const hkAddToCap = solveRebalanceForTargetWeight({
      currentShares: 200,
      executionPrice: 400,
      currentPositionValueDisplay: 80_000,
      totalEquityDisplay: 500_000,
      targetWeightPct: 25,
      boardLotSize: 100,
      fxRate: 7.78,
      holdingCurrency: "HKD",
      displayCurrency: "HKD",
    });
    expect(hkAddToCap).toEqual({
      mode: "add",
      deltaShares: 100,
      resultingWeightPct: 24,
      alreadyAtTarget: false,
    });
  });

  it("solves 1299.HK (200 sh/lot) accurately across HKD->USD FX conversion for both Add and Trim", () => {
    // 1299.HK: 1000 sh @ HK$72 = HK$72,000; FX 7.8 -> $9,230.77 USD on $100,000 USD equity (9.23%)
    // Target 20% ($20,000 USD = HK$156,000) -> delta HK$84,000 = 1,166.67 sh -> snaps DOWN to 5 lots (1,000 sh)
    const hkAddInUsdDisplay = solveRebalanceForTargetWeight({
      currentShares: 1_000,
      executionPrice: 72,
      currentPositionValueDisplay: (1_000 * 72) / 7.8,
      totalEquityDisplay: 100_000,
      targetWeightPct: 20,
      boardLotSize: 200,
      fxRate: 7.8,
      holdingCurrency: "HKD",
      displayCurrency: "USD",
    });
    expect(hkAddInUsdDisplay).toEqual({
      mode: "add",
      deltaShares: 1_000,
      resultingWeightPct: 18.5,
      alreadyAtTarget: false,
    });

    // 1299.HK Trim: 1000 sh @ HK$72 = HK$72k on HK$240k equity (30.0%) -> cap 25% (HK$60k)
    // Raw trim = 166.67 sh -> snaps UP to 1 lot (200 sh) -> 800 sh (HK$57.6k = 24.0%)
    const hkTrimInHkd = solveRebalanceForTargetWeight({
      currentShares: 1_000,
      executionPrice: 72,
      currentPositionValueDisplay: 72_000,
      totalEquityDisplay: 240_000,
      targetWeightPct: 25,
      boardLotSize: 200,
      fxRate: 7.8,
      holdingCurrency: "HKD",
      displayCurrency: "HKD",
    });
    expect(hkTrimInHkd).toEqual({
      mode: "trim",
      deltaShares: 200,
      resultingWeightPct: 24,
      alreadyAtTarget: false,
    });
  });

  it("reports alreadyAtTarget when exact weight matches, within 0.05% display rounding, or HKEX add delta is below 1 board lot", () => {
    // Exact 20.0% weight
    const exactMatch = solveRebalanceForTargetWeight({
      currentShares: 100,
      executionPrice: 100,
      currentPositionValueDisplay: 10_000,
      totalEquityDisplay: 50_000,
      targetWeightPct: 20,
      boardLotSize: null,
      fxRate: 7.78,
      holdingCurrency: "USD",
      displayCurrency: "USD",
    });
    expect(exactMatch).toEqual({
      mode: "add",
      deltaShares: 0,
      resultingWeightPct: 20,
      alreadyAtTarget: true,
    });

    // 1299.HK at 14.4% targeting 15%: HK$3,000 delta = 41.67 sh < 1 lot (200 sh) -> 0 add
    const subOneLot = solveRebalanceForTargetWeight({
      currentShares: 1_000,
      executionPrice: 72,
      currentPositionValueDisplay: 72_000,
      totalEquityDisplay: 500_000,
      targetWeightPct: 15,
      boardLotSize: 200,
      fxRate: 7.78,
      holdingCurrency: "HKD",
      displayCurrency: "HKD",
    });
    expect(subOneLot).toEqual({
      mode: "add",
      deltaShares: 0,
      resultingWeightPct: 14.4,
      alreadyAtTarget: true,
    });
  });

  it("clamps zero/negative/over-100% targets cleanly and never trims beyond currentShares on odd-lot HKEX holdings", () => {
    // Target 0% -> full exit
    const fullExit = solveRebalanceForTargetWeight({
      currentShares: 200,
      executionPrice: 400,
      currentPositionValueDisplay: 80_000,
      totalEquityDisplay: 400_000,
      targetWeightPct: 0,
      boardLotSize: 100,
      fxRate: 7.78,
      holdingCurrency: "HKD",
      displayCurrency: "HKD",
    });
    expect(fullExit).toEqual({
      mode: "trim",
      deltaShares: 200,
      resultingWeightPct: 0,
      alreadyAtTarget: false,
    });

    // Negative target clamps to 0% full exit
    const negativeTarget = solveRebalanceForTargetWeight({
      currentShares: 50,
      executionPrice: 100,
      currentPositionValueDisplay: 5_000,
      totalEquityDisplay: 50_000,
      targetWeightPct: -10,
      boardLotSize: null,
      fxRate: 7.78,
      holdingCurrency: "USD",
      displayCurrency: "USD",
    });
    expect(negativeTarget).toEqual({
      mode: "trim",
      deltaShares: 50,
      resultingWeightPct: 0,
      alreadyAtTarget: false,
    });

    // Odd-lot HKEX holding (50 sh < 100-sh board lot) trimming from 40% to 10% clamps cleanly to 50 sh
    const oddLotClamped = solveRebalanceForTargetWeight({
      currentShares: 50,
      executionPrice: 400,
      currentPositionValueDisplay: 20_000,
      totalEquityDisplay: 50_000,
      targetWeightPct: 10,
      boardLotSize: 100,
      fxRate: 7.78,
      holdingCurrency: "HKD",
      displayCurrency: "HKD",
    });
    expect(oddLotClamped).toEqual({
      mode: "trim",
      deltaShares: 50,
      resultingWeightPct: 0,
      alreadyAtTarget: false,
    });

    // Target > 100% clamps to 100%
    const over100 = solveRebalanceForTargetWeight({
      currentShares: 50,
      executionPrice: 100,
      currentPositionValueDisplay: 5_000,
      totalEquityDisplay: 10_000,
      targetWeightPct: 150,
      boardLotSize: null,
      fxRate: 7.78,
      holdingCurrency: "USD",
      displayCurrency: "USD",
    });
    expect(over100).toEqual({
      mode: "add",
      deltaShares: 50,
      resultingWeightPct: 100,
      alreadyAtTarget: false,
    });
  });

  it("guards against zero/non-positive/NaN price or equity inputs with zero NaN leakage", () => {
    for (const bad of [
      { executionPrice: 0, totalEquityDisplay: 50_000 },
      { executionPrice: 150, totalEquityDisplay: 0 },
      { executionPrice: Number.NaN, totalEquityDisplay: 50_000 },
      { executionPrice: 150, totalEquityDisplay: Number.POSITIVE_INFINITY },
    ]) {
      const res = solveRebalanceForTargetWeight({
        currentShares: 100,
        executionPrice: bad.executionPrice,
        currentPositionValueDisplay: 15_000,
        totalEquityDisplay: bad.totalEquityDisplay,
        targetWeightPct: 20,
        boardLotSize: null,
        fxRate: 7.78,
        holdingCurrency: "USD",
        displayCurrency: "USD",
      });
      expect(res).toEqual({
        mode: "trim",
        deltaShares: 0,
        resultingWeightPct: 0,
        alreadyAtTarget: true,
      });
    }
  });
});

// ── 5. Cycle 100 Track 100B: 3-Line Broker Order Ticket Builder ──────────────

describe("buildRebalanceBrokerOrderTicket pure builder", () => {
  it("builds a crisp 3-line HKEX Add ticket with Rule 501 tick snapping (0700.HK HK$0.20 grid), board lots, blended avg cost, and HKEX stamp duty", () => {
    const ticket = buildRebalanceBrokerOrderTicket({
      ticker: "0700.HK",
      mode: "add",
      deltaShares: 100,
      executionPrice: 352.08, // snaps on HK$0.20 Rule 501 grid to HK$352.00
      currency: "HKD",
      boardLotSize: 100,
      postTradeShares: 300,
      newAvgCost: 350.67,
      newWeightPct: 24.8,
      brokerLabel: "Futu / Moomoo",
      estimatedFeeLocal: 48.5,
      stampDutyOneWay: 36,
    });

    const lines = ticket.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(
      "BUY (ADD) 0700.HK · 100 sh (1 lot) @ HK$352.00 (HKEX tick HK$0.20)",
    );
    expect(lines[1]).toBe(
      "POST-TRADE: 300 sh (3 lots) · New Avg Cost HK$350.67 · New Weight 24.8%",
    );
    expect(lines[2]).toBe(
      "BROKER: Futu / Moomoo · Est. Fees HK$48.50 (incl. HKEX 0.10% stamp duty HK$36)",
    );
  });

  it("builds HKEX Trim tickets with Rule 501 tick precision for 1299.HK (HK$0.05 grid) and sub-HK$0.50 penny spreads (3 decimals)", () => {
    const aiaTrim = buildRebalanceBrokerOrderTicket({
      ticker: "1299.HK",
      mode: "trim",
      deltaShares: 200,
      executionPrice: 72.03, // snaps to HK$72.05 on HK$0.05 spread
      currency: "HKD",
      boardLotSize: 200,
      postTradeShares: 800,
      realizedPnlLocal: 800,
      newWeightPct: 24.0,
      brokerLabel: "IBKR",
      estimatedFeeLocal: 35.22,
    });

    const lines = aiaTrim.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(
      "SELL (TRIM) 1299.HK · 200 sh (1 lot) @ HK$72.05 (HKEX tick HK$0.05)",
    );
    expect(lines[1]).toBe(
      "POST-TRADE: 800 sh (4 lots) remaining · Realized P&L +HK$800 · New Weight 24.0%",
    );
    expect(lines[2]).toBe(
      "BROKER: IBKR · Est. Fees HK$35.22 (incl. HKEX 0.10% stamp duty)",
    );

    // Sub-HK$0.50 penny stock -> 3-decimal HK$0.005 spread formatting
    const pennyTicket = buildRebalanceBrokerOrderTicket({
      ticker: "1810.HK",
      mode: "add",
      deltaShares: 200,
      executionPrice: 0.353,
      currency: "HKD",
      boardLotSize: 200,
      postTradeShares: 400,
      newAvgCost: 0.35,
      newWeightPct: 5.0,
      brokerLabel: "Futu / Moomoo",
      estimatedFeeLocal: 0,
    });
    expect(pennyTicket.split("\n")[0]).toBe(
      "BUY (ADD) 1810.HK · 200 sh (1 lot) @ HK$0.355 (HKEX tick HK$0.005)",
    );
    expect(pennyTicket.split("\n")[2]).toBe(
      "BROKER: Futu / Moomoo · Order Value HK$71",
    );
  });

  it("builds US Trim and Add order tickets cleanly with Est. Fees or Order Value fallback when fees are zero/omitted", () => {
    const usTrim = buildRebalanceBrokerOrderTicket({
      ticker: "NVDA",
      mode: "trim",
      deltaShares: 10,
      executionPrice: 140,
      currency: "USD",
      boardLotSize: null,
      postTradeShares: 10,
      realizedPnlLocal: 250,
      newWeightPct: 14.2,
      brokerLabel: "Futu / Moomoo",
      estimatedFeeLocal: 1.99,
    });

    expect(usTrim.split("\n")).toEqual([
      "SELL (TRIM) NVDA · 10 sh @ $140.00",
      "POST-TRADE: 10 sh remaining · Realized P&L +$250 · New Weight 14.2%",
      "BROKER: Futu / Moomoo · Est. Fees $1.99 · Order Value $1,400",
    ]);

    const usAddZeroFee = buildRebalanceBrokerOrderTicket({
      ticker: "NVDA",
      mode: "add",
      deltaShares: 25,
      executionPrice: 140,
      currency: "USD",
      boardLotSize: null,
      postTradeShares: 75,
      newAvgCost: 128.5,
      newWeightPct: 21.0,
      brokerLabel: "$0 Comm",
      estimatedFeeLocal: 0,
    });

    expect(usAddZeroFee.split("\n")).toEqual([
      "BUY (ADD) NVDA · 25 sh @ $140.00",
      "POST-TRADE: 75 sh · New Avg Cost $128.50 · New Weight 21.0%",
      "BROKER: $0 Comm · Order Value $3,500",
    ]);
  });

  it("formats HKEX odd-lot trims, negative realized P&L, and full exits cleanly", () => {
    const oddLotTrim = buildRebalanceBrokerOrderTicket({
      ticker: "0700.HK",
      mode: "trim",
      deltaShares: 50,
      executionPrice: 400,
      currency: "HKD",
      boardLotSize: 100,
      postTradeShares: 0,
      realizedPnlLocal: -1_250.5,
      newWeightPct: 0,
      brokerLabel: "Futu / Moomoo",
      estimatedFeeLocal: 38.7,
    });

    expect(oddLotTrim.split("\n")).toEqual([
      "SELL (TRIM) 0700.HK · 50 sh (odd lot) @ HK$400.00 (HKEX tick HK$0.20)",
      "POST-TRADE: 0 sh remaining · Realized P&L -HK$1,250.50 · New Weight 0.0%",
      "BROKER: Futu / Moomoo · Est. Fees HK$38.70 (incl. HKEX 0.10% stamp duty)",
    ]);
  });
});

// ── 6. Cycle 100 Track 100B: Target-Weight UI & Copy Broker Order Integration ─

describe("PortfolioRebalanceCard target-weight solver UI & 1-click Copy Broker Order", () => {
  it("auto-switches Trim <-> Add mode and lot-snapped shares when clicking 10%/15%/20%/At Cap presets with tick audio and high-contrast brushed-gold styling", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    savePersonalRiskProfile({ maxSingleNameCapPct: 25 });

    // 0700.HK: 400 sh @ HK$400 = HK$160k on HK$500k equity (32.0% -> above 25% cap!)
    // 1299.HK: 400 sh @ HK$72 = HK$28.8k on HK$500k equity (5.8% -> below 10%/15%/20%!)
    const overweightTencent: RebalanceHoldingInput = {
      ...TENCENT_HOLDING,
      shares: 400,
    };
    const underweightAia: RebalanceHoldingInput = {
      ...AIA_HOLDING,
      shares: 400,
    };

    render(
      <PortfolioRebalanceCard
        holdings={[overweightTencent, underweightAia]}
        idleCashUsd={12_000}
        idleCashHkd={200_000}
        totalPortfolioEquityDisplay={500_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const group = screen.getByTestId("rebalance-target-weight-group");
    expect(group).toHaveClass("print:hidden");
    expect(screen.getByTestId("rebalance-target-weight-10")).toHaveTextContent("10%");
    expect(screen.getByTestId("rebalance-target-weight-15")).toHaveTextContent("15%");
    expect(screen.getByTestId("rebalance-target-weight-20")).toHaveTextContent("20%");
    const capBtn = screen.getByTestId("rebalance-target-weight-cap");
    expect(capBtn).toHaveTextContent("At Cap (25%)");

    // Start in Add mode manually so we verify At Cap (25%) auto-switches back to Trim!
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    expect(screen.getByTestId("rebalance-mode-add")).toHaveAttribute("aria-pressed", "true");

    // Click At Cap (25%) -> switches to Trim, sets shares to 100 (1 lot -> 24.0%), plays tick, highlights gold
    fireEvent.click(capBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("rebalance-mode-trim")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("rebalance-shares-input")).toHaveValue(100);
    expect(screen.getByTestId("rebalance-target-weight-status")).toHaveTextContent(
      "Trim 100 sh → 24.0%",
    );
    expect(capBtn).toHaveAttribute("aria-pressed", "true");
    expect(capBtn.className).toContain("border-[var(--al-gold)]");
    expect(capBtn.className).toContain("bg-[#fef9eb]");
    expect(capBtn.className).toContain("text-[#7c5a00]");
    expect(capBtn.className).toContain("dark:bg-[#241d0c]");
    expect(capBtn.className).toContain("dark:text-[#f5d57a]");

    // Switch to underweight 1299.HK (5.8%) and click 20% -> auto-switches Trim -> Add, solves 800 sh (4 lots -> 17.3%? Wait: 28.8k + 800*72 = 86.4k -> 17.3%; 1000*72=72k -> 100.8k > 100k!)
    fireEvent.click(screen.getByTestId("rebalance-holding-1299.HK"));
    expect(capBtn).toHaveAttribute("aria-pressed", "false");

    const btn20 = screen.getByTestId("rebalance-target-weight-20");
    fireEvent.click(btn20);
    expect(screen.getByTestId("rebalance-mode-add")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("rebalance-shares-input")).toHaveValue(800);
    expect(screen.getByTestId("rebalance-apply-btn")).toHaveTextContent("Apply Add");
    expect(btn20).toHaveAttribute("aria-pressed", "true");
    expect(btn20.className).toContain("bg-[#fef9eb]");
    expect(btn20.className).toContain("dark:bg-[#241d0c]");

    // Manually editing shares input clears active target preset highlight
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "400" },
    });
    expect(btn20).toHaveAttribute("aria-pressed", "false");
  });

  it("handles already-at-target presets gracefully by setting 0 shares, showing status text, and disabling order actions", () => {
    // NVDA: 100 sh @ $100 = $10,000 on $50,000 equity -> exact 20.0%
    const atTwentyNvda: RebalanceHoldingInput = {
      ...NVDA_HOLDING,
      shares: 100,
      spotPrice: 100,
    };

    render(
      <PortfolioRebalanceCard
        holdings={[atTwentyNvda]}
        idleCashUsd={10_000}
        idleCashHkd={0}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    fireEvent.click(screen.getByTestId("rebalance-target-weight-20"));
    expect(screen.getByTestId("rebalance-shares-input")).toHaveValue(0);
    expect(screen.getByTestId("rebalance-target-weight-status")).toHaveTextContent(
      "Already at target (20.0%)",
    );
    expect(screen.getByTestId("rebalance-copy-order-btn")).toBeDisabled();
    expect(screen.getByTestId("rebalance-apply-btn")).toBeDisabled();
  });

  it("copies a 3-line HKEX broker order ticket with Rule 501 tick snapping & stamp duty, shows 2s single-check emerald confirmation (no literal checkmark), and reverts cleanly", async () => {
    vi.useFakeTimers();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    // 0700.HK @ HK$352.08 (off-tick spot -> snaps to HK$352.00 on HK$0.20 Rule 501 grid)
    const tickTestTencent: RebalanceHoldingInput = {
      ...TENCENT_HOLDING,
      shares: 200,
      avgCost: 350,
      spotPrice: 352.08,
    };

    render(
      <PortfolioRebalanceCard
        holdings={[tickTestTencent]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const copyBtn = screen.getByTestId("rebalance-copy-order-btn");
    expect(copyBtn).toHaveClass("print:hidden");
    expect(copyBtn).toHaveTextContent("Copy Broker Order");
    expect(copyBtn).not.toBeDisabled();

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedTicket = writeText.mock.calls[0][0] as string;
    const lines = copiedTicket.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(
      "SELL (TRIM) 0700.HK · 100 sh (1 lot) @ HK$352.00 (HKEX tick HK$0.20)",
    );
    expect(lines[1]).toContain("POST-TRADE: 100 sh (1 lot) remaining");
    expect(lines[1]).toContain("Realized P&L +HK$208");
    expect(lines[2]).toContain("BROKER: Futu / Moomoo");
    expect(lines[2]).toContain("incl. HKEX 0.10% stamp duty");

    // 2s high-contrast emerald confirmation with single <Check /> icon and NO literal "✓"
    expect(copyBtn).toHaveTextContent("Order Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelector("svg")).not.toBeNull();
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("text-emerald-800");
    expect(copyBtn.className).toContain("dark:bg-emerald-950/60");
    expect(copyBtn.className).toContain("dark:text-emerald-200");

    // Still visible just before 2s
    act(() => {
      vi.advanceTimersByTime(REBALANCE_COPY_FEEDBACK_MS - 100);
    });
    expect(copyBtn).toHaveTextContent("Order Copied");

    // Reverts after 2s
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(copyBtn).toHaveTextContent("Copy Broker Order");
  });

  it("copies US Add ticket synced to live IBKR broker profile and disables Copy Broker Order when simulated delta shares <= 0", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    savePersonalRiskProfile({ preferredBroker: "IBKR" });

    render(
      <PortfolioRebalanceCard
        holdings={[NVDA_HOLDING, TENCENT_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "10" },
    });

    const copyBtn = screen.getByTestId("rebalance-copy-order-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const lines = (writeText.mock.calls[0][0] as string).split("\n");
    expect(lines).toEqual([
      "BUY (ADD) NVDA · 10 sh @ $150.00",
      "POST-TRADE: 110 sh · New Avg Cost $104.55 · New Weight 33.0%",
      "BROKER: IBKR · Est. Fees $1.00 · Order Value $1,500",
    ]);

    // Zero shares disables Copy Broker Order and blocks clipboard calls
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "0" },
    });
    expect(copyBtn).toBeDisabled();
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(writeText).toHaveBeenCalledTimes(1);
  });

  it("cleans up the Copy Broker Order confirmation timer cleanly on unmount", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { unmount } = render(
      <PortfolioRebalanceCard
        holdings={[NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={0}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("rebalance-copy-order-btn"));
    });
    expect(screen.getByTestId("rebalance-copy-order-btn")).toHaveTextContent(
      "Order Copied",
    );

    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();

    // Advancing past feedback timer after unmount throws no errors
    act(() => {
      vi.advanceTimersByTime(REBALANCE_COPY_FEEDBACK_MS + 500);
    });
  });

  it("enforces zero .al-glass, print:hidden, and responsive min-w-0 max-w-full layout across the solver strip and order button", () => {
    const { container } = render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING, NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
        concentrationCapPct={25}
      />,
    );

    const card = screen.getByTestId("portfolio-rebalance-card");
    const solverStrip = screen.getByTestId("rebalance-target-weight-group");
    const copyBtn = screen.getByTestId("rebalance-copy-order-btn");

    expect(screen.getByTestId("rebalance-target-weight-cap")).toHaveTextContent(
      "At Cap (25%)",
    );
    expect(solverStrip.className).toContain("print:hidden");
    expect(solverStrip.className).toContain("min-w-0");
    expect(solverStrip.className).toContain("max-w-full");
    expect(solverStrip.className).toContain("flex-wrap");
    expect(copyBtn.className).toContain("print:hidden");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");
  });
});

// ── 7. Cycle 122 Track 122C: 1-Click Hide $ Privacy Mask & Save Ticket to Note ─

describe("Cycle 122 Track 122C: Hide $ privacy mask & Save Ticket to Note", () => {
  it("masks Trim dollar cash freed, realized P&L, fee dollars, and footer cash delta with calm •••• while keeping shares/lots, execution price, House Money, fee %, and weight shifts visible", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const houseMoneyNvda: RebalanceHoldingInput = {
      ...NVDA_HOLDING,
      spotPrice: 200,
    };

    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING, houseMoneyNvda]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const privacyBtn = screen.getByTestId("rebalance-privacy-toggle-btn");
    expect(privacyBtn).toHaveClass("al-print-hide", "print:hidden");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn.className).toContain("bg-slate-50");
    expect(privacyBtn.className).toContain("dark:bg-[#1e293b]");

    // Unmasked baseline for 0700.HK Trim 100 sh (1 lot) @ HK$400
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent(
      "+HK$40,000",
    );
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "+HK$5,000.00",
    );
    expect(screen.getByTestId("rebalance-footer-summary")).toHaveTextContent(
      "credits HK$40,000 to idle HKD cash.",
    );

    // Toggle Hide $ ON -> plays tick + active brushed-gold contrast
    fireEvent.click(privacyBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn.className).toContain("border-[var(--al-gold)]");
    expect(privacyBtn.className).toContain("bg-[#fef9eb]");
    expect(privacyBtn.className).toContain("text-[#7c5a00]");
    expect(privacyBtn.className).toContain("dark:bg-[#241d0c]");
    expect(privacyBtn.className).toContain("dark:text-[#f5d57a]");

    // Cash freed, realized P&L, fee dollars, stamp duty dollars, net freed, and footer cash delta are masked
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent("••••");
    expect(screen.getByTestId("rebalance-kpi-cash")).not.toHaveTextContent(
      "40,000",
    );
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "••••",
    );
    expect(
      screen.getByTestId("rebalance-kpi-pnl-or-avg"),
    ).not.toHaveTextContent("5,000");

    const feeCaption = screen.getByTestId("rebalance-fee-caption");
    expect(feeCaption).toHaveTextContent("••••");
    expect(feeCaption).toHaveTextContent("incl. •••• stamp duty");
    expect(feeCaption).toHaveTextContent("Net freed: ••••");
    expect(feeCaption.textContent).toMatch(/\(\d+\.\d{2}%\)/); // fee % remains visible
    expect(feeCaption).not.toHaveTextContent("HK$");

    const footerSummary = screen.getByTestId("rebalance-footer-summary");
    expect(footerSummary).toHaveTextContent(
      "Updates 0700.HK to 100 sh & credits •••• to idle HKD cash.",
    );
    expect(footerSummary).not.toHaveTextContent("HK$40,000");

    // Shares/lots, execution price, net break-even price, and weight shift stay fully visible
    const card = screen.getByTestId("portfolio-rebalance-card");
    expect(card).toHaveTextContent("Spot HK$400.00");
    expect(screen.getByTestId("rebalance-kpi-breakeven")).toHaveTextContent(
      "HK$300.00",
    );
    expect(screen.getByTestId("rebalance-kpi-shares-weight")).toHaveTextContent(
      "100 sh",
    );
    expect(card).toHaveTextContent("was 17.8%");

    // Switch to NVDA (House Money on Trim 50% @ $200 vs $100 avg) while privacy mask remains active
    fireEvent.click(screen.getByTestId("rebalance-holding-NVDA"));
    fireEvent.click(screen.getByTestId("rebalance-preset-trim-50"));
    expect(card).toHaveTextContent("House Money");
    expect(card).toHaveTextContent("Spot $200.00");
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent("••••");
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "••••",
    );
    // Cross-currency display equivalent under Cash Freed is also masked (no HK$77,800 leak)
    expect(card).toHaveTextContent("Trim 50 sh · ≈ ••••");
    expect(card).not.toHaveTextContent("77,800");

    // Toggle Hide $ OFF -> restores full dollar amounts cleanly
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent(
      "+$10,000",
    );
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "+$5,000.00",
    );
  });

  it("masks Add-mode cash deployed, idle-cash exceedance dollars, fee totals, and footer delta with •••• while keeping New Blended Avg Cost and weight shifts visible", () => {
    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={20_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "200" },
    });

    // Unmasked Add baseline: 200 sh @ HK$400 = HK$80,000 (exceeds HK$20,000 idle cash by HK$60,000), avg HK$375.00
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent(
      "HK$80,000",
    );
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "HK$375.00",
    );
    const card = screen.getByTestId("portfolio-rebalance-card");
    expect(card).toHaveTextContent("Exceeds idle cash by HK$60,000");

    // Enable Hide $ privacy mask
    fireEvent.click(screen.getByTestId("rebalance-privacy-toggle-btn"));

    // Cash deployed, idle cash exceedance, idle cash balance, fee dollars, and footer cash delta are masked
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent("••••");
    expect(card).toHaveTextContent("Exceeds idle cash by ••••");
    expect(card).not.toHaveTextContent("HK$80,000");
    expect(card).not.toHaveTextContent("HK$60,000");
    expect(card).not.toHaveTextContent("HK$20,000");

    const feeCaption = screen.getByTestId("rebalance-fee-caption");
    expect(feeCaption).toHaveTextContent("Total incl. fee: ••••");
    expect(feeCaption).toHaveTextContent("incl. •••• stamp duty");
    expect(feeCaption.textContent).toMatch(/\(\d+\.\d{2}%\)/);

    const footerSummary = screen.getByTestId("rebalance-footer-summary");
    expect(footerSummary).toHaveTextContent(
      "Updates 0700.HK to 400 sh @ HK$375.00 avg & deducts •••• from idle HKD cash.",
    );

    // New Blended Avg Cost price and weight shift remain fully visible!
    expect(screen.getByTestId("rebalance-kpi-pnl-or-avg")).toHaveTextContent(
      "HK$375.00",
    );
    expect(screen.getByTestId("rebalance-kpi-shares-weight")).toHaveTextContent(
      "400 sh",
    );
    expect(card).toHaveTextContent("35.6%");
    expect(card).toHaveTextContent("was 17.8%");
  });

  it("masks dollar cash/P&L/fee amounts with [Hidden] in buildRebalanceBrokerOrderTicket when hideMoney is true while preserving ticker, mode, shares/lots, execution price, and post-trade weight %", () => {
    const hkTrimHidden = buildRebalanceBrokerOrderTicket({
      ticker: "0700.HK",
      mode: "trim",
      deltaShares: 100,
      executionPrice: 352.08,
      currency: "HKD",
      boardLotSize: 100,
      postTradeShares: 100,
      realizedPnlLocal: 5_000,
      newWeightPct: 15.0,
      brokerLabel: "Futu / Moomoo",
      estimatedFeeLocal: 48.5,
      stampDutyOneWay: 36,
      hideMoney: true,
    });

    expect(hkTrimHidden.split("\n")).toEqual([
      "SELL (TRIM) 0700.HK · 100 sh (1 lot) @ HK$352.00 (HKEX tick HK$0.20)",
      "POST-TRADE: 100 sh (1 lot) remaining · Realized P&L [Hidden] · New Weight 15.0%",
      "BROKER: Futu / Moomoo · Est. Fees [Hidden] (incl. HKEX 0.10% stamp duty [Hidden])",
    ]);
    expect(hkTrimHidden).not.toContain("5,000");
    expect(hkTrimHidden).not.toContain("48.50");
    expect(hkTrimHidden).not.toContain("HK$36");

    const usTrimHidden = buildRebalanceBrokerOrderTicket({
      ticker: "NVDA",
      mode: "trim",
      deltaShares: 10,
      executionPrice: 140,
      currency: "USD",
      boardLotSize: null,
      postTradeShares: 10,
      realizedPnlLocal: 250,
      newWeightPct: 14.2,
      brokerLabel: "IBKR",
      estimatedFeeLocal: 1.99,
      hideMoney: true,
    });

    expect(usTrimHidden.split("\n")).toEqual([
      "SELL (TRIM) NVDA · 10 sh @ $140.00",
      "POST-TRADE: 10 sh remaining · Realized P&L [Hidden] · New Weight 14.2%",
      "BROKER: IBKR · Est. Fees [Hidden] · Order Value [Hidden]",
    ]);
    expect(usTrimHidden).not.toContain("$250");
    expect(usTrimHidden).not.toContain("$1.99");
    expect(usTrimHidden).not.toContain("$1,400");

    const usAddZeroFeeHidden = buildRebalanceBrokerOrderTicket({
      ticker: "NVDA",
      mode: "add",
      deltaShares: 25,
      executionPrice: 140,
      currency: "USD",
      boardLotSize: null,
      postTradeShares: 75,
      newAvgCost: 128.5,
      newWeightPct: 21.0,
      brokerLabel: "$0 Comm",
      estimatedFeeLocal: 0,
      hideMoney: true,
    });

    expect(usAddZeroFeeHidden.split("\n")).toEqual([
      "BUY (ADD) NVDA · 25 sh @ $140.00",
      "POST-TRADE: 75 sh · New Avg Cost $128.50 · New Weight 21.0%",
      "BROKER: $0 Comm · Order Value [Hidden]",
    ]);
    expect(usAddZeroFeeHidden).not.toContain("$3,500");
  });

  it("wires Hide $ into Copy Broker Order so clipboard tickets emit [Hidden] with zero raw dollar cash/P&L/fee leakage", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    fireEvent.click(screen.getByTestId("rebalance-privacy-toggle-btn"));

    await act(async () => {
      fireEvent.click(screen.getByTestId("rebalance-copy-order-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedTicket = writeText.mock.calls[0][0] as string;
    const lines = copiedTicket.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(
      "SELL (TRIM) 0700.HK · 100 sh (1 lot) @ HK$400.00 (HKEX tick HK$0.20)",
    );
    expect(lines[1]).toBe(
      "POST-TRADE: 100 sh (1 lot) remaining · Realized P&L [Hidden] · New Weight 8.9%",
    );
    expect(lines[2]).toContain("Est. Fees [Hidden]");
    expect(lines[2]).toContain("incl. HKEX 0.10% stamp duty [Hidden]");
    expect(copiedTicket).not.toContain("5,000");
    expect(copiedTicket).not.toContain("40,000");
  });

  it("builds concise <= 200-char private note summaries via buildRebalanceNoteSummary for US Trim, House Money, HKEX lots, Add mode, and hideMoney privacy mode", () => {
    const usTrimNote = buildRebalanceNoteSummary({
      ticker: "NVDA",
      mode: "trim",
      actionShares: 50,
      executionPrice: 150,
      currency: "USD",
      boardLotSize: null,
      currentWeightPct: 30,
      newWeightPct: 15,
      cashDeltaLocal: 7_500,
      realizedPnlLocal: 2_500,
      effectiveBreakEvenPrice: 50,
      isHouseMoney: false,
      remainingShares: 50,
    });
    expect(usTrimNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(usTrimNote).toBe(
      "Trim NVDA 50 sh @ $150.00 (was 30.0% -> 15.0%) · Realized +$2,500 · Cash +$7,500 · Net BE $50.00",
    );

    const houseMoneyHiddenNote = buildRebalanceNoteSummary({
      ticker: "NVDA",
      mode: "trim",
      actionShares: 50,
      executionPrice: 200,
      currency: "USD",
      boardLotSize: null,
      currentWeightPct: 40,
      newWeightPct: 20,
      cashDeltaLocal: 10_000,
      realizedPnlLocal: 5_000,
      effectiveBreakEvenPrice: 0,
      isHouseMoney: true,
      remainingShares: 50,
      hideMoney: true,
    });
    expect(houseMoneyHiddenNote.length).toBeLessThanOrEqual(
      TICKER_NOTE_MAX_LENGTH,
    );
    expect(houseMoneyHiddenNote).toBe(
      "Trim NVDA 50 sh @ $200.00 (was 40.0% -> 20.0%) · House Money",
    );
    expect(houseMoneyHiddenNote).not.toContain("5,000");
    expect(houseMoneyHiddenNote).not.toContain("10,000");

    const hkAddHiddenNote = buildRebalanceNoteSummary({
      ticker: "0700.HK",
      mode: "add",
      actionShares: 200,
      executionPrice: 400,
      currency: "HKD",
      boardLotSize: 100,
      currentWeightPct: 17.8,
      newWeightPct: 35.6,
      cashDeltaLocal: 80_000,
      newAvgCost: 375,
      hideMoney: true,
    });
    expect(hkAddHiddenNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(hkAddHiddenNote).toBe(
      "Add 0700.HK 200 sh (2 lots) @ HK$400.00 (was 17.8% -> 35.6%) · New avg HK$375.00",
    );
    expect(hkAddHiddenNote).not.toContain("80,000");

    // Hard <= 200-char cap guard even with an unusually long synthetic symbol
    const cappedNote = buildRebalanceNoteSummary({
      ticker: "VERY-LONG-INSTITUTIONAL-TEST-SYMBOL-".repeat(6),
      mode: "trim",
      actionShares: 100,
      executionPrice: 123.45,
      currency: "USD",
      boardLotSize: null,
      currentWeightPct: 25,
      newWeightPct: 12.5,
      cashDeltaLocal: 12_345,
      realizedPnlLocal: 2_345,
      effectiveBreakEvenPrice: 80,
      remainingShares: 100,
    });
    expect(cappedNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(cappedNote).not.toContain("\n");
  });

  it("persists concise <= 200-char notes via Save Ticket to Note in HKEX Trim and US Add modes, fires complete sound, flips to solid emerald <Check /> Saved to Note (zero literal checkmark), and resets after 2s", () => {
    vi.useFakeTimers();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING, NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const copyBtn = screen.getByTestId("rebalance-copy-order-btn");
    const saveNoteBtn = screen.getByTestId("rebalance-save-note-btn");

    // Placed directly beside Copy Broker Order in the footer CTA row
    expect(copyBtn.nextElementSibling).toBe(saveNoteBtn);
    expect(saveNoteBtn).toHaveClass("al-print-hide", "print:hidden");
    expect(saveNoteBtn).toHaveTextContent("Save Ticket to Note");
    expect(saveNoteBtn).not.toBeDisabled();

    // Save 0700.HK Trim ticket note (100 sh = 1 lot @ HK$400)
    fireEvent.click(saveNoteBtn);
    expect(soundSpy).toHaveBeenCalledWith("complete");

    const savedHkNote = getTickerNote("0700.HK");
    expect(savedHkNote).not.toBeNull();
    expect(savedHkNote!.note.length).toBeLessThanOrEqual(
      TICKER_NOTE_MAX_LENGTH,
    );
    expect(savedHkNote!.note).toContain(
      "Trim 0700.HK 100 sh (1 lot) @ HK$400.00 (was 17.8% -> 8.9%)",
    );
    expect(savedHkNote!.note).toContain("Realized +HK$5,000");

    // Solid emerald feedback with single <Check /> icon and ZERO literal "✓"
    expect(saveNoteBtn).toHaveTextContent("Saved to Note");
    expect(saveNoteBtn).toHaveAttribute("data-saved", "true");
    expect(saveNoteBtn.textContent).not.toContain("✓");
    expect(saveNoteBtn.querySelector("svg")).not.toBeNull();
    expect(saveNoteBtn.className).toContain("bg-emerald-600");
    expect(saveNoteBtn.className).toContain("text-white");
    expect(saveNoteBtn.className).toContain("dark:bg-emerald-500");
    expect(saveNoteBtn.className).toContain("dark:text-slate-950");

    // Still showing Saved to Note just before 2000ms
    act(() => {
      vi.advanceTimersByTime(REBALANCE_SAVE_NOTE_FEEDBACK_MS - 100);
    });
    expect(saveNoteBtn).toHaveTextContent("Saved to Note");

    // Resets cleanly after 2000ms
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(saveNoteBtn).toHaveTextContent("Save Ticket to Note");
    expect(saveNoteBtn).toHaveAttribute("data-saved", "false");

    // Switch to NVDA Add mode (20 sh @ $150 -> new avg $108.33) and save note
    fireEvent.click(screen.getByTestId("rebalance-holding-NVDA"));
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "20" },
    });
    fireEvent.click(saveNoteBtn);

    const savedUsAddNote = getTickerNote("NVDA");
    expect(savedUsAddNote).not.toBeNull();
    expect(savedUsAddNote!.note.length).toBeLessThanOrEqual(
      TICKER_NOTE_MAX_LENGTH,
    );
    expect(savedUsAddNote!.note).toContain("Add NVDA 20 sh @ $150.00");
    expect(savedUsAddNote!.note).toContain("New avg $108.33");
    expect(savedUsAddNote!.note).toContain("Cash -$3,000");
  });

  it("omits raw dollar cash/P&L totals from Save Ticket to Note when Hide $ is active and disables the button when actionShares <= 0", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioRebalanceCard
        holdings={[NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={0}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    fireEvent.click(screen.getByTestId("rebalance-preset-trim-50"));
    fireEvent.click(screen.getByTestId("rebalance-privacy-toggle-btn"));

    const saveNoteBtn = screen.getByTestId("rebalance-save-note-btn");
    fireEvent.click(saveNoteBtn);

    const savedNote = getTickerNote("NVDA");
    expect(savedNote).not.toBeNull();
    expect(savedNote!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(savedNote!.note).toBe(
      "Trim NVDA 50 sh @ $150.00 (was 30.0% -> 15.0%) · Net BE $50.00",
    );
    expect(savedNote!.note).not.toContain("7,500");
    expect(savedNote!.note).not.toContain("2,500");

    // Setting shares to 0 disables Save Ticket to Note and prevents writes
    soundSpy.mockClear();
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "0" },
    });
    expect(saveNoteBtn).toBeDisabled();
    fireEvent.click(saveNoteBtn);
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("cleans up the Save Ticket to Note feedback timer safely on unmount", () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    const { unmount } = render(
      <PortfolioRebalanceCard
        holdings={[NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={0}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    fireEvent.click(screen.getByTestId("rebalance-save-note-btn"));
    expect(screen.getByTestId("rebalance-save-note-btn")).toHaveTextContent(
      "Saved to Note",
    );

    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();

    // Advancing past feedback timer after unmount throws no errors
    act(() => {
      vi.advanceTimersByTime(REBALANCE_SAVE_NOTE_FEEDBACK_MS + 500);
    });
  });

  it("enforces zero .al-glass / backdrop-blur, zero duplicate literal checkmarks, print:hidden, and responsive min-w-0 max-w-full flex-wrap invariants across Cycle 122C controls", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { container } = render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_HOLDING, NVDA_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const privacyBtn = screen.getByTestId("rebalance-privacy-toggle-btn");
    const copyBtn = screen.getByTestId("rebalance-copy-order-btn");
    const saveNoteBtn = screen.getByTestId("rebalance-save-note-btn");

    // Exercise all interactive confirmation states simultaneously
    fireEvent.click(privacyBtn);
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    fireEvent.click(saveNoteBtn);

    const card = screen.getByTestId("portfolio-rebalance-card");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");
    expect(privacyBtn).toHaveClass("al-print-hide", "print:hidden");
    expect(copyBtn).toHaveClass("al-print-hide", "print:hidden");
    expect(saveNoteBtn).toHaveClass("al-print-hide", "print:hidden");
    expect(privacyBtn.parentElement?.className).toContain("min-w-0");
    expect(privacyBtn.parentElement?.className).toContain("max-w-full");
    expect(privacyBtn.parentElement?.className).toContain("flex-wrap");
    expect(saveNoteBtn.parentElement?.className).toContain("min-w-0");
    expect(saveNoteBtn.parentElement?.className).toContain("max-w-full");
    expect(saveNoteBtn.parentElement?.className).toContain("flex-wrap");

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");
    expect(card.textContent).not.toContain("✓");

    // Source-level invariant check on PortfolioRebalanceCard.tsx
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/PortfolioRebalanceCard.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    expect(source).not.toContain("✓");
  });
});
