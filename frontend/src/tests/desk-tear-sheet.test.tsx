/**
 * Unit tests for Cycle 11A:
 * - buildDeskTearSheetMarkdown & deskTearSheetFilename (Header, summary metrics line,
 *   Price-Level Geometry & R:R in USD & HKD, Bull vs Bear Clash, 4-Specialist Debate Matrix,
 *   Multi-Horizon Trajectory, Chief Strategist House Verdict, Deduplicated Grounded Citations
 *   with PageIndex section paths & p. N, disclaimer footer)
 * - TickerBoard Executive Tear-Sheet export toolbar (hidden when 0 cards; shows Copy Desk Brief
 *   with 2s emerald "Copied brief" confirmation, Download .md, and Print / PDF calling window.print()
 *   when cards are loaded; print-hidden + flex-wrap mobile-safe)
 * - CSS token regression check: .al-chip-btn avoids `transition: all` / color fade flash
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildDeskTearSheetMarkdown,
  deskTearSheetFilename,
} from "@/lib/tear-sheet";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import {
  normalizeSupplyChainRipple,
  stripInlineMarkupAndSourceTags,
} from "@/lib/citations";
import {
  FullResearchDossierPanel,
  normalizeDossierTableRow,
} from "@/components/FullResearchDossierPanel";
import { MarketProvider } from "@/lib/market-context";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import type { TickerDossier } from "@/lib/api";
import type { AgentSummary, ChiefVerdict, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("@/lib/api", () => ({
  askSignalEvidence: vi.fn(),
  fetchAgents: vi.fn(),
  fetchLatestSignal: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
  fetchRuns: vi.fn(),
  fetchRun: vi.fn(),
  fetchMe: vi.fn(),
  fetchMarkets: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchModelCatalog: vi.fn(),
  fetchVectorDbStats: vi.fn(),
  fetchWatchlist: vi.fn(),
  addToWatchlist: vi.fn(),
  removeFromWatchlist: vi.fn(),
  createBatch: vi.fn(),
  fetchChiefVerdict: vi.fn(),
  fetchTickerDossier: vi.fn(async () => null),
  generateTickerDossier: vi.fn(),
  triggerBoardRun: vi.fn(),
  triggerSectorSynthesis: vi.fn(),
}));

const CORE_AGENTS: AgentSummary[] = [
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
    description: "Price trend & institutional positioning",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Valuation multiples & margin durability",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Downside catalysts & concentration checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
];

const NVDA_SUPPLY_CHAIN_CARD: SignalCard = {
  id: 201,
  ticker: "NVDA",
  run_id: "run-201",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 5,
  one_line:
    "Blackwell rack deliveries accelerate datacenter growth [SOURCE: SEC NVDA 10-Q].",
  key_catalyst:
    "Hyperscaler capex revisions rose 18% YoY alongside booked CoWoS wafers [SOURCE: Reuters].",
  key_risk:
    "Invalidated on a daily close below $180.00 if export controls tighten.",
  confidence: 0.9,
  signal_type: "FUNDAMENTAL_SHIFT",
  conviction_stated: true,
  validation_score: "PASSED",
  supply_chain_impact: [
    { ticker: "TSM", direction: "▲", reason: "CoWoS advanced packaging capacity expansion" },
  ],
  horizons: {
    short: {
      stance: "BUY",
      conviction: 4,
      why: "Momentum holds above 20d SMA ahead of datacenter shipment checks [SOURCE: Technicals].",
      invalidated_if: "Daily close below $180.00",
    },
    medium: {
      stance: "BUY",
      conviction: 5,
      why: "Blackwell gross-margin ramp expands earnings power through Q3.",
    },
    long: {
      stance: "HOLD",
      conviction: 3,
      why: "Custom ASIC competition moderates multiple expansion over 12m.",
    },
  },
  price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
  technical_snapshot: [
    {
      ticker: "NVDA",
      current_price: 196.4,
      sma_20: 188.2,
      sma_50: 176.5,
      support_level: 182.0,
      resistance_level: 229.2,
    },
  ],
  numerical_claims: [
    {
      claim: "Data Center revenue increased 42% YoY in Q1 FY2027.",
      verified: true,
      source: "NVIDIA Form 10-Q p. 14",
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
      title: "TSMC expands CoWoS packaging capacity",
      domain: "reuters.com",
      source_type: "web_news",
      quote: "Foundry utilization remains fully booked through Q4.",
      retrieval_method: "hybrid_rrf",
      published: "2026-06-10",
      verified: true,
    },
  ],
  sector_context: "AI Semiconductors",
  created_at: "2026-06-12T10:00:00Z",
  status: "published",
};

const NVDA_MOMENTUM_CARD: SignalCard = {
  ...NVDA_SUPPLY_CHAIN_CARD,
  id: 202,
  run_id: "run-202",
  agent_id: 2,
  signal: "BULLISH",
  conviction: 4,
  confidence: 0.86,
  one_line: "Price holds cleanly above rising 20d and 50d moving averages.",
  key_risk: "Breakdown below $182.00 support shifts near-term momentum neutral.",
  sources: [
    // Exact duplicate of SEC 10-Q p. 14 with different source id — must deduplicate
    {
      id: "src-dup-1",
      url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
      title: "NVIDIA Q1 FY2027 Form 10-Q",
      domain: "sec.gov",
      source_type: "sec_filing",
      section_path: "Part I > Item 2 — MD&A > Data Center Revenue",
      page_number: 14,
      quote: "Data Center revenue increased 42% year-over-year driven by Blackwell architecture demand.",
      retrieval_method: "page_index",
      verified: true,
    },
  ],
  created_at: "2026-06-12T09:50:00Z",
};

const NVDA_VALUE_CARD: SignalCard = {
  ...NVDA_SUPPLY_CHAIN_CARD,
  id: 203,
  run_id: "run-203",
  agent_id: 3,
  signal: "NEUTRAL",
  conviction: 3,
  confidence: 0.82,
  one_line: "Forward multiple prices in near-term hyperscaler upside.",
  key_risk: "Multiple compresses if gross margin slips under 70%.",
  sources: [],
  created_at: "2026-06-12T09:40:00Z",
};

const NVDA_RISK_CARD: SignalCard = {
  ...NVDA_SUPPLY_CHAIN_CARD,
  id: 204,
  run_id: "run-204",
  agent_id: 4,
  signal: "BEARISH",
  conviction: 4,
  confidence: 0.84,
  one_line:
    "Customer concentration and export rules create pullback risk [SOURCE: SEC 10-Q].",
  key_catalyst: "Sovereign AI delays could pause order momentum.",
  key_risk: "Breakout above $220.00 invalidates near-term caution.",
  sources: [
    // Distinct PageIndex page (p. 29) from the same 10-Q — must be kept as a separate citation
    {
      id: "src-risk-1",
      url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
      title: "NVIDIA Q1 FY2027 Form 10-Q",
      domain: "sec.gov",
      source_type: "sec_filing",
      section_path: "Part II > Item 1A — Risk Factors > Export Controls",
      page_number: 29,
      quote: "Additional licensing requirements may restrict shipments to key regions.",
      retrieval_method: "page_index",
      verified: true,
    },
    // Duplicate Reuters URL — must deduplicate
    {
      id: "src-risk-2",
      url: "https://www.reuters.com/technology/nvda-cowos-2026/",
      title: "TSMC expands CoWoS packaging capacity",
      domain: "reuters.com",
      source_type: "web_news",
      verified: true,
    },
  ],
  created_at: "2026-06-12T09:30:00Z",
};

const NVDA_VERDICT: ChiefVerdict = {
  ticker: "NVDA",
  action: "BUY",
  conviction: 4,
  deciding_reason:
    "Supply-chain CoWoS booking visibility outweighs near-term export headline risk [SOURCE: SEC 10-Q].",
  summary:
    "Two desks are firmly constructive on Blackwell ramp while Value stays balanced and Risk flags licensing concentration.",
  agreement: "mixed",
  dissent: "Risk Analyst warns of pullback exposure from export licensing rules.",
  risk_assessment: "Probability-weighted upside stays favorable above $180.00 invalidation.",
  analysts: [
    {
      agent_id: 1,
      agent_name: "Supply Chain Analyst",
      signal: "BULLISH",
      conviction: 5,
      one_line: "Blackwell rack deliveries accelerate datacenter growth.",
    },
    {
      agent_id: 4,
      agent_name: "Risk Analyst",
      signal: "BEARISH",
      conviction: 4,
      one_line: "Customer concentration and export rules create pullback risk.",
    },
  ],
  generated_at: "2026-06-12T10:15:00Z",
  horizons: {
    short: {
      stance: "BUY",
      conviction: 4,
      why: "Near-term rack delivery checks support trend continuation.",
      invalidated_if: "Daily close below $180.00",
    },
    medium: {
      stance: "BUY",
      conviction: 5,
      why: "Gross-margin expansion through Q3 on full CoWoS allocation.",
    },
    long: {
      stance: "HOLD",
      conviction: 3,
      why: "Hyperscaler custom silicon moderates long-term multiple expansion.",
    },
  },
};

const HK_TENCENT_CARD: SignalCard = {
  ...NVDA_SUPPLY_CHAIN_CARD,
  id: 301,
  ticker: "0700.HK",
  run_id: "run-301",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 5,
  confidence: 0.91,
  one_line: "WeChat AI monetization lifts ad take-rate across Video Accounts.",
  key_catalyst: "Mini-shop GMV and cloud AI inference expansion accelerate.",
  key_risk: "Breakdown below HK$490.00 breaks 50d trend structure.",
  price_snapshot: [{ ticker: "0700.HK", price: 520.0, currency: "HKD" }],
  technical_snapshot: [
    {
      ticker: "0700.HK",
      current_price: 520.0,
      sma_20: 508.5,
      sma_50: 495.0,
      support_level: 492.0,
      resistance_level: 580.0,
    },
  ],
  horizons: {
    short: { stance: "BUY", conviction: 4, why: "Video Accounts ad load climbs steadily." },
    medium: { stance: "BUY", conviction: 5, why: "Operating leverage widens net margin." },
    long: { stance: "BUY", conviction: 4, why: "AI cloud adoption compounds recurring revenue." },
  },
  sources: [
    {
      id: "hk-1",
      url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0520/doc.pdf",
      title: "Tencent 0700.HK Q1 2026 Interim Report",
      domain: "www1.hkexnews.hk",
      source_type: "hkex_filing",
      section_path: "Management Discussion > AI Cloud",
      page_number: 8,
      quote: "Marketing services revenue expanded 20% YoY on AI-assisted targeting.",
      retrieval_method: "page_index",
      verified: true,
    },
  ],
  created_at: "2026-06-12T08:00:00Z",
};

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <OvernightProvider>{ui}</OvernightProvider>
      </MarketProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, "", "/tickers");
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

// ── 1. Pure Desk Tear-Sheet Markdown & Filename Helpers ───────────────────────

describe("Decision Desk tear-sheet helpers", () => {
  it("generates filesystem-safe Decision Desk Markdown filenames for US and HKEX tickers", () => {
    expect(deskTearSheetFilename("NVDA")).toBe("NVDA-decision-desk-brief.md");
    expect(deskTearSheetFilename("0700.HK")).toBe("0700-HK-decision-desk-brief.md");
    expect(deskTearSheetFilename(" brk.b ")).toBe("BRK-B-decision-desk-brief.md");
    expect(deskTearSheetFilename("")).toBe("DESK-decision-desk-brief.md");
  });

  it("formats a complete USD executive Decision Desk brief with all sections, R:R, clash, 4-specialist matrix, horizons, verdict, and deduplicated PageIndex citations", () => {
    const md = buildDeskTearSheetMarkdown({
      ticker: "NVDA",
      companyName: "NVIDIA",
      postureLabel: "Mixed board",
      trustScorePct: 82,
      avgEvidencePct: 86,
      avgConviction: 4.0,
      readinessPassed: 4,
      readinessTotal: 5,
      cards: [
        { agentName: "Supply Chain Analyst", card: NVDA_SUPPLY_CHAIN_CARD },
        { agentName: "Momentum Analyst", card: NVDA_MOMENTUM_CARD },
        { agentName: "Value Analyst", card: NVDA_VALUE_CARD },
        { agentName: "Risk Analyst", card: NVDA_RISK_CARD },
      ],
      verdict: NVDA_VERDICT,
    });

    // Header & summary metrics line
    expect(md).toContain("# NVDA (NVIDIA) — Decision Desk Executive Brief");
    expect(md).toContain(
      "**Posture:** Mixed board · **Avg Conviction:** 4.0/5 · **Avg Evidence:** 86% · **Trust Score:** 82% · **Readiness Gate:** 4/5 · **Updated:** 2026-06-12 10:15 UTC",
    );

    // Price-Level Geometry & R:R (USD)
    // Spot 196.40, Invalidation 180.00 (risk 16.40), Resistance 229.20 (reward 32.80) -> R:R = 2.0:1
    expect(md).toContain("## Price-Level Geometry & R:R");
    expect(md).toContain("| Spot | $196.40 | Reference price |");
    expect(md).toContain("| 20d SMA | $188.20 |");
    expect(md).toContain("| 50d SMA | $176.50 |");
    expect(md).toContain("| Support | $182.00 |");
    expect(md).toContain("| Invalidation | $180.00 |");
    expect(md).toContain("| Resistance | $229.20 |");
    expect(md).toContain("| Reward/Risk Ratio | 2.0:1 |");

    // Bull vs Bear Clash (strongest Bullish vs strongest Bearish, [SOURCE:] stripped)
    expect(md).toContain("## Bull vs Bear Clash");
    expect(md).toContain(
      "- **Strongest Bull Case (Supply Chain Analyst · 5/5):** Blackwell rack deliveries accelerate datacenter growth.",
    );
    expect(md).toContain(
      "- **Strongest Bear Case (Risk Analyst · 4/5):** Customer concentration and export rules create pullback risk.",
    );
    expect(md).not.toContain("[SOURCE:");

    // 4-Specialist Debate Matrix table
    expect(md).toContain("## 4-Specialist Debate Matrix");
    expect(md).toContain(
      "| Desk | Stance | Conviction | Evidence | 1-Line Thesis | Invalidation |",
    );
    expect(md).toContain(
      "| Supply Chain Analyst | BULLISH | 5/5 | 90% | Blackwell rack deliveries accelerate datacenter growth. | Invalidated on a daily close below $180.00 if export controls tighten. |",
    );
    expect(md).toContain(
      "| Momentum Analyst | BULLISH | 4/5 | 86% | Price holds cleanly above rising 20d and 50d moving averages. | Breakdown below $182.00 support shifts near-term momentum neutral. |",
    );
    expect(md).toContain(
      "| Value Analyst | NEUTRAL | 3/5 | 82% | Forward multiple prices in near-term hyperscaler upside. | Multiple compresses if gross margin slips under 70%. |",
    );
    expect(md).toContain(
      "| Risk Analyst | BEARISH | 4/5 | 84% | Customer concentration and export rules create pullback risk. | Breakout above $220.00 invalidates near-term caution. |",
    );

    // Multi-Horizon Trajectory
    expect(md).toContain("## Multi-Horizon Trajectory");
    expect(md).toContain("| Short (5d) | BUY | 4/5 |");
    expect(md).toContain("| Medium (1–3m) | BUY | 5/5 |");
    expect(md).toContain("| Long (6–12m) | HOLD | 3/5 |");

    // Chief Strategist House Verdict
    expect(md).toContain("## Chief Strategist House Verdict");
    expect(md).toContain("**Action:** BUY · **Conviction:** 4/5 · **Agreement:** mixed");
    expect(md).toContain(
      "**Deciding Reason:** Supply-chain CoWoS booking visibility outweighs near-term export headline risk.",
    );
    expect(md).toContain(
      "**Summary:** Two desks are firmly constructive on Blackwell ramp while Value stays balanced and Risk flags licensing concentration.",
    );

    // Deduplicated Grounded Citations:
    // SEC 10-Q p.14 duplicated on Supply Chain + Momentum -> collapsed to [1]
    // Reuters URL duplicated with trailing slash on Risk -> collapsed to [2]
    // SEC 10-Q p.29 distinct section/page on Risk -> preserved as [3]
    expect(md).toContain("## Deduplicated Grounded Citations");
    expect(md).toContain(
      '[1] NVIDIA Q1 FY2027 Form 10-Q — Part I > Item 2 — MD&A > Data Center Revenue (p. 14) — "Data Center revenue increased 42% year-over-year driven by Blackwell architecture demand." — https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm',
    );
    expect(md).toContain(
      '[2] TSMC expands CoWoS packaging capacity — "Foundry utilization remains fully booked through Q4." — https://www.reuters.com/technology/nvda-cowos-2026',
    );
    expect(md).toContain(
      '[3] NVIDIA Q1 FY2027 Form 10-Q — Part II > Item 1A — Risk Factors > Export Controls (p. 29) — "Additional licensing requirements may restrict shipments to key regions." — https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm',
    );
    expect(md).not.toContain("[4]");

    // Footer disclaimer
    expect(md).toContain(
      "> Not financial advice. Generated by MarketPulse for research & educational use.",
    );
  });

  it("formats HKD price geometry accurately, falls back to lead-card horizons, and omits optional Clash/Verdict sections when absent", () => {
    const md = buildDeskTearSheetMarkdown({
      ticker: "0700.HK",
      companyName: "Tencent 騰訊",
      postureLabel: "Bullish consensus",
      trustScorePct: 90,
      avgEvidencePct: 91,
      avgConviction: 5.0,
      readinessPassed: 5,
      readinessTotal: 5,
      cards: [{ agentName: "Supply Chain Analyst", card: HK_TENCENT_CARD }],
      verdict: null,
    });

    expect(md).toContain("# 0700.HK (Tencent 騰訊) — Decision Desk Executive Brief");
    expect(md).toContain(
      "**Posture:** Bullish consensus · **Avg Conviction:** 5.0/5 · **Avg Evidence:** 91% · **Trust Score:** 90% · **Readiness Gate:** 5/5 · **Updated:** 2026-06-12 08:00 UTC",
    );
    expect(md).toContain("| Spot | HK$520.00 | Reference price |");
    expect(md).toContain("| 20d SMA | HK$508.50 |");
    expect(md).toContain("| 50d SMA | HK$495.00 |");
    expect(md).toContain("| Support | HK$492.00 |");
    expect(md).toContain("| Invalidation | HK$490.00 |");
    expect(md).toContain("| Resistance | HK$580.00 |");
    // (580 - 520) / (520 - 490) = 60 / 30 = 2.0:1
    expect(md).toContain("| Reward/Risk Ratio | 2.0:1 |");

    // Unanimous bullish -> no clash; no verdict -> no verdict section
    expect(md).not.toContain("## Bull vs Bear Clash");
    expect(md).not.toContain("## Chief Strategist House Verdict");

    // Lead card horizons used
    expect(md).toContain("## Multi-Horizon Trajectory");
    expect(md).toContain("| Short (5d) | BUY | 4/5 | Video Accounts ad load climbs steadily. |");
    expect(md).toContain(
      '[1] Tencent 0700.HK Q1 2026 Interim Report — Management Discussion > AI Cloud (p. 8) — "Marketing services revenue expanded 20% YoY on AI-assisted targeting." — https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0520/doc.pdf',
    );
  });

  it("omits companyName parentheses when omitted and remains deterministic across calls", () => {
    const input = {
      ticker: "NVDA",
      postureLabel: "Bullish consensus",
      cards: [{ agentName: "Supply Chain Analyst", card: NVDA_SUPPLY_CHAIN_CARD }],
    };
    const first = buildDeskTearSheetMarkdown(input);
    const second = buildDeskTearSheetMarkdown(input);
    expect(first).toBe(second);
    expect(first).toContain("# NVDA — Decision Desk Executive Brief");
    expect(first).not.toContain("# NVDA ()");
  });
});

// ── 2. TickerBoard Executive Tear-Sheet Export Toolbar ────────────────────────

describe("TickerBoard Decision Desk executive export toolbar", () => {
  async function mockBoardApis(cards: SignalCard[]) {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "pm@fund.io",
      username: "PM",
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: null,
      created_at: "2026-05-01T00:00:00Z",
      updated_at: null,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 50,
    });
    vi.mocked(api.fetchSignalCard).mockImplementation(async (id: number) => {
      return cards.find((c) => c.id === id) ?? cards[0];
    });
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 8,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchMarkets).mockResolvedValue([]);
    vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [],
    });
  }

  it("hides the export toolbar when no specialist cards are published yet", async () => {
    await mockBoardApis([]);

    const { TickerBoard } = await import("@/components/TickerBoard");
    renderWithProviders(<TickerBoard initialTicker="NVDA" />);

    await waitFor(() => {
      expect(screen.getByText(/Run the board to create an investor-readable market read/i)).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("group", { name: /export decision desk brief/i }),
    ).not.toBeInTheDocument();
  });

  it("renders Copy Desk Brief, Download .md, and Print / PDF when cards load, copies full Markdown with 2s emerald 'Copied brief' state, downloads .md, and calls window.print()", async () => {
    await mockBoardApis([
      NVDA_SUPPLY_CHAIN_CARD,
      NVDA_MOMENTUM_CARD,
      NVDA_VALUE_CARD,
      NVDA_RISK_CARD,
    ]);

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    const { TickerBoard } = await import("@/components/TickerBoard");
    renderWithProviders(<TickerBoard initialTicker="NVDA" />);

    const exportGroup = await screen.findByRole("group", {
      name: /export decision desk brief/i,
    });
    expect(exportGroup.className).toContain("al-print-hide");
    expect(exportGroup.className).toContain("print:hidden");
    expect(exportGroup.className).toContain("flex-wrap");

    const copyBtn = within(exportGroup).getByRole("button", {
      name: /copy desk brief/i,
    });
    const downloadBtn = within(exportGroup).getByRole("button", {
      name: /download \.md/i,
    });
    const printBtn = within(exportGroup).getByRole("button", {
      name: /print \/ pdf/i,
    });
    expect(downloadBtn).toHaveAttribute("title", "Download NVDA-decision-desk-brief.md");

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedMd = writeText.mock.calls[0][0] as string;
    expect(copiedMd).toContain("# NVDA (NVIDIA) — Decision Desk Executive Brief");
    expect(copiedMd).toContain("## Price-Level Geometry & R:R");
    expect(copiedMd).toContain("| Reward/Risk Ratio | 2.0:1 |");
    expect(copiedMd).toContain("## Bull vs Bear Clash");
    expect(copiedMd).toContain("## 4-Specialist Debate Matrix");
    expect(copiedMd).toContain("Supply Chain Analyst");
    expect(copiedMd).toContain("Risk Analyst");
    expect(copiedMd).toContain("## Multi-Horizon Trajectory");
    expect(copiedMd).toContain("## Deduplicated Grounded Citations");
    expect(copiedMd).toContain("(p. 14)");
    expect(copiedMd).toContain("(p. 29)");
    expect(copiedMd).toContain(
      "> Not financial advice. Generated by MarketPulse for research & educational use.",
    );

    // Emerald "Copied brief" state holds for 2s then reverts
    const copiedButton = within(exportGroup).getByRole("button", {
      name: /copied brief/i,
    });
    expect(copiedButton).toHaveTextContent("Copied brief");
    expect(copiedButton.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copiedButton.style.color).toBe("var(--al-green-fg)");

    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(
      within(exportGroup).getByRole("button", { name: /copied brief/i }),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(
      within(exportGroup).getByRole("button", { name: /copy desk brief/i }),
    ).toBeInTheDocument();

    // Print / PDF invokes window.print()
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);

    // Download .md triggers Blob URL download & cleanup
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-desk-brief");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      fireEvent.click(downloadBtn);
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      act(() => {
        vi.advanceTimersByTime(1100);
      });
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-desk-brief");
    } finally {
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
      printSpy.mockRestore();
    }
  });
});

// ── 3. CSS Pill Transition Polish Regression Guard ────────────────────────────

describe("tokens.css pill transition polish (Cycle 10 P2 fix)", () => {
  function parseTransitionProperties(rule: string): string[] {
    const match = rule.match(/transition\s*:\s*([^;]+);/i);
    if (!match) return [];
    // Split on commas outside parentheses (e.g. cubic-bezier(...))
    const segments = match[1].split(/,(?![^(]*\))/);
    return segments.map((seg) => seg.trim().split(/\s+/)[0].toLowerCase());
  }

  it("transitions only border-color, box-shadow, and transform on .al-chip-btn (no transition: all or color fade)", () => {
    const tokensPath = path.resolve(process.cwd(), "src/styles/tokens.css");
    const css = fs.readFileSync(tokensPath, "utf8");

    const chipMatch = css.match(/\.al-chip-btn\s*\{[^}]*\}/);
    expect(chipMatch).not.toBeNull();
    const chipProps = parseTransitionProperties(chipMatch![0]);
    expect(chipProps).toEqual(["border-color", "box-shadow", "transform"]);

    const goldMatch = css.match(/\.al-gold-gradient\s*\{[^}]*\}/);
    expect(goldMatch).not.toBeNull();
    const goldProps = parseTransitionProperties(goldMatch![0]);
    expect(goldProps).toEqual(["box-shadow", "transform", "filter"]);
  });
});

// ── 4. Legacy Supply-Chain Ripple & Dossier Sanitization Regressions (Cycle 37A) ─

describe("Supply-chain ripple normalization & legacy Card #32 sanitization", () => {
  it("normalizes split SK Hynix / SK Telecom ripples, inline arrows, markdown markup, detail fallback, and [SOURCE:] tags", () => {
    expect(
      normalizeSupplyChainRipple({
        ticker: "SK",
        direction: "negative",
        reason:
          "Hynix ▼ order cuts from Tencent/Alibaba reducing memory demand exposure [SOURCE: TIKR]",
      }),
    ).toEqual({
      ticker: "SK Hynix",
      direction: "negative",
      reason: "order cuts from Tencent/Alibaba reducing memory demand exposure",
    });

    expect(
      normalizeSupplyChainRipple({
        ticker: "**SK**",
        direction: "bullish",
        detail: "Telecom: ▲ **AI data center** expansion [SOURCE: Reuters",
      }),
    ).toEqual({
      ticker: "SK Telecom",
      direction: "positive",
      reason: "AI data center expansion",
    });

    expect(
      normalizeSupplyChainRipple({
        ticker: "TSM",
        direction: "▲",
        reason: "▲ Wafer starts up [SOURCE: SEC 10-Q] .",
      }),
    ).toEqual({
      ticker: "TSM",
      direction: "positive",
      reason: "Wafer starts up.",
    });

    expect(
      normalizeSupplyChainRipple({
        ticker: "AVGO",
        direction: "unknown",
        reason: "◆ Neutral channel check",
      }),
    ).toEqual({
      ticker: "AVGO",
      direction: "neutral",
      reason: "Neutral channel check",
    });

    expect(
      stripInlineMarkupAndSourceTags(
        "**Bold** and __emph__ with stray ** [SOURCE: TIKR] .",
      ),
    ).toBe("Bold and emph with stray.");
  });

  it("renders clean SECOND-ORDER READ chip on TickerBoard for legacy Card #32 with zero SK — Hynix, duplicate ▼, or [SOURCE: TIKR]", async () => {
    const api = await import("@/lib/api");
    const dirtyCard32: SignalCard = {
      ...HK_TENCENT_CARD,
      id: 32,
      ticker: "0700.HK",
      one_line:
        "Cloud AI demand expands while **legacy memory spend** moderates [SOURCE: TIKR].",
      supply_chain_impact: [
        {
          ticker: "SK",
          direction: "▼",
          reason:
            "Hynix ▼ order cuts from Tencent/Alibaba reducing memory demand exposure [SOURCE: TIKR]",
        },
      ],
    };

    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "pm@fund.io",
      username: "PM",
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: null,
      created_at: "2026-05-01T00:00:00Z",
      updated_at: null,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [dirtyCard32],
      total: 1,
      page: 1,
      page_size: 50,
    });
    vi.mocked(api.fetchSignalCard).mockResolvedValue(dirtyCard32);
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 8,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchMarkets).mockResolvedValue([]);
    vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
      market: { id: "hk", name: "Hong Kong", currency: "HKD" },
      sectors: [],
    });
    vi.mocked(api.fetchTickerDossier).mockResolvedValue(null);

    const { TickerBoard } = await import("@/components/TickerBoard");
    const { container } = renderWithProviders(
      <TickerBoard initialTicker="0700.HK" />,
    );

    const secondOrderHeading = await screen.findByText(/Second-order read/i);
    const secondOrderBox = secondOrderHeading.parentElement as HTMLElement;
    expect(secondOrderBox).toBeTruthy();

    expect(secondOrderBox.textContent).toContain("▼ SK Hynix");
    expect(secondOrderBox.textContent).toContain(
      "order cuts from Tencent/Alibaba reducing memory demand exposure",
    );
    expect(secondOrderBox.textContent).not.toContain("SK — Hynix");
    expect(secondOrderBox.textContent).not.toContain("[SOURCE:");
    expect(secondOrderBox.textContent).not.toContain("**");
    // Exactly one ▼ glyph (no duplicate ▼)
    const downArrowMatches = secondOrderBox.textContent?.match(/▼/g) ?? [];
    expect(downArrowMatches).toHaveLength(1);

    // Entire board must not leak raw [SOURCE: TIKR] or split SK — Hynix
    expect(container.textContent).not.toContain("[SOURCE: TIKR]");
    expect(container.textContent).not.toContain("SK — Hynix");
  });

  it("defensively normalizes legacy Section 02 Supply-Chain Matrix rows in FullResearchDossierPanel while preserving clickable [1] citations", async () => {
    expect(
      normalizeDossierTableRow(["SK", "Hynix ▼ order cuts [SOURCE: TIKR]"]),
    ).toEqual(["SK Hynix", "order cuts"]);

    expect(
      normalizeDossierTableRow([
        "SK",
        "▼ HEADWIND",
        "Hynix ▼ **order cuts** from Tencent/Alibaba [SOURCE: TIKR] [1]",
        "HKEX Filing",
      ]),
    ).toEqual([
      "SK Hynix",
      "▼ HEADWIND",
      "order cuts from Tencent/Alibaba [1]",
      "HKEX Filing",
    ]);

    const legacyDossier: TickerDossier = {
      id: 99,
      ticker: "0700.HK",
      consensus_signal: "BULLISH",
      conviction: 4.0,
      evidence_score_pct: 88,
      executive_summary:
        "Tencent Holdings (0700.HK) carries a **BULLISH** consensus.",
      full_markdown: "# 0700.HK Dossier",
      sections: [
        {
          id: "business-supply-chain",
          title: "Business Model & Supply-Chain Deep Dive",
          summary: "Supply-chain ripple matrix.",
          markdown: "Supply chain check [1].",
          word_count: 120,
          key_takeaway: "Supply chain exposure stays manageable [1].",
          tables: [
            {
              title: "Supply-Chain Matrix (2-col legacy)",
              columns: ["Entity", "Impact"],
              rows: [["SK", "Hynix ▼ order cuts [SOURCE: TIKR] [1]"]],
            },
            {
              title: "Supply-Chain & Ecosystem Ripple Matrix",
              columns: [
                "Entity / Node",
                "Impact Direction",
                "Transmission Mechanism",
                "Filing / Source",
              ],
              rows: [
                [
                  "SK",
                  "▼ HEADWIND",
                  "Hynix ▼ **order cuts** from Tencent/Alibaba [SOURCE: TIKR] [1]",
                  "HKEX Interim Filing",
                ],
              ],
            },
          ],
        },
      ],
      scenarios: [],
      audit_claims: [],
      evidence_math: [],
      raw_data_locker: {
        prices: [{ ticker: "0700.HK", price: 520.0, currency: "HKD" }],
        technicals: [],
        filings: [],
        news_macro: [],
      },
      outcome_receipt: null,
      sources: [
        {
          id: "hk-1",
          url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0520/doc.pdf",
          title: "Tencent 0700.HK Q1 2026 Interim Report",
          domain: "www1.hkexnews.hk",
          source_type: "hkex_filing",
          section_path: "MD&A",
          page_number: 8,
          quote: "Cloud infrastructure spending remains disciplined.",
          retrieval_method: "page_index",
          verified: true,
        },
      ],
      source_card_ids: [32],
      model_used: "deterministic-stage2-synthesis",
      generated_at: "2026-06-15T12:00:00Z",
    };

    const api = await import("@/lib/api");
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(legacyDossier);

    renderWithProviders(
      <FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />,
    );

    const legacyTableHeading = await screen.findByText(
      "Supply-Chain Matrix (2-col legacy)",
    );
    const legacyTableBox = legacyTableHeading.parentElement
      ?.parentElement as HTMLElement;
    expect(legacyTableBox.textContent).toContain("SK Hynix");
    expect(legacyTableBox.textContent).toContain("order cuts");
    expect(legacyTableBox.textContent).not.toContain("Hynix ▼");
    expect(legacyTableBox.textContent).not.toContain("[SOURCE:");

    // Clickable [1] citation pill must remain interactive
    const citeBtn = within(legacyTableBox).getByRole("button", {
      name: /\[1\]/,
    });
    expect(citeBtn).toBeInTheDocument();

    const fullTableHeading = screen.getByText(
      "Supply-Chain & Ecosystem Ripple Matrix",
    );
    const fullTableBox = fullTableHeading.parentElement
      ?.parentElement as HTMLElement;
    expect(fullTableBox.textContent).toContain("SK Hynix");
    expect(fullTableBox.textContent).toContain("▼ HEADWIND");
    expect(fullTableBox.textContent).toContain(
      "order cuts from Tencent/Alibaba",
    );
    expect(fullTableBox.textContent).not.toContain("Hynix ▼");
    expect(fullTableBox.textContent).not.toContain("[SOURCE:");
    expect(fullTableBox.textContent).not.toContain("**");
    // Only the single ▼ inside the ▼ HEADWIND badge should appear in the 4-col table
    expect(fullTableBox.textContent?.match(/▼/g) ?? []).toHaveLength(1);
    expect(
      within(fullTableBox).getByRole("button", { name: /\[1\]/ }),
    ).toBeInTheDocument();
  });

  it("renders sanitized Catalyst & Invalidation micro-ledger on TickerBoard specialist cards, skips placeholder 'none verified' lines, and exposes Open Full Card links", async () => {
    const api = await import("@/lib/api");

    const cardBothTriggers: SignalCard = {
      ...HK_TENCENT_CARD,
      id: 34,
      agent_id: 1,
      ticker: "0700.HK",
      key_catalyst:
        "**AI operational expenditures** dragging near-term profitability across cloud units [SOURCE: HKEX Interim].",
      key_risk:
        "Daily close reclaiming 20-day SMA at HK$345.06 invalidates tactical downside [SOURCE: Technicals].",
    };

    const cardCatalystOnly: SignalCard = {
      ...HK_TENCENT_CARD,
      id: 35,
      agent_id: 2,
      ticker: "0700.HK",
      key_catalyst:
        "Southbound Stock Connect inflows accelerate above HK$4B weekly pace [SOURCE: HKEX].",
      key_risk: "none verified",
    };

    const cardRiskOnly: SignalCard = {
      ...HK_TENCENT_CARD,
      id: 36,
      agent_id: 3,
      ticker: "0700.HK",
      key_catalyst: "None verified [SOURCE: TIKR].",
      key_risk:
        "Forward P/E compresses below 14x if domestic ad demand slows unexpectedly.",
    };

    const cardNoTriggers: SignalCard = {
      ...HK_TENCENT_CARD,
      id: 37,
      agent_id: 4,
      ticker: "0700.HK",
      key_catalyst: "none verified",
      key_risk: "N/A",
    };

    const cards = [
      cardBothTriggers,
      cardCatalystOnly,
      cardRiskOnly,
      cardNoTriggers,
    ];

    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "pm@fund.io",
      username: "PM",
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: null,
      created_at: "2026-05-01T00:00:00Z",
      updated_at: null,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 50,
    });
    vi.mocked(api.fetchSignalCard).mockImplementation(async (id: number) => {
      return cards.find((c) => c.id === id) ?? cardBothTriggers;
    });
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 8,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchMarkets).mockResolvedValue([]);
    vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
      market: { id: "hk", name: "Hong Kong", currency: "HKD" },
      sectors: [],
    });
    vi.mocked(api.fetchTickerDossier).mockResolvedValue(null);

    const { TickerBoard } = await import("@/components/TickerBoard");
    renderWithProviders(<TickerBoard initialTicker="0700.HK" />);

    // Card #34: both Catalyst & Invalidation rendered cleanly without markup or [SOURCE:] tags
    const triggers34 = await screen.findByTestId("desk-card-triggers-34");
    expect(triggers34).toHaveTextContent("Catalyst");
    expect(triggers34).toHaveTextContent(
      "AI operational expenditures dragging near-term profitability across cloud units.",
    );
    expect(triggers34).toHaveTextContent("Invalidation");
    expect(triggers34).toHaveTextContent(
      "Daily close reclaiming 20-day SMA at HK$345.06 invalidates tactical downside.",
    );
    expect(triggers34).not.toHaveTextContent("[SOURCE:");
    expect(triggers34).not.toHaveTextContent("**");
    expect(screen.getByTestId("desk-card-open-34")).toHaveAttribute(
      "href",
      "/signals/34",
    );
    expect(screen.getByTestId("desk-card-open-34")).toHaveTextContent(
      "Open Full Card →",
    );

    // Card #35: meaningful Catalyst kept, placeholder "none verified" Invalidation skipped
    const triggers35 = screen.getByTestId("desk-card-triggers-35");
    expect(triggers35).toHaveTextContent("Catalyst");
    expect(triggers35).toHaveTextContent(
      "Southbound Stock Connect inflows accelerate above HK$4B weekly pace.",
    );
    expect(triggers35).not.toHaveTextContent("Invalidation");
    expect(triggers35).not.toHaveTextContent(/none verified/i);
    expect(screen.getByTestId("desk-card-open-35")).toHaveAttribute(
      "href",
      "/signals/35",
    );

    // Card #36: placeholder "None verified [SOURCE: TIKR]." Catalyst skipped, meaningful Invalidation kept
    const triggers36 = screen.getByTestId("desk-card-triggers-36");
    expect(triggers36).not.toHaveTextContent("Catalyst");
    expect(triggers36).not.toHaveTextContent(/none verified/i);
    expect(triggers36).toHaveTextContent("Invalidation");
    expect(triggers36).toHaveTextContent(
      "Forward P/E compresses below 14x if domestic ad demand slows unexpectedly.",
    );
    expect(screen.getByTestId("desk-card-open-36")).toHaveAttribute(
      "href",
      "/signals/36",
    );

    // Card #37: both placeholder lines skipped -> micro-ledger omitted cleanly, Open Full Card link still visible
    expect(
      screen.queryByTestId("desk-card-triggers-37"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("desk-card-open-37")).toHaveAttribute(
      "href",
      "/signals/37",
    );
  });
});

// ── 5. 1-Click Ask Desk Challenge Trigger on Specialist Cards (Cycle 44A) ────

describe("TickerBoard specialist card Ask Desk challenge trigger", () => {
  it("renders desk-card-ask-{id} beside Open Full Card and dispatches marketpulse-open-chat with ticker, cardId, and targeted challenge prompt without leaving /tickers", async () => {
    const api = await import("@/lib/api");

    const cardWithInvalidation: SignalCard = {
      ...NVDA_SUPPLY_CHAIN_CARD,
      id: 201,
      agent_id: 1,
      ticker: "NVDA",
      signal: "BULLISH",
      key_risk:
        "Invalidated on a daily close below **$180.00** if export controls tighten [SOURCE: SEC 10-Q].",
    };

    const cardCatalystFallback: SignalCard = {
      ...NVDA_MOMENTUM_CARD,
      id: 202,
      agent_id: 2,
      ticker: "NVDA",
      signal: "BULLISH",
      key_catalyst:
        "Hyperscaler capex revisions rose 18% YoY alongside booked CoWoS wafers [SOURCE: Reuters].",
      key_risk: "none verified",
    };

    const cardGenericFallback: SignalCard = {
      ...NVDA_VALUE_CARD,
      id: 203,
      agent_id: 3,
      ticker: "NVDA",
      signal: "NEUTRAL",
      key_catalyst: "None verified [SOURCE: TIKR].",
      key_risk: "N/A",
    };

    const cardBearishRisk: SignalCard = {
      ...NVDA_RISK_CARD,
      id: 204,
      agent_id: 4,
      ticker: "NVDA",
      signal: "BEARISH",
      key_risk: "Breakout above $220.00 invalidates near-term caution.",
    };

    const cards = [
      cardWithInvalidation,
      cardCatalystFallback,
      cardGenericFallback,
      cardBearishRisk,
    ];

    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "pm@fund.io",
      username: "PM",
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: null,
      created_at: "2026-05-01T00:00:00Z",
      updated_at: null,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 50,
    });
    vi.mocked(api.fetchSignalCard).mockImplementation(async (id: number) => {
      return cards.find((c) => c.id === id) ?? cardWithInvalidation;
    });
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 8,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchMarkets).mockResolvedValue([]);
    vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [],
    });
    vi.mocked(api.fetchTickerDossier).mockResolvedValue(null);

    const dispatched: Array<OpenEvidenceChatDetail & { prompt?: string }> = [];
    const listener = (event: Event) => {
      dispatched.push(
        (event as CustomEvent<OpenEvidenceChatDetail & { prompt?: string }>)
          .detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      const { TickerBoard } = await import("@/components/TickerBoard");
      renderWithProviders(<TickerBoard initialTicker="NVDA" />);

      const ask201 = await screen.findByTestId("desk-card-ask-201");
      const ask202 = screen.getByTestId("desk-card-ask-202");
      const ask203 = screen.getByTestId("desk-card-ask-203");
      const ask204 = screen.getByTestId("desk-card-ask-204");

      for (const [btn, id] of [
        [ask201, 201],
        [ask202, 202],
        [ask203, 203],
        [ask204, 204],
      ] as const) {
        expect(btn).toHaveAttribute("type", "button");
        expect(btn).toHaveTextContent("Ask Desk");
        const actionsGroup = btn.parentElement as HTMLElement;
        expect(actionsGroup.className).toContain("flex-wrap");
        expect(actionsGroup.className).toContain("min-w-0");
        expect(actionsGroup.className).toContain("max-w-full");
        expect(
          within(actionsGroup).getByTestId(`desk-card-open-${id}`),
        ).toBeInTheDocument();
      }

      fireEvent.click(ask201);
      fireEvent.click(ask202);
      fireEvent.click(ask203);
      fireEvent.click(ask204);

      expect(dispatched).toHaveLength(4);

      // Card #201: cites Supply Chain Analyst, BULLISH, NVDA, and sanitized invalidation
      expect(dispatched[0]).toMatchObject({ ticker: "NVDA", cardId: 201 });
      expect(dispatched[0].prompt).toContain("Supply Chain Analyst");
      expect(dispatched[0].prompt).toContain("BULLISH");
      expect(dispatched[0].prompt).toContain("NVDA");
      expect(dispatched[0].prompt).toContain(
        "Invalidated on a daily close below $180.00 if export controls tighten",
      );
      expect(dispatched[0].prompt).not.toContain("[SOURCE:");
      expect(dispatched[0].prompt).not.toContain("**");

      // Card #202: skips placeholder 'none verified' invalidation and falls back to catalyst
      expect(dispatched[1]).toMatchObject({ ticker: "NVDA", cardId: 202 });
      expect(dispatched[1].prompt).toContain("Momentum Analyst");
      expect(dispatched[1].prompt).toContain("BULLISH");
      expect(dispatched[1].prompt).toContain(
        "Hyperscaler capex revisions rose 18% YoY alongside booked CoWoS wafers",
      );
      expect(dispatched[1].prompt).not.toMatch(/none verified/i);

      // Card #203: both triggers placeholders -> clean generic challenge prompt
      expect(dispatched[2]).toMatchObject({ ticker: "NVDA", cardId: 203 });
      expect(dispatched[2].prompt).toContain("Value Analyst");
      expect(dispatched[2].prompt).toContain("NEUTRAL");
      expect(dispatched[2].prompt).not.toMatch(/none verified|n\/a/i);

      // Card #204: cites Risk Analyst, BEARISH, NVDA, and upside invalidation
      expect(dispatched[3]).toMatchObject({ ticker: "NVDA", cardId: 204 });
      expect(dispatched[3].prompt).toContain("Risk Analyst");
      expect(dispatched[3].prompt).toContain("BEARISH");
      expect(dispatched[3].prompt).toContain(
        "Breakout above $220.00 invalidates near-term caution",
      );

      // Must stay on /tickers without navigating away
      expect(window.location.pathname).toBe("/tickers");
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });
});
