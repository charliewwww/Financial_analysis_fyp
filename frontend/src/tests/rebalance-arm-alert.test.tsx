/**
 * Unit & component tests for Cycle 159 Track 159C (123rd Vitest Suite):
 * PortfolioRebalanceCard 1-Click Arm Limit Alert with HKEX Rule 501 Tick-Snap
 *
 * Covers:
 * - 7 pure unit tests for `buildRebalanceAlertPayload`:
 *   HKEX Rule 501 trim ("up") & add ("down") tick snapping across spread bands,
 *   .HK suffix fallback detection, US 2dp rounding in trim/add modes, null/0-share/
 *   non-finite spot/canApply=false guards, and zero dollar-figure privacy guarantee
 *   in alert labels.
 * - 11 component tests for `PortfolioRebalanceCard` (`rebalance-arm-alert-btn`):
 *   Trim <-> Add button label toggle, HKEX trim/add tick-snapped persistence to
 *   `level-alerts-store` (preserving sibling alerts), US trim/add persistence,
 *   `playDeskSound("arm")` cue, single-SVG emerald `<Check />` + "Armed Alert"
 *   (zero literal checkmark) with 2000ms reset, timer cleanup on unmount, clean
 *   reset on holding/mode switch, 0-share & sub-lot disabled guard, `Hide $`
 *   privacy safety, and `print:hidden` / zero `.al-glass` / zero `backdrop-blur`.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildRebalanceAlertPayload,
  computeRebalancePreview,
  PortfolioRebalanceCard,
  REBALANCE_ARM_ALERT_FEEDBACK_MS,
  type RebalanceAlertPreviewInput,
  type RebalanceHoldingInput,
} from "@/components/PortfolioRebalanceCard";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  upsertSingleLevelAlert,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";

function readLevelAlerts(): LevelAlertRule[] {
  const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
  if (!raw) return [];
  return JSON.parse(raw) as LevelAlertRule[];
}

const TENCENT_OFF_TICK: RebalanceHoldingInput = {
  id: "h-0700",
  ticker: "0700.HK",
  shares: 200,
  avgCost: 350,
  spotPrice: 400.05, // HKEX Rule 501 [200, 500) band -> HK$0.20 tick (up: 400.20, down: 400.00)
  currency: "HKD",
  market: "HKEX",
  boardLot: 100,
};

const AIA_OFF_TICK: RebalanceHoldingInput = {
  id: "h-1299",
  ticker: "1299.HK",
  shares: 1_000,
  avgCost: 68,
  spotPrice: 72.03, // HKEX Rule 501 [20, 100) band -> HK$0.05 tick (up: 72.05, down: 72.00)
  currency: "HKD",
  market: "HKEX",
  boardLot: 200,
};

const NVDA_TRIM_HOLDING: RebalanceHoldingInput = {
  id: "h-nvda",
  ticker: "NVDA",
  shares: 100,
  avgCost: 100,
  spotPrice: 150.126, // US 2dp -> $150.13
  currency: "USD",
  market: "US",
  boardLot: null,
};

const NVDA_ADD_HOLDING: RebalanceHoldingInput = {
  id: "h-nvda-add",
  ticker: "NVDA",
  shares: 100,
  avgCost: 100,
  spotPrice: 150.124, // US 2dp -> $150.12
  currency: "USD",
  market: "US",
  boardLot: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  clearAllLevelAlerts();
  resetPersonalRiskProfile();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearAllLevelAlerts();
  resetPersonalRiskProfile();
});

// ── 1. Pure Unit Tests for buildRebalanceAlertPayload (7 tests) ──────────────

describe("buildRebalanceAlertPayload pure unit tests", () => {
  it("snaps HKEX trim spot prices UP onto valid Rule 501 spread ticks with target/above metadata", () => {
    const tencentTrim = computeRebalancePreview({
      holding: TENCENT_OFF_TICK,
      mode: "trim",
      actionShares: 100,
      totalPortfolioEquityDisplay: 450_000,
      fxRate: 7.78,
      displayCurrency: "HKD",
    });

    expect(buildRebalanceAlertPayload(tencentTrim)).toEqual({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      kind: "target",
      direction: "above",
      price: 400.2,
      label: "Rebalance Trim 100 sh (target 8.9% wt)",
    });

    const aiaTrim = computeRebalancePreview({
      holding: AIA_OFF_TICK,
      mode: "trim",
      actionShares: 200,
      totalPortfolioEquityDisplay: 240_000,
      fxRate: 7.78,
      displayCurrency: "HKD",
    });

    expect(buildRebalanceAlertPayload(aiaTrim)).toEqual({
      ticker: "1299.HK",
      currencyPrefix: "HK$",
      kind: "target",
      direction: "above",
      price: 72.05,
      label: "Rebalance Trim 200 sh (target 24.0% wt)",
    });
  });

  it("snaps HKEX add spot prices DOWN onto valid Rule 501 spread ticks with entry/below metadata", () => {
    const tencentAdd = computeRebalancePreview({
      holding: TENCENT_OFF_TICK,
      mode: "add",
      actionShares: 200,
      totalPortfolioEquityDisplay: 450_000,
      fxRate: 7.78,
      displayCurrency: "HKD",
    });

    expect(buildRebalanceAlertPayload(tencentAdd)).toEqual({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      kind: "entry",
      direction: "below",
      price: 400,
      label: "Rebalance Add 200 sh (target 35.6% wt)",
    });

    const aiaAdd = computeRebalancePreview({
      holding: AIA_OFF_TICK,
      mode: "add",
      actionShares: 400,
      totalPortfolioEquityDisplay: 500_000,
      fxRate: 7.78,
      displayCurrency: "HKD",
    });

    expect(buildRebalanceAlertPayload(aiaAdd)).toEqual({
      ticker: "1299.HK",
      currencyPrefix: "HK$",
      kind: "entry",
      direction: "below",
      price: 72,
      label: "Rebalance Add 400 sh (target 20.2% wt)",
    });
  });

  it("detects HKEX via .HK suffix across higher Rule 501 spread bands and keeps exact on-tick prices unchanged", () => {
    const upperBandTrim: RebalanceAlertPreviewInput = {
      ticker: "0700.hk",
      mode: "trim",
      currency: "USD",
      actionShares: 100,
      spotPrice: 500.1, // [500, 1000) band -> HK$0.50 tick -> up: 500.5
      newWeightPct: 14.4,
    };
    expect(buildRebalanceAlertPayload(upperBandTrim)).toEqual({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      kind: "target",
      direction: "above",
      price: 500.5,
      label: "Rebalance Trim 100 sh (target 14.4% wt)",
    });

    const exactTickAdd: RebalanceAlertPreviewInput = {
      ticker: "0700.HK",
      mode: "add",
      currency: "HKD",
      actionShares: 100,
      spotPrice: 500,
      newWeightPct: 22,
    };
    expect(buildRebalanceAlertPayload(exactTickAdd)).toEqual({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      kind: "entry",
      direction: "below",
      price: 500,
      label: "Rebalance Add 100 sh (target 22.0% wt)",
    });
  });

  it("builds US trim alert payloads rounded cleanly to 2 decimal places", () => {
    const usTrim = computeRebalancePreview({
      holding: NVDA_TRIM_HOLDING,
      mode: "trim",
      actionShares: 50,
      totalPortfolioEquityDisplay: 50_000,
      fxRate: 7.78,
      displayCurrency: "USD",
    });

    expect(buildRebalanceAlertPayload(usTrim)).toEqual({
      ticker: "NVDA",
      currencyPrefix: "$",
      kind: "target",
      direction: "above",
      price: 150.13,
      label: "Rebalance Trim 50 sh (target 15.0% wt)",
    });
  });

  it("builds US add alert payloads rounded to 2dp with thousands-formatted share quantities", () => {
    const usAdd: RebalanceAlertPreviewInput = {
      ticker: "nvda",
      mode: "add",
      currency: "USD",
      actionShares: 1_250,
      spotPrice: 150.124,
      newWeightPct: 24.5,
    };

    expect(buildRebalanceAlertPayload(usAdd)).toEqual({
      ticker: "NVDA",
      currencyPrefix: "$",
      kind: "entry",
      direction: "below",
      price: 150.12,
      label: "Rebalance Add 1,250 sh (target 24.5% wt)",
    });
  });

  it("returns null for null sim, 0/negative/non-finite shares, non-positive/non-finite spot, empty ticker, or canApply=false", () => {
    expect(buildRebalanceAlertPayload(null)).toBeNull();

    const base: RebalanceAlertPreviewInput = {
      ticker: "NVDA",
      mode: "trim",
      currency: "USD",
      actionShares: 25,
      spotPrice: 150,
      newWeightPct: 12.5,
    };

    expect(buildRebalanceAlertPayload({ ...base, actionShares: 0 })).toBeNull();
    expect(
      buildRebalanceAlertPayload({ ...base, actionShares: -10 }),
    ).toBeNull();
    expect(
      buildRebalanceAlertPayload({ ...base, actionShares: Number.NaN }),
    ).toBeNull();
    expect(
      buildRebalanceAlertPayload({
        ...base,
        actionShares: Number.POSITIVE_INFINITY,
      }),
    ).toBeNull();
    expect(buildRebalanceAlertPayload({ ...base, spotPrice: 0 })).toBeNull();
    expect(buildRebalanceAlertPayload({ ...base, spotPrice: -42 })).toBeNull();
    expect(
      buildRebalanceAlertPayload({ ...base, spotPrice: Number.NaN }),
    ).toBeNull();
    expect(
      buildRebalanceAlertPayload({
        ...base,
        spotPrice: Number.POSITIVE_INFINITY,
      }),
    ).toBeNull();
    expect(buildRebalanceAlertPayload({ ...base, ticker: "   " })).toBeNull();
    expect(
      buildRebalanceAlertPayload({ ...base, canApply: false }),
    ).toBeNull();
  });

  it("enforces zero dollar-figure privacy guarantee inside generated alert labels across HKEX and US modes", () => {
    const previews = [
      computeRebalancePreview({
        holding: TENCENT_OFF_TICK,
        mode: "trim",
        actionShares: 100,
        totalPortfolioEquityDisplay: 450_000,
        fxRate: 7.78,
        displayCurrency: "HKD",
      }),
      computeRebalancePreview({
        holding: TENCENT_OFF_TICK,
        mode: "add",
        actionShares: 200,
        totalPortfolioEquityDisplay: 450_000,
        fxRate: 7.78,
        displayCurrency: "HKD",
      }),
      computeRebalancePreview({
        holding: NVDA_TRIM_HOLDING,
        mode: "trim",
        actionShares: 50,
        totalPortfolioEquityDisplay: 50_000,
        fxRate: 7.78,
        displayCurrency: "USD",
      }),
      computeRebalancePreview({
        holding: NVDA_ADD_HOLDING,
        mode: "add",
        actionShares: 20,
        totalPortfolioEquityDisplay: 50_000,
        fxRate: 7.78,
        displayCurrency: "USD",
      }),
    ];

    for (const preview of previews) {
      const payload = buildRebalanceAlertPayload(preview);
      expect(payload).not.toBeNull();
      expect(payload!.label).not.toContain("$");
      expect(payload!.label).not.toContain("HK$");
      expect(payload!.label).not.toContain("40,000");
      expect(payload!.label).not.toContain("80,000");
      expect(payload!.label).not.toContain("7,506");
      expect(payload!.label).not.toContain("5,005");
      expect(payload!.label).toMatch(
        /^Rebalance (Trim|Add) [\d,]+ sh \(target \d+\.\d% wt\)$/,
      );
    }
  });
});

// ── 2. Component Tests for PortfolioRebalanceCard 1-Click Arm Alert (11 tests)

describe("PortfolioRebalanceCard 1-click Arm Limit Alert component", () => {
  it("renders Arm Trim Alert in trim mode and switches to Arm Add Alert in add mode beside Copy & Save Note CTAs", () => {
    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_OFF_TICK, NVDA_TRIM_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const copyBtn = screen.getByTestId("rebalance-copy-order-btn");
    const saveNoteBtn = screen.getByTestId("rebalance-save-note-btn");
    const armBtn = screen.getByTestId("rebalance-arm-alert-btn");
    const applyBtn = screen.getByTestId("rebalance-apply-btn");

    expect(copyBtn.nextElementSibling).toBe(saveNoteBtn);
    expect(saveNoteBtn.nextElementSibling).toBe(armBtn);
    expect(armBtn.nextElementSibling).toBe(applyBtn);

    expect(armBtn).not.toBeDisabled();
    expect(armBtn).toHaveTextContent("Arm Trim Alert");
    expect(armBtn).toHaveAttribute("data-armed", "false");
    expect(armBtn.querySelectorAll("svg")).toHaveLength(1);

    // Switch to Add mode -> label updates cleanly to Arm Add Alert
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    expect(armBtn).toHaveTextContent("Arm Add Alert");

    // Switch back to Trim mode -> label restores to Arm Trim Alert
    fireEvent.click(screen.getByTestId("rebalance-mode-trim"));
    expect(armBtn).toHaveTextContent("Arm Trim Alert");
  });

  it("arms the exact HKEX Rule 501 up-snapped trim alert for 0700.HK inside level-alerts-store", () => {
    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_OFF_TICK]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    fireEvent.click(screen.getByTestId("rebalance-arm-alert-btn"));

    const alerts = readLevelAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      id: "0700.HK:rebalance-trim",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      kind: "target",
      direction: "above",
      price: 400.2,
      label: "Rebalance Trim 100 sh (target 8.9% wt)",
      armedSpot: 400.05,
    });
  });

  it("arms the exact HKEX Rule 501 down-snapped add alert for 0700.HK while preserving existing sibling alerts", () => {
    // Seed an existing stop alert on 0700.HK to verify upsertSingleLevelAlert does not erase it
    upsertSingleLevelAlert({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      kind: "stop",
      label: "Hard Stop",
      price: 360,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 400.05,
    });

    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_OFF_TICK]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "200" },
    });
    fireEvent.click(screen.getByTestId("rebalance-arm-alert-btn"));

    const alerts = readLevelAlerts();
    expect(alerts).toHaveLength(2);
    const rebalanceAddAlert = alerts.find(
      (rule) => rule.id === "0700.HK:rebalance-add",
    );
    const existingStop = alerts.find((rule) => rule.id === "0700.HK:stop");

    expect(rebalanceAddAlert).toMatchObject({
      id: "0700.HK:rebalance-add",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      kind: "entry",
      direction: "below",
      price: 400,
      label: "Rebalance Add 200 sh (target 35.6% wt)",
      armedSpot: 400.05,
    });
    expect(existingStop).toMatchObject({
      id: "0700.HK:stop",
      price: 360,
    });
  });

  it("arms exact 2dp US Trim and Add alerts for NVDA inside level-alerts-store", () => {
    const { rerender } = render(
      <PortfolioRebalanceCard
        holdings={[NVDA_TRIM_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={0}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    fireEvent.click(screen.getByTestId("rebalance-preset-trim-50"));
    fireEvent.click(screen.getByTestId("rebalance-arm-alert-btn"));

    let alerts = readLevelAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      id: "NVDA:rebalance-trim",
      ticker: "NVDA",
      currencyPrefix: "$",
      kind: "target",
      direction: "above",
      price: 150.13,
      label: "Rebalance Trim 50 sh (target 15.0% wt)",
      armedSpot: 150.13,
    });

    // Switch to Add mode with $150.124 spot -> $150.12 entry below alert
    rerender(
      <PortfolioRebalanceCard
        holdings={[NVDA_ADD_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={0}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "20" },
    });
    fireEvent.click(screen.getByTestId("rebalance-arm-alert-btn"));

    alerts = readLevelAlerts();
    expect(alerts).toHaveLength(2);
    const usAddAlert = alerts.find((rule) => rule.id === "NVDA:rebalance-add");
    expect(usAddAlert).toMatchObject({
      id: "NVDA:rebalance-add",
      ticker: "NVDA",
      currencyPrefix: "$",
      kind: "entry",
      direction: "below",
      price: 150.12,
      label: "Rebalance Add 20 sh (target 36.0% wt)",
      armedSpot: 150.12,
    });
  });

  it("fires playDeskSound('arm') when arming a rebalance limit alert", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioRebalanceCard
        holdings={[NVDA_TRIM_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={0}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    fireEvent.click(screen.getByTestId("rebalance-arm-alert-btn"));
    expect(soundSpy).toHaveBeenCalledWith("arm");
    expect(soundSpy).toHaveBeenCalledTimes(1);
  });

  it("flips to single-SVG emerald <Check /> + Armed Alert (zero literal checkmark) and resets after 2000ms", () => {
    vi.useFakeTimers();

    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_OFF_TICK]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const armBtn = screen.getByTestId("rebalance-arm-alert-btn");
    fireEvent.click(armBtn);

    expect(armBtn).toHaveTextContent("Armed Alert");
    expect(armBtn).toHaveAttribute("data-armed", "true");
    expect(armBtn.textContent).not.toContain("\u2713");
    expect(armBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(armBtn.className).toContain("border-emerald-300");
    expect(armBtn.className).toContain("dark:border-emerald-700");
    expect(armBtn.className).toContain("bg-emerald-50");
    expect(armBtn.className).toContain("text-emerald-700");
    expect(armBtn.className).toContain("dark:bg-[#0d241b]");
    expect(armBtn.className).toContain("dark:text-emerald-300");

    // Still emerald Armed Alert just before 2000ms
    act(() => {
      vi.advanceTimersByTime(REBALANCE_ARM_ALERT_FEEDBACK_MS - 100);
    });
    expect(armBtn).toHaveTextContent("Armed Alert");
    expect(armBtn).toHaveAttribute("data-armed", "true");

    // Resets cleanly after 2000ms
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(armBtn).toHaveTextContent("Arm Trim Alert");
    expect(armBtn).toHaveAttribute("data-armed", "false");
    expect(armBtn.querySelectorAll("svg")).toHaveLength(1);
  });

  it("cleans up the 2000ms arm feedback timer safely on unmount", () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    const { unmount } = render(
      <PortfolioRebalanceCard
        holdings={[NVDA_TRIM_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={0}
        totalPortfolioEquityDisplay={50_000}
        fxRate={7.78}
        displayCurrency="USD"
      />,
    );

    fireEvent.click(screen.getByTestId("rebalance-arm-alert-btn"));
    expect(screen.getByTestId("rebalance-arm-alert-btn")).toHaveTextContent(
      "Armed Alert",
    );

    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();

    // Advancing past feedback timer after unmount throws no errors
    act(() => {
      vi.advanceTimersByTime(REBALANCE_ARM_ALERT_FEEDBACK_MS + 500);
    });
  });

  it("resets Armed Alert state cleanly when switching holding or toggling Trim/Add mode", () => {
    vi.useFakeTimers();

    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_OFF_TICK, NVDA_TRIM_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const armBtn = screen.getByTestId("rebalance-arm-alert-btn");

    // Arm on 0700.HK Trim -> immediately switch to NVDA -> resets without waiting 2s
    fireEvent.click(armBtn);
    expect(armBtn).toHaveTextContent("Armed Alert");
    expect(armBtn).toHaveAttribute("data-armed", "true");

    fireEvent.click(screen.getByTestId("rebalance-holding-NVDA"));
    expect(armBtn).toHaveTextContent("Arm Trim Alert");
    expect(armBtn).toHaveAttribute("data-armed", "false");

    // Arm on NVDA Trim -> immediately switch to Add mode -> resets to Arm Add Alert
    fireEvent.click(armBtn);
    expect(armBtn).toHaveTextContent("Armed Alert");
    expect(armBtn).toHaveAttribute("data-armed", "true");

    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    expect(armBtn).toHaveTextContent("Arm Add Alert");
    expect(armBtn).toHaveAttribute("data-armed", "false");
  });

  it("disables the arm alert button at 0 simulated shares (and sub-1-lot HKEX add) with zero store writes or sound cues", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_OFF_TICK]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const armBtn = screen.getByTestId("rebalance-arm-alert-btn");

    // 0 shares in Trim mode disables button
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "0" },
    });
    expect(armBtn).toBeDisabled();
    fireEvent.click(armBtn);
    expect(readLevelAlerts()).toHaveLength(0);
    expect(soundSpy).not.toHaveBeenCalledWith("arm");

    // Sub-1-lot HKEX Add (50 sh < 100-sh board lot -> snaps down to 0 sh) disables button
    fireEvent.click(screen.getByTestId("rebalance-mode-add"));
    fireEvent.change(screen.getByTestId("rebalance-shares-input"), {
      target: { value: "50" },
    });
    expect(armBtn).toBeDisabled();
    fireEvent.click(armBtn);
    expect(readLevelAlerts()).toHaveLength(0);
    expect(soundSpy).not.toHaveBeenCalledWith("arm");
  });

  it("remains privacy-safe under Hide $ mask while persisting clean share-and-weight-only alert labels", () => {
    render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_OFF_TICK]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    // Enable Hide $ privacy mask
    fireEvent.click(screen.getByTestId("rebalance-privacy-toggle-btn"));
    expect(screen.getByTestId("rebalance-kpi-cash")).toHaveTextContent("••••");

    const armBtn = screen.getByTestId("rebalance-arm-alert-btn");
    fireEvent.click(armBtn);

    const alerts = readLevelAlerts();
    expect(alerts).toHaveLength(1);
    expect(alerts[0].label).toBe("Rebalance Trim 100 sh (target 8.9% wt)");
    expect(alerts[0].label).not.toContain("$");
    expect(alerts[0].label).not.toContain("HK$");
    expect(alerts[0].label).not.toContain("40,000");
    expect(alerts[0].label).not.toContain("5,005");
    expect(armBtn.textContent).toBe("Armed Alert");
    expect(armBtn.getAttribute("title")).not.toContain("40,000");
    expect(armBtn.getAttribute("title")).not.toContain("5,005");
  });

  it("carries print:hidden, mobile-safe flex-wrap container, and enforces zero .al-glass / zero backdrop-blur", () => {
    const { container } = render(
      <PortfolioRebalanceCard
        holdings={[TENCENT_OFF_TICK, NVDA_TRIM_HOLDING]}
        idleCashUsd={12_000}
        idleCashHkd={120_000}
        totalPortfolioEquityDisplay={450_000}
        fxRate={7.78}
        displayCurrency="HKD"
      />,
    );

    const card = screen.getByTestId("portfolio-rebalance-card");
    const armBtn = screen.getByTestId("rebalance-arm-alert-btn");

    // Check default state and armed state classes
    expect(armBtn).toHaveClass("al-print-hide", "print:hidden");
    expect(armBtn.parentElement?.className).toContain("min-w-0");
    expect(armBtn.parentElement?.className).toContain("max-w-full");
    expect(armBtn.parentElement?.className).toContain("flex-wrap");

    fireEvent.click(armBtn);
    expect(armBtn).toHaveClass("al-print-hide", "print:hidden");

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");
    expect(card.textContent).not.toContain("\u2713");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/PortfolioRebalanceCard.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    expect(source).not.toContain("\u2713");
  });
});
