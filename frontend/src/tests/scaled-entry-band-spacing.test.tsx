/**
 * Unit & component tests for Cycle 186 Track 186B:
 * `ScaledEntryTrancheCard` Interactive Ladder Spacing Depth Tuner (`Tight / Standard / Deep`).
 *
 * 197th Vitest suite — exactly 20 focused tests covering:
 * - Exported `TrancheSpacingMode`, `TRANCHE_SPACING_OPTIONS`, and pure `scaleTrancheOffsetFraction`
 *   (T1 anchor pin at 0, scaling across 0.7x / 1.0x / 1.35x, strict [0.05, 0.85] stop-safety clamp).
 * - `computeScaledEntryPlan` backward compatibility (`standard` default === omitted) and
 *   monotonic price/R:R shifts across US LONG, US SHORT, and HKEX Rule 501 tick-snapped + board-lot plans
 *   while guaranteeing `totalMaxLoss <= maxRiskDollars + 1e-6` and `totalCapital <= maxPositionDollars`.
 * - Interactive `tranche-spacing-bar` inside `scaled-entry-expanded-panel` (hidden on All-In,
 *   solid brushed-gold active styling, sound strictly on mode change, preset persistence, partial-fill sync).
 * - Automatic live sync across Copy Broker Ladder, Copy Limit Sheet, Arm All Tranches, Log Plan / Fill,
 *   Save Ladder to Note, Hide $ privacy mask, print:hidden, mobile-safe layout, and zero-glass invariants.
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
  computeScaledEntryPlan,
  ScaledEntryTrancheCard,
  scaleTrancheOffsetFraction,
  TRANCHE_SPACING_OPTIONS,
  type ScaledEntryTrancheCardProps,
  type ScaledTranchePreset,
  type TrancheSpacingMode,
} from "@/components/ScaledEntryTrancheCard";
import * as deskAudio from "@/lib/desk-audio";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import {
  clearTradeJournal,
  readTradeJournal,
} from "@/lib/trade-journal-store";

function renderUsCard(overrides: Partial<ScaledEntryTrancheCardProps> = {}) {
  const props: ScaledEntryTrancheCardProps = {
    ticker: "NVDA",
    companyName: "NVIDIA",
    currencyPrefix: "$",
    entryPrice: 200,
    stopPrice: 190,
    targetPrice: 220,
    maxRiskDollars: 250,
    maxPositionDollars: 25_000,
    isHkex: false,
    direction: "LONG",
    preferredBroker: "IBKR",
    ...overrides,
  };
  return render(<ScaledEntryTrancheCard {...props} />);
}

function renderHkCard(overrides: Partial<ScaledEntryTrancheCardProps> = {}) {
  const props: ScaledEntryTrancheCardProps = {
    ticker: "0700.HK",
    currencyPrefix: "HK$",
    entryPrice: 341,
    stopPrice: 334.4,
    targetPrice: 359.2,
    maxRiskDollars: 2_500,
    maxPositionDollars: 250_000,
    isHkex: true,
    boardLot: 100,
    direction: "LONG",
    preferredBroker: "Futu / Moomoo",
    ...overrides,
  };
  return render(<ScaledEntryTrancheCard {...props} />);
}

function readStoredAlerts(): LevelAlertRule[] {
  const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
  return raw ? (JSON.parse(raw) as LevelAlertRule[]) : [];
}

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearTradeJournal();
});

afterEach(() => {
  cleanup();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearTradeJournal();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── 1. Pure Spacing Presets & Mathematical Engine (7 tests) ──────────────────

describe("TrancheSpacingMode & scaleTrancheOffsetFraction pure engine", () => {
  it("exports TRANCHE_SPACING_OPTIONS with exact institutional ids, labels, multipliers, and descriptions", () => {
    expect(TRANCHE_SPACING_OPTIONS).toEqual([
      {
        id: "tight",
        label: "Tight 0.7×",
        multiplier: 0.7,
        description: "Shallow pullbacks for low-beta HKEX blue chips",
      },
      {
        id: "standard",
        label: "Std 1.0×",
        multiplier: 1.0,
        description: "Balanced entry-to-stop spacing",
      },
      {
        id: "deep",
        label: "Deep 1.35×",
        multiplier: 1.35,
        description: "Wider dip rungs for high-beta swing setups",
      },
    ]);
  });

  it("pins T1 anchor (<= 0 or non-finite) at 0, scales positive offsets accurately, and clamps strictly to [0.05, 0.85]", () => {
    // T1 anchor stays strictly at 0 for all modes and invalid/non-positive offsets
    for (const mode of ["tight", "standard", "deep"] as const) {
      expect(scaleTrancheOffsetFraction(0, mode)).toBe(0);
      expect(scaleTrancheOffsetFraction(-0.25, mode)).toBe(0);
      expect(scaleTrancheOffsetFraction(Number.NaN, mode)).toBe(0);
      expect(scaleTrancheOffsetFraction(Number.POSITIVE_INFINITY, mode)).toBe(0);
    }

    // Default spacingMode is "standard" (1.0×)
    expect(scaleTrancheOffsetFraction(0.3)).toBe(0.3);
    expect(scaleTrancheOffsetFraction(0.35)).toBe(0.35);
    expect(scaleTrancheOffsetFraction(0.6)).toBe(0.6);

    // Exact scaling across all preset offsets with zero floating-point drift
    expect(scaleTrancheOffsetFraction(0.3, "tight")).toBe(0.21);
    expect(scaleTrancheOffsetFraction(0.35, "tight")).toBe(0.245);
    expect(scaleTrancheOffsetFraction(0.6, "tight")).toBe(0.42);
    expect(scaleTrancheOffsetFraction(0.3, "deep")).toBe(0.405);
    expect(scaleTrancheOffsetFraction(0.35, "deep")).toBe(0.4725);
    expect(scaleTrancheOffsetFraction(0.6, "deep")).toBe(0.81);

    // Strict lower (0.05) and upper (0.85) bounds prevent hitting or crossing stop
    expect(scaleTrancheOffsetFraction(0.05, "tight")).toBe(0.05);
    expect(scaleTrancheOffsetFraction(0.01, "standard")).toBe(0.05);
    expect(scaleTrancheOffsetFraction(0.7, "deep")).toBe(0.85);
    expect(scaleTrancheOffsetFraction(0.95, "standard")).toBe(0.85);
    expect(scaleTrancheOffsetFraction(1.5, "deep")).toBe(0.85);
  });

  it("keeps computeScaledEntryPlan 100% identical when spacingMode is omitted vs 'standard' across all presets and markets", () => {
    const presets: ScaledTranchePreset[] = [
      "single",
      "split_50_50",
      "pyramid_40_35_25",
      "dip_25_35_40",
    ];
    const scenarios = [
      {
        entryPrice: 200,
        stopPrice: 190,
        targetPrice: 220,
        maxRiskDollars: 250,
        maxPositionDollars: 25_000,
        isHkex: false,
        direction: "LONG" as const,
      },
      {
        entryPrice: 200,
        stopPrice: 210,
        targetPrice: 180,
        maxRiskDollars: 250,
        maxPositionDollars: 25_000,
        isHkex: false,
        direction: "SHORT" as const,
      },
      {
        entryPrice: 341,
        stopPrice: 334.4,
        targetPrice: 359.2,
        maxRiskDollars: 2_500,
        maxPositionDollars: 250_000,
        isHkex: true,
        boardLot: 100,
        direction: "LONG" as const,
        snapHkexTicks: true,
      },
    ];

    for (const base of scenarios) {
      for (const preset of presets) {
        const omitted = computeScaledEntryPlan({ ...base, preset });
        const explicitStd = computeScaledEntryPlan({
          ...base,
          preset,
          spacingMode: "standard",
        });
        expect(omitted).toEqual(explicitStd);
        expect(omitted!.spacingMode).toBe("standard");
      }
    }
  });

  it("shifts US LONG T2/T3 prices, blended entry, and R:R monotonically across tight, standard, and deep while holding Max Loss <= Cap", () => {
    const baseInput = {
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 220,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      preset: "pyramid_40_35_25" as const,
      direction: "LONG" as const,
    };

    const tight = computeScaledEntryPlan({ ...baseInput, spacingMode: "tight" })!;
    const std = computeScaledEntryPlan({ ...baseInput, spacingMode: "standard" })!;
    const deep = computeScaledEntryPlan({ ...baseInput, spacingMode: "deep" })!;

    // Exact spaced limit ladders
    expect(tight.tranches.map((leg) => leg.limitPrice)).toEqual([200, 197.9, 195.8]);
    expect(std.tranches.map((leg) => leg.limitPrice)).toEqual([200, 197, 194]);
    expect(deep.tranches.map((leg) => leg.limitPrice)).toEqual([200, 195.95, 191.9]);

    // T1 anchored at $200; T2 & T3 step smoothly deeper without crossing $190 stop
    expect(tight.tranches[0].limitPrice).toBe(200);
    expect(deep.tranches[0].limitPrice).toBe(200);
    expect(tight.tranches[1].limitPrice).toBeGreaterThan(std.tranches[1].limitPrice);
    expect(std.tranches[1].limitPrice).toBeGreaterThan(deep.tranches[1].limitPrice);
    expect(deep.tranches[2].limitPrice).toBeGreaterThan(baseInput.stopPrice);

    // Exact blended metrics & monotonic R:R improvement
    expect(tight.blendedEntryPrice).toBe(197.9);
    expect(std.blendedEntryPrice).toBe(196.59);
    expect(deep.blendedEntryPrice).toBe(194.36);
    expect(tight.blendedRewardRisk).toBe(2.8);
    expect(std.blendedRewardRisk).toBe(3.55);
    expect(deep.blendedRewardRisk).toBe(5.88);
    expect(deep.blendedRewardRisk).toBeGreaterThan(std.blendedRewardRisk);
    expect(std.blendedRewardRisk).toBeGreaterThan(tight.blendedRewardRisk);

    // Risk cap & capital cap invariants hold strictly across all 3 modes
    for (const plan of [tight, std, deep]) {
      expect(plan.totalMaxLoss).toBeLessThanOrEqual(baseInput.maxRiskDollars + 1e-6);
      expect(plan.totalCapital).toBeLessThanOrEqual(baseInput.maxPositionDollars + 1e-6);
      expect(plan.totalShares).toBeGreaterThan(0);
    }
  });

  it("shifts US SHORT bounce tranches smoothly upward toward stop across tight, standard, and deep while holding Max Loss <= Cap", () => {
    const baseShort = {
      entryPrice: 200,
      stopPrice: 210,
      targetPrice: 180,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      preset: "pyramid_40_35_25" as const,
      direction: "SHORT" as const,
    };

    const tight = computeScaledEntryPlan({ ...baseShort, spacingMode: "tight" })!;
    const std = computeScaledEntryPlan({ ...baseShort, spacingMode: "standard" })!;
    const deep = computeScaledEntryPlan({ ...baseShort, spacingMode: "deep" })!;

    expect(tight.tranches.map((leg) => leg.limitPrice)).toEqual([200, 202.1, 204.2]);
    expect(std.tranches.map((leg) => leg.limitPrice)).toEqual([200, 203, 206]);
    expect(deep.tranches.map((leg) => leg.limitPrice)).toEqual([200, 204.05, 208.1]);

    // Deeper short bounces strictly stay below $210 stop while raising blended short entry & R:R
    expect(deep.tranches[2].limitPrice).toBeLessThan(baseShort.stopPrice);
    expect(deep.blendedEntryPrice).toBeGreaterThan(std.blendedEntryPrice);
    expect(std.blendedEntryPrice).toBeGreaterThan(tight.blendedEntryPrice);
    expect(deep.blendedRewardRisk).toBeGreaterThan(std.blendedRewardRisk);
    expect(std.blendedRewardRisk).toBeGreaterThan(tight.blendedRewardRisk);

    for (const plan of [tight, std, deep]) {
      expect(plan.totalMaxLoss).toBeLessThanOrEqual(baseShort.maxRiskDollars + 1e-6);
      expect(plan.totalCapital).toBeLessThanOrEqual(baseShort.maxPositionDollars + 1e-6);
    }
  });

  it("preserves HKEX Rule 501 tick-snapping, board-lot rounding (100 sh & 400 sh), and Max Loss <= Cap across all 3 spacing modes", () => {
    const modes: TrancheSpacingMode[] = ["tight", "standard", "deep"];

    // 1. 0700.HK (100 sh/lot, HK$0.20 tick band) with snapHkexTicks: true
    const hkPlans = modes.map(
      (spacingMode) =>
        computeScaledEntryPlan({
          entryPrice: 341,
          stopPrice: 334.4,
          targetPrice: 359.2,
          maxRiskDollars: 2_500,
          maxPositionDollars: 250_000,
          isHkex: true,
          boardLot: 100,
          preset: "pyramid_40_35_25",
          direction: "LONG",
          snapHkexTicks: true,
          spacingMode,
        })!,
    );

    expect(hkPlans[0].tranches.map((leg) => leg.limitPrice)).toEqual([341, 339.6, 338.2]);
    expect(hkPlans[1].tranches.map((leg) => leg.limitPrice)).toEqual([341, 339, 337]);
    expect(hkPlans[2].tranches.map((leg) => leg.limitPrice)).toEqual([341, 338.2, 335.6]);

    for (const plan of hkPlans) {
      expect(plan.totalMaxLoss).toBeLessThanOrEqual(2_500 + 1e-6);
      expect(plan.totalCapital).toBeLessThanOrEqual(250_000 + 1e-6);
      expect(plan.totalShares % 100).toBe(0);
      for (const leg of plan.tranches) {
        expect(isValidHkexTick(leg.limitPrice)).toBe(true);
        expect(isValidHkexTick(leg.hkexSnappedLimitPrice)).toBe(true);
        expect(leg.shares % 100).toBe(0);
        expect(leg.limitPrice).toBeGreaterThan(334.4);
      }
    }

    // 2. 0005.HK (400 sh/lot, HK$0.05 tick band) across all 3 spacing modes
    for (const spacingMode of modes) {
      const hsbc = computeScaledEntryPlan({
        entryPrice: 75,
        stopPrice: 70,
        targetPrice: 85,
        maxRiskDollars: 5_000,
        maxPositionDollars: 500_000,
        isHkex: true,
        boardLot: 400,
        preset: "split_50_50",
        direction: "LONG",
        snapHkexTicks: true,
        spacingMode,
      })!;
      expect(hsbc.totalShares % 400).toBe(0);
      expect(hsbc.totalMaxLoss).toBeLessThanOrEqual(5_000 + 1e-6);
      expect(hsbc.totalCapital).toBeLessThanOrEqual(500_000 + 1e-6);
      for (const leg of hsbc.tranches) {
        expect(isValidHkexTick(leg.limitPrice)).toBe(true);
        expect(leg.shares % 400).toBe(0);
      }
    }
  });

  it("never breaches hard stop or maxPositionDollars cap under Deep 1.35× spacing on tight-stop US and capital-constrained HKEX setups", () => {
    const tightStopUs = computeScaledEntryPlan({
      entryPrice: 100,
      stopPrice: 99.5,
      targetPrice: 103,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      preset: "dip_25_35_40",
      direction: "LONG",
      spacingMode: "deep",
    })!;

    expect(tightStopUs.isCapitalCapped).toBe(true);
    expect(tightStopUs.totalCapital).toBeLessThanOrEqual(25_000 + 1e-6);
    expect(tightStopUs.totalMaxLoss).toBeLessThanOrEqual(250 + 1e-6);
    for (const leg of tightStopUs.tranches) {
      expect(leg.limitPrice).toBeGreaterThan(99.5);
      expect(leg.offsetFraction).toBeLessThanOrEqual(0.85);
    }

    const hkDeepCapped = computeScaledEntryPlan({
      entryPrice: 508,
      stopPrice: 485,
      targetPrice: 550,
      maxRiskDollars: 6_000,
      maxPositionDollars: 160_000,
      isHkex: true,
      boardLot: 100,
      preset: "pyramid_40_35_25",
      direction: "LONG",
      snapHkexTicks: true,
      spacingMode: "deep",
    })!;

    expect(hkDeepCapped.isCapitalCapped).toBe(true);
    expect(hkDeepCapped.totalCapital).toBeLessThanOrEqual(160_000 + 1e-6);
    expect(hkDeepCapped.totalMaxLoss).toBeLessThanOrEqual(6_000 + 1e-6);
    expect(hkDeepCapped.totalShares % 100).toBe(0);
    for (const leg of hkDeepCapped.tranches) {
      expect(isValidHkexTick(leg.limitPrice)).toBe(true);
      expect(leg.limitPrice).toBeGreaterThan(485);
    }
  });
});

// ── 2. Interactive Spacing Bar UI & Downstream Action Sync (13 tests) ────────

describe("ScaledEntryTrancheCard Interactive Ladder Spacing Depth Tuner", () => {
  it("hides tranche-spacing-bar on All-In and renders it inside scaled-entry-expanded-panel right above tranche-partial-fill-bar on multi-tranche presets", () => {
    renderUsCard();

    expect(screen.queryByTestId("tranche-spacing-bar")).not.toBeInTheDocument();

    for (const presetId of [
      "split_50_50",
      "pyramid_40_35_25",
      "dip_25_35_40",
    ] as const) {
      fireEvent.click(screen.getByTestId(`scaled-entry-preset-${presetId}`));

      const expandedPanel = screen.getByTestId("scaled-entry-expanded-panel");
      const spacingBar = within(expandedPanel).getByTestId("tranche-spacing-bar");
      const partialBar = within(expandedPanel).getByTestId("tranche-partial-fill-bar");

      expect(spacingBar).toHaveAttribute("role", "group");
      expect(spacingBar).toHaveAttribute(
        "aria-label",
        "Tranche ladder spacing depth",
      );
      expect(spacingBar).toHaveClass(
        "al-print-hide",
        "print:hidden",
        "flex",
        "min-w-0",
        "max-w-full",
        "flex-wrap",
        "items-center",
        "gap-1.5",
      );
      expect(
        Boolean(
          spacingBar.compareDocumentPosition(partialBar) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ),
      ).toBe(true);
    }

    // Collapsing back to All-In hides tranche-spacing-bar cleanly
    fireEvent.click(screen.getByTestId("scaled-entry-preset-single"));
    expect(screen.queryByTestId("tranche-spacing-bar")).not.toBeInTheDocument();
  });

  it("renders Tight 0.7×, Std 1.0× (default active), and Deep 1.35× with brushed-gold active vs slate inactive classes and zero checkmarks", () => {
    renderUsCard();
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));

    const tightBtn = screen.getByTestId("tranche-spacing-tight");
    const stdBtn = screen.getByTestId("tranche-spacing-standard");
    const deepBtn = screen.getByTestId("tranche-spacing-deep");

    expect(tightBtn.textContent).toBe("Tight 0.7×");
    expect(stdBtn.textContent).toBe("Std 1.0×");
    expect(deepBtn.textContent).toBe("Deep 1.35×");

    // Default active: Std 1.0×
    expect(stdBtn).toHaveAttribute("aria-pressed", "true");
    expect(stdBtn).toHaveAttribute("data-active", "true");
    expect(stdBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );

    for (const inactiveBtn of [tightBtn, deepBtn]) {
      expect(inactiveBtn).toHaveAttribute("aria-pressed", "false");
      expect(inactiveBtn).toHaveAttribute("data-active", "false");
      expect(inactiveBtn).toHaveClass(
        "border-[var(--al-outline)]",
        "bg-slate-50",
        "text-slate-700",
        "dark:bg-[#1e293b]",
        "dark:text-slate-200",
      );
      expect(inactiveBtn.textContent).not.toContain("✓");
    }

    // Switch to Deep 1.35× -> active styling transfers cleanly
    fireEvent.click(deepBtn);
    expect(deepBtn).toHaveAttribute("aria-pressed", "true");
    expect(deepBtn).toHaveAttribute("data-active", "true");
    expect(deepBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(stdBtn).toHaveAttribute("aria-pressed", "false");
    expect(stdBtn).toHaveAttribute("data-active", "false");
    expect(stdBtn).toHaveClass("bg-slate-50", "dark:bg-[#1e293b]");
  });

  it("fires playDeskSound('tick') strictly on mode change and stays silent when clicking the active spacing pill", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderUsCard();
    const card = screen.getByTestId("scaled-entry-tranche-card");
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    playSpy.mockClear();

    const tightBtn = screen.getByTestId("tranche-spacing-tight");
    const stdBtn = screen.getByTestId("tranche-spacing-standard");
    const deepBtn = screen.getByTestId("tranche-spacing-deep");

    // Clicking already-active Std 1.0× fires zero sound
    expect(card).toHaveAttribute("data-spacing", "standard");
    fireEvent.click(stdBtn);
    expect(playSpy).not.toHaveBeenCalled();

    // Switching to Tight 0.7× fires tick once
    fireEvent.click(tightBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(card).toHaveAttribute("data-spacing", "tight");

    // Re-clicking Tight 0.7× stays silent
    playSpy.mockClear();
    fireEvent.click(tightBtn);
    expect(playSpy).not.toHaveBeenCalled();

    // Switching to Deep 1.35× fires tick once
    fireEvent.click(deepBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(card).toHaveAttribute("data-spacing", "deep");
  });

  it("updates live US LONG tranche limit prices, blended entry, blended R:R, total shares, and risk cap across Tight, Std, and Deep", () => {
    renderUsCard();
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));

    // Standard baseline
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveTextContent("$197.00");
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveTextContent("$194.00");
    expect(screen.getByTestId("scaled-entry-blended-price")).toHaveTextContent("$196.59");
    expect(screen.getByTestId("scaled-entry-rr-boost")).toHaveTextContent("3.55:1");

    // Tight 0.7× -> shallower pullbacks, tighter R:R, 31 sh, -$244.90 <= $250
    fireEvent.click(screen.getByTestId("tranche-spacing-tight"));
    expect(screen.getByTestId("scaled-entry-tranche-1")).toHaveTextContent("$200.00");
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveTextContent("$197.90");
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveTextContent("$195.80");
    expect(screen.getByTestId("scaled-entry-blended-price")).toHaveTextContent("$197.90");
    expect(screen.getByTestId("scaled-entry-rr-boost")).toHaveTextContent("2.80:1");
    expect(screen.getByTestId("scaled-entry-total-size")).toHaveTextContent("31 sh");
    expect(screen.getByTestId("scaled-entry-max-loss")).toHaveTextContent("-$244.90");

    // Deep 1.35× -> deeper dip rungs, stronger R:R, 56 sh, -$244.10 <= $250
    fireEvent.click(screen.getByTestId("tranche-spacing-deep"));
    expect(screen.getByTestId("scaled-entry-tranche-1")).toHaveTextContent("$200.00");
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveTextContent("$195.95");
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveTextContent("$191.90");
    expect(screen.getByTestId("scaled-entry-blended-price")).toHaveTextContent("$194.36");
    expect(screen.getByTestId("scaled-entry-rr-boost")).toHaveTextContent("5.88:1");
    expect(screen.getByTestId("scaled-entry-total-size")).toHaveTextContent("56 sh");
    expect(screen.getByTestId("scaled-entry-max-loss")).toHaveTextContent("-$244.10");
  });

  it("updates live US SHORT bounce rungs, blended entry, and R:R across Tight, Std, and Deep while keeping T1 at $200.00", () => {
    renderUsCard({
      ticker: "TSLA",
      entryPrice: 200,
      stopPrice: 210,
      targetPrice: 180,
      direction: "SHORT",
    });

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));

    fireEvent.click(screen.getByTestId("tranche-spacing-tight"));
    expect(screen.getByTestId("scaled-entry-tranche-1")).toHaveTextContent("$200.00");
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveTextContent("$202.10");
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveTextContent("$204.20");
    expect(screen.getByTestId("scaled-entry-blended-price")).toHaveTextContent("$202.10");
    expect(screen.getByTestId("scaled-entry-rr-boost")).toHaveTextContent("2.80:1");

    fireEvent.click(screen.getByTestId("tranche-spacing-deep"));
    expect(screen.getByTestId("scaled-entry-tranche-1")).toHaveTextContent("$200.00");
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveTextContent("$204.05");
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveTextContent("$208.10");
    expect(screen.getByTestId("scaled-entry-blended-price")).toHaveTextContent("$205.64");
    expect(screen.getByTestId("scaled-entry-rr-boost")).toHaveTextContent("5.88:1");
  });

  it("updates live HKEX (0700.HK) board-lot tranches and Rule 501 tick-snapped hints across Tight, Std, and Deep", () => {
    const view = renderHkCard();
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));

    // Tight 0.7×: T2 HK$339.61 (Tick HK$339.60), T3 HK$338.23 (Tick HK$338.20)
    fireEvent.click(screen.getByTestId("tranche-spacing-tight"));
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveTextContent("HK$339.61");
    expect(screen.getByTestId("scaled-entry-tranche-2-hkex-tick")).toHaveTextContent(
      "Tick HK$339.60",
    );
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveTextContent("HK$338.23");
    expect(screen.getByTestId("scaled-entry-tranche-3-hkex-tick")).toHaveTextContent(
      "Tick HK$338.20",
    );
    expect(screen.getByTestId("scaled-entry-total-size")).toHaveTextContent(
      "300 sh (3 lots)",
    );

    // Deep 1.35×: T2 HK$338.33 (Tick HK$338.20), T3 HK$335.65 (Tick HK$335.60), capital-capped to 7 lots
    fireEvent.click(screen.getByTestId("tranche-spacing-deep"));
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveTextContent("HK$338.33");
    expect(screen.getByTestId("scaled-entry-tranche-2-hkex-tick")).toHaveTextContent(
      "Tick HK$338.20",
    );
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveTextContent("HK$335.65");
    expect(screen.getByTestId("scaled-entry-tranche-3-hkex-tick")).toHaveTextContent(
      "Tick HK$335.60",
    );
    expect(screen.getByTestId("scaled-entry-total-size")).toHaveTextContent(
      "700 sh (7 lots)",
    );
    view.unmount();

    // With snapHkexTicks={true}, prices land directly on exact Rule 501 HK$0.20 ticks
    renderHkCard({ snapHkexTicks: true });
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-spacing-deep"));
    expect(screen.getByTestId("scaled-entry-tranche-1")).toHaveTextContent("HK$341.00");
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveTextContent("HK$338.20");
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveTextContent("HK$335.60");
    expect(
      screen.queryByTestId("scaled-entry-tranche-2-hkex-tick"),
    ).not.toBeInTheDocument();
  });

  it("persists chosen spacingMode across preset switches and live-updates Partial-Fill What-If (T1+T2) readouts", () => {
    renderUsCard();

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-spacing-deep"));
    fireEvent.click(screen.getByTestId("tranche-fill-sim-2"));

    // Deep T1+T2: 10 sh @ $200 + 14 sh @ $195.95 -> 24 sh, avg $197.64, cap $4,743.30, risk -$183.30, 2.93R
    const deepReadout = screen.getByTestId("tranche-partial-fill-readout");
    expect(deepReadout).toHaveTextContent("24 sh");
    expect(deepReadout).toHaveTextContent("$197.64");
    expect(deepReadout).toHaveTextContent("$4,743.30");
    expect(deepReadout).toHaveTextContent("-$183.30");
    expect(deepReadout).toHaveTextContent("2.93R");

    // Switching spacing back to Tight updates the active T1+T2 readout live (10 + 11 = 21 sh)
    fireEvent.click(screen.getByTestId("tranche-spacing-tight"));
    const tightReadout = screen.getByTestId("tranche-partial-fill-readout");
    expect(tightReadout).toHaveTextContent("21 sh");
    expect(tightReadout).toHaveTextContent("$198.90");

    // Switching presets keeps Tight 0.7× active on 50 / 50 ($200 & $197.55)
    fireEvent.click(screen.getByTestId("scaled-entry-preset-split_50_50"));
    expect(screen.getByTestId("tranche-spacing-tight")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveTextContent("$197.55");
  });

  it("Copy Broker Ladder reflects live spaced US & HKEX tick-snapped prices and resets Ladder Copied on spacing change", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const usView = renderUsCard();
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-spacing-deep"));

    const ladderBtn = screen.getByTestId("tranche-copy-broker-ladder-btn");
    await act(async () => {
      fireEvent.click(ladderBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const usLadder = writeText.mock.calls[0][0] as string;
    expect(usLadder).toContain("T1 Starter: 10 sh @ $200.00");
    expect(usLadder).toContain("T2 Pullback: 14 sh @ $195.95");
    expect(usLadder).toContain("T3 Deep Dip: 32 sh @ $191.90");
    expect(usLadder).toContain("BLENDED ENTRY: $194.36");
    expect(ladderBtn.textContent).toBe("Ladder Copied");

    // Switching spacing immediately resets Ladder Copied button
    fireEvent.click(screen.getByTestId("tranche-spacing-tight"));
    expect(ladderBtn.textContent).toBe("Copy Broker Ladder");
    usView.unmount();

    // HKEX broker ladder snaps spaced prices onto valid Rule 501 ticks
    writeText.mockClear();
    renderHkCard();
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-spacing-tight"));

    await act(async () => {
      fireEvent.click(screen.getByTestId("tranche-copy-broker-ladder-btn"));
    });

    const hkLadder = writeText.mock.calls[0][0] as string;
    expect(hkLadder).toContain("T1 Starter: 100 sh (1 lot) @ HK$341.00 (HKEX tick HK$0.20)");
    expect(hkLadder).toContain("T2 Pullback: 100 sh (1 lot) @ HK$339.60 (HKEX tick HK$0.20)");
    expect(hkLadder).toContain("T3 Deep Dip: 100 sh (1 lot) @ HK$338.20 (HKEX tick HK$0.20)");
  });

  it("Copy Limit Sheet reflects live spaced tranche prices, blended entry, and R:R boost across Tight and Deep", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderUsCard();
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-spacing-deep"));

    const copyBtn = screen.getByTestId("scaled-entry-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    const deepSheet = writeText.mock.calls[0][0] as string;
    expect(deepSheet).toContain("LIMIT BUY 10 sh @ $200.00 (GTC)");
    expect(deepSheet).toContain("LIMIT BUY 14 sh @ $195.95 (GTC)");
    expect(deepSheet).toContain("LIMIT BUY 32 sh @ $191.90 (GTC)");
    expect(deepSheet).toContain("Blended Entry: $194.36 | R:R 5.88:1 (+3.88R vs All-In)");

    // Switching to Tight resets copied confirmation and emits Tight sheet
    fireEvent.click(screen.getByTestId("tranche-spacing-tight"));
    expect(copyBtn).toHaveTextContent("Copy Limit Sheet");

    await act(async () => {
      fireEvent.click(copyBtn);
    });
    const tightSheet = writeText.mock.calls[1][0] as string;
    expect(tightSheet).toContain("LIMIT BUY 11 sh @ $197.90 (GTC)");
    expect(tightSheet).toContain("LIMIT BUY 10 sh @ $195.80 (GTC)");
    expect(tightSheet).toContain("Blended Entry: $197.90 | R:R 2.80:1 (+0.80R vs All-In)");
  });

  it("Arm All Tranches arms exact live spaced alert prices and flips back to unarmed when spacing changes", () => {
    renderUsCard();
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-spacing-deep"));

    const armAllBtn = screen.getByTestId("tranche-arm-all-btn");
    fireEvent.click(armAllBtn);

    expect(armAllBtn).toHaveAttribute("data-armed", "true");
    expect(armAllBtn).toHaveTextContent("All 3 Armed");

    const deepAlerts = readStoredAlerts();
    expect(deepAlerts.map((r) => r.price)).toEqual([200, 195.95, 191.9]);

    // Switching to Tight shifts T2/T3 prices -> button automatically detects mismatch and flips unarmed
    fireEvent.click(screen.getByTestId("tranche-spacing-tight"));
    expect(armAllBtn).toHaveAttribute("data-armed", "false");
    expect(armAllBtn).toHaveTextContent("Arm All Tranches (3)");

    // Clicking again updates alerts to Tight prices ($200, $197.90, $195.80)
    fireEvent.click(armAllBtn);
    expect(armAllBtn).toHaveAttribute("data-armed", "true");
    expect(
      readStoredAlerts()
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((r) => r.price),
    ).toEqual([200, 197.9, 195.8]);
  });

  it("Log Plan / Log Fill logs live spaced blended entry, shares, and R:R into trade-journal-store and resets Logged on spacing change", () => {
    renderUsCard();
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-spacing-deep"));

    const logBtn = screen.getByTestId("tranche-log-journal-btn");
    fireEvent.click(logBtn);
    expect(logBtn).toHaveAttribute("data-logged", "true");
    expect(logBtn.textContent).toBe("Logged");

    const entries = readTradeJournal();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      ticker: "NVDA",
      entryPrice: 194.36,
      stopPrice: 190,
      targetPrice: 220,
      plannedRr: 5.88,
      shares: 56,
      status: "planned",
    });

    // Switching to Tight resets Logged confirmation immediately and logs Tight metrics
    fireEvent.click(screen.getByTestId("tranche-spacing-tight"));
    expect(logBtn).toHaveAttribute("data-logged", "false");
    expect(logBtn.textContent).toBe("Log Plan");

    fireEvent.click(logBtn);
    const updated = readTradeJournal();
    expect(updated).toHaveLength(2);
    expect(updated[0]).toMatchObject({
      ticker: "NVDA",
      entryPrice: 197.9,
      plannedRr: 2.8,
      shares: 31,
      status: "planned",
    });
  });

  it("Save Ladder to Note persists live spaced blended entry & R:R (<= 200 chars) and resets Saved to Note on spacing change", () => {
    renderUsCard();
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-spacing-deep"));

    const saveBtn = screen.getByTestId("tranche-save-note-btn");
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn.textContent).toBe("Saved to Note");

    const deepNote = getTickerNote("NVDA");
    expect(deepNote).not.toBeNull();
    expect(deepNote!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(deepNote!.note).toContain("56 sh");
    expect(deepNote!.note).toContain("$194.36");
    expect(deepNote!.note).toContain("5.88R");

    // Switching to Tight resets Saved to Note immediately and saves Tight summary
    fireEvent.click(screen.getByTestId("tranche-spacing-tight"));
    expect(saveBtn).toHaveAttribute("data-saved", "false");
    expect(saveBtn.textContent).toBe("Save Ladder to Note");

    fireEvent.click(saveBtn);
    const tightNote = getTickerNote("NVDA");
    expect(tightNote!.note).toContain("31 sh");
    expect(tightNote!.note).toContain("$197.90");
    expect(tightNote!.note).toContain("2.80R");
  });

  it("preserves Hide $ privacy masking across spaced ladders (DOM + clipboard) and enforces zero .al-glass, zero backdrop-blur, and print:hidden craft invariants", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { container } = renderUsCard();
    const card = screen.getByTestId("scaled-entry-tranche-card");
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    fireEvent.click(screen.getByTestId("tranche-privacy-toggle-btn"));
    fireEvent.click(screen.getByTestId("tranche-spacing-deep"));

    // Personal dollar totals stay masked while Deep 1.35× prices, shares, and R:R stay visible
    expect(screen.getByTestId("scaled-entry-blended-price")).toHaveTextContent("$194.36");
    expect(screen.getByTestId("scaled-entry-rr-boost")).toHaveTextContent("5.88:1");
    expect(screen.getByTestId("scaled-entry-total-size")).toHaveTextContent("56 sh");
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveTextContent("$195.95");
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveTextContent("$191.90");
    expect(screen.getByTestId("scaled-entry-total-capital")).toHaveTextContent("Capital ••••");
    expect(screen.getByTestId("scaled-entry-max-loss")).toHaveTextContent("-••••");

    for (const leaked of ["$10,884.10", "$244.10", "$250", "$6,140.80", "$2,743.30"]) {
      expect(card.textContent).not.toContain(leaked);
    }

    // Copied Broker Ladder & Limit Sheet keep Deep spaced prices while masking dollar totals
    await act(async () => {
      fireEvent.click(screen.getByTestId("tranche-copy-broker-ladder-btn"));
    });
    const maskedLadder = writeText.mock.calls[0][0] as string;
    expect(maskedLadder).toContain("T2 Pullback: 14 sh @ $195.95");
    expect(maskedLadder).toContain("T3 Deep Dip: 32 sh @ $191.90");
    expect(maskedLadder).toContain("MAX LOSS ≤ [Hidden]");
    expect(maskedLadder).not.toContain("$244.10");

    await act(async () => {
      fireEvent.click(screen.getByTestId("scaled-entry-copy-btn"));
    });
    const maskedSheet = writeText.mock.calls[1][0] as string;
    expect(maskedSheet).toContain("LIMIT BUY 32 sh @ $191.90 (GTC)");
    expect(maskedSheet).toContain("Total Capital: [Hidden]");
    expect(maskedSheet).not.toContain("$10,884.10");

    // Solid museum-editorial craft invariants across DOM and source
    expect(container.querySelector(".al-glass")).toBeNull();
    for (const el of Array.from(container.querySelectorAll("*"))) {
      expect(el.getAttribute("class") ?? "").not.toMatch(/al-glass|backdrop-blur/);
    }

    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/ScaledEntryTrancheCard.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/backdrop-blur/);
  });
});
