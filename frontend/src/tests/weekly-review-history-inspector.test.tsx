import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearWeeklyReviewHistory,
  computeSnapshotComparisonVsCurrent,
  saveWeeklyReviewSnapshot,
  WeeklyReviewPacketCard,
  type WeeklyReviewSnapshotRecord,
  type WeeklySnapshotComparison,
} from "@/components/WeeklyReviewPacketCard";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  recordDailyDisciplineProgress,
} from "@/lib/discipline-streak-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
  type TradeJournalEntry,
} from "@/lib/trade-journal-store";

function makeJournalEntry(
  overrides: Partial<TradeJournalEntry> &
    Pick<TradeJournalEntry, "id" | "ticker" | "status">,
): TradeJournalEntry {
  return {
    createdAt: "2026-12-20T08:00:00Z",
    currencyPrefix: overrides.ticker.endsWith(".HK") ? "HK$" : "$",
    direction: "LONG",
    stance: "BULLISH",
    entryPrice: 200,
    stopPrice: 190,
    targetPrice: 225,
    plannedRr: 2.5,
    shares: 25,
    lots: overrides.ticker.endsWith(".HK") ? 1 : null,
    lotSize: overrides.ticker.endsWith(".HK") ? 100 : null,
    notional: 5000,
    riskAmount: 250,
    riskPct: 1.0,
    note: "Disciplined setup",
    lesson: null,
    ...overrides,
  };
}

/**
 * Seeds stores so WeeklyReviewPacketCard computes an exact live Process Score
 * of 74/100 (Grade B): riskRules 20 + discipline 22 + journal 19 + portfolio 13.
 */
function seedLiveScore74(): void {
  savePersonalRiskProfile({
    usAccountUsd: 50_000,
    hkAccountHkd: 400_000,
    defaultRiskPct: 1.0,
    maxSingleNameCapPct: 25,
    preferredBroker: "IBKR",
  });
  for (let day = 19; day <= 24; day += 1) {
    recordDailyDisciplineProgress(
      `2026-12-${String(day).padStart(2, "0")}`,
      3,
    );
  }
  addTradeJournalEntry(
    makeJournalEntry({
      id: "hist-insp-1",
      ticker: "NVDA",
      status: "open",
      plannedRr: 2.5,
      riskPct: 1.0,
    }),
  );
  upsertPortfolioHolding({
    ticker: "NVDA",
    shares: 20,
    avgCost: 195,
    currency: "USD",
  });
}

const FIXED_NOW = new Date("2026-12-24T08:00:00Z");
const FIXED_TODAY_HKT = "2026-12-24"; // ISO week 2026-W52

beforeEach(() => {
  window.localStorage.clear();
  clearWeeklyReviewHistory();
  resetPersonalRiskProfile();
  clearDisciplineHistory();
  clearTradeJournal();
  clearPortfolioState();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearWeeklyReviewHistory();
  resetPersonalRiskProfile();
  clearDisciplineHistory();
  clearTradeJournal();
  clearPortfolioState();
  vi.restoreAllMocks();
});

// ── 1. computeSnapshotComparisonVsCurrent pure unit tests (7 tests) ──────────

