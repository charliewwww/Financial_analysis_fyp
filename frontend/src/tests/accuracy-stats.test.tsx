/**
 * Track 148C — 93rd Vitest Suite: `AccuracyStats` Calibration Grade Pill,
 * Animated `.al-magnetic-card` KPI Tiles, Per-Type Accuracy Bars,
 * 1-Click `Copy Stats (.md)` & Strict Calm-Luxury CI Guards.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AccuracyStatsDisplay,
  buildAccuracyStatsMarkdown,
  computeAccuracyCalibrationGrade,
} from "@/components/AccuracyStats";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import type { AccuracyStats } from "@/types/api";

function makeStats(overrides: Partial<AccuracyStats> = {}): AccuracyStats {
  return {
    total: 24,
    checked: 18,
    unchecked: 6,
    direction_correct: 14,
    direction_incorrect: 4,
    direction_accuracy_pct: 77.8,
    avg_absolute_error_pct: 2.35,
    by_signal_type: {
      earnings: { total: 10, correct: 8, accuracy_pct: 80.0 },
      macro: { total: 5, correct: 3, accuracy_pct: 60.0 },
      technical: { total: 3, correct: 1, accuracy_pct: 33.3 },
    },
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── 1. Pure computeAccuracyCalibrationGrade Helper ────────────────────────────

describe("computeAccuracyCalibrationGrade", () => {
  it("returns Grade A (Institutional Edge, strong) at 75% boundary and 85%", () => {
    expect(computeAccuracyCalibrationGrade(75, 4)).toEqual({
      grade: "A",
      label: "Institutional Edge",
      tone: "strong",
    });
    expect(computeAccuracyCalibrationGrade(85, 20)).toEqual({
      grade: "A",
      label: "Institutional Edge",
      tone: "strong",
    });
  });

  it("returns Grade B (Constructive Edge, good) across 60%..74.9%", () => {
    expect(computeAccuracyCalibrationGrade(60, 10)).toEqual({
      grade: "B",
      label: "Constructive Edge",
      tone: "good",
    });
    expect(computeAccuracyCalibrationGrade(74.9, 10)).toEqual({
      grade: "B",
      label: "Constructive Edge",
      tone: "good",
    });
  });

  it("returns Grade C (Balanced Calibration, mixed) across 50%..59.9%", () => {
    expect(computeAccuracyCalibrationGrade(50, 8)).toEqual({
      grade: "C",
      label: "Balanced Calibration",
      tone: "mixed",
    });
    expect(computeAccuracyCalibrationGrade(59.9, 8)).toEqual({
      grade: "C",
      label: "Balanced Calibration",
      tone: "mixed",
    });
  });

  it("returns Grade D (Below Baseline, weak) strictly below 50% when checked > 0", () => {
    expect(computeAccuracyCalibrationGrade(42, 12)).toEqual({
      grade: "D",
      label: "Below Baseline",
      tone: "weak",
    });
    expect(computeAccuracyCalibrationGrade(0, 5)).toEqual({
      grade: "D",
      label: "Below Baseline",
      tone: "weak",
    });
  });

  it("returns Pending (Awaiting Outcomes, pending) when checked <= 0 or accuracy is null/undefined/non-finite", () => {
    const expected = {
      grade: "Pending",
      label: "Awaiting Outcomes",
      tone: "pending",
    } as const;

    expect(computeAccuracyCalibrationGrade(82, 0)).toEqual(expected);
    expect(computeAccuracyCalibrationGrade(0, 0)).toEqual(expected);
    expect(computeAccuracyCalibrationGrade(75, -3)).toEqual(expected);
    expect(computeAccuracyCalibrationGrade(null, 10)).toEqual(expected);
    expect(computeAccuracyCalibrationGrade(undefined, 10)).toEqual(expected);
    expect(computeAccuracyCalibrationGrade(Number.NaN, 10)).toEqual(expected);
    expect(computeAccuracyCalibrationGrade(Number.POSITIVE_INFINITY, 10)).toEqual(
      expected,
    );
  });
});

// ── 2. Pure buildAccuracyStatsMarkdown Helper ─────────────────────────────────

describe("buildAccuracyStatsMarkdown", () => {
  it("builds institutional Markdown audit with header, calibration grade, overall KPI table, and Accuracy by Signal Type table", () => {
    const md = buildAccuracyStatsMarkdown(makeStats());

    expect(md).toContain("# MarketPulse Prediction Accuracy Summary");
    expect(md).toContain(
      "- **Calibration Grade:** Grade A · Institutional Edge",
    );
    expect(md).toContain("| Metric | Value | Detail |");
    expect(md).toContain("| Total Predictions | 24 | 18 checked · 6 unchecked |");
    expect(md).toContain(
      "| Direction Accuracy | 77.8% | 14/18 checked (4 incorrect) |",
    );
    expect(md).toContain(
      "| Avg Absolute Error | 2.35% | Mean 1W magnitude deviation |",
    );
    expect(md).toContain("| Unchecked | 6 | Awaiting price data |");
    expect(md).toContain("## Accuracy by Signal Type");
    expect(md).toContain("| Signal Type | Total | Correct | Accuracy |");
    expect(md).toContain("| earnings | 10 | 8 | 80.0% |");
    expect(md).toContain("| macro | 5 | 3 | 60.0% |");
    expect(md).toContain("| technical | 3 | 1 | 33.3% |");
  });

  it("formats pending/empty stats cleanly with em-dash fallbacks and omits signal type table when empty", () => {
    const pendingStats = makeStats({
      total: 4,
      checked: 0,
      unchecked: 4,
      direction_correct: 0,
      direction_incorrect: 0,
      direction_accuracy_pct: null,
      avg_absolute_error_pct: null,
      by_signal_type: {},
    });

    const md = buildAccuracyStatsMarkdown(pendingStats);

    expect(md).toContain("# MarketPulse Prediction Accuracy Summary");
    expect(md).toContain(
      "- **Calibration Grade:** Grade Pending · Awaiting Outcomes",
    );
    expect(md).toContain("| Direction Accuracy | — | 0/0 checked (0 incorrect) |");
    expect(md).toContain("| Avg Absolute Error | — | Mean 1W magnitude deviation |");
    expect(md).not.toContain("## Accuracy by Signal Type");
    expect(md).not.toContain("NaN");
    expect(md).not.toContain("null");
  });

  it("formats null per-signal-type accuracy_pct as em-dash inside the breakdown table", () => {
    const md = buildAccuracyStatsMarkdown(
      makeStats({
        direction_accuracy_pct: 64.0,
        by_signal_type: {
          catalyst: { total: 2, correct: 0, accuracy_pct: null },
        },
      }),
    );

    expect(md).toContain(
      "- **Calibration Grade:** Grade B · Constructive Edge",
    );
    expect(md).toContain("## Accuracy by Signal Type");
    expect(md).toContain("| catalyst | 2 | 0 | — |");
  });
});

// ── 3. AccuracyStatsDisplay KPI Tiles & Calibration Grade Pill ────────────────

describe("AccuracyStatsDisplay KPI tiles and calibration grade pill", () => {
  it("renders all 4 AnimatedNumber KPI tiles, subtitles, and Grade A emerald pill", () => {
    render(<AccuracyStatsDisplay stats={makeStats()} />);

    expect(screen.getByTestId("accuracy-kpi-total")).toHaveTextContent("24");
    expect(screen.getByTestId("accuracy-kpi-direction")).toHaveTextContent(
      "77.8%",
    );
    expect(screen.getByTestId("accuracy-kpi-error")).toHaveTextContent("2.35%");
    expect(screen.getByTestId("accuracy-kpi-unchecked")).toHaveTextContent("6");

    expect(screen.getByText("Total predictions")).toBeInTheDocument();
    expect(screen.getByText("Direction accuracy")).toBeInTheDocument();
    expect(screen.getByText("14/18 checked")).toBeInTheDocument();
    expect(screen.getByText("Avg absolute error")).toBeInTheDocument();
    expect(screen.getByText("Unchecked")).toBeInTheDocument();
    expect(screen.getByText("awaiting price data")).toBeInTheDocument();

    const pill = screen.getByTestId("accuracy-stats-grade-pill");
    expect(pill).toHaveTextContent("Grade A · Institutional Edge");
    expect(pill).toHaveAttribute("data-grade", "A");
    expect(pill).toHaveAttribute("data-tone", "strong");
    expect(pill.className).toContain("bg-emerald-50");
    expect(pill.className).toContain("text-emerald-800");
  });

  it("renders brushed-gold Grade B pill, amber Grade C pill, rose Grade D pill, and neutral slate Pending pill with em-dash null fallbacks", () => {
    const { rerender } = render(
      <AccuracyStatsDisplay
        stats={makeStats({ direction_accuracy_pct: 66.7, checked: 15 })}
      />,
    );

    const pill = screen.getByTestId("accuracy-stats-grade-pill");
    expect(pill).toHaveTextContent("Grade B · Constructive Edge");
    expect(pill.className).toContain("border-[var(--al-gold)]");
    expect(pill.className).toContain("bg-[#fef9eb]");
    expect(pill.className).toContain("text-[#7c5a00]");
    expect(pill.className).toContain("dark:bg-[#241d0c]");
    expect(pill.className).toContain("dark:text-[#f5d57a]");

    rerender(
      <AccuracyStatsDisplay
        stats={makeStats({ direction_accuracy_pct: 52.5, checked: 10 })}
      />,
    );
    expect(pill).toHaveTextContent("Grade C · Balanced Calibration");
    expect(pill.className).toContain("bg-amber-50");
    expect(pill.className).toContain("text-amber-800");

    rerender(
      <AccuracyStatsDisplay
        stats={makeStats({ direction_accuracy_pct: 42.0, checked: 10 })}
      />,
    );
    expect(pill).toHaveTextContent("Grade D · Below Baseline");
    expect(pill.className).toContain("bg-rose-50");
    expect(pill.className).toContain("text-rose-800");

    rerender(
      <AccuracyStatsDisplay
        stats={makeStats({
          total: 5,
          checked: 0,
          unchecked: 5,
          direction_correct: 0,
          direction_incorrect: 0,
          direction_accuracy_pct: null,
          avg_absolute_error_pct: null,
        })}
      />,
    );
    expect(pill).toHaveTextContent("Grade Pending · Awaiting Outcomes");
    expect(pill.className).toContain("bg-slate-100");
    expect(pill.className).toContain("text-slate-700");
    expect(screen.getByTestId("accuracy-kpi-direction")).toHaveTextContent("—");
    expect(screen.getByTestId("accuracy-kpi-error")).toHaveTextContent("—");
    expect(screen.getByText("0/0 checked")).toBeInTheDocument();
  });
});

// ── 4. Per-Signal-Type Accuracy Bars & Empty Guard ────────────────────────────

describe("AccuracyStatsDisplay per-signal-type accuracy bars", () => {
  it("renders proportional horizontal progress bars with emerald (>=65%), brushed-gold (50%-64.9%), rose (<50%), and neutral (0% null) tones", () => {
    render(
      <AccuracyStatsDisplay
        stats={makeStats({
          by_signal_type: {
            earnings: { total: 10, correct: 7, accuracy_pct: 65.0 },
            macro: { total: 8, correct: 5, accuracy_pct: 64.9 },
            momentum: { total: 6, correct: 3, accuracy_pct: 50.0 },
            technical: { total: 5, correct: 2, accuracy_pct: 40.0 },
            pending_type: { total: 2, correct: 0, accuracy_pct: null },
          },
        })}
      />,
    );

    // Emerald >= 65%
    const earningsBar = screen.getByTestId("accuracy-type-bar-earnings");
    expect(earningsBar).toHaveAttribute("role", "progressbar");
    expect(earningsBar).toHaveAttribute("aria-valuenow", "65");
    expect(earningsBar).toHaveAttribute("aria-valuemin", "0");
    expect(earningsBar).toHaveAttribute("aria-valuemax", "100");
    expect(earningsBar).toHaveAttribute("data-tone", "emerald");
    const earningsFill = screen.getByTestId("accuracy-type-bar-fill-earnings");
    expect(earningsFill).toHaveStyle({ width: "65%" });
    expect(earningsFill.className).toContain("bg-emerald-600");

    // Brushed-gold 50%..64.9%
    const macroBar = screen.getByTestId("accuracy-type-bar-macro");
    expect(macroBar).toHaveAttribute("aria-valuenow", "64.9");
    expect(macroBar).toHaveAttribute("data-tone", "gold");
    const macroFill = screen.getByTestId("accuracy-type-bar-fill-macro");
    expect(macroFill).toHaveStyle({ width: "64.9%" });
    expect(macroFill.className).toContain("bg-[var(--al-gold)]");

    const momentumBar = screen.getByTestId("accuracy-type-bar-momentum");
    expect(momentumBar).toHaveAttribute("aria-valuenow", "50");
    expect(momentumBar).toHaveAttribute("data-tone", "gold");
    expect(
      screen.getByTestId("accuracy-type-bar-fill-momentum").className,
    ).toContain("bg-[var(--al-gold)]");

    // Rose < 50%
    const techBar = screen.getByTestId("accuracy-type-bar-technical");
    expect(techBar).toHaveAttribute("aria-valuenow", "40");
    expect(techBar).toHaveAttribute("data-tone", "rose");
    const techFill = screen.getByTestId("accuracy-type-bar-fill-technical");
    expect(techFill).toHaveStyle({ width: "40%" });
    expect(techFill.className).toContain("bg-rose-600");

    // Neutral 0% when accuracy_pct is null
    const pendingBar = screen.getByTestId("accuracy-type-bar-pending_type");
    expect(pendingBar).toHaveAttribute("role", "progressbar");
    expect(pendingBar).toHaveAttribute("aria-valuenow", "0");
    expect(pendingBar).toHaveAttribute("data-tone", "neutral");
    const pendingFill = screen.getByTestId("accuracy-type-bar-fill-pending_type");
    expect(pendingFill).toHaveStyle({ width: "0%" });
    expect(pendingFill.className).toContain("bg-slate-300");
  });

  it("hides the By Signal Type card completely when by_signal_type is empty", () => {
    render(
      <AccuracyStatsDisplay stats={makeStats({ by_signal_type: {} })} />,
    );

    expect(
      screen.queryByTestId("accuracy-stats-by-type-card"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("By Signal Type")).not.toBeInTheDocument();
    expect(screen.queryAllByRole("progressbar")).toHaveLength(0);
  });
});

// ── 5. 1-Click Copy Stats (.md) Button & Timer Lifecycle ──────────────────────

describe("AccuracyStatsDisplay 1-click Copy Stats button", () => {
  it("copies buildAccuracyStatsMarkdown(stats), plays tick, flips to solid emerald single-SVG Copied (zero duplicate ✓), and resets after 2000ms", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const stats = makeStats();
    render(<AccuracyStatsDisplay stats={stats} />);

    const copyBtn = screen.getByTestId("accuracy-stats-copy-btn");
    expect(copyBtn).toHaveClass("print:hidden");
    expect(copyBtn.textContent?.trim()).toBe("Copy Stats");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith(buildAccuracyStatsMarkdown(stats));
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Solid emerald single-SVG Copied state with ZERO literal "✓"
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn.textContent?.trim()).toBe("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("border-emerald-600");
    expect(copyBtn.className).toContain("text-white");

    // Remains Copied just before 2000ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn.textContent?.trim()).toBe("Copied");

    // Reverts cleanly at 2000ms
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn.textContent?.trim()).toBe("Copy Stats");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
  });

  it("cleans up the pending 2000ms reset timer cleanly on unmount without throwing", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { unmount } = render(<AccuracyStatsDisplay stats={makeStats()} />);

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-stats-copy-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("accuracy-stats-copy-btn")).toHaveTextContent(
      "Copied",
    );

    clearTimeoutSpy.mockClear();
    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    }).not.toThrow();
  });

  it("does not flip to Copied or play tick when copyTextToClipboard returns false", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValueOnce(false);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<AccuracyStatsDisplay stats={makeStats()} />);

    const copyBtn = screen.getByTestId("accuracy-stats-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn.textContent?.trim()).toBe("Copy Stats");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(soundSpy).not.toHaveBeenCalled();
  });
});

// ── 6. Strict Calm-Luxury .al-magnetic-card, Zero-Blur & Source CI Guards ─────

describe("AccuracyStatsDisplay Calm-Luxury DOM and source craft guards", () => {
  it("renders 4 solid opaque .al-magnetic-card KPI tiles and opaque cards with mobile-safe min-w-0 max-w-full classes", () => {
    const { container } = render(<AccuracyStatsDisplay stats={makeStats()} />);

    const magneticTiles = container.querySelectorAll(".al-magnetic-card");
    expect(magneticTiles).toHaveLength(4);

    for (const tile of Array.from(magneticTiles)) {
      expect(tile.className).toContain("bg-slate-50");
      expect(tile.className).toContain("dark:bg-[#0f172a]");
      expect(tile.className).toContain("border-[var(--al-outline)]");
      expect(tile.className).toContain("rounded-xl");
      expect(tile.className).toContain("p-3.5");
    }

    const overallCard = screen.getByTestId("accuracy-stats-overall-card");
    const byTypeCard = screen.getByTestId("accuracy-stats-by-type-card");
    for (const card of [overallCard, byTypeCard]) {
      expect(card.className).toContain("bg-white");
      expect(card.className).toContain("dark:bg-[#161e2e]");
      expect(card.className).toContain("min-w-0");
      expect(card.className).toContain("max-w-full");
    }
  });

  it("enforces strict zero .al-glass, zero backdrop-blur, and zero duplicate checkmarks in rendered DOM and source file", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = render(<AccuracyStatsDisplay stats={makeStats()} />);

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-stats-copy-btn"));
      await Promise.resolve();
    });

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");
    expect(container.textContent).not.toContain("✓");

    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/AccuracyStats.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    expect(source).not.toContain("✓");
  });
});
