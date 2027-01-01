/**
 * Unit & component tests for Cycle 164 Track 164B (136th Vitest suite):
 * `PersonalRiskDefaultsCard` Interactive Custom Stop-Loss Width Sizing Preview
 * (`CUSTOM_STOP_QUICK_PRESETS` + `computeSingleStopSizingRow` + live custom stop strip)
 */

import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CUSTOM_STOP_QUICK_PRESETS,
  PersonalRiskDefaultsCard,
  computeSingleStopSizingRow,
  type SingleStopSizingResult,
} from "@/components/PersonalRiskDefaultsCard";
import * as deskAudio from "@/lib/desk-audio";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
});

afterEach(() => {
  cleanup();
  resetPersonalRiskProfile();
  vi.restoreAllMocks();
});

// ── Part 1: Pure Single-Stop Sizing Helper (7 tests) ─────────────────────────

describe("computeSingleStopSizingRow & CUSTOM_STOP_QUICK_PRESETS", () => {
  it("exports CUSTOM_STOP_QUICK_PRESETS [4, 6, 12, 15] and clamps tight 4% stop at 20% single-name cap", () => {
    expect(CUSTOM_STOP_QUICK_PRESETS).toEqual([4, 6, 12, 15]);

    // $25,000 × 1.0% = $250 risk; 4% stop -> raw $6,250 (25.0%), clamped to 20% cap ($5,000)
    const usRow: SingleStopSizingResult | null = computeSingleStopSizingRow({
      accountSize: 25_000,
      riskPct: 1.0,
      maxSingleNameCapPct: 20,
      stopPct: 4,
    });
    expect(usRow).toEqual({
      stopPct: 4,
      rawPositionSize: 6_250,
      cappedPositionSize: 5_000,
      isCapClamped: true,
      allocationPct: 20,
    });

    // HK$250,000 × 1.0% = HK$2,500 risk; 4% stop -> raw HK$62,500, clamped to HK$50,000 (20%)
    const hkRow = computeSingleStopSizingRow({
      accountSize: 250_000,
      riskPct: 1.0,
      maxSingleNameCapPct: 20,
      stopPct: 4,
    });
    expect(hkRow).toEqual({
      stopPct: 4,
      rawPositionSize: 62_500,
      cappedPositionSize: 50_000,
      isCapClamped: true,
      allocationPct: 20,
    });
  });

  it("computes exact 6% stop-loss sizing within cap without clamping", () => {
    // $60,000 × 1.5% = $900 risk -> 6% stop = $15,000 (25.0% <= 30% cap)
    const usRow = computeSingleStopSizingRow({
      accountSize: 60_000,
      riskPct: 1.5,
      maxSingleNameCapPct: 30,
      stopPct: 6,
    });
    expect(usRow).toEqual({
      stopPct: 6,
      rawPositionSize: 15_000,
      cappedPositionSize: 15_000,
      isCapClamped: false,
      allocationPct: 25,
    });

    // $25,000 × 1.0% = $250 risk -> 6% stop = $4,166.666... (16.666...% <= 30% cap)
    const defaultUs = computeSingleStopSizingRow({
      accountSize: 25_000,
      riskPct: 1.0,
      maxSingleNameCapPct: 30,
      stopPct: 6,
    });
    expect(defaultUs).not.toBeNull();
    expect(defaultUs!.stopPct).toBe(6);
    expect(defaultUs!.rawPositionSize).toBeCloseTo(4_166.6667, 3);
    expect(defaultUs!.cappedPositionSize).toBeCloseTo(4_166.6667, 3);
    expect(defaultUs!.isCapClamped).toBe(false);
    expect(defaultUs!.allocationPct).toBeCloseTo(16.6667, 3);
  });

  it("computes exact wide-stop sizing for 12% and 15% stops across US and HKEX accounts", () => {
    // $25,000 × 1.5% = $375 risk -> 12% stop = $3,125 (12.5%), 15% stop = $2,500 (10.0%)
    const stop12 = computeSingleStopSizingRow({
      accountSize: 25_000,
      riskPct: 1.5,
      maxSingleNameCapPct: 30,
      stopPct: 12,
    });
    expect(stop12).toEqual({
      stopPct: 12,
      rawPositionSize: 3_125,
      cappedPositionSize: 3_125,
      isCapClamped: false,
      allocationPct: 12.5,
    });

    const stop15 = computeSingleStopSizingRow({
      accountSize: 25_000,
      riskPct: 1.5,
      maxSingleNameCapPct: 30,
      stopPct: 15,
    });
    expect(stop15).toEqual({
      stopPct: 15,
      rawPositionSize: 2_500,
      cappedPositionSize: 2_500,
      isCapClamped: false,
      allocationPct: 10,
    });

    // HK$250,000 × 1.5% = HK$3,750 risk -> 15% stop = HK$25,000 (10.0%)
    const hkStop15 = computeSingleStopSizingRow({
      accountSize: 250_000,
      riskPct: 1.5,
      maxSingleNameCapPct: 30,
      stopPct: 15,
    });
    expect(hkStop15).toEqual({
      stopPct: 15,
      rawPositionSize: 25_000,
      cappedPositionSize: 25_000,
      isCapClamped: false,
      allocationPct: 10,
    });
  });

  it("computes exact decimal 6.5% stop sizing both within cap and when clamped by single-name cap", () => {
    // $65,000 × 1.0% = $650 risk -> 6.5% stop = $10,000 (15.3846...% <= 30% cap)
    const uncapped = computeSingleStopSizingRow({
      accountSize: 65_000,
      riskPct: 1.0,
      maxSingleNameCapPct: 30,
      stopPct: 6.5,
    });
    expect(uncapped).not.toBeNull();
    expect(uncapped!.stopPct).toBe(6.5);
    expect(uncapped!.rawPositionSize).toBeCloseTo(10_000, 6);
    expect(uncapped!.cappedPositionSize).toBeCloseTo(10_000, 6);
    expect(uncapped!.isCapClamped).toBe(false);
    expect(uncapped!.allocationPct).toBeCloseTo((10_000 / 65_000) * 100, 6);

    // $65,000 × 2.0% = $1,300 risk -> 6.5% stop = raw $20,000 (30.77%), clamped to 20% ($13,000)
    const clamped = computeSingleStopSizingRow({
      accountSize: 65_000,
      riskPct: 2.0,
      maxSingleNameCapPct: 20,
      stopPct: 6.5,
    });
    expect(clamped).not.toBeNull();
    expect(clamped!.rawPositionSize).toBeCloseTo(20_000, 6);
    expect(clamped!.cappedPositionSize).toBe(13_000);
    expect(clamped!.isCapClamped).toBe(true);
    expect(clamped!.allocationPct).toBe(20);
  });

  it("accepts inclusive 1% and 50% stop endpoints and avoids false clamping on exact IEEE-754 cap boundaries", () => {
    const tightMin = computeSingleStopSizingRow({
      accountSize: 50_000,
      riskPct: 1.0,
      maxSingleNameCapPct: 25,
      stopPct: 1,
    });
    expect(tightMin).toEqual({
      stopPct: 1,
      rawPositionSize: 50_000,
      cappedPositionSize: 12_500,
      isCapClamped: true,
      allocationPct: 25,
    });

    const wideMax = computeSingleStopSizingRow({
      accountSize: 50_000,
      riskPct: 1.0,
      maxSingleNameCapPct: 25,
      stopPct: 50,
    });
    expect(wideMax).toEqual({
      stopPct: 50,
      rawPositionSize: 1_000,
      cappedPositionSize: 1_000,
      isCapClamped: false,
      allocationPct: 2,
    });

    // Exact boundary: 1.4% risk / 7% stop = 20% exact cap -> NOT clamped
    const exactBoundary = computeSingleStopSizingRow({
      accountSize: 100_000,
      riskPct: 1.4,
      maxSingleNameCapPct: 20,
      stopPct: 7,
    });
    expect(exactBoundary).not.toBeNull();
    expect(exactBoundary!.isCapClamped).toBe(false);
    expect(exactBoundary!.cappedPositionSize).toBeCloseTo(20_000, 6);
    expect(exactBoundary!.allocationPct).toBeCloseTo(20, 6);
  });

  it("returns null for out-of-range and non-finite stop widths (0, -5, 0.5, 50.1, NaN, Infinity)", () => {
    for (const invalidStop of [
      0,
      -5,
      0.5,
      0.99,
      50.1,
      100,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      expect(
        computeSingleStopSizingRow({
          accountSize: 25_000,
          riskPct: 1.0,
          maxSingleNameCapPct: 30,
          stopPct: invalidStop,
        }),
      ).toBeNull();
    }
  });

  it("guards zero, negative, and non-finite account size, risk %, and 0% cap without NaN or Infinity", () => {
    const zeroAccount = computeSingleStopSizingRow({
      accountSize: 0,
      riskPct: 1.0,
      maxSingleNameCapPct: 30,
      stopPct: 6,
    });
    expect(zeroAccount).toEqual({
      stopPct: 6,
      rawPositionSize: 0,
      cappedPositionSize: 0,
      isCapClamped: false,
      allocationPct: 0,
    });

    const zeroRisk = computeSingleStopSizingRow({
      accountSize: 25_000,
      riskPct: 0,
      maxSingleNameCapPct: 30,
      stopPct: 6,
    });
    expect(zeroRisk).toEqual({
      stopPct: 6,
      rawPositionSize: 0,
      cappedPositionSize: 0,
      isCapClamped: false,
      allocationPct: 0,
    });

    const invalidInputs = computeSingleStopSizingRow({
      accountSize: -10_000,
      riskPct: Number.NaN,
      maxSingleNameCapPct: Number.POSITIVE_INFINITY,
      stopPct: 12,
    });
    expect(invalidInputs).toEqual({
      stopPct: 12,
      rawPositionSize: 0,
      cappedPositionSize: 0,
      isCapClamped: false,
      allocationPct: 0,
    });

    const zeroCap = computeSingleStopSizingRow({
      accountSize: 25_000,
      riskPct: 1.0,
      maxSingleNameCapPct: 0,
      stopPct: 4,
    });
    expect(zeroCap).toEqual({
      stopPct: 4,
      rawPositionSize: 6_250,
      cappedPositionSize: 0,
      isCapClamped: true,
      allocationPct: 0,
    });
  });
});

// ── Part 2: PersonalRiskDefaultsCard Custom Stop-Width Preview Strip (11 tests)

describe("PersonalRiskDefaultsCard — Interactive Custom Stop-Width Preview Strip", () => {
  it("renders risk-matrix-custom-stop-strip below the US/HKEX 5/8/10% grid in collapsed idle state initially", () => {
    render(<PersonalRiskDefaultsCard />);

    const matrix = screen.getByTestId("risk-profile-sizing-matrix");
    const hkCol = screen.getByTestId("risk-matrix-hk-column");
    const strip = within(matrix).getByTestId("risk-matrix-custom-stop-strip");

    // Placed directly below the 2-column 5/8/10% desk grid inside risk-profile-sizing-matrix
    expect(
      Boolean(
        hkCol.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    expect(strip).toHaveTextContent("Custom Stop %:");

    // All 4 quick presets start inactive
    for (const preset of CUSTOM_STOP_QUICK_PRESETS) {
      const btn = within(strip).getByTestId(
        `risk-matrix-custom-stop-preset-${preset}`,
      );
      expect(btn).toHaveTextContent(`${preset}%`);
      expect(btn).toHaveAttribute("aria-pressed", "false");
      expect(btn).toHaveAttribute("data-active", "false");
    }

    // Input starts empty with exact accessibility attributes
    const input = within(strip).getByTestId(
      "risk-matrix-custom-stop-input",
    ) as HTMLInputElement;
    expect(input.type).toBe("number");
    expect(input.min).toBe("1");
    expect(input.max).toBe("50");
    expect(input.step).toBe("0.5");
    expect(input.placeholder).toBe("e.g. 6.5");
    expect(input).toHaveAttribute(
      "aria-label",
      "Custom stop-loss width percentage",
    );
    expect(input.value).toBe("");

    // Idle state: no results bar, no validation hint, no Clear button
    expect(
      screen.queryByTestId("risk-matrix-custom-stop-results"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("risk-matrix-custom-stop-hint"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("risk-matrix-custom-stop-clear"),
    ).not.toBeInTheDocument();
  });

  it("clicking 4% preset applies brushed-gold active tokens, populates input, renders exact US & HKEX sizes, and shows Cap clamped badges on 20% cap", () => {
    savePersonalRiskProfile({
      usAccountUsd: 25_000,
      hkAccountHkd: 250_000,
      defaultRiskPct: 1.0,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR",
    });

    render(<PersonalRiskDefaultsCard />);

    const preset4 = screen.getByTestId("risk-matrix-custom-stop-preset-4");
    fireEvent.click(preset4);

    // Solid Light/Dark brushed-gold active styling
    expect(preset4).toHaveAttribute("aria-pressed", "true");
    expect(preset4).toHaveAttribute("data-active", "true");
    expect(preset4).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );

    const input = screen.getByTestId(
      "risk-matrix-custom-stop-input",
    ) as HTMLInputElement;
    expect(input.value).toBe("4");

    // Live results bar rendered for both US & HKEX with Cap clamped badges
    expect(
      screen.getByTestId("risk-matrix-custom-stop-results"),
    ).toBeInTheDocument();

    const usTile = screen.getByTestId("risk-matrix-custom-us");
    expect(usTile).toHaveTextContent("4% Stop");
    expect(usTile).toHaveTextContent("$5,000");
    expect(usTile).toHaveTextContent("(20.0%)");
    expect(
      within(usTile).getByTestId("risk-matrix-custom-us-clamped"),
    ).toHaveTextContent("Cap clamped");

    const hkTile = screen.getByTestId("risk-matrix-custom-hk");
    expect(hkTile).toHaveTextContent("4% Stop");
    expect(hkTile).toHaveTextContent("HK$50,000");
    expect(hkTile).toHaveTextContent("(20.0%)");
    expect(
      within(hkTile).getByTestId("risk-matrix-custom-hk-clamped"),
    ).toHaveTextContent("Cap clamped");
  });

  it("clicking 6%, 12%, and 15% presets switches brushed-gold active state and displays exact unclamped US & HKEX deployable sizes", () => {
    savePersonalRiskProfile({
      usAccountUsd: 25_000,
      hkAccountHkd: 250_000,
      defaultRiskPct: 1.5,
      maxSingleNameCapPct: 30,
      preferredBroker: "Futu / Moomoo",
    });

    render(<PersonalRiskDefaultsCard />);

    const input = screen.getByTestId(
      "risk-matrix-custom-stop-input",
    ) as HTMLInputElement;

    // 6% stop: $375 / 0.06 = $6,250 (25.0%), HK$3,750 / 0.06 = HK$62,500 (25.0%)
    const preset6 = screen.getByTestId("risk-matrix-custom-stop-preset-6");
    fireEvent.click(preset6);
    expect(preset6).toHaveAttribute("aria-pressed", "true");
    expect(input.value).toBe("6");
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "6% Stop",
    );
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "$6,250",
    );
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "(25.0%)",
    );
    expect(screen.getByTestId("risk-matrix-custom-hk")).toHaveTextContent(
      "HK$62,500",
    );
    expect(
      screen.queryByTestId("risk-matrix-custom-us-clamped"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("risk-matrix-custom-hk-clamped"),
    ).not.toBeInTheDocument();

    // 12% stop: $375 / 0.12 = $3,125 (12.5%), HK$31,250 (12.5%)
    const preset12 = screen.getByTestId("risk-matrix-custom-stop-preset-12");
    fireEvent.click(preset12);
    expect(preset6).toHaveAttribute("aria-pressed", "false");
    expect(preset12).toHaveAttribute("aria-pressed", "true");
    expect(input.value).toBe("12");
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "12% Stop",
    );
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "$3,125",
    );
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "(12.5%)",
    );
    expect(screen.getByTestId("risk-matrix-custom-hk")).toHaveTextContent(
      "HK$31,250",
    );

    // 15% stop: $375 / 0.15 = $2,500 (10.0%), HK$25,000 (10.0%)
    const preset15 = screen.getByTestId("risk-matrix-custom-stop-preset-15");
    fireEvent.click(preset15);
    expect(preset12).toHaveAttribute("aria-pressed", "false");
    expect(preset15).toHaveAttribute("aria-pressed", "true");
    expect(input.value).toBe("15");
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "15% Stop",
    );
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "$2,500",
    );
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "(10.0%)",
    );
    expect(screen.getByTestId("risk-matrix-custom-hk")).toHaveTextContent(
      "HK$25,000",
    );
  });

  it("plays desk tick sound on custom stop preset change and stays silent on redundant already-active click", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<PersonalRiskDefaultsCard />);

    const preset6 = screen.getByTestId("risk-matrix-custom-stop-preset-6");
    const preset12 = screen.getByTestId("risk-matrix-custom-stop-preset-12");

    // First click on 6% -> plays "tick"
    fireEvent.click(preset6);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenLastCalledWith("tick");

    // Redundant click on already-active 6% -> strictly silent
    fireEvent.click(preset6);
    expect(playSpy).toHaveBeenCalledTimes(1);

    // Switch to 12% -> plays "tick"
    fireEvent.click(preset12);
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(playSpy).toHaveBeenLastCalledWith("tick");

    // Redundant click on already-active 12% -> strictly silent
    fireEvent.click(preset12);
    expect(playSpy).toHaveBeenCalledTimes(2);
  });

  it("typing custom decimal 6.5 updates both US and HKEX desks live and reveals Clear button", () => {
    render(<PersonalRiskDefaultsCard />);

    const input = screen.getByTestId("risk-matrix-custom-stop-input");
    fireEvent.change(input, { target: { value: "6.5" } });

    // Default $25,000 / HK$250,000 @ 1.0% risk -> 6.5% stop = $3,846.15 / HK$38,461.54 (15.4%)
    const usTile = screen.getByTestId("risk-matrix-custom-us");
    const hkTile = screen.getByTestId("risk-matrix-custom-hk");
    expect(usTile).toHaveTextContent("6.5% Stop");
    expect(usTile).toHaveTextContent("$3,846.15");
    expect(usTile).toHaveTextContent("(15.4%)");
    expect(hkTile).toHaveTextContent("6.5% Stop");
    expect(hkTile).toHaveTextContent("HK$38,461.54");
    expect(hkTile).toHaveTextContent("(15.4%)");

    // No quick preset is active for 6.5%
    for (const preset of CUSTOM_STOP_QUICK_PRESETS) {
      expect(
        screen.getByTestId(`risk-matrix-custom-stop-preset-${preset}`),
      ).toHaveAttribute("aria-pressed", "false");
    }

    expect(
      screen.getByTestId("risk-matrix-custom-stop-clear"),
    ).toBeInTheDocument();
  });

  it("displays muted validation hint and hides results for out-of-range inputs (60, 0.5, 0, -5)", () => {
    render(<PersonalRiskDefaultsCard />);

    const input = screen.getByTestId("risk-matrix-custom-stop-input");

    for (const badValue of ["60", "0.5", "0", "-5"]) {
      fireEvent.change(input, { target: { value: badValue } });

      expect(
        screen.queryByTestId("risk-matrix-custom-stop-results"),
      ).not.toBeInTheDocument();
      const hint = screen.getByTestId("risk-matrix-custom-stop-hint");
      expect(hint).toHaveTextContent("Enter a stop width between 1% and 50%");
      expect(
        screen.getByTestId("risk-matrix-custom-stop-clear"),
      ).toBeInTheDocument();
    }
  });

  it("Clear button resets custom input, hides results and Clear button, clears preset active state, and plays tick", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<PersonalRiskDefaultsCard />);

    const preset4 = screen.getByTestId("risk-matrix-custom-stop-preset-4");
    fireEvent.click(preset4);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(
      screen.getByTestId("risk-matrix-custom-stop-results"),
    ).toBeInTheDocument();

    const clearBtn = screen.getByTestId("risk-matrix-custom-stop-clear");
    fireEvent.click(clearBtn);

    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(playSpy).toHaveBeenLastCalledWith("tick");
    expect(
      (screen.getByTestId("risk-matrix-custom-stop-input") as HTMLInputElement)
        .value,
    ).toBe("");
    expect(preset4).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.queryByTestId("risk-matrix-custom-stop-results"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("risk-matrix-custom-stop-hint"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("risk-matrix-custom-stop-clear"),
    ).not.toBeInTheDocument();
  });

  it("recalculates custom stop preview live when changing defaultRiskPct", () => {
    render(<PersonalRiskDefaultsCard />);

    // Default $25,000 / HK$250,000 @ 1.0% risk, 30% cap -> 4% stop = $6,250 / HK$62,500 (25.0%, unclamped)
    fireEvent.click(screen.getByTestId("risk-matrix-custom-stop-preset-4"));
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "$6,250",
    );
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "(25.0%)",
    );
    expect(
      screen.queryByTestId("risk-matrix-custom-us-clamped"),
    ).not.toBeInTheDocument();

    // Bump risk to 1.5% -> raw $9,375 (37.5%) clamps at 30% cap ($7,500 / HK$75,000)
    fireEvent.click(screen.getByTestId("risk-profile-risk-1.5"));
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "$7,500",
    );
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "(30.0%)",
    );
    expect(
      screen.getByTestId("risk-matrix-custom-us-clamped"),
    ).toHaveTextContent("Cap clamped");
    expect(screen.getByTestId("risk-matrix-custom-hk")).toHaveTextContent(
      "HK$75,000",
    );
    expect(
      screen.getByTestId("risk-matrix-custom-hk-clamped"),
    ).toHaveTextContent("Cap clamped");

    // Lower risk to 0.5% -> $125 / 0.04 = $3,125 (12.5%, unclamped)
    fireEvent.click(screen.getByTestId("risk-profile-risk-0.5"));
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "$3,125",
    );
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "(12.5%)",
    );
    expect(
      screen.queryByTestId("risk-matrix-custom-us-clamped"),
    ).not.toBeInTheDocument();
  });

  it("recalculates custom stop preview and Cap clamped badges live when changing maxSingleNameCapPct", () => {
    render(<PersonalRiskDefaultsCard />);

    // Default 1.0% risk, 30% cap -> 4% stop = $6,250 (25.0%), NOT clamped
    fireEvent.click(screen.getByTestId("risk-matrix-custom-stop-preset-4"));
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "$6,250",
    );
    expect(
      screen.queryByTestId("risk-matrix-custom-us-clamped"),
    ).not.toBeInTheDocument();

    // Tighten cap to 20% Strict -> clamps immediately to $5,000 / HK$50,000 (20.0%)
    fireEvent.click(screen.getByTestId("risk-profile-cap-20"));
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "$5,000",
    );
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "(20.0%)",
    );
    expect(
      screen.getByTestId("risk-matrix-custom-us-clamped"),
    ).toHaveTextContent("Cap clamped");
    expect(screen.getByTestId("risk-matrix-custom-hk")).toHaveTextContent(
      "HK$50,000",
    );
    expect(
      screen.getByTestId("risk-matrix-custom-hk-clamped"),
    ).toHaveTextContent("Cap clamped");

    // Raise cap to 25% Disciplined -> exact 25% boundary -> $6,250 / HK$62,500 unclamped
    fireEvent.click(screen.getByTestId("risk-profile-cap-25"));
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "$6,250",
    );
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "(25.0%)",
    );
    expect(
      screen.queryByTestId("risk-matrix-custom-us-clamped"),
    ).not.toBeInTheDocument();
  });

  it("honors Hide $ privacy mask across custom stop preview (••••, zero $ or HK$ leaks in DOM or tooltips) while preserving % weights and Cap clamped", () => {
    savePersonalRiskProfile({
      usAccountUsd: 50_000,
      hkAccountHkd: 500_000,
      defaultRiskPct: 1.5,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR",
    });

    render(<PersonalRiskDefaultsCard />);

    // Select 4% stop -> clamped at 20% ($10,000 / HK$100,000)
    fireEvent.click(screen.getByTestId("risk-matrix-custom-stop-preset-4"));
    const strip = screen.getByTestId("risk-matrix-custom-stop-strip");
    expect(strip).toHaveTextContent("$10,000");
    expect(strip).toHaveTextContent("HK$100,000");

    // Turn Hide $ ON
    fireEvent.click(screen.getByTestId("risk-profile-privacy-btn"));

    // Zero raw $ or HK$ figures anywhere inside risk-matrix-custom-stop-strip (text OR tooltips)
    expect(strip.textContent).not.toMatch(/\$\d/);
    expect(strip.textContent).not.toContain("$");
    expect(strip.textContent).not.toContain("HK$");

    const usTile = screen.getByTestId("risk-matrix-custom-us");
    const hkTile = screen.getByTestId("risk-matrix-custom-hk");

    expect(usTile).toHaveTextContent("4% Stop");
    expect(usTile).toHaveTextContent("••••");
    expect(usTile).toHaveTextContent("(20.0%)");
    expect(
      within(usTile).getByTestId("risk-matrix-custom-us-clamped"),
    ).toHaveTextContent("Cap clamped");
    expect(usTile.getAttribute("title")).not.toMatch(/\$\d/);
    expect(usTile.getAttribute("title")).not.toContain("HK$");

    expect(hkTile).toHaveTextContent("4% Stop");
    expect(hkTile).toHaveTextContent("••••");
    expect(hkTile).toHaveTextContent("(20.0%)");
    expect(
      within(hkTile).getByTestId("risk-matrix-custom-hk-clamped"),
    ).toHaveTextContent("Cap clamped");
    expect(hkTile.getAttribute("title")).not.toMatch(/\$\d/);
    expect(hkTile.getAttribute("title")).not.toContain("HK$");

    // Also verify switching custom stop while Hide $ is active keeps zero $ leaks
    fireEvent.click(screen.getByTestId("risk-matrix-custom-stop-preset-12"));
    expect(strip.textContent).not.toContain("$");
    expect(strip.textContent).not.toContain("HK$");
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "12% Stop",
    );
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "(12.5%)",
    );

    // Turn Hide $ OFF -> restores exact $ and HK$ deployable sizes
    fireEvent.click(screen.getByTestId("risk-profile-privacy-btn"));
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "$6,250",
    );
    expect(screen.getByTestId("risk-matrix-custom-hk")).toHaveTextContent(
      "HK$62,500",
    );
  });

  it("enforces print:hidden, mobile-safe wrapping, solid Light/Dark surfaces, zero .al-glass, zero backdrop-blur, and zero .al-chip-btn", () => {
    const { container } = render(<PersonalRiskDefaultsCard />);

    fireEvent.click(screen.getByTestId("risk-matrix-custom-stop-preset-4"));

    const strip = screen.getByTestId("risk-matrix-custom-stop-strip");
    expect(strip).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "rounded-lg",
      "border",
      "border-[var(--al-outline)]",
      "bg-white",
      "dark:bg-[#0f172a]",
    );
    expect(strip.querySelector(".flex-wrap")).not.toBeNull();
    expect(strip.querySelector(".grid-cols-1.sm\\:grid-cols-2")).not.toBeNull();

    // Zero .al-glass or backdrop-blur anywhere in rendered card
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    // Zero .al-chip-btn anywhere inside the custom stop preview strip
    expect(strip.querySelector(".al-chip-btn")).toBeNull();
    for (const preset of CUSTOM_STOP_QUICK_PRESETS) {
      expect(
        screen.getByTestId(`risk-matrix-custom-stop-preset-${preset}`),
      ).not.toHaveClass("al-chip-btn");
    }
    expect(
      screen.getByTestId("risk-matrix-custom-stop-clear"),
    ).not.toHaveClass("al-chip-btn");
  });
});
