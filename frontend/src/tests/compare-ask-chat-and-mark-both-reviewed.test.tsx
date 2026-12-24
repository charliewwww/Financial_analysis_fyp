/**
 * Cycle 189 — Track 189C (207th Vitest Suite — 20 focused tests):
 * TickerComparePanel 1-Click `Ask Chat: A vs B` & Daily Triage `Mark Both Reviewed` (HKT Sync)
 * - 6 pure unit tests for `buildCompareAskChatPrompt`
 * - 5 component tests for `compare-ask-chat-btn` inside `compare-edge-summary`
 * - 7 component tests for `compare-mark-both-reviewed-btn` inside `compare-header-actions`
 * - 2 layout, print-suppression, and static craft guardrail tests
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
  TickerComparePanel,
  buildCompareAskChatPrompt,
  clearCompareCatalystCache,
  clearCompareQuoteCache,
  type CompareAskChatPromptInput,
} from "@/components/TickerComparePanel";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as api from "@/lib/api";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { AgentSummary, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
}));

type DispatchedCompareChatDetail = OpenEvidenceChatDetail & {
  prompt?: string;
};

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
    description: "Momentum & technical checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Fundamental valuation checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Downside & invalidation checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
];

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 8901,
    ticker: "NVDA",
    run_id: "run-8901",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Foundry demand and hyperscaler rack utilization remain firm.",
    key_catalyst: "Hyperscaler AI capex upgrades extend backlog into Q4.",
    key_risk: "Export-control tightening or margin normalization.",
    confidence: 0.88,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    sources: [
      {
        url: "https://reuters.com/nvda",
        title: "Reuters update",
        domain: "reuters.com",
      },
    ],
    numerical_claims: [
      { claim: "DC revenue +42%", verified: true, source: "10-Q" },
    ],
    sector_context: null,
    horizons: {
      short: { stance: "BUY", conviction: 4 },
      medium: { stance: "BUY", conviction: 5 },
      long: { stance: "BUY", conviction: 5 },
    },
    created_at: "2026-12-20T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

/**
 * Primary NVDA desk posture (4.0/5 mean conviction, 87% evidence, clear edge over 0700.HK):
 * - Supply Chain: BULLISH 5
 * - Momentum:     BULLISH 4
 * - Value:        NEUTRAL 3
 * - Risk:         BEARISH 4
 */
const NVDA_PRIMARY_CARDS: SignalCard[] = [
  makeCard({
    id: 8911,
    ticker: "NVDA",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    confidence: 0.9,
    price_snapshot: [{ ticker: "NVDA", price: 140.0, currency: "USD" }],
    technical_snapshot: [
      {
        ticker: "NVDA",
        sma_20: 136.0,
        sma_50: 131.0,
        support_level: 130.0,
        resistance_level: 165.0,
      },
    ],
  }),
  makeCard({
    id: 8912,
    ticker: "NVDA",
    agent_id: 2,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.88,
  }),
  makeCard({
    id: 8913,
    ticker: "NVDA",
    agent_id: 3,
    signal: "NEUTRAL",
    conviction: 3,
    confidence: 0.84,
  }),
  makeCard({
    id: 8914,
    ticker: "NVDA",
    agent_id: 4,
    signal: "BEARISH",
    conviction: 4,
    confidence: 0.86,
  }),
];

/**
 * Mixed peer (0700.HK vs NVDA -> Momentum & Value desks diverge; NVDA wins edge):
 * - Supply Chain: BULLISH 4 (aligned vs 5)
 * - Momentum:     BULLISH 2 (divergent: 2-pt gap vs 4)
 * - Value:        BEARISH 3 (divergent: BEARISH vs NEUTRAL)
 * - Risk:         BEARISH 4 (aligned)
 */
