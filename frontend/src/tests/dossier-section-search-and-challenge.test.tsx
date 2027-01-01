/**
 * 209th Vitest suite — Cycle 190 Track 190B (20 tests):
 * FullResearchDossierPanel Dossier Section Keyword Search (`dossier-section-search-input`)
 * and Live Audit Claim Prompt Dispatch (`dossier-ask-claims-btn`):
 * - 8 pure unit tests (`filterDossierSections`, `buildClaimChallengePrompt`, `buildAuditClaimsAskPrompt`)
 * - 7 component tests for Dossier Section Keyword Search (multi-token filtering, clear/Escape,
 *   auto-expand on active search, empty state reset, ticker-switch scoping, mobile 390x844 & print rules)
 * - 5 component tests for `dossier-ask-claims-btn` live prompt dispatch, HKEX `.HK` support,
 *   legacy row `Challenge` preservation, and solid editorial craft hygiene.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildAuditClaimsAskPrompt,
  buildClaimChallengePrompt,
  filterDossierSections,
  FullResearchDossierPanel,
} from "@/components/FullResearchDossierPanel";
import * as api from "@/lib/api";
import type { DossierAuditClaim, DossierSection, TickerDossier } from "@/lib/api";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";

vi.mock("@/lib/api", () => ({
  fetchTickerDossier: vi.fn(),
  generateTickerDossier: vi.fn(),
}));

type PromptEventDetail = OpenEvidenceChatDetail & { prompt?: string };

const MIXED_CLAIMS: DossierAuditClaim[] = [
  {
    claim: "NVDA Spot Price",
    claimed_value: "$196.40",
    observed_value: "$196.40",
    delta: "0.00%",
    tolerance_rule: "±1.0% spot",
    source: "Yahoo Finance OHLCV",
    status: "VERIFIED",
  },
  {
    claim: "NVDA 50-day SMA",
    claimed_value: "$192.10",
    observed_value: "$192.10",
    delta: "0.00%",
    tolerance_rule: "±1.0% SMA",
    source: "Yahoo Finance Technicals",
    status: "VERIFIED",
  },
  {
    claim: "NVDA RSI(14)",
    claimed_value: "61.5",
    observed_value: "54.2",
    delta: "+7.3 pts",
    tolerance_rule: "±0.5 RSI",
    source: "Technical Snapshot (14-day Wilder)",
    status: "WARNING",
  },
  {
    claim: "NVDA Gross Margin",
    claimed_value: "75.0%",
    observed_value: "72.4%",
    delta: "+2.6% pts",
    tolerance_rule: "±1.0% filing",
    source: "SEC 10-Q MD&A",
    status: "UNVERIFIED",
  },
];

function makeSixSections(): DossierSection[] {
  return [
    {
      id: "executive-summary",
      title: "Executive Summary & Investment Thesis",
      summary: "Consensus balance across four desks.",
      markdown: "Blackwell rack demand remains durable across hyperscalers [1].",
      word_count: 240,
      key_takeaway: "NVDA screens BULLISH with a BUY house stance.",
    },
    {
      id: "business-supply-chain",
      title: "Business Model & Supply-Chain Deep Dive",
      summary: "Packaging capacity and foundry nodes.",
      markdown: "TSMC CoWoS-L allocation stays tightly booked into year-end [1].",
      word_count: 220,
      key_takeaway: "Tight CoWoS-L wafer supply anchors near-term pricing power.",
    },
    {
      id: "financial-valuation",
      title: "Financial Quality & Valuation Bridge",
      summary: "Trailing earnings and margin durability.",
      markdown: "Consolidated gross margin stayed above 70% at 31.4x P/E [1].",
      word_count: 230,
      key_takeaway: "Gross margin resilience supports the 31.4x multiple.",
      bullets: [
        {
          lead: "Margin Watch",
          detail: "Track gross margin trend versus 68% guardrail.",
          tone: "bear",
        },
      ],
    },
    {
      id: "scenario-framework",
      title: "Bull / Base / Bear Scenario Framework",
      summary: "Probability-weighted valuation distribution.",
      markdown: "Expected value remains positively skewed toward Bull breakout [2].",
      word_count: 210,
      key_takeaway: "Prob-weighted EV is $206.94 with 1.49x asymmetry.",
    },
    {
      id: "technical-geometry",
      title: "Technical Regime, Positioning & Entry Geometry",
      summary: "Moving averages and momentum structure.",
      markdown: "Spot holds cleanly above SMA50 $192.10 with RSI(14) at 54.2 [2].",
      word_count: 215,
      key_takeaway: "Uptrend intact while closing above SMA50 support.",
      tables: [
        {
          title: "Key Price Levels",
          columns: ["Level", "Price", "Role"],
          rows: [["SMA50 Support", "$192.10", "Trend anchor"]],
        },
      ],
    },
    {
      id: "premortem-risks",
      title: "Pre-Mortem, Adversarial Risks & Catalyst Watchlist",
      summary: "Failure paths and export-control risk.",
      markdown: "Export licensing risk and capex moderation could pressure margins [3].",
      word_count: 225,
      key_takeaway: "Thesis invalidates if export risk compresses gross margin.",
    },
  ];
}

function makeDossier(overrides: Partial<TickerDossier> = {}): TickerDossier {
  return {
    id: 190,
    ticker: "NVDA",
    consensus_signal: "BULLISH",
    conviction: 4.0,
    evidence_score_pct: 92,
    executive_summary:
      "NVDA carries a BULLISH consensus backed by verified filing and technical telemetry.",
    full_markdown: "# NVDA Research Dossier\n\nFull markdown body.",
    sections: makeSixSections(),
    scenarios: [
      {
        case: "Bull",
        probability_pct: 35,
        target_price: 222.74,
        expected_return_pct: 13.41,
        trigger: "Breakout above $207.20.",
        invalidation: "Close below $192.10.",
      },
      {
        case: "Base",
        probability_pct: 45,
        target_price: 207.2,
        expected_return_pct: 5.5,
        trigger: "Steady Blackwell ramp.",
        invalidation: "Close below $190.00.",
      },
      {
        case: "Bear",
        probability_pct: 20,
        target_price: 178.72,
        expected_return_pct: -9.0,
        trigger: "Capex pause.",
        invalidation: "Reclaim $207.20.",
      },
    ],
    audit_claims: MIXED_CLAIMS,
    evidence_math: [
      {
        key: "price_data",
        label: "Price Data Quality",
        earned: 2.0,
        max: 2.0,
        note: "Live OHLCV verified",
      },
    ],
    raw_data_locker: {
      prices: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
      technicals: [],
      filings: [],
      news_macro: [],
    },
    outcome_receipt: null,
    sources: [],
    source_card_ids: [101, 102, 103, 104],
    model_used: "deterministic-stage2-synthesis",
    generated_at: "2026-12-24T10:00:00Z",
    ...overrides,
  };
}

function renderPanel(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

async function openAuditTab() {
  const auditTab = await screen.findByRole("tab", {
    name: /Audit Proof & Raw Data/i,
  });
  fireEvent.click(auditTab);
  await screen.findByText("Claim-by-Claim Verification Table");
}

function getVisibleSectionIds(container: HTMLElement): string[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>('article[id^="dossier-section-"]'),
  ).map((el) => el.id.replace(/^dossier-section-/, ""));
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── 1. Pure Unit Tests (8 tests) ─────────────────────────────────────────────

describe("filterDossierSections, buildClaimChallengePrompt & buildAuditClaimsAskPrompt pure unit tests", () => {
  it("1. filterDossierSections returns a fresh shallow copy for empty/whitespace queries and [] for empty sections", () => {
    const simpleSections = [
      { id: "s1", title: "Thesis", content: "Strong demand" },
      { id: "s2", title: "Valuation", content: "31.4x earnings" },
    ];

    const emptyQueryResult = filterDossierSections(simpleSections, "");
    const spacesQueryResult = filterDossierSections(simpleSections, "   \t\n  ");

    expect(emptyQueryResult).not.toBe(simpleSections);
    expect(spacesQueryResult).not.toBe(simpleSections);
    expect(emptyQueryResult).toEqual(simpleSections);
    expect(spacesQueryResult).toEqual(simpleSections);
    expect(filterDossierSections([], "margin")).toEqual([]);
  });

  it("2. filterDossierSections matches trimmed case-insensitive substrings across title OR content without mutating frozen inputs", () => {
    const frozen = Object.freeze([
      Object.freeze({
        id: "thesis",
        title: "Executive Summary",
        content: "Hyperscaler demand stays firm.",
      }),
      Object.freeze({
        id: "valuation",
        title: "Valuation Bridge",
        content: "Gross MARGIN remains above 70%.",
      }),
      Object.freeze({
        id: "tech",
        title: "Technical Geometry",
        content: "Spot holds above SMA50 support.",
      }),
    ]);

    const byTitle = filterDossierSections(frozen, "  EXECUTIVE ");
    expect(byTitle.map((s) => s.id)).toEqual(["thesis"]);

    const byContent = filterDossierSections(frozen, "  margin  ");
    expect(byContent.map((s) => s.id)).toEqual(["valuation"]);

    const byTech = filterDossierSections(frozen, "sma50");
    expect(byTech.map((s) => s.id)).toEqual(["tech"]);

    expect(frozen).toHaveLength(3);
    expect(frozen[1].content).toBe("Gross MARGIN remains above 70%.");
  });

  it("3. filterDossierSections enforces ALL tokens on multi-token whitespace queries across combined title + content", () => {
    const items = [
      {
        id: "val",
        title: "Financial Quality & Valuation",
        content: "Gross margin stayed above 70% with steady pricing.",
      },
      {
        id: "risk",
        title: "Pre-Mortem & Adversarial Risk",
        content: "Export curbs could compress gross margin over two quarters.",
      },
      {
        id: "tech",
        title: "Technical Geometry",
        content: "SMA50 anchors medium-term risk management.",
      },
    ];

    // Cross-field multi-token query: "risk" in title, "margin" in content
    const matched = filterDossierSections(items, "  margin   RISK ");
    expect(matched.map((s) => s.id)).toEqual(["risk"]);

    // Token combination absent from every section returns empty array
    expect(filterDossierSections(items, "sma50 valuation")).toEqual([]);
  });

  it("4. filterDossierSections indexes structured DossierSection tables, bullets, metrics, columns, and key_takeaway", () => {
    const structured: DossierSection[] = [
      {
        id: "sec-metrics",
        title: "Financial Snapshot",
        summary: "Summary.",
        markdown: "Markdown.",
        word_count: 100,
        metrics: [{ label: "Implied Yield", value: "3.18%", sub: "Inverse P/E" }],
      },
      {
        id: "sec-table",
        title: "Supply Nodes",
        summary: "Summary.",
        markdown: "Markdown.",
        word_count: 100,
        tables: [
          {
            title: "Foundry Matrix",
            columns: ["Node", "Impact"],
            rows: [["TSM CoWoS-L", "Packaging tailwind"]],
          },
        ],
      },
      {
        id: "sec-cols",
        title: "Debate",
        summary: "Summary.",
        markdown: "Markdown.",
        word_count: 100,
        columns: [
          {
            title: "Bear Drivers",
            tone: "bear",
            items: ["Treasury yield spike compresses duration"],
          },
        ],
        bullets: [
          {
            lead: "Hard Stop",
            detail: "Exit below HK$372.00 support shelf.",
            tone: "bear",
          },
        ],
      },
    ];

    expect(filterDossierSections(structured, "3.18%").map((s) => s.id)).toEqual([
      "sec-metrics",
    ]);
    expect(
      filterDossierSections(structured, "cowos-l tailwind").map((s) => s.id),
    ).toEqual(["sec-table"]);
    expect(
      filterDossierSections(structured, "hk$372.00 treasury").map((s) => s.id),
    ).toEqual(["sec-cols"]);
  });

  it("5. buildClaimChallengePrompt produces a clean single-line prompt with normalized ticker, claim, values, and source", () => {
    const prompt = buildClaimChallengePrompt("  nvda \n", {
      claim: "NVDA  RSI(14)\nMomentum",
      claimed_value: " 61.5 ",
      observed_value: "54.2\tpts",
      source: "Technical Snapshot\n(14-day Wilder)",
    });

    expect(prompt).not.toMatch(/[\r\n]/);
    expect(prompt).not.toMatch(/\s{2,}/);
    expect(prompt).toContain("NVDA");
    expect(prompt).toContain("NVDA RSI(14) Momentum");
    expect(prompt).toContain("claimed 61.5");
    expect(prompt).toContain("observed 54.2 pts");
    expect(prompt).toContain("source: Technical Snapshot (14-day Wilder)");
  });

  it("6. buildClaimChallengePrompt normalizes HKEX .HK tickers and falls back cleanly on blank fields", () => {
    const hkPrompt = buildClaimChallengePrompt(" 0700.hk ", {
      claim: "0700.HK 50-day SMA",
      claimed_value: "HK$374.00",
      observed_value: "HK$369.20",
      source: "HKEX Technicals",
    });

    expect(hkPrompt).toContain("0700.HK");
    expect(hkPrompt).toContain("HK$374.00");
    expect(hkPrompt).toContain("HK$369.20");
    expect(hkPrompt).toContain("HKEX Technicals");

    const fallbackPrompt = buildClaimChallengePrompt("   ", {
      claim: "   ",
      claimed_value: "",
      observed_value: "  ",
      source: "",
    });
    expect(fallbackPrompt).toContain("TICKER");
    expect(fallbackPrompt).toContain("audited claim");
    expect(fallbackPrompt).toContain("claimed — vs observed —");
    expect(fallbackPrompt).toContain("source: stage-1 telemetry");
    expect(fallbackPrompt).not.toMatch(/[\r\n]/);
  });

  it("7. buildAuditClaimsAskPrompt returns '' on empty claims, delegates single warning to buildClaimChallengePrompt, and filters to warnings on mixed sets", () => {
    expect(buildAuditClaimsAskPrompt("NVDA", [])).toBe("");

    const singleWarningSet: DossierAuditClaim[] = [
      MIXED_CLAIMS[0],
      MIXED_CLAIMS[2],
    ];
    expect(buildAuditClaimsAskPrompt(" nvda ", singleWarningSet)).toBe(
      buildClaimChallengePrompt("NVDA", MIXED_CLAIMS[2]),
    );

    const multiWarningPrompt = buildAuditClaimsAskPrompt("NVDA", MIXED_CLAIMS);
    expect(multiWarningPrompt).not.toMatch(/[\r\n]/);
    expect(multiWarningPrompt).toContain("2 flagged dossier claims for NVDA");
    expect(multiWarningPrompt).toContain("NVDA RSI(14)");
    expect(multiWarningPrompt).toContain("NVDA Gross Margin");
    expect(multiWarningPrompt).toContain("SEC 10-Q MD&A");
    expect(multiWarningPrompt).not.toContain("NVDA Spot Price");
    expect(multiWarningPrompt).not.toContain("NVDA 50-day SMA");
  });

  it("8. buildAuditClaimsAskPrompt formats verified-only single/multi prompts cleanly and never mutates frozen inputs", () => {
    const frozenVerified = Object.freeze(
      MIXED_CLAIMS.slice(0, 2).map((row) => Object.freeze({ ...row })),
    );

    const singlePrompt = buildAuditClaimsAskPrompt("NVDA", [frozenVerified[0]]);
    expect(singlePrompt).not.toMatch(/[\r\n]/);
    expect(singlePrompt).toContain("Cross-check this verified NVDA dossier claim");
    expect(singlePrompt).toContain("NVDA Spot Price");
    expect(singlePrompt).toContain("Yahoo Finance OHLCV");

    const multiPrompt = buildAuditClaimsAskPrompt("NVDA", frozenVerified);
    expect(multiPrompt).not.toMatch(/[\r\n]/);
    expect(multiPrompt).toContain("Cross-check 2 verified dossier claims for NVDA");
    expect(multiPrompt).toContain("NVDA Spot Price");
    expect(multiPrompt).toContain("NVDA 50-day SMA");
    expect(frozenVerified).toHaveLength(2);
  });
});

// ── 2. Dossier Section Keyword Search UI Tests (7 tests) ─────────────────────

describe("FullResearchDossierPanel Dossier Section Keyword Search UI", () => {
  it("9. renders dossier-section-search-bar above dossier-sections-container when >= 2 sections, hides when < 2 sections, and hides on Audit tab", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    const { unmount } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    const searchBar = await screen.findByTestId("dossier-section-search-bar");
    const sectionsContainer = screen.getByTestId("dossier-sections-container");
    expect(
      Boolean(
        searchBar.compareDocumentPosition(sectionsContainer) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    const input = screen.getByTestId("dossier-section-search-input");
    expect(input).toHaveAttribute(
      "placeholder",
      "Search dossier sections (e.g. margin, risk, SMA50)…",
    );
    expect(screen.getByTestId("dossier-section-search-count")).toHaveTextContent(
      "6 sections",
    );
    expect(screen.queryByTestId("dossier-section-search-clear")).toBeNull();

    // Switching to Audit tab hides search bar
    await openAuditTab();
    expect(screen.queryByTestId("dossier-section-search-bar")).toBeNull();
    unmount();

    // Dossier with only 1 section hides search bar
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeDossier({ sections: [makeSixSections()[0]] }),
    );
    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("dossier-section-search-bar")).toBeNull();
  });

  it("10. filters visible sections on single and multi-token queries, preserves original section numbers, and highlights match count pill", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    const { container } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    const input = await screen.findByTestId("dossier-section-search-input");
    const countPill = screen.getByTestId("dossier-section-search-count");

    // Single keyword "margin" matches Financial Valuation (03) & Pre-Mortem Risks (06)
    fireEvent.change(input, { target: { value: "margin" } });
    expect(getVisibleSectionIds(container)).toEqual([
      "financial-valuation",
      "premortem-risks",
    ]);
    expect(countPill).toHaveTextContent("Matching 2 of 6 sections");
    expect(countPill).toHaveAttribute("data-active", "true");
    expect(countPill.className).toContain("tabular-nums");
    expect(countPill.className).toContain("border-[var(--al-gold)]");
    expect(countPill.className).toContain("bg-[#fef9eb]");
    expect(countPill.className).toContain("dark:bg-[#241d0c]");

    // Original section numbers stay 03 and 06 (never falsely renumbered to 01/02)
    const valuationArticle = document.getElementById(
      "dossier-section-financial-valuation",
    );
    const risksArticle = document.getElementById(
      "dossier-section-premortem-risks",
    );
    expect(valuationArticle).toHaveTextContent("Section 03");
    expect(risksArticle).toHaveTextContent("Section 06");

    // Multi-token query "margin risk" narrows cleanly to Section 06 only
    fireEvent.change(input, { target: { value: "margin risk" } });
    expect(getVisibleSectionIds(container)).toEqual(["premortem-risks"]);
    expect(countPill).toHaveTextContent("Matching 1 of 6 sections");

    // Technical keyword "SMA50" narrows cleanly to Section 05 only
    fireEvent.change(input, { target: { value: "SMA50" } });
    expect(getVisibleSectionIds(container)).toEqual(["technical-geometry"]);
    expect(
      document.getElementById("dossier-section-technical-geometry"),
    ).toHaveTextContent("Section 05");
  });

  it("11. clear button and Escape key reset active search and fire playDeskSound('tick') while Escape on empty stays silent", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    const input = await screen.findByTestId("dossier-section-search-input");

    // Escape on empty input does not fire sound
    fireEvent.keyDown(input, { key: "Escape" });
    expect(soundSpy).not.toHaveBeenCalled();

    // Type query -> clear button renders -> clicking clears query + fires tick
    fireEvent.change(input, { target: { value: "SMA50" } });
    expect(getVisibleSectionIds(container)).toEqual(["technical-geometry"]);
    const clearBtn = screen.getByTestId("dossier-section-search-clear");
    fireEvent.click(clearBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(input).toHaveValue("");
    expect(screen.queryByTestId("dossier-section-search-clear")).toBeNull();
    expect(getVisibleSectionIds(container)).toHaveLength(6);

    // Type query again -> pressing Escape clears query + fires tick
    soundSpy.mockClear();
    fireEvent.change(input, { target: { value: "CoWoS" } });
    expect(getVisibleSectionIds(container)).toEqual(["business-supply-chain"]);
    fireEvent.keyDown(input, { key: "Escape" });

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(input).toHaveValue("");
    expect(getVisibleSectionIds(container)).toHaveLength(6);
  });

  it("12. auto-expands collapsed matching sections during active search and restores collapsed state once cleared", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const collapseAllBtn = await screen.findByTestId("dossier-collapse-all-btn");
    fireEvent.click(collapseAllBtn);

    // Confirm Technical Geometry starts collapsed
    expect(
      screen.getByTestId("dossier-section-body-technical-geometry"),
    ).toHaveAttribute("data-collapsed", "true");
    expect(
      screen.getByTestId("dossier-section-toggle-technical-geometry"),
    ).toHaveAttribute("aria-expanded", "false");

    // Searching "SMA50" auto-expands the matching section immediately
    const input = screen.getByTestId("dossier-section-search-input");
    fireEvent.change(input, { target: { value: "SMA50" } });

    const techBody = screen.getByTestId(
      "dossier-section-body-technical-geometry",
    );
    expect(techBody).toHaveAttribute("data-collapsed", "false");
    expect(techBody.className).not.toContain("hidden");
    expect(
      screen.getByTestId("dossier-section-toggle-technical-geometry"),
    ).toHaveAttribute("aria-expanded", "true");

    // Clearing search restores collapsed preference cleanly
    fireEvent.click(screen.getByTestId("dossier-section-search-clear"));
    expect(
      screen.getByTestId("dossier-section-body-technical-geometry"),
    ).toHaveAttribute("data-collapsed", "true");
  });

  it("13. renders graceful empty state on zero matches with 1-click Clear Search reset button that fires playDeskSound('tick')", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    const input = await screen.findByTestId("dossier-section-search-input");
    fireEvent.change(input, { target: { value: "quantum-unicorn-xyz" } });

    expect(getVisibleSectionIds(container)).toHaveLength(0);
    expect(screen.getByTestId("dossier-section-search-count")).toHaveTextContent(
      "Matching 0 of 6 sections",
    );

    const emptyBox = screen.getByTestId("dossier-section-search-empty");
    expect(emptyBox).toHaveTextContent(/quantum-unicorn-xyz/i);
    expect(emptyBox.className).toContain("al-print-hide");
    expect(emptyBox.className).toContain("print:hidden");

    const resetBtn = screen.getByTestId("dossier-section-search-reset-btn");
    expect(resetBtn).toHaveTextContent("Clear Search");
    fireEvent.click(resetBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(input).toHaveValue("");
    expect(screen.queryByTestId("dossier-section-search-empty")).toBeNull();
    expect(getVisibleSectionIds(container)).toHaveLength(6);
  });

  it("14. automatically clears stale search state when switching tickers (NVDA -> 0700.HK) without setState-in-effect", async () => {
    const nvdaDossier = makeDossier({ id: 190, ticker: "NVDA" });
    const hkDossier = makeDossier({
      id: 191,
      ticker: "0700.HK",
      sections: [
        {
          id: "hk-thesis",
          title: "Executive Summary",
          summary: "WeChat ecosystem monetization.",
          markdown: "WeChat Video Accounts ad yield accelerated with HK$100B buyback.",
          word_count: 190,
        },
        {
          id: "hk-risks",
          title: "Pre-Mortem & Regulatory Risks",
          summary: "Macro consumer demand sensitivity.",
          markdown: "Domestic gaming cadence and macro consumption risk.",
          word_count: 185,
        },
      ],
      raw_data_locker: {
        prices: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
        technicals: [],
        filings: [],
        news_macro: [],
      },
    });

    vi.mocked(api.fetchTickerDossier)
      .mockResolvedValueOnce(nvdaDossier)
      .mockResolvedValueOnce(hkDossier);

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    const { container, rerender } = render(
      <QueryClientProvider client={qc}>
        <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />
      </QueryClientProvider>,
    );

    const nvdaInput = await screen.findByTestId("dossier-section-search-input");
    fireEvent.change(nvdaInput, { target: { value: "SMA50" } });
    expect(getVisibleSectionIds(container)).toEqual(["technical-geometry"]);

    // Switch ticker to 0700.HK -> search query resets cleanly to "" and both HK sections appear
    rerender(
      <QueryClientProvider client={qc}>
        <FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByText(/0700\.HK Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
    const hkInput = screen.getByTestId("dossier-section-search-input");
    expect(hkInput).toHaveValue("");
    expect(getVisibleSectionIds(container)).toEqual(["hk-thesis", "hk-risks"]);
    expect(screen.getByTestId("dossier-section-search-count")).toHaveTextContent(
      "2 sections",
    );

    // Search HKEX-specific HK$ buyback keyword
    fireEvent.change(hkInput, { target: { value: "HK$100B" } });
    expect(getVisibleSectionIds(container)).toEqual(["hk-thesis"]);
  });

  it("15. applies mobile 390x844 stacking classes on search bar/input wrapper, print:hidden on search UI, and preserves al-print-block & print:block on sections", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const searchBar = await screen.findByTestId("dossier-section-search-bar");
    expect(searchBar.className).toContain("al-print-hide");
    expect(searchBar.className).toContain("print:hidden");
    expect(searchBar.className).toContain("flex-col");
    expect(searchBar.className).toContain("sm:flex-row");
    expect(searchBar.className).toContain("sm:items-center");
    expect(searchBar.className).toContain("sm:justify-between");
    expect(searchBar.className).toContain("min-w-0");
    expect(searchBar.className).toContain("max-w-full");

    const input = screen.getByTestId("dossier-section-search-input");
    const wrapper = input.parentElement as HTMLElement;
    expect(wrapper.className).toContain("relative");
    expect(wrapper.className).toContain("w-full");
    expect(wrapper.className).toContain("min-w-0");
    expect(wrapper.className).toContain("max-w-full");
    expect(wrapper.className).toContain("sm:w-72");

    // Collapse all sections and verify print preservation classes remain intact
    fireEvent.click(screen.getByTestId("dossier-collapse-all-btn"));
    const firstArticle = document.getElementById(
      "dossier-section-executive-summary",
    );
    expect(firstArticle?.className).toContain("al-print-block");
    const firstBody = screen.getByTestId(
      "dossier-section-body-executive-summary",
    );
    expect(firstBody.className).toContain("print:block");
  });
});

// ── 3. Live Claim Ask Chat Dispatch & Hygiene Tests (5 tests) ────────────────

describe("ClaimVerificationTable Ask Chat prompt dispatch & editorial hygiene", () => {
  it("16. renders dossier-ask-claims-btn beside Copy Claims with plural Warnings, singular Warning, All-Verified label, and disabled empty state", async () => {
    // 2 Warnings -> brushed-gold high-contrast active styling
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());
    const { unmount } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );
    await openAuditTab();

    const askBtn2 = screen.getByTestId("dossier-ask-claims-btn");
    expect(askBtn2).toBeEnabled();
    expect(askBtn2).toHaveTextContent("Ask Chat (2 Warnings)");
    expect(askBtn2.className).toContain("border-[var(--al-gold)]");
    expect(askBtn2.className).toContain("bg-[#fef9eb]");
    expect(askBtn2.className).toContain("dark:bg-[#241d0c]");
    unmount();

    // 1 Warning -> singular label
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeDossier({ audit_claims: [MIXED_CLAIMS[0], MIXED_CLAIMS[2]] }),
    );
    const r2 = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );
    await openAuditTab();
    expect(screen.getByTestId("dossier-ask-claims-btn")).toHaveTextContent(
      "Ask Chat (1 Warning)",
    );
    r2.unmount();

    // 0 Warnings (all verified) -> Ask Chat on Claims
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeDossier({ audit_claims: MIXED_CLAIMS.slice(0, 2) }),
    );
    const r3 = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );
    await openAuditTab();
    const verifiedBtn = screen.getByTestId("dossier-ask-claims-btn");
    expect(verifiedBtn).toBeEnabled();
    expect(verifiedBtn).toHaveTextContent("Ask Chat on Claims");
    r3.unmount();

    // Empty claims -> disabled
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeDossier({ audit_claims: [] }),
    );
    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
    await openAuditTab();
    expect(screen.getByTestId("dossier-ask-claims-btn")).toBeDisabled();
  });

  it("17. clicking dossier-ask-claims-btn dispatches openEvidenceChat({ ticker, prompt }) focused on warnings and fires playDeskSound('tick')", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
    await openAuditTab();
    soundSpy.mockClear();

    const dispatched: PromptEventDetail[] = [];
    const listener = (evt: Event) => {
      dispatched.push((evt as CustomEvent<PromptEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    try {
      fireEvent.click(screen.getByTestId("dossier-ask-claims-btn"));
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(dispatched).toHaveLength(1);
    expect(dispatched[0].ticker).toBe("NVDA");
    expect(dispatched[0].prompt).toBe(
      buildAuditClaimsAskPrompt("NVDA", MIXED_CLAIMS),
    );
    expect(dispatched[0].prompt).toContain("NVDA RSI(14)");
    expect(dispatched[0].prompt).toContain("NVDA Gross Margin");
    expect(dispatched[0].prompt).not.toContain("NVDA Spot Price");
  });

  it("18. dispatches verified-claim prompt when all claims pass and handles HKEX 0700.HK warning prompt with HK$ figures", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const verifiedOnly = MIXED_CLAIMS.slice(0, 2);
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeDossier({ audit_claims: verifiedOnly }),
    );

    const { unmount } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );
    await openAuditTab();
    soundSpy.mockClear();

    const dispatched: PromptEventDetail[] = [];
    const listener = (evt: Event) => {
      dispatched.push((evt as CustomEvent<PromptEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    try {
      fireEvent.click(screen.getByTestId("dossier-ask-claims-btn"));
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }

    expect(dispatched).toEqual([
      {
        ticker: "NVDA",
        prompt: buildAuditClaimsAskPrompt("NVDA", verifiedOnly),
      },
    ]);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    unmount();

    // HKEX 0700.HK single warning delegates to buildClaimChallengePrompt
    const hkClaims: DossierAuditClaim[] = [
      {
        claim: "0700.HK Spot Price",
        claimed_value: "HK$388.40",
        observed_value: "HK$388.40",
        delta: "0.00%",
        tolerance_rule: "±1.0% spot",
        source: "HKEX OHLCV",
        status: "VERIFIED",
      },
      {
        claim: "0700.HK 50-day SMA",
        claimed_value: "HK$374.00",
        observed_value: "HK$369.20",
        delta: "+1.30%",
        tolerance_rule: "±1.0% SMA",
        source: "HKEX Technicals",
        status: "WARNING",
      },
    ];
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeDossier({
        ticker: " 0700.hk ",
        audit_claims: hkClaims,
        raw_data_locker: {
          prices: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
          technicals: [],
          filings: [],
          news_macro: [],
        },
      }),
    );

    renderPanel(<FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />);
    await openAuditTab();
    soundSpy.mockClear();

    const hkDispatched: PromptEventDetail[] = [];
    const hkListener = (evt: Event) => {
      hkDispatched.push((evt as CustomEvent<PromptEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, hkListener);
    try {
      fireEvent.click(screen.getByTestId("dossier-ask-claims-btn"));
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, hkListener);
    }

    expect(hkDispatched).toEqual([
      {
        ticker: "0700.HK",
        prompt: buildClaimChallengePrompt("0700.HK", hkClaims[1]),
      },
    ]);
    expect(hkDispatched[0].prompt).toContain("HK$374.00");
    expect(hkDispatched[0].prompt).toContain("HK$369.20");
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("19. leaves row Challenge buttons 100% backward-compatible with zero label collision against Ask Chat", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
    await openAuditTab();

    // Ask Chat button does not match /Challenge/i
    const askBtn = screen.getByTestId("dossier-ask-claims-btn");
    expect(askBtn.textContent).not.toMatch(/challenge/i);

    const challengeButtons = screen.getAllByRole("button", {
      name: /Challenge/i,
    });
    expect(challengeButtons).toHaveLength(4);

    // Filter to warnings and verify row 0 Challenge preserves legacy metadata + { ticker } dispatch
    fireEvent.click(screen.getByTestId("dossier-claims-filter-warning"));
    const warningChallengeButtons = screen.getAllByRole("button", {
      name: /Challenge/i,
    });
    expect(warningChallengeButtons).toHaveLength(2);
    expect(warningChallengeButtons[0]).toHaveAttribute(
      "data-challenge-prompt",
      "Verify or challenge this audited claim for NVDA: NVDA RSI(14) (claimed 61.5 vs observed 54.2).",
    );

    const dispatched: OpenEvidenceChatDetail[] = [];
    const listener = (evt: Event) => {
      dispatched.push((evt as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    try {
      fireEvent.click(warningChallengeButtons[0]);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
    expect(dispatched).toEqual([{ ticker: "NVDA" }]);
  });

  it("20. enforces zero forbidden glass/blur tokens, zero .al-chip-btn inside ClaimVerificationTable, and print/mobile hygiene on new controls", async () => {
    const forbiddenGlassToken = ["al", "glass"].join("-");
    const forbiddenBlurToken = ["backdrop", "blur"].join("-");

    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    const { container } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    // Verify Report tab search bar hygiene
    const searchBar = await screen.findByTestId("dossier-section-search-bar");
    expect(within(searchBar).getByTestId("dossier-section-search-input")).toBeInTheDocument();
    expect(container.querySelectorAll(`.${forbiddenGlassToken}`)).toHaveLength(0);
    expect(
      container.querySelectorAll(`[class*="${forbiddenBlurToken}"]`),
    ).toHaveLength(0);

    // Verify Audit tab Ask Chat button hygiene & zero .al-chip-btn inside ClaimVerificationTable
    await openAuditTab();
    const askBtn = screen.getByTestId("dossier-ask-claims-btn");
    expect(askBtn.className).toContain("al-print-hide");
    expect(askBtn.className).toContain("print:hidden");
    expect(askBtn.className).toContain("min-w-0");
    expect(askBtn.className).toContain("max-w-full");
    expect(askBtn.className).toContain("whitespace-nowrap");
    expect(askBtn.className).not.toContain("al-chip-btn");

    const claimTableCard = askBtn.closest(".al-print-block");
    expect(claimTableCard).toBeTruthy();
    expect(claimTableCard?.querySelectorAll(".al-chip-btn")).toHaveLength(0);

    const panelSource = fs.readFileSync(
      path.resolve(__dirname, "../components/FullResearchDossierPanel.tsx"),
      "utf8",
    );
    expect(panelSource).not.toMatch(new RegExp(`\\b${forbiddenGlassToken}\\b`));
    expect(panelSource).not.toMatch(new RegExp(`\\b${forbiddenBlurToken}\\b`));
  });
});
