import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildWeeklyPillarInspectorDetail,
  clearWeeklyReviewHistory,
  computeWeeklyReviewSummary,
  getWeakestPillarAction,
  sortWeeklyReviewPillars,
  WeeklyReviewPacketCard,
  type WeeklyPillarInspectorDetail,
  type WeeklyPillarSortMode,
  type WeeklyReviewPillarKey,
  type WeeklyReviewSummary,
} from "@/components/WeeklyReviewPacketCard";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  computeDisciplineStreak,
  recordDailyDisciplineProgress,
  type DailyDisciplineRecord,
} from "@/lib/discipline-streak-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
  type PortfolioState,
} from "@/lib/portfolio-store";
import {
  DEFAULT_RISK_PROFILE,
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
  type PersonalRiskProfile,
} from "@/lib/risk-profile-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
  type TradeJournalEntry,
} from "@/lib/trade-journal-store";

interface SortablePillarRow {
  key: WeeklyReviewPillarKey;
  pct: number;
  score: number;
  max: number;
}

const FIXED_NOW = new Date("2026-12-24T08:00:00Z");
const FIXED_TODAY_HKT = "2026-12-24";

const EMPTY_PORTFOLIO: PortfolioState = {
  holdings: [],
  idleCashUsd: 0,
  idleCashHkd: 0,
};

function makeRecord(stepsDone: number): DailyDisciplineRecord {
  const clamped = Math.max(0, Math.min(3, Math.floor(stepsDone)));
  return {
    stepsDone: clamped,
    completed: clamped >= 3,
    updatedAt: "2026-12-24T08:00:00.000Z",
  };
}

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

function makeMaxedSummary(): WeeklyReviewSummary {
  const history: Record<string, DailyDisciplineRecord> = {};
  for (let day = 1; day <= 24; day += 1) {
    history[`2026-12-${String(day).padStart(2, "0")}`] = makeRecord(3);
  }
  const riskProfile: PersonalRiskProfile = {
    usAccountUsd: 120_000,
    hkAccountHkd: 960_000,
    defaultRiskPct: 1.0,
    maxSingleNameCapPct: 25,
    preferredBroker: "IBKR",
    customized: true,
  };
  return computeWeeklyReviewSummary({
    riskProfile,
    streakSummary: computeDisciplineStreak(history, FIXED_TODAY_HKT),
    journalEntries: [
      makeJournalEntry({
        id: "max-1",
        ticker: "NVDA",
        status: "hit_target",
        plannedRr: 2.5,
        riskPct: 1.0,
      }),
      makeJournalEntry({
        id: "max-2",
        ticker: "0700.HK",
        status: "hit_target",
        entryPrice: 520,
        stopPrice: 495,
        targetPrice: 570,
        plannedRr: 2.0,
        riskPct: 1.0,
      }),
      makeJournalEntry({
        id: "max-3",
        ticker: "MSFT",
        status: "open",
        plannedRr: 2.0,
        riskPct: 0.75,
      }),
    ],
    portfolioState: {
      holdings: [
        {
          id: "ph-1",
          ticker: "NVDA",
          shares: 30,
          avgCost: 190,
          currency: "USD",
          addedAt: "2026-12-01T00:00:00Z",
        },
        {
          id: "ph-2",
          ticker: "0700.HK",
          shares: 200,
          avgCost: 510,
          currency: "HKD",
          addedAt: "2026-12-02T00:00:00Z",
        },
      ],
      idleCashUsd: 25_000,
      idleCashHkd: 180_000,
    },
  });
}

/**
 * Seeds stores with distinct pillar percentages:
 * - riskRules: 20/20 (100%)
 * - discipline: 22/30 (73%)
 * - portfolio: 13/20 (65%)
 * - journal: 19/30 (63%)
 */
