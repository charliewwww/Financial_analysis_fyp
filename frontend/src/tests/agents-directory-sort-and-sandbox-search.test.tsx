/**
 * Cycle 188 Track 188B (203rd Vitest suite — 20 tests):
 * - Pure unit tests (8): `filterAndSortAgents` & `filterSandboxTickersByQuery`
 *   (immutability, source filtering, Top Hit Rate & Most Calls tie-breakers,
 *   unscored-last ordering, case-insensitive substring & HKEX shorthand without
 *   false-matching "007" to "0700.HK").
 * - Specialist Directory Filter & 3-Lens Sort UI tests (6):
 *   conditional `agent-directory-controls` (`items.length >= 2`), conditional
 *   `All / Built-in / Custom` filter (`counts.custom > 0` + derived auto-disengage),
 *   3-lens `Default / Top Hit Rate / Most Calls` live DOM reordering, ARIA,
 *   brushed-gold Light/Dark styling, and strict on-change `tick` audio.
 * - Consensus Sandbox Covered Ticker Search + Guardrail tests (6):
 *   conditional search (`coveredTickers.length >= 4`), US/HKEX shorthand filtering,
 *   clear button + `Escape` key, zero-match resilience keeping sandbox mounted with
 *   inline empty state + `Reset`, `In Book` composition, mobile `390×844` stacking
 *   classes, print hiding, and permanent source-level cleanliness guards.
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
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider, useMarket } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";
import type { PerformanceReport } from "@/lib/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/agents",
}));

vi.mock("@/lib/api", () => ({
  createAgentSkill: vi.fn(),
  deleteAgent: vi.fn(),
  fetchAgents: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchSignals: vi.fn(),
}));

import * as api from "@/lib/api";
import {
  AgentGallery,
  filterAndSortAgents,
  filterSandboxTickersByQuery,
  type AgentDirectoryFilter,
  type AgentDirectorySort,
  type AgentDirectoryStat,
} from "@/components/AgentGallery";

const ACTIVE_GOLD_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const FORBIDDEN_GLASS_RE = new RegExp("\\bal-" + "glass\\b");
const FORBIDDEN_BLUR_RE = new RegExp("backdrop-" + "blur", "i");

function MarketSwitchProbe() {
  const { market, setMarket } = useMarket();
  return (
    <div>
      <span data-testid="probe-market">{market}</span>
      <button
        type="button"
        data-testid="probe-switch-hk"
        onClick={() => setMarket("hk")}
      >
        Switch HK
      </button>
      <button
        type="button"
        data-testid="probe-switch-us"
        onClick={() => setMarket("us")}
      >
        Switch US
      </button>
    </div>
  );
}

function renderWithProviders(
  ui: React.ReactElement,
  options: { withMarketSwitch?: boolean } = {},
) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        {options.withMarketSwitch ? <MarketSwitchProbe /> : null}
        {ui}
      </MarketProvider>
    </QueryClientProvider>,
  );
}

async function openSandboxTab() {
  fireEvent.click(await screen.findByTestId("agents-tab-sandbox"));
  return screen.findByTestId("desk-weighting-sandbox");
}

const BUILTIN_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Maps upstream bottlenecks and capex ripple effects.",
    is_builtin: true,
    created_at: "2026-04-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Tracks trend structure and breakout follow-through.",
    is_builtin: true,
    created_at: "2026-04-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Evaluates cash flow durability and valuation multiples.",
    is_builtin: true,
    created_at: "2026-04-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Stress-tests downside asymmetry and invalidation triggers.",
    is_builtin: true,
    created_at: "2026-04-01T00:00:00Z",
    updated_at: null,
  },
];

const CUSTOM_AGENT_A: AgentSummary = {
  id: 91,
  name: "HKEX Southbound Flow Analyst",
  description: "Tracks Stock Connect inflows and short-interest shifts.",
  is_builtin: false,
  created_at: "2026-06-01T00:00:00Z",
  updated_at: null,
};

const CUSTOM_AGENT_B: AgentSummary = {
  id: 92,
  name: "Options Volatility Analyst",
  description: "Monitors IV rank, put/call skew, and dealer gamma.",
  is_builtin: false,
  created_at: "2026-06-02T00:00:00Z",
  updated_at: null,
};

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1,
    ticker: "NVDA",
    run_id: "run-188b",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Hyperscaler demand supports rack shipments.",
    key_catalyst: "CoWoS allocation expansion",
    key_risk: "Export license tightening",
    confidence: 0.85,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-12-20T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makePerformanceReport(
  overrides: Partial<PerformanceReport> = {},
): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: 12,
      scored: 10,
      pending: 2,
      correct: 7,
      directional_scored: 9,
      directional_correct: 7,
      neutral_scored: 1,
      neutral_correct: 0,
      abstained: 0,
    },
    hit_rate: 0.7,
    directional_hit_rate: 7 / 9,
    directional_wilson_low: 0.45,
    directional_wilson_high: 0.94,
    coverage_rate: 0.9,
    wilson_low: 0.4,
    wilson_high: 0.9,
    p_value_vs_coin: 0.34,
    significant: false,
    avg_followed_return_pct: 1.92,
    median_followed_return_pct: 2.1,
    avg_excess_followed_pct: 0.71,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.65,
      momentum: 0.55,
      benchmark_avg_pct: 1.21,
    },
    brier_score: 0.18,
    information_coefficient: 0.31,
    calibration: [],
    by_agent: [
      { key: "Supply Chain Analyst", n: 8, correct: 6, hit_rate: 0.75 },
      { key: "Momentum Analyst", n: 6, correct: 3, hit_rate: 0.5 },
      { key: "Value Analyst", n: 10, correct: 6, hit_rate: 0.6 },
      { key: "Risk Analyst", n: 12, correct: 11, hit_rate: 11 / 12 },
    ],
    by_source: [{ key: "analyst", n: 10, correct: 7, hit_rate: 0.7 }],
    by_market: [{ key: "us", n: 10, correct: 7, hit_rate: 0.7 }],
    equity_curve: [],
    max_drawdown_pct: 1.2,
    sharpe: 1.74,
    turnover: 10,
    cost_per_correct_usd: 0.016,
    estimated_cost_usd: 0.11,
    alerts: [],
    latest: {},
    calls: [],
    ...overrides,
  };
}

function getRenderedCardIds(): number[] {
  const grid = screen.getByTestId("agent-cards-grid");
  return Array.from(
    grid.querySelectorAll<HTMLElement>('[data-testid^="agent-card-"]'),
  ).map((el) => Number((el.getAttribute("data-testid") ?? "").replace("agent-card-", "")));
}

function makeFourUsTickerSignals(): SignalCard[] {
  // Live call counts by agent_id:
  // id 1 (Supply Chain): 3 calls (NVDA, AVGO, MSFT)
  // id 2 (Momentum):     4 calls (NVDA, MSFT, LLY, AVGO)
  // id 3 (Value):        1 call  (NVDA)
  // id 4 (Risk):         2 calls (NVDA, LLY)
  return [
    makeSignalCard({
      id: 18801,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      created_at: "2026-12-20T12:00:00Z",
    }),
    makeSignalCard({
      id: 18802,
      ticker: "NVDA",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 4,
      created_at: "2026-12-20T12:01:00Z",
    }),
    makeSignalCard({
      id: 18803,
      ticker: "NVDA",
      agent_id: 3,
      signal: "NEUTRAL",
      conviction: 3,
      created_at: "2026-12-20T12:02:00Z",
    }),
    makeSignalCard({
      id: 18804,
      ticker: "NVDA",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 4,
      created_at: "2026-12-20T12:03:00Z",
    }),
    makeSignalCard({
      id: 18805,
      ticker: "MSFT",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 3,
      created_at: "2026-12-20T11:45:00Z",
    }),
    makeSignalCard({
      id: 18806,
      ticker: "MSFT",
      agent_id: 2,
      signal: "BEARISH",
      conviction: 4,
      created_at: "2026-12-20T11:46:00Z",
    }),
    makeSignalCard({
      id: 18807,
      ticker: "LLY",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 5,
      created_at: "2026-12-20T11:30:00Z",
    }),
    makeSignalCard({
      id: 18808,
      ticker: "LLY",
      agent_id: 4,
      signal: "NEUTRAL",
      conviction: 3,
      created_at: "2026-12-20T11:31:00Z",
    }),
    makeSignalCard({
      id: 18809,
      ticker: "AVGO",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      created_at: "2026-12-20T11:20:00Z",
    }),
    makeSignalCard({
      id: 18810,
      ticker: "AVGO",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 4,
      created_at: "2026-12-20T11:21:00Z",
    }),
  ];
}

function makeFourHkTickerSignals(): SignalCard[] {
  return [
    makeSignalCard({
      id: 18851,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      created_at: "2026-12-20T12:00:00Z",
    }),
    makeSignalCard({
      id: 18852,
      ticker: "9988.HK",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 4,
      created_at: "2026-12-20T11:50:00Z",
    }),
    makeSignalCard({
      id: 18853,
      ticker: "1299.HK",
      agent_id: 3,
      signal: "NEUTRAL",
      conviction: 3,
      created_at: "2026-12-20T11:40:00Z",
    }),
    makeSignalCard({
      id: 18854,
      ticker: "0005.HK",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 5,
      created_at: "2026-12-20T11:30:00Z",
    }),
  ];
}

beforeEach(() => {
  localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── Part A: Pure Unit Tests (8) ──────────────────────────────────────────────

describe("filterAndSortAgents & filterSandboxTickersByQuery (pure helpers)", () => {
  it("1. filterAndSortAgents returns a fresh array preserving default order without mutating frozen inputs", () => {
    const frozenAgents = Object.freeze([
      Object.freeze({ ...BUILTIN_AGENTS[2] }),
      Object.freeze({ ...BUILTIN_AGENTS[0] }),
      Object.freeze({ ...CUSTOM_AGENT_A }),
    ]);

    const resultDefault = filterAndSortAgents(frozenAgents);
    const resultExplicit = filterAndSortAgents(frozenAgents, {
      filter: "all",
      sortBy: "default",
    });

    expect(resultDefault).not.toBe(frozenAgents);
    expect(resultDefault.map((a) => a.id)).toEqual([3, 1, 91]);
    expect(resultExplicit.map((a) => a.id)).toEqual([3, 1, 91]);
    expect(frozenAgents.map((a) => a.id)).toEqual([3, 1, 91]);
  });

  it("2. filterAndSortAgents filters strictly by builtin and custom source lenses", () => {
    const mixed = [...BUILTIN_AGENTS, CUSTOM_AGENT_A, CUSTOM_AGENT_B];

    const builtinOnly = filterAndSortAgents(mixed, { filter: "builtin" });
    const customOnly = filterAndSortAgents(mixed, { filter: "custom" });
    const noCustom = filterAndSortAgents(BUILTIN_AGENTS, { filter: "custom" });

    expect(builtinOnly.map((a) => a.id)).toEqual([1, 2, 3, 4]);
    expect(customOnly.map((a) => a.id)).toEqual([91, 92]);
    expect(noCustom).toEqual([]);
  });

  it("3. filterAndSortAgents hit_rate ranks descending finite hitRate, tie-breaks descending scoredCalls then original index, and puts unscored last", () => {
    const agents = [
      BUILTIN_AGENTS[0], // id 1: unscored (null)
      BUILTIN_AGENTS[1], // id 2: 0.75, 4 scored
      BUILTIN_AGENTS[2], // id 3: 0.75, 10 scored (wins tie over id 2)
      BUILTIN_AGENTS[3], // id 4: 0.00, 3 scored (valid 0% beats unscored!)
      CUSTOM_AGENT_A,    // id 91: 0.75, 10 scored (ties id 3 -> original index keeps 3 before 91)
      CUSTOM_AGENT_B,    // id 92: NaN / 0 scored (unscored -> stays after id 1 in original order)
    ];

    const stats = new Map<number, AgentDirectoryStat>([
      [1, { hitRate: null, scoredCalls: 0, liveCalls: 5 }],
      [2, { hitRate: 0.75, scoredCalls: 4, liveCalls: 2 }],
      [3, { hitRate: 0.75, scoredCalls: 10, liveCalls: 1 }],
      [4, { hitRate: 0, scoredCalls: 3, liveCalls: 8 }],
      [91, { hitRate: 0.75, scoredCalls: 10, liveCalls: 0 }],
      [92, { hitRate: Number.NaN, scoredCalls: 6, liveCalls: 9 }],
    ]);

    const sorted = filterAndSortAgents(agents, {
      sortBy: "hit_rate",
      statsById: stats,
    });

    expect(sorted.map((a) => a.id)).toEqual([3, 91, 2, 4, 1, 92]);
  });

  it("4. filterAndSortAgents calls ranks descending liveCalls, tie-breaks descending scoredCalls then original index", () => {
    const agents = [
      BUILTIN_AGENTS[0], // id 1: live 2, scored 5
      BUILTIN_AGENTS[1], // id 2: live 4, scored 3
      BUILTIN_AGENTS[2], // id 3: live 2, scored 9 (beats id 1 on tie)
      BUILTIN_AGENTS[3], // id 4: live 0, scored 12
      CUSTOM_AGENT_A,    // id 91: live 2, scored 9 (ties id 3 -> original index keeps 3 before 91)
      CUSTOM_AGENT_B,    // id 92: missing from map (treated as 0/0)
    ];

    const stats = new Map<number, AgentDirectoryStat>([
      [1, { hitRate: 0.8, scoredCalls: 5, liveCalls: 2 }],
      [2, { hitRate: 0.4, scoredCalls: 3, liveCalls: 4 }],
      [3, { hitRate: 0.6, scoredCalls: 9, liveCalls: 2 }],
      [4, { hitRate: 0.9, scoredCalls: 12, liveCalls: 0 }],
      [91, { hitRate: 0.5, scoredCalls: 9, liveCalls: 2 }],
    ]);

    const sorted = filterAndSortAgents(agents, {
      sortBy: "calls",
      statsById: stats,
    });

    expect(sorted.map((a) => a.id)).toEqual([2, 3, 91, 1, 4, 92]);
  });

  it("5. filterAndSortAgents composes builtin/custom filtering cleanly with hit_rate and calls sorting", () => {
    const agents = [...BUILTIN_AGENTS, CUSTOM_AGENT_A, CUSTOM_AGENT_B];
    const stats = new Map<number, AgentDirectoryStat>([
      [1, { hitRate: 0.6, scoredCalls: 5, liveCalls: 1 }],
      [2, { hitRate: 0.85, scoredCalls: 8, liveCalls: 4 }],
      [3, { hitRate: 0.5, scoredCalls: 6, liveCalls: 2 }],
      [4, { hitRate: 0.95, scoredCalls: 4, liveCalls: 3 }],
      [91, { hitRate: 0.4, scoredCalls: 3, liveCalls: 7 }],
      [92, { hitRate: 0.99, scoredCalls: 2, liveCalls: 2 }],
    ]);

    const filter: AgentDirectoryFilter = "builtin";
    const sortBy: AgentDirectorySort = "hit_rate";
    expect(
      filterAndSortAgents(agents, { filter, sortBy, statsById: stats }).map(
        (a) => a.id,
      ),
    ).toEqual([4, 2, 1, 3]);

    expect(
      filterAndSortAgents(agents, {
        filter: "custom",
        sortBy: "calls",
        statsById: stats,
      }).map((a) => a.id),
    ).toEqual([91, 92]);
  });

  it("6. filterSandboxTickersByQuery returns a fresh shallow copy on blank queries without mutating frozen inputs", () => {
    const frozenEntries = Object.freeze([
      Object.freeze({ ticker: "NVDA", coveredCount: 4 }),
      Object.freeze({ ticker: "0700.HK", coveredCount: 3 }),
    ]);

    const emptyRes = filterSandboxTickersByQuery(frozenEntries, "");
    const spaceRes = filterSandboxTickersByQuery(frozenEntries, "   \t ");

    expect(emptyRes).not.toBe(frozenEntries);
    expect(emptyRes).toEqual(frozenEntries);
    expect(spaceRes).toEqual(frozenEntries);
  });

  it("7. filterSandboxTickersByQuery matches trimmed case-insensitive substrings on US and HKEX tickers", () => {
    const entries = [
      { ticker: "NVDA" },
      { ticker: "MSFT" },
      { ticker: "0700.HK" },
      { ticker: "9988.HK" },
    ];

    expect(filterSandboxTickersByQuery(entries, "  nv ").map((e) => e.ticker)).toEqual([
      "NVDA",
    ]);
    expect(filterSandboxTickersByQuery(entries, "msft").map((e) => e.ticker)).toEqual([
      "MSFT",
    ]);
    expect(filterSandboxTickersByQuery(entries, ".hk").map((e) => e.ticker)).toEqual([
      "0700.HK",
      "9988.HK",
    ]);
    expect(filterSandboxTickersByQuery(entries, "ZZZZ")).toEqual([]);
  });

  it("8. filterSandboxTickersByQuery resolves HKEX numeric shorthand (700 -> 0700.HK) without false-matching 007 to 0700.HK", () => {
    const entries = [
      { ticker: "0700.HK" },
      { ticker: "0007.HK" },
      { ticker: "0005.HK" },
      { ticker: "9988.HK" },
      { ticker: "NVDA" },
    ];

    expect(filterSandboxTickersByQuery(entries, "700").map((e) => e.ticker)).toEqual([
      "0700.HK",
    ]);
    expect(filterSandboxTickersByQuery(entries, "00700").map((e) => e.ticker)).toEqual([
      "0700.HK",
    ]);
    expect(filterSandboxTickersByQuery(entries, "HKEX:700").map((e) => e.ticker)).toEqual([
      "0700.HK",
    ]);
    expect(filterSandboxTickersByQuery(entries, "007").map((e) => e.ticker)).toEqual([
      "0007.HK",
    ]);
    expect(filterSandboxTickersByQuery(entries, "007.HK").map((e) => e.ticker)).toEqual([
      "0007.HK",
    ]);
    expect(
      filterSandboxTickersByQuery([{ ticker: "0700.HK" }], "007"),
    ).toEqual([]);
    expect(
      filterSandboxTickersByQuery([{ ticker: "700.HK" }, { ticker: "9988.HK" }], "0700").map(
        (e) => e.ticker,
      ),
    ).toEqual(["700.HK"]);
  });
});

// ── Part B: Specialist Directory Filter & 3-Lens Sort UI Tests (6) ───────────

describe("AgentGallery specialist directory filter & 3-lens sort", () => {
  it("9. hides agent-directory-controls when only 1 agent exists and renders it directly above agent-cards-grid for >= 2 agents", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue([BUILTIN_AGENTS[0]]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const singleView = renderWithProviders(<AgentGallery />);
    await screen.findByTestId("agent-card-1");
    expect(screen.queryByTestId("agent-directory-controls")).not.toBeInTheDocument();
    singleView.unmount();

    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    renderWithProviders(<AgentGallery />);

    const controls = await screen.findByTestId("agent-directory-controls");
    const grid = screen.getByTestId("agent-cards-grid");
    expect(controls.nextElementSibling).toBe(grid);
  });

  it("10. hides agent-filter-group when counts.custom === 0 and renders Default sort active in brushed gold", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: makeFourUsTickerSignals(),
      total: 10,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<AgentGallery />);

    const controls = await screen.findByTestId("agent-directory-controls");
    expect(within(controls).queryByTestId("agent-filter-group")).not.toBeInTheDocument();
    expect(within(controls).getByTestId("agent-directory-count")).toHaveTextContent(
      "4 specialist desks",
    );

    const sortGroup = within(controls).getByTestId("agent-sort-group");
    expect(sortGroup).toHaveAttribute("role", "group");
    expect(sortGroup).toHaveAttribute("aria-label", "Sort specialist analysts");

    const defaultBtn = within(sortGroup).getByTestId("agent-sort-default");
    const hitRateBtn = within(sortGroup).getByTestId("agent-sort-hit_rate");
    const callsBtn = within(sortGroup).getByTestId("agent-sort-calls");

    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");
    expect(defaultBtn).toHaveAttribute("data-active", "true");
    for (const cls of ACTIVE_GOLD_CLASSES) {
      expect(defaultBtn.className).toContain(cls);
    }
    expect(hitRateBtn).toHaveAttribute("aria-pressed", "false");
    expect(callsBtn).toHaveAttribute("aria-pressed", "false");
  });

  it("11. shows All / Built-in / Custom filter pills when custom agents exist, filters grid live, and plays tick strictly on change", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue([
      ...BUILTIN_AGENTS,
      CUSTOM_AGENT_A,
    ]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: makeFourUsTickerSignals(),
      total: 10,
      page: 1,
      page_size: 40,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<AgentGallery />);

    const filterGroup = await screen.findByTestId("agent-filter-group");
    expect(filterGroup).toHaveAttribute("role", "group");
    const allBtn = within(filterGroup).getByTestId("agent-filter-all");
    const builtinBtn = within(filterGroup).getByTestId("agent-filter-builtin");
    const customBtn = within(filterGroup).getByTestId("agent-filter-custom");

    expect(allBtn).toHaveTextContent("All (5)");
    expect(builtinBtn).toHaveTextContent("Built-in (4)");
    expect(customBtn).toHaveTextContent("Custom (1)");
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(getRenderedCardIds()).toEqual([3, 2, 1, 4, 91]);

    // Clicking already-active All pill does NOT replay tick
    soundSpy.mockClear();
    fireEvent.click(allBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to Custom
    fireEvent.click(customBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(customBtn).toHaveAttribute("aria-pressed", "true");
    expect(customBtn).toHaveAttribute("data-active", "true");
    for (const cls of ACTIVE_GOLD_CLASSES) {
      expect(customBtn.className).toContain(cls);
    }
    expect(getRenderedCardIds()).toEqual([91]);

    // Switch to Built-in
    soundSpy.mockClear();
    fireEvent.click(builtinBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(builtinBtn).toHaveAttribute("aria-pressed", "true");
    expect(getRenderedCardIds()).toEqual([3, 2, 1, 4]);
  });

  it("12. auto-disengages Custom filter to All via derived state when the last custom agent is deleted", async () => {
    let currentAgents: AgentSummary[] = [...BUILTIN_AGENTS, CUSTOM_AGENT_A];
    vi.mocked(api.fetchAgents).mockImplementation(async () => currentAgents);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });
    vi.mocked(api.deleteAgent).mockImplementation(async () => {
      currentAgents = [...BUILTIN_AGENTS];
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    renderWithProviders(<AgentGallery />);

    const customBtn = await screen.findByTestId("agent-filter-custom");
    fireEvent.click(customBtn);
    expect(getRenderedCardIds()).toEqual([91]);

    // Delete the sole custom agent -> query invalidates -> counts.custom drops to 0 -> auto-disengages to all 4 built-ins
    fireEvent.click(
      screen.getByRole("button", { name: `Delete ${CUSTOM_AGENT_A.name}` }),
    );

    await waitFor(() => {
      expect(screen.queryByTestId("agent-filter-group")).not.toBeInTheDocument();
      expect(getRenderedCardIds()).toEqual([3, 2, 1, 4]);
    });

    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("13. reorders specialist cards live across Default, Top Hit Rate, and Most Calls with strict tick audio discipline", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: makeFourUsTickerSignals(),
      total: 10,
      page: 1,
      page_size: 40,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<AgentGallery />);

    // Wait for performance & signals hydration (Risk 91.7%, Supply Chain 75%, Value 60%, Momentum 50%)
    await screen.findByText("91.7% hit");
    await screen.findByTestId("desk-stance-profile-momentum");

    // Default sortAgents order: Value (3), Momentum (2), Supply Chain (1), Risk (4)
    expect(getRenderedCardIds()).toEqual([3, 2, 1, 4]);

    const defaultBtn = screen.getByTestId("agent-sort-default");
    const hitRateBtn = screen.getByTestId("agent-sort-hit_rate");
    const callsBtn = screen.getByTestId("agent-sort-calls");

    // Clicking active Default pill does NOT fire audio
    soundSpy.mockClear();
    fireEvent.click(defaultBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Top Hit Rate: Risk (91.7%, id 4) -> Supply Chain (75%, id 1) -> Value (60%, id 3) -> Momentum (50%, id 2)
    fireEvent.click(hitRateBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(hitRateBtn).toHaveAttribute("aria-pressed", "true");
    expect(hitRateBtn).toHaveAttribute("data-active", "true");
    for (const cls of ACTIVE_GOLD_CLASSES) {
      expect(hitRateBtn.className).toContain(cls);
    }
    expect(getRenderedCardIds()).toEqual([4, 1, 3, 2]);

    // Clicking already-active Top Hit Rate does NOT fire audio again
    soundSpy.mockClear();
    fireEvent.click(hitRateBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Most Calls: Momentum (4 live, id 2) -> Supply Chain (3 live, id 1) -> Risk (2 live, id 4) -> Value (1 live, id 3)
    fireEvent.click(callsBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(callsBtn).toHaveAttribute("aria-pressed", "true");
    expect(callsBtn).toHaveAttribute("data-active", "true");
    expect(getRenderedCardIds()).toEqual([2, 1, 4, 3]);

    // Back to Default
    soundSpy.mockClear();
    fireEvent.click(defaultBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(getRenderedCardIds()).toEqual([3, 2, 1, 4]);
  });

  it("14. composes Built-in / Custom source filter with Top Hit Rate & Most Calls sorting cleanly", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue([
      ...BUILTIN_AGENTS,
      CUSTOM_AGENT_A,
      CUSTOM_AGENT_B,
    ]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformanceReport({
        by_agent: [
          { key: "Supply Chain Analyst", n: 8, correct: 6, hit_rate: 0.75 },
          { key: "Momentum Analyst", n: 6, correct: 3, hit_rate: 0.5 },
          { key: "Value Analyst", n: 10, correct: 6, hit_rate: 0.6 },
          { key: "Risk Analyst", n: 12, correct: 11, hit_rate: 11 / 12 },
          { key: CUSTOM_AGENT_A.name, n: 5, correct: 2, hit_rate: 0.4 },
          { key: CUSTOM_AGENT_B.name, n: 5, correct: 5, hit_rate: 1.0 },
        ],
      }),
    );
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        ...makeFourUsTickerSignals(),
        makeSignalCard({ id: 18891, ticker: "NVDA", agent_id: 91 }),
        makeSignalCard({ id: 18892, ticker: "MSFT", agent_id: 91 }),
        makeSignalCard({ id: 18893, ticker: "LLY", agent_id: 92 }),
      ],
      total: 13,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<AgentGallery />);
    await screen.findByText("100.0% hit");

    // Filter to Custom + Sort by Top Hit Rate -> Options Volatility (100%, id 92) before HKEX Southbound (40%, id 91)
    fireEvent.click(screen.getByTestId("agent-filter-custom"));
    fireEvent.click(screen.getByTestId("agent-sort-hit_rate"));
    expect(getRenderedCardIds()).toEqual([92, 91]);

    // Switch sort to Most Calls -> HKEX Southbound (2 live, id 91) before Options Volatility (1 live, id 92)
    fireEvent.click(screen.getByTestId("agent-sort-calls"));
    expect(getRenderedCardIds()).toEqual([91, 92]);

    // Switch filter to Built-in while keeping Most Calls active
    fireEvent.click(screen.getByTestId("agent-filter-builtin"));
    expect(getRenderedCardIds()).toEqual([2, 1, 4, 3]);
  });
});

// ── Part C: Consensus Sandbox Ticker Search & Guardrails (6) ─────────────────

describe("AgentGallery consensus sandbox ticker search & guardrails", () => {
  it("15. hides agent-sandbox-search-input when < 4 covered tickers and shows it when >= 4 covered tickers", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 1, ticker: "NVDA", agent_id: 1 }),
        makeSignalCard({ id: 2, ticker: "MSFT", agent_id: 2 }),
        makeSignalCard({ id: 3, ticker: "LLY", agent_id: 3 }),
      ],
      total: 3,
      page: 1,
      page_size: 40,
    });

    const threeView = renderWithProviders(<AgentGallery />);
    const threeSandbox = await openSandboxTab();
    expect(
      within(threeSandbox).queryByTestId("agent-sandbox-search-input"),
    ).not.toBeInTheDocument();
    threeView.unmount();

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: makeFourUsTickerSignals(),
      total: 10,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<AgentGallery />);
    const fourSandbox = await openSandboxTab();
    expect(
      within(fourSandbox).getByTestId("agent-sandbox-search-input"),
    ).toBeInTheDocument();
  });

  it("16. filters US & HKEX covered chips live with HKEX shorthand (700 matches 0700.HK; 007 does not) and resets on market switch", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
      if (params?.market === "hk") {
        return {
          items: makeFourHkTickerSignals(),
          total: 4,
          page: 1,
          page_size: 40,
        };
      }
      return {
        items: makeFourUsTickerSignals(),
        total: 10,
        page: 1,
        page_size: 40,
      };
    });

    renderWithProviders(<AgentGallery />, { withMarketSwitch: true });

    const sandbox = await openSandboxTab();
    const searchInput = within(sandbox).getByTestId("agent-sandbox-search-input");
    const tickerGroup = within(sandbox).getByRole("group", {
      name: /Covered tickers/i,
    });

    // US substring search narrows to AVGO and updates active Decision Desk link
    fireEvent.change(searchInput, { target: { value: "avgo" } });
    expect(within(tickerGroup).getByRole("button", { name: /AVGO/i })).toBeInTheDocument();
    expect(within(tickerGroup).queryByRole("button", { name: /NVDA/i })).not.toBeInTheDocument();
    expect(
      within(sandbox).getByRole("link", { name: /Open on Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=AVGO");

    // Switching market to HK clears stale US search cleanly without useEffect setState
    fireEvent.click(screen.getByTestId("probe-switch-hk"));

    await waitFor(() => {
      const hkSandbox = screen.getByTestId("desk-weighting-sandbox");
      const hkTickerGroup = within(hkSandbox).getByRole("group", {
        name: /Covered tickers/i,
      });
      expect(
        within(hkTickerGroup).getByRole("button", { name: /0700\.HK/i }),
      ).toBeInTheDocument();
      expect(
        within(hkTickerGroup).getByRole("button", { name: /9988\.HK/i }),
      ).toBeInTheDocument();
      expect(
        within(hkSandbox).getByTestId("agent-sandbox-search-input"),
      ).toHaveValue("");
    });

    const hkSandbox = screen.getByTestId("desk-weighting-sandbox");
    const hkSearchInput = within(hkSandbox).getByTestId(
      "agent-sandbox-search-input",
    );
    const hkTickerGroup = within(hkSandbox).getByRole("group", {
      name: /Covered tickers/i,
    });

    // HKEX shorthand "700" matches 0700.HK
    fireEvent.change(hkSearchInput, { target: { value: "700" } });
    expect(within(hkTickerGroup).getByRole("button", { name: /0700\.HK/i })).toBeInTheDocument();
    expect(within(hkTickerGroup).queryByRole("button", { name: /9988\.HK/i })).not.toBeInTheDocument();
    expect(
      within(hkSandbox).getByRole("link", { name: /Open on Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    // "007" must NOT false-match 0700.HK
    fireEvent.change(hkSearchInput, { target: { value: "007" } });
    expect(within(hkTickerGroup).queryByRole("button", { name: /0700\.HK/i })).not.toBeInTheDocument();
    expect(within(hkSandbox).getByTestId("agent-sandbox-search-empty")).toBeInTheDocument();
  });

  it("17. shows clear button when non-empty and clears cleanly via click or Escape key with tick audio", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: makeFourUsTickerSignals(),
      total: 10,
      page: 1,
      page_size: 40,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<AgentGallery />);

    const sandbox = await openSandboxTab();
    const searchInput = within(sandbox).getByTestId("agent-sandbox-search-input");

    // Initially clear button hidden; Escape on empty does not trigger sound
    expect(
      within(sandbox).queryByTestId("agent-sandbox-search-clear"),
    ).not.toBeInTheDocument();
    soundSpy.mockClear();
    fireEvent.keyDown(searchInput, { key: "Escape" });
    expect(soundSpy).not.toHaveBeenCalled();

    // Type query -> clear button appears -> clicking clear resets and plays tick
    fireEvent.change(searchInput, { target: { value: "msft" } });
    const clearBtn = within(sandbox).getByTestId("agent-sandbox-search-clear");
    expect(clearBtn).toBeInTheDocument();

    soundSpy.mockClear();
    fireEvent.click(clearBtn);
    expect(searchInput).toHaveValue("");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      within(sandbox).queryByTestId("agent-sandbox-search-clear"),
    ).not.toBeInTheDocument();

    // Type again -> Escape clears and plays tick
    fireEvent.change(searchInput, { target: { value: "lly" } });
    soundSpy.mockClear();
    fireEvent.keyDown(searchInput, { key: "Escape" });
    expect(searchInput).toHaveValue("");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("18. never unmounts desk-weighting-sandbox on zero search matches and restores all chips via 1-click Reset button", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: makeFourUsTickerSignals(),
      total: 10,
      page: 1,
      page_size: 40,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(<AgentGallery />);

    const sandbox = await openSandboxTab();
    const searchInput = within(sandbox).getByTestId("agent-sandbox-search-input");
    const tickerGroup = within(sandbox).getByRole("group", {
      name: /Covered tickers/i,
    });

    // Type unmatched typo
    fireEvent.change(searchInput, { target: { value: "TSLA" } });

    // Sandbox stays mounted with sliders, verdict pill, and regime sensitivity matrix intact!
    expect(screen.getByTestId("desk-weighting-sandbox")).toBeInTheDocument();
    expect(within(sandbox).getByTestId("sandbox-desk-supply_chain")).toBeInTheDocument();
    expect(within(sandbox).getByTestId("sandbox-posture-pill")).toBeInTheDocument();
    expect(within(sandbox).getByTestId("agents-preset-comparison")).toBeInTheDocument();

    // Inline empty notice + 1-click Reset button appear beside search input
    const emptyNotice = within(sandbox).getByTestId("agent-sandbox-search-empty");
    expect(emptyNotice).toHaveTextContent(/TSLA/i);
    const resetBtn = within(emptyNotice).getByTestId("agent-sandbox-search-reset-btn");

    soundSpy.mockClear();
    fireEvent.click(resetBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(searchInput).toHaveValue("");
    expect(within(sandbox).queryByTestId("agent-sandbox-search-empty")).not.toBeInTheDocument();
    expect(within(tickerGroup).getByRole("button", { name: /NVDA/i })).toBeInTheDocument();
    expect(within(tickerGroup).getByRole("button", { name: /AVGO/i })).toBeInTheDocument();
  });

  it("19. composes sandbox ticker search cleanly with In Book (N) portfolio filter without unmounting sandbox", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue(BUILTIN_AGENTS);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: makeFourUsTickerSignals(),
      total: 10,
      page: 1,
      page_size: 40,
    });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 10, avgCost: 410 });
    upsertPortfolioHolding({ ticker: "AVGO", shares: 5, avgCost: 170 });

    renderWithProviders(<AgentGallery />);

    const sandbox = await openSandboxTab();
    const tickerGroup = within(sandbox).getByRole("group", {
      name: /Covered tickers/i,
    });
    const inBookBtn = within(tickerGroup).getByTestId("agent-sandbox-inbook-filter");
    const searchInput = within(sandbox).getByTestId("agent-sandbox-search-input");

    expect(inBookBtn).toHaveTextContent("In Book (2)");

    // Engage In Book -> narrows to MSFT + AVGO
    fireEvent.click(inBookBtn);
    expect(within(tickerGroup).getByRole("button", { name: /MSFT/i })).toBeInTheDocument();
    expect(within(tickerGroup).getByRole("button", { name: /AVGO/i })).toBeInTheDocument();
    expect(within(tickerGroup).queryByRole("button", { name: /NVDA/i })).not.toBeInTheDocument();

    // Search for non-held NVDA while In Book is active -> 0 visible chips, sandbox stays mounted, empty reset appears
    fireEvent.change(searchInput, { target: { value: "NVDA" } });
    expect(screen.getByTestId("desk-weighting-sandbox")).toBeInTheDocument();
    expect(within(sandbox).getByTestId("agent-sandbox-search-empty")).toBeInTheDocument();

    // Search for held AVGO -> matches cleanly and activates AVGO
    fireEvent.change(searchInput, { target: { value: "av" } });
    expect(within(sandbox).queryByTestId("agent-sandbox-search-empty")).not.toBeInTheDocument();
    expect(within(tickerGroup).getByRole("button", { name: /AVGO/i })).toBeInTheDocument();
    expect(within(tickerGroup).queryByRole("button", { name: /MSFT/i })).not.toBeInTheDocument();
    expect(
      within(sandbox).getByRole("link", { name: /Open on Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=AVGO");

    // Clearing portfolio auto-disengages In Book while search stays functional
    act(() => {
      clearPortfolioState();
    });
    await waitFor(() => {
      expect(
        within(tickerGroup).queryByTestId("agent-sandbox-inbook-filter"),
      ).not.toBeInTheDocument();
      expect(within(tickerGroup).getByRole("button", { name: /AVGO/i })).toBeInTheDocument();
    });
  });

  it("20. enforces mobile 390x844 stacking classes, print hiding, solid editorial surfaces, zero forbidden styling, and zero useEffect setState", async () => {
    vi.mocked(api.fetchAgents).mockResolvedValue([
      ...BUILTIN_AGENTS,
      CUSTOM_AGENT_A,
    ]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: makeFourUsTickerSignals(),
      total: 10,
      page: 1,
      page_size: 40,
    });
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 135 });

    const { container } = renderWithProviders(<AgentGallery />);

    const directoryControls = await screen.findByTestId("agent-directory-controls");

    // Directory controls print-hidden & mobile wrap
    expect(directoryControls).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "items-center",
      "justify-between",
      "gap-2",
    );

    // No .al-chip-btn on new filter/sort pills
    const newPills = [
      screen.getByTestId("agent-filter-all"),
      screen.getByTestId("agent-filter-builtin"),
      screen.getByTestId("agent-filter-custom"),
      screen.getByTestId("agent-sort-default"),
      screen.getByTestId("agent-sort-hit_rate"),
      screen.getByTestId("agent-sort-calls"),
    ];
    for (const pill of newPills) {
      expect(pill.className).not.toContain("al-chip-btn");
    }

    // Switch to Conviction Sandbox tab to verify sandbox ticker controls & search wrapper
    const sandbox = await openSandboxTab();
    const tickerControls = within(sandbox).getByTestId("agent-sandbox-ticker-controls");
    const searchWrapper = within(sandbox).getByTestId("agent-sandbox-search-wrapper");
    const searchInput = within(sandbox).getByTestId("agent-sandbox-search-input");

    // Critical 390x844 mobile stacking rule on sandbox ticker controls & search wrapper
    expect(tickerControls).toHaveClass(
      "flex-col",
      "sm:flex-row",
      "sm:flex-wrap",
      "min-w-0",
      "max-w-full",
    );
    expect(searchWrapper).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "relative",
      "w-full",
      "min-w-0",
      "max-w-full",
      "sm:w-44",
    );
    expect(searchInput).toHaveClass("w-full", "min-w-0", "max-w-full");

    // Zero forbidden glass/blur classes anywhere in rendered DOM
    const allNodes = [container, ...Array.from(container.querySelectorAll("*"))];
    for (const el of allNodes) {
      const cls = el.getAttribute("class") ?? "";
      expect(cls).not.toMatch(FORBIDDEN_GLASS_RE);
      expect(cls).not.toMatch(FORBIDDEN_BLUR_RE);
    }

    // Source-level permanent guards on AgentGallery.tsx (including comments!)
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/AgentGallery.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(source).not.toMatch(FORBIDDEN_BLUR_RE);
    expect(source).not.toMatch(/useEffect\([\s\S]{0,400}\bset[A-Z]\w*\(/);
  });
});
