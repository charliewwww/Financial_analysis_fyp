/**
 * Cycle 211 — Track 211A (`265th` Vitest Suite, 20 focused tests):
 * Final Global Solid Dark-Mode Sweep & Permanent Recursive CI Guards:
 * - Permanent Recursive Global Solid Dark-Mode CI Guards (6 tests):
 *   recursively scans EVERY `.ts` and `.tsx` file under BOTH `frontend/src/app/`
 *   AND `frontend/src/components/` (120+ files, comment-stripped) enforcing:
 *   - Guard 1: `0` occurrences of `/dark:bg-(?:emerald|rose|red|amber|green)-950\//`
 *   - Guard 2: `0` occurrences of `/bg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/`
 *   - Guard 3: `0` occurrences of `/\bal-glass\b/` and `/\bbackdrop-blur\b/`
 *   plus solid hex token verification, private-path / duplicate-checkmark hygiene,
 *   and comment-stripper non-vacuity verification.
 * - `PerformanceEquitySimulator` Behavioral RTL Tests (4 tests):
 *   `perf-sim-copy-btn` copied state (`dark:bg-[#0d241b]`), `perf-sim-share-card-btn`
 *   saved PNG state (`dark:bg-[#0d241b]`), `perf-sim-ledger-row` BULLISH
 *   (`dark:bg-[#0d241b]`) & BEARISH (`dark:bg-[#2a1219]`) badges in both US (`NVDA`,
 *   `TSLA`) and HKEX (`0700.HK`, `9988.HK`) markets.
 * - `SpendBoard` Behavioral RTL Tests (4 tests):
 *   `spend-copy-savings-btn` (`Copied ROI`), `spend-savings-copy-btn` (`Copied Proof`),
 *   fully covered `spend-payback-summary-pro-20` & `spend-payback-summary-ultra-200`
 *   badges (`dark:bg-[#0d241b]`), and mixed covered/partial payback tier contrast
 *   (`dark:bg-[#0d241b]` vs `dark:bg-[#241d0c]`).
 * - `TickerBoard` Overnight Running Badge Behavioral RTL Tests (2 tests):
 *   `ticker-board-overnight-running-pill` solid `dark:bg-[#0d241b]` across US (`NVDA`)
 *   and HKEX (`0700.HK`) boards with zero translucent dark classes or nested controls.
 * - `WhatIfPriceSimulator` Behavioral RTL Tests (4 tests):
 *   `what-if-arm-alert-btn` armed state (`dark:bg-[#0d241b]`), `what-if-copy-btn`
 *   copied state (`dark:bg-[#0d241b]`), HKEX (`0700.HK`, HK$) board-lot parity, and
 *   SHORT (`TSLA`) cross-DOM hygiene.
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

import { PerformanceEquitySimulator } from "@/components/PerformanceEquitySimulator";
import { SpendBoard } from "@/components/SpendBoard";
import {
  clearTickerHeroCatalystCache,
  clearTickerHeroQuoteCache,
  TickerBoard,
} from "@/components/TickerBoard";
import { clearPlannerCatalystCache } from "@/components/TradeDisciplinePlanner";
import { WhatIfPriceSimulator } from "@/components/WhatIfPriceSimulator";
import type { OvernightStatus } from "@/components/overnight/OvernightContext";
import type { PerformanceCall } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as shareCardExport from "@/lib/share-card-export";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type {
  AgentSummary,
  PipelineHealthResponse,
  SignalCard,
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
  fetchPerformance: vi.fn(),
  resolveOutcomes: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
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

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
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
    get fetchPerformance() {
      return apiControl.fetchPerformance;
    },
    get resolveOutcomes() {
      return apiControl.resolveOutcomes;
    },
  };
});

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

vi.mock("@/lib/tear-sheet", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/tear-sheet")>();
  return {
    ...actual,
    copyTextToClipboard: vi.fn(async () => true),
  };
});

vi.mock("@/lib/share-card-export", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/share-card-export")>();
  return {
    ...actual,
    downloadPerformanceProofShareCardPng: vi.fn(async () => true),
  };
});

// ── Static Source Scanner Constants & Helpers ────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const PERF_SIM_PATH = path.join(COMPONENTS_ROOT, "PerformanceEquitySimulator.tsx");
const SPEND_BOARD_PATH = path.join(COMPONENTS_ROOT, "SpendBoard.tsx");
const TICKER_BOARD_PATH = path.join(COMPONENTS_ROOT, "TickerBoard.tsx");
const WHAT_IF_PATH = path.join(COMPONENTS_ROOT, "WhatIfPriceSimulator.tsx");

const TRACK_211A_COMPONENT_PATHS = [
  PERF_SIM_PATH,
  SPEND_BOARD_PATH,
  TICKER_BOARD_PATH,
  WHAT_IF_PATH,
] as const;

const TRANSLUCENT_DARK_950_RE =
  /dark:bg-(?:emerald|rose|red|amber|green)-950\//;
const TRANSLUCENT_SEMANTIC_500_RE =
  /bg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`);

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

function listTsFilesRecursively(dir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listTsFilesRecursively(fullPath));
    } else if (entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function listAllAppAndComponentFiles(): string[] {
  return [
    ...listTsFilesRecursively(APP_ROOT),
    ...listTsFilesRecursively(COMPONENTS_ROOT),
  ];
}

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanFilesForPattern(
  files: readonly string[],
  pattern: RegExp,
): string[] {
  const violations: string[] = [];
  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const stripped = stripTsxCommentsPreserveLines(raw);
    const lines = stripped.split(/\r?\n/);
    const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      if (pattern.test(line)) {
        violations.push(`${relPath}:${i + 1}: ${line.trim()}`);
      }
    }
  }
  return violations;
}

function assertDomSolidDarkAndClean(root: HTMLElement): void {
  const elements = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(TRANSLUCENT_DARK_950_RE);
    expect(cls).not.toMatch(TRANSLUCENT_SEMANTIC_500_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
  }
  const interactiveSelector = "a, button, input, select, textarea";
  const interactiveNodes = Array.from(
    root.querySelectorAll<HTMLElement>(interactiveSelector),
  );
  for (const node of interactiveNodes) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }
}

// ── Behavioral Fixture Factories ─────────────────────────────────────────────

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

function makePerfCall(overrides: Partial<PerformanceCall> = {}): PerformanceCall {
  return {
    id: 1,
    source: "analyst",
    ticker: "NVDA",
    agent_name: "Supply Chain Analyst",
    direction: "BULLISH",
    conviction: 5,
    change_pct: 6.2,
    excess_return_pct: 4.1,
    correct: true,
    created_at: "2026-12-08",
    signal_card_id: 21101,
    market: "us",
    ...overrides,
  };
}

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 21101,
    ticker: "NVDA",
    run_id: "run-211a",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    one_line: "Datacenter demand tracks ahead of consensus.",
    key_catalyst: "Rack ramp accelerates across hyperscalers.",
    key_risk: "Daily close below $180 invalidates setup.",
    confidence: 0.9,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [
      {
        url: "https://www.reuters.com/technology/nvda-ramp",
        title: "NVIDIA datacenter ramp update",
        domain: "reuters.com",
      },
    ],
    numerical_claims: [],
    sector_context: "AI Semiconductors",
    price_snapshot: [
      {
        ticker: "NVDA",
        currency: "USD",
        price: 196.4,
        change_1d_pct: 1.4,
        change_1w_pct: 3.8,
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
        rsi_14: 55.4,
        macd_signal: "bullish",
        sma_20: 191.2,
        sma_50: 184.5,
        support_level: 182.0,
        resistance_level: 224.0,
      },
    ],
    created_at: new Date().toISOString(),
    status: "active",
    llm_model: "qwen3.5:9b",
    llm_prompt_tokens: 400_000,
    llm_completion_tokens: 100_000,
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

function createTestQueryClient(): QueryClient {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeQueryClients.push(qc);
  return qc;
}

function renderSpendBoardWithCards(cards: SignalCard[]) {
  apiControl.fetchSignals.mockResolvedValue({
    items: cards,
    total: cards.length,
    page: 1,
    page_size: 100,
  });
  const qc = createTestQueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <SpendBoard />
    </QueryClientProvider>,
  );
}

function renderTickerBoardHarness(options: {
  initialTicker: string;
  cardsByTicker: Record<string, SignalCard[]>;
}) {
  apiControl.fetchSignals.mockImplementation(
    async (params?: { ticker?: string }) => {
      const key = (params?.ticker ?? options.initialTicker)
        .trim()
        .toUpperCase();
      const items = options.cardsByTicker[key] ?? [];
      return {
        items,
        total: items.length,
        page: 1,
        page_size: 50,
      };
    },
  );
  apiControl.fetchSignalCard.mockImplementation(async (id: number) => {
    const all = Object.values(options.cardsByTicker).flat();
    return all.find((card) => card.id === id) ?? all[0] ?? makeSignalCard();
  });

  const qc = createTestQueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <TickerBoard initialTicker={options.initialTicker} />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

const originalMatchMedia = window.matchMedia;

function mockDefaultApis() {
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
  apiControl.fetchRuns.mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 8,
  });
  apiControl.fetchWatchlist.mockResolvedValue([]);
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
}

beforeEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearAllLevelAlerts();
  clearTickerNotes();
  resetPersonalRiskProfile();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  window.history.replaceState({}, "", "/tickers?ticker=NVDA");

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });

  overnightControl.status = makeOvernightStatus();
  overnightControl.start.mockReset();
  overnightControl.stop.mockReset();

  for (const fn of Object.values(apiControl)) {
    fn.mockReset();
  }
  mockDefaultApis();

  vi.mocked(deskAudio.playDeskSound).mockReset().mockReturnValue(true);
  vi.mocked(tearSheet.copyTextToClipboard).mockReset().mockResolvedValue(true);
  vi.mocked(shareCardExport.downloadPerformanceProofShareCardPng)
    .mockReset()
    .mockResolvedValue(true);
});

afterEach(() => {
  cleanup();
  for (const qc of activeQueryClients) {
    qc.clear();
  }
  activeQueryClients = [];
  vi.useRealTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearAllLevelAlerts();
  clearTickerNotes();
  resetPersonalRiskProfile();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  window.history.replaceState({}, "", "/tickers?ticker=NVDA");
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
  vi.clearAllMocks();
});

// ── 1. Permanent Recursive Global Solid Dark-Mode CI Guards (6 tests) ────────

describe("Permanent recursive global solid dark-mode CI guards", () => {
  it("1. recursively discovers all 120+ .ts/.tsx files across frontend/src/app/ and frontend/src/components/", () => {
    const appFiles = listTsFilesRecursively(APP_ROOT);
    const componentFiles = listTsFilesRecursively(COMPONENTS_ROOT);
    const allFiles = listAllAppAndComponentFiles();

    expect(appFiles.length).toBeGreaterThanOrEqual(25);
    expect(componentFiles.length).toBeGreaterThanOrEqual(90);
    expect(allFiles.length).toBeGreaterThanOrEqual(120);

    for (const target of TRACK_211A_COMPONENT_PATHS) {
      expect(allFiles).toContain(target);
    }
    expect(
      componentFiles.some((file) => file.replace(/\\/g, "/").includes("/overnight/")),
    ).toBe(true);
    expect(
      componentFiles.some((file) => file.replace(/\\/g, "/").includes("/ui/")),
    ).toBe(true);
  });

  it("2. Global CI Guard 1: enforces ZERO dark:bg-(emerald|rose|red|amber|green)-950/* across ALL files in src/app/ and src/components/", () => {
    const allFiles = listAllAppAndComponentFiles();
    expect(allFiles.length).toBeGreaterThanOrEqual(120);

    const violations = scanFilesForPattern(allFiles, TRANSLUCENT_DARK_950_RE);
    expect(violations).toEqual([]);
  });

  it("3. Global CI Guard 2: enforces ZERO bg-(red|rose|amber|emerald)-500/(10|15|20) across ALL files in src/app/ and src/components/", () => {
    const allFiles = listAllAppAndComponentFiles();
    expect(allFiles.length).toBeGreaterThanOrEqual(120);

    const violations = scanFilesForPattern(
      allFiles,
      TRANSLUCENT_SEMANTIC_500_RE,
    );
    expect(violations).toEqual([]);
  });

  it("4. Global CI Guard 3: enforces ZERO al-glass and ZERO backdrop-blur across ALL comment-stripped files in src/app/ and src/components/", () => {
    const allFiles = listAllAppAndComponentFiles();
    expect(allFiles.length).toBeGreaterThanOrEqual(120);

    const glassViolations = scanFilesForPattern(allFiles, AL_GLASS_RE);
    const blurViolations = scanFilesForPattern(allFiles, BACKDROP_BLUR_RE);
    expect(glassViolations).toEqual([]);
    expect(blurViolations).toEqual([]);
  });

  it("5. verifies solid opaque dark hex tokens, zero private paths, and zero duplicate checkmarks across all 4 Track 211A files", () => {
    for (const filePath of TRACK_211A_COMPONENT_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);
      expect(stripped).toContain("dark:bg-[#0d241b]");
      expect(stripped).not.toMatch(TRANSLUCENT_DARK_950_RE);
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(DOUBLE_CHECK);
    }

    const perfSource = stripTsxCommentsPreserveLines(
      fs.readFileSync(PERF_SIM_PATH, "utf8"),
    );
    expect(perfSource).toContain("dark:bg-[#2a1219]");
  });

  it("6. comment stripper ignores JSX/block/line comments while preserving URLs and catching live class violations", () => {
    const sample = [
      "{/* Solid scrim — ZERO backdrop-blur and ZERO al-glass */}",
      "// historical note: replaced dark:bg-emerald-950/60",
      "const link = 'https://www.reuters.com/markets';",
      'const bad = "dark:bg-rose-950/70 bg-emerald-500/15 backdrop-blur-sm";',
    ].join("\n");

    const stripped = stripTsxCommentsPreserveLines(sample);
    const lines = stripped.split("\n");
    expect(lines).toHaveLength(4);
    expect(lines[0]).not.toMatch(BACKDROP_BLUR_RE);
    expect(lines[0]).not.toMatch(AL_GLASS_RE);
    expect(lines[1]).not.toMatch(TRANSLUCENT_DARK_950_RE);
    expect(lines[2]).toContain("https://www.reuters.com/markets");
    expect(lines[3]).toMatch(TRANSLUCENT_DARK_950_RE);
    expect(lines[3]).toMatch(TRANSLUCENT_SEMANTIC_500_RE);
    expect(lines[3]).toMatch(BACKDROP_BLUR_RE);
  });
});

