/**
 * Unit tests for Cycle 12A:
 * - Client-side Next.js navigation ?compare=... & ?ticker=... sync in TickerBoard
 *   and TickersPage (simulating ⌘K pair compare while already mounted on /tickers)
 * - Compare / Comparing button aria-pressed state & manual close persistence
 * - DecisionHero Desk Roster & Stance-Drift Quick-Jump Strip:
 *   4 canonical desks (Supply Chain, Momentum, Value, Risk) with live conviction,
 *   ↑ Upgraded / ↓ Downgraded / Steady drift detection across historical cards,
 *   and smooth scroll jump to #specialist-debate-matrix.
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

import { MarketProvider } from "@/lib/market-context";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import type { AgentSummary, SignalCard } from "@/types/api";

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
  triggerBoardRun: vi.fn(),
  triggerSectorSynthesis: vi.fn(),
}));

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain & foundry checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Trend & positioning checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Valuation & margin durability",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Downside catalysts & tail risk",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
];

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1001,
    ticker: "NVDA",
    run_id: "run-1001",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    one_line: "CoWoS wafer capacity checks confirm accelerating Blackwell rack ramps.",
    key_catalyst: "Hyperscaler AI capex revisions lifted Q3 shipment backlog [SOURCE: Reuters].",
    key_risk: "Tighter export controls could cap China datacenter SKU shipments [SOURCE: SEC 10-Q].",
    confidence: 0.9,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    sources: [
      {
        url: "https://reuters.com/nvda-update",
        title: "Reuters NVDA update",
        domain: "reuters.com",
      },
    ],
    numerical_claims: [{ claim: "Data Center revenue +42% YoY", verified: true, source: "10-Q" }],
    sector_context: "AI Semiconductors",
    horizons: {
      short: { stance: "BUY", conviction: 4 },
      medium: { stance: "BUY", conviction: 5 },
      long: { stance: "BUY", conviction: 5 },
    },
    created_at: "2026-06-12T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

const NVDA_LIVE_CARDS: SignalCard[] = [
  makeCard({
    id: 1001,
    ticker: "NVDA",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    confidence: 0.91,
    created_at: "2026-06-12T10:00:00Z",
  }),
  makeCard({
    id: 1002,
    ticker: "NVDA",
    agent_id: 2,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.87,
    created_at: "2026-06-12T10:00:00Z",
  }),
  makeCard({
    id: 1003,
    ticker: "NVDA",
    agent_id: 3,
    signal: "NEUTRAL",
    conviction: 3,
    confidence: 0.82,
    created_at: "2026-06-12T10:00:00Z",
  }),
  makeCard({
    id: 1004,
    ticker: "NVDA",
    agent_id: 4,
    signal: "BEARISH",
    conviction: 4,
    confidence: 0.85,
    created_at: "2026-06-12T10:00:00Z",
  }),
];

const NVDA_WITH_DRIFT_HISTORY: SignalCard[] = [
  ...NVDA_LIVE_CARDS,
  // Prior historical cards for stance-drift comparisons:
  // Supply Chain: NEUTRAL -> BULLISH (Upgraded)
  makeCard({
    id: 901,
    ticker: "NVDA",
    agent_id: 1,
    signal: "NEUTRAL",
    conviction: 3,
    created_at: "2026-06-08T10:00:00Z",
  }),
  // Momentum: BEARISH -> BULLISH (Upgraded)
  makeCard({
    id: 902,
    ticker: "NVDA",
    agent_id: 2,
    signal: "BEARISH",
    conviction: 3,
    created_at: "2026-06-08T10:00:00Z",
  }),
  // Value: NEUTRAL -> NEUTRAL (Steady)
  makeCard({
    id: 903,
    ticker: "NVDA",
    agent_id: 3,
    signal: "NEUTRAL",
    conviction: 3,
    created_at: "2026-06-08T10:00:00Z",
  }),
  // Risk: BULLISH -> BEARISH (Downgraded)
  makeCard({
    id: 904,
    ticker: "NVDA",
    agent_id: 4,
    signal: "BULLISH",
    conviction: 4,
    created_at: "2026-06-08T10:00:00Z",
  }),
];

const TENCENT_CARDS: SignalCard[] = [
  makeCard({
    id: 2001,
    ticker: "0700.HK",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.84,
    one_line: "WeChat Video Accounts and mini-games expand margin mix.",
    key_catalyst: "Ad load monetization climbs across WeChat channels.",
    key_risk: "Domestic gaming policy cadence.",
  }),
  makeCard({
    id: 2002,
    ticker: "0700.HK",
    agent_id: 2,
    signal: "NEUTRAL",
    conviction: 3,
    confidence: 0.78,
  }),
];

const MSFT_CARDS: SignalCard[] = [
  makeCard({
    id: 3001,
    ticker: "MSFT",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.9,
    one_line: "Azure AI workloads drive accelerating enterprise cloud backlog.",
  }),
];

function createProvidersWrapper() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>{children}</OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>
    );
  };
}

async function mockBoardApis(
  signalsByTicker: Record<string, SignalCard[]> = {
    NVDA: NVDA_LIVE_CARDS,
    "0700.HK": TENCENT_CARDS,
    MSFT: MSFT_CARDS,
  },
) {
  const api = await import("@/lib/api");
  vi.mocked(api.fetchMe).mockResolvedValue({
    id: 1,
    email: "researcher@fund.io",
    username: "Researcher",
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
  vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
    const key = (params?.ticker ?? "NVDA").trim().toUpperCase();
    const items = signalsByTicker[key] ?? [];
    return {
      items,
      total: items.length,
      page: 1,
      page_size: params?.page_size ?? 50,
    };
  });
  vi.mocked(api.fetchSignalCard).mockImplementation(async (id: number) => {
    const all = Object.values(signalsByTicker).flat();
    return all.find((c) => c.id === id) ?? NVDA_LIVE_CARDS[0];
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
  return api;
}

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, "", "/tickers?ticker=NVDA");
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// ── 1. Client-Side Nav ?compare=... & ?ticker=... Sync ────────────────────────

describe("TickerBoard client-side navigation compare & ticker sync", () => {
  it("opens Compare Cockpit automatically on client-nav prop update (NVDA -> NVDA vs 0700.HK), toggles aria-pressed, and stays closed after manual Close", async () => {
    const api = await mockBoardApis();
    const { TickerBoard } = await import("@/components/TickerBoard");
    const Wrapper = createProvidersWrapper();

    // 1. Initial mount on /tickers?ticker=NVDA -> Compare closed, aria-pressed="false"
    const { rerender } = render(<TickerBoard initialTicker="NVDA" />, {
      wrapper: Wrapper,
    });

    const initialCompareBtn = await screen.findByRole("button", { name: /^compare$/i });
    expect(initialCompareBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("ticker-compare-panel")).not.toBeInTheDocument();

    // 2. Simulate Next.js client-side <Link> navigation from ⌘K to /tickers?ticker=NVDA&compare=0700.HK
    rerender(<TickerBoard initialTicker="NVDA" initialCompare="0700.HK" />);

    const activeCompareBtn = await screen.findByRole("button", { name: /comparing/i });
    expect(activeCompareBtn).toHaveAttribute("aria-pressed", "true");

    const comparePanel = await screen.findByTestId("ticker-compare-panel");
    expect(comparePanel).toBeInTheDocument();
    expect(within(comparePanel).getByTestId("compare-col-primary")).toHaveTextContent("NVDA");
    expect(within(comparePanel).getByTestId("compare-col-peer")).toHaveTextContent("0700.HK");

    await waitFor(() => {
      expect(api.fetchSignals).toHaveBeenCalledWith({
        ticker: "0700.HK",
        page: 1,
        page_size: 20,
      });
    });

    // 3. Clicking Close × closes Compare mode cleanly without snapping back open
    fireEvent.click(screen.getByRole("button", { name: /close head-to-head compare/i }));
    expect(screen.queryByTestId("ticker-compare-panel")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^compare$/i })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // Re-rendering with unchanged initialCompare="0700.HK" must NOT snap Compare back open
    rerender(<TickerBoard initialTicker="NVDA" initialCompare="0700.HK" />);
    expect(screen.queryByTestId("ticker-compare-panel")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^compare$/i })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // 4. Navigating to a NEW compare peer (?compare=MSFT) opens Compare cleanly with MSFT
    rerender(<TickerBoard initialTicker="NVDA" initialCompare="MSFT" />);
    const reopenedPanel = await screen.findByTestId("ticker-compare-panel");
    expect(screen.getByRole("button", { name: /comparing/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(reopenedPanel).getByTestId("compare-col-peer")).toHaveTextContent("MSFT");
  });

  it("ignores self-compare (?ticker=NVDA&compare=NVDA) and syncs primary ticker when navigating to a new pair", async () => {
    await mockBoardApis();
    const { TickerBoard } = await import("@/components/TickerBoard");
    const Wrapper = createProvidersWrapper();

    const { rerender } = render(<TickerBoard initialTicker="NVDA" />, {
      wrapper: Wrapper,
    });

    expect(await screen.findByRole("button", { name: /^compare$/i })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // Self-compare must not open panel
    rerender(<TickerBoard initialTicker="NVDA" initialCompare="NVDA" />);
    expect(screen.queryByTestId("ticker-compare-panel")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^compare$/i })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // Client nav to a different primary + peer pair updates both primary and peer
    rerender(<TickerBoard initialTicker="0700.HK" initialCompare="NVDA" />);
    const panel = await screen.findByTestId("ticker-compare-panel");
    expect(within(panel).getByTestId("compare-col-primary")).toHaveTextContent("0700.HK");
    expect(within(panel).getByTestId("compare-col-peer")).toHaveTextContent("NVDA");
  });

  it("TickersPage server component forwards both searchParams.ticker and searchParams.compare into TickerBoard", async () => {
    await mockBoardApis();
    const { default: TickersPage } = await import("@/app/tickers/page");
    const Wrapper = createProvidersWrapper();

    const pageElement = await TickersPage({
      searchParams: Promise.resolve({
        ticker: "NVDA",
        compare: ["0700.HK", "MSFT"],
      }),
    });

    render(pageElement, { wrapper: Wrapper });

    const comparePanel = await screen.findByTestId("ticker-compare-panel");
    expect(within(comparePanel).getByTestId("compare-col-primary")).toHaveTextContent("NVDA");
    expect(within(comparePanel).getByTestId("compare-col-peer")).toHaveTextContent("0700.HK");
    expect(screen.getByRole("button", { name: /comparing/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});

// ── 2. Desk Roster & Stance-Drift Quick-Jump Strip ────────────────────────────

describe("DecisionHero Desk Roster & Stance-Drift Quick-Jump Strip", () => {
  it("renders all 4 specialist desks with live conviction, shows Upgraded/Downgraded cues & Steady tooltip, and smoothly scrolls to #specialist-debate-matrix", async () => {
    await mockBoardApis({
      NVDA: NVDA_WITH_DRIFT_HISTORY,
    });

    const { TickerBoard } = await import("@/components/TickerBoard");
    const Wrapper = createProvidersWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const strip = await screen.findByTestId("desk-roster-strip");
    expect(strip).toBeInTheDocument();
    expect(strip).toHaveTextContent("3 stance shifts");

    const buttons = within(strip).getAllByRole("button");
    expect(buttons).toHaveLength(4);

    // Canonical desk order: Supply Chain, Momentum, Value, Risk
    expect(buttons.map((b) => b.getAttribute("data-desk"))).toEqual([
      "Supply Chain",
      "Momentum",
      "Value",
      "Risk",
    ]);

    // Supply Chain: BULLISH 5/5, shifted from earlier NEUTRAL -> ↑ Upgraded
    const supplyPill = buttons[0];
    expect(supplyPill).toHaveAttribute("data-signal", "BULLISH");
    expect(supplyPill).toHaveAttribute("data-drift", "upgraded");
    expect(supplyPill).toHaveTextContent("Supply Chain");
    expect(supplyPill).toHaveTextContent("5/5");
    expect(supplyPill).toHaveTextContent("↑ Upgraded");
    expect(supplyPill.getAttribute("title")).toMatch(/Upgraded \(NEUTRAL → BULLISH\)/);

    // Momentum: BULLISH 4/5, shifted from earlier BEARISH -> ↑ Upgraded
    const momentumPill = buttons[1];
    expect(momentumPill).toHaveAttribute("data-signal", "BULLISH");
    expect(momentumPill).toHaveAttribute("data-drift", "upgraded");
    expect(momentumPill).toHaveTextContent("Momentum");
    expect(momentumPill).toHaveTextContent("4/5");
    expect(momentumPill).toHaveTextContent("↑ Upgraded");
    expect(momentumPill.getAttribute("title")).toMatch(/Upgraded \(BEARISH → BULLISH\)/);

    // Value: NEUTRAL 3/5, unchanged from earlier NEUTRAL -> Steady tooltip (no drift badge)
    const valuePill = buttons[2];
    expect(valuePill).toHaveAttribute("data-signal", "NEUTRAL");
    expect(valuePill).toHaveAttribute("data-drift", "steady");
    expect(valuePill).toHaveTextContent("Value");
    expect(valuePill).toHaveTextContent("3/5");
    expect(valuePill).not.toHaveTextContent(/Upgraded|Downgraded/);
    expect(valuePill.getAttribute("title")).toMatch(/Steady/i);

    // Risk: BEARISH 4/5, shifted from earlier BULLISH -> ↓ Downgraded
    const riskPill = buttons[3];
    expect(riskPill).toHaveAttribute("data-signal", "BEARISH");
    expect(riskPill).toHaveAttribute("data-drift", "downgraded");
    expect(riskPill).toHaveTextContent("Risk");
    expect(riskPill).toHaveTextContent("4/5");
    expect(riskPill).toHaveTextContent("↓ Downgraded");
    expect(riskPill.getAttribute("title")).toMatch(/Downgraded \(BULLISH → BEARISH\)/);

    // Debate matrix container exposes #specialist-debate-matrix and smooth-scrolls on click
    const debateMatrix = document.getElementById("specialist-debate-matrix");
    expect(debateMatrix).not.toBeNull();
    const scrollIntoViewMock = vi.fn();
    Object.defineProperty(debateMatrix!, "scrollIntoView", {
      value: scrollIntoViewMock,
      configurable: true,
    });

    fireEvent.click(supplyPill);
    expect(scrollIntoViewMock).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
    });
  });

  it("hides Desk Roster & Drift Strip when no specialist cards are published yet", async () => {
    await mockBoardApis({ NVDA: [] });

    const { TickerBoard } = await import("@/components/TickerBoard");
    const Wrapper = createProvidersWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    await waitFor(() => {
      expect(
        screen.getByText(/Run the board to create an investor-readable market read/i),
      ).toBeInTheDocument();
    });
    expect(screen.queryByTestId("desk-roster-strip")).not.toBeInTheDocument();
  });
});
