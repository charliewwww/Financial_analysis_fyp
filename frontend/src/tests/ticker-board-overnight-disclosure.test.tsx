/**
 * Cycle 203 — Track 203A (244th Vitest Suite):
 * `TickerBoard` Above-the-Fold Verdict Simplification: Collapsible `Overnight runs` Disclosure.
 *
 * Covers:
 * - Collapsed-by-default idle state (`aria-expanded="false"`, `ticker-board-overnight-controls`
 *   unmounted, 3 loop buttons & subtitle hidden, compact `px-3 py-2` single-row bar)
 * - Expanding via `ticker-board-overnight-toggle` (`aria-expanded="true"`, `playDeskSound("tick")`,
 *   High-Contrast Solid Brushed-Gold Active Pill styling, rotating `ChevronDown`, mounting
 *   `Loop favourites`, `Loop <TICKER>`, and `Run once`)
 * - Collapsing back cleanly to the compact single-row bar with `playDeskSound("tick")`
 * - Dynamic ticker button labels (`Loop NVDA` / `Loop 0700.HK`), concise quick-pick helper cues,
 *   and empty-agent disabled safety
 * - Dispatching `overnight.start(...)` for `Loop NVDA`, `Loop favourites`, and single-ticker
 *   `Run once`, plus `createBatch(...)` for multi-favourite `Run once`
 * - Unconditional auto-expansion when `overnight.status.running === true` (even when
 *   `overnightDrawerOpen === false`), replacing the hide toggle with the live `"Running"` pill
 *   so `Stop` can never be hidden, calling `overnight.stop()`, and returning cleanly on finish
 * - Hiding in Sector scope, `al-print-hide` + `print:hidden` classes, mobile 390x844 wrap classes,
 *   zero nested interactive controls, zero duplicate checkmarks, zero legacy glass/blur tokens,
 *   derived `showOvernightControls` with zero `setState` in `useEffect`, and zero private paths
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
  clearTickerHeroCatalystCache,
  clearTickerHeroQuoteCache,
  TickerBoard,
} from "@/components/TickerBoard";
import { clearPlannerCatalystCache } from "@/components/TradeDisciplinePlanner";
import {
  OVERNIGHT_DEFAULT_CYCLE_DELAY_MS,
  type OvernightStatus,
} from "@/components/overnight/OvernightContext";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import type {
  AgentSummary,
  PipelineHealthResponse,
  SignalCard,
  WatchlistItem,
} from "@/types/api";

const IDLE_OVERNIGHT_STATUS: OvernightStatus = {
  running: false,
  mode: null,
  label: null,
  tickers: [],
  currentTicker: null,
  currentIndex: 0,
  cycle: 0,
  completedRuns: 0,
  failedRuns: 0,
  startedAt: null,
  lastError: null,
};

const overnightControl = vi.hoisted(() => ({
  status: {
    running: false,
    mode: null,
    label: null,
    tickers: [],
    currentTicker: null,
    currentIndex: 0,
    cycle: 0,
    completedRuns: 0,
    failedRuns: 0,
    startedAt: null,
    lastError: null,
  } as OvernightStatus,
  start: vi.fn(),
  stop: vi.fn(),
}));

const apiControl = vi.hoisted(() => ({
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
  fetchMarketFx: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchModelCatalog: vi.fn(),
  fetchVectorDbStats: vi.fn(),
  fetchWatchlist: vi.fn(),
  addToWatchlist: vi.fn(),
  removeFromWatchlist: vi.fn(),
  createBatch: vi.fn(),
  fetchBatch: vi.fn(),
  fetchChiefVerdict: vi.fn(),
  fetchTickerDossier: vi.fn(async () => null),
  generateTickerDossier: vi.fn(),
  triggerBoardRun: vi.fn(),
  triggerSectorSynthesis: vi.fn(),
  fetchPipelineHealth: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      {...rest}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/components/overnight/OvernightContext", async () => {
  const actual = await vi.importActual<
    typeof import("@/components/overnight/OvernightContext")
  >("@/components/overnight/OvernightContext");
  return {
    ...actual,
    useOvernight: () => ({
      status: overnightControl.status,
      start: overnightControl.start,
      stop: overnightControl.stop,
    }),
  };
});

vi.mock("@/lib/api", () => ({
  get askSignalEvidence() {
    return apiControl.askSignalEvidence;
  },
  get fetchAgents() {
    return apiControl.fetchAgents;
  },
  get fetchLatestSignal() {
    return apiControl.fetchLatestSignal;
  },
  get fetchSignalCard() {
    return apiControl.fetchSignalCard;
  },
  get fetchSignals() {
    return apiControl.fetchSignals;
  },
  get fetchRuns() {
    return apiControl.fetchRuns;
  },
  get fetchRun() {
    return apiControl.fetchRun;
  },
  get fetchMe() {
    return apiControl.fetchMe;
  },
  get fetchMarkets() {
    return apiControl.fetchMarkets;
  },
  get fetchMarketCatalysts() {
    return apiControl.fetchMarketCatalysts;
  },
  get fetchMarketFx() {
    return apiControl.fetchMarketFx;
  },
  get fetchMarketQuotes() {
    return apiControl.fetchMarketQuotes;
  },
  get fetchMarketRegime() {
    return apiControl.fetchMarketRegime;
  },
  get fetchMarketSectorCatalog() {
    return apiControl.fetchMarketSectorCatalog;
  },
  get fetchModelCatalog() {
    return apiControl.fetchModelCatalog;
  },
  get fetchVectorDbStats() {
    return apiControl.fetchVectorDbStats;
  },
  get fetchWatchlist() {
    return apiControl.fetchWatchlist;
  },
  get addToWatchlist() {
    return apiControl.addToWatchlist;
  },
  get removeFromWatchlist() {
    return apiControl.removeFromWatchlist;
  },
  get createBatch() {
    return apiControl.createBatch;
  },
  get fetchBatch() {
    return apiControl.fetchBatch;
  },
  get fetchChiefVerdict() {
    return apiControl.fetchChiefVerdict;
  },
  get fetchTickerDossier() {
    return apiControl.fetchTickerDossier;
  },
  get generateTickerDossier() {
    return apiControl.generateTickerDossier;
  },
  get triggerBoardRun() {
    return apiControl.triggerBoardRun;
  },
  get triggerSectorSynthesis() {
    return apiControl.triggerSectorSynthesis;
  },
  get fetchPipelineHealth() {
    return apiControl.fetchPipelineHealth;
  },
}));

vi.mock("@/lib/desk-audio", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/desk-audio")>("@/lib/desk-audio");
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain & foundry checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Price trend & technicals",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

const FAVOURITE_ITEMS: WatchlistItem[] = [
  {
    id: 1,
    ticker: "NVDA",
    notes: null,
    sector_id: "us_technology",
    added_at: "2026-12-20T09:00:00Z",
  },
  {
    id: 2,
    ticker: "MSFT",
    notes: null,
    sector_id: "us_technology",
    added_at: "2026-12-21T09:00:00Z",
  },
];

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 9101,
    ticker: "NVDA",
    run_id: "run-9101",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    one_line: "Blackwell rack deliveries accelerate datacenter revenue.",
    key_catalyst: "Hyperscaler AI capex guidance raised 18% YoY.",
    key_risk: "Daily close below $180.00 invalidates breakout.",
    confidence: 0.9,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    horizons: {
      short: { stance: "BUY", conviction: 4, why: "Trend holds above 20d SMA." },
    },
    price_snapshot: [
      {
        ticker: "NVDA",
        currency: "USD",
        price: 196.4,
        change_1d_pct: 1.8,
        change_1w_pct: 4.2,
        volume: 42_000_000,
        market_cap: 4_820_000_000_000,
        pe_ratio: 31.4,
      },
    ],
    technical_snapshot: [
      {
        ticker: "NVDA",
        current_price: 196.4,
        trend: "bullish",
        rsi_14: 56.2,
        macd_signal: "bullish",
        sma_20: 191.2,
        sma_50: 184.5,
        support_level: 182.0,
        resistance_level: 224.0,
      },
    ],
    sources: [
      {
        url: "https://www.reuters.com/technology/nvda-blackwell",
        title: "NVIDIA Blackwell rack shipments ramp",
        domain: "reuters.com",
      },
    ],
    numerical_claims: [],
    sector_context: "AI Semiconductors",
    created_at: "2026-12-25T09:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makeOvernightStatus(
  overrides: Partial<OvernightStatus> = {},
): OvernightStatus {
  return {
    ...IDLE_OVERNIGHT_STATUS,
    ...overrides,
  };
}

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 24,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

let activeQueryClients: QueryClient[] = [];

function createBoardHarness(props?: { initialTicker?: string }) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeQueryClients.push(qc);

  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <MarketProvider>{children}</MarketProvider>
      </QueryClientProvider>
    );
  }

  const utils = render(<TickerBoard {...props} />, { wrapper: Wrapper });
  return {
    ...utils,
    queryClient: qc,
    rerenderBoard(nextProps?: { initialTicker?: string }) {
      utils.rerender(<TickerBoard {...nextProps} />);
    },
  };
}

function mockDefaultApis(options?: {
  agents?: AgentSummary[];
  watchlist?: WatchlistItem[];
  cardsByTicker?: Record<string, SignalCard[]>;
}) {
  const agents = options?.agents ?? CORE_AGENTS;
  const watchlist = options?.watchlist ?? [];
  const cardsByTicker = options?.cardsByTicker ?? { NVDA: [makeCard()] };

  apiControl.fetchMe.mockResolvedValue({
    id: 1,
    email: "desk@fund.io",
    username: "DeskLead",
    saved_sectors: [],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: null,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  });
  apiControl.fetchAgents.mockResolvedValue(agents);
  apiControl.fetchSignals.mockImplementation(async (params?: { ticker?: string }) => {
    const key = (params?.ticker ?? "NVDA").trim().toUpperCase();
    const items = cardsByTicker[key] ?? [];
    return {
      items,
      total: items.length,
      page: 1,
      page_size: 50,
    };
  });
  apiControl.fetchSignalCard.mockImplementation(async (id: number) => {
    const all = Object.values(cardsByTicker).flat();
    return all.find((card) => card.id === id) ?? all[0] ?? makeCard();
  });
  apiControl.fetchRuns.mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 8,
  });
  apiControl.fetchWatchlist.mockResolvedValue(watchlist);
  apiControl.fetchMarkets.mockResolvedValue([]);
  apiControl.fetchMarketCatalysts.mockResolvedValue({
    as_of: "2026-12-25T09:00:00Z",
    items: [],
  });
  apiControl.fetchMarketQuotes.mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    scanned_at: 1766653200,
    count: 0,
    rows: [],
  });
  apiControl.fetchMarketSectorCatalog.mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    sectors: [
      {
        id: "us_technology",
        name: "US Technology",
        instrument: "XLK",
        instrument_name: "Technology Select Sector",
        constituents: ["NVDA", "MSFT", "AAPL"],
      },
    ],
  });
  apiControl.fetchTickerDossier.mockResolvedValue(null);
  apiControl.fetchPipelineHealth.mockResolvedValue(makeHealth());
  apiControl.createBatch.mockResolvedValue({
    id: "batch-overnight-1",
    status: "running",
    tickers: ["NVDA", "MSFT"],
    total_runs: 4,
    completed_runs: 0,
    failed_runs: 0,
    skipped_tickers: [],
    runs: [],
    created_at: "2026-12-25T09:00:00Z",
    finished_at: null,
  });
  apiControl.fetchBatch.mockResolvedValue({
    id: "batch-overnight-1",
    status: "running",
    tickers: ["NVDA", "MSFT"],
    total_runs: 4,
    completed_runs: 0,
    failed_runs: 0,
    skipped_tickers: [],
    runs: [],
    created_at: "2026-12-25T09:00:00Z",
    finished_at: null,
  });
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearAllLevelAlerts();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  window.history.replaceState({}, "", "/tickers?ticker=NVDA");

  overnightControl.status = makeOvernightStatus();
  overnightControl.start.mockReset();
  overnightControl.stop.mockReset();
  vi.mocked(deskAudio.playDeskSound).mockReset().mockReturnValue(true);

  for (const fn of Object.values(apiControl)) {
    fn.mockReset();
  }
  mockDefaultApis();
});

afterEach(() => {
  cleanup();
  for (const qc of activeQueryClients) {
    qc.clear();
  }
  activeQueryClients = [];
  clearAllLevelAlerts();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  window.history.replaceState({}, "", "/tickers?ticker=NVDA");
  vi.clearAllMocks();
});

// ── 1. Collapsed-by-Default Idle Disclosure & Toggle Lifecycle (6 tests) ─────

describe("TickerBoard collapsible Overnight runs disclosure — idle lifecycle", () => {
  // 1
  it("renders Overnight runs collapsed by default when idle with compact padding, concise cue, and all 3 loop controls hidden", async () => {
    mockDefaultApis({ watchlist: FAVOURITE_ITEMS });
    createBoardHarness({ initialTicker: "NVDA" });

    const section = await screen.findByTestId("ticker-board-overnight-section");
    expect(section).toHaveAttribute("data-expanded", "false");
    expect(section.className).toContain("px-3");
    expect(section.className).toContain("py-2");
    expect(section).toHaveTextContent("Overnight runs");

    const cue = within(section).getByTestId("ticker-board-overnight-cue");
    expect(cue).toHaveTextContent("Background loop");

    const toggle = within(section).getByTestId("ticker-board-overnight-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("Expand");
    expect(toggle.className).not.toContain("bg-[#fef9eb]");

    const chevron = toggle.querySelector("svg");
    expect(chevron).not.toBeNull();
    expect(chevron?.getAttribute("class") ?? "").not.toContain("rotate-180");

    // Controls body, subtitle, and all 3 loop action buttons remain unmounted
    expect(
      screen.queryByTestId("ticker-board-overnight-controls"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("ticker-board-overnight-running-pill"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Loop until stopped or run once/i),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Loop favourites/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Loop NVDA/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Run once/i }),
    ).not.toBeInTheDocument();
  });

  // 2
  it("expands on toggle click with aria-expanded='true', playDeskSound('tick'), solid brushed-gold active pill, rotated chevron, and mounted controls", async () => {
    createBoardHarness({ initialTicker: "NVDA" });

    const toggle = await screen.findByTestId("ticker-board-overnight-toggle");
    vi.mocked(deskAudio.playDeskSound).mockClear();

    fireEvent.click(toggle);

    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    const section = screen.getByTestId("ticker-board-overnight-section");
    expect(section).toHaveAttribute("data-expanded", "true");
    expect(section.className).toContain("p-3");

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveTextContent("Hide");
    expect(toggle.className).toContain("border-[var(--al-gold)]");
    expect(toggle.className).toContain("bg-[#fef9eb]");
    expect(toggle.className).toContain("text-[#7c5a00]");
    expect(toggle.className).toContain("dark:bg-[#241d0c]");
    expect(toggle.className).toContain("dark:text-[#f5d57a]");

    const chevron = toggle.querySelector("svg");
    expect(chevron?.getAttribute("class") ?? "").toContain("rotate-180");

    const controls = screen.getByTestId("ticker-board-overnight-controls");
    expect(controls).toHaveTextContent("Loop until stopped or run once.");
    expect(
      within(controls).getByRole("button", { name: /Loop NVDA/i }),
    ).toBeInTheDocument();
    expect(
      within(controls).getByRole("button", { name: /Run once/i }),
    ).toBeInTheDocument();
  });

  // 3
  it("mounts Loop favourites alongside Loop NVDA and Run once when watchlist favourites exist, and omits it cleanly when watchlist is empty", async () => {
    mockDefaultApis({ watchlist: FAVOURITE_ITEMS });
    const first = createBoardHarness({ initialTicker: "NVDA" });

    fireEvent.click(await screen.findByTestId("ticker-board-overnight-toggle"));
    const controlsWithFavs = screen.getByTestId(
      "ticker-board-overnight-controls",
    );
    await waitFor(() => {
      expect(
        within(controlsWithFavs).getByRole("button", {
          name: /Loop favourites/i,
        }),
      ).toBeInTheDocument();
    });
    expect(
      within(controlsWithFavs).getByRole("button", { name: /Loop NVDA/i }),
    ).toBeInTheDocument();
    expect(
      within(controlsWithFavs).getByRole("button", { name: /Run once/i }),
    ).toBeInTheDocument();
    first.unmount();

    mockDefaultApis({ watchlist: [] });
    createBoardHarness({ initialTicker: "NVDA" });
    fireEvent.click(await screen.findByTestId("ticker-board-overnight-toggle"));
    const controlsNoFavs = screen.getByTestId(
      "ticker-board-overnight-controls",
    );
    expect(
      within(controlsNoFavs).queryByRole("button", { name: /Loop favourites/i }),
    ).not.toBeInTheDocument();
    expect(
      within(controlsNoFavs).getByRole("button", { name: /Loop NVDA/i }),
    ).toBeInTheDocument();
    expect(
      within(controlsNoFavs).getByRole("button", { name: /Run once/i }),
    ).toBeInTheDocument();
  });

  // 4
  it("collapses cleanly back to the compact idle bar on a second toggle click and fires playDeskSound('tick')", async () => {
    mockDefaultApis({ watchlist: FAVOURITE_ITEMS });
    createBoardHarness({ initialTicker: "NVDA" });

    const toggle = await screen.findByTestId("ticker-board-overnight-toggle");
    fireEvent.click(toggle);
    expect(
      screen.getByTestId("ticker-board-overnight-controls"),
    ).toBeInTheDocument();

    vi.mocked(deskAudio.playDeskSound).mockClear();
    fireEvent.click(toggle);

    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("Expand");
    expect(toggle.className).not.toContain("bg-[#fef9eb]");
    expect(
      screen.getByTestId("ticker-board-overnight-section"),
    ).toHaveAttribute("data-expanded", "false");
    expect(
      screen.queryByTestId("ticker-board-overnight-controls"),
    ).not.toBeInTheDocument();
  });

  // 5
  it("updates Loop <TICKER> dynamically for HKEX instruments and keeps quick-pick helper cues crisp for both US and HKEX", async () => {
    const first = createBoardHarness({ initialTicker: "NVDA" });
    const usHint = await screen.findByTestId("ticker-board-quick-pick-hint");
    expect(usHint).toHaveTextContent("Search any US ticker above.");
    expect(
      (usHint.textContent ?? "").trim().split(/\s+/).length,
    ).toBeLessThanOrEqual(6);
    first.unmount();

    mockDefaultApis({
      cardsByTicker: {
        "0700.HK": [makeCard({ id: 9201, ticker: "0700.HK" })],
      },
    });
    createBoardHarness({ initialTicker: "0700.HK" });

    const hkHint = await screen.findByTestId("ticker-board-quick-pick-hint");
    expect(hkHint).toHaveTextContent("Search any HKEX or US ticker above.");

    fireEvent.click(screen.getByTestId("ticker-board-overnight-toggle"));
    const controls = screen.getByTestId("ticker-board-overnight-controls");
    expect(
      within(controls).getByRole("button", { name: /Loop 0700\.HK/i }),
    ).toBeInTheDocument();
  });

  // 6
  it("disables Loop favourites, Loop NVDA, and Run once safely when no specialist agents are available", async () => {
    mockDefaultApis({ agents: [], watchlist: FAVOURITE_ITEMS });
    createBoardHarness({ initialTicker: "NVDA" });

    fireEvent.click(await screen.findByTestId("ticker-board-overnight-toggle"));
    const controls = screen.getByTestId("ticker-board-overnight-controls");

    const loopFavs = await within(controls).findByRole("button", {
      name: /Loop favourites/i,
    });
    const loopNvda = within(controls).getByRole("button", {
      name: /Loop NVDA/i,
    });
    const runOnce = within(controls).getByRole("button", { name: /Run once/i });

    expect(loopFavs).toBeDisabled();
    expect(loopNvda).toBeDisabled();
    expect(runOnce).toBeDisabled();
  });
});

// ── 2. Overnight Action Dispatch (4 tests) ───────────────────────────────────

describe("TickerBoard Overnight runs action dispatch", () => {
  // 7
  it("dispatches overnight.start in loop mode for the active ticker when clicking Loop NVDA", async () => {
    createBoardHarness({ initialTicker: "NVDA" });

    fireEvent.click(await screen.findByTestId("ticker-board-overnight-toggle"));
    const loopNvda = screen.getByRole("button", { name: /Loop NVDA/i });
    await waitFor(() => expect(loopNvda).not.toBeDisabled());

    fireEvent.click(loopNvda);

    expect(overnightControl.start).toHaveBeenCalledTimes(1);
    expect(overnightControl.start).toHaveBeenCalledWith({
      mode: "loop",
      tickers: ["NVDA"],
      agentIds: undefined,
      model: undefined,
      cycleDelayMs: OVERNIGHT_DEFAULT_CYCLE_DELAY_MS,
    });
  });

  // 8
  it("dispatches overnight.start in loop mode for all watchlist tickers when clicking Loop favourites", async () => {
    mockDefaultApis({ watchlist: FAVOURITE_ITEMS });
    createBoardHarness({ initialTicker: "NVDA" });

    fireEvent.click(await screen.findByTestId("ticker-board-overnight-toggle"));
    const loopFavs = await screen.findByRole("button", {
      name: /Loop favourites/i,
    });
    await waitFor(() => expect(loopFavs).not.toBeDisabled());

    fireEvent.click(loopFavs);

    expect(overnightControl.start).toHaveBeenCalledTimes(1);
    expect(overnightControl.start).toHaveBeenCalledWith({
      mode: "loop",
      tickers: ["NVDA", "MSFT"],
      agentIds: undefined,
      model: undefined,
      cycleDelayMs: OVERNIGHT_DEFAULT_CYCLE_DELAY_MS,
    });
  });

  // 9
  it("dispatches overnight.start in once mode for the active ticker when clicking Run once with no favourites", async () => {
    mockDefaultApis({ watchlist: [] });
    createBoardHarness({ initialTicker: "NVDA" });

    fireEvent.click(await screen.findByTestId("ticker-board-overnight-toggle"));
    const runOnce = screen.getByRole("button", { name: /Run once/i });
    await waitFor(() => expect(runOnce).not.toBeDisabled());

    fireEvent.click(runOnce);

    expect(overnightControl.start).toHaveBeenCalledTimes(1);
    expect(overnightControl.start).toHaveBeenCalledWith({
      mode: "once",
      tickers: ["NVDA"],
      agentIds: undefined,
      model: undefined,
      cycleDelayMs: OVERNIGHT_DEFAULT_CYCLE_DELAY_MS,
    });
  });

  // 10
  it("routes multi-favourite Run once cleanly through createBatch without double-calling overnight.start", async () => {
    mockDefaultApis({ watchlist: FAVOURITE_ITEMS });
    createBoardHarness({ initialTicker: "NVDA" });

    fireEvent.click(await screen.findByTestId("ticker-board-overnight-toggle"));
    await screen.findByRole("button", { name: /Loop favourites/i });
    const runOnce = screen.getByRole("button", { name: /Run once/i });
    await waitFor(() => expect(runOnce).not.toBeDisabled());

    fireEvent.click(runOnce);

    await waitFor(() => {
      expect(apiControl.createBatch).toHaveBeenCalledWith({
        tickers: ["NVDA", "MSFT"],
        agent_ids: undefined,
        skip_if_recent_hours: 0,
      });
    });
    expect(overnightControl.start).not.toHaveBeenCalled();
  });
});

// ── 3. Unconditional Auto-Expand & Stop Safety While Running (5 tests) ───────

describe("TickerBoard Overnight runs active running state", () => {
  // 11
  it("auto-expands unconditionally on mount when overnight.status.running is true, shows live cue + Running pill, hides collapse toggle, and exposes Stop", async () => {
    overnightControl.status = makeOvernightStatus({
      running: true,
      mode: "loop",
      tickers: ["NVDA", "MSFT"],
      currentTicker: "NVDA",
      currentIndex: 0,
      cycle: 1,
      completedRuns: 3,
    });
    createBoardHarness({ initialTicker: "NVDA" });

    const section = await screen.findByTestId("ticker-board-overnight-section");
    expect(section).toHaveAttribute("data-expanded", "true");
    expect(section.className).toContain("p-3");

    expect(
      within(section).getByTestId("ticker-board-overnight-cue"),
    ).toHaveTextContent("NVDA · 3 done");

    const runningPill = within(section).getByTestId(
      "ticker-board-overnight-running-pill",
    );
    expect(runningPill).toHaveTextContent("Running");
    expect(runningPill.className).toContain("bg-emerald-50");
    expect(runningPill.className).toContain("dark:bg-emerald-950/60");

    // Toggle button is hidden while running so Stop can never be collapsed away
    expect(
      screen.queryByTestId("ticker-board-overnight-toggle"),
    ).not.toBeInTheDocument();

    const controls = within(section).getByTestId(
      "ticker-board-overnight-controls",
    );
    expect(controls).toHaveTextContent(
      "Looping NVDA, MSFT — now on NVDA · 3 done",
    );
    expect(
      within(controls).getByRole("button", { name: /Stop/i }),
    ).toBeInTheDocument();
  });

  // 12
  it("calls overnight.stop() when Stop is clicked and handles once mode with null currentTicker gracefully", async () => {
    overnightControl.status = makeOvernightStatus({
      running: true,
      mode: "once",
      tickers: ["0700.HK"],
      currentTicker: null,
      completedRuns: 0,
    });
    createBoardHarness({ initialTicker: "0700.HK" });

    const section = await screen.findByTestId("ticker-board-overnight-section");
    expect(
      within(section).getByTestId("ticker-board-overnight-cue"),
    ).toHaveTextContent("Preparing next · 0 done");

    const controls = within(section).getByTestId(
      "ticker-board-overnight-controls",
    );
    expect(controls).toHaveTextContent(
      "Running 0700.HK — preparing next · 0 done",
    );

    fireEvent.click(within(controls).getByRole("button", { name: /Stop/i }));
    expect(overnightControl.stop).toHaveBeenCalledTimes(1);
  });

  // 13
  it("returns automatically to the compact collapsed bar when an auto-expanded run stops without prior manual expansion", async () => {
    overnightControl.status = makeOvernightStatus({
      running: true,
      mode: "loop",
      tickers: ["NVDA"],
      currentTicker: "NVDA",
      completedRuns: 2,
    });
    const harness = createBoardHarness({ initialTicker: "NVDA" });

    expect(
      await screen.findByTestId("ticker-board-overnight-controls"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("ticker-board-overnight-running-pill"),
    ).toBeInTheDocument();

    // Run ends -> returns to collapsed idle state with zero useEffect setState
    overnightControl.status = makeOvernightStatus({ running: false });
    harness.rerenderBoard({ initialTicker: "NVDA" });

    expect(
      screen.queryByTestId("ticker-board-overnight-controls"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("ticker-board-overnight-running-pill"),
    ).not.toBeInTheDocument();
    const toggle = screen.getByTestId("ticker-board-overnight-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("Expand");
  });

  // 14
  it("preserves manual expanded state after a run ends when the user had explicitly expanded the drawer first", async () => {
    const harness = createBoardHarness({ initialTicker: "NVDA" });

    // User manually expands drawer while idle
    fireEvent.click(await screen.findByTestId("ticker-board-overnight-toggle"));
    expect(
      screen.getByTestId("ticker-board-overnight-controls"),
    ).toBeInTheDocument();

    // Run becomes active -> switches to live Running pill + Stop
    overnightControl.status = makeOvernightStatus({
      running: true,
      mode: "loop",
      tickers: ["NVDA"],
      currentTicker: "NVDA",
      completedRuns: 1,
    });
    harness.rerenderBoard({ initialTicker: "NVDA" });
    expect(
      screen.getByTestId("ticker-board-overnight-running-pill"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Stop/i })).toBeInTheDocument();

    // Run ends -> drawer stays open because overnightDrawerOpen is true, restoring Hide toggle
    overnightControl.status = makeOvernightStatus({ running: false });
    harness.rerenderBoard({ initialTicker: "NVDA" });
    const toggle = screen.getByTestId("ticker-board-overnight-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveTextContent("Hide");
    expect(
      screen.getByTestId("ticker-board-overnight-controls"),
    ).toBeInTheDocument();
  });

  // 15
  it("auto-expands live when overnight.status.running flips from false to true mid-session", async () => {
    const harness = createBoardHarness({ initialTicker: "NVDA" });

    expect(
      await screen.findByTestId("ticker-board-overnight-section"),
    ).toHaveAttribute("data-expanded", "false");
    expect(
      screen.queryByTestId("ticker-board-overnight-controls"),
    ).not.toBeInTheDocument();

    overnightControl.status = makeOvernightStatus({
      running: true,
      mode: "loop",
      tickers: ["NVDA"],
      currentTicker: "NVDA",
      completedRuns: 1,
    });
    harness.rerenderBoard({ initialTicker: "NVDA" });

    expect(
      screen.getByTestId("ticker-board-overnight-section"),
    ).toHaveAttribute("data-expanded", "true");
    expect(
      screen.getByTestId("ticker-board-overnight-controls"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Stop/i })).toBeInTheDocument();
  });
});

// ── 4. Scope, Print, Mobile 390x844, DOM Craft & Source Guardrails (5 tests) ─

describe("TickerBoard Overnight runs scope, print, mobile & craft guardrails", () => {
  // 16
  it("hides ticker-board-overnight-section in Sector scope and restores it when returning to Ticker scope", async () => {
    createBoardHarness({ initialTicker: "NVDA" });

    expect(
      await screen.findByTestId("ticker-board-overnight-section"),
    ).toBeInTheDocument();
    await screen.findByTestId("ticker-board-engine-status");

    fireEvent.click(screen.getByRole("button", { name: "Sector" }));
    expect(
      screen.queryByTestId("ticker-board-overnight-section"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Ticker" }));
    expect(
      await screen.findByTestId("ticker-board-overnight-section"),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(apiControl.fetchMarketQuotes).toHaveBeenCalled();
    });
  });

  // 17
  it("applies al-print-hide and print:hidden to both section and controls across collapsed, expanded, and running states", async () => {
    const harness = createBoardHarness({ initialTicker: "NVDA" });

    const section = await screen.findByTestId("ticker-board-overnight-section");
    expect(section.className).toContain("al-print-hide");
    expect(section.className).toContain("print:hidden");

    fireEvent.click(screen.getByTestId("ticker-board-overnight-toggle"));
    const idleControls = screen.getByTestId("ticker-board-overnight-controls");
    expect(idleControls.className).toContain("al-print-hide");
    expect(idleControls.className).toContain("print:hidden");

    overnightControl.status = makeOvernightStatus({
      running: true,
      mode: "loop",
      tickers: ["NVDA"],
      currentTicker: "NVDA",
      completedRuns: 1,
    });
    harness.rerenderBoard({ initialTicker: "NVDA" });
    const runningControls = screen.getByTestId(
      "ticker-board-overnight-controls",
    );
    expect(runningControls.className).toContain("al-print-hide");
    expect(runningControls.className).toContain("print:hidden");
  });

  // 18
  it("enforces mobile 390x844 zero-overflow classes (min-w-0 max-w-full flex-wrap) across header and controls in all states", async () => {
    mockDefaultApis({ watchlist: FAVOURITE_ITEMS });
    const harness = createBoardHarness({ initialTicker: "NVDA" });

    const section = await screen.findByTestId("ticker-board-overnight-section");
    expect(section.className).toContain("min-w-0");
    expect(section.className).toContain("max-w-full");

    const headerRow = section.firstElementChild as HTMLElement | null;
    expect(headerRow).not.toBeNull();
    expect(headerRow?.className).toContain("min-w-0");
    expect(headerRow?.className).toContain("max-w-full");
    expect(headerRow?.className).toContain("flex-wrap");

    fireEvent.click(screen.getByTestId("ticker-board-overnight-toggle"));
    const controls = screen.getByTestId("ticker-board-overnight-controls");
    expect(controls.className).toContain("min-w-0");
    expect(controls.className).toContain("max-w-full");
    expect(controls.className).toContain("flex-wrap");

    overnightControl.status = makeOvernightStatus({
      running: true,
      mode: "loop",
      tickers: ["NVDA", "MSFT"],
      currentTicker: "NVDA",
      completedRuns: 4,
    });
    harness.rerenderBoard({ initialTicker: "NVDA" });
    const runningControls = screen.getByTestId(
      "ticker-board-overnight-controls",
    );
    expect(runningControls.className).toContain("min-w-0");
    expect(runningControls.className).toContain("max-w-full");
    expect(runningControls.className).toContain("flex-wrap");
  });

  // 19
  it("enforces zero nested interactive controls, zero duplicate checkmarks, and zero legacy glass or blur tokens across all states", async () => {
    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");

    mockDefaultApis({ watchlist: FAVOURITE_ITEMS });
    const harness = createBoardHarness({ initialTicker: "NVDA" });

    const assertCleanSection = () => {
      const section = screen.getByTestId("ticker-board-overnight-section");
      expect(section.querySelectorAll("button button")).toHaveLength(0);
      expect(section.querySelectorAll("a button")).toHaveLength(0);
      expect(section.querySelectorAll("button a")).toHaveLength(0);
      expect(section.querySelectorAll("a a")).toHaveLength(0);
      expect(section.textContent).not.toContain("✓");
      expect(section.textContent).not.toContain("✔");
      expect(section.innerHTML).not.toContain(glassToken);
      expect(section.innerHTML).not.toContain(blurToken);
    };

    // Collapsed idle
    await screen.findByTestId("ticker-board-overnight-section");
    assertCleanSection();

    // Expanded idle
    fireEvent.click(screen.getByTestId("ticker-board-overnight-toggle"));
    assertCleanSection();

    // Running
    overnightControl.status = makeOvernightStatus({
      running: true,
      mode: "loop",
      tickers: ["NVDA", "MSFT"],
      currentTicker: "MSFT",
      completedRuns: 5,
    });
    harness.rerenderBoard({ initialTicker: "NVDA" });
    assertCleanSection();
  });

  // 20
  it("verifies TickerBoard.tsx source uses derived showOvernightControls with zero setState in useEffect, zero glass/blur tokens, and zero private paths", () => {
    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    const privatePathPattern = /(?:[A-Za-z]:\\Users\\|\/Users\/|\/home\/)/;

    const sourcePath = path.resolve(__dirname, "../components/TickerBoard.tsx");
    const source = fs.readFileSync(sourcePath, "utf8");

    expect(source).toContain(
      "const [overnightDrawerOpen, setOvernightDrawerOpen] = useState(false);",
    );
    expect(source).toContain(
      "const showOvernightControls = overnightDrawerOpen || overnight.status.running;",
    );
    expect(source).toContain('data-testid="ticker-board-overnight-section"');
    expect(source).toContain('data-testid="ticker-board-overnight-toggle"');
    expect(source).toContain('data-testid="ticker-board-overnight-controls"');

    // Confirm setOvernightDrawerOpen is never invoked inside any useEffect
    const effectBlocks = source.match(/useEffect\s*\([\s\S]*?\n\s*\}\s*,/g) ?? [];
    for (const block of effectBlocks) {
      expect(block).not.toContain("setOvernightDrawerOpen");
    }

    // Zero legacy glass/blur tokens and zero private paths
    expect(source).not.toContain(glassToken);
    expect(source).not.toContain(blurToken);
    expect(source).not.toMatch(privatePathPattern);
  });
});