function seedDistinctPillarScores(): void {
  savePersonalRiskProfile({
    usAccountUsd: 88_000,
    hkAccountHkd: 640_000,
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
      id: "dist-1",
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

function getRenderedPillarOrder(): string[] {
  const section = screen.getByTestId("weekly-review-pillar-bars");
  const buttons = Array.from(
    section.querySelectorAll<HTMLButtonElement>(
      '[data-testid^="weekly-review-pillar-bar-"]',
    ),
  );
  return buttons.map((btn) =>
    (btn.getAttribute("data-testid") ?? "").replace(
      "weekly-review-pillar-bar-",
      "",
    ),
  );
}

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

// ── 1. sortWeeklyReviewPillars pure unit tests (4 tests) ─────────────────────

describe("sortWeeklyReviewPillars (pure non-mutating 3-lens pillar sorter)", () => {
  const sampleRows: readonly SortablePillarRow[] = [
    { key: "discipline", pct: 50, score: 15, max: 30 },
    { key: "riskRules", pct: 100, score: 20, max: 20 },
    { key: "journal", pct: 50, score: 15, max: 30 },
    { key: "portfolio", pct: 50, score: 10, max: 20 },
  ];

  it("preserves original order under 'default' (and omitted sortBy) without mutating the input array", () => {
    const snapshot = sampleRows.map((r) => ({ ...r }));

    const implicitDefault = sortWeeklyReviewPillars(sampleRows);
    const explicitDefault = sortWeeklyReviewPillars(sampleRows, "default");

    expect(implicitDefault).not.toBe(sampleRows);
    expect(explicitDefault).not.toBe(sampleRows);
    expect(implicitDefault.map((r) => r.key)).toEqual([
      "discipline",
      "riskRules",
      "journal",
      "portfolio",
    ]);
    expect(explicitDefault.map((r) => r.key)).toEqual([
      "discipline",
      "riskRules",
      "journal",
      "portfolio",
    ]);
    expect(sampleRows).toEqual(snapshot);
  });

  it("sorts ascending by pct under 'weakest', breaking ties by largest point gap (max - score) then original order", () => {
    const rows: SortablePillarRow[] = [
      { key: "riskRules", pct: 50, score: 10, max: 20 }, // gap 10
      { key: "portfolio", pct: 0, score: 0, max: 20 }, // gap 20
      { key: "discipline", pct: 0, score: 0, max: 30 }, // gap 30
      { key: "journal", pct: 50, score: 15, max: 30 }, // gap 15
    ];
    const snapshot = rows.map((r) => ({ ...r }));

    const sorted = sortWeeklyReviewPillars(rows, "weakest");

    // 0% before 50%; within 0%, gap 30 (discipline) before gap 20 (portfolio);
    // within 50%, gap 15 (journal) before gap 10 (riskRules)
    expect(sorted.map((r) => r.key)).toEqual([
      "discipline",
      "portfolio",
      "journal",
      "riskRules",
    ]);
    expect(rows).toEqual(snapshot);

    // Equal pct & equal gap preserves original order: discipline before journal
    const equalGapTie = sortWeeklyReviewPillars(sampleRows, "weakest");
    expect(equalGapTie.map((r) => r.key)).toEqual([
      "discipline",
      "journal",
      "portfolio",
      "riskRules",
    ]);
  });

  it("sorts descending by pct under 'strongest', breaking ties by highest score then original order", () => {
    const rows: SortablePillarRow[] = [
      { key: "riskRules", pct: 100, score: 20, max: 20 },
      { key: "discipline", pct: 100, score: 30, max: 30 },
      { key: "portfolio", pct: 50, score: 10, max: 20 },
      { key: "journal", pct: 100, score: 30, max: 30 },
    ];
    const snapshot = rows.map((r) => ({ ...r }));

    const sorted = sortWeeklyReviewPillars(rows, "strongest");

    // 100% ties broken by score (30 before 20), then original order (discipline before journal)
    expect(sorted.map((r) => r.key)).toEqual([
      "discipline",
      "journal",
      "riskRules",
      "portfolio",
    ]);
    expect(rows).toEqual(snapshot);
  });

  it("handles empty arrays, single-element arrays, and non-finite metrics safely without throwing", () => {
    expect(sortWeeklyReviewPillars([], "weakest")).toEqual([]);
    expect(sortWeeklyReviewPillars([], "strongest")).toEqual([]);

    const single: SortablePillarRow[] = [
      { key: "portfolio", pct: 65, score: 13, max: 20 },
    ];
    expect(sortWeeklyReviewPillars(single, "weakest")).toEqual(single);
    expect(sortWeeklyReviewPillars(single, "weakest")).not.toBe(single);

    const weirdRows: SortablePillarRow[] = [
      { key: "discipline", pct: Number.NaN, score: Number.NaN, max: 30 },
      { key: "riskRules", pct: 50, score: 10, max: 20 },
    ];
    expect(
      sortWeeklyReviewPillars(weirdRows, "weakest").map((r) => r.key),
    ).toEqual(["discipline", "riskRules"]);
    expect(
      sortWeeklyReviewPillars(weirdRows, "strongest").map((r) => r.key),
    ).toEqual(["riskRules", "discipline"]);
  });
});

// ── 2. buildWeeklyPillarInspectorDetail pure unit tests (5 tests) ────────────

describe("buildWeeklyPillarInspectorDetail (privacy-safe coaching detail builder)", () => {
  it("builds discipline inspector detail for partial and maxed (30/30) states aligned with getWeakestPillarAction", () => {
    const emptySummary = computeWeeklyReviewSummary({
      riskProfile: DEFAULT_RISK_PROFILE,
      streakSummary: computeDisciplineStreak({}, FIXED_TODAY_HKT),
      journalEntries: [],
      portfolioState: EMPTY_PORTFOLIO,
    });

    const partial: WeeklyPillarInspectorDetail =
      buildWeeklyPillarInspectorDetail("discipline", emptySummary);
    expect(partial).toMatchObject({
      key: "discipline",
      label: "Sleep-Well Discipline",
      score: 0,
      max: 30,
      pct: 0,
      pointsAvailable: 30,
      statusLabel: "Focus Area",
      ctaHref: getWeakestPillarAction("discipline")?.href,
      ctaLabel: getWeakestPillarAction("discipline")?.label,
    });
    expect(partial.ctaHref).toBe("#discipline-heatmap");
    expect(partial.detail).toContain("0d streak");
    expect(partial.detail).toContain("+30 pts");

    const maxed = buildWeeklyPillarInspectorDetail(
      "discipline",
      makeMaxedSummary(),
    );
    expect(maxed).toMatchObject({
      key: "discipline",
      score: 30,
      max: 30,
      pct: 100,
      pointsAvailable: 0,
      statusLabel: "Maxed",
      ctaHref: "#discipline-heatmap",
    });
    expect(maxed.detail).toContain("30/30");
  });

  it("builds riskRules inspector detail for default, high-cap customized, and maxed states with zero dollar amounts", () => {
    const defaultSummary = computeWeeklyReviewSummary({
      riskProfile: DEFAULT_RISK_PROFILE,
      streakSummary: computeDisciplineStreak({}, FIXED_TODAY_HKT),
      journalEntries: [],
      portfolioState: EMPTY_PORTFOLIO,
    });

    const uncustomized = buildWeeklyPillarInspectorDetail(
      "riskRules",
      defaultSummary,
    );
    expect(uncustomized).toMatchObject({
      key: "riskRules",
      label: "Personal Risk Rules",
      score: 10,
      max: 20,
      pct: 50,
      pointsAvailable: 10,
      statusLabel: "Building",
      ctaHref: "#risk-defaults",
      ctaLabel: "Tune Risk Rules →",
    });
    expect(uncustomized.detail).toContain("1.0%");
    expect(uncustomized.detail).toContain("30%");
    expect(uncustomized.detail).toContain("Futu / Moomoo");
    expect(uncustomized.detail).toContain("+10 pts");
    expect(uncustomized.detail).not.toContain("$");
    expect(uncustomized.detail).not.toContain("25,000");

    const highCapSummary = computeWeeklyReviewSummary({
      riskProfile: {
        usAccountUsd: 250_000,
        hkAccountHkd: 1_900_000,
        defaultRiskPct: 2.0,
        maxSingleNameCapPct: 45,
        preferredBroker: "IBKR",
        customized: true,
      },
      streakSummary: computeDisciplineStreak({}, FIXED_TODAY_HKT),
      journalEntries: [],
      portfolioState: EMPTY_PORTFOLIO,
    });
    const tightenDetail = buildWeeklyPillarInspectorDetail(
      "riskRules",
      highCapSummary,
    );
    expect(tightenDetail.score).toBe(16);
    expect(tightenDetail.pointsAvailable).toBe(4);
    expect(tightenDetail.statusLabel).toBe("Strong");
    expect(tightenDetail.detail).toContain("Tighten risk per trade");
    expect(tightenDetail.detail).not.toContain("$");
    expect(tightenDetail.detail).not.toContain("250,000");
    expect(tightenDetail.detail).not.toContain("1,900,000");

    const maxed = buildWeeklyPillarInspectorDetail(
      "riskRules",
      makeMaxedSummary(),
    );
    expect(maxed.pointsAvailable).toBe(0);
    expect(maxed.statusLabel).toBe("Maxed");
    expect(maxed.detail).toContain("20/20");
    expect(maxed.detail).not.toContain("$");
    expect(maxed.detail).not.toContain("120,000");
  });

  it("builds journal inspector detail across empty, partial, and maxed (30/30) states with #trade-journal CTA", () => {
    const emptySummary = computeWeeklyReviewSummary({
      riskProfile: DEFAULT_RISK_PROFILE,
      streakSummary: computeDisciplineStreak({}, FIXED_TODAY_HKT),
      journalEntries: [],
      portfolioState: EMPTY_PORTFOLIO,
    });

    const emptyDetail = buildWeeklyPillarInspectorDetail(
      "journal",
      emptySummary,
    );
    expect(emptyDetail).toMatchObject({
      key: "journal",
      label: "Trade Journal Execution",
      score: 0,
      max: 30,
      pct: 0,
      pointsAvailable: 30,
      statusLabel: "Focus Area",
      ctaHref: "#trade-journal",
      ctaLabel: "Log Trade Plan →",
    });
    expect(emptyDetail.detail).toContain("0 plans logged");
    expect(emptyDetail.detail).toContain("+30 pts");

    const partialSummary = computeWeeklyReviewSummary({
      riskProfile: DEFAULT_RISK_PROFILE,
      streakSummary: computeDisciplineStreak({}, FIXED_TODAY_HKT),
      journalEntries: [
        makeJournalEntry({
          id: "j-part-1",
          ticker: "NVDA",
          status: "open",
          riskPct: 1.0,
        }),
      ],
      portfolioState: EMPTY_PORTFOLIO,
    });
    const partialDetail = buildWeeklyPillarInspectorDetail(
      "journal",
      partialSummary,
    );
    expect(partialDetail.score).toBe(19);
    expect(partialDetail.pointsAvailable).toBe(11);
    expect(partialDetail.detail).toContain("1 logged");
    expect(partialDetail.detail).toContain("Close 2+ setups");

    const maxedDetail = buildWeeklyPillarInspectorDetail(
      "journal",
      makeMaxedSummary(),
    );
    expect(maxedDetail.score).toBe(30);
    expect(maxedDetail.pointsAvailable).toBe(0);
    expect(maxedDetail.statusLabel).toBe("Maxed");
    expect(maxedDetail.detail).toContain("30/30");
    expect(maxedDetail.detail).toContain("+2.25R exp");
  });

  it("builds portfolio inspector detail across empty, partial, and maxed states with /portfolio CTA and zero idle cash dollar amounts", () => {
    const emptySummary = computeWeeklyReviewSummary({
      riskProfile: DEFAULT_RISK_PROFILE,
      streakSummary: computeDisciplineStreak({}, FIXED_TODAY_HKT),
      journalEntries: [],
      portfolioState: {
        holdings: [],
        idleCashUsd: 45_000,
        idleCashHkd: 320_000,
      },
    });
    const emptyDetail = buildWeeklyPillarInspectorDetail(
      "portfolio",
      emptySummary,
    );
    expect(emptyDetail).toMatchObject({
      key: "portfolio",
      label: "Portfolio Stop Protection",
      score: 2,
      max: 20,
      pct: 10,
      pointsAvailable: 18,
      statusLabel: "Focus Area",
      ctaHref: "/portfolio",
      ctaLabel: "Open Portfolio →",
    });
    expect(emptyDetail.detail).toContain("0 holdings tracked");
    expect(emptyDetail.detail).not.toContain("$");
    expect(emptyDetail.detail).not.toContain("45,000");
    expect(emptyDetail.detail).not.toContain("320,000");

    const partialSummary = computeWeeklyReviewSummary({
      riskProfile: DEFAULT_RISK_PROFILE,
      streakSummary: computeDisciplineStreak({}, FIXED_TODAY_HKT),
      journalEntries: [],
      portfolioState: {
        holdings: [
          {
            id: "h-1",
            ticker: "0700.HK",
            shares: 200,
            avgCost: 500,
            currency: "HKD",
            addedAt: "2026-12-01T00:00:00Z",
          },
        ],
        idleCashUsd: 10_000,
        idleCashHkd: 50_000,
      },
    });
    const partialDetail = buildWeeklyPillarInspectorDetail(
      "portfolio",
      partialSummary,
    );
    expect(partialDetail.detail).toContain("1 holding tracked");
    expect(partialDetail.detail).toContain("0/1 stop-linked");
    expect(partialDetail.detail).not.toContain("$");

    const maxedDetail = buildWeeklyPillarInspectorDetail(
      "portfolio",
      makeMaxedSummary(),
    );
    expect(maxedDetail.score).toBe(20);
    expect(maxedDetail.pointsAvailable).toBe(0);
    expect(maxedDetail.statusLabel).toBe("Maxed");
    expect(maxedDetail.detail).toContain("2/2 stop-linked");
    expect(maxedDetail.detail).not.toContain("$");
    expect(maxedDetail.detail).not.toContain("25,000");
  });

  it("clamps out-of-bounds and NaN breakdown scores cleanly across all status tiers", () => {
    const base = makeMaxedSummary();

    const overflowSummary: WeeklyReviewSummary = {
      ...base,
      breakdown: { ...base.breakdown, discipline: 99 },
    };
    const clampedHigh = buildWeeklyPillarInspectorDetail(
      "discipline",
      overflowSummary,
    );
    expect(clampedHigh.score).toBe(30);
    expect(clampedHigh.pct).toBe(100);
    expect(clampedHigh.pointsAvailable).toBe(0);
    expect(clampedHigh.statusLabel).toBe("Maxed");

    const nanSummary: WeeklyReviewSummary = {
      ...base,
      breakdown: { ...base.breakdown, journal: Number.NaN },
    };
    const clampedNan = buildWeeklyPillarInspectorDetail("journal", nanSummary);
    expect(clampedNan.score).toBe(0);
    expect(clampedNan.pct).toBe(0);
    expect(clampedNan.pointsAvailable).toBe(30);
    expect(clampedNan.statusLabel).toBe("Focus Area");

    const strongSummary: WeeklyReviewSummary = {
      ...base,
      breakdown: { ...base.breakdown, discipline: 25 },
    };
    expect(
      buildWeeklyPillarInspectorDetail("discipline", strongSummary).statusLabel,
    ).toBe("Strong");
  });
});

// ── 3. 3-Lens Pillar Sort Bar UI tests (4 tests) ─────────────────────────────

describe("WeeklyReviewPacketCard 3-lens pillar sort bar", () => {
  it("renders weekly-review-pillar-sort with role='group', aria-label, Default brushed-gold active styling, and print:hidden", () => {
    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const sortGroup = screen.getByTestId("weekly-review-pillar-sort");
    expect(sortGroup).toHaveAttribute("role", "group");
    expect(sortGroup).toHaveAttribute("aria-label", "Sort process pillars");
    expect(sortGroup.className).toContain("print:hidden");
    expect(sortGroup.className).toContain("al-print-hide");
    expect(sortGroup.className).toContain("flex-wrap");

    const defaultBtn = screen.getByTestId("weekly-pillar-sort-default");
    const weakestBtn = screen.getByTestId("weekly-pillar-sort-weakest");
    const strongestBtn = screen.getByTestId("weekly-pillar-sort-strongest");

    expect(defaultBtn).toHaveTextContent("Default");
    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");
    expect(defaultBtn).toHaveAttribute("data-active", "true");
    expect(defaultBtn.className).toContain("border-[var(--al-gold)]");
    expect(defaultBtn.className).toContain("bg-[#fef9eb]");
    expect(defaultBtn.className).toContain("text-[#7c5a00]");
    expect(defaultBtn.className).toContain("dark:bg-[#241d0c]");
    expect(defaultBtn.className).toContain("dark:text-[#f5d57a]");

    expect(weakestBtn).toHaveTextContent("Weakest First");
    expect(weakestBtn).toHaveAttribute("aria-pressed", "false");
    expect(weakestBtn).toHaveAttribute("data-active", "false");

    expect(strongestBtn).toHaveTextContent("Strongest First");
    expect(strongestBtn).toHaveAttribute("aria-pressed", "false");
    expect(strongestBtn).toHaveAttribute("data-active", "false");
  });

  it("reorders rendered pillar bar cards in DOM order across Default -> Weakest First -> Strongest First -> Default", () => {
    seedDistinctPillarScores();
    // Percentages: riskRules 100%, discipline 73%, portfolio 65%, journal 63%
    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    expect(getRenderedPillarOrder()).toEqual([
      "discipline",
      "riskRules",
      "journal",
      "portfolio",
    ]);

    fireEvent.click(screen.getByTestId("weekly-pillar-sort-weakest"));
    expect(getRenderedPillarOrder()).toEqual([
      "journal",
      "portfolio",
      "discipline",
      "riskRules",
    ]);
    expect(screen.getByTestId("weekly-pillar-sort-weakest")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("weekly-pillar-sort-weakest")).toHaveAttribute(
      "data-active",
      "true",
    );

    fireEvent.click(screen.getByTestId("weekly-pillar-sort-strongest"));
    expect(getRenderedPillarOrder()).toEqual([
      "riskRules",
      "discipline",
      "portfolio",
      "journal",
    ]);
    expect(screen.getByTestId("weekly-pillar-sort-strongest")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("weekly-pillar-sort-weakest")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    fireEvent.click(screen.getByTestId("weekly-pillar-sort-default"));
    expect(getRenderedPillarOrder()).toEqual([
      "discipline",
      "riskRules",
      "journal",
      "portfolio",
    ]);
  });

  it("fires playDeskSound('tick') strictly on sort lens change and stays silent when clicking the already-active lens", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const modes: WeeklyPillarSortMode[] = ["default", "weakest", "strongest"];
    const defaultBtn = screen.getByTestId(`weekly-pillar-sort-${modes[0]}`);
    const weakestBtn = screen.getByTestId(`weekly-pillar-sort-${modes[1]}`);
    const strongestBtn = screen.getByTestId(`weekly-pillar-sort-${modes[2]}`);

    // Re-clicking already-active Default emits zero audio cues
    fireEvent.click(defaultBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching Default -> Weakest First plays tick once
    fireEvent.click(weakestBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Re-clicking Weakest First emits zero audio cues
    soundSpy.mockClear();
    fireEvent.click(weakestBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching Weakest First -> Strongest First plays tick once
    fireEvent.click(strongestBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("preserves the open inspected pillar drawer and active highlight when switching sort lenses", () => {
    seedDistinctPillarScores();
    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    fireEvent.click(screen.getByTestId("weekly-review-pillar-bar-journal"));
    expect(
      screen.getByTestId("weekly-review-pillar-inspector"),
    ).toHaveAttribute("data-inspected-pillar", "journal");

    fireEvent.click(screen.getByTestId("weekly-pillar-sort-weakest"));
    expect(getRenderedPillarOrder()[0]).toBe("journal");
    expect(
      screen.getByTestId("weekly-review-pillar-bar-journal"),
    ).toHaveAttribute("data-inspected", "true");
    expect(
      screen.getByTestId("weekly-review-pillar-inspector"),
    ).toHaveAttribute("data-inspected-pillar", "journal");

    fireEvent.click(screen.getByTestId("weekly-pillar-sort-strongest"));
    expect(getRenderedPillarOrder()[3]).toBe("journal");
    expect(
      screen.getByTestId("weekly-review-pillar-bar-journal"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByTestId("weekly-review-pillar-inspector"),
    ).toHaveAttribute("data-inspected-pillar", "journal");
  });
});

// ── 4. Click-to-Inspect Pillar Cards & Inline Coaching Drawer (7 tests) ──────

describe("WeeklyReviewPacketCard click-to-inspect pillar cards & coaching drawer", () => {
  it("renders all 4 pillar bar cards as accessible buttons preserving progressbar roles, scores, fills, and zero nested buttons or links", () => {
    seedDistinctPillarScores();
    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const keys: WeeklyReviewPillarKey[] = [
      "discipline",
      "riskRules",
      "journal",
      "portfolio",
    ];
    for (const key of keys) {
      const btn = screen.getByTestId(`weekly-review-pillar-bar-${key}`);
      expect(btn.tagName).toBe("BUTTON");
      expect(btn).toHaveAttribute("type", "button");
      expect(btn).toHaveAttribute("aria-pressed", "false");
      expect(btn).toHaveAttribute("aria-expanded", "false");
      expect(btn).toHaveAttribute("data-inspected", "false");
      expect(btn.querySelector("button, a")).toBeNull();
      expect(btn.querySelector('[role="progressbar"]')).not.toBeNull();
      expect(
        screen.getByTestId(`weekly-review-pillar-score-${key}`),
      ).toBeInTheDocument();
      expect(
        screen.getByTestId(`weekly-review-pillar-fill-${key}`),
      ).toBeInTheDocument();
    }

    expect(
      screen.queryByTestId("weekly-review-pillar-inspector"),
    ).not.toBeInTheDocument();
  });

  it("clicking a partial pillar opens weekly-review-pillar-inspector with score badge, +X pts available pill, live detail, anchor CTA, and tick sound", () => {
    seedDistinctPillarScores();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const disciplineBtn = screen.getByTestId(
      "weekly-review-pillar-bar-discipline",
    );
    fireEvent.click(disciplineBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(disciplineBtn).toHaveAttribute("aria-pressed", "true");
    expect(disciplineBtn).toHaveAttribute("aria-expanded", "true");
    expect(disciplineBtn).toHaveAttribute("data-inspected", "true");
    expect(disciplineBtn.className).toContain("ring-1");
    expect(disciplineBtn.className).toContain("border-[var(--al-gold)]");

    const drawer = screen.getByTestId("weekly-review-pillar-inspector");
    expect(drawer).toHaveAttribute("data-inspected-pillar", "discipline");
    expect(drawer).toHaveAttribute("aria-live", "polite");
    expect(drawer).toHaveTextContent("Sleep-Well Discipline");
    expect(
      screen.getByTestId("weekly-review-pillar-inspector-score"),
    ).toHaveTextContent("22/30 · 73%");

    const upside = screen.getByTestId("weekly-review-pillar-inspector-upside");
    expect(upside).toHaveAttribute("data-maxed", "false");
    expect(upside).toHaveTextContent("+8 pts available");
    expect(upside.className).toContain("bg-[#fef9eb]");

    expect(
      screen.getByTestId("weekly-review-pillar-inspector-detail"),
    ).toHaveTextContent("6d streak");

    const cta = screen.getByTestId("weekly-review-pillar-inspector-cta");
    expect(cta.tagName).toBe("A");
    expect(cta).toHaveAttribute("href", "#discipline-heatmap");
    expect(cta).toHaveTextContent("Log Check-In →");

    soundSpy.mockClear();
    fireEvent.click(cta);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("clicking a maxed pillar renders solid emerald Maxed badge and zero raw account balances", () => {
    seedDistinctPillarScores();
    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    fireEvent.click(screen.getByTestId("weekly-review-pillar-bar-riskRules"));

    const drawer = screen.getByTestId("weekly-review-pillar-inspector");
    expect(drawer).toHaveAttribute("data-inspected-pillar", "riskRules");
    expect(
      screen.getByTestId("weekly-review-pillar-inspector-score"),
    ).toHaveTextContent("20/20 · 100%");

    const upside = screen.getByTestId("weekly-review-pillar-inspector-upside");
    expect(upside).toHaveAttribute("data-maxed", "true");
    expect(upside).toHaveTextContent("Maxed");
    expect(upside.className).toContain("bg-emerald-50");
    expect(upside.className).toContain("text-emerald-700");
    expect(upside.className).toContain("dark:bg-emerald-950");

    expect(drawer.textContent).not.toContain("$");
    expect(drawer.textContent).not.toContain("88,000");
    expect(drawer.textContent).not.toContain("640,000");
  });

  it("clicking another pillar switches the drawer cleanly (including portfolio Link CTA to /portfolio) and updates ARIA states", () => {
    seedDistinctPillarScores();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const journalBtn = screen.getByTestId("weekly-review-pillar-bar-journal");
    const portfolioBtn = screen.getByTestId(
      "weekly-review-pillar-bar-portfolio",
    );

    fireEvent.click(journalBtn);
    expect(journalBtn).toHaveAttribute("aria-pressed", "true");
    expect(portfolioBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByTestId("weekly-review-pillar-inspector-cta"),
    ).toHaveAttribute("href", "#trade-journal");

    soundSpy.mockClear();
    fireEvent.click(portfolioBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(journalBtn).toHaveAttribute("aria-pressed", "false");
    expect(journalBtn).toHaveAttribute("aria-expanded", "false");
    expect(journalBtn).toHaveAttribute("data-inspected", "false");
    expect(portfolioBtn).toHaveAttribute("aria-pressed", "true");
    expect(portfolioBtn).toHaveAttribute("aria-expanded", "true");
    expect(portfolioBtn).toHaveAttribute("data-inspected", "true");

    const drawer = screen.getByTestId("weekly-review-pillar-inspector");
    expect(drawer).toHaveAttribute("data-inspected-pillar", "portfolio");
    expect(
      screen.getByTestId("weekly-review-pillar-inspector-score"),
    ).toHaveTextContent("13/20 · 65%");
    expect(
      screen.getByTestId("weekly-review-pillar-inspector-upside"),
    ).toHaveTextContent("+7 pts available");

    const cta = screen.getByTestId("weekly-review-pillar-inspector-cta");
    expect(cta).toHaveAttribute("href", "/portfolio");
    expect(cta).toHaveTextContent("Open Portfolio →");
  });

  it("re-clicking the inspected pillar or clicking weekly-review-pillar-inspector-close dismisses the drawer and plays tick", () => {
    seedDistinctPillarScores();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    const journalBtn = screen.getByTestId("weekly-review-pillar-bar-journal");

    // Open -> re-click same pillar to toggle closed
    fireEvent.click(journalBtn);
    expect(
      screen.getByTestId("weekly-review-pillar-inspector"),
    ).toBeInTheDocument();

    soundSpy.mockClear();
    fireEvent.click(journalBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(journalBtn).toHaveAttribute("aria-pressed", "false");
    expect(journalBtn).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByTestId("weekly-review-pillar-inspector"),
    ).not.toBeInTheDocument();

    // Open again -> close via dedicated close button
    fireEvent.click(journalBtn);
    const closeBtn = screen.getByTestId("weekly-review-pillar-inspector-close");
    expect(closeBtn).toHaveAttribute("aria-label", "Close pillar inspector");

    soundSpy.mockClear();
    fireEvent.click(closeBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(journalBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.queryByTestId("weekly-review-pillar-inspector"),
    ).not.toBeInTheDocument();
  });

  it("updates open pillar inspector drawer live when stores change (from +10 pts available to Maxed) with zero console errors", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      render(
        <WeeklyReviewPacketCard
          todayHktKey={FIXED_TODAY_HKT}
          now={FIXED_NOW}
        />,
      );

      // Default riskRules starts at 10/20 (+10 pts available)
      fireEvent.click(screen.getByTestId("weekly-review-pillar-bar-riskRules"));
      expect(
        screen.getByTestId("weekly-review-pillar-inspector-score"),
      ).toHaveTextContent("10/20 · 50%");
      expect(
        screen.getByTestId("weekly-review-pillar-inspector-upside"),
      ).toHaveTextContent("+10 pts available");

      // Customize risk profile live -> jumps to 20/20 Maxed while drawer stays open
      act(() => {
        savePersonalRiskProfile({
          usAccountUsd: 75_000,
          hkAccountHkd: 600_000,
          defaultRiskPct: 1.0,
          maxSingleNameCapPct: 25,
          preferredBroker: "IBKR",
        });
      });

      expect(
        screen.getByTestId("weekly-review-pillar-inspector-score"),
      ).toHaveTextContent("20/20 · 100%");
      const upside = screen.getByTestId(
        "weekly-review-pillar-inspector-upside",
      );
      expect(upside).toHaveAttribute("data-maxed", "true");
      expect(upside).toHaveTextContent("Maxed");
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("enforces privacy hygiene when Hide $ is active, print:hidden on sort & drawer, mobile-safe wrapping, and zero forbidden glass/blur tokens in source & DOM", () => {
    seedDistinctPillarScores();
    render(
      <WeeklyReviewPacketCard todayHktKey={FIXED_TODAY_HKT} now={FIXED_NOW} />,
    );

    // Enable Hide $ privacy mode and inspect every pillar in turn
    fireEvent.click(screen.getByTestId("weekly-review-privacy-toggle"));
    expect(
      screen.getByTestId("weekly-review-privacy-toggle"),
    ).toHaveAttribute("aria-pressed", "true");

    const keys: WeeklyReviewPillarKey[] = [
      "discipline",
      "riskRules",
      "journal",
      "portfolio",
    ];
    for (const key of keys) {
      fireEvent.click(screen.getByTestId(`weekly-review-pillar-bar-${key}`));
      const drawer = screen.getByTestId("weekly-review-pillar-inspector");
      expect(drawer.textContent).not.toContain("$");
      expect(drawer.textContent).not.toContain("HK$");
      expect(drawer.textContent).not.toContain("88,000");
      expect(drawer.textContent).not.toContain("640,000");
      expect(drawer.className).toContain("print:hidden");
      expect(drawer.className).toContain("al-print-hide");
      expect(drawer.className).toContain("min-w-0");
      expect(drawer.className).toContain("max-w-full");
      expect(drawer.className).toContain("bg-white");
      expect(drawer.className).toContain("dark:bg-[#161e2e]");
    }

    // Zero forbidden glass / blur tokens in both rendered DOM and component source
    const forbiddenGlass = ["al", "glass"].join("-");
    const forbiddenBlur = ["backdrop", "blur"].join("-");

    const barsSection = screen.getByTestId("weekly-review-pillar-bars");
    expect(barsSection.innerHTML).not.toContain(forbiddenGlass);
    expect(barsSection.innerHTML).not.toContain(forbiddenBlur);
    expect(barsSection.querySelector(`.${forbiddenGlass}`)).toBeNull();

    // Zero nested interactive controls inside any button or link in pillar bars section
    const interactive = barsSection.querySelectorAll("button, a");
    for (const el of interactive) {
      expect(el.querySelector("button, a")).toBeNull();
    }

    const componentSource = fs.readFileSync(
      path.resolve(__dirname, "../components/WeeklyReviewPacketCard.tsx"),
      "utf8",
    );
    expect(componentSource).not.toContain(forbiddenGlass);
    expect(componentSource).not.toContain(forbiddenBlur);
  });
});
