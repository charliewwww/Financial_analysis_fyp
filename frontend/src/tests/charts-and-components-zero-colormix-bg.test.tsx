/**
 * Cycle 214 — Track 214B (`275th` Vitest Suite, 20 focused tests):
 * Final Zero `color-mix` Background Wash Sweep (`PerformanceCharts`,
 * `IntuitionSignals`, `TickerBoard`, `FactorAngleMatrix`) + Permanent Recursive
 * CI Guard across 100% of `frontend/src/components/**`:
 *
 * - Block 1: Static Source Hygiene & Permanent Recursive CI Guards (6 tests):
 *   1. Zero single-line or multiline `background` / `backgroundColor` / `barBackground`
 *      `color-mix` washes and zero `bg-[color-mix` across all 4 owned components.
 *   2. Zero `.al-glass` and zero `backdrop-blur` across all 4 owned components.
 *   3. Zero translucent `/10`, `/15`, `/20` Tailwind opacity utilities and zero
 *      `dark:bg-*-950/` across all 4 owned components.
 *   4. Zero private host paths (`C:\Users`, `/Users/`, `/home/`) and zero double
 *      checkmarks across all 4 owned components.
 *   5. Permanent recursive CI guard across ALL `.tsx` files in `frontend/src/components/`
 *      (comment-stripped) enforcing `0` `background.*color-mix` occurrences.
 *   6. Permanent recursive CI guard across ALL `.tsx` files in `frontend/src/components/`
 *      (comment-stripped) enforcing `0` `bg-[color-mix` occurrences.
 * - Block 2: `PerformanceCharts` Behavioral RTL Tests (5 tests):
 *   7. `BaselineComparisonChart` renders solid opaque bar colors
 *      (`var(--al-on-surface-muted)`, `var(--al-amber-bold)`, `var(--al-sector-ai)`).
 *   8. `EquityCurveChart` active capital pills use solid brushed-gold
 *      `bg-[#fef9eb] dark:bg-[#241d0c]` in US & HKEX modes with zero `color-mix` bg.
 *   9. `EquityCurveChart` 1-click `Copy Curve` copies Markdown, flips to solid emerald
 *      single-SVG `Copied` (zero literal `✓`, `print:hidden`), and resets after 2000ms.
 *  10. `EquityCurveChart` `Hide $` privacy mask styles in solid brushed-gold and masks
 *      DOM balance, floating readout, SVG Y-ticks, and Markdown across US & HKEX.
 *  11. `OutcomeStreakRibbon` `streak-filter-badge` uses solid `bg-[#fef9eb] dark:bg-[#241d0c]`.
 * - Block 3: `IntuitionSignals` Behavioral RTL Tests (3 tests):
 *  12. `CatalystRiskBalance` top `1.5px` accent hairlines render solid `var(--al-bullish)`
 *      and `var(--al-bearish)` with zero `color-mix` backgrounds.
 *  13. `PriceLevelRuler` (US `NVDA`) renders solid opaque `price-ruler-trend-zone`,
 *      `price-ruler-risk-zone`, and `price-ruler-52w-range` segments with zero `color-mix`.
 *  14. `PriceLevelRuler` (HKEX `0700.HK`) renders `HK$` levels with solid opaque segments
 *      and zero `color-mix` backgrounds / zero `.al-glass` / zero `backdrop-blur`.
 * - Block 4: `FactorAngleMatrix` Behavioral RTL Tests (3 tests):
 *  15. `FactorAngleMatrix` split tension tile (`factor-matrix-tension-strip`) uses solid
 *      brushed-gold `bg-[#fef9eb] dark:bg-[#241d0c]` with zero `background` `color-mix`.
 *  16. `FactorAngleMatrix` aligned & caution modes switch to solid `bg-[var(--al-surface-elevated)]`
 *      and all 6 progress bar fills use solid opaque CSS tokens (`var(--al-gold)`,
 *      `var(--al-on-surface)`, `var(--al-on-surface-muted)`).
 *  17. `FactorAngleMatrix` HKEX `0700.HK` split tension tile renders solid brushed-gold
 *      and dispatches `OPEN_EVIDENCE_CHAT_EVENT` on debate click.
 * - Block 5: `TickerBoard` Behavioral RTL Tests (3 tests):
 *  18. `BoardControlPanel` `Model (next run)` card uses solid opaque
 *      `border-2 border-[var(--al-gold)] bg-[#fef9eb] dark:bg-[#241d0c]` and updates model.
 *  19. `TickerBoard` Decision Hero (`Executive Tear Sheet`, `What changed`,
 *      `CatalystRiskBalance`, and `Recommendation` gate card) renders solid opaque surfaces
 *      with zero `color-mix` background washes.
 *  20. `TickerBoard` HKEX `0700.HK` parity & full live DOM hygiene (zero `background.*color-mix`,
 *      zero `.al-glass`, zero `backdrop-blur`, zero nested interactive controls).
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
  FactorAngleMatrix,
  type FactorAngleMatrixProps,
} from "@/components/FactorAngleMatrix";
import {
  CatalystRiskBalance,
  PriceLevelRuler,
} from "@/components/IntuitionSignals";
import {
  BaselineComparisonChart,
  buildEquityCurveMarkdown,
  EquityCurveChart,
  OutcomeStreakRibbon,
} from "@/components/PerformanceCharts";
import {
  clearTickerHeroCatalystCache,
  clearTickerHeroQuoteCache,
  TickerBoard,
} from "@/components/TickerBoard";
import { clearPlannerCatalystCache } from "@/components/TradeDisciplinePlanner";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import type { PerformanceCall } from "@/lib/api";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type {
  AgentSummary,
  PipelineHealthResponse,
  PipelineRun,
  SignalCard,
} from "@/types/api";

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
  useRouter: () => ({ push: vi.fn() }),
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

const SRC_ROOT = path.resolve(__dirname, "..");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const OWNED_COMPONENT_FILES = [
  "PerformanceCharts.tsx",
  "IntuitionSignals.tsx",
  "TickerBoard.tsx",
  "FactorAngleMatrix.tsx",
] as const;

const COLOR_MIX_BG_LINE_RE = /background[^\n]*color-mix/i;
const COLOR_MIX_BG_MULTILINE_RE =
  /(?:background(?:Color)?|barBackground)\s*:\s*(?:[^,;{}]*?\n)?[^,;{}]*?color-mix/i;
const COLOR_MIX_TW_BG_RE = /bg-\[color-mix/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`);
const TRANSLUCENT_SLASH_OPACITY_RE =
  /(?:bg|border|text|ring|from|to|via)-[a-z0-9-]+\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /dark:bg-[a-z]+-950\//;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

function collectTsxFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsxFilesRecursive(fullPath));
    } else if (entry.isFile() && /\.tsx$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanFilesLineByLine(
  files: readonly string[],
  pattern: RegExp,
): string[] {
  const violations: string[] = [];
  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const stripped = stripTsxCommentsPreserveLines(raw);
    const lines = stripped.split(/\r?\n/);
    const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
    for (let idx = 0; idx < lines.length; idx += 1) {
      const line = lines[idx] ?? "";
      if (pattern.test(line)) {
        violations.push(`${relPath}:${idx + 1}: ${line.trim()}`);
      }
    }
  }
  return violations;
}

function assertZeroColorMixBgInDom(root: HTMLElement): void {
  const elements = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of elements) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(/background[^;]*color-mix/i);
    const cls = typeof el.className === "string" ? el.className : "";
    expect(cls).not.toMatch(/bg-\[color-mix/i);
  }
}

const SAMPLE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Momentum lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Value lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Risk lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeFactorCards(options?: {
  ticker?: string;
  currency?: string;
  spot?: number;
  peRatio?: number;
  mode?: "split" | "aligned" | "caution";
}): SignalCard[] {
  const ticker = options?.ticker ?? "NVDA";
  const currency = options?.currency ?? (ticker.endsWith(".HK") ? "HKD" : "USD");
  const spot = options?.spot ?? (ticker.endsWith(".HK") ? 388.4 : 196.4);
  const peRatio = options?.peRatio ?? 31.4;
  const mode = options?.mode ?? "split";
  const isHk = ticker.endsWith(".HK");

  const sharedSources = [
    {
      id: "src-1",
      url: isHk
        ? "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf"
        : "https://www.sec.gov/edgar/browse/?ticker=NVDA",
      title: isHk ? "0700.HK HKEX Interim Results" : "NVDA Form 10-Q (SEC EDGAR)",
      domain: isHk ? "hkexnews.hk" : "sec.gov",
      source_type: isHk ? "hkex_filing" : "sec_filing",
      section_path: "MD&A",
      page_number: 12,
      retrieval_method: "page_index",
      verified: true,
    },
    {
      id: "src-2",
      url: "https://www.reuters.com/technology/desk-check",
      title: `${ticker} supply chain update`,
      domain: "reuters.com",
      source_type: "web_news",
      retrieval_method: "hybrid_rrf",
      verified: true,
    },
  ];

  const priceSnapshot = [
    {
      ticker,
      price: spot,
      pe_ratio: peRatio,
      market_cap: isHk ? 3.6e12 : 4.82e12,
      currency,
    },
  ];
  const techSnapshot = [
    {
      ticker,
      current_price: spot,
      sma_20: Number((spot * 0.99).toFixed(2)),
      sma_50: Number((spot * 0.97).toFixed(2)),
      support_level: Number((spot * 0.95).toFixed(2)),
      resistance_level: Number((spot * 1.07).toFixed(2)),
      rsi_14: 55.1,
    },
  ];

  const sig = (agentId: number): "BULLISH" | "BEARISH" | "NEUTRAL" => {
    if (mode === "aligned") return "BULLISH";
    if (mode === "caution") return "BEARISH";
    if (agentId === 1 || agentId === 2) return "BULLISH";
    if (agentId === 3) return "NEUTRAL";
    return "BEARISH";
  };

  const conv = (agentId: number): number => {
    if (mode === "aligned") return 5;
    if (mode === "caution") return 4;
    if (agentId === 1) return 5;
    if (agentId === 2) return 4;
    return 3;
  };

  return [1, 2, 3, 4].map((agentId) => ({
    id: 500 + agentId,
    ticker,
    run_id: `run-${agentId}`,
    agent_id: agentId,
    signal: sig(agentId),
    conviction: conv(agentId),
    one_line: `${ticker} desk read #${agentId} backed by verified disclosures.`,
    key_catalyst: "Data-center rack deliveries accelerating ahead of guidance.",
    key_risk: `Close below ${isHk ? "HK$365.00" : "$186.00"} invalidates setup.`,
    confidence: 0.91,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact:
      agentId === 1
        ? [{ ticker: "TSM", direction: "▲", reason: "Packaging utilization" }]
        : [],
    sources: sharedSources,
    numerical_claims: [
      { claim: `Spot ${spot.toFixed(2)}`, verified: true, source: "Market Feed" },
    ],
    sector_context: isHk ? "HK Tech" : "AI Semiconductors",
    price_snapshot: priceSnapshot,
    technical_snapshot: techSnapshot,
    created_at: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    status: "active",
  }));
}

function buildFactorProps(
  overrides: Partial<FactorAngleMatrixProps> = {},
): FactorAngleMatrixProps {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.endsWith(".HK");
  const spot = isHk ? 388.4 : 196.4;
  return {
    ticker,
    cards: makeFactorCards({ ticker }),
    agents: SAMPLE_AGENTS,
    priceLevels: {
      currency: isHk ? "HKD" : "USD",
      spotPrice: spot,
      sma20: Number((spot * 0.99).toFixed(2)),
      sma50: Number((spot * 0.97).toFixed(2)),
      supportPrice: Number((spot * 0.95).toFixed(2)),
      resistancePrice: Number((spot * 1.07).toFixed(2)),
      invalidationPrice: Number((spot * 0.94).toFixed(2)),
      week52Low: null,
      week52High: null,
    },
    priceRow: {
      ticker,
      price: spot,
      pe_ratio: isHk ? 17.2 : 31.4,
      currency: isHk ? "HKD" : "USD",
    },
    technicalRow: {
      ticker,
      current_price: spot,
      sma_20: Number((spot * 0.99).toFixed(2)),
      sma_50: Number((spot * 0.97).toFixed(2)),
      support_level: Number((spot * 0.95).toFixed(2)),
      resistance_level: Number((spot * 1.07).toFixed(2)),
      rsi_14: 55.1,
    },
    currencyPrefix: isHk ? "HK$" : "$",
    ...overrides,
  };
}

function makePerfCall(overrides: Partial<PerformanceCall> = {}): PerformanceCall {
  return {
    id: 1,
    source: "house",
    ticker: "NVDA",
    agent_name: "Supply Chain Analyst",
    direction: "BULLISH",
    conviction: 4,
    change_pct: 4.3,
    excess_return_pct: 2.1,
    correct: true,
    created_at: "2026-12-11",
    signal_card_id: 42,
    market: "us",
    ...overrides,
  };
}

function makePipelineRun(overrides: Partial<PipelineRun> = {}): PipelineRun {
  return {
    run_id: "run-live-1",
    ticker: "NVDA",
    sector_id: "us_technology",
    status: "completed",
    current_node: "done",
    error: null,
    created_at: new Date(Date.now() - 10 * 60_000).toISOString(),
    started_at: new Date(Date.now() - 9 * 60_000).toISOString(),
    finished_at: new Date(Date.now() - 8 * 60_000).toISOString(),
    signal_card_id: 501,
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
    latency_ms: 21,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

let activeQueryClients: QueryClient[] = [];

function setupTickerBoardMocks(options?: {
  ticker?: string;
  role?: "user" | "admin";
}) {
  const ticker = options?.ticker ?? "NVDA";
  const cards = makeFactorCards({ ticker, mode: "aligned" });

  apiControl.fetchMe.mockResolvedValue({
    id: 1,
    email: "desk@fund.io",
    username: "DeskLead",
    saved_sectors: [],
    preferences: {},
    role: options?.role ?? "user",
    status: "active",
    picture: null,
    last_login_at: null,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  });
  apiControl.fetchAgents.mockResolvedValue(SAMPLE_AGENTS);
  apiControl.fetchSignals.mockResolvedValue({
    items: cards,
    total: cards.length,
    page: 1,
    page_size: 50,
  });
  apiControl.fetchSignalCard.mockResolvedValue(cards[0]);
  apiControl.fetchRuns.mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 8,
  });
  apiControl.fetchRun.mockResolvedValue(makePipelineRun({ ticker }));
  apiControl.fetchWatchlist.mockResolvedValue([]);
  apiControl.fetchMarkets.mockResolvedValue([]);
  apiControl.fetchMarketCatalysts.mockResolvedValue({
    as_of: "2026-12-25T09:00:00Z",
    items: [],
  });
  apiControl.fetchMarketFx.mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    as_of: "2026-12-25T09:00:00Z",
  });
  apiControl.fetchMarketRegime.mockResolvedValue({
    market: ticker.endsWith(".HK") ? "hk" : "us",
    regime: "risk_on",
    label: "Constructive Risk-On",
    summary: "Breadth remains supportive.",
    as_of: "2026-12-25T09:00:00Z",
  });
  apiControl.fetchMarketQuotes.mockResolvedValue({
    market: {
      id: ticker.endsWith(".HK") ? "hk" : "us",
      name: ticker.endsWith(".HK") ? "Hong Kong" : "United States",
      currency: ticker.endsWith(".HK") ? "HKD" : "USD",
    },
    scanned_at: 1766656800,
    count: 0,
    rows: [],
  });
  apiControl.fetchModelCatalog.mockResolvedValue({
    default: "Qwen 3.5 9B (Local)",
    options: [
      { id: "ollama/qwen3.5:9b", label: "Qwen 3.5 9B (Local)", provider: "ollama" },
      { id: "anthropic/claude-sonnet-4-6", label: "Claude Sonnet 4.6", provider: "anthropic" },
    ],
  });
  apiControl.fetchVectorDbStats.mockResolvedValue({
    news_articles: 420,
    total_docs: 1280,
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
  apiControl.fetchChiefVerdict.mockRejectedValue(
    new Error("Chief strategist provider timed out"),
  );
}

function renderTickerBoard(initialTicker = "NVDA") {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeQueryClients.push(qc);
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <OvernightProvider>
          <TickerBoard initialTicker={initialTicker} />
        </OvernightProvider>
      </MarketProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  window.history.replaceState({}, "", "/tickers?ticker=NVDA");
  setupTickerBoardMocks({ ticker: "NVDA" });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeQueryClients) {
    qc.clear();
  }
  activeQueryClients = [];
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  vi.restoreAllMocks();
});

// ── Block 1: Static Source Hygiene & Permanent Recursive CI Guards (6 tests) ──

describe("Static Source Hygiene & Permanent Recursive CI Guards", () => {
  const ownedPaths = OWNED_COMPONENT_FILES.map((file) =>
    path.join(COMPONENTS_ROOT, file),
  );

  it("1. enforces ZERO single-line or multiline background color-mix washes and ZERO bg-[color-mix across all 4 owned components", () => {
    expect(scanFilesLineByLine(ownedPaths, COLOR_MIX_BG_LINE_RE)).toEqual([]);
    expect(scanFilesLineByLine(ownedPaths, COLOR_MIX_TW_BG_RE)).toEqual([]);

    for (const filePath of ownedPaths) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      expect(
        stripped,
        `${path.basename(filePath)} must not contain multiline background color-mix`,
      ).not.toMatch(COLOR_MIX_BG_MULTILINE_RE);
    }
  });

  it("2. enforces ZERO .al-glass and ZERO backdrop-blur across all 4 owned components", () => {
    expect(scanFilesLineByLine(ownedPaths, AL_GLASS_RE)).toEqual([]);
    expect(scanFilesLineByLine(ownedPaths, BACKDROP_BLUR_RE)).toEqual([]);
  });

  it("3. enforces ZERO translucent /10, /15, /20 Tailwind opacity classes and ZERO dark:bg-*-950/ across all 4 owned components", () => {
    expect(
      scanFilesLineByLine(ownedPaths, TRANSLUCENT_SLASH_OPACITY_RE),
    ).toEqual([]);
    expect(scanFilesLineByLine(ownedPaths, DARK_950_TRANSLUCENT_RE)).toEqual(
      [],
    );
  });

  it("4. enforces ZERO private host paths and ZERO double checkmarks across all 4 owned components", () => {
    for (const filePath of ownedPaths) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name} must not leak Windows user path`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${name} must not leak macOS user path`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(raw, `${name} must not leak Linux home path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(raw, `${name} must not leak private handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${name} must not contain double checkmarks`).not.toContain(
        DOUBLE_CHECK,
      );
    }
  });

  it("5. permanent recursive CI guard: enforces ZERO background.*color-mix across ALL .tsx files in frontend/src/components/", () => {
    const allComponentFiles = collectTsxFilesRecursive(COMPONENTS_ROOT);
    expect(allComponentFiles.length).toBeGreaterThanOrEqual(80);
    expect(
      scanFilesLineByLine(allComponentFiles, COLOR_MIX_BG_LINE_RE),
    ).toEqual([]);
  });

  it("6. permanent recursive CI guard: enforces ZERO bg-[color-mix across ALL .tsx files in frontend/src/components/", () => {
    const allComponentFiles = collectTsxFilesRecursive(COMPONENTS_ROOT);
    expect(allComponentFiles.length).toBeGreaterThanOrEqual(80);
    expect(
      scanFilesLineByLine(allComponentFiles, COLOR_MIX_TW_BG_RE),
    ).toEqual([]);
  });
});

// ── Block 2: PerformanceCharts Behavioral RTL Tests (5 tests) ─────────────────

describe("PerformanceCharts Solid Opaque Bars, Copy Curve & Hide $", () => {
  const risingPoints = [
    { date: null, equity: 1.0 },
    { date: "2026-12-04", equity: 1.032 },
    { date: "2026-12-11", equity: 1.084 },
  ];

  it("7. renders solid opaque baseline bar fills (var(--al-on-surface-muted), var(--al-amber-bold), var(--al-sector-ai)) with zero color-mix", () => {
    const { container } = render(
      <BaselineComparisonChart
        activeHitRate={0.75}
        overallHitRate={0.68}
        wilsonLow={0.58}
        wilsonHigh={0.87}
        baselines={{ coin_flip: 0.5, always_up: 0.56, momentum: 0.52 }}
        significant
        meaningful
      />,
    );

    const coinFlipMeter = screen.getByRole("meter", { name: "Coin Flip (50%)" });
    const alwaysBullishMeter = screen.getByRole("meter", {
      name: "Always-Bullish",
    });
    const momentumMeter = screen.getByRole("meter", {
      name: "Prior-1W Momentum",
    });

    const coinBar = coinFlipMeter.firstElementChild as HTMLElement;
    const bullishBar = alwaysBullishMeter.firstElementChild as HTMLElement;
    const momentumBar = momentumMeter.firstElementChild as HTMLElement;

    expect(coinBar.style.background).toBe("var(--al-on-surface-muted)");
    expect(bullishBar.style.background).toBe("var(--al-amber-bold)");
    expect(momentumBar.style.background).toBe("var(--al-sector-ai)");
    assertZeroColorMixBgInDom(container);
  });

  it("8. renders solid brushed-gold bg-[#fef9eb] dark:bg-[#241d0c] on active EquityCurveChart capital pills in US and HKEX modes", () => {
    const { container, rerender } = render(
      <EquityCurveChart points={risingPoints} maxDrawdownPct={2.4} market="us" />,
    );

    const multBtn = screen.getByTestId("equity-capital-multiplier");
    const btn10k = screen.getByTestId("equity-capital-10000");

    expect(multBtn.className).toContain("bg-[#fef9eb]");
    expect(multBtn.className).toContain("dark:bg-[#241d0c]");
    expect(multBtn.getAttribute("style") ?? "").not.toMatch(/background/i);
    expect(btn10k.className).not.toContain("bg-[#fef9eb]");

    fireEvent.click(btn10k);
    expect(btn10k.className).toContain("bg-[#fef9eb]");
    expect(btn10k.className).toContain("dark:bg-[#241d0c]");
    expect(multBtn.className).not.toContain("bg-[#fef9eb]");
    assertZeroColorMixBgInDom(container);

    rerender(
      <EquityCurveChart points={risingPoints} maxDrawdownPct={2.4} market="hk" />,
    );
    const btn100k = screen.getByTestId("equity-capital-100000");
    fireEvent.click(btn100k);
    expect(btn100k.className).toContain("bg-[#fef9eb]");
    expect(btn100k.className).toContain("dark:bg-[#241d0c]");
    assertZeroColorMixBgInDom(container);
  });

  it("9. executes 1-click Copy Curve with solid emerald single-SVG confirmation, zero literal ✓, print:hidden, and 2000ms reset", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <EquityCurveChart points={risingPoints} maxDrawdownPct={2.4} market="us" />,
    );
    const copyBtn = screen.getByTestId("equity-copy-curve-btn");
    expect(copyBtn).toHaveClass("print:hidden");

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledWith(
      buildEquityCurveMarkdown(risingPoints, {
        maxDrawdownPct: 2.4,
        startingCapital: null,
        market: "us",
        hideMoney: false,
      }),
    );
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(copyBtn.textContent?.trim()).toBe("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("border-emerald-600");
    expect(copyBtn.className).toContain("text-white");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn.textContent?.trim()).toBe("Copy Curve");
  });

  it("10. activates Hide $ solid brushed-gold privacy mask with zero $ or HK$ leaks in DOM, SVG, and copied Markdown", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { rerender } = render(
      <EquityCurveChart points={risingPoints} maxDrawdownPct={2.4} market="us" />,
    );
    fireEvent.click(screen.getByTestId("equity-capital-10000"));
    const privacyBtn = screen.getByTestId("equity-privacy-toggle-btn");
    fireEvent.click(privacyBtn);

    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn.className).toContain("border-[var(--al-gold)]");
    expect(privacyBtn.className).toContain("bg-[#fef9eb]");
    expect(privacyBtn.className).toContain("dark:bg-[#241d0c]");
    expect(screen.getByTestId("equity-paper-balance")).toHaveTextContent(
      "•••• (+8.4%)",
    );
    expect(screen.getByRole("img").textContent ?? "").not.toMatch(/HK\$|\$/);

    await act(async () => {
      fireEvent.click(screen.getByTestId("equity-copy-curve-btn"));
      await Promise.resolve();
    });
    expect(String(copySpy.mock.calls[0]?.[0] ?? "")).not.toMatch(/HK\$|\$/);

    rerender(
      <EquityCurveChart points={risingPoints} maxDrawdownPct={2.4} market="hk" />,
    );
    fireEvent.click(screen.getByTestId("equity-capital-100000"));
    expect(screen.getByTestId("equity-paper-balance")).toHaveTextContent(
      "•••• (+8.4%)",
    );
    expect(screen.getByTestId("equity-paper-balance").textContent).not.toMatch(
      /HK\$|\$/,
    );
  });

  it("11. renders OutcomeStreakRibbon active filter badge with solid brushed-gold surface and zero color-mix background", () => {
    const { container } = render(
      <OutcomeStreakRibbon
        calls={[
          makePerfCall({ id: 10, ticker: "NVDA", correct: true }),
          makePerfCall({ id: 11, ticker: "MSFT", correct: false }),
        ]}
        activeFilterLabel="Supply Chain"
      />,
    );

    const badge = screen.getByTestId("streak-filter-badge");
    expect(badge).toHaveTextContent("Supply Chain");
    expect(badge.className).toContain("bg-[#fef9eb]");
    expect(badge.className).toContain("dark:bg-[#241d0c]");
    assertZeroColorMixBgInDom(container);
  });
});

// ── Block 3: IntuitionSignals Behavioral RTL Tests (3 tests) ──────────────────

describe("IntuitionSignals Solid Catalyst Accents & Price-Level Ruler Segments", () => {
  it("12. renders CatalystRiskBalance top 1.5px accent hairlines with solid var(--al-bullish) and var(--al-bearish) and zero color-mix", () => {
    const { container } = render(
      <CatalystRiskBalance
        catalyst="Hyperscaler CoWoS-L bookings stepped up 18% QoQ."
        risk="Daily close below $184.00 breaks rising channel."
      />,
    );

    const articles = container.querySelectorAll("article");
    expect(articles).toHaveLength(2);

    const catalystHairline = articles[0]?.querySelector(
      'span[aria-hidden="true"]',
    ) as HTMLElement;
    const riskHairline = articles[1]?.querySelector(
      'span[aria-hidden="true"]',
    ) as HTMLElement;

    expect(catalystHairline.style.backgroundColor).toBe("var(--al-bullish)");
    expect(riskHairline.style.backgroundColor).toBe("var(--al-bearish)");
    assertZeroColorMixBgInDom(container);
  });

  it("13. renders PriceLevelRuler (US NVDA) with solid opaque trend zone, risk zone, and 52-week range segments and zero color-mix", () => {
    const { container } = render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        sma50={192.1}
        invalidationPrice={186.34}
        supportPrice={184.0}
        resistancePrice={212.5}
        week52Low={118.0}
        week52High={218.0}
        signal="BULLISH"
      />,
    );

    const trendZone = screen.getByTestId("price-ruler-trend-zone");
    const riskZone = screen.getByTestId("price-ruler-risk-zone");
    const range52w = screen.getByTestId("price-ruler-52w-range");

    expect(trendZone.style.backgroundColor).toBe("var(--al-outline)");
    expect(riskZone.className).toContain("bg-rose-200");
    expect(riskZone.className).toContain("dark:bg-[#5c232d]");
    expect(riskZone.getAttribute("style") ?? "").not.toMatch(/background/i);

    const rangeFill = range52w.querySelector(
      'div[role="presentation"] > div',
    ) as HTMLElement;
    expect(rangeFill.className).toContain("bg-[#e5cf8e]");
    expect(rangeFill.className).toContain("dark:bg-[#6b5317]");
    assertZeroColorMixBgInDom(container);
  });

  it("14. renders PriceLevelRuler for HKEX 0700.HK with HK$ formatting, solid opaque segments, and zero glass/blur/color-mix", () => {
    const { container } = render(
      <PriceLevelRuler
        ticker="0700.HK"
        currency="HKD"
        spotPrice={388.4}
        sma50={400.0}
        invalidationPrice={364.0}
        supportPrice={360.0}
        resistancePrice={422.0}
        week52Low={295.0}
        week52High={445.0}
        signal="BEARISH"
      />,
    );

    expect(screen.getAllByText("HK$388.40").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId("price-ruler-risk-zone").className).toContain(
      "bg-rose-200",
    );
    expect(screen.getByTestId("price-ruler-risk-zone").className).toContain(
      "dark:bg-[#5c232d]",
    );
    expect(container.innerHTML).not.toMatch(AL_GLASS_RE);
    expect(container.innerHTML).not.toMatch(BACKDROP_BLUR_RE);
    assertZeroColorMixBgInDom(container);
  });
});

// ── Block 4: FactorAngleMatrix Behavioral RTL Tests (3 tests) ─────────────────

describe("FactorAngleMatrix Solid Gold Tension Tile & Solid Progress Bars", () => {
  it("15. renders split tension tile with solid brushed-gold bg-[#fef9eb] dark:bg-[#241d0c] and zero background color-mix", () => {
    const { container } = render(<FactorAngleMatrix {...buildFactorProps()} />);

    const strip = screen.getByTestId("factor-matrix-tension-strip");
    expect(strip).toHaveAttribute("data-tension-mode", "split");
    expect(strip.className).toContain("bg-[#fef9eb]");
    expect(strip.className).toContain("dark:bg-[#241d0c]");
    expect(strip.className).toContain("min-w-0");
    expect(strip.className).toContain("max-w-full");
    expect(strip.getAttribute("style") ?? "").not.toMatch(/background/i);
    assertZeroColorMixBgInDom(container);
  });

  it("16. renders aligned and caution tension tiles on solid bg-[var(--al-surface-elevated)] and solid progress bar fills across all 6 axes", () => {
    const { container, rerender } = render(
      <FactorAngleMatrix
        {...buildFactorProps({
          cards: makeFactorCards({ ticker: "NVDA", mode: "aligned", peRatio: 22.0 }),
          priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 22.0, currency: "USD" },
        })}
      />,
    );

    const alignedStrip = screen.getByTestId("factor-matrix-tension-strip");
    expect(alignedStrip).toHaveAttribute("data-tension-mode", "aligned");
    expect(alignedStrip.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(alignedStrip.className).not.toContain("bg-[#fef9eb]");

    const progressBars = within(
      screen.getByTestId("factor-angle-matrix"),
    ).getAllByRole("progressbar");
    expect(progressBars).toHaveLength(6);
    const allowedBarFills = new Set([
      "var(--al-gold)",
      "var(--al-on-surface)",
      "var(--al-on-surface-muted)",
    ]);
    for (const bar of progressBars) {
      const fill = bar.firstElementChild as HTMLElement;
      expect(allowedBarFills.has(fill.style.backgroundColor)).toBe(true);
    }
    assertZeroColorMixBgInDom(container);

    rerender(
      <FactorAngleMatrix
        {...buildFactorProps({
          cards: makeFactorCards({ ticker: "NVDA", mode: "caution", peRatio: 54.0 }),
          priceRow: { ticker: "NVDA", price: 196.4, pe_ratio: 54.0, currency: "USD" },
        })}
      />,
    );
    const cautionStrip = screen.getByTestId("factor-matrix-tension-strip");
    expect(cautionStrip).toHaveAttribute("data-tension-mode", "caution");
    expect(cautionStrip.className).toContain("bg-[var(--al-surface-elevated)]");
    assertZeroColorMixBgInDom(container);
  });

  it("17. preserves HKEX 0700.HK solid brushed-gold split tension tile and Co-Pilot debate dispatch", () => {
    const { container } = render(
      <FactorAngleMatrix
        {...buildFactorProps({
          ticker: "0700.HK",
          cards: makeFactorCards({ ticker: "0700.HK", mode: "split" }),
        })}
      />,
    );

    const strip = screen.getByTestId("factor-matrix-tension-strip");
    expect(strip).toHaveAttribute("data-tension-mode", "split");
    expect(strip.className).toContain("bg-[#fef9eb]");
    expect(strip.className).toContain("dark:bg-[#241d0c]");
    assertZeroColorMixBgInDom(container);

    const dispatched: Array<OpenEvidenceChatDetail & { prompt?: string }> = [];
    const listener = (evt: Event) => {
      dispatched.push(
        (evt as CustomEvent<OpenEvidenceChatDetail & { prompt?: string }>)
          .detail,
      );
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    try {
      fireEvent.click(screen.getByTestId("factor-matrix-ask-debate-btn"));
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }

    expect(dispatched).toHaveLength(1);
    expect(dispatched[0]?.ticker).toBe("0700.HK");
  });
});

// ── Block 5: TickerBoard Behavioral RTL Tests (3 tests) ───────────────────────

describe("TickerBoard Solid Model Card, Decision Hero & Live DOM Hygiene", () => {
  it("18. renders BoardControlPanel Model (next run) card with solid border-2 border-[var(--al-gold)] bg-[#fef9eb] dark:bg-[#241d0c] and zero color-mix", async () => {
    setupTickerBoardMocks({ ticker: "NVDA", role: "admin" });
    renderTickerBoard("NVDA");

    const modelSelect = await screen.findByLabelText("Model for next run");
    const modelCard = modelSelect.parentElement as HTMLElement;

    expect(modelCard.className).toContain("border-2");
    expect(modelCard.className).toContain("border-[var(--al-gold)]");
    expect(modelCard.className).toContain("bg-[#fef9eb]");
    expect(modelCard.className).toContain("dark:bg-[#241d0c]");
    expect(modelCard.getAttribute("style") ?? "").toBe("");

    await waitFor(() => {
      expect(
        within(modelSelect).getByRole("option", { name: "Claude Sonnet 4.6" }),
      ).toBeInTheDocument();
    });

    fireEvent.change(modelSelect, {
      target: { value: "anthropic/claude-sonnet-4-6" },
    });
    expect((modelSelect as HTMLSelectElement).value).toBe(
      "anthropic/claude-sonnet-4-6",
    );
  });

  it("19. renders Decision Hero Executive Tear Sheet strip, What changed card, CatalystRiskBalance, and Recommendation gate card with solid opaque surfaces", async () => {
    const { container } = renderTickerBoard("NVDA");

    const tearSheetEyebrow = await screen.findByText("Executive Tear Sheet");
    const tearSheetBar = tearSheetEyebrow.closest("div.border-b") as HTMLElement;
    expect(tearSheetBar.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(tearSheetBar.getAttribute("style") ?? "").not.toMatch(/background/i);

    const whatChangedEyebrow = screen.getByText("What changed");
    const whatChangedCard = whatChangedEyebrow.closest(
      "div.rounded-xl",
    ) as HTMLElement;
    expect(whatChangedCard.className).toContain("bg-[#fef9eb]");
    expect(whatChangedCard.className).toContain("dark:bg-[#241d0c]");
    expect(whatChangedCard.getAttribute("style") ?? "").not.toMatch(
      /background/i,
    );

    const recHeading = screen.getByText(
      /Recommendation (?:unlocked|locked)/i,
    );
    const recCard = recHeading.closest("div.rounded-xl") as HTMLElement;
    const isSolidRecBg =
      (recCard.className.includes("bg-emerald-50") &&
        recCard.className.includes("dark:bg-[#0d241b]")) ||
      (recCard.className.includes("bg-amber-50") &&
        recCard.className.includes("dark:bg-[#241d0c]"));
    expect(isSolidRecBg).toBe(true);
    expect(recCard.getAttribute("style") ?? "").not.toMatch(/background/i);

    assertZeroColorMixBgInDom(container);
  });

  it("20. maintains HKEX 0700.HK parity and live DOM hygiene (zero background color-mix, zero glass/blur, zero nested interactive controls)", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");
    window.history.replaceState({}, "", "/tickers?ticker=0700.HK");
    setupTickerBoardMocks({ ticker: "0700.HK" });

    const { container } = renderTickerBoard("0700.HK");

    await screen.findByText("Executive Tear Sheet");
    expect(screen.getAllByText("0700.HK").length).toBeGreaterThanOrEqual(1);

    const modelSelect = screen.getByLabelText("Model for next run");
    const modelCard = modelSelect.parentElement as HTMLElement;
    expect(modelCard.className).toContain("border-2");
    expect(modelCard.className).toContain("border-[var(--al-gold)]");
    expect(modelCard.className).toContain("bg-[#fef9eb]");
    expect(modelCard.className).toContain("dark:bg-[#241d0c]");

    assertZeroColorMixBgInDom(container);
    expect(container.innerHTML).not.toMatch(AL_GLASS_RE);
    expect(container.innerHTML).not.toMatch(BACKDROP_BLUR_RE);
    expect(
      container.querySelector("a button, button a, a a, button button"),
    ).toBeNull();
  });
});
