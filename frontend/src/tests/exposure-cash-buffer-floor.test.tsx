/**
 * Cycle 162 Track 162B (130th Vitest suite — 18 focused tests):
 * - Pure Dry-Powder Cash Floor calculator (`computeCashBufferStatus`)
 * - Backward-compatible `cashFloorPct` support in `buildPortfolioExposureBriefMarkdown`
 * - Interactive Dry-Powder Cash Floor tuner strip inside `PortfolioExposureCard`
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildPortfolioExposureBriefMarkdown,
  CASH_FLOOR_PRESETS,
  computeCashBufferStatus,
  computePortfolioExposure,
  DEFAULT_CASH_FLOOR_PCT,
  PortfolioExposureCard,
  type PortfolioExposureRowInput,
} from "@/components/PortfolioExposureCard";
import * as deskAudio from "@/lib/desk-audio";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";

const baseRows: PortfolioExposureRowInput[] = [
  {
    ticker: "0700.HK",
    currency: "HKD",
    marketValueUsd: 35_000,
    marketValueHkd: 273_000,
    unrealizedPnlPct: 10.5,
    stopPrice: 365,
  },
  {
    ticker: "NVDA",
    currency: "USD",
    marketValueUsd: 25_000,
    marketValueHkd: 195_000,
    unrealizedPnlPct: 12.1,
    stopPrice: 132,
  },
  {
    ticker: "MSFT",
    currency: "USD",
    marketValueUsd: 20_000,
    marketValueHkd: 156_000,
    unrealizedPnlPct: 4.2,
    stopPrice: 415,
  },
];

// Invested = HK$800,000 ($100,000 @ 8.00) or HK$920,000 for clean round HKD math
const hkdMillionBaseRows: PortfolioExposureRowInput[] = [
  {
    ticker: "0700.HK",
    currency: "HKD",
    marketValueUsd: 50_000,
    marketValueHkd: 400_000,
    unrealizedPnlPct: 8.5,
    stopPrice: 365,
  },
  {
    ticker: "NVDA",
    currency: "USD",
    marketValueUsd: 50_000,
    marketValueHkd: 400_000,
    unrealizedPnlPct: 9.4,
    stopPrice: 132,
  },
];

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
  resetPersonalRiskProfile();
});

// ── 1. Pure Unit Tests (7 tests) ─────────────────────────────────────────────

describe("computeCashBufferStatus & brief cashFloorPct pure helpers", () => {
  it("1. computes surplus status and exact deployable delta when cash exceeds default 15% floor", () => {
    expect(CASH_FLOOR_PRESETS).toEqual([10, 15, 20, 25]);
    expect(DEFAULT_CASH_FLOOR_PCT).toBe(15);

    const summary = computeCashBufferStatus({
      totalEquityDisplay: 100_000,
      cashValueDisplay: 20_000,
    });

    expect(summary).toEqual({
      targetCashFloorPct: 15,
      currentCashPct: 20,
      targetCashDisplay: 15_000,
      deltaCashDisplay: 5_000,
      deltaPct: 5,
      status: "surplus",
    });
  });

  it("2. classifies exact match and ±0.5% boundary tolerance as on_target, flipping outside ±0.5%", () => {
    const exact = computeCashBufferStatus({
      totalEquityDisplay: 100_000,
      cashValueDisplay: 15_000,
      targetCashFloorPct: 15,
    });
    expect(exact.status).toBe("on_target");
    expect(exact.deltaPct).toBe(0);
    expect(exact.deltaCashDisplay).toBe(0);

    const upperEdge = computeCashBufferStatus({
      totalEquityDisplay: 100_000,
      cashValueDisplay: 15_500,
      targetCashFloorPct: 15,
    });
    expect(upperEdge.deltaPct).toBe(0.5);
    expect(upperEdge.status).toBe("on_target");

    const lowerEdge = computeCashBufferStatus({
      totalEquityDisplay: 100_000,
      cashValueDisplay: 14_500,
      targetCashFloorPct: 15,
    });
    expect(lowerEdge.deltaPct).toBe(-0.5);
    expect(lowerEdge.status).toBe("on_target");

    const justAbove = computeCashBufferStatus({
      totalEquityDisplay: 100_000,
      cashValueDisplay: 15_600,
      targetCashFloorPct: 15,
    });
    expect(justAbove.deltaPct).toBe(0.6);
    expect(justAbove.status).toBe("surplus");

    const justBelow = computeCashBufferStatus({
      totalEquityDisplay: 100_000,
      cashValueDisplay: 14_400,
      targetCashFloorPct: 15,
    });
    expect(justBelow.deltaPct).toBe(-0.6);
    expect(justBelow.status).toBe("below_floor");
  });

  it("3. computes below_floor shortfall with negative deltaCashDisplay and negative deltaPct", () => {
    const summary = computeCashBufferStatus({
      totalEquityDisplay: 1_000_000,
      cashValueDisplay: 80_000,
      targetCashFloorPct: 15,
    });

    expect(summary).toEqual({
      targetCashFloorPct: 15,
      currentCashPct: 8,
      targetCashDisplay: 150_000,
      deltaCashDisplay: -70_000,
      deltaPct: -7,
      status: "below_floor",
    });
  });

  it("4. guards zero, negative, NaN, and Infinity equity and cash inputs safely", () => {
    const zeroEquity = computeCashBufferStatus({
      totalEquityDisplay: 0,
      cashValueDisplay: 5_000,
      targetCashFloorPct: 20,
    });
    expect(zeroEquity).toEqual({
      targetCashFloorPct: 20,
      currentCashPct: 0,
      targetCashDisplay: 0,
      deltaCashDisplay: 0,
      deltaPct: -20,
      status: "below_floor",
    });

    const negativeEquity = computeCashBufferStatus({
      totalEquityDisplay: -50_000,
      cashValueDisplay: 10_000,
      targetCashFloorPct: 10,
    });
    expect(negativeEquity.status).toBe("below_floor");
    expect(negativeEquity.deltaPct).toBe(-10);
    expect(negativeEquity.targetCashDisplay).toBe(0);

    const nanEquityAndCash = computeCashBufferStatus({
      totalEquityDisplay: Number.NaN,
      cashValueDisplay: Number.POSITIVE_INFINITY,
      targetCashFloorPct: 25,
    });
    expect(nanEquityAndCash).toEqual({
      targetCashFloorPct: 25,
      currentCashPct: 0,
      targetCashDisplay: 0,
      deltaCashDisplay: 0,
      deltaPct: -25,
      status: "below_floor",
    });

    const negativeCash = computeCashBufferStatus({
      totalEquityDisplay: 100_000,
      cashValueDisplay: -2_500,
      targetCashFloorPct: 15,
    });
    expect(negativeCash).toEqual({
      targetCashFloorPct: 15,
      currentCashPct: 0,
      targetCashDisplay: 15_000,
      deltaCashDisplay: -15_000,
      deltaPct: -15,
      status: "below_floor",
    });
  });

  it("5. falls back to DEFAULT_CASH_FLOOR_PCT (15) on invalid targets and rounds valid fractional targets", () => {
    for (const invalidTarget of [0, -5, 101, Number.NaN, Number.POSITIVE_INFINITY, 0.2]) {
      const res = computeCashBufferStatus({
        totalEquityDisplay: 100_000,
        cashValueDisplay: 15_000,
        targetCashFloorPct: invalidTarget,
      });
      expect(res.targetCashFloorPct).toBe(15);
      expect(res.status).toBe("on_target");
    }

    const roundedTarget = computeCashBufferStatus({
      totalEquityDisplay: 100_000,
      cashValueDisplay: 20_000,
      targetCashFloorPct: 19.6,
    });
    expect(roundedTarget.targetCashFloorPct).toBe(20);
    expect(roundedTarget.status).toBe("on_target");

    const maxTarget = computeCashBufferStatus({
      totalEquityDisplay: 100_000,
      cashValueDisplay: 100_000,
      targetCashFloorPct: 100,
    });
    expect(maxTarget.targetCashFloorPct).toBe(100);
    expect(maxTarget.status).toBe("on_target");
  });

  it("6. preserves USD vs HKD calculation parity across percentage split and FX-scaled money deltas", () => {
    const fxRate = 7.8;
    const exposureUsd = computePortfolioExposure({
      rows: baseRows,
      idleCashUsd: 20_000,
      idleCashHkd: 0,
      displayCurrency: "USD",
      fxRate,
    });
    const exposureHkd = computePortfolioExposure({
      rows: baseRows,
      idleCashUsd: 20_000,
      idleCashHkd: 0,
      displayCurrency: "HKD",
      fxRate,
    });

    const bufUsd = computeCashBufferStatus({
      totalEquityDisplay: exposureUsd.totalEquityDisplay,
      cashValueDisplay: exposureUsd.cashValueDisplay,
      targetCashFloorPct: 15,
    });
    const bufHkd = computeCashBufferStatus({
      totalEquityDisplay: exposureHkd.totalEquityDisplay,
      cashValueDisplay: exposureHkd.cashValueDisplay,
      targetCashFloorPct: 15,
    });

    expect(bufUsd.currentCashPct).toBe(20);
    expect(bufHkd.currentCashPct).toBe(20);
    expect(bufUsd.deltaPct).toBe(5);
    expect(bufHkd.deltaPct).toBe(5);
    expect(bufUsd.status).toBe("surplus");
    expect(bufHkd.status).toBe("surplus");

    expect(bufUsd.targetCashDisplay).toBe(15_000);
    expect(bufUsd.deltaCashDisplay).toBe(5_000);
    expect(bufHkd.targetCashDisplay).toBe(117_000); // 15,000 * 7.8
    expect(bufHkd.deltaCashDisplay).toBe(39_000); // 5,000 * 7.8
  });

  it("7. keeps buildPortfolioExposureBriefMarkdown byte-identical when cashFloorPct is omitted and appends privacy-safe or full cash floor line when provided", () => {
    const exposureUsd = computePortfolioExposure({
      rows: baseRows,
      idleCashUsd: 20_000,
      idleCashHkd: 0,
      displayCurrency: "USD",
      fxRate: 7.8,
    });

    const omittedMasked = buildPortfolioExposureBriefMarkdown({
      exposure: exposureUsd,
      displayCurrency: "USD",
      maskBalances: true,
      singleNameCapPct: 30,
      fxRate: 7.8,
    });
    expect(omittedMasked).not.toContain("Dry-Powder Cash Floor");

    const maskedWithSurplus = buildPortfolioExposureBriefMarkdown({
      exposure: exposureUsd,
      displayCurrency: "USD",
      maskBalances: true,
      singleNameCapPct: 30,
      fxRate: 7.8,
      cashFloorPct: 15,
    });
    expect(maskedWithSurplus).toContain(
      "- Idle Cash: 20.0%\n- Dry-Powder Cash Floor (15%): Surplus +5.0% deployable (20.0% vs 15% floor)\n\n## Concentration Guard",
    );
    expect(maskedWithSurplus).not.toContain("$");
    expect(maskedWithSurplus).not.toContain("HK$");

    const unmaskedWithSurplus = buildPortfolioExposureBriefMarkdown({
      exposure: exposureUsd,
      displayCurrency: "USD",
      maskBalances: false,
      singleNameCapPct: 30,
      fxRate: 7.8,
      cashFloorPct: 15,
    });
    expect(unmaskedWithSurplus).toContain(
      "- Idle Cash: $20,000 (20.0%)\n- Dry-Powder Cash Floor (15%): Surplus +$5,000 (+5.0% above 15% floor)\n\n## Concentration Guard",
    );

    const unmaskedWithShortfallHkd = buildPortfolioExposureBriefMarkdown({
      exposure: computePortfolioExposure({
        rows: hkdMillionBaseRows,
        idleCashUsd: 0,
        idleCashHkd: 200_000,
        displayCurrency: "HKD",
        fxRate: 8.0,
      }),
      displayCurrency: "HKD",
      maskBalances: false,
      singleNameCapPct: 30,
      fxRate: 8.0,
      cashFloorPct: 25,
    });
    expect(unmaskedWithShortfallHkd).toContain(
      "- Dry-Powder Cash Floor (25%): Shortfall -HK$50,000 (-5.0% below 25% floor)",
    );
  });
});

// ── 2. Component Tests (11 tests) ────────────────────────────────────────────

describe("PortfolioExposureCard interactive Dry-Powder Cash Floor tuner", () => {
  it("8. renders exposure-cash-buffer-strip directly below exposure-bucket-detail with 15% active brushed-gold default and 4 presets", () => {
    render(
      <PortfolioExposureCard
        rows={baseRows}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={6_000}
        unrealizedPnlPct={7.5}
      />,
    );

    const detail = screen.getByTestId("exposure-bucket-detail");
    const strip = screen.getByTestId("exposure-cash-buffer-strip");
    expect(detail.nextElementSibling).toBe(strip);
    expect(strip).toHaveTextContent("Dry-Powder Floor:");

    const group = screen.getByRole("group", {
      name: "Dry-powder cash floor presets",
    });
    expect(strip).toContainElement(group);

    for (const pct of CASH_FLOOR_PRESETS) {
      const btn = screen.getByTestId(`exposure-cash-floor-${pct}`);
      expect(btn).toHaveTextContent(`${pct}%`);
      expect(btn).toHaveAttribute("aria-pressed", pct === 15 ? "true" : "false");
      expect(btn.className).not.toContain("al-chip-btn");
    }

    const active15 = screen.getByTestId("exposure-cash-floor-15");
    expect(active15.className).toContain("border-[var(--al-gold)]");
    expect(active15.className).toContain("bg-[#fef9eb]");
    expect(active15.className).toContain("text-[#7c5a00]");
    expect(active15.className).toContain("dark:bg-[#241d0c]");
    expect(active15.className).toContain("dark:text-[#f5d57a]");
  });

  it("9. transitions live from surplus -> on_target -> below_floor with semantic solid colors as presets switch (10% / 15% / 20% / 25%)", () => {
    // 20% idle cash ($20k / $100k)
    render(
      <PortfolioExposureCard
        rows={baseRows}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={6_000}
        unrealizedPnlPct={7.5}
      />,
    );

    const statusPill = screen.getByTestId("exposure-cash-buffer-status");

    // Default 15% -> surplus (+5.0%) with green tokens
    expect(statusPill).toHaveAttribute("data-status", "surplus");
    expect(statusPill.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(statusPill.style.color).toBe("var(--al-green-fg)");
    expect(statusPill).toHaveTextContent(
      "Surplus +5.0% deployable (20.0% vs 15% floor)",
    );

    // 10% -> wider surplus (+10.0%)
    fireEvent.click(screen.getByTestId("exposure-cash-floor-10"));
    expect(statusPill).toHaveAttribute("data-status", "surplus");
    expect(statusPill).toHaveTextContent(
      "Surplus +10.0% deployable (20.0% vs 10% floor)",
    );

    // 20% -> on_target with solid slate surface (no green/amber inline bg)
    fireEvent.click(screen.getByTestId("exposure-cash-floor-20"));
    expect(statusPill).toHaveAttribute("data-status", "on_target");
    expect(statusPill.style.backgroundColor).toBe("");
    expect(statusPill.className).toContain("bg-slate-100");
    expect(statusPill.className).toContain("dark:bg-[#0f172a]");
    expect(statusPill).toHaveTextContent("On target (20.0% vs 20% floor)");

    // 25% -> below_floor (-5.0%) with amber tokens
    fireEvent.click(screen.getByTestId("exposure-cash-floor-25"));
    expect(statusPill).toHaveAttribute("data-status", "below_floor");
    expect(statusPill.style.backgroundColor).toBe("var(--al-amber-bg)");
    expect(statusPill.style.color).toBe("var(--al-amber-fg)");
    expect(statusPill).toHaveTextContent(
      "Shortfall -5.0% below 25% floor (20.0% cash)",
    );
  });

  it("10. plays playDeskSound('tick') ONLY when switching to a different floor preset and stays silent when re-clicking the active floor", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioExposureCard
        rows={baseRows}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={6_000}
        unrealizedPnlPct={7.5}
      />,
    );

    // Clicking already-active 15% does NOT trigger tick
    fireEvent.click(screen.getByTestId("exposure-cash-floor-15"));
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching 15% -> 20% triggers tick once
    fireEvent.click(screen.getByTestId("exposure-cash-floor-20"));
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Re-clicking active 20% stays silent
    fireEvent.click(screen.getByTestId("exposure-cash-floor-20"));
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switching 20% -> 25% triggers tick again
    fireEvent.click(screen.getByTestId("exposure-cash-floor-25"));
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
  });

  it("11. keeps Hide $ default privacy-safe with ZERO $ or HK$ leak across surplus, on_target, and below_floor states", () => {
    render(
      <PortfolioExposureCard
        rows={hkdMillionBaseRows}
        idleCashUsd={0}
        idleCashHkd={200_000}
        displayCurrency="HKD"
        fxRate={8.0}
        unrealizedPnlDisplay={75_000}
        unrealizedPnlPct={8.9}
      />,
    );

    const statusPill = screen.getByTestId("exposure-cash-buffer-status");
    const strip = screen.getByTestId("exposure-cash-buffer-strip");

    // Default Hide $ ON
    expect(screen.getByTestId("portfolio-share-mask-toggle")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(statusPill).toHaveAttribute("data-masked", "true");

    for (const pct of CASH_FLOOR_PRESETS) {
      fireEvent.click(screen.getByTestId(`exposure-cash-floor-${pct}`));
      expect(statusPill).toHaveAttribute("data-masked", "true");
      expect(strip.textContent).not.toContain("$");
      expect(strip.textContent).not.toContain("HK$");
      expect(strip.textContent).not.toContain("200,000");
      expect(strip.textContent).not.toContain("50,000");
    }
  });

  it("12. reveals exact USD surplus, on-target, and shortfall amounts when Hide $ is toggled OFF and re-masks when toggled ON", () => {
    render(
      <PortfolioExposureCard
        rows={baseRows}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={6_000}
        unrealizedPnlPct={7.5}
      />,
    );

    const maskToggle = screen.getByTestId("portfolio-share-mask-toggle");
    const statusPill = screen.getByTestId("exposure-cash-buffer-status");

    // Toggle Hide $ OFF -> reveals exact USD amounts
    fireEvent.click(maskToggle);
    expect(statusPill).toHaveAttribute("data-masked", "false");
    expect(statusPill).toHaveTextContent("Surplus +$5,000 (+5.0% above 15% floor)");

    // Switch to 20% -> On target ($20,000 · 20.0%)
    fireEvent.click(screen.getByTestId("exposure-cash-floor-20"));
    expect(statusPill).toHaveTextContent("On target ($20,000 · 20.0%)");

    // Switch to 25% -> Shortfall -$5,000 (-5.0% below 25% floor)
    fireEvent.click(screen.getByTestId("exposure-cash-floor-25"));
    expect(statusPill).toHaveTextContent("Shortfall -$5,000 (-5.0% below 25% floor)");

    // Toggle Hide $ back ON -> immediately re-masks
    fireEvent.click(maskToggle);
    expect(statusPill).toHaveAttribute("data-masked", "true");
    expect(statusPill).toHaveTextContent(
      "Shortfall -5.0% below 25% floor (20.0% cash)",
    );
    expect(statusPill.textContent).not.toContain("$");
  });

  it("13. displays HK$ surplus, on-target, and shortfall amounts with exact HKD parity when Hide $ is OFF", () => {
    // HK$800,000 invested + HK$200,000 idle cash = HK$1,000,000 total equity (20.0% cash)
    render(
      <PortfolioExposureCard
        rows={hkdMillionBaseRows}
        idleCashUsd={0}
        idleCashHkd={200_000}
        displayCurrency="HKD"
        fxRate={8.0}
        unrealizedPnlDisplay={75_000}
        unrealizedPnlPct={8.9}
      />,
    );

    const statusPill = screen.getByTestId("exposure-cash-buffer-status");
    fireEvent.click(screen.getByTestId("portfolio-share-mask-toggle"));

    // 15% floor -> +HK$50,000 surplus
    expect(statusPill).toHaveAttribute("data-status", "surplus");
    expect(statusPill).toHaveTextContent(
      "Surplus +HK$50,000 (+5.0% above 15% floor)",
    );

    // 20% floor -> On target (HK$200,000 · 20.0%)
    fireEvent.click(screen.getByTestId("exposure-cash-floor-20"));
    expect(statusPill).toHaveAttribute("data-status", "on_target");
    expect(statusPill).toHaveTextContent("On target (HK$200,000 · 20.0%)");

    // 25% floor -> Shortfall -HK$50,000 (-5.0% below 25% floor)
    fireEvent.click(screen.getByTestId("exposure-cash-floor-25"));
    expect(statusPill).toHaveAttribute("data-status", "below_floor");
    expect(statusPill).toHaveTextContent(
      "Shortfall -HK$50,000 (-5.0% below 25% floor)",
    );
  });

  it("14. renders below_floor shortfall on initial mount when cash starts below the 15% default floor (HK$80k / HK$1M = 8.0%)", () => {
    const invested920kRows: PortfolioExposureRowInput[] = [
      {
        ticker: "0700.HK",
        currency: "HKD",
        marketValueUsd: 57_500,
        marketValueHkd: 460_000,
        unrealizedPnlPct: 7.0,
        stopPrice: 365,
      },
      {
        ticker: "NVDA",
        currency: "USD",
        marketValueUsd: 57_500,
        marketValueHkd: 460_000,
        unrealizedPnlPct: 9.0,
        stopPrice: 132,
      },
    ];

    render(
      <PortfolioExposureCard
        rows={invested920kRows}
        idleCashUsd={0}
        idleCashHkd={80_000}
        displayCurrency="HKD"
        fxRate={8.0}
        unrealizedPnlDisplay={64_000}
        unrealizedPnlPct={8.0}
      />,
    );

    const statusPill = screen.getByTestId("exposure-cash-buffer-status");
    expect(statusPill).toHaveAttribute("data-status", "below_floor");
    expect(statusPill).toHaveTextContent(
      "Shortfall -7.0% below 15% floor (8.0% cash)",
    );

    // Unmask -> exact -HK$70,000 shortfall
    fireEvent.click(screen.getByTestId("portfolio-share-mask-toggle"));
    expect(statusPill).toHaveTextContent(
      "Shortfall -HK$70,000 (-7.0% below 15% floor)",
    );

    // Lower floor to 10% -> narrows shortfall to -HK$20,000 (-2.0%)
    fireEvent.click(screen.getByTestId("exposure-cash-floor-10"));
    expect(statusPill).toHaveAttribute("data-status", "below_floor");
    expect(statusPill).toHaveTextContent(
      "Shortfall -HK$20,000 (-2.0% below 10% floor)",
    );
  });

  it("15. renders calm solid-slate on_target status on initial mount when cash sits right at 15.0%", () => {
    const invested85kRows: PortfolioExposureRowInput[] = [
      {
        ticker: "0700.HK",
        currency: "HKD",
        marketValueUsd: 45_000,
        marketValueHkd: 351_000,
        unrealizedPnlPct: 5.0,
        stopPrice: 365,
      },
      {
        ticker: "NVDA",
        currency: "USD",
        marketValueUsd: 40_000,
        marketValueHkd: 312_000,
        unrealizedPnlPct: 8.0,
        stopPrice: 132,
      },
    ];

    render(
      <PortfolioExposureCard
        rows={invested85kRows}
        idleCashUsd={15_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={4_250}
        unrealizedPnlPct={5.3}
      />,
    );

    const statusPill = screen.getByTestId("exposure-cash-buffer-status");
    expect(statusPill).toHaveAttribute("data-status", "on_target");
    expect(statusPill).toHaveTextContent("On target (15.0% vs 15% floor)");
    expect(statusPill.style.backgroundColor).toBe("");
    expect(statusPill.className).toContain("bg-slate-100");
    expect(statusPill.className).toContain("dark:bg-[#0f172a]");
  });

  it("16. Copy Brief includes the active dry-powder floor and respects Hide $ privacy mode before and after tuning presets", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioExposureCard
        rows={baseRows}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={6_000}
        unrealizedPnlPct={7.5}
      />,
    );

    const copyBtn = screen.getByTestId("exposure-copy-btn");

    // 1. Default 15% floor + Hide $ ON -> % only, zero $
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    const brief1 = copySpy.mock.calls[0][0];
    expect(brief1).toContain(
      "- Dry-Powder Cash Floor (15%): Surplus +5.0% deployable (20.0% vs 15% floor)",
    );
    expect(brief1).not.toContain("$");
    expect(brief1).not.toContain("HK$");

    // 2. Switch floor to 25% + toggle Hide $ OFF -> shortfall includes -$5,000
    fireEvent.click(screen.getByTestId("exposure-cash-floor-25"));
    fireEvent.click(screen.getByTestId("portfolio-share-mask-toggle"));
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copySpy).toHaveBeenCalledTimes(2);
    const brief2 = copySpy.mock.calls[1][0];
    expect(brief2).toContain(
      "- Dry-Powder Cash Floor (25%): Shortfall -$5,000 (-5.0% below 25% floor)",
    );
  });

  it("17. omits strip when portfolio has 0 rows and recalculates cash buffer live when idleCash props rerender", () => {
    const { rerender } = render(
      <PortfolioExposureCard
        rows={[]}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={0}
        unrealizedPnlPct={0}
      />,
    );
    expect(
      screen.queryByTestId("exposure-cash-buffer-strip"),
    ).not.toBeInTheDocument();

    // Mount with $20k cash (20.0% vs 15% -> surplus)
    rerender(
      <PortfolioExposureCard
        rows={baseRows}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={6_000}
        unrealizedPnlPct={7.5}
      />,
    );
    expect(screen.getByTestId("exposure-cash-buffer-status")).toHaveAttribute(
      "data-status",
      "surplus",
    );

    // Rerender with $5k cash ($5k / $85k = 5.9% vs 15% -> below_floor)
    rerender(
      <PortfolioExposureCard
        rows={baseRows}
        idleCashUsd={5_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={6_000}
        unrealizedPnlPct={7.5}
      />,
    );
    const updatedStatus = screen.getByTestId("exposure-cash-buffer-status");
    expect(updatedStatus).toHaveAttribute("data-status", "below_floor");
    expect(updatedStatus).toHaveTextContent(
      "Shortfall -9.1% below 15% floor (5.9% cash)",
    );
  });

  it("18. enforces solid editorial craft invariants: print:hidden, mobile wrap safety, zero al-glass/backdrop-blur, and zero duplicate checkmarks", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/PortfolioExposureCard.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toContain("backdrop-blur");
    expect(source).not.toContain("✓ ✓");

    const { container } = render(
      <PortfolioExposureCard
        rows={baseRows}
        idleCashUsd={20_000}
        idleCashHkd={0}
        displayCurrency="USD"
        fxRate={7.8}
        unrealizedPnlDisplay={6_000}
        unrealizedPnlPct={7.5}
      />,
    );

    const strip = screen.getByTestId("exposure-cash-buffer-strip");
    expect(strip).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    expect(strip.className).toContain("bg-slate-50");
    expect(strip.className).toContain("dark:bg-[#1e293b]");
    expect(strip.className).not.toContain("al-glass");
    expect(strip.className).not.toContain("backdrop-blur");
    expect(container.querySelector(".al-glass")).toBeNull();

    for (const pct of CASH_FLOOR_PRESETS) {
      const pill = screen.getByTestId(`exposure-cash-floor-${pct}`);
      expect(pill.className).not.toContain("al-chip-btn");
      expect(pill.className).not.toContain("al-glass");
      expect(pill.className).not.toContain("backdrop-blur");
    }
  });
});