describe("computeSnapshotComparisonVsCurrent (pure snapshot comparison helper)", () => {
  it("computes an upward ('up') delta when current score is ahead of a historical week", () => {
    const snap: WeeklyReviewSnapshotRecord = {
      weekKey: "2026-W50",
      dateStamp: "2026-12-10",
      processScore: 62,
      grade: "C",
    };

    const result: WeeklySnapshotComparison = computeSnapshotComparisonVsCurrent(
      snap,
      78,
      "2026-W52",
    );

    expect(result).toEqual({
      weekKey: "2026-W50",
      dateStamp: "2026-12-10",
      snapshotScore: 62,
      snapshotGrade: "C",
      currentScore: 78,
      deltaPoints: 16,
      direction: "up",
      isCurrentWeek: false,
      label: "+16 pts vs W50",
    });
  });

  it("computes a downward ('down') delta when current score trails a historical week", () => {
    const snap: WeeklyReviewSnapshotRecord = {
      weekKey: "2026-W51",
      dateStamp: "2026-12-17",
      processScore: 88,
      grade: "A",
    };

    const result = computeSnapshotComparisonVsCurrent(snap, 74, "2026-W52");

    expect(result).toEqual({
      weekKey: "2026-W51",
      dateStamp: "2026-12-17",
      snapshotScore: 88,
      snapshotGrade: "A",
      currentScore: 74,
      deltaPoints: -14,
      direction: "down",
      isCurrentWeek: false,
      label: "-14 pts vs W51",
    });
  });

  it("computes a 'flat' delta with 'Same score as <shortWeek>' when matching a prior week", () => {
    const snap: WeeklyReviewSnapshotRecord = {
      weekKey: "2026-W49",
      dateStamp: "2026-12-03",
      processScore: 74,
      grade: "B",
    };

    const result = computeSnapshotComparisonVsCurrent(snap, 74, "2026-W52");

    expect(result).toEqual({
      weekKey: "2026-W49",
      dateStamp: "2026-12-03",
      snapshotScore: 74,
      snapshotGrade: "B",
      currentScore: 74,
      deltaPoints: 0,
      direction: "flat",
      isCurrentWeek: false,
      label: "Same score as W49",
    });
  });

  it("labels the current week snapshot as 'Current week baseline' when score is unchanged", () => {
    const snap: WeeklyReviewSnapshotRecord = {
      weekKey: "2026-W52",
      dateStamp: "2026-12-24",
      processScore: 85,
      grade: "A",
    };

    const result = computeSnapshotComparisonVsCurrent(snap, 85, "2026-W52");

    expect(result).toEqual({
      weekKey: "2026-W52",
      dateStamp: "2026-12-24",
      snapshotScore: 85,
      snapshotGrade: "A",
      currentScore: 85,
      deltaPoints: 0,
      direction: "flat",
      isCurrentWeek: true,
      label: "Current week baseline",
    });
  });

  it("shows live drift deltas on the current week snapshot when current score changed after logging", () => {
    const snap: WeeklyReviewSnapshotRecord = {
      weekKey: "2026-W52",
      dateStamp: "2026-12-24",
      processScore: 68,
      grade: "B",
    };

    const upDrift = computeSnapshotComparisonVsCurrent(snap, 80, "2026-W52");
    expect(upDrift.isCurrentWeek).toBe(true);
    expect(upDrift.deltaPoints).toBe(12);
    expect(upDrift.direction).toBe("up");
    expect(upDrift.label).toBe("+12 pts vs W52");

    const downDrift = computeSnapshotComparisonVsCurrent(snap, 61, "2026-W52");
    expect(downDrift.isCurrentWeek).toBe(true);
    expect(downDrift.deltaPoints).toBe(-7);
    expect(downDrift.direction).toBe("down");
    expect(downDrift.label).toBe("-7 pts vs W52");
  });

  it("sanitizes NaN, Infinity, fractional, and out-of-bounds scores into clamped integers [0, 100]", () => {
    const outOfRangeSnap: WeeklyReviewSnapshotRecord = {
      weekKey: "2026-W48",
      dateStamp: "2026-11-26",
      processScore: 142.8,
      grade: "A",
    };
    const clampedHigh = computeSnapshotComparisonVsCurrent(
      outOfRangeSnap,
      -15.4,
      "2026-W52",
    );
    expect(clampedHigh.snapshotScore).toBe(100);
    expect(clampedHigh.currentScore).toBe(0);
    expect(clampedHigh.deltaPoints).toBe(-100);
    expect(clampedHigh.direction).toBe("down");
    expect(clampedHigh.label).toBe("-100 pts vs W48");

    const nanSnap: WeeklyReviewSnapshotRecord = {
      weekKey: "2026-W47",
      dateStamp: "2026-11-19",
      processScore: Number.NaN,
      grade: "D",
    };
    const nanResult = computeSnapshotComparisonVsCurrent(
      nanSnap,
      Number.POSITIVE_INFINITY,
      "2026-W52",
    );
    expect(nanResult.snapshotScore).toBe(0);
    expect(nanResult.currentScore).toBe(0);
    expect(nanResult.deltaPoints).toBe(0);
    expect(nanResult.direction).toBe("flat");
    expect(nanResult.label).toBe("Same score as W47");

    const roundedSnap: WeeklyReviewSnapshotRecord = {
      weekKey: "2026-W46",
      dateStamp: "2026-11-12",
      processScore: 71.6,
      grade: "B",
    };
    const roundedResult = computeSnapshotComparisonVsCurrent(
      roundedSnap,
      79.4,
      "2026-W52",
    );
    expect(roundedResult.snapshotScore).toBe(72);
    expect(roundedResult.currentScore).toBe(79);
    expect(roundedResult.deltaPoints).toBe(7);
    expect(roundedResult.label).toBe("+7 pts vs W46");
  });

  it("falls back to the full weekKey when weekKey has no hyphen separator", () => {
    const customSnap: WeeklyReviewSnapshotRecord = {
      weekKey: "Q4BASELINE",
      dateStamp: "2026-12-01",
      processScore: 50,
      grade: "C",
    };

    const ahead = computeSnapshotComparisonVsCurrent(
      customSnap,
      65,
      "2026-W52",
    );
    expect(ahead.label).toBe("+15 pts vs Q4BASELINE");
    expect(ahead.direction).toBe("up");

    const matched = computeSnapshotComparisonVsCurrent(
      customSnap,
      50,
      "2026-W52",
    );
    expect(matched.label).toBe("Same score as Q4BASELINE");
    expect(matched.direction).toBe("flat");
  });
});

