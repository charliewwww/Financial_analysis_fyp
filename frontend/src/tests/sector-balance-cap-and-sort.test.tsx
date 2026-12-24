/**
 * Unit & component tests for Cycle 162 Track 162C:
 * - `PortfolioSectorBalanceStrip` Interactive Sector Cap Guard (`40%` / `50%` / `60%`)
 * - Legend Sort Control (`Weight` / `Holdings` / `A–Z`) with canonical weight-ordered ribbon
 * - Pure helpers `sortPortfolioSectorBuckets` and `computePortfolioSectorBalance` 4th cap parameter
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  computePortfolioSectorBalance,
  PortfolioSectorBalanceStrip,
  SECTOR_CAP_PRESETS,
  SINGLE_SECTOR_CONCENTRATION_PCT,
  sortPortfolioSectorBuckets,
  type PortfolioSectorBucket,
  type PortfolioSectorName,
} from "@/components/PortfolioSectorBalanceStrip";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";

function makeBucket(
  sector: PortfolioSectorName,
  overrides: Partial<PortfolioSectorBucket> = {},
): PortfolioSectorBucket {
  const valueDisplay = overrides.valueDisplay ?? 10_000;
  const holdingCount = overrides.holdingCount ?? 1;
  return {
    sector,
    slug:
      overrides.slug ??
      sector
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, ""),
    color: overrides.color ?? "#d4af37",
    isTechCluster: overrides.isTechCluster ?? false,
    valueDisplay,
    ratioPct: overrides.ratioPct ?? 25,
    weightPct: overrides.weightPct ?? 25,
    tickers: overrides.tickers ?? ["NVDA"],
    holdings: overrides.holdings ?? [
      { ticker: "NVDA", valueDisplay, weightPct: overrides.weightPct ?? 25 },
    ],
    holdingDetails: overrides.holdingDetails ?? [
      {
        ticker: "NVDA",
        valueDisplay,
        weightOfInvestedPct: overrides.weightPct ?? 25,
      },
    ],
    holdingCount,
  };
}

function getRenderedLegendSlugs(): string[] {
  const legend = screen.getByTestId("sector-balance-legend");
  return Array.from(
    legend.querySelectorAll<HTMLButtonElement>(
      '[data-testid^="sector-balance-pill-"]',
    ),
  ).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace("sector-balance-pill-", ""),
  );
}

function getRenderedRibbonSlugs(): string[] {
  const ribbon = screen.getByTestId("sector-balance-ribbon");
  return Array.from(
    ribbon.querySelectorAll<HTMLButtonElement>(
      '[data-testid^="sector-ribbon-segment-"]',
    ),
  ).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace(
      "sector-ribbon-segment-",
      "",
    ),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  clearTickerNotes();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearTickerNotes();
});

// ── 1. Pure Unit Tests (7 tests) ─────────────────────────────────────────────

describe("sortPortfolioSectorBuckets & computePortfolioSectorBalance cap parameter", () => {
  it("sorts descending by valueDisplay in default/weight mode and tie-breaks alphabetically by sector name", () => {
    const input: PortfolioSectorBucket[] = [
      makeBucket("Software & Cloud", { valueDisplay: 20_000, holdingCount: 3 }),
      makeBucket("Financials & Insurance", {
        valueDisplay: 35_000,
        holdingCount: 1,
      }),
      makeBucket("Healthcare & Biotech", {
        valueDisplay: 20_000,
        holdingCount: 2,
      }),
      makeBucket("Consumer, Auto & EV", {
        valueDisplay: 20_000,
        holdingCount: 4,
      }),
    ];

    const defaultSorted = sortPortfolioSectorBuckets(input);
    const weightSorted = sortPortfolioSectorBuckets(input, "weight");

    expect(defaultSorted.map((b) => b.sector)).toEqual([
      "Financials & Insurance",
      "Consumer, Auto & EV",
      "Healthcare & Biotech",
      "Software & Cloud",
    ]);
    expect(weightSorted.map((b) => b.sector)).toEqual(
      defaultSorted.map((b) => b.sector),
    );
  });

  it("sorts descending by holdingCount in count mode, tie-breaking by descending valueDisplay then ascending sector name", () => {
    const input: PortfolioSectorBucket[] = [
      makeBucket("Software & Cloud", { valueDisplay: 30_000, holdingCount: 2 }),
      makeBucket("Healthcare & Biotech", {
        valueDisplay: 15_000,
        holdingCount: 2,
      }),
      makeBucket("Consumer, Auto & EV", {
        valueDisplay: 30_000,
        holdingCount: 2,
      }),
      makeBucket("Financials & Insurance", {
        valueDisplay: 12_000,
        holdingCount: 4,
      }),
      makeBucket("Energy, Telecom & Utilities", {
        valueDisplay: 50_000,
        holdingCount: 1,
      }),
    ];

    const sorted = sortPortfolioSectorBuckets(input, "count");
    expect(sorted.map((b) => b.sector)).toEqual([
      "Financials & Insurance", // count 4
      "Consumer, Auto & EV", // count 2, value 30k, "C" < "S"
      "Software & Cloud", // count 2, value 30k
      "Healthcare & Biotech", // count 2, value 15k
      "Energy, Telecom & Utilities", // count 1
    ]);
  });

  it("sorts ascending alphabetically by sector name in alpha mode regardless of weight or holding count", () => {
    const input: PortfolioSectorBucket[] = [
      makeBucket("Software & Cloud", { valueDisplay: 50_000, holdingCount: 5 }),
      makeBucket("China Internet & Platform", {
        valueDisplay: 10_000,
        holdingCount: 1,
      }),
      makeBucket("Semiconductors & AI Hardware", {
        valueDisplay: 40_000,
        holdingCount: 4,
      }),
      makeBucket("Consumer, Auto & EV", {
        valueDisplay: 5_000,
        holdingCount: 2,
      }),
    ];

    const sorted = sortPortfolioSectorBuckets(input, "alpha");
    expect(sorted.map((b) => b.sector)).toEqual([
      "China Internet & Platform",
      "Consumer, Auto & EV",
      "Semiconductors & AI Hardware",
      "Software & Cloud",
    ]);
  });

  it("handles empty and single-bucket arrays cleanly while returning fresh array instances", () => {
    const empty: PortfolioSectorBucket[] = [];
    const emptyResult = sortPortfolioSectorBuckets(empty, "count");
    expect(emptyResult).toEqual([]);
    expect(emptyResult).not.toBe(empty);

    const single = [
      makeBucket("Financials & Insurance", { valueDisplay: 25_000 }),
    ];
    const singleResult = sortPortfolioSectorBuckets(single, "alpha");
    expect(singleResult).toEqual(single);
    expect(singleResult).not.toBe(single);
  });

  it("never mutates deeply frozen input arrays across weight, count, and alpha sort modes", () => {
    const frozenInput = Object.freeze([
      Object.freeze(
        makeBucket("Software & Cloud", { valueDisplay: 15_000, holdingCount: 1 }),
      ),
      Object.freeze(
        makeBucket("Consumer, Auto & EV", {
          valueDisplay: 40_000,
          holdingCount: 2,
        }),
      ),
      Object.freeze(
        makeBucket("Healthcare & Biotech", {
          valueDisplay: 25_000,
          holdingCount: 4,
        }),
      ),
    ]);

    const originalOrder = frozenInput.map((b) => b.sector);

    expect(
      sortPortfolioSectorBuckets(frozenInput, "weight").map((b) => b.sector),
    ).toEqual([
      "Consumer, Auto & EV",
      "Healthcare & Biotech",
      "Software & Cloud",
    ]);
    expect(
      sortPortfolioSectorBuckets(frozenInput, "count").map((b) => b.sector),
    ).toEqual([
      "Healthcare & Biotech",
      "Consumer, Auto & EV",
      "Software & Cloud",
    ]);
    expect(
      sortPortfolioSectorBuckets(frozenInput, "alpha").map((b) => b.sector),
    ).toEqual([
      "Consumer, Auto & EV",
      "Healthcare & Biotech",
      "Software & Cloud",
    ]);

    expect(frozenInput.map((b) => b.sector)).toEqual(originalOrder);
  });

  it("evaluates custom 40%, 50%, and 60% single-sector caps accurately while preserving 1/2/3-arg defaults and Tech Cluster guard", () => {
    expect(SECTOR_CAP_PRESETS).toEqual([40, 50, 60]);
    expect(SINGLE_SECTOR_CONCENTRATION_PCT).toBe(50);

    // 45% Financials, 30% Healthcare, 25% Energy (0% Tech Cluster)
    const rows45 = [
      { ticker: "1299.HK", currency: "HKD" as const, marketValueUsd: 45_000 },
      { ticker: "LLY", currency: "USD" as const, marketValueUsd: 30_000 },
      { ticker: "XOM", currency: "USD" as const, marketValueUsd: 25_000 },
    ];

    // Default 3-arg call keeps 50% cap -> 45% is balanced
    const default45 = computePortfolioSectorBalance(rows45, 7.78, "USD");
    expect(default45.topSector?.weightPct).toBe(45);
    expect(default45.hasSingleSectorConcentration).toBe(false);
    expect(default45.hasSectorConcentration).toBe(false);

    // Tightened 40% cap flags 45% (> 40)
    const cap40 = computePortfolioSectorBalance(rows45, 7.78, "USD", 40);
    expect(cap40.hasSingleSectorConcentration).toBe(true);
    expect(cap40.hasTechClusterConcentration).toBe(false);
    expect(cap40.hasSectorConcentration).toBe(true);

    // Exact 40.0% boundary is NOT > 40
    const boundary40 = computePortfolioSectorBalance(
      [
        { ticker: "1299.HK", currency: "HKD", marketValueUsd: 40_000 },
        { ticker: "LLY", currency: "USD", marketValueUsd: 35_000 },
        { ticker: "XOM", currency: "USD", marketValueUsd: 25_000 },
      ],
      7.78,
      "USD",
      40,
    );
    expect(boundary40.topSector?.weightPct).toBe(40);
    expect(boundary40.hasSingleSectorConcentration).toBe(false);

    // 55% Financials: flagged at 50%, cleared at 60%; 61% flagged even at 60%
    const rows55 = [
      { ticker: "1299.HK", currency: "HKD" as const, marketValueUsd: 55_000 },
      { ticker: "LLY", currency: "USD" as const, marketValueUsd: 25_000 },
      { ticker: "XOM", currency: "USD" as const, marketValueUsd: 20_000 },
    ];
    expect(
      computePortfolioSectorBalance(rows55, 7.78, "USD", 50)
        .hasSingleSectorConcentration,
    ).toBe(true);
    expect(
      computePortfolioSectorBalance(rows55, 7.78, "USD", 60)
        .hasSingleSectorConcentration,
    ).toBe(false);

    const rows60 = [
      { ticker: "1299.HK", currency: "HKD" as const, marketValueUsd: 60_000 },
      { ticker: "LLY", currency: "USD" as const, marketValueUsd: 40_000 },
    ];
    expect(
      computePortfolioSectorBalance(rows60, 7.78, "USD", 60)
        .hasSingleSectorConcentration,
    ).toBe(false);

    const rows61 = [
      { ticker: "1299.HK", currency: "HKD" as const, marketValueUsd: 61_000 },
      { ticker: "LLY", currency: "USD" as const, marketValueUsd: 39_000 },
    ];
    expect(
      computePortfolioSectorBalance(rows61, 7.78, "USD", 60)
        .hasSingleSectorConcentration,
    ).toBe(true);
  });

  it("falls back to 50% when singleSectorCapPct is invalid (0, negative, NaN, Infinity, non-number) and rounds positive finite caps", () => {
    const rows55 = [
      { ticker: "1299.HK", currency: "HKD" as const, marketValueUsd: 55_000 },
      { ticker: "LLY", currency: "USD" as const, marketValueUsd: 45_000 },
    ];
    const rows45 = [
      { ticker: "1299.HK", currency: "HKD" as const, marketValueUsd: 45_000 },
      { ticker: "LLY", currency: "USD" as const, marketValueUsd: 30_000 },
      { ticker: "XOM", currency: "USD" as const, marketValueUsd: 25_000 },
    ];

    const invalidCaps: unknown[] = [
      0,
      -40,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      "40",
      null,
      undefined,
    ];

    for (const invalidCap of invalidCaps) {
      const capArg = invalidCap as number;
      // 55% > 50% fallback -> true; 45% <= 50% fallback -> false
      expect(
        computePortfolioSectorBalance(rows55, 7.78, "USD", capArg)
          .hasSingleSectorConcentration,
      ).toBe(true);
      expect(
        computePortfolioSectorBalance(rows45, 7.78, "USD", capArg)
          .hasSingleSectorConcentration,
      ).toBe(false);
    }

    // Positive finite decimal rounds cleanly: 44.6 -> 45 (45.0 is NOT > 45), 44.4 -> 44 (45.0 > 44)
    expect(
      computePortfolioSectorBalance(rows45, 7.78, "USD", 44.6)
        .hasSingleSectorConcentration,
    ).toBe(false);
    expect(
      computePortfolioSectorBalance(rows45, 7.78, "USD", 44.4)
        .hasSingleSectorConcentration,
    ).toBe(true);
  });
});

// ── 2. Component Integration & UI Craft Tests (11 tests) ─────────────────────

describe("PortfolioSectorBalanceStrip interactive cap guard & legend sort controls", () => {
  it("renders default 50% brushed-gold active cap inside sector-cap-tuner without .al-chip-btn and reflects 50% in subtitle", () => {
    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 45_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 30_000 },
          { ticker: "XOM", currency: "USD", marketValueUsd: 25_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const tuner = screen.getByTestId("sector-cap-tuner");
    expect(tuner).toHaveAttribute("role", "group");
    expect(tuner).toHaveAttribute(
      "aria-label",
      "Single-sector concentration cap presets",
    );
    expect(tuner).toHaveTextContent("Sector Cap:");

    const btn40 = screen.getByTestId("sector-cap-preset-40");
    const btn50 = screen.getByTestId("sector-cap-preset-50");
    const btn60 = screen.getByTestId("sector-cap-preset-60");

    expect(btn40).toHaveTextContent("40%");
    expect(btn50).toHaveTextContent("50%");
    expect(btn60).toHaveTextContent("60%");

    expect(btn50).toHaveAttribute("aria-pressed", "true");
    expect(btn40).toHaveAttribute("aria-pressed", "false");
    expect(btn60).toHaveAttribute("aria-pressed", "false");

    // Solid Light/Dark brushed-gold active tokens, never combined with .al-chip-btn
    expect(btn50.className).toContain("border-[var(--al-gold)]");
    expect(btn50.className).toContain("bg-[#fef9eb]");
    expect(btn50.className).toContain("text-[#7c5a00]");
    expect(btn50.className).toContain("dark:bg-[#241d0c]");
    expect(btn50.className).toContain("dark:text-[#f5d57a]");
    expect(btn50.className).not.toContain("al-chip-btn");

    // Solid editorial inactive tokens on 40% and 60%
    for (const inactiveBtn of [btn40, btn60]) {
      expect(inactiveBtn.className).toContain("border-[var(--al-outline)]");
      expect(inactiveBtn.className).toContain("bg-slate-50");
      expect(inactiveBtn.className).toContain("dark:bg-[#1e293b]");
      expect(inactiveBtn.className).not.toContain("bg-[#fef9eb]");
      expect(inactiveBtn.className).not.toContain("al-chip-btn");
    }

    expect(
      screen.getByTestId("portfolio-sector-balance-strip"),
    ).toHaveTextContent("flags >50% single-sector");
  });

  it("tightening cap from 50% to 40% triggers sector-concentration-warning ('Above 40% sector cap'), shows Explore Sectors link, updates subtitle, and plays tick", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 45_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 30_000 },
          { ticker: "XOM", currency: "USD", marketValueUsd: 25_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    expect(
      screen.getByTestId("sector-concentration-balanced"),
    ).toHaveTextContent("Diversified · 3 sectors · Max sector 45.0%");
    expect(
      screen.queryByTestId("sector-concentration-warning"),
    ).not.toBeInTheDocument();

    const btn40 = screen.getByTestId("sector-cap-preset-40");
    const btn50 = screen.getByTestId("sector-cap-preset-50");
    fireEvent.click(btn40);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn40).toHaveAttribute("aria-pressed", "true");
    expect(btn40.className).toContain("bg-[#fef9eb]");
    expect(btn50).toHaveAttribute("aria-pressed", "false");
    expect(btn50.className).not.toContain("bg-[#fef9eb]");

    expect(
      screen.queryByTestId("sector-concentration-balanced"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("sector-concentration-warning"),
    ).toHaveTextContent("Financials & Insurance 45.0% · Above 40% sector cap");
    expect(screen.getByTestId("sector-explore-link")).toHaveAttribute(
      "href",
      "/sectors",
    );
    expect(
      screen.getByTestId("portfolio-sector-balance-strip"),
    ).toHaveTextContent("flags >40% single-sector");
  });

  it("relaxing cap from 50% to 60% clears single-sector concentration warning to sector-concentration-balanced and updates subtitle", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 55_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 25_000 },
          { ticker: "XOM", currency: "USD", marketValueUsd: 20_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    expect(
      screen.getByTestId("sector-concentration-warning"),
    ).toHaveTextContent("Financials & Insurance 55.0% · Above 50% sector cap");
    expect(screen.getByTestId("sector-explore-link")).toBeInTheDocument();

    const btn60 = screen.getByTestId("sector-cap-preset-60");
    fireEvent.click(btn60);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn60).toHaveAttribute("aria-pressed", "true");
    expect(btn60.className).toContain("bg-[#fef9eb]");
    expect(btn60.className).toContain("dark:bg-[#241d0c]");

    expect(
      screen.queryByTestId("sector-concentration-warning"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("sector-explore-link"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("sector-concentration-balanced"),
    ).toHaveTextContent("Diversified · 3 sectors · Max sector 55.0%");
    expect(
      screen.getByTestId("portfolio-sector-balance-strip"),
    ).toHaveTextContent("flags >60% single-sector");
  });

  it("preserves hidden Tech & Internet Cluster (>65%) warning even when single-sector cap is relaxed to 60%", () => {
    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 24_000 },
          { ticker: "MSFT", currency: "USD", marketValueUsd: 23_000 },
          { ticker: "0700.HK", currency: "HKD", marketValueUsd: 21_400 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 31_600 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    expect(
      screen.getByTestId("sector-concentration-warning"),
    ).toHaveTextContent("Tech & Internet Cluster 68.4% · High correlated beta");

    fireEvent.click(screen.getByTestId("sector-cap-preset-60"));

    expect(
      screen.getByTestId("sector-concentration-warning"),
    ).toHaveTextContent("Tech & Internet Cluster 68.4% · High correlated beta");
    expect(
      screen.queryByTestId("sector-concentration-balanced"),
    ).not.toBeInTheDocument();
  });

  it("hides sector-sort-group when portfolio has only 1 sector and shows it when >= 2 sectors exist", () => {
    const { rerender } = render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 30_000 },
          { ticker: "AVGO", currency: "USD", marketValueUsd: 20_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    // 1 sector only -> Cap tuner visible, Sort group hidden
    expect(screen.getByTestId("sector-cap-tuner")).toBeInTheDocument();
    expect(screen.queryByTestId("sector-sort-group")).not.toBeInTheDocument();

    // Add a 2nd sector -> Sort group renders with Weight active by default
    rerender(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 30_000 },
          { ticker: "AVGO", currency: "USD", marketValueUsd: 20_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 50_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const sortGroup = screen.getByTestId("sector-sort-group");
    expect(sortGroup).toBeInTheDocument();
    expect(sortGroup).toHaveAttribute("role", "group");
    expect(sortGroup).toHaveAttribute("aria-label", "Sort sector legend");
    expect(sortGroup).toHaveTextContent("Sort:");
    expect(screen.getByTestId("sector-sort-weight")).toHaveTextContent(
      "Weight",
    );
    expect(screen.getByTestId("sector-sort-count")).toHaveTextContent(
      "Holdings",
    );
    expect(screen.getByTestId("sector-sort-alpha")).toHaveTextContent("A–Z");
    expect(screen.getByTestId("sector-sort-weight")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("reorders legend pills cleanly for Holdings and A–Z while keeping stacked horizontal ribbon strictly weight-ordered", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // Weight order:
    // 1. Software & Cloud: $40k (1 holding: MSFT)
    // 2. Financials & Insurance: $30k (2 holdings: 1299.HK, JPM)
    // 3. Consumer, Auto & EV: $20k (3 holdings: TSLA, 1211.HK, WMT)
    // 4. China Internet & Platform: $10k (1 holding: 0700.HK)
    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "MSFT", currency: "USD", marketValueUsd: 40_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 18_000 },
          { ticker: "JPM", currency: "USD", marketValueUsd: 12_000 },
          { ticker: "TSLA", currency: "USD", marketValueUsd: 8_000 },
          { ticker: "1211.HK", currency: "HKD", marketValueUsd: 7_000 },
          { ticker: "WMT", currency: "USD", marketValueUsd: 5_000 },
          { ticker: "0700.HK", currency: "HKD", marketValueUsd: 10_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const canonicalWeightSlugs = [
      "software-cloud",
      "financials-insurance",
      "consumer-auto-ev",
      "china-internet-platform",
    ];

    // Default: both ribbon and legend are weight-ordered
    expect(getRenderedRibbonSlugs()).toEqual(canonicalWeightSlugs);
    expect(getRenderedLegendSlugs()).toEqual(canonicalWeightSlugs);

    // Click Holdings -> legend sorts by holdingCount desc (3, 2, 1[$40k], 1[$10k]); ribbon stays canonical
    const countBtn = screen.getByTestId("sector-sort-count");
    fireEvent.click(countBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(countBtn).toHaveAttribute("aria-pressed", "true");
    expect(countBtn.className).toContain("bg-[#fef9eb]");
    expect(countBtn.className).toContain("dark:bg-[#241d0c]");
    expect(screen.getByTestId("sector-sort-weight")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(getRenderedLegendSlugs()).toEqual([
      "consumer-auto-ev",
      "financials-insurance",
      "software-cloud",
      "china-internet-platform",
    ]);
    expect(getRenderedRibbonSlugs()).toEqual(canonicalWeightSlugs);

    // Click A–Z -> legend sorts alphabetically; ribbon stays canonical
    const alphaBtn = screen.getByTestId("sector-sort-alpha");
    fireEvent.click(alphaBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(alphaBtn).toHaveAttribute("aria-pressed", "true");
    expect(countBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedLegendSlugs()).toEqual([
      "china-internet-platform",
      "consumer-auto-ev",
      "financials-insurance",
      "software-cloud",
    ]);
    expect(getRenderedRibbonSlugs()).toEqual(canonicalWeightSlugs);

    // Click Weight -> restores canonical weight order
    fireEvent.click(screen.getByTestId("sector-sort-weight"));
    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(getRenderedLegendSlugs()).toEqual(canonicalWeightSlugs);
    expect(getRenderedRibbonSlugs()).toEqual(canonicalWeightSlugs);
  });

  it("suppresses playDeskSound('tick') when clicking an already-active cap preset or already-active sort mode", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 45_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 30_000 },
          { ticker: "XOM", currency: "USD", marketValueUsd: 25_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    // Clicking default active 50% cap and Weight sort emits zero audio
    fireEvent.click(screen.getByTestId("sector-cap-preset-50"));
    fireEvent.click(screen.getByTestId("sector-sort-weight"));
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching cap 50% -> 40% emits 1 tick; re-clicking 40% emits zero
    fireEvent.click(screen.getByTestId("sector-cap-preset-40"));
    expect(soundSpy).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("sector-cap-preset-40"));
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switching sort Weight -> A–Z emits 1 tick; re-clicking A–Z emits zero
    fireEvent.click(screen.getByTestId("sector-sort-alpha"));
    expect(soundSpy).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByTestId("sector-sort-alpha"));
    expect(soundSpy).toHaveBeenCalledTimes(2);
  });

  it("keeps click-to-inspect sector drilldown pinned and interactive across cap preset and legend sort changes", () => {
    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "MSFT", currency: "USD", marketValueUsd: 45_000 },
          { ticker: "NVDA", currency: "USD", marketValueUsd: 16_000 },
          { ticker: "AVGO", currency: "USD", marketValueUsd: 9_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 30_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    const semisPill = screen.getByTestId(
      "sector-balance-pill-semiconductors-ai-hardware",
    );
    fireEvent.click(semisPill);
    expect(screen.getByTestId("sector-balance-inspector")).toHaveTextContent(
      "Semiconductors & AI Hardware",
    );
    expect(
      screen.getByTestId("sector-inspector-holding-NVDA"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(
      screen.getByTestId("sector-balance-compare-btn"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=AVGO");

    // Switch cap to 40% and reorder legend to Holdings then A–Z
    fireEvent.click(screen.getByTestId("sector-cap-preset-40"));
    fireEvent.click(screen.getByTestId("sector-sort-count"));
    fireEvent.click(screen.getByTestId("sector-sort-alpha"));

    // Inspector stays pinned on Semiconductors & AI Hardware with active pill state
    expect(
      screen.getByTestId("sector-balance-pill-semiconductors-ai-hardware"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("sector-balance-inspector")).toHaveTextContent(
      "Semiconductors & AI Hardware",
    );
    expect(screen.getByTestId("sector-balance-inspector")).toHaveTextContent(
      "$25,000 (25.0%)",
    );
    expect(
      screen.getByTestId("sector-inspector-holding-AVGO"),
    ).toHaveAttribute("href", "/tickers?ticker=AVGO");

    // Close inspector cleanly
    fireEvent.click(screen.getByTestId("sector-inspector-close-btn"));
    expect(
      screen.queryByTestId("sector-balance-inspector"),
    ).not.toBeInTheDocument();
  });

  it("keeps Hide $ privacy mask intact across cap preset and legend sort changes, including copied Markdown redaction", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "1299.HK", currency: "HKD", marketValueHkd: 351_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 30_000 },
          { ticker: "XOM", currency: "USD", marketValueUsd: 25_000 },
        ]}
        displayCurrency="HKD"
        fxRate={7.8}
      />,
    );

    // Enable Hide $ and open Financials inspector
    fireEvent.click(screen.getByTestId("sector-balance-privacy-btn"));
    fireEvent.click(
      screen.getByTestId("sector-balance-pill-financials-insurance"),
    );

    // Toggle cap 50% -> 40% -> 60% and sort Weight -> A–Z -> Holdings
    fireEvent.click(screen.getByTestId("sector-cap-preset-40"));
    fireEvent.click(screen.getByTestId("sector-sort-alpha"));
    fireEvent.click(screen.getByTestId("sector-sort-count"));

    const inspector = screen.getByTestId("sector-balance-inspector");
    expect(inspector).toHaveTextContent("•••• (45.0%)");
    expect(inspector).not.toHaveTextContent("HK$351,000");
    expect(
      screen.getByTestId("sector-inspector-holding-1299.HK"),
    ).toHaveTextContent("••••");

    // Close inspector and verify idle detail still masks total invested
    fireEvent.click(screen.getByTestId("sector-inspector-close-btn"));
    const detail = screen.getByTestId("sector-balance-detail");
    expect(detail).toHaveTextContent("(•••• invested)");
    expect(detail).not.toHaveTextContent("HK$780,000");

    // Copy Mix still redacts all dollar figures with [Hidden]
    await act(async () => {
      fireEvent.click(screen.getByTestId("sector-balance-copy-btn"));
      await Promise.resolve();
    });
    const copied = copySpy.mock.calls[0]?.[0] ?? "";
    expect(copied).toContain("Total Invested: [Hidden]");
    expect(copied).not.toMatch(/HK\$|\$|351,000|780,000/);
  });

  it("updates Save Note concentration status on cap switch and auto-resets Saved state cleanly without console errors", () => {
    vi.useFakeTimers();
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "1299.HK", currency: "HKD", marketValueHkd: 351_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 30_000 },
          { ticker: "XOM", currency: "USD", marketValueUsd: 25_000 },
        ]}
        displayCurrency="HKD"
        fxRate={7.8}
      />,
    );

    const saveBtn = screen.getByTestId("sector-balance-save-note-btn");

    // At default 50% cap: 45% Financials is Balanced
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn.textContent).toBe("Saved");
    const balancedNote = getTickerNote("1299.HK")?.note ?? "";
    expect(balancedNote).toContain(
      "[Sector Mix] 1299.HK leads Financials & Insurance 45.0% (Balanced)",
    );
    expect(balancedNote).not.toContain("HK$");
    expect(balancedNote).not.toContain("$");

    // Tighten cap 50% -> 40% -> Saved state auto-resets immediately via noteScopeKey
    fireEvent.click(screen.getByTestId("sector-cap-preset-40"));
    expect(saveBtn).toHaveAttribute("data-saved", "false");
    expect(saveBtn.textContent).toBe("Save Note");

    // Save Note again -> now records CONCENTRATED and stays strictly privacy-safe & <= 200 chars
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    const concentratedNote = getTickerNote("1299.HK")?.note ?? "";
    expect(concentratedNote).toContain(
      "[Sector Mix] 1299.HK leads Financials & Insurance 45.0% (CONCENTRATED)",
    );
    expect(concentratedNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(concentratedNote).not.toContain("HK$");
    expect(concentratedNote).not.toContain("$");

    // Relax cap 40% -> 60% -> auto-resets again cleanly
    fireEvent.click(screen.getByTestId("sector-cap-preset-60"));
    expect(saveBtn).toHaveAttribute("data-saved", "false");
    expect(saveBtn.textContent).toBe("Save Note");
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero nested <a>/<button>, print:hidden control bar, and mobile wrap-safe containers", () => {
    render(
      <PortfolioSectorBalanceStrip
        rows={[
          { ticker: "NVDA", currency: "USD", marketValueUsd: 35_000 },
          { ticker: "AVGO", currency: "USD", marketValueUsd: 15_000 },
          { ticker: "1299.HK", currency: "HKD", marketValueUsd: 30_000 },
          { ticker: "LLY", currency: "USD", marketValueUsd: 20_000 },
        ]}
        displayCurrency="USD"
        fxRate={7.78}
      />,
    );

    // Exercise cap tuner, sort group, and inspector together
    fireEvent.click(screen.getByTestId("sector-cap-preset-40"));
    fireEvent.click(screen.getByTestId("sector-sort-count"));
    fireEvent.click(
      screen.getByTestId("sector-balance-pill-semiconductors-ai-hardware"),
    );

    const strip = screen.getByTestId("portfolio-sector-balance-strip");
    const controls = screen.getByTestId("sector-balance-controls");
    const tuner = screen.getByTestId("sector-cap-tuner");
    const sortGroup = screen.getByTestId("sector-sort-group");
    const legend = screen.getByTestId("sector-balance-legend");

    // Control bar directly precedes Sector Legend Pills
    expect(
      controls.compareDocumentPosition(legend) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Print hiding + mobile wrap safety
    expect(controls.className).toContain("al-print-hide");
    expect(controls.className).toContain("print:hidden");
    for (const container of [controls, tuner, sortGroup, legend]) {
      expect(container.className).toContain("min-w-0");
      expect(container.className).toContain("max-w-full");
      expect(container.className).toContain("flex-wrap");
    }

    // Zero .al-glass, zero backdrop-blur, zero nested <a>/<button>
    expect(strip.innerHTML).not.toContain("al-glass");
    expect(strip.innerHTML).not.toContain("backdrop-blur");
    expect(strip.querySelector(".al-glass")).toBeNull();
    expect(strip.querySelectorAll("a button")).toHaveLength(0);
    expect(strip.querySelectorAll("button a")).toHaveLength(0);

    // Zero .al-chip-btn on brushed-gold cap & sort controls
    for (const testId of [
      "sector-cap-preset-40",
      "sector-cap-preset-50",
      "sector-cap-preset-60",
      "sector-sort-weight",
      "sector-sort-count",
      "sector-sort-alpha",
    ]) {
      expect(screen.getByTestId(testId).className).not.toContain("al-chip-btn");
    }
  });
});
