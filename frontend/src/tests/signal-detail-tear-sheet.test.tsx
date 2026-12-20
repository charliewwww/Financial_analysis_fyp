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

import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SignalDetailPage from "@/app/signals/[id]/page";
import { OPEN_EVIDENCE_CHAT_EVENT, type OpenEvidenceChatDetail } from "@/lib/chat-events";
import type { AgentSummary, Prediction, SignalCard } from "@/types/api";

const mockFetchSignalCard = vi.fn();
const mockFetchSignalPredictions = vi.fn();
const mockFetchAgents = vi.fn();

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "77" }),
  usePathname: () => "/signals/77",
}));

vi.mock("@/lib/api", () => ({
  fetchSignalCard: (...args: unknown[]) => mockFetchSignalCard(...args),
  fetchSignalPredictions: (...args: unknown[]) => mockFetchSignalPredictions(...args),
  fetchAgents: (...args: unknown[]) => mockFetchAgents(...args),
}));

const MOCK_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Fundamental Desk",
    description: "SEC filings & revenue cadence",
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
});
