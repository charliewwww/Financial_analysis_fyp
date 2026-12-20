/**
 * Unit tests for Stage-2 Full Research Dossier & Audit Proof Ledger:
 * - Pre-generation Step 2 state with "Generate Full Research Dossier" button
 * - Clicking generates & renders 6-section Full Research Report + Bull/Base/Bear Scenario Matrix
 * - Interactive inline [1] citation pills open CitationDrawer with PageIndex metadata
 * - Switching to "Audit Proof & Raw Data" renders 7-dimension Evidence Math,
 *   Claim-by-Claim Verification Table, "Challenge" Evidence Chat event dispatch,
 *   5-Day Outcome Proof Receipt, and 4-tab Raw Data Locker
 * - Step-1 locked preview when hasStage1Cards=false + HKD formatting for .HK tickers
 */

import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FullResearchDossierPanel } from "@/components/FullResearchDossierPanel";
import * as api from "@/lib/api";
import type { TickerDossier } from "@/lib/api";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";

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
      },
      {
        id: "business-supply-chain",
        title: "Business Model & Supply-Chain Deep Dive",
        summary: "Supply-chain dynamics and PageIndex MD&A excerpts.",
        markdown: "TSMC CoWoS-L wafer starts remain tightly booked into year-end [1].",
        word_count: 240,
      },
      {
        id: "financial-valuation",
        title: "Financial Quality & Valuation Bridge",
        summary: "Trailing P/E sensitivity and gross margin durability.",
        markdown: "Consolidated gross margins stayed above 70% at 31.4x trailing earnings [1].",
        word_count: 250,
      },
      {
        id: "scenario-framework",
        title: "Bull / Base / Bear Scenario Framework",
        summary: "Probability-weighted valuation targets.",
        markdown: "Expected value remains positively skewed toward Bull breakout [2].",
        word_count: 220,
      },
      {
        id: "technical-geometry",
        title: "Technical Regime, Positioning & Entry Geometry",
        summary: "SMA20/SMA50 spreads, RSI(14), and R:R.",
        markdown: "Spot $196.40 sits above 50-day SMA $192.10 with RSI(14) at 54.2 [2].",
        word_count: 230,
      },
      {
        id: "premortem-risks",
        title: "Pre-Mortem, Adversarial Risks & Catalyst Watchlist",
        summary: "Failure modes and desk invalidation triggers.",
        markdown: "Export licensing curbs and hyperscaler capex moderation are key failure paths [3].",
        word_count: 260,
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
  });

  afterEach(() => {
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

    // Bull / Base / Bear Scenario Matrix table
    expect(screen.getByText(/Bull \/ Base \/ Bear Scenario Matrix/i)).toBeInTheDocument();
    expect(screen.getByText("$222.74")).toBeInTheDocument();
    expect(screen.getByText("$207.20")).toBeInTheDocument();
    expect(screen.getByText("$178.72")).toBeInTheDocument();

    // All 6 section headings present
    expect(screen.getByText("Executive Summary & Investment Thesis")).toBeInTheDocument();
    expect(screen.getByText("Business Model & Supply-Chain Deep Dive")).toBeInTheDocument();
    expect(screen.getByText("Financial Quality & Valuation Bridge")).toBeInTheDocument();
    expect(screen.getByText("Bull / Base / Bear Scenario Framework")).toBeInTheDocument();
    expect(screen.getByText("Technical Regime, Positioning & Entry Geometry")).toBeInTheDocument();
    expect(screen.getByText("Pre-Mortem, Adversarial Risks & Catalyst Watchlist")).toBeInTheDocument();

    // Clicking an inline citation pill [1] opens CitationDrawer with SEC 10-Q provenance
    const citeButtons = screen.getAllByRole("button", { name: /\[1\]/ });
    expect(citeButtons.length).toBeGreaterThan(0);
    fireEvent.click(citeButtons[0]);
    const drawerTitles = await screen.findAllByText(/NVDA Form 10-Q \(SEC EDGAR\)/i);
    expect(drawerTitles.length).toBeGreaterThan(0);

    // Close CitationDrawer via its close button before switching tabs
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
    expect(screen.getByText("HK$440.80")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Audit Proof & Raw Data/i }));
    expect(
      await screen.findByText(/No 5-trading-day prediction outcome has matured/i),
    ).toBeInTheDocument();
  });
});