const MIXED_PEER_0700_CARDS: SignalCard[] = [
  makeCard({
    id: 8921,
    ticker: "0700.HK",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.76,
    key_catalyst: "WeChat Video Accounts monetization expanding.",
    key_risk: "Domestic regulatory review cadence.",
  }),
  makeCard({
    id: 8922,
    ticker: "0700.HK",
    agent_id: 2,
    signal: "BULLISH",
    conviction: 2,
    confidence: 0.72,
  }),
  makeCard({
    id: 8923,
    ticker: "0700.HK",
    agent_id: 3,
    signal: "BEARISH",
    conviction: 3,
    confidence: 0.74,
  }),
  makeCard({
    id: 8924,
    ticker: "0700.HK",
    agent_id: 4,
    signal: "BEARISH",
    conviction: 4,
    confidence: 0.74,
  }),
];

/**
 * All-aligned & evenly matched peer (MSFT vs NVDA -> all 4 desks aligned, tie):
 */
const ALIGNED_TIE_MSFT_CARDS: SignalCard[] = [
  makeCard({
    id: 8931,
    ticker: "MSFT",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    confidence: 0.9,
  }),
  makeCard({
    id: 8932,
    ticker: "MSFT",
    agent_id: 2,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.88,
  }),
  makeCard({
    id: 8933,
    ticker: "MSFT",
    agent_id: 3,
    signal: "NEUTRAL",
    conviction: 3,
    confidence: 0.84,
  }),
  makeCard({
    id: 8934,
    ticker: "MSFT",
    agent_id: 4,
    signal: "BEARISH",
    conviction: 4,
    confidence: 0.86,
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

function readStoredReviewed(): string[] {
  const raw = window.localStorage.getItem(getCommuteReviewedStorageKey());
  if (!raw) return [];
  return JSON.parse(raw) as string[];
}

function seedReviewed(tickers: string[]): void {
  window.localStorage.setItem(
    getCommuteReviewedStorageKey(),
    JSON.stringify(tickers),
  );
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function clearCommuteReviewed(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function setupPeerApiMocks(
  overrides: Record<string, SignalCard[]> = {},
): void {
  const peerMap: Record<string, SignalCard[]> = {
    "0700.HK": MIXED_PEER_0700_CARDS,
    "700.HK": MIXED_PEER_0700_CARDS.map((card) => ({
      ...card,
      ticker: "700.HK",
    })),
    MSFT: ALIGNED_TIE_MSFT_CARDS,
    LLY: [],
    ...overrides,
  };

  vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
    const sym = (params?.ticker ?? "").trim().toUpperCase();
    const items = peerMap[sym] ?? [];
    return {
      items,
      total: items.length,
      page: 1,
      page_size: 20,
    };
  });
  vi.mocked(api.fetchSignalCard).mockResolvedValue(
    null as unknown as SignalCard,
  );
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-24T00:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: 1766570400,
    count: 0,
    rows: [],
  });
}

beforeEach(() => {
  window.localStorage.clear();
  clearCommuteReviewed();
  clearCompareCatalystCache();
  clearCompareQuoteCache();
  clearPinnedTickers();
  clearTickerNotes();
  clearPortfolioState();
  clearTradeJournal();
  clearAllLevelAlerts();
  setupPeerApiMocks();
});

afterEach(() => {
  cleanup();
  clearCommuteReviewed();
  clearCompareCatalystCache();
  clearCompareQuoteCache();
  clearPinnedTickers();
  clearTickerNotes();
  clearPortfolioState();
  clearTradeJournal();
  clearAllLevelAlerts();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── Part 1: Pure Helper Tests for buildCompareAskChatPrompt (6 tests) ────────

describe("buildCompareAskChatPrompt (pure helper)", () => {
  it("1. cites stances, X.X/5 convictions, XX% evidence, deterministic winner/edge tag, and exact divergent specialist desks", () => {
    const prompt = buildCompareAskChatPrompt({
      primaryTicker: "nvda",
      peerTicker: "0700.hk",
      primaryPosture: "BULLISH",
      peerPosture: "MIXED",
      primaryConviction: 4.3,
      peerConviction: 3,
      primaryEvidence: 86,
      peerEvidence: 74,
      winnerTicker: "NVDA",
      edgeTag: "Edge · NVDA",
      divergentDesks: ["Momentum", "Value"],
    });

    expect(prompt).toContain("NVDA (BULLISH, 4.3/5 conviction, 86% evidence)");
    expect(prompt).toContain("0700.HK (MIXED, 3.0/5 conviction, 74% evidence)");
    expect(prompt).toContain("Deterministic edge: Edge · NVDA.");
    expect(prompt).toContain("Divergent specialist desks: Momentum, Value.");
    expect(prompt).toContain("Momentum, Value divergence");
    expect(prompt).toContain("NVDA and 0700.HK");
    expect(prompt).not.toContain("$");
  });

  it("2. handles tie / split decisions and notes all specialist desks aligned when divergentDesks is empty", () => {
    const splitPrompt = buildCompareAskChatPrompt({
      primaryTicker: "NVDA",
      peerTicker: "MSFT",
      primaryPosture: "BULLISH",
      peerPosture: "BULLISH",
      primaryConviction: 4.0,
      peerConviction: 4.0,
      primaryEvidence: 87,
      peerEvidence: 87,
      winnerTicker: null,
      edgeTag: "Evenly Matched",
      divergentDesks: [],
    });

    expect(splitPrompt).toContain("Deterministic edge: Evenly Matched (tie).");
    expect(splitPrompt).toContain("All specialist desks aligned.");
    expect(splitPrompt).not.toContain("Divergent specialist desks:");
    expect(splitPrompt).not.toContain("null");

    const defaultTiePrompt = buildCompareAskChatPrompt({
      primaryTicker: "NVDA",
      peerTicker: "MSFT",
      primaryPosture: "BULLISH",
      peerPosture: "BULLISH",
      primaryConviction: 4,
      peerConviction: 4,
      primaryEvidence: 80,
      peerEvidence: 80,
      winnerTicker: null,
      edgeTag: null,
      divergentDesks: [],
    });
    expect(defaultTiePrompt).toContain(
      "Deterministic edge: Evenly matched (tie).",
    );
  });

  it("3. formats custom winner edge tags, normalizes 0-1 evidence, and omits null or NaN metrics without NaN text", () => {
    const prompt = buildCompareAskChatPrompt({
      primaryTicker: "NVDA",
      peerTicker: "0700.HK",
      primaryPosture: "NONE",
      peerPosture: "BULLISH",
      primaryConviction: Number.NaN,
      peerConviction: null,
      primaryEvidence: 0.88,
      peerEvidence: null,
      winnerTicker: "0700.HK",
      edgeTag: "Stronger Setup",
      divergentDesks: ["Supply Chain"],
    });

    expect(prompt).toContain("NVDA (UNRATED, 88% evidence)");
    expect(prompt).toContain("0700.HK (BULLISH)");
    expect(prompt).toContain("Deterministic edge: 0700.HK (Stronger Setup).");
    expect(prompt).toContain("Divergent specialist desks: Supply Chain.");
    expect(prompt).not.toContain("NaN");
    expect(prompt).not.toContain("/5");
  });

  it("4. defensively strips accidental dollar balances, HK$/US$/USD/HKD amounts, share counts, and citation tags", () => {
    const prompt = buildCompareAskChatPrompt({
      primaryTicker: "$NVDA",
      peerTicker: "0700.HK",
      primaryPosture: "BULLISH ($125,000)",
      peerPosture: "MIXED HK$48,500 500 sh",
      primaryConviction: 4.2,
      peerConviction: 3.1,
      primaryEvidence: 85,
      peerEvidence: 72,
      winnerTicker: "$NVDA",
      edgeTag: "Edge · NVDA · US$10k · 250 shares [SOURCE: Portfolio]",
      divergentDesks: [
        "Momentum ($50,000)",
        "Value 1,200 sh",
        "Risk 25,000 HKD [SOURCE: Desk]",
      ],
    });

    expect(prompt).not.toContain("$");
    expect(prompt).not.toContain("125,000");
    expect(prompt).not.toContain("48,500");
    expect(prompt).not.toContain("50,000");
    expect(prompt).not.toContain("25,000");
    expect(prompt).not.toContain("10k");
    expect(prompt).not.toContain("250 shares");
    expect(prompt).not.toContain("500 sh");
    expect(prompt).not.toContain("1,200 sh");
    expect(prompt).not.toContain("[SOURCE:");
    expect(prompt).toContain("Divergent specialist desks: Momentum, Value, Risk.");
  });

  it("5. deduplicates and trims divergent specialist desks case-insensitively while ignoring blanks", () => {
    const prompt = buildCompareAskChatPrompt({
      primaryTicker: "NVDA",
      peerTicker: "0700.HK",
      primaryPosture: "BULLISH",
      peerPosture: "MIXED",
      primaryConviction: 4.0,
      peerConviction: 3.3,
      primaryEvidence: 87,
      peerEvidence: 74,
      winnerTicker: "NVDA",
      edgeTag: "Edge · NVDA",
      divergentDesks: ["  Momentum ", "momentum", "", "   ", "Value", "VALUE"],
    });

    expect(prompt).toContain("Divergent specialist desks: Momentum, Value.");
  });

  it("6. never mutates deeply frozen input objects or divergentDesks arrays", () => {
    const frozenDesks = Object.freeze(["Momentum", "Value"]);
    const frozenInput: CompareAskChatPromptInput = Object.freeze({
      primaryTicker: "NVDA",
      peerTicker: "0700.HK",
      primaryPosture: "BULLISH",
      peerPosture: "MIXED",
      primaryConviction: 4.0,
      peerConviction: 3.3,
      primaryEvidence: 87,
      peerEvidence: 74,
      winnerTicker: "NVDA",
      edgeTag: "Edge · NVDA",
      divergentDesks: frozenDesks,
    });

    const prompt = buildCompareAskChatPrompt(frozenInput);

    expect(prompt).toContain("Compare NVDA");
    expect(frozenDesks).toEqual(["Momentum", "Value"]);
  });
});

// ── Part 2: 1-Click Ask Chat: A vs B inside compare-edge-summary (5 tests) ──

describe("TickerComparePanel 1-click Ask Chat: A vs B button", () => {
  it("7. hides compare-ask-chat-btn while loading or when either leg has zero coverage, and renders inside compare-edge-summary once both legs have coverage", async () => {
    const Wrapper = createProvidersWrapper();
    const { rerender } = render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        primaryLoading
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    expect(
      screen.queryByTestId("compare-ask-chat-btn"),
    ).not.toBeInTheDocument();

    // Uncovered peer LLY -> still hidden
    rerender(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        primaryLoading={false}
        agents={CORE_AGENTS}
        initialPeerTicker="LLY"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    await waitFor(() => {
      expect(screen.getByTestId("compare-edge-summary")).toHaveTextContent(
        "Awaiting Peer",
      );
    });
    expect(
      screen.queryByTestId("compare-ask-chat-btn"),
    ).not.toBeInTheDocument();

    // Covered peer 0700.HK -> renders inside compare-edge-summary
    rerender(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        primaryLoading={false}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const edgeSummary = await screen.findByTestId("compare-edge-summary");
    const askBtn = await within(edgeSummary).findByTestId(
      "compare-ask-chat-btn",
    );
    expect(askBtn.tagName).toBe("BUTTON");
    expect(askBtn).toHaveAttribute("type", "button");
  });

  it("8. dispatches openEvidenceChat with primary ticker + full head-to-head prompt (including divergent desks) and plays tick sound", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const dispatched: DispatchedCompareChatDetail[] = [];
    const onOpenChat = (event: Event) => {
      dispatched.push(
        (event as CustomEvent<DispatchedCompareChatDetail>).detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);

    try {
      const Wrapper = createProvidersWrapper();
      render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_PRIMARY_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      const edgeSummary = await screen.findByTestId("compare-edge-summary");
      const askBtn = await within(edgeSummary).findByTestId(
        "compare-ask-chat-btn",
      );

      expect(askBtn.textContent?.trim()).toBe("Ask Chat");
      expect(askBtn).toHaveAttribute(
        "aria-label",
        "Ask Evidence Chat to compare NVDA vs 0700.HK",
      );
      expect(askBtn).toHaveAttribute(
        "title",
        "Ask Evidence Chat to compare NVDA vs 0700.HK",
      );
      expect(askBtn.querySelectorAll("svg")).toHaveLength(1);

      fireEvent.click(askBtn);

      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("NVDA");
      expect(dispatched[0]?.prompt).toBe(
        buildCompareAskChatPrompt({
          primaryTicker: "NVDA",
          peerTicker: "0700.HK",
          primaryPosture: "MIXED",
          peerPosture: "MIXED",
          primaryConviction: 4.0,
          peerConviction: 3.3,
          primaryEvidence: 87,
          peerEvidence: 74,
          winnerTicker: "NVDA",
          edgeTag: "Edge · NVDA",
          divergentDesks: ["Momentum", "Value"],
        }),
      );
      expect(dispatched[0]?.prompt).toContain("Divergent specialist desks: Momentum, Value.");
      expect(dispatched[0]?.prompt).toContain("Edge · NVDA");
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);
    }
  });

  it("9. updates aria-label, title, and prompt when switching to an aligned evenly-matched peer (MSFT)", async () => {
    const dispatched: DispatchedCompareChatDetail[] = [];
    const onOpenChat = (event: Event) => {
      dispatched.push(
        (event as CustomEvent<DispatchedCompareChatDetail>).detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);

    try {
      const Wrapper = createProvidersWrapper();
      render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_PRIMARY_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      await screen.findByTestId("compare-ask-chat-btn");
      fireEvent.click(screen.getByRole("button", { name: "MSFT" }));

      await waitFor(() => {
        expect(screen.getByTestId("compare-ask-chat-btn")).toHaveAttribute(
          "aria-label",
          "Ask Evidence Chat to compare NVDA vs MSFT",
        );
      });

      const askBtn = screen.getByTestId("compare-ask-chat-btn");
      expect(askBtn).toHaveAttribute(
        "title",
        "Ask Evidence Chat to compare NVDA vs MSFT",
      );

      fireEvent.click(askBtn);

      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("NVDA");
      expect(dispatched[0]?.prompt).toContain("Evenly Matched (tie)");
      expect(dispatched[0]?.prompt).toContain("All specialist desks aligned.");
      expect(dispatched[0]?.prompt).toContain("NVDA and MSFT");
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);
    }
  });

  it("10. never leaks personal portfolio balances, share counts, or private notebook dollars into dispatched Ask Chat prompt", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 185,
      avgCost: 112.5,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 600,
      avgCost: 355.0,
      currency: "HKD",
    });
    saveTickerNote("NVDA", "Add $25,000 tranche if spot pulls back.");

    const dispatched: DispatchedCompareChatDetail[] = [];
    const onOpenChat = (event: Event) => {
      dispatched.push(
        (event as CustomEvent<DispatchedCompareChatDetail>).detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);

    try {
      const Wrapper = createProvidersWrapper();
      render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_PRIMARY_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      const askBtn = await screen.findByTestId("compare-ask-chat-btn");
      expect(screen.getByTestId("compare-in-book-NVDA")).toBeInTheDocument();
      expect(screen.getByTestId("compare-in-book-0700.HK")).toBeInTheDocument();

      fireEvent.click(askBtn);

      expect(dispatched).toHaveLength(1);
      const prompt = dispatched[0]?.prompt ?? "";
      expect(prompt).not.toContain("$");
      expect(prompt).not.toContain("185");
      expect(prompt).not.toContain("600");
      expect(prompt).not.toContain("112.5");
      expect(prompt).not.toContain("355");
      expect(prompt).not.toContain("25,000");
      expect(prompt).not.toContain("tranche");
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);
    }
  });

  it("11. coexists cleanly with column Ask Chat buttons and all compare-edge-summary actions", async () => {
    const dispatched: DispatchedCompareChatDetail[] = [];
    const onOpenChat = (event: Event) => {
      dispatched.push(
        (event as CustomEvent<DispatchedCompareChatDetail>).detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);

    try {
      const Wrapper = createProvidersWrapper();
      render(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_PRIMARY_CARDS}
          agents={CORE_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
        { wrapper: Wrapper },
      );

      const edgeSummary = await screen.findByTestId("compare-edge-summary");
      expect(
        within(edgeSummary).getByTestId("compare-pin-winner-btn"),
      ).toBeInTheDocument();
      expect(
        within(edgeSummary).getByTestId("compare-save-note-btn"),
      ).toBeInTheDocument();
      expect(
        within(edgeSummary).getByTestId("compare-ask-chat-btn"),
      ).toBeInTheDocument();
      expect(
        within(edgeSummary).getByTestId("compare-buy-check-winner-btn"),
      ).toBeInTheDocument();
      expect(
        within(edgeSummary).getByTestId("compare-size-winner-link"),
      ).toBeInTheDocument();

      // Column-level Ask Chat buttons remain uniquely selectable and dispatch ticker-only detail
      fireEvent.click(
        screen.getByRole("button", { name: /ask chat about NVDA/i }),
      );
      fireEvent.click(
        screen.getByRole("button", { name: /ask chat about 0700\.HK/i }),
      );
      expect(dispatched).toEqual([{ ticker: "NVDA" }, { ticker: "0700.HK" }]);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);
    }
  });
});

// ── Part 3: 1-Click Daily Triage Mark Both Reviewed (7 tests) ────────────────

describe("TickerComparePanel 1-click Mark Both Reviewed / Both Reviewed (HKT sync)", () => {
  it("12. hides compare-mark-both-reviewed-btn while loading or missing coverage, and renders inside compare-header-actions when both legs have coverage", async () => {
    const Wrapper = createProvidersWrapper();
    const { rerender } = render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        primaryLoading
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    expect(
      screen.queryByTestId("compare-mark-both-reviewed-btn"),
    ).not.toBeInTheDocument();

    // Uncovered peer LLY -> hidden
    rerender(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        primaryLoading={false}
        agents={CORE_AGENTS}
        initialPeerTicker="LLY"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    await waitFor(() => {
      expect(screen.getByTestId("compare-edge-summary")).toHaveTextContent(
        "Awaiting Peer",
      );
    });
    expect(
      screen.queryByTestId("compare-mark-both-reviewed-btn"),
    ).not.toBeInTheDocument();

    // Covered peer 0700.HK -> renders inside compare-header-actions
    rerender(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        primaryLoading={false}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const headerActions = screen.getByTestId("compare-header-actions");
    const reviewBtn = await within(headerActions).findByTestId(
      "compare-mark-both-reviewed-btn",
    );
    expect(reviewBtn.tagName).toBe("BUTTON");
    expect(reviewBtn).toHaveAttribute("type", "button");
    expect(reviewBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewBtn).toHaveAttribute("data-reviewed", "false");
    expect(reviewBtn.textContent?.trim()).toBe("Mark Both Reviewed");
    expect(reviewBtn.textContent).not.toContain("✓");
    expect(reviewBtn.textContent).not.toContain("✔");
    expect(reviewBtn.querySelectorAll("svg")).toHaveLength(1);
  });

  it("13. marks both NVDA and 0700.HK reviewed in 1 click, plays complete sound, and flips to solid emerald Both Reviewed with single Check SVG and zero duplicate checkmark", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const Wrapper = createProvidersWrapper();

    render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const reviewBtn = await screen.findByTestId(
      "compare-mark-both-reviewed-btn",
    );
    fireEvent.click(reviewBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(readStoredReviewed()).toEqual(["NVDA", "0700.HK"]);

    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewBtn).toHaveAttribute("data-reviewed", "true");
    expect(reviewBtn.textContent?.trim()).toBe("Both Reviewed");
    expect(reviewBtn.textContent).not.toContain("✓");
    expect(reviewBtn.textContent).not.toContain("✔");
    expect(reviewBtn.querySelectorAll("svg")).toHaveLength(1);

    // Exact solid emerald verified light/dark classes
    expect(reviewBtn.className).toContain("border-emerald-600/45");
    expect(reviewBtn.className).toContain("bg-emerald-50");
    expect(reviewBtn.className).toContain("text-emerald-800");
    expect(reviewBtn.className).toContain("dark:border-emerald-500/45");
    expect(reviewBtn.className).toContain("dark:bg-emerald-950/70");
    expect(reviewBtn.className).toContain("dark:text-emerald-300");
  });

  it("14. clicking Both Reviewed again unmarks both legs cleanly, plays tick sound, and preserves unrelated reviewed tickers", async () => {
    seedReviewed(["MSFT"]);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const Wrapper = createProvidersWrapper();

    render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const reviewBtn = await screen.findByTestId(
      "compare-mark-both-reviewed-btn",
    );

    // First click marks NVDA & 0700.HK alongside MSFT
    fireEvent.click(reviewBtn);
    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(readStoredReviewed()).toEqual(["MSFT", "NVDA", "0700.HK"]);

    // Second click unmarks NVDA & 0700.HK while keeping MSFT untouched
    soundSpy.mockClear();
    fireEvent.click(reviewBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(reviewBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewBtn).toHaveAttribute("data-reviewed", "false");
    expect(reviewBtn.textContent?.trim()).toBe("Mark Both Reviewed");
    expect(reviewBtn.className).not.toContain("bg-emerald-50");
    expect(readStoredReviewed()).toEqual(["MSFT"]);
  });

  it("15. displays Mark 0700.HK Reviewed when primary NVDA is already reviewed and marks only the unreviewed leg without unmarking NVDA", async () => {
    seedReviewed(["NVDA"]);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const Wrapper = createProvidersWrapper();

    render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const reviewBtn = await screen.findByTestId(
      "compare-mark-both-reviewed-btn",
    );
    expect(reviewBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewBtn).toHaveAttribute("data-reviewed", "false");
    expect(reviewBtn.textContent?.trim()).toBe("Mark 0700.HK Reviewed");
    expect(reviewBtn).toHaveAttribute(
      "aria-label",
      "Mark 0700.HK reviewed today",
    );

    fireEvent.click(reviewBtn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(readStoredReviewed()).toEqual(["NVDA", "0700.HK"]);
    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewBtn).toHaveAttribute("data-reviewed", "true");
    expect(reviewBtn.textContent?.trim()).toBe("Both Reviewed");
  });

  it("16. displays Mark NVDA Reviewed when peer 0700.HK is already reviewed and marks only NVDA in 1 click", async () => {
    seedReviewed(["0700.HK"]);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const Wrapper = createProvidersWrapper();

    render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const reviewBtn = await screen.findByTestId(
      "compare-mark-both-reviewed-btn",
    );
    expect(reviewBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewBtn.textContent?.trim()).toBe("Mark NVDA Reviewed");

    fireEvent.click(reviewBtn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(readStoredReviewed()).toEqual(["0700.HK", "NVDA"]);
    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewBtn.textContent?.trim()).toBe("Both Reviewed");
  });

  it("17. canonicalizes HKEX aliases seamlessly (700.HK <-> 0700.HK <-> 00700.HK) on read, write, and unmark", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const Wrapper = createProvidersWrapper();

    // 1) Pre-seeded unpadded 700.HK is recognized when peer is 0700.HK
    seedReviewed(["700.HK", "00700.HK", "MSFT"]);

    const { rerender } = render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const reviewBtn = await screen.findByTestId(
      "compare-mark-both-reviewed-btn",
    );
    expect(reviewBtn.textContent?.trim()).toBe("Mark NVDA Reviewed");

    // Mark NVDA -> both become reviewed; then unmark both -> removes NVDA AND both Tencent alias keys
    fireEvent.click(reviewBtn);
    expect(reviewBtn.textContent?.trim()).toBe("Both Reviewed");

    soundSpy.mockClear();
    fireEvent.click(reviewBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(readStoredReviewed()).toEqual(["MSFT"]);

    // 2) Marking an unpadded peer leg (700.HK) writes canonical 0700.HK
    rerender(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const unpaddedPeerBtn = await screen.findByTestId(
      "compare-mark-both-reviewed-btn",
    );
    fireEvent.click(unpaddedPeerBtn);
    expect(readStoredReviewed()).toEqual(["MSFT", "NVDA", "0700.HK"]);
    expect(unpaddedPeerBtn).toHaveAttribute("aria-pressed", "true");
  });

  it("18. live-syncs across external commute-review-store events, cross-tab StorageEvents, and peer switching with zero console errors", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const Wrapper = createProvidersWrapper();

    render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const reviewBtn = await screen.findByTestId(
      "compare-mark-both-reviewed-btn",
    );
    expect(reviewBtn.textContent?.trim()).toBe("Mark Both Reviewed");

    // External same-tab triage update marks both NVDA and 0700.HK
    act(() => {
      seedReviewed(["NVDA", "0700.HK"]);
    });
    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewBtn.textContent?.trim()).toBe("Both Reviewed");

    // Switching peer to unreviewed MSFT updates live without setState in useEffect
    fireEvent.click(screen.getByRole("button", { name: "MSFT" }));
    await waitFor(() => {
      expect(
        screen.getByTestId("compare-mark-both-reviewed-btn").textContent?.trim(),
      ).toBe("Mark MSFT Reviewed");
    });

    // Cross-tab StorageEvent clears all reviewed tickers -> reverts to Mark Both Reviewed
    act(() => {
      window.localStorage.removeItem(getCommuteReviewedStorageKey());
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: getCommuteReviewedStorageKey(),
          newValue: null,
        }),
      );
    });
    expect(
      screen.getByTestId("compare-mark-both-reviewed-btn").textContent?.trim(),
    ).toBe("Mark Both Reviewed");
    expect(errorSpy).not.toHaveBeenCalled();
  });
});

