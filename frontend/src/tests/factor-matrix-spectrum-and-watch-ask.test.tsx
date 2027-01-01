/**
 * Unit & component tests for Cycle 192 Track 192A (213th Vitest Suite):
 * `FactorAngleMatrix` Axis Grade Distribution Mini-Strip (`factor-grade-spectrum`)
 * AND Conditional 1-Click `Ask Watch Risks (N)` Button (`factor-ask-watch-btn`).
 *
 * Covers:
 * - Pure `computeFactorGradeDistribution` helper (6 tests): empty input,
 *   A/A-/B+/B/C+/C/D bucket normalization, strongest/weakest deterministic first
 *   tie-breaking, singleton input, deeply frozen non-mutation, and live US/HKEX parity.
 * - Pure `buildFactorWatchRisksPrompt` helper (5 tests): empty & >=65 suppression,
 *   single watch-risk formatting, multi watch-risk formatting with >=65 filtering,
 *   newline/whitespace normalization, blank-ticker fallback & privacy-safe non-mutation.
 * - Interactive `FactorAngleMatrix` UI (9 tests): spectrum placement & solid opaque
 *   surface, proportional 4-bucket bar segments without extra progressbar roles,
 *   Lead/Watch stability across filters & sorts, conditional `Ask Watch Risks (N)`
 *   header rendering & brushed-gold styling, hidden state when 0 watch risks exist,
 *   Evidence Chat dispatch + `playDeskSound("tick")`, US -> HKEX ticker switching with
 *   zero React warnings, full preservation of row `Ask ->` & tension debate triggers,
 *   and print-hiding / mobile wrapping / solid-surface guardrails.
 */

import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildFactorWatchRisksPrompt,
  computeFactorAngleMatrix,
  computeFactorGradeDistribution,
  FactorAngleMatrix,
  filterFactorAngleRows,
  type FactorAngleMatrixProps,
  type FactorAngleRow,
  type FactorGradeBucket,
} from "@/components/FactorAngleMatrix";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import type { AgentSummary, SignalCard } from "@/types/api";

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

