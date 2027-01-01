/**
 * Cycle 207 — Track 207B (255th Vitest Suite):
 * `TickerBoard` Solid Opaque Dark-Mode Alert Surface Sweep & Concise Alert Copy.
 *
 * Covers:
 * - Solid opaque Rose/Error surfaces (`border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200`)
 *   across board run error, failed specialist lane error, active progress failure,
 *   Engine Offline preflight strip, and favourites launch error
 * - Solid opaque Amber/Warning surfaces (`border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-[#241d0c] dark:text-amber-200`)
 *   across LatestRunNotice (plus solid opaque nested issue callout), stale older-card notice,
 *   low-evidence/partial limiters notice, out-of-coverage notice, and ChiefVerdictPanel error + concise fallback
 * - Solid opaque Emerald/Success surfaces (`border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-200`)
 *   across queued board run banners (ticker & sector) and ProgressPanel completion banner
 * - Zero translucent `/10`, `/15`, `/20` semantic alert backgrounds in source AND live rendered DOM,
 *   mobile 390x844 `min-w-0 max-w-full` + `break-words` safety, zero nested interactive controls,
 *   zero `.al-glass` / `backdrop-blur`, zero raw unicode `✓` in alerts, zero `setState` in alert `useEffect`,
 *   and zero private paths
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
  clearTickerHeroCatalystCache,
  clearTickerHeroQuoteCache,
  TickerBoard,
} from "@/components/TickerBoard";
import { clearPlannerCatalystCache } from "@/components/TradeDisciplinePlanner";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import type {
  AgentSummary,
  PipelineHealthResponse,
  PipelineRun,
  RunSummary,
  SignalCard,
} from "@/types/api";

const ROSE_OPAQUE_TOKENS = [
  "border-rose-300",
  "dark:border-rose-800",
  "bg-rose-50",
  "text-rose-800",
  "dark:bg-[#2a1219]",
  "dark:text-rose-200",
] as const;

const AMBER_OPAQUE_TOKENS = [
  "border-amber-300",
  "dark:border-amber-700",
  "bg-amber-50",
  "text-amber-900",
  "dark:bg-[#241d0c]",
  "dark:text-amber-200",
] as const;

const EMERALD_OPAQUE_TOKENS = [
  "border-emerald-300",
  "dark:border-emerald-700",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-200",
] as const;

const GOLD_ACTIVE_PILL_TOKENS = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const FORBIDDEN_TRANSLUCENT_ALERT_CLASSES = [
  "bg-red-500/10",
  "bg-amber-500/10",
  "bg-emerald-500/10",
  "bg-rose-500/10",
  "bg-red-500/15",
  "bg-amber-500/15",
  "bg-emerald-500/15",
  "bg-rose-500/15",
  "bg-red-500/20",
  "bg-amber-500/20",
  "bg-emerald-500/20",
  "bg-rose-500/20",
  "dark:bg-amber-950/",
  "dark:bg-red-950/",
  "dark:bg-rose-950/",
  "bg-white/60",
  "dark:bg-black/10",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");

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

const TWO_AGENTS: AgentSummary[] = [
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
      {
        url: "https://www.bloomberg.com/news/nvda-capex",
        title: "Cloud AI spend lifts wafer bookings",
        domain: "bloomberg.com",
      },
    ],
    numerical_claims: [
      { claim: "Data Center revenue +42% YoY", verified: true, source: "SEC 10-Q" },
    ],
    sector_context: "AI Semiconductors",
    created_at: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    status: "active",
    ...overrides,
  };
}

function makeRunSummary(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    run_id: "run-summary-1",
    ticker: "NVDA",
    sector_id: "us_technology",
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    status: "completed",
    error: null,
    created_at: new Date(Date.now() - 10 * 60_000).toISOString(),
    finished_at: new Date(Date.now() - 9 * 60_000).toISOString(),
    signal_card_id: 9101,
    ...overrides,
  };
}

function makePipelineRun(overrides: Partial<PipelineRun> = {}): PipelineRun {
  return {
    run_id: "run-live-1",
    ticker: "NVDA",
    sector_id: "us_technology",
    status: "running",
    current_node: "summarize",
    error: null,
    created_at: new Date(Date.now() - 2 * 60_000).toISOString(),
    started_at: new Date(Date.now() - 90_000).toISOString(),
    finished_at: null,
    signal_card_id: null,
    node_executions: [],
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

function expectTokens(el: HTMLElement, tokens: readonly string[]) {
  for (const token of tokens) {
    expect(el.className).toContain(token);
  }
}

function expectNoTranslucentAlertTokens(el: HTMLElement) {
  for (const forbidden of FORBIDDEN_TRANSLUCENT_ALERT_CLASSES) {
    expect(el.className).not.toContain(forbidden);
  }
}

let activeQueryClients: QueryClient[] = [];

function renderBoard(props?: { initialTicker?: string }) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeQueryClients.push(qc);
  return {
    queryClient: qc,
    ...render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <TickerBoard initialTicker={props?.initialTicker ?? "NVDA"} />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    ),
  };
}

function setupDefaultMocks() {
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
  apiControl.fetchAgents.mockResolvedValue(TWO_AGENTS);
  apiControl.fetchSignals.mockResolvedValue({
    items: [makeCard({ id: 9101, agent_id: 1 })],
    total: 1,
    page: 1,
    page_size: 50,
  });
  apiControl.fetchSignalCard.mockResolvedValue(makeCard({ id: 9101, agent_id: 1 }));
  apiControl.fetchRuns.mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 8,
  });
  apiControl.fetchRun.mockResolvedValue(makePipelineRun());
  apiControl.fetchWatchlist.mockResolvedValue([]);
  apiControl.fetchMarkets.mockResolvedValue([]);
  apiControl.fetchMarketCatalysts.mockResolvedValue({
    as_of: "2026-12-25T09:00:00Z",
    items: [],
  });
  apiControl.fetchMarketQuotes.mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    scanned_at: 1766656800,
    count: 0,
    rows: [],
  });
  apiControl.fetchMarketSectorCatalog.mockImplementation(async (mkt?: string) => {
    if (mkt === "hk") {
      return {
        market: { id: "hk", name: "Hong Kong", currency: "HKD" },
        sectors: [
          {
            id: "hk_internet",
            name: "HK Internet",
            instrument: "3067.HK",
            instrument_name: "iShares Hang Seng TECH ETF",
            constituents: ["0700.HK", "9988.HK"],
          },
        ],
      };
    }
    return {
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [
        {
          id: "us_technology",
          name: "US Technology",
          instrument: "XLK",
          instrument_name: "Technology Select Sector SPDR",
          constituents: ["NVDA", "MSFT", "AAPL"],
        },
      ],
    };
  });
  apiControl.fetchTickerDossier.mockResolvedValue(null);
  apiControl.fetchPipelineHealth.mockResolvedValue(makeHealth());
  apiControl.triggerBoardRun.mockResolvedValue({
    ticker: "NVDA",
    sector_id: "us_technology",
    dry_run: false,
    runs: [
      {
        run_id: "run-live-1",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        status: "pending",
      },
    ],
  });
  apiControl.triggerSectorSynthesis.mockResolvedValue({
    run_id: "sector-run-1",
    sector_id: "us_technology",
    sector_label: "US Technology",
    status: "pending",
    dry_run: false,
  });
  apiControl.createBatch.mockResolvedValue({
    batch_id: "batch-1",
    tickers: ["NVDA", "MSFT"],
    total_runs: 4,
    status: "pending",
  });
  apiControl.fetchChiefVerdict.mockRejectedValue(
    new Error("Chief strategist provider timed out"),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearAllLevelAlerts();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  window.history.replaceState({}, "", "/tickers?ticker=NVDA");
  setupDefaultMocks();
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
  vi.restoreAllMocks();
});

// ── 1. Solid Opaque Rose/Error Alert Surfaces (6 tests) ──────────────────────

describe("Cycle 207B — Solid Opaque Rose/Error Alert Surfaces", () => {
  // 1
  it("1. renders ticker-board-run-error with solid opaque Rose Light/Dark tokens, mobile wrap classes, and brushed-gold Retry Run pill", async () => {
    apiControl.triggerBoardRun.mockRejectedValueOnce(
      new Error("Provider endpoint unreachable at https://api.provider.internal/v1/chat/completions"),
    );

    renderBoard();

    const runBtn = await screen.findByRole("button", { name: /run board on NVDA/i });
    await waitFor(() => expect(runBtn).not.toBeDisabled());
    fireEvent.click(runBtn);

    const errorBanner = await screen.findByTestId("ticker-board-run-error");
    expect(errorBanner).toHaveAttribute("role", "alert");
    expectTokens(errorBanner, ROSE_OPAQUE_TOKENS);
    expectTokens(errorBanner, ["min-w-0", "max-w-full", "break-words"]);
    expectNoTranslucentAlertTokens(errorBanner);

    const retryBtn = within(errorBanner).getByTestId("ticker-board-retry-run-btn");
    expectTokens(retryBtn, GOLD_ACTIVE_PILL_TOKENS);
  });

  // 2
  it("2. renders failed specialist lane error (no card) with solid opaque Rose tokens and zero bg-red-500/10", async () => {
    apiControl.fetchSignals.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 50,
    });
    apiControl.fetchRuns.mockResolvedValue({
      items: [
        makeRunSummary({
          run_id: "failed-lane-1",
          agent_id: 1,
          status: "failed",
          signal_card_id: null,
          error: "LLM call failed via openrouter: Error code: 403 - Key limit exceeded",
        }),
      ],
      total: 1,
      page: 1,
      page_size: 8,
    });

    renderBoard();

    const laneError = await screen.findByTestId("desk-lane-error-1");
    expect(laneError).toHaveAttribute("role", "alert");
    expectTokens(laneError, ROSE_OPAQUE_TOKENS);
    expectTokens(laneError, ["min-w-0", "max-w-full", "break-words"]);
    expectNoTranslucentAlertTokens(laneError);
    expect(laneError.textContent?.toLowerCase()).toContain("out of credits");
  });

  // 3
  it("3. wraps long raw unclassified specialist lane errors cleanly without horizontal overflow tokens", async () => {
    const longUnbrokenError =
      "UPSTREAM_GATEWAY_FAILURE_TOKEN_VERY_LONG_MODEL_IDENTIFIER_WITHOUT_SPACES_99999";
    apiControl.fetchSignals.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 50,
    });
    apiControl.fetchRuns.mockResolvedValue({
      items: [
        makeRunSummary({
          run_id: "failed-lane-raw",
          agent_id: 2,
          agent_name: "Momentum Analyst",
          status: "failed",
          signal_card_id: null,
          error: longUnbrokenError,
        }),
      ],
      total: 1,
      page: 1,
      page_size: 8,
    });

    renderBoard();

    const laneError = await screen.findByTestId("desk-lane-error-2");
    expect(laneError).toHaveTextContent(longUnbrokenError);
    expectTokens(laneError, ROSE_OPAQUE_TOKENS);
    expectTokens(laneError, ["min-w-0", "max-w-full", "break-words"]);
  });

  // 4
  it("4. renders ProgressPanel active failure banner with solid opaque Rose tokens and zero bg-red-500/10", async () => {
    apiControl.fetchRun.mockResolvedValue(
      makePipelineRun({
        run_id: "failed-progress-1",
        status: "failed",
        error: "LLM call failed via openrouter: Error code: 403 - Key limit exceeded",
        finished_at: new Date().toISOString(),
      }),
    );
    apiControl.triggerBoardRun.mockResolvedValueOnce({
      ticker: "NVDA",
      sector_id: "us_technology",
      dry_run: false,
      runs: [
        {
          run_id: "failed-progress-1",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "pending",
        },
      ],
    });

    renderBoard();

    const runBtn = await screen.findByRole("button", { name: /run board on NVDA/i });
    await waitFor(() => expect(runBtn).not.toBeDisabled());
    fireEvent.click(runBtn);

    const progressError = await screen.findByTestId("progress-panel-error");
    expect(progressError).toHaveAttribute("role", "alert");
    expectTokens(progressError, ROSE_OPAQUE_TOKENS);
    expectTokens(progressError, ["min-w-0", "max-w-full", "break-words"]);
    expectNoTranslucentAlertTokens(progressError);
    expect(progressError).toHaveTextContent(/1 analyst run failed/i);
  });

  // 5
  it("5. renders Engine Offline preflight strip with solid opaque Rose surface and brushed-gold Settings → pill", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({
        ok: false,
        category: "provider_offline",
        label: "Engine Offline",
        hint: "Start Ollama or switch provider in Settings.",
      }),
    );

    renderBoard();

    const preflight = await screen.findByTestId("ticker-board-engine-preflight");
    const status = within(preflight).getByTestId("ticker-board-engine-status");
    expect(status).toHaveAttribute("data-state", "offline");

    expectTokens(preflight, ROSE_OPAQUE_TOKENS);
    expectTokens(preflight, ["min-w-0", "max-w-full", "flex-wrap", "break-words"]);
    expectNoTranslucentAlertTokens(preflight);

    const settingsLink = within(preflight).getByTestId(
      "ticker-board-engine-settings-link",
    );
    expectTokens(settingsLink, GOLD_ACTIVE_PILL_TOKENS);
  });

  // 6
  it("6. renders favourites batch launch error with solid opaque Rose surface and non-Error fallback copy", async () => {
    apiControl.fetchWatchlist.mockResolvedValue([
      {
        id: 1,
        ticker: "NVDA",
        notes: "",
        created_at: "2026-12-01T00:00:00Z",
      },
      {
        id: 2,
        ticker: "MSFT",
        notes: "",
        created_at: "2026-12-01T00:00:00Z",
      },
    ]);
    apiControl.createBatch
      .mockRejectedValueOnce(new Error("Batch queue temporarily saturated"))
      .mockRejectedValueOnce("non-error string failure");

    renderBoard();

    const launchAllBtn = await screen.findByRole("button", {
      name: /Run all 2 at once/i,
    });
    await waitFor(() => expect(launchAllBtn).not.toBeDisabled());
    fireEvent.click(launchAllBtn);

    const favError = await screen.findByTestId("ticker-board-favourites-error");
    expect(favError).toHaveAttribute("role", "alert");
    expect(favError).toHaveTextContent("Batch queue temporarily saturated");
    expectTokens(favError, ROSE_OPAQUE_TOKENS);
    expectTokens(favError, ["min-w-0", "max-w-full", "break-words"]);
    expectNoTranslucentAlertTokens(favError);

    fireEvent.click(launchAllBtn);
    await waitFor(() =>
      expect(screen.getByTestId("ticker-board-favourites-error")).toHaveTextContent(
        "Could not launch favourites.",
      ),
    );
  });
});

// ── 2. Solid Opaque Amber/Warning Alert Surfaces & Concise Copy (7 tests) ────

describe("Cycle 207B — Solid Opaque Amber/Warning Alert Surfaces & Concise Copy", () => {
  // 7
  it("7. renders LatestRunNotice and nested issue callout with solid opaque Amber tokens and concise 1-line cue", async () => {
    const now = Date.now();
    apiControl.fetchRuns.mockResolvedValue({
      items: [
        makeRunSummary({
          run_id: "batch-run-fail",
          agent_id: 2,
          agent_name: "Momentum Analyst",
          status: "failed",
          signal_card_id: null,
          error: "LLM call failed via openrouter: Error code: 403 - Key limit exceeded",
          created_at: new Date(now - 2 * 60_000).toISOString(),
        }),
        makeRunSummary({
          run_id: "batch-run-ok",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "completed",
          signal_card_id: 9101,
          error: null,
          created_at: new Date(now - 3 * 60_000).toISOString(),
        }),
      ],
      total: 2,
      page: 1,
      page_size: 8,
    });

    renderBoard();

    const notice = await screen.findByTestId("ticker-board-latest-run-notice");
    expect(notice).toHaveAttribute("role", "status");
    expectTokens(notice, AMBER_OPAQUE_TOKENS);
    expectTokens(notice, ["min-w-0", "max-w-full", "break-words"]);
    expectNoTranslucentAlertTokens(notice);
    expect(notice).toHaveTextContent("1/2 analyst cards published, 1 failed");
    expect(notice).toHaveTextContent(/Failed lanes show prior cards/i);
    expect(notice.textContent).not.toContain(
      "The cards below may include older published analysis",
    );

    const issueBox = within(notice).getByTestId("ticker-board-latest-run-issue");
    expectTokens(issueBox, [
      "bg-white",
      "dark:bg-[#1b1508]",
      "min-w-0",
      "max-w-full",
      "break-words",
    ]);
    expectNoTranslucentAlertTokens(issueBox);
  });

  // 8
  it("8. renders AgentLane stale older-card notice with solid opaque Amber tokens when latest run fails after card publish", async () => {
    const cardCreatedAt = new Date(Date.now() - 4 * 3_600_000).toISOString();
    const newerFailedRunAt = new Date(Date.now() - 5 * 60_000).toISOString();

    apiControl.fetchSignals.mockResolvedValue({
      items: [makeCard({ id: 9101, agent_id: 1, created_at: cardCreatedAt })],
      total: 1,
      page: 1,
      page_size: 50,
    });
    apiControl.fetchRuns.mockResolvedValue({
      items: [
        makeRunSummary({
          run_id: "newer-failed-1",
          agent_id: 1,
          status: "failed",
          signal_card_id: null,
          error: "Provider connection reset",
          created_at: newerFailedRunAt,
        }),
      ],
      total: 1,
      page: 1,
      page_size: 8,
    });

    renderBoard();

    const staleNotice = await screen.findByTestId("desk-lane-stale-notice-1");
    expect(staleNotice).toHaveAttribute("role", "status");
    expect(staleNotice).toHaveTextContent(/Latest run failed — showing card from/i);
    expectTokens(staleNotice, AMBER_OPAQUE_TOKENS);
    expectTokens(staleNotice, ["min-w-0", "max-w-full", "break-words"]);
    expectNoTranslucentAlertTokens(staleNotice);
  });

  // 9
  it("9. renders AgentLane low-evidence/partial limiters notice with solid opaque Amber tokens and zero bg-amber-500/10", async () => {
    apiControl.fetchSignals.mockResolvedValue({
      items: [
        makeCard({
          id: 9102,
          agent_id: 1,
          key_catalyst: "",
          key_risk: "",
          sources: [],
          validation_score: "",
          numerical_claims: [],
        }),
      ],
      total: 1,
      page: 1,
      page_size: 50,
    });

    renderBoard();

    const limiters = await screen.findByTestId("desk-lane-limiters-9102");
    expect(limiters).toHaveAttribute("role", "note");
    expect(limiters).toHaveTextContent(/Limited by/i);
    expectTokens(limiters, AMBER_OPAQUE_TOKENS);
    expectTokens(limiters, ["min-w-0", "max-w-full", "break-words"]);
    expectNoTranslucentAlertTokens(limiters);
  });

  // 10
  it("10. renders out-of-coverage notice for uncovered tickers with solid opaque Amber tokens and concise copy", async () => {
    apiControl.fetchSignals.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 50,
    });

    renderBoard({ initialTicker: "ZZZZ" });

    const notice = await screen.findByTestId("ticker-board-coverage-notice");
    expect(notice).toHaveAttribute("role", "note");
    expect(notice).toHaveAttribute("aria-label", "Coverage notice");
    expect(notice).toHaveTextContent("ZZZZ is outside curated coverage.");
    expect(notice).toHaveTextContent("Runs still work with lighter filings depth.");
    expectTokens(notice, AMBER_OPAQUE_TOKENS);
    expectTokens(notice, ["min-w-0", "max-w-full", "break-words"]);
    expectNoTranslucentAlertTokens(notice);
  });

  // 11
  it("11. suppresses out-of-coverage notice for curated US (NVDA) and HKEX (0700.HK) tickers", async () => {
    renderBoard({ initialTicker: "NVDA" });
    await screen.findByTestId("desk-workspace-tabs");
    expect(screen.queryByTestId("ticker-board-coverage-notice")).toBeNull();

    cleanup();
    renderBoard({ initialTicker: "0700.HK" });
    await screen.findByTestId("desk-workspace-tabs");
    await waitFor(() =>
      expect(apiControl.fetchMarketSectorCatalog).toHaveBeenCalledWith("hk"),
    );
    expect(screen.queryByTestId("ticker-board-coverage-notice")).toBeNull();
  });

  // 12
  it("12. renders ChiefVerdictPanel error in Full Dossier tab with solid opaque Amber surface and zero bg-amber-500/10", async () => {
    apiControl.fetchChiefVerdict.mockRejectedValueOnce(
      new Error("Chief strategist timed out after 30s"),
    );

    renderBoard();

    const dossierTab = await screen.findByTestId("desk-tab-dossier");
    fireEvent.click(dossierTab);

    const generateBtn = await screen.findByRole("button", {
      name: /Generate verdict/i,
    });
    fireEvent.click(generateBtn);

    const verdictError = await screen.findByTestId("chief-verdict-error");
    expect(verdictError).toHaveAttribute("role", "alert");
    expect(verdictError).toHaveTextContent("Chief strategist timed out after 30s");
    expectTokens(verdictError, AMBER_OPAQUE_TOKENS);
    expectTokens(verdictError, ["min-w-0", "max-w-full", "break-words"]);
    expectNoTranslucentAlertTokens(verdictError);
  });

  // 13
  it("13. renders concise 1-line fallback in ChiefVerdictPanel when error message is empty", async () => {
    apiControl.fetchChiefVerdict.mockRejectedValueOnce(new Error(""));

    renderBoard();

    const dossierTab = await screen.findByTestId("desk-tab-dossier");
    fireEvent.click(dossierTab);

    const generateBtn = await screen.findByRole("button", {
      name: /Generate verdict/i,
    });
    fireEvent.click(generateBtn);

    const verdictError = await screen.findByTestId("chief-verdict-error");
    expect(verdictError).toHaveTextContent(
      "Could not generate verdict — run the board first.",
    );
    expectTokens(verdictError, AMBER_OPAQUE_TOKENS);
    expectNoTranslucentAlertTokens(verdictError);
  });
});

// ── 3. Solid Opaque Emerald/Success Alert Surfaces (3 tests) ─────────────────

describe("Cycle 207B — Solid Opaque Emerald/Success Alert Surfaces", () => {
  // 14
  it("14. renders ticker board-run queued success banner with solid opaque Emerald tokens and zero bg-emerald-500/10", async () => {
    renderBoard();

    const runBtn = await screen.findByRole("button", { name: /run board on NVDA/i });
    await waitFor(() => expect(runBtn).not.toBeDisabled());
    fireEvent.click(runBtn);

    const successBanner = await screen.findByTestId("ticker-board-run-success");
    expect(successBanner).toHaveAttribute("role", "status");
    expect(successBanner).toHaveTextContent("Launched 1 analyst runs for NVDA.");
    expectTokens(successBanner, EMERALD_OPAQUE_TOKENS);
    expectTokens(successBanner, ["min-w-0", "max-w-full", "break-words"]);
    expectNoTranslucentAlertTokens(successBanner);
  });

  // 15
  it("15. renders sector synthesis queued success banner with solid opaque Emerald tokens", async () => {
    renderBoard();

    fireEvent.click(screen.getByRole("button", { name: /^Sector$/i }));
    const runSectorBtn = await screen.findByRole("button", {
      name: /run sector synthesis for US Technology/i,
    });
    await waitFor(() => expect(runSectorBtn).not.toBeDisabled());
    fireEvent.click(runSectorBtn);

    const successBanner = await screen.findByTestId("ticker-board-run-success");
    expect(successBanner).toHaveAttribute("role", "status");
    expect(successBanner).toHaveTextContent(
      /Launched a sector synthesis for US Technology/i,
    );
    expectTokens(successBanner, EMERALD_OPAQUE_TOKENS);
    expectTokens(successBanner, ["min-w-0", "max-w-full", "break-words"]);
    expectNoTranslucentAlertTokens(successBanner);
  });

  // 16
  it("16. renders ProgressPanel completion banner with solid opaque Emerald tokens, zero bg-emerald-500/10, and zero raw ✓ glyph", async () => {
    apiControl.fetchRun.mockResolvedValue(
      makePipelineRun({
        run_id: "run-complete-1",
        status: "running",
        current_node: "summarize",
      }),
    );
    apiControl.triggerBoardRun.mockResolvedValueOnce({
      ticker: "NVDA",
      sector_id: "us_technology",
      dry_run: false,
      runs: [
        {
          run_id: "run-complete-1",
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "pending",
        },
      ],
    });

    const { queryClient } = renderBoard();

    const runBtn = await screen.findByRole("button", { name: /run board on NVDA/i });
    await waitFor(() => expect(runBtn).not.toBeDisabled());
    fireEvent.click(runBtn);

    // Wait until running state is observed so prevActiveRunsRef > 0
    await screen.findByText(/1 running, 0 pending/i);

    apiControl.fetchRun.mockResolvedValue(
      makePipelineRun({
        run_id: "run-complete-1",
        status: "completed",
        current_node: "publish",
        finished_at: new Date().toISOString(),
        signal_card_id: 9101,
      }),
    );

    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["runs", "tracked"] });
    });

    const completeBanner = await screen.findByTestId("progress-panel-complete");
    expect(completeBanner).toHaveAttribute("role", "status");
    expect(completeBanner).toHaveTextContent("Analysis complete — results updated");
    expect(completeBanner.textContent).not.toContain("✓");
    expect(completeBanner.textContent).not.toContain("✔");
    expectTokens(completeBanner, EMERALD_OPAQUE_TOKENS);
    expectTokens(completeBanner, ["min-w-0", "max-w-full", "flex-wrap", "break-words"]);
    expectNoTranslucentAlertTokens(completeBanner);
  });
});

// ── 4. Combined DOM Sweep, Mobile 390×844 & Static Source Guardrails (4 tests)

describe("Cycle 207B — DOM Sweep, Mobile 390x844 & Static Source Guardrails", () => {
  // 17
  it("17. sweeps rendered DOM across simultaneous warning/error alerts verifying zero translucent /10 backgrounds and zero legacy glass/blur", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Start Ollama." }),
    );
    apiControl.fetchSignals.mockResolvedValue({
      items: [
        makeCard({
          id: 9201,
          ticker: "ZZZZ",
          agent_id: 1,
          key_catalyst: "",
          sources: [],
          created_at: new Date(Date.now() - 4 * 3_600_000).toISOString(),
        }),
      ],
      total: 1,
      page: 1,
      page_size: 50,
    });
    apiControl.fetchRuns.mockResolvedValue({
      items: [
        makeRunSummary({
          run_id: "multi-fail-1",
          ticker: "ZZZZ",
          agent_id: 1,
          status: "failed",
          signal_card_id: null,
          error: "Provider rate limited",
          created_at: new Date(Date.now() - 2 * 60_000).toISOString(),
        }),
        makeRunSummary({
          run_id: "multi-fail-2",
          ticker: "ZZZZ",
          agent_id: 2,
          agent_name: "Momentum Analyst",
          status: "failed",
          signal_card_id: null,
          error: "Provider timeout",
          created_at: new Date(Date.now() - 3 * 60_000).toISOString(),
        }),
      ],
      total: 2,
      page: 1,
      page_size: 8,
    });
    apiControl.fetchWatchlist.mockResolvedValue([
      { id: 1, ticker: "ZZZZ", notes: "", created_at: "2026-12-01T00:00:00Z" },
    ]);
    apiControl.triggerBoardRun.mockRejectedValueOnce(new Error("Board offline"));
    apiControl.createBatch.mockRejectedValueOnce(new Error("Batch offline"));

    const { container } = renderBoard({ initialTicker: "ZZZZ" });

    const runBtn = await screen.findByRole("button", { name: /run board on ZZZZ/i });
    await waitFor(() => expect(runBtn).not.toBeDisabled());
    fireEvent.click(runBtn);

    const favBtn = await screen.findByRole("button", { name: /Run all 1 at once/i });
    await waitFor(() => expect(favBtn).not.toBeDisabled());
    fireEvent.click(favBtn);

    await screen.findByTestId("ticker-board-run-error");
    await screen.findByTestId("ticker-board-favourites-error");
    await screen.findByTestId("ticker-board-coverage-notice");
    await screen.findByTestId("ticker-board-latest-run-notice");
    await screen.findByTestId("desk-lane-stale-notice-1");
    await screen.findByTestId("desk-lane-limiters-9201");
    await screen.findByTestId("desk-lane-error-2");
    await screen.findByTestId("ticker-board-engine-preflight");

    const allNodes = [container, ...Array.from(container.querySelectorAll("*"))];
    for (const node of allNodes) {
      const cls = node.getAttribute("class") ?? "";
      expect(cls).not.toContain(FORBIDDEN_GLASS);
      expect(cls).not.toContain(FORBIDDEN_BLUR);
      for (const forbidden of FORBIDDEN_TRANSLUCENT_ALERT_CLASSES) {
        expect(cls).not.toContain(forbidden);
      }
    }
  });

  // 18
  it("18. enforces mobile 390x844 min-w-0 max-w-full break-words, zero nested interactives, and zero raw checkmarks across mounted alerts", async () => {
    const longApiError =
      "HTTP_503_SERVICE_UNAVAILABLE_https://upstream-llm-router.internal/v1/deployments/qwen3-5-9b-long-unbroken-error-trace";
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Check provider settings." }),
    );
    apiControl.triggerBoardRun.mockRejectedValueOnce(new Error(longApiError));
    apiControl.fetchWatchlist.mockResolvedValue([
      { id: 1, ticker: "ZZZZ", notes: "", created_at: "2026-12-01T00:00:00Z" },
    ]);
    apiControl.createBatch.mockRejectedValueOnce(new Error(longApiError));
    apiControl.fetchSignals.mockResolvedValue({
      items: [
        makeCard({
          id: 9301,
          ticker: "ZZZZ",
          agent_id: 1,
          key_catalyst: "",
          sources: [],
        }),
      ],
      total: 1,
      page: 1,
      page_size: 50,
    });

    renderBoard({ initialTicker: "ZZZZ" });

    const runBtn = await screen.findByRole("button", { name: /run board on ZZZZ/i });
    await waitFor(() => expect(runBtn).not.toBeDisabled());
    fireEvent.click(runBtn);

    const favBtn = await screen.findByRole("button", { name: /Run all 1 at once/i });
    await waitFor(() => expect(favBtn).not.toBeDisabled());
    fireEvent.click(favBtn);

    const alertNodes = [
      await screen.findByTestId("ticker-board-run-error"),
      await screen.findByTestId("ticker-board-favourites-error"),
      await screen.findByTestId("ticker-board-coverage-notice"),
      await screen.findByTestId("desk-lane-limiters-9301"),
      await screen.findByTestId("ticker-board-engine-preflight"),
    ];

    for (const node of alertNodes) {
      expectTokens(node, ["min-w-0", "max-w-full", "break-words"]);
      expect(node.textContent).not.toContain("✓");
      expect(node.textContent).not.toContain("✔");
      expect(
        node.querySelectorAll("a button, button a, a a, button button"),
      ).toHaveLength(0);
    }
  });

  // 19
  it("19. static source audit: zero translucent /10 /15 /20 semantic alert backgrounds remain anywhere in TickerBoard.tsx", () => {
    const sourcePath = path.resolve(__dirname, "../components/TickerBoard.tsx");
    const source = fs.readFileSync(sourcePath, "utf8");

    for (const forbidden of FORBIDDEN_TRANSLUCENT_ALERT_CLASSES) {
      expect(source).not.toContain(forbidden);
    }

    // Confirm all three solid opaque Light & Dark museum-editorial alert palettes exist in TickerBoard.tsx
    for (const token of [
      ...AMBER_OPAQUE_TOKENS,
      ...ROSE_OPAQUE_TOKENS,
      ...EMERALD_OPAQUE_TOKENS,
    ]) {
      expect(source).toContain(token);
    }
  });

  // 20
  it("20. static source guardrails: zero .al-glass, zero backdrop-blur, zero setState in alert/preflight useEffect, zero raw ✓ in ProgressPanel, and zero private paths", () => {
    const sourcePath = path.resolve(__dirname, "../components/TickerBoard.tsx");
    const source = fs.readFileSync(sourcePath, "utf8");

    expect(source).not.toContain(FORBIDDEN_GLASS);
    expect(source).not.toContain(FORBIDDEN_BLUR);
    expect(source).not.toMatch(new RegExp("C:[\\\\/]+Users[\\\\/]+", "i"));
    expect(source).not.toContain(["/", "Users", "/"].join(""));
    expect(source).not.toContain(["/", "home", "/"].join(""));

    // ProgressPanel must use CheckCircle2 icon instead of raw unicode ✓
    const progressStart = source.indexOf("function ProgressPanel(");
    const progressEnd = source.indexOf("interface RunProgress {");
    expect(progressStart).toBeGreaterThan(-1);
    expect(progressEnd).toBeGreaterThan(progressStart);
    const progressBlock = source.slice(progressStart, progressEnd);
    expect(progressBlock).not.toContain("✓");
    expect(progressBlock).toContain("CheckCircle2");

    // Alert/preflight subcomponents must not call setState inside useEffect
    const extractUseEffectCalls = (code: string): string[] => {
      const calls: string[] = [];
      const marker = /useEffect\s*\(/g;
      let match: RegExpExecArray | null;
      while ((match = marker.exec(code)) !== null) {
        let idx = match.index + match[0].length - 1;
        let depth = 0;
        for (; idx < code.length; idx += 1) {
          const ch = code[idx];
          if (ch === "(") depth += 1;
          else if (ch === ")") {
            depth -= 1;
            if (depth === 0) {
              calls.push(code.slice(match.index, idx + 1));
              break;
            }
          }
        }
      }
      return calls;
    };

    const sliceBlock = (startMarker: string, endMarker: string): string => {
      const start = source.indexOf(startMarker);
      const end = source.indexOf(endMarker);
      expect(start).toBeGreaterThan(-1);
      expect(end).toBeGreaterThan(start);
      return source.slice(start, end);
    };

    const scopedBlocks = [
      sliceBlock("function LatestRunNotice(", "function ModeSwitch("),
      sliceBlock("function ChiefVerdictPanel(", "function averageStatedConviction("),
      sliceBlock("function AgentLane(", "function runStatusVariant("),
      progressBlock,
      sliceBlock(
        "function TickerBoardEnginePreflight(",
        "export interface TickerBoardProps",
      ),
    ];

    for (const block of scopedBlocks) {
      const effects = extractUseEffectCalls(block);
      for (const effectCode of effects) {
        expect(effectCode).not.toMatch(/\bset[A-Z]\w*\s*\(/);
      }
    }
  });
});
