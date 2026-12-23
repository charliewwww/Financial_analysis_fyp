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
  computeAddCashPresetShares,
  computeRebalancePreview,
  computeTrimPresetShares,
  PortfolioRebalanceCard,
  REBALANCE_UNDO_DURATION_MS,
  resolveEffectiveBoardLot,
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
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPortfolioCatalystCache();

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
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPortfolioCatalystCache();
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

    const radar = await screen.findByTestId("portfolio-catalyst-radar");
    const rebalanceCard = await screen.findByTestId("portfolio-rebalance-card");

    // Verify DOM order: PortfolioRebalanceCard sits below PortfolioCatalystRadar
    expect(
      radar.compareDocumentPosition(rebalanceCard) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Wait for live quotes ($150 NVDA, HK$395 0700.HK) to settle
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-NVDA")).toHaveTextContent(
        "$150.00",
      );
    });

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

    expect(screen.getByTestId("portfolio-row-NVDA")).toHaveTextContent("7 sh");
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

    expect(screen.getByTestId("portfolio-row-NVDA")).toHaveTextContent("15 sh");
    expect(screen.queryByTestId("rebalance-undo-btn")).not.toBeInTheDocument();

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
