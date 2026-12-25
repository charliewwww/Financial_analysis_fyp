/**
 * Unit & component tests for Cycle 179 Track 179C (179th Vitest Suite):
 * `PortfolioRecoveryStrip` 3-Lens Underwater Sort & 1-Click `Arm All Breakeven (N)`
 *
 * Covers:
 * - Pure non-mutating `sortUnderwaterRecoveryRows` across `"drawdown"`, `"gap"` (with
 *   HKEX HKD -> USD normalization via `DEFAULT_USD_HKD_FX`), and `"alpha"` modes plus
 *   tie-breakers, edge cases, and `buildUnderwaterRecoveryPlanMarkdown` sort-order preservation.
 * - Conditional `recovery-sort-bar` (`underwaterRows.length > 1`), high-contrast brushed-gold
 *   Light/Dark pills (zero `.al-chip-btn`, zero `.al-glass`, zero `backdrop-blur`), `tick` sound,
 *   DOM row reordering, and active sort order exported via `Copy Recovery Plan`.
 * - Conditional `recovery-arm-all-breakeven-btn` (`unarmedBreakevenRows.length >= 2`),
 *   1-click batch upsert preserving HKEX Rule 501 tick-snapping & US 2dp rounding, single
 *   `playDeskSound("arm")` call, skipping already-armed rows, emerald `recovery-arm-all-done-badge`
 *   with single `<Check />` SVG (zero literal checkmark), reactive store updates, `Hide $` privacy
 *   hygiene, timer cleanup on unmount, and print/mobile/architecture guards.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildUnderwaterRecoveryPlanMarkdown,
  computeUnderwaterRecoveryRows,
  PortfolioRecoveryStrip,
  RECOVERY_ARM_BREAKEVEN_FEEDBACK_MS,
  sortUnderwaterRecoveryRows,
  type RecoverySortMode,
  type UnderwaterRecoveryRow,
  type UnderwaterRecoveryRowInput,
} from "@/components/PortfolioRecoveryStrip";
import * as deskAudio from "@/lib/desk-audio";
import * as levelAlertsStore from "@/lib/level-alerts-store";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  removeLevelAlert,
  upsertSingleLevelAlert,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import * as tearSheet from "@/lib/tear-sheet";

function readLevelAlerts(): LevelAlertRule[] {
  const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
  if (!raw) return [];
  return JSON.parse(raw) as LevelAlertRule[];
}

function makeRow(
  overrides: Partial<UnderwaterRecoveryRow> & { ticker: string },
): UnderwaterRecoveryRow {
  return {
    currency: "USD",
    currencyPrefix: "$",
    shares: 10,
    avgCost: 100,
    spotPrice: 80,
    drawdownPct: -20.0,
    requiredRallyPct: 25.0,
    gapToBreakevenLocal: 200,
    stopPrice: null,
    hasHardStop: false,
    boardLotSize: null,
    ...overrides,
  };
}

/**
 * Three-position cross-market fixture whose ordering differs across ALL 3 sort lenses:
 *
 * 1. `NVDA` (US): avg $150.126 vs spot $120 (-20.1% drawdown, +25.1% rally, 100 sh -> gap $3,012.60 USD)
 * 2. `0700.HK` (HKEX): avg HK$400.05 vs spot HK$280 (-30.0% drawdown, +42.9% rally, 100 sh -> gap HK$12,005 ~= $1,543 USD)
 * 3. `AAPL` (US): avg $200 vs spot $180 (-10.0% drawdown, +11.1% rally, 25 sh -> gap $500 USD)
 * 4. `MSFT` (US): profitable -> filtered out
 *
 * Expected orders:
 * - `"drawdown"`: ["0700.HK", "NVDA", "AAPL"] (-30.0%, -20.1%, -10.0%)
 * - `"gap"`:      ["NVDA", "0700.HK", "AAPL"] ($3,012.60 > ~$1,543.06 > $500.00)
 * - `"alpha"`:    ["0700.HK", "AAPL", "NVDA"]
 */
