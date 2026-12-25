/**
 * Cycle 231 — Track 231B (`322nd` Vitest Suite, EXACTLY `20` tests):
 * `TickerBoard` & `TickerComparePanel` Zero-Wash Solid Editorial Craft,
 * Crisp Solid Amber/Emerald/Rose/Gold Light & Dark Tokens, US + HKEX (`0700.HK`)
 * Parity, `tabular-nums`, Mobile Wrap Safety & Full 9-Layer CI Hygiene Fortress.
 *
 * - Block 1 — Static Zero-Wash & 9-Layer CI Hygiene Fortress Guards (4 tests):
 *   1. Enforces ALL 9 CI Hygiene Fortress layers AND strictly `0` translucent
 *      `bg-* /NN`, `border-* /NN`, `ring-* /NN`, `divide-* /NN`, `text-* /NN`,
 *      `.al-glass`, `backdrop-blur`, `backdrop-filter`, and `color-mix(` across
 *      BOTH `TickerBoard.tsx` and `TickerComparePanel.tsx` (with non-vacuous
 *      positive & negative fixtures).
 *   2. Verifies exact solid editorial amber catalyst/gap tokens and crisp solid
 *      emerald/rose/gold border & focus-ring tokens in BOTH components.
 *   3. Enforces `0` private host paths, `0` personal handles, and `0` duplicate
 *      checkmarks across `TickerBoard.tsx`, `TickerComparePanel.tsx`, and this suite.
 *   4. Verifies `tabular-nums`, mobile wrap safety (`min-w-0`, `max-w-full`,
 *      `break-words`), crisp `focus-visible:ring-[var(--al-gold)]`, and
 *      `al-print-hide` / `print:hidden` across BOTH components.
 *
 * - Block 2 — Behavioral & DOM Solid Craft Verification on `TickerBoard` (8 tests):
 *   5. US (`NVDA`) board render: workspace tabs, solid specialist trigger divider
 *      (`divide-[var(--al-outline)]`, `border-[var(--al-outline)]`,
 *      `bg-[var(--al-surface-elevated)]`), and `tabular-nums`.
 *   6. HKEX (`0700.HK`) board render: bilingual header, solid amber imminent
 *      earnings catalyst pill (`bg-amber-50 text-amber-800 border-amber-300
 *      hover:bg-amber-100 dark:bg-[#241d0c] dark:text-amber-200 dark:border-amber-700
 *      dark:hover:bg-[#322810]`) & solid amber `Gap +3.4%` pill.
 *   7. Specialist lane `Copy Card` & `Save Note` transition to solid emerald
 *      confirmation pills (`border-emerald-300 dark:border-emerald-700`) and
 *      `Ask Desk` carries solid gold hover/focus craft.
 *   8. `Engine Ready` (`border-emerald-300 dark:border-emerald-700`) and
 *      `Engine Offline` (`border-rose-300 dark:border-rose-800`) preflight strips
 *      plus solid Recheck & brushed-gold `Settings →` pills.
 *   9. Queued board-run success banner (`border-emerald-300 dark:border-emerald-700`)
 *      and board-run error banner (`border-rose-300 dark:border-rose-800`) with
 *      solid gold focus rings on Retry / Settings controls.
 *  10. Failed/partial latest run notice (`ticker-board-latest-run-notice` +
 *      nested `ticker-board-latest-run-issue`) & out-of-coverage notice render
 *      crisp solid amber (`border-amber-300 dark:border-amber-700`) surfaces.
 *  11. Overnight disclosure toggle, specialist sort bar (`Default`/`Conviction`/
 *      `Evidence %`), and quick-switch footer use crisp solid gold hover/focus tokens.
 *  12. `TickerBoard` Compare toggle mounts `TickerComparePanel` side-by-side and
 *      full rendered DOM audit enforces `0` translucent washes on owned chrome &
 *      `0` nested interactive controls (`a button, button a, a a, button button`).
 *
 * - Block 3 — Behavioral & DOM Solid Craft Verification on `TickerComparePanel` (8 tests):
 *  13. Side-by-side US (`NVDA`) vs HKEX (`0700.HK`) comparison cards render crisp
 *      solid borders (`border-[var(--al-gold)]` primary, `border-[var(--al-outline)]`
 *      peer), solid levels grid (`bg-[var(--al-outline)]`), and solid footer divider.
 *  14. Imminent earnings catalyst badge (`compare-catalyst-0700.HK`) & overnight
 *      gap pill (`compare-move-1d-primary`) render crisp solid amber editorial
 *      tokens alongside `tabular-nums` min-ticket / HKEX 1-lot readouts.
 *  15. Dividend catalyst pill renders crisp solid `border-[var(--al-gold)]`
 *      (zero `/35`), while calm upcoming catalyst uses solid `border-[var(--al-outline)]`.
 *  16. Specialist desk divergence spotlight (`compare-divergence-summary`),
 *      `Differences Only` toggle, and divergent slot `ring-1 ring-[var(--al-gold)]`
 *      filter both columns cleanly with zero `/NN` washes.
 *  17. `Mark Both Reviewed` transitions to solid emerald (`border-emerald-300`,
 *      `dark:border-emerald-700`, `focus-visible:ring-emerald-500`) and unmarks cleanly.
 *  18. `In Book` portfolio badge (`border-amber-300 dark:border-amber-700`), saved
 *      thesis note strip, personal peer quick-chips & Pin leg toggle carry solid tokens.
 *  19. Edge summary actions (`Pin Winner`, `Save Edge to Note`, `Ask Chat`,
 *      `Buy Check`, `Size in Trade Plan →`) & custom peer input carry solid gold
 *      focus rings (`focus-visible:ring-[var(--al-gold)]`, `focus:ring-[var(--al-gold)]`).
 *  20. Full rendered DOM audit on populated US + HKEX `TickerComparePanel` enforces
 *      `0` translucent `bg-* /NN`, `border-* /NN`, `ring-* /NN`, `divide-* /NN` on
 *      panel-owned nodes & `0` nested interactive controls (`a button, button a, a a, button button`).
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
import {
  clearCompareCatalystCache,
  clearCompareQuoteCache,
  TickerComparePanel,
} from "@/components/TickerComparePanel";
import { clearPlannerCatalystCache } from "@/components/TradeDisciplinePlanner";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import type {
  AgentSummary,
  PipelineHealthResponse,
  PipelineRun,
  RunSummary,
  SignalCard,
} from "@/types/api";

// ── Next & API Mocks ─────────────────────────────────────────────────────────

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

// ── File Paths & Zero-Wash CI Hygiene Fortress Scanners ──────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const TICKER_BOARD_PATH = path.join(SRC_ROOT, "components", "TickerBoard.tsx");
const TICKER_COMPARE_PATH = path.join(
  SRC_ROOT,
  "components",
  "TickerComparePanel.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "ticker-board-and-compare-solid-craft.test.tsx",
);

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const SLASH_10_15_20_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|from|to|via)-(?:[a-z0-9-]+|\[[^\]]+\])\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const ANY_TRANSLUCENT_WASH_GLOBAL_RE =
  /(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/g;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK_GLYPH = [CHECK_GLYPH, CHECK_GLYPH].join("");

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function findTranslucentTokens(code: string): string[] {
  const hits: string[] = [];
  const lines = code.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const matches = line.match(ANY_TRANSLUCENT_WASH_GLOBAL_RE) ?? [];
    for (const token of matches) {
      hits.push(`line ${i + 1}: ${token}`);
    }
  }
  return hits;
}

function assertElementClasses(el: HTMLElement, tokens: readonly string[]): void {
  for (const token of tokens) {
    expect(el.className).toContain(token);
  }
}

function assertSolidDomHygiene(
  root: HTMLElement,
  options: { skipSelectors?: readonly string[] } = {},
): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK_GLYPH);

  const skipSelectors = options.skipSelectors ?? [];
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);

    const isSkippedSubcomponent =
      el.getAttribute("data-slot") === "button" ||
      skipSelectors.some((sel) => el.closest(sel) !== null);
    if (!isSkippedSubcomponent) {
      expect(cls).not.toMatch(SLASH_10_15_20_RE);
      const matches = cls.match(ANY_TRANSLUCENT_WASH_GLOBAL_RE) ?? [];
      expect(
        matches,
        `Unexpected translucent token(s) on owned element <${el.tagName.toLowerCase()}>: ${matches.join(", ")}`,
      ).toEqual([]);
    }
  }
}

// ── Shared Test Fixtures & Helpers ───────────────────────────────────────────

const FOUR_AGENTS: AgentSummary[] = [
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
  {
    id: 3,
    name: "Value Analyst",
    description: "Valuation & free cash flow",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Downside & invalidation checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.toUpperCase().endsWith(".HK");
  const spot = isHk ? 485.6 : 196.4;
  return {
    id: isHk ? 9201 : 9101,
    ticker,
    run_id: isHk ? "run-hk-231" : "run-us-231",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: isHk
      ? "WeChat AI monetization lifts gross margin toward 54%."
      : "Blackwell rack deliveries accelerate hyperscaler datacenter revenue.",
    key_catalyst: isHk
      ? "Video Accounts ad conversion climbs 24% YoY"
      : "CoWoS wafer capacity expanded 22% QoQ",
    key_risk: isHk
      ? "Daily close below HK$462.00 invalidates breakout"
      : "Daily close below $184.00 breaks 50d support",
    confidence: isHk ? 0.84 : 0.9,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    horizons: {
      short: { stance: "BUY", conviction: 4, why: "Holds above 20d SMA." },
      medium: { stance: "BUY", conviction: 5, why: "Order book visibility." },
      long: { stance: "BUY", conviction: 5, why: "Structural AI share." },
    },
    price_snapshot: [
      {
        ticker,
        currency: isHk ? "HKD" : "USD",
        price: spot,
        change_1d_pct: isHk ? 3.4 : 1.6,
        change_1w_pct: 4.1,
        volume: 38_000_000,
        market_cap: isHk ? 4_500_000_000_000 : 4_820_000_000_000,
        pe_ratio: isHk ? 18.2 : 31.4,
      },
    ],
    technical_snapshot: [
      {
        ticker,
        current_price: spot,
        trend: "bullish",
        rsi_14: 58.1,
        macd_signal: "bullish",
        sma_20: Number((spot * 0.97).toFixed(2)),
        sma_50: Number((spot * 0.94).toFixed(2)),
        support_level: isHk ? 462.0 : 186.0,
        resistance_level: isHk ? 524.0 : 220.0,
      },
    ],
    sources: [
      {
        url: isHk
          ? "https://www.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf"
          : "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
        title: isHk ? "HKEXnews Tencent quarterly filing" : "NVIDIA Form 10-Q",
        domain: isHk ? "hkexnews.hk" : "sec.gov",
      },
      {
        url: "https://www.reuters.com/markets/ai-checks",
        title: "Channel checks confirm strong demand",
        domain: "reuters.com",
      },
    ],
    numerical_claims: [
      {
        claim: isHk ? "Gross margin 53.8%" : "Data Center revenue +42% YoY",
        verified: true,
        source: isHk ? "HKEXnews" : "SEC 10-Q",
      },
    ],
    sector_context: isHk ? "HK Internet" : "AI Semiconductors",
    created_at: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    status: "active",
    ...overrides,
  };
}

const NVDA_DESK_CARDS: SignalCard[] = [
  makeCard({ id: 9101, ticker: "NVDA", agent_id: 1, signal: "BULLISH", conviction: 5, confidence: 0.92 }),
  makeCard({ id: 9102, ticker: "NVDA", agent_id: 2, signal: "BULLISH", conviction: 4, confidence: 0.88 }),
  makeCard({ id: 9103, ticker: "NVDA", agent_id: 3, signal: "BULLISH", conviction: 4, confidence: 0.86 }),
  makeCard({ id: 9104, ticker: "NVDA", agent_id: 4, signal: "BEARISH", conviction: 3, confidence: 0.84 }),
];

const HK_TENCENT_CARDS: SignalCard[] = [
  makeCard({ id: 9201, ticker: "0700.HK", agent_id: 1, signal: "BULLISH", conviction: 4, confidence: 0.84 }),
  makeCard({ id: 9202, ticker: "0700.HK", agent_id: 2, signal: "NEUTRAL", conviction: 3, confidence: 0.78 }),
  makeCard({ id: 9203, ticker: "0700.HK", agent_id: 3, signal: "NEUTRAL", conviction: 3, confidence: 0.76 }),
  makeCard({ id: 9204, ticker: "0700.HK", agent_id: 4, signal: "BEARISH", conviction: 3, confidence: 0.8 }),
];

function makeRunSummary(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    run_id: "run-summary-231",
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
    run_id: "run-live-231",
    ticker: "NVDA",
    sector_id: "us_technology",
    status: "running",
    current_node: "summarize",
    error: null,
    created_at: new Date(Date.now() - 90_000).toISOString(),
    started_at: new Date(Date.now() - 60_000).toISOString(),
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
    latency_ms: 19,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

let activeClients: QueryClient[] = [];

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(qc);
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <OvernightProvider>{ui}</OvernightProvider>
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function setupDefaultMocks(): void {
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
  apiControl.fetchAgents.mockResolvedValue(FOUR_AGENTS);
  apiControl.fetchSignals.mockImplementation(async (params?: { ticker?: string }) => {
    if (params?.ticker === "0700.HK") {
      return {
        items: HK_TENCENT_CARDS,
        total: HK_TENCENT_CARDS.length,
        page: 1,
        page_size: 50,
      };
    }
    if (params?.ticker === "NVDA") {
      return {
        items: NVDA_DESK_CARDS,
        total: NVDA_DESK_CARDS.length,
        page: 1,
        page_size: 50,
      };
    }
    return { items: [], total: 0, page: 1, page_size: 50 };
  });
  apiControl.fetchSignalCard.mockResolvedValue(NVDA_DESK_CARDS[0]);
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
    as_of: "2026-12-20T09:00:00Z",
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
        run_id: "run-live-231",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        status: "pending",
      },
    ],
  });
  apiControl.triggerSectorSynthesis.mockResolvedValue({
    run_id: "sector-run-231",
    sector_id: "us_technology",
    sector_label: "US Technology",
    status: "pending",
    dry_run: false,
  });
  apiControl.createBatch.mockResolvedValue({
    batch_id: "batch-231",
    tickers: ["NVDA"],
    total_runs: 4,
    status: "pending",
  });
  apiControl.fetchChiefVerdict.mockRejectedValue(new Error("Not generated"));
}

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  clearCompareCatalystCache();
  clearCompareQuoteCache();
  window.history.replaceState({}, "", "/tickers?ticker=NVDA");
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
  setupDefaultMocks();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  clearCompareCatalystCache();
  clearCompareQuoteCache();
  window.history.replaceState({}, "", "/tickers");
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static Zero-Wash & 9-Layer CI Hygiene Fortress Guards (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static Zero-Wash & 9-Layer CI Hygiene Fortress Guards (4 tests)", () => {
  it("1. enforces strictly 0 translucent bg/border/ring/divide/text washes, 0 .al-glass, 0 backdrop-blur, and 0 color-mix( across TickerBoard.tsx & TickerComparePanel.tsx", () => {
    // Non-vacuous positive & negative fixtures
    expect(
      findTranslucentTokens(
        "bg-amber-500/12 hover:bg-amber-500/18 border-amber-500/35 ring-emerald-400/70 divide-[var(--al-outline)]/65 focus-visible:ring-[var(--al-gold)]/60",
      ),
    ).toHaveLength(6);
    expect(
      findTranslucentTokens(
        "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100 dark:bg-[#241d0c] dark:text-amber-200 dark:border-amber-700 dark:hover:bg-[#322810] ring-emerald-500 dark:ring-emerald-400 divide-[var(--al-outline)] focus-visible:ring-[var(--al-gold)]",
      ),
    ).toEqual([]);

    const boardCode = stripCommentsPreserveLines(
      fs.readFileSync(TICKER_BOARD_PATH, "utf8"),
    );
    const compareCode = stripCommentsPreserveLines(
      fs.readFileSync(TICKER_COMPARE_PATH, "utf8"),
    );

    for (const code of [boardCode, compareCode]) {
      expect(code).not.toMatch(COLOR_MIX_RE);
      expect(code).not.toMatch(AL_GLASS_RE);
      expect(code).not.toMatch(BACKDROP_BLUR_RE);
      expect(code).not.toMatch(BACKDROP_FILTER_RE);
      expect(code).not.toMatch(SLASH_10_15_20_RE);
      expect(code).not.toMatch(DARK_950_TRANSLUCENT_RE);
      expect(code).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
      expect(code).not.toMatch(RING_FOREGROUND_ALPHA_RE);
      expect(code).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
      expect(findTranslucentTokens(code)).toEqual([]);
    }
  });

  it("2. verifies solid editorial amber catalyst/gap tokens and crisp solid semantic borders & focus rings across both files", () => {
    const boardCode = stripCommentsPreserveLines(
      fs.readFileSync(TICKER_BOARD_PATH, "utf8"),
    );
    for (const token of [
      "bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100 dark:bg-[#241d0c] dark:text-amber-200 dark:border-amber-700 dark:hover:bg-[#322810]",
      "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-[#241d0c] dark:text-amber-200",
      "border-emerald-300",
      "dark:border-emerald-700",
      "border-rose-300",
      "dark:border-rose-800",
      "ring-emerald-500 dark:ring-emerald-400",
      "divide-[var(--al-outline)]",
      "focus-visible:ring-[var(--al-gold)]",
    ]) {
      expect(boardCode).toContain(token);
    }

    const compareCode = stripCommentsPreserveLines(
      fs.readFileSync(TICKER_COMPARE_PATH, "utf8"),
    );
    for (const token of [
      "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-[#241d0c] dark:text-amber-200",
      "border-emerald-300 bg-emerald-50 text-emerald-800",
      "dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300",
      "ring-1 ring-[var(--al-gold)]",
      "border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "focus:ring-[var(--al-gold)]",
    ]) {
      expect(compareCode).toContain(token);
    }
  });

  it("3. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across both components and this suite", () => {
    for (const filePath of [
      TICKER_BOARD_PATH,
      TICKER_COMPARE_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(DOUBLE_CHECK_GLYPH);
    }
  });

  it("4. verifies tabular-nums, mobile wrap safety (min-w-0 max-w-full break-words), and print-hide controls across both files", () => {
    for (const filePath of [TICKER_BOARD_PATH, TICKER_COMPARE_PATH]) {
      const code = stripCommentsPreserveLines(fs.readFileSync(filePath, "utf8"));
      for (const token of [
        "tabular-nums",
        "min-w-0",
        "max-w-full",
        "break-words",
        "al-print-hide",
        "print:hidden",
        "focus-visible:ring-[var(--al-gold)]",
      ]) {
        expect(code).toContain(token);
      }
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral & DOM Solid Craft Verification on TickerBoard (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — TickerBoard Behavioral & DOM Solid Craft (8 tests)", () => {
  it("5. renders US (NVDA) board with solid workspace tabs, solid specialist trigger divider, and tabular-nums", async () => {
    renderWithProviders(<TickerBoard initialTicker="NVDA" />);

    const overviewTab = await screen.findByTestId("desk-tab-overview");
    expect(overviewTab).toHaveAttribute("aria-selected", "true");
    assertElementClasses(overviewTab, [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
      "focus-visible:ring-[var(--al-gold)]",
    ]);

    const dossierTab = screen.getByTestId("desk-tab-dossier");
    assertElementClasses(dossierTab, [
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    ]);
    expect(dossierTab.className).not.toContain("/55");
    expect(dossierTab.className).not.toContain("/60");

    const triggerBox = await screen.findByTestId("desk-card-triggers-9101");
    assertElementClasses(triggerBox, [
      "divide-y",
      "divide-[var(--al-outline)]",
      "border-[var(--al-outline)]",
      "bg-[var(--al-surface-elevated)]",
    ]);
    expect(triggerBox.className).not.toMatch(/\/\d+/);
  });

  it("6. renders HKEX (0700.HK) board with crisp solid amber imminent earnings catalyst & overnight gap badges", async () => {
    apiControl.fetchMarketCatalysts.mockResolvedValueOnce({
      as_of: "2026-12-20T09:00:00Z",
      items: [
        {
          ticker: "0700.HK",
          earnings_date: "2026-12-24",
          days_to_earnings: 4,
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });
    apiControl.fetchMarketQuotes.mockResolvedValueOnce({
      market: { id: "hk", name: "Hong Kong", currency: "HKD" },
      scanned_at: 1766656800,
      count: 1,
      rows: [
        {
          ticker: "0700.HK",
          sectors: ["hk_internet"],
          price: 485.6,
          change_1d_pct: 3.4,
          change_1w_pct: 5.1,
          volume: 18_500_000,
          error: null,
        },
      ],
    });

    window.history.replaceState({}, "", "/tickers?ticker=0700.HK");
    renderWithProviders(<TickerBoard initialTicker="0700.HK" />);

    const catalystPill = await screen.findByTestId("ticker-hero-catalyst-pill");
    expect(catalystPill).toHaveAttribute("data-catalyst-tone", "imminent");
    expect(catalystPill).toHaveTextContent(/Earnings in 4d/i);
    assertElementClasses(catalystPill, [
      "bg-amber-50",
      "text-amber-800",
      "border-amber-300",
      "hover:bg-amber-100",
      "dark:bg-[#241d0c]",
      "dark:text-amber-200",
      "dark:border-amber-700",
      "dark:hover:bg-[#322810]",
      "focus-visible:ring-[var(--al-gold)]",
      "tabular-nums",
    ]);
    expect(catalystPill.className).not.toMatch(/\/\d+/);

    const gapPill = await screen.findByTestId("ticker-hero-move-1d-pill");
    expect(gapPill).toHaveAttribute("data-move-tone", "gap");
    expect(gapPill).toHaveTextContent("Gap +3.4%");
    assertElementClasses(gapPill, [
      "border-amber-300",
      "bg-amber-50",
      "text-amber-800",
      "dark:border-amber-700",
      "dark:bg-[#241d0c]",
      "dark:text-amber-200",
      "tabular-nums",
    ]);
    expect(gapPill.className).not.toMatch(/\/\d+/);
  });

  it("7. confirms specialist Copy Card & Save Note with solid emerald borders and solid Ask Desk hover/focus tokens", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    renderWithProviders(<TickerBoard initialTicker="NVDA" />);

    const copyBtn = await screen.findByTestId("desk-card-copy-9101");
    const noteBtn = screen.getByTestId("desk-card-note-9101");
    const askBtn = screen.getByTestId("desk-card-ask-9101");
    const openLink = screen.getByTestId("desk-card-open-9101");

    assertElementClasses(askBtn, [
      "bg-[var(--al-surface-elevated)]",
      "hover:border-[var(--al-gold)]",
      "hover:bg-[var(--al-gold-container)]",
      "focus-visible:ring-[var(--al-gold)]",
    ]);
    expect(askBtn.className).not.toMatch(/\/\d+/);
    expect(openLink.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(openLink.className).not.toMatch(/\/\d+/);

    await act(async () => {
      fireEvent.click(copyBtn);
      fireEvent.click(noteBtn);
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(copyBtn).toHaveAttribute("data-copied", "true");
    });
    assertElementClasses(copyBtn, [
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-800",
      "dark:border-emerald-700",
      "dark:bg-[#0f2922]",
      "dark:text-emerald-200",
    ]);
    expect(copyBtn.className).not.toMatch(/\/\d+/);

    expect(noteBtn).toHaveAttribute("data-saved", "true");
    assertElementClasses(noteBtn, [
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-800",
      "dark:border-emerald-700",
      "dark:bg-[#0f2922]",
      "dark:text-emerald-200",
    ]);
    expect(getTickerNote("NVDA")?.note).toContain("Supply Chain Analyst");
  });

  it("8. renders Engine Ready (solid emerald) and Engine Offline (solid rose) preflight strips with solid Recheck & Settings controls", async () => {
    const view1 = renderWithProviders(<TickerBoard initialTicker="NVDA" />);

    const readyStrip = await screen.findByTestId("ticker-board-engine-preflight");
    const readyStatus = await within(readyStrip).findByTestId(
      "ticker-board-engine-status",
    );
    expect(readyStatus).toHaveAttribute("data-state", "ready");
    assertElementClasses(readyStrip, [
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-700",
      "dark:bg-[#0f2922]",
    ]);
    expect(readyStrip.className).not.toMatch(/\/\d+/);

    const readyRecheck = within(readyStrip).getByTestId(
      "ticker-board-recheck-engine-btn",
    );
    assertElementClasses(readyRecheck, [
      "border-emerald-300",
      "dark:border-emerald-700",
      "focus-visible:ring-[var(--al-gold)]",
    ]);
    expect(readyRecheck.className).not.toMatch(/\/\d+/);

    view1.unmount();

    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({
        ok: false,
        category: "provider_offline",
        label: "Engine Offline",
        hint: "Start Ollama or pick a cloud key in Settings.",
      }),
    );

    renderWithProviders(<TickerBoard initialTicker="NVDA" />);
    const offlineStrip = await screen.findByTestId(
      "ticker-board-engine-preflight",
    );
    const offlineStatus = await within(offlineStrip).findByTestId(
      "ticker-board-engine-status",
    );
    expect(offlineStatus).toHaveAttribute("data-state", "offline");
    assertElementClasses(offlineStrip, [
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    ]);
    expect(offlineStrip.className).not.toMatch(/\/\d+/);

    const offlineSettings = within(offlineStrip).getByTestId(
      "ticker-board-engine-settings-link",
    );
    const offlineRecheck = within(offlineStrip).getByTestId(
      "ticker-board-recheck-engine-btn",
    );
    expect(offlineSettings.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    assertElementClasses(offlineRecheck, [
      "border-rose-300",
      "dark:border-rose-800",
      "focus-visible:ring-[var(--al-gold)]",
    ]);
    expect(offlineRecheck.className).not.toMatch(/\/\d+/);
  });

  it("9. renders queued board-run success (solid emerald) & run error (solid rose) banners with solid focus rings", async () => {
    const view1 = renderWithProviders(<TickerBoard initialTicker="NVDA" />);
    const runBtn1 = await screen.findByRole("button", {
      name: /run board on NVDA/i,
    });
    await waitFor(() => expect(runBtn1).not.toBeDisabled());
    fireEvent.click(runBtn1);

    const successBanner = await screen.findByTestId("ticker-board-run-success");
    assertElementClasses(successBanner, [
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-700",
      "dark:bg-[#0d241b]",
    ]);
    expect(successBanner.className).not.toMatch(/\/\d+/);
    view1.unmount();

    apiControl.triggerBoardRun.mockRejectedValueOnce(
      new Error("Provider timed out"),
    );
    renderWithProviders(<TickerBoard initialTicker="NVDA" />);
    const runBtn2 = await screen.findByRole("button", {
      name: /run board on NVDA/i,
    });
    await waitFor(() => expect(runBtn2).not.toBeDisabled());
    fireEvent.click(runBtn2);

    const errorBanner = await screen.findByTestId("ticker-board-run-error");
    assertElementClasses(errorBanner, [
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    ]);
    expect(errorBanner.className).not.toMatch(/\/\d+/);

    const retryBtn = within(errorBanner).getByTestId("ticker-board-retry-run-btn");
    const settingsLink = within(errorBanner).getByTestId(
      "ticker-board-error-settings-link",
    );
    expect(retryBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(settingsLink.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(retryBtn.className).not.toMatch(/\/\d+/);
    expect(settingsLink.className).not.toMatch(/\/\d+/);
  });

  it("10. renders LatestRunNotice, nested issue box, and out-of-coverage notice with crisp solid amber Light/Dark borders", async () => {
    const now = Date.now();
    apiControl.fetchRuns.mockResolvedValue({
      items: [
        makeRunSummary({
          run_id: "run-fail-231",
          ticker: "ZZZZ",
          agent_id: 2,
          agent_name: "Momentum Analyst",
          status: "failed",
          signal_card_id: null,
          error: "LLM call failed via openrouter: Error code: 403 - Key limit exceeded",
          created_at: new Date(now - 2 * 60_000).toISOString(),
        }),
        makeRunSummary({
          run_id: "run-ok-231",
          ticker: "ZZZZ",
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

    renderWithProviders(<TickerBoard initialTicker="ZZZZ" />);

    const notice = await screen.findByTestId("ticker-board-latest-run-notice");
    assertElementClasses(notice, [
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-700",
      "dark:bg-[#241d0c]",
    ]);
    expect(notice.className).not.toMatch(/\/\d+/);

    const issue = within(notice).getByTestId("ticker-board-latest-run-issue");
    assertElementClasses(issue, [
      "border-amber-300",
      "bg-white",
      "dark:border-amber-700",
      "dark:bg-[#1b1508]",
    ]);
    expect(issue.className).not.toMatch(/\/\d+/);

    const coverage = await screen.findByTestId("ticker-board-coverage-notice");
    assertElementClasses(coverage, [
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-700",
      "dark:bg-[#241d0c]",
    ]);
    expect(coverage.className).not.toMatch(/\/\d+/);
  });

  it("11. renders overnight toggle, specialist sort pills, and quick-switch footer with crisp solid gold hover/focus craft", async () => {
    renderWithProviders(<TickerBoard initialTicker="NVDA" />);

    const overnightToggle = await screen.findByTestId(
      "ticker-board-overnight-toggle",
    );
    assertElementClasses(overnightToggle, [
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    ]);
    expect(overnightToggle.className).not.toMatch(/\/\d+/);

    const convSort = await screen.findByTestId("desk-specialist-sort-conviction");
    assertElementClasses(convSort, [
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    ]);
    expect(convSort.className).not.toMatch(/\/\d+/);
    fireEvent.click(convSort);
    expect(convSort).toHaveAttribute("aria-pressed", "true");

    const openDossier = screen.getByTestId("desk-quick-open-dossier");
    const openPlan = screen.getByTestId("desk-quick-open-plan");
    expect(openDossier.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    assertElementClasses(openPlan, [
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    ]);
    expect(openDossier.className).not.toMatch(/\/\d+/);
    expect(openPlan.className).not.toMatch(/\/\d+/);
  });

  it("12. toggles Compare mode inline on TickerBoard and passes full DOM solid craft & zero nested interactive audit", async () => {
    window.history.replaceState({}, "", "/tickers?ticker=NVDA&compare=0700.HK");
    const { container } = renderWithProviders(
      <TickerBoard initialTicker="NVDA" />,
    );

    const comparePanel = await screen.findByTestId("ticker-compare-panel");
    expect(comparePanel).toBeInTheDocument();
    expect(
      await within(comparePanel).findByText("Tencent 騰訊"),
    ).toBeInTheDocument();

    const compareBtn = screen.getByRole("button", { name: /comparing/i });
    expect(compareBtn).toHaveAttribute("aria-pressed", "true");

    // Audit TickerBoard + mounted TickerComparePanel (skip sibling unowned child components)
    assertSolidDomHygiene(container, {
      skipSelectors: [
        "#specialist-debate-matrix",
        "#price-level-ruler",
        '[data-testid="hero-track-holding-btn"]',
        '[data-testid="hero-in-portfolio-pill"]',
        '[data-testid="ticker-note-chip"]',
        '[data-testid="pin-ticker-btn"]',
        '[data-testid="signal-compass-gauge"]',
        '[data-testid="catalyst-risk-balance"]',
      ],
    });

    // Toggling Compare closed hides panel cleanly
    fireEvent.click(compareBtn);
    expect(screen.queryByTestId("ticker-compare-panel")).not.toBeInTheDocument();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Behavioral & DOM Solid Craft Verification on TickerComparePanel (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — TickerComparePanel Behavioral & DOM Solid Craft (8 tests)", () => {
  it("13. renders US (NVDA) vs HKEX (0700.HK) side-by-side solid cards, levels grid, and footer divider", async () => {
    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_DESK_CARDS}
        agents={FOUR_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const primaryCol = await screen.findByTestId("compare-col-primary");
    const peerCol = screen.getByTestId("compare-col-peer");
    expect(await within(peerCol).findByText("Tencent 騰訊")).toBeInTheDocument();

    expect(primaryCol.className).toContain("border-[var(--al-gold)]");
    expect(primaryCol.className).not.toMatch(/\/\d+/);
    expect(peerCol.className).toContain("border-[var(--al-outline)]");
    expect(peerCol.className).not.toMatch(/\/\d+/);

    const levelsGrid = screen.getByTestId("compare-levels-NVDA");
    assertElementClasses(levelsGrid, [
      "border-[var(--al-outline)]",
      "bg-[var(--al-outline)]",
    ]);
    expect(levelsGrid.className).not.toMatch(/\/\d+/);

    const tradePlanLink = screen.getByTestId("compare-trade-plan-NVDA");
    assertElementClasses(tradePlanLink, [
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    ]);
    expect(tradePlanLink.className).not.toMatch(/\/\d+/);
  });

  it("14. renders solid editorial amber imminent catalyst & overnight gap badges alongside tabular-nums min-ticket readouts", async () => {
    apiControl.fetchMarketCatalysts.mockResolvedValueOnce({
      as_of: "2026-12-20T09:00:00Z",
      items: [
        {
          ticker: "0700.HK",
          earnings_date: "2026-12-25",
          days_to_earnings: 5,
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });
    apiControl.fetchMarketQuotes.mockImplementation(async (mkt?: string) => {
      if (mkt === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1766656800,
          count: 1,
          rows: [
            {
              ticker: "0700.HK",
              sectors: ["hk_internet"],
              price: 485.6,
              change_1d_pct: 1.1,
              change_1w_pct: 2.3,
              volume: 16_000_000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "United States", currency: "USD" },
        scanned_at: 1766656800,
        count: 1,
        rows: [
          {
            ticker: "NVDA",
            sectors: ["us_technology"],
            price: 196.4,
            change_1d_pct: 3.6,
            change_1w_pct: 4.8,
            volume: 42_000_000,
            error: null,
          },
        ],
      };
    });

    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_DESK_CARDS}
        agents={FOUR_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const hkCatalyst = await screen.findByTestId("compare-catalyst-0700.HK");
    expect(hkCatalyst).toHaveAttribute("data-catalyst-tone", "imminent");
    assertElementClasses(hkCatalyst, [
      "border-amber-300",
      "bg-amber-50",
      "text-amber-800",
      "dark:border-amber-700",
      "dark:bg-[#241d0c]",
      "dark:text-amber-200",
      "tabular-nums",
    ]);
    expect(hkCatalyst.className).not.toMatch(/\/\d+/);

    const primaryGap = await screen.findByTestId("compare-move-1d-primary");
    expect(primaryGap).toHaveAttribute("data-move-tone", "gap");
    expect(primaryGap).toHaveTextContent("Gap +3.6%");
    assertElementClasses(primaryGap, [
      "border-amber-300",
      "bg-amber-50",
      "text-amber-800",
      "dark:border-amber-700",
      "dark:bg-[#241d0c]",
      "dark:text-amber-200",
      "tabular-nums",
    ]);
    expect(primaryGap.className).not.toMatch(/\/\d+/);

    const hkMinTicket = screen.getByTestId("compare-min-ticket-0700.HK");
    expect(hkMinTicket).toHaveTextContent("Min 1 lot (100 sh): HK$48,560");
    expect(hkMinTicket.className).toContain("tabular-nums");
  });

  it("15. renders dividend catalyst pill with solid border-[var(--al-gold)] (zero /35) and calm upcoming catalyst with solid outline", async () => {
    apiControl.fetchMarketCatalysts.mockResolvedValueOnce({
      as_of: "2026-12-20T09:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2027-02-20",
          days_to_earnings: 62,
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: "2026-12-23",
          dividend_date: "2026-12-30",
          days_to_dividend: 3,
          event_risk_level: "dividend_soon",
        },
        {
          ticker: "0700.HK",
          earnings_date: "2027-01-14",
          days_to_earnings: 25,
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "upcoming",
        },
      ],
    });

    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_DESK_CARDS}
        agents={FOUR_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const divPill = await screen.findByTestId("compare-catalyst-NVDA");
    expect(divPill).toHaveAttribute("data-catalyst-tone", "dividend");
    expect(divPill.className).toContain("border-[var(--al-gold)]");
    expect(divPill.className).not.toMatch(/\/\d+/);

    const upcomingPill = await screen.findByTestId("compare-catalyst-0700.HK");
    expect(upcomingPill).toHaveAttribute("data-catalyst-tone", "upcoming");
    expect(upcomingPill.className).toContain("border-[var(--al-outline)]");
    expect(upcomingPill.className).not.toMatch(/\/\d+/);
  });

  it("16. filters divergent specialist desks cleanly with solid gold ring-1 ring-[var(--al-gold)] and zero translucent modifiers", async () => {
    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_DESK_CARDS}
        agents={FOUR_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const divSummary = await screen.findByTestId("compare-divergence-summary");
    expect(divSummary).toHaveTextContent("2/4 desks diverge");
    assertElementClasses(divSummary, [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:border-[var(--al-gold)]",
      "dark:bg-[#241d0c]",
    ]);
    expect(divSummary.className).not.toMatch(/\/\d+/);

    const diffToggle = screen.getByTestId("compare-differences-only-toggle");
    assertElementClasses(diffToggle, [
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    ]);
    expect(diffToggle.className).not.toMatch(/\/\d+/);

    fireEvent.click(diffToggle);
    expect(diffToggle).toHaveAttribute("aria-pressed", "true");

    const primaryCol = screen.getByTestId("compare-col-primary");
    const divergentSlots = primaryCol.querySelectorAll('[data-divergent="true"]');
    expect(divergentSlots).toHaveLength(2);
    for (const slot of Array.from(divergentSlots)) {
      expect(slot.className).toContain("border-[var(--al-gold)]");
      expect(slot.className).toContain("ring-1");
      expect(slot.className).toContain("ring-[var(--al-gold)]");
      expect(slot.className).not.toMatch(/\/\d+/);
    }
  });

  it("17. toggles Mark Both Reviewed with crisp solid emerald Light/Dark borders and solid focus ring", async () => {
    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_DESK_CARDS}
        agents={FOUR_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const reviewBtn = await screen.findByTestId("compare-mark-both-reviewed-btn");
    assertElementClasses(reviewBtn, [
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    ]);
    expect(reviewBtn.className).not.toMatch(/\/\d+/);

    fireEvent.click(reviewBtn);
    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    assertElementClasses(reviewBtn, [
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-800",
      "focus-visible:ring-emerald-500",
      "dark:border-emerald-700",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    ]);
    expect(reviewBtn.className).not.toMatch(/\/\d+/);

    fireEvent.click(reviewBtn);
    expect(reviewBtn).toHaveAttribute("aria-pressed", "false");
  });

  it("18. renders In Book badge, saved thesis note strip, personal peer quick-chips & Pin leg toggle with solid editorial borders", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 40,
      avgCost: 150,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 15,
      avgCost: 420,
      currency: "USD",
    });
    saveTickerNote("NVDA", "Trim 25% above $220 resistance.");
    togglePinnedTicker("0700.HK");

    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_DESK_CARDS}
        agents={FOUR_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const inBookBadge = await screen.findByTestId("compare-in-book-NVDA");
    assertElementClasses(inBookBadge, [
      "border-amber-300",
      "bg-[#fef9eb]",
      "dark:border-amber-700",
      "dark:bg-[#241d0c]",
      "focus-visible:ring-[var(--al-gold)]",
    ]);
    expect(inBookBadge.className).not.toMatch(/\/\d+/);

    const noteStrip = screen.getByTestId("compare-note-NVDA");
    assertElementClasses(noteStrip, [
      "border-amber-300",
      "bg-[#fef9eb]",
      "dark:border-amber-700",
      "dark:bg-[#241d0c]",
    ]);
    expect(noteStrip.className).not.toMatch(/\/\d+/);

    const personalPeerBtn = screen.getByTestId("compare-personal-peer-MSFT");
    assertElementClasses(personalPeerBtn, [
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    ]);
    expect(personalPeerBtn.className).not.toMatch(/\/\d+/);

    const pinHkBtn = screen.getByTestId("compare-pin-btn-0700.HK");
    expect(pinHkBtn).toHaveAttribute("aria-pressed", "true");
    assertElementClasses(pinHkBtn, [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:border-[var(--al-gold)]",
      "dark:bg-[#241d0c]",
    ]);
    expect(pinHkBtn.className).not.toMatch(/\/\d+/);
  });

  it("19. verifies Edge Summary actions (Pin Winner, Save Edge, Ask Chat, Buy Check, Size Winner) and custom peer input use solid gold focus rings", async () => {
    const dispatched: OpenEvidenceChatDetail[] = [];
    const listener = (event: Event) => {
      dispatched.push((event as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      renderWithProviders(
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={NVDA_DESK_CARDS}
          agents={FOUR_AGENTS}
          initialPeerTicker="0700.HK"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />,
      );

      await screen.findByTestId("compare-edge-summary");

      const pinWinner = await screen.findByTestId("compare-pin-winner-btn");
      const saveEdge = screen.getByTestId("compare-save-note-btn");
      const askChat = screen.getByTestId("compare-ask-chat-btn");
      const buyCheck = screen.getByTestId("compare-buy-check-winner-btn");
      const sizeWinner = screen.getByTestId("compare-size-winner-link");
      const closeBtn = screen.getByRole("button", {
        name: /close head-to-head compare/i,
      });
      const customInput = screen.getByLabelText(/custom peer ticker/i);

      for (const el of [
        pinWinner,
        saveEdge,
        askChat,
        buyCheck,
        sizeWinner,
        closeBtn,
      ]) {
        expect(el.className).toContain("focus-visible:ring-[var(--al-gold)]");
        expect(el.className).not.toMatch(/\/\d+/);
      }

      expect(customInput.className).toContain("focus:ring-[var(--al-gold)]");
      expect(customInput.className).not.toMatch(/\/\d+/);

      fireEvent.click(askChat);
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("NVDA");
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("20. passes full rendered DOM solid craft & zero nested interactive audit on fully populated US vs HKEX TickerComparePanel", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 30,
      avgCost: 148,
      currency: "USD",
    });
    saveTickerNote("NVDA", "Watch $186 support hold.");
    togglePinnedTicker("0700.HK");

    apiControl.fetchMarketCatalysts.mockResolvedValueOnce({
      as_of: "2026-12-20T09:00:00Z",
      items: [
        {
          ticker: "0700.HK",
          earnings_date: "2026-12-24",
          days_to_earnings: 4,
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });
    apiControl.fetchMarketQuotes.mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1766656800,
      count: 1,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["us_technology"],
          price: 196.4,
          change_1d_pct: 3.5,
          change_1w_pct: 4.4,
          volume: 42_000_000,
          error: null,
        },
      ],
    });

    const { container } = renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={NVDA_DESK_CARDS}
        agents={FOUR_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    await screen.findByTestId("compare-catalyst-0700.HK");
    await screen.findByTestId("compare-move-1d-primary");

    // Trigger reviewed + differences-only states before DOM audit
    fireEvent.click(screen.getByTestId("compare-mark-both-reviewed-btn"));
    fireEvent.click(screen.getByTestId("compare-differences-only-toggle"));

    const panel = screen.getByTestId("ticker-compare-panel");
    assertSolidDomHygiene(panel);
    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
  });
});
