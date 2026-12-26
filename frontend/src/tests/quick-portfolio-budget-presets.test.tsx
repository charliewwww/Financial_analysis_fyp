/**
 * Unit + component tests for Cycle 166 Track 166B (141st Vitest Suite):
 * `QuickPortfolioBadge` Quick Budget Sizer Presets (`$2.5k / $5k / $10k` US,
 * `HK$20k / HK$50k / HK$100k` HKEX) & 1-Click HKEX Odd-Lot Board-Lot Snap.
 */

import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  computeSharesForBudget,
  HK_BUDGET_QUICK_PRESETS,
  QuickPortfolioBadge,
  snapSharesToNearestBoardLot,
  US_BUDGET_QUICK_PRESETS,
} from "@/components/QuickPortfolioBadge";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPortfolioState,
  getPortfolioState,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  resetPersonalRiskProfile();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  resetPersonalRiskProfile();
});

// ── 1. Pure Unit Tests (7 tests) ─────────────────────────────────────────────

describe("QuickPortfolioBadge pure budget sizer & odd-lot snap helpers", () => {
  it("floors US shares accurately for $2,500 / $5,000 / $10,000 presets and handles floating-point exact multiples", () => {
    expect(US_BUDGET_QUICK_PRESETS).toEqual([2_500, 5_000, 10_000]);

    expect(
      computeSharesForBudget({
        budget: 2_500,
        unitPrice: 150,
        boardLotSize: null,
      }),
    ).toBe(16);
    expect(
      computeSharesForBudget({
        budget: 5_000,
        unitPrice: 150,
        boardLotSize: null,
      }),
    ).toBe(33);
    expect(
      computeSharesForBudget({
        budget: 10_000,
        unitPrice: 150,
        boardLotSize: null,
      }),
    ).toBe(66);

    // Floating-point boundary: 2.9 / 0.1 === 28.999999999999996 without +1e-9 guard
    expect(
      computeSharesForBudget({
        budget: 2.9,
        unitPrice: 0.1,
        boardLotSize: null,
      }),
    ).toBe(29);
  });

  it("floors HKEX shares strictly to official board-lot multiples across 0700.HK (100), 1299.HK (200), and 0005.HK (400)", () => {
    expect(HK_BUDGET_QUICK_PRESETS).toEqual([20_000, 50_000, 100_000]);

    // 0700.HK (100 sh/lot @ HK$359)
    expect(
      computeSharesForBudget({
        budget: 50_000,
        unitPrice: 359,
        boardLotSize: 100,
      }),
    ).toBe(100);
    expect(
      computeSharesForBudget({
        budget: 100_000,
        unitPrice: 359,
        boardLotSize: 100,
      }),
    ).toBe(200);

    // 1299.HK (200 sh/lot @ HK$62)
    expect(
      computeSharesForBudget({
        budget: 20_000,
        unitPrice: 62,
        boardLotSize: 200,
      }),
    ).toBe(200);
    expect(
      computeSharesForBudget({
        budget: 50_000,
        unitPrice: 62,
        boardLotSize: 200,
      }),
    ).toBe(800);
    expect(
      computeSharesForBudget({
        budget: 100_000,
        unitPrice: 62,
        boardLotSize: 200,
      }),
    ).toBe(1_600);

    // 0005.HK (400 sh/lot @ HK$80)
    expect(
      computeSharesForBudget({
        budget: 50_000,
        unitPrice: 80,
        boardLotSize: 400,
      }),
    ).toBe(400);
    expect(
      computeSharesForBudget({
        budget: 100_000,
        unitPrice: 80,
        boardLotSize: 400,
      }),
    ).toBe(1_200);
  });

  it("returns 0 when budget cannot afford 1 full HKEX board lot or 1 high-priced US share", () => {
    // 0700.HK 1 lot = HK$35,900 > HK$20,000
    expect(
      computeSharesForBudget({
        budget: 20_000,
        unitPrice: 359,
        boardLotSize: 100,
      }),
    ).toBe(0);

    // 0005.HK 1 lot = HK$35,400 > HK$20,000
    expect(
      computeSharesForBudget({
        budget: 20_000,
        unitPrice: 88.5,
        boardLotSize: 400,
      }),
    ).toBe(0);

    // 1211.HK 1 lot = HK$130,000 > HK$100,000
    expect(
      computeSharesForBudget({
        budget: 100_000,
        unitPrice: 260,
        boardLotSize: 500,
      }),
    ).toBe(0);

    // US share priced above budget
    expect(
      computeSharesForBudget({
        budget: 2_500,
        unitPrice: 5_000,
        boardLotSize: null,
      }),
    ).toBe(0);
  });

  it("guards invalid, zero, negative, NaN, and Infinity inputs in computeSharesForBudget", () => {
    expect(
      computeSharesForBudget({ budget: 0, unitPrice: 100, boardLotSize: null }),
    ).toBeNull();
    expect(
      computeSharesForBudget({
        budget: -5_000,
        unitPrice: 100,
        boardLotSize: null,
      }),
    ).toBeNull();
    expect(
      computeSharesForBudget({
        budget: Number.NaN,
        unitPrice: 100,
        boardLotSize: 100,
      }),
    ).toBeNull();
    expect(
      computeSharesForBudget({
        budget: Number.POSITIVE_INFINITY,
        unitPrice: 100,
        boardLotSize: 100,
      }),
    ).toBeNull();
    expect(
      computeSharesForBudget({
        budget: 5_000,
        unitPrice: 0,
        boardLotSize: null,
      }),
    ).toBeNull();
    expect(
      computeSharesForBudget({
        budget: 5_000,
        unitPrice: -42,
        boardLotSize: 100,
      }),
    ).toBeNull();
    expect(
      computeSharesForBudget({
        budget: 5_000,
        unitPrice: Number.NaN,
        boardLotSize: null,
      }),
    ).toBeNull();
    expect(
      computeSharesForBudget({
        budget: 5_000,
        unitPrice: Number.POSITIVE_INFINITY,
        boardLotSize: null,
      }),
    ).toBeNull();

    // Non-positive or NaN boardLotSize degrades cleanly to unrounded US share flooring
    expect(
      computeSharesForBudget({ budget: 5_000, unitPrice: 150, boardLotSize: 0 }),
    ).toBe(33);
    expect(
      computeSharesForBudget({
        budget: 5_000,
        unitPrice: 150,
        boardLotSize: -100,
      }),
    ).toBe(33);
    expect(
      computeSharesForBudget({
        budget: 5_000,
        unitPrice: 150,
        boardLotSize: Number.NaN,
      }),
    ).toBe(33);
  });

  it("snapSharesToNearestBoardLot rounds up at midpoints (150 -> 200) and down below midpoint (140 -> 100) across lot sizes", () => {
    expect(snapSharesToNearestBoardLot(150, 100)).toBe(200);
    expect(snapSharesToNearestBoardLot(140, 100)).toBe(100);
    expect(snapSharesToNearestBoardLot(250, 100)).toBe(300);
    expect(snapSharesToNearestBoardLot(249, 100)).toBe(200);
    expect(snapSharesToNearestBoardLot(300, 200)).toBe(400);
    expect(snapSharesToNearestBoardLot(250, 200)).toBe(200);
    expect(snapSharesToNearestBoardLot(1_100, 400)).toBe(1_200);
    expect(snapSharesToNearestBoardLot(200, 100)).toBe(200);
  });

  it("snapSharesToNearestBoardLot enforces a minimum of 1 full board lot for sub-half-lot inputs (30 -> 100)", () => {
    expect(snapSharesToNearestBoardLot(30, 100)).toBe(100);
    expect(snapSharesToNearestBoardLot(1, 100)).toBe(100);
    expect(snapSharesToNearestBoardLot(50, 200)).toBe(200);
    expect(snapSharesToNearestBoardLot(10, 400)).toBe(400);
    expect(snapSharesToNearestBoardLot(0.5, 500)).toBe(500);
  });

  it("snapSharesToNearestBoardLot returns null on zero, negative, NaN, and Infinity inputs", () => {
    expect(snapSharesToNearestBoardLot(0, 100)).toBeNull();
    expect(snapSharesToNearestBoardLot(-50, 100)).toBeNull();
    expect(snapSharesToNearestBoardLot(Number.NaN, 100)).toBeNull();
    expect(snapSharesToNearestBoardLot(Number.POSITIVE_INFINITY, 100)).toBeNull();
    expect(snapSharesToNearestBoardLot(150, 0)).toBeNull();
    expect(snapSharesToNearestBoardLot(150, -100)).toBeNull();
    expect(snapSharesToNearestBoardLot(150, Number.NaN)).toBeNull();
    expect(snapSharesToNearestBoardLot(150, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

// ── 2. Component Tests (11 tests) ────────────────────────────────────────────

describe("QuickPortfolioBadge quick budget sizer & 1-click odd-lot snap UI", () => {
  it("renders US $2.5k / $5k / $10k budget presets and clicking $5k computes exact shares, updates cost basis, applies brushed-gold active state, fires tick, and keeps popover open", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <QuickPortfolioBadge
        ticker="NVDA"
        spotPrice={150}
        displayName="NVIDIA"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const budgetGroup = screen.getByTestId("quick-portfolio-budget-presets");
    expect(budgetGroup).toHaveAttribute("role", "group");
    expect(budgetGroup).toHaveAttribute("aria-label", "Quick budget presets");
    expect(budgetGroup).toHaveTextContent("Budget:");

    const p2500 = screen.getByTestId("quick-budget-preset-2500");
    const p5000 = screen.getByTestId("quick-budget-preset-5000");
    const p10000 = screen.getByTestId("quick-budget-preset-10000");

    expect(p2500).toHaveTextContent("$2.5k");
    expect(p5000).toHaveTextContent("$5k");
    expect(p10000).toHaveTextContent("$10k");
    expect(p2500).not.toBeDisabled();
    expect(p5000).not.toBeDisabled();
    expect(p10000).not.toBeDisabled();

    fireEvent.mouseDown(p5000);
    fireEvent.click(p5000);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("33");
    expect(screen.getByTestId("quick-portfolio-cost-basis")).toHaveTextContent(
      "$4,950.00",
    );

    expect(p5000).toHaveAttribute("aria-pressed", "true");
    expect(p5000.className).toContain("border-[var(--al-gold)]");
    expect(p5000.className).toContain("bg-[#fef9eb]");
    expect(p5000.className).toContain("text-[#7c5a00]");
    expect(p5000.className).toContain("dark:bg-[#241d0c]");
    expect(p5000.className).toContain("dark:text-[#f5d57a]");
    expect(p2500).toHaveAttribute("aria-pressed", "false");
    expect(p10000).toHaveAttribute("aria-pressed", "false");
  });

  it("switches cleanly across US budget presets and clears validation formError while keeping popover open", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <QuickPortfolioBadge
        ticker="NVDA"
        spotPrice={100}
        displayName="NVIDIA"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    // Trigger validation error by clearing shares and submitting
    fireEvent.change(screen.getByTestId("quick-portfolio-shares-input"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByTestId("quick-portfolio-save-btn"));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter positive shares and average cost.",
    );

    const p2500 = screen.getByTestId("quick-budget-preset-2500");
    const p10000 = screen.getByTestId("quick-budget-preset-10000");

    fireEvent.mouseDown(p2500);
    fireEvent.click(p2500);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("25");
    expect(screen.getByTestId("quick-portfolio-cost-basis")).toHaveTextContent(
      "$2,500.00",
    );
    expect(p2500).toHaveAttribute("aria-pressed", "true");

    fireEvent.mouseDown(p10000);
    fireEvent.click(p10000);

    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("100");
    expect(screen.getByTestId("quick-portfolio-cost-basis")).toHaveTextContent(
      "$10,000.00",
    );
    expect(p2500).toHaveAttribute("aria-pressed", "false");
    expect(p10000).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();
  });

  it("renders HKEX HK$20k / HK$50k / HK$100k presets for 0700.HK @ 359 with sub-1-lot HK$20k disabled and non-interactive", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <QuickPortfolioBadge
        ticker="0700.HK"
        spotPrice={359}
        displayName="Tencent"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const p20k = screen.getByTestId("quick-budget-preset-20000");
    const p50k = screen.getByTestId("quick-budget-preset-50000");
    const p100k = screen.getByTestId("quick-budget-preset-100000");

    expect(p20k).toHaveTextContent("HK$20k");
    expect(p50k).toHaveTextContent("HK$50k");
    expect(p100k).toHaveTextContent("HK$100k");

    // 1 board lot of 0700.HK @ 359 = HK$35,900 > HK$20,000 -> cleanly disabled
    expect(p20k).toBeDisabled();
    expect(p20k).toHaveAttribute("title", "Below 1 board lot");
    expect(p20k.className).toContain("opacity-50");
    expect(p20k.className).toContain("cursor-not-allowed");

    // Clicking disabled pill never triggers sound, never mutates shares, never closes popover
    fireEvent.mouseDown(p20k);
    fireEvent.click(p20k);

    expect(soundSpy).not.toHaveBeenCalled();
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("100");
    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();
  });

  it("sizes 0700.HK @ 359 to 100 sh (1 lot) via HK$50k and 200 sh (2 lots) via HK$100k with brushed-gold active state and tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <QuickPortfolioBadge
        ticker="0700.HK"
        spotPrice={359}
        displayName="Tencent"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const sharesInput = screen.getByTestId(
      "quick-portfolio-shares-input",
    ) as HTMLInputElement;
    const costBasis = screen.getByTestId("quick-portfolio-cost-basis");
    const p50k = screen.getByTestId("quick-budget-preset-50000");
    const p100k = screen.getByTestId("quick-budget-preset-100000");

    // Default 100 sh matches HK$50k -> already active
    expect(sharesInput.value).toBe("100");
    expect(p50k).toHaveAttribute("aria-pressed", "true");
    expect(p100k).toHaveAttribute("aria-pressed", "false");

    // Click HK$100k -> 200 sh (2 lots), HK$71,800.00
    fireEvent.mouseDown(p100k);
    fireEvent.click(p100k);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(sharesInput.value).toBe("200");
    expect(costBasis).toHaveTextContent("HK$71,800.00");
    expect(p100k).toHaveAttribute("aria-pressed", "true");
    expect(p100k.className).toContain("border-[var(--al-gold)]");
    expect(p100k.className).toContain("bg-[#fef9eb]");
    expect(p100k.className).toContain("dark:bg-[#241d0c]");
    expect(p50k).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();

    // Click HK$50k -> back to 100 sh (1 lot), HK$35,900.00
    fireEvent.mouseDown(p50k);
    fireEvent.click(p50k);

    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(sharesInput.value).toBe("100");
    expect(costBasis).toHaveTextContent("HK$35,900.00");
    expect(p50k).toHaveAttribute("aria-pressed", "true");
    expect(p100k).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();
  });

  it("applies exact official board-lot budget flooring on 1299.HK (200 sh/lot) and 0005.HK (400 sh/lot)", () => {
    // 1299.HK: 200 sh/lot @ HK$62 -> HK$20k=200, HK$50k=800, HK$100k=1600
    render(
      <QuickPortfolioBadge
        ticker="1299.HK"
        spotPrice={62}
        displayName="AIA Group"
      />,
    );
    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const aia20k = screen.getByTestId("quick-budget-preset-20000");
    const aia50k = screen.getByTestId("quick-budget-preset-50000");
    const aia100k = screen.getByTestId("quick-budget-preset-100000");
    expect(aia20k).not.toBeDisabled();

    fireEvent.click(aia50k);
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("800");

    fireEvent.click(aia100k);
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("1600");
    expect(screen.getByTestId("quick-portfolio-cost-basis")).toHaveTextContent(
      "HK$99,200.00",
    );

    cleanup();

    // 0005.HK: 400 sh/lot @ HK$80 -> 1 lot = HK$32,000 -> HK$20k disabled, HK$50k=400, HK$100k=1200
    render(
      <QuickPortfolioBadge
        ticker="0005.HK"
        spotPrice={80}
        displayName="HSBC Holdings"
      />,
    );
    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    expect(screen.getByTestId("quick-budget-preset-20000")).toBeDisabled();
    fireEvent.click(screen.getByTestId("quick-budget-preset-100000"));
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("1200");
    expect(screen.getByTestId("quick-portfolio-cost-basis")).toHaveTextContent(
      "HK$96,000.00",
    );
  });

  it("shows 1-click Snap to 200 sh (2 lots) on odd-lot 150 for 0700.HK, snaps safely without closing popover on unmount, hides snap pill, and saves exact 200 shares", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <QuickPortfolioBadge
        ticker="0700.HK"
        spotPrice={359}
        displayName="Tencent"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const sharesInput = screen.getByTestId(
      "quick-portfolio-shares-input",
    ) as HTMLInputElement;
    fireEvent.change(sharesInput, { target: { value: "150" } });

    const snapLotBtn = screen.getByTestId("quick-portfolio-snap-lot-btn");
    expect(snapLotBtn).toHaveTextContent("Snap to 200 sh (2 lots)");
    expect(snapLotBtn.className).toContain("border-[var(--al-gold)]");
    expect(snapLotBtn.className).toContain("bg-[#fef9eb]");
    expect(snapLotBtn.className).toContain("text-[#7c5a00]");
    expect(snapLotBtn.className).toContain("dark:bg-[#241d0c]");
    expect(snapLotBtn.className).toContain("dark:text-[#f5d57a]");

    // Simulate real browser mousedown + click while React unmounts snapLotBtn
    fireEvent.mouseDown(snapLotBtn);
    fireEvent.click(snapLotBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(sharesInput.value).toBe("200");
    expect(
      screen.queryByTestId("quick-portfolio-snap-lot-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("quick-portfolio-lot-hint")).not.toHaveTextContent(
      "Odd lot",
    );
    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();
    expect(screen.getByTestId("quick-portfolio-cost-basis")).toHaveTextContent(
      "HK$71,800.00",
    );

    // Save snapped 200-share position to portfolio store
    fireEvent.click(screen.getByTestId("quick-portfolio-save-btn"));

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(screen.getByTestId("hero-in-portfolio-pill")).toHaveTextContent(
      "In Book · 200 sh",
    );
    expect(getPortfolioState().holdings[0]).toMatchObject({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 359,
      currency: "HKD",
    });
  });

  it("renders singular 1 lot copy for 140 / 30 on 0700.HK and thousands-formatted copy for 1100 on 0005.HK", () => {
    render(
      <QuickPortfolioBadge
        ticker="0700.HK"
        spotPrice={359}
        displayName="Tencent"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const sharesInput = screen.getByTestId(
      "quick-portfolio-shares-input",
    ) as HTMLInputElement;

    fireEvent.change(sharesInput, { target: { value: "140" } });
    expect(screen.getByTestId("quick-portfolio-snap-lot-btn")).toHaveTextContent(
      "Snap to 100 sh (1 lot)",
    );

    fireEvent.change(sharesInput, { target: { value: "30" } });
    const snapOneLot = screen.getByTestId("quick-portfolio-snap-lot-btn");
    expect(snapOneLot).toHaveTextContent("Snap to 100 sh (1 lot)");

    fireEvent.mouseDown(snapOneLot);
    fireEvent.click(snapOneLot);
    expect(sharesInput.value).toBe("100");
    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();

    cleanup();

    // 0005.HK (400 sh/lot): 1100 -> Snap to 1,200 sh (3 lots)
    render(
      <QuickPortfolioBadge
        ticker="0005.HK"
        spotPrice={88.5}
        displayName="HSBC Holdings"
      />,
    );
    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const hsbcShares = screen.getByTestId(
      "quick-portfolio-shares-input",
    ) as HTMLInputElement;
    fireEvent.change(hsbcShares, { target: { value: "1100" } });

    const snapThreeLots = screen.getByTestId("quick-portfolio-snap-lot-btn");
    expect(snapThreeLots).toHaveTextContent("Snap to 1,200 sh (3 lots)");

    fireEvent.mouseDown(snapThreeLots);
    fireEvent.click(snapThreeLots);
    expect(hsbcShares.value).toBe("1200");
    expect(
      screen.queryByTestId("quick-portfolio-snap-lot-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("quick-portfolio-popover")).toBeInTheDocument();
  });

  it("never renders quick-portfolio-snap-lot-btn for US tickers or valid HKEX full board lots", () => {
    render(
      <QuickPortfolioBadge
        ticker="NVDA"
        spotPrice={150}
        displayName="NVIDIA"
      />,
    );
    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));
    fireEvent.change(screen.getByTestId("quick-portfolio-shares-input"), {
      target: { value: "17" },
    });
    expect(
      screen.queryByTestId("quick-portfolio-snap-lot-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("quick-portfolio-lot-hint"),
    ).not.toBeInTheDocument();

    cleanup();

    render(
      <QuickPortfolioBadge
        ticker="0700.HK"
        spotPrice={359}
        displayName="Tencent"
      />,
    );
    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));
    expect(
      screen.queryByTestId("quick-portfolio-snap-lot-btn"),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByTestId("quick-portfolio-shares-input"), {
      target: { value: "300" },
    });
    expect(
      screen.queryByTestId("quick-portfolio-snap-lot-btn"),
    ).not.toBeInTheDocument();
  });

  it("hides quick-portfolio-budget-presets cleanly when Avg Cost is cleared or zero and restores it on valid price entry", () => {
    render(
      <QuickPortfolioBadge
        ticker="NVDA"
        spotPrice={150}
        displayName="NVIDIA"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));
    expect(
      screen.getByTestId("quick-portfolio-budget-presets"),
    ).toBeInTheDocument();

    const avgCostInput = screen.getByTestId(
      "quick-portfolio-avg-cost-input",
    ) as HTMLInputElement;

    // Clear Avg Cost -> hides budget strip cleanly
    fireEvent.change(avgCostInput, { target: { value: "" } });
    expect(
      screen.queryByTestId("quick-portfolio-budget-presets"),
    ).not.toBeInTheDocument();

    // Zero Avg Cost -> remains hidden
    fireEvent.change(avgCostInput, { target: { value: "0" } });
    expect(
      screen.queryByTestId("quick-portfolio-budget-presets"),
    ).not.toBeInTheDocument();

    // Re-enter valid price $200 -> restores strip and computes 25 sh for $5k
    fireEvent.change(avgCostInput, { target: { value: "200" } });
    expect(
      screen.getByTestId("quick-portfolio-budget-presets"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("quick-budget-preset-5000"));
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("25");
    expect(screen.getByTestId("quick-portfolio-cost-basis")).toHaveTextContent(
      "$5,000.00",
    );
  });

  it("dynamically unlocks HK$20k preset when Avg Cost drops below 1-lot threshold and persists budget-sized US holding on save", () => {
    render(
      <QuickPortfolioBadge
        ticker="0700.HK"
        spotPrice={359}
        displayName="Tencent"
      />,
    );
    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));

    const p20k = screen.getByTestId("quick-budget-preset-20000");
    expect(p20k).toBeDisabled();

    // Lower price from HK$359 -> HK$180 (1 lot = HK$18,000 <= HK$20,000) -> unlocks HK$20k!
    fireEvent.change(screen.getByTestId("quick-portfolio-avg-cost-input"), {
      target: { value: "180" },
    });
    expect(p20k).not.toBeDisabled();
    expect(p20k).toHaveAttribute("title", "100 shares");

    fireEvent.click(screen.getByTestId("quick-budget-preset-50000"));
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("200");

    fireEvent.click(p20k);
    expect(
      (screen.getByTestId("quick-portfolio-shares-input") as HTMLInputElement)
        .value,
    ).toBe("100");

    cleanup();

    // Save a budget-sized US position (AAPL @ $210, $5k -> 23 sh)
    render(
      <QuickPortfolioBadge
        ticker="AAPL"
        spotPrice={210}
        displayName="Apple"
      />,
    );
    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));
    fireEvent.click(screen.getByTestId("quick-budget-preset-5000"));
    fireEvent.click(screen.getByTestId("quick-portfolio-save-btn"));

    expect(getPortfolioState().holdings[0]).toMatchObject({
      ticker: "AAPL",
      shares: 23,
      avgCost: 210,
      currency: "USD",
    });
  });

  it("enforces zero al-glass, zero backdrop-blur, zero duplicate checkmarks, and mobile-safe wrapping across budget presets and odd-lot snap button", () => {
    render(
      <QuickPortfolioBadge
        ticker="0700.HK"
        spotPrice={359}
        displayName="Tencent"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));
    fireEvent.change(screen.getByTestId("quick-portfolio-shares-input"), {
      target: { value: "150" },
    });

    const popover = screen.getByTestId("quick-portfolio-popover");
    const budgetGroup = screen.getByTestId("quick-portfolio-budget-presets");
    const p20k = screen.getByTestId("quick-budget-preset-20000");
    const p50k = screen.getByTestId("quick-budget-preset-50000");
    const p100k = screen.getByTestId("quick-budget-preset-100000");
    const snapLotBtn = screen.getByTestId("quick-portfolio-snap-lot-btn");

    expect(popover.className).not.toContain("al-glass");
    expect(popover.innerHTML).not.toContain("al-glass");
    expect(popover.className).not.toContain("backdrop-blur");
    expect(popover.innerHTML).not.toContain("backdrop-blur");
    expect(popover.textContent).not.toContain("✓");

    expect(budgetGroup.className).toContain("flex-wrap");
    expect(budgetGroup.className).toContain("min-w-0");
    expect(budgetGroup.className).toContain("max-w-full");

    for (const el of [p20k, p50k, p100k, snapLotBtn]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }
  });
});
