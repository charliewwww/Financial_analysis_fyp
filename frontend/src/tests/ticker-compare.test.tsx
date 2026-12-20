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

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, "", "/tickers");
  mockedPathname = "/tickers";
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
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
