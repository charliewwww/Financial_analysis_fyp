/**
 * Unit tests for Cycle 8A:
 * - TickerComparePanel (side-by-side Primary vs Peer comparison, peer chip & custom input
 *   switching, Swap ⇄ callback, Ask Chat launcher, empty-state CTA, deterministic Relative Edge)
 * - Cross-page chat event bus (openEvidenceChat -> FloatingEvidenceChat open, ticker switch,
 *   cardId focus & stale cardId clearing)
 * - AnalystDebateStrip ("Interrogate in Chat" launcher inside Bull vs Bear Clash header)
 * - TickerBoard Compare pill toggle & ?compare=PEER URL query auto-open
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

import { MarketProvider } from "@/lib/market-context";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  openEvidenceChat,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import type { AgentSummary, SignalCard } from "@/types/api";

let mockedPathname = "/tickers";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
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
  fetchMarketCatalysts: vi.fn(),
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

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Momentum lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Value lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Risk lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
];

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 101,
    ticker: "NVDA",
    run_id: "run-101",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "CoWoS checks confirm hyperscaler accelerator demand.",
    key_catalyst: "Blackwell rack shipments accelerating into Q3 [SOURCE: Reuters].",
    key_risk: "Export control tightening on flagship data-center GPUs [SOURCE: SEC 10-Q].",
    confidence: 0.88,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    sources: [
      {
        url: "https://reuters.com/nvda",
        title: "Reuters NVDA update",
        domain: "reuters.com",
      },
    ],
    numerical_claims: [{ claim: "Revenue +42%", verified: true, source: "10-Q" }],
    sector_context: null,
    horizons: {
      short: { stance: "BUY", conviction: 4 },
      medium: { stance: "BUY", conviction: 5 },
      long: { stance: "BUY", conviction: 5 },
    },
    created_at: "2026-06-10T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

const NVDA_CARDS: SignalCard[] = [
  makeCard({
    id: 101,
    ticker: "NVDA",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    confidence: 0.9,
  }),
  makeCard({
    id: 102,
    ticker: "NVDA",
    agent_id: 2,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.86,
  }),
  makeCard({
    id: 103,
    ticker: "NVDA",
    agent_id: 3,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.84,
  }),
  makeCard({
    id: 104,
    ticker: "NVDA",
    agent_id: 4,
    signal: "BEARISH",
    conviction: 4,
    confidence: 0.84,
  }),
];

const TENCENT_CARDS: SignalCard[] = [
  makeCard({
    id: 201,
    ticker: "0700.HK",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.78,
    key_catalyst: "WeChat mini-games and video ad monetization accelerating.",
    key_risk: "Domestic gaming regulatory review cadence.",
    horizons: {
      short: { stance: "HOLD", conviction: 3 },
      medium: { stance: "BUY", conviction: 4 },
      long: { stance: "BUY", conviction: 4 },
    },
  }),
  makeCard({
    id: 202,
    ticker: "0700.HK",
    agent_id: 2,
    signal: "NEUTRAL",
    conviction: 3,
    confidence: 0.74,
  }),
  makeCard({
    id: 203,
    ticker: "0700.HK",
    agent_id: 3,
    signal: "NEUTRAL",
    conviction: 2,
    confidence: 0.7,
  }),
  makeCard({
    id: 204,
    ticker: "0700.HK",
    agent_id: 4,
    signal: "BEARISH",
    conviction: 3,
    confidence: 0.74,
  }),
];

const MSFT_CARDS: SignalCard[] = [
  makeCard({
    id: 301,
    ticker: "MSFT",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.92,
    key_catalyst: "Azure AI workloads lifting cloud gross margin guidance.",
    key_risk: "Enterprise seat expansion slowing under IT budget scrutiny.",
  }),
  makeCard({
    id: 302,
    ticker: "MSFT",
    agent_id: 2,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.9,
  }),
];

beforeEach(async () => {
  window.localStorage.clear();
  window.history.replaceState({}, "", "/tickers");
  mockedPathname = "/tickers";
  const { clearCompareCatalystCache } = await import(
    "@/components/TickerComparePanel"
  );
  clearCompareCatalystCache();
});

afterEach(async () => {
  cleanup();
  vi.clearAllMocks();
  const { clearCompareCatalystCache } = await import(
    "@/components/TickerComparePanel"
  );
  clearCompareCatalystCache();
});

// ── 1. TickerComparePanel ─────────────────────────────────────────────────────

describe("TickerComparePanel", () => {
  it("renders NVDA vs 0700.HK side-by-side, updates on peer chip pick, swaps primary, and dispatches openEvidenceChat", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
      if (params?.ticker === "0700.HK") {
        return { items: TENCENT_CARDS, total: TENCENT_CARDS.length, page: 1, page_size: 20 };
      }
      if (params?.ticker === "MSFT") {
        return { items: MSFT_CARDS, total: MSFT_CARDS.length, page: 1, page_size: 20 };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });

    const onSwapPrimary = vi.fn();
    const onClose = vi.fn();
    const dispatched: OpenEvidenceChatDetail[] = [];
    const listener = (event: Event) => {
      dispatched.push((event as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      const { TickerComparePanel } = await import("@/components/TickerComparePanel");
      renderWithProviders(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={onSwapPrimary}
          onClose={onClose}
        />,
      );

      // Verify fetchSignals called for 0700.HK
      await waitFor(() => {
        expect(api.fetchSignals).toHaveBeenCalledWith({
          ticker: "0700.HK",
          page: 1,
          page_size: 20,
        });
      });

      const primaryCol = screen.getByTestId("compare-col-primary");
      const peerCol = screen.getByTestId("compare-col-peer");

      // Primary column: NVDA / NVIDIA / metrics / 4 desks / horizons / stripped catalyst & risk
      expect(within(primaryCol).getByText("NVDA")).toBeInTheDocument();
      expect(within(primaryCol).getByText("NVIDIA")).toBeInTheDocument();
      expect(within(primaryCol).getByText("Primary")).toBeInTheDocument();
      expect(within(primaryCol).getByText("4.3/5")).toBeInTheDocument();
      expect(within(primaryCol).getByText("86%")).toBeInTheDocument();
      const primaryAlignment = within(primaryCol).getByRole("list", {
        name: /NVDA specialist alignment/i,
      });
      expect(within(primaryAlignment).getByText("Supply Chain")).toBeInTheDocument();
      expect(within(primaryAlignment).getByText("Momentum")).toBeInTheDocument();
      expect(within(primaryAlignment).getByText("Value")).toBeInTheDocument();
      expect(within(primaryAlignment).getByText("Risk")).toBeInTheDocument();
      expect(primaryAlignment.querySelector('[data-desk="Supply Chain"]')).toHaveAttribute(
        "data-signal",
        "BULLISH",
      );
      expect(primaryAlignment.querySelector('[data-desk="Risk"]')).toHaveAttribute(
        "data-signal",
        "BEARISH",
      );
      expect(
        within(primaryCol).getByText("Blackwell rack shipments accelerating into Q3."),
      ).toBeInTheDocument();
      expect(
        within(primaryCol).getByText(
          "Export control tightening on flagship data-center GPUs.",
        ),
      ).toBeInTheDocument();
      expect(within(primaryCol).getByText("S")).toBeInTheDocument();
      expect(within(primaryCol).getByText("M")).toBeInTheDocument();
      expect(within(primaryCol).getByText("L")).toBeInTheDocument();

      // Peer column: 0700.HK / Tencent 騰訊 / metrics / Open full desk link
      expect(await within(peerCol).findByText("Tencent 騰訊")).toBeInTheDocument();
      expect(within(peerCol).getByText("0700.HK")).toBeInTheDocument();
      expect(within(peerCol).getByText("Peer")).toBeInTheDocument();
      expect(within(peerCol).getByText("3.0/5")).toBeInTheDocument();
      expect(within(peerCol).getByText("74%")).toBeInTheDocument();
      expect(
        within(peerCol).getByRole("link", { name: /open full desk/i }),
      ).toHaveAttribute("href", "/tickers?ticker=0700.HK");

      // Deterministic Relative Edge strip reflects NVDA leading 0700.HK on all 3 metrics
      const edgeStrip = screen.getByTestId("compare-relative-edge");
      expect(edgeStrip).toHaveTextContent(/NVDA leads/i);
      expect(edgeStrip).toHaveTextContent(/3 vs 1 desks/i);
      expect(edgeStrip).toHaveTextContent(/4\.3\/5 vs 3\.0\/5/i);
      expect(edgeStrip).toHaveTextContent(/86% vs 74%/i);

      // Fire Ask Chat from both columns
      fireEvent.click(screen.getByRole("button", { name: /ask chat about NVDA/i }));
      fireEvent.click(screen.getByRole("button", { name: /ask chat about 0700\.HK/i }));
      expect(dispatched).toEqual([{ ticker: "NVDA" }, { ticker: "0700.HK" }]);

      // Swap primary calls onSwapPrimary with active peer 0700.HK
      fireEvent.click(screen.getByRole("button", { name: /swap/i }));
      expect(onSwapPrimary).toHaveBeenCalledWith("0700.HK");

      // Switch peer chip to MSFT
      fireEvent.click(screen.getByRole("button", { name: "MSFT" }));
      await waitFor(() => {
        expect(api.fetchSignals).toHaveBeenCalledWith({
          ticker: "MSFT",
          page: 1,
          page_size: 20,
        });
      });
      expect(await within(peerCol).findByText("Microsoft")).toBeInTheDocument();
      expect(within(peerCol).getByText("91%")).toBeInTheDocument();
      expect(
        screen.getByTestId("compare-relative-edge"),
      ).toHaveTextContent(/Split edge/i);

      // Close button triggers onClose
      fireEvent.click(screen.getByRole("button", { name: /close head-to-head compare/i }));
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("supports custom peer ticker entry and renders empty-state Run board CTA when peer has no runs", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 20,
    });

    const { TickerComparePanel } = await import("@/components/TickerComparePanel");
    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        agents={CORE_AGENTS}
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const customInput = screen.getByLabelText(/custom peer ticker/i);
    fireEvent.change(customInput, { target: { value: "tsla" } });
    fireEvent.submit(customInput.closest("form")!);

    await waitFor(() => {
      expect(api.fetchSignals).toHaveBeenCalledWith({
        ticker: "TSLA",
        page: 1,
        page_size: 20,
      });
    });

    const runCta = await screen.findByRole("link", { name: /run board on TSLA/i });
    expect(runCta).toHaveAttribute("href", "/tickers?ticker=TSLA");
  });
});

// ── 2. Cross-Page Evidence Chat Event Bus ─────────────────────────────────────

describe("openEvidenceChat + FloatingEvidenceChat", () => {
  it("opens FloatingEvidenceChat and switches it to the dispatched ticker", async () => {
    const api = await import("@/lib/api");
    const hkCard = makeCard({
      id: 205,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(hkCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [hkCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    const { FloatingEvidenceChat } = await import("@/components/FloatingEvidenceChat");
    renderWithProviders(<FloatingEvidenceChat />);

    // Starts closed
    expect(
      screen.queryByRole("dialog", { name: /marketpulse evidence chat/i }),
    ).not.toBeInTheDocument();

    // Dispatch cross-page open event with unnormalized whitespace & lowercase
    act(() => {
      openEvidenceChat({ ticker: "  0700.hk " });
    });

    expect(
      await screen.findByRole("dialog", { name: /marketpulse evidence chat/i }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("0700.HK");
    });
    expect(await screen.findByText("Latest 0700.HK card")).toBeInTheDocument();
    expect(screen.getByLabelText("Chat ticker")).toHaveValue("0700.HK");
  });

  it("focuses a specific cardId when dispatched and clears stale override when cardId is omitted", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(NVDA_CARDS[0]);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: NVDA_CARDS,
      total: NVDA_CARDS.length,
      page: 1,
      page_size: 12,
    });

    const { FloatingEvidenceChat } = await import("@/components/FloatingEvidenceChat");
    renderWithProviders(<FloatingEvidenceChat />);

    // Open directly on Risk card (#104)
    act(() => {
      openEvidenceChat({ ticker: "NVDA", cardId: 104 });
    });

    expect(
      await screen.findByText("Risk · NVDA · BEARISH 4/5"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open memo/i })).toHaveAttribute(
      "href",
      "/signals/104",
    );

    // Re-dispatch without cardId -> clears stale override and falls back to lead/latest (#101)
    act(() => {
      openEvidenceChat({ ticker: "NVDA" });
    });

    expect(
      await screen.findByText("Supply Chain · NVDA · BULLISH 5/5"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open memo/i })).toHaveAttribute(
      "href",
      "/signals/101",
    );
  });
});

// ── 3. AnalystDebateStrip "Interrogate in Chat" Launcher ──────────────────────

describe("AnalystDebateStrip Interrogate in Chat launcher", () => {
  it("dispatches openEvidenceChat with the strip ticker from the Bull vs Bear Clash header", async () => {
    const dispatched: OpenEvidenceChatDetail[] = [];
    const listener = (event: Event) => {
      dispatched.push((event as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      const { AnalystDebateStrip } = await import("@/components/AnalystDebateStrip");
      render(
        <AnalystDebateStrip
          ticker="NVDA"
          agreement="mixed"
          analysts={[
            {
              agent_id: 1,
              agent_name: "Supply Chain Analyst",
              signal: "BULLISH",
              conviction: 4,
              one_line: "CoWoS demand outpaces supply.",
              card_id: 101,
            },
            {
              agent_id: 4,
              agent_name: "Risk Analyst",
              signal: "BEARISH",
              conviction: 3,
              one_line: "Export controls create revenue tail risk.",
              card_id: 104,
            },
          ]}
        />,
      );

      const clash = screen.getByTestId("bull-bear-clash");
      const btn = within(clash).getByRole("button", {
        name: /interrogate in chat/i,
      });
      fireEvent.click(btn);

      expect(dispatched).toEqual([{ ticker: "NVDA" }]);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });
});

// ── 4. TickerBoard Compare Toggle & ?compare= URL Param ───────────────────────

describe("TickerBoard Compare mode integration", () => {
  it("toggles TickerComparePanel via the Compare button and auto-opens from ?compare=MSFT", async () => {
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
      if (params?.ticker === "NVDA") {
        return { items: NVDA_CARDS, total: NVDA_CARDS.length, page: 1, page_size: 50 };
      }
      if (params?.ticker === "MSFT") {
        return { items: MSFT_CARDS, total: MSFT_CARDS.length, page: 1, page_size: 20 };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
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

    // Mount with ?compare=MSFT in URL -> auto-opens compare panel with MSFT
    window.history.replaceState({}, "", "/tickers?ticker=NVDA&compare=MSFT");

    const { TickerBoard } = await import("@/components/TickerBoard");
    renderWithProviders(<TickerBoard initialTicker="NVDA" />);

    expect(await screen.findByTestId("ticker-compare-panel")).toBeInTheDocument();
    const compareBtn = screen.getByRole("button", { name: /comparing/i });
    expect(compareBtn).toHaveAttribute("aria-pressed", "true");

    // Closing via the panel hides TickerComparePanel and resets button to "Compare"
    fireEvent.click(screen.getByRole("button", { name: /close head-to-head compare/i }));
    expect(screen.queryByTestId("ticker-compare-panel")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^compare$/i })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // Clicking Compare re-opens it
    fireEvent.click(screen.getByRole("button", { name: /^compare$/i }));
    expect(await screen.findByTestId("ticker-compare-panel")).toBeInTheDocument();
  });
});

// ── 5. Head-to-Head Edge Summary Banner & Copy Compare Brief (Cycle 31A) ──────

describe("TickerComparePanel Head-to-Head Edge Summary & Copy Compare Brief", () => {
  it("renders compare-edge-summary above the grid for clear US/HKEX edge winners and split decisions", async () => {
    const api = await import("@/lib/api");

    const STRONG_TENCENT_CARDS: SignalCard[] = [
      makeCard({
        id: 2101,
        ticker: "0700.HK",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.9,
        key_catalyst: "WeChat Video Accounts monetization scaling faster than expected [SOURCE: HKEX 2026].",
        key_risk: "Macro ad spend softness across mainland e-commerce [SOURCE: Filing].",
      }),
      makeCard({
        id: 2102,
        ticker: "0700.HK",
        agent_id: 2,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.88,
      }),
      makeCard({
        id: 2103,
        ticker: "0700.HK",
        agent_id: 3,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.86,
      }),
      makeCard({
        id: 2104,
        ticker: "0700.HK",
        agent_id: 4,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.88,
      }),
    ];

    const MODERATE_NVDA_CARDS: SignalCard[] = [
      makeCard({
        id: 1101,
        ticker: "NVDA",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.8,
      }),
      makeCard({
        id: 1102,
        ticker: "NVDA",
        agent_id: 2,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.78,
      }),
      makeCard({
        id: 1103,
        ticker: "NVDA",
        agent_id: 3,
        signal: "NEUTRAL",
        conviction: 4,
        confidence: 0.76,
      }),
      makeCard({
        id: 1104,
        ticker: "NVDA",
        agent_id: 4,
        signal: "BEARISH",
        conviction: 4,
        confidence: 0.78,
      }),
    ];

    vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
      if (params?.ticker === "0700.HK") {
        return {
          items: STRONG_TENCENT_CARDS,
          total: STRONG_TENCENT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      if (params?.ticker === "MSFT") {
        return {
          items: MSFT_CARDS,
          total: MSFT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });

    const { TickerComparePanel, summarizeHeadToHeadEdge } = await import(
      "@/components/TickerComparePanel"
    );

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const Wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>{children}</OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>
    );

    const { rerender } = render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={MODERATE_NVDA_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    // Clear HKEX edge winner: 0700.HK (Tencent 騰訊) leads alignment & 88% evidence (conviction tied at 4.0/5)
    const summaryBanner = await screen.findByTestId("compare-edge-summary");
    const primaryCol = screen.getByTestId("compare-col-primary");
    expect(
      summaryBanner.compareDocumentPosition(primaryCol) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    await waitFor(() => {
      expect(summaryBanner).toHaveAttribute("data-winner", "0700.HK");
    });
    expect(summaryBanner).toHaveTextContent("Edge · 0700.HK");
    expect(summaryBanner).toHaveTextContent(
      "Stronger setup: 0700.HK (Tencent 騰訊) — higher desk alignment & 88% evidence backing",
    );

    // Split decision on US vs HKEX pair: NVDA leads conviction (4.3/5), 0700.HK leads desk alignment & evidence (88%)
    rerender(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => {
      const splitHkBanner = screen.getByTestId("compare-edge-summary");
      expect(splitHkBanner).toHaveAttribute("data-winner", "NONE");
      expect(splitHkBanner).toHaveTextContent("Split Decision");
      expect(splitHkBanner).toHaveTextContent(
        /NVDA leads on conviction \(4\.3\/5\), 0700\.HK leads on desk alignment & evidence backing \(88%\)/i,
      );
    });

    // Switch peer to MSFT while NVDA has stronger NVDA_CARDS (4.3/5 conv, 86% ev) vs MSFT (4.0/5 conv, 91% ev) -> Split Decision
    rerender(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="MSFT"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => {
      const updatedBanner = screen.getByTestId("compare-edge-summary");
      expect(updatedBanner).toHaveAttribute("data-winner", "NONE");
      expect(updatedBanner).toHaveTextContent("Split Decision");
      expect(updatedBanner).toHaveTextContent(/NVDA leads on/i);
      expect(updatedBanner).toHaveTextContent(/MSFT leads on evidence backing \(91%\)/i);
    });

    // Pure helper edge cases: neither leg has cards -> null; identical metrics -> Evenly Matched
    const emptyLeg = {
      ticker: "NVDA",
      subtitle: "NVIDIA",
      cards: [],
      leadCard: null,
      posture: "NONE" as const,
      avgConviction: null,
      avgEvidenceScore: null,
      bullishCount: 0,
      bearishCount: 0,
      neutralCount: 0,
      specialistVotes: [],
      leadHorizons: null,
      topCatalyst: null,
      invalidationRisk: null,
    };
    expect(
      summarizeHeadToHeadEdge(emptyLeg, {
        ...emptyLeg,
        ticker: "0700.HK",
        subtitle: "Tencent 騰訊",
      }),
    ).toBeNull();

    const tiedPrimary = {
      ...emptyLeg,
      cards: [NVDA_CARDS[0]],
      leadCard: NVDA_CARDS[0],
      posture: "BULLISH" as const,
      avgConviction: 4.0,
      avgEvidenceScore: 85,
      bullishCount: 3,
      bearishCount: 1,
      neutralCount: 0,
    };
    const tiedPeer = {
      ...tiedPrimary,
      ticker: "0700.HK",
      subtitle: "Tencent 騰訊",
    };
    expect(summarizeHeadToHeadEdge(tiedPrimary, tiedPeer)).toEqual({
      winnerTicker: null,
      edgeTag: "Evenly Matched",
      headline:
        "Evenly matched — compare invalidation stops and position sizing on each Decision Desk",
    });
  });

  it("copies a structured side-by-side Markdown comparison brief on click and flips to Brief copied", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: TENCENT_CARDS,
      total: TENCENT_CARDS.length,
      page: 1,
      page_size: 20,
    });

    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    try {
      const { TickerComparePanel, buildCompareBriefMarkdown } = await import(
        "@/components/TickerComparePanel"
      );

      renderWithProviders(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      // Wait for peer coverage and executive edge summary to settle
      const edgeBanner = await screen.findByTestId("compare-edge-summary");
      await waitFor(() => {
        expect(edgeBanner).toHaveAttribute("data-winner", "NVDA");
      });

      const copyBtn = screen.getByTestId("compare-copy-brief-btn");
      expect(copyBtn).toHaveClass("al-chip-btn");
      expect(copyBtn).toHaveTextContent("Copy Compare Brief");

      fireEvent.click(copyBtn);

      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
      });

      const copiedMarkdown = writeText.mock.calls[0][0] as string;
      expect(copiedMarkdown).toContain("# MarketPulse Head-to-Head: NVDA vs 0700.HK");
      expect(copiedMarkdown).toContain("**Edge · NVDA:**");
      expect(copiedMarkdown).toContain("| Metric | NVDA | 0700.HK |");
      expect(copiedMarkdown).toContain("| Posture | BULLISH | Mixed |");
      expect(copiedMarkdown).toContain("| Mean Conviction | 4.3/5 | 3.0/5 |");
      expect(copiedMarkdown).toContain("| Evidence Backing | 86% | 74% |");
      expect(copiedMarkdown).toContain("| Desk Split | 3B · 0N · 1S | 1B · 2N · 1S |");
      expect(copiedMarkdown).toContain(
        "| Key Catalyst | Blackwell rack shipments accelerating into Q3. | WeChat mini-games and video ad monetization accelerating. |",
      );
      expect(copiedMarkdown).toContain(
        "| Primary Risk | Export control tightening on flagship data-center GPUs. | Domestic gaming regulatory review cadence. |",
      );
      expect(copiedMarkdown).not.toContain("[SOURCE:");

      // Button flips calmly to "Brief copied"
      expect(await screen.findByTestId("compare-copy-brief-btn")).toHaveTextContent(
        "Brief copied",
      );

      // Direct helper check: strips [SOURCE: ...], escapes pipes, and omits takeaway when edgeSummary is null
      const sanitizedBrief = buildCompareBriefMarkdown(
        {
          ticker: "NVDA",
          subtitle: "NVIDIA",
          cards: [NVDA_CARDS[0]],
          leadCard: NVDA_CARDS[0],
          posture: "BULLISH",
          avgConviction: 4.5,
          avgEvidenceScore: 90,
          bullishCount: 3,
          bearishCount: 1,
          neutralCount: 0,
          specialistVotes: [],
          leadHorizons: null,
          topCatalyst: "CoWoS | Blackwell ramp [SOURCE: Reuters].",
          invalidationRisk: "Export curbs [SOURCE: SEC 10-Q].",
        },
        {
          ticker: "0700.HK",
          subtitle: "Tencent 騰訊",
          cards: [TENCENT_CARDS[0]],
          leadCard: TENCENT_CARDS[0],
          posture: "MIXED",
          avgConviction: 3.0,
          avgEvidenceScore: 74,
          bullishCount: 1,
          bearishCount: 1,
          neutralCount: 2,
          specialistVotes: [],
          leadHorizons: null,
          topCatalyst: "Video Accounts monetization [SOURCE: HKEX].",
          invalidationRisk: "Regulatory review cadence [SOURCE: Bloomberg].",
        },
        null,
      );
      expect(sanitizedBrief).not.toContain("[SOURCE:");
      expect(sanitizedBrief).toContain("CoWoS \\| Blackwell ramp.");
      expect(sanitizedBrief).not.toContain("**Edge");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        value: originalClipboard,
        configurable: true,
      });
    }
  });
});

// ── 6. Live Price/R:R Strip & Trade Plan Execution Bridges (Cycle 32A) ───────

describe("TickerComparePanel Live Price Levels & Trade Plan Bridges", () => {
  it("renders compare-levels-NVDA ($) and compare-levels-0700.HK (HK$), omits when unavailable, and includes Price & Spot R:R in buildCompareBriefMarkdown", async () => {
    const api = await import("@/lib/api");

    // Lead card (#4101) has no snapshot; sibling card (#4102) carries rich price + technical snapshots.
    const NVDA_LEVEL_CARDS: SignalCard[] = [
      makeCard({
        id: 4101,
        ticker: "NVDA",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 5,
        confidence: 0.9,
      }),
      makeCard({
        id: 4102,
        ticker: "NVDA",
        agent_id: 2,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.86,
        price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "NVDA",
            support_level: 190.0,
            resistance_level: 212.4,
          },
        ],
      }),
    ];

    const TENCENT_LEVEL_CARDS: SignalCard[] = [
      makeCard({
        id: 4201,
        ticker: "0700.HK",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.8,
        key_catalyst: "WeChat Video Accounts monetization scaling.",
        key_risk: "Macro ad spend softness.",
        price_snapshot: [{ ticker: "0700.HK", price: 485.6, currency: "HKD" }],
        technical_snapshot: [
          {
            ticker: "0700.HK",
            support_level: 465.0,
            resistance_level: 515.0,
          },
        ],
      }),
      makeCard({
        id: 4202,
        ticker: "0700.HK",
        agent_id: 2,
        signal: "NEUTRAL",
        conviction: 3,
        confidence: 0.74,
      }),
    ];

    vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
      if (params?.ticker === "0700.HK") {
        return {
          items: TENCENT_LEVEL_CARDS,
          total: TENCENT_LEVEL_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      if (params?.ticker === "MSFT") {
        return {
          items: MSFT_CARDS,
          total: MSFT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });

    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    try {
      const { TickerComparePanel, buildCompareBriefMarkdown } = await import(
        "@/components/TickerComparePanel"
      );

      renderWithProviders(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_LEVEL_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      // NVDA ($): Spot $196.40, Stop/Support $190.00, Resistance $212.40, R:R (16.0 / 6.4) = 2.50:1 (emerald >= 2.0)
      const nvdaLevels = await screen.findByTestId("compare-levels-NVDA");
      expect(nvdaLevels).toHaveTextContent("Spot");
      expect(nvdaLevels).toHaveTextContent("$196.40");
      expect(nvdaLevels).toHaveTextContent("Stop / Support");
      expect(nvdaLevels).toHaveTextContent("$190.00");
      expect(nvdaLevels).toHaveTextContent("Resistance");
      expect(nvdaLevels).toHaveTextContent("$212.40");
      expect(nvdaLevels).toHaveTextContent("Spot R:R");
      const nvdaRrValue = within(nvdaLevels).getByText("2.50:1");
      expect(nvdaRrValue).toHaveAttribute("data-rr-tier", "favorable");
      expect(nvdaRrValue.style.color).toBe("var(--al-green-fg)");

      // 0700.HK (HK$): Spot HK$485.60, Stop/Support HK$465.00, Resistance HK$515.00, R:R (29.4 / 20.6) = 1.43:1 (calm neutral < 2.0)
      const hkLevels = await screen.findByTestId("compare-levels-0700.HK");
      expect(hkLevels).toHaveTextContent("HK$485.60");
      expect(hkLevels).toHaveTextContent("HK$465.00");
      expect(hkLevels).toHaveTextContent("HK$515.00");
      const hkRrValue = within(hkLevels).getByText("1.43:1");
      expect(hkRrValue).toHaveAttribute("data-rr-tier", "neutral");
      expect(hkRrValue.style.color).toBe("");

      // Copy Compare Brief includes the Price & Spot R:R row with both currencies
      fireEvent.click(screen.getByTestId("compare-copy-brief-btn"));
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
      });
      const copiedMarkdown = writeText.mock.calls[0][0] as string;
      expect(copiedMarkdown).toContain(
        "| Price & Spot R:R | Spot $196.40 · Support $190.00 · Resistance $212.40 · R:R 2.50:1 | Spot HK$485.60 · Support HK$465.00 · Resistance HK$515.00 · R:R 1.43:1 |",
      );

      // Switching peer to MSFT (no price snapshots) cleanly omits compare-levels-MSFT (zero fake numbers)
      fireEvent.click(screen.getByRole("button", { name: "MSFT" }));
      await waitFor(() => {
        expect(within(screen.getByTestId("compare-col-peer")).getByText("Microsoft")).toBeInTheDocument();
      });
      expect(screen.queryByTestId("compare-levels-MSFT")).not.toBeInTheDocument();
      expect(screen.getByTestId("compare-levels-NVDA")).toBeInTheDocument();

      // Direct buildCompareBriefMarkdown check when only one leg carries price levels
      const partialBrief = buildCompareBriefMarkdown(
        {
          ticker: "NVDA",
          subtitle: "NVIDIA",
          cards: [NVDA_LEVEL_CARDS[1]],
          leadCard: NVDA_LEVEL_CARDS[1],
          posture: "BULLISH",
          avgConviction: 4.5,
          avgEvidenceScore: 88,
          bullishCount: 2,
          bearishCount: 0,
          neutralCount: 0,
          specialistVotes: [],
          leadHorizons: null,
          topCatalyst: "Blackwell rack ramp.",
          invalidationRisk: "Export controls.",
          spot: 196.4,
          support: 190.0,
          resistance: 212.4,
          spotRr: 2.5,
          currencyPrefix: "$",
        },
        {
          ticker: "0700.HK",
          subtitle: "Tencent 騰訊",
          cards: [TENCENT_CARDS[0]],
          leadCard: TENCENT_CARDS[0],
          posture: "BULLISH",
          avgConviction: 4.0,
          avgEvidenceScore: 78,
          bullishCount: 1,
          bearishCount: 0,
          neutralCount: 0,
          specialistVotes: [],
          leadHorizons: null,
          topCatalyst: "WeChat ad load.",
          invalidationRisk: "Macro softness.",
          spot: null,
          support: null,
          resistance: null,
          spotRr: null,
          currencyPrefix: "HK$",
        },
        null,
      );
      expect(partialBrief).toContain(
        "| Price & Spot R:R | Spot $196.40 · Support $190.00 · Resistance $212.40 · R:R 2.50:1 | — |",
      );
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        value: originalClipboard,
        configurable: true,
      });
    }
  });

  it("renders 1-click Trade Plan bridges on both columns and compare-size-winner-link with exact #trade-discipline-planner links", async () => {
    const api = await import("@/lib/api");

    const STRONG_HK_CARDS: SignalCard[] = [
      makeCard({
        id: 5201,
        ticker: "0700.HK",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 5,
        confidence: 0.92,
      }),
      makeCard({
        id: 5202,
        ticker: "0700.HK",
        agent_id: 2,
        signal: "BULLISH",
        conviction: 5,
        confidence: 0.9,
      }),
      makeCard({
        id: 5203,
        ticker: "0700.HK",
        agent_id: 3,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.88,
      }),
      makeCard({
        id: 5204,
        ticker: "0700.HK",
        agent_id: 4,
        signal: "BULLISH",
        conviction: 5,
        confidence: 0.9,
      }),
    ];

    vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
      if (params?.ticker === "0700.HK") {
        return {
          items: TENCENT_CARDS,
          total: TENCENT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      if (params?.ticker === "MSFT") {
        return {
          items: MSFT_CARDS,
          total: MSFT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });

    const onSelectPrimary = vi.fn();
    const onClose = vi.fn();
    const { TickerComparePanel } = await import("@/components/TickerComparePanel");

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const Wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>{children}</OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>
    );

    // Mount an in-page Trade Discipline Planner anchor to test same-ticker smooth scroll
    const plannerEl = document.createElement("div");
    plannerEl.id = "trade-discipline-planner";
    const scrollIntoViewMock = vi.fn();
    Object.defineProperty(plannerEl, "scrollIntoView", {
      value: scrollIntoViewMock,
      configurable: true,
    });
    document.body.appendChild(plannerEl);

    try {
      const { rerender } = render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onSelectPrimary={onSelectPrimary}
          onClose={onClose}
        />,
        { wrapper: Wrapper },
      );

      // Wait for peer cards and NVDA clear edge winner
      const edgeBanner = await screen.findByTestId("compare-edge-summary");
      await waitFor(() => {
        expect(edgeBanner).toHaveAttribute("data-winner", "NVDA");
      });

      // Primary column Trade Plan link
      const nvdaTradePlanLink = screen.getByTestId("compare-trade-plan-NVDA");
      expect(nvdaTradePlanLink).toHaveTextContent("Trade Plan →");
      expect(nvdaTradePlanLink).toHaveAttribute(
        "href",
        "/tickers?ticker=NVDA#trade-discipline-planner",
      );

      // Peer column Trade Plan link
      const hkTradePlanLink = screen.getByTestId("compare-trade-plan-0700.HK");
      expect(hkTradePlanLink).toHaveTextContent("Trade Plan →");
      expect(hkTradePlanLink).toHaveAttribute(
        "href",
        "/tickers?ticker=0700.HK#trade-discipline-planner",
      );

      // Winner execution bridge inside compare-edge-summary
      const sizeWinnerLink = within(edgeBanner).getByTestId("compare-size-winner-link");
      expect(sizeWinnerLink).toHaveTextContent("Size NVDA in Trade Plan →");
      expect(sizeWinnerLink).toHaveAttribute(
        "href",
        "/tickers?ticker=NVDA#trade-discipline-planner",
      );

      // Clicking Primary Trade Plan link closes compare and smoothly scrolls to #trade-discipline-planner
      fireEvent.click(nvdaTradePlanLink);
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(scrollIntoViewMock).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "start",
      });

      // Clicking Peer Trade Plan link delegates primary switch to 0700.HK
      fireEvent.click(hkTradePlanLink);
      expect(onSelectPrimary).toHaveBeenCalledWith("0700.HK");

      // Split decision (NVDA vs MSFT) omits compare-size-winner-link
      rerender(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="MSFT"
          onSwapPrimary={vi.fn()}
          onSelectPrimary={onSelectPrimary}
          onClose={onClose}
        />,
      );
      await waitFor(() => {
        expect(screen.getByTestId("compare-edge-summary")).toHaveAttribute(
          "data-winner",
          "NONE",
        );
      });
      expect(
        screen.queryByTestId("compare-size-winner-link"),
      ).not.toBeInTheDocument();

      // Clear HKEX peer winner renders Size 0700.HK in Trade Plan → with exact HKEX #trade-discipline-planner href
      vi.mocked(api.fetchSignals).mockResolvedValueOnce({
        items: STRONG_HK_CARDS,
        total: STRONG_HK_CARDS.length,
        page: 1,
        page_size: 20,
      });
      qc.removeQueries({ queryKey: ["signals", "compare", "0700.HK"] });
      rerender(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onSelectPrimary={onSelectPrimary}
          onClose={onClose}
        />,
      );

      await waitFor(() => {
        expect(screen.getByTestId("compare-edge-summary")).toHaveAttribute(
          "data-winner",
          "0700.HK",
        );
      });
      const hkWinnerLink = screen.getByTestId("compare-size-winner-link");
      expect(hkWinnerLink).toHaveTextContent("Size 0700.HK in Trade Plan →");
      expect(hkWinnerLink).toHaveAttribute(
        "href",
        "/tickers?ticker=0700.HK#trade-discipline-planner",
      );
      fireEvent.click(hkWinnerLink);
      expect(onSelectPrimary).toHaveBeenCalledWith("0700.HK");
    } finally {
      plannerEl.remove();
    }
  });

  it("still calls fetchSignalCard when regex-parsed spot & sma50 exist without resistance, hydrating coherent HK$ Support, Resistance, and Spot R:R", async () => {
    const api = await import("@/lib/api");

    // 0700.HK list cards have spot & sma50 parsed from numerical_claims (NO price_snapshot/technical_snapshot),
    // leaving resistance missing. Newer card (#730) hydrates a coherent HK$341 / HK$334.40 / HK$359.20 snapshot
    // without mixing stale HK$388.40 / HK$374.20 from older card (#713).
    const HK_REGEX_ONLY_PRIMARY: SignalCard[] = [
      makeCard({
        id: 713,
        ticker: "0700.HK",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 5,
        confidence: 0.9,
        created_at: "2026-06-10T10:00:00Z",
        numerical_claims: [
          {
            claim: "0700.HK spot price HK$388.40 with 50-day SMA HK$374.20",
            verified: true,
            source: "Market",
          },
        ],
        price_snapshot: undefined,
        technical_snapshot: undefined,
      }),
      makeCard({
        id: 730,
        ticker: "0700.HK",
        agent_id: 2,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.86,
        created_at: "2026-06-15T10:00:00Z",
        price_snapshot: undefined,
        technical_snapshot: undefined,
      }),
    ];

    // Peer 9988.HK list card also has regex-parsed spot & sma50 without resistance
    const BABA_REGEX_ONLY_PEER: SignalCard[] = [
      makeCard({
        id: 801,
        ticker: "9988.HK",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.84,
        created_at: "2026-06-15T10:00:00Z",
        numerical_claims: [
          {
            claim: "9988.HK current price HK$92.50 above 50-day SMA HK$89.72",
            verified: true,
            source: "Market",
          },
        ],
        price_snapshot: undefined,
        technical_snapshot: undefined,
      }),
    ];

    vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
      if (params?.ticker === "9988.HK") {
        return {
          items: BABA_REGEX_ONLY_PEER,
          total: BABA_REGEX_ONLY_PEER.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });

    vi.mocked(api.fetchSignalCard).mockImplementation(async (id: number) => {
      if (id === 730) {
        return {
          ...HK_REGEX_ONLY_PRIMARY[1],
          price_snapshot: [{ ticker: "0700.HK", price: 341.0, currency: "HKD" }],
          technical_snapshot: [
            {
              ticker: "0700.HK",
              current_price: 341.0,
              support_level: 334.4,
              resistance_level: 359.2,
            },
          ],
        };
      }
      if (id === 801) {
        return {
          ...BABA_REGEX_ONLY_PEER[0],
          price_snapshot: [{ ticker: "9988.HK", price: 92.5, currency: "HKD" }],
          technical_snapshot: [
            {
              ticker: "9988.HK",
              current_price: 92.5,
              support_level: 89.72,
              resistance_level: 100.33,
            },
          ],
        };
      }
      return null as unknown as SignalCard;
    });

    const { TickerComparePanel } = await import(
      "@/components/TickerComparePanel"
    );
    renderWithProviders(
      <TickerComparePanel
        primaryTicker="0700.HK"
        primaryCards={HK_REGEX_ONLY_PRIMARY}
        agents={CORE_AGENTS}
        initialPeerTicker="9988.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(api.fetchSignalCard).toHaveBeenCalledWith(730);
      expect(api.fetchSignalCard).toHaveBeenCalledWith(801);
    });

    // Primary 0700.HK hydrates coherent HK$341.00 / HK$334.40 / HK$359.20 -> R:R = 18.2 / 6.6 = 2.76:1
    const hkLevels = await screen.findByTestId("compare-levels-0700.HK");
    await waitFor(() => {
      expect(hkLevels).toHaveTextContent("HK$341.00");
      expect(hkLevels).toHaveTextContent("HK$334.40");
      expect(hkLevels).toHaveTextContent("HK$359.20");
      expect(hkLevels).toHaveTextContent("2.76:1");
    });
    expect(hkLevels).not.toHaveTextContent("388.40");
    expect(hkLevels).not.toHaveTextContent("374.20");

    // Peer 9988.HK hydrates HK$92.50 / HK$89.72 / HK$100.33 -> R:R = 7.83 / 2.78 = 2.82:1
    const babaLevels = await screen.findByTestId("compare-levels-9988.HK");
    await waitFor(() => {
      expect(babaLevels).toHaveTextContent("HK$92.50");
      expect(babaLevels).toHaveTextContent("HK$89.72");
      expect(babaLevels).toHaveTextContent("HK$100.33");
      expect(babaLevels).toHaveTextContent("2.82:1");
    });
  });

  it("stacks the Compare Cockpit header vertically below sm: so Copy Compare Brief never collides with Head-to-Head Compare on 390px mobile", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: TENCENT_CARDS,
      total: TENCENT_CARDS.length,
      page: 1,
      page_size: 20,
    });

    const { TickerComparePanel } = await import(
      "@/components/TickerComparePanel"
    );
    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const header = screen.getByTestId("compare-panel-header");
    expect(header.className).toContain("flex-col");
    expect(header.className).toContain("items-stretch");
    expect(header.className).toContain("sm:flex-row");
    expect(header.className).toContain("sm:items-center");
    expect(header.className).toContain("sm:justify-between");

    const eyebrow = within(header).getByText("Head-to-Head Compare").closest("div");
    expect(eyebrow).not.toBeNull();
    expect(eyebrow!.className).toContain("flex-wrap");
    expect(eyebrow!.className).not.toContain("whitespace-nowrap");

    const actions = screen.getByTestId("compare-header-actions");
    expect(actions.className).toContain("flex-wrap");
    expect(actions.className).toContain("items-center");
    expect(actions.className).toContain("sm:shrink-0");

    const copyBtn = within(actions).getByTestId("compare-copy-brief-btn");
    expect(copyBtn.className).toContain("max-w-full");
    expect(copyBtn.className).not.toContain("whitespace-nowrap");
    expect(within(actions).getByRole("button", { name: "Swap" })).toBeInTheDocument();
    expect(
      within(actions).getByRole("button", { name: /close head-to-head compare/i }),
    ).toBeInTheDocument();
  });

  it("aligns invalidationRisk and topCatalyst with the anchor snapshot run ($141.22 -> $135.00 stop) instead of a stale older price regime ($190.00)", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: TENCENT_CARDS,
      total: TENCENT_CARDS.length,
      page: 1,
      page_size: 20,
    });

    const CROSS_RUN_NVDA_CARDS: SignalCard[] = [
      // Older seeded card (#10) has higher conviction (5/5) so it leads consensus order,
      // but its snapshot & invalidation risk belong to an older $196/$190 price regime.
      makeCard({
        id: 10,
        ticker: "NVDA",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 5,
        confidence: 0.92,
        created_at: "2026-06-10T10:00:00Z",
        key_catalyst: "Breakout above $200.00 psychological level.",
        key_risk: "Close below $190.00 invalidates short-term breakout [SOURCE: Chart].",
        price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "NVDA",
            current_price: 196.4,
            support_level: 190.0,
            resistance_level: 212.4,
          },
        ],
      }),
      // Newer live card (#25) anchors Spot $141.22 / Stop $135.00 / Resistance $156.00.
      makeCard({
        id: 25,
        ticker: "NVDA",
        agent_id: 2,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.86,
        created_at: "2026-06-15T10:00:00Z",
        key_catalyst: "Blackwell Ultra rack deployments accelerating into Q4.",
        key_risk: "Close below $135.00 support invalidates short-term breakout [SOURCE: Desk].",
        price_snapshot: [{ ticker: "NVDA", price: 141.22, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "NVDA",
            current_price: 141.22,
            support_level: 135.0,
            resistance_level: 156.0,
          },
        ],
      }),
    ];

    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );

      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      const Wrapper = ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <OvernightProvider>{children}</OvernightProvider>
          </MarketProvider>
        </QueryClientProvider>
      );

      const { rerender } = render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={CROSS_RUN_NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      const levels = await screen.findByTestId("compare-levels-NVDA");
      expect(levels).toHaveTextContent("$141.22");
      expect(levels).toHaveTextContent("$135.00");
      expect(levels).toHaveTextContent("$156.00");

      const primaryCol = screen.getByTestId("compare-col-primary");
      expect(primaryCol).toHaveTextContent(
        "Close below $135.00 support invalidates short-term breakout.",
      );
      expect(primaryCol).toHaveTextContent(
        "Blackwell Ultra rack deployments accelerating into Q4.",
      );
      expect(primaryCol).not.toHaveTextContent("$190.00");
      expect(primaryCol).not.toHaveTextContent("$200.00");

      // Copied Markdown brief also stays coherent with the $141.22 / $135.00 regime
      await waitFor(() => {
        expect(screen.getByTestId("compare-copy-brief-btn")).not.toBeDisabled();
      });
      fireEvent.click(screen.getByTestId("compare-copy-brief-btn"));
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
      });
      const brief = writeText.mock.calls[0][0] as string;
      expect(brief).toContain("Spot $141.22");
      expect(brief).toContain("Close below $135.00 support invalidates short-term breakout.");
      expect(brief).not.toContain("$190.00");

      // Anchor card with empty key_risk falls back to its own horizons.short.invalidated_if ($135.00)
      const HORIZON_FALLBACK_CARDS: SignalCard[] = [
        CROSS_RUN_NVDA_CARDS[0],
        {
          ...CROSS_RUN_NVDA_CARDS[1],
          key_risk: null,
          horizons: {
            short: {
              stance: "BUY",
              conviction: 4,
              invalidated_if: "Close below $135.00 invalidates rebound.",
            },
          },
        },
      ];
      rerender(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={HORIZON_FALLBACK_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
      );
      expect(screen.getByTestId("compare-col-primary")).toHaveTextContent(
        "Close below $135.00 invalidates rebound.",
      );
      expect(screen.getByTestId("compare-col-primary")).not.toHaveTextContent("$190.00");

      // When anchor card has no risk text at all, reject out-of-regime $190.00 (>±25% from $141.22)
      // in favor of a regime-coherent qualitative risk from another card
      const REGIME_FILTER_CARDS: SignalCard[] = [
        CROSS_RUN_NVDA_CARDS[0],
        makeCard({
          id: 11,
          ticker: "NVDA",
          agent_id: 3,
          signal: "BULLISH",
          conviction: 4,
          confidence: 0.84,
          created_at: "2026-06-10T10:00:00Z",
          key_risk: "Export control tightening on flagship data-center GPUs.",
        }),
        {
          ...CROSS_RUN_NVDA_CARDS[1],
          key_risk: null,
          horizons: { short: { stance: "BUY", conviction: 4 } },
        },
      ];
      rerender(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={REGIME_FILTER_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
      );
      expect(screen.getByTestId("compare-col-primary")).toHaveTextContent(
        "Export control tightening on flagship data-center GPUs.",
      );
      expect(screen.getByTestId("compare-col-primary")).not.toHaveTextContent("$190.00");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        value: originalClipboard,
        configurable: true,
      });
    }
  });

  it("renders primary column skeleton loading state when primaryLoading={true} and never flashes 'No specialist runs' or 'Awaiting Primary'", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: TENCENT_CARDS,
      total: TENCENT_CARDS.length,
      page: 1,
      page_size: 20,
    });

    const { TickerComparePanel } = await import(
      "@/components/TickerComparePanel"
    );

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const Wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>{children}</OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>
    );

    const { rerender } = render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={[]}
        primaryLoading={true}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    // Wait for peer 0700.HK to finish loading while primary NVDA is still loading
    const peerCol = screen.getByTestId("compare-col-peer");
    expect(within(peerCol).getByText("Tencent 騰訊")).toBeInTheDocument();
    expect(await within(peerCol).findByText("3.0/5")).toBeInTheDocument();

    // Primary column displays clean Skeleton state — NEVER flashes empty message
    const primaryCol = screen.getByTestId("compare-col-primary");
    expect(
      within(primaryCol).getByLabelText("Loading NVDA comparison"),
    ).toBeInTheDocument();
    expect(primaryCol).not.toHaveTextContent("No specialist runs for NVDA yet");

    // Top Edge Summary banner & footer strip NEVER flash "Awaiting Primary" or "Run the analyst board on NVDA"
    expect(screen.queryByTestId("compare-edge-summary")).not.toBeInTheDocument();
    expect(screen.queryByText(/Awaiting Primary/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("compare-relative-edge")).toHaveTextContent(
      /Loading NVDA specialist coverage for relative edge/i,
    );
    expect(screen.getByTestId("compare-copy-brief-btn")).toBeDisabled();

    // Once primary signals finish loading, renders full comparison & edge summary cleanly
    rerender(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        primaryLoading={false}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("compare-edge-summary")).toHaveAttribute(
        "data-winner",
        "NVDA",
      );
    });
    expect(
      within(screen.getByTestId("compare-col-primary")).getByText("4.3/5"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("compare-copy-brief-btn")).not.toBeDisabled();
  });
});

// ── 7. Live Event-Risk Countdowns & HKEX Board-Lot Affordability (Cycle 49A) ─

describe("TickerComparePanel Live Event-Risk Countdowns & Board-Lot Affordability", () => {
  const NVDA_CROSS_MARKET_CARDS: SignalCard[] = [
    makeCard({
      id: 9101,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.9,
      price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
      technical_snapshot: [
        {
          ticker: "NVDA",
          support_level: 190.0,
          resistance_level: 212.4,
        },
      ],
    }),
    makeCard({
      id: 9102,
      ticker: "NVDA",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.86,
    }),
  ];

  const TENCENT_CROSS_MARKET_CARDS: SignalCard[] = [
    makeCard({
      id: 9201,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.82,
      key_catalyst: "WeChat Video Accounts ad load expanding.",
      key_risk: "Domestic gaming policy cadence.",
      price_snapshot: [{ ticker: "0700.HK", price: 485.6, currency: "HKD" }],
      technical_snapshot: [
        {
          ticker: "0700.HK",
          support_level: 465.0,
          resistance_level: 515.0,
        },
      ],
    }),
    makeCard({
      id: 9202,
      ticker: "0700.HK",
      agent_id: 2,
      signal: "NEUTRAL",
      conviction: 3,
      confidence: 0.76,
    }),
  ];

  it("renders cross-market NVDA vs 0700.HK catalyst pills, min ticket / HKEX board-lot readouts, and appends both to copied Compare Brief Markdown", async () => {
    const api = await import("@/lib/api");

    vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
      if (params?.ticker === "0700.HK") {
        return {
          items: TENCENT_CROSS_MARKET_CARDS,
          total: TENCENT_CROSS_MARKET_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValueOnce({
      as_of: "2026-12-20T12:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2027-02-25",
          days_to_earnings: 67,
          is_earnings_estimate: true,
          eps_estimate_avg: 0.92,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: "2026-12-04", // strictly past — must be ignored
          dividend_date: "2026-12-23",
          days_to_dividend: 3,
          event_risk_level: "dividend_soon",
        },
        {
          ticker: "0700.HK",
          earnings_date: "2026-12-25",
          days_to_earnings: 5,
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: "2026-05-18", // strictly past — must be ignored
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });

    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    try {
      const {
        TickerComparePanel,
        buildCompareCatalystPill,
        formatCompareMinTicket,
      } = await import("@/components/TickerComparePanel");

      renderWithProviders(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CROSS_MARKET_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      await waitFor(() => {
        expect(api.fetchMarketCatalysts).toHaveBeenCalledWith([
          "NVDA",
          "0700.HK",
        ]);
      });

      // NVDA: calm neutral-gold upcoming dividend pill (past ex_dividend_date ignored) + 1 share readout
      const nvdaCatalyst = await screen.findByTestId("compare-catalyst-NVDA");
      expect(nvdaCatalyst).toHaveTextContent("Div Dec 23 · 3d");
      expect(nvdaCatalyst).not.toHaveTextContent("Dec 4");
      expect(nvdaCatalyst).toHaveAttribute("data-catalyst-kind", "dividend");
      expect(nvdaCatalyst).toHaveAttribute("data-catalyst-tone", "dividend");

      const nvdaMinTicket = screen.getByTestId("compare-min-ticket-NVDA");
      expect(nvdaMinTicket).toHaveTextContent("1 share: $196.40");

      // 0700.HK: amber imminent earnings pill + authentic HKEX 1-lot (100 sh) readout
      const hkCatalyst = await screen.findByTestId("compare-catalyst-0700.HK");
      expect(hkCatalyst).toHaveTextContent("Earnings in 5d · Dec 25");
      expect(hkCatalyst).toHaveAttribute("data-catalyst-kind", "earnings");
      expect(hkCatalyst).toHaveAttribute("data-catalyst-tone", "imminent");
      expect(hkCatalyst.className).toContain("bg-amber-50");
      expect(hkCatalyst.className).toContain("border-amber-300");
      expect(hkCatalyst.className).toContain("text-amber-800");
      expect(hkCatalyst.className).toContain("dark:border-amber-700");
      expect(hkCatalyst.className).toContain("dark:bg-[#241d0c]");
      expect(hkCatalyst.className).toContain("dark:text-amber-200");

      const hkMinTicket = screen.getByTestId("compare-min-ticket-0700.HK");
      expect(hkMinTicket).toHaveTextContent("Min 1 lot (100 sh): HK$48,560");

      // Overflow-safe flex-wrap container checks for Desktop & 390px Mobile
      const nvdaSignalsRow = screen.getByTestId(
        "compare-decision-signals-NVDA",
      );
      expect(nvdaSignalsRow.className).toContain("flex-wrap");
      expect(nvdaSignalsRow.className).toContain("min-w-0");
      expect(nvdaSignalsRow.className).toContain("max-w-full");

      // Copied Compare Brief Markdown appends Min Ticket and Event Risk cleanly
      fireEvent.click(screen.getByTestId("compare-copy-brief-btn"));
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
      });
      const copiedMarkdown = writeText.mock.calls[0][0] as string;
      expect(copiedMarkdown).toContain(
        "| Price & Spot R:R | Spot $196.40 · Support $190.00 · Resistance $212.40 · R:R 2.50:1 | Spot HK$485.60 · Support HK$465.00 · Resistance HK$515.00 · R:R 1.43:1 |",
      );
      expect(copiedMarkdown).toContain(
        "| Min Ticket | 1 share: $196.40 | Min 1 lot (100 sh): HK$48,560 |",
      );
      expect(copiedMarkdown).toContain(
        "| Event Risk | Div Dec 23 · 3d | Earnings in 5d · Dec 25 |",
      );

      // Pure helper edge cases: Earnings Today, Ex-Div label, 15..90d muted earnings, past-date rejection, HKEX 200-sh lot
      const refNow = new Date("2026-12-20T12:00:00Z");
      expect(
        buildCompareCatalystPill(
          {
            ticker: "NVDA",
            earnings_date: "2026-12-20",
            days_to_earnings: 0,
            is_earnings_estimate: false,
            eps_estimate_avg: null,
            eps_estimate_low: null,
            eps_estimate_high: null,
            revenue_estimate_avg: null,
            ex_dividend_date: null,
            dividend_date: null,
            days_to_dividend: null,
            event_risk_level: "imminent",
          },
          refNow,
        ),
      ).toMatchObject({
        kind: "earnings",
        tone: "imminent",
        label: "Earnings Today",
      });

      expect(
        buildCompareCatalystPill(
          {
            ticker: "0005.HK",
            earnings_date: "2027-02-20",
            days_to_earnings: 62,
            is_earnings_estimate: true,
            eps_estimate_avg: null,
            eps_estimate_low: null,
            eps_estimate_high: null,
            revenue_estimate_avg: null,
            ex_dividend_date: "2026-12-23",
            dividend_date: "2027-01-08",
            days_to_dividend: 3,
            upcoming_dividend_date: "2026-12-23",
            upcoming_dividend_label: "Ex-Dividend",
            event_risk_level: "dividend_soon",
          },
          refNow,
        ),
      ).toMatchObject({
        kind: "dividend",
        tone: "dividend",
        label: "Ex-Div Dec 23 · 3d",
      });

      expect(
        buildCompareCatalystPill(
          {
            ticker: "MSFT",
            earnings_date: "2027-01-27",
            days_to_earnings: 38,
            is_earnings_estimate: true,
            eps_estimate_avg: null,
            eps_estimate_low: null,
            eps_estimate_high: null,
            revenue_estimate_avg: null,
            ex_dividend_date: "2026-12-04",
            dividend_date: null,
            days_to_dividend: null,
            event_risk_level: "clear",
          },
          refNow,
        ),
      ).toMatchObject({
        kind: "earnings",
        tone: "upcoming",
        label: "Earnings Jan 27 · 38d",
      });

      // Strictly ignore past earnings_date & past ex_dividend_date and >90d earnings
      expect(
        buildCompareCatalystPill(
          {
            ticker: "MSFT",
            earnings_date: "2026-12-10",
            days_to_earnings: 2,
            is_earnings_estimate: false,
            eps_estimate_avg: null,
            eps_estimate_low: null,
            eps_estimate_high: null,
            revenue_estimate_avg: null,
            ex_dividend_date: "2026-12-04",
            dividend_date: null,
            days_to_dividend: 3,
            event_risk_level: "clear",
          },
          refNow,
        ),
      ).toBeNull();

      expect(
        buildCompareCatalystPill(
          {
            ticker: "MSFT",
            earnings_date: "2027-05-01",
            days_to_earnings: 132,
            is_earnings_estimate: true,
            eps_estimate_avg: null,
            eps_estimate_low: null,
            eps_estimate_high: null,
            revenue_estimate_avg: null,
            ex_dividend_date: null,
            dividend_date: null,
            days_to_dividend: null,
            event_risk_level: "clear",
          },
          refNow,
        ),
      ).toBeNull();

      expect(formatCompareMinTicket("1299.HK", 62.5, "HK$")).toBe(
        "Min 1 lot (200 sh): HK$12,500",
      );
      expect(formatCompareMinTicket("NVDA", null, "$")).toBeNull();
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        value: originalClipboard,
        configurable: true,
      });
    }
  });

  it("reuses 10-minute per-ticker catalyst cache and omits pills silently when fetchMarketCatalysts rejects or is absent", async () => {
    const api = await import("@/lib/api");

    vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
      if (params?.ticker === "0700.HK") {
        return {
          items: TENCENT_CROSS_MARKET_CARDS,
          total: TENCENT_CROSS_MARKET_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      if (params?.ticker === "MSFT") {
        return {
          items: MSFT_CARDS,
          total: MSFT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });

    vi.mocked(api.fetchMarketCatalysts)
      .mockResolvedValueOnce({
        as_of: "2026-12-20T12:00:00Z",
        items: [
          {
            ticker: "NVDA",
            earnings_date: "2027-02-25",
            days_to_earnings: 67,
            is_earnings_estimate: true,
            eps_estimate_avg: null,
            eps_estimate_low: null,
            eps_estimate_high: null,
            revenue_estimate_avg: null,
            ex_dividend_date: "2026-12-04",
            dividend_date: "2026-12-23",
            days_to_dividend: 3,
            event_risk_level: "dividend_soon",
          },
          {
            ticker: "0700.HK",
            earnings_date: "2026-12-25",
            days_to_earnings: 5,
            is_earnings_estimate: false,
            eps_estimate_avg: null,
            eps_estimate_low: null,
            eps_estimate_high: null,
            revenue_estimate_avg: null,
            ex_dividend_date: null,
            dividend_date: null,
            days_to_dividend: null,
            event_risk_level: "imminent",
          },
        ],
      })
      .mockResolvedValueOnce({
        as_of: "2026-12-20T12:00:00Z",
        items: [
          {
            ticker: "MSFT",
            earnings_date: "2027-01-27",
            days_to_earnings: 38,
            is_earnings_estimate: true,
            eps_estimate_avg: null,
            eps_estimate_low: null,
            eps_estimate_high: null,
            revenue_estimate_avg: null,
            ex_dividend_date: null,
            dividend_date: null,
            days_to_dividend: null,
            event_risk_level: "clear",
          },
        ],
      });

    const { TickerComparePanel, clearCompareCatalystCache } = await import(
      "@/components/TickerComparePanel"
    );

    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CROSS_MARKET_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(await screen.findByTestId("compare-catalyst-NVDA")).toHaveTextContent(
      "Div Dec 23 · 3d",
    );
    expect(
      await screen.findByTestId("compare-catalyst-0700.HK"),
    ).toHaveTextContent("Earnings in 5d · Dec 25");
    expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(1);
    expect(api.fetchMarketCatalysts).toHaveBeenNthCalledWith(1, [
      "NVDA",
      "0700.HK",
    ]);

    // Switch peer to MSFT -> only fetches missing ["MSFT"] while reusing cached NVDA
    fireEvent.click(screen.getByRole("button", { name: "MSFT" }));
    const msftCatalyst = await screen.findByTestId("compare-catalyst-MSFT");
    expect(msftCatalyst).toHaveTextContent("Earnings Jan 27 · 38d");
    expect(msftCatalyst).toHaveAttribute("data-catalyst-tone", "upcoming");
    expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(2);
    expect(api.fetchMarketCatalysts).toHaveBeenNthCalledWith(2, ["MSFT"]);

    // Switch back to 0700.HK -> both NVDA and 0700.HK hit the 10-minute cache (no new call)
    fireEvent.click(screen.getByRole("button", { name: "0700.HK" }));
    expect(
      await screen.findByTestId("compare-catalyst-0700.HK"),
    ).toHaveTextContent("Earnings in 5d · Dec 25");
    expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(2);

    // Remounting NVDA vs 0700.HK reuses the module cache without calling fetchMarketCatalysts again
    cleanup();
    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CROSS_MARKET_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(await screen.findByTestId("compare-catalyst-NVDA")).toHaveTextContent(
      "Div Dec 23 · 3d",
    );
    expect(
      await screen.findByTestId("compare-catalyst-0700.HK"),
    ).toHaveTextContent("Earnings in 5d · Dec 25");
    expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(2);

    // Rejected fetchMarketCatalysts fails silently with zero console errors
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    try {
      cleanup();
      clearCompareCatalystCache();
      vi.mocked(api.fetchMarketCatalysts).mockRejectedValueOnce(
        new Error("Catalysts endpoint unavailable"),
      );

      renderWithProviders(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CROSS_MARKET_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      await waitFor(() => {
        expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(3);
      });
      // Min Ticket still renders cleanly while catalyst pills are silently omitted
      expect(await screen.findByTestId("compare-min-ticket-0700.HK")).toHaveTextContent(
        "Min 1 lot (100 sh): HK$48,560",
      );
      expect(
        screen.queryByTestId("compare-catalyst-NVDA"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("compare-catalyst-0700.HK"),
      ).not.toBeInTheDocument();
      expect(consoleErrorSpy).not.toHaveBeenCalled();

      // Absent fetchMarketCatalysts on a partial @/lib/api mock never throws or logs errors
      cleanup();
      vi.resetModules();
      vi.doMock("@/lib/api", () => ({
        fetchSignals: vi.fn().mockResolvedValue({
          items: TENCENT_CROSS_MARKET_CARDS,
          total: TENCENT_CROSS_MARKET_CARDS.length,
          page: 1,
          page_size: 20,
        }),
        fetchSignalCard: vi.fn(),
      }));

      const { TickerComparePanel: IsolatedPanel } = await import(
        "@/components/TickerComparePanel"
      );

      renderWithProviders(
        <IsolatedPanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CROSS_MARKET_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      expect(
        await screen.findByTestId("compare-min-ticket-0700.HK"),
      ).toHaveTextContent("Min 1 lot (100 sh): HK$48,560");
      expect(screen.getByTestId("compare-min-ticket-NVDA")).toHaveTextContent(
        "1 share: $196.40",
      );
      expect(
        screen.queryByTestId("compare-catalyst-NVDA"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("compare-catalyst-0700.HK"),
      ).not.toBeInTheDocument();
      expect(consoleErrorSpy).not.toHaveBeenCalled();
    } finally {
      vi.doUnmock("@/lib/api");
      vi.resetModules();
      consoleErrorSpy.mockRestore();
    }
  });
});

// ── 8. 1-Click Arm Alerts Quick-Execution Chips (Cycle 61C) ──────────────────

describe("TickerComparePanel 1-Click Arm Alerts", () => {
  const fetchSignalsMock = vi.fn();
  const fetchSignalCardMock = vi.fn();
  const fetchMarketCatalystsMock = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    fetchSignalsMock.mockReset();
    fetchSignalCardMock.mockReset();
    fetchMarketCatalystsMock.mockReset();
    vi.doMock("@/lib/api", () => ({
      fetchSignals: fetchSignalsMock,
      fetchSignalCard: fetchSignalCardMock,
      fetchMarketCatalysts: fetchMarketCatalystsMock,
    }));
  });

  afterEach(() => {
    vi.doUnmock("@/lib/api");
    vi.resetModules();
  });

  const NVDA_ALERT_CARDS: SignalCard[] = [
    makeCard({
      id: 9501,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.9,
      price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
      technical_snapshot: [
        {
          ticker: "NVDA",
          sma_20: 192.5,
          support_level: 190.0,
          resistance_level: 212.4,
        },
      ],
    }),
    makeCard({
      id: 9502,
      ticker: "NVDA",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.86,
    }),
  ];

  const TENCENT_ALERT_CARDS: SignalCard[] = [
    makeCard({
      id: 9601,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.82,
      price_snapshot: [{ ticker: "0700.HK", price: 485.6, currency: "HKD" }],
      technical_snapshot: [
        {
          ticker: "0700.HK",
          support_level: 465.0,
          resistance_level: 515.0,
        },
      ],
    }),
    makeCard({
      id: 9602,
      ticker: "0700.HK",
      agent_id: 2,
      signal: "NEUTRAL",
      conviction: 3,
      confidence: 0.76,
    }),
  ];

  it("arms and disarms Entry/Stop/Target alerts independently on both Primary (NVDA USD $) and Peer (0700.HK HKD HK$) legs", async () => {
    const levelAlertsStore = await import("@/lib/level-alerts-store");
    levelAlertsStore.clearAllLevelAlerts();

    fetchSignalsMock.mockImplementation(async (params?: { ticker?: string }) => {
      if (params?.ticker === "0700.HK") {
        return {
          items: TENCENT_ALERT_CARDS,
          total: TENCENT_ALERT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );

      renderWithProviders(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_ALERT_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      const primaryBtn = await screen.findByTestId("compare-arm-alerts-primary");
      const peerBtn = await screen.findByTestId("compare-arm-alerts-peer");

      // Both legs start cleanly unarmed with calm editorial chip classes & mobile/print safety
      expect(primaryBtn).toHaveAttribute("aria-pressed", "false");
      expect(primaryBtn).toHaveAttribute("data-armed", "false");
      expect(primaryBtn).toHaveTextContent("Arm Alerts");
      expect(primaryBtn.className).toContain("al-chip-btn");
      expect(primaryBtn.className).toContain("min-w-0");
      expect(primaryBtn.className).toContain("max-w-full");
      expect(primaryBtn.className).toContain("shrink-0");
      expect(primaryBtn.className).toContain("whitespace-nowrap");
      expect(primaryBtn.className).toContain("print:hidden");

      expect(peerBtn).toHaveAttribute("aria-pressed", "false");
      expect(peerBtn).toHaveAttribute("data-armed", "false");
      expect(peerBtn).toHaveTextContent("Arm Alerts");

      // 1-click arm on Primary (NVDA -> USD "$", 20d SMA entry $192.50, stop $190.00, target $212.40)
      fireEvent.click(primaryBtn);

      expect(primaryBtn).toHaveAttribute("aria-pressed", "true");
      expect(primaryBtn).toHaveAttribute("data-armed", "true");
      expect(primaryBtn).toHaveTextContent("✓ Armed (3)");
      expect(primaryBtn.style.borderColor).toBe("var(--al-gold)");
      expect(primaryBtn.style.backgroundColor).toBe("var(--al-gold-container)");
      expect(primaryBtn.style.color).toBe("var(--al-gold)");
      expect(peerBtn).toHaveAttribute("aria-pressed", "false");

      const afterPrimary = JSON.parse(
        window.localStorage.getItem(levelAlertsStore.LEVEL_ALERTS_STORAGE_KEY) ??
          "[]",
      ) as Array<{
        id: string;
        ticker: string;
        kind: string;
        price: number;
        direction: string;
        currencyPrefix: string;
      }>;
      expect(afterPrimary).toHaveLength(3);
      expect(afterPrimary.map((r) => [r.id, r.price, r.direction, r.currencyPrefix])).toEqual([
        ["NVDA:entry", 192.5, "below", "$"],
        ["NVDA:stop", 190, "below", "$"],
        ["NVDA:target", 212.4, "above", "$"],
      ]);

      // 1-click arm on Peer (0700.HK -> HKD "HK$", pullback -1% entry HK$480.74, stop HK$465.00, target HK$515.00)
      fireEvent.click(peerBtn);

      expect(peerBtn).toHaveAttribute("aria-pressed", "true");
      expect(peerBtn).toHaveAttribute("data-armed", "true");
      expect(peerBtn).toHaveTextContent("✓ Armed (3)");
      expect(peerBtn.style.borderColor).toBe("var(--al-gold)");
      expect(peerBtn.style.backgroundColor).toBe("var(--al-gold-container)");
      expect(peerBtn.style.color).toBe("var(--al-gold)");

      const afterBoth = JSON.parse(
        window.localStorage.getItem(levelAlertsStore.LEVEL_ALERTS_STORAGE_KEY) ??
          "[]",
      ) as Array<{
        id: string;
        ticker: string;
        price: number;
        direction: string;
        currencyPrefix: string;
      }>;
      expect(afterBoth).toHaveLength(6);
      const hkRules = afterBoth.filter((r) => r.ticker === "0700.HK");
      expect(hkRules.map((r) => [r.id, r.price, r.direction, r.currencyPrefix])).toEqual([
        ["0700.HK:entry", 480.74, "below", "HK$"],
        ["0700.HK:stop", 465, "below", "HK$"],
        ["0700.HK:target", 515, "above", "HK$"],
      ]);

      // Second click on Primary disarms ONLY NVDA, leaving 0700.HK armed
      fireEvent.click(primaryBtn);

      expect(primaryBtn).toHaveAttribute("aria-pressed", "false");
      expect(primaryBtn).toHaveAttribute("data-armed", "false");
      expect(primaryBtn).toHaveTextContent("Arm Alerts");
      expect(peerBtn).toHaveAttribute("aria-pressed", "true");
      expect(peerBtn).toHaveTextContent("✓ Armed (3)");

      const afterPrimaryDisarm = JSON.parse(
        window.localStorage.getItem(levelAlertsStore.LEVEL_ALERTS_STORAGE_KEY) ??
          "[]",
      ) as Array<{ ticker: string }>;
      expect(afterPrimaryDisarm).toHaveLength(3);
      expect(afterPrimaryDisarm.every((r) => r.ticker === "0700.HK")).toBe(true);

      // Second click on Peer disarms 0700.HK cleanly back to Arm Alerts
      fireEvent.click(peerBtn);

      expect(peerBtn).toHaveAttribute("aria-pressed", "false");
      expect(peerBtn).toHaveAttribute("data-armed", "false");
      expect(peerBtn).toHaveTextContent("Arm Alerts");
      expect(
        window.localStorage.getItem(levelAlertsStore.LEVEL_ALERTS_STORAGE_KEY),
      ).toBeNull();
    } finally {
      cleanup();
      levelAlertsStore.clearAllLevelAlerts();
    }
  });

  it("omits Arm Alerts cleanly for legs with zero extractable price levels and respects newest-snapshot coherence & pre-armed toggle", async () => {
    const levelAlertsStore = await import("@/lib/level-alerts-store");
    levelAlertsStore.clearAllLevelAlerts();

    // Primary has an older rich snapshot ($196.40/$190/$212.40) and a newer snapshot ($141.22/$135/$156);
    // newest-snapshot rule must anchor alerts strictly on the fresh $141.22 run.
    const CROSS_RUN_PRIMARY: SignalCard[] = [
      makeCard({
        id: 9701,
        ticker: "NVDA",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 5,
        confidence: 0.92,
        created_at: "2026-06-10T10:00:00Z",
        price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "NVDA",
            sma_20: 192.5,
            support_level: 190.0,
            resistance_level: 212.4,
          },
        ],
      }),
      makeCard({
        id: 9702,
        ticker: "NVDA",
        agent_id: 2,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.86,
        created_at: "2026-06-15T10:00:00Z",
        price_snapshot: [{ ticker: "NVDA", price: 141.22, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "NVDA",
            support_level: 135.0,
            resistance_level: 156.0,
          },
        ],
      }),
    ];

    fetchSignalsMock.mockImplementation(async (params?: { ticker?: string }) => {
      if (params?.ticker === "MSFT") {
        return {
          items: MSFT_CARDS,
          total: MSFT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );

      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      const Wrapper = ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <OvernightProvider>{children}</OvernightProvider>
          </MarketProvider>
        </QueryClientProvider>
      );

      // 1. Both legs have zero extractable price levels and zero existing alerts -> both buttons omitted
      const { rerender } = render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="MSFT"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      await waitFor(() => {
        expect(
          within(screen.getByTestId("compare-col-peer")).getByText("Microsoft"),
        ).toBeInTheDocument();
      });
      expect(
        screen.queryByTestId("compare-arm-alerts-primary"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("compare-arm-alerts-peer"),
      ).not.toBeInTheDocument();

      // 2. Primary gets cross-run snapshots while Peer (MSFT) still has zero levels -> only Primary renders,
      //    and clicking it arms the newest $141.22 / $135 / $156 run (never stale $196.40 / $190 / $212.40)
      rerender(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={CROSS_RUN_PRIMARY}
          agents={CORE_AGENTS}
          initialPeerTicker="MSFT"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      const primaryBtn = await screen.findByTestId("compare-arm-alerts-primary");
      expect(
        screen.queryByTestId("compare-arm-alerts-peer"),
      ).not.toBeInTheDocument();

      fireEvent.click(primaryBtn);
      expect(primaryBtn).toHaveTextContent("✓ Armed (3)");

      const storedFresh = JSON.parse(
        window.localStorage.getItem(levelAlertsStore.LEVEL_ALERTS_STORAGE_KEY) ??
          "[]",
      ) as Array<{ id: string; price: number; armedSpot?: number }>;
      expect(storedFresh.map((r) => [r.id, r.price, r.armedSpot])).toEqual([
        ["NVDA:entry", 139.81, 141.22],
        ["NVDA:stop", 135, 141.22],
        ["NVDA:target", 156, 141.22],
      ]);

      // 3. Pre-armed alerts on a leg with zero price levels (MSFT) surface ✓ Armed (3) and disarm cleanly
      act(() => {
        levelAlertsStore.armTickerPlanAlerts({
          ticker: "MSFT",
          currencyPrefix: "$",
          entryPrice: 410,
          stopPrice: 395,
          targetPrice: 450,
        });
      });

      const peerBtn = await screen.findByTestId("compare-arm-alerts-peer");
      expect(peerBtn).toHaveAttribute("aria-pressed", "true");
      expect(peerBtn).toHaveAttribute("data-armed", "true");
      expect(peerBtn).toHaveTextContent("✓ Armed (3)");

      fireEvent.click(peerBtn);
      await waitFor(() => {
        expect(
          screen.queryByTestId("compare-arm-alerts-peer"),
        ).not.toBeInTheDocument();
      });
    } finally {
      cleanup();
      levelAlertsStore.clearAllLevelAlerts();
    }
  });
});

// ── 9. Hero Live 1D % Move & Symmetric Gap ±3.0% Pill (Cycle 66A) ────────────

describe("TickerBoard Hero 1D Move & Gap ±3.0% Pill (Cycle 66A)", () => {
  const fetchMeMock = vi.fn();
  const fetchAgentsMock = vi.fn();
  const fetchSignalsMock = vi.fn();
  const fetchSignalCardMock = vi.fn();
  const fetchRunsMock = vi.fn();
  const fetchRunMock = vi.fn();
  const fetchWatchlistMock = vi.fn();
  const fetchMarketsMock = vi.fn();
  const fetchMarketCatalystsMock = vi.fn();
  const fetchMarketQuotesMock = vi.fn();
  const fetchMarketSectorCatalogMock = vi.fn();
  const fetchModelCatalogMock = vi.fn();
  const fetchVectorDbStatsMock = vi.fn();

  async function createIsolatedProvidersWrapper() {
    const { MarketProvider: FreshMarketProvider } = await import(
      "@/lib/market-context"
    );
    const { OvernightProvider: FreshOvernightProvider } = await import(
      "@/components/overnight/OvernightContext"
    );
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return function IsolatedWrapper({
      children,
    }: {
      children: React.ReactNode;
    }) {
      return (
        <QueryClientProvider client={qc}>
          <FreshMarketProvider>
            <FreshOvernightProvider>{children}</FreshOvernightProvider>
          </FreshMarketProvider>
        </QueryClientProvider>
      );
    };
  }

  function setupDefaultBoardMocks(cardsByTicker: Record<string, SignalCard[]> = {}) {
    fetchMeMock.mockResolvedValue({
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
    fetchAgentsMock.mockResolvedValue(CORE_AGENTS);
    fetchSignalsMock.mockImplementation(async (params?: { ticker?: string }) => {
      const sym = params?.ticker?.trim().toUpperCase() ?? "";
      const items =
        cardsByTicker[sym] ??
        (sym === "MSFT"
          ? MSFT_CARDS
          : sym === "NVDA"
            ? NVDA_CARDS
            : sym === "0700.HK"
              ? TENCENT_CARDS
              : []);
      return { items, total: items.length, page: 1, page_size: 50 };
    });
    fetchSignalCardMock.mockResolvedValue(null);
    fetchRunsMock.mockResolvedValue({ items: [], total: 0, page: 1, page_size: 8 });
    fetchWatchlistMock.mockResolvedValue([]);
    fetchMarketsMock.mockResolvedValue([]);
    fetchMarketSectorCatalogMock.mockImplementation(async (market: string) => ({
      market:
        market === "hk"
          ? { id: "hk", name: "Hong Kong", currency: "HKD" }
          : { id: "us", name: "United States", currency: "USD" },
      sectors: [],
    }));
  }

  beforeEach(() => {
    vi.resetModules();
    fetchMeMock.mockReset();
    fetchAgentsMock.mockReset();
    fetchSignalsMock.mockReset();
    fetchSignalCardMock.mockReset();
    fetchRunsMock.mockReset();
    fetchRunMock.mockReset();
    fetchWatchlistMock.mockReset();
    fetchMarketsMock.mockReset();
    fetchMarketCatalystsMock.mockReset();
    fetchMarketQuotesMock.mockReset();
    fetchMarketSectorCatalogMock.mockReset();
    fetchModelCatalogMock.mockReset();
    fetchVectorDbStatsMock.mockReset();

    vi.doMock("@/lib/api", () => ({
      askSignalEvidence: vi.fn(),
      fetchAgents: fetchAgentsMock,
      fetchLatestSignal: vi.fn(),
      fetchSignalCard: fetchSignalCardMock,
      fetchSignals: fetchSignalsMock,
      fetchRuns: fetchRunsMock,
      fetchRun: fetchRunMock,
      fetchMe: fetchMeMock,
      fetchMarkets: fetchMarketsMock,
      fetchMarketCatalysts: fetchMarketCatalystsMock,
      fetchMarketQuotes: fetchMarketQuotesMock,
      fetchMarketSectorCatalog: fetchMarketSectorCatalogMock,
      fetchModelCatalog: fetchModelCatalogMock,
      fetchVectorDbStats: fetchVectorDbStatsMock,
      fetchWatchlist: fetchWatchlistMock,
      addToWatchlist: vi.fn(),
      removeFromWatchlist: vi.fn(),
      createBatch: vi.fn(),
      fetchChiefVerdict: vi.fn(),
      triggerBoardRun: vi.fn(),
      triggerSectorSynthesis: vi.fn(),
    }));
  });

  afterEach(async () => {
    try {
      const mod = await import("@/components/TickerBoard");
      mod.clearTickerHeroQuoteCache();
      mod.clearTickerHeroCatalystCache();
    } catch {
      /* ignore */
    }
    vi.doUnmock("@/lib/api");
    vi.resetModules();
  });

  it("buildHeroMove1dPill applies exact symmetric ±3.0% 1-decimal rounding and neutralizes -0.0 / non-finite values", async () => {
    const { buildHeroMove1dPill } = await import("@/components/TickerBoard");

    expect(buildHeroMove1dPill(2.96)).toEqual({
      roundedPct: 3,
      isGap: true,
      tone: "gap",
      label: "Gap +3.0%",
      title: "Overnight gap +3.0% (>=3.0% threshold)",
    });

    expect(buildHeroMove1dPill(2.95)).toEqual({
      roundedPct: 3,
      isGap: true,
      tone: "gap",
      label: "Gap +3.0%",
      title: "Overnight gap +3.0% (>=3.0% threshold)",
    });

    expect(buildHeroMove1dPill(-2.95)).toEqual({
      roundedPct: -3,
      isGap: true,
      tone: "gap",
      label: "Gap -3.0%",
      title: "Overnight gap -3.0% (>=3.0% threshold)",
    });

    expect(buildHeroMove1dPill(2.94)).toEqual({
      roundedPct: 2.9,
      isGap: false,
      tone: "up",
      label: "1D +2.9%",
      title: "1-day move +2.9%",
    });

    expect(buildHeroMove1dPill(-2.94)).toEqual({
      roundedPct: -2.9,
      isGap: false,
      tone: "down",
      label: "1D -2.9%",
      title: "1-day move -2.9%",
    });

    expect(buildHeroMove1dPill(1.4)).toEqual({
      roundedPct: 1.4,
      isGap: false,
      tone: "up",
      label: "1D +1.4%",
      title: "1-day move +1.4%",
    });

    const zeroPill = buildHeroMove1dPill(0);
    expect(zeroPill).toEqual({
      roundedPct: 0,
      isGap: false,
      tone: "flat",
      label: "1D 0.0%",
      title: "1-day move 0.0%",
    });
    expect(Object.is(zeroPill?.roundedPct, 0)).toBe(true);

    const negTinyPill = buildHeroMove1dPill(-0.01);
    expect(negTinyPill).toEqual({
      roundedPct: 0,
      isGap: false,
      tone: "flat",
      label: "1D 0.0%",
      title: "1-day move 0.0%",
    });
    expect(Object.is(negTinyPill?.roundedPct, 0)).toBe(true);

    expect(buildHeroMove1dPill(null)).toBeNull();
    expect(buildHeroMove1dPill(undefined)).toBeNull();
    expect(buildHeroMove1dPill(Number.NaN)).toBeNull();
    expect(buildHeroMove1dPill(Number.POSITIVE_INFINITY)).toBeNull();
    expect(buildHeroMove1dPill(Number.NEGATIVE_INFINITY)).toBeNull();
  });

  it("renders amber Gap +3.0% pill for MSFT beside catalyst pill, calm 1D +1.4% / down / flat moves, and caches per market across US & HKEX", async () => {
    setupDefaultBoardMocks();
    fetchMarketCatalystsMock.mockResolvedValue({
      as_of: "2026-12-20T12:00:00Z",
      items: [
        {
          ticker: "MSFT",
          earnings_date: "2026-12-25",
          days_to_earnings: 5,
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });
    fetchMarketQuotesMock.mockImplementation(async (market: string) => {
      if (market === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1766232000,
          count: 1,
          rows: [
            {
              ticker: "0700.HK",
              sectors: ["hk_tech"],
              price: 485.6,
              change_1d_pct: -3.15,
              change_1w_pct: -2.0,
              volume: 12000000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "United States", currency: "USD" },
        scanned_at: 1766232000,
        count: 4,
        rows: [
          {
            ticker: "MSFT",
            sectors: ["us_technology"],
            price: 432.1,
            change_1d_pct: 2.96,
            change_1w_pct: 4.1,
            volume: 21000000,
            error: null,
          },
          {
            ticker: "NVDA",
            sectors: ["us_technology"],
            price: 141.22,
            change_1d_pct: 1.4,
            change_1w_pct: 2.2,
            volume: 42000000,
            error: null,
          },
          {
            ticker: "AAPL",
            sectors: ["us_technology"],
            price: 229.5,
            change_1d_pct: -1.2,
            change_1w_pct: -0.5,
            volume: 33000000,
            error: null,
          },
          {
            ticker: "AMD",
            sectors: ["us_technology"],
            price: 158.0,
            change_1d_pct: -0.01,
            change_1w_pct: 0.2,
            volume: 19000000,
            error: null,
          },
        ],
      };
    });

    const { TickerBoard, clearTickerHeroQuoteCache } = await import(
      "@/components/TickerBoard"
    );
    clearTickerHeroQuoteCache();

    // 1. MSFT (+2.96% -> Gap +3.0%) with amber highlight & right beside catalyst pill
    const Wrapper1 = await createIsolatedProvidersWrapper();
    render(<TickerBoard initialTicker="MSFT" />, { wrapper: Wrapper1 });

    const msftPill = await screen.findByTestId("ticker-hero-move-1d-pill");
    const catalystPill = await screen.findByTestId("ticker-hero-catalyst-pill");
    expect(msftPill.parentElement).toBe(catalystPill.parentElement);
    expect(msftPill).toHaveTextContent("Gap +3.0%");
    expect(msftPill).toHaveAttribute("data-gap", "true");
    expect(msftPill).toHaveAttribute("data-move-tone", "gap");
    expect(msftPill).toHaveAttribute(
      "title",
      "Overnight gap +3.0% (>=3.0% threshold)",
    );
    expect(msftPill.className).toContain("border-amber-300");
    expect(msftPill.className).toContain("bg-amber-50");
    expect(msftPill.className).toContain("text-amber-800");
    expect(msftPill.className).toContain("dark:border-amber-700");
    expect(msftPill.className).toContain("dark:bg-[#241d0c]");
    expect(msftPill.className).toContain("dark:text-amber-200");
    expect(msftPill.className).toContain("min-w-0");
    expect(msftPill.className).toContain("max-w-full");
    expect(msftPill.className).toContain("shrink-0");
    expect(msftPill.className).toContain("whitespace-nowrap");
    expect(msftPill.className).toContain("tabular-nums");
    expect(fetchMarketQuotesMock).toHaveBeenCalledTimes(1);
    expect(fetchMarketQuotesMock).toHaveBeenNthCalledWith(1, "us");

    // 2. NVDA (+1.4% -> 1D +1.4%) reuses cached US market quotes without refetching
    cleanup();
    const Wrapper2 = await createIsolatedProvidersWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper2 });

    const nvdaPill = await screen.findByTestId("ticker-hero-move-1d-pill");
    expect(nvdaPill).toHaveTextContent("1D +1.4%");
    expect(nvdaPill).toHaveAttribute("data-gap", "false");
    expect(nvdaPill).toHaveAttribute("data-move-tone", "up");
    expect(nvdaPill).toHaveAttribute("title", "1-day move +1.4%");
    expect(nvdaPill.className).toContain("border-[var(--al-outline)]");
    expect(nvdaPill.className).toContain("bg-[var(--al-surface-card)]");
    expect(nvdaPill.style.color).toBe("var(--al-green-fg)");
    expect(fetchMarketQuotesMock).toHaveBeenCalledTimes(1);

    // 3. AAPL (-1.2% -> 1D -1.2%) uses calm neutral surface + subtle crimson text (cached)
    cleanup();
    const Wrapper3 = await createIsolatedProvidersWrapper();
    render(<TickerBoard initialTicker="AAPL" />, { wrapper: Wrapper3 });

    const aaplPill = await screen.findByTestId("ticker-hero-move-1d-pill");
    expect(aaplPill).toHaveTextContent("1D -1.2%");
    expect(aaplPill).toHaveAttribute("data-gap", "false");
    expect(aaplPill).toHaveAttribute("data-move-tone", "down");
    expect(aaplPill.style.color).toBe("var(--al-red-fg)");
    expect(fetchMarketQuotesMock).toHaveBeenCalledTimes(1);

    // 4. AMD (-0.01% -> 1D 0.0%) uses muted slate on flat move (cached)
    cleanup();
    const Wrapper4 = await createIsolatedProvidersWrapper();
    render(<TickerBoard initialTicker="AMD" />, { wrapper: Wrapper4 });

    const amdPill = await screen.findByTestId("ticker-hero-move-1d-pill");
    expect(amdPill).toHaveTextContent("1D 0.0%");
    expect(amdPill).toHaveAttribute("data-gap", "false");
    expect(amdPill).toHaveAttribute("data-move-tone", "flat");
    expect(amdPill.style.color).toBe("var(--al-on-surface-muted)");
    expect(fetchMarketQuotesMock).toHaveBeenCalledTimes(1);

    // 5. HKEX ticker (0700.HK) fetches "hk" separately and caches it per market
    cleanup();
    const Wrapper5 = await createIsolatedProvidersWrapper();
    render(<TickerBoard initialTicker="0700.HK" />, { wrapper: Wrapper5 });

    const hkPill = await screen.findByTestId("ticker-hero-move-1d-pill");
    expect(hkPill).toHaveTextContent("Gap -3.2%");
    expect(hkPill).toHaveAttribute("data-gap", "true");
    expect(hkPill).toHaveAttribute("data-move-tone", "gap");
    expect(fetchMarketQuotesMock).toHaveBeenCalledTimes(2);
    expect(fetchMarketQuotesMock).toHaveBeenNthCalledWith(2, "hk");
  });

  it("falls back to newest card price_snapshot only when live quote board lacks active ticker, and omits silently when quote API rejects or is unavailable", async () => {
    const PLTR_CARDS: SignalCard[] = [
      makeCard({
        id: 8801,
        ticker: "PLTR",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.85,
        created_at: "2026-06-10T10:00:00Z",
        price_snapshot: [{ ticker: "PLTR", price: 40.0, change_1d_pct: 0.4 }],
      }),
      makeCard({
        id: 8802,
        ticker: "PLTR",
        agent_id: 2,
        signal: "BEARISH",
        conviction: 4,
        confidence: 0.88,
        created_at: "2026-06-15T10:00:00Z",
        price_snapshot: [{ ticker: "PLTR", price: 42.5, change_1d_pct: -2.95 }],
      }),
    ];
    const MSFT_WITH_STALE_SNAPSHOT: SignalCard[] = [
      makeCard({
        id: 8901,
        ticker: "MSFT",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.9,
        created_at: "2026-06-15T10:00:00Z",
        price_snapshot: [{ ticker: "MSFT", price: 410.0, change_1d_pct: 0.5 }],
      }),
    ];

    setupDefaultBoardMocks({
      PLTR: PLTR_CARDS,
      MSFT: MSFT_WITH_STALE_SNAPSHOT,
    });
    fetchMarketQuotesMock.mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1766232000,
      count: 1,
      rows: [
        {
          ticker: "MSFT",
          sectors: ["us_technology"],
          price: 432.1,
          change_1d_pct: 2.96,
          change_1w_pct: 4.1,
          volume: 21000000,
          error: null,
        },
      ],
    });

    const { TickerBoard, clearTickerHeroQuoteCache } = await import(
      "@/components/TickerBoard"
    );
    clearTickerHeroQuoteCache();

    // 1. Non-universe ticker PLTR falls back to newest card price_snapshot (-2.95% -> Gap -3.0%)
    const Wrapper1 = await createIsolatedProvidersWrapper();
    render(<TickerBoard initialTicker="PLTR" />, { wrapper: Wrapper1 });
    const pltrPill = await screen.findByTestId("ticker-hero-move-1d-pill");
    expect(pltrPill).toHaveTextContent("Gap -3.0%");
    expect(pltrPill).toHaveAttribute("data-gap", "true");
    expect(pltrPill).toHaveAttribute("data-move-tone", "gap");

    // 2. Universe ticker MSFT prefers live quote (+2.96% -> Gap +3.0%) over stale card snapshot (0.5%)
    cleanup();
    const Wrapper2 = await createIsolatedProvidersWrapper();
    render(<TickerBoard initialTicker="MSFT" />, { wrapper: Wrapper2 });
    const msftLivePill = await screen.findByTestId("ticker-hero-move-1d-pill");
    expect(msftLivePill).toHaveTextContent("Gap +3.0%");
    expect(msftLivePill).toHaveAttribute("data-gap", "true");

    // 3. Rejected quote API fails silently without console errors when card has no price_snapshot
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    try {
      cleanup();
      clearTickerHeroQuoteCache();
      setupDefaultBoardMocks(); // MSFT_CARDS has no price_snapshot
      fetchMarketQuotesMock.mockRejectedValueOnce(
        new Error("Market quotes endpoint unavailable"),
      );

      const Wrapper3 = await createIsolatedProvidersWrapper();
      render(<TickerBoard initialTicker="MSFT" />, { wrapper: Wrapper3 });
      await waitFor(() => {
        expect(fetchMarketQuotesMock).toHaveBeenCalledWith("us");
      });
      await screen.findByRole("button", { name: /^compare$/i });
      expect(
        screen.queryByTestId("ticker-hero-move-1d-pill"),
      ).not.toBeInTheDocument();
      expect(consoleErrorSpy).not.toHaveBeenCalled();

      // 4. Absent fetchMarketQuotes on a partial @/lib/api mock omits cleanly without errors
      cleanup();
      vi.resetModules();
      vi.doMock("@/lib/api", () => ({
        fetchAgents: fetchAgentsMock,
        fetchSignalCard: fetchSignalCardMock,
        fetchSignals: fetchSignalsMock,
        fetchRuns: fetchRunsMock,
        fetchRun: fetchRunMock,
        fetchMe: fetchMeMock,
        fetchMarkets: fetchMarketsMock,
        fetchMarketSectorCatalog: fetchMarketSectorCatalogMock,
        fetchModelCatalog: fetchModelCatalogMock,
        fetchVectorDbStats: fetchVectorDbStatsMock,
        fetchWatchlist: fetchWatchlistMock,
        addToWatchlist: vi.fn(),
        removeFromWatchlist: vi.fn(),
        createBatch: vi.fn(),
        fetchChiefVerdict: vi.fn(),
        triggerBoardRun: vi.fn(),
        triggerSectorSynthesis: vi.fn(),
      }));

      const { TickerBoard: IsolatedBoard } = await import(
        "@/components/TickerBoard"
      );
      const Wrapper4 = await createIsolatedProvidersWrapper();
      render(<IsolatedBoard initialTicker="MSFT" />, { wrapper: Wrapper4 });
      await screen.findByRole("button", { name: /^compare$/i });
      expect(
        screen.queryByTestId("ticker-hero-move-1d-pill"),
      ).not.toBeInTheDocument();
      expect(consoleErrorSpy).not.toHaveBeenCalled();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});

