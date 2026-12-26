/**
 * Unit tests for Stage-2 Full Research Dossier & Audit Proof Ledger:
 * - Pre-generation Step 2 state with "Generate Full Research Dossier" button
 * - Clicking generates & renders 6-section Institutional Tear-Sheet (Bottom Line banner,
 *   KPI grids, structured tables, Bull-vs-Bear columns, action bullets) + Scenario Matrix
 * - Interactive inline [1] citation pills inside structured table cells & bullets open CitationDrawer
 * - Switching to "Audit Proof & Raw Data" renders 7-dimension Evidence Math,
 *   Claim-by-Claim Verification Table, "Challenge" Evidence Chat event dispatch,
 *   5-Day Outcome Proof Receipt, and 4-tab Raw Data Locker
 * - Backward-compatible markdown fallback for older persisted dossiers without structured fields
 * - Step-1 locked preview when hasStage1Cards=false + HKD formatting for .HK tickers
 */

import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildDossierExecMemo,
  buildDossierNoteSummary,
  buildDossierScenarioMatrixMarkdown,
  buildDossierSectionMarkdown,
  buildDossierSectionTocItems,
  cleanDossierProse,
  estimateDossierReadMinutes,
  extractDossierScenarioAlertLevels,
  FullResearchDossierPanel,
} from "@/components/FullResearchDossierPanel";
import * as api from "@/lib/api";
import type { DossierScenario, DossierSection, TickerDossier } from "@/lib/api";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  isTickerPinned,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";

vi.mock("@/lib/api", () => ({
  fetchTickerDossier: vi.fn(),
  generateTickerDossier: vi.fn(),
}));

function renderPanel(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

function makeSampleDossier(overrides: Partial<TickerDossier> = {}): TickerDossier {
  return {
    id: 42,
    ticker: "NVDA",
    consensus_signal: "BULLISH",
    conviction: 3.75,
    evidence_score_pct: 92,
    executive_summary:
      "NVIDIA Corporation (NVDA) carries a **BULLISH** Stage-2 desk consensus across 4 desks with 92% audited evidence.",
    full_markdown: "# NVIDIA Corporation (NVDA) — Institutional Research Dossier\n\nFull markdown body.",
    sections: [
      {
        id: "executive-summary",
        title: "Executive Summary & Investment Thesis",
        summary: "Consensus balance and cross-horizon stance.",
        markdown:
          "Hyperscaler CoWoS-L allocation checks confirm durable GPU demand [1] while spot holds above SMA50 [2].",
        word_count: 280,
        key_takeaway:
          "NVIDIA Corporation (NVDA) screens BULLISH (2 Bull / 1 Neutral / 1 Bear) with a BUY house stance and $206.94 (+5.37% vs spot) EV.",
        metrics: [
          { label: "Desk Consensus", value: "BULLISH", sub: "2 Bull / 1 Neutral / 1 Bear", tone: "bull" },
          { label: "House Verdict", value: "BUY", sub: "4/5 · mixed agreement", tone: "bull" },
          { label: "Prob-Weighted EV", value: "$206.94", sub: "+5.37% vs spot", tone: "bull" },
          { label: "Audited Evidence", value: "92%", sub: "3/3 claims · 9.2/10", tone: "neutral" },
        ],
        tables: [
          {
            title: "Multi-Desk Verdict Ledger",
            columns: ["Desk", "Signal", "Conviction", "Evidence", "Core Thesis", "Key Catalyst", "Invalidation"],
            rows: [
              [
                "Supply Chain Analyst",
                "BULLISH",
                "5/5",
                "93%",
                "TSMC CoWoS-L allocation checks confirm durable GPU demand [1]",
                "Hyperscaler capex revisions up 14% YoY",
                "Break below 50-day SMA ($192.10)",
              ],
              [
                "Risk Analyst",
                "BEARISH",
                "3/5",
                "90%",
                "Export-control headlines cap upside asymmetry [3]",
                "Elevated 10Y Treasury yields",
                "Clarity on next-gen export licensing",
              ],
            ],
          },
        ],
        columns: [
          {
            title: "Bull Case Drivers",
            tone: "bull",
            items: [
              "Hyperscaler capex revisions up 14% YoY [1]",
              "Gross margins remain resilient above 70% [1]",
            ],
          },
          {
            title: "Key Bear / Invalidation Risks",
            tone: "bear",
            items: [
              "Export-control headlines and top-4 cloud concentration [3]",
              "Close below $190.00 invalidates short-term breakout [2]",
            ],
          },
        ],
        bullets: [
          {
            lead: "Pricing vs. Edge",
            detail: "Spot $196.40 (31.4x P/E, 3.18% earnings yield) prices baseline delivery with asymmetric catalyst upside.",
            citation_ids: [1, 2],
            tone: "neutral",
          },
          {
            lead: "Discipline Trigger",
            detail: "Defend hard stop at $190.00; latest 5d receipt delivered +4.30% (HIT).",
            citation_ids: [2],
            tone: "bear",
          },
        ],
      },
      {
        id: "business-supply-chain",
        title: "Business Model & Supply-Chain Deep Dive",
        summary: "Supply-chain dynamics and PageIndex MD&A excerpts.",
        markdown: "TSMC CoWoS-L wafer starts remain tightly booked into year-end [1].",
        word_count: 240,
        key_takeaway: "Supply Chain desk scores NVDA BULLISH (5/5) on tight CoWoS-L wafer allocation.",
        metrics: [
          { label: "Market Cap", value: "$4.82T", sub: "Spot $196.40", tone: "neutral" },
          { label: "Primary Filings", value: "1 PageIndex", sub: "SEC EDGAR MD&A", tone: "neutral" },
          { label: "Supply-Chain Nodes", value: "3 mapped", sub: "Upstream & downstream flow", tone: "neutral" },
        ],
        tables: [
          {
            title: "Supply-Chain & Ecosystem Ripple Matrix",
            columns: ["Entity / Node", "Impact Direction", "Transmission Mechanism", "Filing / Source"],
            rows: [
              ["TSM", "▲ TAILWIND", "CoWoS-L advanced packaging expansion drives wafer utilization [1]", "SEC 10-Q"],
            ],
          },
        ],
        bullets: [
          {
            lead: "Filing Verification",
            detail: "SEC 10-Q MD&A confirms consolidated gross margins held above 70%.",
            citation_ids: [1],
            tone: "bull",
          },
        ],
      },
      {
        id: "financial-valuation",
        title: "Financial Quality & Valuation Bridge",
        summary: "Trailing P/E sensitivity and gross margin durability.",
        markdown: "Consolidated gross margins stayed above 70% at 31.4x trailing earnings [1].",
        word_count: 250,
        key_takeaway: "At $196.40 (31.4x P/E / 3.18% earnings yield), upside beyond Base requires EPS delivery.",
        metrics: [
          { label: "Spot Price", value: "$196.40", sub: "Mkt Cap $4.82T", tone: "neutral" },
          { label: "Trailing P/E", value: "31.4x", sub: "Value desk: NEUTRAL", tone: "neutral" },
          { label: "Implied Earnings Yield", value: "3.18%", sub: "Inverse trailing multiple", tone: "gold" },
          { label: "1W Move", value: "-2.40%", sub: "vs SPY macro regime", tone: "bear" },
        ],
        tables: [
          {
            title: "Valuation & Quality Bridge",
            columns: ["Metric", "Current Reading", "Context / Anchor", "Verification Source"],
            rows: [
              ["Trailing P/E", "31.4x", "Bull 35.6x · Base 33.1x · Bear 28.6x", "SEC 10-Q [1]"],
            ],
          },
        ],
        bullets: [
          {
            lead: "Margin-of-Safety Risk",
            detail: "Gross margin compression below 68% pressures long-duration multiples.",
            citation_ids: [1, 3],
            tone: "bear",
          },
        ],
      },
      {
        id: "scenario-framework",
        title: "Bull / Base / Bear Scenario Framework",
        summary: "Probability-weighted valuation targets.",
        markdown: "Expected value remains positively skewed toward Bull breakout [2].",
        word_count: 220,
        key_takeaway: "Probability-weighted EV is $206.94 (+5.37%), positively skewed with 1.49x Bull-to-Bear asymmetry.",
        metrics: [
          { label: "Prob-Weighted EV", value: "$206.94", sub: "+5.37% vs spot", tone: "bull" },
          { label: "Bull Upside", value: "+13.41%", sub: "35% prob", tone: "bull" },
          { label: "Bear Downside", value: "-9.00%", sub: "20% prob", tone: "bear" },
          { label: "Asymmetry Ratio", value: "1.49x", sub: "Bull upside / Bear downside", tone: "bull" },
        ],
        tables: [
          {
            title: "Scenario Catalyst & Re-Rating Triggers",
            columns: ["Scenario", "Prob", "Target", "Return", "Primary Trigger", "Exit / Invalidation"],
            rows: [
              ["BULL", "35%", "$222.74", "+13.41%", "Breakout above $207.20 resistance [1]", "Failed breakout below $192.10"],
            ],
          },
        ],
        bullets: [
          {
            lead: "Upgrade Rule (Bull Path)",
            detail: "Press sizing on confirmed close above $207.20 paired with upward EPS revisions.",
            citation_ids: [1, 2],
            tone: "bull",
          },
        ],
      },
      {
        id: "technical-geometry",
        title: "Technical Regime, Positioning & Entry Geometry",
        summary: "SMA20/SMA50 spreads, RSI(14), and R:R.",
        markdown: "Spot $196.40 sits above 50-day SMA $192.10 with RSI(14) at 54.2 [2].",
        word_count: 230,
        key_takeaway: "NVDA trades in an uptrend (+2.24% vs 50d SMA, RSI 54.2) inside the $186.34–$207.20 box.",
        metrics: [
          { label: "Trend Regime", value: "UPTREND", sub: "Momentum desk: BULLISH", tone: "bull" },
          { label: "RSI (14)", value: "54.2", sub: "Balanced (48–62)", tone: "neutral" },
          { label: "Distance to 50d SMA", value: "+2.24%", sub: "50d SMA at $192.10", tone: "bull" },
          { label: "Spot R:R to Resistance", value: "1.69:1", sub: "+5.5% upside / -3.3% stop", tone: "bull" },
        ],
        tables: [
          {
            title: "Key Price Levels & Execution Map",
            columns: ["Level", "Price", "% vs Spot", "Role / Action"],
            rows: [
              ["Overhead Resistance", "$207.20", "+5.50%", "Breakout confirmation [2]"],
              ["Hard Invalidation", "$190.00", "-3.26%", "Thesis stop trigger [2]"],
            ],
          },
        ],
        bullets: [
          {
            lead: "Hard Stop Discipline",
            detail: "Enforce strict exit below $190.00 support shelf.",
            citation_ids: [2],
            tone: "bear",
          },
        ],
      },
      {
        id: "premortem-risks",
        title: "Pre-Mortem, Adversarial Risks & Catalyst Watchlist",
        summary: "Failure modes and desk invalidation triggers.",
        markdown: "Export licensing curbs and hyperscaler capex moderation are key failure paths [3].",
        word_count: 260,
        key_takeaway: "Thesis fails within 1–4 weeks if NVDA loses $190.00 support alongside gross-margin compression.",
        metrics: [
          { label: "Verified Claims", value: "3/3", sub: "Cross-checked telemetry", tone: "neutral" },
          { label: "Evidence Math", value: "9.16/10", sub: "92% audited score", tone: "neutral" },
          { label: "Source Diversity", value: "3 domains", sub: "3 grounded sources", tone: "neutral" },
          { label: "5d Realized Proof", value: "+4.30% (HIT)", sub: "Alpha +3.15% vs SPY", tone: "bull" },
        ],
        tables: [
          {
            title: "Pre-Mortem Failure Modes Register",
            columns: ["Risk Vector", "Early Warning Signal", "Invalidation Threshold", "Desk Source"],
            rows: [
              ["Macro / Rates Headwind", "Elevated 10Y yields tighten multiples [3]", "Weekly close below $190.00", "Risk & Macro Desk"],
            ],
          },
        ],
        bullets: [
          {
            lead: "Quarterly Filing Audit",
            detail: "Re-verify baseline claims against upcoming SEC 10-Q disclosures.",
            citation_ids: [1],
            tone: "neutral",
          },
        ],
      },
    ],
    scenarios: [
      {
        case: "Bull",
        probability_pct: 35,
        target_price: 222.74,
        expected_return_pct: 13.41,
        trigger: "Sustained breakout above $207.20 resistance on CoWoS upside.",
        invalidation: "Failed breakout back below $192.10 SMA50.",
      },
      {
        case: "Base",
        probability_pct: 45,
        target_price: 207.2,
        expected_return_pct: 5.5,
        trigger: "In-line quarterly delivery within 31.4x P/E regime.",
        invalidation: "Weekly close below $190.00 support.",
      },
      {
        case: "Bear",
        probability_pct: 20,
        target_price: 178.72,
        expected_return_pct: -9.0,
        trigger: "Breakdown beneath $186.34 support on export curbs.",
        invalidation: "High-volume reclaim above $207.20 resistance.",
      },
    ],
    audit_claims: [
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
        source: "Yahoo Finance OHLCV / Technicals",
        status: "VERIFIED",
      },
      {
        claim: "NVDA RSI(14)",
        claimed_value: "54.2",
        observed_value: "54.2",
        delta: "0.0 pts",
        tolerance_rule: "±0.5 RSI",
        source: "Technical Snapshot (14-day Wilder)",
        status: "VERIFIED",
      },
    ],
    evidence_math: [
      { key: "news_coverage", label: "News Coverage", earned: 2.3, max: 2.5, note: "4 specialist desks" },
      { key: "price_data", label: "Price Data Quality", earned: 2.0, max: 2.0, note: "Live OHLCV verified" },
      { key: "technicals", label: "Technical Indicators", earned: 1.0, max: 1.0, note: "SMA20/SMA50/RSI verified" },
      { key: "filings", label: "Primary Filings (SEC / HKEX)", earned: 0.5, max: 0.5, note: "SEC 10-Q anchored" },
      { key: "macro_data", label: "Macro & Benchmark Data", earned: 0.88, max: 1.0, note: "FRED DGS10 attached" },
      { key: "source_diversity", label: "Source Diversity", earned: 0.88, max: 1.0, note: "4 provenance domains" },
      { key: "validation", label: "Claim & Reasoning Validation", earned: 1.6, max: 2.0, note: "4/4 passed gates" },
    ],
    raw_data_locker: {
      prices: [
        {
          ticker: "NVDA",
          price: 196.4,
          pe_ratio: 31.4,
          market_cap: 4.82e12,
          change_1w_pct: -2.4,
          currency: "USD",
        },
      ],
      technicals: [
        {
          ticker: "NVDA",
          current_price: 196.4,
          sma_20: 194.83,
          sma_50: 192.1,
          support_level: 186.34,
          resistance_level: 207.2,
          rsi_14: 54.2,
        },
      ],
      filings: [
        {
          citation_index: 1,
          title: "NVDA Form 10-Q (SEC EDGAR)",
          domain: "sec.gov",
          url: "https://www.sec.gov/edgar/browse/?ticker=NVDA",
          section_path: "Part I > Item 2 — MD&A > Data Center Segment",
          page_number: 14,
          quote: "Data Center revenue expanded on Blackwell rack ramp while gross margins held above 70%.",
        },
      ],
      news_macro: [
        {
          citation_index: 2,
          title: "NVDA Market & Institutional Flow Update",
          domain: "finance.yahoo.com",
          url: "https://finance.yahoo.com/quote/NVDA",
          quote: "NVDA trading at $196.40 vs 50-day SMA $192.10.",
        },
        {
          citation_index: 3,
          title: "FRED 10-Year Treasury Yield (DGS10)",
          domain: "fred.stlouisfed.org",
          url: "https://fred.stlouisfed.org/series/DGS10",
          quote: "Benchmark SPY 5d move +1.15%.",
        },
      ],
    },
    outcome_receipt: {
      published_at: "2026-06-11T10:00:00Z",
      entry_price: 196.4,
      exit_price: 204.85,
      actual_change_pct: 4.3,
      benchmark_ticker: "SPY",
      benchmark_change_pct: 1.15,
      excess_return_pct: 3.15,
      correct: true,
      horizon_days: 5,
      zero_lookahead_cutoff: "2026-06-11T10:00:00Z",
    },
    sources: [
      {
        id: "src-nvda-filing",
        url: "https://www.sec.gov/edgar/browse/?ticker=NVDA",
        title: "NVDA Form 10-Q (SEC EDGAR)",
        domain: "sec.gov",
        source_type: "sec_filing",
        section_path: "Part I > Item 2 — MD&A > Data Center Segment",
        page_number: 14,
        quote: "Data Center revenue expanded on Blackwell rack ramp while gross margins held above 70%.",
        retrieval_method: "page_index",
        verified: true,
      },
      {
        id: "src-nvda-market",
        url: "https://finance.yahoo.com/quote/NVDA",
        title: "NVDA Market & Institutional Flow Update",
        domain: "finance.yahoo.com",
        source_type: "web_news",
        quote: "NVDA trading at $196.40 vs 50-day SMA $192.10.",
        retrieval_method: "hybrid_rrf",
        verified: true,
      },
      {
        id: "src-nvda-macro",
        url: "https://fred.stlouisfed.org/series/DGS10",
        title: "FRED 10-Year Treasury Yield (DGS10)",
        domain: "fred.stlouisfed.org",
        source_type: "fred_macro",
        quote: "Benchmark SPY 5d move +1.15%.",
        retrieval_method: "live_snapshot",
        verified: true,
      },
    ],
    source_card_ids: [101, 102, 103, 104],
    model_used: "deterministic-stage2-synthesis",
    generated_at: "2026-06-15T12:00:00Z",
    ...overrides,
  };
}

