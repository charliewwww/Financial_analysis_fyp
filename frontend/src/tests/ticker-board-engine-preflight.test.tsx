/**
 * Cycle 201 — Track 201A (238th Vitest Suite):
 * `TickerBoard` Inline Engine Preflight Strip & 1-Click `Retry Run` Recovery.
 *
 * Covers:
 * - Inline preflight strip directly below `▶ Run board on ...` button
 *   (`Checking engine…` loading pill, `Engine Ready` with `provider / model`,
 *   `Engine Offline` with concise hint + brushed-gold `Settings →` link + `Recheck`)
 * - Manual `Recheck` forcing `fetchPipelineHealth(true)` + `playDeskSound("tick")`,
 *   in-flight double-click lock, Offline → Ready / Ready → Offline transitions,
 *   silent error handling, safe partial-mock omission, and unmount safety
 * - 1-click `Retry Run` & direct `Settings →` link inside `ticker-board-run-error`
 *   on `boardRun.isError` across ticker and sector scopes with zero duplicate banners
 * - Word budget (<= 18 words), `print:hidden` hiding, mobile 390x844 wrap classes,
 *   zero nested interactive controls, zero legacy glass/blur tokens, zero `setState`
 *   in `TickerBoardEnginePreflight`'s `useEffect`, and zero private paths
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
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import type {
  AgentSummary,
  PipelineHealthResponse,
  SignalCard,
} from "@/types/api";

const apiControl = vi.hoisted(() => ({
  exposeHealth: true,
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
    return apiControl.exposeHealth ? apiControl.fetchPipelineHealth : undefined;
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

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 8101,
    ticker: "NVDA",
    run_id: "run-8101",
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
  apiControl.exposeHealth = true;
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
  apiControl.fetchAgents.mockResolvedValue(CORE_AGENTS);
  apiControl.fetchSignals.mockResolvedValue({
    items: [makeCard({ id: 8101, agent_id: 1 })],
    total: 1,
    page: 1,
    page_size: 50,
  });
  apiControl.fetchSignalCard.mockResolvedValue(makeCard({ id: 8101, agent_id: 1 }));
  apiControl.fetchRuns.mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 8,
  });
  apiControl.fetchRun.mockResolvedValue({
    run_id: "run-9001",
    ticker: "NVDA",
    sector_id: "us_technology",
    status: "pending",
    current_node: null,
    error: null,
    created_at: "2026-12-25T10:00:00Z",
    started_at: null,
    finished_at: null,
    signal_card_id: null,
    node_executions: [],
  });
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
  apiControl.fetchMarketSectorCatalog.mockResolvedValue({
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
  });
  apiControl.fetchTickerDossier.mockResolvedValue(null);
  apiControl.fetchPipelineHealth.mockResolvedValue(makeHealth());
  apiControl.triggerBoardRun.mockResolvedValue({
    ticker: "NVDA",
    sector_id: "us_technology",
    dry_run: false,
    runs: [
      {
        run_id: "run-9001",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        status: "pending",
      },
    ],
  });
  apiControl.triggerSectorSynthesis.mockResolvedValue({
    run_id: "sector-run-9002",
    sector_id: "us_technology",
    sector_label: "US Technology",
    status: "pending",
    dry_run: false,
  });
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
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

// ── 1. Inline Engine Preflight Strip (12 tests) ──────────────────────────────

describe("Cycle 201A — TickerBoard Inline Engine Preflight Strip", () => {
  // 1
  it("renders calm Checking engine… loading pill with role=status directly beneath the Run button while health query is pending", async () => {
    let resolveHealth!: (value: PipelineHealthResponse) => void;
    apiControl.fetchPipelineHealth.mockImplementationOnce(
      () =>
        new Promise<PipelineHealthResponse>((resolve) => {
          resolveHealth = resolve;
        }),
    );

    renderBoard();

    const preflight = await screen.findByTestId("ticker-board-engine-preflight");
    const checking = within(preflight).getByTestId("ticker-board-engine-checking");
    expect(checking).toHaveAttribute("role", "status");
    expect(checking).toHaveTextContent("Checking engine…");
    expect(apiControl.fetchPipelineHealth).toHaveBeenCalledWith(false);

    // Directly beneath the Run board button in DOM order
    const runBtn = screen.getByRole("button", { name: /run board on NVDA/i });
    expect(runBtn.nextElementSibling).toBe(preflight);

    await act(async () => {
      resolveHealth(makeHealth());
      await Promise.resolve();
    });

    await waitFor(() =>
      expect(
        screen.getByTestId("ticker-board-engine-status"),
      ).toHaveAttribute("data-state", "ready"),
    );
  });

  // 2
  it("renders emerald Engine Ready preflight bar with provider / model label and quiet Recheck button", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({ ok: true, provider: "ollama", model: "qwen3.5:9b" }),
    );

    renderBoard();

    const status = await screen.findByTestId("ticker-board-engine-status");
    expect(status).toHaveAttribute("data-state", "ready");
    expect(status).toHaveTextContent("Engine Ready");
    expect(status).toHaveTextContent("ollama / qwen3.5:9b");

    const preflight = screen.getByTestId("ticker-board-engine-preflight");
    expect(preflight.className).toContain("bg-emerald-50");
    expect(preflight.className).toContain("dark:bg-[#0f2922]");

    const recheckBtn = within(preflight).getByTestId(
      "ticker-board-recheck-engine-btn",
    );
    expect(recheckBtn).toHaveTextContent("Recheck");
    expect(recheckBtn).not.toBeDisabled();
    expect(
      screen.queryByTestId("ticker-board-engine-settings-link"),
    ).toBeNull();
  });

  // 3
  it("formats provider / model cleanly without duplicating prefix and tolerates missing provider or model", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({
        ok: true,
        provider: "openrouter",
        model: "openrouter/deepseek-chat",
      }),
    );

    renderBoard();
    const status = await screen.findByTestId("ticker-board-engine-status");
    expect(status).toHaveTextContent("openrouter/deepseek-chat");
    expect(status.textContent).not.toContain("openrouter / openrouter/");

    cleanup();
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({ ok: true, provider: "", model: "gpt-4o-mini" }),
    );
    renderBoard();
    const modelOnlyStatus = await screen.findByTestId(
      "ticker-board-engine-status",
    );
    expect(modelOnlyStatus).toHaveTextContent("Engine Ready");
    expect(modelOnlyStatus).toHaveTextContent("gpt-4o-mini");
    expect(modelOnlyStatus.textContent).not.toContain(" / ");
  });

  // 4
  it("renders Engine Offline preflight bar with concise hint, solid brushed-gold Settings → link, and Recheck button", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({
        ok: false,
        category: "provider_offline",
        label: "Engine Offline",
        hint: "Start Ollama or switch provider in Settings.",
      }),
    );

    renderBoard();

    const status = await screen.findByTestId("ticker-board-engine-status");
    expect(status).toHaveAttribute("data-state", "offline");
    expect(status).toHaveTextContent("Engine Offline");
    expect(status).toHaveTextContent(
      "Start Ollama or switch provider in Settings.",
    );

    const settingsLink = screen.getByTestId("ticker-board-engine-settings-link");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink.className).toContain("border-[var(--al-gold)]");
    expect(settingsLink.className).toContain("bg-[#fef9eb]");
    expect(settingsLink.className).toContain("text-[#7c5a00]");
    expect(settingsLink.className).toContain("dark:bg-[#241d0c]");
    expect(settingsLink.className).toContain("dark:text-[#f5d57a]");
    expect(settingsLink.closest("button")).toBeNull();

    expect(
      screen.getByTestId("ticker-board-recheck-engine-btn"),
    ).toHaveTextContent("Recheck");
  });

  // 5
  it("falls back to health.label when health.hint is empty on offline status and avoids duplicating Engine Offline", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({
        ok: false,
        label: "Invalid API key",
        hint: "",
      }),
    );

    renderBoard();
    const status = await screen.findByTestId("ticker-board-engine-status");
    expect(status).toHaveAttribute("data-state", "offline");
    expect(status).toHaveTextContent("Engine Offline");
    expect(status).toHaveTextContent("Invalid API key");

    cleanup();
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({
        ok: false,
        label: "Engine Offline",
        hint: "",
      }),
    );
    renderBoard();
    const dedupStatus = await screen.findByTestId("ticker-board-engine-status");
    expect(dedupStatus.textContent?.match(/Engine Offline/g)).toHaveLength(1);
  });

  // 6
  it("keeps the Run board button clickable and submittable even when Engine Offline", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Start Ollama." }),
    );

    renderBoard();
    await screen.findByTestId("ticker-board-engine-status");

    const runBtn = screen.getByRole("button", { name: /run board on NVDA/i });
    await waitFor(() => expect(runBtn).not.toBeDisabled());

    fireEvent.click(runBtn);
    await waitFor(() =>
      expect(apiControl.triggerBoardRun).toHaveBeenCalledWith({
        ticker: "NVDA",
        agent_ids: undefined,
        model: undefined,
      }),
    );
  });

  // 7
  it("clicking Recheck plays tick, calls fetchPipelineHealth(true), shows Checking… while pending, and recovers Offline → Ready", async () => {
    let resolveRecheck!: (value: PipelineHealthResponse) => void;
    apiControl.fetchPipelineHealth
      .mockResolvedValueOnce(
        makeHealth({
          ok: false,
          hint: "Start Ollama or switch provider in Settings.",
        }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<PipelineHealthResponse>((resolve) => {
            resolveRecheck = resolve;
          }),
      );

    renderBoard();

    const status = await screen.findByTestId("ticker-board-engine-status");
    expect(status).toHaveAttribute("data-state", "offline");
    vi.mocked(deskAudio.playDeskSound).mockClear();

    const recheckBtn = screen.getByTestId("ticker-board-recheck-engine-btn");
    fireEvent.click(recheckBtn);

    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(apiControl.fetchPipelineHealth).toHaveBeenCalledWith(true);
    expect(recheckBtn).toBeDisabled();
    expect(recheckBtn).toHaveTextContent("Checking…");

    await act(async () => {
      resolveRecheck(
        makeHealth({
          ok: true,
          provider: "ollama",
          model: "llama3.3:8b",
        }),
      );
      await Promise.resolve();
    });

    await waitFor(() =>
      expect(
        screen.getByTestId("ticker-board-engine-status"),
      ).toHaveAttribute("data-state", "ready"),
    );
    expect(screen.getByTestId("ticker-board-engine-status")).toHaveTextContent(
      "ollama / llama3.3:8b",
    );
    expect(
      screen.queryByTestId("ticker-board-engine-settings-link"),
    ).toBeNull();
    expect(
      screen.getByTestId("ticker-board-recheck-engine-btn"),
    ).not.toBeDisabled();
  });

  // 8
  it("clicking Recheck from Ready forces fetchPipelineHealth(true) and updates Ready → Offline when engine drops", async () => {
    apiControl.fetchPipelineHealth
      .mockResolvedValueOnce(
        makeHealth({ ok: true, provider: "ollama", model: "qwen3.5:9b" }),
      )
      .mockResolvedValueOnce(
        makeHealth({
          ok: false,
          hint: "Provider quota exceeded.",
        }),
      );

    renderBoard();
    expect(await screen.findByTestId("ticker-board-engine-status")).toHaveAttribute(
      "data-state",
      "ready",
    );
    vi.mocked(deskAudio.playDeskSound).mockClear();

    fireEvent.click(screen.getByTestId("ticker-board-recheck-engine-btn"));

    await waitFor(() =>
      expect(
        screen.getByTestId("ticker-board-engine-status"),
      ).toHaveAttribute("data-state", "offline"),
    );
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(apiControl.fetchPipelineHealth).toHaveBeenLastCalledWith(true);
    expect(screen.getByTestId("ticker-board-engine-status")).toHaveTextContent(
      "Provider quota exceeded.",
    );
    expect(
      screen.getByTestId("ticker-board-engine-settings-link"),
    ).toHaveAttribute("href", "/settings");
  });

  // 9
  it("guards Recheck against rapid double-clicks so fetchPipelineHealth(true) and tick fire strictly once in flight", async () => {
    let resolveRecheck!: (value: PipelineHealthResponse) => void;
    apiControl.fetchPipelineHealth
      .mockResolvedValueOnce(makeHealth({ ok: true }))
      .mockImplementationOnce(
        () =>
          new Promise<PipelineHealthResponse>((resolve) => {
            resolveRecheck = resolve;
          }),
      );

    renderBoard();
    const recheckBtn = await screen.findByTestId(
      "ticker-board-recheck-engine-btn",
    );
    vi.mocked(deskAudio.playDeskSound).mockClear();

    fireEvent.click(recheckBtn);
    fireEvent.click(recheckBtn);

    expect(apiControl.fetchPipelineHealth).toHaveBeenCalledTimes(2);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveRecheck(makeHealth({ ok: true, model: "qwen3.5:14b" }));
      await Promise.resolve();
    });

    await waitFor(() =>
      expect(
        screen.getByTestId("ticker-board-recheck-engine-btn"),
      ).not.toBeDisabled(),
    );
  });

  // 10
  it("omits preflight silently on initial health rejection and preserves prior Ready snapshot on Recheck rejection", async () => {
    apiControl.fetchPipelineHealth.mockRejectedValueOnce(
      new Error("Backend offline"),
    );

    renderBoard();
    await waitFor(() =>
      expect(apiControl.fetchPipelineHealth).toHaveBeenCalledWith(false),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("ticker-board-engine-preflight")).toBeNull(),
    );

    // Part B: Recheck rejection preserves existing Ready state without crashing
    cleanup();
    apiControl.fetchPipelineHealth
      .mockResolvedValueOnce(
        makeHealth({ ok: true, provider: "ollama", model: "qwen3.5:9b" }),
      )
      .mockRejectedValueOnce(new Error("Transient timeout"));

    renderBoard();
    await screen.findByTestId("ticker-board-engine-status");

    fireEvent.click(screen.getByTestId("ticker-board-recheck-engine-btn"));

    await waitFor(() =>
      expect(
        screen.getByTestId("ticker-board-recheck-engine-btn"),
      ).not.toBeDisabled(),
    );
    const status = screen.getByTestId("ticker-board-engine-status");
    expect(status).toHaveAttribute("data-state", "ready");
    expect(status).toHaveTextContent("ollama / qwen3.5:9b");
  });

  // 11
  it("gracefully omits preflight strip and never calls fetchPipelineHealth when absent from a partial @/lib/api mock", async () => {
    apiControl.exposeHealth = false;

    renderBoard();

    const runBtn = await screen.findByRole("button", {
      name: /run board on NVDA/i,
    });
    await waitFor(() => expect(runBtn).not.toBeDisabled());

    expect(apiControl.fetchPipelineHealth).not.toHaveBeenCalled();
    expect(screen.queryByTestId("ticker-board-engine-preflight")).toBeNull();
    expect(screen.queryByTestId("ticker-board-engine-checking")).toBeNull();
    expect(screen.queryByTestId("ticker-board-engine-status")).toBeNull();
  });

  // 12
  it("guards unmount cleanly while a forced Recheck promise is still in flight (resolve & reject)", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    let resolveInFlight!: (value: PipelineHealthResponse) => void;
    apiControl.fetchPipelineHealth
      .mockResolvedValueOnce(makeHealth({ ok: false, hint: "Start Ollama." }))
      .mockImplementationOnce(
        () =>
          new Promise<PipelineHealthResponse>((resolve) => {
            resolveInFlight = resolve;
          }),
      );

    const first = renderBoard();
    const recheckBtn = await screen.findByTestId(
      "ticker-board-recheck-engine-btn",
    );
    const setDataSpy = vi.spyOn(first.queryClient, "setQueryData");

    fireEvent.click(recheckBtn);
    first.unmount();

    await act(async () => {
      resolveInFlight(makeHealth({ ok: true, model: "after-unmount" }));
      await Promise.resolve();
    });

    expect(setDataSpy).not.toHaveBeenCalled();

    // Also test rejection after unmount
    let rejectInFlight!: (err: Error) => void;
    apiControl.fetchPipelineHealth
      .mockResolvedValueOnce(makeHealth({ ok: true }))
      .mockImplementationOnce(
        () =>
          new Promise<PipelineHealthResponse>((_, reject) => {
            rejectInFlight = reject;
          }),
      );

    const second = renderBoard();
    const secondRecheck = await screen.findByTestId(
      "ticker-board-recheck-engine-btn",
    );
    fireEvent.click(secondRecheck);
    second.unmount();

    await act(async () => {
      rejectInFlight(new Error("Cancelled after unmount"));
      await Promise.resolve();
    });

    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});

// ── 2. 1-Click Retry Run & Settings → on boardRun.isError (4 tests) ──────────

describe("Cycle 201A — TickerBoard boardRun.isError 1-Click Retry Recovery", () => {
  // 13
  it("renders single ticker-board-run-error alert preserving error message with brushed-gold Retry Run and direct Settings → link", async () => {
    apiControl.triggerBoardRun.mockRejectedValueOnce(
      new Error("Ollama connection refused on port 11434"),
    );

    renderBoard();

    const runBtn = await screen.findByRole("button", {
      name: /run board on NVDA/i,
    });
    await waitFor(() => expect(runBtn).not.toBeDisabled());

    fireEvent.click(runBtn);

    const errorBanner = await screen.findByTestId("ticker-board-run-error");
    expect(screen.getAllByTestId("ticker-board-run-error")).toHaveLength(1);
    expect(errorBanner).toHaveAttribute("role", "alert");
    expect(errorBanner).toHaveTextContent(
      "Ollama connection refused on port 11434",
    );
    expect(errorBanner).toHaveTextContent("not launched");

    const retryBtn = within(errorBanner).getByTestId(
      "ticker-board-retry-run-btn",
    );
    expect(retryBtn).toHaveTextContent("Retry Run");
    expect(retryBtn.className).toContain("border-[var(--al-gold)]");
    expect(retryBtn.className).toContain("bg-[#fef9eb]");
    expect(retryBtn.className).toContain("text-[#7c5a00]");
    expect(retryBtn.className).toContain("dark:bg-[#241d0c]");
    expect(retryBtn.className).toContain("dark:text-[#f5d57a]");

    const settingsLink = within(errorBanner).getByTestId(
      "ticker-board-error-settings-link",
    );
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink.closest("button")).toBeNull();
  });

  // 14
  it("clicking Retry Run plays tick, re-triggers triggerBoardRun for active ticker, and clears error banner on recovery", async () => {
    apiControl.triggerBoardRun
      .mockRejectedValueOnce(new Error("Engine temporarily offline"))
      .mockResolvedValueOnce({
        ticker: "NVDA",
        sector_id: "us_technology",
        dry_run: false,
        runs: [
          {
            run_id: "run-recovery-1",
            agent_id: 1,
            agent_name: "Supply Chain Analyst",
            status: "pending",
          },
        ],
      });

    renderBoard();

    const runBtn = await screen.findByRole("button", {
      name: /run board on NVDA/i,
    });
    await waitFor(() => expect(runBtn).not.toBeDisabled());
    fireEvent.click(runBtn);

    const retryBtn = await screen.findByTestId("ticker-board-retry-run-btn");
    vi.mocked(deskAudio.playDeskSound).mockClear();

    fireEvent.click(retryBtn);

    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    await waitFor(() =>
      expect(apiControl.triggerBoardRun).toHaveBeenCalledTimes(2),
    );
    expect(apiControl.triggerBoardRun).toHaveBeenNthCalledWith(2, {
      ticker: "NVDA",
      agent_ids: undefined,
      model: undefined,
    });

    await waitFor(() =>
      expect(screen.queryByTestId("ticker-board-run-error")).toBeNull(),
    );
    expect(
      await screen.findByText("Launched 1 analyst runs for NVDA."),
    ).toBeInTheDocument();
  });

  // 15
  it("keeps ticker-board-run-error visible with updated message and non-Error fallback when retry fails again", async () => {
    apiControl.triggerBoardRun
      .mockRejectedValueOnce(new Error("Rate limit exceeded"))
      .mockRejectedValueOnce("unexpected string rejection");

    renderBoard();

    const runBtn = await screen.findByRole("button", {
      name: /run board on NVDA/i,
    });
    await waitFor(() => expect(runBtn).not.toBeDisabled());
    fireEvent.click(runBtn);

    const errorBanner = await screen.findByTestId("ticker-board-run-error");
    expect(errorBanner).toHaveTextContent("Rate limit exceeded");

    fireEvent.click(screen.getByTestId("ticker-board-retry-run-btn"));

    await waitFor(() =>
      expect(screen.getByTestId("ticker-board-run-error")).toHaveTextContent(
        "Could not launch board run.",
      ),
    );
    expect(apiControl.triggerBoardRun).toHaveBeenCalledTimes(2);
  });

  // 16
  it("recovers sector synthesis failures via 1-click Retry Run with tick sound", async () => {
    apiControl.triggerSectorSynthesis
      .mockRejectedValueOnce(new Error("Sector synthesis provider timeout"))
      .mockResolvedValueOnce({
        run_id: "sector-run-ok",
        sector_id: "us_technology",
        sector_label: "US Technology",
        status: "pending",
        dry_run: false,
      });

    renderBoard();

    // Switch to Sector scope
    fireEvent.click(screen.getByRole("button", { name: /^Sector$/i }));
    const runSectorBtn = await screen.findByRole("button", {
      name: /run sector synthesis for US Technology/i,
    });
    await waitFor(() => expect(runSectorBtn).not.toBeDisabled());

    fireEvent.click(runSectorBtn);

    const errorBanner = await screen.findByTestId("ticker-board-run-error");
    expect(errorBanner).toHaveTextContent("Sector synthesis provider timeout");

    vi.mocked(deskAudio.playDeskSound).mockClear();
    fireEvent.click(screen.getByTestId("ticker-board-retry-run-btn"));

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    await waitFor(() =>
      expect(apiControl.triggerSectorSynthesis).toHaveBeenCalledTimes(2),
    );
    await waitFor(() =>
      expect(screen.queryByTestId("ticker-board-run-error")).toBeNull(),
    );
  });
});

// ── 3. Copy Budget, Print, Mobile 390x844 & Craft Guardrails (4 tests) ───────

describe("Cycle 201A — Preflight Copy Budget, Print, Mobile & Craft Guardrails", () => {
  function countWords(el: HTMLElement): number {
    return (el.textContent ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .split(" ")
      .filter(Boolean).length;
  }

  // 17
  it("enforces ultra-concise <= 18 word budget on preflight strip across Loading, Ready, Offline, and overly verbose hints", async () => {
    // Loading state
    let resolvePending!: (value: PipelineHealthResponse) => void;
    apiControl.fetchPipelineHealth.mockImplementationOnce(
      () =>
        new Promise<PipelineHealthResponse>((resolve) => {
          resolvePending = resolve;
        }),
    );
    renderBoard();
    const loadingStrip = await screen.findByTestId(
      "ticker-board-engine-preflight",
    );
    expect(countWords(loadingStrip)).toBeLessThanOrEqual(18);

    // Ready state
    await act(async () => {
      resolvePending(
        makeHealth({ ok: true, provider: "ollama", model: "qwen3.5:9b" }),
      );
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(
        screen.getByTestId("ticker-board-engine-status"),
      ).toHaveAttribute("data-state", "ready"),
    );
    expect(
      countWords(screen.getByTestId("ticker-board-engine-preflight")),
    ).toBeLessThanOrEqual(18);

    // Offline state with normal hint
    cleanup();
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({
        ok: false,
        hint: "Start Ollama or switch provider in Settings.",
      }),
    );
    renderBoard();
    await screen.findByTestId("ticker-board-engine-status");
    expect(
      countWords(screen.getByTestId("ticker-board-engine-preflight")),
    ).toBeLessThanOrEqual(18);

    // Offline state with overly verbose 24-word backend hint (must clamp cleanly <= 18 words)
    cleanup();
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({
        ok: false,
        hint: "The configured local inference daemon could not be reached on localhost port eleven thousand four hundred thirty four so please inspect settings right now.",
      }),
    );
    renderBoard();
    await screen.findByTestId("ticker-board-engine-status");
    expect(
      countWords(screen.getByTestId("ticker-board-engine-preflight")),
    ).toBeLessThanOrEqual(18);
  });

  // 18
  it("hides preflight strip and board-run error recovery actions in print view with al-print-hide and print:hidden", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Start Ollama." }),
    );
    apiControl.triggerBoardRun.mockRejectedValueOnce(
      new Error("Provider unavailable"),
    );

    renderBoard();

    const preflight = await screen.findByTestId("ticker-board-engine-preflight");
    expect(preflight.className).toContain("al-print-hide");
    expect(preflight.className).toContain("print:hidden");

    const runBtn = screen.getByRole("button", { name: /run board on NVDA/i });
    await waitFor(() => expect(runBtn).not.toBeDisabled());
    fireEvent.click(runBtn);

    const errorBanner = await screen.findByTestId("ticker-board-run-error");
    const retryBtn = within(errorBanner).getByTestId(
      "ticker-board-retry-run-btn",
    );
    const actionBar = retryBtn.parentElement;
    expect(actionBar).not.toBeNull();
    expect(actionBar?.className).toContain("al-print-hide");
    expect(actionBar?.className).toContain("print:hidden");
  });

  // 19
  it("enforces mobile 390x844 wrap classes, zero nested interactive controls, and zero duplicate checkmarks on preflight and error alert", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({
        ok: false,
        hint: "Start Ollama or switch provider in Settings.",
      }),
    );
    apiControl.triggerBoardRun.mockRejectedValueOnce(
      new Error("Provider offline"),
    );

    renderBoard();

    const preflight = await screen.findByTestId("ticker-board-engine-preflight");
    const runBtn = screen.getByRole("button", { name: /run board on NVDA/i });
    await waitFor(() => expect(runBtn).not.toBeDisabled());
    fireEvent.click(runBtn);

    const errorBanner = await screen.findByTestId("ticker-board-run-error");
    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");

    expect(preflight.className).toContain("min-w-0");
    expect(preflight.className).toContain("max-w-full");
    expect(preflight.className).toContain("flex-wrap");

    expect(errorBanner.className).toContain("min-w-0");
    expect(errorBanner.className).toContain("max-w-full");

    for (const node of [preflight, errorBanner]) {
      expect(node.innerHTML).not.toContain(glassToken);
      expect(node.innerHTML).not.toContain(blurToken);
      expect(node.textContent).not.toContain("✓");
      expect(node.textContent).not.toContain("✔");
      expect(
        node.querySelectorAll("button a, a button, button button, a a"),
      ).toHaveLength(0);
    }
  });

  // 20
  it("enforces TickerBoard.tsx source guardrails: zero legacy glass/blur, zero setState in preflight useEffect, safe api guard, and zero private paths", () => {
    const glassToken = ["al", "glass"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    const sourcePath = path.resolve(__dirname, "../components/TickerBoard.tsx");
    const source = fs.readFileSync(sourcePath, "utf8");

    expect(source).not.toContain(glassToken);
    expect(source).not.toContain(blurToken);
    expect(source).not.toMatch(/C:[\\/]+Users[\\/]+/i);
    expect(source).toContain('typeof api.fetchPipelineHealth === "function"');
    expect(source).toContain('data-testid="ticker-board-engine-preflight"');
    expect(source).toContain('data-testid="ticker-board-run-error"');

    // Inspect TickerBoardEnginePreflight source specifically for zero setState inside useEffect
    const preflightStart = source.indexOf("function TickerBoardEnginePreflight()");
    const preflightEnd = source.indexOf("export interface TickerBoardProps");
    expect(preflightStart).toBeGreaterThan(-1);
    expect(preflightEnd).toBeGreaterThan(preflightStart);
    const preflightBlock = source.slice(preflightStart, preflightEnd);

    const effectMatch = preflightBlock.match(
      /useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g,
    );
    expect(effectMatch).not.toBeNull();
    for (const effectCode of effectMatch ?? []) {
      expect(effectCode).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });
});
