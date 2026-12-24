/**
 * Cycle 168 Track 168C (148th Vitest suite — 18 focused tests):
 * TickerComparePanel Desk Divergence Spotlight & `Differences Only` Specialist Filter
 * - 7 pure unit tests for `computeCompareDeskDivergences`
 * - 11 component tests for `compare-divergence-summary`, `compare-differences-only-toggle`,
 *   dual-leg `data-desk-key` / `data-divergent` filtering, brushed-gold active craft &
 *   `playDeskSound("tick")`, zero-useEffect auto-disengage on aligned & all-divergent peers,
 *   canonical CTA preservation (`Copy Compare Brief`, `Save Edge to Note`, `Pin Winner`,
 *   `Buy Check Winner`), print/mobile hygiene, and zero `.al-glass` / `backdrop-blur` / `.al-chip-btn`.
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
  TickerComparePanel,
  clearCompareCatalystCache,
  clearCompareQuoteCache,
  computeCompareDeskDivergences,
  type SpecialistVoteSlot,
} from "@/components/TickerComparePanel";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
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

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Momentum checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Valuation checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Risk checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
];

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 5001,
    ticker: "NVDA",
    run_id: "run-5001",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Foundry demand and rack utilization remain firm.",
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
    numerical_claims: [{ claim: "DC revenue +42%", verified: true, source: "10-Q" }],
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
 * Primary NVDA desk posture (with live spot/stop/target so Buy Check Winner renders):
 * - Supply Chain: BULLISH 5
 * - Momentum:     BULLISH 4
 * - Value:        NEUTRAL 3
 * - Risk:         BEARISH 4
 */
const NVDA_PRIMARY_CARDS: SignalCard[] = [
  makeCard({
    id: 5101,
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
    id: 5102,
    ticker: "NVDA",
    agent_id: 2,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.88,
  }),
  makeCard({
    id: 5103,
    ticker: "NVDA",
    agent_id: 3,
    signal: "NEUTRAL",
    conviction: 3,
    confidence: 0.84,
  }),
  makeCard({
    id: 5104,
    ticker: "NVDA",
    agent_id: 4,
    signal: "BEARISH",
    conviction: 4,
    confidence: 0.86,
  }),
];

/**
 * Mixed peer (0700.HK vs NVDA -> 2/4 desks diverge):
 * - Supply Chain: BULLISH 4 (aligned: same stance, 1-pt conviction gap vs 5)
 * - Momentum:     BULLISH 2 (divergent: same stance, 2-pt conviction gap vs 4)
 * - Value:        BEARISH 3 (divergent: stance differs vs NEUTRAL)
 * - Risk:         BEARISH 4 (aligned: identical)
 */
const MIXED_PEER_0700_CARDS: SignalCard[] = [
  makeCard({
    id: 5201,
    ticker: "0700.HK",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.76,
    key_catalyst: "WeChat Video Accounts monetization expanding.",
    key_risk: "Domestic regulatory review cadence.",
  }),
  makeCard({
    id: 5202,
    ticker: "0700.HK",
    agent_id: 2,
    signal: "BULLISH",
    conviction: 2,
    confidence: 0.72,
  }),
  makeCard({
    id: 5203,
    ticker: "0700.HK",
    agent_id: 3,
    signal: "BEARISH",
    conviction: 3,
    confidence: 0.74,
  }),
  makeCard({
    id: 5204,
    ticker: "0700.HK",
    agent_id: 4,
    signal: "BEARISH",
    conviction: 4,
    confidence: 0.74,
  }),
];

/**
 * All-aligned peer (MSFT vs NVDA -> All 4 desks aligned):
 * - Supply Chain: BULLISH 4 (1-pt gap -> aligned)
 * - Momentum:     BULLISH 4 (exact -> aligned)
 * - Value:        NEUTRAL 3 (exact -> aligned)
 * - Risk:         BEARISH 3 (1-pt gap -> aligned)
 */
