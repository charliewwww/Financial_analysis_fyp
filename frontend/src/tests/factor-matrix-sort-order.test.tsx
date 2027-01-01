/**
 * Unit & component tests for Cycle 163 Track 163B:
 * `FactorAngleMatrix` 3-Lens Axis Sort (`Default` / `Strongest` / `Weakest`)
 *
 * Covers:
 * - Pure `sortFactorAngleRows` helper (7 tests): canonical default order,
 *   strongest descending + stable tie-break, weakest ascending + stable tie-break,
 *   empty & singleton arrays, frozen-input non-mutation, composition with
 *   `filterFactorAngleRows`.
 * - Interactive `FactorAngleMatrix` sort pill group (11 tests): default brushed-gold
 *   rendering, Strongest & Weakest DOM reordering, audio tick suppression on
 *   already-active sort, simultaneous filter + sort composition, visibility when
 *   filtered below 2 rows vs active non-default sort, auto-reset on ticker switch
 *   (`NVDA` -> `0700.HK`) with zero React warnings, canonical Copy Scorecard &
 *   Save to Note stability, post-sort row inspect + `Ask ->` dispatch,
 *   `print:hidden` + mobile-safe wrapping, and zero `.al-glass` / `backdrop-blur` /
 *   `.al-chip-btn`.
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildFactorMatrixMarkdown,
  buildFactorMatrixNoteSummary,
  computeFactorAngleMatrix,
  FactorAngleMatrix,
  filterFactorAngleRows,
  sortFactorAngleRows,
  summarizeFactorTension,
  type FactorAngleId,
  type FactorAngleMatrixProps,
  type FactorAngleRow,
  type FactorAxisSortMode,
} from "@/components/FactorAngleMatrix";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
} from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";

const CANONICAL_AXIS_IDS: readonly FactorAngleId[] = [
  "supply-chain",
  "technical-momentum",
  "valuation-margin",
  "risk-invalidation",
  "filing-citations",
  "evidence-audit",
];

const SAMPLE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Momentum lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Value lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Risk lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeUnitRows(): FactorAngleRow[] {
  return [
    {
      id: "supply-chain",
      label: "Supply Chain & Moat",
      grade: "A",
      score: 88,
      read: "BULLISH 5/5 · 2 ripples",
      targetIds: ["specialist-debate-matrix"],
      cardId: 101,
      signal: "BULLISH",
    },
    {
      id: "technical-momentum",
      label: "Technical Momentum",
      grade: "A",
      score: 94,
      read: "BULLISH 5/5 · +2.4% vs 50d SMA",
      targetIds: ["price-level-ruler"],
      cardId: 102,
      signal: "BULLISH",
    },
    {
      id: "valuation-margin",
      label: "Valuation Margin",
      grade: "C+",
      score: 62,
      read: "NEUTRAL 3/5 · 48.0x trailing P/E",
      targetIds: ["research-dossier-panel"],
      cardId: 103,
      signal: "NEUTRAL",
    },
    {
      id: "risk-invalidation",
      label: "Risk & Invalidation",
      grade: "C",
      score: 52,
      read: "BEARISH 4/5 · Stop -12.0%",
      targetIds: ["trade-discipline-planner"],
      cardId: 104,
      signal: "BEARISH",
    },
    {
      id: "filing-citations",
      label: "Filing & Citation Depth",
      grade: "A",
      score: 88,
      read: "4 verified sources · 1 SEC PageIndex citation",
      targetIds: ["research-dossier-panel"],
      cardId: 101,
      signal: null,
    },
    {
      id: "evidence-audit",
      label: "Evidence & Audit Rigor",
      grade: "C+",
      score: 62,
      read: "62% avg evidence · 2/4 desks passed",
      targetIds: ["trust-checklist"],
      cardId: 101,
      signal: null,
    },
  ];
}

function makeSampleCards(options?: {
  ticker?: string;
  currency?: string;
  peRatio?: number;
  riskSignal?: "BULLISH" | "NEUTRAL" | "BEARISH";
  riskConviction?: number;
  valueSignal?: "BULLISH" | "NEUTRAL" | "BEARISH";
  valueConviction?: number;
  confidence?: number;
  includeSources?: boolean;
}): SignalCard[] {
  const ticker = options?.ticker ?? "NVDA";
  const currency = options?.currency ?? "USD";
  const peRatio = options?.peRatio ?? 31.4;
  const riskSignal = options?.riskSignal ?? "BEARISH";
  const riskConviction = options?.riskConviction ?? 3;
  const valueSignal = options?.valueSignal ?? "NEUTRAL";
  const valueConviction = options?.valueConviction ?? 3;
  const confidence = options?.confidence ?? 0.92;
  const includeSources = options?.includeSources ?? true;

  const sharedSources = includeSources
    ? [
        {
          id: "src-1",
          url: `https://www.sec.gov/edgar/browse/?ticker=${ticker}`,
          title: `${ticker} Form 10-Q (SEC EDGAR)`,
          domain: "sec.gov",
          source_type: "sec_filing",
          section_path: "Part I > Item 2 — MD&A",
          page_number: 14,
          retrieval_method: "page_index",
          verified: true,
        },
        {
          id: "src-2",
          url: `https://finance.yahoo.com/quote/${ticker}`,
          title: `${ticker} Market Flow Update`,
          domain: "finance.yahoo.com",
          source_type: "web_news",
          retrieval_method: "hybrid_rrf",
          verified: true,
        },
        {
          id: "src-3",
          url: "https://fred.stlouisfed.org/series/DGS10",
          title: "FRED 10Y Treasury Yield",
          domain: "fred.stlouisfed.org",
          source_type: "fred_macro",
          retrieval_method: "live_snapshot",
          verified: true,
        },
        {
          id: "src-4",
          url: "https://www.reuters.com/technology/nvda-cowos",
          title: "TSMC expands CoWoS-L packaging",
          domain: "reuters.com",
          source_type: "web_news",
          retrieval_method: "hybrid_rrf",
          verified: true,
        },
      ]
    : [];

  const priceSnapshot = [
    {
      ticker,
      price: 196.4,
      pe_ratio: peRatio,
      market_cap: 4.82e12,
      currency,
    },
  ];
  const techSnapshot = [
    {
      ticker,
      current_price: 196.4,
      sma_20: 194.83,
      sma_50: 192.1,
      support_level: 186.34,
      resistance_level: 207.2,
      rsi_14: 54.2,
    },
  ];

  return [
    {
      id: 201,
      ticker,
      run_id: "r1",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      one_line: "TSMC CoWoS-L allocation checks confirm durable GPU demand.",
      key_catalyst: "Hyperscaler capex revisions up 14% YoY.",
      key_risk: "Break below 50-day SMA ($192.10).",
      confidence,
      signal_type: "FUNDAMENTAL_SHIFT",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [
        { ticker: "TSM", direction: "▲", reason: "Wafer packaging demand" },
        { ticker: "AVGO", direction: "▲", reason: "Networking attach" },
      ],
      sources: sharedSources,
      numerical_claims: [
        { claim: "Spot $196.40 vs 50d SMA $192.10", verified: true, source: "Yahoo Finance" },
      ],
      sector_context: null,
      price_snapshot: priceSnapshot,
      technical_snapshot: techSnapshot,
      created_at: "2026-06-15T10:00:00Z",
      status: "active",
    },
    {
      id: 202,
      ticker,
      run_id: "r2",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 4,
      one_line: "Constructive breakout above 20d/50d moving averages.",
      key_catalyst: "Institutional accumulation on pullbacks.",
      key_risk: "Close below $190.00 invalidates breakout.",
      confidence,
      signal_type: "MOMENTUM",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: sharedSources,
      numerical_claims: [
        { claim: "RSI(14) at 54.2", verified: true, source: "Technical Snapshot" },
      ],
      sector_context: null,
      price_snapshot: priceSnapshot,
      technical_snapshot: techSnapshot,
      created_at: "2026-06-15T10:00:00Z",
      status: "active",
    },
    {
      id: 203,
      ticker,
      run_id: "r3",
      agent_id: 3,
      signal: valueSignal,
      conviction: valueConviction,
      one_line: "Trailing P/E prices in robust delivery.",
      key_catalyst: "Gross margins above 70%.",
      key_risk: "Gross margin compression below 68%.",
      confidence,
      signal_type: "VALUATION",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: sharedSources,
      numerical_claims: [
        { claim: `Trailing P/E ${peRatio}x`, verified: true, source: "SEC 10-Q" },
      ],
      sector_context: null,
      price_snapshot: priceSnapshot,
      technical_snapshot: techSnapshot,
      created_at: "2026-06-15T10:00:00Z",
      status: "active",
    },
    {
      id: 204,
      ticker,
      run_id: "r4",
      agent_id: 4,
      signal: riskSignal,
      conviction: riskConviction,
      one_line: "Export controls and cloud concentration cap asymmetry.",
      key_catalyst: "Elevated 10Y yields pressure multiples.",
      key_risk: "Clarity on next-gen export licensing rules removes overhang.",
      confidence,
      signal_type: "RISK",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: sharedSources,
      numerical_claims: [
        { claim: "Gross margins >70%", verified: true, source: "SEC 10-Q" },
      ],
      sector_context: null,
      price_snapshot: priceSnapshot,
      technical_snapshot: techSnapshot,
      created_at: "2026-06-15T10:00:00Z",
      status: "active",
    },
  ];
}

function buildMatrixProps(overrides: Partial<FactorAngleMatrixProps> = {}): FactorAngleMatrixProps {
  return {
    ticker: "NVDA",
    cards: makeSampleCards(),
    agents: SAMPLE_AGENTS,
    priceLevels: {
      currency: "USD",
      spotPrice: 196.4,
      sma20: 194.83,
      sma50: 192.1,
      supportPrice: 186.34,
      resistancePrice: 207.2,
      invalidationPrice: 190.0,
      week52Low: null,
      week52High: null,
    },
    priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 31.4, currency: "USD" },
    technicalRow: {
      ticker: "NVDA",
      current_price: 196.4,
      sma_20: 194.83,
      sma_50: 192.1,
      support_level: 186.34,
      resistance_level: 207.2,
      rsi_14: 54.2,
    },
    currencyPrefix: "$",
    ...overrides,
  };
}

function renderMatrix(overrides: Partial<FactorAngleMatrixProps> = {}) {
  const props = buildMatrixProps(overrides);
  return { props, ...render(<FactorAngleMatrix {...props} />) };
}

function getRenderedFactorRows(): HTMLElement[] {
  const section = screen.getByTestId("factor-angle-matrix");
  return Array.from(section.querySelectorAll<HTMLElement>('[data-testid^="factor-row-"]'));
}

function getRenderedRowIds(): FactorAngleId[] {
  return getRenderedFactorRows().map((el) =>
    (el.getAttribute("data-testid") ?? "").replace("factor-row-", "") as FactorAngleId,
  );
}

function getRenderedRowScores(): number[] {
  return getRenderedFactorRows().map((el) => Number(el.getAttribute("data-score")));
}

beforeEach(() => {
  vi.clearAllMocks();
  clearTickerNotes();
});

afterEach(() => {
  cleanup();
  clearTickerNotes();
  vi.restoreAllMocks();
});

// ── Pure Unit Tests (7 tests) ────────────────────────────────────────────────

describe("sortFactorAngleRows (pure helper)", () => {
  it("preserves canonical institutional order in default mode (explicit and omitted) and returns a fresh array", () => {
    const input = makeUnitRows();

    const implicitDefault = sortFactorAngleRows(input);
    const explicitDefault = sortFactorAngleRows(input, "default");

    expect(implicitDefault.map((r) => r.id)).toEqual(CANONICAL_AXIS_IDS);
    expect(explicitDefault.map((r) => r.id)).toEqual(CANONICAL_AXIS_IDS);
    expect(implicitDefault).not.toBe(input);
    expect(explicitDefault).not.toBe(input);
    expect(explicitDefault).not.toBe(implicitDefault);
  });

  it("sorts descending by score in strongest mode with stable canonical original-index tie-breaking", () => {
    const input = makeUnitRows();

    const sorted = sortFactorAngleRows(input, "strongest");

    // 94 (technical-momentum), then 88 tie: supply-chain (idx 0) before filing-citations (idx 4),
    // then 62 tie: valuation-margin (idx 2) before evidence-audit (idx 5), then 52 (risk-invalidation).
    expect(sorted.map((r) => [r.id, r.score])).toEqual([
      ["technical-momentum", 94],
      ["supply-chain", 88],
      ["filing-citations", 88],
      ["valuation-margin", 62],
      ["evidence-audit", 62],
      ["risk-invalidation", 52],
    ]);
  });

  it("sorts ascending by score in weakest mode with stable canonical original-index tie-breaking", () => {
    const input = makeUnitRows();

    const sorted = sortFactorAngleRows(input, "weakest");

    // 52 (risk-invalidation), then 62 tie: valuation-margin (idx 2) before evidence-audit (idx 5),
    // then 88 tie: supply-chain (idx 0) before filing-citations (idx 4), then 94 (technical-momentum).
    expect(sorted.map((r) => [r.id, r.score])).toEqual([
      ["risk-invalidation", 52],
      ["valuation-margin", 62],
      ["evidence-audit", 62],
      ["supply-chain", 88],
      ["filing-citations", 88],
      ["technical-momentum", 94],
    ]);
  });

  it("handles empty arrays cleanly across all sort modes and always returns a fresh array", () => {
    const empty: FactorAngleRow[] = [];
    const modes: FactorAxisSortMode[] = ["default", "strongest", "weakest"];

    for (const mode of modes) {
      const result = sortFactorAngleRows(empty, mode);
      expect(result).toEqual([]);
      expect(result).not.toBe(empty);
    }
  });

  it("handles singleton arrays cleanly across all sort modes without returning the input reference", () => {
    const singleton = [makeUnitRows()[0]!];
    const modes: FactorAxisSortMode[] = ["default", "strongest", "weakest"];

    for (const mode of modes) {
      const result = sortFactorAngleRows(singleton, mode);
      expect(result).toHaveLength(1);
      expect(result[0]?.id).toBe("supply-chain");
      expect(result).not.toBe(singleton);
    }
  });

  it("never mutates deeply frozen input arrays or rows across all sort modes", () => {
    const frozenRows = Object.freeze(
      makeUnitRows().map((row) => Object.freeze({ ...row, targetIds: Object.freeze([...row.targetIds]) as unknown as string[] })),
    );
    const originalSnapshot = frozenRows.map((r) => `${r.id}:${r.score}`);

    const strongest = sortFactorAngleRows(frozenRows, "strongest");
    const weakest = sortFactorAngleRows(frozenRows, "weakest");
    const canonical = sortFactorAngleRows(frozenRows, "default");

    expect(frozenRows.map((r) => `${r.id}:${r.score}`)).toEqual(originalSnapshot);
    expect(strongest[0]?.id).toBe("technical-momentum");
    expect(weakest[0]?.id).toBe("risk-invalidation");
    expect(canonical.map((r) => r.id)).toEqual(CANONICAL_AXIS_IDS);
  });

  it("composes cleanly with filterFactorAngleRows for Strengths (>=75) and Watchlist Risks (<65)", () => {
    const input = makeUnitRows();

    const strongestStrengths = sortFactorAngleRows(
      filterFactorAngleRows(input, "strengths"),
      "strongest",
    );
    expect(strongestStrengths.map((r) => [r.id, r.score])).toEqual([
      ["technical-momentum", 94],
      ["supply-chain", 88],
      ["filing-citations", 88],
    ]);

    const weakestWatch = sortFactorAngleRows(
      filterFactorAngleRows(input, "watch"),
      "weakest",
    );
    expect(weakestWatch.map((r) => [r.id, r.score])).toEqual([
      ["risk-invalidation", 52],
      ["valuation-margin", 62],
      ["evidence-audit", 62],
    ]);

    const strongestWatch = sortFactorAngleRows(
      filterFactorAngleRows(input, "watch"),
      "strongest",
    );
    expect(strongestWatch.map((r) => [r.id, r.score])).toEqual([
      ["valuation-margin", 62],
      ["evidence-audit", 62],
      ["risk-invalidation", 52],
    ]);
  });
});

// ── Component Tests (11 tests) ───────────────────────────────────────────────

describe("FactorAngleMatrix 3-Lens Axis Sort", () => {
  it("renders factor-matrix-sort-group with Sort: label and Default active brushed-gold styling by default", () => {
    renderMatrix();

    const sortGroup = screen.getByTestId("factor-matrix-sort-group");
    expect(sortGroup).toBeInTheDocument();
    expect(sortGroup).toHaveAttribute("role", "group");
    expect(sortGroup).toHaveAttribute("aria-label", "Sort factor axes");
    expect(within(sortGroup).getByText("Sort:")).toBeInTheDocument();

    const defaultBtn = screen.getByTestId("factor-sort-default");
    const strongestBtn = screen.getByTestId("factor-sort-strongest");
    const weakestBtn = screen.getByTestId("factor-sort-weakest");

    expect(defaultBtn).toHaveTextContent("Default");
    expect(strongestBtn).toHaveTextContent("Strongest");
    expect(weakestBtn).toHaveTextContent("Weakest");

    // Default active brushed-gold light/dark styling
    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");
    expect(defaultBtn).toHaveAttribute("data-active", "true");
    expect(defaultBtn.className).toContain("border-[var(--al-gold)]");
    expect(defaultBtn.className).toContain("bg-[#fef9eb]");
    expect(defaultBtn.className).toContain("text-[#7c5a00]");
    expect(defaultBtn.className).toContain("dark:bg-[#241d0c]");
    expect(defaultBtn.className).toContain("dark:text-[#f5d57a]");

    // Inactive solid editorial styling on Strongest and Weakest
    for (const btn of [strongestBtn, weakestBtn]) {
      expect(btn).toHaveAttribute("aria-pressed", "false");
      expect(btn).toHaveAttribute("data-active", "false");
      expect(btn.className).toContain("border-[var(--al-outline)]");
      expect(btn.className).toContain("bg-[var(--al-surface-elevated)]");
    }

    // Default canonical order of rendered rows
    expect(getRenderedRowIds()).toEqual(CANONICAL_AXIS_IDS);
  });

  it("reorders [data-testid^='factor-row-'] highest-score first when clicking Strongest and restores canonical order on Default", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const { props } = renderMatrix();
    const expectedMatrix = computeFactorAngleMatrix(props)!;

    const strongestBtn = screen.getByTestId("factor-sort-strongest");
    const defaultBtn = screen.getByTestId("factor-sort-default");

    fireEvent.click(strongestBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(strongestBtn).toHaveAttribute("aria-pressed", "true");
    expect(strongestBtn).toHaveAttribute("data-active", "true");
    expect(strongestBtn.className).toContain("bg-[#fef9eb]");
    expect(defaultBtn).toHaveAttribute("aria-pressed", "false");
    expect(defaultBtn).toHaveAttribute("data-active", "false");

    const expectedStrongest = sortFactorAngleRows(expectedMatrix.rows, "strongest");
    expect(getRenderedRowIds()).toEqual(expectedStrongest.map((r) => r.id));

    const renderedScores = getRenderedRowScores();
    for (let i = 1; i < renderedScores.length; i += 1) {
      expect(renderedScores[i - 1]).toBeGreaterThanOrEqual(renderedScores[i]!);
    }

    // Return to Default restores canonical 6-axis order
    fireEvent.click(defaultBtn);
    expect(getRenderedRowIds()).toEqual(CANONICAL_AXIS_IDS);
    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");
  });

  it("places lowest-score watch risks at the very top when clicking Weakest", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const { props } = renderMatrix();
    const expectedMatrix = computeFactorAngleMatrix(props)!;

    const weakestBtn = screen.getByTestId("factor-sort-weakest");
    fireEvent.click(weakestBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(weakestBtn).toHaveAttribute("aria-pressed", "true");
    expect(weakestBtn).toHaveAttribute("data-active", "true");
    expect(weakestBtn.className).toContain("border-[var(--al-gold)]");
    expect(weakestBtn.className).toContain("dark:text-[#f5d57a]");

    const expectedWeakest = sortFactorAngleRows(expectedMatrix.rows, "weakest");
    expect(getRenderedRowIds()).toEqual(expectedWeakest.map((r) => r.id));

    const renderedScores = getRenderedRowScores();
    expect(renderedScores[0]).toBeLessThan(65);
    for (let i = 1; i < renderedScores.length; i += 1) {
      expect(renderedScores[i - 1]).toBeLessThanOrEqual(renderedScores[i]!);
    }
  });

  it("suppresses playDeskSound('tick') when clicking an already-active sort pill and fires only on mode transitions", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    renderMatrix();

    const defaultBtn = screen.getByTestId("factor-sort-default");
    const strongestBtn = screen.getByTestId("factor-sort-strongest");
    const weakestBtn = screen.getByTestId("factor-sort-weakest");

    // Already on Default -> clicking Default does not play sound
    fireEvent.click(defaultBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Default -> Strongest plays tick once
    fireEvent.click(strongestBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    // Clicking Strongest again suppresses sound
    fireEvent.click(strongestBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Strongest -> Weakest plays tick once
    fireEvent.click(weakestBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    // Clicking Weakest again suppresses sound
    fireEvent.click(weakestBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);

    // Weakest -> Default plays tick once
    fireEvent.click(defaultBtn);
    expect(soundSpy).toHaveBeenCalledTimes(3);
  });

  it("composes Strengths and Watchlist Risks filters simultaneously with Strongest and Weakest sorting", () => {
    // Fixture with multiple watch risks (<65: valuation, risk, filings) AND multiple strengths (>=75)
    const mixedCards = makeSampleCards({
      peRatio: 52.0,
      valueSignal: "NEUTRAL",
      valueConviction: 2,
      riskSignal: "BEARISH",
      riskConviction: 5,
      includeSources: false,
    });
    const { props } = renderMatrix({
      cards: mixedCards,
      priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 52.0, currency: "USD" },
    });
    const computed = computeFactorAngleMatrix(props)!;

    const strengthsExpected = filterFactorAngleRows(computed.rows, "strengths");
    const watchExpected = filterFactorAngleRows(computed.rows, "watch");
    expect(strengthsExpected.length).toBeGreaterThanOrEqual(2);
    expect(watchExpected.length).toBeGreaterThanOrEqual(2);

    // Filter to Strengths + Sort Weakest (ascending within strengths)
    fireEvent.click(screen.getByTestId("factor-filter-strengths"));
    fireEvent.click(screen.getByTestId("factor-sort-weakest"));
    expect(getRenderedRowIds()).toEqual(
      sortFactorAngleRows(strengthsExpected, "weakest").map((r) => r.id),
    );

    // Switch sort to Strongest while staying on Strengths
    fireEvent.click(screen.getByTestId("factor-sort-strongest"));
    expect(getRenderedRowIds()).toEqual(
      sortFactorAngleRows(strengthsExpected, "strongest").map((r) => r.id),
    );

    // Switch filter to Watchlist Risks while Strongest sort remains active
    fireEvent.click(screen.getByTestId("factor-filter-watch"));
    expect(getRenderedRowIds()).toEqual(
      sortFactorAngleRows(watchExpected, "strongest").map((r) => r.id),
    );

    // Switch sort to Weakest inside Watchlist Risks -> lowest-score risk surfaces first
    fireEvent.click(screen.getByTestId("factor-sort-weakest"));
    expect(getRenderedRowIds()).toEqual(
      sortFactorAngleRows(watchExpected, "weakest").map((r) => r.id),
    );
    expect(
      screen.getByText(`Showing ${watchExpected.length} of ${computed.rows.length} axes`),
    ).toBeInTheDocument();
  });

  it("hides sort group when filtered to <2 rows in Default mode, but keeps it visible when a non-default sort is active", () => {
    // Default NVDA fixture has exactly 1 Watchlist Risk (<65: valuation-margin)
    renderMatrix();

    expect(screen.getByTestId("factor-filter-watch")).toHaveTextContent("Watchlist Risks (1)");
    expect(screen.getByTestId("factor-matrix-sort-group")).toBeInTheDocument();

    // Filter to Watchlist Risks (1 row) while on Default -> sort group hidden
    fireEvent.click(screen.getByTestId("factor-filter-watch"));
    expect(getRenderedFactorRows()).toHaveLength(1);
    expect(screen.queryByTestId("factor-matrix-sort-group")).not.toBeInTheDocument();

    // Return to All -> select Weakest -> filter back to Watchlist Risks (1 row)
    fireEvent.click(screen.getByTestId("factor-filter-all"));
    fireEvent.click(screen.getByTestId("factor-sort-weakest"));
    fireEvent.click(screen.getByTestId("factor-filter-watch"));

    // Sort group stays visible because axisSort !== "default" so user can reset cleanly
    expect(screen.getByTestId("factor-matrix-sort-group")).toBeInTheDocument();
    expect(screen.getByTestId("factor-sort-weakest")).toHaveAttribute("aria-pressed", "true");

    // Resetting sort to Default while on 1-row filter hides the sort group again
    fireEvent.click(screen.getByTestId("factor-sort-default"));
    expect(screen.queryByTestId("factor-matrix-sort-group")).not.toBeInTheDocument();
  });

  it("auto-resets sort mode to Default on ticker switch (NVDA -> 0700.HK) with zero React console warnings", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const { rerender } = renderMatrix();

    // Activate Weakest sort on NVDA
    fireEvent.click(screen.getByTestId("factor-sort-weakest"));
    expect(screen.getByTestId("factor-sort-weakest")).toHaveAttribute("aria-pressed", "true");
    expect(getRenderedRowIds()).not.toEqual(CANONICAL_AXIS_IDS);

    // Switch ticker from NVDA to 0700.HK -> auto-resets to Default without setState-in-effect
    const hkCards = makeSampleCards({
      ticker: "0700.HK",
      currency: "HKD",
      peRatio: 17.6,
    });
    rerender(
      <FactorAngleMatrix
        ticker="0700.HK"
        cards={hkCards}
        agents={SAMPLE_AGENTS}
        currencyPrefix="HK$"
        priceRow={{ ticker: "0700.HK", price: 388.4, pe_ratio: 17.6, currency: "HKD" }}
      />,
    );

    expect(screen.getByTestId("factor-sort-default")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("factor-sort-default")).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("factor-sort-weakest")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("factor-sort-weakest")).toHaveAttribute("data-active", "false");
    expect(getRenderedRowIds()).toEqual(CANONICAL_AXIS_IDS);
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("keeps Copy Scorecard Markdown and Save to Note strictly canonical regardless of active sort order", async () => {
    const copySpy = vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    const { props } = renderMatrix();

    const canonicalMatrix = computeFactorAngleMatrix(props)!;
    const canonicalTension = summarizeFactorTension(canonicalMatrix.rows, "NVDA");
    const expectedMarkdown = buildFactorMatrixMarkdown("NVDA", canonicalMatrix, canonicalTension);
    const expectedNote = buildFactorMatrixNoteSummary("NVDA", canonicalMatrix, canonicalTension);

    // Sort by Weakest first
    fireEvent.click(screen.getByTestId("factor-sort-weakest"));
    expect(getRenderedRowIds()).not.toEqual(CANONICAL_AXIS_IDS);

    await act(async () => {
      fireEvent.click(screen.getByTestId("factor-matrix-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenLastCalledWith(expectedMarkdown);

    fireEvent.click(screen.getByTestId("factor-matrix-save-note-btn"));
    expect(getTickerNote("NVDA")?.note).toBe(expectedNote);

    // Switch to Strongest and copy again -> still canonical Markdown
    fireEvent.click(screen.getByTestId("factor-sort-strongest"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("factor-matrix-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(copySpy).toHaveBeenLastCalledWith(expectedMarkdown);
  });

  it("preserves row inspect smooth-scroll and Ask -> Evidence Chat dispatch after reordering rows", () => {
    const scrollSpy = vi.fn();
    const targetEl = document.createElement("div");
    targetEl.id = "research-dossier-panel";
    targetEl.scrollIntoView = scrollSpy;
    document.body.appendChild(targetEl);

    const dispatched: OpenEvidenceChatDetail[] = [];
    const listener = (evt: Event) => {
      dispatched.push((evt as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      const { props } = renderMatrix();
      const expectedWeakest = sortFactorAngleRows(
        computeFactorAngleMatrix(props)!.rows,
        "weakest",
      );

      // Reorder to Weakest: valuation-margin (cardId 203, target #research-dossier-panel) moves to top
      fireEvent.click(screen.getByTestId("factor-sort-weakest"));
      const renderedRows = getRenderedFactorRows();
      const firstRowEl = renderedRows[0]!;
      const lastRowEl = renderedRows[renderedRows.length - 1]!;
      const firstRowData = expectedWeakest[0]!;
      const lastRowData = expectedWeakest[expectedWeakest.length - 1]!;

      expect(firstRowEl.getAttribute("data-testid")).toBe(`factor-row-${firstRowData.id}`);

      // Click reordered top row label -> scrolls smoothly to target section
      fireEvent.click(within(firstRowEl).getByRole("button", { name: firstRowData.label }));
      expect(scrollSpy).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });

      // Click Ask -> on reordered top and bottom rows -> dispatches exact specialist cardIds
      fireEvent.click(
        within(firstRowEl).getByRole("button", {
          name: `Ask Evidence Chat about ${firstRowData.label} for NVDA`,
        }),
      );
      fireEvent.click(
        within(lastRowEl).getByRole("button", {
          name: `Ask Evidence Chat about ${lastRowData.label} for NVDA`,
        }),
      );

      expect(dispatched).toEqual([
        { ticker: "NVDA", cardId: firstRowData.cardId },
        { ticker: "NVDA", cardId: lastRowData.cardId },
      ]);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
      document.body.removeChild(targetEl);
    }
  });

  it("enforces print:hidden and mobile-safe wrapping (min-w-0 max-w-full flex-wrap) on the sort bar and pills", () => {
    renderMatrix();

    const filterGroup = screen.getByTestId("factor-matrix-filter-group");
    const sortGroup = screen.getByTestId("factor-matrix-sort-group");
    const toolbar = filterGroup.parentElement!;

    expect(toolbar.className).toContain("print:hidden");
    expect(toolbar.className).toContain("flex-wrap");
    expect(toolbar.className).toContain("min-w-0");
    expect(toolbar.className).toContain("max-w-full");

    expect(sortGroup.className).toContain("print:hidden");
    expect(sortGroup.className).toContain("flex-wrap");
    expect(sortGroup.className).toContain("min-w-0");
    expect(sortGroup.className).toContain("max-w-full");

    for (const testId of [
      "factor-sort-default",
      "factor-sort-strongest",
      "factor-sort-weakest",
    ] as const) {
      const btn = screen.getByTestId(testId);
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).toContain("shrink-0");
    }
  });

  it("renders zero .al-glass, zero backdrop-blur, and zero .al-chip-btn on the sort pill group across all sort modes", () => {
    renderMatrix();

    const section = screen.getByTestId("factor-angle-matrix");
    const sortGroup = screen.getByTestId("factor-matrix-sort-group");

    for (const testId of [
      "factor-sort-default",
      "factor-sort-strongest",
      "factor-sort-weakest",
    ] as const) {
      fireEvent.click(screen.getByTestId(testId));

      expect(section.className).not.toContain("al-glass");
      expect(section.className).not.toContain("backdrop-blur");
      expect(section.innerHTML).not.toContain("al-glass");
      expect(section.innerHTML).not.toContain("backdrop-blur");

      const sortButtons = within(sortGroup).getAllByRole("button");
      expect(sortButtons).toHaveLength(3);
      for (const btn of sortButtons) {
        expect(btn.className).not.toContain("al-chip-btn");
        expect(btn.className).not.toContain("al-glass");
        expect(btn.className).not.toContain("backdrop-blur");
      }
    }
  });
});
