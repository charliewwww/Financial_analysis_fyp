/**
 * Unit tests for Track 16A:
 * 6-Angle Institutional Factor Matrix (`FactorAngleMatrix`)
 *
 * Covers:
 * - Rendering all 6 institutional angles with grades, numeric scores, progress bars,
 *   and 1-line quantitative reads
 * - Header eyebrow + composite grade pill
 * - `Ask →` Evidence Chat dispatch (`openEvidenceChat`) per angle row
 * - Clicking an angle row scrolls smoothly to the relevant section anchor (or falls back to chat)
 * - HKEX (.HK) formatting (HK$ stop price & HKEX filing label)
 * - Clean null return when `cards` is empty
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
  scoreToGrade,
  summarizeFactorTension,
  type FactorAngleMatrixProps,
  type FactorAngleRow,
} from "@/components/FactorAngleMatrix";
import { DeskQuickJumpBar } from "@/components/TickerBoard";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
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

function makeSampleCards(): SignalCard[] {
  const sharedSources = [
    {
      id: "src-1",
      url: "https://www.sec.gov/edgar/browse/?ticker=NVDA",
      title: "NVDA Form 10-Q (SEC EDGAR)",
      domain: "sec.gov",
      source_type: "sec_filing",
      section_path: "Part I > Item 2 — MD&A",
      page_number: 14,
      retrieval_method: "page_index",
      verified: true,
    },
    {
      id: "src-2",
      url: "https://finance.yahoo.com/quote/NVDA",
      title: "NVDA Market Flow Update",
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
  ];
  const priceSnapshot = [
    {
      ticker: "NVDA",
      price: 196.4,
      pe_ratio: 31.4,
      market_cap: 4.82e12,
      currency: "USD",
    },
  ];
  const techSnapshot = [
    {
      ticker: "NVDA",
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
      id: 101,
      ticker: "NVDA",
      run_id: "r1",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      one_line: "TSMC CoWoS-L allocation checks confirm durable GPU demand.",
      key_catalyst: "Hyperscaler capex revisions up 14% YoY.",
      key_risk: "Break below 50-day SMA ($192.10).",
      confidence: 0.93,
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
      id: 102,
      ticker: "NVDA",
      run_id: "r2",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 4,
      one_line: "Constructive breakout above 20d/50d moving averages.",
      key_catalyst: "Institutional accumulation on pullbacks.",
      key_risk: "Close below $190.00 invalidates breakout.",
      confidence: 0.91,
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
      id: 103,
      ticker: "NVDA",
      run_id: "r3",
      agent_id: 3,
      signal: "NEUTRAL",
      conviction: 3,
      one_line: "31.4x trailing P/E prices in robust delivery.",
      key_catalyst: "Gross margins above 70%.",
      key_risk: "Gross margin compression below 68%.",
      confidence: 0.92,
      signal_type: "VALUATION",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: sharedSources,
      numerical_claims: [
        { claim: "Trailing P/E 31.4x", verified: true, source: "SEC 10-Q" },
      ],
      sector_context: null,
      price_snapshot: priceSnapshot,
      technical_snapshot: techSnapshot,
      created_at: "2026-06-15T10:00:00Z",
      status: "active",
    },
    {
      id: 104,
      ticker: "NVDA",
      run_id: "r4",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 3,
      one_line: "Export controls and top-4 cloud concentration cap asymmetry.",
      key_catalyst: "Elevated 10Y yields pressure multiples.",
      key_risk: "Clarity on next-gen export licensing rules removes overhang.",
      confidence: 0.9,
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

function renderMatrix(overrides: Partial<FactorAngleMatrixProps> = {}) {
  const props: FactorAngleMatrixProps = {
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
  return render(<FactorAngleMatrix {...props} />);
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

describe("FactorAngleMatrix", () => {
  it("returns null cleanly when there are no live cards", () => {
    const { container } = renderMatrix({ cards: [] });
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId("factor-angle-matrix")).not.toBeInTheDocument();
  });

  it("renders all 6 institutional angles with grades, scores, progress bars, quantitative reads, and composite grade", () => {
    renderMatrix();

    const section = screen.getByTestId("factor-angle-matrix");
    expect(section).toBeInTheDocument();
    expect(
      screen.getByText(/MULTI-ANGLE SCORECARD · 6-Axis Institutional Check/i),
    ).toBeInTheDocument();

    // Composite grade pill displays valid letter grade + /100 score
    const composite = screen.getByTestId("factor-composite-grade");
    expect(composite.textContent).toMatch(/Composite (A-|A|B\+|B|C\+|C|D) · \d+\/100/);

    // Verify all 6 rows exist with grades, numeric scores, progress bars, and quantitative reads
    const expectedIds = [
      "supply-chain",
      "technical-momentum",
      "valuation-margin",
      "risk-invalidation",
      "filing-citations",
      "evidence-audit",
    ] as const;

    const progressBars = within(section).getAllByRole("progressbar");
    expect(progressBars).toHaveLength(6);

    for (const id of expectedIds) {
      const row = screen.getByTestId(`factor-row-${id}`);
      expect(row).toBeInTheDocument();
      const score = Number(row.getAttribute("data-score"));
      expect(score).toBeGreaterThanOrEqual(15);
      expect(score).toBeLessThanOrEqual(98);
      expect(row.getAttribute("data-grade")).toBe(scoreToGrade(score));
    }

    // Specific quantitative reads grounded in our fixtures
    expect(screen.getByTestId("factor-row-supply-chain")).toHaveTextContent(
      /BULLISH 5\/5 · 2 ripples \(▲ TSM, ▲ AVGO\)/,
    );
    expect(screen.getByTestId("factor-row-technical-momentum")).toHaveTextContent(
      /BULLISH 4\/5 · \+0\.8% vs 20d · \+2\.2% vs 50d SMA · RSI 54\.2 \(Calm\)/,
    );
    expect(screen.getByTestId("factor-row-valuation-margin")).toHaveTextContent(
      /NEUTRAL 3\/5 · 31\.4x trailing P\/E \(3\.2% E\/P yield\)/,
    );
    expect(screen.getByTestId("factor-row-risk-invalidation")).toHaveTextContent(
      /BEARISH 3\/5 · Stop -5\.1% \(\$186\.34\) · 1\.1:1 R:R/,
    );
    expect(screen.getByTestId("factor-row-filing-citations")).toHaveTextContent(
      /4 verified sources \(4 domains\) · 1 SEC PageIndex citation/,
    );
    expect(screen.getByTestId("factor-row-evidence-audit")).toHaveTextContent(
      /92% avg evidence · 4\/4 desks passed · 4\/4 claims audited/,
    );
    const mapLink = within(screen.getByTestId("factor-row-supply-chain")).getByRole("link", {
      name: /Map →/i,
    });
    expect(mapLink).toHaveAttribute("href", "/supply-chain");
    expect(mapLink.className).toContain("print:hidden");
  });

  it("dispatches openEvidenceChat when clicking Ask -> on any angle row", () => {
    renderMatrix();

    const dispatched: OpenEvidenceChatDetail[] = [];
    const listener = (evt: Event) => {
      dispatched.push((evt as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    const supplyAskBtn = screen.getByRole("button", {
      name: /Ask Evidence Chat about Supply Chain & Moat for NVDA/i,
    });
    const riskAskBtn = screen.getByRole("button", {
      name: /Ask Evidence Chat about Risk & Invalidation for NVDA/i,
    });

    fireEvent.click(supplyAskBtn);
    fireEvent.click(riskAskBtn);

    window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    expect(dispatched).toEqual([
      { ticker: "NVDA", cardId: 101 },
      { ticker: "NVDA", cardId: 104 },
    ]);
  });

  it("scrolls smoothly to matching section anchor when clicking an angle row label", () => {
    const scrollSpy = vi.fn();
    const targetEl = document.createElement("div");
    targetEl.id = "trade-discipline-planner";
    targetEl.scrollIntoView = scrollSpy;
    document.body.appendChild(targetEl);

    try {
      renderMatrix();
      const riskRow = screen.getByTestId("factor-row-risk-invalidation");
      fireEvent.click(within(riskRow).getByRole("button", { name: "Risk & Invalidation" }));
      expect(scrollSpy).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    } finally {
      document.body.removeChild(targetEl);
    }
  });

  it("formats HKEX (.HK) stop levels in HK$ and labels HKEX PageIndex citations", () => {
    const hkCards = makeSampleCards().map((c) => ({
      ...c,
      ticker: "0700.HK",
      sources: [
        {
          id: "src-hk",
          url: "https://www1.hkexnews.hk/search/titlesearch.xhtml?stock=0700",
          title: "0700.HK Interim Results Filing (HKEX)",
          domain: "hkexnews.hk",
          source_type: "sec_filing",
          section_path: "MD&A",
          page_number: 8,
          retrieval_method: "page_index",
          verified: true,
        },
      ],
      price_snapshot: [{ ticker: "0700.HK", price: 388.4, pe_ratio: 17.6, currency: "HKD" }],
      technical_snapshot: [
        {
          ticker: "0700.HK",
          current_price: 388.4,
          sma_20: 385.29,
          sma_50: 374.2,
          support_level: 362.97,
          resistance_level: 409.76,
          rsi_14: 56.8,
        },
      ],
    }));

    renderMatrix({
      ticker: "0700.HK",
      cards: hkCards,
      currencyPrefix: "HK$",
      priceLevels: {
        currency: "HKD",
        spotPrice: 388.4,
        sma20: 385.29,
        sma50: 374.2,
        supportPrice: 362.97,
        resistancePrice: 409.76,
        invalidationPrice: 372.0,
        week52Low: null,
        week52High: null,
      },
      priceRow: { ticker: "0700.HK", price: 388.4, pe_ratio: 17.6, currency: "HKD" },
      technicalRow: {
        ticker: "0700.HK",
        current_price: 388.4,
        sma_20: 385.29,
        sma_50: 374.2,
        support_level: 362.97,
        resistance_level: 409.76,
        rsi_14: 56.8,
      },
    });

    expect(screen.getByTestId("factor-row-risk-invalidation")).toHaveTextContent(
      /HK\$362\.97/,
    );
    expect(screen.getByTestId("factor-row-filing-citations")).toHaveTextContent(
      /1 HKEX PageIndex citation/,
    );
  });

  it("displays curated ecosystem peers and /supply-chain Map link for NVDA and 0700.HK even when supply_chain_impact is empty", () => {
    const emptyRippleCards = makeSampleCards().map((c) => ({
      ...c,
      supply_chain_impact: [],
    }));

    renderMatrix({ ticker: "NVDA", cards: emptyRippleCards });

    const supplyRow = screen.getByTestId("factor-row-supply-chain");
    expect(supplyRow).toHaveTextContent(
      /BULLISH 5\/5 · 4 ecosystem peers \(TSM, AVGO, MSFT, AMZN\)/,
    );
    expect(supplyRow).not.toHaveTextContent(/No direct ripple nodes/i);

    const mapLink = within(supplyRow).getByRole("link", { name: /Map →/i });
    expect(mapLink).toHaveAttribute("href", "/supply-chain");

    cleanup();

    const emptyHkCards = makeSampleCards().map((c) => ({
      ...c,
      ticker: "0700.HK",
      supply_chain_impact: [],
    }));
    renderMatrix({ ticker: "0700.HK", cards: emptyHkCards, currencyPrefix: "HK$" });

    const hkSupplyRow = screen.getByTestId("factor-row-supply-chain");
    expect(hkSupplyRow).toHaveTextContent(
      /3 ecosystem peers \(9988\.HK, 3690\.HK, 9618\.HK\)/,
    );
    expect(within(hkSupplyRow).getByRole("link", { name: /Map →/i })).toHaveAttribute(
      "href",
      "/supply-chain",
    );
  });

  it("merges explicit supply_chain_impact tickers with ecosystemPeers prop (deduplicated, excluding self)", () => {
    renderMatrix({
      ticker: "NVDA",
      ecosystemPeers: ["nvda", "TSM", "MSFT", "amzn", "MSFT"],
    });

    const supplyRow = screen.getByTestId("factor-row-supply-chain");
    expect(supplyRow).toHaveTextContent(
      /BULLISH 5\/5 · 4 ecosystem peers \(TSM, AVGO, MSFT, AMZN\)/,
    );
  });

  it("deduplicates numerical_claims across cards case-insensitively and reports claims audited consistently", () => {
    const duplicatedClaimCards = makeSampleCards().map((card, idx) => ({
      ...card,
      numerical_claims: [
        {
          claim: idx % 2 === 0 ? "Spot $196.40 vs 50d SMA $192.10" : "  spot   $196.40 vs 50d sma $192.10 ",
          verified: true,
          source: "Yahoo Finance",
        },
        {
          claim: idx === 0 ? "RSI(14) at 54.2" : "rsi(14) at 54.2",
          verified: true,
          source: "Technical Snapshot",
        },
        {
          claim: "Trailing P/E 31.4x",
          verified: idx === 2, // verified on one desk, false on others -> audited as verified
          source: "SEC 10-Q",
        },
        {
          claim: "Unverified consensus rumor",
          verified: false,
          source: "News",
        },
      ],
    }));

    renderMatrix({ cards: duplicatedClaimCards });

    const auditRow = screen.getByTestId("factor-row-evidence-audit");
    expect(auditRow).toHaveTextContent(/3\/4 claims audited/);
    expect(auditRow).not.toHaveTextContent(/16/);
  });

  it("renders split-debate tension spotlight with real factor names (never literal A vs B) and dispatches marketpulse-open-chat with tailored debate prompt", () => {
    renderMatrix();

    const strip = screen.getByTestId("factor-matrix-tension-strip");
    expect(strip).toBeInTheDocument();
    expect(strip).toHaveAttribute("data-tension-mode", "split");
    expect(strip).toHaveTextContent("Desk Tension");

    const comparison = screen.getByTestId("factor-matrix-tension-comparison");
    expect(comparison).toHaveTextContent("Supply Chain vs Risk");
    expect(strip.textContent).not.toContain("A vs B");
    expect(strip.textContent).not.toMatch(/\b[A-D][+-]?\s+vs\s+[A-D][+-]?\b/);

    expect(strip).toHaveTextContent(
      /Sharpest tension: Bullish Supply Chain & Momentum vs Bearish Risk — verify stop discipline before sizing\./i,
    );

    const askBtn = screen.getByTestId("factor-matrix-ask-debate-btn");
    expect(askBtn).toHaveTextContent(/Ask Co-Pilot About This Tension →/i);
    expect(askBtn.className).toContain("print:hidden");

    const dispatched: Array<OpenEvidenceChatDetail & { prompt?: string }> = [];
    const listener = (evt: Event) => {
      dispatched.push(
        (evt as CustomEvent<OpenEvidenceChatDetail & { prompt?: string }>).detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    try {
      fireEvent.click(askBtn);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }

    expect(dispatched).toHaveLength(1);
    expect(dispatched[0]?.ticker).toBe("NVDA");
    expect(dispatched[0]?.prompt).toMatch(/NVDA/);
    expect(dispatched[0]?.prompt).toMatch(/Supply Chain & Momentum/i);
    expect(dispatched[0]?.prompt).toMatch(/Bearish Risk/i);
  });

  it("renders high-alignment spotlight when 4+ angles are constructive with no bearish desk and tailors the Co-Pilot prompt", () => {
    const alignedCards = makeSampleCards().map((card) => ({
      ...card,
      signal: "BULLISH" as const,
      conviction: 4,
    }));
    renderMatrix({
      cards: alignedCards,
      priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 22.0, currency: "USD" },
    });

    const strip = screen.getByTestId("factor-matrix-tension-strip");
    expect(strip).toBeInTheDocument();
    expect(strip).toHaveAttribute("data-tension-mode", "aligned");
    expect(strip).toHaveTextContent(
      /High-alignment setup: 6\/6 angles constructive with clean technical & evidence backing\./i,
    );

    const dispatched: Array<OpenEvidenceChatDetail & { prompt?: string }> = [];
    const listener = (evt: Event) => {
      dispatched.push(
        (evt as CustomEvent<OpenEvidenceChatDetail & { prompt?: string }>).detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    try {
      fireEvent.click(screen.getByTestId("factor-matrix-ask-debate-btn"));
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }

    expect(dispatched).toHaveLength(1);
    expect(dispatched[0]?.ticker).toBe("NVDA");
    expect(dispatched[0]?.prompt).toMatch(/high-alignment setup on NVDA/i);
    expect(dispatched[0]?.prompt).toMatch(/6\/6 constructive angles/i);
  });

  it("summarizeFactorTension handles empty arrays cleanly and flags bearish-only caution alignment", () => {
    expect(summarizeFactorTension([], "NVDA")).toBeNull();

    const cautionSummary = summarizeFactorTension(
      [
        {
          id: "supply-chain",
          label: "Supply Chain & Moat",
          grade: "D",
          score: 36,
          read: "BEARISH 4/5 · 2 headwinds",
          targetIds: [],
          cardId: 1,
          signal: "BEARISH",
        },
        {
          id: "risk-invalidation",
          label: "Risk & Invalidation",
          grade: "D",
          score: 42,
          read: "BEARISH 4/5 · Stop -8.5% ($180.00)",
          targetIds: [],
          cardId: 2,
          signal: "BEARISH",
        },
      ],
      "NVDA",
    );

    expect(cautionSummary?.mode).toBe("caution");
    expect(cautionSummary?.comparison).toBe("Supply Chain & Risk drag");
    expect(cautionSummary?.headline).toMatch(/Defensive setup: Bearish Supply Chain & Risk/i);
    expect(cautionSummary?.prompt).toMatch(/Audit the bearish setup on NVDA/i);
  });

  it("renders actual factor names (Momentum vs Risk / Supply Chain vs Valuation) in the tension pill and never literal A vs B", () => {
    const momentumLeadsCards = makeSampleCards().map((card) => {
      if (card.agent_id === 1) {
        return { ...card, signal: "NEUTRAL" as const, conviction: 3, supply_chain_impact: [] };
      }
      if (card.agent_id === 2) {
        return { ...card, signal: "BULLISH" as const, conviction: 5 };
      }
      return card;
    });

    renderMatrix({ cards: momentumLeadsCards });

    const strip = screen.getByTestId("factor-matrix-tension-strip");
    expect(strip).toHaveAttribute("data-tension-mode", "split");
    expect(strip).toHaveTextContent("Desk Tension");
    expect(screen.getByTestId("factor-matrix-tension-comparison")).toHaveTextContent(
      "Momentum vs Risk",
    );
    expect(strip.textContent).not.toContain("A vs B");
    expect(strip.textContent).not.toMatch(/\b[A-D][+-]?\s+vs\s+[A-D][+-]?\b/);

    // Direct helper check for constructive-vs-drag Factor Tension (Supply Chain vs Valuation)
    const factorTension = summarizeFactorTension(
      [
        {
          id: "supply-chain",
          label: "Supply Chain & Moat",
          grade: "A",
          score: 92,
          read: "BULLISH 5/5 · 2 ripples",
          targetIds: [],
          cardId: 101,
          signal: "BULLISH",
        },
        {
          id: "valuation-margin",
          label: "Valuation Margin",
          grade: "C",
          score: 50,
          read: "NEUTRAL 2/5 · 58.0x trailing P/E",
          targetIds: [],
          cardId: 103,
          signal: "NEUTRAL",
        },
      ],
      "NVDA",
    );
    expect(factorTension?.mode).toBe("split");
    expect(factorTension?.badge).toBe("Factor Tension");
    expect(factorTension?.comparison).toBe("Supply Chain vs Valuation");
    expect(factorTension?.comparison).not.toBe("A vs C");
  });

  it("normalizes Card #32 legacy dirty supply-chain ripple (SK + Hynix ▼ ... [SOURCE: TIKR]) into '1 ripple (▼ SK Hynix)' with zero '▼ SK)' or '[SOURCE:' leaks", () => {
    const legacyDirtyCards = makeSampleCards().map((card) => {
      if (card.agent_id === 1) {
        return {
          ...card,
          ticker: "0700.HK",
          supply_chain_impact: [
            {
              ticker: "SK",
              direction: "negative" as unknown as "▼",
              reason: "Hynix ▼ order cuts from Tencent/Alibaba [SOURCE: TIKR]",
            },
          ],
        };
      }
      return {
        ...card,
        ticker: "0700.HK",
        supply_chain_impact: [],
      };
    });

    renderMatrix({
      ticker: "0700.HK",
      cards: legacyDirtyCards,
      currencyPrefix: "HK$",
    });

    const supplyRow = screen.getByTestId("factor-row-supply-chain");
    expect(supplyRow).toHaveTextContent(/1 ripple \(▼ SK Hynix\)/);
    expect(supplyRow.textContent).not.toContain("▼ SK)");
    expect(supplyRow.textContent).not.toContain("[SOURCE:");
  });
});

describe("Cycle 110 Track 110B: FactorAngleMatrix Axis Focus Filter, Copy Scorecard & Save to Note", () => {
  it("filterFactorAngleRows accurately partitions rows at >=75 strengths and <65 watch thresholds", () => {
    const sampleRows: FactorAngleRow[] = [
      {
        id: "supply-chain",
        label: "Supply Chain & Moat",
        grade: "A",
        score: 92,
        read: "Strong",
        targetIds: [],
        cardId: 1,
      },
      {
        id: "technical-momentum",
        label: "Technical Momentum",
        grade: "B+",
        score: 75,
        read: "Boundary strength",
        targetIds: [],
        cardId: 2,
      },
      {
        id: "valuation-margin",
        label: "Valuation Margin",
        grade: "B+",
        score: 74,
        read: "Mid-upper band",
        targetIds: [],
        cardId: 3,
      },
      {
        id: "risk-invalidation",
        label: "Risk & Invalidation",
        grade: "B",
        score: 65,
        read: "Boundary neutral",
        targetIds: [],
        cardId: 4,
      },
      {
        id: "filing-citations",
        label: "Filing & Citation Depth",
        grade: "C+",
        score: 64,
        read: "Boundary watch",
        targetIds: [],
        cardId: 5,
      },
      {
        id: "evidence-audit",
        label: "Evidence & Audit Rigor",
        grade: "C",
        score: 51,
        read: "Weak audit",
        targetIds: [],
        cardId: 6,
      },
    ];

    const allRows = filterFactorAngleRows(sampleRows, "all");
    expect(allRows).toHaveLength(6);
    expect(allRows).not.toBe(sampleRows);

    const strengths = filterFactorAngleRows(sampleRows, "strengths");
    expect(strengths.map((r) => r.id)).toEqual(["supply-chain", "technical-momentum"]);

    const watch = filterFactorAngleRows(sampleRows, "watch");
    expect(watch.map((r) => r.id)).toEqual(["filing-citations", "evidence-audit"]);
  });

  it("supports interactive All -> Strengths -> Watchlist Risks filtering with brushed-gold active styling, desk tick audio, and ticker-switch reset", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { rerender } = renderMatrix();

    const filterGroup = screen.getByTestId("factor-matrix-filter-group");
    expect(filterGroup).toHaveAttribute("role", "group");
    expect(filterGroup).toHaveAttribute("aria-label", "Filter factor axes");

    const allBtn = screen.getByTestId("factor-filter-all");
    const strengthsBtn = screen.getByTestId("factor-filter-strengths");
    const watchBtn = screen.getByTestId("factor-filter-watch");

    expect(allBtn).toHaveTextContent("All (6)");
    expect(strengthsBtn).toHaveTextContent("Strengths (4)");
    expect(watchBtn).toHaveTextContent("Watchlist Risks (1)");

    // Active brushed-gold high-contrast classes on default All filter
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn.className).toContain("border-[var(--al-gold)]");
    expect(allBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn.className).toContain("text-[#7c5a00]");
    expect(allBtn.className).toContain("dark:bg-[#241d0c]");
    expect(allBtn.className).toContain("dark:text-[#f5d57a]");
    expect(strengthsBtn.className).toContain("bg-[var(--al-surface-elevated)]");

    // Switch to Strengths (>= 75)
    fireEvent.click(strengthsBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(strengthsBtn).toHaveAttribute("aria-pressed", "true");
    expect(strengthsBtn.className).toContain("border-[var(--al-gold)]");
    expect(strengthsBtn.className).toContain("bg-[#fef9eb]");
    expect(strengthsBtn.className).toContain("text-[#7c5a00]");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");

    const section = screen.getByTestId("factor-angle-matrix");
    expect(within(section).getAllByRole("progressbar")).toHaveLength(4);
    expect(screen.queryByTestId("factor-row-valuation-margin")).not.toBeInTheDocument();
    expect(screen.queryByTestId("factor-row-risk-invalidation")).not.toBeInTheDocument();

    // Switch to Watchlist Risks (< 65)
    soundSpy.mockClear();
    fireEvent.click(watchBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(watchBtn).toHaveAttribute("aria-pressed", "true");
    expect(watchBtn.className).toContain("bg-[#fef9eb]");
    expect(within(section).getAllByRole("progressbar")).toHaveLength(1);
    expect(screen.getByTestId("factor-row-valuation-margin")).toBeInTheDocument();

    // Switching ticker resets axisFilter cleanly to "all" without needing any click
    const hkCards = makeSampleCards().map((c) => ({ ...c, ticker: "0700.HK" }));
    rerender(
      <FactorAngleMatrix
        ticker="0700.HK"
        cards={hkCards}
        agents={SAMPLE_AGENTS}
        currencyPrefix="HK$"
      />,
    );

    expect(screen.getByTestId("factor-filter-all")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("factor-filter-watch")).toHaveAttribute("aria-pressed", "false");
    expect(within(screen.getByTestId("factor-angle-matrix")).getAllByRole("progressbar")).toHaveLength(6);
  });

  it("renders a calm solid empty state when filtered to 0 axes and resets via Show all 6 axes button", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const ultraStrongCards = makeSampleCards().map((card) => ({
      ...card,
      signal: "BULLISH" as const,
      conviction: 5,
    }));

    renderMatrix({
      cards: ultraStrongCards,
      priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 16.5, currency: "USD" },
    });

    const watchBtn = screen.getByTestId("factor-filter-watch");
    expect(watchBtn).toHaveTextContent("Watchlist Risks (0)");

    fireEvent.click(watchBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    const emptyState = screen.getByTestId("factor-filter-empty-state");
    expect(emptyState).toBeInTheDocument();
    expect(emptyState).toHaveTextContent(/No watchlist risk axes scoring below 65 for NVDA/i);
    expect(within(screen.getByTestId("factor-angle-matrix")).queryAllByRole("progressbar")).toHaveLength(0);

    const resetBtn = screen.getByTestId("factor-filter-reset-btn");
    expect(resetBtn).toHaveTextContent("Show all 6 axes");

    soundSpy.mockClear();
    fireEvent.click(resetBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("factor-filter-empty-state")).not.toBeInTheDocument();
    expect(screen.getByTestId("factor-filter-all")).toHaveAttribute("aria-pressed", "true");
    expect(within(screen.getByTestId("factor-angle-matrix")).getAllByRole("progressbar")).toHaveLength(6);
  });

  it("buildFactorMatrixMarkdown and buildFactorMatrixNoteSummary build clean institutional outputs and enforce 200-char ellipsis cap", () => {
    const matrix = computeFactorAngleMatrix({
      ticker: "NVDA",
      cards: makeSampleCards(),
      agents: SAMPLE_AGENTS,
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
    });
    expect(matrix).not.toBeNull();
    const computed = matrix!;
    const tension = summarizeFactorTension(computed.rows, "NVDA");
    expect(tension).not.toBeNull();

    const md = buildFactorMatrixMarkdown("nvda", computed, tension);
    expect(md).toContain(
      `# NVDA — 6-Axis Institutional Factor Matrix (Composite ${computed.compositeGrade} · ${computed.compositeScore}/100)`,
    );
    expect(md).toContain(`${tension!.badge}: ${tension!.headline}`);
    expect(md).toContain("| Angle | Grade | Score | Quantitative Read |");
    for (const row of computed.rows) {
      expect(md).toContain(`| ${row.label} | ${row.grade} | ${row.score}/100 |`);
    }

    const mdWithoutTension = buildFactorMatrixMarkdown("NVDA", computed, null);
    expect(mdWithoutTension).not.toContain(`${tension!.badge}:`);

    const note = buildFactorMatrixNoteSummary("NVDA", computed, tension);
    expect(note).not.toMatch(/[\r\n]/);
    expect(note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(note).toContain(`[6-Axis · ${computed.compositeGrade} ${computed.compositeScore}/100]`);
    expect(note).toContain("Best:");
    expect(note).toContain("Weakest:");

    // Stress-test 200-char cap with long tension headline -> cleanly truncated with "…"
    const longTension = {
      ...tension!,
      headline:
        "Sharpest cross-desk institutional divergence across hyperscaler capex durability, gross margin resilience, sovereign export rules, and trailing multiple expansion requiring strict stop discipline before sizing up exposure.",
    };
    const cappedNote = buildFactorMatrixNoteSummary("NVDA", computed, longTension);
    expect(cappedNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(cappedNote.endsWith("…")).toBe(true);
    expect(cappedNote).not.toMatch(/[\r\n]/);
  });

  it("factor-matrix-copy-btn copies Markdown, flips to Check + Copied (no duplicate ✓), plays tick, resets after 1800ms, and cleans up timer on unmount", async () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
      const copySpy = vi
        .spyOn(tearSheet, "copyTextToClipboard")
        .mockResolvedValue(true);

      const { unmount } = renderMatrix();

      const copyBtn = screen.getByTestId("factor-matrix-copy-btn");
      expect(copyBtn).toHaveTextContent("Copy Scorecard");
      expect(copyBtn).toHaveAttribute("data-copied", "false");

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(copySpy).toHaveBeenCalledTimes(1);
      const copiedText = copySpy.mock.calls[0]?.[0] ?? "";
      expect(copiedText).toContain("# NVDA — 6-Axis Institutional Factor Matrix");
      expect(copiedText).toContain("| Angle | Grade | Score | Quantitative Read |");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Shows <Check /> SVG + "Copied" with ZERO duplicate "✓ " prefix
      expect(copyBtn).toHaveAttribute("data-copied", "true");
      expect(copyBtn).toHaveTextContent("Copied");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();

      // Resets cleanly after 1800ms
      act(() => {
        vi.advanceTimersByTime(1800);
      });
      expect(copyBtn).toHaveAttribute("data-copied", "false");
      expect(copyBtn).toHaveTextContent("Copy Scorecard");

      // Re-trigger and unmount before 1800ms -> timer must be cleared
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("factor-matrix-save-note-btn persists summary to ticker-notes-store (US & HKEX 0700.HK), shows Check + Saved (no duplicate ✓), plays complete, and cleans up timer on unmount", () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

      // 1. US ticker (NVDA)
      const firstView = renderMatrix();
      const saveBtn = screen.getByTestId("factor-matrix-save-note-btn");
      expect(saveBtn).toHaveTextContent("Save to Note");
      expect(saveBtn).toHaveAttribute("data-saved", "false");

      fireEvent.click(saveBtn);

      const nvdaNote = getTickerNote("NVDA");
      expect(nvdaNote).not.toBeNull();
      expect(nvdaNote!.ticker).toBe("NVDA");
      expect(nvdaNote!.note).toContain("[6-Axis ·");
      expect(nvdaNote!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn).toHaveTextContent("Saved");
      expect(saveBtn.textContent).not.toContain("✓");
      expect(saveBtn.querySelector("svg")).not.toBeNull();

      act(() => {
        vi.advanceTimersByTime(1800);
      });
      expect(saveBtn).toHaveAttribute("data-saved", "false");
      expect(saveBtn).toHaveTextContent("Save to Note");
      firstView.unmount();

      // 2. HKEX ticker (0700.HK) + timer cleanup on unmount
      soundSpy.mockClear();
      const hkCards = makeSampleCards().map((c) => ({ ...c, ticker: "0700.HK" }));
      const hkView = renderMatrix({
        ticker: "0700.HK",
        cards: hkCards,
        currencyPrefix: "HK$",
      });

      const hkSaveBtn = screen.getByTestId("factor-matrix-save-note-btn");
      fireEvent.click(hkSaveBtn);

      const hkNote = getTickerNote("0700.HK");
      expect(hkNote).not.toBeNull();
      expect(hkNote!.ticker).toBe("0700.HK");
      expect(hkNote!.note).toContain("[6-Axis ·");
      expect(hkNote!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(hkSaveBtn).toHaveTextContent("Saved");
      expect(hkSaveBtn.textContent).not.toContain("✓");

      clearTimeoutSpy.mockClear();
      hkView.unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders zero .al-glass tokens anywhere in FactorAngleMatrix across default, filtered, and empty states", () => {
    const ultraStrongCards = makeSampleCards().map((card) => ({
      ...card,
      signal: "BULLISH" as const,
      conviction: 5,
    }));

    renderMatrix({
      cards: ultraStrongCards,
      priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 16.5, currency: "USD" },
    });

    const section = screen.getByTestId("factor-angle-matrix");
    expect(section.className).not.toContain("al-glass");
    expect(section.querySelectorAll("[class*='al-glass']")).toHaveLength(0);
    expect(section.innerHTML).not.toContain("al-glass");

    // Header actions wrap cleanly & hide in print
    const copyBtn = screen.getByTestId("factor-matrix-copy-btn");
    const saveBtn = screen.getByTestId("factor-matrix-save-note-btn");
    expect(copyBtn.parentElement?.className).toContain("flex-wrap");
    expect(copyBtn.parentElement?.className).toContain("print:hidden");
    expect(saveBtn.parentElement).toBe(copyBtn.parentElement);

    // Filtered empty state also uses strictly solid surfaces (zero .al-glass)
    fireEvent.click(screen.getByTestId("factor-filter-watch"));
    expect(screen.getByTestId("factor-filter-empty-state")).toBeInTheDocument();
    expect(section.querySelectorAll("[class*='al-glass']")).toHaveLength(0);
    expect(section.innerHTML).not.toContain("al-glass");
  });
});

describe("DeskQuickJumpBar", () => {
  it("renders all 4 Decision Desk quick-jump pills hidden in print and smoothly scrolls to each matching section", () => {
    const targets = [
      { id: "factor-angle-matrix", label: "6-Angle Matrix" },
      { id: "trade-discipline-planner", label: "Trade Plan & Sizer" },
      { id: "research-dossier-panel", label: "Full Tear-Sheet Dossier" },
      { id: "specialist-debate-matrix", label: "4-Desk Debate" },
    ] as const;

    const spies = new Map<string, ReturnType<typeof vi.fn>>();
    const nodes: HTMLElement[] = [];
    for (const target of targets) {
      const el = document.createElement("section");
      el.id = target.id;
      const spy = vi.fn();
      el.scrollIntoView = spy;
      document.body.appendChild(el);
      spies.set(target.id, spy);
      nodes.push(el);
    }

    try {
      render(<DeskQuickJumpBar ticker="NVDA" />);
      const bar = screen.getByTestId("desk-quick-jump");
      expect(bar.className).toContain("print:hidden");

      for (const target of targets) {
        const btn = within(bar).getByRole("button", { name: target.label });
        fireEvent.click(btn);
        expect(spies.get(target.id)).toHaveBeenCalledWith({
          behavior: "smooth",
          block: "start",
        });
        expect(btn).toHaveAttribute("data-active", "true");
      }
    } finally {
      for (const el of nodes) document.body.removeChild(el);
    }
  });
});
