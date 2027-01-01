/**
 * Unit & component tests for Cycle 193 Track 193C (218th Vitest Suite):
 * `PortfolioRecoveryStrip` Dual-Market Underwater Filter (`All / HKEX / US`)
 * & 1-Click `Arm All Breakevens (N)` Visible-Scope Batch Guardrail.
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
  buildUnderwaterRecoveryPlanMarkdown,
  collectUnarmedBreakevenPayloads,
  computeUnderwaterRecoveryRows,
  filterUnderwaterRowsByMarket,
  PortfolioRecoveryStrip,
  RECOVERY_ARM_BREAKEVEN_FEEDBACK_MS,
  type RecoveryMarketFilter,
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
 * Dual-market 4-underwater + 1-green fixture (2 HKEX + 2 US underwater):
 * - 0700.HK (HKEX): avg 400.05 vs spot 280 (-30.0%, gap HK$12,005 ~= $1,543 USD, Rule 501 tick-up -> 400.20)
 * - NVDA (US):      avg 150.126 vs spot 120 (-20.1%, gap $3,012.60 USD, 2dp -> 150.13)
 * - 1299.HK (HKEX): avg 72.03 vs spot 60 (-16.7%, gap HK$4,812 ~= $619 USD, Rule 501 tick-up -> 72.05)
 * - AAPL (US):      avg 200.00 vs spot 180 (-10.0%, gap $500 USD, 2dp -> 200.00)
 * - MSFT (US):      profitable -> omitted
 */