// ── 2. PerformanceEquitySimulator Behavioral RTL Tests (4 tests) ─────────────

describe("PerformanceEquitySimulator solid dark buttons & ledger pills", () => {
  const US_CALLS: PerformanceCall[] = [
    makePerfCall({
      id: 1,
      ticker: "NVDA",
      direction: "BULLISH",
      change_pct: 6.5,
      excess_return_pct: 4.5,
      correct: true,
      created_at: "2026-12-05",
      market: "us",
    }),
    makePerfCall({
      id: 2,
      ticker: "TSLA",
      direction: "BEARISH",
      change_pct: -5.2,
      excess_return_pct: -3.1,
      correct: true,
      created_at: "2026-12-09",
      market: "us",
    }),
  ];

  const HK_CALLS: PerformanceCall[] = [
    makePerfCall({
      id: 101,
      ticker: "0700.HK",
      direction: "BULLISH",
      change_pct: 5.4,
      excess_return_pct: 3.2,
      correct: true,
      created_at: "2026-12-06",
      market: "hk",
    }),
    makePerfCall({
      id: 102,
      ticker: "9988.HK",
      direction: "BEARISH",
      change_pct: -4.1,
      excess_return_pct: -2.4,
      correct: true,
      created_at: "2026-12-10",
      market: "hk",
    }),
  ];

  it("7. renders perf-sim-copy-btn copied state with solid bg-emerald-50 + dark:bg-[#0d241b] and zero dark:bg-emerald-950/*", async () => {
    render(<PerformanceEquitySimulator calls={US_CALLS} market="us" />);

    const copyBtn = screen.getByTestId("perf-sim-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Report");

    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(copyBtn).toHaveTextContent("Copied Report");
    });

    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("dark:bg-[#0d241b]");
    expect(copyBtn.className).toContain("dark:text-emerald-300");
    expect(copyBtn.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
    assertDomSolidDarkAndClean(screen.getByTestId("performance-equity-simulator"));
  });

  it("8. renders perf-sim-share-card-btn Saved PNG state with solid bg-emerald-50 + dark:bg-[#0d241b] and zero dark:bg-emerald-950/*", async () => {
    render(<PerformanceEquitySimulator calls={US_CALLS} market="us" />);

    const shareBtn = screen.getByTestId("perf-sim-share-card-btn");
    expect(shareBtn).toHaveTextContent("Share Proof Card");

    fireEvent.click(shareBtn);

    await waitFor(() => {
      expect(shareBtn).toHaveTextContent("Saved PNG");
    });

    expect(shareBtn.className).toContain("bg-emerald-50");
    expect(shareBtn.className).toContain("dark:bg-[#0d241b]");
    expect(shareBtn.className).toContain("dark:text-emerald-300");
    expect(shareBtn.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
  });

  it("9. renders simulated ledger BULLISH pill with dark:bg-[#0d241b] and BEARISH pill with dark:bg-[#2a1219] (US)", () => {
    render(<PerformanceEquitySimulator calls={US_CALLS} market="us" />);

    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));

    const rows = screen.getAllByTestId("perf-sim-ledger-row");
    expect(rows).toHaveLength(2);

    const bullishBadge = screen.getByText("BULLISH");
    const bearishBadge = screen.getByText("BEARISH");

    expect(bullishBadge.className).toContain("bg-emerald-50");
    expect(bullishBadge.className).toContain("dark:bg-[#0d241b]");
    expect(bullishBadge.className).toContain("dark:text-emerald-300");
    expect(bullishBadge.className).not.toMatch(TRANSLUCENT_DARK_950_RE);

    expect(bearishBadge.className).toContain("bg-rose-50");
    expect(bearishBadge.className).toContain("dark:bg-[#2a1219]");
    expect(bearishBadge.className).toContain("dark:text-rose-300");
    expect(bearishBadge.className).not.toMatch(TRANSLUCENT_DARK_950_RE);

    assertDomSolidDarkAndClean(screen.getByTestId("perf-sim-ledger"));
  });

  it("10. preserves solid opaque dark ledger pills on HKEX (0700.HK BULLISH & 9988.HK BEARISH) with zero translucent dark classes", () => {
    render(<PerformanceEquitySimulator calls={HK_CALLS} market="hk" />);

    fireEvent.click(screen.getByTestId("perf-sim-ledger-toggle"));

    const ledger = screen.getByTestId("perf-sim-ledger");
    expect(ledger).toHaveTextContent("0700.HK");
    expect(ledger).toHaveTextContent("9988.HK");

    const bullishBadge = within(ledger).getByText("BULLISH");
    const bearishBadge = within(ledger).getByText("BEARISH");

    expect(bullishBadge.className).toContain("dark:bg-[#0d241b]");
    expect(bearishBadge.className).toContain("dark:bg-[#2a1219]");
    assertDomSolidDarkAndClean(screen.getByTestId("performance-equity-simulator"));
  });
});

