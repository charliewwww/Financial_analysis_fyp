/**
 * Unit tests for Track 18A — Institutional Tear-Sheet Signal Detail (/signals/[id]):
 * - 4-Tile KPI Strip (Signal & Conviction, Audited Evidence, Validation & Citations, 5d Realized Outcome / Pending Resolution)
 * - 3-Row Thesis Ledger Table (Core Thesis, Key Catalyst, Invalidation / Risk) with clickable [N] citations
 * - 3-Horizon Stance Table (Short 5d, Medium 1-3m, Long 6-12m) desktop table + mobile stacked cards
 * - Price & Technical Snapshot Strip (Spot, 20d SMA, 50d SMA, Support / Stop, Resistance, RSI (14))
 *   from both standard snapshots and raw_pipeline_state.{prices, technicals}
 * - Structured Analyst Memo Breakdown defaulting to scannable bullet checklist + Compact View / Full Prose toggle
 * - Clickable [1] citation opening CitationDrawer, Ask Chat event dispatch, and print-ready classes
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SignalDetailPage from "@/app/signals/[id]/page";
import { OPEN_EVIDENCE_CHAT_EVENT, type OpenEvidenceChatDetail } from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import {
  LEVEL_ALERTS_STORAGE_KEY,
  armTickerPlanAlerts,
  clearAllLevelAlerts,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  TICKER_NOTE_MAX_LENGTH,
  clearTickerNotes,
  getTickerNote,
} from "@/lib/ticker-notes-store";
import {
  TRADE_JOURNAL_STORAGE_KEY,
  addTradeJournalEntry,
  clearTradeJournal,
  readTradeJournal,
} from "@/lib/trade-journal-store";
import type { AgentSummary, Prediction, SignalCard } from "@/types/api";

const mockFetchSignalCard = vi.fn();
const mockFetchSignalPredictions = vi.fn();
const mockFetchSignals = vi.fn();
const mockFetchAgents = vi.fn();

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "77" }),
  usePathname: () => "/signals/77",
}));

vi.mock("@/lib/api", () => ({
  fetchSignalCard: (...args: unknown[]) => mockFetchSignalCard(...args),
  fetchSignalPredictions: (...args: unknown[]) => mockFetchSignalPredictions(...args),
  fetchSignals: (...args: unknown[]) => mockFetchSignals(...args),
  fetchAgents: (...args: unknown[]) => mockFetchAgents(...args),
}));

const MOCK_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain & semiconductor checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Price action & volume momentum",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Valuation multiples & FCF yield",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Downside scenarios & concentration risk",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
];

const RESOLVED_PREDICTION: Prediction = {
  id: 501,
  signal_card_id: 77,
  report_id: null,
  ticker: "NVDA",
  price_at_report: 196.4,
  change_1w_at_report: 2.1,
  price_1w_later: 205.8,
  actual_change_1w: 4.8,
  checked_at: "2026-06-19T16:00:00Z",
  prediction_correct: true,
  ai_direction: "BULLISH",
  ai_predicted_change: "+4% to +7%",
  ai_reasoning: "Blackwell shipment cadence supports upside expansion.",
  ai_risk: "Daily close below $180.00 breaks breakout structure.",
};

type RawStateCard = SignalCard & {
  raw_pipeline_state?: {
    prices?: Array<Record<string, unknown>>;
    technicals?: Array<Record<string, unknown>>;
  };
};

const TEAR_SHEET_CARD: RawStateCard = {
  id: 77,
  ticker: "NVDA",
  run_id: "run-77",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 4,
  one_line: "Blackwell rack deliveries lift datacenter revenue [1] while foundry capacity stays tight [2].",
  key_catalyst: "Data Center revenue expanded 42% YoY in Q1 FY2027 [1] alongside CoWoS expansion [2].",
  key_risk: "Invalidated on a daily close below $180.00 if U.S. export rules tighten [2].",
  confidence: 0.88,
  signal_type: "FUNDAMENTAL_SHIFT",
  conviction_stated: true,
  validation_score: "PASSED",
  supply_chain_impact: [
    { ticker: "TSM", direction: "▲", reason: "CoWoS advanced packaging fully booked through Q4." },
  ],
  horizons: {
    short: {
      stance: "BUY",
      conviction: 4,
      why: "Momentum holds above 20d SMA with strong institutional inflows [1].",
      invalidated_if: "Daily close below $180.00",
    },
    medium: {
      stance: "BUY",
      conviction: 5,
      why: "Blackwell gross-margin expansion lifts FY2027 earnings visibility [1].",
      invalidated_if: "Hyperscaler capex guidance cut >10%",
    },
    long: {
      stance: "HOLD",
      conviction: 3,
      why: "Custom ASIC competition moderates multiple expansion over 12 months [2].",
      invalidated_if: "Data center market share slips below 75%",
    },
  },
  raw_pipeline_state: {
    prices: [{ ticker: "NVDA", price: 196.4, change_1d_pct: 1.8, currency: "USD" }],
    technicals: [
      {
        ticker: "NVDA",
        current_price: 196.4,
        sma_20: 188.2,
        sma_50: 176.5,
        support_level: 182.0,
        resistance_level: 229.2,
        rsi_14: 61.4,
        trend: "Uptrend",
      },
    ],
  },
  numerical_claims: [
    {
      claim: "Data Center revenue rose 42% YoY in Q1 FY2027.",
      verified: true,
      source: "NVIDIA Form 10-Q p. 14",
    },
    {
      claim: "NVDA spot $196.40 sits above 50d SMA $176.50.",
      verified: true,
      source: "Market Snapshot",
    },
  ],
  sources: [
    {
      id: "src-1",
      url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
      title: "NVIDIA Q1 FY2027 Form 10-Q",
      domain: "sec.gov",
      source_type: "sec_filing",
      section_path: "Part I > Item 2 — MD&A > Data Center Revenue",
      page_number: 14,
      quote: "Data Center revenue increased 42% year-over-year driven by Blackwell architecture demand.",
      retrieval_method: "page_index",
      published: "2026-05-28",
      verified: true,
    },
    {
      id: "src-2",
      url: "https://www.reuters.com/technology/nvda-cowos-2026",
      title: "TSMC expands CoWoS packaging capacity for hyperscaler AI demand",
      domain: "reuters.com",
      source_type: "web_news",
      quote: "Foundry utilization remains fully booked through Q4.",
      retrieval_method: "hybrid_rrf",
      published: "2026-06-10",
      verified: true,
    },
  ],
  sector_context: "AI Semiconductors",
  analysis_text: [
    "## THESIS",
    "Blackwell rack deliveries lift datacenter revenue [1] while foundry capacity stays tight [2].",
    "",
    "## EVIDENCE",
    "Form 10-Q confirms Data Center revenue surged 42.5% YoY to $26.3 billion vs. consensus expectations [1]. Hyperscaler U.S. capex budgets accelerated into Q3 on rack-scale Blackwell orders [1]. TSMC CoWoS packaging lines remain fully allocated through year-end [2].",
    "",
    "## RISK ASSESSMENT",
    "- **Export Controls**: Tighter semiconductor export limits could pressure China shipments [2].",
    "- **Technical Support**: A close below $180.00 invalidates near-term breakout momentum.",
  ].join("\n"),
  rag_metadata: {
    total_results: 2,
    page_index_hits: 1,
    hybrid_hits: 1,
    memory_hits: 0,
  },
  created_at: "2026-06-12T10:00:00Z",
  status: "published",
};

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <SignalDetailPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mockFetchSignalCard.mockResolvedValue(TEAR_SHEET_CARD);
  mockFetchSignalPredictions.mockResolvedValue([RESOLVED_PREDICTION]);
  mockFetchSignals.mockResolvedValue({
    items: [TEAR_SHEET_CARD],
    total: 1,
    page: 1,
    page_size: 16,
  });
  mockFetchAgents.mockResolvedValue(MOCK_AGENTS);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("SignalDetailPage Institutional Tear-Sheet", () => {
  it("renders the 4-tile KPI Strip and 3-row Thesis Ledger Table with clickable citations", async () => {
    renderPage();

    const summaryCard = await screen.findByTestId("executive-summary-matrix");
    expect(summaryCard.className).toContain("al-print-block");

    // 4-Tile KPI Strip
    const kpiStrip = within(summaryCard).getByTestId("tear-sheet-kpi-strip");
    expect(within(kpiStrip).getByTestId("kpi-tile-signal")).toHaveTextContent(/Signal & Conviction/i);
    expect(within(kpiStrip).getByTestId("kpi-tile-signal")).toHaveTextContent(/BULLISH/i);
    expect(within(kpiStrip).getByTestId("kpi-tile-signal")).toHaveTextContent(/4\/5/);

    expect(within(kpiStrip).getByTestId("kpi-tile-evidence")).toHaveTextContent(/Audited Evidence/i);
    expect(within(kpiStrip).getByTestId("kpi-tile-evidence")).toHaveTextContent(/88%/);

    expect(within(kpiStrip).getByTestId("kpi-tile-validation")).toHaveTextContent(/Validation & Citations/i);
    expect(within(kpiStrip).getByTestId("kpi-tile-validation")).toHaveTextContent(/Verified/i);
    expect(within(kpiStrip).getByTestId("kpi-tile-validation")).toHaveTextContent(/2\/2 claims verified/i);

    const outcomeTile = within(kpiStrip).getByTestId("kpi-tile-outcome");
    expect(outcomeTile).toHaveTextContent(/5d Realized Outcome/i);
    expect(outcomeTile).toHaveTextContent(/\+4\.8%/);
    expect(outcomeTile).toHaveTextContent(/Hit/i);

    // 3-Row Thesis Ledger Table
    const ledgerWrapper = within(summaryCard).getByTestId("thesis-ledger-table");
    const ledgerTable = within(ledgerWrapper).getByRole("table");
    expect(within(ledgerTable).getByText("Dimension")).toBeInTheDocument();
    expect(within(ledgerTable).getByText("Institutional Read")).toBeInTheDocument();

    const coreRow = within(ledgerTable).getByTestId("thesis-row-core-thesis");
    expect(coreRow).toHaveTextContent("Core Thesis");
    expect(coreRow).toHaveTextContent(/Blackwell rack deliveries lift datacenter revenue/i);

    const catalystRow = within(ledgerTable).getByTestId("thesis-row-key-catalyst");
    expect(catalystRow).toHaveTextContent("Key Catalyst");
    expect(catalystRow).toHaveTextContent(/Data Center revenue expanded 42% YoY/i);

    const riskRow = within(ledgerTable).getByTestId("thesis-row-invalidation-risk");
    expect(riskRow).toHaveTextContent("Invalidation / Risk");
    expect(riskRow).toHaveTextContent(/daily close below \$180\.00/i);

    // Clicking inline [1] citation inside Core Thesis opens CitationDrawer to source #1
    const cite1Btn = within(coreRow).getByRole("button", { name: /\[1\]/ });
    fireEvent.click(cite1Btn);

    const drawer = await screen.findByRole("dialog", { name: /evidence & source provenance/i });
    const inspected = within(drawer).getByRole("region", { name: /inspected source/i });
    expect(within(inspected).getByText("NVIDIA Q1 FY2027 Form 10-Q")).toBeInTheDocument();
    expect(within(inspected).getByText("1 / 2")).toBeInTheDocument();
    expect(within(inspected).getByText(/p\.\s*14/i)).toBeInTheDocument();
  });

  it("shows Pending Resolution on the 5d Realized Outcome KPI tile when no resolved prediction exists", async () => {
    mockFetchSignalPredictions.mockResolvedValue([]);
    renderPage();

    const outcomeTile = await screen.findByTestId("kpi-tile-outcome");
    expect(outcomeTile).toHaveTextContent(/5d Realized Outcome/i);
    expect(outcomeTile).toHaveTextContent(/Pending Resolution/i);
  });

  it("renders the 3-Horizon Stance Table (Short, Medium, Long) with desktop table and mobile cards", async () => {
    renderPage();

    const horizonSection = await screen.findByTestId("horizon-stance-section");
    expect(horizonSection.className).toContain("al-print-block");

    // Desktop table columns and 3 rows
    const desktopWrap = within(horizonSection).getByTestId("horizon-stance-desktop-table");
    const table = within(desktopWrap).getByRole("table");
    for (const heading of ["Horizon", "Stance", "Conviction", "Rationale", "Invalidation"]) {
      expect(within(table).getByRole("columnheader", { name: heading })).toBeInTheDocument();
    }
    expect(within(table).getByText("Short")).toBeInTheDocument();
    expect(within(table).getByText("5d")).toBeInTheDocument();
    expect(within(table).getByText("Medium")).toBeInTheDocument();
    expect(within(table).getByText("1–3m")).toBeInTheDocument();
    expect(within(table).getByText("Long")).toBeInTheDocument();
    expect(within(table).getByText("6–12m")).toBeInTheDocument();
    expect(within(table).getByText("4/5")).toBeInTheDocument();
    expect(within(table).getByText("5/5")).toBeInTheDocument();
    expect(within(table).getByText("3/5")).toBeInTheDocument();
    expect(within(table).getByText(/Daily close below \$180\.00/i)).toBeInTheDocument();

    // Mobile stacked cards for 0px overflow
    const mobileWrap = within(horizonSection).getByTestId("horizon-stance-mobile-cards");
    expect(mobileWrap.className).toContain("sm:hidden");
    expect(within(mobileWrap).getByTestId("horizon-card-short")).toBeInTheDocument();
    expect(within(mobileWrap).getByTestId("horizon-card-medium")).toBeInTheDocument();
    expect(within(mobileWrap).getByTestId("horizon-card-long")).toBeInTheDocument();
  });

  it("renders the Key Price & Technical Snapshot strip from raw_pipeline_state prices and technicals", async () => {
    renderPage();

    const strip = await screen.findByTestId("price-technical-strip");
    expect(strip.className).toContain("al-print-block");

    expect(within(strip).getByTestId("tech-cell-spot")).toHaveTextContent("Spot");
    expect(within(strip).getByTestId("tech-cell-spot")).toHaveTextContent("$196.40");

    expect(within(strip).getByTestId("tech-cell-sma20")).toHaveTextContent("20d SMA");
    expect(within(strip).getByTestId("tech-cell-sma20")).toHaveTextContent("$188.20");

    expect(within(strip).getByTestId("tech-cell-sma50")).toHaveTextContent("50d SMA");
    expect(within(strip).getByTestId("tech-cell-sma50")).toHaveTextContent("$176.50");

    expect(within(strip).getByTestId("tech-cell-support-stop")).toHaveTextContent("Support / Stop");
    expect(within(strip).getByTestId("tech-cell-support-stop")).toHaveTextContent("$180.00");

    expect(within(strip).getByTestId("tech-cell-resistance")).toHaveTextContent("Resistance");
    expect(within(strip).getByTestId("tech-cell-resistance")).toHaveTextContent("$229.20");

    expect(within(strip).getByTestId("tech-cell-rsi14")).toHaveTextContent("RSI (14)");
    expect(within(strip).getByTestId("tech-cell-rsi14")).toHaveTextContent("61.4");
  });

  it("renders structured bulleted analysis breakdown by default and toggles cleanly to Full Prose", async () => {
    renderPage();

    const memoSection = await screen.findByTestId("analyst-memo-breakdown");
    const toggleGroup = within(memoSection).getByTestId("memo-view-toggle");
    expect(toggleGroup.className).toContain("print:hidden");

    const compactBtn = within(toggleGroup).getByRole("button", { name: /compact view/i });
    const proseBtn = within(toggleGroup).getByRole("button", { name: /full prose/i });
    expect(compactBtn).toHaveAttribute("aria-pressed", "true");
    expect(proseBtn).toHaveAttribute("aria-pressed", "false");

    // Dense EVIDENCE paragraph splits cleanly into 3 bullet items without breaking $26.3, 42.5%, vs., or U.S.
    const evidenceCard = within(memoSection).getByTestId("memo-section-evidence");
    expect(evidenceCard.className).toContain("al-print-block");
    const evidenceItems = within(evidenceCard).getAllByRole("listitem");
    expect(evidenceItems).toHaveLength(3);
    expect(evidenceItems[0]).toHaveTextContent(/42\.5% YoY to \$26\.3 billion vs\. consensus/i);
    expect(evidenceItems[1]).toHaveTextContent(/Hyperscaler U\.S\. capex budgets/i);
    expect(evidenceItems[2]).toHaveTextContent(/TSMC CoWoS packaging lines/i);

    // Inline [1] citation inside structured bullet opens CitationDrawer
    const memoCite1 = within(evidenceItems[0]).getByRole("button", { name: /\[1\]/ });
    fireEvent.click(memoCite1);
    expect(
      await screen.findByRole("dialog", { name: /evidence & source provenance/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /close provenance drawer/i }));
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /evidence & source provenance/i }),
      ).not.toBeInTheDocument();
    });

    // RISK ASSESSMENT preserves **Lead**: body structure
    const riskCard = within(memoSection).getByTestId("memo-section-risk-assessment");
    const riskItems = within(riskCard).getAllByRole("listitem");
    expect(riskItems).toHaveLength(2);
    expect(riskItems[0]).toHaveTextContent(/Export Controls:/i);
    expect(riskItems[1]).toHaveTextContent(/Technical Support:/i);

    // Switch to Full Prose mode
    fireEvent.click(proseBtn);
    expect(proseBtn).toHaveAttribute("aria-pressed", "true");
    expect(compactBtn).toHaveAttribute("aria-pressed", "false");
    expect(within(evidenceCard).getByTestId("full-prose-view")).toBeInTheDocument();
    expect(within(evidenceCard).queryByTestId("structured-bullet-view")).not.toBeInTheDocument();

    // Switch back to Compact View
    fireEvent.click(compactBtn);
    expect(within(evidenceCard).getByTestId("structured-bullet-view")).toBeInTheDocument();
  });

  it("dispatches Ask Chat event with ticker and cardId and marks interactive controls print:hidden", async () => {
    renderPage();

    const askButtons = await screen.findAllByRole("button", { name: /ask chat/i });
    expect(askButtons.length).toBeGreaterThanOrEqual(1);

    const listener = vi.fn();
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    try {
      fireEvent.click(askButtons[0]);
      expect(listener).toHaveBeenCalledTimes(1);
      const evt = listener.mock.calls[0][0] as CustomEvent<OpenEvidenceChatDetail>;
      expect(evt.detail).toEqual({ ticker: "NVDA", cardId: 77 });
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }

    // Back to Library links to /signals
    const backLinks = screen.getAllByRole("link", { name: /back to library/i });
    expect(backLinks.length).toBeGreaterThanOrEqual(1);
    expect(backLinks[0]).toHaveAttribute("href", "/signals");
  });

  it("renders the warm-gold Compact View / Full Prose active pill style with zero bg-black or bg-foreground", async () => {
    renderPage();

    const toggleGroup = await screen.findByTestId("memo-view-toggle");
    const compactBtn = within(toggleGroup).getByRole("button", { name: /compact view/i });
    const proseBtn = within(toggleGroup).getByRole("button", { name: /full prose/i });

    expect(compactBtn).toHaveAttribute("aria-pressed", "true");
    expect(compactBtn).toHaveAttribute("data-active", "true");
    expect(compactBtn.className).toContain("border-[var(--al-gold)]");
    expect(compactBtn.className).toContain("bg-[var(--al-gold-container)]/70");
    expect(compactBtn.className).toContain("text-[var(--al-on-surface)]");
    expect(compactBtn.className).not.toContain("bg-black");
    expect(compactBtn.className).not.toContain("bg-foreground");

    expect(proseBtn).toHaveAttribute("data-active", "false");
    expect(proseBtn.className).not.toContain("bg-black");
    expect(proseBtn.className).not.toContain("bg-foreground");

    // Switching to Full Prose moves warm-gold active styling cleanly
    fireEvent.click(proseBtn);
    expect(proseBtn).toHaveAttribute("aria-pressed", "true");
    expect(proseBtn).toHaveAttribute("data-active", "true");
    expect(proseBtn.className).toContain("border-[var(--al-gold)]");
    expect(proseBtn.className).toContain("bg-[var(--al-gold-container)]/70");
    expect(proseBtn.className).not.toContain("bg-black");
    expect(proseBtn.className).not.toContain("bg-foreground");
  });

  it("trims stray whitespace before periods and commas after inline [SOURCE:...] and [1] citation chips", async () => {
    const SPACED_CITE_CARD: RawStateCard = {
      ...TEAR_SHEET_CARD,
      one_line: "Hyperscaler capex rose 14% YoY [SOURCE: Yahoo Finance] .",
      key_catalyst:
        "Operating margin expanded 180 bps [SOURCE: Yahoo Finance (10-Q)] , while rack orders climbed [1] .",
      analysis_text: [
        "## EVIDENCE",
        "Data Center revenue rose 14% YoY [SOURCE: Yahoo Finance] . Packaging lines stay booked [1] , supporting Q3 upside [2] .",
      ].join("\n"),
    };
    mockFetchSignalCard.mockResolvedValue(SPACED_CITE_CARD);

    renderPage();

    const coreRow = await screen.findByTestId("thesis-row-core-thesis");
    expect(coreRow.textContent).toContain("14% YoY ↗ Yahoo Finance.");
    expect(coreRow.textContent).not.toContain("↗ Yahoo Finance .");

    const yahooBtn = within(coreRow).getByRole("button", { name: /yahoo finance/i });
    expect(yahooBtn.parentElement?.nextSibling?.textContent?.startsWith(".")).toBe(true);

    const catalystRow = screen.getByTestId("thesis-row-key-catalyst");
    expect(catalystRow.textContent).toContain("↗ Yahoo Finance (10-Q),");
    expect(catalystRow.textContent).not.toContain("↗ Yahoo Finance (10-Q) ,");
    expect(catalystRow.textContent).toContain("↗ [1].");
    expect(catalystRow.textContent).not.toContain("↗ [1] .");

    const evidenceCard = screen.getByTestId("memo-section-evidence");
    expect(evidenceCard.textContent).toContain("14% YoY ↗ Yahoo Finance.");
    expect(evidenceCard.textContent).not.toContain("↗ Yahoo Finance .");
    expect(evidenceCard.textContent).toContain("↗ [1],");
    expect(evidenceCard.textContent).not.toContain("↗ [1] ,");
    expect(evidenceCard.textContent).toContain("↗ [2].");
    expect(evidenceCard.textContent).not.toContain("↗ [2] .");
  });

  it("renders the 4-Desk Sibling Stepper when >= 2 specialist cards exist for the same ticker and deduplicates older cards per agent", async () => {
    const siblingCards: SignalCard[] = [
      TEAR_SHEET_CARD, // id 77, agent 1 (Supply Chain), BULLISH — current
      {
        ...TEAR_SHEET_CARD,
        id: 70,
        agent_id: 1,
        signal: "NEUTRAL",
        created_at: "2026-06-01T10:00:00Z",
      },
      {
        ...TEAR_SHEET_CARD,
        id: 72,
        agent_id: 2,
        signal: "BEARISH",
        created_at: "2026-06-05T10:00:00Z",
      },
      {
        ...TEAR_SHEET_CARD,
        id: 78,
        agent_id: 2,
        signal: "BULLISH",
        created_at: "2026-06-12T10:05:00Z",
      },
      {
        ...TEAR_SHEET_CARD,
        id: 79,
        agent_id: 3,
        signal: "NEUTRAL",
        created_at: "2026-06-12T10:03:00Z",
      },
      {
        ...TEAR_SHEET_CARD,
        id: 80,
        agent_id: 4,
        signal: "BEARISH",
        created_at: "2026-06-12T10:01:00Z",
      },
      {
        ...TEAR_SHEET_CARD,
        id: 99,
        ticker: "0700.HK",
        agent_id: 2,
        signal: "BULLISH",
        created_at: "2026-06-12T11:00:00Z",
      },
    ];
    mockFetchSignals.mockResolvedValue({
      items: siblingCards,
      total: siblingCards.length,
      page: 1,
      page_size: 16,
    });

    renderPage();

    const stepper = await screen.findByTestId("sibling-desk-stepper");
    expect(stepper.className).toContain("al-print-hide");
    expect(stepper.className).toContain("print:hidden");
    expect(stepper.className).not.toContain("overflow-x-auto");
    expect(stepper.className).not.toContain("al-scroll-fade-x");
    expect(within(stepper).getByText(/Switch Desk:/i)).toBeInTheDocument();

    // Responsive 2x2 mobile grid layout prevents mid-word clipping on 390x844
    const pillList = within(stepper).getByTestId("sibling-desk-pill-list");
    expect(pillList.className).toContain("grid");
    expect(pillList.className).toContain("grid-cols-2");
    expect(pillList.className).toContain("gap-1.5");
    expect(pillList.className).toContain("sm:flex");
    expect(pillList.className).toContain("sm:flex-wrap");
    expect(pillList.className).toContain("sm:items-center");
    expect(pillList.className).toContain("sm:gap-2");

    const links = within(pillList).getAllByRole("link");
    expect(links).toHaveLength(4);
    for (const link of links) {
      expect(link.className).toContain("px-2.5");
      expect(link.className).toContain("py-1.5");
      expect(link.className).toContain("text-xs");
      expect(link.className).toContain("min-w-0");
      expect(link.querySelector(".truncate")).toBeTruthy();
    }

    // Canonical desk order: Supply Chain, Momentum, Value, Risk (deduped to latest per agent; unrelated 0700.HK excluded)
    expect(links[0]).toHaveAttribute("href", "/signals/77");
    expect(links[0]).toHaveAttribute("aria-current", "page");
    expect(links[0]).toHaveAttribute("data-active", "true");
    expect(links[0].className).toContain("border-[var(--al-gold)]");
    expect(links[0]).toHaveTextContent(/Supply Chain\s*·\s*BULLISH/);

    expect(links[1]).toHaveAttribute("href", "/signals/78");
    expect(links[1]).toHaveAttribute("data-active", "false");
    expect(links[1]).toHaveTextContent(/Momentum\s*·\s*BULLISH/);

    expect(links[2]).toHaveAttribute("href", "/signals/79");
    expect(links[2]).toHaveTextContent(/Value\s*·\s*NEUTRAL/);

    expect(links[3]).toHaveAttribute("href", "/signals/80");
    expect(links[3]).toHaveTextContent(/Risk\s*·\s*BEARISH/);

    // Verify fetchSignals was queried read-only for card.ticker
    expect(mockFetchSignals).toHaveBeenCalledWith({ ticker: "NVDA", page_size: 16 });
  });

  it("hides the Sibling Desk Stepper when fewer than 2 specialist cards exist for the ticker", async () => {
    renderPage();

    await screen.findByTestId("executive-summary-matrix");
    await waitFor(() => {
      expect(mockFetchSignals).toHaveBeenCalledWith({ ticker: "NVDA", page_size: 16 });
    });
    expect(screen.queryByTestId("sibling-desk-stepper")).not.toBeInTheDocument();
  });
});

describe("SignalDetailPage 1-click Arm Alerts & Log Plan execution parity", () => {
  const HK_TEAR_SHEET_CARD: RawStateCard = {
    ...TEAR_SHEET_CARD,
    id: 88,
    ticker: "0700.HK",
    signal: "BULLISH",
    key_risk: "Regulatory tightening on domestic gaming monetization.",
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "WeChat ad load expansion supports near-term earnings momentum.",
        invalidated_if: "Sustained volume breakdown below HK$334.40",
      },
    },
    raw_pipeline_state: {
      prices: [{ ticker: "0700.HK", price: 341.0, change_1d_pct: 1.4, currency: "HKD" }],
      technicals: [
        {
          ticker: "0700.HK",
          current_price: 341.0,
          support_level: 334.4,
          resistance_level: 359.2,
          rsi_14: 58.2,
          trend: "Uptrend",
        },
      ],
    },
    numerical_claims: [],
  };

  beforeEach(() => {
    clearAllLevelAlerts();
    clearTradeJournal();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    clearAllLevelAlerts();
    clearTradeJournal();
    window.localStorage.clear();
  });

  it("arms and disarms Entry/Stop/Target alerts cleanly on /signals/[id] for both USD ($) and HKEX (HK$) cards", async () => {
    // Enforce Next.js 16 rule: page.tsx must expose strictly `export default` only
    const pageModule = await import("@/app/signals/[id]/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);

    // 1. USD card (NVDA: spot $196.40, 20d SMA $188.20, stop $180.00, resistance $229.20)
    const usView = renderPage();
    const armBtn = await screen.findByTestId("signal-detail-arm-alerts-btn");

    expect(armBtn).toHaveAttribute("type", "button");
    expect(armBtn).toHaveAttribute("aria-pressed", "false");
    expect(armBtn).toHaveAttribute("data-armed", "false");
    expect(armBtn).toHaveTextContent("Arm Alerts");
    expect(armBtn.className).toContain("print:hidden");
    expect(armBtn.className).toContain("al-print-hide");
    expect(armBtn.className).toContain("min-w-0");
    expect(armBtn.className).toContain("max-w-full");
    expect(armBtn.parentElement?.className).toContain("flex-wrap");
    expect(armBtn.parentElement?.className).toContain("min-w-0");
    expect(armBtn.parentElement?.className).toContain("max-w-full");

    // Click to arm USD alerts -> warm-gold active tint & 3 stored rules with $ prefix
    fireEvent.click(armBtn);

    expect(armBtn).toHaveAttribute("aria-pressed", "true");
    expect(armBtn).toHaveAttribute("data-armed", "true");
    expect(armBtn).toHaveTextContent("✓ Alerts Armed (3)");
    expect(armBtn.style.backgroundColor).toBe("var(--al-gold-container)");
    expect(armBtn.style.color).toBe("var(--al-gold)");
    expect(armBtn.style.borderColor).toBe("var(--al-gold)");

    const usdStored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(usdStored).toHaveLength(3);
    expect(usdStored.find((r) => r.kind === "entry")).toMatchObject({
      id: "NVDA:entry",
      ticker: "NVDA",
      label: "20d SMA",
      price: 188.2,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 196.4,
    });
    expect(usdStored.find((r) => r.kind === "stop")).toMatchObject({
      id: "NVDA:stop",
      ticker: "NVDA",
      price: 180,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 196.4,
    });
    expect(usdStored.find((r) => r.kind === "target")).toMatchObject({
      id: "NVDA:target",
      ticker: "NVDA",
      price: 229.2,
      direction: "above",
      currencyPrefix: "$",
      armedSpot: 196.4,
    });

    // Click again to disarm cleanly back to Arm Alerts
    fireEvent.click(armBtn);
    expect(armBtn).toHaveAttribute("aria-pressed", "false");
    expect(armBtn).toHaveAttribute("data-armed", "false");
    expect(armBtn).toHaveTextContent("Arm Alerts");
    expect(window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY)).toBeNull();
    usView.unmount();

    // 2. HKEX card (0700.HK: spot HK$341.00, no 20d SMA -> -1% pullback HK$337.59, stop HK$334.40, resistance HK$359.20)
    mockFetchSignalCard.mockResolvedValueOnce(HK_TEAR_SHEET_CARD);
    mockFetchSignals.mockResolvedValueOnce({
      items: [HK_TEAR_SHEET_CARD],
      total: 1,
      page: 1,
      page_size: 16,
    });

    const hkView = renderPage();
    const hkArmBtn = await screen.findByTestId("signal-detail-arm-alerts-btn");
    expect(hkArmBtn).toHaveTextContent("Arm Alerts");

    fireEvent.click(hkArmBtn);
    expect(hkArmBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkArmBtn).toHaveAttribute("data-armed", "true");
    expect(hkArmBtn).toHaveTextContent("✓ Alerts Armed (3)");

    const hkStored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(hkStored).toHaveLength(3);
    expect(hkStored.find((r) => r.kind === "entry")).toMatchObject({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      label: "Pullback -1%",
      price: 337.59,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 341,
    });
    expect(hkStored.find((r) => r.kind === "stop")).toMatchObject({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      price: 334.4,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 341,
    });
    expect(hkStored.find((r) => r.kind === "target")).toMatchObject({
      id: "0700.HK:target",
      ticker: "0700.HK",
      price: 359.2,
      direction: "above",
      currencyPrefix: "HK$",
      armedSpot: 341,
    });

    fireEvent.click(hkArmBtn);
    expect(hkArmBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkArmBtn).toHaveAttribute("data-armed", "false");
    expect(hkArmBtn).toHaveTextContent("Arm Alerts");
    expect(window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY)).toBeNull();
    hkView.unmount();
  });

  it("logs an authentic sized plan via signal-detail-log-plan-btn (HKEX board lots + US integer shares), flips to emerald ✓ Logged for 2500ms, and shows In Journal for existing active entries", async () => {
    // 1. HKEX card (0700.HK -> 100 sh/lot, default HK$250k @ 1% = 300 sh / 3 lots)
    mockFetchSignalCard.mockResolvedValueOnce(HK_TEAR_SHEET_CARD);
    mockFetchSignals.mockResolvedValueOnce({
      items: [HK_TEAR_SHEET_CARD],
      total: 1,
      page: 1,
      page_size: 16,
    });

    const hkView = renderPage();
    const hkLogBtn = await screen.findByTestId("signal-detail-log-plan-btn");

    expect(hkLogBtn).toHaveAttribute("type", "button");
    expect(hkLogBtn).toHaveAttribute("data-logged", "false");
    expect(hkLogBtn).toHaveAttribute("data-in-journal", "false");
    expect(hkLogBtn).toHaveTextContent("Log Plan");
    expect(hkLogBtn.className).toContain("print:hidden");
    expect(hkLogBtn.className).toContain("al-print-hide");
    expect(hkLogBtn.className).toContain("min-w-0");
    expect(hkLogBtn.className).toContain("max-w-full");
    expect(hkLogBtn).toHaveAttribute(
      "title",
      "Log 300 sh (3 lots) · Entry HK$341.00 · Stop HK$334.40 to Trade Journal",
    );

    vi.useFakeTimers();

    fireEvent.click(hkLogBtn);

    expect(hkLogBtn).toHaveAttribute("data-logged", "true");
    expect(hkLogBtn).toHaveAttribute("data-in-journal", "true");
    expect(hkLogBtn).toBeDisabled();
    expect(hkLogBtn).toHaveTextContent("✓ Logged");
    expect(hkLogBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(hkLogBtn.style.color).toBe("var(--al-green-fg)");

    const loggedHkEntries = readTradeJournal();
    expect(loggedHkEntries).toHaveLength(1);
    expect(loggedHkEntries[0]).toMatchObject({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 359.2,
      plannedRr: 2.76,
      shares: 300,
      lots: 3,
      lotSize: 100,
      notional: 102_300,
      riskAmount: 1_980,
      riskPct: 1,
      status: "planned",
    });
    expect(window.localStorage.getItem(TRADE_JOURNAL_STORAGE_KEY)).not.toBeNull();

    // Anti-double-click guard while confirming
    fireEvent.click(hkLogBtn);
    expect(readTradeJournal()).toHaveLength(1);

    // Still emerald ✓ Logged at 2.4s, reverts to warm-gold In Journal after 2.5s
    act(() => {
      vi.advanceTimersByTime(2400);
    });
    expect(hkLogBtn).toHaveAttribute("data-logged", "true");
    expect(hkLogBtn).toHaveTextContent("✓ Logged");

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(hkLogBtn).toHaveAttribute("data-logged", "false");
    expect(hkLogBtn).toHaveAttribute("data-in-journal", "true");
    expect(hkLogBtn).not.toBeDisabled();
    expect(hkLogBtn).toHaveTextContent("In Journal");
    expect(hkLogBtn.style.backgroundColor).toBe("var(--al-gold-container)");

    vi.useRealTimers();
    hkView.unmount();

    // 2. US card (NVDA) with pre-existing active journal entry and saved sizer prefs
    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 100_000, accountHkd: 250_000, riskPct: 2 }),
    );
    addTradeJournalEntry({
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 190,
      stopPrice: 178,
      targetPrice: 220,
      plannedRr: 2.5,
      shares: 20,
      notional: 3800,
      riskAmount: 240,
      riskPct: 1,
      status: "open",
    });

    const usView = renderPage();
    const usLogBtn = await screen.findByTestId("signal-detail-log-plan-btn");
    expect(usLogBtn).toHaveAttribute("data-in-journal", "true");
    expect(usLogBtn).toHaveAttribute("data-logged", "false");
    expect(usLogBtn).toHaveTextContent("In Journal");
    expect(usLogBtn.style.backgroundColor).toBe("var(--al-gold-container)");
    expect(usLogBtn.getAttribute("title")).toContain("121 shares");

    vi.useFakeTimers();
    fireEvent.click(usLogBtn);
    expect(usLogBtn).toHaveAttribute("data-logged", "true");
    expect(usLogBtn).toHaveTextContent("✓ Logged");

    const allEntries = readTradeJournal();
    expect(allEntries[0]).toMatchObject({
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 196.4,
      stopPrice: 180,
      targetPrice: 229.2,
      plannedRr: 2,
      shares: 121,
      lots: null,
      lotSize: null,
      riskPct: 2,
      status: "planned",
    });

    // Unmounting during the 2500ms confirmation window cleans up the timer safely
    usView.unmount();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
  });

  it("omits both execution buttons cleanly when a card lacks extractable price levels, while still allowing disarming pre-existing ticker alerts", async () => {
    const NO_LEVELS_CARD: RawStateCard = {
      ...TEAR_SHEET_CARD,
      id: 91,
      ticker: "NVDA",
      key_risk: "Export policy uncertainty may dampen near-term demand.",
      horizons: {
        short: {
          stance: "HOLD",
          conviction: 3,
          why: "Awaiting clearer visibility on shipment cadence.",
          invalidated_if: "Hyperscaler capex guidance cut materially",
        },
      },
      raw_pipeline_state: undefined,
      price_snapshot: undefined,
      technical_snapshot: undefined,
      numerical_claims: [],
    };

    mockFetchSignalCard.mockResolvedValue(NO_LEVELS_CARD);
    mockFetchSignals.mockResolvedValue({
      items: [NO_LEVELS_CARD],
      total: 1,
      page: 1,
      page_size: 16,
    });

    const view = renderPage();
    await screen.findByTestId("executive-summary-matrix");

    expect(screen.queryByTestId("signal-detail-arm-alerts-btn")).not.toBeInTheDocument();
    expect(screen.queryByTestId("signal-detail-log-plan-btn")).not.toBeInTheDocument();

    // If alerts for this ticker are already armed externally, the disarm button appears with print:hidden
    act(() => {
      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 188.2,
        stopPrice: 180,
        targetPrice: 229.2,
        armedSpot: 196.4,
      });
    });

    const disarmBtn = await screen.findByTestId("signal-detail-arm-alerts-btn");
    expect(disarmBtn.className).toContain("print:hidden");
    expect(disarmBtn).toHaveAttribute("aria-pressed", "true");
    expect(disarmBtn).toHaveAttribute("data-armed", "true");
    expect(disarmBtn).toHaveTextContent("✓ Alerts Armed (3)");

    // Disarming removes alerts and omits the button cleanly since the card has no extractable levels
    fireEvent.click(disarmBtn);
    await waitFor(() => {
      expect(screen.queryByTestId("signal-detail-arm-alerts-btn")).not.toBeInTheDocument();
    });
    expect(screen.queryByTestId("signal-detail-log-plan-btn")).not.toBeInTheDocument();
    view.unmount();
  });
});

describe("SignalDetailPage editorial reading ergonomics parity (Focus Width + Collapsible Sections)", () => {
  it("toggles max-w-3xl Focus Width across Compact & Full Prose modes, collapses/expands memo sections with print:block, auto-expands on TOC jump, and fires opt-in playDeskSound('tick')", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { container } = renderPage();

      const widthBtn = await screen.findByTestId("signal-reading-width-toggle");
      const collapseAllBtn = screen.getByTestId("signal-collapse-all-btn");
      const analysisContainer = screen.getByTestId("signal-analysis-container");
      const sectionToc = screen.getByTestId("signal-section-toc");

      // Zero legacy .al-glass in rendered DOM and source file
      expect(container.querySelector(".al-glass")).toBeNull();
      const pageSource = fs.readFileSync(
        path.resolve(__dirname, "../app/signals/[id]/page.tsx"),
        "utf8",
      );
      expect(pageSource).not.toMatch(/\bal-glass\b/);

      // Next.js 16 route page contract: strictly default export ONLY
      const pageModule = await import("@/app/signals/[id]/page");
      expect(Object.keys(pageModule)).toEqual(["default"]);

      // Mobile 390x844 safe wrapping & print:hidden chrome
      expect(widthBtn.parentElement?.className).toContain("flex-wrap");
      expect(widthBtn.parentElement?.className).toContain("min-w-0");
      expect(widthBtn.parentElement?.className).toContain("max-w-full");
      expect(widthBtn.className).toContain("print:hidden");
      expect(widthBtn.className).toContain("al-print-hide");
      expect(collapseAllBtn.className).toContain("print:hidden");
      expect(collapseAllBtn.className).toContain("al-print-hide");
      expect(sectionToc.className).toContain("print:hidden");
      expect(sectionToc.className).toContain("flex-wrap");

      // Initial reading width state: full width
      expect(widthBtn).toHaveAttribute("aria-pressed", "false");
      expect(widthBtn).toHaveTextContent("Focus Width");
      expect(analysisContainer).toHaveAttribute("data-reading-width", "full");
      expect(analysisContainer.className).toContain("transition-[max-width]");
      expect(analysisContainer.className).toContain("duration-200");
      expect(analysisContainer.className).toContain("print:max-w-none");
      expect(analysisContainer.className).not.toContain("max-w-3xl");

      // Toggle Focus Width ON -> max-w-3xl mx-auto + tick cue
      fireEvent.click(widthBtn);
      expect(widthBtn).toHaveAttribute("aria-pressed", "true");
      expect(widthBtn).toHaveTextContent("Full Width");
      expect(analysisContainer).toHaveAttribute("data-reading-width", "focus");
      expect(analysisContainer.className).toContain("max-w-3xl");
      expect(analysisContainer.className).toContain("mx-auto");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Both Compact View & Full Prose modes work smoothly with Focus Width
      const memoToggle = screen.getByTestId("memo-view-toggle");
      fireEvent.click(within(memoToggle).getByRole("button", { name: /full prose/i }));
      expect(analysisContainer).toHaveAttribute("data-reading-width", "focus");
      expect(analysisContainer.className).toContain("max-w-3xl");
      expect(screen.getAllByTestId("full-prose-view").length).toBeGreaterThanOrEqual(1);

      fireEvent.click(within(memoToggle).getByRole("button", { name: /compact view/i }));
      expect(analysisContainer).toHaveAttribute("data-reading-width", "focus");
      expect(screen.getAllByTestId("structured-bullet-view").length).toBeGreaterThanOrEqual(1);

      // Toggle Focus Width OFF -> full desk width
      soundSpy.mockClear();
      fireEvent.click(widthBtn);
      expect(widthBtn).toHaveAttribute("aria-pressed", "false");
      expect(widthBtn).toHaveTextContent("Focus Width");
      expect(analysisContainer).toHaveAttribute("data-reading-width", "full");
      expect(analysisContainer.className).not.toContain("max-w-3xl");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Both memo sections (EVIDENCE = 0, RISK ASSESSMENT = 1) start expanded
      const toggle0 = screen.getByTestId("signal-section-toggle-0");
      const toggle1 = screen.getByTestId("signal-section-toggle-1");
      const body0 = screen.getByTestId("signal-section-body-0");
      const body1 = screen.getByTestId("signal-section-body-1");

      expect(collapseAllBtn).toHaveAttribute("aria-pressed", "false");
      expect(collapseAllBtn).toHaveTextContent("Collapse All");
      expect(toggle0).toHaveAttribute("aria-expanded", "true");
      expect(toggle1).toHaveAttribute("aria-expanded", "true");
      expect(body0).toHaveAttribute("data-collapsed", "false");
      expect(body1).toHaveAttribute("data-collapsed", "false");

      // Collapse All -> hides bodies on screen with print:block so Print / PDF always expands all sections
      soundSpy.mockClear();
      fireEvent.click(collapseAllBtn);
      expect(collapseAllBtn).toHaveAttribute("aria-pressed", "true");
      expect(collapseAllBtn).toHaveTextContent("Expand All");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      for (const [toggle, body] of [
        [toggle0, body0],
        [toggle1, body1],
      ] as const) {
        expect(toggle).toHaveAttribute("aria-expanded", "false");
        expect(body).toHaveAttribute("data-collapsed", "true");
        expect(body.className).toContain("hidden");
        expect(body.className).toContain("print:block");
      }

      // Clicking a TOC jump pill for collapsed section 1 auto-expands section 1 before smooth-scrolling
      const section1El = document.getElementById("signal-section-1") as HTMLElement;
      expect(section1El).toBeTruthy();
      const scrollSpy = vi.fn();
      section1El.scrollIntoView = scrollSpy;

      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("signal-toc-btn-1"));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(scrollSpy).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
      expect(toggle1).toHaveAttribute("aria-expanded", "true");
      expect(body1).toHaveAttribute("data-collapsed", "false");
      expect(body1.className).not.toContain("hidden");
      // Section 0 remains collapsed and master button resets to Collapse All
      expect(toggle0).toHaveAttribute("aria-expanded", "false");
      expect(body0).toHaveAttribute("data-collapsed", "true");
      expect(collapseAllBtn).toHaveAttribute("aria-pressed", "false");
      expect(collapseAllBtn).toHaveTextContent("Collapse All");

      // Per-section header toggle expands section 0 independently
      soundSpy.mockClear();
      fireEvent.click(toggle0);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(toggle0).toHaveAttribute("aria-expanded", "true");
      expect(body0).toHaveAttribute("data-collapsed", "false");

      // Collapse All then clicking top-level Analyst Memo quick-jump auto-expands collapsed sections
      fireEvent.click(collapseAllBtn);
      expect(collapseAllBtn).toHaveTextContent("Expand All");
      const fullMemoEl = document.getElementById("full-memo") as HTMLElement;
      const fullMemoScrollSpy = vi.fn();
      fullMemoEl.scrollIntoView = fullMemoScrollSpy;

      const quickNav = screen.getByRole("navigation", { name: /signal detail sections/i });
      fireEvent.click(within(quickNav).getByRole("link", { name: /analyst memo/i }));
      expect(fullMemoScrollSpy).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
      expect(toggle0).toHaveAttribute("aria-expanded", "true");
      expect(toggle1).toHaveAttribute("aria-expanded", "true");
      expect(collapseAllBtn).toHaveTextContent("Collapse All");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("omits signal-collapse-all-btn and signal-section-toc when fewer than 2 memo sections exist while keeping signal-reading-width-toggle active", async () => {
    const SINGLE_SECTION_CARD: RawStateCard = {
      ...TEAR_SHEET_CARD,
      analysis_text: [
        "## EVIDENCE",
        "Form 10-Q confirms Data Center revenue surged 42.5% YoY [1].",
      ].join("\n"),
    };
    mockFetchSignalCard.mockResolvedValue(SINGLE_SECTION_CARD);

    renderPage();

    const widthBtn = await screen.findByTestId("signal-reading-width-toggle");
    expect(widthBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("signal-collapse-all-btn")).toBeNull();
    expect(screen.queryByTestId("signal-section-toc")).toBeNull();
    expect(screen.getByTestId("signal-section-toggle-0")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });
});

describe("SignalDetailPage live desk continuity (In Book pill, Pin toggle, Save to Note)", () => {
  beforeEach(() => {
    clearPortfolioState();
    clearPinnedTickers();
    clearTickerNotes();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    clearPortfolioState();
    clearPinnedTickers();
    clearTickerNotes();
    window.localStorage.clear();
  });

  it("hides signal-detail-in-book-pill when the ticker is not owned in the user's portfolio", async () => {
    renderPage();

    await screen.findByTestId("executive-summary-matrix");
    expect(screen.queryByTestId("signal-detail-in-book-pill")).not.toBeInTheDocument();

    // Holding an unrelated ticker still keeps the pill hidden
    act(() => {
      upsertPortfolioHolding({ ticker: "MSFT", shares: 25, avgCost: 438.0 });
    });
    expect(screen.queryByTestId("signal-detail-in-book-pill")).not.toBeInTheDocument();
  });

  it("renders signal-detail-in-book-pill with brushed-gold tokens, share count, and /portfolio link when owned", async () => {
    renderPage();

    await screen.findByTestId("executive-summary-matrix");
    expect(screen.queryByTestId("signal-detail-in-book-pill")).not.toBeInTheDocument();

    act(() => {
      upsertPortfolioHolding({ ticker: "NVDA", shares: 1250, avgCost: 136.5 });
    });

    const pill = await screen.findByTestId("signal-detail-in-book-pill");
    expect(pill.tagName).toBe("A");
    expect(pill).toHaveAttribute("href", "/portfolio");
    expect(pill).toHaveTextContent("In Book · 1,250 sh");
    expect(pill.querySelector("svg")).toBeTruthy();
    expect(pill.className).toContain("border-[var(--al-gold)]");
    expect(pill.className).toContain("bg-[#fef9eb]");
    expect(pill.className).toContain("text-[#7c5a00]");
    expect(pill.className).toContain("dark:bg-[#241d0c]");
    expect(pill.className).toContain("dark:text-[#f5d57a]");
    expect(pill.className).toContain("min-w-0");
    expect(pill.className).toContain("max-w-full");
  });

  it("matches HKEX zero-padded portfolio holdings (700.HK card matches 0700.HK holding)", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352.0,
      currency: "HKD",
    });

    const HK_UNPADDED_CARD: RawStateCard = {
      ...TEAR_SHEET_CARD,
      id: 92,
      ticker: "700.HK",
    };
    mockFetchSignalCard.mockResolvedValueOnce(HK_UNPADDED_CARD);
    mockFetchSignals.mockResolvedValueOnce({
      items: [HK_UNPADDED_CARD],
      total: 1,
      page: 1,
      page_size: 16,
    });

    renderPage();

    const pill = await screen.findByTestId("signal-detail-in-book-pill");
    expect(pill).toHaveAttribute("href", "/portfolio");
    expect(pill).toHaveTextContent("In Book · 200 sh");
    expect(pill.className).toContain("border-[var(--al-gold)]");
    expect(pill.className).toContain("bg-[#fef9eb]");
  });

  it("toggles pinned-tickers-store via signal-detail-pin-btn with aria-pressed, brushed-gold active state, and 'tick' sound", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderPage();

      const pinBtn = await screen.findByTestId("signal-detail-pin-btn");
      expect(pinBtn).toHaveAttribute("type", "button");
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinBtn).toHaveAttribute("data-pinned", "false");
      expect(pinBtn).toHaveTextContent("Pin");
      expect(pinBtn.className).toContain("print:hidden");
      expect(pinBtn.className).toContain("al-print-hide");
      expect(pinBtn.querySelector("svg")?.getAttribute("class") ?? "").not.toContain(
        "fill-current",
      );

      // Pin NVDA
      fireEvent.click(pinBtn);
      expect(pinBtn).toHaveAttribute("aria-pressed", "true");
      expect(pinBtn).toHaveAttribute("data-pinned", "true");
      expect(pinBtn).toHaveTextContent("Pinned");
      expect(pinBtn.className).toContain("border-[var(--al-gold)]");
      expect(pinBtn.className).toContain("bg-[#fef9eb]");
      expect(pinBtn.className).toContain("text-[#7c5a00]");
      expect(pinBtn.className).toContain("dark:bg-[#241d0c]");
      expect(pinBtn.className).toContain("dark:text-[#f5d57a]");
      expect(pinBtn.querySelector("svg")?.getAttribute("class") ?? "").toContain(
        "fill-current",
      );
      expect(readPinnedTickers()).toEqual(["NVDA"]);
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Unpin NVDA
      soundSpy.mockClear();
      fireEvent.click(pinBtn);
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinBtn).toHaveAttribute("data-pinned", "false");
      expect(pinBtn).toHaveTextContent("Pin");
      expect(readPinnedTickers()).toEqual([]);
      expect(soundSpy).toHaveBeenCalledWith("tick");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("persists a clean <= 200-char single-line thesis summary with stripped [SOURCE:...] tags to ticker-notes-store", async () => {
    const LONG_SOURCED_CARD: RawStateCard = {
      ...TEAR_SHEET_CARD,
      id: 77,
      ticker: "NVDA",
      signal: "BULLISH",
      conviction: 4,
      conviction_stated: true,
      one_line:
        "Blackwell rack deliveries lift datacenter revenue [SOURCE: SEC 10-Q p.14] while CoWoS advanced packaging capacity remains fully booked through Q4 alongside hyperscaler cloud capital expenditure expansion across North America and Asia [SOURCE: Reuters].",
      analysis_text: [
        "## THESIS",
        "Blackwell rack deliveries lift datacenter revenue [SOURCE: SEC 10-Q p.14] while CoWoS advanced packaging capacity remains fully booked through Q4 alongside hyperscaler cloud capital expenditure expansion across North America and Asia [SOURCE: Reuters].",
      ].join("\n"),
    };
    mockFetchSignalCard.mockResolvedValueOnce(LONG_SOURCED_CARD);
    mockFetchSignals.mockResolvedValueOnce({
      items: [LONG_SOURCED_CARD],
      total: 1,
      page: 1,
      page_size: 16,
    });

    renderPage();

    const saveNoteBtn = await screen.findByTestId("signal-detail-save-note-btn");
    fireEvent.click(saveNoteBtn);

    const saved = getTickerNote("NVDA");
    expect(saved).not.toBeNull();
    expect(saved!.note.startsWith("[Signal #77 · BULLISH 4/5] ")).toBe(true);
    expect(saved!.note).toContain("Blackwell rack deliveries lift datacenter revenue");
    expect(saved!.note).not.toContain("[SOURCE:");
    expect(saved!.note).not.toContain("SEC 10-Q");
    expect(saved!.note).not.toContain("Reuters");
    expect(saved!.note).not.toMatch(/[\r\n]/);
    expect(saved!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(saved!.note.endsWith("…")).toBe(true);
  });

  it("flips signal-detail-save-note-btn to Check + 'Saved' with zero duplicate checkmark, plays 'complete', resets after 1800ms, and clears timeout on unmount", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const view = renderPage();

      const saveNoteBtn = await screen.findByTestId("signal-detail-save-note-btn");
      expect(saveNoteBtn).toHaveAttribute("type", "button");
      expect(saveNoteBtn).toHaveAttribute("data-saved", "false");
      expect(saveNoteBtn).toHaveTextContent("Save to Note");
      expect(saveNoteBtn.className).toContain("print:hidden");
      expect(saveNoteBtn.className).toContain("al-print-hide");

      vi.useFakeTimers();
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      fireEvent.click(saveNoteBtn);

      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(saveNoteBtn).toHaveAttribute("data-saved", "true");
      expect(saveNoteBtn.textContent?.trim()).toBe("Saved");
      expect(saveNoteBtn.textContent).not.toContain("✓");
      expect(saveNoteBtn.querySelector("svg")).toBeTruthy();
      expect(saveNoteBtn.className).toContain("border-[var(--al-gold)]");
      expect(saveNoteBtn.className).toContain("bg-[#fef9eb]");

      // Still Saved just before 1800ms
      act(() => {
        vi.advanceTimersByTime(1700);
      });
      expect(saveNoteBtn).toHaveAttribute("data-saved", "true");
      expect(saveNoteBtn.textContent?.trim()).toBe("Saved");

      // Resets cleanly after 1800ms
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(saveNoteBtn).toHaveAttribute("data-saved", "false");
      expect(saveNoteBtn.textContent?.trim()).toBe("Save to Note");

      // Trigger again and unmount mid-timer -> clears pending timeout cleanly
      fireEvent.click(saveNoteBtn);
      expect(saveNoteBtn).toHaveAttribute("data-saved", "true");
      clearTimeoutSpy.mockClear();

      view.unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2000);
      });
      clearTimeoutSpy.mockRestore();
    } finally {
      vi.useRealTimers();
      soundSpy.mockRestore();
    }
  });

  it("enforces strict Next.js 16 default-only export, zero .al-glass tokens, and overflow-safe wrapping across all masthead continuity controls", async () => {
    // Next.js 16 route page invariant: strictly default export ONLY
    const pageModule = await import("@/app/signals/[id]/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);

    const pageSource = fs.readFileSync(
      path.resolve(__dirname, "../app/signals/[id]/page.tsx"),
      "utf8",
    );
    expect(pageSource).not.toMatch(/\bal-glass\b/);

    upsertPortfolioHolding({ ticker: "NVDA", shares: 50, avgCost: 136.5 });
    const { container } = renderPage();

    const pill = await screen.findByTestId("signal-detail-in-book-pill");
    const pinBtn = screen.getByTestId("signal-detail-pin-btn");
    const saveNoteBtn = screen.getByTestId("signal-detail-save-note-btn");

    // Activate all brushed-gold states and confirm zero .al-glass in rendered DOM
    fireEvent.click(pinBtn);
    fireEvent.click(saveNoteBtn);
    expect(container.querySelector(".al-glass")).toBeNull();

    // Mobile 390x844 safe wrapping
    for (const control of [pill, pinBtn, saveNoteBtn]) {
      expect(control.className).toContain("min-w-0");
      expect(control.className).toContain("max-w-full");
      expect(control.parentElement?.className).toContain("flex-wrap");
      expect(control.parentElement?.className).toContain("min-w-0");
      expect(control.parentElement?.className).toContain("max-w-full");
    }
  });
});

describe("SignalDetailPage Buy Check modal & Compare vs peer continuity", () => {
  const HKEX_BUY_CHECK_CARD: RawStateCard = {
    ...TEAR_SHEET_CARD,
    id: 135,
    ticker: "0700.HK",
    signal: "BULLISH",
    confidence: 0.84,
    key_risk: "Invalidated on daily close below HK$386.00 on gaming policy weakness.",
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "WeChat video ads accelerate gross margin expansion.",
        invalidated_if: "Daily close below HK$386.00",
      },
    },
    raw_pipeline_state: {
      prices: [{ ticker: "0700.HK", price: 418.0, change_1d_pct: 1.9, currency: "HKD" }],
      technicals: [
        {
          ticker: "0700.HK",
          current_price: 418.0,
          sma_20: 392.0,
          sma_50: 375.0,
          resistance_level: 465.0,
          rsi_14: 63.1,
          trend: "Uptrend",
        },
      ],
    },
    numerical_claims: [],
  };

  beforeEach(() => {
    clearPinnedTickers();
    clearPortfolioState();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    clearPinnedTickers();
    clearPortfolioState();
    window.localStorage.clear();
  });

  it("hides signal-detail-buy-check-btn when the card has no extractable spot price", async () => {
    const NO_SPOT_CARD: RawStateCard = {
      ...TEAR_SHEET_CARD,
      id: 136,
      raw_pipeline_state: undefined,
      price_snapshot: undefined,
      technical_snapshot: undefined,
      numerical_claims: [],
      key_risk: "Regulatory uncertainty remains elevated.",
      horizons: undefined,
    };
    mockFetchSignalCard.mockResolvedValueOnce(NO_SPOT_CARD);
    mockFetchSignals.mockResolvedValueOnce({
      items: [NO_SPOT_CARD],
      total: 1,
      page: 1,
      page_size: 16,
    });

    renderPage();

    await screen.findByTestId("executive-summary-matrix");
    expect(screen.queryByTestId("signal-detail-buy-check-btn")).not.toBeInTheDocument();
    expect(screen.queryByTestId("buy-reality-check-modal")).not.toBeInTheDocument();
  });

  it("renders brushed-gold signal-detail-buy-check-btn on US ($196.40) card, plays tick sound, opens BuyRealityCheckModal with wired levels/signal/evidence, and closes cleanly on Escape", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderPage();

      const buyCheckBtn = await screen.findByTestId("signal-detail-buy-check-btn");
      expect(buyCheckBtn).toHaveAttribute("type", "button");
      expect(buyCheckBtn).toHaveTextContent("Buy Check");
      expect(buyCheckBtn.textContent).not.toContain("✓");
      expect(buyCheckBtn.querySelector("svg")).toBeTruthy();
      expect(buyCheckBtn.className).toContain("al-print-hide");
      expect(buyCheckBtn.className).toContain("print:hidden");
      expect(buyCheckBtn.className).toContain("whitespace-nowrap");
      expect(buyCheckBtn.className).toContain("border-[var(--al-gold)]");
      expect(buyCheckBtn.className).toContain("bg-[#fef9eb]");
      expect(buyCheckBtn.className).toContain("text-[#7c5a00]");
      expect(buyCheckBtn.className).toContain("hover:bg-[#fdf2d4]");
      expect(buyCheckBtn.className).toContain("dark:bg-[#241d0c]");
      expect(buyCheckBtn.className).toContain("dark:text-[#f5d57a]");
      expect(buyCheckBtn.className).toContain("dark:hover:bg-[#332910]");

      fireEvent.click(buyCheckBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const modal = await screen.findByTestId("buy-reality-check-modal");
      expect(modal).toHaveTextContent("NVDA");
      expect(modal).toHaveTextContent("US · USD");
      expect(modal).toHaveTextContent("Spot $196.40");
      expect(modal).toHaveTextContent("20d SMA ($188.20)");
      expect(modal).toHaveTextContent("Stop $182.00 · Target $229.20");
      expect(modal).toHaveTextContent("BULLISH · 88% ev");
      expect(within(modal).getByTestId("buy-check-verdict")).toHaveTextContent(
        "WAIT FOR PULLBACK",
      );

      fireEvent.keyDown(window, { key: "Escape" });
      await waitFor(() => {
        expect(screen.queryByTestId("buy-reality-check-modal")).not.toBeInTheDocument();
      });
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("renders signal-detail-buy-check-btn on HKEX (HK$418.00) card and opens HKD board-lot BuyRealityCheckModal with invalidation stop fallback and Escape close", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    mockFetchSignalCard.mockResolvedValueOnce(HKEX_BUY_CHECK_CARD);
    mockFetchSignals.mockResolvedValueOnce({
      items: [HKEX_BUY_CHECK_CARD],
      total: 1,
      page: 1,
      page_size: 16,
    });

    try {
      renderPage();

      const buyCheckBtn = await screen.findByTestId("signal-detail-buy-check-btn");
      expect(buyCheckBtn).toHaveTextContent("Buy Check");

      fireEvent.click(buyCheckBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const modal = await screen.findByTestId("buy-reality-check-modal");
      expect(modal).toHaveTextContent("0700.HK");
      expect(modal).toHaveTextContent("HKEX · HKD");
      expect(modal).toHaveTextContent("Spot HK$418.00");
      expect(modal).toHaveTextContent("20d SMA (HK$392.00)");
      expect(modal).toHaveTextContent("Stop HK$386.00 · Target HK$465.00");
      expect(modal).toHaveTextContent("BULLISH · 84% ev");
      expect(within(modal).getByTestId("buy-check-min-lot-summary")).toHaveTextContent(
        "1 lot = 100 sh",
      );

      fireEvent.keyDown(window, { key: "Escape" });
      await waitFor(() => {
        expect(screen.queryByTestId("buy-reality-check-modal")).not.toBeInTheDocument();
      });
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("hides signal-detail-compare-link when user has 0 personal holdings and 0 pinned peers", async () => {
    renderPage();

    await screen.findByTestId("executive-summary-matrix");
    expect(screen.queryByTestId("signal-detail-compare-link")).not.toBeInTheDocument();
  });

  it("hides signal-detail-compare-link when only self-ticker is held or pinned (including HKEX short-code self match)", async () => {
    upsertPortfolioHolding({ ticker: "nvda", shares: 20, avgCost: 140 });
    togglePinnedTicker("NVDA");

    const usView = renderPage();
    await screen.findByTestId("executive-summary-matrix");
    expect(screen.queryByTestId("signal-detail-compare-link")).not.toBeInTheDocument();
    usView.unmount();

    // HKEX short code self-exclusion: 700.HK card with 0700.HK holding and 700.hk pin
    clearPortfolioState();
    clearPinnedTickers();
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 350, currency: "HKD" });
    togglePinnedTicker("700.hk");

    const HK_SHORT_CARD: RawStateCard = {
      ...HKEX_BUY_CHECK_CARD,
      id: 137,
      ticker: "700.HK",
    };
    mockFetchSignalCard.mockResolvedValueOnce(HK_SHORT_CARD);
    mockFetchSignals.mockResolvedValueOnce({
      items: [HK_SHORT_CARD],
      total: 1,
      page: 1,
      page_size: 16,
    });

    renderPage();
    await screen.findByTestId("executive-summary-matrix");
    expect(screen.queryByTestId("signal-detail-compare-link")).not.toBeInTheDocument();
  });

  it("prioritizes held portfolio peer over pinned peer, skips self-holding, normalizes HKEX short code (700.hk -> 0700.HK), and builds exact /tickers?ticker=NVDA&compare=0700.HK URL", async () => {
    upsertPortfolioHolding({ ticker: "nvda", shares: 15, avgCost: 136.5 });
    upsertPortfolioHolding({ ticker: "700.hk", shares: 200, avgCost: 352.0, currency: "HKD" });
    togglePinnedTicker("MSFT");

    renderPage();

    const compareLink = await screen.findByTestId("signal-detail-compare-link");
    expect(compareLink.tagName).toBe("A");
    expect(compareLink).toHaveTextContent("Compare vs 0700.HK");
    expect(compareLink).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=0700.HK");
    expect(compareLink.querySelector("svg")).toBeTruthy();
    expect(compareLink.className).toContain("al-chip-btn");
    expect(compareLink.className).toContain("al-print-hide");
    expect(compareLink.className).toContain("print:hidden");
    expect(compareLink.className).toContain("max-w-full");
    expect(compareLink.className).toContain("whitespace-nowrap");
  });

  it("falls back to pinned peer when no distinct held peer exists, normalizes HKEX short code (700.hk -> 0700.HK), and plays playDeskSound('tick') on click", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 140 });
    togglePinnedTicker("700.hk");
    togglePinnedTicker("NVDA");

    try {
      renderPage();

      const compareLink = await screen.findByTestId("signal-detail-compare-link");
      expect(compareLink).toHaveTextContent("Compare vs 0700.HK");
      expect(compareLink).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=0700.HK");

      fireEvent.click(compareLink);
      expect(soundSpy).toHaveBeenCalledWith("tick");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("updates signal-detail-compare-link reactively from pinned peer to newly held portfolio peer", async () => {
    togglePinnedTicker("MSFT");

    renderPage();

    const compareLink = await screen.findByTestId("signal-detail-compare-link");
    expect(compareLink).toHaveTextContent("Compare vs MSFT");
    expect(compareLink).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=MSFT");

    act(() => {
      upsertPortfolioHolding({ ticker: "700.hk", shares: 100, avgCost: 390, currency: "HKD" });
    });

    await waitFor(() => {
      expect(screen.getByTestId("signal-detail-compare-link")).toHaveTextContent(
        "Compare vs 0700.HK",
      );
    });
    expect(screen.getByTestId("signal-detail-compare-link")).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=0700.HK",
    );
  });

  it("enforces strict Next.js 16 export default ONLY, zero .al-glass, zero backdrop-blur across source and DOM, print:hidden, and mobile-safe wrapping", async () => {
    const SignalDetailModule = await import("@/app/signals/[id]/page");
    expect(Object.keys(SignalDetailModule)).toEqual(["default"]);

    const pageSource = fs.readFileSync(
      path.resolve(__dirname, "../app/signals/[id]/page.tsx"),
      "utf8",
    );
    expect(pageSource).not.toMatch(/\bal-glass\b/);
    expect(pageSource).not.toMatch(/backdrop-blur/);

    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 352.0, currency: "HKD" });
    mockFetchSignals.mockResolvedValueOnce({
      items: [
        TEAR_SHEET_CARD,
        {
          ...TEAR_SHEET_CARD,
          id: 78,
          agent_id: 2,
          signal: "BULLISH",
          created_at: "2026-06-12T10:05:00Z",
        },
      ],
      total: 2,
      page: 1,
      page_size: 16,
    });

    const { container } = renderPage();

    const buyCheckBtn = await screen.findByTestId("signal-detail-buy-check-btn");
    const compareLink = screen.getByTestId("signal-detail-compare-link");
    const masthead = screen.getByRole("region", { name: /signal tear-sheet masthead/i });
    const siblingStepper = await screen.findByTestId("sibling-desk-stepper");
    const evidenceLens = screen.getByRole("region", { name: /evidence provenance lens/i });
    const quickJumpNav = screen.getByRole("navigation", { name: /signal detail sections/i });

    expect(container.querySelector(".al-glass")).toBeNull();
    for (const surface of [masthead, siblingStepper, evidenceLens, quickJumpNav]) {
      expect(surface.outerHTML).not.toMatch(/backdrop-blur/);
      expect(surface.outerHTML).not.toMatch(/\bal-glass\b/);
    }

    // Opened BuyRealityCheckModal + scrim also stay strictly solid with zero backdrop-blur
    fireEvent.click(buyCheckBtn);
    const modal = await screen.findByTestId("buy-reality-check-modal");
    const modalWrapper = modal.parentElement as HTMLElement;
    expect(modalWrapper.outerHTML).not.toMatch(/backdrop-blur/);
    expect(modalWrapper.outerHTML).not.toMatch(/\bal-glass\b/);
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("buy-reality-check-modal")).not.toBeInTheDocument();
    });

    for (const control of [buyCheckBtn, compareLink]) {
      expect(control.className).toContain("al-print-hide");
      expect(control.className).toContain("print:hidden");
      expect(control.className).toContain("min-w-0");
      expect(control.className).toContain("max-w-full");
      expect(control.className).toContain("whitespace-nowrap");
      expect(control.parentElement?.className).toContain("flex-wrap");
      expect(control.parentElement?.className).toContain("min-w-0");
      expect(control.parentElement?.className).toContain("max-w-full");
    }
  });
});