const ALIGNED_PEER_MSFT_CARDS: SignalCard[] = [
  makeCard({
    id: 5301,
    ticker: "MSFT",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.84,
  }),
  makeCard({
    id: 5302,
    ticker: "MSFT",
    agent_id: 2,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.82,
  }),
  makeCard({
    id: 5303,
    ticker: "MSFT",
    agent_id: 3,
    signal: "NEUTRAL",
    conviction: 3,
    confidence: 0.8,
  }),
  makeCard({
    id: 5304,
    ticker: "MSFT",
    agent_id: 4,
    signal: "BEARISH",
    conviction: 3,
    confidence: 0.8,
  }),
];

/**
 * All-divergent peer (LLY vs NVDA -> 4/4 desks diverge):
 * - Supply Chain: BEARISH 4 (stance differs)
 * - Momentum:     BULLISH 2 (2-pt conviction gap vs 4)
 * - Value:        BULLISH 4 (stance differs)
 * - Risk:         BULLISH 3 (stance differs)
 */
const ALL_DIVERGENT_PEER_LLY_CARDS: SignalCard[] = [
  makeCard({
    id: 5401,
    ticker: "LLY",
    agent_id: 1,
    signal: "BEARISH",
    conviction: 4,
    confidence: 0.8,
  }),
  makeCard({
    id: 5402,
    ticker: "LLY",
    agent_id: 2,
    signal: "BULLISH",
    conviction: 2,
    confidence: 0.78,
  }),
  makeCard({
    id: 5403,
    ticker: "LLY",
    agent_id: 3,
    signal: "BULLISH",
    conviction: 4,
    confidence: 0.82,
  }),
  makeCard({
    id: 5404,
    ticker: "LLY",
    agent_id: 4,
    signal: "BULLISH",
    conviction: 3,
    confidence: 0.79,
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

function getColumnDeskRows(role: "primary" | "peer"): HTMLElement[] {
  const col = screen.getByTestId(`compare-col-${role}`);
  const list = within(col).getByRole("list", {
    name: /specialist alignment/i,
  });
  return within(list).getAllByRole("listitem");
}

function setupPeerApiMocks(
  overrides: Record<string, SignalCard[]> = {},
): void {
  const peerMap: Record<string, SignalCard[]> = {
    "0700.HK": MIXED_PEER_0700_CARDS,
    MSFT: ALIGNED_PEER_MSFT_CARDS,
    LLY: ALL_DIVERGENT_PEER_LLY_CARDS,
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
    as_of: "2026-12-23T00:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: 1766448000,
    count: 0,
    rows: [],
  });
}

beforeEach(() => {
  window.localStorage.clear();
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
  vi.restoreAllMocks();
  vi.clearAllMocks();
  clearCompareCatalystCache();
  clearCompareQuoteCache();
  clearPinnedTickers();
  clearTickerNotes();
  clearPortfolioState();
  clearTradeJournal();
  clearAllLevelAlerts();
});

// ── Part 1: Pure Unit Tests for computeCompareDeskDivergences (7 tests) ──────

describe("computeCompareDeskDivergences (pure helper)", () => {
  it("1. returns allAligned: true when stances and convictions match across all desks", () => {
    const votes: SpecialistVoteSlot[] = [
      { key: "Supply Chain", label: "Supply Chain", signal: "BULLISH", conviction: 5 },
      { key: "Momentum", label: "Momentum", signal: "BULLISH", conviction: 4 },
      { key: "Value", label: "Value", signal: "NEUTRAL", conviction: 3 },
      { key: "Risk", label: "Risk", signal: "BEARISH", conviction: 4 },
    ];

    const summary = computeCompareDeskDivergences(votes, votes);

    expect(summary).toEqual({
      divergentDeskKeys: [],
      alignedDeskKeys: ["Supply Chain", "Momentum", "Value", "Risk"],
      comparedCount: 4,
      divergenceCount: 0,
      allAligned: true,
    });
  });

  it("2. marks desks with opposite stances (BULLISH vs BEARISH) as divergent", () => {
    const primary: SpecialistVoteSlot[] = [
      { key: "Supply Chain", label: "Supply Chain", signal: "BULLISH", conviction: 4 },
      { key: "Risk", label: "Risk", signal: "BEARISH", conviction: 4 },
    ];
    const peer: SpecialistVoteSlot[] = [
      { key: "Supply Chain", label: "Supply Chain", signal: "BEARISH", conviction: 4 },
      { key: "Risk", label: "Risk", signal: "BEARISH", conviction: 4 },
    ];

    const summary = computeCompareDeskDivergences(primary, peer);

    expect(summary.divergentDeskKeys).toEqual(["Supply Chain"]);
    expect(summary.alignedDeskKeys).toEqual(["Risk"]);
    expect(summary.comparedCount).toBe(2);
    expect(summary.divergenceCount).toBe(1);
    expect(summary.allAligned).toBe(false);
  });

  it("3. marks same-stance desks with a >= 2 conviction gap (5 vs 3) as divergent", () => {
    const primary: SpecialistVoteSlot[] = [
      { key: "Supply Chain", label: "Supply Chain", signal: "BULLISH", conviction: 5 },
      { key: "Momentum", label: "Momentum", signal: "BULLISH", conviction: 2 },
    ];
    const peer: SpecialistVoteSlot[] = [
      { key: "Supply Chain", label: "Supply Chain", signal: "BULLISH", conviction: 3 },
      { key: "Momentum", label: "Momentum", signal: "BULLISH", conviction: 5 },
    ];

    const summary = computeCompareDeskDivergences(primary, peer);

    expect(summary.divergentDeskKeys).toEqual(["Supply Chain", "Momentum"]);
    expect(summary.alignedDeskKeys).toEqual([]);
    expect(summary.comparedCount).toBe(2);
    expect(summary.divergenceCount).toBe(2);
    expect(summary.allAligned).toBe(false);
  });

  it("4. keeps same-stance desks with a 1-pt conviction gap (4 vs 3) aligned", () => {
    const primary: SpecialistVoteSlot[] = [
      { key: "Supply Chain", label: "Supply Chain", signal: "BULLISH", conviction: 4 },
      { key: "Value", label: "Value", signal: "NEUTRAL", conviction: 3 },
    ];
    const peer: SpecialistVoteSlot[] = [
      { key: "Supply Chain", label: "Supply Chain", signal: "BULLISH", conviction: 3 },
      { key: "Value", label: "Value", signal: "NEUTRAL", conviction: null },
    ];

    const summary = computeCompareDeskDivergences(primary, peer);

    expect(summary.divergentDeskKeys).toEqual([]);
    expect(summary.alignedDeskKeys).toEqual(["Supply Chain", "Value"]);
    expect(summary.comparedCount).toBe(2);
    expect(summary.divergenceCount).toBe(0);
    expect(summary.allAligned).toBe(true);
  });

  it("5. marks one-sided missing desk coverage as divergent and ignores desks missing on both legs", () => {
    const primary: SpecialistVoteSlot[] = [
      { key: "Supply Chain", label: "Supply Chain", signal: "BULLISH", conviction: 4 },
      { key: "Momentum", label: "Momentum", signal: "BULLISH", conviction: 4 },
      { key: "Value", label: "Value", signal: null, conviction: null },
      { key: "Risk", label: "Risk", signal: null, conviction: null },
    ];
    const peer: SpecialistVoteSlot[] = [
      { key: "Supply Chain", label: "Supply Chain", signal: "BULLISH", conviction: 4 },
      { key: "Momentum", label: "Momentum", signal: null, conviction: null },
      { key: "Value", label: "Value", signal: "BEARISH", conviction: 3 },
      { key: "Risk", label: "Risk", signal: null, conviction: null },
      { key: "agent:99", label: "Macro", signal: "NEUTRAL", conviction: 3 },
    ];

    const summary = computeCompareDeskDivergences(primary, peer);

    expect(summary.alignedDeskKeys).toEqual(["Supply Chain"]);
    expect(summary.divergentDeskKeys).toEqual(["Momentum", "Value", "agent:99"]);
    expect(summary.comparedCount).toBe(4);
    expect(summary.divergenceCount).toBe(3);
    expect(summary.allAligned).toBe(false);
  });

  it("6. returns zeroed non-aligned summary for empty votes arrays", () => {
    const empty = computeCompareDeskDivergences([], []);
    expect(empty).toEqual({
      divergentDeskKeys: [],
      alignedDeskKeys: [],
      comparedCount: 0,
      divergenceCount: 0,
      allAligned: false,
    });
  });

  it("7. never mutates deeply frozen input arrays/slots and supports label-fallback matching", () => {
    const primary = Object.freeze([
      Object.freeze({
        key: "desk-supply",
        label: "Supply Chain",
        signal: "BULLISH" as const,
        conviction: 5,
      }),
      Object.freeze({
        key: "desk-risk",
        label: "Risk",
        signal: "BEARISH" as const,
        conviction: 3,
      }),
    ]);
    const peer = Object.freeze([
      Object.freeze({
        key: "peer-supply",
        label: "Supply Chain",
        signal: "BEARISH" as const,
        conviction: 3,
      }),
      Object.freeze({
        key: "peer-risk",
        label: "Risk",
        signal: "BEARISH" as const,
        conviction: 4,
      }),
    ]);

    const summary = computeCompareDeskDivergences(primary, peer);

    expect(summary).toEqual({
      divergentDeskKeys: ["desk-supply"],
      alignedDeskKeys: ["desk-risk"],
      comparedCount: 2,
      divergenceCount: 1,
      allAligned: false,
    });
    expect(primary[0].signal).toBe("BULLISH");
    expect(peer[0].signal).toBe("BEARISH");
  });
});

// ── Part 2: Component Tests for TickerComparePanel Divergence Filter (11 tests) ─

describe("TickerComparePanel desk divergence spotlight & Differences Only filter", () => {
  it("8. renders compare-divergence-summary pill with exact X/4 desks diverge count and marks specialist desk chips with data-desk-key & data-divergent", async () => {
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

    const summaryPill = await screen.findByTestId("compare-divergence-summary");
    expect(summaryPill).toHaveTextContent("2/4 desks diverge");
    expect(summaryPill).toHaveAttribute("data-all-aligned", "false");
    expect(summaryPill).toHaveAttribute("data-divergence-count", "2");
    expect(summaryPill).toHaveAttribute("data-compared-count", "4");

    for (const role of ["primary", "peer"] as const) {
      const rows = getColumnDeskRows(role);
      expect(rows).toHaveLength(4);
      expect(
        rows.map((row) => ({
          key: row.getAttribute("data-desk-key"),
          divergent: row.getAttribute("data-divergent"),
        })),
      ).toEqual([
        { key: "Supply Chain", divergent: "false" },
        { key: "Momentum", divergent: "true" },
        { key: "Value", divergent: "true" },
        { key: "Risk", divergent: "false" },
      ]);
    }
  });

  it("9. hides compare-differences-only-toggle and displays All 4 desks aligned when all 4 desks align", async () => {
    const Wrapper = createProvidersWrapper();
    render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="MSFT"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const summaryPill = await screen.findByTestId("compare-divergence-summary");
    expect(summaryPill).toHaveTextContent("All 4 desks aligned");
    expect(summaryPill).toHaveAttribute("data-all-aligned", "true");
    expect(
      screen.queryByTestId("compare-differences-only-toggle"),
    ).not.toBeInTheDocument();

    expect(getColumnDeskRows("primary")).toHaveLength(4);
    expect(getColumnDeskRows("peer")).toHaveLength(4);
    for (const row of [
      ...getColumnDeskRows("primary"),
      ...getColumnDeskRows("peer"),
    ]) {
      expect(row).toHaveAttribute("data-divergent", "false");
    }
  });

  it("10. hides compare-differences-only-toggle and displays 4/4 desks diverge when all 4 desks diverge", async () => {
    const Wrapper = createProvidersWrapper();
    render(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_PRIMARY_CARDS}
        agents={CORE_AGENTS}
        initialPeerTicker="LLY"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
      { wrapper: Wrapper },
    );

    const summaryPill = await screen.findByTestId("compare-divergence-summary");
    expect(summaryPill).toHaveTextContent("4/4 desks diverge");
    expect(summaryPill).toHaveAttribute("data-all-aligned", "false");
    expect(
      screen.queryByTestId("compare-differences-only-toggle"),
    ).not.toBeInTheDocument();

    expect(getColumnDeskRows("primary")).toHaveLength(4);
    expect(getColumnDeskRows("peer")).toHaveLength(4);
    for (const row of [
      ...getColumnDeskRows("primary"),
      ...getColumnDeskRows("peer"),
    ]) {
      expect(row).toHaveAttribute("data-divergent", "true");
    }
  });

  it("11. shows Differences Only (N) toggle when mixed, defaulting inactive with aria-pressed='false' and data-active='false'", async () => {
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

    const toggle = await screen.findByTestId("compare-differences-only-toggle");
    expect(toggle).toHaveTextContent("Differences Only (2)");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(toggle).toHaveAttribute("data-active", "false");
    expect(toggle.className).toContain("border-[var(--al-outline)]");
    expect(toggle.className).not.toContain("bg-[#fef9eb]");
  });

  it("12. clicking Differences Only filters specialist desk rows to strictly data-divergent='true' on BOTH legs with brushed-gold active state and tick audio", async () => {
    const playSoundSpy = vi.spyOn(deskAudio, "playDeskSound");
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

    const toggle = await screen.findByTestId("compare-differences-only-toggle");
    fireEvent.click(toggle);

    expect(playSoundSpy).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(toggle).toHaveAttribute("data-active", "true");
    expect(toggle.className).toContain("border-[var(--al-gold)]");
    expect(toggle.className).toContain("bg-[#fef9eb]");
    expect(toggle.className).toContain("text-[#7c5a00]");
    expect(toggle.className).toContain("dark:bg-[#241d0c]");
    expect(toggle.className).toContain("dark:text-[#f5d57a]");

    for (const role of ["primary", "peer"] as const) {
      const rows = getColumnDeskRows(role);
      expect(rows).toHaveLength(2);
      expect(rows.map((r) => r.getAttribute("data-desk-key"))).toEqual([
        "Momentum",
        "Value",
      ]);
      for (const row of rows) {
        expect(row).toHaveAttribute("data-divergent", "true");
      }
    }
  });

  it("13. clicking Differences Only again restores all 4 specialist desks on BOTH legs and plays tick audio", async () => {
    const playSoundSpy = vi.spyOn(deskAudio, "playDeskSound");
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

    const toggle = await screen.findByTestId("compare-differences-only-toggle");
    fireEvent.click(toggle);
    expect(getColumnDeskRows("primary")).toHaveLength(2);
    expect(getColumnDeskRows("peer")).toHaveLength(2);

    playSoundSpy.mockClear();
    fireEvent.click(toggle);

    expect(playSoundSpy).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(toggle).toHaveAttribute("data-active", "false");
    expect(getColumnDeskRows("primary")).toHaveLength(4);
    expect(getColumnDeskRows("peer")).toHaveLength(4);
  });

  it("14. auto-disengages cleanly when switching peer ticker to an aligned peer with zero console/useEffect warnings", async () => {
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

    const toggle = await screen.findByTestId("compare-differences-only-toggle");
    fireEvent.click(toggle);
    expect(getColumnDeskRows("primary")).toHaveLength(2);
    expect(getColumnDeskRows("peer")).toHaveLength(2);

    // Switch peer to MSFT (all 4 desks aligned) -> auto-disengages cleanly!
    fireEvent.click(screen.getByRole("button", { name: "MSFT" }));

    await waitFor(() => {
      expect(
        screen.getByTestId("compare-divergence-summary"),
      ).toHaveTextContent("All 4 desks aligned");
    });
    expect(
      screen.queryByTestId("compare-differences-only-toggle"),
    ).not.toBeInTheDocument();
    expect(getColumnDeskRows("primary")).toHaveLength(4);
    expect(getColumnDeskRows("peer")).toHaveLength(4);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("15. auto-disengages cleanly when switching peer ticker to an all-divergent peer (never hides all rows)", async () => {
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

    fireEvent.click(
      await screen.findByTestId("compare-differences-only-toggle"),
    );
    expect(getColumnDeskRows("primary")).toHaveLength(2);

    // Switch peer to LLY (all 4 desks diverge -> filtering is redundant)
    fireEvent.click(screen.getByRole("button", { name: "LLY" }));

    await waitFor(() => {
      expect(
        screen.getByTestId("compare-divergence-summary"),
      ).toHaveTextContent("4/4 desks diverge");
    });
    expect(
      screen.queryByTestId("compare-differences-only-toggle"),
    ).not.toBeInTheDocument();
    expect(getColumnDeskRows("primary")).toHaveLength(4);
    expect(getColumnDeskRows("peer")).toHaveLength(4);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("16. preserves Copy Compare Brief, Save Edge to Note, Pin Winner, and Buy Check Winner while Differences Only is active", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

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

    const toggle = await screen.findByTestId("compare-differences-only-toggle");
    fireEvent.click(toggle);
    expect(getColumnDeskRows("primary")).toHaveLength(2);

    const edgeBanner = await screen.findByTestId("compare-edge-summary");
    expect(edgeBanner).toHaveAttribute("data-winner", "NVDA");

    // 1. Copy Compare Brief works
    const copyBtn = screen.getByTestId("compare-copy-brief-btn");
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0]?.[0]).toContain("NVDA vs 0700.HK");

    // 2. Save Edge to Note works
    const saveNoteBtn = within(edgeBanner).getByTestId("compare-save-note-btn");
    fireEvent.click(saveNoteBtn);
    expect(saveNoteBtn).toHaveAttribute("data-saved", "true");

    // 3. Pin Winner works
    const pinWinnerBtn = within(edgeBanner).getByTestId("compare-pin-winner-btn");
    expect(pinWinnerBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(pinWinnerBtn);
    expect(pinWinnerBtn).toHaveAttribute("aria-pressed", "true");

    // 4. Buy Check Winner opens modal cleanly
    const buyCheckBtn = within(edgeBanner).getByTestId(
      "compare-buy-check-winner-btn",
    );
    fireEvent.click(buyCheckBtn);
    expect(
      await screen.findByTestId("buy-reality-check-modal"),
    ).toBeInTheDocument();

    // Differences Only stays engaged underneath
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(getColumnDeskRows("primary")).toHaveLength(2);
    expect(getColumnDeskRows("peer")).toHaveLength(2);
  });

  it("17. applies print:hidden / al-print-hide suppression on the filter toggle and mobile-safe wrapping on divergence controls", async () => {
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

    const bar = await screen.findByTestId("compare-desk-divergence-bar");
    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(bar.className).toContain("flex-wrap");

    const summaryPill = screen.getByTestId("compare-divergence-summary");
    expect(summaryPill.className).toContain("min-w-0");
    expect(summaryPill.className).toContain("max-w-full");
    expect(summaryPill.className).toContain("shrink-0");
    expect(summaryPill.className).toContain("whitespace-nowrap");

    const toggle = screen.getByTestId("compare-differences-only-toggle");
    expect(toggle.className).toContain("al-print-hide");
    expect(toggle.className).toContain("print:hidden");
    expect(toggle.className).toContain("max-w-full");
    expect(toggle.className).toContain("shrink-0");
    expect(toggle.className).toContain("whitespace-nowrap");
  });

  it("18. enforces zero .al-glass, zero backdrop-blur, zero .al-chip-btn on new divergence pills, and zero nested interactive elements", async () => {
    const componentPath = path.resolve(
      __dirname,
      "../components/TickerComparePanel.tsx",
    );
    const source = fs.readFileSync(componentPath, "utf8");
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);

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

    const toggle = await screen.findByTestId("compare-differences-only-toggle");
    const summaryPill = screen.getByTestId("compare-divergence-summary");

    // Inactive check
    expect(toggle.className).not.toContain("al-chip-btn");
    expect(summaryPill.className).not.toContain("al-chip-btn");

    // Active check
    fireEvent.click(toggle);
    expect(toggle.className).not.toContain("al-chip-btn");
    expect(toggle.className).toContain("border-[var(--al-gold)]");
    expect(toggle.className).toContain("bg-[#fef9eb]");
    expect(toggle.className).toContain("text-[#7c5a00]");
    expect(toggle.className).toContain("dark:bg-[#241d0c]");
    expect(toggle.className).toContain("dark:text-[#f5d57a]");

    const panel = screen.getByTestId("ticker-compare-panel");
    expect(panel.innerHTML).not.toMatch(/\bal-glass\b|backdrop-blur/);
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector("a button")).toBeNull();
    expect(container.querySelector("button a")).toBeNull();
  });
});