// ── 3. SpendBoard Behavioral RTL Tests (4 tests) ─────────────────────────────

describe("SpendBoard solid dark Local Ollama savings buttons & payback pills", () => {
  it("11. renders spend-copy-savings-btn Copied ROI state with solid bg-emerald-50 + dark:bg-[#0d241b]", async () => {
    renderSpendBoardWithCards([
      makeSignalCard({
        id: 21111,
        ticker: "NVDA",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 400_000,
        llm_completion_tokens: 100_000,
      }),
    ]);

    const ledgerTab = await screen.findByTestId("spend-tab-ledger");
    fireEvent.click(ledgerTab);

    const copyRoiBtn = await screen.findByTestId("spend-copy-savings-btn");
    expect(copyRoiBtn).toHaveTextContent("Copy ROI");
    expect(copyRoiBtn.className).toContain("dark:bg-[#241d0c]");

    fireEvent.click(copyRoiBtn);

    await waitFor(() => {
      expect(copyRoiBtn).toHaveTextContent("Copied ROI");
    });

    expect(copyRoiBtn.className).toContain("bg-emerald-50");
    expect(copyRoiBtn.className).toContain("dark:bg-[#0d241b]");
    expect(copyRoiBtn.className).toContain("dark:text-emerald-200");
    expect(copyRoiBtn.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
  });

  it("12. renders spend-savings-copy-btn Copied Proof state with solid bg-emerald-50 + dark:bg-[#0d241b]", async () => {
    renderSpendBoardWithCards([
      makeSignalCard({
        id: 21112,
        ticker: "0700.HK",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 400_000,
        llm_completion_tokens: 100_000,
      }),
    ]);

    const ledgerTab = await screen.findByTestId("spend-tab-ledger");
    fireEvent.click(ledgerTab);

    const copyProofBtn = await screen.findByTestId("spend-savings-copy-btn");
    expect(copyProofBtn).toHaveTextContent("Copy Savings Proof");

    fireEvent.click(copyProofBtn);

    await waitFor(() => {
      expect(copyProofBtn).toHaveTextContent("Copied Proof");
    });

    expect(copyProofBtn.className).toContain("bg-emerald-50");
    expect(copyProofBtn.className).toContain("dark:bg-[#0d241b]");
    expect(copyProofBtn.className).toContain("dark:text-emerald-200");
    expect(copyProofBtn.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
  });

  it("13. renders fully covered spend-payback-summary-pro-20 & ultra-200 badges with solid dark:bg-[#0d241b]", async () => {
    renderSpendBoardWithCards([
      makeSignalCard({
        id: 21113,
        ticker: "NVDA",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 500_000,
        llm_completion_tokens: 120_000,
      }),
    ]);

    const ledgerTab = await screen.findByTestId("spend-tab-ledger");
    fireEvent.click(ledgerTab);

    const proTier = await screen.findByTestId("spend-payback-pro-20");
    const ultraTier = screen.getByTestId("spend-payback-ultra-200");
    expect(proTier).toHaveAttribute("data-covered", "true");
    expect(ultraTier).toHaveAttribute("data-covered", "true");

    const proSummary = screen.getByTestId("spend-payback-summary-pro-20");
    const ultraSummary = screen.getByTestId("spend-payback-summary-ultra-200");

    for (const badge of [proSummary, ultraSummary]) {
      expect(badge.className).toContain("bg-emerald-50");
      expect(badge.className).toContain("dark:bg-[#0d241b]");
      expect(badge.className).toContain("dark:text-emerald-200");
      expect(badge.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
    }
  });

  it("14. renders mixed covered (dark:bg-[#0d241b]) & partial (dark:bg-[#241d0c]) payback pills with clean savings card DOM", async () => {
    // 60k prompt + 15k completion @ GPT-4o => $0.30/run * 120/mo = $36/mo
    // Covers Pro ($20/mo) fully, covers 18% of Ultra ($200/mo) partially.
    renderSpendBoardWithCards([
      makeSignalCard({
        id: 21114,
        ticker: "NVDA",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 60_000,
        llm_completion_tokens: 15_000,
      }),
    ]);

    const ledgerTab = await screen.findByTestId("spend-tab-ledger");
    fireEvent.click(ledgerTab);

    const savingsCard = await screen.findByTestId("spend-ollama-savings-card");
    const proTier = within(savingsCard).getByTestId("spend-payback-pro-20");
    const ultraTier = within(savingsCard).getByTestId("spend-payback-ultra-200");
    expect(proTier).toHaveAttribute("data-covered", "true");
    expect(ultraTier).toHaveAttribute("data-covered", "false");

    const proSummary = within(savingsCard).getByTestId(
      "spend-payback-summary-pro-20",
    );
    const ultraSummary = within(savingsCard).getByTestId(
      "spend-payback-summary-ultra-200",
    );

    expect(proSummary.className).toContain("dark:bg-[#0d241b]");
    expect(ultraSummary.className).toContain("dark:bg-[#241d0c]");
    assertDomSolidDarkAndClean(savingsCard);
  });
});

// ── 4. TickerBoard Overnight Running Pill Behavioral RTL Tests (2 tests) ─────

describe("TickerBoard solid dark Overnight running badge", () => {
  it("15. renders ticker-board-overnight-running-pill with solid bg-emerald-50 + dark:bg-[#0d241b] on US ticker (NVDA)", async () => {
    overnightControl.status = makeOvernightStatus({
      running: true,
      mode: "loop",
      tickers: ["NVDA", "MSFT"],
      currentTicker: "NVDA",
      currentIndex: 0,
      cycle: 1,
      completedRuns: 3,
    });

    renderTickerBoardHarness({
      initialTicker: "NVDA",
      cardsByTicker: { NVDA: [makeSignalCard({ ticker: "NVDA" })] },
    });

    const section = await screen.findByTestId("ticker-board-overnight-section");
    const runningPill = within(section).getByTestId(
      "ticker-board-overnight-running-pill",
    );

    expect(runningPill).toHaveTextContent("Running");
    expect(runningPill.className).toContain("bg-emerald-50");
    expect(runningPill.className).toContain("dark:bg-[#0d241b]");
    expect(runningPill.className).toContain("dark:text-emerald-300");
    expect(runningPill.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
  });

  it("16. renders ticker-board-overnight-running-pill with solid dark:bg-[#0d241b] on HKEX ticker (0700.HK) and clean DOM", async () => {
    window.history.replaceState({}, "", "/tickers?ticker=0700.HK");
    overnightControl.status = makeOvernightStatus({
      running: true,
      mode: "loop",
      tickers: ["0700.HK", "9988.HK"],
      currentTicker: "0700.HK",
      currentIndex: 0,
      cycle: 1,
      completedRuns: 2,
    });

    renderTickerBoardHarness({
      initialTicker: "0700.HK",
      cardsByTicker: {
        "0700.HK": [
          makeSignalCard({
            id: 21116,
            ticker: "0700.HK",
            price_snapshot: [
              {
                ticker: "0700.HK",
                currency: "HKD",
                price: 392.4,
                change_1d_pct: 1.2,
                change_1w_pct: 2.8,
                volume: 18_000_000,
                market_cap: 3_600_000_000_000,
                pe_ratio: 19.5,
              },
            ],
            technical_snapshot: [
              {
                ticker: "0700.HK",
                current_price: 392.4,
                trend: "bullish",
                rsi_14: 54.0,
                macd_signal: "bullish",
                sma_20: 386.0,
                sma_50: 374.0,
                support_level: 365.0,
                resistance_level: 412.0,
              },
            ],
          }),
        ],
      },
    });

    const section = await screen.findByTestId("ticker-board-overnight-section");
    const runningPill = within(section).getByTestId(
      "ticker-board-overnight-running-pill",
    );

    expect(runningPill).toHaveTextContent("Running");
    expect(runningPill.className).toContain("dark:bg-[#0d241b]");
    expect(runningPill.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
    assertDomSolidDarkAndClean(section);
  });
});

// ── 5. WhatIfPriceSimulator Behavioral RTL Tests (4 tests) ───────────────────

describe("WhatIfPriceSimulator solid dark Alert Armed & Copied buttons", () => {
  it("17. transitions what-if-arm-alert-btn from brushed-gold to solid bg-emerald-50 + dark:bg-[#0d241b] when armed (US NVDA)", () => {
    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={50}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const armBtn = screen.getByTestId("what-if-arm-alert-btn");
    expect(armBtn).toHaveAttribute("data-armed", "false");
    expect(armBtn.className).toContain("dark:bg-[#241d0c]");

    fireEvent.click(armBtn);

    expect(armBtn).toHaveAttribute("data-armed", "true");
    expect(armBtn).toHaveTextContent("Alert Armed");
    expect(armBtn.className).toContain("bg-emerald-50");
    expect(armBtn.className).toContain("dark:bg-[#0d241b]");
    expect(armBtn.className).toContain("dark:text-emerald-300");
    expect(armBtn.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
  });

  it("18. transitions what-if-copy-btn to solid bg-emerald-50 + dark:bg-[#0d241b] when copied (US NVDA)", async () => {
    render(
      <WhatIfPriceSimulator
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        shares={50}
        direction="LONG"
        accountSize={25_000}
      />,
    );

    const copyBtn = screen.getByTestId("what-if-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy What-If");

    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(copyBtn).toHaveTextContent("Copied");
    });

    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("dark:bg-[#0d241b]");
    expect(copyBtn.className).toContain("dark:text-emerald-300");
    expect(copyBtn.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
  });

  it("19. preserves solid dark:bg-[#0d241b] on HKEX (0700.HK, HK$ board lots) Alert Armed & Copied buttons", async () => {
    render(
      <WhatIfPriceSimulator
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={390}
        stopPrice={370}
        shares={200}
        direction="LONG"
        accountSize={200_000}
        boardLotSize={100}
        boardLots={2}
      />,
    );

    const armBtn = screen.getByTestId("what-if-arm-alert-btn");
    const copyBtn = screen.getByTestId("what-if-copy-btn");

    fireEvent.click(armBtn);
    expect(armBtn).toHaveAttribute("data-armed", "true");
    expect(armBtn.className).toContain("dark:bg-[#0d241b]");
    expect(armBtn.className).not.toMatch(TRANSLUCENT_DARK_950_RE);

    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(copyBtn).toHaveTextContent("Copied");
    });
    expect(copyBtn.className).toContain("dark:bg-[#0d241b]");
    expect(copyBtn.className).not.toMatch(TRANSLUCENT_DARK_950_RE);
  });

  it("20. enforces zero translucent dark, zero glass/blur, and zero nested interactive controls on SHORT setup (TSLA)", async () => {
    render(
      <WhatIfPriceSimulator
        ticker="TSLA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={210}
        shares={50}
        direction="SHORT"
        accountSize={25_000}
      />,
    );

    const armBtn = screen.getByTestId("what-if-arm-alert-btn");
    const copyBtn = screen.getByTestId("what-if-copy-btn");

    fireEvent.click(armBtn);
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(copyBtn).toHaveTextContent("Copied");
    });

    expect(armBtn.className).toContain("dark:bg-[#0d241b]");
    expect(copyBtn.className).toContain("dark:bg-[#0d241b]");
    assertDomSolidDarkAndClean(screen.getByTestId("what-if-price-simulator"));
  });
});
