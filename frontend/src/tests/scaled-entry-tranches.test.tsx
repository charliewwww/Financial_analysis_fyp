/**
 * Unit & integration tests for Cycle 81 Track 81A:
 * Risk-Capped 3-Tranche Scaled Entry Planner (`ScaledEntryTrancheCard.tsx`)
 * mounted inside `TradeDisciplinePlanner`.
 *
 * Covers:
 * - Pure mathematical engine `computeScaledEntryPlan` across US LONG, US SHORT,
 *   HKEX `.HK` board-lot snapping (100 sh/lot & 400 sh/lot), tight notional caps,
 *   below-1-lot HKEX guard, and invalid input rejection.
 * - Ironclad risk-cap invariant (`totalMaxLoss <= maxRiskDollars`), capital cap
 *   (`totalCapital <= maxPositionDollars`), blended entry improvement, and positive
 *   R:R boost (`rrBoostVsSingle > 0`) vs All-In.
 * - Broker checklist generator `buildScaledEntryBrokerSheet` for LONG/SHORT/HKEX.
 * - Calm-luxury collapsible UI: default 1-line bar, 4 preset pills (`All-In`,
 *   `50 / 50`, `40 / 35 / 25`, `25 / 35 / 40`), `Copy Limit Sheet` personalized with
 *   `preferredBroker`, `playDeskSound("complete")`, emerald `✓ Copied Tranches` 2s
 *   flash with unmount-safe cleanup, zero `.al-glass`, `print:hidden`, and live mount
 *   inside `TradeDisciplinePlanner`.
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildScaledEntryBrokerSheet,
  buildScaledTrancheBrokerLadder,
  computePartialFillOutcome,
  computeScaledEntryPlan,
  ScaledEntryTrancheCard,
  type ScaledTranchePreset,
} from "@/components/ScaledEntryTrancheCard";
import {
  clearPlannerCatalystCache,
  clearPlannerRegimeCache,
  clearTradePlannerFxCache,
  TradeDisciplinePlanner,
  type TradeDisciplinePlannerProps,
} from "@/components/TradeDisciplinePlanner";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  upsertSingleLevelAlert,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketRegime: vi.fn(),
}));

function renderPlanner(overrides: Partial<TradeDisciplinePlannerProps> = {}) {
  const props: TradeDisciplinePlannerProps = {
    ticker: "NVDA",
    currencyPrefix: "$",
    spot: 200,
    sma20: 195,
    sma50: 192,
    support: 190,
    resistance: 220,
    rsi14: 54.2,
    consensusSignal: "BULLISH",
    evidenceScorePct: 88,
    ...overrides,
  };
  return render(<TradeDisciplinePlanner {...props} />);
}

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
});

afterEach(() => {
  cleanup();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("computeScaledEntryPlan pure mathematical engine", () => {
  it("computes exact US LONG risk-capped tranches across all 4 presets with improved blended entry and positive R:R boost", () => {
    const baseInput = {
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 220,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      direction: "LONG" as const,
    };

    const single = computeScaledEntryPlan({ ...baseInput, preset: "single" })!;
    const split = computeScaledEntryPlan({ ...baseInput, preset: "split_50_50" })!;
    const pyramid = computeScaledEntryPlan({
      ...baseInput,
      preset: "pyramid_40_35_25",
    })!;
    const dip = computeScaledEntryPlan({ ...baseInput, preset: "dip_25_35_40" })!;

    // Single (All-In): 25 sh @ $200, risk $250, R:R 2.00
    expect(single.tranches).toHaveLength(1);
    expect(single.totalShares).toBe(25);
    expect(single.totalLots).toBeNull();
    expect(single.totalCapital).toBe(5_000);
    expect(single.totalMaxLoss).toBe(250);
    expect(single.blendedEntryPrice).toBe(200);
    expect(single.singleRewardRisk).toBe(2);
    expect(single.blendedRewardRisk).toBe(2);
    expect(single.rrBoostVsSingle).toBe(0);

    // 50 / 50: T1 $200 (12 sh, $120 risk), T2 $196.50 (19 sh, $123.50 risk) -> 31 sh, maxLoss $243.50 <= $250
    expect(split.tranches.map((t) => t.limitPrice)).toEqual([200, 196.5]);
    expect(split.tranches.map((t) => t.shares)).toEqual([12, 19]);
    expect(split.totalShares).toBe(31);
    expect(split.totalCapital).toBe(6_133.5);
    expect(split.totalMaxLoss).toBe(243.5);
    expect(split.totalMaxLoss).toBeLessThanOrEqual(baseInput.maxRiskDollars);
    expect(split.blendedEntryPrice).toBe(197.85);
    expect(split.blendedEntryPrice).toBeLessThan(baseInput.entryPrice);
    expect(split.blendedRewardRisk).toBe(2.82);
    expect(split.rrBoostVsSingle).toBe(0.82);

    // 40 / 35 / 25: T1 $200 (10 sh), T2 $197 (12 sh), T3 $194 (15 sh) -> 37 sh, maxLoss $244 <= $250
    expect(pyramid.tranches.map((t) => t.limitPrice)).toEqual([200, 197, 194]);
    expect(pyramid.tranches.map((t) => t.shares)).toEqual([10, 12, 15]);
    expect(pyramid.totalShares).toBe(37);
    expect(pyramid.totalCapital).toBe(7_274);
    expect(pyramid.totalMaxLoss).toBe(244);
    expect(pyramid.totalMaxLoss).toBeLessThanOrEqual(baseInput.maxRiskDollars);
    expect(pyramid.blendedEntryPrice).toBe(196.59);
    expect(pyramid.blendedRewardRisk).toBe(3.55);
    expect(pyramid.rrBoostVsSingle).toBe(1.55);

    // 25 / 35 / 40: T1 $200 (6 sh), T2 $197 (12 sh), T3 $194 (25 sh) -> 43 sh, maxLoss $244 <= $250
    expect(dip.tranches.map((t) => t.limitPrice)).toEqual([200, 197, 194]);
    expect(dip.tranches.map((t) => t.shares)).toEqual([6, 12, 25]);
    expect(dip.totalShares).toBe(43);
    expect(dip.totalCapital).toBe(8_414);
    expect(dip.totalMaxLoss).toBe(244);
    expect(dip.totalMaxLoss).toBeLessThanOrEqual(baseInput.maxRiskDollars);
    expect(dip.blendedEntryPrice).toBe(195.67);
    expect(dip.blendedRewardRisk).toBe(4.29);
    expect(dip.rrBoostVsSingle).toBe(2.29);

    // Monotonic R:R boost as deeper dips receive more weight
    expect(dip.rrBoostVsSingle).toBeGreaterThan(pyramid.rrBoostVsSingle);
    expect(pyramid.rrBoostVsSingle).toBeGreaterThan(split.rrBoostVsSingle);
    expect(split.rrBoostVsSingle).toBeGreaterThan(0);
  });

  it("computes US SHORT scaled bounce tranches (stopPrice > entryPrice) with higher blended short entry, positive R:R boost, and guaranteed risk cap", () => {
    const baseShort = {
      entryPrice: 200,
      stopPrice: 210,
      targetPrice: 180,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      direction: "SHORT" as const,
    };

    const split = computeScaledEntryPlan({ ...baseShort, preset: "split_50_50" })!;
    const pyramid = computeScaledEntryPlan({
      ...baseShort,
      preset: "pyramid_40_35_25",
    })!;
    const dip = computeScaledEntryPlan({ ...baseShort, preset: "dip_25_35_40" })!;

    // Bounce rungs step UP toward $210 stop
    expect(split.tranches.map((t) => t.limitPrice)).toEqual([200, 203.5]);
    expect(pyramid.tranches.map((t) => t.limitPrice)).toEqual([200, 203, 206]);
    expect(dip.tranches.map((t) => t.limitPrice)).toEqual([200, 203, 206]);

    // Blended short fill is strictly HIGHER than $200 entry, boosting R:R while keeping max loss <= $250
    for (const plan of [split, pyramid, dip]) {
      expect(plan.direction).toBe("SHORT");
      expect(plan.blendedEntryPrice).toBeGreaterThan(baseShort.entryPrice);
      expect(plan.totalMaxLoss).toBeLessThanOrEqual(baseShort.maxRiskDollars);
      expect(plan.totalCapital).toBeLessThanOrEqual(baseShort.maxPositionDollars);
      expect(plan.blendedRewardRisk).toBeGreaterThan(plan.singleRewardRisk);
      expect(plan.rrBoostVsSingle).toBeGreaterThan(0);
    }

    expect(pyramid.blendedEntryPrice).toBe(203.41);
    expect(pyramid.totalMaxLoss).toBe(244);
    expect(pyramid.blendedRewardRisk).toBe(3.55);
    expect(pyramid.rrBoostVsSingle).toBe(1.55);

    // Direction auto-infers SHORT when stopPrice > entryPrice and direction is omitted
    const inferred = computeScaledEntryPlan({
      entryPrice: 200,
      stopPrice: 210,
      targetPrice: 180,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      preset: "pyramid_40_35_25",
    })!;
    expect(inferred.direction).toBe("SHORT");
    expect(inferred.blendedEntryPrice).toBe(203.41);
  });

  it("snaps HKEX .HK tranches strictly down to board-lot multiples (100 sh & 400 sh), enforces maxPositionDollars cap, and preserves totalMaxLoss <= maxRiskDollars", () => {
    // 1. 0700.HK (100 sh/lot): entry HK$341, stop HK$334.40, target HK$359.20, HK$2,500 risk cap, HK$250k max position
    const presets: ScaledTranchePreset[] = [
      "single",
      "split_50_50",
      "pyramid_40_35_25",
      "dip_25_35_40",
    ];
    for (const preset of presets) {
      const plan = computeScaledEntryPlan({
        entryPrice: 341,
        stopPrice: 334.4,
        targetPrice: 359.2,
        maxRiskDollars: 2_500,
        maxPositionDollars: 250_000,
        isHkex: true,
        boardLot: 100,
        preset,
        direction: "LONG",
      })!;

      expect(plan.isHkex).toBe(true);
      expect(plan.boardLot).toBe(100);
      expect(plan.totalShares % 100).toBe(0);
      expect(plan.totalLots).toBe(plan.totalShares / 100);
      expect(plan.totalMaxLoss).toBeLessThanOrEqual(2_500);
      expect(plan.totalCapital).toBeLessThanOrEqual(250_000);
      for (const leg of plan.tranches) {
        expect(leg.shares % 100).toBe(0);
        expect(leg.lots).toBe(leg.shares / 100);
      }
      if (preset !== "single") {
        expect(plan.blendedEntryPrice).toBeLessThan(341);
        expect(plan.rrBoostVsSingle).toBeGreaterThan(0);
      }
    }

    const tencentPyramid = computeScaledEntryPlan({
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 359.2,
      maxRiskDollars: 2_500,
      maxPositionDollars: 250_000,
      isHkex: true,
      boardLot: 100,
      preset: "pyramid_40_35_25",
      direction: "LONG",
    })!;
    expect(tencentPyramid.tranches.map((t) => t.shares)).toEqual([100, 100, 200]);
    expect(tencentPyramid.totalShares).toBe(400);
    expect(tencentPyramid.totalLots).toBe(4);
    expect(tencentPyramid.totalMaxLoss).toBe(1_650);
    expect(tencentPyramid.blendedEntryPrice).toBe(338.53);
    expect(tencentPyramid.rrBoostVsSingle).toBeGreaterThan(2);

    // 2. 0005.HK (400 sh/lot): exact 400-share snapping
    const hsbcPlan = computeScaledEntryPlan({
      entryPrice: 75,
      stopPrice: 70,
      targetPrice: 85,
      maxRiskDollars: 5_000,
      maxPositionDollars: 500_000,
      isHkex: true,
      boardLot: 400,
      preset: "split_50_50",
      direction: "LONG",
    })!;
    expect(hsbcPlan.tranches.map((t) => t.shares)).toEqual([400, 400]);
    expect(hsbcPlan.totalLots).toBe(2);
    expect(hsbcPlan.totalMaxLoss).toBeLessThanOrEqual(5_000);
    expect(hsbcPlan.blendedEntryPrice).toBeLessThan(75);
    expect(hsbcPlan.rrBoostVsSingle).toBeGreaterThan(0);

    // 3. Tight maxPositionDollars cap on US tight-stop setup ($100 entry / $99.50 stop / $25k cap)
    const usCapped = computeScaledEntryPlan({
      entryPrice: 100,
      stopPrice: 99.5,
      targetPrice: 103,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      preset: "pyramid_40_35_25",
      direction: "LONG",
    })!;
    expect(usCapped.isCapitalCapped).toBe(true);
    expect(usCapped.totalCapital).toBeLessThanOrEqual(25_000);
    expect(usCapped.totalMaxLoss).toBeLessThanOrEqual(250);
    expect(usCapped.totalShares).toBeGreaterThan(0);

    // 4. Tight maxPositionDollars cap on HKEX preserves board-lot multiples AND <= cap
    const hkCapped = computeScaledEntryPlan({
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 359.2,
      maxRiskDollars: 2_500,
      maxPositionDollars: 70_000,
      isHkex: true,
      boardLot: 100,
      preset: "split_50_50",
      direction: "LONG",
    })!;
    expect(hkCapped.isCapitalCapped).toBe(true);
    expect(hkCapped.totalShares % 100).toBe(0);
    expect(hkCapped.totalCapital).toBeLessThanOrEqual(70_000);
    expect(hkCapped.totalMaxLoss).toBeLessThanOrEqual(2_500);
    expect(hkCapped.totalLots).toBe(2);

    // 5. HKEX below-1-lot per-tranche guard returns 0 shares without NaN/Infinity
    const hkZeroLots = computeScaledEntryPlan({
      entryPrice: 520,
      stopPrice: 495,
      targetPrice: 570,
      maxRiskDollars: 1_000,
      maxPositionDollars: 100_000,
      isHkex: true,
      boardLot: 100,
      preset: "pyramid_40_35_25",
      direction: "LONG",
    })!;
    expect(hkZeroLots.totalShares).toBe(0);
    expect(hkZeroLots.totalLots).toBe(0);
    expect(hkZeroLots.totalMaxLoss).toBe(0);
    expect(hkZeroLots.isBelowOneLot).toBe(true);
    expect(Number.isFinite(hkZeroLots.blendedEntryPrice)).toBe(true);
    expect(Number.isFinite(hkZeroLots.blendedRewardRisk)).toBe(true);

    // 6. Invalid / incoherent inputs return null
    expect(
      computeScaledEntryPlan({
        entryPrice: 200,
        stopPrice: 200,
        targetPrice: 220,
        maxRiskDollars: 250,
        maxPositionDollars: 25_000,
        isHkex: false,
        preset: "pyramid_40_35_25",
      }),
    ).toBeNull();
    expect(
      computeScaledEntryPlan({
        entryPrice: 200,
        stopPrice: 210,
        targetPrice: 220,
        maxRiskDollars: 250,
        maxPositionDollars: 25_000,
        isHkex: false,
        preset: "pyramid_40_35_25",
        direction: "LONG",
      }),
    ).toBeNull();
    expect(
      computeScaledEntryPlan({
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 180,
        maxRiskDollars: 250,
        maxPositionDollars: 25_000,
        isHkex: false,
        preset: "pyramid_40_35_25",
        direction: "SHORT",
      }),
    ).toBeNull();
    expect(
      computeScaledEntryPlan({
        entryPrice: Number.NaN,
        stopPrice: 190,
        targetPrice: 220,
        maxRiskDollars: 250,
        maxPositionDollars: 25_000,
        isHkex: false,
        preset: "split_50_50",
      }),
    ).toBeNull();
  });

  it("builds broker-ready multi-tranche GTC limit checklists for US LONG, US SHORT, and HKEX .HK", () => {
    const usPlan = computeScaledEntryPlan({
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 220,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      preset: "pyramid_40_35_25",
      direction: "LONG",
    })!;
    const usSheet = buildScaledEntryBrokerSheet({
      ticker: "NVDA",
      currencyPrefix: "$",
      brokerLabel: "IBKR",
      plan: usPlan,
      stopPrice: 190,
      targetPrice: 220,
    });
    expect(usSheet).toContain("MARKETPULSE SCALED ENTRY ORDER SHEET — NVDA (LONG · IBKR)");
    expect(usSheet).toContain("LIMIT BUY 10 sh @ $200.00 (GTC)");
    expect(usSheet).toContain("LIMIT BUY 12 sh @ $197.00 (GTC)");
    expect(usSheet).toContain("LIMIT BUY 15 sh @ $194.00 (GTC)");
    expect(usSheet).toContain("SELL STOP 37 sh @ $190.00");
    expect(usSheet).toContain("Blended Entry: $196.59 | R:R 3.55:1 (+1.55R vs All-In)");

    const shortPlan = computeScaledEntryPlan({
      entryPrice: 200,
      stopPrice: 210,
      targetPrice: 180,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      preset: "split_50_50",
      direction: "SHORT",
    })!;
    const shortSheet = buildScaledEntryBrokerSheet({
      ticker: "TSLA",
      currencyPrefix: "$",
      brokerLabel: "SoFi / Saxo",
      plan: shortPlan,
      stopPrice: 210,
      targetPrice: 180,
    });
    expect(shortSheet).toContain("TSLA (SHORT · SoFi / Saxo)");
    expect(shortSheet).toContain("LIMIT SELL");
    expect(shortSheet).toContain("BUY STOP");

    const hkPlan = computeScaledEntryPlan({
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 359.2,
      maxRiskDollars: 2_500,
      maxPositionDollars: 250_000,
      isHkex: true,
      boardLot: 100,
      preset: "dip_25_35_40",
      direction: "LONG",
    })!;
    const hkSheet = buildScaledEntryBrokerSheet({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      brokerLabel: "Futu / Moomoo",
      plan: hkPlan,
      stopPrice: 334.4,
      targetPrice: 359.2,
    });
    expect(hkSheet).toContain("0700.HK (LONG · Futu / Moomoo)");
    expect(hkSheet).toContain("HKEX Board Lot: 100 sh/lot");
    // T1 (25% = HK$625 < 1 lot risk HK$660) is cleanly marked SKIPPED rather than LIMIT BUY 0 sh
    expect(hkSheet).toContain("SKIPPED @ HK$341.00");
    expect(hkSheet).not.toContain("LIMIT BUY 0 sh");
    expect(hkSheet).toContain("LIMIT BUY 100 sh (1 lot) @ HK$339.02 (GTC)");
    expect(hkSheet).toContain("LIMIT BUY 300 sh (3 lots) @ HK$337.04 (GTC)");
  });
});

describe("ScaledEntryTrancheCard UI & TradeDisciplinePlanner live mount", () => {
  it("mounts inside TradeDisciplinePlanner right below WhatIfPriceSimulator and above planner-gap-stress-strip with print:hidden and zero .al-glass", () => {
    const { container } = renderPlanner();

    const simulator = screen.getByTestId("what-if-price-simulator");
    const scaledCard = screen.getByTestId("scaled-entry-tranche-card");
    const gapStrip = screen.getByTestId("planner-gap-stress-strip");

    // Exact document order: what-if-price-simulator -> scaled-entry-tranche-card -> planner-gap-stress-strip
    expect(
      Boolean(
        simulator.compareDocumentPosition(scaledCard) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      Boolean(
        scaledCard.compareDocumentPosition(gapStrip) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    // Solid museum-editorial surface, print:hidden, mobile-safe, ZERO .al-glass anywhere
    expect(scaledCard).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "bg-white",
      "dark:bg-[#161e2e]",
    );
    expect(scaledCard).not.toHaveClass("al-glass");
    expect(scaledCard.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector(".al-glass")).toBeNull();

    // Starts collapsed on All-In by default so TradeDisciplinePlanner stays airy
    expect(scaledCard).toHaveAttribute("data-expanded", "false");
    expect(scaledCard).toHaveAttribute("data-preset", "single");
    expect(
      within(scaledCard).getByTestId("scaled-entry-preset-single"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(scaledCard).queryByTestId("scaled-entry-expanded-panel"),
    ).not.toBeInTheDocument();
  });

  it("switches cleanly across 40/35/25, 25/35/40, 50/50, and All-In, copies personalized preferredBroker Limit Sheet with complete sound + 2s emerald ✓ Copied Tranches, and cleans up safely on unmount", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    savePersonalRiskProfile({
      usAccountUsd: 25_000,
      defaultRiskPct: 1.0,
      preferredBroker: "IBKR",
    });

    const view = renderPlanner();
    const card = screen.getByTestId("scaled-entry-tranche-card");

    // 1. Click 40 / 35 / 25 -> expands 3 tranches + summary strip
    fireEvent.click(
      within(card).getByTestId("scaled-entry-preset-pyramid_40_35_25"),
    );
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(card).toHaveAttribute("data-expanded", "true");
    expect(card).toHaveAttribute("data-preset", "pyramid_40_35_25");
    expect(
      within(card).getByTestId("scaled-entry-blended-price"),
    ).toHaveTextContent("$196.59");
    expect(within(card).getByTestId("scaled-entry-rr-boost")).toHaveTextContent(
      "3.55:1",
    );
    expect(card).toHaveTextContent("+1.55R vs All-In");
    expect(
      within(card).getByTestId("scaled-entry-total-size"),
    ).toHaveTextContent("37 sh");
    expect(within(card).getByTestId("scaled-entry-max-loss")).toHaveTextContent(
      "-$244",
    );
    expect(within(card).getByTestId("scaled-entry-tranche-1")).toHaveTextContent(
      "$200.00",
    );
    expect(within(card).getByTestId("scaled-entry-tranche-2")).toHaveTextContent(
      "$197.00",
    );
    expect(within(card).getByTestId("scaled-entry-tranche-3")).toHaveTextContent(
      "$194.00",
    );
    expect(
      within(card).getByTestId("scaled-entry-broker-caption"),
    ).toHaveTextContent("IBKR");

    // 2. Click 25 / 35 / 40 -> updates summary strip to deeper dip weights
    fireEvent.click(
      within(card).getByTestId("scaled-entry-preset-dip_25_35_40"),
    );
    expect(
      within(card).getByTestId("scaled-entry-blended-price"),
    ).toHaveTextContent("$195.67");
    expect(within(card).getByTestId("scaled-entry-rr-boost")).toHaveTextContent(
      "4.29:1",
    );
    expect(
      within(card).getByTestId("scaled-entry-total-size"),
    ).toHaveTextContent("43 sh");

    // 3. Click 50 / 50 -> updates to 2 tranches ($200 & $196.50)
    fireEvent.click(within(card).getByTestId("scaled-entry-preset-split_50_50"));
    expect(
      within(card).getByTestId("scaled-entry-blended-price"),
    ).toHaveTextContent("$197.85");
    expect(within(card).getByTestId("scaled-entry-tranche-1")).toBeInTheDocument();
    expect(within(card).getByTestId("scaled-entry-tranche-2")).toBeInTheDocument();
    expect(
      within(card).queryByTestId("scaled-entry-tranche-3"),
    ).not.toBeInTheDocument();

    // 4. Copy Limit Sheet -> copies IBKR-personalized sheet, plays complete, shows ✓ Copied Tranches for 2s
    vi.useFakeTimers();
    const copyBtn = within(card).getByTestId("scaled-entry-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Limit Sheet");

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedText = writeText.mock.calls[0][0] as string;
    expect(copiedText).toContain("NVDA (LONG · IBKR)");
    expect(copiedText).toContain("50 / 50 Split");
    expect(copiedText).toContain("LIMIT BUY 12 sh @ $200.00 (GTC)");
    expect(copiedText).toContain("LIMIT BUY 19 sh @ $196.50 (GTC)");
    expect(playSpy).toHaveBeenCalledWith("complete");

    expect(copyBtn).toHaveTextContent("✓ Copied Tranches");
    expect(copyBtn).toHaveStyle({
      backgroundColor: "var(--al-green-bg)",
      color: "var(--al-green-fg)",
    });

    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(copyBtn).toHaveTextContent("✓ Copied Tranches");

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(copyBtn).toHaveTextContent("Copy Limit Sheet");

    // 5. Clicking All-In collapses back cleanly to the 1-line bar
    fireEvent.click(within(card).getByTestId("scaled-entry-preset-single"));
    expect(card).toHaveAttribute("data-expanded", "false");
    expect(
      within(card).queryByTestId("scaled-entry-expanded-panel"),
    ).not.toBeInTheDocument();

    // 6. Unmount-safe timer cleanup while confirmation is active
    fireEvent.click(
      within(card).getByTestId("scaled-entry-preset-pyramid_40_35_25"),
    );
    await act(async () => {
      fireEvent.click(within(card).getByTestId("scaled-entry-copy-btn"));
    });
    view.unmount();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(2500);
      });
    }).not.toThrow();
  });

  it("stays live-synced inside TradeDisciplinePlanner for Risk % changes, HKEX board lots (0700.HK), US SHORT (TSLA), and hides on invalid entry <= stop", () => {
    // 1. Live sync with TradeDisciplinePlanner Risk % (1.0% -> 2.0%)
    const usView = renderPlanner();
    const usCard = screen.getByTestId("scaled-entry-tranche-card");
    fireEvent.click(
      within(usCard).getByTestId("scaled-entry-preset-pyramid_40_35_25"),
    );
    expect(
      within(usCard).getByTestId("scaled-entry-total-size"),
    ).toHaveTextContent("37 sh");

    const riskGroup = screen.getByRole("group", { name: /max risk per trade/i });
    fireEvent.click(within(riskGroup).getByRole("button", { name: /2\.0%/i }));
    // At 2.0% ($500 risk cap): T1 $200/10=20 sh, T2 $175/7=25 sh, T3 $125/4=31 sh -> 76 sh, maxLoss $499 <= $500
    expect(
      within(usCard).getByTestId("scaled-entry-total-size"),
    ).toHaveTextContent("76 sh");
    expect(within(usCard).getByTestId("scaled-entry-max-loss")).toHaveTextContent(
      "-$499",
    );
    usView.unmount();

    // 2. HKEX 0700.HK board-lot rendering inside TradeDisciplinePlanner
    window.localStorage.clear();
    const hkView = renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 341,
      sma20: 338,
      sma50: 336,
      support: 334.4,
      resistance: 359.2,
      rsi14: 48,
      consensusSignal: "BULLISH",
      evidenceScorePct: 88,
    });
    const hkCard = screen.getByTestId("scaled-entry-tranche-card");
    fireEvent.click(
      within(hkCard).getByTestId("scaled-entry-preset-pyramid_40_35_25"),
    );
    expect(
      within(hkCard).getByTestId("scaled-entry-total-size"),
    ).toHaveTextContent("400 sh (4 lots)");
    expect(
      within(hkCard).getByTestId("scaled-entry-blended-price"),
    ).toHaveTextContent("HK$338.53");
    expect(
      within(hkCard).getByTestId("scaled-entry-max-loss"),
    ).toHaveTextContent("-HK$1,650");
    hkView.unmount();

    // 3. US SHORT (TSLA) inside TradeDisciplinePlanner
    window.localStorage.clear();
    const shortView = renderPlanner({
      ticker: "TSLA",
      currencyPrefix: "$",
      spot: 200,
      sma20: 195,
      sma50: 192,
      support: 190,
      resistance: 220,
      consensusSignal: "BEARISH",
      direction: "SHORT",
    });
    const shortCard = screen.getByTestId("scaled-entry-tranche-card");
    expect(shortCard).toHaveAttribute("data-direction", "SHORT");
    fireEvent.click(
      within(shortCard).getByTestId("scaled-entry-preset-pyramid_40_35_25"),
    );
    expect(
      within(shortCard).getByTestId("scaled-entry-blended-price"),
    ).toHaveTextContent("$203.41");
    expect(
      within(shortCard).getByTestId("scaled-entry-rr-boost"),
    ).toHaveTextContent("3.55:1");
    shortView.unmount();

    // 4. Hides cleanly when entry <= stop (invalid entry) and standalone invalid props return null
    window.localStorage.clear();
    renderPlanner({
      spot: 200,
      sma20: 195,
      sma50: 185,
      support: 190,
      resistance: 220,
    });
    const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });
    fireEvent.click(within(anchorGroup).getByRole("button", { name: "50d SMA" }));
    expect(
      screen.queryByTestId("scaled-entry-tranche-card"),
    ).not.toBeInTheDocument();

    cleanup();
    const { container } = render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={210}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("arms 1-click pullback entry alert (LONG below, SHORT above, HKEX HK$, T1 fallback when T2=0), plays arm cue, reflects live useLevelAlerts state, and uses zero .al-glass", () => {
    const readStoredAlerts = (): LevelAlertRule[] => {
      const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as LevelAlertRule[]) : [];
    };

    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // 1. US LONG (NVDA, $): hidden on All-In, visible beside Copy Limit Sheet on multi-tranche presets, arms T2 below
    const usView = render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );

    expect(
      screen.queryByTestId("scaled-entry-arm-alerts-btn"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));

    const armBtn = screen.getByTestId("scaled-entry-arm-alerts-btn");
    const copyBtn = screen.getByTestId("scaled-entry-copy-btn");
    expect(armBtn).toBeInTheDocument();
    expect(armBtn.parentElement).toBe(copyBtn.parentElement);
    expect(armBtn).toHaveClass("print:hidden", "al-gold-gradient");
    expect(armBtn).toHaveTextContent("Arm Pullback Entry");
    expect(armBtn).toHaveAttribute("data-armed", "false");
    expect(armBtn).toHaveAttribute("aria-pressed", "false");
    expect(usView.container.querySelector(".al-glass")).toBeNull();

    // Clicking arms T2 ($197.00, direction: "below", currencyPrefix: "$") + plays playDeskSound("arm")
    playSpy.mockClear();
    fireEvent.click(armBtn);

    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("arm");
    expect(armBtn).toHaveTextContent("✓ Entry Alert Armed");
    expect(armBtn).toHaveAttribute("data-armed", "true");
    expect(armBtn).toHaveAttribute("aria-pressed", "true");
    expect(armBtn).toHaveStyle({
      backgroundColor: "var(--al-green-bg)",
      color: "var(--al-green-fg)",
    });
    expect(armBtn.className).not.toContain("al-gold-gradient");
    expect(usView.container.querySelector(".al-glass")).toBeNull();

    const nvdaStored = readStoredAlerts();
    expect(nvdaStored).toHaveLength(1);
    expect(nvdaStored[0]).toMatchObject({
      ticker: "NVDA",
      kind: "entry",
      price: 197,
      direction: "below",
      currencyPrefix: "$",
    });

    // Clicking again while already armed is idempotent (no duplicate sound or rule)
    playSpy.mockClear();
    fireEvent.click(armBtn);
    expect(playSpy).not.toHaveBeenCalled();
    expect(readStoredAlerts()).toHaveLength(1);

    // Switching to 50 / 50 changes T2 to $196.50 -> flips back to unarmed; clearing store also syncs live
    fireEvent.click(screen.getByTestId("scaled-entry-preset-split_50_50"));
    expect(armBtn).toHaveTextContent("Arm Pullback Entry");
    expect(armBtn).toHaveAttribute("data-armed", "false");

    fireEvent.click(armBtn);
    expect(readStoredAlerts()).toHaveLength(1);
    expect(readStoredAlerts()[0]).toMatchObject({
      ticker: "NVDA",
      kind: "entry",
      price: 196.5,
      direction: "below",
      currencyPrefix: "$",
    });
    expect(armBtn).toHaveTextContent("✓ Entry Alert Armed");

    act(() => {
      clearAllLevelAlerts();
    });
    expect(armBtn).toHaveTextContent("Arm Pullback Entry");
    expect(armBtn).toHaveAttribute("data-armed", "false");
    usView.unmount();

    // 2. Reflects live pre-armed useLevelAlerts() state immediately on expand if already armed at T2 price
    upsertSingleLevelAlert({
      id: "NVDA:entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Pre-armed Pullback",
      price: 197,
      direction: "below",
      currencyPrefix: "$",
    });
    const preArmedView = render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    const preArmedBtn = screen.getByTestId("scaled-entry-arm-alerts-btn");
    expect(preArmedBtn).toHaveTextContent("✓ Entry Alert Armed");
    expect(preArmedBtn).toHaveAttribute("data-armed", "true");
    preArmedView.unmount();

    // 3. US SHORT (TSLA, $): arms T2 bounce ($203.00) with direction "above"
    clearAllLevelAlerts();
    playSpy.mockClear();
    const shortView = render(
      <ScaledEntryTrancheCard
        ticker="TSLA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={210}
        targetPrice={180}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="SHORT"
      />,
    );
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("scaled-entry-arm-alerts-btn"));
    expect(playSpy).toHaveBeenCalledWith("arm");
    expect(
      screen.getByTestId("scaled-entry-arm-alerts-btn"),
    ).toHaveTextContent("✓ Entry Alert Armed");
    expect(readStoredAlerts()[0]).toMatchObject({
      ticker: "TSLA",
      kind: "entry",
      price: 203,
      direction: "above",
      currencyPrefix: "$",
    });
    shortView.unmount();

    // 4. HKEX .HK (0700.HK, HK$): arms T2 pullback (HK$339.02) with direction "below" & currencyPrefix "HK$"
    clearAllLevelAlerts();
    playSpy.mockClear();
    const hkView = render(
      <ScaledEntryTrancheCard
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={341}
        stopPrice={334.4}
        targetPrice={359.2}
        maxRiskDollars={2_500}
        maxPositionDollars={250_000}
        isHkex={true}
        boardLot={100}
        direction="LONG"
      />,
    );
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("scaled-entry-arm-alerts-btn"));
    expect(playSpy).toHaveBeenCalledWith("arm");
    expect(
      screen.getByTestId("scaled-entry-arm-alerts-btn"),
    ).toHaveTextContent("✓ Entry Alert Armed");
    expect(readStoredAlerts()[0]).toMatchObject({
      ticker: "0700.HK",
      kind: "entry",
      price: 339.02,
      direction: "below",
      currencyPrefix: "HK$",
    });
    expect(hkView.container.querySelector(".al-glass")).toBeNull();
    hkView.unmount();

    // 5. Fallback to T1 when T2 has 0 shares (capital-capped SHORT 50/50 -> T1=1 sh @ $200, T2=0 sh)
    clearAllLevelAlerts();
    const t1FallbackView = render(
      <ScaledEntryTrancheCard
        ticker="TSLA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={210}
        targetPrice={180}
        maxRiskDollars={1_000}
        maxPositionDollars={201}
        isHkex={false}
        direction="SHORT"
      />,
    );
    fireEvent.click(screen.getByTestId("scaled-entry-preset-split_50_50"));
    fireEvent.click(screen.getByTestId("scaled-entry-arm-alerts-btn"));
    expect(readStoredAlerts()[0]).toMatchObject({
      ticker: "TSLA",
      kind: "entry",
      price: 200,
      direction: "above",
      currencyPrefix: "$",
    });
    t1FallbackView.unmount();

    // 6. Hidden when totalShares === 0 (HKEX below-1-lot guard)
    const hkZeroView = render(
      <ScaledEntryTrancheCard
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={520}
        stopPrice={495}
        targetPrice={570}
        maxRiskDollars={1_000}
        maxPositionDollars={100_000}
        isHkex={true}
        boardLot={100}
        direction="LONG"
      />,
    );
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    expect(
      screen.queryByTestId("scaled-entry-arm-alerts-btn"),
    ).not.toBeInTheDocument();
    hkZeroView.unmount();
  });
});

describe("Cycle 102 Track 102A: 1-Click Arm All Tranches & Copy Broker Ladder", () => {
  const readStoredAlerts = (): LevelAlertRule[] => {
    const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LevelAlertRule[]) : [];
  };

  it("builds compact Futu/IBKR broker ladders for US LONG and US SHORT without HKEX tick suffixes", () => {
    const usLongPlan = computeScaledEntryPlan({
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 220,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      preset: "pyramid_40_35_25",
      direction: "LONG",
    })!;

    const usLongLadder = buildScaledTrancheBrokerLadder(
      usLongPlan,
      "nvda",
      "LONG",
      190,
      "IBKR",
    );
    const usLongLines = usLongLadder.split("\n");
    expect(usLongLines).toEqual([
      "SCALED LIMIT LADDER · BUY NVDA (40 / 35 / 25 Pyramid) · IBKR",
      "T1 Starter: 10 sh @ $200.00",
      "T2 Pullback: 12 sh @ $197.00",
      "T3 Deep Dip: 15 sh @ $194.00",
      "BLENDED ENTRY: $196.59 · SHARED HARD STOP: $190.00 · MAX LOSS ≤ $244",
    ]);
    expect(usLongLadder).not.toContain("HKEX tick");
    expect(usLongLadder).not.toContain("lot");

    const usShortPlan = computeScaledEntryPlan({
      entryPrice: 200,
      stopPrice: 210,
      targetPrice: 180,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      preset: "split_50_50",
      direction: "SHORT",
    })!;

    const usShortLadder = buildScaledTrancheBrokerLadder(
      usShortPlan,
      "TSLA",
      "SHORT",
      210,
      "Futu / Moomoo",
    );
    expect(usShortLadder.split("\n")).toEqual([
      "SCALED LIMIT LADDER · SHORT TSLA (50 / 50 Split) · Futu / Moomoo",
      "T1 Starter: 12 sh @ $200.00",
      "T2 Bounce: 19 sh @ $203.50",
      "BLENDED ENTRY: $202.15 · SHARED HARD STOP: $210.00 · MAX LOSS ≤ $243.50",
    ]);
  });

  it("builds HKEX .HK broker ladders with board lots, official Rule 501 tick-snapped limits/stops, SHORT snapping, and skips 0-share legs", () => {
    // 1. 0700.HK LONG crossing HK$500 spread band (HK$0.50 -> HK$0.20 ticks)
    const tencent508Plan = computeScaledEntryPlan({
      entryPrice: 508,
      stopPrice: 485,
      targetPrice: 550,
      maxRiskDollars: 6_000,
      maxPositionDollars: 500_000,
      isHkex: true,
      boardLot: 100,
      preset: "pyramid_40_35_25",
      direction: "LONG",
    })!;

    const tencentLadder = buildScaledTrancheBrokerLadder(
      tencent508Plan,
      "0700.HK",
      "LONG",
      485,
      "Futu / Moomoo",
    );
    expect(tencentLadder.split("\n")).toEqual([
      "SCALED LIMIT LADDER · BUY 0700.HK (40 / 35 / 25 Pyramid) · Futu / Moomoo",
      "T1 Starter: 100 sh (1 lot) @ HK$508.00 (HKEX tick HK$0.50)",
      "T2 Pullback: 100 sh (1 lot) @ HK$501.00 (HKEX tick HK$0.50)",
      "T3 Deep Dip: 100 sh (1 lot) @ HK$494.20 (HKEX tick HK$0.20)",
      "BLENDED ENTRY: HK$501.07 · SHARED HARD STOP: HK$485.00 · MAX LOSS ≤ HK$4,820",
    ]);

    // 2. 0700.HK dip_25_35_40 where T1 has 0 sh -> strictly omits T1, snaps T2/T3 down to valid HK$0.20 ticks
    const tencentDipPlan = computeScaledEntryPlan({
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 359.2,
      maxRiskDollars: 2_500,
      maxPositionDollars: 250_000,
      isHkex: true,
      boardLot: 100,
      preset: "dip_25_35_40",
      direction: "LONG",
    })!;

    const tencentDipLadder = buildScaledTrancheBrokerLadder(
      tencentDipPlan,
      "0700.HK",
      "LONG",
      334.4,
      "Futu / Moomoo",
    );
    expect(tencentDipLadder).not.toContain("T1 Starter");
    expect(tencentDipLadder).not.toMatch(/\b0 sh\b/);
    expect(tencentDipLadder.split("\n")).toEqual([
      "SCALED LIMIT LADDER · BUY 0700.HK (25 / 35 / 40 Dip-Weighted) · Futu / Moomoo",
      "T2 Pullback: 100 sh (1 lot) @ HK$339.00 (HKEX tick HK$0.20)",
      "T3 Deep Dip: 300 sh (3 lots) @ HK$337.00 (HKEX tick HK$0.20)",
      "BLENDED ENTRY: HK$337.50 · SHARED HARD STOP: HK$334.40 · MAX LOSS ≤ HK$1,240",
    ]);

    // 3. 0700.HK SHORT snaps off-tick bounce limits & stop UP to official Rule 501 ticks
    const hkShortPlan = computeScaledEntryPlan({
      entryPrice: 341,
      stopPrice: 347.6,
      targetPrice: 322.8,
      maxRiskDollars: 2_500,
      maxPositionDollars: 250_000,
      isHkex: true,
      boardLot: 100,
      preset: "pyramid_40_35_25",
      direction: "SHORT",
    })!;

    const hkShortLadder = buildScaledTrancheBrokerLadder(
      hkShortPlan,
      "0700.HK",
      "SHORT",
      347.63,
      "IBKR",
    );
    expect(hkShortLadder).toContain(
      "SCALED LIMIT LADDER · SHORT 0700.HK (40 / 35 / 25 Pyramid) · IBKR",
    );
    expect(hkShortLadder).toContain(
      "T2 Bounce: 100 sh (1 lot) @ HK$343.00 (HKEX tick HK$0.20)",
    );
    expect(hkShortLadder).toContain(
      "T3 Deep Bounce: 200 sh (2 lots) @ HK$345.00 (HKEX tick HK$0.20)",
    );
    expect(hkShortLadder).toContain("SHARED HARD STOP: HK$347.80");
  });

  it("arms all remaining active tranche alerts in level-alerts-store via tranche-arm-all-btn and disarms only tranche alerts without removing unrelated alerts", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // Seed an unrelated stop alert that must remain untouched when disarming tranches
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 190,
      direction: "below",
      currencyPrefix: "$",
    });

    render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));

    const armAllBtn = screen.getByTestId("tranche-arm-all-btn");
    expect(armAllBtn).toHaveClass("print:hidden");
    expect(armAllBtn).toHaveTextContent("Arm All Tranches (3)");
    expect(armAllBtn).toHaveAttribute("data-armed", "false");
    expect(armAllBtn).toHaveAttribute("aria-pressed", "false");

    // Pre-arm T2 via pullback button -> uses exact same alert ID (`NVDA:scaled-entry-t2`), so Arm All only adds T1 & T3 with zero duplicates
    fireEvent.click(screen.getByTestId("scaled-entry-arm-alerts-btn"));
    expect(readStoredAlerts().map((r) => r.id)).toEqual([
      "NVDA:scaled-entry-t2",
      "NVDA:stop",
    ]);

    playSpy.mockClear();
    fireEvent.click(armAllBtn);

    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("arm");
    expect(armAllBtn).toHaveTextContent("All 3 Armed");
    expect(armAllBtn).toHaveAttribute("data-armed", "true");
    expect(armAllBtn).toHaveAttribute("aria-pressed", "true");

    const armedAlerts = readStoredAlerts();
    expect(armedAlerts).toHaveLength(4);
    expect(armedAlerts.map((r) => r.id).sort()).toEqual([
      "NVDA:scaled-entry-t1",
      "NVDA:scaled-entry-t2",
      "NVDA:scaled-entry-t3",
      "NVDA:stop",
    ]);
    expect(
      armedAlerts.find((r) => r.id === "NVDA:scaled-entry-t1"),
    ).toMatchObject({
      ticker: "NVDA",
      kind: "entry",
      price: 200,
      direction: "below",
      currencyPrefix: "$",
    });
    expect(
      armedAlerts.find((r) => r.id === "NVDA:scaled-entry-t3"),
    ).toMatchObject({
      ticker: "NVDA",
      kind: "entry",
      price: 194,
      direction: "below",
      currencyPrefix: "$",
    });

    // Click again -> removes all 3 tranche alerts cleanly, preserves NVDA:stop, plays "tick"
    playSpy.mockClear();
    fireEvent.click(armAllBtn);

    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(armAllBtn).toHaveTextContent("Arm All Tranches (3)");
    expect(armAllBtn).toHaveAttribute("data-armed", "false");
    expect(armAllBtn).toHaveAttribute("aria-pressed", "false");
    expect(readStoredAlerts().map((r) => r.id)).toEqual(["NVDA:stop"]);
  });

  it("renders tranche-arm-all-btn with high-contrast brushed-gold active classes, zero .al-chip-btn clash, single BellRing icon, zero literal checkmarks, and zero .al-glass", () => {
    const { container } = render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );

    fireEvent.click(screen.getByTestId("scaled-entry-preset-split_50_50"));

    const armAllBtn = screen.getByTestId("tranche-arm-all-btn");
    expect(armAllBtn).not.toHaveClass("al-chip-btn");
    expect(armAllBtn.textContent).toBe("Arm All Tranches (2)");
    expect(armAllBtn.textContent).not.toContain("✓");

    fireEvent.click(armAllBtn);

    expect(armAllBtn).not.toHaveClass("al-chip-btn");
    expect(armAllBtn).toHaveClass(
      "print:hidden",
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(armAllBtn.textContent).toBe("All 2 Armed");
    expect(armAllBtn.textContent).not.toContain("✓");
    expect(armAllBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(container.querySelector(".al-glass")).toBeNull();
  });

  it("hides tranche-arm-all-btn on All-In and <2 armable legs, and arms only active HKEX/SHORT legs with correct direction & currency", () => {
    // 1. Hidden on All-In default, hidden on capital-capped 1-leg 50/50
    const singleLegView = render(
      <ScaledEntryTrancheCard
        ticker="TSLA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={210}
        targetPrice={180}
        maxRiskDollars={1_000}
        maxPositionDollars={201}
        isHkex={false}
        direction="SHORT"
      />,
    );
    expect(screen.queryByTestId("tranche-arm-all-btn")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("scaled-entry-preset-split_50_50"));
    expect(screen.queryByTestId("tranche-arm-all-btn")).not.toBeInTheDocument();
    singleLegView.unmount();

    // 2. Hidden on HKEX below-1-lot (0 armable legs)
    const hkZeroView = render(
      <ScaledEntryTrancheCard
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={520}
        stopPrice={495}
        targetPrice={570}
        maxRiskDollars={1_000}
        maxPositionDollars={100_000}
        isHkex={true}
        boardLot={100}
        direction="LONG"
      />,
    );
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    expect(screen.queryByTestId("tranche-arm-all-btn")).not.toBeInTheDocument();
    expect(screen.getByTestId("tranche-copy-broker-ladder-btn")).toBeDisabled();
    hkZeroView.unmount();

    // 3. HKEX 0700.HK dip_25_35_40 has T1=0 sh, T2=100 sh, T3=300 sh -> arms strictly 2 active legs with HK$ prefix
    clearAllLevelAlerts();
    const hkDipView = render(
      <ScaledEntryTrancheCard
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={341}
        stopPrice={334.4}
        targetPrice={359.2}
        maxRiskDollars={2_500}
        maxPositionDollars={250_000}
        isHkex={true}
        boardLot={100}
        direction="LONG"
      />,
    );
    fireEvent.click(screen.getByTestId("scaled-entry-preset-dip_25_35_40"));
    const hkArmAllBtn = screen.getByTestId("tranche-arm-all-btn");
    expect(hkArmAllBtn).toHaveTextContent("Arm All Tranches (2)");

    fireEvent.click(hkArmAllBtn);
    expect(hkArmAllBtn).toHaveTextContent("All 2 Armed");
    expect(readStoredAlerts()).toHaveLength(2);
    expect(readStoredAlerts().map((r) => r.id)).toEqual([
      "0700.HK:scaled-entry-t2",
      "0700.HK:scaled-entry-t3",
    ]);
    expect(readStoredAlerts()[0]).toMatchObject({
      ticker: "0700.HK",
      kind: "entry",
      direction: "below",
      currencyPrefix: "HK$",
    });
    hkDipView.unmount();

    // 4. US SHORT arms bounce legs with direction "above"
    clearAllLevelAlerts();
    const shortView = render(
      <ScaledEntryTrancheCard
        ticker="TSLA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={210}
        targetPrice={180}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="SHORT"
      />,
    );
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-arm-all-btn"));
    const shortStored = readStoredAlerts();
    expect(shortStored).toHaveLength(3);
    expect(shortStored.every((r) => r.direction === "above")).toBe(true);
    expect(shortStored.map((r) => r.price)).toEqual([200, 203, 206]);
    shortView.unmount();
  });

  it("copies broker ladder ticket via tranche-copy-broker-ladder-btn with tick sound, single-icon Ladder Copied 2s revert, unmount clearTimeout cleanup, and zero .al-glass", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    try {
      const view = render(
        <ScaledEntryTrancheCard
          ticker="0700.HK"
          currencyPrefix="HK$"
          entryPrice={508}
          stopPrice={485}
          targetPrice={550}
          maxRiskDollars={6_000}
          maxPositionDollars={500_000}
          isHkex={true}
          boardLot={100}
          direction="LONG"
          preferredBroker="Futu / Moomoo"
        />,
      );

      fireEvent.click(
        screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"),
      );
      playSpy.mockClear();

      const ladderBtn = screen.getByTestId("tranche-copy-broker-ladder-btn");
      expect(ladderBtn).toHaveClass("print:hidden");
      expect(ladderBtn.textContent).toBe("Copy Broker Ladder");
      expect(view.container.querySelector(".al-glass")).toBeNull();

      await act(async () => {
        fireEvent.click(ladderBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const copied = writeText.mock.calls[0][0] as string;
      expect(copied).toContain(
        "SCALED LIMIT LADDER · BUY 0700.HK (40 / 35 / 25 Pyramid) · Futu / Moomoo",
      );
      expect(copied).toContain(
        "T1 Starter: 100 sh (1 lot) @ HK$508.00 (HKEX tick HK$0.50)",
      );
      expect(copied).toContain(
        "T2 Pullback: 100 sh (1 lot) @ HK$501.00 (HKEX tick HK$0.50)",
      );
      expect(copied).toContain(
        "BLENDED ENTRY: HK$501.07 · SHARED HARD STOP: HK$485.00 · MAX LOSS ≤ HK$4,820",
      );
      expect(playSpy).toHaveBeenCalledWith("tick");

      // Single Check icon + exact "Ladder Copied" label (ZERO literal "✓ ")
      expect(ladderBtn.textContent).toBe("Ladder Copied");
      expect(ladderBtn.textContent).not.toContain("✓");
      expect(ladderBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(ladderBtn).toHaveStyle({
        backgroundColor: "var(--al-green-bg)",
        color: "var(--al-green-fg)",
      });

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(ladderBtn.textContent).toBe("Ladder Copied");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(ladderBtn.textContent).toBe("Copy Broker Ladder");

      // Trigger again and unmount before 2s elapses -> clearTimeout cleans up timer safely
      await act(async () => {
        fireEvent.click(ladderBtn);
      });
      expect(ladderBtn.textContent).toBe("Ladder Copied");

      clearTimeoutSpy.mockClear();
      view.unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      expect(() => {
        act(() => {
          vi.advanceTimersByTime(2500);
        });
      }).not.toThrow();
    } finally {
      vi.useRealTimers();
    }
  });

  it("stays live-synced on tranche-arm-all-btn across preset switches and external level-alerts-store clears", () => {
    render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    const armAllBtn = screen.getByTestId("tranche-arm-all-btn");

    fireEvent.click(armAllBtn);
    expect(armAllBtn).toHaveTextContent("All 3 Armed");

    // Switching to 50/50 changes T2 from $197.00 -> $196.50, so button flips back to unarmed
    fireEvent.click(screen.getByTestId("scaled-entry-preset-split_50_50"));
    expect(armAllBtn).toHaveTextContent("Arm All Tranches (2)");
    expect(armAllBtn).toHaveAttribute("data-armed", "false");

    // Clicking updates T2 to $196.50 and flips to All 2 Armed
    fireEvent.click(armAllBtn);
    expect(armAllBtn).toHaveTextContent("All 2 Armed");
    expect(
      readStoredAlerts().find((r) => r.id === "NVDA:scaled-entry-t2")?.price,
    ).toBe(196.5);

    // Clearing level-alerts-store externally reflects live immediately
    act(() => {
      clearAllLevelAlerts();
    });
    expect(armAllBtn).toHaveTextContent("Arm All Tranches (2)");
    expect(armAllBtn).toHaveAttribute("data-armed", "false");
  });
});

describe("Cycle 119 Track 119A: Partial-Fill Tranche Simulator & Save Ladder to Note", () => {
  it("computes exact partial-fill outcomes for US LONG ladders, clamps out-of-range counts, and matches full plan at All Filled", () => {
    const pyramid = computeScaledEntryPlan({
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 220,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      preset: "pyramid_40_35_25",
      direction: "LONG",
    })!;

    // T1 Only: 10 sh @ $200, cap $2,000, risk $100, reward $200, R:R 2.00
    const t1 = computePartialFillOutcome(pyramid, 1)!;
    expect(t1).toEqual({
      filledCount: 1,
      totalActiveCount: 3,
      isPartial: true,
      filledShares: 10,
      filledLots: null,
      filledCapital: 2_000,
      filledMaxLoss: 100,
      filledAvgEntry: 200,
      filledTargetReward: 200,
      filledRewardRisk: 2,
      capitalDeployedPct: 27.5,
    });

    // T1+T2: 22 sh, cap $4,364, risk $184, avg $198.36, reward $476, R:R 2.59
    const t12 = computePartialFillOutcome(pyramid, 2)!;
    expect(t12).toEqual({
      filledCount: 2,
      totalActiveCount: 3,
      isPartial: true,
      filledShares: 22,
      filledLots: null,
      filledCapital: 4_364,
      filledMaxLoss: 184,
      filledAvgEntry: 198.36,
      filledTargetReward: 476,
      filledRewardRisk: 2.59,
      capitalDeployedPct: 59.99,
    });

    // All Filled: matches full blended plan exactly
    const all = computePartialFillOutcome(pyramid, 3)!;
    expect(all).toEqual({
      filledCount: 3,
      totalActiveCount: 3,
      isPartial: false,
      filledShares: pyramid.totalShares,
      filledLots: null,
      filledCapital: pyramid.totalCapital,
      filledMaxLoss: pyramid.totalMaxLoss,
      filledAvgEntry: pyramid.blendedEntryPrice,
      filledTargetReward: pyramid.totalTargetReward,
      filledRewardRisk: pyramid.blendedRewardRisk,
      capitalDeployedPct: 100,
    });

    // Clamping checks (<=0 -> 1, >active -> totalActiveCount, NaN -> 1)
    expect(computePartialFillOutcome(pyramid, 0)).toEqual(t1);
    expect(computePartialFillOutcome(pyramid, -5)).toEqual(t1);
    expect(computePartialFillOutcome(pyramid, Number.NaN)).toEqual(t1);
    expect(computePartialFillOutcome(pyramid, 99)).toEqual(all);
  });

  it("computes exact partial-fill outcomes for US SHORT and HKEX board-lot ladders, handles skipped legs, and returns null when no active tranches exist", () => {
    // 1. US SHORT (TSLA 200/210/180)
    const shortPyramid = computeScaledEntryPlan({
      entryPrice: 200,
      stopPrice: 210,
      targetPrice: 180,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      preset: "pyramid_40_35_25",
      direction: "SHORT",
    })!;

    const shortT1 = computePartialFillOutcome(shortPyramid, 1)!;
    expect(shortT1).toEqual({
      filledCount: 1,
      totalActiveCount: 3,
      isPartial: true,
      filledShares: 10,
      filledLots: null,
      filledCapital: 2_000,
      filledMaxLoss: 100,
      filledAvgEntry: 200,
      filledTargetReward: 200,
      filledRewardRisk: 2,
      capitalDeployedPct: 26.57,
    });

    const shortT12 = computePartialFillOutcome(shortPyramid, 2)!;
    expect(shortT12).toEqual({
      filledCount: 2,
      totalActiveCount: 3,
      isPartial: true,
      filledShares: 22,
      filledLots: null,
      filledCapital: 4_436,
      filledMaxLoss: 184,
      filledAvgEntry: 201.64,
      filledTargetReward: 476,
      filledRewardRisk: 2.59,
      capitalDeployedPct: 58.94,
    });

    // 2. HKEX 0700.HK (100 sh/lot, 3 active tranches)
    const hkPyramid = computeScaledEntryPlan({
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 359.2,
      maxRiskDollars: 2_500,
      maxPositionDollars: 250_000,
      isHkex: true,
      boardLot: 100,
      preset: "pyramid_40_35_25",
      direction: "LONG",
    })!;

    const hkT1 = computePartialFillOutcome(hkPyramid, 1)!;
    expect(hkT1).toEqual({
      filledCount: 1,
      totalActiveCount: 3,
      isPartial: true,
      filledShares: 100,
      filledLots: 1,
      filledCapital: 34_100,
      filledMaxLoss: 660,
      filledAvgEntry: 341,
      filledTargetReward: 1_820,
      filledRewardRisk: 2.76,
      capitalDeployedPct: 25.18,
    });

    const hkT12 = computePartialFillOutcome(hkPyramid, 2)!;
    expect(hkT12).toEqual({
      filledCount: 2,
      totalActiveCount: 3,
      isPartial: true,
      filledShares: 200,
      filledLots: 2,
      filledCapital: 68_002,
      filledMaxLoss: 1_122,
      filledAvgEntry: 340.01,
      filledTargetReward: 3_838,
      filledRewardRisk: 3.42,
      capitalDeployedPct: 50.22,
    });

    // 3. HKEX dip_25_35_40 where T1=0 sh is skipped -> only T2 (100 sh) & T3 (300 sh) are active
    const hkDip = computeScaledEntryPlan({
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 359.2,
      maxRiskDollars: 2_500,
      maxPositionDollars: 250_000,
      isHkex: true,
      boardLot: 100,
      preset: "dip_25_35_40",
      direction: "LONG",
    })!;
    const hkDipFirstActive = computePartialFillOutcome(hkDip, 1)!;
    expect(hkDipFirstActive).toMatchObject({
      filledCount: 1,
      totalActiveCount: 2,
      isPartial: true,
      filledShares: 100,
      filledLots: 1,
      filledAvgEntry: 339.02,
      filledMaxLoss: 462,
    });

    // 4. HKEX below-1-lot (0 active tranches) returns null
    const hkZeroLots = computeScaledEntryPlan({
      entryPrice: 520,
      stopPrice: 495,
      targetPrice: 570,
      maxRiskDollars: 1_000,
      maxPositionDollars: 100_000,
      isHkex: true,
      boardLot: 100,
      preset: "pyramid_40_35_25",
      direction: "LONG",
    })!;
    expect(computePartialFillOutcome(hkZeroLots, 1)).toBeNull();
  });

  it("hides Partial-Fill bar on All-In and <2 active legs, and renders it directly above scaled-entry-tranche-list on 50/50 and 40/35/25", () => {
    const view = render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );

    // Hidden on All-In default
    expect(
      screen.queryByTestId("tranche-partial-fill-bar"),
    ).not.toBeInTheDocument();

    // Shown on 50 / 50 with T1 Only & All Filled (no T1+T2)
    fireEvent.click(screen.getByTestId("scaled-entry-preset-split_50_50"));
    const bar50 = screen.getByTestId("tranche-partial-fill-bar");
    const list50 = screen.getByTestId("scaled-entry-tranche-list");
    expect(
      Boolean(
        bar50.compareDocumentPosition(list50) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      within(bar50).getByRole("group", {
        name: "Simulate partial tranche fill",
      }),
    ).toBeInTheDocument();
    expect(within(bar50).getByTestId("tranche-fill-sim-1")).toHaveTextContent(
      "T1 Only",
    );
    expect(
      within(bar50).queryByTestId("tranche-fill-sim-2"),
    ).not.toBeInTheDocument();
    expect(within(bar50).getByTestId("tranche-fill-sim-all")).toHaveTextContent(
      "All Filled",
    );

    // Shown on 40 / 35 / 25 with T1 Only, T1+T2, and All Filled
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    const barPy = screen.getByTestId("tranche-partial-fill-bar");
    expect(within(barPy).getByTestId("tranche-fill-sim-1")).toHaveTextContent(
      "T1 Only",
    );
    expect(within(barPy).getByTestId("tranche-fill-sim-2")).toHaveTextContent(
      "T1+T2",
    );
    expect(within(barPy).getByTestId("tranche-fill-sim-all")).toHaveTextContent(
      "All Filled",
    );

    // Clicking back to All-In hides the bar cleanly
    fireEvent.click(screen.getByTestId("scaled-entry-preset-single"));
    expect(
      screen.queryByTestId("tranche-partial-fill-bar"),
    ).not.toBeInTheDocument();
    view.unmount();

    // Hidden when capital cap leaves only 1 active leg on 50/50
    render(
      <ScaledEntryTrancheCard
        ticker="TSLA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={210}
        targetPrice={180}
        maxRiskDollars={1_000}
        maxPositionDollars={201}
        isHkex={false}
        direction="SHORT"
      />,
    );
    fireEvent.click(screen.getByTestId("scaled-entry-preset-split_50_50"));
    expect(
      screen.queryByTestId("tranche-partial-fill-bar"),
    ).not.toBeInTheDocument();
  });

  it("toggles T1 Only and T1+T2 with exact readout values, data-fill-state rows, brushed-gold Light/Dark contrast classes, tick sound, and preset reset", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    playSpy.mockClear();

    const chip1 = screen.getByTestId("tranche-fill-sim-1");
    const chip2 = screen.getByTestId("tranche-fill-sim-2");
    const chipAll = screen.getByTestId("tranche-fill-sim-all");
    const row1 = screen.getByTestId("scaled-entry-tranche-1");
    const row2 = screen.getByTestId("scaled-entry-tranche-2");
    const row3 = screen.getByTestId("scaled-entry-tranche-3");

    // Default: All Filled active with exact brushed-gold Light/Dark tokens, no readout strip
    expect(chipAll).toHaveAttribute("aria-pressed", "true");
    expect(chipAll).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(
      screen.queryByTestId("tranche-partial-fill-readout"),
    ).not.toBeInTheDocument();
    expect(row1).toHaveAttribute("data-fill-state", "filled");
    expect(row2).toHaveAttribute("data-fill-state", "filled");
    expect(row3).toHaveAttribute("data-fill-state", "filled");

    // Click T1 Only
    fireEvent.click(chip1);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(chip1).toHaveAttribute("aria-pressed", "true");
    expect(chip1).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(chipAll).toHaveAttribute("aria-pressed", "false");

    const readout1 = screen.getByTestId("tranche-partial-fill-readout");
    expect(readout1).toHaveTextContent("10 sh");
    expect(readout1).toHaveTextContent("$200.00");
    expect(readout1).toHaveTextContent("$2,000");
    expect(readout1).toHaveTextContent("27.5% of ladder");
    expect(readout1).toHaveTextContent("-$100");
    expect(readout1).toHaveTextContent("2.00R");

    expect(row1).toHaveAttribute("data-fill-state", "filled");
    expect(row1).not.toHaveClass("opacity-55");
    expect(row2).toHaveAttribute("data-fill-state", "unfilled");
    expect(row2).toHaveClass("opacity-55");
    expect(row3).toHaveAttribute("data-fill-state", "unfilled");
    expect(row3).toHaveClass("opacity-55");

    // Click T1+T2
    playSpy.mockClear();
    fireEvent.click(chip2);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(chip2).toHaveAttribute("aria-pressed", "true");
    expect(chip2).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );

    const readout2 = screen.getByTestId("tranche-partial-fill-readout");
    expect(readout2).toHaveTextContent("22 sh");
    expect(readout2).toHaveTextContent("$198.36");
    expect(readout2).toHaveTextContent("$4,364");
    expect(readout2).toHaveTextContent("60% of ladder");
    expect(readout2).toHaveTextContent("-$184");
    expect(readout2).toHaveTextContent("2.59R");

    expect(row1).toHaveAttribute("data-fill-state", "filled");
    expect(row2).toHaveAttribute("data-fill-state", "filled");
    expect(row2).not.toHaveClass("opacity-55");
    expect(row3).toHaveAttribute("data-fill-state", "unfilled");
    expect(row3).toHaveClass("opacity-55");

    // Switching presets gracefully resets back to All Filled
    fireEvent.click(screen.getByTestId("scaled-entry-preset-split_50_50"));
    expect(screen.getByTestId("tranche-fill-sim-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.queryByTestId("tranche-partial-fill-readout"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("scaled-entry-tranche-1")).toHaveAttribute(
      "data-fill-state",
      "filled",
    );
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveAttribute(
      "data-fill-state",
      "filled",
    );

    // Returning to 40/35/25 starts cleanly on All Filled
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    expect(screen.getByTestId("tranche-fill-sim-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.queryByTestId("tranche-partial-fill-readout"),
    ).not.toBeInTheDocument();
  });

  it("displays HKEX board-lot partial-fill readouts and skipped-leg states accurately on 0700.HK", () => {
    render(
      <ScaledEntryTrancheCard
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={341}
        stopPrice={334.4}
        targetPrice={359.2}
        maxRiskDollars={2_500}
        maxPositionDollars={250_000}
        isHkex={true}
        boardLot={100}
        direction="LONG"
      />,
    );

    // 40/35/25: T1=100 sh (1 lot), T2=100 sh (1 lot), T3=200 sh (2 lots)
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-fill-sim-1"));

    const readout = screen.getByTestId("tranche-partial-fill-readout");
    expect(readout).toHaveTextContent("100 sh (1 lot)");
    expect(readout).toHaveTextContent("HK$341.00");
    expect(readout).toHaveTextContent("HK$34,100");
    expect(readout).toHaveTextContent("25.2% of ladder");
    expect(readout).toHaveTextContent("-HK$660");
    expect(readout).toHaveTextContent("2.76R");

    // 25/35/40: T1 skipped (0 sh), T2=100 sh & T3=300 sh active
    fireEvent.click(screen.getByTestId("scaled-entry-preset-dip_25_35_40"));
    const firstActiveChip = screen.getByTestId("tranche-fill-sim-1");
    expect(firstActiveChip).toHaveTextContent("T2 Only");
    fireEvent.click(firstActiveChip);

    expect(screen.getByTestId("scaled-entry-tranche-1")).toHaveAttribute(
      "data-fill-state",
      "skipped",
    );
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveAttribute(
      "data-fill-state",
      "filled",
    );
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveAttribute(
      "data-fill-state",
      "unfilled",
    );
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveClass(
      "opacity-55",
    );
  });

  it("saves concise <=200-char ladder summary to ticker-notes-store via tranche-save-note-btn, plays complete, shows single-icon emerald Saved to Note for 2s, and cleans up timer on unmount", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    try {
      const view = render(
        <ScaledEntryTrancheCard
          ticker="nvda"
          currencyPrefix="$"
          entryPrice={200}
          stopPrice={190}
          targetPrice={220}
          maxRiskDollars={250}
          maxPositionDollars={25_000}
          isHkex={false}
          direction="LONG"
        />,
      );

      fireEvent.click(
        screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"),
      );
      playSpy.mockClear();

      const saveBtn = screen.getByTestId("tranche-save-note-btn");
      const ladderBtn = screen.getByTestId("tranche-copy-broker-ladder-btn");
      expect(saveBtn.parentElement).toBe(ladderBtn.parentElement);
      expect(saveBtn).toHaveClass("al-print-hide", "print:hidden");
      expect(saveBtn.textContent).toBe("Save Ladder to Note");
      expect(saveBtn).toHaveAttribute("data-saved", "false");

      fireEvent.click(saveBtn);

      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(playSpy).toHaveBeenCalledWith("complete");

      // Stored in ticker-notes-store with <= 200 chars and key ladder facts
      const stored = getTickerNote("NVDA");
      expect(stored).not.toBeNull();
      expect(stored!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
      expect(stored!.note).toContain("40/35/25");
      expect(stored!.note).toContain("37 sh");
      expect(stored!.note).toContain("$196.59");
      expect(stored!.note).toContain("3.55R");
      expect(stored!.note).toContain("$190.00");
      expect(stored!.note).toContain("$220.00");
      expect(stored!.note).toContain("$250");

      // Solid emerald feedback with single Check SVG + exact "Saved to Note" (ZERO literal "✓")
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn.textContent).toBe("Saved to Note");
      expect(saveBtn.textContent).not.toContain("✓");
      expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(saveBtn).toHaveStyle({
        backgroundColor: "var(--al-green-bg)",
        color: "var(--al-green-fg)",
      });

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(saveBtn.textContent).toBe("Saved to Note");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(saveBtn.textContent).toBe("Save Ladder to Note");
      expect(saveBtn).toHaveAttribute("data-saved", "false");

      // Unmount while confirmation timer is active -> clears timeout safely
      fireEvent.click(saveBtn);
      expect(saveBtn.textContent).toBe("Saved to Note");

      clearTimeoutSpy.mockClear();
      view.unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      expect(() => {
        act(() => {
          vi.advanceTimersByTime(2500);
        });
      }).not.toThrow();
    } finally {
      vi.useRealTimers();
    }
  });

  it("includes HKEX lots and active partial-fill details in saved note and disables Save Ladder to Note when totalShares <= 0", () => {
    const hkView = render(
      <ScaledEntryTrancheCard
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={341}
        stopPrice={334.4}
        targetPrice={359.2}
        maxRiskDollars={2_500}
        maxPositionDollars={250_000}
        isHkex={true}
        boardLot={100}
        direction="LONG"
      />,
    );

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-fill-sim-1"));
    fireEvent.click(screen.getByTestId("tranche-save-note-btn"));

    const savedPartial = getTickerNote("0700.HK");
    expect(savedPartial).not.toBeNull();
    expect(savedPartial!.note.length).toBeLessThanOrEqual(
      TICKER_NOTE_MAX_LENGTH,
    );
    expect(savedPartial!.note).toContain("Partial T1");
    expect(savedPartial!.note).toContain("100 sh (1 lot)");
    expect(savedPartial!.note).toContain("HK$341.00");
    expect(savedPartial!.note).toContain("2.76R");
    expect(savedPartial!.note).toContain("400 sh (4 lots)");
    expect(savedPartial!.note).toContain("HK$338.53");
    expect(savedPartial!.note).toContain("HK$2,500");
    hkView.unmount();

    // Below-1-lot HKEX guard: Save Ladder to Note is disabled and does not save
    clearTickerNotes();
    render(
      <ScaledEntryTrancheCard
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={520}
        stopPrice={495}
        targetPrice={570}
        maxRiskDollars={1_000}
        maxPositionDollars={100_000}
        isHkex={true}
        boardLot={100}
        direction="LONG"
      />,
    );
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    const disabledSaveBtn = screen.getByTestId("tranche-save-note-btn");
    expect(disabledSaveBtn).toBeDisabled();
    fireEvent.click(disabledSaveBtn);
    expect(getTickerNote("0700.HK")).toBeNull();
  });

  it("enforces solid-surface craft invariants: zero .al-glass, zero backdrop-blur, and al-print-hide print:hidden on new controls", () => {
    const { container } = render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-fill-sim-1"));
    fireEvent.click(screen.getByTestId("tranche-save-note-btn"));

    const partialBar = screen.getByTestId("tranche-partial-fill-bar");
    const saveBtn = screen.getByTestId("tranche-save-note-btn");
    expect(partialBar).toHaveClass("al-print-hide", "print:hidden");
    expect(saveBtn).toHaveClass("al-print-hide", "print:hidden");

    // Zero .al-glass and zero backdrop-blur in rendered DOM
    expect(container.querySelector(".al-glass")).toBeNull();
    const allElements = Array.from(container.querySelectorAll("*"));
    for (const el of allElements) {
      expect(el.getAttribute("class") ?? "").not.toMatch(
        /al-glass|backdrop-blur/,
      );
    }

    // Source-level craft check: zero al-glass / backdrop-blur anywhere in ScaledEntryTrancheCard.tsx
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/ScaledEntryTrancheCard.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/backdrop-blur/);
  });
});

describe("Cycle 127 Track 127A: 1-Click Hide $ Privacy Mask", () => {
  it("masks US LONG & SHORT dollar totals in buildScaledEntryBrokerSheet with [Hidden] when hideMoney is true while preserving prices, shares, R:R, and backward compatibility", () => {
    const usLongPlan = computeScaledEntryPlan({
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 220,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      preset: "pyramid_40_35_25",
      direction: "LONG",
    })!;

    const defaultSheet = buildScaledEntryBrokerSheet({
      ticker: "NVDA",
      currencyPrefix: "$",
      brokerLabel: "IBKR",
      plan: usLongPlan,
      stopPrice: 190,
      targetPrice: 220,
    });
    const explicitFalseSheet = buildScaledEntryBrokerSheet({
      ticker: "NVDA",
      currencyPrefix: "$",
      brokerLabel: "IBKR",
      plan: usLongPlan,
      stopPrice: 190,
      targetPrice: 220,
      hideMoney: false,
    });
    expect(explicitFalseSheet).toBe(defaultSheet);

    const hiddenSheet = buildScaledEntryBrokerSheet({
      ticker: "NVDA",
      currencyPrefix: "$",
      brokerLabel: "IBKR",
      plan: usLongPlan,
      stopPrice: 190,
      targetPrice: 220,
      hideMoney: true,
    });

    // Masks all personal dollar totals with [Hidden]
    expect(hiddenSheet).toContain(
      "Max Risk Cap: [Hidden] | Planned Max Loss: [Hidden] (≤ Cap)",
    );
    expect(hiddenSheet).toContain("Capital: [Hidden] | Risk: [Hidden]");
    expect(hiddenSheet).toContain("Worst-Case Loss: [Hidden]");
    expect(hiddenSheet).toContain("Total Capital: [Hidden] | Broker: IBKR");
    expect(hiddenSheet).not.toContain("-[Hidden]");

    // Zero raw dollar totals leak
    for (const leaked of [
      "$250",
      "$244",
      "$7,274",
      "$2,000",
      "$2,364",
      "$2,910",
      "-$100",
      "-$84",
      "-$60",
    ]) {
      expect(hiddenSheet).not.toContain(leaked);
    }

    // Preserves ticker, direction, broker, limit prices, shares, stop/target, blended entry, and R:R
    expect(hiddenSheet).toContain(
      "MARKETPULSE SCALED ENTRY ORDER SHEET — NVDA (LONG · IBKR)",
    );
    expect(hiddenSheet).toContain("LIMIT BUY 10 sh @ $200.00 (GTC)");
    expect(hiddenSheet).toContain("LIMIT BUY 12 sh @ $197.00 (GTC)");
    expect(hiddenSheet).toContain("LIMIT BUY 15 sh @ $194.00 (GTC)");
    expect(hiddenSheet).toContain("SELL STOP 37 sh @ $190.00");
    expect(hiddenSheet).toContain("LIMIT SELL 37 sh @ $220.00");
    expect(hiddenSheet).toContain(
      "Blended Entry: $196.59 | R:R 3.55:1 (+1.55R vs All-In)",
    );

    // US SHORT masking check
    const shortPlan = computeScaledEntryPlan({
      entryPrice: 200,
      stopPrice: 210,
      targetPrice: 180,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      preset: "split_50_50",
      direction: "SHORT",
    })!;
    const hiddenShortSheet = buildScaledEntryBrokerSheet({
      ticker: "TSLA",
      currencyPrefix: "$",
      brokerLabel: "SoFi / Saxo",
      plan: shortPlan,
      stopPrice: 210,
      targetPrice: 180,
      hideMoney: true,
    });
    expect(hiddenShortSheet).toContain("TSLA (SHORT · SoFi / Saxo)");
    expect(hiddenShortSheet).toContain("LIMIT SELL 12 sh @ $200.00 (GTC)");
    expect(hiddenShortSheet).toContain("LIMIT SELL 19 sh @ $203.50 (GTC)");
    expect(hiddenShortSheet).toContain("BUY STOP 31 sh @ $210.00");
    expect(hiddenShortSheet).toContain("Total Capital: [Hidden]");
    expect(hiddenShortSheet).not.toContain("$243.50");
    expect(hiddenShortSheet).not.toContain("$250");
  });

  it("masks HKEX .HK dollar totals in buildScaledEntryBrokerSheet with [Hidden] while preserving board lots, Rule 501 tick precision, skipped legs, and prices", () => {
    const hkPlan = computeScaledEntryPlan({
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 359.2,
      maxRiskDollars: 2_500,
      maxPositionDollars: 250_000,
      isHkex: true,
      boardLot: 100,
      preset: "dip_25_35_40",
      direction: "LONG",
    })!;

    const hiddenHkSheet = buildScaledEntryBrokerSheet({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      brokerLabel: "Futu / Moomoo",
      plan: hkPlan,
      stopPrice: 334.4,
      targetPrice: 359.2,
      hideMoney: true,
    });

    expect(hiddenHkSheet).toContain("0700.HK (LONG · Futu / Moomoo)");
    expect(hiddenHkSheet).toContain(
      "HKEX Board Lot: 100 sh/lot | HKEX Tick: HK$0.20 | Combined: 400 sh (4 lots)",
    );
    expect(hiddenHkSheet).toContain("SKIPPED @ HK$341.00");
    expect(hiddenHkSheet).toContain(
      "LIMIT BUY 100 sh (1 lot) @ HK$339.02 (GTC) [HKEX Tick: HK$339.00] | Capital: [Hidden] | Risk: [Hidden]",
    );
    expect(hiddenHkSheet).toContain(
      "LIMIT BUY 300 sh (3 lots) @ HK$337.04 (GTC) [HKEX Tick: HK$337.00] | Capital: [Hidden] | Risk: [Hidden]",
    );
    expect(hiddenHkSheet).toContain(
      "Max Risk Cap: [Hidden] | Planned Max Loss: [Hidden] (≤ Cap)",
    );
    expect(hiddenHkSheet).toContain("Worst-Case Loss: [Hidden]");
    expect(hiddenHkSheet).toContain("Total Capital: [Hidden]");
    expect(hiddenHkSheet).toContain("HKEX Tick Precision (Rule 501): HK$0.20");

    for (const leaked of [
      "HK$2,500",
      "HK$1,354",
      "HK$33,902",
      "HK$101,112",
      "HK$135,014",
      "HK$462",
      "HK$892",
    ]) {
      expect(hiddenHkSheet).not.toContain(leaked);
    }
  });

  it("masks MAX LOSS in buildScaledTrancheBrokerLadder with [Hidden] for boolean and options forms across US & HKEX while staying backward-compatible when omitted", () => {
    const usPlan = computeScaledEntryPlan({
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 220,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      preset: "pyramid_40_35_25",
      direction: "LONG",
    })!;

    const defaultLadder = buildScaledTrancheBrokerLadder(
      usPlan,
      "NVDA",
      "LONG",
      190,
      "IBKR",
    );
    expect(
      buildScaledTrancheBrokerLadder(usPlan, "NVDA", "LONG", 190, "IBKR", false),
    ).toBe(defaultLadder);
    expect(
      buildScaledTrancheBrokerLadder(usPlan, "NVDA", "LONG", 190, "IBKR", {
        hideMoney: false,
      }),
    ).toBe(defaultLadder);

    const hiddenBoolLadder = buildScaledTrancheBrokerLadder(
      usPlan,
      "NVDA",
      "LONG",
      190,
      "IBKR",
      true,
    );
    const hiddenObjLadder = buildScaledTrancheBrokerLadder(
      usPlan,
      "NVDA",
      "LONG",
      190,
      "IBKR",
      { hideMoney: true },
    );
    expect(hiddenObjLadder).toBe(hiddenBoolLadder);
    expect(hiddenBoolLadder.split("\n")).toEqual([
      "SCALED LIMIT LADDER · BUY NVDA (40 / 35 / 25 Pyramid) · IBKR",
      "T1 Starter: 10 sh @ $200.00",
      "T2 Pullback: 12 sh @ $197.00",
      "T3 Deep Dip: 15 sh @ $194.00",
      "BLENDED ENTRY: $196.59 · SHARED HARD STOP: $190.00 · MAX LOSS ≤ [Hidden]",
    ]);
    expect(hiddenBoolLadder).not.toContain("$244");
    expect(hiddenBoolLadder).not.toContain("$250");

    // HKEX 0700.HK crossing HK$500 spread band preserves board lots & Rule 501 ticks
    const hkPlan = computeScaledEntryPlan({
      entryPrice: 508,
      stopPrice: 485,
      targetPrice: 550,
      maxRiskDollars: 6_000,
      maxPositionDollars: 500_000,
      isHkex: true,
      boardLot: 100,
      preset: "pyramid_40_35_25",
      direction: "LONG",
    })!;
    const hiddenHkLadder = buildScaledTrancheBrokerLadder(
      hkPlan,
      "0700.HK",
      "LONG",
      485,
      "Futu / Moomoo",
      true,
    );
    expect(hiddenHkLadder.split("\n")).toEqual([
      "SCALED LIMIT LADDER · BUY 0700.HK (40 / 35 / 25 Pyramid) · Futu / Moomoo",
      "T1 Starter: 100 sh (1 lot) @ HK$508.00 (HKEX tick HK$0.50)",
      "T2 Pullback: 100 sh (1 lot) @ HK$501.00 (HKEX tick HK$0.50)",
      "T3 Deep Dip: 100 sh (1 lot) @ HK$494.20 (HKEX tick HK$0.20)",
      "BLENDED ENTRY: HK$501.07 · SHARED HARD STOP: HK$485.00 · MAX LOSS ≤ [Hidden]",
    ]);
    expect(hiddenHkLadder).not.toContain("HK$4,820");
    expect(hiddenHkLadder).not.toContain("HK$6,000");
  });

  it("renders tranche-privacy-toggle-btn in header toolbar with default Hide $, toggles to brushed-gold Show $ with tick sound, single icon, print:hidden, and zero .al-glass", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );

    const toggleBtn = screen.getByTestId("tranche-privacy-toggle-btn");
    expect(toggleBtn).toBeInTheDocument();
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(toggleBtn).toHaveAttribute("data-hidden", "false");
    expect(toggleBtn).toHaveClass("al-print-hide", "print:hidden", "max-w-full");
    expect(toggleBtn).not.toHaveClass("al-chip-btn");
    expect(toggleBtn.textContent).toBe("Hide $");
    expect(toggleBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(toggleBtn.className).not.toContain("bg-[#fef9eb]");

    // Toggle ON -> brushed-gold active pill, Show $, plays tick
    fireEvent.click(toggleBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(toggleBtn).toHaveAttribute("aria-pressed", "true");
    expect(toggleBtn).toHaveAttribute("data-hidden", "true");
    expect(toggleBtn.textContent).toBe("Show $");
    expect(toggleBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(toggleBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );

    // Toggle OFF -> reverts cleanly and plays tick
    playSpy.mockClear();
    fireEvent.click(toggleBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(toggleBtn).toHaveAttribute("aria-pressed", "false");
    expect(toggleBtn).toHaveAttribute("data-hidden", "false");
    expect(toggleBtn.textContent).toBe("Hide $");

    // Zero .al-glass or backdrop-blur anywhere
    expect(container.querySelector(".al-glass")).toBeNull();
    for (const el of Array.from(container.querySelectorAll("*"))) {
      expect(el.getAttribute("class") ?? "").not.toMatch(
        /al-glass|backdrop-blur/,
      );
    }
  });

  it("masks US summary capital (preserving · Capped), max loss, risk cap, header subtitle, and per-tranche capital/risk to •••• while keeping Blended Entry, R:R Boost, shares, limit prices, and % weights visible", () => {
    const view = render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );

    const card = screen.getByTestId("scaled-entry-tranche-card");
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-privacy-toggle-btn"));

    // Masked summary tiles & header subtitle
    expect(card).toHaveTextContent("Risk-capped ≤ ••••");
    expect(screen.getByTestId("scaled-entry-total-capital")).toHaveTextContent(
      "Capital ••••",
    );
    expect(screen.getByTestId("scaled-entry-max-loss")).toHaveTextContent(
      "-••••",
    );
    expect(card).toHaveTextContent("≤ •••• cap");

    // Masked per-tranche capital & max risk/budget columns
    for (const idx of [1, 2, 3]) {
      const row = screen.getByTestId(`scaled-entry-tranche-${idx}`);
      expect(row).toHaveTextContent("••••");
      expect(row).toHaveTextContent("-••••/••••");
    }

    // Zero personal dollar amounts leak anywhere in the card
    for (const leaked of [
      "$7,274",
      "$244",
      "$250",
      "$2,000",
      "$2,364",
      "$2,910",
      "-$100",
      "-$84",
      "-$60",
      "/$100",
      "/$87.50",
      "/$62.50",
    ]) {
      expect(card.textContent).not.toContain(leaked);
    }

    // Market prices, R:R Boost, shares, and split % weights remain visible
    expect(screen.getByTestId("scaled-entry-blended-price")).toHaveTextContent(
      "$196.59",
    );
    expect(screen.getByTestId("scaled-entry-rr-boost")).toHaveTextContent(
      "3.55:1",
    );
    expect(card).toHaveTextContent("+1.55R vs All-In");
    expect(screen.getByTestId("scaled-entry-total-size")).toHaveTextContent(
      "37 sh",
    );
    expect(screen.getByTestId("scaled-entry-tranche-1")).toHaveTextContent(
      "$200.00",
    );
    expect(screen.getByTestId("scaled-entry-tranche-1")).toHaveTextContent(
      "40%",
    );
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveTextContent(
      "$197.00",
    );
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveTextContent(
      "35%",
    );
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveTextContent(
      "$194.00",
    );
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveTextContent(
      "25%",
    );
    expect(
      screen.getByTestId("scaled-entry-broker-caption"),
    ).toHaveTextContent("Stop $190.00 · Target $220.00");
    view.unmount();

    // Capital-capped setup preserves `· Capped` suffix next to `Capital ••••`
    render(
      <ScaledEntryTrancheCard
        ticker="AAPL"
        currencyPrefix="$"
        entryPrice={100}
        stopPrice={99.5}
        targetPrice={103}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-privacy-toggle-btn"));
    expect(screen.getByTestId("scaled-entry-total-capital")).toHaveTextContent(
      "Capital •••• · Capped",
    );
    expect(
      screen.getByTestId("scaled-entry-total-capital").textContent,
    ).not.toMatch(/\$\d/);
  });

  it("masks Partial-Fill What-If readout Deployed Capital (••••) and Filled Max Risk (-••••) while keeping % of ladder, Filled Size, Filled Avg Entry, and Actual R:R visible", () => {
    render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-fill-sim-1"));
    fireEvent.click(screen.getByTestId("tranche-privacy-toggle-btn"));

    const readout1 = screen.getByTestId("tranche-partial-fill-readout");
    expect(readout1).toHaveTextContent("10 sh");
    expect(readout1).toHaveTextContent("$200.00");
    expect(readout1).toHaveTextContent("••••");
    expect(readout1).toHaveTextContent("27.5% of ladder");
    expect(readout1).toHaveTextContent("-••••");
    expect(readout1).toHaveTextContent("2.00R");
    expect(readout1.textContent).not.toContain("$2,000");
    expect(readout1.textContent).not.toContain("-$100");

    // Switching to T1+T2 while Hide $ stays active preserves masking
    fireEvent.click(screen.getByTestId("tranche-fill-sim-2"));
    const readout2 = screen.getByTestId("tranche-partial-fill-readout");
    expect(readout2).toHaveTextContent("22 sh");
    expect(readout2).toHaveTextContent("$198.36");
    expect(readout2).toHaveTextContent("••••");
    expect(readout2).toHaveTextContent("60% of ladder");
    expect(readout2).toHaveTextContent("-••••");
    expect(readout2).toHaveTextContent("2.59R");
    expect(readout2.textContent).not.toContain("$4,364");
    expect(readout2.textContent).not.toContain("-$184");
  });

  it("masks HKEX .HK dollar figures across summary, partial-fill, and tranche rows while keeping board lots, Rule 501 tick badge/prices, limit prices, and R:R visible", () => {
    render(
      <ScaledEntryTrancheCard
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={341}
        stopPrice={334.4}
        targetPrice={359.2}
        maxRiskDollars={2_500}
        maxPositionDollars={250_000}
        isHkex={true}
        boardLot={100}
        direction="LONG"
      />,
    );

    const card = screen.getByTestId("scaled-entry-tranche-card");
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-fill-sim-1"));
    fireEvent.click(screen.getByTestId("tranche-privacy-toggle-btn"));

    // Masked summary & partial-fill & tranche dollar values
    expect(screen.getByTestId("scaled-entry-total-capital")).toHaveTextContent(
      "Capital ••••",
    );
    expect(screen.getByTestId("scaled-entry-max-loss")).toHaveTextContent(
      "-••••",
    );
    expect(card).toHaveTextContent("≤ •••• cap");

    const readout = screen.getByTestId("tranche-partial-fill-readout");
    expect(readout).toHaveTextContent("100 sh (1 lot)");
    expect(readout).toHaveTextContent("HK$341.00");
    expect(readout).toHaveTextContent("••••");
    expect(readout).toHaveTextContent("25.2% of ladder");
    expect(readout).toHaveTextContent("-••••");
    expect(readout).toHaveTextContent("2.76R");

    // Zero HK$ capital/risk totals leak anywhere
    for (const leaked of [
      "HK$135,410",
      "HK$1,650",
      "HK$2,500",
      "HK$34,100",
      "HK$33,902",
      "HK$67,408",
      "HK$660",
      "HK$462",
      "HK$528",
      "HK$1,000",
      "HK$875",
      "HK$625",
    ]) {
      expect(card.textContent).not.toContain(leaked);
    }

    // HKEX board lots, Rule 501 tick badge & snapped tick prices, limit prices, and R:R remain visible
    expect(screen.getByTestId("tranche-hkex-tick-badge")).toHaveTextContent(
      "HKEX Tick HK$0.20",
    );
    expect(screen.getByTestId("scaled-entry-blended-price")).toHaveTextContent(
      "HK$338.53",
    );
    expect(screen.getByTestId("scaled-entry-total-size")).toHaveTextContent(
      "400 sh (4 lots)",
    );
    expect(
      screen.getByTestId("scaled-entry-tranche-2-hkex-tick"),
    ).toHaveTextContent("Tick HK$339.00");
    expect(
      screen.getByTestId("scaled-entry-tranche-3-hkex-tick"),
    ).toHaveTextContent("Tick HK$337.00");
    expect(screen.getByTestId("scaled-entry-tranche-1")).toHaveTextContent(
      "100 sh (1 lot)",
    );
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveTextContent(
      "200 sh (2 lots)",
    );
  });

  it("supports activating Hide $ before expanding and restores exact dollar readouts cleanly on toggle-off", () => {
    render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );

    const card = screen.getByTestId("scaled-entry-tranche-card");
    const toggleBtn = screen.getByTestId("tranche-privacy-toggle-btn");

    // Pre-enable Hide $ while collapsed on All-In so raw dollar totals never appear on expand
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("data-hidden", "true");

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-fill-sim-1"));

    expect(screen.getByTestId("scaled-entry-total-capital")).toHaveTextContent(
      "Capital ••••",
    );
    expect(screen.getByTestId("scaled-entry-max-loss")).toHaveTextContent(
      "-••••",
    );
    expect(card.textContent).not.toContain("$7,274");
    expect(card.textContent).not.toContain("$244");
    expect(card.textContent).not.toContain("$250");

    // Toggle Hide $ OFF -> exact dollar figures restore cleanly across every section
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("data-hidden", "false");
    expect(card).toHaveTextContent("Risk-capped ≤ $250");
    expect(screen.getByTestId("scaled-entry-total-capital")).toHaveTextContent(
      "Capital $7,274",
    );
    expect(screen.getByTestId("scaled-entry-max-loss")).toHaveTextContent(
      "-$244",
    );
    expect(card).toHaveTextContent("≤ $250 cap");

    const readout = screen.getByTestId("tranche-partial-fill-readout");
    expect(readout).toHaveTextContent("$2,000");
    expect(readout).toHaveTextContent("-$100");

    expect(screen.getByTestId("scaled-entry-tranche-1")).toHaveTextContent(
      "$2,000",
    );
    expect(screen.getByTestId("scaled-entry-tranche-1")).toHaveTextContent(
      "-$100/$100",
    );
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveTextContent(
      "$2,364",
    );
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveTextContent(
      "-$84/$87.50",
    );
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveTextContent(
      "$2,910",
    );
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveTextContent(
      "-$60/$62.50",
    );
  });

  it("Copy Limit Sheet clipboard output respects active Hide $ state and resets copied state on privacy toggle", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
        preferredBroker="IBKR"
      />,
    );

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-privacy-toggle-btn"));

    const copyBtn = screen.getByTestId("scaled-entry-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const maskedSheet = writeText.mock.calls[0][0] as string;
    expect(maskedSheet).toContain("NVDA (LONG · IBKR)");
    expect(maskedSheet).toContain("Max Risk Cap: [Hidden]");
    expect(maskedSheet).toContain("Planned Max Loss: [Hidden] (≤ Cap)");
    expect(maskedSheet).toContain("Capital: [Hidden] | Risk: [Hidden]");
    expect(maskedSheet).toContain("Worst-Case Loss: [Hidden]");
    expect(maskedSheet).toContain("Total Capital: [Hidden]");
    expect(maskedSheet).toContain("LIMIT BUY 10 sh @ $200.00 (GTC)");
    expect(maskedSheet).toContain("R:R 3.55:1 (+1.55R vs All-In)");
    expect(maskedSheet).not.toContain("$250");
    expect(maskedSheet).not.toContain("$244");
    expect(maskedSheet).not.toContain("$7,274");
    expect(copyBtn).toHaveTextContent("✓ Copied Tranches");

    // Toggling Hide $ off immediately resets button state so user can copy unmasked sheet
    fireEvent.click(screen.getByTestId("tranche-privacy-toggle-btn"));
    expect(copyBtn).toHaveTextContent("Copy Limit Sheet");

    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(writeText).toHaveBeenCalledTimes(2);
    const unmaskedSheet = writeText.mock.calls[1][0] as string;
    expect(unmaskedSheet).toContain("Max Risk Cap: $250");
    expect(unmaskedSheet).toContain("Planned Max Loss: -$244");
    expect(unmaskedSheet).toContain("Total Capital: $7,274");
    expect(unmaskedSheet).not.toContain("[Hidden]");
  });

  it("Copy Broker Ladder clipboard output respects active Hide $ state for HKEX and US ladders and resets copied label on privacy toggle", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <ScaledEntryTrancheCard
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={508}
        stopPrice={485}
        targetPrice={550}
        maxRiskDollars={6_000}
        maxPositionDollars={500_000}
        isHkex={true}
        boardLot={100}
        direction="LONG"
        preferredBroker="Futu / Moomoo"
      />,
    );

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-privacy-toggle-btn"));

    const ladderBtn = screen.getByTestId("tranche-copy-broker-ladder-btn");
    await act(async () => {
      fireEvent.click(ladderBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const maskedLadder = writeText.mock.calls[0][0] as string;
    expect(maskedLadder).toContain(
      "SCALED LIMIT LADDER · BUY 0700.HK (40 / 35 / 25 Pyramid) · Futu / Moomoo",
    );
    expect(maskedLadder).toContain(
      "T1 Starter: 100 sh (1 lot) @ HK$508.00 (HKEX tick HK$0.50)",
    );
    expect(maskedLadder).toContain(
      "T3 Deep Dip: 100 sh (1 lot) @ HK$494.20 (HKEX tick HK$0.20)",
    );
    expect(maskedLadder).toContain(
      "BLENDED ENTRY: HK$501.07 · SHARED HARD STOP: HK$485.00 · MAX LOSS ≤ [Hidden]",
    );
    expect(maskedLadder).not.toContain("HK$4,820");
    expect(ladderBtn.textContent).toBe("Ladder Copied");

    // Toggle Hide $ off -> resets copied label immediately -> second copy emits real HK$ max loss
    fireEvent.click(screen.getByTestId("tranche-privacy-toggle-btn"));
    expect(ladderBtn.textContent).toBe("Copy Broker Ladder");

    await act(async () => {
      fireEvent.click(ladderBtn);
    });
    expect(writeText).toHaveBeenCalledTimes(2);
    const unmaskedLadder = writeText.mock.calls[1][0] as string;
    expect(unmaskedLadder).toContain("MAX LOSS ≤ HK$4,820");
    expect(unmaskedLadder).not.toContain("[Hidden]");
  });
});