// ── 10. Compare 1D/Gap Move Pills & 1-Click Log Plan (Cycle 67A) ─────────────

describe("TickerComparePanel Live 1D/Gap Move Pills & 1-Click Log Plan (Cycle 67A)", () => {
  const fetchSignalsMock = vi.fn();
  const fetchSignalCardMock = vi.fn();
  const fetchMarketCatalystsMock = vi.fn();
  const fetchMarketQuotesMock = vi.fn();

  async function createIsolatedCompareWrapper() {
    const { MarketProvider: FreshMarketProvider } = await import(
      "@/lib/market-context"
    );
    const { OvernightProvider: FreshOvernightProvider } = await import(
      "@/components/overnight/OvernightContext"
    );
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return function IsolatedCompareWrapper({
      children,
    }: {
      children: React.ReactNode;
    }) {
      return (
        <QueryClientProvider client={qc}>
          <FreshMarketProvider>
            <FreshOvernightProvider>{children}</FreshOvernightProvider>
          </FreshMarketProvider>
        </QueryClientProvider>
      );
    };
  }

  const MSFT_COMPARE_CARDS: SignalCard[] = [
    makeCard({
      id: 9801,
      ticker: "MSFT",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.92,
      price_snapshot: [{ ticker: "MSFT", price: 432.1, currency: "USD" }],
      technical_snapshot: [
        {
          ticker: "MSFT",
          support_level: 418.0,
          resistance_level: 460.0,
        },
      ],
    }),
    makeCard({
      id: 9802,
      ticker: "MSFT",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.88,
    }),
  ];

  const NVDA_LOG_CARDS: SignalCard[] = [
    makeCard({
      id: 9811,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.9,
      price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
      technical_snapshot: [
        {
          ticker: "NVDA",
          sma_20: 192.5,
          support_level: 190.0,
          resistance_level: 212.4,
        },
      ],
    }),
    makeCard({
      id: 9812,
      ticker: "NVDA",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.86,
    }),
  ];

  const TENCENT_LOG_CARDS: SignalCard[] = [
    makeCard({
      id: 9821,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.82,
      price_snapshot: [{ ticker: "0700.HK", price: 485.6, currency: "HKD" }],
      technical_snapshot: [
        {
          ticker: "0700.HK",
          support_level: 465.0,
          resistance_level: 515.0,
        },
      ],
    }),
    makeCard({
      id: 9822,
      ticker: "0700.HK",
      agent_id: 2,
      signal: "NEUTRAL",
      conviction: 3,
      confidence: 0.76,
    }),
  ];

  beforeEach(() => {
    vi.resetModules();
    fetchSignalsMock.mockReset();
    fetchSignalCardMock.mockReset();
    fetchMarketCatalystsMock.mockReset();
    fetchMarketQuotesMock.mockReset();

    vi.doMock("@/lib/api", () => ({
      fetchSignals: fetchSignalsMock,
      fetchSignalCard: fetchSignalCardMock,
      fetchMarketCatalysts: fetchMarketCatalystsMock,
      fetchMarketQuotes: fetchMarketQuotesMock,
    }));
  });

  afterEach(async () => {
    cleanup();
    vi.useRealTimers();
    try {
      const mod = await import("@/components/TickerComparePanel");
      mod.clearCompareQuoteCache();
      mod.clearCompareCatalystCache();
    } catch {
      /* ignore */
    }
    try {
      const journal = await import("@/lib/trade-journal-store");
      journal.clearTradeJournal();
    } catch {
      /* ignore */
    }
    vi.doUnmock("@/lib/api");
    vi.resetModules();
  });

  it("renders amber Gap +3.0% and calm 1D -0.3% move pills across US + HKEX dual-market pairs, caches per market, falls back to newest card snapshot only when absent, and omits silently on rejection", async () => {
    const PLTR_FALLBACK_CARDS: SignalCard[] = [
      makeCard({
        id: 9831,
        ticker: "PLTR",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.84,
        created_at: "2026-06-10T10:00:00Z",
        price_snapshot: [{ ticker: "PLTR", price: 40.0, change_1d_pct: 0.5 }],
      }),
      makeCard({
        id: 9832,
        ticker: "PLTR",
        agent_id: 2,
        signal: "BEARISH",
        conviction: 4,
        confidence: 0.86,
        created_at: "2026-06-15T10:00:00Z",
        price_snapshot: [{ ticker: "PLTR", price: 42.5, change_1d_pct: -2.95 }],
      }),
    ];

    const MSFT_WITH_STALE_SNAPSHOT: SignalCard[] = [
      makeCard({
        ...MSFT_COMPARE_CARDS[0],
        price_snapshot: [
          { ticker: "MSFT", price: 432.1, currency: "USD", change_1d_pct: 0.5 },
        ],
      }),
      MSFT_COMPARE_CARDS[1],
    ];

    fetchSignalCardMock.mockResolvedValue(null);
    fetchSignalsMock.mockImplementation(async (params?: { ticker?: string }) => {
      const sym = params?.ticker?.trim().toUpperCase() ?? "";
      if (sym === "0700.HK") {
        return {
          items: TENCENT_LOG_CARDS,
          total: TENCENT_LOG_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      if (sym === "NVDA") {
        return {
          items: NVDA_LOG_CARDS,
          total: NVDA_LOG_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      if (sym === "PLTR") {
        return {
          items: PLTR_FALLBACK_CARDS,
          total: PLTR_FALLBACK_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });

    fetchMarketCatalystsMock.mockResolvedValue({
      as_of: "2026-12-20T12:00:00Z",
      items: [
        {
          ticker: "MSFT",
          earnings_date: "2026-12-25",
          days_to_earnings: 5,
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
        {
          ticker: "0700.HK",
          earnings_date: "2027-01-27",
          days_to_earnings: 38,
          is_earnings_estimate: true,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "clear",
        },
      ],
    });

    fetchMarketQuotesMock.mockImplementation(async (market: string) => {
      if (market === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1766232000,
          count: 1,
          rows: [
            {
              ticker: "0700.HK",
              sectors: ["hk_tech"],
              price: 485.6,
              change_1d_pct: -0.3,
              change_1w_pct: 1.1,
              volume: 12000000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "United States", currency: "USD" },
        scanned_at: 1766232000,
        count: 2,
        rows: [
          {
            ticker: "MSFT",
            sectors: ["us_technology"],
            price: 432.1,
            change_1d_pct: 2.96,
            change_1w_pct: 4.1,
            volume: 21000000,
            error: null,
          },
          {
            ticker: "NVDA",
            sectors: ["us_technology"],
            price: 196.4,
            change_1d_pct: 1.4,
            change_1w_pct: 2.2,
            volume: 42000000,
            error: null,
          },
        ],
      };
    });

    const {
      TickerComparePanel,
      buildCompareMove1dPill,
      clearCompareQuoteCache,
    } = await import("@/components/TickerComparePanel");
    clearCompareQuoteCache();

    // Pure symmetric 1-decimal ±3.0% parity check
    expect(buildCompareMove1dPill(2.96)).toMatchObject({
      roundedPct: 3,
      isGap: true,
      tone: "gap",
      label: "Gap +3.0%",
    });
    expect(buildCompareMove1dPill(-2.95)).toMatchObject({
      roundedPct: -3,
      isGap: true,
      tone: "gap",
      label: "Gap -3.0%",
    });
    expect(buildCompareMove1dPill(-0.3)).toMatchObject({
      roundedPct: -0.3,
      isGap: false,
      tone: "down",
      label: "1D -0.3%",
    });
    expect(buildCompareMove1dPill(-0.01)).toMatchObject({
      roundedPct: 0,
      isGap: false,
      tone: "flat",
      label: "1D 0.0%",
    });
    expect(buildCompareMove1dPill(null)).toBeNull();
    expect(buildCompareMove1dPill(Number.NaN)).toBeNull();

    // 1. Dual-market MSFT (US, live +2.96% beats stale 0.5% snapshot -> Gap +3.0%) vs 0700.HK (HKEX, live -0.3% -> 1D -0.3%)
    const Wrapper1 = await createIsolatedCompareWrapper();
    render(
      <TickerComparePanel
        primaryTicker="MSFT"
        primaryCards={MSFT_WITH_STALE_SNAPSHOT}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper1 },
    );

    const primaryMove = await screen.findByTestId("compare-move-1d-primary");
    const peerMove = await screen.findByTestId("compare-move-1d-peer");

    // Primary: amber Gap +3.0% right beside catalyst and min-ticket
    expect(primaryMove).toHaveTextContent("Gap +3.0%");
    expect(primaryMove).toHaveAttribute("data-gap", "true");
    expect(primaryMove).toHaveAttribute("data-move-tone", "gap");
    expect(primaryMove).toHaveAttribute(
      "title",
      "Overnight gap +3.0% (>=3.0% threshold)",
    );
    expect(primaryMove.className).toContain("border-amber-300");
    expect(primaryMove.className).toContain("bg-amber-50");
    expect(primaryMove.className).toContain("text-amber-800");
    expect(primaryMove.className).toContain("dark:border-amber-700");
    expect(primaryMove.className).toContain("dark:bg-[#241d0c]");
    expect(primaryMove.className).toContain("dark:text-amber-200");
    expect(primaryMove.className).toContain("min-w-0");
    expect(primaryMove.className).toContain("max-w-full");
    expect(primaryMove.className).toContain("shrink-0");
    expect(primaryMove.className).toContain("whitespace-nowrap");
    expect(primaryMove.className).toContain("tabular-nums");

    const msftCatalyst = await screen.findByTestId("compare-catalyst-MSFT");
    const msftMinTicket = screen.getByTestId("compare-min-ticket-MSFT");
    expect(primaryMove.parentElement).toBe(msftCatalyst.parentElement);
    expect(primaryMove.parentElement).toBe(msftMinTicket.parentElement);

    // Peer: calm neutral surface 1D -0.3% right beside HK catalyst & min-ticket
    expect(peerMove).toHaveTextContent("1D -0.3%");
    expect(peerMove).toHaveAttribute("data-gap", "false");
    expect(peerMove).toHaveAttribute("data-move-tone", "down");
    expect(peerMove).toHaveAttribute("title", "1-day move -0.3%");
    expect(peerMove.className).toContain("border-[var(--al-outline)]");
    expect(peerMove.className).toContain("bg-[var(--al-surface-card)]");
    expect(peerMove.style.color).toBe("var(--al-red-fg)");

    const hkCatalyst = await screen.findByTestId("compare-catalyst-0700.HK");
    const hkMinTicket = screen.getByTestId("compare-min-ticket-0700.HK");
    expect(peerMove.parentElement).toBe(hkCatalyst.parentElement);
    expect(peerMove.parentElement).toBe(hkMinTicket.parentElement);

    expect(fetchMarketQuotesMock).toHaveBeenCalledTimes(2);
    expect(fetchMarketQuotesMock).toHaveBeenCalledWith("us");
    expect(fetchMarketQuotesMock).toHaveBeenCalledWith("hk");

    // 2. Switch peer to NVDA (US) -> hits cached "us" market quotes with zero new API calls
    fireEvent.click(screen.getByRole("button", { name: "NVDA" }));
    await waitFor(() => {
      const nvdaMove = screen.getByTestId("compare-move-1d-peer");
      expect(nvdaMove).toHaveTextContent("1D +1.4%");
      expect(nvdaMove).toHaveAttribute("data-gap", "false");
      expect(nvdaMove).toHaveAttribute("data-move-tone", "up");
      expect(nvdaMove.style.color).toBe("var(--al-green-fg)");
    });
    expect(fetchMarketQuotesMock).toHaveBeenCalledTimes(2);

    // 3. Custom peer PLTR (not in live US quote board) falls back to newest card price_snapshot (-2.95% -> Gap -3.0%)
    const customInput = screen.getByLabelText(/custom peer ticker/i);
    fireEvent.change(customInput, { target: { value: "PLTR" } });
    fireEvent.submit(customInput.closest("form")!);

    await waitFor(() => {
      const pltrMove = screen.getByTestId("compare-move-1d-peer");
      expect(pltrMove).toHaveTextContent("Gap -3.0%");
      expect(pltrMove).toHaveAttribute("data-gap", "true");
      expect(pltrMove).toHaveAttribute("data-move-tone", "gap");
    });
    expect(fetchMarketQuotesMock).toHaveBeenCalledTimes(2);

    // 4. Rejection fails silently with zero console errors and omits pills when cards lack snapshot change_1d_pct
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    try {
      cleanup();
      clearCompareQuoteCache();
      fetchMarketQuotesMock.mockRejectedValue(
        new Error("Market quotes temporarily offline"),
      );

      const Wrapper2 = await createIsolatedCompareWrapper();
      render(
        <TickerComparePanel
          primaryTicker="MSFT"
          primaryCards={MSFT_COMPARE_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper2 },
      );

      await waitFor(() => {
        expect(
          within(screen.getByTestId("compare-col-peer")).getByText(
            "Tencent 騰訊",
          ),
        ).toBeInTheDocument();
      });
      await waitFor(() => {
        expect(fetchMarketQuotesMock).toHaveBeenCalledTimes(4);
      });
      expect(
        screen.queryByTestId("compare-move-1d-primary"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("compare-move-1d-peer"),
      ).not.toBeInTheDocument();
      expect(consoleErrorSpy).not.toHaveBeenCalled();

      // 5. Absent fetchMarketQuotes on a partial @/lib/api mock omits cleanly without throwing or console errors
      cleanup();
      vi.resetModules();
      vi.doMock("@/lib/api", () => ({
        fetchSignals: fetchSignalsMock,
        fetchSignalCard: fetchSignalCardMock,
      }));
      const { TickerComparePanel: IsolatedPanel } = await import(
        "@/components/TickerComparePanel"
      );
      const Wrapper3 = await createIsolatedCompareWrapper();
      render(
        <IsolatedPanel
          primaryTicker="MSFT"
          primaryCards={MSFT_COMPARE_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper3 },
      );
      await waitFor(() => {
        expect(
          within(screen.getByTestId("compare-col-peer")).getByText(
            "Tencent 騰訊",
          ),
        ).toBeInTheDocument();
      });
      expect(
        screen.queryByTestId("compare-move-1d-primary"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("compare-move-1d-peer"),
      ).not.toBeInTheDocument();
      expect(consoleErrorSpy).not.toHaveBeenCalled();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it("logs NVDA (USD integer shares) and 0700.HK (HKEX 100-share board lots) independently via compare-log-plan-primary/peer with per-leg emerald confirmation and unmount-safe timer cleanup", async () => {
    const journalStore = await import("@/lib/trade-journal-store");
    journalStore.clearTradeJournal();

    fetchSignalCardMock.mockResolvedValue(null);
    fetchSignalsMock.mockImplementation(async (params?: { ticker?: string }) => {
      if (params?.ticker === "0700.HK") {
        return {
          items: TENCENT_LOG_CARDS,
          total: TENCENT_LOG_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });

    const { TickerComparePanel } = await import(
      "@/components/TickerComparePanel"
    );
    const Wrapper = await createIsolatedCompareWrapper();
    const { unmount } = render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_LOG_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const peerBtn = await screen.findByTestId("compare-log-plan-peer");
    const primaryBtn = screen.getByTestId("compare-log-plan-primary");
    const primaryArmBtn = screen.getByTestId("compare-arm-alerts-primary");
    const peerArmBtn = screen.getByTestId("compare-arm-alerts-peer");

    // Placed cleanly beside Arm Alerts inside each leg's wrapping header action bar with print/mobile safety
    expect(primaryBtn.parentElement).toBe(primaryArmBtn.parentElement);
    expect(peerBtn.parentElement).toBe(peerArmBtn.parentElement);
    for (const btn of [primaryBtn, peerBtn]) {
      expect(btn).toHaveTextContent("Log Plan");
      expect(btn).toHaveAttribute("data-logged", "false");
      expect(btn).toHaveAttribute("data-in-journal", "false");
      expect(btn).not.toBeDisabled();
      expect(btn.className).toContain("al-chip-btn");
      expect(btn.className).toContain("min-w-0");
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).toContain("shrink-0");
      expect(btn.className).toContain("whitespace-nowrap");
      expect(btn.className).toContain("print:hidden");
    }

    vi.useFakeTimers();
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    try {
      // 1. Click Primary (NVDA -> USD integer shares, 39 sh at $196.40 / stop $190.00 / target $212.40)
      fireEvent.click(primaryBtn);

      expect(primaryBtn).toHaveTextContent("✓ Logged");
      expect(primaryBtn).toHaveAttribute("data-logged", "true");
      expect(primaryBtn).toHaveAttribute("data-in-journal", "true");
      expect(primaryBtn).toBeDisabled();
      expect(primaryBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(primaryBtn.style.color).toBe("var(--al-green-fg)");

      // Peer leg stays completely unaffected
      expect(peerBtn).toHaveTextContent("Log Plan");
      expect(peerBtn).toHaveAttribute("data-logged", "false");
      expect(peerBtn).toHaveAttribute("data-in-journal", "false");
      expect(peerBtn).not.toBeDisabled();

      const afterNvda = journalStore.readTradeJournal();
      expect(afterNvda).toHaveLength(1);
      expect(afterNvda[0]).toMatchObject({
        ticker: "NVDA",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 196.4,
        stopPrice: 190,
        targetPrice: 212.4,
        plannedRr: 2.5,
        shares: 39,
        lots: null,
        lotSize: null,
        notional: 7659.6,
        riskAmount: 249.6,
        riskPct: 1,
        status: "planned",
      });

      // 2. Click Peer (0700.HK -> authentic HKEX 100-share board-lot multiple at HK$485.60 / stop HK$465.00 / target HK$515.00)
      fireEvent.click(peerBtn);

      expect(peerBtn).toHaveTextContent("✓ Logged");
      expect(peerBtn).toHaveAttribute("data-logged", "true");
      expect(peerBtn).toHaveAttribute("data-in-journal", "true");
      expect(peerBtn).toBeDisabled();
      expect(peerBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(peerBtn.style.color).toBe("var(--al-green-fg)");

      const afterBoth = journalStore.readTradeJournal();
      expect(afterBoth).toHaveLength(2);
      const hkEntry = afterBoth.find((e) => e.ticker === "0700.HK");
      expect(hkEntry).toMatchObject({
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        entryPrice: 485.6,
        stopPrice: 465,
        targetPrice: 515,
        plannedRr: 1.43,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 48560,
        riskAmount: 2060,
        riskPct: 1,
        status: "planned",
      });
      expect(hkEntry!.shares % 100).toBe(0);

      // 3. After 2500ms confirmation, both buttons re-enable and transition smoothly to warm-gold In Journal
      act(() => {
        vi.advanceTimersByTime(2500);
      });

      for (const btn of [primaryBtn, peerBtn]) {
        expect(btn).toHaveTextContent("In Journal");
        expect(btn).toHaveAttribute("data-logged", "false");
        expect(btn).toHaveAttribute("data-in-journal", "true");
        expect(btn).not.toBeDisabled();
        expect(btn.style.backgroundColor).toBe("var(--al-gold-container)");
        expect(btn.style.color).toBe("var(--al-on-surface)");
      }

      // 4. Unmounting mid-confirmation cleans up per-leg timers safely with zero errors
      fireEvent.click(primaryBtn);
      expect(primaryBtn).toHaveAttribute("data-logged", "true");
      unmount();
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(consoleErrorSpy).not.toHaveBeenCalled();
    } finally {
      consoleErrorSpy.mockRestore();
      vi.useRealTimers();
    }
  });

  it("shows subtle warm-gold In Journal on pre-existing active plans, ignores closed outcomes, respects saved sizer prefs, and omits cleanly when loading or levels are unavailable", async () => {
    const journalStore = await import("@/lib/trade-journal-store");
    journalStore.clearTradeJournal();

    // Seed custom trade sizer prefs (USD $50,000 @ 2% risk -> $1,000 max risk -> 156 sh NVDA)
    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 50_000, accountHkd: 500_000, riskPct: 2 }),
    );

    // Pre-existing active "open" plan on NVDA -> should render "In Journal"
    journalStore.addTradeJournalEntry({
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 192.0,
      stopPrice: 185.0,
      targetPrice: 210.0,
      plannedRr: 2.57,
      shares: 25,
      notional: 4800,
      riskAmount: 175,
      riskPct: 1,
      status: "open",
    });

    // Closed "hit_target" entry ONLY on 0700.HK -> should NOT trigger "In Journal"
    journalStore.addTradeJournalEntry({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 450.0,
      stopPrice: 430.0,
      targetPrice: 490.0,
      plannedRr: 2.0,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 45000,
      riskAmount: 2000,
      riskPct: 1,
      status: "hit_target",
    });

    fetchSignalCardMock.mockResolvedValue(null);
    fetchSignalsMock.mockImplementation(async (params?: { ticker?: string }) => {
      if (params?.ticker === "0700.HK") {
        return {
          items: TENCENT_LOG_CARDS,
          total: TENCENT_LOG_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      if (params?.ticker === "MSFT") {
        return {
          items: MSFT_CARDS, // zero extractable price levels
          total: MSFT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });

    const { TickerComparePanel } = await import(
      "@/components/TickerComparePanel"
    );
    const Wrapper = await createIsolatedCompareWrapper();

    // 1. Primary loading -> omits compare-log-plan-primary cleanly
    const { rerender } = render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_LOG_CARDS}
        primaryLoading={true}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const peerBtn = await screen.findByTestId("compare-log-plan-peer");
    expect(
      screen.queryByTestId("compare-log-plan-primary"),
    ).not.toBeInTheDocument();
    expect(peerBtn).toHaveTextContent("Log Plan");
    expect(peerBtn).toHaveAttribute("data-in-journal", "false");

    // 2. Primary loaded -> NVDA surfaces subtle warm-gold "In Journal" and respects custom $50k / 2% sizer prefs
    rerender(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_LOG_CARDS}
        primaryLoading={false}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const primaryBtn = screen.getByTestId("compare-log-plan-primary");
    expect(primaryBtn).toHaveTextContent("In Journal");
    expect(primaryBtn).toHaveAttribute("data-in-journal", "true");
    expect(primaryBtn).toHaveAttribute("data-logged", "false");
    expect(primaryBtn.style.backgroundColor).toBe("var(--al-gold-container)");
    expect(primaryBtn.style.color).toBe("var(--al-on-surface)");

    // Clicking peer (0700.HK) logs using custom HK$500k @ 2% risk -> HK$10,000 max risk / HK$20.60 = 485 sh -> 4 lots (400 sh)
    fireEvent.click(peerBtn);
    const loggedHk = journalStore
      .readTradeJournal()
      .find((entry) => entry.ticker === "0700.HK" && entry.status === "planned");
    expect(loggedHk).toMatchObject({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      shares: 400,
      lots: 4,
      lotSize: 100,
      riskPct: 2,
      status: "planned",
    });

    // 3. Legs without valid stop/spot levels omit Log Plan cleanly (both zero-level and spot-only without stop)
    const NVDA_NO_STOP_CARDS: SignalCard[] = [
      makeCard({
        id: 9851,
        ticker: "NVDA",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.85,
        price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
        technical_snapshot: [{ ticker: "NVDA", resistance_level: 212.4 }],
      }),
    ];

    rerender(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_NO_STOP_CARDS}
        primaryLoading={false}
        agents={CORE_AGENTS}
        initialPeerTicker="MSFT"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(
        within(screen.getByTestId("compare-col-peer")).getByText("Microsoft"),
      ).toBeInTheDocument();
      expect(fetchSignalCardMock).toHaveBeenCalledWith(9851);
      expect(fetchSignalCardMock).toHaveBeenCalledWith(301);
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(
      screen.queryByTestId("compare-log-plan-primary"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("compare-log-plan-peer"),
    ).not.toBeInTheDocument();
  });
});

// ── 11. Shareable 1200×630 Compare PNG Card + Specular & Tactile Craft (Cycle 76C) ─

describe("TickerComparePanel Share Compare PNG Card, Magnetic Hover & Opt-In Audio (Cycle 76C)", () => {
  const fetchSignalsMock = vi.fn();
  const fetchSignalCardMock = vi.fn();
  const fetchMarketCatalystsMock = vi.fn();
  const fetchMarketQuotesMock = vi.fn();

  async function createIsolatedCompareWrapper() {
    const { MarketProvider: FreshMarketProvider } = await import(
      "@/lib/market-context"
    );
    const { OvernightProvider: FreshOvernightProvider } = await import(
      "@/components/overnight/OvernightContext"
    );
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return function IsolatedCompareWrapper({
      children,
    }: {
      children: React.ReactNode;
    }) {
      return (
        <QueryClientProvider client={qc}>
          <FreshMarketProvider>
            <FreshOvernightProvider>{children}</FreshOvernightProvider>
          </FreshMarketProvider>
        </QueryClientProvider>
      );
    };
  }

  beforeEach(() => {
    vi.resetModules();
    fetchSignalsMock.mockReset();
    fetchSignalCardMock.mockReset();
    fetchMarketCatalystsMock.mockReset();
    fetchMarketQuotesMock.mockReset();
    vi.doMock("@/lib/api", () => ({
      fetchSignals: fetchSignalsMock,
      fetchSignalCard: fetchSignalCardMock,
      fetchMarketCatalysts: fetchMarketCatalystsMock,
      fetchMarketQuotes: fetchMarketQuotesMock,
    }));
  });

  afterEach(() => {
    vi.doUnmock("@/lib/api");
    vi.resetModules();
  });

  it("renders compare-share-card-btn (print:hidden) when both legs have data, downloads PNG/SVG with 2s emerald ✓ Saved PNG & playDeskSound('tick'), and hides when incomplete", async () => {
    const deskAudio = await import("@/lib/desk-audio");
    const playSoundSpy = vi.spyOn(deskAudio, "playDeskSound");

    fetchSignalCardMock.mockResolvedValue(null);
    fetchMarketCatalystsMock.mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [],
    });
    fetchMarketQuotesMock.mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: 1766448000,
      count: 0,
      rows: [],
    });
    fetchSignalsMock.mockImplementation(async (params?: { ticker?: string }) => {
      if (params?.ticker === "0700.HK") {
        return {
          items: TENCENT_CARDS,
          total: TENCENT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });

    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-compare-panel-svg");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const clickedDownloads: string[] = [];
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        clickedDownloads.push(this.download);
      });
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );
      const Wrapper = await createIsolatedCompareWrapper();

      // 1. Primary loading -> omits compare-share-card-btn cleanly
      const { rerender, unmount } = render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          primaryLoading={true}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      expect(
        await within(screen.getByTestId("compare-col-peer")).findByText(
          "Tencent 騰訊",
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId("compare-share-card-btn"),
      ).not.toBeInTheDocument();

      // 2. Both legs loaded -> renders compare-share-card-btn inside compare-header-actions with print:hidden
      rerender(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          primaryLoading={false}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      const shareBtn = await screen.findByTestId("compare-share-card-btn");
      const headerActions = screen.getByTestId("compare-header-actions");
      expect(within(headerActions).getByTestId("compare-share-card-btn")).toBe(
        shareBtn,
      );
      expect(shareBtn).toHaveTextContent("Share Compare");
      expect(shareBtn.className).toContain("al-chip-btn");
      expect(shareBtn.className).toContain("print:hidden");
      expect(shareBtn.className).toContain("max-w-full");

      vi.useFakeTimers();

      // 3. Click Share Compare -> plays tick sound, triggers download, flips to emerald ✓ Saved PNG for 2s
      await act(async () => {
        fireEvent.click(shareBtn);
      });

      expect(playSoundSpy).toHaveBeenCalledWith("tick");
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(clickedDownloads[0]).toMatch(
        /^marketpulse-compare-NVDA-vs-0700-HK-\d{4}-\d{2}-\d{2}\.svg$/,
      );
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");
      expect(shareBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(shareBtn.style.color).toBe("var(--al-green-fg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(shareBtn).toHaveTextContent("Share Compare");
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith(
        "blob:mock-compare-panel-svg",
      );

      // 4. Unmounting mid-confirmation cleans up timer safely with zero console errors
      await act(async () => {
        fireEvent.click(shareBtn);
      });
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(consoleErrorSpy).not.toHaveBeenCalled();

      // 5. Missing peer cards -> omits compare-share-card-btn cleanly
      vi.useRealTimers();
      const Wrapper2 = await createIsolatedCompareWrapper();
      render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="TSLA"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper2 },
      );
      expect(
        await screen.findByRole("link", { name: /run board on TSLA/i }),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId("compare-share-card-btn"),
      ).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
      consoleErrorSpy.mockRestore();
      getContextSpy.mockRestore();
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
      playSoundSpy.mockRestore();
    }
  });

  it("applies .al-magnetic-card specular craft on both solid opaque comparison columns (zero al-glass) and wires opt-in playDeskSound('tick') on Swap and peer chip switches", async () => {
    const deskAudio = await import("@/lib/desk-audio");
    const playSoundSpy = vi.spyOn(deskAudio, "playDeskSound");

    fetchSignalCardMock.mockResolvedValue(null);
    fetchMarketCatalystsMock.mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [],
    });
    fetchMarketQuotesMock.mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: 1766448000,
      count: 0,
      rows: [],
    });
    fetchSignalsMock.mockImplementation(async (params?: { ticker?: string }) => {
      if (params?.ticker === "0700.HK") {
        return {
          items: TENCENT_CARDS,
          total: TENCENT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      if (params?.ticker === "MSFT") {
        return {
          items: MSFT_CARDS,
          total: MSFT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });

    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(0);
        return 1;
      });
    const onSwapPrimary = vi.fn();

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );
      const Wrapper = await createIsolatedCompareWrapper();

      render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={onSwapPrimary}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      const panel = screen.getByTestId("ticker-compare-panel");
      expect(panel.className).not.toContain("al-glass");
      expect(panel.innerHTML).not.toContain("al-glass");
      expect(panel.className).toContain("min-w-0");
      expect(panel.className).toContain("max-w-full");
      expect(panel.className).toContain("overflow-hidden");

      const primaryCol = screen.getByTestId("compare-col-primary");
      const peerCol = screen.getByTestId("compare-col-peer");
      expect(
        await within(peerCol).findByText("Tencent 騰訊"),
      ).toBeInTheDocument();

      // Both side-by-side cards carry .al-magnetic-card + solid opaque surface + --mx/--my specular pointer tracking
      for (const col of [primaryCol, peerCol]) {
        expect(col).toHaveClass("al-magnetic-card");
        expect(col.className).toContain("bg-[var(--al-surface-elevated)]");
        expect(col.className).not.toContain("bg-[var(--al-surface-elevated)]/90");
        expect(col.className).not.toContain("al-glass");

        vi.spyOn(col, "getBoundingClientRect").mockReturnValue({
          left: 20,
          top: 40,
          right: 420,
          bottom: 440,
          width: 400,
          height: 400,
          x: 20,
          y: 40,
          toJSON: () => ({}),
        });
        fireEvent.mouseMove(col, { clientX: 140, clientY: 110 });
        expect(col.style.getPropertyValue("--mx")).toBe("120px");
        expect(col.style.getPropertyValue("--my")).toBe("70px");
      }

      // Opt-in sound on Swap button
      fireEvent.click(screen.getByRole("button", { name: /swap/i }));
      expect(onSwapPrimary).toHaveBeenCalledWith("0700.HK");
      expect(playSoundSpy).toHaveBeenCalledWith("tick");

      playSoundSpy.mockClear();

      // Opt-in sound on peer chip switch (0700.HK -> MSFT)
      fireEvent.click(screen.getByRole("button", { name: "MSFT" }));
      expect(playSoundSpy).toHaveBeenCalledWith("tick");
      expect(
        await within(peerCol).findByText("Microsoft"),
      ).toBeInTheDocument();

      // Clicking already-active peer chip does not re-fire tick
      playSoundSpy.mockClear();
      fireEvent.click(screen.getByRole("button", { name: "MSFT" }));
      expect(playSoundSpy).not.toHaveBeenCalled();
    } finally {
      rafSpy.mockRestore();
      playSoundSpy.mockRestore();
    }
  });
});

// ── 12. Portfolio, Pin & Private-Note Awareness on Compare Legs (Cycle 93A) ──

describe("TickerComparePanel Portfolio, Pin & Private-Note Awareness (Cycle 93A)", () => {
  const fetchSignalsMock = vi.fn();
  const fetchSignalCardMock = vi.fn();
  const fetchMarketCatalystsMock = vi.fn();
  const fetchMarketQuotesMock = vi.fn();

  async function createIsolatedCompareWrapper() {
    const { MarketProvider: FreshMarketProvider } = await import(
      "@/lib/market-context"
    );
    const { OvernightProvider: FreshOvernightProvider } = await import(
      "@/components/overnight/OvernightContext"
    );
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return function IsolatedCompareWrapper({
      children,
    }: {
      children: React.ReactNode;
    }) {
      return (
        <QueryClientProvider client={qc}>
          <FreshMarketProvider>
            <FreshOvernightProvider>{children}</FreshOvernightProvider>
          </FreshMarketProvider>
        </QueryClientProvider>
      );
    };
  }

  beforeEach(() => {
    vi.resetModules();
    window.localStorage.clear();
    fetchSignalsMock.mockReset();
    fetchSignalCardMock.mockReset();
    fetchMarketCatalystsMock.mockReset();
    fetchMarketQuotesMock.mockReset();
    fetchSignalCardMock.mockResolvedValue(null);
    fetchMarketCatalystsMock.mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [],
    });
    fetchMarketQuotesMock.mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: 1766448000,
      count: 0,
      rows: [],
    });
    fetchSignalsMock.mockImplementation(async (params?: { ticker?: string }) => {
      if (params?.ticker === "0700.HK") {
        return {
          items: TENCENT_CARDS,
          total: TENCENT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      if (params?.ticker === "MSFT") {
        return {
          items: MSFT_CARDS,
          total: MSFT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });
    vi.doMock("@/lib/api", () => ({
      fetchSignals: fetchSignalsMock,
      fetchSignalCard: fetchSignalCardMock,
      fetchMarketCatalysts: fetchMarketCatalystsMock,
      fetchMarketQuotes: fetchMarketQuotesMock,
    }));
  });

  afterEach(() => {
    vi.doUnmock("@/lib/api");
    vi.resetModules();
  });

  it("toggles compare-pin-btn live on both US (NVDA) and HKEX (0700.HK) legs, syncs pinned-tickers-store, plays playDeskSound('tick'), respects print:hidden, and has zero nested a button", async () => {
    const deskAudio = await import("@/lib/desk-audio");
    const pinnedStore = await import("@/lib/pinned-tickers-store");
    pinnedStore.clearPinnedTickers();
    const playSoundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );
      const Wrapper = await createIsolatedCompareWrapper();

      const { container } = render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      expect(
        await within(screen.getByTestId("compare-col-peer")).findByText(
          "Tencent 騰訊",
        ),
      ).toBeInTheDocument();

      const nvdaPinBtn = screen.getByTestId("compare-pin-btn-NVDA");
      const hkPinBtn = screen.getByTestId("compare-pin-btn-0700.HK");

      // Unpinned initial state + mobile/print invariants + zero nested <button> inside <a>
      for (const [btn, sym] of [
        [nvdaPinBtn, "NVDA"],
        [hkPinBtn, "0700.HK"],
      ] as const) {
        expect(btn).toHaveAttribute("aria-pressed", "false");
        expect(btn).toHaveAttribute("aria-label", `Pin ${sym} to Pinned Ideas`);
        expect(btn).toHaveTextContent("Pin");
        expect(btn).not.toHaveTextContent("Pinned");
        expect(btn.className).toContain("print:hidden");
        expect(btn.className).toContain("shrink-0");
        expect(btn.className).toContain("whitespace-nowrap");
        expect(btn.closest("a")).toBeNull();
        const starSvg = btn.querySelector("svg");
        expect(starSvg).not.toBeNull();
        expect(starSvg).toHaveAttribute("fill", "none");
      }
      expect(container.querySelector("a button")).toBeNull();

      // Click Pin on US leg (NVDA)
      fireEvent.click(nvdaPinBtn);
      expect(playSoundSpy).toHaveBeenCalledWith("tick");
      expect(nvdaPinBtn).toHaveAttribute("aria-pressed", "true");
      expect(nvdaPinBtn).toHaveAttribute(
        "aria-label",
        "Unpin NVDA from Pinned Ideas",
      );
      expect(nvdaPinBtn).toHaveTextContent("Pinned");
      expect(nvdaPinBtn.querySelector("svg")).toHaveAttribute(
        "fill",
        "currentColor",
      );
      expect(pinnedStore.readPinnedTickers()).toEqual(["NVDA"]);
      expect(hkPinBtn).toHaveAttribute("aria-pressed", "false");

      // Click Pin on HKEX leg (0700.HK)
      playSoundSpy.mockClear();
      fireEvent.click(hkPinBtn);
      expect(playSoundSpy).toHaveBeenCalledWith("tick");
      expect(hkPinBtn).toHaveAttribute("aria-pressed", "true");
      expect(hkPinBtn).toHaveAttribute(
        "aria-label",
        "Unpin 0700.HK from Pinned Ideas",
      );
      expect(hkPinBtn).toHaveTextContent("Pinned");
      expect(hkPinBtn.querySelector("svg")).toHaveAttribute(
        "fill",
        "currentColor",
      );
      expect(pinnedStore.readPinnedTickers()).toEqual(["0700.HK", "NVDA"]);

      // Click Unpin on NVDA -> only 0700.HK remains pinned
      playSoundSpy.mockClear();
      fireEvent.click(nvdaPinBtn);
      expect(playSoundSpy).toHaveBeenCalledWith("tick");
      expect(nvdaPinBtn).toHaveAttribute("aria-pressed", "false");
      expect(nvdaPinBtn).toHaveTextContent("Pin");
      expect(pinnedStore.readPinnedTickers()).toEqual(["0700.HK"]);

      // External store sync updates compare leg live
      act(() => {
        pinnedStore.togglePinnedTicker("0700.HK");
      });
      expect(hkPinBtn).toHaveAttribute("aria-pressed", "false");
      expect(hkPinBtn).toHaveTextContent("Pin");
    } finally {
      playSoundSpy.mockRestore();
      pinnedStore.clearPinnedTickers();
    }
  });

  it("renders compare-in-book pill live for owned US and HKEX holdings (including 700.hk -> 0700.HK normalization) and hides cleanly when portfolio is empty", async () => {
    const portfolioStore = await import("@/lib/portfolio-store");
    portfolioStore.clearPortfolioState();

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );
      const Wrapper = await createIsolatedCompareWrapper();

      const { container } = render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      expect(
        await within(screen.getByTestId("compare-col-peer")).findByText(
          "Tencent 騰訊",
        ),
      ).toBeInTheDocument();

      // Empty portfolio -> both In Book pills strictly hidden
      expect(
        screen.queryByTestId("compare-in-book-NVDA"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("compare-in-book-0700.HK"),
      ).not.toBeInTheDocument();

      // Add US holding (NVDA) and unpadded lowercase HKEX holding (700.hk -> should match 0700.HK leg!)
      act(() => {
        portfolioStore.upsertPortfolioHolding({
          ticker: "nvda",
          shares: 15,
          avgCost: 136.5,
        });
        portfolioStore.upsertPortfolioHolding({
          ticker: "700.hk",
          shares: 200,
          avgCost: 352.0,
        });
      });

      const nvdaInBook = await screen.findByTestId("compare-in-book-NVDA");
      const hkInBook = await screen.findByTestId("compare-in-book-0700.HK");

      expect(nvdaInBook).toHaveTextContent("In Book · 15 sh");
      expect(hkInBook).toHaveTextContent("In Book · 200 sh");
      expect(nvdaInBook).toHaveAttribute("href", "/portfolio");
      expect(hkInBook).toHaveAttribute("href", "/portfolio");

      for (const pill of [nvdaInBook, hkInBook]) {
        expect(pill.className).toContain("shrink-0");
        expect(pill.className).toContain("whitespace-nowrap");
        expect(pill.className).toContain("bg-[#fef9eb]");
        expect(pill.className).toContain("dark:bg-[#241d0c]");
        expect(pill.className).not.toContain("al-glass");
      }
      expect(container.querySelector("a button")).toBeNull();
      expect(container.querySelector("button a")).toBeNull();

      // Clearing portfolio hides both pills live
      act(() => {
        portfolioStore.clearPortfolioState();
      });
      expect(
        screen.queryByTestId("compare-in-book-NVDA"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("compare-in-book-0700.HK"),
      ).not.toBeInTheDocument();
    } finally {
      portfolioStore.clearPortfolioState();
    }
  });

  it("renders compare-note private thesis snippets on either leg (with HKEX normalization, line-clamp-1, title, and zero al-glass) and hides when absent", async () => {
    const notesStore = await import("@/lib/ticker-notes-store");
    notesStore.clearTickerNotes();

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );
      const Wrapper = await createIsolatedCompareWrapper();

      const { container } = render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      expect(
        await within(screen.getByTestId("compare-col-peer")).findByText(
          "Tencent 騰訊",
        ),
      ).toBeInTheDocument();
      await waitFor(() => {
        expect(fetchMarketCatalystsMock).toHaveBeenCalled();
        expect(fetchMarketQuotesMock).toHaveBeenCalled();
      });

      // No saved notes -> strictly hidden on both legs
      expect(
        screen.queryByTestId("compare-note-NVDA"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("compare-note-0700.HK"),
      ).not.toBeInTheDocument();

      // Save notes for both NVDA and short-code 700.hk (normalized to 0700.HK)
      const nvdaThesis = "Wait for 20d SMA pullback before sizing into Blackwell ramp";
      const hkThesis = "Core WeChat Video Accounts compounder; hold through HKEX dip";
      act(() => {
        notesStore.saveTickerNote("nvda", nvdaThesis);
        notesStore.saveTickerNote("700.hk", hkThesis);
      });

      const nvdaNote = await screen.findByTestId("compare-note-NVDA");
      const hkNote = await screen.findByTestId("compare-note-0700.HK");

      expect(nvdaNote).toHaveAttribute("title", nvdaThesis);
      expect(nvdaNote).toHaveTextContent(`My note: ${nvdaThesis}`);
      expect(nvdaNote.querySelector("svg")).not.toBeNull();
      expect(nvdaNote.querySelector(".line-clamp-1")).not.toBeNull();
      expect(nvdaNote.className).toContain("bg-[#fef9eb]");
      expect(nvdaNote.className).toContain("dark:bg-[#241d0c]");

      expect(hkNote).toHaveAttribute("title", hkThesis);
      expect(hkNote).toHaveTextContent(`My note: ${hkThesis}`);
      expect(hkNote.querySelector("svg")).not.toBeNull();
      expect(hkNote.querySelector(".line-clamp-1")).not.toBeNull();

      // Zero .al-glass anywhere in the rendered panel
      expect(container.querySelector(".al-glass")).toBeNull();
      expect(
        screen.getByTestId("ticker-compare-panel").innerHTML,
      ).not.toContain("al-glass");

      // Removing a single leg's note hides only that leg's callout
      act(() => {
        notesStore.removeTickerNote("NVDA");
      });
      expect(
        screen.queryByTestId("compare-note-NVDA"),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("compare-note-0700.HK")).toBeInTheDocument();
    } finally {
      notesStore.clearTickerNotes();
    }
  });

  it("updates In Book, Pin, and Private Note context cleanly when switching peer chip from 0700.HK to MSFT", async () => {
    const portfolioStore = await import("@/lib/portfolio-store");
    const pinnedStore = await import("@/lib/pinned-tickers-store");
    const notesStore = await import("@/lib/ticker-notes-store");
    portfolioStore.clearPortfolioState();
    pinnedStore.clearPinnedTickers();
    notesStore.clearTickerNotes();

    portfolioStore.upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 10,
      avgCost: 438.0,
    });
    pinnedStore.togglePinnedTicker("MSFT");
    notesStore.saveTickerNote("MSFT", "Azure AI margin expansion anchor");

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );
      const Wrapper = await createIsolatedCompareWrapper();

      render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      expect(
        await within(screen.getByTestId("compare-col-peer")).findByText(
          "Tencent 騰訊",
        ),
      ).toBeInTheDocument();
      await waitFor(() => {
        expect(fetchMarketCatalystsMock).toHaveBeenCalled();
        expect(fetchMarketQuotesMock).toHaveBeenCalled();
      });
      expect(
        screen.queryByTestId("compare-in-book-0700.HK"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("compare-note-0700.HK"),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("compare-pin-btn-0700.HK")).toHaveAttribute(
        "aria-pressed",
        "false",
      );

      // Switch peer chip to MSFT -> MSFT's In Book, Pinned, and Private Note surface immediately
      fireEvent.click(screen.getByRole("button", { name: "MSFT" }));

      expect(
        await within(screen.getByTestId("compare-col-peer")).findByText(
          "Microsoft",
        ),
      ).toBeInTheDocument();
      await waitFor(() => {
        expect(fetchMarketCatalystsMock).toHaveBeenCalledWith(["MSFT"]);
      });
      expect(screen.getByTestId("compare-in-book-MSFT")).toHaveTextContent(
        "In Book · 10 sh",
      );
      expect(screen.getByTestId("compare-pin-btn-MSFT")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(screen.getByTestId("compare-pin-btn-MSFT")).toHaveTextContent(
        "Pinned",
      );
      expect(screen.getByTestId("compare-note-MSFT")).toHaveTextContent(
        "My note: Azure AI margin expansion anchor",
      );
      expect(
        screen.queryByTestId("compare-pin-btn-0700.HK"),
      ).not.toBeInTheDocument();
    } finally {
      portfolioStore.clearPortfolioState();
      pinnedStore.clearPinnedTickers();
      notesStore.clearTickerNotes();
    }
  });
});

// ── 13. Compare Edge Save-to-Note & Pin Winner Actions (Cycle 111C) ──────────

describe("TickerComparePanel Edge Summary Save-to-Note & Pin Winner (Cycle 111C)", () => {
  const fetchSignalsMock = vi.fn();
  const fetchSignalCardMock = vi.fn();
  const fetchMarketCatalystsMock = vi.fn();
  const fetchMarketQuotesMock = vi.fn();

  const ALIBABA_STRONG_CARDS: SignalCard[] = [
    makeCard({
      id: 9901,
      ticker: "9988.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.92,
      key_catalyst: "Cloud AI workload growth and accelerated share buybacks.",
      key_risk: "Domestic e-commerce take-rate competition.",
    }),
    makeCard({
      id: 9902,
      ticker: "9988.HK",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.9,
    }),
    makeCard({
      id: 9903,
      ticker: "9988.HK",
      agent_id: 3,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.88,
    }),
    makeCard({
      id: 9904,
      ticker: "9988.HK",
      agent_id: 4,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.86,
    }),
  ];

  const ALIBABA_TIED_WITH_TENCENT_CARDS: SignalCard[] = TENCENT_CARDS.map(
    (card, idx) => ({
      ...card,
      id: 9950 + idx,
      ticker: "9988.HK",
    }),
  );

  async function createIsolatedCompareWrapper() {
    const { MarketProvider: FreshMarketProvider } = await import(
      "@/lib/market-context"
    );
    const { OvernightProvider: FreshOvernightProvider } = await import(
      "@/components/overnight/OvernightContext"
    );
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return function IsolatedCompareWrapper({
      children,
    }: {
      children: React.ReactNode;
    }) {
      return (
        <QueryClientProvider client={qc}>
          <FreshMarketProvider>
            <FreshOvernightProvider>{children}</FreshOvernightProvider>
          </FreshMarketProvider>
        </QueryClientProvider>
      );
    };
  }

  beforeEach(() => {
    vi.resetModules();
    window.localStorage.clear();
    fetchSignalsMock.mockReset();
    fetchSignalCardMock.mockReset();
    fetchMarketCatalystsMock.mockReset();
    fetchMarketQuotesMock.mockReset();
    fetchSignalCardMock.mockResolvedValue(null);
    fetchMarketCatalystsMock.mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [],
    });
    fetchMarketQuotesMock.mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: 1766448000,
      count: 0,
      rows: [],
    });
    fetchSignalsMock.mockImplementation(async (params?: { ticker?: string }) => {
      if (params?.ticker === "0700.HK") {
        return {
          items: TENCENT_CARDS,
          total: TENCENT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      if (params?.ticker === "9988.HK") {
        return {
          items: ALIBABA_STRONG_CARDS,
          total: ALIBABA_STRONG_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      if (params?.ticker === "MSFT") {
        return {
          items: MSFT_CARDS,
          total: MSFT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });
    vi.doMock("@/lib/api", () => ({
      fetchSignals: fetchSignalsMock,
      fetchSignalCard: fetchSignalCardMock,
      fetchMarketCatalysts: fetchMarketCatalystsMock,
      fetchMarketQuotes: fetchMarketQuotesMock,
    }));
  });

  afterEach(() => {
    vi.doUnmock("@/lib/api");
    vi.resetModules();
  });

  it("buildCompareEdgeNoteSummary formats clean single-line summaries and enforces the 200-char ellipsis cap", async () => {
    const { buildCompareEdgeNoteSummary } = await import(
      "@/components/TickerComparePanel"
    );
    const { TICKER_NOTE_MAX_LENGTH } = await import(
      "@/lib/ticker-notes-store"
    );

    const formatted = buildCompareEdgeNoteSummary(" nvda ", " 0700.hk ", {
      winnerTicker: "NVDA",
      edgeTag: "Edge · NVDA",
      headline:
        "Stronger setup: NVDA (NVIDIA) —\n  higher conviction (4.3/5)   & 86% evidence [SOURCE: Reuters]",
    });
    expect(formatted).toBe(
      "[Compare · NVDA vs 0700.HK · Edge · NVDA] Stronger setup: NVDA (NVIDIA) — higher conviction (4.3/5) & 86% evidence",
    );
    expect(formatted).not.toMatch(/[\r\n]/);

    const longHeadline =
      "Stronger setup: 9988.HK (Alibaba) — " +
      "overwhelming specialist alignment across supply chain, momentum, value, and risk desks with verified filings and capital return support ".repeat(
        3,
      );
    const capped = buildCompareEdgeNoteSummary("0700.HK", "9988.HK", {
      winnerTicker: "9988.HK",
      edgeTag: "Edge · 9988.HK",
      headline: longHeadline,
    });
    expect(capped.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(capped.endsWith("…")).toBe(true);
    expect(capped.startsWith("[Compare · 0700.HK vs 9988.HK · Edge · 9988.HK]")).toBe(
      true,
    );
    expect(capped).not.toMatch(/[\r\n]/);
    expect(capped).not.toMatch(/\s…$/);
  });

  it("compare-save-note-btn saves under winner ticker, plays complete sound, flips to Saved without duplicate checkmark for 1800ms, and clears timer on unmount", async () => {
    const deskAudio = await import("@/lib/desk-audio");
    const notesStore = await import("@/lib/ticker-notes-store");
    notesStore.clearTickerNotes();
    const playSoundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );
      const Wrapper = await createIsolatedCompareWrapper();

      const { unmount } = render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      const edgeBanner = await screen.findByTestId("compare-edge-summary");
      await waitFor(() => {
        expect(edgeBanner).toHaveAttribute("data-winner", "NVDA");
      });

      const saveNoteBtn = within(edgeBanner).getByTestId(
        "compare-save-note-btn",
      );
      expect(saveNoteBtn).toHaveTextContent("Save Edge to Note");
      expect(saveNoteBtn).toHaveAttribute("data-saved", "false");

      vi.useFakeTimers();
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      try {
        fireEvent.click(saveNoteBtn);

        expect(playSoundSpy).toHaveBeenCalledWith("complete");
        const savedEntry = notesStore.getTickerNote("NVDA");
        expect(savedEntry).not.toBeNull();
        expect(savedEntry?.note).toContain("[Compare · NVDA vs 0700.HK · Edge · NVDA]");
        expect(savedEntry?.note.length).toBeLessThanOrEqual(
          notesStore.TICKER_NOTE_MAX_LENGTH,
        );
        expect(notesStore.getTickerNote("0700.HK")).toBeNull();

        // Shows <Check /> + "Saved" with ZERO duplicate "✓ " prefix
        expect(saveNoteBtn).toHaveAttribute("data-saved", "true");
        expect(saveNoteBtn.textContent).toBe("Saved");
        expect(saveNoteBtn.textContent).not.toContain("✓");
        expect(saveNoteBtn.querySelector("svg")).not.toBeNull();

        act(() => {
          vi.advanceTimersByTime(1750);
        });
        expect(saveNoteBtn.textContent).toBe("Saved");

        act(() => {
          vi.advanceTimersByTime(100);
        });
        expect(saveNoteBtn).toHaveAttribute("data-saved", "false");
        expect(saveNoteBtn.textContent).toBe("Save Edge to Note");

        // Trigger again and unmount mid-timer -> clears pending timeout cleanly
        clearTimeoutSpy.mockClear();
        fireEvent.click(saveNoteBtn);
        expect(saveNoteBtn.textContent).toBe("Saved");
        unmount();
        expect(clearTimeoutSpy).toHaveBeenCalled();
      } finally {
        clearTimeoutSpy.mockRestore();
        vi.useRealTimers();
      }
    } finally {
      playSoundSpy.mockRestore();
      notesStore.clearTickerNotes();
    }
  });

  it("compare-save-note-btn saves under HKEX winner (0700.HK vs 9988.HK) and resets Saved state immediately on pair switch", async () => {
    const notesStore = await import("@/lib/ticker-notes-store");
    notesStore.clearTickerNotes();

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );
      const Wrapper = await createIsolatedCompareWrapper();

      render(
        <TickerComparePanel
          primaryTicker="0700.HK"
          primaryCards={TENCENT_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="9988.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      const edgeBanner = await screen.findByTestId("compare-edge-summary");
      await waitFor(() => {
        expect(edgeBanner).toHaveAttribute("data-winner", "9988.HK");
      });

      const saveNoteBtn = within(edgeBanner).getByTestId(
        "compare-save-note-btn",
      );
      fireEvent.click(saveNoteBtn);

      const savedHkWinner = notesStore.getTickerNote("9988.HK");
      expect(savedHkWinner).not.toBeNull();
      expect(savedHkWinner?.note).toContain(
        "[Compare · 0700.HK vs 9988.HK · Edge · 9988.HK]",
      );
      expect(notesStore.getTickerNote("0700.HK")).toBeNull();
      expect(saveNoteBtn.textContent).toBe("Saved");
      expect(saveNoteBtn.textContent).not.toContain("✓");

      // Switching pair to MSFT resets Saved state immediately without waiting 1800ms
      fireEvent.click(screen.getByRole("button", { name: "MSFT" }));
      await waitFor(() => {
        expect(
          within(screen.getByTestId("compare-col-peer")).getByText("Microsoft"),
        ).toBeInTheDocument();
      });
      const updatedSaveBtn = await screen.findByTestId("compare-save-note-btn");
      expect(updatedSaveBtn).toHaveAttribute("data-saved", "false");
      expect(updatedSaveBtn.textContent).toBe("Save Edge to Note");
    } finally {
      cleanup();
      notesStore.clearTickerNotes();
    }
  });

  it("compare-save-note-btn persists under primary ticker on tie (0700.HK vs 9988.HK evenly matched)", async () => {
    const deskAudio = await import("@/lib/desk-audio");
    const notesStore = await import("@/lib/ticker-notes-store");
    notesStore.clearTickerNotes();
    const playSoundSpy = vi.spyOn(deskAudio, "playDeskSound");

    fetchSignalsMock.mockImplementation(async (params?: { ticker?: string }) => {
      if (params?.ticker === "9988.HK") {
        return {
          items: ALIBABA_TIED_WITH_TENCENT_CARDS,
          total: ALIBABA_TIED_WITH_TENCENT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );
      const Wrapper = await createIsolatedCompareWrapper();

      render(
        <TickerComparePanel
          primaryTicker="0700.HK"
          primaryCards={TENCENT_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="9988.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      const edgeBanner = await screen.findByTestId("compare-edge-summary");
      await waitFor(() => {
        expect(edgeBanner).toHaveAttribute("data-winner", "NONE");
      });
      expect(edgeBanner).toHaveTextContent("Evenly Matched");

      const saveNoteBtn = within(edgeBanner).getByTestId(
        "compare-save-note-btn",
      );
      fireEvent.click(saveNoteBtn);

      expect(playSoundSpy).toHaveBeenCalledWith("complete");
      const savedPrimary = notesStore.getTickerNote("0700.HK");
      expect(savedPrimary).not.toBeNull();
      expect(savedPrimary?.note).toContain(
        "[Compare · 0700.HK vs 9988.HK · Evenly Matched]",
      );
      expect(notesStore.getTickerNote("9988.HK")).toBeNull();
      expect(saveNoteBtn.textContent).toBe("Saved");
      expect(saveNoteBtn.textContent).not.toContain("✓");
    } finally {
      cleanup();
      playSoundSpy.mockRestore();
      notesStore.clearTickerNotes();
    }
  });

  it("compare-pin-winner-btn toggles pinned-tickers-store, updates aria-pressed, label, brushed-gold classes, and plays tick sound", async () => {
    const deskAudio = await import("@/lib/desk-audio");
    const pinnedStore = await import("@/lib/pinned-tickers-store");
    pinnedStore.clearPinnedTickers();
    const playSoundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );
      const Wrapper = await createIsolatedCompareWrapper();

      render(
        <TickerComparePanel
          primaryTicker="0700.HK"
          primaryCards={TENCENT_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="9988.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      const edgeBanner = await screen.findByTestId("compare-edge-summary");
      await waitFor(() => {
        expect(edgeBanner).toHaveAttribute("data-winner", "9988.HK");
      });

      const pinWinnerBtn = within(edgeBanner).getByTestId(
        "compare-pin-winner-btn",
      );
      // Unpinned state
      expect(pinWinnerBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinWinnerBtn).toHaveTextContent("Pin 9988.HK");
      expect(pinWinnerBtn.className).toContain("border-[var(--al-outline)]");
      expect(pinWinnerBtn.className).toContain("bg-[var(--al-surface-card)]");
      expect(pinWinnerBtn.className).toContain("text-[var(--al-on-surface-muted)]");
      expect(pinWinnerBtn.querySelector("svg")).not.toHaveClass("fill-current");

      // Pin winner
      fireEvent.click(pinWinnerBtn);
      expect(playSoundSpy).toHaveBeenCalledWith("tick");
      expect(pinnedStore.readPinnedTickers()).toEqual(["9988.HK"]);
      expect(pinWinnerBtn).toHaveAttribute("aria-pressed", "true");
      expect(pinWinnerBtn.textContent).toBe("Pinned");
      expect(pinWinnerBtn.className).toContain("border-[var(--al-gold)]");
      expect(pinWinnerBtn.className).toContain("bg-[#fef9eb]");
      expect(pinWinnerBtn.className).toContain("text-[#7c5a00]");
      expect(pinWinnerBtn.className).toContain("dark:bg-[#241d0c]");
      expect(pinWinnerBtn.className).toContain("dark:text-[#f5d57a]");
      expect(pinWinnerBtn.querySelector("svg")).toHaveClass("fill-current");

      // Unpin winner
      playSoundSpy.mockClear();
      fireEvent.click(pinWinnerBtn);
      expect(playSoundSpy).toHaveBeenCalledWith("tick");
      expect(pinnedStore.readPinnedTickers()).toEqual([]);
      expect(pinWinnerBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinWinnerBtn).toHaveTextContent("Pin 9988.HK");
      expect(pinWinnerBtn.querySelector("svg")).not.toHaveClass("fill-current");
    } finally {
      cleanup();
      playSoundSpy.mockRestore();
      pinnedStore.clearPinnedTickers();
    }
  });

  it("omits compare-pin-winner-btn when edgeSummary.winnerTicker is null (tie / split decision)", async () => {
    const { TickerComparePanel } = await import(
      "@/components/TickerComparePanel"
    );
    const Wrapper = await createIsolatedCompareWrapper();

    render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="MSFT"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const edgeBanner = await screen.findByTestId("compare-edge-summary");
    await waitFor(() => {
      expect(edgeBanner).toHaveAttribute("data-winner", "NONE");
    });

    expect(
      within(edgeBanner).queryByTestId("compare-pin-winner-btn"),
    ).not.toBeInTheDocument();
    expect(
      within(edgeBanner).queryByTestId("compare-size-winner-link"),
    ).not.toBeInTheDocument();
    expect(
      within(edgeBanner).getByTestId("compare-save-note-btn"),
    ).toBeInTheDocument();
  });

  it("keeps compare-edge-summary action cluster free of .al-glass tokens and mobile-safe with print:hidden", async () => {
    const pinnedStore = await import("@/lib/pinned-tickers-store");
    const notesStore = await import("@/lib/ticker-notes-store");
    pinnedStore.clearPinnedTickers();
    notesStore.clearTickerNotes();

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );
      const Wrapper = await createIsolatedCompareWrapper();

      const { container } = render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      const edgeBanner = await screen.findByTestId("compare-edge-summary");
      await waitFor(() => {
        expect(edgeBanner).toHaveAttribute("data-winner", "NVDA");
      });

      const pinBtn = within(edgeBanner).getByTestId("compare-pin-winner-btn");
      const saveBtn = within(edgeBanner).getByTestId("compare-save-note-btn");
      const sizeLink = within(edgeBanner).getByTestId(
        "compare-size-winner-link",
      );

      // Action cluster wraps cleanly on 390px mobile and hides on print
      const cluster = saveBtn.parentElement;
      expect(cluster).not.toBeNull();
      expect(cluster).toContainElement(pinBtn);
      expect(cluster).toContainElement(sizeLink);
      expect(cluster?.className).toContain("flex");
      expect(cluster?.className).toContain("flex-wrap");
      expect(cluster?.className).toContain("items-center");
      expect(cluster?.className).toContain("gap-1.5");
      expect(cluster?.className).toContain("print:hidden");
      expect(cluster?.className).toContain("min-w-0");
      expect(cluster?.className).toContain("max-w-full");

      // Active pinned + saved states remain 100% free of .al-glass and nested interactive elements
      fireEvent.click(pinBtn);
      fireEvent.click(saveBtn);
      expect(container.querySelector(".al-glass")).toBeNull();
      expect(
        screen.getByTestId("ticker-compare-panel").innerHTML,
      ).not.toContain("al-glass");
      expect(container.querySelector("a button")).toBeNull();
      expect(container.querySelector("button a")).toBeNull();
    } finally {
      cleanup();
      pinnedStore.clearPinnedTickers();
      notesStore.clearTickerNotes();
    }
  });
});

// ── 14. Personal Peer Quick-Chips & 1-Click Buy Check Winner (Cycle 131A) ────

describe("TickerComparePanel Personal Peer Quick-Chips & 1-Click Buy Check Winner (Cycle 131A)", () => {
  const fetchSignalsMock = vi.fn();
  const fetchSignalCardMock = vi.fn();
  const fetchMarketCatalystsMock = vi.fn();
  const fetchMarketQuotesMock = vi.fn();

  const NVDA_LIVE_SPOT_CARDS: SignalCard[] = NVDA_CARDS.map((card, idx) =>
    idx === 0
      ? {
          ...card,
          price_snapshot: [
            {
              ticker: "NVDA",
              price: 196.4,
              currency: "USD",
            },
          ],
          technical_snapshot: [
            {
              ticker: "NVDA",
              sma_20: 184.0,
              sma_50: 175.0,
              support_level: 180.0,
              resistance_level: 220.0,
              rsi_14: 61.5,
            },
          ],
        }
      : card,
  );

  const NVDA_CALM_SPOT_CARDS: SignalCard[] = NVDA_CARDS.map((card, idx) =>
    idx === 0
      ? {
          ...card,
          price_snapshot: [
            {
              ticker: "NVDA",
              price: 140.0,
              currency: "USD",
            },
          ],
          technical_snapshot: [
            {
              ticker: "NVDA",
              sma_20: 138.0,
              sma_50: 130.0,
              support_level: 130.0,
              resistance_level: 170.0,
            },
          ],
        }
      : card,
  );

  const MSFT_LIVE_SPOT_CARDS: SignalCard[] = MSFT_CARDS.map((card, idx) =>
    idx === 0
      ? {
          ...card,
          price_snapshot: [
            {
              ticker: "MSFT",
              price: 432.1,
              currency: "USD",
            },
          ],
          technical_snapshot: [
            {
              ticker: "MSFT",
              sma_20: 428.0,
              sma_50: 415.0,
              support_level: 410.0,
              resistance_level: 485.0,
            },
          ],
        }
      : card,
  );

  const AAPL_CARDS: SignalCard[] = [
    makeCard({
      id: 13101,
      ticker: "AAPL",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.84,
      key_catalyst: "Services gross margin expansion and on-device AI upgrade cycle.",
      key_risk: "Greater China smartphone share pressure.",
    }),
  ];

  const TSM_CARDS: SignalCard[] = [
    makeCard({
      id: 13102,
      ticker: "TSM",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.85,
      key_catalyst: "N2 node wafer pricing power and CoWoS capacity ramp.",
      key_risk: "Cross-strait geopolitical headline risk.",
    }),
  ];

  const ALIBABA_HK_WINNER_CARDS: SignalCard[] = [
    makeCard({
      id: 13111,
      ticker: "9988.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.92,
      key_catalyst: "Cloud AI workload growth and accelerated buyback yield.",
      key_risk: "Domestic e-commerce subsidy intensity.",
      price_snapshot: [
        {
          ticker: "9988.HK",
          price: 112.5,
          currency: "HKD",
        },
      ],
      technical_snapshot: [
        {
          ticker: "9988.HK",
          sma_20: 110.0,
          sma_50: 105.0,
          support_level: 102.0,
          resistance_level: 140.0,
        },
      ],
    }),
    makeCard({
      id: 13112,
      ticker: "9988.HK",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.9,
    }),
    makeCard({
      id: 13113,
      ticker: "9988.HK",
      agent_id: 3,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.88,
    }),
    makeCard({
      id: 13114,
      ticker: "9988.HK",
      agent_id: 4,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.86,
    }),
  ];

  async function createIsolatedCompareWrapper() {
    const { MarketProvider: FreshMarketProvider } = await import(
      "@/lib/market-context"
    );
    const { OvernightProvider: FreshOvernightProvider } = await import(
      "@/components/overnight/OvernightContext"
    );
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return function IsolatedCompareWrapper({
      children,
    }: {
      children: React.ReactNode;
    }) {
      return (
        <QueryClientProvider client={qc}>
          <FreshMarketProvider>
            <FreshOvernightProvider>{children}</FreshOvernightProvider>
          </FreshMarketProvider>
        </QueryClientProvider>
      );
    };
  }

  beforeEach(async () => {
    vi.resetModules();
    window.localStorage.clear();
    const portfolioStore = await import("@/lib/portfolio-store");
    const pinnedStore = await import("@/lib/pinned-tickers-store");
    portfolioStore.clearPortfolioState();
    pinnedStore.clearPinnedTickers();

    fetchSignalsMock.mockReset();
    fetchSignalCardMock.mockReset();
    fetchMarketCatalystsMock.mockReset();
    fetchMarketQuotesMock.mockReset();
    fetchSignalCardMock.mockResolvedValue(null);
    fetchMarketCatalystsMock.mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [],
    });
    fetchMarketQuotesMock.mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: 1766448000,
      count: 0,
      rows: [],
    });
    fetchSignalsMock.mockImplementation(async (params?: { ticker?: string }) => {
      if (params?.ticker === "0700.HK") {
        return {
          items: TENCENT_CARDS,
          total: TENCENT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      if (params?.ticker === "9988.HK") {
        return {
          items: ALIBABA_HK_WINNER_CARDS,
          total: ALIBABA_HK_WINNER_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      if (params?.ticker === "MSFT") {
        return {
          items: MSFT_LIVE_SPOT_CARDS,
          total: MSFT_LIVE_SPOT_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      if (params?.ticker === "AAPL") {
        return {
          items: AAPL_CARDS,
          total: AAPL_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      if (params?.ticker === "TSM") {
        return {
          items: TSM_CARDS,
          total: TSM_CARDS.length,
          page: 1,
          page_size: 20,
        };
      }
      return { items: [], total: 0, page: 1, page_size: 20 };
    });
    vi.doMock("@/lib/api", () => ({
      fetchSignals: fetchSignalsMock,
      fetchSignalCard: fetchSignalCardMock,
      fetchMarketCatalysts: fetchMarketCatalystsMock,
      fetchMarketQuotes: fetchMarketQuotesMock,
    }));
  });

  afterEach(async () => {
    cleanup();
    const portfolioStore = await import("@/lib/portfolio-store");
    const pinnedStore = await import("@/lib/pinned-tickers-store");
    portfolioStore.clearPortfolioState();
    pinnedStore.clearPinnedTickers();
    vi.doUnmock("@/lib/api");
    vi.resetModules();
  });

  it("hides compare-personal-peers completely when no other held or pinned peers exist (including when only primaryTicker is held/pinned)", async () => {
    const portfolioStore = await import("@/lib/portfolio-store");
    const pinnedStore = await import("@/lib/pinned-tickers-store");
    const { TickerComparePanel } = await import(
      "@/components/TickerComparePanel"
    );
    const Wrapper = await createIsolatedCompareWrapper();

    render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    expect(
      await within(screen.getByTestId("compare-col-peer")).findByText(
        "Tencent 騰訊",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("compare-personal-peers"),
    ).not.toBeInTheDocument();

    // Holding and pinning ONLY the active primary ticker still keeps the row completely hidden
    act(() => {
      portfolioStore.upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 15,
        avgCost: 136.5,
      });
      pinnedStore.togglePinnedTicker("NVDA");
    });

    expect(
      screen.queryByTestId("compare-personal-peers"),
    ).not.toBeInTheDocument();

    // Verify HKEX short-code exclusion when primary is 0700.HK and holding is 700.hk
    cleanup();
    portfolioStore.clearPortfolioState();
    pinnedStore.clearPinnedTickers();
    portfolioStore.upsertPortfolioHolding({
      ticker: "700.hk",
      shares: 200,
      avgCost: 350.0,
    });
    const Wrapper2 = await createIsolatedCompareWrapper();
    render(
      <TickerComparePanel
        primaryTicker="0700.HK"
        primaryCards={TENCENT_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="9988.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper2 },
    );

    expect(
      await within(screen.getByTestId("compare-col-peer")).findByText(
        "Alibaba 阿里巴巴",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("compare-personal-peers"),
    ).not.toBeInTheDocument();
  });

  it("renders held (Briefcase) and pinned (filled Star) personal peer chips, excludes primaryTicker, deduplicates overlap, normalizes HKEX codes, and caps at 6", async () => {
    const portfolioStore = await import("@/lib/portfolio-store");
    const pinnedStore = await import("@/lib/pinned-tickers-store");

    // 4 non-primary holdings + 1 primary holding (excluded)
    portfolioStore.upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 135,
    });
    portfolioStore.upsertPortfolioHolding({
      ticker: "700.hk",
      shares: 200,
      avgCost: 350,
    });
    portfolioStore.upsertPortfolioHolding({
      ticker: "AAPL",
      shares: 25,
      avgCost: 220,
    });
    portfolioStore.upsertPortfolioHolding({
      ticker: "TSLA",
      shares: 8,
      avgCost: 240,
    });
    portfolioStore.upsertPortfolioHolding({
      ticker: "AMD",
      shares: 30,
      avgCost: 150,
    });

    // Pins are newest-first: pin order below results in [MSFT, GOOGL, META, AVGO, 0700.HK, NVDA]
    pinnedStore.togglePinnedTicker("NVDA"); // primary -> excluded
    pinnedStore.togglePinnedTicker("0700.HK"); // duplicate of held 700.hk -> stays source="book"
    pinnedStore.togglePinnedTicker("AVGO"); // exceeds 6 cap
    pinnedStore.togglePinnedTicker("META"); // exceeds 6 cap
    pinnedStore.togglePinnedTicker("GOOGL"); // 6th chip
    pinnedStore.togglePinnedTicker("MSFT"); // 5th chip

    const { TickerComparePanel } = await import(
      "@/components/TickerComparePanel"
    );
    const Wrapper = await createIsolatedCompareWrapper();

    render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const row = await screen.findByTestId("compare-personal-peers");
    const buttons = within(row).getAllByRole("button");
    expect(buttons).toHaveLength(6);
    expect(buttons.map((btn) => btn.getAttribute("data-testid"))).toEqual([
      "compare-personal-peer-0700.HK",
      "compare-personal-peer-AAPL",
      "compare-personal-peer-TSLA",
      "compare-personal-peer-AMD",
      "compare-personal-peer-MSFT",
      "compare-personal-peer-GOOGL",
    ]);

    // Primary and overflow chips are omitted
    expect(
      screen.queryByTestId("compare-personal-peer-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("compare-personal-peer-META"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("compare-personal-peer-AVGO"),
    ).not.toBeInTheDocument();

    // Held chip (0700.HK) keeps book source (Briefcase, non-filled) and starts active since peerTicker is 0700.HK
    const hkChip = screen.getByTestId("compare-personal-peer-0700.HK");
    expect(hkChip).toHaveAttribute("data-source", "book");
    expect(hkChip).toHaveAttribute("aria-pressed", "true");
    expect(hkChip.querySelector("svg")).not.toHaveClass("fill-current");
    expect(hkChip.className).toContain("border-[var(--al-gold)]");
    expect(hkChip.className).toContain("bg-[#fef9eb]");
    expect(hkChip.className).toContain("text-[#7c5a00]");
    expect(hkChip.className).toContain("dark:bg-[#241d0c]");
    expect(hkChip.className).toContain("dark:text-[#f5d57a]");

    // Pinned chip (MSFT) renders filled Star icon and starts inactive
    const msftChip = screen.getByTestId("compare-personal-peer-MSFT");
    expect(msftChip).toHaveAttribute("data-source", "pin");
    expect(msftChip).toHaveAttribute("aria-pressed", "false");
    expect(msftChip.querySelector("svg")).toHaveClass("fill-current");
    expect(msftChip.querySelector("svg")).toHaveAttribute(
      "fill",
      "currentColor",
    );
  });

  it("selects peer, applies brushed-gold active styling, updates aria-pressed, and fires playDeskSound('tick') when clicking personal peer chips", async () => {
    const deskAudio = await import("@/lib/desk-audio");
    const portfolioStore = await import("@/lib/portfolio-store");
    const pinnedStore = await import("@/lib/pinned-tickers-store");
    const playSoundSpy = vi.spyOn(deskAudio, "playDeskSound");

    portfolioStore.upsertPortfolioHolding({
      ticker: "AAPL",
      shares: 12,
      avgCost: 222.0,
    });
    pinnedStore.togglePinnedTicker("TSM");

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );
      const Wrapper = await createIsolatedCompareWrapper();

      render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      expect(
        await within(screen.getByTestId("compare-col-peer")).findByText(
          "Tencent 騰訊",
        ),
      ).toBeInTheDocument();

      const aaplChip = screen.getByTestId("compare-personal-peer-AAPL");
      const tsmChip = screen.getByTestId("compare-personal-peer-TSM");
      expect(aaplChip).toHaveAttribute("aria-pressed", "false");
      expect(tsmChip).toHaveAttribute("aria-pressed", "false");

      // Click held AAPL chip
      fireEvent.click(aaplChip);
      expect(playSoundSpy).toHaveBeenCalledWith("tick");
      expect(aaplChip).toHaveAttribute("aria-pressed", "true");
      expect(aaplChip.className).toContain("border-[var(--al-gold)]");
      expect(aaplChip.className).toContain("bg-[#fef9eb]");
      expect(aaplChip.className).toContain("text-[#7c5a00]");
      expect(aaplChip.className).toContain("dark:bg-[#241d0c]");
      expect(aaplChip.className).toContain("dark:text-[#f5d57a]");
      await waitFor(() => {
        expect(fetchSignalsMock).toHaveBeenCalledWith({
          ticker: "AAPL",
          page: 1,
          page_size: 20,
        });
      });
      expect(
        await within(screen.getByTestId("compare-col-peer")).findByText(
          "Apple",
        ),
      ).toBeInTheDocument();

      // Re-clicking already-active chip does not re-fire tick
      playSoundSpy.mockClear();
      fireEvent.click(aaplChip);
      expect(playSoundSpy).not.toHaveBeenCalled();

      // Click pinned TSM chip
      fireEvent.click(tsmChip);
      expect(playSoundSpy).toHaveBeenCalledWith("tick");
      expect(tsmChip).toHaveAttribute("aria-pressed", "true");
      expect(aaplChip).toHaveAttribute("aria-pressed", "false");
      expect(tsmChip.className).toContain("border-[var(--al-gold)]");
      expect(tsmChip.className).toContain("bg-[#fef9eb]");
      expect(
        await within(screen.getByTestId("compare-col-peer")).findByText("TSMC"),
      ).toBeInTheDocument();
    } finally {
      playSoundSpy.mockRestore();
    }
  });

  it("hides compare-buy-check-winner-btn when winnerTicker is null (split decision)", async () => {
    const { TickerComparePanel } = await import(
      "@/components/TickerComparePanel"
    );
    const Wrapper = await createIsolatedCompareWrapper();

    render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_LIVE_SPOT_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="MSFT"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const edgeBanner = await screen.findByTestId("compare-edge-summary");
    await waitFor(() => {
      expect(edgeBanner).toHaveAttribute("data-winner", "NONE");
    });
    expect(
      within(edgeBanner).queryByTestId("compare-buy-check-winner-btn"),
    ).not.toBeInTheDocument();
  });

  it("hides compare-buy-check-winner-btn when winnerTicker exists but winner lacks live spot price", async () => {
    const { TickerComparePanel } = await import(
      "@/components/TickerComparePanel"
    );
    const Wrapper = await createIsolatedCompareWrapper();

    render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const edgeBanner = await screen.findByTestId("compare-edge-summary");
    await waitFor(() => {
      expect(edgeBanner).toHaveAttribute("data-winner", "NVDA");
    });
    expect(
      within(edgeBanner).getByTestId("compare-pin-winner-btn"),
    ).toBeInTheDocument();
    expect(
      within(edgeBanner).queryByTestId("compare-buy-check-winner-btn"),
    ).not.toBeInTheDocument();
  });

  it("opens BuyRealityCheckModal for US winner with live spot/sma20/stop/target/catalyst, plays tick sound, and closes cleanly", async () => {
    const deskAudio = await import("@/lib/desk-audio");
    const playSoundSpy = vi.spyOn(deskAudio, "playDeskSound");

    fetchMarketCatalystsMock.mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          is_earnings_estimate: false,
          eps_estimate_avg: 0.91,
          eps_estimate_low: 0.85,
          eps_estimate_high: 0.96,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );
      const Wrapper = await createIsolatedCompareWrapper();

      render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_LIVE_SPOT_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      const edgeBanner = await screen.findByTestId("compare-edge-summary");
      await waitFor(() => {
        expect(edgeBanner).toHaveAttribute("data-winner", "NVDA");
      });
      await screen.findByTestId("compare-catalyst-NVDA");

      const buyCheckBtn = within(edgeBanner).getByTestId(
        "compare-buy-check-winner-btn",
      );
      expect(buyCheckBtn).toHaveTextContent("Buy Check NVDA");
      expect(buyCheckBtn.textContent).not.toContain("✓");
      expect(buyCheckBtn.className).toContain("al-print-hide");
      expect(buyCheckBtn.className).toContain("print:hidden");
      expect(buyCheckBtn.querySelector("svg")).not.toBeNull();

      // Clicking opens BuyRealityCheckModal with NVDA live spot, stop, target, SMA20, and 7d earnings catalyst
      fireEvent.click(buyCheckBtn);
      expect(playSoundSpy).toHaveBeenCalledWith("tick");

      const modal = await screen.findByTestId("buy-reality-check-modal");
      expect(modal).toHaveTextContent("NVDA");
      expect(modal).toHaveTextContent("NVIDIA");
      expect(modal).toHaveTextContent("Spot $196.40");
      expect(modal).toHaveTextContent("Earnings in 7d — binary gap trap");
      expect(modal).toHaveTextContent("+6.7%");
      expect(modal).toHaveTextContent("1.4:1");
      expect(
        within(modal).getByTestId("buy-check-verdict"),
      ).toHaveAttribute("data-verdict", "DO_NOT_CHASE");

      // Closing modal via close button dismisses cleanly
      fireEvent.click(screen.getByTestId("buy-reality-check-close-btn"));
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
    } finally {
      playSoundSpy.mockRestore();
    }
  });

  it("opens BuyRealityCheckModal for HKEX peer winner (9988.HK) with HKD board-lot sizing and GO verdict", async () => {
    const deskAudio = await import("@/lib/desk-audio");
    const playSoundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      const { TickerComparePanel } = await import(
        "@/components/TickerComparePanel"
      );
      const Wrapper = await createIsolatedCompareWrapper();

      render(
        <TickerComparePanel
          primaryTicker="0700.HK"
          primaryCards={TENCENT_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="9988.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      const edgeBanner = await screen.findByTestId("compare-edge-summary");
      await waitFor(() => {
        expect(edgeBanner).toHaveAttribute("data-winner", "9988.HK");
      });

      const buyCheckBtn = within(edgeBanner).getByTestId(
        "compare-buy-check-winner-btn",
      );
      expect(buyCheckBtn).toHaveTextContent("Buy Check 9988.HK");

      fireEvent.click(buyCheckBtn);
      expect(playSoundSpy).toHaveBeenCalledWith("tick");

      const modal = await screen.findByTestId("buy-reality-check-modal");
      expect(modal).toHaveTextContent("9988.HK");
      expect(modal).toHaveTextContent("Alibaba 阿里巴巴");
      expect(modal).toHaveTextContent("HKEX · HKD");
      expect(modal).toHaveTextContent("Spot HK$112.50");
      expect(modal).toHaveTextContent("+2.3%");
      expect(modal).toHaveTextContent("2.6:1");
      expect(
        within(modal).getByTestId("buy-check-verdict"),
      ).toHaveAttribute("data-verdict", "GO");
    } finally {
      playSoundSpy.mockRestore();
    }
  });

  it("auto-closes BuyRealityCheckModal immediately when switching peer chip or changing pair props (and stays closed if returning to prior pair)", async () => {
    const { TickerComparePanel } = await import(
      "@/components/TickerComparePanel"
    );
    const Wrapper = await createIsolatedCompareWrapper();

    const { rerender } = render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CALM_SPOT_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const edgeBanner = await screen.findByTestId("compare-edge-summary");
    await waitFor(() => {
      expect(edgeBanner).toHaveAttribute("data-winner", "NVDA");
    });

    // Open Buy Check modal on NVDA vs 0700.HK
    fireEvent.click(
      within(edgeBanner).getByTestId("compare-buy-check-winner-btn"),
    );
    expect(
      await screen.findByTestId("buy-reality-check-modal"),
    ).toBeInTheDocument();

    // 1. Prop-driven pair change (derived pairKey mismatch closes modal with zero useEffect setState)
    rerender(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CALM_SPOT_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="MSFT"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(
      screen.queryByTestId("buy-reality-check-modal"),
    ).not.toBeInTheDocument();

    // Return to NVDA vs 0700.HK via peer chip -> modal must stay closed, then open and switch via peer chip
    fireEvent.click(screen.getByRole("button", { name: "0700.HK" }));
    await waitFor(() => {
      expect(screen.getByTestId("compare-edge-summary")).toHaveAttribute(
        "data-winner",
        "NVDA",
      );
    });
    expect(
      screen.queryByTestId("buy-reality-check-modal"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("compare-buy-check-winner-btn"));
    expect(
      await screen.findByTestId("buy-reality-check-modal"),
    ).toBeInTheDocument();

    // 2. Peer chip click closes modal cleanly and switching back to 0700.HK keeps it closed
    fireEvent.click(screen.getByRole("button", { name: "MSFT" }));
    expect(
      screen.queryByTestId("buy-reality-check-modal"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "0700.HK" }));
    await waitFor(() => {
      expect(screen.getByTestId("compare-edge-summary")).toHaveAttribute(
        "data-winner",
        "NVDA",
      );
    });
    expect(
      screen.queryByTestId("buy-reality-check-modal"),
    ).not.toBeInTheDocument();
  });

  it("does not pass daysToEarnings when active catalyst pill is an imminent dividend rather than earnings", async () => {
    fetchMarketCatalystsMock.mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2027-02-06",
          days_to_earnings: 45,
          is_earnings_estimate: true,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: "2026-12-26",
          dividend_date: "2027-01-05",
          days_to_dividend: 3,
          event_risk_level: "dividend_soon",
        },
      ],
    });

    const { TickerComparePanel } = await import(
      "@/components/TickerComparePanel"
    );
    const Wrapper = await createIsolatedCompareWrapper();

    render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CALM_SPOT_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const catalystPill = await screen.findByTestId("compare-catalyst-NVDA");
    expect(catalystPill).toHaveAttribute("data-catalyst-kind", "dividend");

    fireEvent.click(await screen.findByTestId("compare-buy-check-winner-btn"));
    const modal = await screen.findByTestId("buy-reality-check-modal");
    expect(modal).toHaveTextContent("No imminent earnings within 14d");
    expect(modal).not.toHaveTextContent("binary gap trap");
  });

  it("enforces zero .al-glass, zero backdrop-blur, mobile-safe min-w-0 max-w-full wrapping, print:hidden, and zero nested interactive elements", async () => {
    const portfolioStore = await import("@/lib/portfolio-store");
    const pinnedStore = await import("@/lib/pinned-tickers-store");
    portfolioStore.upsertPortfolioHolding({
      ticker: "AAPL",
      shares: 10,
      avgCost: 225,
    });
    pinnedStore.togglePinnedTicker("TSM");

    const { TickerComparePanel } = await import(
      "@/components/TickerComparePanel"
    );
    const Wrapper = await createIsolatedCompareWrapper();

    const { container } = render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_CALM_SPOT_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const personalRow = await screen.findByTestId("compare-personal-peers");
    const buyCheckBtn = await screen.findByTestId(
      "compare-buy-check-winner-btn",
    );

    // Mobile-safe 390px wrapping & print-hidden invariants
    expect(personalRow.className).toContain("min-w-0");
    expect(personalRow.className).toContain("max-w-full");
    expect(personalRow.className).toContain("flex-wrap");
    expect(personalRow.className).toContain("print:hidden");
    expect(buyCheckBtn.className).toContain("max-w-full");
    expect(buyCheckBtn.className).toContain("shrink-0");
    expect(buyCheckBtn.className).toContain("al-print-hide");
    expect(buyCheckBtn.className).toContain("print:hidden");

    // Open BuyRealityCheckModal and verify zero .al-glass / zero backdrop-blur across both panel and modal
    fireEvent.click(buyCheckBtn);
    const modal = await screen.findByTestId("buy-reality-check-modal");
    const backdrop = screen.getByTestId("buy-reality-check-backdrop");

    const panelHtml = screen.getByTestId("ticker-compare-panel").innerHTML;
    expect(panelHtml).not.toContain("al-glass");
    expect(panelHtml).not.toContain("backdrop-blur");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector("a button")).toBeNull();
    expect(container.querySelector("button a")).toBeNull();

    expect(modal.outerHTML).not.toContain("al-glass");
    expect(modal.outerHTML).not.toContain("backdrop-blur");
    expect(backdrop.className).not.toContain("backdrop-blur");
    expect(backdrop.className).not.toContain("al-glass");
  });
});