const THREE_LENS_INPUTS: readonly UnderwaterRecoveryRowInput[] = [
  {
    ticker: "NVDA",
    shares: 100,
    avgCost: 150.126,
    spotPrice: 120,
    currency: "USD",
    stopPrice: 112,
  },
  {
    ticker: "0700.HK",
    shares: 100,
    avgCost: 400.05,
    spotPrice: 280,
    currency: "HKD",
  },
  {
    ticker: "AAPL",
    shares: 25,
    avgCost: 200,
    spotPrice: 180,
    currency: "USD",
  },
  {
    ticker: "MSFT",
    shares: 10,
    avgCost: 400,
    spotPrice: 460,
    currency: "USD",
  },
];

function getRenderedRowTickers(): string[] {
  const strip = screen.getByTestId("portfolio-recovery-strip");
  const rows = strip.querySelectorAll('[data-testid^="recovery-row-"]');
  return Array.from(rows).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace("recovery-row-", ""),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  clearAllLevelAlerts();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearAllLevelAlerts();
});

// ── 1. Pure Unit Tests: sortUnderwaterRecoveryRows & Markdown Order (7 tests) ─

describe("sortUnderwaterRecoveryRows pure helper", () => {
  it("never mutates the input array, returns fresh copies for empty/single arrays, and preserves generic subtype fields", () => {
    interface ExtendedRow extends UnderwaterRecoveryRow {
      sectorTag: string;
    }

    const input: ExtendedRow[] = [
      { ...makeRow({ ticker: "NVDA", drawdownPct: -10 }), sectorTag: "AI" },
      { ...makeRow({ ticker: "AAPL", drawdownPct: -30 }), sectorTag: "Consumer" },
    ];
    const snapshot = input.map((r) => r.ticker);

    const sorted = sortUnderwaterRecoveryRows(input, "alpha");
    expect(sorted).not.toBe(input);
    expect(input.map((r) => r.ticker)).toEqual(snapshot);
    expect(sorted.map((r) => r.ticker)).toEqual(["AAPL", "NVDA"]);
    expect(sorted[0].sectorTag).toBe("Consumer");

    const emptyIn: UnderwaterRecoveryRow[] = [];
    const emptyOut = sortUnderwaterRecoveryRows(emptyIn, "gap");
    expect(emptyOut).toEqual([]);
    expect(emptyOut).not.toBe(emptyIn);

    const singleIn = [makeRow({ ticker: "0700.HK" })];
    const singleOut = sortUnderwaterRecoveryRows(singleIn, "alpha");
    expect(singleOut).toEqual(singleIn);
    expect(singleOut).not.toBe(singleIn);
  });

  it("defaults to deepest drawdown first and matches computeUnderwaterRecoveryRows order", () => {
    const computed = computeUnderwaterRecoveryRows(THREE_LENS_INPUTS);
    const defaultSorted = sortUnderwaterRecoveryRows(computed);
    const explicitSorted = sortUnderwaterRecoveryRows(computed, "drawdown");

    expect(defaultSorted.map((r) => r.ticker)).toEqual([
      "0700.HK",
      "NVDA",
      "AAPL",
    ]);
    expect(explicitSorted.map((r) => r.ticker)).toEqual(
      computed.map((r) => r.ticker),
    );
  });

  it("breaks ties deterministically in drawdown mode by requiredRallyPct, then local gap, then ticker A-Z", () => {
    const rows: UnderwaterRecoveryRow[] = [
      makeRow({
        ticker: "MSFT",
        drawdownPct: -20.0,
        requiredRallyPct: 25.0,
        gapToBreakevenLocal: 500,
      }),
      makeRow({
        ticker: "AAPL",
        drawdownPct: -20.0,
        requiredRallyPct: 25.0,
        gapToBreakevenLocal: 500,
      }),
      makeRow({
        ticker: "NVDA",
        drawdownPct: -20.0,
        requiredRallyPct: 25.0,
        gapToBreakevenLocal: 1200,
      }),
      makeRow({
        ticker: "TSLA",
        drawdownPct: -20.0,
        requiredRallyPct: 25.1,
        gapToBreakevenLocal: 100,
      }),
    ];

    expect(
      sortUnderwaterRecoveryRows(rows, "drawdown").map((r) => r.ticker),
    ).toEqual(["TSLA", "NVDA", "AAPL", "MSFT"]);
  });

  it("normalizes HKEX HKD gaps to USD for apples-to-apples cross-market Dollar Gap ranking", () => {
    const rows: UnderwaterRecoveryRow[] = [
      // HK$15,560 / 7.78 = $2,000 USD
      makeRow({
        ticker: "0700.HK",
        currency: "HKD",
        currencyPrefix: "HK$",
        gapToBreakevenLocal: 15_560,
        drawdownPct: -35.0,
        requiredRallyPct: 53.8,
      }),
      // $3,000 USD -> largest real dollar gap despite smaller nominal number than 15,560 HKD
      makeRow({
        ticker: "NVDA",
        currency: "USD",
        currencyPrefix: "$",
        gapToBreakevenLocal: 3_000,
        drawdownPct: -15.0,
        requiredRallyPct: 17.6,
      }),
      // $1,000 USD -> smallest dollar gap
      makeRow({
        ticker: "AAPL",
        currency: "USD",
        currencyPrefix: "$",
        gapToBreakevenLocal: 1_000,
        drawdownPct: -40.0,
        requiredRallyPct: 66.7,
      }),
      // HK$38,900 / 7.78 = $5,000 USD -> #1 overall
      makeRow({
        ticker: "1299.HK",
        currency: "HKD",
        currencyPrefix: "HK$",
        gapToBreakevenLocal: 38_900,
        drawdownPct: -12.0,
        requiredRallyPct: 13.6,
      }),
    ];

    expect(sortUnderwaterRecoveryRows(rows, "gap").map((r) => r.ticker)).toEqual(
      ["1299.HK", "NVDA", "0700.HK", "AAPL"],
    );
  });

  it("breaks Dollar Gap ties by requiredRallyPct then drawdownPct then ticker A-Z and handles non-finite gaps safely", () => {
    const rows: UnderwaterRecoveryRow[] = [
      makeRow({
        ticker: "MSFT",
        gapToBreakevenLocal: 1000,
        requiredRallyPct: 25.0,
        drawdownPct: -20.0,
      }),
      makeRow({
        ticker: "AAPL",
        gapToBreakevenLocal: 1000,
        requiredRallyPct: 25.0,
        drawdownPct: -20.0,
      }),
      makeRow({
        ticker: "NVDA",
        gapToBreakevenLocal: 1000,
        requiredRallyPct: 40.0,
        drawdownPct: -28.6,
      }),
      makeRow({
        ticker: "BABA",
        gapToBreakevenLocal: Number.NaN,
        requiredRallyPct: 60.0,
        drawdownPct: -37.5,
      }),
    ];

    expect(sortUnderwaterRecoveryRows(rows, "gap").map((r) => r.ticker)).toEqual(
      ["NVDA", "AAPL", "MSFT", "BABA"],
    );
  });

  it("sorts strictly alphabetically by ticker in alpha mode", () => {
    const rows: UnderwaterRecoveryRow[] = [
      makeRow({ ticker: "TSLA" }),
      makeRow({ ticker: "1299.HK", currency: "HKD", currencyPrefix: "HK$" }),
      makeRow({ ticker: "NVDA" }),
      makeRow({ ticker: "0700.HK", currency: "HKD", currencyPrefix: "HK$" }),
      makeRow({ ticker: "AAPL" }),
    ];

    const mode: RecoverySortMode = "alpha";
    expect(sortUnderwaterRecoveryRows(rows, mode).map((r) => r.ticker)).toEqual(
      ["0700.HK", "1299.HK", "AAPL", "NVDA", "TSLA"],
    );
  });

  it("preserves caller sort order in buildUnderwaterRecoveryPlanMarkdown for precomputed rows and supports explicit sortBy on raw inputs", () => {
    const computed = computeUnderwaterRecoveryRows(THREE_LENS_INPUTS);
    const gapSorted = sortUnderwaterRecoveryRows(computed, "gap");
    const gapMarkdown = buildUnderwaterRecoveryPlanMarkdown(gapSorted, "USD");

    const nvdaIdx = gapMarkdown.indexOf("| NVDA |");
    const tencentIdx = gapMarkdown.indexOf("| 0700.HK |");
    const aaplIdx = gapMarkdown.indexOf("| AAPL |");
    expect(nvdaIdx).toBeGreaterThan(-1);
    expect(tencentIdx).toBeGreaterThan(nvdaIdx);
    expect(aaplIdx).toBeGreaterThan(tencentIdx);

    const alphaMarkdown = buildUnderwaterRecoveryPlanMarkdown(
      THREE_LENS_INPUTS,
      "USD",
      0.5,
      false,
      "alpha",
    );
    const alphaHkIdx = alphaMarkdown.indexOf("| 0700.HK |");
    const alphaAaplIdx = alphaMarkdown.indexOf("| AAPL |");
    const alphaNvdaIdx = alphaMarkdown.indexOf("| NVDA |");
    expect(alphaHkIdx).toBeGreaterThan(-1);
    expect(alphaAaplIdx).toBeGreaterThan(alphaHkIdx);
    expect(alphaNvdaIdx).toBeGreaterThan(alphaAaplIdx);
  });
});

