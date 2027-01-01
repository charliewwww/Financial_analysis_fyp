/**
 * Unit & component tests for Cycle 182 Track 182A (185th Vitest suite):
 * - Exported pure helpers: `sortSpecialistAgentLanes`, `buildSpecialistCardMarkdown`,
 *   and `buildSpecialistCardNoteText`
 * - Conditional 3-lens specialist lane sort bar (`desk-specialist-sort-bar`)
 *   inside `#desk-specialist-cards` (`Default` / `Conviction` / `Evidence %`)
 * - Per-card 1-click `Copy Card` (`desk-card-copy-${id}`) & `Save Note`
 *   (`desk-card-note-${id}`) inside `AgentLane` footer with 2s emerald confirmation,
 *   unmount timer cleanup, card-scoped state, and surface hygiene guards.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildSpecialistCardMarkdown,
  buildSpecialistCardNoteText,
  clearTickerHeroCatalystCache,
  sortSpecialistAgentLanes,
  TickerBoard,
  type SpecialistLaneSortMode,
} from "@/components/TickerBoard";
import { clearPlannerCatalystCache } from "@/components/TradeDisciplinePlanner";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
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
  fetchMarketCatalysts: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchModelCatalog: vi.fn(),
  fetchVectorDbStats: vi.fn(),
  fetchWatchlist: vi.fn(),
  addToWatchlist: vi.fn(),
  removeFromWatchlist: vi.fn(),
  createBatch: vi.fn(),
  fetchChiefVerdict: vi.fn(),
  fetchTickerDossier: vi.fn(),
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
    conviction: 4,
    one_line:
      "**CoWoS** wafer allocation confirms accelerating Blackwell rack shipments [SOURCE: Reuters].",
    key_catalyst:
      "Hyperscaler AI capex guidance raised 22% YoY for upcoming quarters [SOURCE: SEC 10-Q].",
    key_risk:
      "Daily close below **$180.00** on tightened export rules invalidates setup [SOURCE: BIS].",
    confidence: 0.88,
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
    numerical_claims: [
      { claim: "Data Center revenue +42% YoY", verified: true, source: "10-Q" },
    ],
    sector_context: "AI Semiconductors",
    created_at: "2026-12-23T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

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
  signalsByTicker: Record<string, SignalCard[]>,
  agents: AgentSummary[] = CORE_AGENTS,
) {
  const api = await import("@/lib/api");
  vi.mocked(api.fetchMe).mockResolvedValue({
    id: 1,
    email: "desk@fund.io",
    username: "Desk Lead",
    saved_sectors: [],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: null,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  });
  vi.mocked(api.fetchAgents).mockResolvedValue(agents);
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
    return all.find((card) => card.id === id) ?? all[0] ?? makeCard();
  });
  vi.mocked(api.fetchRuns).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 8,
  });
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.fetchMarkets).mockResolvedValue([]);
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-23T10:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    sectors: [],
  });
  vi.mocked(api.fetchTickerDossier).mockResolvedValue(null);
  return api;
}

function getRenderedLaneOrder(): number[] {
  const section = document.getElementById("desk-specialist-cards");
  if (!section) return [];
  const cards = section.querySelectorAll<HTMLElement>(
    '[data-testid^="desk-lane-card-"]',
  );
  return Array.from(cards).map((el) =>
    Number((el.getAttribute("data-testid") ?? "").replace("desk-lane-card-", "")),
  );
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearTickerNotes();
  clearTickerHeroCatalystCache();
  clearPlannerCatalystCache();
  window.history.replaceState({}, "", "/tickers?ticker=NVDA");
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  clearTickerNotes();
  clearTickerHeroCatalystCache();
  clearPlannerCatalystCache();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Exported Pure Helpers (8 tests) ───────────────────────────────────────

describe("Specialist card pure helpers", () => {
  // 1
  it("sortSpecialistAgentLanes preserves original order under omitted/'default' mode and never mutates frozen inputs", () => {
    const frozenAgents = Object.freeze([
      Object.freeze({ id: 1, name: "Supply Chain Analyst" }),
      Object.freeze({ id: 2, name: "Momentum Analyst" }),
      Object.freeze({ id: 3, name: "Value Analyst" }),
    ]);
    const byAgent = new Map<number, SignalCard>([
      [1, makeCard({ id: 101, agent_id: 1, conviction: 2, confidence: 0.65 })],
      [2, makeCard({ id: 102, agent_id: 2, conviction: 5, confidence: 0.95 })],
      [3, makeCard({ id: 103, agent_id: 3, conviction: 4, confidence: 0.85 })],
    ]);

    const omittedOut = sortSpecialistAgentLanes(frozenAgents, byAgent);
    const defaultOut = sortSpecialistAgentLanes(frozenAgents, byAgent, "default");

    expect(omittedOut.map((a) => a.id)).toEqual([1, 2, 3]);
    expect(defaultOut.map((a) => a.id)).toEqual([1, 2, 3]);
    expect(omittedOut).not.toBe(frozenAgents);
    expect(defaultOut).not.toBe(frozenAgents);

    // Empty and singleton inputs return fresh copies across all modes
    const empty: readonly { id: number; name: string }[] = [];
    const single = [{ id: 9, name: "Solo Analyst" }];
    for (const mode of ["default", "conviction", "evidence"] as SpecialistLaneSortMode[]) {
      const emptyOut = sortSpecialistAgentLanes(empty, byAgent, mode);
      expect(emptyOut).toEqual([]);
      expect(emptyOut).not.toBe(empty);

      const singleOut = sortSpecialistAgentLanes(single, byAgent, mode);
      expect(singleOut).toEqual(single);
      expect(singleOut).not.toBe(single);
    }
  });

  // 2
  it("sortSpecialistAgentLanes sorts descending by valid stated conviction, then unstated cards, then no-card lanes, breaking ties by original order", () => {
    const agents = [
      { id: 1, name: "Alpha (no card)" },
      { id: 2, name: "Beta (unstated flag)" },
      { id: 3, name: "Gamma (conv 4 first)" },
      { id: 4, name: "Delta (null conv)" },
      { id: 5, name: "Epsilon (conv 5)" },
      { id: 6, name: "Zeta (conv 4 second)" },
      { id: 7, name: "Eta (no card second)" },
    ];
    const byAgent = new Map<number, SignalCard>([
      [2, makeCard({ id: 202, agent_id: 2, conviction: 5, conviction_stated: false })],
      [3, makeCard({ id: 203, agent_id: 3, conviction: 4, conviction_stated: true })],
      [4, makeCard({ id: 204, agent_id: 4, conviction: null, conviction_stated: true })],
      [5, makeCard({ id: 205, agent_id: 5, conviction: 5, conviction_stated: true })],
      [6, makeCard({ id: 206, agent_id: 6, conviction: 4, conviction_stated: true })],
    ]);

    const sorted = sortSpecialistAgentLanes(agents, byAgent, "conviction");
    expect(sorted.map((a) => a.id)).toEqual([5, 3, 6, 2, 4, 1, 7]);
  });

  // 3
  it("sortSpecialistAgentLanes sorts descending by evaluated evidence confidencePct (mixed 0–1 and 0–10 scales), placing unscored and no-card lanes last with stable ties", () => {
    const agents = [
      { id: 1, name: "No Card A" },
      { id: 2, name: "Score 84% first" },
      { id: 3, name: "Unscored card" },
      { id: 4, name: "Score 92% (10-scale)" },
      { id: 5, name: "Score 84% second" },
      { id: 6, name: "No Card B" },
    ];
    const byAgent = new Map<number, SignalCard>([
      [2, makeCard({ id: 302, agent_id: 2, confidence: 0.84 })],
      [3, makeCard({ id: 303, agent_id: 3, confidence: null })],
      [4, makeCard({ id: 304, agent_id: 4, confidence: 9.2 })],
      [5, makeCard({ id: 305, agent_id: 5, confidence: 8.4 })],
    ]);

    const sorted = sortSpecialistAgentLanes(agents, byAgent, "evidence");
    expect(sorted.map((a) => a.id)).toEqual([4, 2, 5, 3, 1, 6]);
  });

  // 4
  it("buildSpecialistCardMarkdown formats concise institutional Markdown with cleaned thesis, Catalyst, Invalidation, and Card ID", () => {
    const card = makeCard({
      id: 412,
      ticker: "NVDA",
      signal: "BULLISH",
      conviction: 5,
      conviction_stated: true,
    });

    const md = buildSpecialistCardMarkdown({
      ticker: " nvda ",
      analystName: "Supply Chain Analyst",
      card,
      evidencePct: 91.4,
    });

    expect(md).toContain(
      "# NVDA · Supply Chain Analyst (BULLISH · 5/5 · 91% evidence)",
    );
    expect(md).toContain(
      "CoWoS wafer allocation confirms accelerating Blackwell rack shipments.",
    );
    expect(md).toContain(
      "- Catalyst: Hyperscaler AI capex guidance raised 22% YoY for upcoming quarters.",
    );
    expect(md).toContain(
      "- Invalidation: Daily close below $180.00 on tightened export rules invalidates setup.",
    );
    expect(md).toContain("Card #412");
    expect(md).not.toContain("[SOURCE:");
    expect(md).not.toContain("**");
  });

  // 5
  it("buildSpecialistCardMarkdown omits unstated conviction, null evidencePct, and placeholder triggers cleanly", () => {
    const card = makeCard({
      id: 419,
      ticker: "0700.HK",
      signal: "NEUTRAL",
      conviction: 5,
      conviction_stated: false,
      one_line: "WeChat Video Accounts monetization continues gradual margin lift.",
      key_catalyst: "None verified [SOURCE: TIKR].",
      key_risk: "N/A",
    });

    const md = buildSpecialistCardMarkdown({
      ticker: "",
      analystName: "Value Analyst",
      card,
      evidencePct: null,
    });

    expect(md).toContain("# 0700.HK · Value Analyst (NEUTRAL)");
    expect(md).not.toContain("/5");
    expect(md).not.toContain("% evidence");
    expect(md).not.toContain("Catalyst:");
    expect(md).not.toContain("Invalidation:");
    expect(md).not.toMatch(/none verified|n\/a/i);
    expect(md).toContain("Card #419");
  });

  // 6
  it("buildSpecialistCardNoteText builds compact single-line note with analyst, signal, conviction, evidence, and cleaned thesis", () => {
    const card = makeCard({
      signal: "BULLISH",
      conviction: 5,
      conviction_stated: true,
      one_line:
        "**Blackwell** rack yields rose steadily in Q4 checks [SOURCE: TrendForce].",
    });

    const note = buildSpecialistCardNoteText({
      analystName: "Supply Chain Analyst",
      card,
      evidencePct: 91,
    });

    expect(note).toBe(
      "[Desk · Supply Chain Analyst] BULLISH (5/5, 91%): Blackwell rack yields rose steadily in Q4 checks.",
    );
    expect(note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(note).not.toContain("[SOURCE:");
    expect(note).not.toContain("**");
  });

  // 7
  it("buildSpecialistCardNoteText falls back from empty/placeholder one_line to catalyst and omits missing metrics", () => {
    const card = makeCard({
      signal: "BEARISH",
      conviction: null,
      conviction_stated: false,
      one_line: "None verified",
      key_catalyst:
        "Southbound outflows accelerated across Hong Kong tech weights [SOURCE: HKEX].",
      key_risk: "N/A",
    });

    const note = buildSpecialistCardNoteText({
      analystName: "Risk Analyst",
      card,
      evidencePct: 82,
    });

    expect(note).toBe(
      "[Desk · Risk Analyst] BEARISH (82%): Southbound outflows accelerated across Hong Kong tech weights.",
    );
    expect(note).not.toContain("/5");
    expect(note).not.toContain("[SOURCE:");
  });

  // 8
  it("buildSpecialistCardNoteText strictly caps long multi-line theses to TICKER_NOTE_MAX_LENGTH with ellipsis and zero newlines", () => {
    const longThesis =
      "Line one\nLine two " +
      "institutional foundry utilization expansion across advanced packaging nodes ".repeat(
        6,
      );
    const card = makeCard({
      signal: "BULLISH",
      conviction: 4,
      one_line: longThesis,
    });

    const note = buildSpecialistCardNoteText({
      analystName: "Supply Chain Analyst",
      card,
      evidencePct: 88,
    });

    expect(note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(note.endsWith("…")).toBe(true);
    expect(note).not.toMatch(/[\r\n]/);
    expect(note.startsWith("[Desk · Supply Chain Analyst] BULLISH (4/5, 88%):")).toBe(
      true,
    );
  });
});

// ── 2. Conditional 3-Lens Specialist Lane Sort Bar (5 tests) ─────────────────

describe("TickerBoard 3-lens specialist lane sort bar", () => {
  // 9
  it("hides desk-specialist-sort-bar when 0 or 1 specialist agent has a published card", async () => {
    await mockBoardApis({ NVDA: [] });
    const Wrapper = createProvidersWrapper();
    const { unmount } = render(<TickerBoard initialTicker="NVDA" />, {
      wrapper: Wrapper,
    });

    await screen.findByTestId("desk-lane-card-1");
    expect(screen.queryByTestId("desk-specialist-sort-bar")).not.toBeInTheDocument();
    unmount();

    // Exactly 1 published card -> sort bar still hidden
    await mockBoardApis({
      NVDA: [makeCard({ id: 501, agent_id: 1, conviction: 5, confidence: 0.92 })],
    });
    const WrapperOne = createProvidersWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: WrapperOne });

    await screen.findByTestId("desk-card-open-501");
    expect(screen.queryByTestId("desk-specialist-sort-bar")).not.toBeInTheDocument();
  });

  // 10
  it("renders desk-specialist-sort-bar when >= 2 cards exist with group semantics, print:hidden, Light/Dark brushed-gold active styling, and lane metadata", async () => {
    await mockBoardApis({
      NVDA: [
        makeCard({ id: 601, agent_id: 1, conviction: 3, confidence: 0.78 }),
        makeCard({ id: 602, agent_id: 2, conviction: 5, confidence: 0.92 }),
      ],
    });

    const Wrapper = createProvidersWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const sortBar = await screen.findByTestId("desk-specialist-sort-bar");
    expect(sortBar).toHaveAttribute("role", "group");
    expect(sortBar).toHaveAttribute("aria-label", "Sort specialist analyst lanes");
    expect(sortBar.className).toContain("al-print-hide");
    expect(sortBar.className).toContain("print:hidden");
    expect(sortBar.className).toContain("min-w-0");
    expect(sortBar.className).toContain("max-w-full");
    expect(sortBar.className).toContain("flex-wrap");

    const defaultBtn = within(sortBar).getByTestId("desk-specialist-sort-default");
    const convictionBtn = within(sortBar).getByTestId(
      "desk-specialist-sort-conviction",
    );
    const evidenceBtn = within(sortBar).getByTestId("desk-specialist-sort-evidence");

    expect(defaultBtn).toHaveTextContent("Default");
    expect(convictionBtn).toHaveTextContent("Conviction");
    expect(evidenceBtn).toHaveTextContent("Evidence %");

    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");
    expect(defaultBtn).toHaveAttribute("data-active", "true");
    expect(defaultBtn.className).toContain("border-[var(--al-gold)]");
    expect(defaultBtn.className).toContain("bg-[#fef9eb]");
    expect(defaultBtn.className).toContain("text-[#7c5a00]");
    expect(defaultBtn.className).toContain("dark:bg-[#241d0c]");
    expect(defaultBtn.className).toContain("dark:text-[#f5d57a]");

    for (const inactive of [convictionBtn, evidenceBtn]) {
      expect(inactive).toHaveAttribute("aria-pressed", "false");
      expect(inactive).toHaveAttribute("data-active", "false");
    }

    // All 4 lanes expose desk-lane-card-{id} and data-agent-name in canonical sortAgents order:
    // Value (3) -> Momentum (2) -> Supply Chain (1) -> Risk (4)
    const lane1 = screen.getByTestId("desk-lane-card-1");
    const lane4 = screen.getByTestId("desk-lane-card-4");
    expect(lane1).toHaveAttribute("data-agent-name", "Supply Chain Analyst");
    expect(lane4).toHaveAttribute("data-agent-name", "Risk Analyst");
    expect(getRenderedLaneOrder()).toEqual([3, 2, 1, 4]);
  });

  // 11
  it("clicking Conviction reorders specialist lanes descending by stated conviction (unstated card before no-card) and fires tick audio", async () => {
    await mockBoardApis({
      NVDA: [
        // Agent 3 (Value, default #1): conviction 3
        makeCard({ id: 703, agent_id: 3, conviction: 3, confidence: 0.91 }),
        // Agent 2 (Momentum, default #2): unstated conviction (even though numeric is 5)
        makeCard({
          id: 702,
          agent_id: 2,
          conviction: 5,
          conviction_stated: false,
          confidence: 0.72,
        }),
        // Agent 1 (Supply Chain, default #3): conviction 5 (highest)
        makeCard({ id: 701, agent_id: 1, conviction: 5, confidence: 0.81 }),
        // Agent 4 (Risk, default #4): no card
      ],
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const Wrapper = createProvidersWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    await screen.findByTestId("desk-specialist-sort-bar");
    expect(getRenderedLaneOrder()).toEqual([3, 2, 1, 4]);

    const convictionBtn = screen.getByTestId("desk-specialist-sort-conviction");
    soundSpy.mockClear();
    fireEvent.click(convictionBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(convictionBtn).toHaveAttribute("aria-pressed", "true");
    expect(convictionBtn).toHaveAttribute("data-active", "true");
    expect(convictionBtn.className).toContain("bg-[#fef9eb]");
    expect(convictionBtn.className).toContain("dark:bg-[#241d0c]");
    expect(screen.getByTestId("desk-specialist-sort-default")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // Order: Agent 1 (5/5) -> Agent 3 (3/5) -> Agent 2 (unstated card) -> Agent 4 (no card)
    expect(getRenderedLaneOrder()).toEqual([1, 3, 2, 4]);
  });

  // 12
  it("clicking Evidence % reorders specialist lanes descending by confidencePct and Default restores original order", async () => {
    await mockBoardApis({
      NVDA: [
        // Agent 3 (Value, default #1): 74% evidence
        makeCard({ id: 803, agent_id: 3, conviction: 5, confidence: 0.74 }),
        // Agent 2 (Momentum, default #2): 86% evidence
        makeCard({ id: 802, agent_id: 2, conviction: 2, confidence: 0.86 }),
        // Agent 1 (Supply Chain, default #3): 95% evidence (highest)
        makeCard({ id: 801, agent_id: 1, conviction: 4, confidence: 0.95 }),
        // Agent 4 (Risk, default #4): no card -> stays last
      ],
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const Wrapper = createProvidersWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    await screen.findByTestId("desk-specialist-sort-bar");
    expect(getRenderedLaneOrder()).toEqual([3, 2, 1, 4]);

    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("desk-specialist-sort-evidence"));

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("desk-specialist-sort-evidence")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getRenderedLaneOrder()).toEqual([1, 2, 3, 4]);

    // Restore Default
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("desk-specialist-sort-default"));
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(getRenderedLaneOrder()).toEqual([3, 2, 1, 4]);
  });

  // 13
  it("suppresses redundant playDeskSound('tick') when clicking the already-active sort pill", async () => {
    await mockBoardApis({
      NVDA: [
        makeCard({ id: 901, agent_id: 1, conviction: 4, confidence: 0.85 }),
        makeCard({ id: 902, agent_id: 2, conviction: 5, confidence: 0.91 }),
      ],
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const Wrapper = createProvidersWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const defaultBtn = await screen.findByTestId("desk-specialist-sort-default");
    const convictionBtn = screen.getByTestId("desk-specialist-sort-conviction");

    soundSpy.mockClear();
    fireEvent.click(defaultBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    fireEvent.click(convictionBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    soundSpy.mockClear();
    fireEvent.click(convictionBtn);
    expect(soundSpy).not.toHaveBeenCalled();
  });
});

// ── 3. Per-Card Copy Card & Save Note Actions (6 tests) ──────────────────────

describe("AgentLane 1-click Copy Card & Save Note actions", () => {
  // 14
  it("renders Copy Card and Save Note pills beside Ask Desk & Open Full Card on published lanes and omits them on no-card lanes", async () => {
    await mockBoardApis({
      NVDA: [makeCard({ id: 1101, agent_id: 1, conviction: 5, confidence: 0.9 })],
    });

    const Wrapper = createProvidersWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const copyBtn = await screen.findByTestId("desk-card-copy-1101");
    const noteBtn = screen.getByTestId("desk-card-note-1101");
    const askBtn = screen.getByTestId("desk-card-ask-1101");
    const openLink = screen.getByTestId("desk-card-open-1101");

    // All footer controls share the same wrapping actions container
    const actionsRow = askBtn.parentElement as HTMLElement;
    expect(within(actionsRow).getByTestId("desk-card-copy-1101")).toBe(copyBtn);
    expect(within(actionsRow).getByTestId("desk-card-note-1101")).toBe(noteBtn);
    expect(within(actionsRow).getByTestId("desk-card-open-1101")).toBe(openLink);

    for (const btn of [copyBtn, noteBtn]) {
      expect(btn).toHaveAttribute("type", "button");
      expect(btn.className).toContain("al-print-hide");
      expect(btn.className).toContain("print:hidden");
      expect(btn.className).toContain("min-w-0");
      expect(btn.className).toContain("max-w-full");
      expect(btn.querySelectorAll("svg")).toHaveLength(1);
    }
    expect(copyBtn).toHaveTextContent("Copy Card");
    expect(noteBtn).toHaveTextContent("Save Note");

    // No-card lane (#2) must not render copy or note buttons
    const emptyLane = screen.getByTestId("desk-lane-card-2");
    expect(emptyLane.querySelector('[data-testid^="desk-card-copy-"]')).toBeNull();
    expect(emptyLane.querySelector('[data-testid^="desk-card-note-"]')).toBeNull();
  });

  // 15
  it("Copy Card copies institutional Markdown, fires complete sound, shows solid emerald Copied without duplicate checkmark, and resets after 2s", async () => {
    const card = makeCard({
      id: 1201,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.91,
    });
    await mockBoardApis({ NVDA: [card] });

    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const Wrapper = createProvidersWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const copyBtn = await screen.findByTestId("desk-card-copy-1201");
    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith(
      buildSpecialistCardMarkdown({
        ticker: "NVDA",
        analystName: "Supply Chain Analyst",
        card,
        evidencePct: 91,
      }),
    );
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");

    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveAttribute("aria-label", "Copied specialist card");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.textContent).not.toContain("✔");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("text-emerald-800");
    expect(copyBtn.className).toContain("dark:bg-[#0f2922]");
    expect(copyBtn.className).toContain("dark:text-emerald-200");

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Card");
  });

  // 16
  it("Copy Card falls back gracefully on clipboard false result or rejection without throwing or firing complete audio", async () => {
    await mockBoardApis({
      NVDA: [makeCard({ id: 1301, agent_id: 1, conviction: 4, confidence: 0.85 })],
    });
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Clipboard denied"));
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const Wrapper = createProvidersWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    const copyBtn = await screen.findByTestId("desk-card-copy-1301");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Card");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Card");
  });

  // 17
  it("Save Note persists card note into ticker-notes-store, fires complete sound, shows solid emerald Saved without duplicate checkmark, and resets after 2s", async () => {
    const hkCard = makeCard({
      id: 1401,
      ticker: "0700.HK",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.84,
      one_line:
        "WeChat Video Accounts and mini-games expand operating margin [SOURCE: HKEX].",
    });
    await mockBoardApis({ "0700.HK": [hkCard] });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const Wrapper = createProvidersWrapper();
    render(<TickerBoard initialTicker="0700.HK" />, { wrapper: Wrapper });

    const noteBtn = await screen.findByTestId("desk-card-note-1401");
    vi.useFakeTimers();

    act(() => {
      fireEvent.click(noteBtn);
    });

    const stored = getTickerNote("0700.HK");
    expect(stored).not.toBeNull();
    expect(stored?.note).toBe(
      buildSpecialistCardNoteText({
        analystName: "Momentum Analyst",
        card: hkCard,
        evidencePct: 84,
      }),
    );
    expect(stored!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");

    expect(noteBtn).toHaveAttribute("data-saved", "true");
    expect(noteBtn).toHaveAttribute("aria-label", "Saved specialist note");
    expect(noteBtn).toHaveTextContent("Saved");
    expect(noteBtn.textContent).not.toContain("✓");
    expect(noteBtn.textContent).not.toContain("✔");
    expect(noteBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(noteBtn.className).toContain("bg-emerald-50");
    expect(noteBtn.className).toContain("text-emerald-800");
    expect(noteBtn.className).toContain("dark:bg-[#0f2922]");
    expect(noteBtn.className).toContain("dark:text-emerald-200");

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(noteBtn).toHaveAttribute("data-saved", "true");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(noteBtn).toHaveAttribute("data-saved", "false");
    expect(noteBtn).toHaveTextContent("Save Note");
  });

  // 18
  it("clears pending 2s copy/note timers on unmount and ignores post-unmount clipboard resolution", async () => {
    const card = makeCard({ id: 1501, agent_id: 1, conviction: 5, confidence: 0.9 });
    await mockBoardApis({ NVDA: [card] });

    const deferred = createDeferred<boolean>();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(true)
      .mockReturnValueOnce(deferred.promise);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const Wrapper1 = createProvidersWrapper();
    const first = render(<TickerBoard initialTicker="NVDA" />, {
      wrapper: Wrapper1,
    });
    const copyBtn = await screen.findByTestId("desk-card-copy-1501");
    const noteBtn = screen.getByTestId("desk-card-note-1501");

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    await act(async () => {
      fireEvent.click(copyBtn);
      fireEvent.click(noteBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(noteBtn).toHaveAttribute("data-saved", "true");

    clearTimeoutSpy.mockClear();
    first.unmount();
    expect(clearTimeoutSpy.mock.calls.length).toBeGreaterThanOrEqual(2);

    // Advancing past 2s after unmount must not throw
    act(() => {
      vi.advanceTimersByTime(2500);
    });

    // Second render: unmount while async clipboard call is still pending
    vi.useRealTimers();
    soundSpy.mockClear();
    const Wrapper2 = createProvidersWrapper();
    const second = render(<TickerBoard initialTicker="NVDA" />, {
      wrapper: Wrapper2,
    });
    const copyBtn2 = await screen.findByTestId("desk-card-copy-1501");
    fireEvent.click(copyBtn2);
    second.unmount();

    await act(async () => {
      deferred.resolve(true);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).not.toHaveBeenCalled();
  });

  // 19
  it("scopes Copied/Saved state per card.id so switching tickers starts idle on the new ticker's cards", async () => {
    await mockBoardApis({
      NVDA: [
        makeCard({ id: 1601, ticker: "NVDA", agent_id: 1, conviction: 5, confidence: 0.9 }),
      ],
      "0700.HK": [
        makeCard({ id: 1602, ticker: "0700.HK", agent_id: 1, conviction: 4, confidence: 0.85 }),
      ],
    });
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const Wrapper = createProvidersWrapper();
    const { rerender } = render(<TickerBoard initialTicker="NVDA" />, {
      wrapper: Wrapper,
    });

    const nvdaCopyBtn = await screen.findByTestId("desk-card-copy-1601");
    const nvdaNoteBtn = screen.getByTestId("desk-card-note-1601");

    await act(async () => {
      fireEvent.click(nvdaCopyBtn);
      fireEvent.click(nvdaNoteBtn);
      await Promise.resolve();
    });
    expect(nvdaCopyBtn).toHaveAttribute("data-copied", "true");
    expect(nvdaNoteBtn).toHaveAttribute("data-saved", "true");

    // Client-nav switch to 0700.HK replaces card #1601 with #1602 on agent lane #1
    rerender(<TickerBoard initialTicker="0700.HK" />);
    const hkCopyBtn = await screen.findByTestId("desk-card-copy-1602");
    const hkNoteBtn = screen.getByTestId("desk-card-note-1602");

    expect(hkCopyBtn).toHaveAttribute("data-copied", "false");
    expect(hkCopyBtn).toHaveTextContent("Copy Card");
    expect(hkNoteBtn).toHaveAttribute("data-saved", "false");
    expect(hkNoteBtn).toHaveTextContent("Save Note");
  });
});

// ── 4. Static & Surface Hygiene Guard (1 test) ───────────────────────────────

describe("TickerBoard specialist actions static & DOM craft guard", () => {
  // 20
  it("enforces zero legacy frosted-glass or blur classes in TickerBoard.tsx and rendered specialist cards alongside required exports and test IDs", async () => {
    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    const sourcePath = path.resolve(__dirname, "../components/TickerBoard.tsx");
    const source = fs.readFileSync(sourcePath, "utf8");

    expect(source).not.toContain(glassToken);
    expect(source).not.toContain(blurToken);
    expect(source).toContain("export type SpecialistLaneSortMode");
    expect(source).toContain("export function sortSpecialistAgentLanes");
    expect(source).toContain("export function buildSpecialistCardMarkdown");
    expect(source).toContain("export function buildSpecialistCardNoteText");
    expect(source).toContain('data-testid="desk-specialist-sort-bar"');
    expect(source).toContain("desk-card-copy-");
    expect(source).toContain("desk-card-note-");

    await mockBoardApis({
      NVDA: [
        makeCard({ id: 1701, agent_id: 1, conviction: 5, confidence: 0.92 }),
        makeCard({ id: 1702, agent_id: 2, conviction: 4, confidence: 0.86 }),
      ],
    });
    const Wrapper = createProvidersWrapper();
    render(<TickerBoard initialTicker="NVDA" />, { wrapper: Wrapper });

    await screen.findByTestId("desk-specialist-sort-bar");
    const section = document.getElementById("desk-specialist-cards");
    expect(section).not.toBeNull();
    expect(section!.innerHTML).not.toContain(glassToken);
    expect(section!.innerHTML).not.toContain(blurToken);
  });
});