const DUAL_MARKET_INPUTS: readonly UnderwaterRecoveryRowInput[] = [
  {
    ticker: "0700.HK",
    shares: 100,
    avgCost: 400.05,
    spotPrice: 280,
    currency: "HKD",
  },
  {
    ticker: "NVDA",
    shares: 100,
    avgCost: 150.126,
    spotPrice: 120,
    currency: "USD",
    stopPrice: 112,
  },
  {
    ticker: "1299.HK",
    shares: 400,
    avgCost: 72.03,
    spotPrice: 60,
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

// ── Part 1: Exported Pure Helpers & Markdown Market Filter (7 tests) ─────────

describe("filterUnderwaterRowsByMarket & collectUnarmedBreakevenPayloads pure helpers", () => {
  it("filterUnderwaterRowsByMarket returns non-mutating shallow copy for all, HKEX-only for hkex, and US-only for us", () => {
    const computed = computeUnderwaterRecoveryRows(DUAL_MARKET_INPUTS);
    const snapshot = computed.map((r) => r.ticker);

    const allRows = filterUnderwaterRowsByMarket(computed, "all");
    expect(allRows).not.toBe(computed);
    expect(allRows.map((r) => r.ticker)).toEqual([
      "0700.HK",
      "NVDA",
      "1299.HK",
      "AAPL",
    ]);

    const hkexRows = filterUnderwaterRowsByMarket(computed, "hkex");
    expect(hkexRows.map((r) => r.ticker)).toEqual(["0700.HK", "1299.HK"]);

    const usRows = filterUnderwaterRowsByMarket(computed, "us");
    expect(usRows.map((r) => r.ticker)).toEqual(["NVDA", "AAPL"]);

    // Original input array untouched
    expect(computed.map((r) => r.ticker)).toEqual(snapshot);
  });

  it("filterUnderwaterRowsByMarket classifies HKEX via either HKD currency or case-insensitive .HK suffix fallback", () => {
    const rows: UnderwaterRecoveryRow[] = [
      makeRow({
        ticker: "9988.hk",
        currency: "USD", // suffix fallback must still classify as HKEX
        currencyPrefix: "$",
      }),
      makeRow({
        ticker: "HSI-ETF",
        currency: "HKD", // currency classification without .HK suffix
        currencyPrefix: "HK$",
      }),
      makeRow({
        ticker: "NVDA",
        currency: "USD",
        currencyPrefix: "$",
      }),
    ];

    expect(
      filterUnderwaterRowsByMarket(rows, "hkex").map((r) => r.ticker),
    ).toEqual(["9988.hk", "HSI-ETF"]);
    expect(
      filterUnderwaterRowsByMarket(rows, "us").map((r) => r.ticker),
    ).toEqual(["NVDA"]);
  });

  it("filterUnderwaterRowsByMarket handles empty and single-market inputs cleanly across all RecoveryMarketFilter values", () => {
    const empty: UnderwaterRecoveryRow[] = [];
    const filters: readonly RecoveryMarketFilter[] = ["all", "hkex", "us"];
    for (const f of filters) {
      const out = filterUnderwaterRowsByMarket(empty, f);
      expect(out).toEqual([]);
      expect(out).not.toBe(empty);
    }

    const usOnly = [makeRow({ ticker: "NVDA" }), makeRow({ ticker: "AAPL" })];
    expect(filterUnderwaterRowsByMarket(usOnly, "hkex")).toEqual([]);
    expect(filterUnderwaterRowsByMarket(usOnly, "us").map((r) => r.ticker)).toEqual(
      ["NVDA", "AAPL"],
    );
  });

  it("collectUnarmedBreakevenPayloads collects ordered payloads preserving official HKEX Rule 501 tick-snap and US 2dp rounding", () => {
    const computed = computeUnderwaterRecoveryRows(DUAL_MARKET_INPUTS);
    const payloads = collectUnarmedBreakevenPayloads(computed, {});

    expect(payloads.map((p) => p.ticker)).toEqual([
      "0700.HK",
      "NVDA",
      "1299.HK",
      "AAPL",
    ]);
    expect(payloads[0]).toMatchObject({
      id: "0700.HK:recovery-breakeven",
      currencyPrefix: "HK$",
      kind: "target",
      direction: "above",
      price: 400.2,
      armedSpot: 280,
    });
    expect(payloads[1]).toMatchObject({
      id: "NVDA:recovery-breakeven",
      currencyPrefix: "$",
      price: 150.13,
      armedSpot: 120,
    });
    expect(payloads[2]).toMatchObject({
      id: "1299.HK:recovery-breakeven",
      currencyPrefix: "HK$",
      price: 72.05,
      armedSpot: 60,
    });
    expect(payloads[3]).toMatchObject({
      id: "AAPL:recovery-breakeven",
      currencyPrefix: "$",
      price: 200,
      armedSpot: 180,
    });
  });

  it("collectUnarmedBreakevenPayloads skips truthy armedMap tickers, keeps falsy entries eligible, and defaults armedMap when omitted", () => {
    const computed = computeUnderwaterRecoveryRows(DUAL_MARKET_INPUTS);

    const partial = collectUnarmedBreakevenPayloads(computed, {
      "0700.HK": true,
      NVDA: false,
      AAPL: true,
    });
    expect(partial.map((p) => p.ticker)).toEqual(["NVDA", "1299.HK"]);

    // Default omitted armedMap returns all 4
    expect(collectUnarmedBreakevenPayloads(computed)).toHaveLength(4);
  });

  it("collectUnarmedBreakevenPayloads skips invalid or non-underwater rows and deduplicates deterministic alert IDs", () => {
    const rows: UnderwaterRecoveryRow[] = [
      makeRow({ ticker: "0700.HK", currency: "HKD", currencyPrefix: "HK$", avgCost: 400.05, spotPrice: 320 }),
      makeRow({ ticker: "0700.hk", currency: "HKD", currencyPrefix: "HK$", avgCost: 410, spotPrice: 320 }), // duplicate normalized ID
      makeRow({ ticker: "MSFT", avgCost: 400, spotPrice: 450 }), // not underwater
      makeRow({ ticker: "   ", avgCost: 100, spotPrice: 80 }), // blank ticker
      makeRow({ ticker: "BAD", avgCost: Number.NaN, spotPrice: 80 }), // invalid avgCost
      makeRow({ ticker: "NVDA", avgCost: 150, spotPrice: 120 }),
    ];

    const payloads = collectUnarmedBreakevenPayloads(rows, {});
    expect(payloads.map((p) => p.id)).toEqual([
      "0700.HK:recovery-breakeven",
      "NVDA:recovery-breakeven",
    ]);
    expect(payloads[0].price).toBe(400.2);
  });

  it("buildUnderwaterRecoveryPlanMarkdown filters rows and prints Market Filter label for hkex/us while staying backward-compatible for all", () => {
    const hkMd = buildUnderwaterRecoveryPlanMarkdown(
      DUAL_MARKET_INPUTS,
      "HKD",
      0.5,
      false,
      "drawdown",
      "hkex",
    );
    expect(hkMd).toContain("- **Market Filter:** HKEX");
    expect(hkMd).toContain("- **Underwater Positions:** 2");
    expect(hkMd).toContain("| 0700.HK |");
    expect(hkMd).toContain("| 1299.HK |");
    expect(hkMd).not.toContain("| NVDA |");
    expect(hkMd).not.toContain("| AAPL |");

    const usMd = buildUnderwaterRecoveryPlanMarkdown(
      DUAL_MARKET_INPUTS,
      "USD",
      0.5,
      true,
      "alpha",
      "us",
    );
    expect(usMd).toContain("- **Market Filter:** US");
    expect(usMd).toContain("[Hidden]");
    expect(usMd.indexOf("| AAPL |")).toBeGreaterThan(-1);
    expect(usMd.indexOf("| NVDA |")).toBeGreaterThan(usMd.indexOf("| AAPL |"));
    expect(usMd).not.toContain("| 0700.HK |");

    const allMd = buildUnderwaterRecoveryPlanMarkdown(
      DUAL_MARKET_INPUTS,
      "HKD",
      0.5,
      false,
      "drawdown",
      "all",
    );
    expect(allMd).not.toContain("**Market Filter:**");
    expect(allMd).toContain("- **Underwater Positions:** 4");
  });
});

// ── Part 2: Conditional Dual-Market Filter (6 tests) ─────────────────────────

describe("PortfolioRecoveryStrip conditional dual-market filter", () => {
  it("hides recovery-market-filter-group for single-market portfolios (US-only or HKEX-only) and shows it when both markets are underwater", () => {
    const { rerender } = render(
      <PortfolioRecoveryStrip
        rows={[DUAL_MARKET_INPUTS[1], DUAL_MARKET_INPUTS[3]]} // US-only: NVDA + AAPL
      />,
    );
    expect(
      screen.queryByTestId("recovery-market-filter-group"),
    ).not.toBeInTheDocument();

    rerender(
      <PortfolioRecoveryStrip
        rows={[DUAL_MARKET_INPUTS[0], DUAL_MARKET_INPUTS[2]]} // HKEX-only: 0700.HK + 1299.HK
      />,
    );
    expect(
      screen.queryByTestId("recovery-market-filter-group"),
    ).not.toBeInTheDocument();

    rerender(<PortfolioRecoveryStrip rows={DUAL_MARKET_INPUTS} />);
    const group = screen.getByTestId("recovery-market-filter-group");
    expect(group).toBeInTheDocument();
    expect(group).toHaveAttribute("role", "group");
    expect(group).toHaveAttribute(
      "aria-label",
      "Filter underwater holdings by market",
    );
  });

  it("renders All/HKEX/US solid brushed-gold pills (zero .al-chip-btn), filters displayed rows, and plays tick strictly on change", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(<PortfolioRecoveryStrip rows={DUAL_MARKET_INPUTS} />);

    const group = screen.getByTestId("recovery-market-filter-group");
    const allBtn = within(group).getByTestId("recovery-market-all");
    const hkexBtn = within(group).getByTestId("recovery-market-hkex");
    const usBtn = within(group).getByTestId("recovery-market-us");

    expect(allBtn).toHaveTextContent("All (4)");
    expect(hkexBtn).toHaveTextContent("HKEX (2)");
    expect(usBtn).toHaveTextContent("US (2)");

    // Default active: All (4) with high-contrast Light/Dark brushed-gold tokens
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("data-active", "true");
    expect(allBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    for (const btn of [allBtn, hkexBtn, usBtn]) {
      expect(btn.className).not.toContain("al-chip-btn");
    }

    // Redundant click on active All -> strictly silent
    fireEvent.click(allBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to HKEX -> plays tick once, shows strictly 0700.HK and 1299.HK
    fireEvent.click(hkexBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(hkexBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkexBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedRowTickers()).toEqual(["0700.HK", "1299.HK"]);

    // Redundant click on active HKEX -> strictly silent
    fireEvent.click(hkexBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switch to US -> plays tick, shows strictly NVDA and AAPL
    fireEvent.click(usBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(getRenderedRowTickers()).toEqual(["NVDA", "AAPL"]);

    // Switch back to All -> shows all 4 underwater rows
    fireEvent.click(allBtn);
    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(getRenderedRowTickers()).toEqual([
      "0700.HK",
      "NVDA",
      "1299.HK",
      "AAPL",
    ]);
  });

  it("preserves active sort order (Deepest %, Dollar Gap, A–Z) inside each market filter slice", () => {
    render(<PortfolioRecoveryStrip rows={DUAL_MARKET_INPUTS} />);

    // Sort A–Z -> all order is 0700.HK, 1299.HK, AAPL, NVDA
    fireEvent.click(screen.getByTestId("recovery-sort-alpha"));
    expect(getRenderedRowTickers()).toEqual([
      "0700.HK",
      "1299.HK",
      "AAPL",
      "NVDA",
    ]);

    // Filter to US -> AAPL stays before NVDA
    fireEvent.click(screen.getByTestId("recovery-market-us"));
    expect(getRenderedRowTickers()).toEqual(["AAPL", "NVDA"]);

    // Switch sort to Dollar Gap while on US -> NVDA ($3,012.60) moves ahead of AAPL ($500)
    fireEvent.click(screen.getByTestId("recovery-sort-gap"));
    expect(getRenderedRowTickers()).toEqual(["NVDA", "AAPL"]);

    // Switch to HKEX -> Dollar Gap keeps 0700.HK (~$1,543) ahead of 1299.HK (~$619)
    fireEvent.click(screen.getByTestId("recovery-market-hkex"));
    expect(getRenderedRowTickers()).toEqual(["0700.HK", "1299.HK"]);
  });

  it("auto-falls back effectiveMarketFilter to all via pure derived state when updates eliminate one market", () => {
    const { rerender } = render(
      <PortfolioRecoveryStrip rows={DUAL_MARKET_INPUTS} />,
    );

    // Filter down to HKEX (2 rows)
    fireEvent.click(screen.getByTestId("recovery-market-hkex"));
    expect(getRenderedRowTickers()).toEqual(["0700.HK", "1299.HK"]);

    // Rerender with HKEX holdings recovered (only US holdings remain underwater)
    rerender(
      <PortfolioRecoveryStrip
        rows={[DUAL_MARKET_INPUTS[1], DUAL_MARKET_INPUTS[3]]}
      />,
    );

    // Filter group disappears and remaining US rows are immediately visible (zero stale empty list)
    expect(
      screen.queryByTestId("recovery-market-filter-group"),
    ).not.toBeInTheDocument();
    expect(getRenderedRowTickers()).toEqual(["NVDA", "AAPL"]);
  });

  it("exports strictly the filtered market's rows and active Market Filter label via Copy Recovery Plan (including under Hide $)", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioRecoveryStrip
        rows={DUAL_MARKET_INPUTS}
        displayCurrency="HKD"
      />,
    );

    // Filter to HKEX and copy
    fireEvent.click(screen.getByTestId("recovery-market-hkex"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("recovery-copy-plan-btn"));
      await Promise.resolve();
    });

    const hkMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(hkMd).toContain("- **Market Filter:** HKEX");
    expect(hkMd).toContain("- **Underwater Positions:** 2");
    expect(hkMd).toContain("| 0700.HK |");
    expect(hkMd).toContain("| 1299.HK |");
    expect(hkMd).not.toContain("| NVDA |");
    expect(hkMd).not.toContain("| AAPL |");

    // Filter to US + enable Hide $ and copy
    fireEvent.click(screen.getByTestId("recovery-market-us"));
    fireEvent.click(screen.getByTestId("recovery-privacy-toggle-btn"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("recovery-copy-plan-btn"));
      await Promise.resolve();
    });

    const usMaskedMd = copySpy.mock.calls[1]?.[0] ?? "";
    expect(usMaskedMd).toContain("- **Market Filter:** US");
    expect(usMaskedMd).toContain("[Hidden]");
    expect(usMaskedMd).toContain("| NVDA |");
    expect(usMaskedMd).toContain("| AAPL |");
    expect(usMaskedMd).not.toContain("| 0700.HK |");
    expect(usMaskedMd).not.toContain("| 1299.HK |");
  });

  it("carries al-print-hide, print:hidden, and mobile-safe wrap classes on recovery-market-filter-group", () => {
    render(<PortfolioRecoveryStrip rows={DUAL_MARKET_INPUTS} />);

    const group = screen.getByTestId("recovery-market-filter-group");
    expect(group).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    for (const id of [
      "recovery-market-all",
      "recovery-market-hkex",
      "recovery-market-us",
    ]) {
      expect(screen.getByTestId(id)).toHaveClass("max-w-full", "shrink-0");
    }
  });
});

// ── Part 3: Conditional 1-Click Arm All Breakevens (N) Batch Button (7 tests) ─

describe("PortfolioRecoveryStrip 1-click Arm All Breakevens (N) batch button", () => {
  it("renders recovery-arm-all-btn ONLY when >= 2 unarmed visible rows exist and updates count live on pre-armed or single-row arming", () => {
    // 1 underwater holding -> hidden
    const { rerender } = render(
      <PortfolioRecoveryStrip
        rows={[DUAL_MARKET_INPUTS[1], DUAL_MARKET_INPUTS[4]]}
      />,
    );
    expect(
      screen.queryByTestId("recovery-arm-all-btn"),
    ).not.toBeInTheDocument();

    // Pre-arm NVDA in level-alerts-store, render 2 rows -> only 1 unarmed -> hidden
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
        rows={[DUAL_MARKET_INPUTS[0], DUAL_MARKET_INPUTS[1]]}
      />,
    );
    expect(
      screen.queryByTestId("recovery-arm-all-btn"),
    ).not.toBeInTheDocument();

    // Render all 4 underwater rows (1 pre-armed -> 3 unarmed)
    rerender(<PortfolioRecoveryStrip rows={DUAL_MARKET_INPUTS} />);
    const btn = screen.getByTestId("recovery-arm-all-btn");
    expect(btn).toHaveTextContent("Arm All Breakevens (3)");
    expect(btn).toHaveAttribute("data-armed-batch", "false");
    expect(btn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );

    // Arm 0700.HK individually -> count drops live from (3) -> (2)
    fireEvent.click(screen.getByTestId("recovery-arm-breakeven-0700.HK"));
    expect(screen.getByTestId("recovery-arm-all-btn")).toHaveTextContent(
      "Arm All Breakevens (2)",
    );

    // Arm 1299.HK individually -> only 1 unarmed left -> button hides cleanly
    fireEvent.click(screen.getByTestId("recovery-arm-breakeven-1299.HK"));
    expect(
      screen.queryByTestId("recovery-arm-all-btn"),
    ).not.toBeInTheDocument();
  });

  it("batch-arms all unarmed visible rows with exact HKEX Rule 501 tick-snap & US 2dp rounding, preserves sibling stops, and fires arm sound strictly ONCE", () => {
    // Seed sibling stop alert on NVDA and pre-arm AAPL breakeven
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
    upsertSingleLevelAlert({
      id: "AAPL:recovery-breakeven",
      ticker: "AAPL",
      kind: "target",
      label: "Breakeven exit target (+11.1% rally)",
      price: 200,
      direction: "above",
      currencyPrefix: "$",
      armedSpot: 180,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const upsertSpy = vi.spyOn(levelAlertsStore, "upsertSingleLevelAlert");

    render(<PortfolioRecoveryStrip rows={DUAL_MARKET_INPUTS} />);

    const btn = screen.getByTestId("recovery-arm-all-btn");
    expect(btn).toHaveTextContent("Arm All Breakevens (3)");

    fireEvent.click(btn);

    // Strictly 3 upserts (skips already-armed AAPL) and strictly 1 "arm" audio cue
    expect(upsertSpy).toHaveBeenCalledTimes(3);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("arm");

    const alerts = readLevelAlerts();
    expect(alerts).toHaveLength(5); // 1 stop + 4 breakevens
    expect(
      alerts.find((a) => a.id === "0700.HK:recovery-breakeven"),
    ).toMatchObject({ price: 400.2, currencyPrefix: "HK$", direction: "above" });
    expect(
      alerts.find((a) => a.id === "1299.HK:recovery-breakeven"),
    ).toMatchObject({ price: 72.05, currencyPrefix: "HK$", direction: "above" });
    expect(
      alerts.find((a) => a.id === "NVDA:recovery-breakeven"),
    ).toMatchObject({ price: 150.13, currencyPrefix: "$", direction: "above" });
    expect(alerts.find((a) => a.id === "NVDA:stop")).toMatchObject({
      price: 112,
      kind: "stop",
    });
  });

  it("scopes Arm All Breakevens (N) strictly to the active market filter slice without arming hidden-market rows", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(<PortfolioRecoveryStrip rows={DUAL_MARKET_INPUTS} />);

    // Filter to HKEX -> button shrinks to Arm All Breakevens (2)
    fireEvent.click(screen.getByTestId("recovery-market-hkex"));
    const hkBatchBtn = screen.getByTestId("recovery-arm-all-btn");
    expect(hkBatchBtn).toHaveTextContent("Arm All Breakevens (2)");

    soundSpy.mockClear();
    fireEvent.click(hkBatchBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("arm");
    expect(screen.getByTestId("recovery-arm-all-btn")).toHaveTextContent(
      "Armed 2 Breakevens",
    );

    // Strictly the 2 HKEX alerts were persisted; US rows remain unarmed
    const hkOnlyAlerts = readLevelAlerts();
    expect(hkOnlyAlerts.map((a) => a.id).sort()).toEqual([
      "0700.HK:recovery-breakeven",
      "1299.HK:recovery-breakeven",
    ]);

    // Switching to US immediately clears HKEX confirmation and offers Arm All Breakevens (2) for US
    fireEvent.click(screen.getByTestId("recovery-market-us"));
    const usBatchBtn = screen.getByTestId("recovery-arm-all-btn");
    expect(usBatchBtn).toHaveAttribute("data-armed-batch", "false");
    expect(usBatchBtn).toHaveTextContent("Arm All Breakevens (2)");

    fireEvent.click(usBatchBtn);
    expect(readLevelAlerts().map((a) => a.id).sort()).toEqual([
      "0700.HK:recovery-breakeven",
      "1299.HK:recovery-breakeven",
      "AAPL:recovery-breakeven",
      "NVDA:recovery-breakeven",
    ]);
  });

  it("shows 2000ms solid emerald Armed N Breakevens confirmation with single <Check /> SVG (zero literal checkmarks), ignores redundant clicks, and hides cleanly after 2000ms", () => {
    vi.useFakeTimers();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(<PortfolioRecoveryStrip rows={DUAL_MARKET_INPUTS} />);

    const btn = screen.getByTestId("recovery-arm-all-btn");
    fireEvent.click(btn);

    expect(btn).toBeInTheDocument();
    expect(btn).toHaveAttribute("data-armed-batch", "true");
    expect(btn.textContent).toBe("Armed 4 Breakevens");
    expect(btn.textContent).not.toContain("\u2713");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);
    expect(btn).toHaveClass(
      "border-emerald-600",
      "bg-emerald-600",
      "text-white",
      "dark:border-emerald-500",
      "dark:bg-emerald-500",
      "dark:text-slate-950",
    );

    // Redundant click while confirmation active is a safe no-op
    fireEvent.click(btn);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Still visible just before 2000ms
    act(() => {
      vi.advanceTimersByTime(RECOVERY_ARM_BREAKEVEN_FEEDBACK_MS - 100);
    });
    expect(screen.getByTestId("recovery-arm-all-btn")).toHaveTextContent(
      "Armed 4 Breakevens",
    );

    // Unmounts cleanly once 2000ms elapses and 0 unarmed rows remain
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(
      screen.queryByTestId("recovery-arm-all-btn"),
    ).not.toBeInTheDocument();
  });

  it("reactively restores recovery-arm-all-btn when alerts are removed and clears batch timeout cleanly on unmount", () => {
    vi.useFakeTimers();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    try {
      const { unmount } = render(
        <PortfolioRecoveryStrip rows={DUAL_MARKET_INPUTS} />,
      );

      fireEvent.click(screen.getByTestId("recovery-arm-all-btn"));
      act(() => {
        vi.advanceTimersByTime(RECOVERY_ARM_BREAKEVEN_FEEDBACK_MS + 100);
      });
      expect(
        screen.queryByTestId("recovery-arm-all-btn"),
      ).not.toBeInTheDocument();

      // Remove 2 alerts from store -> button reactively returns with (2)
      act(() => {
        removeLevelAlert("0700.HK:recovery-breakeven");
        removeLevelAlert("NVDA:recovery-breakeven");
      });
      expect(screen.getByTestId("recovery-arm-all-btn")).toHaveTextContent(
        "Arm All Breakevens (2)",
      );

      // Click again and unmount mid-confirmation -> clears batch + per-row timers cleanly
      fireEvent.click(screen.getByTestId("recovery-arm-all-btn"));
      clearTimeoutSpy.mockClear();
      unmount();

      // 1 batch timer + 2 per-row timers >= 3 clearTimeout calls
      expect(clearTimeoutSpy.mock.calls.length).toBeGreaterThanOrEqual(3);

      act(() => {
        vi.advanceTimersByTime(RECOVERY_ARM_BREAKEVEN_FEEDBACK_MS + 1000);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("enforces strict zero-dollar privacy hygiene under Hide $ across idle and Armed N Breakevens states", () => {
    render(<PortfolioRecoveryStrip rows={DUAL_MARKET_INPUTS} />);

    // Enable Hide $ privacy mask
    fireEvent.click(screen.getByTestId("recovery-privacy-toggle-btn"));

    const btn = screen.getByTestId("recovery-arm-all-btn");
    expect(btn.textContent).not.toContain("$");
    expect(btn.textContent).not.toContain("HK$");
    expect(btn.getAttribute("title")).not.toContain("$");
    expect(btn.getAttribute("title")).not.toContain("HK$");
    expect(btn.getAttribute("aria-label")).not.toContain("$");
    expect(btn.getAttribute("aria-label")).not.toContain("HK$");

    fireEvent.click(btn);

    expect(btn.textContent).toBe("Armed 4 Breakevens");
    expect(btn.getAttribute("title")).not.toContain("$");
    expect(btn.getAttribute("title")).not.toContain("HK$");
    expect(btn.getAttribute("aria-label")).not.toContain("$");

    for (const alert of readLevelAlerts()) {
      expect(alert.label).not.toContain("$");
      expect(alert.label).not.toContain("HK$");
    }
  });

  it("enforces print:hidden, mobile-safe classes, zero nested interactive elements, zero forbidden glass/blur tokens, zero literal checkmarks, and zero setState in useEffect", () => {
    const { container } = render(
      <PortfolioRecoveryStrip rows={DUAL_MARKET_INPUTS} />,
    );

    const forbiddenGlassClass = ["al", "glass"].join("-");
    const forbiddenBlurToken = ["backdrop", "blur"].join("-");

    const armAllBtn = screen.getByTestId("recovery-arm-all-btn");
    expect(armAllBtn).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "max-w-full",
      "shrink-0",
    );
    expect(armAllBtn.className).not.toContain("al-chip-btn");

    // Zero nested interactive elements anywhere inside the strip
    const strip = screen.getByTestId("portfolio-recovery-strip");
    expect(strip.querySelector("button button, button a, a button, a a")).toBeNull();
    expect(container.querySelector(`.${forbiddenGlassClass}`)).toBeNull();
    expect(strip.innerHTML).not.toContain(forbiddenGlassClass);
    expect(strip.innerHTML).not.toContain(forbiddenBlurToken);
    expect(strip.textContent).not.toContain("\u2713");

    // Source-level invariants on PortfolioRecoveryStrip.tsx
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/PortfolioRecoveryStrip.tsx"),
      "utf8",
    );
    expect(source).not.toContain(forbiddenGlassClass);
    expect(source).not.toContain(forbiddenBlurToken);
    expect(source).not.toContain("\u2713");

    // Verify zero setState calls inside useEffect blocks
    const useEffectBlocks = source.match(/useEffect\s*\([\s\S]*?\},\s*\[[^\]]*\]\);/g) ?? [];
    for (const block of useEffectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z][A-Za-z0-9]*\s*\(/);
    }
  });
});