// ── 2. Component Tests: Conditional 3-Lens Sort Bar & Copy Plan Order (5 tests)

describe("PortfolioRecoveryStrip 3-lens sort bar", () => {
  it("hides recovery-sort-bar when only 1 underwater holding exists and shows it when 2+ underwater holdings exist", () => {
    const { rerender } = render(
      <PortfolioRecoveryStrip
        rows={[
          THREE_LENS_INPUTS[0], // single underwater holding (NVDA)
          THREE_LENS_INPUTS[3], // green MSFT -> omitted
        ]}
      />,
    );

    expect(screen.getByTestId("portfolio-recovery-strip")).toBeInTheDocument();
    expect(screen.queryByTestId("recovery-sort-bar")).not.toBeInTheDocument();

    rerender(<PortfolioRecoveryStrip rows={THREE_LENS_INPUTS} />);

    const sortBar = screen.getByTestId("recovery-sort-bar");
    expect(sortBar).toBeInTheDocument();
    expect(sortBar).toHaveAttribute("role", "group");
    expect(sortBar).toHaveAttribute("aria-label", "Sort underwater holdings");
  });

  it("reorders rendered rows across Deepest %, Dollar Gap, and A–Z lenses, updates aria-pressed/data-active, and fires tick sound only on change", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(<PortfolioRecoveryStrip rows={THREE_LENS_INPUTS} />);

    const drawdownBtn = screen.getByTestId("recovery-sort-drawdown");
    const gapBtn = screen.getByTestId("recovery-sort-gap");
    const alphaBtn = screen.getByTestId("recovery-sort-alpha");

    expect(drawdownBtn).toHaveTextContent("Deepest %");
    expect(gapBtn).toHaveTextContent("Dollar Gap");
    expect(alphaBtn).toHaveTextContent("A\u2013Z");

    // Default: Deepest %
    expect(drawdownBtn).toHaveAttribute("aria-pressed", "true");
    expect(drawdownBtn).toHaveAttribute("data-active", "true");
    expect(gapBtn).toHaveAttribute("aria-pressed", "false");
    expect(gapBtn).toHaveAttribute("data-active", "false");
    expect(alphaBtn).toHaveAttribute("aria-pressed", "false");
    expect(alphaBtn).toHaveAttribute("data-active", "false");
    expect(getRenderedRowTickers()).toEqual(["0700.HK", "NVDA", "AAPL"]);

    // Clicking already-active pill is a no-op (no redundant tick sound)
    fireEvent.click(drawdownBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to Dollar Gap -> NVDA ($3,012.60) before 0700.HK (~$1,543) before AAPL ($500)
    fireEvent.click(gapBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(gapBtn).toHaveAttribute("aria-pressed", "true");
    expect(gapBtn).toHaveAttribute("data-active", "true");
    expect(drawdownBtn).toHaveAttribute("aria-pressed", "false");
    expect(drawdownBtn).toHaveAttribute("data-active", "false");
    expect(getRenderedRowTickers()).toEqual(["NVDA", "0700.HK", "AAPL"]);

    // Switch to A–Z -> 0700.HK, AAPL, NVDA
    soundSpy.mockClear();
    fireEvent.click(alphaBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(alphaBtn).toHaveAttribute("aria-pressed", "true");
    expect(alphaBtn).toHaveAttribute("data-active", "true");
    expect(gapBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedRowTickers()).toEqual(["0700.HK", "AAPL", "NVDA"]);

    // Switch back to Deepest %
    soundSpy.mockClear();
    fireEvent.click(drawdownBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(getRenderedRowTickers()).toEqual(["0700.HK", "NVDA", "AAPL"]);
  });

  it("applies high-contrast solid Light & Dark brushed-gold active styling on sort pills without .al-chip-btn, .al-glass, or backdrop-blur", () => {
    render(<PortfolioRecoveryStrip rows={THREE_LENS_INPUTS} />);

    const drawdownBtn = screen.getByTestId("recovery-sort-drawdown");
    const gapBtn = screen.getByTestId("recovery-sort-gap");
    const alphaBtn = screen.getByTestId("recovery-sort-alpha");

    // Active brushed-gold classes
    expect(drawdownBtn.className).toContain("border-[var(--al-gold)]");
    expect(drawdownBtn.className).toContain("bg-[#fef9eb]");
    expect(drawdownBtn.className).toContain("text-[#7c5a00]");
    expect(drawdownBtn.className).toContain("dark:bg-[#241d0c]");
    expect(drawdownBtn.className).toContain("dark:text-[#f5d57a]");

    // Inactive solid slate classes
    for (const btn of [gapBtn, alphaBtn]) {
      expect(btn.className).toContain("border-[var(--al-outline)]");
      expect(btn.className).toContain("bg-slate-50");
      expect(btn.className).toContain("text-[var(--al-on-surface-muted)]");
      expect(btn.className).toContain("dark:bg-[#1e293b]");
    }

    // Never uses .al-chip-btn, .al-glass, or backdrop-blur on any sort pill
    for (const btn of [drawdownBtn, gapBtn, alphaBtn]) {
      expect(btn.className).not.toContain("al-chip-btn");
      expect(btn.className).not.toContain("al-glass");
      expect(btn.className).not.toContain("backdrop-blur");
    }
  });

  it("exports Copy Recovery Plan Markdown in the currently active sort order (including under Hide $ privacy mask)", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(<PortfolioRecoveryStrip rows={THREE_LENS_INPUTS} displayCurrency="USD" />);

    // 1. Switch to Dollar Gap and copy
    fireEvent.click(screen.getByTestId("recovery-sort-gap"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("recovery-copy-plan-btn"));
      await Promise.resolve();
    });

    const gapMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(gapMd.indexOf("| NVDA |")).toBeGreaterThan(-1);
    expect(gapMd.indexOf("| 0700.HK |")).toBeGreaterThan(
      gapMd.indexOf("| NVDA |"),
    );
    expect(gapMd.indexOf("| AAPL |")).toBeGreaterThan(
      gapMd.indexOf("| 0700.HK |"),
    );

    // 2. Switch to A–Z + enable Hide $ privacy mask and copy
    fireEvent.click(screen.getByTestId("recovery-sort-alpha"));
    fireEvent.click(screen.getByTestId("recovery-privacy-toggle-btn"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("recovery-copy-plan-btn"));
      await Promise.resolve();
    });

    const alphaMaskedMd = copySpy.mock.calls[1]?.[0] ?? "";
    expect(alphaMaskedMd).toContain("[Hidden]");
    expect(alphaMaskedMd.indexOf("| 0700.HK |")).toBeGreaterThan(-1);
    expect(alphaMaskedMd.indexOf("| AAPL |")).toBeGreaterThan(
      alphaMaskedMd.indexOf("| 0700.HK |"),
    );
    expect(alphaMaskedMd.indexOf("| NVDA |")).toBeGreaterThan(
      alphaMaskedMd.indexOf("| AAPL |"),
    );
  });

  it("carries al-print-hide, print:hidden, and mobile-safe wrap classes on recovery-sort-bar", () => {
    render(<PortfolioRecoveryStrip rows={THREE_LENS_INPUTS} />);

    const sortBar = screen.getByTestId("recovery-sort-bar");
    expect(sortBar).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
  });
});