function makeSampleCards(options?: {
  ticker?: string;
  currency?: string;
  peRatio?: number;
  supplySignal?: "BULLISH" | "NEUTRAL" | "BEARISH";
  supplyConviction?: number;
  momentumSignal?: "BULLISH" | "NEUTRAL" | "BEARISH";
  momentumConviction?: number;
  valueSignal?: "BULLISH" | "NEUTRAL" | "BEARISH";
  valueConviction?: number;
  riskSignal?: "BULLISH" | "NEUTRAL" | "BEARISH";
  riskConviction?: number;
  confidence?: number;
  includeSources?: boolean;
  validationScore?: string;
}): SignalCard[] {
  const ticker = options?.ticker ?? "NVDA";
  const currency = options?.currency ?? "USD";
  const peRatio = options?.peRatio ?? 31.4;
  const supplySignal = options?.supplySignal ?? "BULLISH";
  const supplyConviction = options?.supplyConviction ?? 5;
  const momentumSignal = options?.momentumSignal ?? "BULLISH";
  const momentumConviction = options?.momentumConviction ?? 4;
  const valueSignal = options?.valueSignal ?? "NEUTRAL";
  const valueConviction = options?.valueConviction ?? 3;
  const riskSignal = options?.riskSignal ?? "BEARISH";
  const riskConviction = options?.riskConviction ?? 3;
  const confidence = options?.confidence ?? 0.92;
  const includeSources = options?.includeSources ?? true;
  const validationScore = options?.validationScore ?? "PASSED";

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
          url: "https://www.reuters.com/technology/semiconductor-supply",
          title: "Foundry packaging expansion update",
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
      id: 301,
      ticker,
      run_id: "r1",
      agent_id: 1,
      signal: supplySignal,
      conviction: supplyConviction,
      one_line: "Foundry packaging checks confirm durable accelerator demand.",
      key_catalyst: "Hyperscaler capex revisions up 14% YoY.",
      key_risk: "Break below 50-day SMA ($192.10).",
      confidence,
      signal_type: "FUNDAMENTAL_SHIFT",
      conviction_stated: true,
      validation_score: validationScore,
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
      id: 302,
      ticker,
      run_id: "r2",
      agent_id: 2,
      signal: momentumSignal,
      conviction: momentumConviction,
      one_line: "Constructive trend above 20d and 50d moving averages.",
      key_catalyst: "Institutional accumulation on pullbacks.",
      key_risk: "Close below $190.00 invalidates breakout.",
      confidence,
      signal_type: "MOMENTUM",
      conviction_stated: true,
      validation_score: validationScore,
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
      id: 303,
      ticker,
      run_id: "r3",
      agent_id: 3,
      signal: valueSignal,
      conviction: valueConviction,
      one_line: "Trailing multiple prices in strong execution.",
      key_catalyst: "Gross margins above 70%.",
      key_risk: "Gross margin compression below 68%.",
      confidence,
      signal_type: "VALUATION",
      conviction_stated: true,
      validation_score: validationScore,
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
      id: 304,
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
      validation_score: validationScore,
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

function makeDistributionSampleRows(): FactorAngleRow[] {
  return [
    {
      id: "supply-chain",
      label: "Supply Chain & Moat",
      grade: "A",
      score: 94,
      read: "BULLISH 5/5 · 2 ripples",
      targetIds: ["specialist-debate-matrix"],
      cardId: 301,
      signal: "BULLISH",
    },
    {
      id: "technical-momentum",
      label: "Technical Momentum",
      grade: "A-",
      score: 84,
      read: "BULLISH 4/5 · +2.2% vs 50d SMA",
      targetIds: ["price-level-ruler"],
      cardId: 302,
      signal: "BULLISH",
    },
    {
      id: "valuation-margin",
      label: "Valuation Margin",
      grade: "B+",
      score: 74,
      read: "NEUTRAL 4/5 · 24.0x trailing P/E",
      targetIds: ["research-dossier-panel"],
      cardId: 303,
      signal: "NEUTRAL",
    },
    {
      id: "risk-invalidation",
      label: "Risk & Invalidation",
      grade: "B",
      score: 68,
      read: "NEUTRAL 3/5 · 1.6:1 R:R",
      targetIds: ["trade-discipline-planner"],
      cardId: 304,
      signal: "NEUTRAL",
    },
    {
      id: "filing-citations",
      label: "Filing & Citation Depth",
      grade: "C+",
      score: 60,
      read: "2 verified sources · 0 SEC filings attached",
      targetIds: ["research-dossier-panel"],
      cardId: 301,
      signal: null,
    },
    {
      id: "evidence-audit",
      label: "Evidence & Audit Rigor",
      grade: "D",
      score: 41,
      read: "48% avg evidence · 1/4 desks passed",
      targetIds: ["trust-checklist"],
      cardId: 301,
      signal: null,
    },
  ];
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── Pure Helper Tests: computeFactorGradeDistribution (6 tests) ──────────────

describe("computeFactorGradeDistribution (pure helper)", () => {
  it("returns zeroed A/B/C/D counts and null strongest/weakest axes for an empty array", () => {
    const dist = computeFactorGradeDistribution([]);

    expect(dist).toEqual({
      total: 0,
      counts: { A: 0, B: 0, C: 0, D: 0 },
      strongestAxis: null,
      weakestAxis: null,
    });
  });

  it("normalizes A/A-, B+/B, C+/C, and D grades cleanly into A/B/C/D buckets with exact total", () => {
    const rows = makeDistributionSampleRows();
    const dist = computeFactorGradeDistribution(rows);

    expect(dist.total).toBe(6);
    expect(dist.counts).toEqual({ A: 2, B: 2, C: 1, D: 1 });
    expect(dist.counts.A + dist.counts.B + dist.counts.C + dist.counts.D).toBe(dist.total);
    expect(dist.strongestAxis?.id).toBe("supply-chain");
    expect(dist.weakestAxis?.id).toBe("evidence-audit");

    // Also verify plain C grade normalizes into the C bucket
    const plainCRow: FactorAngleRow = {
      ...rows[4]!,
      grade: "C",
      score: 52,
    };
    const withPlainC = computeFactorGradeDistribution([plainCRow]);
    expect(withPlainC.counts).toEqual({ A: 0, B: 0, C: 1, D: 0 });
  });

  it("picks strongestAxis (max score) and weakestAxis (min score) using deterministic first tie-break", () => {
    const tiedRows: FactorAngleRow[] = [
      {
        id: "supply-chain",
        label: "Supply Chain & Moat",
        grade: "A",
        score: 90,
        read: "First max tie",
        targetIds: [],
        cardId: 1,
      },
      {
        id: "technical-momentum",
        label: "Technical Momentum",
        grade: "A",
        score: 90,
        read: "Second max tie",
        targetIds: [],
        cardId: 2,
      },
      {
        id: "valuation-margin",
        label: "Valuation Margin",
        grade: "C",
        score: 50,
        read: "First min tie",
        targetIds: [],
        cardId: 3,
      },
      {
        id: "risk-invalidation",
        label: "Risk & Invalidation",
        grade: "C",
        score: 50,
        read: "Second min tie",
        targetIds: [],
        cardId: 4,
      },
    ];

    const dist = computeFactorGradeDistribution(tiedRows);

    expect(dist.strongestAxis?.id).toBe("supply-chain");
    expect(dist.weakestAxis?.id).toBe("valuation-margin");
    expect(dist.counts).toEqual({ A: 2, B: 0, C: 2, D: 0 });
  });

  it("handles a singleton row by assigning it as both strongestAxis and weakestAxis", () => {
    const singleRow = makeDistributionSampleRows()[2]!;
    const dist = computeFactorGradeDistribution([singleRow]);

    expect(dist.total).toBe(1);
    expect(dist.counts).toEqual({ A: 0, B: 1, C: 0, D: 0 });
    expect(dist.strongestAxis).toBe(singleRow);
    expect(dist.weakestAxis).toBe(singleRow);
  });

  it("never mutates deeply frozen input arrays or row objects", () => {
    const frozenRows = Object.freeze(
      makeDistributionSampleRows().map((row) =>
        Object.freeze({
          ...row,
          targetIds: Object.freeze([...row.targetIds]) as unknown as string[],
        }),
      ),
    );
    const snapshot = frozenRows.map((row) => `${row.id}:${row.grade}:${row.score}`);

    const dist = computeFactorGradeDistribution(frozenRows);

    expect(frozenRows.map((row) => `${row.id}:${row.grade}:${row.score}`)).toEqual(snapshot);
    expect(dist.total).toBe(6);
    expect(dist.strongestAxis?.id).toBe("supply-chain");
    expect(dist.weakestAxis?.id).toBe("evidence-audit");
  });

  it("matches live computeFactorAngleMatrix outputs for both US (NVDA) and HKEX (0700.HK) fixtures", () => {
    const nvdaMatrix = computeFactorAngleMatrix(buildMatrixProps())!;
    const nvdaDist = computeFactorGradeDistribution(nvdaMatrix.rows);

    expect(nvdaDist.total).toBe(6);
    expect(
      nvdaDist.counts.A + nvdaDist.counts.B + nvdaDist.counts.C + nvdaDist.counts.D,
    ).toBe(6);
    expect(nvdaDist.strongestAxis?.score).toBe(
      Math.max(...nvdaMatrix.rows.map((r) => r.score)),
    );
    expect(nvdaDist.weakestAxis?.score).toBe(
      Math.min(...nvdaMatrix.rows.map((r) => r.score)),
    );

    const hkMatrix = computeFactorAngleMatrix(
      buildMatrixProps({
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        cards: makeSampleCards({
          ticker: "0700.HK",
          currency: "HKD",
          peRatio: 17.6,
          riskSignal: "BULLISH",
          riskConviction: 4,
          valueSignal: "BULLISH",
          valueConviction: 4,
        }),
        priceRow: { ticker: "0700.HK", price: 388.4, pe_ratio: 17.6, currency: "HKD" },
      }),
    )!;
    const hkDist = computeFactorGradeDistribution(hkMatrix.rows);

    expect(hkDist.total).toBe(6);
    expect(hkDist.counts.C).toBe(0);
    expect(hkDist.counts.D).toBe(0);
    expect(hkDist.counts.A + hkDist.counts.B).toBe(6);
  });
});

// ── Pure Helper Tests: buildFactorWatchRisksPrompt (5 tests) ─────────────────

describe("buildFactorWatchRisksPrompt (pure helper)", () => {
  it("returns an empty string when watchRows is empty or contains no axes scoring below 65", () => {
    expect(buildFactorWatchRisksPrompt("NVDA", [])).toBe("");

    const strongRows = makeDistributionSampleRows().filter((row) => row.score >= 65);
    expect(strongRows.length).toBeGreaterThan(0);
    expect(buildFactorWatchRisksPrompt("NVDA", strongRows)).toBe("");
  });

  it("builds a crisp single-line prompt for 1 watch-risk axis naming normalized ticker, label, grade, score/100, and read", () => {
    const watchRow: FactorAngleRow = {
      id: "valuation-margin",
      label: "Valuation Margin",
      grade: "C+",
      score: 63,
      read: "NEUTRAL 3/5 · 31.4x trailing P/E (3.2% E/P yield)",
      targetIds: ["research-dossier-panel"],
      cardId: 303,
      signal: "NEUTRAL",
    };

    const prompt = buildFactorWatchRisksPrompt("  nvda ", [watchRow]);

    expect(prompt).not.toBe("");
    expect(prompt).not.toMatch(/[\r\n]/);
    expect(prompt).toContain("NVDA");
    expect(prompt).toContain("1 watch-risk factor axis (<65)");
    expect(prompt).toContain("Valuation Margin (C+, 63/100 — NEUTRAL 3/5 · 31.4x trailing P/E (3.2% E/P yield))");
    expect(prompt).toMatch(/verified evidence or catalyst resolves this drag factor before sizing\?/i);
  });

  it("names every watch-risk axis (< 65) in multi-risk prompts and excludes axes scoring >= 65", () => {
    const allRows = makeDistributionSampleRows();
    const prompt = buildFactorWatchRisksPrompt("0700.hk", allRows);

    expect(prompt).toContain("0700.HK");
    expect(prompt).toContain("2 watch-risk factor axes (<65)");
    expect(prompt).toContain("Filing & Citation Depth (C+, 60/100 — 2 verified sources · 0 SEC filings attached)");
    expect(prompt).toContain("Evidence & Audit Rigor (D, 41/100 — 48% avg evidence · 1/4 desks passed)");
    expect(prompt).toMatch(/verified evidence or catalyst resolves these drag factors before sizing\?/i);

    // Non-watch axes (>= 65) must NOT leak into the watch-risk prompt
    expect(prompt).not.toContain("Supply Chain & Moat");
    expect(prompt).not.toContain("Technical Momentum");
    expect(prompt).not.toContain("Valuation Margin");
    expect(prompt).not.toContain("Risk & Invalidation");
  });

  it("strips accidental newlines, tabs, and excess whitespace cleanly across all fields", () => {
    const messyRow: FactorAngleRow = {
      id: "risk-invalidation",
      label: "Risk &\n  Invalidation\t",
      grade: "D",
      score: 42,
      read: "BEARISH   5/5\r\n·  Stop -14.2%\t($168.50)",
      targetIds: [],
      cardId: 304,
      signal: "BEARISH",
    };

    const prompt = buildFactorWatchRisksPrompt("\n  nvda \t ", [messyRow]);

    expect(prompt).not.toMatch(/[\r\n\t]/);
    expect(prompt).not.toMatch(/\s{2,}/);
    expect(prompt).toContain("NVDA");
    expect(prompt).toContain("Risk & Invalidation (D, 42/100 — BEARISH 5/5 · Stop -14.2% ($168.50))");
  });

  it("falls back cleanly to 'this ticker' on blank ticker, stays privacy-safe, and never mutates frozen inputs", () => {
    const frozenWatchRows = Object.freeze([
      Object.freeze({
        id: "evidence-audit" as const,
        label: "Evidence & Audit Rigor",
        grade: "C" as const,
        score: 54,
        read: "58% avg evidence · 2/4 desks passed",
        targetIds: Object.freeze(["trust-checklist"]) as unknown as string[],
        cardId: 301,
        signal: null,
      }),
    ]);

    const prompt = buildFactorWatchRisksPrompt("   ", frozenWatchRows);

    expect(prompt).toContain("on this ticker:");
    expect(prompt).toContain("Evidence & Audit Rigor (C, 54/100 — 58% avg evidence · 2/4 desks passed)");
    expect(prompt).not.toMatch(/[A-Za-z]:\\/);
    expect(prompt).not.toContain("@");
    expect(frozenWatchRows).toHaveLength(1);
    expect(frozenWatchRows[0]?.score).toBe(54);
  });
});

// ── Component Tests: Grade Distribution Mini-Strip & Ask Watch Risks (9 tests)

describe("FactorAngleMatrix Grade Distribution Spectrum & Ask Watch Risks (N)", () => {
  it("renders factor-grade-spectrum between tension strip and filter toolbar with solid opaque surface and 4 bucket pills", () => {
    const { props } = renderMatrix();
    const expectedMatrix = computeFactorAngleMatrix(props)!;
    const expectedDist = computeFactorGradeDistribution(expectedMatrix.rows);

    const spectrum = screen.getByTestId("factor-grade-spectrum");
    const tensionStrip = screen.getByTestId("factor-matrix-tension-strip");
    const filterGroup = screen.getByTestId("factor-matrix-filter-group");

    expect(spectrum).toBeInTheDocument();
    expect(spectrum.className).toContain("rounded-xl");
    expect(spectrum.className).toContain("border-[var(--al-outline)]");
    expect(spectrum.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(spectrum.className).toContain("px-3");
    expect(spectrum.className).toContain("py-2");

    // Verify exact DOM order: tension strip -> grade spectrum -> filter group
    expect(
      tensionStrip.compareDocumentPosition(spectrum) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      spectrum.compareDocumentPosition(filterGroup) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    const buckets: FactorGradeBucket[] = ["A", "B", "C", "D"];
    for (const bucket of buckets) {
      const pill = screen.getByTestId(`factor-spectrum-bucket-${bucket}`);
      const count = expectedDist.counts[bucket];
      expect(pill).toHaveAttribute("data-count", String(count));
      expect(pill).toHaveTextContent(`${count}${bucket}`);
      expect(pill.className).toContain("tabular-nums");
    }
  });

  it("renders proportional 4-bucket spectrum bar segments (emerald/gold/amber/rose) without adding extra progressbar roles", () => {
    // Fixture producing A, B, C, and D buckets simultaneously:
    // Supply Chain (A), Momentum (A), Risk (B), Valuation (C), Filings (D - 0 sources), Audit (A)
    const fourBucketCards = makeSampleCards({
      peRatio: 52.0,
      valueSignal: "NEUTRAL",
      valueConviction: 2,
      riskSignal: "BEARISH",
      riskConviction: 3,
      includeSources: false,
      confidence: 0.92,
    });
    const { props } = renderMatrix({
      cards: fourBucketCards,
      priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 52.0, currency: "USD" },
    });
    const expectedDist = computeFactorGradeDistribution(
      computeFactorAngleMatrix(props)!.rows,
    );

    expect(expectedDist.counts.A).toBeGreaterThan(0);
    expect(expectedDist.counts.B).toBeGreaterThan(0);
    expect(expectedDist.counts.C).toBeGreaterThan(0);
    expect(expectedDist.counts.D).toBeGreaterThan(0);

    const bar = screen.getByTestId("factor-grade-spectrum-bar");
    expect(bar).toHaveAttribute("aria-hidden", "true");

    const segA = screen.getByTestId("factor-spectrum-segment-A");
    const segB = screen.getByTestId("factor-spectrum-segment-B");
    const segC = screen.getByTestId("factor-spectrum-segment-C");
    const segD = screen.getByTestId("factor-spectrum-segment-D");

    expect(segA.className).toContain("bg-emerald-600");
    expect(segB.className).toContain("bg-[var(--al-gold)]");
    expect(segC.className).toContain("bg-amber-500");
    expect(segD.className).toContain("bg-rose-600");

    let widthSum = 0;
    for (const [bucket, seg] of [
      ["A", segA],
      ["B", segB],
      ["C", segC],
      ["D", segD],
    ] as const) {
      const expectedPct = (expectedDist.counts[bucket] / expectedDist.total) * 100;
      const actualPct = Number.parseFloat(seg.style.width);
      expect(actualPct).toBeCloseTo(expectedPct, 4);
      widthSum += actualPct;
    }
    expect(widthSum).toBeCloseTo(100, 4);

    // Crucial compatibility check: only the 6 factor rows carry role="progressbar"
    const section = screen.getByTestId("factor-angle-matrix");
    expect(within(section).getAllByRole("progressbar")).toHaveLength(6);
  });

  it("displays accurate Lead and Watch summaries in factor-grade-spectrum and keeps them stable across filtering and sorting", () => {
    const { props } = renderMatrix();
    const expectedDist = computeFactorGradeDistribution(
      computeFactorAngleMatrix(props)!.rows,
    );
    const expectedLead = `Lead: ${expectedDist.strongestAxis!.label} (${expectedDist.strongestAxis!.score})`;
    const expectedWatch = `Watch: ${expectedDist.weakestAxis!.label} (${expectedDist.weakestAxis!.score})`;

    expect(screen.getByTestId("factor-spectrum-lead")).toHaveTextContent(expectedLead);
    expect(screen.getByTestId("factor-spectrum-watch")).toHaveTextContent(expectedWatch);

    // Filter to Strengths and sort Weakest -> spectrum still reflects full 6-axis distribution
    fireEvent.click(screen.getByTestId("factor-filter-strengths"));
    fireEvent.click(screen.getByTestId("factor-sort-weakest"));

    expect(screen.getByTestId("factor-spectrum-lead")).toHaveTextContent(expectedLead);
    expect(screen.getByTestId("factor-spectrum-watch")).toHaveTextContent(expectedWatch);
    expect(screen.getByTestId("factor-spectrum-bucket-A")).toHaveAttribute(
      "data-count",
      String(expectedDist.counts.A),
    );
    expect(screen.getByTestId("factor-spectrum-bucket-C")).toHaveAttribute(
      "data-count",
      String(expectedDist.counts.C),
    );
  });

  it("renders factor-ask-watch-btn in the header utility group with brushed-gold styling when watch risks (< 65) exist", () => {
    renderMatrix();

    const askWatchBtn = screen.getByTestId("factor-ask-watch-btn");
    const copyBtn = screen.getByTestId("factor-matrix-copy-btn");
    const saveBtn = screen.getByTestId("factor-matrix-save-note-btn");

    expect(askWatchBtn).toBeInTheDocument();
    expect(askWatchBtn).toHaveTextContent("Ask Watch Risks (1)");
    expect(askWatchBtn).toHaveAttribute("data-watch-count", "1");
    expect(askWatchBtn.querySelector("svg")).not.toBeNull();

    // Mounted beside Copy Scorecard & Save to Note in the header utility group
    expect(askWatchBtn.parentElement).toBe(copyBtn.parentElement);
    expect(saveBtn.parentElement).toBe(copyBtn.parentElement);

    // High-contrast solid brushed-gold pill styling
    expect(askWatchBtn.className).toContain("border-[var(--al-gold)]");
    expect(askWatchBtn.className).toContain("bg-[#fef9eb]");
    expect(askWatchBtn.className).toContain("text-[#7c5a00]");
    expect(askWatchBtn.className).toContain("dark:bg-[#241d0c]");
    expect(askWatchBtn.className).toContain("dark:text-[#f5d57a]");
  });

  it("omits factor-ask-watch-btn completely when zero axes score below 65", () => {
    const allStrongCards = makeSampleCards({
      peRatio: 16.5,
      supplySignal: "BULLISH",
      supplyConviction: 5,
      momentumSignal: "BULLISH",
      momentumConviction: 5,
      valueSignal: "BULLISH",
      valueConviction: 5,
      riskSignal: "BULLISH",
      riskConviction: 5,
    });

    renderMatrix({
      cards: allStrongCards,
      priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 16.5, currency: "USD" },
    });

    expect(screen.getByTestId("factor-filter-watch")).toHaveTextContent("Watchlist Risks (0)");
    expect(screen.queryByTestId("factor-ask-watch-btn")).not.toBeInTheDocument();
    expect(screen.getByTestId("factor-matrix-copy-btn")).toBeInTheDocument();
    expect(screen.getByTestId("factor-matrix-save-note-btn")).toBeInTheDocument();
  });

  it("dispatches openEvidenceChat with buildFactorWatchRisksPrompt and fires playDeskSound('tick') on click (single and multi-risk)", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const dispatched: Array<OpenEvidenceChatDetail & { prompt?: string }> = [];
    const listener = (evt: Event) => {
      dispatched.push(
        (evt as CustomEvent<OpenEvidenceChatDetail & { prompt?: string }>).detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      // Multi-risk setup (Valuation + Risk + Filings all < 65)
      const multiWatchCards = makeSampleCards({
        peRatio: 52.0,
        valueSignal: "NEUTRAL",
        valueConviction: 2,
        riskSignal: "BEARISH",
        riskConviction: 5,
        includeSources: false,
      });
      const { props } = renderMatrix({
        cards: multiWatchCards,
        priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 52.0, currency: "USD" },
      });

      const computed = computeFactorAngleMatrix(props)!;
      const expectedWatchRows = filterFactorAngleRows(computed.rows, "watch");
      expect(expectedWatchRows.length).toBeGreaterThanOrEqual(2);

      const askWatchBtn = screen.getByTestId("factor-ask-watch-btn");
      expect(askWatchBtn).toHaveTextContent(`Ask Watch Risks (${expectedWatchRows.length})`);

      fireEvent.click(askWatchBtn);

      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("NVDA");
      expect(dispatched[0]?.prompt).toBe(
        buildFactorWatchRisksPrompt("NVDA", expectedWatchRows),
      );
      for (const watchRow of expectedWatchRows) {
        expect(dispatched[0]?.prompt).toContain(watchRow.label);
        expect(dispatched[0]?.prompt).toContain(`${watchRow.score}/100`);
      }
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("updates spectrum buckets, Lead/Watch labels, and Ask Watch Risks visibility cleanly across NVDA -> 0700.HK ticker switch with zero React warnings", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const { rerender } = renderMatrix();
    expect(screen.getByTestId("factor-ask-watch-btn")).toHaveTextContent("Ask Watch Risks (1)");
    expect(screen.getByTestId("factor-grade-spectrum")).toHaveAttribute(
      "aria-label",
      expect.stringContaining("NVDA axis grade distribution"),
    );

    // Switch to all-strong 0700.HK -> 0 watch risks, Ask Watch Risks hides, spectrum updates cleanly
    const strongHkCards = makeSampleCards({
      ticker: "0700.HK",
      currency: "HKD",
      peRatio: 16.4,
      valueSignal: "BULLISH",
      valueConviction: 4,
      riskSignal: "BULLISH",
      riskConviction: 4,
    });
    const hkProps: FactorAngleMatrixProps = {
      ticker: "0700.HK",
      cards: strongHkCards,
      agents: SAMPLE_AGENTS,
      currencyPrefix: "HK$",
      priceRow: { ticker: "0700.HK", price: 388.4, pe_ratio: 16.4, currency: "HKD" },
    };
    const hkDist = computeFactorGradeDistribution(
      computeFactorAngleMatrix(hkProps)!.rows,
    );

    rerender(<FactorAngleMatrix {...hkProps} />);

    expect(screen.queryByTestId("factor-ask-watch-btn")).not.toBeInTheDocument();
    expect(screen.getByTestId("factor-grade-spectrum")).toHaveAttribute(
      "aria-label",
      expect.stringContaining("0700.HK axis grade distribution"),
    );
    expect(screen.getByTestId("factor-spectrum-bucket-C")).toHaveAttribute("data-count", "0");
    expect(screen.getByTestId("factor-spectrum-bucket-D")).toHaveAttribute("data-count", "0");
    expect(screen.getByTestId("factor-spectrum-lead")).toHaveTextContent(
      `Lead: ${hkDist.strongestAxis!.label} (${hkDist.strongestAxis!.score})`,
    );
    expect(screen.getByTestId("factor-spectrum-watch")).toHaveTextContent(
      `Watch: ${hkDist.weakestAxis!.label} (${hkDist.weakestAxis!.score})`,
    );
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("keeps every row Ask -> button and factor-matrix-ask-debate-btn dispatch behavior 100% untouched alongside Ask Watch Risks", () => {
    const dispatched: Array<OpenEvidenceChatDetail & { prompt?: string }> = [];
    const listener = (evt: Event) => {
      dispatched.push(
        (evt as CustomEvent<OpenEvidenceChatDetail & { prompt?: string }>).detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      renderMatrix();

      // 1. Existing tension debate trigger
      fireEvent.click(screen.getByTestId("factor-matrix-ask-debate-btn"));
      // 2. Existing row Ask -> trigger
      fireEvent.click(
        screen.getByRole("button", {
          name: "Ask Evidence Chat about Supply Chain & Moat for NVDA",
        }),
      );
      // 3. New conditional Ask Watch Risks trigger
      fireEvent.click(screen.getByTestId("factor-ask-watch-btn"));

      expect(dispatched).toHaveLength(3);
      expect(dispatched[0]?.ticker).toBe("NVDA");
      expect(dispatched[0]?.prompt).toMatch(/tension on NVDA/i);
      expect(dispatched[1]).toEqual({ ticker: "NVDA", cardId: 301 });
      expect(dispatched[2]?.ticker).toBe("NVDA");
      expect(dispatched[2]?.prompt).toMatch(/watch-risk factor axis/i);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("enforces print hiding (al-print-hide print:hidden), mobile-safe wrapping, and zero glass/blur classes", () => {
    const forbiddenGlassToken = ["al", "glass"].join("-");
    const forbiddenBlurToken = ["backdrop", "blur"].join("-");

    renderMatrix();

    const section = screen.getByTestId("factor-angle-matrix");
    const spectrum = screen.getByTestId("factor-grade-spectrum");
    const askWatchBtn = screen.getByTestId("factor-ask-watch-btn");

    // Print hiding on Ask Watch Risks button
    expect(askWatchBtn.className).toContain("al-print-hide");
    expect(askWatchBtn.className).toContain("print:hidden");
    expect(askWatchBtn.className).toContain("max-w-full");
    expect(askWatchBtn.className).toContain("shrink-0");

    // Mobile-safe zero-overflow layout on spectrum strip
    expect(spectrum.className).toContain("min-w-0");
    expect(spectrum.className).toContain("max-w-full");
    expect(spectrum.className).not.toContain("print:hidden");

    // Zero forbidden translucent glass/blur classes anywhere inside FactorAngleMatrix
    expect(section.className).not.toContain(forbiddenGlassToken);
    expect(section.className).not.toContain(forbiddenBlurToken);
    expect(section.innerHTML).not.toContain(forbiddenGlassToken);
    expect(section.innerHTML).not.toContain(forbiddenBlurToken);
  });
});