describe("FullResearchDossierPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearTickerNotes();
    clearAllLevelAlerts();
    clearPinnedTickers();
  });

  afterEach(() => {
    clearTickerNotes();
    clearAllLevelAlerts();
    clearPinnedTickers();
    cleanup();
  });

  it("shows locked Stage-2 preview without fetching when Step 1 has no cards yet", () => {
    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards={false} />);

    expect(screen.getByText(/Awaiting Step 1 Cards/i)).toBeInTheDocument();
    expect(api.fetchTickerDossier).not.toHaveBeenCalled();
  });

  it("renders pre-generation CTA, generates 6-section dossier, and opens Audit Proof & Raw Data with Challenge dispatch", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(null);
    vi.mocked(api.generateTickerDossier).mockResolvedValueOnce(makeSampleDossier());

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    // 1. Pre-generation state displays the explicit Stage 2 CTA
    const genBtn = await screen.findByRole("button", {
      name: /Generate Full Research Dossier/i,
    });
    expect(genBtn).toBeInTheDocument();
    expect(api.fetchTickerDossier).toHaveBeenCalledWith("NVDA");

    // 2. Clicking calls generateTickerDossier("NVDA") and transitions to Full Research Report
    fireEvent.click(genBtn);
    await waitFor(() => {
      expect(api.generateTickerDossier).toHaveBeenCalledWith("NVDA");
    });

    // Verify header, action bar, and all 6 sections rendered
    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Regenerate/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Copy Dossier/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Download \.md/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Print \/ PDF/i })).toBeInTheDocument();

    // Crisp Executive Bottom Line strip & headline KPI pills
    expect(screen.getByText(/Executive Bottom Line/i)).toBeInTheDocument();

    // Bull / Base / Bear Scenario Matrix table
    expect(screen.getByText(/Bull \/ Base \/ Bear Scenario Matrix/i)).toBeInTheDocument();
    expect(screen.getAllByText("$222.74").length).toBeGreaterThan(0);
    expect(screen.getAllByText("$207.20").length).toBeGreaterThan(0);
    expect(screen.getAllByText("$178.72").length).toBeGreaterThan(0);

    // All 6 section headings & structured Tear-Sheet components present
    expect(screen.getByText("Executive Summary & Investment Thesis")).toBeInTheDocument();
    expect(screen.getByText("Business Model & Supply-Chain Deep Dive")).toBeInTheDocument();
    expect(screen.getByText("Financial Quality & Valuation Bridge")).toBeInTheDocument();
    expect(screen.getByText("Bull / Base / Bear Scenario Framework")).toBeInTheDocument();
    expect(screen.getByText("Technical Regime, Positioning & Entry Geometry")).toBeInTheDocument();
    expect(screen.getByText("Pre-Mortem, Adversarial Risks & Catalyst Watchlist")).toBeInTheDocument();

    // Structured tables, KPI grids, and Bull-vs-Bear comparison columns
    expect(screen.getByText("Multi-Desk Verdict Ledger")).toBeInTheDocument();
    expect(screen.getByText("Supply-Chain & Ecosystem Ripple Matrix")).toBeInTheDocument();
    expect(screen.getByText("Valuation & Quality Bridge")).toBeInTheDocument();
    expect(screen.getByText("Scenario Catalyst & Re-Rating Triggers")).toBeInTheDocument();
    expect(screen.getByText("Key Price Levels & Execution Map")).toBeInTheDocument();
    expect(screen.getByText("Pre-Mortem Failure Modes Register")).toBeInTheDocument();
    expect(screen.getByText("Bull Case Drivers")).toBeInTheDocument();
    expect(screen.getByText("Key Bear / Invalidation Risks")).toBeInTheDocument();
    expect(screen.getByText("Desk Consensus")).toBeInTheDocument();
    expect(screen.getByText("Implied Earnings Yield")).toBeInTheDocument();
    expect(screen.getByText("Asymmetry Ratio")).toBeInTheDocument();

    // Clicking an inline citation pill [1] inside structured table cell opens CitationDrawer with SEC 10-Q provenance
    const ledgerHeading = screen.getByText("Multi-Desk Verdict Ledger");
    const ledgerContainer = ledgerHeading.parentElement?.parentElement;
    expect(ledgerContainer).toBeTruthy();
    const tableCiteButtons = within(ledgerContainer as HTMLElement).getAllByRole("button", {
      name: /\[1\]/,
    });
    expect(tableCiteButtons.length).toBeGreaterThan(0);
    fireEvent.click(tableCiteButtons[0]);
    const drawerTitles = await screen.findAllByText(/NVDA Form 10-Q \(SEC EDGAR\)/i);
    expect(drawerTitles.length).toBeGreaterThan(0);

    // Close CitationDrawer via its close button before verifying bullet citations & switching tabs
    fireEvent.click(screen.getByRole("button", { name: /Close provenance drawer/i }));

    // Also verify clickable [1] citation chip on structured bullet opens CitationDrawer
    const bulletLead = screen.getByText(/Pricing vs\. Edge:/i);
    const bulletItem = bulletLead.closest("li");
    expect(bulletItem).toBeTruthy();
    const bulletCite = within(bulletItem as HTMLElement).getByRole("button", { name: /\[1\]/ });
    fireEvent.click(bulletCite);
    expect((await screen.findAllByText(/NVDA Form 10-Q \(SEC EDGAR\)/i)).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /Close provenance drawer/i }));

    // 3. Switch to "Audit Proof & Raw Data" tab
    const auditTab = screen.getByRole("tab", { name: /Audit Proof & Raw Data/i });
    fireEvent.click(auditTab);
    const auditPanel = screen.getByRole("tabpanel", {
      name: /Audit Proof and Raw Data/i,
    });

    // 7-Dimension Evidence Score Math formula & rows
    const formulaBox = await screen.findByTestId("evidence-math-formula");
    expect(formulaBox.textContent).toContain("News 2.30/2.5");
    expect(formulaBox.textContent).toContain("Price 2.00/2.0");
    expect(formulaBox.textContent).toContain("92%");
    expect(screen.getByText("Claim & Reasoning Validation")).toBeInTheDocument();

    // Claim-by-Claim Verification Table
    expect(screen.getByText("Claim-by-Claim Verification Table")).toBeInTheDocument();
    expect(screen.getByText("NVDA Spot Price")).toBeInTheDocument();
    expect(screen.getByText("NVDA 50-day SMA")).toBeInTheDocument();
    expect(screen.getByText("NVDA RSI(14)")).toBeInTheDocument();

    // 1-click "Challenge" button dispatches openEvidenceChat({ ticker: "NVDA" })
    const dispatched: OpenEvidenceChatDetail[] = [];
    const listener = (evt: Event) => {
      dispatched.push((evt as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    const challengeButtons = screen.getAllByRole("button", { name: /Challenge/i });
    expect(challengeButtons.length).toBe(3);
    fireEvent.click(challengeButtons[0]);
    window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    expect(dispatched).toEqual([{ ticker: "NVDA" }]);

    // 5-Day Outcome Proof Receipt
    expect(screen.getByText(/Zero-Lookahead Verified/i)).toBeInTheDocument();
    expect(screen.getByText("+4.30%")).toBeInTheDocument();
    expect(screen.getByText("+3.15%")).toBeInTheDocument();

    // Raw Data Locker mini-tabs switch cleanly
    expect(screen.getByText(/Exact Stage-1 Telemetry & Source Snapshots/i)).toBeInTheDocument();
    expect(screen.getByText("$4.82T")).toBeInTheDocument();

    const lockerTabs = screen.getByRole("tablist", { name: /Raw Data Locker categories/i });
    fireEvent.click(within(lockerTabs).getByRole("tab", { name: /Technicals/i }));
    expect(screen.getByText("$194.83")).toBeInTheDocument();

    fireEvent.click(within(lockerTabs).getByRole("tab", { name: /Filing MD&A Quotes/i }));
    expect(
      within(auditPanel).getByText(
        /Data Center revenue expanded on Blackwell rack ramp/i,
      ),
    ).toBeInTheDocument();

    fireEvent.click(within(lockerTabs).getByRole("tab", { name: /News & Macro/i }));
    expect(
      within(auditPanel).getByText(/FRED 10-Year Treasury Yield/i),
    ).toBeInTheDocument();
  });

  it("renders HK$ currency for Hong Kong tickers and honest pending notice when outcome_receipt is null", async () => {
    const hkDossier = makeSampleDossier({
      ticker: "0700.HK",
      scenarios: [
        {
          case: "Bull",
          probability_pct: 35,
          target_price: 440.8,
          expected_return_pct: 13.49,
          trigger: "Gaming and WeChat ads beat.",
          invalidation: "Close below HK$374.20.",
        },
        {
          case: "Base",
          probability_pct: 45,
          target_price: 409.76,
          expected_return_pct: 5.5,
          trigger: "Steady HK$100B buyback pace.",
          invalidation: "Close below HK$372.00.",
        },
        {
          case: "Bear",
          probability_pct: 20,
          target_price: 350.2,
          expected_return_pct: -9.84,
          trigger: "Macro consumer contraction.",
          invalidation: "Reclaim HK$410.",
        },
      ],
      raw_data_locker: {
        prices: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
        technicals: [],
        filings: [],
        news_macro: [],
      },
      outcome_receipt: null,
    });
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(hkDossier);

    renderPanel(<FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />);

    expect(
      await screen.findByText(/0700\.HK Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText("HK$440.80").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("tab", { name: /Audit Proof & Raw Data/i }));
    expect(
      await screen.findByText(/No 5-trading-day prediction outcome has matured/i),
    ).toBeInTheDocument();
  });

  it("falls back cleanly to markdown rendering for legacy persisted dossiers without structured fields", async () => {
    const legacyDossier = makeSampleDossier({
      sections: [
        {
          id: "executive-summary",
          title: "Executive Summary & Investment Thesis",
          summary: "Legacy prose section.",
          markdown: "Legacy markdown body with clickable primary filing reference [1].",
          word_count: 10,
        },
      ],
    });
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(legacyDossier);

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    expect(
      await screen.findByText(/Legacy markdown body with clickable primary filing reference/i),
    ).toBeInTheDocument();
    const legacyCite = screen.getByRole("button", { name: /\[1\]/ });
    fireEvent.click(legacyCite);
    expect((await screen.findAllByText(/NVDA Form 10-Q \(SEC EDGAR\)/i)).length).toBeGreaterThan(0);
  });

  it("renders responsive stacked Scenario Cards alongside desktop table and scrolls from Section 05 to Trade Plan", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeSampleDossier());

    const scrollSpy = vi.fn();
    const tradePlanAnchor = document.createElement("section");
    tradePlanAnchor.id = "trade-discipline-planner";
    tradePlanAnchor.scrollIntoView = scrollSpy;
    document.body.appendChild(tradePlanAnchor);

    try {
      renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

      expect(
        await screen.findByText(/NVDA Institutional Initiation Dossier/i),
      ).toBeInTheDocument();

      // Responsive Scenario Matrix: mobile stacked cards (sm:hidden) + desktop table (hidden sm:block)
      const mobileCards = screen.getByTestId("scenario-matrix-mobile-cards");
      expect(mobileCards.className).toContain("sm:hidden");
      const desktopTable = screen.getByTestId("scenario-matrix-desktop-table");
      expect(desktopTable.className).toContain("hidden");
      expect(desktopTable.className).toContain("sm:block");

      const bullCard = within(mobileCards).getByTestId("scenario-card-bull");
      expect(bullCard).toHaveTextContent("Bull");
      expect(bullCard).toHaveTextContent("35%");
      expect(bullCard).toHaveTextContent("$222.74");
      expect(bullCard).toHaveTextContent("+13.41%");
      expect(bullCard).toHaveTextContent(/Sustained breakout above \$207\.20/i);
      expect(bullCard).toHaveTextContent(/Failed breakout back below \$192\.10/i);

      expect(within(mobileCards).getByTestId("scenario-card-base")).toBeInTheDocument();
      expect(within(mobileCards).getByTestId("scenario-card-bear")).toBeInTheDocument();

      // Section 05 (Technicals) includes 1-click "Jump to Trade Plan ↑" smooth-scroll link
      const techSection = document.getElementById("dossier-section-technical-geometry");
      expect(techSection).toBeTruthy();
      const jumpBtn = within(techSection as HTMLElement).getByRole("button", {
        name: /Jump to Trade Plan/i,
      });
      fireEvent.click(jumpBtn);
      expect(scrollSpy).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    } finally {
      document.body.removeChild(tradePlanAnchor);
    }
  });

  it("renders the print-only institutional masthead, marks blocks with al-print-block, and hides interactive controls via print:hidden", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeSampleDossier());

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();

    // Print-only Goldman-style institutional masthead
    const masthead = screen.getByTestId("dossier-print-masthead");
    expect(masthead.className).toContain("hidden");
    expect(masthead.className).toContain("print:flex");
    expect(masthead.className).toContain("border-b-2");
    expect(masthead.className).toContain("border-neutral-900");
    expect(masthead).toHaveTextContent("MARKETPULSE INSTITUTIONAL TEAR-SHEET · NVDA");
    expect(masthead).toHaveTextContent(
      "Audited Evidence 92% · Consensus BULLISH · Generated 2026-06-15",
    );

    // Interactive action bar buttons carry print:hidden
    for (const label of [/Regenerate/i, /Copy Dossier/i, /Download \.md/i, /Print \/ PDF/i]) {
      const btn = screen.getByRole("button", { name: label });
      expect(btn.className).toContain("print:hidden");
    }

    // Section jump pills & Jump to Trade Plan button carry print:hidden
    const jumpNav = screen.getByRole("navigation", { name: /Dossier sections/i });
    expect(jumpNav.className).toContain("print:hidden");
    for (const pill of within(jumpNav).getAllByRole("button")) {
      expect(pill.className).toContain("print:hidden");
    }

    const techSection = document.getElementById("dossier-section-technical-geometry");
    expect(techSection).toBeTruthy();
    expect(techSection?.className).toContain("al-print-block");
    const jumpToTradeBtn = within(techSection as HTMLElement).getByRole("button", {
      name: /Jump to Trade Plan/i,
    });
    expect(jumpToTradeBtn.className).toContain("print:hidden");

    // Tear-sheet tables carry al-print-block so PDF pages never split mid-table awkwardly
    const ledgerHeading = screen.getByText("Multi-Desk Verdict Ledger");
    const ledgerContainer = ledgerHeading.parentElement?.parentElement;
    expect(ledgerContainer?.className).toContain("al-print-block");

    // Audit Proof Challenge buttons carry print:hidden
    fireEvent.click(screen.getByRole("tab", { name: /Audit Proof & Raw Data/i }));
    const challengeButtons = await screen.findAllByRole("button", { name: /Challenge/i });
    expect(challengeButtons.length).toBe(3);
    for (const btn of challengeButtons) {
      expect(btn.className).toContain("print:hidden");
    }
  });

  it("copies a structured zero-prose 60s Executive Memo on click, flips to Memo copied for 2s, and hides in print", async () => {
    const sample = makeSampleDossier();
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(sample);

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const { unmount } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();

    const execMemoBtn = screen.getByTestId("dossier-copy-exec-memo");
    expect(execMemoBtn).toHaveTextContent(/Copy Exec Memo/i);
    expect(execMemoBtn.className).toContain("al-chip-btn");
    expect(execMemoBtn.className).toContain("print:hidden");

    fireEvent.click(execMemoBtn);

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByTestId("dossier-copy-exec-memo")).toHaveTextContent(
      /Memo copied/i,
    );

    const copiedText = String(writeTextMock.mock.calls[0]?.[0] ?? "");
    // Header & Verdict/Valuation
    expect(copiedText).toContain(
      "NVDA (NVIDIA Corporation) · MarketPulse Institutional Tear-Sheet",
    );
    expect(copiedText).toContain(
      "Consensus: BULLISH · EV: $206.94 (+5.37%) · Evidence: 92%",
    );
    // Compact Scenario Matrix rows
    expect(copiedText).toContain("## Scenario Matrix");
    expect(copiedText).toContain(
      "| Bull | 35% | $222.74 | +13.41% | Failed breakout back below $192.10 SMA50. |",
    );
    expect(copiedText).toContain(
      "| Base | 45% | $207.20 | +5.50% | Weekly close below $190.00 support. |",
    );
    expect(copiedText).toContain(
      "| Bear | 20% | $178.72 | -9.00% | High-volume reclaim above $207.20 resistance. |",
    );
    // Top 3 Key Takeaways (structured, zero full-markdown prose wall)
    expect(copiedText).toContain("## Top 3 Key Takeaways");
    expect(copiedText).toContain(
      "NVIDIA Corporation (NVDA) screens BULLISH (2 Bull / 1 Neutral / 1 Bear)",
    );
    expect(copiedText).toContain(
      "Supply Chain desk scores NVDA BULLISH (5/5) on tight CoWoS-L wafer allocation.",
    );
    expect(copiedText).toContain(
      "At $196.40 (31.4x P/E / 3.18% earnings yield), upside beyond Base requires EPS delivery.",
    );
    expect(copiedText).not.toContain("Full markdown body.");
    // Hard Invalidation Stop & Primary Risk
    expect(copiedText).toContain("## Risk & Invalidation");
    expect(copiedText).toContain("**Hard Invalidation Stop:** $190.00 (-3.26%) — Thesis stop trigger");
    expect(copiedText).toContain(
      "**Primary Risk:** Thesis fails within 1–4 weeks if NVDA loses $190.00 support alongside gross-margin compression.",
    );

    // Pure helper matches clipboard output deterministically
    expect(buildDossierExecMemo(sample)).toBe(copiedText);

    // Unmounting while the 2s copied timer is pending should clean up cleanly with no warnings
    unmount();
  });

  it("cleans runaway trailing periods ('beyond the current range....', '..', '….') in Executive Bottom Line and cached dossier prose", async () => {
    expect(cleanDossierProse("Momentum extends beyond the current range....")).toBe(
      "Momentum extends beyond the current range…",
    );
    expect(cleanDossierProse("Range breakout.. Watch close…. Verified!.")).toBe(
      "Range breakout. Watch close… Verified!",
    );

    const dirtyCachedDossier = makeSampleDossier({
      executive_summary:
        "NVIDIA Corporation (NVDA) carries a **BULLISH** consensus with upside extending beyond the current range....",
      sections: [
        {
          ...makeSampleDossier().sections[0],
          key_takeaway:
            "Desk consensus points beyond the current range…. while holding $192.10 support..",
          bullets: [
            {
              lead: "Range Breakout",
              detail: "Momentum push extends beyond the current range....",
              citation_ids: [1],
              tone: "bull",
            },
          ],
        },
      ],
      scenarios: [
        {
          case: "Bull",
          probability_pct: 35,
          target_price: 222.74,
          expected_return_pct: 13.41,
          trigger: "Sustained expansion beyond the current range....",
          invalidation: "Failed breakout back below $192.10..",
        },
      ],
    });
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(dirtyCachedDossier);

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const execLine = await screen.findByTestId("dossier-executive-bottom-line");
    expect(execLine.className).not.toContain("line-clamp-2");
    expect(execLine.textContent).toContain("beyond the current range…");
    expect(execLine.textContent).not.toContain("....");
    expect(execLine.textContent).not.toContain("..");
    expect(execLine.textContent).not.toContain("….");

    const reportPanel = screen.getByRole("tabpanel", { name: /Full Research Report/i });
    expect(reportPanel.textContent).not.toContain("....");
    expect(reportPanel.textContent).not.toContain("..");
    expect(reportPanel.textContent).not.toContain("….");

    const memo = buildDossierExecMemo(dirtyCachedDossier);
    expect(memo).not.toContain("....");
    expect(memo).not.toContain("..");
    expect(memo).not.toContain("….");
  });

  it("renders 1-click Trade Plan → bridge link in the Dossier header toolbar with print:hidden and smooth-scrolls to #trade-discipline-planner", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeSampleDossier());

    const scrollSpy = vi.fn();
    const tradePlanAnchor = document.createElement("section");
    tradePlanAnchor.id = "trade-discipline-planner";
    tradePlanAnchor.scrollIntoView = scrollSpy;
    document.body.appendChild(tradePlanAnchor);

    try {
      renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

      expect(
        await screen.findByText(/NVDA Institutional Initiation Dossier/i),
      ).toBeInTheDocument();

      const tradePlanBtn = screen.getByTestId("dossier-open-trade-plan-btn");
      expect(tradePlanBtn).toHaveAttribute("href", "#trade-discipline-planner");
      expect(tradePlanBtn).toHaveTextContent("Trade Plan →");
      expect(tradePlanBtn.className).toContain("al-chip-btn");
      expect(tradePlanBtn.className).toContain("print:hidden");

      fireEvent.click(tradePlanBtn);
      expect(scrollSpy).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "start",
      });
    } finally {
      document.body.removeChild(tradePlanAnchor);
    }
  });

  it("buildDossierSectionMarkdown formats KPIs, bullets, columns, escaped pipe tables, and legacy fallback with zero [SOURCE: ...] leaks", () => {
    const noisySection: DossierSection = {
      id: "valuation-scenarios",
      title: "**Valuation & Scenarios** [SOURCE: SEC 10-Q]",
      summary: "Summary fallback should not leak into structured output.",
      markdown: "Raw markdown fallback should not leak when structured fields exist.",
      word_count: 250,
      key_takeaway:
        "NVDA carries **asymmetric** upside [SOURCE: Yahoo Finance] beyond the current range....",
      metrics: [
        {
          label: "Prob-Weighted EV [SOURCE: Model]",
          value: "$206.94",
          sub: "+5.37% vs spot [SOURCE: Yahoo]",
          tone: "bull",
        },
        {
          label: "Trailing P/E",
          value: "31.4x",
          tone: "neutral",
        },
      ],
      tables: [
        {
          title: "Valuation & Multiple | Peer Anchor [SOURCE: Bloomberg]",
          columns: ["Metric | Basis", "Current", "Context [SOURCE: SEC]"],
          rows: [
            [
              "**P/E | EV/EBITDA**",
              "31.4x | 24.1x [SOURCE: SEC 10-Q]",
              "Bull 35.6x | Bear 28.6x [SOURCE: Desk]",
            ],
            [
              "SK",
              "Hynix HBM3E lead-time tight [SOURCE: TrendForce]",
              "CoWoS-L **supply** constrained",
            ],
          ],
        },
      ],
      columns: [
        {
          title: "Bull Case Drivers [SOURCE: Desk]",
          tone: "bull",
          items: [
            "**Hyperscaler** capex revisions up 14% YoY [SOURCE: Earnings Call]",
            "Gross margins remain resilient above 70% [1]",
          ],
        },
        {
          title: "Key Bear Risks",
          tone: "bear",
          items: ["Export-control headlines cap upside [SOURCE: Reuters]"],
        },
      ],
      bullets: [
        {
          lead: "Discipline Trigger:",
          detail: "Defend **hard stop** at $190.00 [SOURCE: Technicals]....",
          citation_ids: [2],
          tone: "bear",
        },
      ],
    };

    const md = buildDossierSectionMarkdown("nvda", noisySection, 2);

    expect(md).toContain("## NVDA — Section 03: Valuation & Scenarios");
    expect(md).toContain(
      "**Bottom Line:** NVDA carries asymmetric upside beyond the current range…",
    );
    expect(md).toContain("- **Prob-Weighted EV:** $206.94 (+5.37% vs spot)");
    expect(md).toContain("- **Trailing P/E:** 31.4x");
    expect(md).toContain("### Valuation & Multiple | Peer Anchor");
    expect(md).toContain("| Metric \\| Basis | Current | Context |");
    expect(md).toContain("| --- | --- | --- |");
    expect(md).toContain(
      "| P/E \\| EV/EBITDA | 31.4x \\| 24.1x | Bull 35.6x \\| Bear 28.6x |",
    );
    expect(md).toContain("| SK Hynix | HBM3E lead-time tight | CoWoS-L supply constrained |");
    expect(md).toContain("### Bull Case Drivers");
    expect(md).toContain("- Hyperscaler capex revisions up 14% YoY");
    expect(md).toContain("- Gross margins remain resilient above 70% [1]");
    expect(md).toContain("### Key Bear Risks");
    expect(md).toContain("- Export-control headlines cap upside");
    expect(md).toContain("- **Discipline Trigger:** Defend hard stop at $190.00…");
    expect(md).toContain(
      "> Excerpt from MarketPulse Stage-2 Institutional Initiation Dossier · Not financial advice.",
    );
    expect(md).not.toMatch(/\[SOURCE:/i);
    expect(md).not.toContain("....");
    expect(md).not.toContain("Raw markdown fallback");

    // Legacy section without structured fields falls back cleanly to body lines
    const legacySection: DossierSection & { body?: string } = {
      id: "legacy-thesis",
      title: "Legacy Thesis",
      summary: "Legacy summary",
      markdown: "",
      body: "First **paragraph** with citation [SOURCE: SEC 10-Q].\n\n* Bullet one [SOURCE: Reuters]\n- Bullet two....",
      word_count: 14,
    };
    const legacyMd = buildDossierSectionMarkdown("0700.hk", legacySection, 0);
    expect(legacyMd).toContain("## 0700.HK — Section 01: Legacy Thesis");
    expect(legacyMd).toContain("First paragraph with citation.");
    expect(legacyMd).toContain("- Bullet one");
    expect(legacyMd).toContain("- Bullet two…");
    expect(legacyMd).toContain(
      "> Excerpt from MarketPulse Stage-2 Institutional Initiation Dossier · Not financial advice.",
    );
    expect(legacyMd).not.toMatch(/\[SOURCE:/i);
  });

  it("renders per-section print:hidden Copy Section buttons, flips ONLY the clicked section to emerald ✓ Copied for 2s, and handles clipboard rejection fallback cleanly", async () => {
    const sample = makeSampleDossier();
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(sample);

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const originalExecCommand = Object.getOwnPropertyDescriptor(
      document,
      "execCommand",
    );

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const execCommandMock = vi.fn().mockReturnValue(true);

    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });
    Object.defineProperty(document, "execCommand", {
      value: execCommandMock,
      configurable: true,
    });

    try {
      const { unmount } = renderPanel(
        <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
      );

      expect(
        await screen.findByText(/NVDA Institutional Initiation Dossier/i),
      ).toBeInTheDocument();

      // Every structured section renders its own print:hidden Copy Section chip button
      for (const sec of sample.sections) {
        const copyBtn = screen.getByTestId(`dossier-copy-section-${sec.id}`);
        expect(copyBtn).toHaveTextContent("Copy Section");
        expect(copyBtn.className).toContain("al-chip-btn");
        expect(copyBtn.className).toContain("print:hidden");
      }

      const sec1Btn = screen.getByTestId("dossier-copy-section-executive-summary");
      const sec2Btn = screen.getByTestId("dossier-copy-section-business-supply-chain");
      const sec3Btn = screen.getByTestId("dossier-copy-section-financial-valuation");

      // Section header row wraps cleanly for mobile 390px zero horizontal overflow
      const sec1Article = document.getElementById("dossier-section-executive-summary");
      const sec1Header = sec1Article?.firstElementChild as HTMLElement | null;
      expect(sec1Header?.className).toContain("flex-wrap");
      expect(sec1Header?.className).toContain("min-w-0");
      expect(sec1Header?.className).toContain("max-w-full");

      // Clicking Section 01 copies Section 01 Markdown and flips ONLY Section 01 to emerald ✓ Copied
      fireEvent.click(sec1Btn);

      await waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledTimes(1);
        expect(sec1Btn).toHaveTextContent("✓ Copied");
      });

      expect(sec1Btn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(sec1Btn.style.color).toBe("var(--al-green-fg)");
      expect(sec2Btn).toHaveTextContent("Copy Section");
      expect(sec2Btn.style.backgroundColor).not.toBe("var(--al-green-bg)");

      const expectedSec1Md = buildDossierSectionMarkdown("NVDA", sample.sections[0], 0);
      expect(writeTextMock).toHaveBeenCalledWith(expectedSec1Md);

      // Clipboard rejection triggers focused-textarea execCommand fallback cleanly on Section 02
      writeTextMock.mockRejectedValueOnce(new Error("NotAllowedError"));
      fireEvent.click(sec2Btn);

      await waitFor(() => {
        expect(sec2Btn).toHaveTextContent("✓ Copied");
      });

      expect(execCommandMock).toHaveBeenCalledWith("copy");
      expect(sec2Btn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(sec2Btn.style.color).toBe("var(--al-green-fg)");
      expect(sec1Btn).toHaveTextContent("Copy Section");

      // Even when both navigator.clipboard and document.execCommand fail (headless Chromium),
      // the focused-textarea fallback completes without throwing and confirms emerald ✓ Copied
      writeTextMock.mockRejectedValueOnce(new Error("NotAllowedError"));
      execCommandMock.mockReturnValue(false);

      vi.useFakeTimers();
      try {
        fireEvent.click(sec3Btn);
        await act(async () => {
          await Promise.resolve();
          await Promise.resolve();
        });
        expect(sec3Btn).toHaveTextContent("✓ Copied");
        expect(sec3Btn.style.backgroundColor).toBe("var(--al-green-bg)");
        expect(sec3Btn.style.color).toBe("var(--al-green-fg)");
        expect(sec2Btn).toHaveTextContent("Copy Section");

        // Automatically reverts after 2000ms
        act(() => {
          vi.advanceTimersByTime(2000);
        });
        expect(sec3Btn).toHaveTextContent("Copy Section");
        expect(sec3Btn.style.backgroundColor).not.toBe("var(--al-green-bg)");
      } finally {
        vi.useRealTimers();
      }

      // Trigger another copy and unmount while timer is pending to verify clean timeout cleanup
      fireEvent.click(sec1Btn);
      await waitFor(() => {
        expect(sec1Btn).toHaveTextContent("✓ Copied");
      });
      unmount();
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
      if (originalExecCommand) {
        Object.defineProperty(document, "execCommand", originalExecCommand);
      } else {
        delete (document as { execCommand?: unknown }).execCommand;
      }
    }
  });

  it("estimateDossierReadMinutes and buildDossierSectionTocItems produce crisp scan times and 2-word jump labels", () => {
    expect(estimateDossierReadMinutes(1800)).toBe(8);
    expect(estimateDossierReadMinutes(1700)).toBe(7);
    expect(estimateDossierReadMinutes(1480)).toBe(6);
    expect(estimateDossierReadMinutes(480)).toBe(2);
    expect(estimateDossierReadMinutes(240)).toBe(1);
    expect(estimateDossierReadMinutes(120)).toBe(1);
    expect(estimateDossierReadMinutes(0)).toBe(1);
    expect(estimateDossierReadMinutes(-50)).toBe(1);
    expect(estimateDossierReadMinutes(null)).toBe(1);
    expect(estimateDossierReadMinutes(undefined)).toBe(1);
    expect(estimateDossierReadMinutes(Number.NaN)).toBe(1);

    // Maps the 6 persisted Stage-2 dossier sections cleanly
    const sampleItems = buildDossierSectionTocItems(makeSampleDossier().sections);
    expect(
      sampleItems.map((item) => ({
        id: item.id,
        number: item.number,
        label: item.label,
      })),
    ).toEqual([
      { id: "executive-summary", number: "01", label: "01 Thesis" },
      { id: "business-supply-chain", number: "02", label: "02 Supply Chain" },
      { id: "financial-valuation", number: "03", label: "03 Valuation" },
      { id: "scenario-framework", number: "04", label: "04 Scenarios" },
      { id: "technical-geometry", number: "05", label: "05 Technicals" },
      { id: "premortem-risks", number: "06", label: "06 Risks" },
    ]);

    // Maps compact tear-sheet section taxonomy & falls back cleanly for custom titles
    const customSections: DossierSection[] = [
      { id: "exec", title: "Executive Summary", summary: "", markdown: "", word_count: 300 },
      { id: "biz", title: "Business & Quality", summary: "", markdown: "", word_count: 300 },
      { id: "val", title: "Valuation & Outcomes", summary: "", markdown: "", word_count: 300 },
      { id: "cat", title: "Catalysts", summary: "", markdown: "", word_count: 300 },
      { id: "rsk", title: "Risks & Invalidation", summary: "", markdown: "", word_count: 300 },
      { id: "act", title: "Action Plan", summary: "", markdown: "", word_count: 300 },
      {
        id: "moat",
        title: "**Competitive Moat & Pricing Power** [SOURCE: SEC 10-K]",
        summary: "",
        markdown: "",
        word_count: 200,
      },
      {
        id: "esg",
        title: "Section 08: ESG & Governance Overview",
        summary: "",
        markdown: "",
        word_count: 150,
      },
    ];

    const customItems = buildDossierSectionTocItems(customSections);
    expect(customItems.map((item) => item.label)).toEqual([
      "01 Thesis",
      "02 Quality",
      "03 Valuation",
      "04 Catalysts",
      "05 Risks",
      "06 Action",
      "07 Competitive Moat",
      "08 ESG Governance",
    ]);
    expect(buildDossierSectionTocItems([])).toEqual([]);
  });

  it("renders dossier-section-toc and dossier-read-time-pill on the report tab, smooth-scrolls and marks active on click, hides on audit tab, and carries print:hidden", async () => {
    const sample = makeSampleDossier();
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(sample);

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();

    const toc = screen.getByTestId("dossier-section-toc");
    expect(toc.className).toContain("print:hidden");
    expect(toc.className).toContain("min-w-0");
    expect(toc.className).toContain("max-w-full");
    expect(toc.className).toContain("flex-wrap");
    expect(toc.className).toContain("gap-1.5");
    expect(within(toc).getByText("Jump to:")).toBeInTheDocument();

    // Sample dossier sums to 1,480 words -> round(1480 / 240) = 6 min scan
    const readTimePill = screen.getByTestId("dossier-read-time-pill");
    expect(readTimePill).toHaveTextContent("~6 min scan");
    expect(readTimePill.className).toContain("tabular-nums");
    expect(readTimePill.className).toContain("print:hidden");

    const thesisBtn = screen.getByTestId("dossier-toc-btn-executive-summary");
    const valuationBtn = screen.getByTestId("dossier-toc-btn-financial-valuation");
    const risksBtn = screen.getByTestId("dossier-toc-btn-premortem-risks");

    expect(thesisBtn).toHaveTextContent("01 Thesis");
    expect(valuationBtn).toHaveTextContent("03 Valuation");
    expect(risksBtn).toHaveTextContent("06 Risks");
    expect(thesisBtn.className).toContain("al-chip-btn");
    expect(thesisBtn.className).toContain("print:hidden");
    expect(valuationBtn.className).toContain("al-chip-btn");
    expect(valuationBtn.className).toContain("print:hidden");

    // Section 01 starts active; others inactive
    expect(thesisBtn).toHaveAttribute("data-active", "true");
    expect(thesisBtn).toHaveAttribute("aria-current", "location");
    expect(valuationBtn).toHaveAttribute("data-active", "false");
    expect(valuationBtn).not.toHaveAttribute("aria-current");

    const valuationSection = document.getElementById("dossier-section-financial-valuation");
    const risksSection = document.getElementById("dossier-section-premortem-risks");
    expect(valuationSection).toBeTruthy();
    expect(risksSection).toBeTruthy();

    const valuationScrollSpy = vi.fn();
    const risksScrollSpy = vi.fn();
    (valuationSection as HTMLElement).scrollIntoView = valuationScrollSpy;
    (risksSection as HTMLElement).scrollIntoView = risksScrollSpy;

    // Clicking 03 Valuation scrolls smoothly to #dossier-section-financial-valuation & activates chip
    fireEvent.click(valuationBtn);
    expect(valuationScrollSpy).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
    });
    expect(valuationBtn).toHaveAttribute("data-active", "true");
    expect(valuationBtn).toHaveAttribute("aria-current", "location");
    expect(thesisBtn).toHaveAttribute("data-active", "false");
    expect(thesisBtn).not.toHaveAttribute("aria-current");

    // Clicking 06 Risks scrolls smoothly to #dossier-section-premortem-risks & activates chip
    fireEvent.click(risksBtn);
    expect(risksScrollSpy).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
    });
    expect(risksBtn).toHaveAttribute("data-active", "true");
    expect(risksBtn).toHaveAttribute("aria-current", "location");
    expect(valuationBtn).toHaveAttribute("data-active", "false");
    expect(valuationBtn).not.toHaveAttribute("aria-current");

    // Switching to Audit Proof & Raw Data tab hides TOC & read-time pill cleanly
    fireEvent.click(screen.getByRole("tab", { name: /Audit Proof & Raw Data/i }));
    expect(screen.queryByTestId("dossier-section-toc")).toBeNull();
    expect(screen.queryByTestId("dossier-read-time-pill")).toBeNull();

    // Returning to Full Research Report restores TOC & read-time pill
    fireEvent.click(screen.getByRole("tab", { name: /Full Research Report/i }));
    expect(screen.getByTestId("dossier-section-toc")).toBeInTheDocument();
    expect(screen.getByTestId("dossier-read-time-pill")).toHaveTextContent("~6 min scan");
  });

  it("toggles max-w-3xl editorial Focus Width via dossier-reading-width-toggle, hides on Audit tab, carries print:hidden, and fires playDeskSound('tick') on ergonomic interactions", async () => {
    const sample = makeSampleDossier();
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(sample);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    try {
      renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

      expect(
        await screen.findByText(/NVDA Institutional Initiation Dossier/i),
      ).toBeInTheDocument();

      const widthBtn = screen.getByTestId("dossier-reading-width-toggle");
      const sectionsContainer = screen.getByTestId("dossier-sections-container");

      expect(widthBtn).toHaveAttribute("aria-pressed", "false");
      expect(widthBtn).toHaveTextContent("Focus Width");
      expect(widthBtn.className).toContain("al-chip-btn");
      expect(widthBtn.className).toContain("print:hidden");
      expect(sectionsContainer.className).toContain("max-w-none");
      expect(sectionsContainer.className).not.toContain("max-w-3xl");
      expect(sectionsContainer.className).toContain("print:max-w-none");

      // Toggle ON -> comfortable ~72ch editorial reading width (max-w-3xl mx-auto) + tick cue
      fireEvent.click(widthBtn);
      expect(widthBtn).toHaveAttribute("aria-pressed", "true");
      expect(widthBtn).toHaveTextContent("Full Width");
      expect(sectionsContainer.className).toContain("max-w-3xl");
      expect(sectionsContainer.className).toContain("mx-auto");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Toggle OFF -> full desk width (max-w-none)
      soundSpy.mockClear();
      fireEvent.click(widthBtn);
      expect(widthBtn).toHaveAttribute("aria-pressed", "false");
      expect(widthBtn).toHaveTextContent("Focus Width");
      expect(sectionsContainer.className).toContain("max-w-none");
      expect(sectionsContainer.className).not.toContain("max-w-3xl");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Copy Section fires subtle opt-in tick cue and settles cleanly
      soundSpy.mockClear();
      const copySec1Btn = screen.getByTestId("dossier-copy-section-executive-summary");
      fireEvent.click(copySec1Btn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      await waitFor(() => {
        expect(copySec1Btn).toHaveTextContent("✓ Copied");
      });

      // Switching to Audit tab hides dossier-reading-width-toggle & fires tick cue
      soundSpy.mockClear();
      fireEvent.click(screen.getByRole("tab", { name: /Audit Proof & Raw Data/i }));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(screen.queryByTestId("dossier-reading-width-toggle")).toBeNull();

      // Returning to Report tab restores toggle & fires tick cue
      soundSpy.mockClear();
      fireEvent.click(screen.getByRole("tab", { name: /Full Research Report/i }));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(screen.getByTestId("dossier-reading-width-toggle")).toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("collapses and expands all 6 dossier sections via dossier-collapse-all-btn, supports per-section disclosure with print:block, and auto-expands collapsed target on TOC jump", async () => {
    const sample = makeSampleDossier();
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(sample);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

      expect(
        await screen.findByText(/NVDA Institutional Initiation Dossier/i),
      ).toBeInTheDocument();

      const collapseAllBtn = screen.getByTestId("dossier-collapse-all-btn");
      expect(collapseAllBtn).toHaveAttribute("aria-pressed", "false");
      expect(collapseAllBtn).toHaveTextContent("Collapse All");
      expect(collapseAllBtn.className).toContain("al-chip-btn");
      expect(collapseAllBtn.className).toContain("print:hidden");

      // All 6 sections start expanded
      for (const sec of sample.sections) {
        expect(screen.getByTestId(`dossier-section-toggle-${sec.id}`)).toHaveAttribute(
          "aria-expanded",
          "true",
        );
        const body = screen.getByTestId(`dossier-section-body-${sec.id}`);
        expect(body).toHaveAttribute("data-collapsed", "false");
        expect(body.className).not.toContain("hidden");
      }

      // Click Collapse All -> all 6 fold cleanly while keeping print:block for @media print
      fireEvent.click(collapseAllBtn);
      expect(collapseAllBtn).toHaveAttribute("aria-pressed", "true");
      expect(collapseAllBtn).toHaveTextContent("Expand All");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      for (const sec of sample.sections) {
        expect(screen.getByTestId(`dossier-section-toggle-${sec.id}`)).toHaveAttribute(
          "aria-expanded",
          "false",
        );
        const body = screen.getByTestId(`dossier-section-body-${sec.id}`);
        expect(body).toHaveAttribute("data-collapsed", "true");
        expect(body.className).toContain("hidden");
        expect(body.className).toContain("print:block");
      }

      // Clicking a TOC jump link (03 Valuation) automatically re-expands its collapsed target section & smooth-scrolls
      const valuationArticle = document.getElementById("dossier-section-financial-valuation");
      expect(valuationArticle).toBeTruthy();
      const scrollSpy = vi.fn();
      (valuationArticle as HTMLElement).scrollIntoView = scrollSpy;

      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("dossier-toc-btn-financial-valuation"));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(scrollSpy).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
      expect(screen.getByTestId("dossier-section-toggle-financial-valuation")).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      expect(screen.getByTestId("dossier-section-body-financial-valuation")).toHaveAttribute(
        "data-collapsed",
        "false",
      );
      // Other sections remain collapsed and button returns to Collapse All
      expect(screen.getByTestId("dossier-section-body-executive-summary")).toHaveAttribute(
        "data-collapsed",
        "true",
      );
      expect(collapseAllBtn).toHaveAttribute("aria-pressed", "false");
      expect(collapseAllBtn).toHaveTextContent("Collapse All");

      // Individual per-section header disclosure toggle opens Risks cleanly alongside Valuation
      fireEvent.click(screen.getByTestId("dossier-section-toggle-premortem-risks"));
      expect(screen.getByTestId("dossier-section-toggle-premortem-risks")).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      expect(screen.getByTestId("dossier-section-body-premortem-risks")).toHaveAttribute(
        "data-collapsed",
        "false",
      );

      // Collapse All then Expand All restores all 6 sections cleanly
      fireEvent.click(collapseAllBtn);
      expect(collapseAllBtn).toHaveAttribute("aria-pressed", "true");
      expect(collapseAllBtn).toHaveTextContent("Expand All");

      fireEvent.click(collapseAllBtn);
      expect(collapseAllBtn).toHaveAttribute("aria-pressed", "false");
      expect(collapseAllBtn).toHaveTextContent("Collapse All");
      for (const sec of sample.sections) {
        expect(screen.getByTestId(`dossier-section-toggle-${sec.id}`)).toHaveAttribute(
          "aria-expanded",
          "true",
        );
        expect(screen.getByTestId(`dossier-section-body-${sec.id}`)).toHaveAttribute(
          "data-collapsed",
          "false",
        );
      }
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("buildDossierNoteSummary formats stance, EV, HKEX HK$ prefix, strips citations/markdown, and caps cleanly at 200 chars with ellipsis", () => {
    const nvdaDossier = makeSampleDossier({
      conviction: 4.0,
      executive_summary:
        "NVIDIA **Corporation** (NVDA) carries durable CoWoS-L demand [SOURCE: SEC 10-Q] while spot holds above SMA50 [1]....",
    });
    const nvdaSummary = buildDossierNoteSummary(nvdaDossier);
    expect(nvdaSummary).toBe(
      "[Dossier · BULLISH 4.0/5 · EV $206.94 (+5.37%)] NVIDIA Corporation (NVDA) carries durable CoWoS-L demand while spot holds above SMA50…",
    );
    expect(nvdaSummary).not.toMatch(/\[SOURCE:/i);
    expect(nvdaSummary).not.toContain("**");
    expect(nvdaSummary).not.toContain("[1]");
    expect(nvdaSummary.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

    // HKEX .HK ticker automatically uses HK$ prefix
    const hkDossier = makeSampleDossier({
      ticker: "0700.HK",
      conviction: 4.2,
      executive_summary:
        "Tencent (**0700.HK**) drives margin expansion via WeChat video ads [SOURCE: HKEX Filing].",
      scenarios: [
        {
          case: "Bull",
          probability_pct: 35,
          target_price: 440.8,
          expected_return_pct: 13.49,
          trigger: "Gaming beat.",
          invalidation: "Close below HK$374.20.",
        },
        {
          case: "Base",
          probability_pct: 45,
          target_price: 409.76,
          expected_return_pct: 5.5,
          trigger: "Steady buyback.",
          invalidation: "Close below HK$372.00.",
        },
        {
          case: "Bear",
          probability_pct: 20,
          target_price: 350.2,
          expected_return_pct: -9.84,
          trigger: "Macro contraction.",
          invalidation: "Reclaim HK$410.",
        },
      ],
      raw_data_locker: {
        prices: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
        technicals: [],
        filings: [],
        news_macro: [],
      },
    });
    const hkSummary = buildDossierNoteSummary(hkDossier);
    expect(hkSummary).toContain("[Dossier · BULLISH 4.2/5 · EV HK$408.71 (+5.23%)]");
    expect(hkSummary).toContain("Tencent (0700.HK) drives margin expansion via WeChat video ads.");
    expect(hkSummary).not.toMatch(/\[SOURCE:/i);

    // Missing scenario targets omit the EV segment cleanly
    const noTargetDossier = makeSampleDossier({
      conviction: 3.5,
      scenarios: [],
      executive_summary: "Balanced **desk** outlook pending quarterly guidance [SOURCE: Transcript].",
    });
    expect(buildDossierNoteSummary(noTargetDossier)).toBe(
      "[Dossier · BULLISH 3.5/5] Balanced desk outlook pending quarterly guidance.",
    );

    // Oversized multi-line summary is strictly capped at 200 chars on a single line with clean … truncation
    const verboseDossier = makeSampleDossier({
      executive_summary:
        "Line one **strong demand** [SOURCE: SEC 10-Q]\n" +
        "Line two with extensive institutional detail regarding hyperscaler capital expenditure trajectories, Blackwell rack deployment velocity, gross margin resilience above seventy percent, and supply-chain CoWoS packaging capacity utilization through fiscal year end.",
    });
    const capped = buildDossierNoteSummary(verboseDossier);
    expect(capped.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(capped.endsWith("…")).toBe(true);
    expect(capped).not.toMatch(/[\r\n]/);
    expect(capped).not.toContain("……");
    expect(capped).not.toMatch(/\[SOURCE:/i);
    expect(capped).not.toContain("**");
  });

  it("extractDossierScenarioAlertLevels extracts US targets and snaps HKEX .HK targets/stops onto Official HKEX Rule 501 ticks", () => {
    const sample = makeSampleDossier();
    expect(extractDossierScenarioAlertLevels(sample.scenarios, "NVDA")).toEqual({
      bullTarget: 222.74,
      bearTarget: 178.72,
    });

    // HKEX 0700.HK inside HK$200–HK$500 band (HK$0.20 tick): Bull snaps nearest, Bear stop snaps conservatively down
    const hk200Band = extractDossierScenarioAlertLevels(
      [
        {
          case: "Bull",
          probability_pct: 35,
          target_price: 440.87,
          expected_return_pct: 13.5,
          trigger: "Upside breakout.",
          invalidation: "SMA50 loss.",
        },
        {
          case: "Base",
          probability_pct: 45,
          target_price: 409.76,
          expected_return_pct: 5.5,
          trigger: "In-line delivery.",
          invalidation: "Support break.",
        },
        {
          case: "Bear",
          probability_pct: 20,
          target_price: 350.17,
          expected_return_pct: -9.8,
          trigger: "Macro slowdown.",
          invalidation: "Reclaim resistance.",
        },
      ],
      "0700.HK",
    );
    expect(hk200Band).toEqual({ bullTarget: 440.8, bearTarget: 350 });
    expect(isValidHkexTick(hk200Band.bullTarget as number)).toBe(true);
    expect(isValidHkexTick(hk200Band.bearTarget as number)).toBe(true);

    // HKEX HK$500–HK$1000 band (HK$0.50 tick) & HK$20–HK$100 band (HK$0.05 tick) + case-insensitive case labels
    const hk500Band = extractDossierScenarioAlertLevels(
      [
        {
          case: "BULL" as DossierScenario["case"],
          probability_pct: 40,
          target_price: 521.37,
          expected_return_pct: 12,
          trigger: "Beat.",
          invalidation: "Miss.",
        },
        {
          case: "bear" as DossierScenario["case"],
          probability_pct: 20,
          target_price: 98.73,
          expected_return_pct: -8,
          trigger: "Miss.",
          invalidation: "Beat.",
        },
      ],
      "9988.hk",
    );
    expect(hk500Band).toEqual({ bullTarget: 521.5, bearTarget: 98.7 });
    expect(isValidHkexTick(hk500Band.bullTarget as number)).toBe(true);
    expect(isValidHkexTick(hk500Band.bearTarget as number)).toBe(true);

    // Missing or non-positive targets degrade cleanly to null
    expect(
      extractDossierScenarioAlertLevels(
        [
          {
            case: "Bull",
            probability_pct: 50,
            target_price: 0,
            expected_return_pct: 0,
            trigger: "None.",
            invalidation: "None.",
          },
          {
            case: "Bear",
            probability_pct: 50,
            target_price: null,
            expected_return_pct: null,
            trigger: "None.",
            invalidation: "None.",
          },
        ],
        "NVDA",
      ),
    ).toEqual({ bullTarget: null, bearTarget: null });
  });

  it("dossier-save-note-btn persists summary to ticker-notes-store, renders Saved with zero duplicate ✓, plays complete, resets after 1800ms, and cleans up timer on unmount", async () => {
    const sample = makeSampleDossier();
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(sample);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { unmount } = renderPanel(
        <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
      );

      expect(
        await screen.findByText(/NVDA Institutional Initiation Dossier/i),
      ).toBeInTheDocument();

      const saveBtn = screen.getByTestId("dossier-save-note-btn");
      expect(saveBtn).toHaveTextContent("Save to Note");
      expect(saveBtn).toHaveAttribute("data-saved", "false");
      expect(saveBtn.className).toContain("al-chip-btn");
      expect(saveBtn.className).toContain("print:hidden");

      vi.useFakeTimers();
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      try {
        fireEvent.click(saveBtn);

        const storedNote = getTickerNote("NVDA");
        expect(storedNote).not.toBeNull();
        expect(storedNote?.note).toBe(buildDossierNoteSummary(sample));
        expect(soundSpy).toHaveBeenCalledWith("complete");
        expect(saveBtn).toHaveAttribute("data-saved", "true");
        expect(saveBtn.textContent).toBe("Saved");
        expect(saveBtn.textContent).not.toContain("✓");

        // Stays Saved until 1800ms, then resets cleanly
        act(() => {
          vi.advanceTimersByTime(1799);
        });
        expect(saveBtn.textContent).toBe("Saved");
        act(() => {
          vi.advanceTimersByTime(1);
        });
        expect(saveBtn.textContent).toBe("Save to Note");
        expect(saveBtn).toHaveAttribute("data-saved", "false");

        // Re-trigger and unmount while timer is pending -> clearTimeout cleans up
        clearTimeoutSpy.mockClear();
        fireEvent.click(saveBtn);
        expect(saveBtn.textContent).toBe("Saved");
        unmount();
        expect(clearTimeoutSpy).toHaveBeenCalled();
      } finally {
        clearTimeoutSpy.mockRestore();
        vi.useRealTimers();
      }
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("dossier-arm-scenario-alerts-btn arms Bull target (above) and Bear stop (below) in level-alerts-store, plays arm, flips to Alerts Armed with zero duplicate ✓, and cleans up timer on unmount", async () => {
    const sample = makeSampleDossier();
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(sample);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { unmount } = renderPanel(
        <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
      );

      expect(
        await screen.findByText(/NVDA Institutional Initiation Dossier/i),
      ).toBeInTheDocument();

      const armBtn = screen.getByTestId("dossier-arm-scenario-alerts-btn");
      expect(armBtn).toHaveTextContent("Arm Scenario Alerts");
      expect(armBtn).toHaveAttribute("data-armed", "false");
      expect(armBtn.className).toContain("print:hidden");

      vi.useFakeTimers();
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      try {
        fireEvent.click(armBtn);

        const rawAlerts = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
        expect(rawAlerts).toBeTruthy();
        const alerts = JSON.parse(rawAlerts as string) as LevelAlertRule[];
        expect(alerts).toHaveLength(2);

        const bullRule = alerts.find((rule) => rule.kind === "target");
        const bearRule = alerts.find((rule) => rule.kind === "stop");
        expect(bullRule).toMatchObject({
          id: "NVDA:target",
          ticker: "NVDA",
          kind: "target",
          label: "Dossier Bull Target",
          price: 222.74,
          direction: "above",
          currencyPrefix: "$",
          armedSpot: 196.4,
        });
        expect(bearRule).toMatchObject({
          id: "NVDA:stop",
          ticker: "NVDA",
          kind: "stop",
          label: "Dossier Bear Stop",
          price: 178.72,
          direction: "below",
          currencyPrefix: "$",
          armedSpot: 196.4,
        });

        expect(soundSpy).toHaveBeenCalledWith("arm");
        expect(armBtn).toHaveAttribute("data-armed", "true");
        expect(armBtn.textContent).toBe("Alerts Armed");
        expect(armBtn.textContent).not.toContain("✓");

        // Resets after 2000ms
        act(() => {
          vi.advanceTimersByTime(1999);
        });
        expect(armBtn.textContent).toBe("Alerts Armed");
        act(() => {
          vi.advanceTimersByTime(1);
        });
        expect(armBtn.textContent).toBe("Arm Scenario Alerts");
        expect(armBtn).toHaveAttribute("data-armed", "false");

        // Re-arm and unmount while timer is active -> clearTimeout called
        clearTimeoutSpy.mockClear();
        fireEvent.click(armBtn);
        expect(armBtn.textContent).toBe("Alerts Armed");
        unmount();
        expect(clearTimeoutSpy).toHaveBeenCalled();
      } finally {
        clearTimeoutSpy.mockRestore();
        vi.useRealTimers();
      }
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("dossier-arm-scenario-alerts-btn snaps 0700.HK Bull target & Bear stop onto Official HKEX Rule 501 ticks with HK$ currency prefix", async () => {
    const hkDossier = makeSampleDossier({
      ticker: "0700.HK",
      scenarios: [
        {
          case: "Bull",
          probability_pct: 35,
          target_price: 440.87,
          expected_return_pct: 13.51,
          trigger: "Gaming and WeChat ads beat.",
          invalidation: "Close below HK$374.20.",
        },
        {
          case: "Base",
          probability_pct: 45,
          target_price: 409.76,
          expected_return_pct: 5.5,
          trigger: "Steady HK$100B buyback pace.",
          invalidation: "Close below HK$372.00.",
        },
        {
          case: "Bear",
          probability_pct: 20,
          target_price: 350.17,
          expected_return_pct: -9.84,
          trigger: "Macro consumer contraction.",
          invalidation: "Reclaim HK$410.",
        },
      ],
      raw_data_locker: {
        prices: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
        technicals: [],
        filings: [],
        news_macro: [],
      },
    });
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(hkDossier);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderPanel(<FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />);

      expect(
        await screen.findByText(/0700\.HK Institutional Initiation Dossier/i),
      ).toBeInTheDocument();

      const armBtn = screen.getByTestId("dossier-arm-scenario-alerts-btn");
      fireEvent.click(armBtn);

      const rawAlerts = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
      expect(rawAlerts).toBeTruthy();
      const alerts = JSON.parse(rawAlerts as string) as LevelAlertRule[];
      expect(alerts).toHaveLength(2);

      const bullRule = alerts.find((rule) => rule.kind === "target");
      const bearRule = alerts.find((rule) => rule.kind === "stop");
      expect(bullRule).toMatchObject({
        id: "0700.HK:target",
        ticker: "0700.HK",
        kind: "target",
        label: "Dossier Bull Target",
        price: 440.8,
        direction: "above",
        currencyPrefix: "HK$",
        armedSpot: 388.4,
      });
      expect(bearRule).toMatchObject({
        id: "0700.HK:stop",
        ticker: "0700.HK",
        kind: "stop",
        label: "Dossier Bear Stop",
        price: 350,
        direction: "below",
        currencyPrefix: "HK$",
        armedSpot: 388.4,
      });
      expect(isValidHkexTick(bullRule!.price)).toBe(true);
      expect(isValidHkexTick(bearRule!.price)).toBe(true);
      expect(soundSpy).toHaveBeenCalledWith("arm");
      expect(armBtn.textContent).toBe("Alerts Armed");
      expect(armBtn.textContent).not.toContain("✓");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("dossier-arm-scenario-alerts-btn displays singular Alert Armed when only one side has a target and hides when neither Bull nor Bear target exists", async () => {
    const bullOnlyDossier = makeSampleDossier({
      scenarios: [
        {
          case: "Bull",
          probability_pct: 50,
          target_price: 222.74,
          expected_return_pct: 13.41,
          trigger: "Upside breakout.",
          invalidation: "Close below SMA50.",
        },
        {
          case: "Bear",
          probability_pct: 50,
          target_price: null,
          expected_return_pct: null,
          trigger: "Downside risk.",
          invalidation: "Reclaim highs.",
        },
      ],
    });
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(bullOnlyDossier);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { unmount } = renderPanel(
        <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
      );

      expect(
        await screen.findByText(/NVDA Institutional Initiation Dossier/i),
      ).toBeInTheDocument();

      const armBtn = screen.getByTestId("dossier-arm-scenario-alerts-btn");
      fireEvent.click(armBtn);

      const rawAlerts = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
      const alerts = JSON.parse(rawAlerts as string) as LevelAlertRule[];
      expect(alerts).toHaveLength(1);
      expect(alerts[0]).toMatchObject({
        id: "NVDA:target",
        kind: "target",
        label: "Dossier Bull Target",
        price: 222.74,
        direction: "above",
      });
      expect(soundSpy).toHaveBeenCalledWith("arm");
      expect(armBtn.textContent).toBe("Alert Armed");
      expect(armBtn.textContent).not.toContain("✓");
      unmount();

      // Base-only scenario with no Bull or Bear levels hides the Arm Scenario Alerts button
      const baseOnlyDossier = makeSampleDossier({
        scenarios: [
          {
            case: "Base",
            probability_pct: 100,
            target_price: 207.2,
            expected_return_pct: 5.5,
            trigger: "In-line delivery.",
            invalidation: "Break below support.",
          },
        ],
      });
      vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(baseOnlyDossier);
      renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
      expect(
        await screen.findByText(/NVDA Institutional Initiation Dossier/i),
      ).toBeInTheDocument();
      expect(screen.queryByTestId("dossier-arm-scenario-alerts-btn")).toBeNull();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("enforces solid museum-editorial craft with zero .al-glass and zero backdrop-blur on dossier-section-toc and across the panel", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeSampleDossier());

    const { container } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();

    const toc = screen.getByTestId("dossier-section-toc");
    expect(toc.className).not.toContain("backdrop-blur");
    expect(toc.className).not.toContain("al-glass");

    expect(container.querySelectorAll('[class*="backdrop-blur"]')).toHaveLength(0);
    expect(container.querySelectorAll(".al-glass")).toHaveLength(0);
  });

  it("dossier-pin-btn toggles Pin <-> Pinned with aria-pressed, high-contrast solid brushed-gold active styling, pinned-tickers-store persistence, and playDeskSound('tick')", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeSampleDossier());
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

      expect(
        await screen.findByText(/NVDA Institutional Initiation Dossier/i),
      ).toBeInTheDocument();

      const pinBtn = screen.getByTestId("dossier-pin-btn");
      expect(pinBtn).toHaveTextContent("Pin");
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinBtn).toHaveAttribute("data-pinned", "false");
      expect(pinBtn.className).toContain("al-print-hide");
      expect(pinBtn.className).toContain("print:hidden");
      expect(pinBtn.className).toContain("min-w-0");
      expect(pinBtn.className).toContain("max-w-full");
      expect(pinBtn.className).toContain("whitespace-nowrap");
      expect(pinBtn.className).toContain("border-[var(--al-outline)]");
      expect(pinBtn.className).toContain("bg-[var(--al-surface-card)]");
      expect(pinBtn.className).not.toContain("al-chip-btn");
      expect(pinBtn.className).not.toContain("al-glass");
      expect(pinBtn.className).not.toContain("backdrop-blur");

      const initialStar = pinBtn.querySelector("svg");
      expect(initialStar).toBeTruthy();
      expect(initialStar?.getAttribute("class") ?? "").not.toContain("fill-current");

      // Pin NVDA -> flips to solid brushed-gold active state & persists in pinned-tickers-store
      fireEvent.click(pinBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(isTickerPinned("NVDA")).toBe(true);
      expect(readPinnedTickers()).toEqual(["NVDA"]);
      expect(pinBtn).toHaveTextContent("Pinned");
      expect(pinBtn).toHaveAttribute("aria-pressed", "true");
      expect(pinBtn).toHaveAttribute("data-pinned", "true");
      expect(pinBtn.className).toContain("border-[var(--al-gold)]");
      expect(pinBtn.className).toContain("bg-[#fef9eb]");
      expect(pinBtn.className).toContain("text-[#7c5a00]");
      expect(pinBtn.className).toContain("dark:bg-[#241d0c]");
      expect(pinBtn.className).toContain("dark:text-[#f5d57a]");
      expect(pinBtn.className).not.toContain("al-chip-btn");
      expect(pinBtn.querySelector("svg")?.getAttribute("class") ?? "").toContain(
        "fill-current",
      );

      // Click again -> unpins back to default surface & fires tick cue
      soundSpy.mockClear();
      fireEvent.click(pinBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(isTickerPinned("NVDA")).toBe(false);
      expect(readPinnedTickers()).toEqual([]);
      expect(pinBtn).toHaveTextContent("Pin");
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinBtn).toHaveAttribute("data-pinned", "false");
      expect(pinBtn.className).not.toContain("bg-[#fef9eb]");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("dossier-pin-btn normalizes HKEX .HK tickers cleanly in pinned-tickers-store", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeSampleDossier({
        ticker: " 0700.hk ",
        raw_data_locker: {
          prices: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
          technicals: [],
          filings: [],
          news_macro: [],
        },
      }),
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderPanel(<FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />);

      expect(
        await screen.findByText(/0700\.hk Institutional Initiation Dossier/i),
      ).toBeInTheDocument();

      const pinBtn = screen.getByTestId("dossier-pin-btn");
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");

      fireEvent.click(pinBtn);
      expect(readPinnedTickers()).toEqual(["0700.HK"]);
      expect(isTickerPinned("0700.hk")).toBe(true);
      expect(pinBtn).toHaveTextContent("Pinned");
      expect(pinBtn).toHaveAttribute("aria-pressed", "true");
      expect(pinBtn).toHaveAttribute("data-pinned", "true");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      fireEvent.click(pinBtn);
      expect(readPinnedTickers()).toEqual([]);
      expect(pinBtn).toHaveTextContent("Pin");
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("dossier-pin-btn stays live-synced with external pinned-tickers-store updates", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeSampleDossier());

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();

    const pinBtn = screen.getByTestId("dossier-pin-btn");
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");

    // External store mutation (e.g., from header watchlist or ticker page) reflects immediately
    act(() => {
      togglePinnedTicker("nvda");
    });
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("data-pinned", "true");

    act(() => {
      togglePinnedTicker("NVDA");
    });
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("data-pinned", "false");
  });

  it("buildDossierScenarioMatrixMarkdown formats Bull/Base/Bear table with Spot, Prob-Weighted EV, and handles missing spot/targets cleanly", () => {
    const sample = makeSampleDossier();
    const md = buildDossierScenarioMatrixMarkdown({
      ticker: "nvda",
      scenarios: sample.scenarios,
      prefix: "$",
      spotPrice: 196.4,
      generatedAt: "2026-06-15T12:00:00Z",
    });

    expect(md).toContain(
      "### NVDA Bull / Base / Bear Valuation Matrix · Spot $196.40 · Prob-Weighted EV: $206.94 (+5.37%)",
    );
    expect(md).toContain(
      "| Case | Prob. | Target | Expected Return | Trigger | Invalidation |",
    );
    expect(md).toContain("| --- | --- | --- | --- | --- | --- |");
    expect(md).toContain(
      "| Bull | 35% | $222.74 | +13.41% | Sustained breakout above $207.20 resistance on CoWoS upside. | Failed breakout back below $192.10 SMA50. |",
    );
    expect(md).toContain(
      "| Base | 45% | $207.20 | +5.50% | In-line quarterly delivery within 31.4x P/E regime. | Weekly close below $190.00 support. |",
    );
    expect(md).toContain(
      "| Bear | 20% | $178.72 | -9.00% | Breakdown beneath $186.34 support on export curbs. | High-volume reclaim above $207.20 resistance. |",
    );
    expect(md).toContain("_Generated by MarketPulse (2026-06-15)");

    // Without spotPrice: omits Spot and EV % return, keeps EV dollar value
    const noSpotMd = buildDossierScenarioMatrixMarkdown({
      ticker: "NVDA",
      scenarios: sample.scenarios,
      prefix: "$",
    });
    expect(noSpotMd.split("\n")[0]).toBe(
      "### NVDA Bull / Base / Bear Valuation Matrix · Prob-Weighted EV: $206.94",
    );

    // Partial null target omits Prob-Weighted EV while keeping Spot
    const partialMd = buildDossierScenarioMatrixMarkdown({
      ticker: "NVDA",
      scenarios: [
        sample.scenarios[0],
        { ...sample.scenarios[2], target_price: null, expected_return_pct: null },
      ],
      prefix: "$",
      spotPrice: 196.4,
    });
    expect(partialMd.split("\n")[0]).toBe(
      "### NVDA Bull / Base / Bear Valuation Matrix · Spot $196.40",
    );
    expect(partialMd).toContain("| Bear | 20% | — | — |");

    // Empty scenarios returns empty string
    expect(
      buildDossierScenarioMatrixMarkdown({
        ticker: "NVDA",
        scenarios: [],
        prefix: "$",
      }),
    ).toBe("");
  });

  it("buildDossierScenarioMatrixMarkdown supports HK$ prefix and escapes pipes, collapses newlines, and strips citations/markdown", () => {
    const dirtyHkScenarios: DossierScenario[] = [
      {
        case: "Bull",
        probability_pct: 35,
        target_price: 440.8,
        expected_return_pct: 13.49,
        trigger:
          "**Gaming | WeChat Ads** beat [SOURCE: HKEX 10-K]\nwith margin expansion [1]....",
        invalidation: "Close below HK$374.20 | SMA50 loss\r\non volume [SOURCE: Yahoo]..",
      },
      {
        case: "Base",
        probability_pct: 45,
        target_price: 409.76,
        expected_return_pct: 5.5,
        trigger: "Steady *HK$100B* buyback pace [2].",
        invalidation: "Weekly close below HK$372.00.",
      },
      {
        case: "Bear",
        probability_pct: 20,
        target_price: 350.2,
        expected_return_pct: -9.84,
        trigger: "Macro consumer contraction | tariff risk.",
        invalidation: "Reclaim HK$410.00 [SOURCE: Desk].",
      },
    ];

    const md = buildDossierScenarioMatrixMarkdown({
      ticker: " 0700.hk ",
      scenarios: dirtyHkScenarios,
      prefix: "HK$",
      spotPrice: 388.4,
    });

    expect(md).toContain(
      "### 0700.HK Bull / Base / Bear Valuation Matrix · Spot HK$388.40 · Prob-Weighted EV: HK$408.71 (+5.23%)",
    );
    expect(md).toContain(
      "| Bull | 35% | HK$440.80 | +13.49% | Gaming \\| WeChat Ads beat with margin expansion… | Close below HK$374.20 \\| SMA50 loss on volume. |",
    );
    expect(md).toContain(
      "| Base | 45% | HK$409.76 | +5.50% | Steady HK$100B buyback pace. | Weekly close below HK$372.00. |",
    );
    expect(md).toContain(
      "| Bear | 20% | HK$350.20 | -9.84% | Macro consumer contraction \\| tariff risk. | Reclaim HK$410.00. |",
    );
    expect(md).not.toMatch(/\[SOURCE:/i);
    expect(md).not.toContain("[1]");
    expect(md).not.toContain("[2]");
    expect(md).not.toContain("**");
    expect(md).not.toContain("....");

    // Every Markdown table row stays on a single line with exactly 6 columns (7 unescaped pipes)
    const tableLines = md.split("\n").filter((line) => line.startsWith("|"));
    expect(tableLines).toHaveLength(5); // header + separator + 3 scenarios
    for (const line of tableLines) {
      const unescapedPipes = line.match(/(?<!\\)\|/g) ?? [];
      expect(unescapedPipes).toHaveLength(7);
    }
  });

  it("dossier-copy-scenarios-btn copies Scenario Matrix Markdown, plays playDeskSound('complete'), flips to single-SVG emerald Copied with no literal ✓, and reverts after 2000ms", async () => {
    const sample = makeSampleDossier();
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(sample);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    try {
      renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

      expect(
        await screen.findByText(/NVDA Institutional Initiation Dossier/i),
      ).toBeInTheDocument();

      const copyScenariosBtn = screen.getByTestId("dossier-copy-scenarios-btn");
      expect(copyScenariosBtn).toHaveTextContent("Copy Scenarios");
      expect(copyScenariosBtn).toHaveAttribute("data-copied", "false");
      expect(copyScenariosBtn.className).toContain("al-print-hide");
      expect(copyScenariosBtn.className).toContain("print:hidden");
      expect(copyScenariosBtn.className).not.toContain("al-glass");
      expect(copyScenariosBtn.className).not.toContain("backdrop-blur");

      vi.useFakeTimers();
      try {
        fireEvent.click(copyScenariosBtn);
        await act(async () => {
          await Promise.resolve();
          await Promise.resolve();
        });

        const expectedMarkdown = buildDossierScenarioMatrixMarkdown({
          ticker: sample.ticker,
          scenarios: sample.scenarios,
          prefix: "$",
          spotPrice: 196.4,
          generatedAt: sample.generated_at,
        });
        expect(writeTextMock).toHaveBeenCalledTimes(1);
        expect(writeTextMock).toHaveBeenCalledWith(expectedMarkdown);
        expect(soundSpy).toHaveBeenCalledWith("complete");

        expect(copyScenariosBtn).toHaveAttribute("data-copied", "true");
        expect(copyScenariosBtn.textContent).toBe("Copied");
        expect(copyScenariosBtn.textContent).not.toContain("✓");
        expect(copyScenariosBtn.querySelectorAll("svg")).toHaveLength(1);
        expect(copyScenariosBtn.style.backgroundColor).toBe("var(--al-green-bg)");
        expect(copyScenariosBtn.style.color).toBe("var(--al-green-fg)");

        // Remains Copied through 1999ms and reverts cleanly at 2000ms
        act(() => {
          vi.advanceTimersByTime(1999);
        });
        expect(copyScenariosBtn.textContent).toBe("Copied");
        expect(copyScenariosBtn).toHaveAttribute("data-copied", "true");

        act(() => {
          vi.advanceTimersByTime(1);
        });
        expect(copyScenariosBtn.textContent).toBe("Copy Scenarios");
        expect(copyScenariosBtn).toHaveAttribute("data-copied", "false");
        expect(copyScenariosBtn.style.backgroundColor).not.toBe("var(--al-green-bg)");
      } finally {
        vi.useRealTimers();
      }
    } finally {
      soundSpy.mockRestore();
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("dossier-copy-scenarios-btn auto-resets on ticker switch without useEffect setState and cleans up timeout on unmount", async () => {
    const nvdaDossier = makeSampleDossier();
    const hkDossier = makeSampleDossier({
      id: 99,
      ticker: "0700.HK",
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

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const qc = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    try {
      const { rerender, unmount } = render(
        <QueryClientProvider client={qc}>
          <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />
        </QueryClientProvider>,
      );

      expect(
        await screen.findByText(/NVDA Institutional Initiation Dossier/i),
      ).toBeInTheDocument();

      const nvdaCopyBtn = screen.getByTestId("dossier-copy-scenarios-btn");
      fireEvent.click(nvdaCopyBtn);
      await waitFor(() => {
        expect(nvdaCopyBtn).toHaveAttribute("data-copied", "true");
        expect(nvdaCopyBtn.textContent).toBe("Copied");
      });

      // Switch ticker while NVDA's 2s copied state is still active -> 0700.HK starts uncopied immediately
      rerender(
        <QueryClientProvider client={qc}>
          <FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />
        </QueryClientProvider>,
      );

      expect(
        await screen.findByText(/0700\.HK Institutional Initiation Dossier/i),
      ).toBeInTheDocument();

      const hkCopyBtn = screen.getByTestId("dossier-copy-scenarios-btn");
      expect(hkCopyBtn).toHaveAttribute("data-copied", "false");
      expect(hkCopyBtn.textContent).toBe("Copy Scenarios");

      // Re-trigger copy and unmount while timeout is pending -> clearTimeout cleans up
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      try {
        fireEvent.click(hkCopyBtn);
        await waitFor(() => {
          expect(hkCopyBtn).toHaveAttribute("data-copied", "true");
        });
        clearTimeoutSpy.mockClear();
        unmount();
        expect(clearTimeoutSpy).toHaveBeenCalled();
      } finally {
        clearTimeoutSpy.mockRestore();
      }
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("dossier-copy-scenarios-btn renders for Base-only scenarios (even when Arm Scenario Alerts is hidden), hides when scenarios are empty, and preserves zero .al-glass / zero backdrop-blur", async () => {
    const baseOnlyDossier = makeSampleDossier({
      scenarios: [
        {
          case: "Base",
          probability_pct: 100,
          target_price: 207.2,
          expected_return_pct: 5.5,
          trigger: "In-line delivery.",
          invalidation: "Break below support.",
        },
      ],
    });
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(baseOnlyDossier);

    const { container, unmount } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();

    expect(screen.queryByTestId("dossier-arm-scenario-alerts-btn")).toBeNull();
    const copyBtn = screen.getByTestId("dossier-copy-scenarios-btn");
    expect(copyBtn).toBeInTheDocument();
    expect(copyBtn.className).toContain("print:hidden");
    expect(screen.getByTestId("dossier-pin-btn").className).toContain(
      "print:hidden",
    );
    expect(container.querySelectorAll('[class*="backdrop-blur"]')).toHaveLength(0);
    expect(container.querySelectorAll(".al-glass")).toHaveLength(0);
    unmount();

    // Empty scenarios hides the Scenario Matrix & Copy Scenarios button cleanly
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeSampleDossier({ scenarios: [] }),
    );
    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("dossier-copy-scenarios-btn")).toBeNull();
  });
});