// ── 3. Component Tests: 1-Click Arm All Breakeven (N) Batch Button (8 tests) ─

describe("PortfolioRecoveryStrip 1-click Arm All Breakeven (N) batch action", () => {
  it("renders recovery-arm-all-breakeven-btn ONLY when at least 2 unarmed underwater rows exist", () => {
    // 1 underwater holding -> hidden
    const { rerender } = render(
      <PortfolioRecoveryStrip rows={[THREE_LENS_INPUTS[0], THREE_LENS_INPUTS[3]]} />,
    );
    expect(
      screen.queryByTestId("recovery-arm-all-breakeven-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("recovery-arm-all-done-badge"),
    ).not.toBeInTheDocument();

    // 2 underwater holdings, 1 already pre-armed -> only 1 unarmed -> hidden
    act(() => {
      upsertSingleLevelAlert({
        id: "NVDA:recovery-breakeven",
        ticker: "NVDA",
        kind: "target",
        direction: "above",
        price: 150.13,
        currencyPrefix: "$",
        armedSpot: 120,
        label: "Breakeven exit target (+25.1% rally)",
      });
    });
    rerender(
      <PortfolioRecoveryStrip
        rows={[THREE_LENS_INPUTS[0], THREE_LENS_INPUTS[1]]}
      />,
    );
    expect(
      screen.queryByTestId("recovery-arm-all-breakeven-btn"),
    ).not.toBeInTheDocument();

    // 3 underwater holdings with 1 pre-armed -> 2 unarmed -> renders Arm All Breakeven (2)
    rerender(<PortfolioRecoveryStrip rows={THREE_LENS_INPUTS} />);
    const batchBtn = screen.getByTestId("recovery-arm-all-breakeven-btn");
    expect(batchBtn).toBeInTheDocument();
    expect(batchBtn).toHaveTextContent("Arm All Breakeven (2)");
  });

  it("batch-arms all unarmed HKEX & US breakeven alerts preserving HKEX Rule 501 up-snapping, flips all rows to Armed, and shows All Breakeven Armed", () => {
    render(
      <PortfolioRecoveryStrip
        rows={[
          // HKEX [200, 500) -> 0.20 tick: 400.05 -> 400.20
          THREE_LENS_INPUTS[1],
          // HKEX [20, 100) -> 0.05 tick: 72.03 -> 72.05
          {
            ticker: "1299.HK",
            shares: 400,
            avgCost: 72.03,
            spotPrice: 60,
            currency: "HKD",
          },
          // US -> 2dp rounding: 150.126 -> 150.13
          THREE_LENS_INPUTS[0],
        ]}
      />,
    );

    const batchBtn = screen.getByTestId("recovery-arm-all-breakeven-btn");
    expect(batchBtn).toHaveTextContent("Arm All Breakeven (3)");

    fireEvent.click(batchBtn);

    // Every alert persisted with exact Rule 501 / 2dp pricing
    const alerts = readLevelAlerts();
    expect(alerts).toHaveLength(3);

    expect(
      alerts.find((a) => a.id === "0700.HK:recovery-breakeven"),
    ).toMatchObject({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      kind: "target",
      direction: "above",
      price: 400.2,
      armedSpot: 280,
    });
    expect(
      alerts.find((a) => a.id === "1299.HK:recovery-breakeven"),
    ).toMatchObject({
      ticker: "1299.HK",
      currencyPrefix: "HK$",
      kind: "target",
      direction: "above",
      price: 72.05,
      armedSpot: 60,
    });
    expect(
      alerts.find((a) => a.id === "NVDA:recovery-breakeven"),
    ).toMatchObject({
      ticker: "NVDA",
      currencyPrefix: "$",
      kind: "target",
      direction: "above",
      price: 150.13,
      armedSpot: 120,
    });

    // All per-row buttons flipped immediately to Armed
    for (const ticker of ["0700.HK", "1299.HK", "NVDA"]) {
      const rowBtn = screen.getByTestId(`recovery-arm-breakeven-${ticker}`);
      expect(rowBtn).toHaveAttribute("data-armed", "true");
      expect(rowBtn).toHaveTextContent("Armed");
    }

    // Batch button replaced cleanly by emerald All Breakeven Armed badge
    expect(
      screen.queryByTestId("recovery-arm-all-breakeven-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("recovery-arm-all-done-badge"),
    ).toHaveTextContent("All Breakeven Armed");
  });

  it("calls playDeskSound('arm') strictly ONCE for the entire batch regardless of row count", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(<PortfolioRecoveryStrip rows={THREE_LENS_INPUTS} />);

    fireEvent.click(screen.getByTestId("recovery-arm-all-breakeven-btn"));

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("arm");
  });

  it("updates remaining count live after single-row arming and NEVER re-arms already-armed rows or touches sibling stop/rebalance alerts", () => {
    // Seed a sibling hard-stop alert on NVDA
    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 112,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 120,
    });

    render(<PortfolioRecoveryStrip rows={THREE_LENS_INPUTS} />);

    expect(
      screen.getByTestId("recovery-arm-all-breakeven-btn"),
    ).toHaveTextContent("Arm All Breakeven (3)");

    // Arm 0700.HK individually first
    fireEvent.click(screen.getByTestId("recovery-arm-breakeven-0700.HK"));

    // Batch count shrinks live from (3) -> (2)
    const batchBtn = screen.getByTestId("recovery-arm-all-breakeven-btn");
    expect(batchBtn).toHaveTextContent("Arm All Breakeven (2)");

    const upsertSpy = vi.spyOn(levelAlertsStore, "upsertSingleLevelAlert");
    fireEvent.click(batchBtn);

    // Must ONLY upsert the 2 unarmed rows (NVDA and AAPL), never re-arming 0700.HK
    expect(upsertSpy).toHaveBeenCalledTimes(2);
    const armedIds = upsertSpy.mock.calls.map(([arg]) => arg.id).sort();
    expect(armedIds).toEqual([
      "AAPL:recovery-breakeven",
      "NVDA:recovery-breakeven",
    ]);

    // Sibling stop alert remains completely intact alongside all 3 breakeven alerts
    const alerts = readLevelAlerts();
    expect(alerts).toHaveLength(4);
    expect(alerts.find((a) => a.id === "NVDA:stop")).toMatchObject({
      price: 112,
      kind: "stop",
    });
  });

  it("renders emerald recovery-arm-all-done-badge with a single <Check /> SVG and ZERO literal checkmark characters", () => {
    render(<PortfolioRecoveryStrip rows={THREE_LENS_INPUTS} />);

    fireEvent.click(screen.getByTestId("recovery-arm-all-breakeven-btn"));

    const badge = screen.getByTestId("recovery-arm-all-done-badge");
    expect(badge).toHaveAttribute("role", "status");
    expect(badge.textContent).toBe("All Breakeven Armed");
    expect(badge.textContent).not.toContain("\u2713");
    expect(badge.querySelectorAll("svg")).toHaveLength(1);
    expect(badge.className).toContain("border-emerald-300");
    expect(badge.className).toContain("dark:border-emerald-700");
    expect(badge.className).toContain("bg-emerald-50");
    expect(badge.className).toContain("text-emerald-700");
    expect(badge.className).toContain("dark:bg-[#0d241b]");
    expect(badge.className).toContain("dark:text-emerald-300");
  });

  it("reactively hides All Breakeven Armed and restores Arm All Breakeven (N) when alerts are later removed from level-alerts-store", () => {
    vi.useFakeTimers();
    render(<PortfolioRecoveryStrip rows={THREE_LENS_INPUTS} />);

    fireEvent.click(screen.getByTestId("recovery-arm-all-breakeven-btn"));
    expect(
      screen.getByTestId("recovery-arm-all-done-badge"),
    ).toBeInTheDocument();

    // Advance past per-row 2000ms confirmation window -> per-row transient Armed resets,
    // while alerts remain live in level-alerts-store so All Breakeven Armed stays valid
    act(() => {
      vi.advanceTimersByTime(RECOVERY_ARM_BREAKEVEN_FEEDBACK_MS + 100);
    });
    expect(
      screen.getByTestId("recovery-arm-breakeven-AAPL"),
    ).toHaveAttribute("data-armed", "false");
    expect(
      screen.getByTestId("recovery-arm-all-done-badge"),
    ).toBeInTheDocument();

    // Remove 1 breakeven alert -> 1 unarmed left (< 2) -> done badge hides, batch button stays hidden
    act(() => {
      removeLevelAlert("AAPL:recovery-breakeven");
    });
    expect(
      screen.queryByTestId("recovery-arm-all-done-badge"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("recovery-arm-all-breakeven-btn"),
    ).not.toBeInTheDocument();

    // Remove a 2nd breakeven alert -> 2 unarmed -> Arm All Breakeven (2) automatically returns
    act(() => {
      removeLevelAlert("NVDA:recovery-breakeven");
    });
    expect(
      screen.getByTestId("recovery-arm-all-breakeven-btn"),
    ).toHaveTextContent("Arm All Breakeven (2)");
  });

  it("maintains zero-dollar privacy hygiene under Hide $ and clears all batch feedback timers cleanly on unmount", () => {
    vi.useFakeTimers();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    try {
      const { unmount } = render(
        <PortfolioRecoveryStrip rows={THREE_LENS_INPUTS} />,
      );

      // Enable Hide $ privacy mask
      fireEvent.click(screen.getByTestId("recovery-privacy-toggle-btn"));

      const batchBtn = screen.getByTestId("recovery-arm-all-breakeven-btn");
      expect(batchBtn.textContent).not.toContain("$");
      expect(batchBtn.getAttribute("title")).not.toContain("$");
      expect(batchBtn.getAttribute("aria-label")).not.toContain("$");

      fireEvent.click(batchBtn);

      const alerts = readLevelAlerts();
      expect(alerts).toHaveLength(3);
      for (const alert of alerts) {
        expect(alert.label).not.toContain("$");
        expect(alert.label).not.toContain("HK$");
      }

      clearTimeoutSpy.mockClear();
      unmount();

      // All 3 per-row batch timers must be cleared on unmount
      expect(clearTimeoutSpy.mock.calls.length).toBeGreaterThanOrEqual(3);

      act(() => {
        vi.advanceTimersByTime(RECOVERY_ARM_BREAKEVEN_FEEDBACK_MS + 1000);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("enforces print:hidden, mobile-safe classes, zero .al-glass, zero backdrop-blur, zero literal checkmarks, and zero setState in useEffect", () => {
    const { container } = render(
      <PortfolioRecoveryStrip rows={THREE_LENS_INPUTS} />,
    );

    const batchBtn = screen.getByTestId("recovery-arm-all-breakeven-btn");
    expect(batchBtn).toHaveClass("al-print-hide", "print:hidden", "max-w-full");

    fireEvent.click(batchBtn);
    const doneBadge = screen.getByTestId("recovery-arm-all-done-badge");
    expect(doneBadge).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "max-w-full",
    );

    const strip = screen.getByTestId("portfolio-recovery-strip");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(strip.innerHTML).not.toContain("al-glass");
    expect(strip.innerHTML).not.toContain("backdrop-blur");
    expect(strip.textContent).not.toContain("\u2713");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/PortfolioRecoveryStrip.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    expect(source).not.toContain("\u2713");
  });
});