// ── 2. Interactive History Inspector Component Tests (11 tests) ──────────────

describe("WeeklyReviewPacketCard interactive click-to-compare snapshot inspector", () => {
  it("renders history pills as interactive buttons with aria-pressed='false' and keeps inspector hidden initially", () => {
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W50",
      dateStamp: "2026-12-10",
      processScore: 60,
      grade: "C",
    });
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W52",
      dateStamp: "2026-12-24",
      processScore: 74,
      grade: "B",
    });

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const w50Btn = screen.getByTestId("weekly-review-history-item-2026-W50");
    const w52Btn = screen.getByTestId("weekly-review-history-item-2026-W52");

    expect(w50Btn.tagName).toBe("BUTTON");
    expect(w50Btn).toHaveAttribute("type", "button");
    expect(w50Btn).toHaveAttribute("aria-pressed", "false");
    expect(w50Btn).toHaveAttribute("data-selected", "false");
    expect(w50Btn).toHaveAttribute("data-current", "false");
    expect(w50Btn).toHaveAttribute(
      "title",
      "2026-W50 (2026-12-10) · 60/100 · Grade C",
    );
    expect(w50Btn).toHaveTextContent("W50 · 60 (C)");
    expect(w50Btn.className).toContain("cursor-pointer");
    expect(w50Btn.className).toContain("focus-visible:ring-2");

    expect(w52Btn.tagName).toBe("BUTTON");
    expect(w52Btn).toHaveAttribute("aria-pressed", "false");
    expect(w52Btn).toHaveAttribute("data-selected", "false");
    expect(w52Btn).toHaveAttribute("data-current", "true");

    expect(
      screen.queryByTestId("weekly-review-history-inspector"),
    ).not.toBeInTheDocument();
  });

  it("clicking a prior week ahead of live score opens inspector with date, score/grade, emerald 'up' badge, gold selection ring, and plays tick", () => {
    seedLiveScore74();
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W50",
      dateStamp: "2026-12-10",
      processScore: 58,
      grade: "C",
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );
    expect(screen.getByTestId("weekly-review-process-score")).toHaveTextContent(
      "74/100",
    );

    const w50Btn = screen.getByTestId("weekly-review-history-item-2026-W50");
    fireEvent.click(w50Btn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(w50Btn).toHaveAttribute("aria-pressed", "true");
    expect(w50Btn).toHaveAttribute("data-selected", "true");
    expect(w50Btn.className).toContain("ring-1");
    expect(w50Btn.className).toContain("ring-[var(--al-gold)]");

    const inspector = screen.getByTestId("weekly-review-history-inspector");
    expect(inspector).toHaveAttribute("aria-live", "polite");
    expect(inspector).toHaveTextContent(
      "2026-W50 · 2026-12-10 · 58/100 (Grade C)",
    );

    const delta = screen.getByTestId("weekly-review-history-inspector-delta");
    expect(delta).toHaveAttribute("data-direction", "up");
    expect(delta).toHaveTextContent("+16 pts vs W50");
    expect(delta.className).toContain("emerald");
  });

  it("clicking a prior week with a higher historical score renders rose 'down' delta badge", () => {
    seedLiveScore74();
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W51",
      dateStamp: "2026-12-17",
      processScore: 86,
      grade: "A",
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    fireEvent.click(screen.getByTestId("weekly-review-history-item-2026-W51"));

    expect(soundSpy).toHaveBeenCalledWith("tick");
    const inspector = screen.getByTestId("weekly-review-history-inspector");
    expect(inspector).toHaveTextContent(
      "2026-W51 · 2026-12-17 · 86/100 (Grade A)",
    );

    const delta = screen.getByTestId("weekly-review-history-inspector-delta");
    expect(delta).toHaveAttribute("data-direction", "down");
    expect(delta).toHaveTextContent("-12 pts vs W51");
    expect(delta.className).toContain("rose");
  });

  it("clicking a prior week matching today's score renders neutral slate 'flat' delta badge", () => {
    seedLiveScore74();
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W49",
      dateStamp: "2026-12-03",
      processScore: 74,
      grade: "B",
    });

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    fireEvent.click(screen.getByTestId("weekly-review-history-item-2026-W49"));

    const delta = screen.getByTestId("weekly-review-history-inspector-delta");
    expect(delta).toHaveAttribute("data-direction", "flat");
    expect(delta).toHaveTextContent("Same score as W49");
    expect(delta.className).toContain("slate");
  });

  it("clicking a different week switches the inspector cleanly and updates active selection attributes", () => {
    seedLiveScore74();
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W50",
      dateStamp: "2026-12-10",
      processScore: 60,
      grade: "C",
    });
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W51",
      dateStamp: "2026-12-17",
      processScore: 84,
      grade: "B",
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const w50Btn = screen.getByTestId("weekly-review-history-item-2026-W50");
    const w51Btn = screen.getByTestId("weekly-review-history-item-2026-W51");

    fireEvent.click(w50Btn);
    expect(w50Btn).toHaveAttribute("aria-pressed", "true");
    expect(w51Btn).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByTestId("weekly-review-history-inspector-delta"),
    ).toHaveTextContent("+14 pts vs W50");

    soundSpy.mockClear();
    fireEvent.click(w51Btn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(w50Btn).toHaveAttribute("aria-pressed", "false");
    expect(w50Btn).toHaveAttribute("data-selected", "false");
    expect(w51Btn).toHaveAttribute("aria-pressed", "true");
    expect(w51Btn).toHaveAttribute("data-selected", "true");
    expect(
      screen.getByTestId("weekly-review-history-inspector"),
    ).toHaveTextContent("2026-W51 · 2026-12-17 · 84/100 (Grade B)");
    expect(
      screen.getByTestId("weekly-review-history-inspector-delta"),
    ).toHaveTextContent("-10 pts vs W51");
  });

  it("clicking the same selected week pill again toggles the inspector closed and plays tick", () => {
    seedLiveScore74();
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W50",
      dateStamp: "2026-12-10",
      processScore: 60,
      grade: "C",
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const w50Btn = screen.getByTestId("weekly-review-history-item-2026-W50");

    fireEvent.click(w50Btn);
    expect(
      screen.getByTestId("weekly-review-history-inspector"),
    ).toBeInTheDocument();

    soundSpy.mockClear();
    fireEvent.click(w50Btn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(w50Btn).toHaveAttribute("aria-pressed", "false");
    expect(w50Btn).toHaveAttribute("data-selected", "false");
    expect(w50Btn.className).not.toContain("ring-1");
    expect(
      screen.queryByTestId("weekly-review-history-inspector"),
    ).not.toBeInTheDocument();
  });

  it("clicking weekly-review-history-inspector-close closes the inspector, clears pill selection, and plays tick", () => {
    seedLiveScore74();
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W51",
      dateStamp: "2026-12-17",
      processScore: 64,
      grade: "C",
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const w51Btn = screen.getByTestId("weekly-review-history-item-2026-W51");
    fireEvent.click(w51Btn);

    const closeBtn = screen.getByTestId("weekly-review-history-inspector-close");
    expect(closeBtn).toHaveAttribute("aria-label", "Close snapshot comparison");
    expect(closeBtn).toHaveTextContent("Close");

    soundSpy.mockClear();
    fireEvent.click(closeBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByTestId("weekly-review-history-inspector"),
    ).not.toBeInTheDocument();
    expect(w51Btn).toHaveAttribute("aria-pressed", "false");
    expect(w51Btn).toHaveAttribute("data-selected", "false");
  });

  it("clicking the current week pill when score matches logged snapshot displays 'Current week baseline'", () => {
    seedLiveScore74();
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W52",
      dateStamp: "2026-12-24",
      processScore: 74,
      grade: "B",
    });

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const w52Btn = screen.getByTestId("weekly-review-history-item-2026-W52");
    fireEvent.click(w52Btn);

    expect(w52Btn).toHaveAttribute("data-current", "true");
    expect(w52Btn).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByTestId("weekly-review-history-inspector"),
    ).toHaveTextContent("2026-W52 · 2026-12-24 · 74/100 (Grade B)");

    const delta = screen.getByTestId("weekly-review-history-inspector-delta");
    expect(delta).toHaveAttribute("data-direction", "flat");
    expect(delta).toHaveTextContent("Current week baseline");
    expect(delta.className).toContain("slate");
  });

  it("clicking the current week pill reflects live drift when the live Process Score changes after logging", () => {
    // Starts at 10/100 (Grade D) on empty default account
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W52",
      dateStamp: "2026-12-24",
      processScore: 10,
      grade: "D",
    });

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    fireEvent.click(screen.getByTestId("weekly-review-history-item-2026-W52"));
    expect(
      screen.getByTestId("weekly-review-history-inspector-delta"),
    ).toHaveTextContent("Current week baseline");

    // Customize risk profile -> live Process Score rises from 10 -> 20 (+10 live drift vs logged W52)
    act(() => {
      savePersonalRiskProfile({
        usAccountUsd: 50_000,
        hkAccountHkd: 400_000,
        defaultRiskPct: 1.0,
        maxSingleNameCapPct: 25,
        preferredBroker: "IBKR",
      });
    });

    const delta = screen.getByTestId("weekly-review-history-inspector-delta");
    expect(delta).toHaveAttribute("data-direction", "up");
    expect(delta).toHaveTextContent("+10 pts vs W52");
    expect(delta.className).toContain("emerald");
  });

  it("auto-hides the inspector cleanly when history rolls over or clears with zero console errors or useEffect warnings", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      saveWeeklyReviewSnapshot({
        weekKey: "2026-W44",
        dateStamp: "2026-10-29",
        processScore: 52,
        grade: "C",
      });
      saveWeeklyReviewSnapshot({
        weekKey: "2026-W51",
        dateStamp: "2026-12-17",
        processScore: 68,
        grade: "B",
      });

      render(
        <WeeklyReviewPacketCard
          todayHktKey={FIXED_TODAY_HKT}
          now={FIXED_NOW}
        />,
      );

      // 1. Select W44, then push 7 more newer weeks so W44 rolls past the 8-week cap
      fireEvent.click(screen.getByTestId("weekly-review-history-item-2026-W44"));
      expect(
        screen.getByTestId("weekly-review-history-inspector"),
      ).toHaveTextContent("2026-W44");

      act(() => {
        const newerWeeks: WeeklyReviewSnapshotRecord[] = [
          { weekKey: "2026-W45", dateStamp: "2026-11-05", processScore: 54, grade: "C" },
          { weekKey: "2026-W46", dateStamp: "2026-11-12", processScore: 56, grade: "C" },
          { weekKey: "2026-W47", dateStamp: "2026-11-19", processScore: 58, grade: "C" },
          { weekKey: "2026-W48", dateStamp: "2026-11-26", processScore: 60, grade: "C" },
          { weekKey: "2026-W49", dateStamp: "2026-12-03", processScore: 62, grade: "C" },
          { weekKey: "2026-W50", dateStamp: "2026-12-10", processScore: 65, grade: "B" },
          { weekKey: "2026-W52", dateStamp: "2026-12-24", processScore: 72, grade: "B" },
        ];
        for (const rec of newerWeeks) {
          saveWeeklyReviewSnapshot(rec);
        }
      });

      // Strip still visible with 8 weeks, but W44 inspector auto-hid cleanly
      expect(
        screen.getByTestId("weekly-review-history-strip"),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId("weekly-review-history-inspector"),
      ).not.toBeInTheDocument();

      // 2. Select W51, then clear history completely -> strip & inspector unmount cleanly
      fireEvent.click(screen.getByTestId("weekly-review-history-item-2026-W51"));
      expect(
        screen.getByTestId("weekly-review-history-inspector"),
      ).toBeInTheDocument();

      act(() => {
        clearWeeklyReviewHistory();
      });

      expect(
        screen.queryByTestId("weekly-review-history-inspector"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("weekly-review-history-strip"),
      ).not.toBeInTheDocument();
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("enforces print:hidden on close button, mobile-safe wrapping, zero nested interactive controls, and zero .al-glass / backdrop-blur", () => {
    seedLiveScore74();
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W50",
      dateStamp: "2026-12-10",
      processScore: 60,
      grade: "C",
    });
    saveWeeklyReviewSnapshot({
      weekKey: "2026-W52",
      dateStamp: "2026-12-24",
      processScore: 74,
      grade: "B",
    });

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const w50Btn = screen.getByTestId("weekly-review-history-item-2026-W50");
    fireEvent.click(w50Btn);

    const strip = screen.getByTestId("weekly-review-history-strip");
    const inspector = screen.getByTestId("weekly-review-history-inspector");
    const closeBtn = screen.getByTestId("weekly-review-history-inspector-close");

    // Print hiding on close button
    expect(closeBtn.className).toContain("print:hidden");
    expect(closeBtn.className).toContain("al-print-hide");

    // Solid editorial surface & mobile-safe wrapping
    expect(inspector.className).toContain("bg-white");
    expect(inspector.className).toContain("dark:bg-[#161e2e]");
    expect(inspector.className).toContain("min-w-0");
    expect(inspector.className).toContain("max-w-full");
    expect(inspector.className).toContain("flex-wrap");

    // Zero .al-glass, zero backdrop-blur, zero raw $ currency leaks
    expect(strip.innerHTML).not.toContain("al-glass");
    expect(strip.innerHTML).not.toContain("backdrop-blur");
    expect(strip.textContent).not.toContain("$");
    expect(strip.textContent).not.toContain("HK$");

    // Zero nested <a> or <button> inside any <button> or <a> in the strip
    const interactiveElements = strip.querySelectorAll("button, a");
    expect(interactiveElements.length).toBe(3); // 2 week pills + 1 close button
    for (const el of interactiveElements) {
      expect(el.querySelector("button, a")).toBeNull();
    }
  });
});