// ── Part 4: Print, Mobile-Safe Overflow & Static Craft Guardrails (2 tests) ─

describe("TickerComparePanel Ask Chat & Mark Both Reviewed craft guardrails", () => {
  it("19. applies print suppression, mobile-safe wrapping classes, and zero nested interactive controls on both new buttons", async () => {
    const Wrapper = createProvidersWrapper();
    const { container } = render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const askBtn = await screen.findByTestId("compare-ask-chat-btn");
    const reviewBtn = screen.getByTestId("compare-mark-both-reviewed-btn");

    for (const btn of [askBtn, reviewBtn]) {
      expect(btn.className).toContain("al-print-hide");
      expect(btn.className).toContain("print:hidden");
      expect(btn.className).toContain("min-w-0");
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).toContain("shrink-0");
      expect(btn.className).toContain("whitespace-nowrap");
      expect(btn.closest("a")).toBeNull();
    }

    const headerActions = screen.getByTestId("compare-header-actions");
    expect(headerActions.className).toContain("min-w-0");
    expect(headerActions.className).toContain("max-w-full");
    expect(headerActions.className).toContain("flex-wrap");

    expect(container.querySelector("a button")).toBeNull();
    expect(container.querySelector("button a")).toBeNull();
  });

  it("20. enforces zero banned glass/blur tokens and zero local home paths across TickerComparePanel.tsx", () => {
    const componentPath = path.resolve(
      __dirname,
      "../components/TickerComparePanel.tsx",
    );
    const source = fs.readFileSync(componentPath, "utf8");
    const bannedGlass = ["al", "glass"].join("-");
    const bannedBlur = ["backdrop", "blur"].join("-");
    const bannedDrivePath = ["C:", "Users", ""].join("\\");

    expect(source).not.toContain(bannedGlass);
    expect(source).not.toContain(bannedBlur);
    expect(source).not.toContain(bannedDrivePath);
    expect(source).toContain("export function buildCompareAskChatPrompt");
    expect(source).toContain("useCommuteReviewed");
  });
});
