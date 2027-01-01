/**
 * Unit & component tests for Cycle 192 Track 192B (214th Vitest suite):
 * `PersonalRiskDefaultsCard` HKEX Board-Lot Cap Fit Filter (`All / Fits Cap / Over Cap`),
 * 1-Click `Set Min Account to Fit All` action, and Interactive Recovery Win-Size (`1R / 1.5R / 2R`)
 * breakeven trade counter.
 */

import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PersonalRiskDefaultsCard,
  RECOVERY_REWARD_OPTIONS,
  computeHkexLotAffordability,
  computeMinHkexAccountForAllLots,
  computeRecoveryWinsNeeded,
  filterHkexLotRows,
  type HkexLotFitFilter,
  type RecoveryRewardMultiple,
} from "@/components/PersonalRiskDefaultsCard";
import * as deskAudio from "@/lib/desk-audio";
import {
  RISK_PROFILE_BOUNDS,
  readPersonalRiskProfile,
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

// ── Part 1: Exported Pure Helpers & Constants (8 tests) ──────────────────────

describe("HKEX board-lot fit & recovery pure helpers", () => {
  it("filterHkexLotRows returns non-mutating shallow copy for all, fits-only for fits, and over-only for over", () => {
    const rows = computeHkexLotAffordability({
      hkAccountHkd: 100_000,
      maxSingleNameCapPct: 20,
    });
    const snapshot = rows.map((r) => r.ticker);

    const allRows = filterHkexLotRows(rows, "all");
    expect(allRows).not.toBe(rows);
    expect(allRows.map((r) => r.ticker)).toEqual([
      "0700.HK",
      "9988.HK",
      "1299.HK",
      "0005.HK",
    ]);

    const fitRows = filterHkexLotRows(rows, "fits");
    expect(fitRows.map((r) => r.ticker)).toEqual(["9988.HK", "1299.HK"]);
    expect(fitRows.every((r) => r.fitsWithinCap)).toBe(true);

    const overRows = filterHkexLotRows(rows, "over");
    expect(overRows.map((r) => r.ticker)).toEqual(["0700.HK", "0005.HK"]);
    expect(overRows.every((r) => !r.fitsWithinCap)).toBe(true);

    // Input array was never mutated
    expect(rows.map((r) => r.ticker)).toEqual(snapshot);
  });

  it("filterHkexLotRows handles empty arrays and unanimous fits/over lists cleanly", () => {
    const empty: Array<{ ticker: string; fitsWithinCap: boolean }> = [];
    const filters: readonly HkexLotFitFilter[] = ["all", "fits", "over"];
    for (const f of filters) {
      const result = filterHkexLotRows(empty, f);
      expect(result).toEqual([]);
      expect(result).not.toBe(empty);
    }

    const allFit = computeHkexLotAffordability({
      hkAccountHkd: 250_000,
      maxSingleNameCapPct: 30,
    });
    expect(filterHkexLotRows(allFit, "fits")).toHaveLength(4);
    expect(filterHkexLotRows(allFit, "over")).toHaveLength(0);

    const allOver = computeHkexLotAffordability({
      hkAccountHkd: 20_000,
      maxSingleNameCapPct: 20,
    });
    expect(filterHkexLotRows(allOver, "fits")).toHaveLength(0);
    expect(filterHkexLotRows(allOver, "over")).toHaveLength(4);
  });

  it("computeMinHkexAccountForAllLots computes exact HK$10,000-rounded minimums across standard single-name caps", () => {
    // Max flagship 1-lot cost is 0700.HK (100 × HK$420 = HK$42,000)
    expect(computeMinHkexAccountForAllLots(10)).toBe(420_000);
    expect(computeMinHkexAccountForAllLots(20)).toBe(210_000);
    // 42,000 / 0.25 = 168,000 -> rounds UP cleanly to HK$170,000
    expect(computeMinHkexAccountForAllLots(25)).toBe(170_000);
    // Exact IEEE-754 multiples must not falsely bump up by HK$10,000
    expect(computeMinHkexAccountForAllLots(30)).toBe(140_000);
    expect(computeMinHkexAccountForAllLots(35)).toBe(120_000);
    expect(computeMinHkexAccountForAllLots(60)).toBe(70_000);

    // Every computed minimum guarantees 4/4 flagship HKEX lots fit within cap
    for (const cap of [10, 20, 25, 30, 35, 60]) {
      const minAccount = computeMinHkexAccountForAllLots(cap);
      const rows = computeHkexLotAffordability({
        hkAccountHkd: minAccount,
        maxSingleNameCapPct: cap,
      });
      expect(rows.every((r) => r.fitsWithinCap)).toBe(true);
    }
  });

  it("computeMinHkexAccountForAllLots supports custom lotRows and clamps to RISK_PROFILE_BOUNDS.hkAccountHkd", () => {
    // Custom max lot HK$65,000 at 25% cap -> raw HK$260,000
    expect(
      computeMinHkexAccountForAllLots(25, [
        { oneLotCostHkd: 12_000 },
        { oneLotCostHkd: 65_000 },
      ]),
    ).toBe(260_000);

    // Custom max lot HK$65,001 at 25% cap -> raw HK$260,004 -> rounds UP to HK$270,000
    expect(
      computeMinHkexAccountForAllLots(25, [{ oneLotCostHkd: 65_001 }]),
    ).toBe(270_000);

    // Empty or tiny lotRows clamp cleanly to hkAccountHkd.min (HK$10,000)
    expect(computeMinHkexAccountForAllLots(30, [])).toBe(
      RISK_PROFILE_BOUNDS.hkAccountHkd.min,
    );
    expect(
      computeMinHkexAccountForAllLots(50, [{ oneLotCostHkd: 500 }]),
    ).toBe(RISK_PROFILE_BOUNDS.hkAccountHkd.min);

    // Extreme lot cost clamps cleanly to hkAccountHkd.max (HK$100,000,000)
    expect(
      computeMinHkexAccountForAllLots(10, [{ oneLotCostHkd: 25_000_000 }]),
    ).toBe(RISK_PROFILE_BOUNDS.hkAccountHkd.max);
  });

  it("computeMinHkexAccountForAllLots guards zero, negative, non-finite, and >100% capPct safely", () => {
    for (const invalidCap of [
      0,
      -20,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ]) {
      const result = computeMinHkexAccountForAllLots(invalidCap);
      expect(Number.isFinite(result)).toBe(true);
      expect(result).toBeGreaterThanOrEqual(RISK_PROFILE_BOUNDS.hkAccountHkd.min);
      expect(result).toBeLessThanOrEqual(RISK_PROFILE_BOUNDS.hkAccountHkd.max);
      expect(result % 10_000).toBe(0);
    }

    // >100% cap clamps to 100% -> 42,000 rounds up to HK$50,000
    expect(computeMinHkexAccountForAllLots(150)).toBe(50_000);
  });

  it("exports RECOVERY_REWARD_OPTIONS [1, 1.5, 2] and computes exact compounded recovery win counts", () => {
    expect(RECOVERY_REWARD_OPTIONS).toEqual([1, 1.5, 2]);

    // 5 losses at 2% risk -> ~90.39% remaining equity
    expect(
      computeRecoveryWinsNeeded({ remainingPct: 90.39, riskPct: 2, rewardR: 1 }),
    ).toBe(6);
    expect(
      computeRecoveryWinsNeeded({
        remainingPct: 90.39,
        riskPct: 2,
        rewardR: 1.5,
      }),
    ).toBe(4);
    expect(
      computeRecoveryWinsNeeded({ remainingPct: 90.39, riskPct: 2, rewardR: 2 }),
    ).toBe(3);

    // 10 losses at 2% risk -> 81.7% remaining equity
    expect(
      computeRecoveryWinsNeeded({ remainingPct: 81.7, riskPct: 2, rewardR: 1 }),
    ).toBe(11);
    expect(
      computeRecoveryWinsNeeded({
        remainingPct: 81.7,
        riskPct: 2,
        rewardR: 1.5,
      }),
    ).toBe(7);
    expect(
      computeRecoveryWinsNeeded({ remainingPct: 81.7, riskPct: 2, rewardR: 2 }),
    ).toBe(6);

    // Verify mathematical invariant: n wins reaches >= 100% while (n - 1) wins stays < 100%
    for (const rewardR of RECOVERY_REWARD_OPTIONS) {
      const n = computeRecoveryWinsNeeded({
        remainingPct: 90.39,
        riskPct: 2,
        rewardR,
      });
      const factor = 1 + (2 * rewardR) / 100;
      expect(90.39 * Math.pow(factor, n)).toBeGreaterThanOrEqual(100);
      expect(90.39 * Math.pow(factor, n - 1)).toBeLessThan(100);
    }
  });

  it("computeRecoveryWinsNeeded handles 1-win recovery, exact power boundaries, and tiny drawdowns", () => {
    // Single 2R win (+3%) recovers 98.5% -> 101.455% >= 100%
    expect(
      computeRecoveryWinsNeeded({ remainingPct: 98.5, riskPct: 1.5, rewardR: 2 }),
    ).toBe(1);

    // Exact IEEE-754 integer boundary: 80% * (1.25)^1 === 100% -> exactly 1 win
    expect(
      computeRecoveryWinsNeeded({ remainingPct: 80, riskPct: 12.5, rewardR: 2 }),
    ).toBe(1);

    // Exact 2-win boundary: (100 / 1.04^2) * 1.04^2 === 100 -> exactly 2 wins
    expect(
      computeRecoveryWinsNeeded({
        remainingPct: 100 / Math.pow(1.04, 2),
        riskPct: 2,
        rewardR: 2,
      }),
    ).toBe(2);

    // Sub-percent dip still needs at least 1 win
    expect(
      computeRecoveryWinsNeeded({
        remainingPct: 99.99,
        riskPct: 1,
        rewardR: 2,
      }),
    ).toBe(1);
  });

  it("computeRecoveryWinsNeeded returns 0 when already at >= 100% equity or given invalid inputs", () => {
    expect(
      computeRecoveryWinsNeeded({ remainingPct: 100, riskPct: 1, rewardR: 2 }),
    ).toBe(0);
    expect(
      computeRecoveryWinsNeeded({ remainingPct: 105, riskPct: 1, rewardR: 2 }),
    ).toBe(0);
    expect(
      computeRecoveryWinsNeeded({ remainingPct: 0, riskPct: 1, rewardR: 2 }),
    ).toBe(0);
    expect(
      computeRecoveryWinsNeeded({ remainingPct: -10, riskPct: 1, rewardR: 2 }),
    ).toBe(0);
    expect(
      computeRecoveryWinsNeeded({
        remainingPct: Number.NaN,
        riskPct: 1,
        rewardR: 2,
      }),
    ).toBe(0);
    expect(
      computeRecoveryWinsNeeded({ remainingPct: 95, riskPct: 0, rewardR: 2 }),
    ).toBe(0);
    expect(
      computeRecoveryWinsNeeded({ remainingPct: 95, riskPct: -1, rewardR: 2 }),
    ).toBe(0);
    expect(
      computeRecoveryWinsNeeded({
        remainingPct: 95,
        riskPct: 1,
        rewardR: Number.POSITIVE_INFINITY,
      }),
    ).toBe(0);
    expect(
      computeRecoveryWinsNeeded({ remainingPct: 95, riskPct: 1, rewardR: 0 }),
    ).toBe(0);
  });
});

// ── Part 2: HKEX Board-Lot Cap Fit Filter & 1-Click Fit All Action (6 tests) ─

describe("PersonalRiskDefaultsCard — HKEX Board-Lot Fit Filter & 1-Click Fit All", () => {
  it("hides both filter pills and Fit All button when all 4 HKEX benchmarks fit within cap (default HK$250k / 30% cap)", () => {
    render(<PersonalRiskDefaultsCard />);

    expect(screen.getByTestId("hkex-lot-check-summary")).toHaveTextContent(
      "4/4 fit cap",
    );
    expect(
      screen.queryByTestId("hkex-lot-filter-group"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("hkex-lot-fit-all-btn"),
    ).not.toBeInTheDocument();

    for (const ticker of ["0700.HK", "9988.HK", "1299.HK", "0005.HK"]) {
      expect(
        screen.getByTestId(`hkex-lot-check-${ticker}`),
      ).toBeInTheDocument();
    }
  });

  it("renders All/Fits Cap/Over Cap filter pills and Fit All button on mixed fit (HK$100k / 20% cap), filters rows cleanly, and plays tick strictly on change", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    savePersonalRiskProfile({
      hkAccountHkd: 100_000,
      maxSingleNameCapPct: 20,
    });

    render(<PersonalRiskDefaultsCard />);

    const filterGroup = screen.getByTestId("hkex-lot-filter-group");
    const allBtn = within(filterGroup).getByTestId("hkex-lot-filter-all");
    const fitsBtn = within(filterGroup).getByTestId("hkex-lot-filter-fits");
    const overBtn = within(filterGroup).getByTestId("hkex-lot-filter-over");

    expect(allBtn).toHaveTextContent("All (4)");
    expect(fitsBtn).toHaveTextContent("Fits Cap (2)");
    expect(overBtn).toHaveTextContent("Over Cap (2)");

    // Default active: All (4) with solid brushed-gold active styling
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(fitsBtn).toHaveAttribute("aria-pressed", "false");
    expect(overBtn).toHaveAttribute("aria-pressed", "false");

    const fitAllBtn = screen.getByTestId("hkex-lot-fit-all-btn");
    expect(fitAllBtn).toHaveTextContent("Set HK$210,000 to Fit All");

    // Redundant click on already-active All -> strictly silent
    fireEvent.click(allBtn);
    expect(playSpy).not.toHaveBeenCalled();

    // Switch to Fits Cap -> shows only 9988.HK & 1299.HK, plays tick once
    fireEvent.click(fitsBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenLastCalledWith("tick");
    expect(fitsBtn).toHaveAttribute("aria-pressed", "true");
    expect(fitsBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(screen.getByTestId("hkex-lot-check-9988.HK")).toBeInTheDocument();
    expect(screen.getByTestId("hkex-lot-check-1299.HK")).toBeInTheDocument();
    expect(
      screen.queryByTestId("hkex-lot-check-0700.HK"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("hkex-lot-check-0005.HK"),
    ).not.toBeInTheDocument();

    // Redundant click on active Fits Cap -> strictly silent
    fireEvent.click(fitsBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);

    // Switch to Over Cap -> shows only 0700.HK & 0005.HK, plays tick
    fireEvent.click(overBtn);
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(playSpy).toHaveBeenLastCalledWith("tick");
    expect(overBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("hkex-lot-check-0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("hkex-lot-check-0005.HK")).toBeInTheDocument();
    expect(
      screen.queryByTestId("hkex-lot-check-9988.HK"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("hkex-lot-check-1299.HK"),
    ).not.toBeInTheDocument();
  });

  it("hides filter pills when 0/4 lots fit (non-mixed) while keeping the 1-click Fit All button visible", () => {
    savePersonalRiskProfile({
      hkAccountHkd: 20_000,
      maxSingleNameCapPct: 20,
    });

    render(<PersonalRiskDefaultsCard />);

    expect(screen.getByTestId("hkex-lot-check-summary")).toHaveTextContent(
      "0/4 fit cap",
    );
    expect(
      screen.queryByTestId("hkex-lot-filter-group"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("hkex-lot-fit-all-btn")).toHaveTextContent(
      "Set HK$210,000 to Fit All",
    );

    // All 4 tiles stay visible because effectiveLotFilter falls back to "all"
    for (const ticker of ["0700.HK", "9988.HK", "1299.HK", "0005.HK"]) {
      expect(
        screen.getByTestId(`hkex-lot-check-${ticker}`),
      ).toBeInTheDocument();
    }
  });

  it("auto-falls back effectiveLotFilter to all when account preset changes remove mixed fit", () => {
    savePersonalRiskProfile({
      hkAccountHkd: 100_000,
      maxSingleNameCapPct: 20,
    });

    render(<PersonalRiskDefaultsCard />);

    // Filter down to Over Cap (2 tiles)
    fireEvent.click(screen.getByTestId("hkex-lot-filter-over"));
    expect(
      screen.queryByTestId("hkex-lot-check-9988.HK"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("hkex-lot-check-0700.HK")).toBeInTheDocument();

    // Raise account to HK$250,000 via preset -> 4/4 fit -> filter disappears & all 4 tiles show immediately
    fireEvent.click(screen.getByTestId("risk-profile-hk-preset-250000"));
    expect(screen.getByTestId("hkex-lot-check-summary")).toHaveTextContent(
      "4/4 fit cap",
    );
    expect(
      screen.queryByTestId("hkex-lot-filter-group"),
    ).not.toBeInTheDocument();
    for (const ticker of ["0700.HK", "9988.HK", "1299.HK", "0005.HK"]) {
      expect(
        screen.getByTestId(`hkex-lot-check-${ticker}`),
      ).toBeInTheDocument();
    }
  });

  it("clicking Set HK$X to Fit All persists hkAccountHkd, clears any HK draft, plays complete, and flips all 4 blue chips to Fits Cap", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    savePersonalRiskProfile({
      hkAccountHkd: 100_000,
      maxSingleNameCapPct: 25,
    });

    render(<PersonalRiskDefaultsCard />);

    // Type an incomplete HK custom draft (< min bound so store stays at 100,000 while hkDraft is dirty)
    const hkInput = screen.getByTestId(
      "risk-profile-hk-account",
    ) as HTMLInputElement;
    fireEvent.change(hkInput, { target: { value: "5000" } });
    expect(hkInput.value).toBe("5000");

    // 42,000 / 25% = 168,000 -> rounds up to HK$170,000
    const fitAllBtn = screen.getByTestId("hkex-lot-fit-all-btn");
    expect(fitAllBtn).toHaveTextContent("Set HK$170,000 to Fit All");

    playSpy.mockClear();
    fireEvent.click(fitAllBtn);

    // Persisted cleanly to risk-profile-store
    expect(readPersonalRiskProfile().hkAccountHkd).toBe(170_000);
    expect(hkInput.value).toBe("170000");
    expect(screen.getByTestId("risk-profile-hk-badge")).toHaveTextContent(
      "HK$170,000",
    );

    // Fires strictly "complete" sound once and displays Synced badge
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("complete");
    expect(
      screen.getByTestId("risk-profile-synced-indicator"),
    ).toHaveTextContent("Synced");

    // All 4 flagship blue chips immediately flip to Fits Cap and controls hide
    expect(screen.getByTestId("hkex-lot-check-summary")).toHaveTextContent(
      "4/4 fit cap",
    );
    expect(
      screen.queryByTestId("hkex-lot-filter-group"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("hkex-lot-fit-all-btn"),
    ).not.toBeInTheDocument();
    for (const ticker of ["0700.HK", "9988.HK", "1299.HK", "0005.HK"]) {
      expect(screen.getByTestId(`hkex-lot-verdict-${ticker}`)).toHaveAttribute(
        "data-over-cap",
        "false",
      );
    }
  });

  it("masks Fit All button label and tooltip under Hide $ with zero HK$ or dollar leaks and still upgrades account on click", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    savePersonalRiskProfile({
      hkAccountHkd: 100_000,
      maxSingleNameCapPct: 20,
    });

    render(<PersonalRiskDefaultsCard />);

    const lotCheck = screen.getByTestId("risk-defaults-hkex-lot-check");
    expect(screen.getByTestId("hkex-lot-fit-all-btn")).toHaveTextContent(
      "Set HK$210,000 to Fit All",
    );

    // Turn Hide $ ON
    fireEvent.click(screen.getByTestId("risk-profile-privacy-btn"));

    const fitAllBtn = screen.getByTestId("hkex-lot-fit-all-btn");
    expect(fitAllBtn).toHaveTextContent("Set Min Account to Fit All");
    expect(fitAllBtn.textContent).not.toContain("HK$");
    expect(fitAllBtn.textContent).not.toMatch(/\$\d/);
    expect(fitAllBtn.getAttribute("title")).not.toContain("HK$");
    expect(fitAllBtn.getAttribute("title")).not.toMatch(/\$\d/);
    expect(lotCheck.textContent).not.toContain("HK$");
    expect(lotCheck.textContent).not.toMatch(/\$\d/);

    // Clicking under Hide $ still updates account to HK$210,000 and keeps balances masked
    playSpy.mockClear();
    fireEvent.click(fitAllBtn);
    expect(playSpy).toHaveBeenCalledWith("complete");
    expect(readPersonalRiskProfile().hkAccountHkd).toBe(210_000);
    expect(screen.getByTestId("hkex-lot-check-summary")).toHaveTextContent(
      "4/4 fit cap",
    );
    expect(screen.getByTestId("risk-profile-hk-badge")).toHaveTextContent(
      "••••",
    );
    expect(lotCheck.textContent).not.toContain("HK$");
  });
});

// ── Part 3: Recovery Win-Size Selector & Hard Craft Guardrails (6 tests) ─────

describe("PersonalRiskDefaultsCard — Recovery Win-Size Counter & Craft Guardrails", () => {
  it("renders risk-survival-rr-group with 1R / 1.5R / 2R pills (default 2R active) and exact Wins @ 2R counts inside all 3 drawdown cards", () => {
    render(<PersonalRiskDefaultsCard />);

    const survival = screen.getByTestId("risk-profile-drawdown-survival");
    const rrGroup = within(survival).getByTestId("risk-survival-rr-group");
    expect(rrGroup).toHaveAttribute("role", "group");
    expect(rrGroup).toHaveAttribute("aria-label", "Recovery win multiple");

    const rr1 = within(rrGroup).getByTestId("risk-survival-rr-1");
    const rr15 = within(rrGroup).getByTestId("risk-survival-rr-1.5");
    const rr2 = within(rrGroup).getByTestId("risk-survival-rr-2");

    expect(rr1).toHaveTextContent("1R");
    expect(rr15).toHaveTextContent("1.5R");
    expect(rr2).toHaveTextContent("2R");

    // Default active: 2R with solid Light/Dark brushed-gold tokens
    expect(rr1).toHaveAttribute("aria-pressed", "false");
    expect(rr15).toHaveAttribute("aria-pressed", "false");
    expect(rr2).toHaveAttribute("aria-pressed", "true");
    expect(rr2).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );

    // Default 1.0% risk @ 2R: 3 losses -> 2 wins, 5 losses -> 3 wins, 10 losses -> 6 wins
    expect(screen.getByTestId("risk-survival-wins-3")).toHaveTextContent(
      "Wins @ 2R",
    );
    expect(screen.getByTestId("risk-survival-wins-3")).toHaveTextContent(
      "2 wins",
    );
    expect(screen.getByTestId("risk-survival-wins-5")).toHaveTextContent(
      "Wins @ 2R",
    );
    expect(screen.getByTestId("risk-survival-wins-5")).toHaveTextContent(
      "3 wins",
    );
    expect(screen.getByTestId("risk-survival-wins-10")).toHaveTextContent(
      "Wins @ 2R",
    );
    expect(screen.getByTestId("risk-survival-wins-10")).toHaveTextContent(
      "6 wins",
    );
  });

  it("switches 2R -> 1.5R -> 1R recovery multiples, recalculates all 3 cards live, and plays tick strictly on change", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<PersonalRiskDefaultsCard />);

    const rr1 = screen.getByTestId("risk-survival-rr-1");
    const rr15 = screen.getByTestId("risk-survival-rr-1.5");
    const rr2 = screen.getByTestId("risk-survival-rr-2");

    // Redundant click on default-active 2R -> strictly silent
    fireEvent.click(rr2);
    expect(playSpy).not.toHaveBeenCalled();

    // Switch to 1.5R -> plays tick once, updates counts to 3 / 4 / 7 wins
    fireEvent.click(rr15);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenLastCalledWith("tick");
    expect(rr15).toHaveAttribute("aria-pressed", "true");
    expect(rr2).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("risk-survival-wins-3")).toHaveTextContent(
      "Wins @ 1.5R",
    );
    expect(screen.getByTestId("risk-survival-wins-3")).toHaveTextContent(
      "3 wins",
    );
    expect(screen.getByTestId("risk-survival-wins-5")).toHaveTextContent(
      "4 wins",
    );
    expect(screen.getByTestId("risk-survival-wins-10")).toHaveTextContent(
      "7 wins",
    );

    // Redundant click on active 1.5R -> strictly silent
    fireEvent.click(rr15);
    expect(playSpy).toHaveBeenCalledTimes(1);

    // Switch to 1R -> plays tick, updates counts to 4 / 6 / 11 wins
    fireEvent.click(rr1);
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(playSpy).toHaveBeenLastCalledWith("tick");
    expect(rr1).toHaveAttribute("aria-pressed", "true");
    expect(rr15).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("risk-survival-wins-3")).toHaveTextContent(
      "Wins @ 1R",
    );
    expect(screen.getByTestId("risk-survival-wins-3")).toHaveTextContent(
      "4 wins",
    );
    expect(screen.getByTestId("risk-survival-wins-5")).toHaveTextContent(
      "6 wins",
    );
    expect(screen.getByTestId("risk-survival-wins-10")).toHaveTextContent(
      "11 wins",
    );
  });

  it("recalculates recovery wins live across risk levels including higher compounding drag at 5.0% risk", () => {
    savePersonalRiskProfile({ defaultRiskPct: 5.0 });

    render(<PersonalRiskDefaultsCard />);

    // At 5.0% risk, 10 losses leaves 59.9% equity -> at 1.5R (+7.5%/win) takes 8 wins (vs 7 at 1.0%)
    fireEvent.click(screen.getByTestId("risk-survival-rr-1.5"));
    expect(screen.getByTestId("risk-survival-wins-3")).toHaveTextContent(
      "3 wins",
    );
    expect(screen.getByTestId("risk-survival-wins-5")).toHaveTextContent(
      "4 wins",
    );
    expect(screen.getByTestId("risk-survival-wins-10")).toHaveTextContent(
      "8 wins",
    );

    // Lowering risk back to 0.5% reduces 10-loss 1.5R recovery to 7 wins
    fireEvent.click(screen.getByTestId("risk-profile-risk-0.5"));
    expect(screen.getByTestId("risk-survival-wins-10")).toHaveTextContent(
      "7 wins",
    );
  });

  it("keeps dimensionless recovery win counts visible under Hide $ with zero personal dollar figures inside drawdown survival", () => {
    savePersonalRiskProfile({
      usAccountUsd: 100_000,
      hkAccountHkd: 1_000_000,
      defaultRiskPct: 2.0,
    });

    render(<PersonalRiskDefaultsCard />);

    fireEvent.click(screen.getByTestId("risk-profile-privacy-btn"));

    const survival = screen.getByTestId("risk-profile-drawdown-survival");
    expect(survival.textContent).not.toContain("$");
    expect(survival.textContent).not.toContain("HK$");
    expect(screen.getByTestId("risk-survival-wins-3")).toHaveTextContent(
      "2 wins",
    );
    expect(screen.getByTestId("risk-survival-wins-5")).toHaveTextContent(
      "3 wins",
    );
    expect(screen.getByTestId("risk-survival-wins-10")).toHaveTextContent(
      "6 wins",
    );

    // Changing recovery multiple while Hide $ is active keeps zero $ leaks
    fireEvent.click(screen.getByTestId("risk-survival-rr-1"));
    expect(survival.textContent).not.toContain("$");
    expect(screen.getByTestId("risk-survival-wins-10")).toHaveTextContent(
      "11 wins",
    );
  });

  it("applies al-print-hide print:hidden to interactive filter, Fit All, and recovery controls plus tabular-nums on win lines", () => {
    savePersonalRiskProfile({
      hkAccountHkd: 100_000,
      maxSingleNameCapPct: 20,
    });

    render(<PersonalRiskDefaultsCard />);

    expect(screen.getByTestId("hkex-lot-filter-group")).toHaveClass(
      "al-print-hide",
      "print:hidden",
    );
    expect(screen.getByTestId("hkex-lot-fit-all-btn")).toHaveClass(
      "al-print-hide",
      "print:hidden",
    );
    expect(screen.getByTestId("risk-survival-rr-group")).toHaveClass(
      "al-print-hide",
      "print:hidden",
    );

    for (const streak of [3, 5, 10]) {
      expect(screen.getByTestId(`risk-survival-wins-${streak}`)).toHaveClass(
        "tabular-nums",
      );
    }
  });

  it("enforces solid Light/Dark surfaces, mobile overflow safety, and zero glass/blur/chip-btn artifacts across new controls", () => {
    savePersonalRiskProfile({
      hkAccountHkd: 100_000,
      maxSingleNameCapPct: 20,
    });

    const { container } = render(<PersonalRiskDefaultsCard />);

    const forbiddenGlassClass = ["al", "glass"].join("-");
    const forbiddenBlurToken = ["backdrop", "blur"].join("-");

    expect(container.querySelector(`.${forbiddenGlassClass}`)).toBeNull();
    expect(container.innerHTML).not.toContain(forbiddenGlassClass);
    expect(container.innerHTML).not.toContain(forbiddenBlurToken);

    const filterGroup = screen.getByTestId("hkex-lot-filter-group");
    expect(filterGroup).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
    expect(filterGroup.querySelector(".al-chip-btn")).toBeNull();

    const fitAllBtn = screen.getByTestId("hkex-lot-fit-all-btn");
    expect(fitAllBtn).toHaveClass(
      "min-w-0",
      "max-w-full",
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(fitAllBtn).not.toHaveClass("al-chip-btn");

    const rrGroup = screen.getByTestId("risk-survival-rr-group");
    expect(rrGroup).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
    expect(rrGroup.querySelector(".al-chip-btn")).toBeNull();

    const rrOptions: readonly RecoveryRewardMultiple[] = RECOVERY_REWARD_OPTIONS;
    for (const r of rrOptions) {
      expect(screen.getByTestId(`risk-survival-rr-${r}`)).not.toHaveClass(
        "al-chip-btn",
      );
    }
  });
});
