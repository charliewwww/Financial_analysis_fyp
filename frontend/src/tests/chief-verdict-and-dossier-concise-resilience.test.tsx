/**
 * 268th Vitest Suite — Cycle 212 Track 212A (20 comprehensive tests):
 *
 * End-to-end resilience, stub sanitization, US & HKEX rendering, action flows,
 * mobile-safe wrapping, zero nested interactives, and solid-opaque craft guards
 * for `FullResearchDossierPanel` and `HouseVerdictInspectDrawer` paired with
 * Cycle 212A's 100% backend instant-offline LLM preflight parity.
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
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildDossierExecMemo,
  buildDossierNoteSummary,
  FullResearchDossierPanel,
} from "@/components/FullResearchDossierPanel";
import {
  buildHouseVerdictAuditMarkdown,
  buildHouseVerdictNoteSummary,
  canonicalizeHouseVerdictTicker,
  HouseVerdictInspectDrawer,
  type ChiefVerdictWithSnapshot,
} from "@/components/HouseVerdictInspectDrawer";
import * as api from "@/lib/api";
import type { TickerDossier } from "@/lib/api";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import { getCommuteReviewedStorageKey } from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  isTickerPinned,
} from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      {...rest}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", () => ({
  fetchChiefVerdict: vi.fn(),
  fetchStoredChiefVerdict: vi.fn(),
  fetchTickerDossier: vi.fn(),
  generateTickerDossier: vi.fn(),
}));

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MarketProvider>{ui}</MarketProvider>
      </QueryClientProvider>,
    ),
  };
}

function readStoredReviewed(): string[] {
  const raw = window.localStorage.getItem(getCommuteReviewedStorageKey());
  if (!raw) return [];
  return JSON.parse(raw) as string[];
}

function assertNoNestedInteractives(container: HTMLElement) {
  const buttons = Array.from(container.querySelectorAll("button"));
  for (const btn of buttons) {
    expect(btn.querySelector("button")).toBeNull();
    expect(btn.querySelector("a[href]")).toBeNull();
  }
  const anchors = Array.from(container.querySelectorAll("a[href]"));
  for (const anchor of anchors) {
    expect(anchor.querySelector("button")).toBeNull();
    expect(anchor.querySelector("a[href]")).toBeNull();
  }
}

function makeSixSectionDossier(
  overrides: Partial<TickerDossier> = {},
): TickerDossier {
  return {
    id: 212,
    ticker: "NVDA",
    consensus_signal: "BULLISH",
    conviction: 3.75,
    evidence_score_pct: 92,
    executive_summary:
      "NVIDIA Corporation (NVDA) carries a **BULLISH** Stage-2 deterministic consensus across 4 desks with 92% audited evidence [1].",
    full_markdown:
      "# NVIDIA Corporation (NVDA) — Institutional Research Dossier\n\nDeterministic offline Stage-2 report.",
    sections: [
      {
        id: "executive-summary",
        title: "Executive Summary & Investment Thesis",
        summary: "Consensus balance and cross-horizon stance.",
        markdown:
          "Hyperscaler CoWoS-L wafer demand remains tightly booked while spot holds above SMA50 [1].",
        word_count: 260,
        key_takeaway:
          "NVDA screens BULLISH (2 Bull / 1 Neutral / 1 Bear) with a BUY house call and $206.94 EV.",
        metrics: [
          {
            label: "Desk Consensus",
            value: "BULLISH",
            sub: "2 Bull / 1 Neutral / 1 Bear",
            tone: "bull",
          },
          {
            label: "House Verdict",
            value: "BUY",
            sub: "4/5 · split agreement",
            tone: "bull",
          },
          {
            label: "Prob-Weighted EV",
            value: "$206.94",
            sub: "+5.37% vs spot",
            tone: "bull",
          },
        ],
        tables: [
          {
            title: "Multi-Desk Verdict Ledger",
            columns: ["Desk", "Signal", "Conviction", "Core Thesis"],
            rows: [
              [
                "Supply Chain Analyst",
                "BULLISH",
                "5/5",
                "CoWoS-L packaging ramp accelerates into Q4 [1]",
              ],
              [
                "Risk Analyst",
                "BEARISH",
                "2/5",
                "Export-control headlines remain an overhang [2]",
              ],
            ],
          },
        ],
        columns: [
          {
            title: "Bull Case Drivers",
            tone: "bull",
            items: ["Hyperscaler capex revisions up 14% YoY [1]"],
          },
          {
            title: "Bear / Invalidation Risks",
            tone: "bear",
            items: ["Weekly close below $190.00 breaks short-term trend [2]"],
          },
        ],
        bullets: [
          {
            lead: "Edge Summary",
            detail:
              "Spot $196.40 sits above 50-day SMA $192.10 with gross margins above 70%.",
            citation_ids: [1],
            tone: "bull",
          },
        ],
      },
      {
        id: "business-supply-chain",
        title: "Business Model & Supply-Chain Deep Dive",
        summary: "Supply-chain transmission and PageIndex filing receipts.",
        markdown:
          "TSMC CoWoS-L packaging capacity supports multi-quarter data center shipments [1].",
        word_count: 220,
        key_takeaway: "Supply Chain desk scores NVDA BULLISH (5/5) on tight wafer starts.",
        metrics: [
          { label: "Market Cap", value: "$4.82T", sub: "Spot $196.40", tone: "neutral" },
          { label: "Filings", value: "1 PageIndex", sub: "SEC 10-Q MD&A", tone: "neutral" },
          { label: "Nodes", value: "3 mapped", sub: "Foundry & cloud", tone: "neutral" },
        ],
        tables: [
          {
            title: "Supply-Chain Ripple Matrix",
            columns: ["Entity", "Direction", "Mechanism"],
            rows: [["TSM", "▲ TAILWIND", "CoWoS-L advanced packaging demand [1]"]],
          },
        ],
        bullets: [
          {
            lead: "Filing Check",
            detail: "SEC 10-Q confirms consolidated gross margins held above 70%.",
            citation_ids: [1],
            tone: "bull",
          },
        ],
      },
      {
        id: "financial-valuation",
        title: "Financial Quality & Valuation Bridge",
        summary: "Trailing P/E multiple sensitivity and margin durability.",
        markdown: "Trailing multiple of 31.4x reflects elevated earnings visibility [1].",
        word_count: 230,
        key_takeaway: "31.4x trailing P/E pairs with 70%+ gross margin resilience.",
        metrics: [
          { label: "Spot Price", value: "$196.40", sub: "USD", tone: "neutral" },
          { label: "Trailing P/E", value: "31.4x", sub: "Value desk: NEUTRAL", tone: "neutral" },
          { label: "Earnings Yield", value: "3.18%", sub: "Inverse P/E", tone: "gold" },
        ],
        tables: [
          {
            title: "Valuation & Quality Bridge",
            columns: ["Metric", "Reading", "Anchor"],
            rows: [["Trailing P/E", "31.4x", "Bull 35.6x · Base 33.1x · Bear 28.6x"]],
          },
        ],
        bullets: [
          {
            lead: "Margin Watch",
            detail: "Gross margin slip under 68% pressures valuation multiples.",
            citation_ids: [1],
            tone: "bear",
          },
        ],
      },
      {
        id: "scenario-framework",
        title: "Bull / Base / Bear Scenario Framework",
        summary: "Probability-weighted valuation targets.",
        markdown: "Expected value remains positively skewed toward Bull breakout [2].",
        word_count: 210,
        key_takeaway: "Probability-weighted EV is $206.94 (+5.37% vs spot).",
        metrics: [
          { label: "Prob-Weighted EV", value: "$206.94", sub: "+5.37%", tone: "bull" },
          { label: "Bull Upside", value: "+13.41%", sub: "35% prob", tone: "bull" },
          { label: "Bear Downside", value: "-9.00%", sub: "20% prob", tone: "bear" },
        ],
        tables: [
          {
            title: "Scenario Triggers",
            columns: ["Case", "Prob", "Target"],
            rows: [["BULL", "35%", "$222.74"]],
          },
        ],
        bullets: [
          {
            lead: "Breakout Rule",
            detail: "Confirmed close above $207.20 unlocks Bull target path.",
            citation_ids: [2],
            tone: "bull",
          },
        ],
      },
      {
        id: "technical-geometry",
        title: "Technical Regime, Positioning & Entry Geometry",
        summary: "SMA20/SMA50 spreads, RSI(14), and R:R.",
        markdown: "Spot $196.40 sits above 50-day SMA $192.10 with RSI(14) at 54.2 [2].",
        word_count: 215,
        key_takeaway: "Uptrend holds (+2.24% vs SMA50, RSI 54.2) inside $186.34–$207.20.",
        metrics: [
          { label: "Trend", value: "UPTREND", sub: "Momentum: BULLISH", tone: "bull" },
          { label: "RSI (14)", value: "54.2", sub: "Balanced", tone: "neutral" },
          { label: "50d SMA", value: "$192.10", sub: "+2.24% above", tone: "bull" },
        ],
        tables: [
          {
            title: "Key Price Levels",
            columns: ["Level", "Price", "Role"],
            rows: [["Hard Invalidation", "$190.00", "Thesis stop trigger"]],
          },
        ],
        bullets: [
          {
            lead: "Stop Discipline",
            detail: "Respect hard invalidation below $190.00 support.",
            citation_ids: [2],
            tone: "bear",
          },
        ],
      },
      {
        id: "premortem-risks",
        title: "Pre-Mortem, Adversarial Risks & Catalyst Watchlist",
        summary: "Failure modes and desk invalidation triggers.",
        markdown: "Export licensing curbs and macro rate spikes are primary failure paths [2].",
        word_count: 225,
        key_takeaway: "Thesis fails if NVDA loses $190.00 alongside margin compression.",
        metrics: [
          { label: "Verified Claims", value: "3/3", sub: "Audited telemetry", tone: "neutral" },
          { label: "Evidence Math", value: "9.16/10", sub: "92% score", tone: "neutral" },
          { label: "5d Receipt", value: "+4.30% (HIT)", sub: "+3.15% vs SPY", tone: "bull" },
        ],
        tables: [
          {
            title: "Pre-Mortem Failure Modes",
            columns: ["Risk", "Signal", "Threshold"],
            rows: [["Rates Headwind", "10Y yields spike", "Close below $190.00"]],
          },
        ],
        bullets: [
          {
            lead: "Audit Cadence",
            detail: "Re-verify telemetry against next SEC 10-Q filing.",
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
        source: "Yahoo Finance Technicals",
        status: "VERIFIED",
      },
      {
        claim: "NVDA RSI(14)",
        claimed_value: "54.2",
        observed_value: "54.2",
        delta: "0.0 pts",
        tolerance_rule: "±0.5 RSI",
        source: "Technical Snapshot",
        status: "VERIFIED",
      },
    ],
    evidence_math: [
      { key: "news_coverage", label: "News Coverage", earned: 2.3, max: 2.5, note: "4 desks" },
      { key: "price_data", label: "Price Data Quality", earned: 2.0, max: 2.0, note: "Live OHLCV" },
      { key: "technicals", label: "Technical Indicators", earned: 1.0, max: 1.0, note: "SMA/RSI" },
      { key: "filings", label: "Primary Filings (SEC / HKEX)", earned: 0.5, max: 0.5, note: "SEC 10-Q" },
      { key: "macro_data", label: "Macro & Benchmark Data", earned: 0.88, max: 1.0, note: "FRED DGS10" },
      { key: "source_diversity", label: "Source Diversity", earned: 0.88, max: 1.0, note: "3 domains" },
      { key: "validation", label: "Claim & Reasoning Validation", earned: 1.6, max: 2.0, note: "4/4 passed" },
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
          trend: "uptrend",
        },
      ],
      filings: [
        {
          title: "NVDA Form 10-Q (SEC EDGAR)",
          section_path: "Part I > Item 2 — MD&A",
          page_number: 14,
          quote: "Data Center revenue expanded on Blackwell ramp while gross margins held above 70%.",
        },
      ],
      news_macro: [
        {
          title: "FRED 10-Year Treasury Yield (DGS10)",
          domain: "fred.stlouisfed.org",
          quote: "Benchmark SPY 5d move +1.15%.",
        },
      ],
    },
    outcome_receipt: {
      entry_price: 196.4,
      exit_price: 204.85,
      actual_change_pct: 4.3,
      benchmark_ticker: "SPY",
      benchmark_change_pct: 1.15,
      excess_return_pct: 3.15,
      correct: true,
      horizon_days: 5,
      published_at: "2026-12-20T16:00:00Z",
      zero_lookahead_cutoff: "2026-12-15T14:30:00Z",
    },
    sources: [
      {
        id: "src-1",
        url: "https://www.sec.gov/edgar/browse/?ticker=NVDA",
        title: "NVDA Form 10-Q (SEC EDGAR)",
        domain: "sec.gov",
        summary: "Primary filing confirming gross margin resilience above 70%.",
        source_type: "sec_filing",
        section_path: "Part I > Item 2 — MD&A",
        page_number: 14,
        quote: "Consolidated gross margins held above 70%.",
        verified: true,
      },
      {
        id: "src-2",
        url: "https://finance.yahoo.com/quote/NVDA",
        title: "NVDA Live Market Telemetry",
        domain: "finance.yahoo.com",
        summary: "Spot $196.40 above SMA50 $192.10 with RSI(14) 54.2.",
        source_type: "web_news",
        verified: true,
      },
    ],
    source_card_ids: [101, 102, 103, 104],
    model_used: "deterministic-stage2-synthesis",
    generated_at: "2026-12-25T10:30:00Z",
    ...overrides,
  };
}

function makeRuleBasedVerdict(
  overrides: Partial<ChiefVerdictWithSnapshot> = {},
): ChiefVerdictWithSnapshot {
  return {
    ticker: "NVDA",
    action: "BUY",
    conviction: 4,
    deciding_reason:
      "The weight of the analyst bench leans bullish (2 bullish, 1 bearish, 1 neutral).",
    summary:
      "Across 4 analysts the bench reads 2 bullish, 1 bearish, 1 neutral. The house call follows the weighted balance of their conviction.",
    agreement: "split",
    dissent: "",
    risk_assessment: "",
    analysts: [
      {
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        signal: "BULLISH",
        conviction: 5,
        one_line: "TSMC CoWoS-L packaging ramp accelerates into Q4.",
      },
      {
        agent_id: 2,
        agent_name: "Momentum Analyst",
        signal: "BULLISH",
        conviction: 4,
        one_line: "Relative strength leads semiconductors above SMA50.",
      },
      {
        agent_id: 3,
        agent_name: "Value Analyst",
        signal: "NEUTRAL",
        conviction: 3,
        one_line: "Trailing 31.4x multiple balances margin durability.",
      },
      {
        agent_id: 4,
        agent_name: "Risk Analyst",
        signal: "BEARISH",
        conviction: 2,
        one_line: "Export licensing review remains an overhang.",
      },
    ],
    generated_at: "2026-12-25T11:00:00Z",
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Near-term CoWoS demand momentum.",
        window: "5d",
      },
      medium: {
        stance: "BUY",
        conviction: 4,
        why: "Blackwell deliveries expand gross profit dollars.",
        window: "1–3m",
      },
      long: {
        stance: "HOLD",
        conviction: 3,
        why: "Custom ASIC competition tempers out-year expansion.",
        window: "6–12m",
      },
    },
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearTickerNotes();
  clearPinnedTickers();
  clearPortfolioState();
  document.body.style.overflow = "";
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  clearTickerNotes();
  clearPinnedTickers();
  clearPortfolioState();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  document.body.style.overflow = "";
});

// ═════════════════════════════════════════════════════════════════════════════
// 1. FullResearchDossierPanel — Deterministic Offline Synthesis & Resilience
// ═════════════════════════════════════════════════════════════════════════════

describe("FullResearchDossierPanel deterministic offline resilience", () => {
  it("1. renders pre-generation CTA cleanly when dossier does not exist yet and triggers Stage-2 generation on click", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValue(null);
    vi.mocked(api.generateTickerDossier).mockResolvedValue(
      makeSixSectionDossier(),
    );

    renderWithProviders(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const ctaBtn = await screen.findByRole("button", {
      name: /Generate Full Research Dossier/i,
    });
    expect(ctaBtn).toBeEnabled();
    expect(
      screen.getByText(/100% grounded in Stage-1 telemetry & filings/i),
    ).toBeInTheDocument();
    expect(screen.getByText("6 Research Sections")).toBeInTheDocument();
    expect(screen.getByText("7-Dim Evidence Math")).toBeInTheDocument();

    fireEvent.click(ctaBtn);

    await waitFor(() => {
      expect(api.generateTickerDossier).toHaveBeenCalledWith("NVDA");
    });
    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
  });

  it("2. renders all 6 deterministic offline sections, executive bottom line, scenario matrix, and section TOC", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValue(
      makeSixSectionDossier(),
    );

    renderWithProviders(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();

    const bottomLine = screen.getByTestId("dossier-executive-bottom-line");
    expect(bottomLine).toHaveTextContent(
      /NVIDIA Corporation \(NVDA\) carries a BULLISH Stage-2 deterministic consensus/i,
    );
    expect(bottomLine.textContent).not.toContain("Ticker:**");
    expect(bottomLine.textContent).not.toContain("Verdict:**");

    const toc = screen.getByTestId("dossier-section-toc");
    expect(within(toc).getByTestId("dossier-toc-btn-executive-summary")).toBeInTheDocument();
    expect(within(toc).getByTestId("dossier-toc-btn-business-supply-chain")).toBeInTheDocument();
    expect(within(toc).getByTestId("dossier-toc-btn-financial-valuation")).toBeInTheDocument();
    expect(within(toc).getByTestId("dossier-toc-btn-scenario-framework")).toBeInTheDocument();
    expect(within(toc).getByTestId("dossier-toc-btn-technical-geometry")).toBeInTheDocument();
    expect(within(toc).getByTestId("dossier-toc-btn-premortem-risks")).toBeInTheDocument();

    for (const num of ["01", "02", "03", "04", "05", "06"]) {
      expect(screen.getByText(`Section ${num}`)).toBeInTheDocument();
    }
    expect(screen.getByTestId("scenario-matrix-desktop-table")).toBeInTheDocument();
    expect(screen.getByTestId("scenario-matrix-mobile-cards")).toBeInTheDocument();
  });

  it("3. switches to Audit Proof & Raw Data tab and renders 7-dim Evidence Math, Claim Audit, Outcome Receipt, and 4-tab Raw Data Locker", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValue(
      makeSixSectionDossier(),
    );

    renderWithProviders(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const auditTab = await screen.findByRole("tab", {
      name: /Audit Proof & Raw Data/i,
    });
    fireEvent.click(auditTab);

    expect(auditTab).toHaveAttribute("aria-selected", "true");
    const panel = screen.getByRole("tabpanel", {
      name: /Audit Proof and Raw Data/i,
    });

    expect(within(panel).getByTestId("evidence-math-formula")).toBeInTheDocument();
    const claimRows = within(panel).getAllByTestId("dossier-audit-claim-row");
    expect(claimRows).toHaveLength(3);
    expect(within(panel).getByText("NVDA Spot Price")).toBeInTheDocument();
    expect(within(panel).getByText("NVDA 50-day SMA")).toBeInTheDocument();
    expect(within(panel).getByText("NVDA RSI(14)")).toBeInTheDocument();

    // 5-Day Outcome Proof Receipt
    expect(within(panel).getByText(/\+4\.30%/)).toBeInTheDocument();
    expect(within(panel).getByText(/SPY/i)).toBeInTheDocument();

    // 4-tab Raw Data Locker
    expect(within(panel).getByRole("tab", { name: /Prices & Fundamentals/i })).toBeInTheDocument();
    expect(within(panel).getByRole("tab", { name: /Technicals/i })).toBeInTheDocument();
    expect(within(panel).getByRole("tab", { name: /Filing MD&A Quotes/i })).toBeInTheDocument();
    expect(within(panel).getByRole("tab", { name: /News & Macro/i })).toBeInTheDocument();
  });

  it("4. renders HKEX (0700.HK) deterministic offline dossier strictly in HK$ currency across EV and scenarios", async () => {
    const hkDossier = makeSixSectionDossier({
      ticker: "0700.HK",
      executive_summary:
        "Tencent Holdings (0700.HK) screens BULLISH at HK$388.40 with HK$100B+ buyback support [1].",
      scenarios: [
        {
          case: "Bull",
          probability_pct: 35,
          target_price: 432.0,
          expected_return_pct: 11.23,
          trigger: "Breakout above HK$409.80 resistance.",
          invalidation: "Close below HK$374.20 SMA50.",
        },
        {
          case: "Base",
          probability_pct: 45,
          target_price: 405.0,
          expected_return_pct: 4.27,
          trigger: "Steady domestic gaming billings.",
          invalidation: "Close below HK$363.00 support.",
        },
        {
          case: "Bear",
          probability_pct: 20,
          target_price: 350.0,
          expected_return_pct: -9.89,
          trigger: "Macro ad-spend slowdown.",
          invalidation: "Reclaim above HK$409.80.",
        },
      ],
      raw_data_locker: {
        prices: [
          {
            ticker: "0700.HK",
            price: 388.4,
            pe_ratio: 17.6,
            market_cap: 3.61e12,
            currency: "HKD",
          },
        ],
        technicals: [
          {
            ticker: "0700.HK",
            current_price: 388.4,
            sma_50: 374.2,
            rsi_14: 56.8,
          },
        ],
        filings: [],
        news_macro: [],
      },
      outcome_receipt: null,
    });
    vi.mocked(api.fetchTickerDossier).mockResolvedValue(hkDossier);

    renderWithProviders(
      <FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />,
    );

    expect(
      await screen.findByText(/0700\.HK Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
    const mobileCards = screen.getByTestId("scenario-matrix-mobile-cards");
    expect(mobileCards).toHaveTextContent("HK$432.00");
    expect(mobileCards).toHaveTextContent("HK$405.00");
    expect(mobileCards).toHaveTextContent("HK$350.00");
  });

  it("5. sanitizes thesis helpers and Save to Note output with zero Ticker:** / Verdict:** / [SOURCE:] leakage", async () => {
    const dossier = makeSixSectionDossier({
      executive_summary:
        "NVIDIA Corporation (NVDA) maintains BULLISH momentum above $192.10 [SOURCE: SEC 10-Q] [1]..",
    });
    vi.mocked(api.fetchTickerDossier).mockResolvedValue(dossier);

    const noteSummary = buildDossierNoteSummary(dossier);
    expect(noteSummary.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(noteSummary).not.toContain("[SOURCE:");
    expect(noteSummary).not.toContain("Ticker:**");
    expect(noteSummary).not.toContain("Verdict:**");
    expect(noteSummary).not.toContain("..");

    const execMemo = buildDossierExecMemo(dossier);
    expect(execMemo).not.toContain("[SOURCE:");
    expect(execMemo).not.toContain("Ticker:**");
    expect(execMemo).not.toContain("Verdict:**");

    renderWithProviders(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
    const saveBtn = await screen.findByTestId("dossier-save-note-btn");
    fireEvent.click(saveBtn);

    expect(saveBtn).toHaveAttribute("data-saved", "true");
    const savedNote = getTickerNote("NVDA");
    expect(savedNote).not.toBeNull();
    expect(savedNote?.note.length ?? 0).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(savedNote?.note ?? "").not.toContain("Ticker:**");
    expect(savedNote?.note ?? "").not.toContain("Verdict:**");
  });

  it("6. surfaces concise offline recovery alert on engine error and recovers into 6-section dossier via Retry Generate", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValue(null);
    vi.mocked(api.generateTickerDossier)
      .mockRejectedValueOnce(new Error("connect ECONNREFUSED 127.0.0.1:11434"))
      .mockResolvedValueOnce(makeSixSectionDossier());

    renderWithProviders(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: /Generate Full Research Dossier/i,
      }),
    );

    const recovery = await screen.findByTestId("dossier-generate-error-recovery");
    expect(within(recovery).getByTestId("dossier-error-hint")).toHaveTextContent(
      "Engine offline — start Ollama or switch provider.",
    );
    const settingsLink = within(recovery).getByTestId("dossier-error-settings-link");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    assertNoNestedInteractives(recovery);

    fireEvent.click(within(recovery).getByTestId("dossier-retry-generate-btn"));

    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
  });

  it("7. filters sections via keyword search bar and toggles Collapse All / Expand All cleanly", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValue(
      makeSixSectionDossier(),
    );

    renderWithProviders(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const searchInput = await screen.findByTestId("dossier-section-search-input");
    fireEvent.change(searchInput, { target: { value: "SMA50" } });

    const countPill = screen.getByTestId("dossier-section-search-count");
    expect(countPill).toHaveAttribute("data-active", "true");
    expect(countPill).toHaveTextContent(/Matching \d+ of 6 sections/i);

    fireEvent.click(screen.getByTestId("dossier-section-search-clear"));
    expect(countPill).toHaveTextContent("6 sections");

    const collapseAllBtn = screen.getByTestId("dossier-collapse-all-btn");
    fireEvent.click(collapseAllBtn);
    expect(collapseAllBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByTestId("dossier-section-body-executive-summary"),
    ).toHaveAttribute("data-collapsed", "true");

    fireEvent.click(collapseAllBtn);
    expect(collapseAllBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByTestId("dossier-section-body-executive-summary"),
    ).toHaveAttribute("data-collapsed", "false");
  });

  it("8. enforces zero nested interactive elements and mobile-safe wrapping across rendered dossier panel", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValue(
      makeSixSectionDossier(),
    );

    const { container } = renderWithProviders(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    await screen.findByText(/NVDA Institutional Initiation Dossier/i);
    assertNoNestedInteractives(container);

    const bottomLine = screen.getByTestId("dossier-executive-bottom-line");
    expect(bottomLine.className).toContain("break-words");
    const sectionsContainer = screen.getByTestId("dossier-sections-container");
    expect(sectionsContainer.className).toContain("min-w-0");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. HouseVerdictInspectDrawer — Rule-Based Offline Verdicts & Flows
// ═════════════════════════════════════════════════════════════════════════════

describe("HouseVerdictInspectDrawer rule-based offline verdicts and flows", () => {
  it("9. renders deterministic rule-based House Verdict cleanly for US (NVDA) without calling mutating fetchChiefVerdict", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeRuleBasedVerdict(),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={77}
        onClose={vi.fn()}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          action: "BUY",
          conviction: 4,
          returnPct: 4.3,
          benchmarkTicker: "SPY",
          excessPct: 3.15,
          createdAt: "2026-12-25",
        }}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await waitFor(() => {
      expect(api.fetchStoredChiefVerdict).toHaveBeenCalledWith("NVDA", 77);
    });
    expect(api.fetchChiefVerdict).not.toHaveBeenCalled();

    expect(within(dialog).getByText("NVDA")).toBeInTheDocument();
    expect(within(dialog).getByText("NVIDIA")).toBeInTheDocument();
    expect(within(dialog).getByTestId("house-verdict-action-pill")).toHaveTextContent(
      "BUY",
    );
    expect(
      within(dialog).getByTestId("house-verdict-agreement-pill"),
    ).toHaveTextContent("split");
    expect(
      within(dialog).getByText(
        /The weight of the analyst bench leans bullish \(2 bullish, 1 bearish, 1 neutral\)\./i,
      ),
    ).toBeInTheDocument();

    // Must never leak internal offline/model failure phrases
    expect(dialog.textContent?.toLowerCase()).not.toContain("model failed");
    expect(dialog.textContent?.toLowerCase()).not.toContain("unavailable");
  });

  it("10. renders rule-based House Verdict cleanly for HKEX (0700.HK) with bilingual subtitle and ^HSI benchmark", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeRuleBasedVerdict({
        ticker: "0700.HK",
        action: "BUY",
        conviction: 4,
        deciding_reason:
          "The weight of the analyst bench leans bullish (3 bullish, 1 neutral).",
        agreement: "aligned",
        analysts: [
          {
            agent_id: 1,
            agent_name: "Supply Chain Analyst",
            signal: "BULLISH",
            conviction: 4,
            one_line: "WeChat Video Accounts monetization expands operating leverage.",
          },
          {
            agent_id: 2,
            agent_name: "Value Analyst",
            signal: "BULLISH",
            conviction: 4,
            one_line: "HK$100B+ buyback program supports shareholder yield.",
          },
        ],
      }),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="0700.HK"
        onClose={vi.fn()}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          action: "BUY",
          conviction: 4,
          returnPct: 3.65,
          excessPct: 2.45,
        }}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    expect(within(dialog).getByText("0700.HK")).toBeInTheDocument();
    expect(within(dialog).getByText("Tencent 騰訊")).toBeInTheDocument();

    const ribbon = await within(dialog).findByTestId("house-verdict-outcome-ribbon");
    expect(ribbon).toHaveTextContent("HIT +3.65%");
    expect(ribbon).toHaveTextContent("vs ^HSI +2.45%");
  });

  it("11. suppresses raw metadata stubs (Ticker:** NVDA / **Verdict:** BUY) in drawer UI, audit markdown, and note summary", async () => {
    const stubbyVerdict: ChiefVerdictWithSnapshot = makeRuleBasedVerdict({
      deciding_reason:
        "The weight of the analyst bench leans bullish (2 bullish, 1 neutral).",
      analyst_snapshot: [
        {
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          signal: "BULLISH",
          conviction: 5,
          one_line: "Ticker:** NVDA",
          key_catalyst: "CoWoS-L capacity expands 20% QoQ.",
        },
        {
          agent_id: 2,
          agent_name: "Momentum Analyst",
          signal: "BULLISH",
          conviction: 4,
          one_line: "**Verdict:** BUY",
          key_catalyst: "",
        },
        {
          agent_id: 3,
          agent_name: "Value Analyst",
          signal: "NEUTRAL",
          conviction: 3,
          one_line: "**Signal:** NEUTRAL",
          key_catalyst: "Gross margins remain above 70%.",
        },
      ],
    });
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(stubbyVerdict);

    renderWithProviders(
      <HouseVerdictInspectDrawer ticker="NVDA" verdictId={88} onClose={vi.fn()} />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    const snapshot = await within(dialog).findByTestId(
      "house-verdict-analyst-snapshot",
    );

    // Catalyst fallback renders cleanly; raw metadata stubs NEVER appear
    expect(snapshot).toHaveTextContent("CoWoS-L capacity expands 20% QoQ.");
    expect(snapshot).toHaveTextContent("Gross margins remain above 70%.");
    expect(snapshot.textContent).not.toContain("Ticker:**");
    expect(snapshot.textContent).not.toContain("**Verdict:**");
    expect(snapshot.textContent).not.toContain("**Signal:**");

    const auditMd = buildHouseVerdictAuditMarkdown(stubbyVerdict, null, "NVDA");
    expect(auditMd).not.toContain("Ticker:**");
    expect(auditMd).not.toContain("**Verdict:**");
    expect(auditMd).not.toContain("**Signal:**");
    expect(auditMd).toContain("CoWoS-L capacity expands 20% QoQ.");

    const noteText = buildHouseVerdictNoteSummary(stubbyVerdict);
    expect(noteText.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(noteText).not.toContain("Ticker:**");
    expect(noteText).not.toContain("**Verdict:**");
  });

  it("12. executes Copy Audit flow cleanly with Markdown payload, Copied state, and tick desk sound", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeRuleBasedVerdict(),
    );
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(
      <HouseVerdictInspectDrawer ticker="NVDA" verdictId={91} onClose={vi.fn()} />,
    );

    const copyBtn = await screen.findByTestId("house-verdict-copy-btn");
    await waitFor(() => expect(copyBtn).toBeEnabled());

    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledTimes(1);
    });
    const copiedMarkdown = copySpy.mock.calls[0][0];
    expect(copiedMarkdown).toContain("# NVDA — House Verdict Audit (BUY · 4/5)");
    expect(copiedMarkdown).toContain("## Deciding Factor");
    expect(copiedMarkdown).toContain("## 4-Desk Vote Snapshot");
    expect(copiedMarkdown).not.toContain("Ticker:**");
    expect(copiedMarkdown).not.toContain("[SOURCE:");

    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("13. executes Save to Note flow cleanly, persisting capped summary to ticker-notes-store and playing complete sound", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeRuleBasedVerdict(),
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={92}
        onClose={vi.fn()}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          returnPct: 4.3,
        }}
      />,
    );

    const saveBtn = await screen.findByTestId("house-verdict-save-note-btn");
    await waitFor(() => expect(saveBtn).toBeEnabled());

    fireEvent.click(saveBtn);

    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn).toHaveTextContent("Saved");
    expect(soundSpy).toHaveBeenCalledWith("complete");

    const saved = getTickerNote("NVDA");
    expect(saved).not.toBeNull();
    expect(saved?.note).toContain("[House Call · BUY · 4/5 · HIT +4.30%]");
    expect(saved?.note.length ?? 0).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
  });

  it("14. executes Mark Reviewed / Reviewed toggle for HKEX canonical alias (700.HK -> 0700.HK) with solid emerald state", async () => {
    expect(canonicalizeHouseVerdictTicker("700.HK")).toBe("0700.HK");
    expect(canonicalizeHouseVerdictTicker("00700.hk")).toBe("0700.HK");

    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeRuleBasedVerdict({ ticker: "0700.HK" }),
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(
      <HouseVerdictInspectDrawer ticker="700.HK" onClose={vi.fn()} />,
    );

    const reviewedBtn = await screen.findByTestId("house-verdict-reviewed-btn");
    await waitFor(() => expect(reviewedBtn).toBeEnabled());

    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewedBtn).toHaveTextContent("Mark Reviewed");

    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewedBtn).toHaveAttribute("data-reviewed", "true");
    expect(reviewedBtn).toHaveTextContent("Reviewed");
    expect(reviewedBtn.className).toContain("bg-emerald-50");
    expect(reviewedBtn.className).toContain("dark:bg-[#0f2922]");
    expect(readStoredReviewed()).toEqual(["0700.HK"]);
    expect(soundSpy).toHaveBeenCalledWith("complete");

    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewedBtn).toHaveTextContent("Mark Reviewed");
    expect(readStoredReviewed()).toEqual([]);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("15. preserves outcomeContext and Open Decision Desk CTA in fallback state and closes cleanly on Escape", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockRejectedValue(
      new Error("No stored house verdict found for 'NVDA'."),
    );
    const onClose = vi.fn();

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={404}
        onClose={onClose}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          action: "BUY",
          conviction: 4,
          returnPct: 4.3,
          benchmarkTicker: "SPY",
          excessPct: 2.15,
        }}
      />,
    );

    const fallback = await screen.findByTestId("house-verdict-fallback");
    expect(within(fallback).getByTestId("house-verdict-outcome-ribbon")).toHaveTextContent(
      "HIT +4.30%",
    );
    expect(within(fallback).getByRole("button", { name: /Retry/i })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Open Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("16. dispatches OPEN_EVIDENCE_CHAT_EVENT on Ask Chat and toggles Pin state cleanly", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeRuleBasedVerdict(),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer ticker="NVDA" verdictId={99} onClose={vi.fn()} />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    const pinBtn = within(dialog).getByTestId("house-verdict-pin-btn");
    await waitFor(() => expect(pinBtn).toBeEnabled());

    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(isTickerPinned("NVDA")).toBe(true);

    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(isTickerPinned("NVDA")).toBe(false);

    const chatListener = vi.fn();
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    try {
      fireEvent.click(within(dialog).getByRole("button", { name: /Ask Chat/i }));
      expect(chatListener).toHaveBeenCalledTimes(1);
      const evt = chatListener.mock.calls[0][0] as CustomEvent<OpenEvidenceChatDetail>;
      expect(evt.detail).toEqual({ ticker: "NVDA" });
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    }
  });

  it("17. enforces mobile-safe wrapping and zero nested interactive elements inside HouseVerdictInspectDrawer", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeRuleBasedVerdict(),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer ticker="NVDA" verdictId={100} onClose={vi.fn()} />,
    );

    const drawer = await screen.findByTestId("house-verdict-inspect-drawer");
    await within(drawer).findByTestId("house-verdict-action-pill");

    expect(drawer.className).toContain("overflow-x-hidden");
    expect(drawer.className).toContain("max-w-full");

    const footer = within(drawer).getByTestId("house-verdict-footer");
    expect(footer.className).toContain("min-w-0");
    expect(footer.className).toContain("max-w-full");
    expect(footer.className).toContain("flex-wrap");

    assertNoNestedInteractives(drawer);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. Source Hygiene & Solid Opaque Craft Guards
// ═════════════════════════════════════════════════════════════════════════════

describe("Solid opaque craft & backend preflight source hygiene", () => {
  it("18. HouseVerdictInspectDrawer.tsx contains zero .al-glass, backdrop-blur, /10 washes, or dark:bg-*-950/ tokens", () => {
    const filePath = path.resolve(
      __dirname,
      "../components/HouseVerdictInspectDrawer.tsx",
    );
    const source = fs.readFileSync(filePath, "utf8");

    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    expect(source).not.toMatch(/\/10\b/);
    expect(source).not.toMatch(/dark:bg-[a-z]+-950\//);

    // Explicit solid opaque dark-mode surfaces preserved
    expect(source).toContain("dark:bg-[#0f2922]");
    expect(source).toContain("dark:bg-[#0d241b]");
    expect(source).toContain("dark:bg-[#241d0c]");
  });

  it("19. FullResearchDossierPanel.tsx contains zero .al-glass, backdrop-blur, dark:bg-*-950/, or colored /10 washes", () => {
    const filePath = path.resolve(
      __dirname,
      "../components/FullResearchDossierPanel.tsx",
    );
    const source = fs.readFileSync(filePath, "utf8");

    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    expect(source).not.toMatch(/dark:bg-[a-z]+-950\//);
    expect(source).not.toMatch(
      /bg-(?:emerald|amber|red|rose|sky|blue|indigo|violet|purple|yellow|orange|green|teal|cyan|slate|zinc|neutral|gray)-\d+\/10\b/,
    );
    expect(source).toContain("dark:bg-[#241d0c]");
  });

  it("20. backend chief_strategist.py and dossier_service.py lock in instant-offline LLM preflight & stub sanitization contracts", () => {
    const strategistPath = path.resolve(
      __dirname,
      "../../../backend/app/services/chief_strategist.py",
    );
    const dossierPath = path.resolve(
      __dirname,
      "../../../backend/app/services/dossier_service.py",
    );
    const strategistSource = fs.readFileSync(strategistPath, "utf8");
    const dossierSource = fs.readFileSync(dossierPath, "utf8");

    // chief_strategist.py instant-offline preflight + stub sanitization
    expect(strategistSource).toContain("_ORIG_CALL_LLM = call_llm");
    expect(strategistSource).toContain("async def _is_verdict_llm_ready() -> bool:");
    expect(strategistSource).toContain("if call_llm is not _ORIG_CALL_LLM:");
    expect(strategistSource).toContain("if await _is_verdict_llm_ready():");
    expect(strategistSource).toContain("_sanitize_verdict_text");

    // dossier_service.py BYO preflight before call_llm_fast
    const byoStart = dossierSource.indexOf(
      "async def _optional_byo_enrich_executive_summary",
    );
    expect(byoStart).toBeGreaterThan(-1);
    const byoBlock = dossierSource.slice(byoStart, byoStart + 3200);
    expect(byoBlock).toContain("check_llm_health");
    expect(byoBlock).toContain("timeout=3");
    expect(byoBlock.indexOf("check_llm_health")).toBeLessThan(
      byoBlock.indexOf("call_llm_fast("),
    );
  });
});
