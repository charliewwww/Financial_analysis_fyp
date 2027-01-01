/**
 * Cycle 219 — Track 219A (`288th` Vitest Suite, 20 focused tests):
 * `TickerBoard`, `SpendBoard`, & `AnalystDebateStrip` 100% Zero `color-mix(`
 * Solid Light/Dark Editorial Polish:
 *
 * - Block 1: `TickerBoard` Behavioral RTL Tests (5 tests):
 *   1. DecisionHero Recommendation locked (`border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-[#241d0c]`)
 *      & unlocked (`border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-[#0d241b]`) surfaces,
 *      `DeskRosterDriftStrip` solid stance dot rings (`ring-emerald-200` / `ring-rose-200` / `ring-amber-200`),
 *      and `decision-hero-inline-refresh` solid brushed-gold CTA with zero `color-mix(` in DOM.
 *   2. `Copy Desk Brief` solid emerald border (`border-emerald-300 dark:border-emerald-800`) preserving
 *      `var(--al-green-bg)` / `var(--al-green-fg)`, single Check SVG, zero literal `✓`, and zero `color-mix(`.
 *   3. Brushed-gold active workspace tabs (`Overview` / `Full Dossier` / `Trade Plan & Factors`) and
 *      specialist lane sort pills (`Default` / `Conviction` / `Evidence %`) with `playDeskSound("tick")`
 *      and zero `color-mix(`.
 *   4. HKEX `0700.HK` parity: `Tencent 騰訊` bilingual name, HKEX quick-picks, solid brushed-gold
 *      `Refresh 0700.HK Now →` CTA, and zero `color-mix(` in DOM.
 *   5. Mobile `390×844` wrap safety (`min-w-0 max-w-full flex-wrap`), zero nested interactive controls,
 *      and zero `.al-glass` / `backdrop-blur` across `TickerBoard`.
 * - Block 2: `SpendBoard` Behavioral RTL Tests (5 tests):
 *   6. `Est. Full 4-Desk + Dossier Board` card, `Cost-vs-quality frontier callout`, and active model
 *      share legend chips use solid brushed-gold Light/Dark classes with zero `color-mix(` in DOM.
 *   7. `Copy Spend Brief` confirms with solid emerald border (`border-emerald-300 dark:border-emerald-800`)
 *      preserving `var(--al-green-bg)` / `var(--al-green-fg)` and single `✓` (zero SVG, zero `✓✓`).
 *   8. Brushed-gold active workspace tabs (`Overview & Models` / `Run Ledger & Pace`), 4-lens Model Sort,
 *      and Monthly Pace presets (`10/mo` / `30/mo` / `100/mo`) switch with tick audio and zero `color-mix(`.
 *   9. `Hide $` privacy toggle activates solid brushed-gold styling and redacts all USD/HKD values across
 *      both tabs (including HKEX `0700.HK` runs) with zero `color-mix(`.
 *  10. Mobile `390×844` wrap safety (`min-w-0 max-w-full flex-wrap`), zero nested interactive controls,
 *      and zero `.al-glass` / `backdrop-blur` across both `SpendBoard` tabs.
 * - Block 3: `AnalystDebateStrip` Behavioral RTL Tests (6 tests):
 *  11. `Bull vs Bear Clash` solid Light/Dark surfaces (`bg-emerald-50 dark:bg-[#0d241b]` &
 *      `bg-rose-50 dark:bg-[#2a1219]`), dissenting card `border-amber-300 dark:border-amber-800`, and
 *      `Key Point of Tension` solid amber border with zero `color-mix(` in DOM.
 *  12. `Copy Debate` solid emerald Light/Dark confirmation (single Check SVG, zero literal `✓`) and
 *      `Save to Note` solid brushed-gold confirmation persisting to `ticker-notes-store`.
 *  13. Brushed-gold active Stance Filter chips and Sort pills (`Default` / `Conviction` / `Dissent First`)
 *      compose cleanly with `playDeskSound("tick")` and zero `color-mix(`.
 *  14. HKEX `0700.HK` bilingual parity across Bull vs Bear Clash, `Copy Debate` Markdown, `Save to Note`,
 *      and zero `color-mix(`.
 *  15. Unlinked `<article>` vs linked `<Link>` specialist cards and empty-state rendering with solid
 *      editorial borders and zero `color-mix(`.
 *  16. Mobile `390×844` wrap safety (`min-w-0 max-w-full flex-wrap`), `print:hidden` controls,
 *      zero nested interactive controls, and zero `.al-glass` / `backdrop-blur`.
 * - Block 4: Static Source Hygiene Guards Across ALL 3 Owned Components (4 tests):
 *  17. Strictly `0` `color-mix(` across `TickerBoard.tsx`, `SpendBoard.tsx`, and `AnalystDebateStrip.tsx`.
 *  18. Strictly `0` `.al-glass` and `0` `backdrop-blur` across ALL 3 owned components.
 *  19. Strictly `0` `/10`/`/15`/`/20` translucent Tailwind opacity utilities and `0` `dark:bg-*-950/`
 *      across ALL 3 owned components.
 *  20. Strictly `0` private host paths/handles, `0` duplicate checkmarks, and verified presence of
 *      solid Light/Dark editorial classes across ALL 3 owned components.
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
  AnalystDebateStrip,
  type AnalystDebateItem,
} from "@/components/AnalystDebateStrip";
import { SpendBoard } from "@/components/SpendBoard";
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
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import type {
  AgentSummary,
  PipelineHealthResponse,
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
  fetchBatch: vi.fn(),
  fetchChiefVerdict: vi.fn(),
  fetchTickerDossier: vi.fn(async () => null),
  generateTickerDossier: vi.fn(),
  triggerBoardRun: vi.fn(),
  triggerSectorSynthesis: vi.fn(),
  fetchPipelineHealth: vi.fn(),
}));

let mockedPathname = "/tickers";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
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

// ── Static Hygiene Constants & Helpers ───────────────────────────────────────

const COMPONENTS_ROOT = path.resolve(__dirname, "../components");
const TICKER_BOARD_PATH = path.join(COMPONENTS_ROOT, "TickerBoard.tsx");
const SPEND_BOARD_PATH = path.join(COMPONENTS_ROOT, "SpendBoard.tsx");
const DEBATE_STRIP_PATH = path.join(COMPONENTS_ROOT, "AnalystDebateStrip.tsx");

const OWNED_COMPONENT_PATHS = [
  TICKER_BOARD_PATH,
  SPEND_BOARD_PATH,
  DEBATE_STRIP_PATH,
] as const;

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const SOLID_EMERALD_DEBATE_CLASSES = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-700",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const COLOR_MIX_RE = /color-mix\s*\(/i;
const FORBIDDEN_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const FORBIDDEN_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const TRANSLUCENT_SLASH_OPACITY_RE =
  /(?:bg|border|text|ring|from|to|via|divide|outline)-[a-zA-Z0-9[\]()_-]+\/(?:10|15|20)\b/;
const DOM_TRANSLUCENT_SURFACE_OPACITY_RE =
  /(?:^|\s)(?:dark:)?(?:bg|border)-[a-zA-Z0-9[\]()_-]+\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /dark:bg-[a-z]+-950\//;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function assertTokens(el: Element, tokens: readonly string[]): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of tokens) {
    expect(cls).toContain(token);
  }
}

function assertGoldActive(el: Element): void {
  assertTokens(el, GOLD_ACTIVE_CLASSES);
  expect(el.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);
}

function assertDomZeroColorMixGlassBlur(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(cls).not.toMatch(FORBIDDEN_BLUR_RE);
    expect(cls).not.toMatch(DOM_TRANSLUCENT_SURFACE_OPACITY_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
  }
}

function assertZeroNestedInteractives(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

function assertZeroDuplicateCheckmarksInButtons(root: HTMLElement): void {
  for (const btn of Array.from(root.querySelectorAll("button"))) {
    const text = btn.textContent ?? "";
    expect(text).not.toContain(DOUBLE_CHECK);
    if (text.includes("✓")) {
      expect(btn.querySelectorAll("svg")).toHaveLength(0);
    }
  }
}

// ── Shared Fixtures ──────────────────────────────────────────────────────────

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
  {
    id: 3,
    name: "Value Analyst",
    description: "Valuation & margin durability",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Downside catalysts & tail risk",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.toUpperCase().endsWith(".HK");
  const spot = isHk ? 412.6 : 196.4;
  return {
    id: 21901,
    ticker,
    run_id: "run-219a",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    one_line: isHk
      ? "WeChat Video Accounts AI ad ranking expands gross margins."
      : "Blackwell rack deliveries accelerate datacenter revenue.",
    key_catalyst: isHk
      ? "Mini-shop GMV climbs 24% YoY across domestic channels."
      : "Hyperscaler AI capex guidance raised 18% YoY.",
    key_risk: isHk
      ? "Daily close below HK$388.00 breaks 50d trend support."
      : "Daily close below $180.00 invalidates breakout.",
    confidence: 0.92,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [
      { ticker: "TSM", direction: "▲", reason: "CoWoS wafer capacity booked." },
    ],
    horizons: {
      short: { stance: "BUY", conviction: 4, why: "Trend holds above 20d SMA." },
      medium: { stance: "BUY", conviction: 5, why: "Operating leverage expands." },
    },
    price_snapshot: [
      {
        ticker,
        currency: isHk ? "HKD" : "USD",
        price: spot,
        change_1d_pct: 1.6,
        change_1w_pct: 3.4,
        volume: 38_000_000,
        market_cap: isHk ? 3_800_000_000_000 : 4_820_000_000_000,
        pe_ratio: isHk ? 17.5 : 31.4,
      },
    ],
    technical_snapshot: [
      {
        ticker,
        current_price: spot,
        trend: "bullish",
        rsi_14: 55.2,
        macd_signal: "bullish",
        sma_20: Number((spot * 0.98).toFixed(2)),
        sma_50: Number((spot * 0.95).toFixed(2)),
        support_level: Number((spot * 0.93).toFixed(2)),
        resistance_level: Number((spot * 1.12).toFixed(2)),
      },
    ],
    sources: [
      {
        url: isHk
          ? "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf"
          : "https://www.sec.gov/Archives/edgar/data/1045810/10k.htm",
        title: isHk ? "0700.HK HKEX Interim Filing" : "NVIDIA Form 10-K",
        domain: isHk ? "hkexnews.hk" : "sec.gov",
        verified: true,
      },
      {
        url: "https://www.reuters.com/technology/rack-demand",
        title: `${ticker} channel checks update`,
        domain: "reuters.com",
        verified: true,
      },
    ],
    numerical_claims: [
      { claim: "Core revenue +42% YoY", verified: true, source: "Filing" },
    ],
    sector_context: isHk ? "HK Tech" : "AI Semiconductors",
    created_at: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    status: "active",
    llm_model: "qwen3.5:9b",
    llm_prompt_tokens: 40_000,
    llm_completion_tokens: 10_000,
    ...overrides,
  };
}

function makeSplitDriftNvdaCards(): SignalCard[] {
  const recent = new Date(Date.now() - 2 * 3_600_000).toISOString();
  const prior = new Date(Date.now() - 48 * 3_600_000).toISOString();
  return [
    makeSignalCard({
      id: 21911,
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.93,
      created_at: recent,
    }),
    makeSignalCard({
      id: 21912,
      agent_id: 2,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.87,
      one_line: "Breakout holds cleanly above 20d SMA.",
      created_at: recent,
    }),
    makeSignalCard({
      id: 21913,
      agent_id: 3,
      signal: "NEUTRAL",
      conviction: 3,
      confidence: 0.84,
      one_line: "Forward P/E prices near-term hyperscaler upside.",
      created_at: recent,
    }),
    makeSignalCard({
      id: 21914,
      agent_id: 4,
      signal: "BEARISH",
      conviction: 4,
      confidence: 0.85,
      one_line: "Export licensing delays cap regional mix upside.",
      created_at: recent,
    }),
    // Prior run for stance-drift badges
    makeSignalCard({
      id: 21811,
      agent_id: 1,
      signal: "NEUTRAL",
      conviction: 3,
      created_at: prior,
    }),
    makeSignalCard({
      id: 21814,
      agent_id: 4,
      signal: "BULLISH",
      conviction: 4,
      created_at: prior,
    }),
  ];
}

function makeUnlockedFreshNvdaCards(): SignalCard[] {
  const fresh = new Date(Date.now() - 30 * 60_000).toISOString();
  return [1, 2, 3, 4].map((agentId) =>
    makeSignalCard({
      id: 21950 + agentId,
      agent_id: agentId,
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.92,
      created_at: fresh,
    }),
  );
}

function makeSpendMixedCards(): SignalCard[] {
  const nowMs = Date.now();
  return [
    makeSignalCard({
      id: 31901,
      ticker: "NVDA",
      llm_model: "qwen3.5:9b",
      llm_prompt_tokens: 160_000,
      llm_completion_tokens: 40_000,
      confidence: 0.92,
      validation_score: "PASSED",
      created_at: new Date(nowMs - 1 * 3_600_000).toISOString(),
    }),
    makeSignalCard({
      id: 31902,
      ticker: "0700.HK",
      llm_model: "ollama/llama3.2:8b",
      llm_prompt_tokens: 120_000,
      llm_completion_tokens: 30_000,
      confidence: 0.9,
      validation_score: "PASSED",
      created_at: new Date(nowMs - 2 * 3_600_000).toISOString(),
    }),
    makeSignalCard({
      id: 31903,
      ticker: "MSFT",
      llm_model: "gpt-4o",
      llm_prompt_tokens: 100_000,
      llm_completion_tokens: 20_000,
      confidence: 0.82,
      validation_score: "PASSED",
      created_at: new Date(nowMs - 3 * 3_600_000).toISOString(),
    }),
    makeSignalCard({
      id: 31904,
      ticker: "AAPL",
      llm_model: "google/gemini-2.5-flash",
      llm_prompt_tokens: 80_000,
      llm_completion_tokens: 15_000,
      confidence: 0.8,
      validation_score: "PASSED",
      created_at: new Date(nowMs - 4 * 3_600_000).toISOString(),
    }),
  ];
}

const SPLIT_US_DEBATE: AnalystDebateItem[] = [
  {
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    signal: "BULLISH",
    conviction: 5,
    one_line: "CoWoS-L packaging checks confirm backlog visibility [SOURCE: Reuters].",
    card_id: 101,
  },
  {
    agent_id: 2,
    agent_name: "Momentum Analyst",
    signal: "BULLISH",
    conviction: 4,
    one_line: "Constructive breakout holds cleanly above 20d SMA.",
    card_id: 102,
  },
  {
    agent_id: 3,
    agent_name: "Value Analyst",
    signal: "NEUTRAL",
    conviction: 3,
    one_line: "Forward multiple prices near-term rack delivery beat.",
    card_id: 103,
  },
  {
    agent_id: 4,
    agent_name: "Risk Analyst",
    signal: "BEARISH",
    conviction: 4,
    one_line: "Sovereign export controls cap upside asymmetry [SOURCE: BIS Filing].",
    card_id: 104,
  },
];

const SPLIT_HK_DEBATE: AnalystDebateItem[] = [
  {
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    signal: "BULLISH",
    conviction: 5,
    one_line: "微信視頻號AI廣告轉化率提升，毛利率穩步擴張。",
    card_id: 701,
  },
  {
    agent_id: 2,
    agent_name: "Momentum Analyst",
    signal: "BULLISH",
    conviction: 4,
    one_line: "Southbound Stock Connect inflows support higher weekly lows.",
    card_id: 702,
  },
  {
    agent_id: 4,
    agent_name: "Risk Analyst",
    signal: "BEARISH",
    conviction: 3,
    one_line: "Domestic gaming cadence could moderate near-term bookings.",
    card_id: 703,
  },
];

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 22,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

let activeClients: QueryClient[] = [];

function createTestClient(): QueryClient {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(qc);
  return qc;
}

function renderTickerBoardHarness(options: {
  initialTicker?: string;
  cardsByTicker?: Record<string, SignalCard[]>;
}) {
  mockedPathname = "/tickers";
  const initialTicker = options.initialTicker ?? "NVDA";
  const cardsByTicker = options.cardsByTicker ?? {
    NVDA: makeSplitDriftNvdaCards(),
  };

  apiControl.fetchSignals.mockImplementation(
    async (params?: { ticker?: string }) => {
      const key = (params?.ticker ?? initialTicker).trim().toUpperCase();
      const items = cardsByTicker[key] ?? [];
      return { items, total: items.length, page: 1, page_size: 50 };
    },
  );
  apiControl.fetchSignalCard.mockImplementation(async (id: number) => {
    const all = Object.values(cardsByTicker).flat();
    return all.find((c) => c.id === id) ?? all[0] ?? makeSignalCard();
  });

  const qc = createTestClient();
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

function renderSpendBoardHarness(cards: SignalCard[] = makeSpendMixedCards()) {
  mockedPathname = "/spend";
  apiControl.fetchSignals.mockResolvedValue({
    items: cards,
    total: cards.length,
    page: 1,
    page_size: 100,
  });

  const qc = createTestClient();
  return render(
    <QueryClientProvider client={qc}>
      <SpendBoard />
    </QueryClientProvider>,
  );
}

const originalMatchMedia = window.matchMedia;

function setupDefaultApis(): void {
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
  apiControl.fetchMarketSectorCatalog.mockImplementation(async (mkt?: string) => {
    if (mkt === "hk") {
      return {
        market: { id: "hk", name: "Hong Kong", currency: "HKD" },
        sectors: [
          {
            id: "hk_internet",
            name: "HK Internet",
            instrument: "3067.HK",
            instrument_name: "Hang Seng TECH ETF",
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
          instrument_name: "Technology Select Sector",
          constituents: ["NVDA", "MSFT", "AAPL"],
        },
      ],
    };
  });
  apiControl.fetchTickerDossier.mockResolvedValue(null);
  apiControl.fetchPipelineHealth.mockResolvedValue(makeHealth());
  apiControl.triggerBoardRun.mockResolvedValue({
    ticker: "0700.HK",
    sector_id: "hk_internet",
    dry_run: false,
    runs: [],
  });
}

beforeEach(() => {
  vi.useRealTimers();
  mockedPathname = "/tickers";
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearTickerNotes();
  clearAllLevelAlerts();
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

  for (const fn of Object.values(apiControl)) {
    fn.mockReset();
  }
  setupDefaultApis();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  window.history.replaceState({}, "", "/tickers?ticker=NVDA");
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
  vi.restoreAllMocks();
});

// ── Block 1: TickerBoard Solid Zero-colormix Behavioral Tests (5 tests) ──────

describe("TickerBoard — Zero color-mix Solid Light/Dark Editorial Polish", () => {
  it("1. renders DecisionHero locked/unlocked solid Light/Dark borders, DeskRosterDriftStrip solid ring dots, and brushed-gold inline Refresh CTA with zero color-mix in DOM", async () => {
    // 1A. Split + drift board -> Recommendation locked (amber) + Refresh Now CTA + 4 stance rings
    const locked = renderTickerBoardHarness({
      initialTicker: "NVDA",
      cardsByTicker: { NVDA: makeSplitDriftNvdaCards() },
    });

    const lockedHeading = await screen.findByText("Recommendation locked");
    const lockedCard = lockedHeading.closest("div.rounded-xl") as HTMLElement;
    assertTokens(lockedCard, [
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
    ]);
    expect(lockedCard.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    const inlineRefresh = screen.getByTestId("decision-hero-inline-refresh");
    assertGoldActive(inlineRefresh);

    const rosterStrip = screen.getByTestId("desk-roster-strip");
    const bullPill = rosterStrip.querySelector('[data-signal="BULLISH"]') as HTMLElement;
    const bearPill = rosterStrip.querySelector('[data-signal="BEARISH"]') as HTMLElement;
    const neutralPill = rosterStrip.querySelector('[data-signal="NEUTRAL"]') as HTMLElement;
    assertTokens(bullPill.querySelector("span[aria-hidden]") as HTMLElement, [
      "ring-2",
      "ring-emerald-200",
      "dark:ring-emerald-900",
    ]);
    assertTokens(bearPill.querySelector("span[aria-hidden]") as HTMLElement, [
      "ring-2",
      "ring-rose-200",
      "dark:ring-rose-900",
    ]);
    assertTokens(neutralPill.querySelector("span[aria-hidden]") as HTMLElement, [
      "ring-2",
      "ring-amber-200",
      "dark:ring-amber-900",
    ]);

    assertDomZeroColorMixGlassBlur(locked.container);
    locked.unmount();

    // 1B. Fresh unanimous 4-desk board -> Recommendation unlocked (solid emerald border)
    const unlocked = renderTickerBoardHarness({
      initialTicker: "NVDA",
      cardsByTicker: { NVDA: makeUnlockedFreshNvdaCards() },
    });

    const unlockedHeading = await screen.findByText("Recommendation unlocked");
    const unlockedCard = unlockedHeading.closest("div.rounded-xl") as HTMLElement;
    assertTokens(unlockedCard, [
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    ]);
    expect(unlockedCard.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);
    assertDomZeroColorMixGlassBlur(unlocked.container);
  });

  it("2. confirms Copy Desk Brief with solid emerald border (border-emerald-300 dark:border-emerald-800), preserves var(--al-green-bg)/var(--al-green-fg), single Check SVG, and zero color-mix", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { container } = renderTickerBoardHarness({
      initialTicker: "NVDA",
      cardsByTicker: { NVDA: makeSplitDriftNvdaCards() },
    });

    const exportGroup = await screen.findByRole("group", {
      name: /export decision desk brief/i,
    });
    const copyBtn = within(exportGroup).getByRole("button", {
      name: /copy desk brief/i,
    });

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedBtn = within(exportGroup).getByRole("button", {
      name: /copied brief/i,
    });
    assertTokens(copiedBtn, ["border-emerald-300", "dark:border-emerald-800"]);
    expect(copiedBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copiedBtn.style.color).toBe("var(--al-green-fg)");
    expect(copiedBtn.style.borderColor).toBe("");
    expect(copiedBtn.textContent).not.toContain("✓");
    expect(copiedBtn.querySelectorAll("svg")).toHaveLength(1);

    assertDomZeroColorMixGlassBlur(container);
  });

  it("3. switches brushed-gold workspace tabs (Overview / Full Dossier / Trade Plan) and specialist lane sort pills with tick audio and zero color-mix", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = renderTickerBoardHarness({
      initialTicker: "NVDA",
      cardsByTicker: { NVDA: makeSplitDriftNvdaCards() },
    });

    const overviewTab = await screen.findByTestId("desk-tab-overview");
    const dossierTab = screen.getByTestId("desk-tab-dossier");
    const planTab = screen.getByTestId("desk-tab-plan");
    assertGoldActive(overviewTab);

    // Specialist lane sort bar on Overview
    const defaultSort = await screen.findByTestId("desk-specialist-sort-default");
    const convictionSort = screen.getByTestId("desk-specialist-sort-conviction");
    const evidenceSort = screen.getByTestId("desk-specialist-sort-evidence");
    assertGoldActive(defaultSort);

    soundSpy.mockClear();
    fireEvent.click(convictionSort);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    assertGoldActive(convictionSort);

    fireEvent.click(evidenceSort);
    assertGoldActive(evidenceSort);
    assertDomZeroColorMixGlassBlur(container);

    // Switch through Full Dossier and Trade Plan & Factors tabs
    soundSpy.mockClear();
    fireEvent.click(dossierTab);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    assertGoldActive(dossierTab);
    assertDomZeroColorMixGlassBlur(container);

    fireEvent.click(planTab);
    assertGoldActive(planTab);
    expect(await screen.findByTestId("trade-discipline-planner")).toBeInTheDocument();
    assertDomZeroColorMixGlassBlur(container);
  });

  it("4. maintains HKEX 0700.HK parity (Tencent 騰訊 bilingual name, brushed-gold Refresh 0700.HK Now → CTA) with zero color-mix", async () => {
    const staleHkCard = makeSignalCard({
      id: 21999,
      ticker: "0700.HK",
      agent_id: 1,
      created_at: new Date(Date.now() - 10 * 24 * 3_600_000).toISOString(),
    });

    const { container } = renderTickerBoardHarness({
      initialTicker: "0700.HK",
      cardsByTicker: { "0700.HK": [staleHkCard] },
    });

    const bilingual = await screen.findByTestId("decision-hero-bilingual-name");
    expect(bilingual).toHaveTextContent("Tencent 騰訊");

    const inlineRefresh = screen.getByTestId("decision-hero-inline-refresh");
    expect(inlineRefresh).toHaveTextContent("Refresh 0700.HK Now →");
    assertGoldActive(inlineRefresh);

    fireEvent.click(inlineRefresh);
    await waitFor(() => {
      expect(apiControl.triggerBoardRun).toHaveBeenCalledWith({
        ticker: "0700.HK",
      });
    });

    assertDomZeroColorMixGlassBlur(container);
  });

  it("5. enforces mobile 390x844 wrap safety, zero nested interactive controls, and zero duplicate checkmarks on TickerBoard", async () => {
    const { container } = renderTickerBoardHarness({
      initialTicker: "NVDA",
      cardsByTicker: { NVDA: makeSplitDriftNvdaCards() },
    });

    const tabs = await screen.findByTestId("desk-workspace-tabs");
    const sortBar = screen.getByTestId("desk-specialist-sort-bar");
    const roster = screen.getByTestId("desk-roster-strip");
    for (const el of [tabs, sortBar]) {
      assertTokens(el, ["min-w-0", "max-w-full", "flex-wrap"]);
    }
    assertTokens(roster, ["min-w-0", "max-w-full"]);

    assertDomZeroColorMixGlassBlur(container);
    assertZeroNestedInteractives(container);
    assertZeroDuplicateCheckmarksInButtons(container);
  });
});

// ── Block 2: SpendBoard Solid Zero-colormix Behavioral Tests (5 tests) ───────

describe("SpendBoard — Zero color-mix Solid Light/Dark Editorial Polish", () => {
  it("6. renders Est. Full 4-Desk + Dossier Board, Cost-vs-quality frontier callout, and active model legend pills with solid brushed-gold classes and zero color-mix", async () => {
    const { container } = renderSpendBoardHarness();

    const unitEconomics = await screen.findByTestId("spend-unit-economics");
    const estHeading = within(unitEconomics).getByText(
      "Est. Full 4-Desk + Dossier Board",
    );
    const estCard = estHeading.parentElement as HTMLElement;
    assertTokens(estCard, [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    ]);
    assertTokens(estHeading, ["text-[#7c5a00]", "dark:text-[#f5d57a]"]);
    expect(estCard.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    const frontierCallout = screen.getByRole("note", {
      name: /cost-vs-quality frontier callout/i,
    });
    assertGoldActive(frontierCallout);

    // Click model share legend chip to activate solid brushed-gold background (zero color-mix)
    const breakdown = screen.getByTestId("spend-model-breakdown");
    const qwenLegendBtn = within(breakdown)
      .getAllByRole("button")
      .find((btn) => (btn.textContent ?? "").includes("qwen3.5:9b")) as HTMLElement;
    expect(qwenLegendBtn).toBeDefined();
    fireEvent.click(qwenLegendBtn);
    assertTokens(qwenLegendBtn, [
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    ]);
    expect(qwenLegendBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    assertDomZeroColorMixGlassBlur(container);
  });

  it("7. confirms Copy Spend Brief with solid emerald border (border-emerald-300 dark:border-emerald-800) preserving var(--al-green-bg)/var(--al-green-fg) and single ✓ (zero SVG, zero color-mix)", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      const { container } = renderSpendBoardHarness();
      await screen.findByTestId("spend-workspace-tabs");

      const copyBtn = screen.getByTestId("spend-copy-brief-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      assertTokens(copyBtn, ["border-emerald-300", "dark:border-emerald-800"]);
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");
      expect(copyBtn.style.borderColor).toBe("");
      expect(copyBtn).toHaveTextContent("✓ Copied brief");
      expect(copyBtn.querySelectorAll("svg")).toHaveLength(0);

      assertDomZeroColorMixGlassBlur(container);
      assertZeroDuplicateCheckmarksInButtons(container);
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("8. switches brushed-gold SpendBoard workspace tabs, 4-lens Model Sort pills, and Monthly Pace presets (10/30/100) with tick audio and zero color-mix", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const { container } = renderSpendBoardHarness();

    const overviewTab = await screen.findByTestId("spend-tab-overview");
    const ledgerTab = screen.getByTestId("spend-tab-ledger");
    assertGoldActive(overviewTab);

    // 4-lens model sort
    const runsSort = screen.getByTestId("spend-model-sort-runs");
    const costSort = screen.getByTestId("spend-model-sort-cost");
    soundSpy.mockClear();
    fireEvent.click(runsSort);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    assertGoldActive(runsSort);
    fireEvent.click(costSort);
    assertGoldActive(costSort);
    assertDomZeroColorMixGlassBlur(container);

    // Switch to Run Ledger & Pace -> verify Pace presets + Benchmark + Run sort pills
    soundSpy.mockClear();
    fireEvent.click(ledgerTab);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    assertGoldActive(ledgerTab);

    const pace30 = screen.getByTestId("spend-pace-preset-30");
    const pace100 = screen.getByTestId("spend-pace-preset-100");
    assertGoldActive(pace30);
    fireEvent.click(pace100);
    assertGoldActive(pace100);

    const claudeBench = screen.getByTestId("spend-savings-benchmark-claude-sonnet");
    fireEvent.click(claudeBench);
    assertGoldActive(claudeBench);

    const runCostSort = screen.getByTestId("spend-runs-sort-cost");
    fireEvent.click(runCostSort);
    assertGoldActive(runCostSort);

    assertDomZeroColorMixGlassBlur(container);
  });

  it("9. activates Hide $ privacy toggle in solid brushed-gold and masks USD/HKD values across KPIs, Unit Economics, Ollama Savings, and HKEX 0700.HK ledger rows with zero color-mix", async () => {
    const { container } = renderSpendBoardHarness();
    await screen.findByTestId("spend-workspace-tabs");

    const privacyBtn = screen.getByTestId("spend-privacy-toggle-btn");
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    assertGoldActive(privacyBtn);
    expect(screen.getByTestId("spend-kpi-total-cost")).toHaveTextContent("••••");
    expect(screen.getByTestId("spend-unit-economics")).toHaveTextContent("••••");
    assertDomZeroColorMixGlassBlur(container);

    // Switch to Run Ledger & Pace -> savings & HKEX 0700.HK row masked
    fireEvent.click(screen.getByTestId("spend-tab-ledger"));
    expect(screen.getByTestId("spend-savings-usd")).toHaveTextContent("••••");
    const hkCostCell = screen.getByTestId("spend-run-cost-31902");
    expect(hkCostCell).toHaveAttribute("data-masked", "true");
    expect(hkCostCell).toHaveTextContent("••••");
    assertDomZeroColorMixGlassBlur(container);
  });

  it("10. enforces mobile 390x844 wrap safety, zero nested interactives, and zero .al-glass / backdrop-blur across both SpendBoard tabs", async () => {
    const { container } = renderSpendBoardHarness();

    const tabs = await screen.findByTestId("spend-workspace-tabs");
    assertTokens(tabs, ["min-w-0", "max-w-full", "flex-wrap"]);
    assertDomZeroColorMixGlassBlur(container);
    assertZeroNestedInteractives(container);

    fireEvent.click(screen.getByTestId("spend-tab-ledger"));
    const controls = screen.getByTestId("spend-runs-controls");
    assertTokens(controls, ["min-w-0", "max-w-full", "flex-wrap"]);
    assertDomZeroColorMixGlassBlur(container);
    assertZeroNestedInteractives(container);
  });
});

// ── Block 3: AnalystDebateStrip Solid Zero-colormix Behavioral Tests (6 tests)

describe("AnalystDebateStrip — Zero color-mix Solid Light/Dark Editorial Polish", () => {
  it("11. renders Bull vs Bear Clash solid emerald/rose Light & Dark surfaces, dissenting card solid amber border, and Key Point of Tension solid amber border with zero color-mix", () => {
    const { container } = render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        dissent="Export licensing delays vs CoWoS rack backlog."
        analysts={SPLIT_US_DEBATE}
      />,
    );

    const clash = screen.getByTestId("bull-bear-clash");
    const bullSide = clash.querySelector('[data-clash-side="bull"]') as HTMLElement;
    const bearSide = clash.querySelector('[data-clash-side="bear"]') as HTMLElement;

    assertTokens(bullSide, [
      "border-l-[3px]",
      "bg-emerald-50",
      "dark:bg-[#0d241b]",
    ]);
    assertTokens(bearSide, [
      "border-r-[3px]",
      "bg-rose-50",
      "dark:bg-[#2a1219]",
    ]);
    expect(bullSide.getAttribute("style") ?? "").toBe("");
    expect(bearSide.getAttribute("style") ?? "").toBe("");

    const dissentCard = container.querySelector(
      '[data-testid="debate-analyst-card"][data-dissent="true"]',
    ) as HTMLElement;
    assertTokens(dissentCard, ["border-amber-300", "dark:border-amber-800"]);

    const tensionLabel = screen.getByText("Key Point of Tension");
    const tensionBox = tensionLabel.closest("div.rounded-r-xl") as HTMLElement;
    assertTokens(tensionBox, [
      "border-amber-300",
      "border-l-amber-500",
      "dark:border-amber-800",
      "dark:border-l-amber-400",
    ]);
    expect(tensionBox.getAttribute("style") ?? "").toBe("");

    assertDomZeroColorMixGlassBlur(container);
  });

  it("12. confirms Copy Debate in solid emerald (single Check SVG, zero literal ✓) and Save to Note in solid brushed-gold persisting to ticker-notes-store", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        dissent="Export licensing delays vs CoWoS rack backlog."
        analysts={SPLIT_US_DEBATE}
      />,
    );

    const copyBtn = screen.getByTestId("debate-copy-brief-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied");
    assertTokens(copyBtn, SOLID_EMERALD_DEBATE_CLASSES);
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    const saveBtn = screen.getByTestId("debate-save-note-btn");
    fireEvent.click(saveBtn);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn).toHaveTextContent("Saved");
    assertGoldActive(saveBtn);
    expect(saveBtn.textContent).not.toContain("✓");
    expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);

    const savedNote = getTickerNote("NVDA");
    expect(savedNote?.ticker).toBe("NVDA");
    expect(savedNote?.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

    assertDomZeroColorMixGlassBlur(container);
  });

  it("13. composes brushed-gold Stance Filter chips and Sort pills (Default / Conviction / Dissent First) with tick audio and zero color-mix", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        analysts={SPLIT_US_DEBATE}
      />,
    );

    const filterGroup = screen.getByRole("group", {
      name: /filter specialists by stance/i,
    });
    const allChip = within(filterGroup).getByRole("button", { name: /All \(4\)/i });
    const bullChip = within(filterGroup).getByRole("button", {
      name: /Bullish \(2\)/i,
    });
    assertGoldActive(allChip);

    fireEvent.click(bullChip);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    assertGoldActive(bullChip);
    expect(screen.getAllByTestId("debate-analyst-card")).toHaveLength(2);

    fireEvent.click(allChip);
    const dissentSort = screen.getByTestId("debate-sort-dissent");
    fireEvent.click(dissentSort);
    assertGoldActive(dissentSort);
    expect(screen.getAllByTestId("debate-analyst-card")[0]).toHaveAttribute(
      "data-dissent",
      "true",
    );

    assertDomZeroColorMixGlassBlur(container);
  });

  it("14. maintains HKEX 0700.HK bilingual parity across Bull vs Bear Clash, Copy Debate Markdown, Save to Note, and zero color-mix", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { container } = render(
      <AnalystDebateStrip
        ticker="0700.HK"
        agreement="split"
        dissent="Domestic gaming cadence vs WeChat Video Accounts AI ad margin expansion."
        analysts={SPLIT_HK_DEBATE}
      />,
    );

    const strip = screen.getByTestId("analyst-debate-strip");
    expect(strip).toHaveTextContent("0700.HK");
    expect(strip).toHaveTextContent("微信視頻號AI廣告轉化率提升，毛利率穩步擴張。");

    const clash = screen.getByTestId("bull-bear-clash");
    assertTokens(clash.querySelector('[data-clash-side="bull"]') as HTMLElement, [
      "bg-emerald-50",
      "dark:bg-[#0d241b]",
    ]);
    assertTokens(clash.querySelector('[data-clash-side="bear"]') as HTMLElement, [
      "bg-rose-50",
      "dark:bg-[#2a1219]",
    ]);

    await act(async () => {
      fireEvent.click(screen.getByTestId("debate-copy-brief-btn"));
      await Promise.resolve();
    });
    expect(copySpy.mock.calls[0]?.[0]).toContain("# 0700.HK — Specialist Debate Matrix");

    fireEvent.click(screen.getByTestId("debate-save-note-btn"));
    expect(getTickerNote("0700.HK")?.ticker).toBe("0700.HK");

    assertDomZeroColorMixGlassBlur(container);
  });

  it("15. renders unlinked <article> cards, unlinked clash sides, and empty state cleanly with solid borders and zero color-mix", () => {
    const unlinkedDebate: AnalystDebateItem[] = SPLIT_US_DEBATE.map((a) => ({
      ...a,
      card_id: null,
    }));

    const { container, rerender } = render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        dissent="Risk desk flags licensing overhang."
        analysts={unlinkedDebate}
      />,
    );

    const cards = screen.getAllByTestId("debate-analyst-card");
    expect(cards).toHaveLength(4);
    for (const card of cards) {
      expect(card.tagName).toBe("ARTICLE");
    }
    const bullDiv = screen
      .getByTestId("bull-bear-clash")
      .querySelector('[data-clash-side="bull"]') as HTMLElement;
    expect(bullDiv.tagName).toBe("DIV");
    assertDomZeroColorMixGlassBlur(container);

    rerender(<AnalystDebateStrip ticker="NVDA" analysts={[]} />);
    expect(
      screen.getByText(/No specialist views yet for NVDA/i),
    ).toBeInTheDocument();
    assertDomZeroColorMixGlassBlur(container);
  });

  it("16. enforces mobile 390x844 wrap safety, print:hidden controls, zero nested interactives, and zero duplicate checkmarks on AnalystDebateStrip", () => {
    const { container } = render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        dissent="Export licensing delays vs CoWoS rack backlog."
        analysts={SPLIT_US_DEBATE}
      />,
    );

    const strip = screen.getByTestId("analyst-debate-strip");
    assertTokens(strip, ["min-w-0", "max-w-full"]);
    assertTokens(screen.getByTestId("debate-sort-group"), [
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "print:hidden",
    ]);
    assertTokens(
      screen.getByRole("group", { name: /filter specialists by stance/i }),
      ["min-w-0", "max-w-full", "flex-wrap", "print:hidden"],
    );

    assertDomZeroColorMixGlassBlur(container);
    assertZeroNestedInteractives(container);
    assertZeroDuplicateCheckmarksInButtons(container);
  });
});

// ── Block 4: Static Source Hygiene Guards Across ALL 3 Owned Components (4 tests)

describe("Static Source Hygiene Guards — TickerBoard, SpendBoard & AnalystDebateStrip", () => {
  it("17. enforces strictly 0 color-mix( occurrences across TickerBoard.tsx, SpendBoard.tsx, and AnalystDebateStrip.tsx", () => {
    for (const filePath of OWNED_COMPONENT_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      const matches = stripped.match(/color-mix\s*\(/gi) ?? [];
      expect(
        matches,
        `${path.basename(filePath)} must contain 0 color-mix( calls`,
      ).toEqual([]);
    }
  });

  it("18. enforces strictly 0 .al-glass and 0 backdrop-blur across all 3 owned components", () => {
    for (const filePath of OWNED_COMPONENT_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      expect(
        stripped,
        `${path.basename(filePath)} must not contain al-glass`,
      ).not.toMatch(FORBIDDEN_GLASS_RE);
      expect(
        stripped,
        `${path.basename(filePath)} must not contain backdrop-blur`,
      ).not.toMatch(FORBIDDEN_BLUR_RE);
    }
  });

  it("19. enforces strictly 0 translucent /10 /15 /20 Tailwind opacity classes and 0 dark:bg-*-950/ across all 3 owned components", () => {
    for (const filePath of OWNED_COMPONENT_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      expect(
        stripped,
        `${path.basename(filePath)} must not contain /10, /15, or /20 opacity utilities`,
      ).not.toMatch(TRANSLUCENT_SLASH_OPACITY_RE);
      expect(
        stripped,
        `${path.basename(filePath)} must not contain dark:bg-*-950/`,
      ).not.toMatch(DARK_950_TRANSLUCENT_RE);
    }
  });

  it("20. enforces strictly 0 private host paths/handles, 0 duplicate checkmarks, and solid Light/Dark editorial classes across all 3 owned components", () => {
    for (const filePath of OWNED_COMPONENT_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripTsxCommentsPreserveLines(raw);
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
      expect(
        stripped,
        `${name} must not pair <Check> SVG with literal ✓`,
      ).not.toMatch(/<Check\b[^>]*\/>[\s\S]{0,80}✓/);

      for (const token of GOLD_ACTIVE_CLASSES) {
        expect(stripped, `${name} should contain ${token}`).toContain(token);
      }
    }

    // Specific solid Light/Dark editorial border verifications per owned component
    const tickerSrc = stripTsxCommentsPreserveLines(
      fs.readFileSync(TICKER_BOARD_PATH, "utf8"),
    );
    expect(tickerSrc).toContain("border-emerald-300");
    expect(tickerSrc).toContain("dark:border-emerald-800");
    expect(tickerSrc).toContain("border-amber-300");
    expect(tickerSrc).toContain("dark:border-amber-800");

    const spendSrc = stripTsxCommentsPreserveLines(
      fs.readFileSync(SPEND_BOARD_PATH, "utf8"),
    );
    expect(spendSrc).toContain("border-emerald-300");
    expect(spendSrc).toContain("dark:border-emerald-800");

    const debateSrc = stripTsxCommentsPreserveLines(
      fs.readFileSync(DEBATE_STRIP_PATH, "utf8"),
    );
    expect(debateSrc).toContain("border-amber-300");
    expect(debateSrc).toContain("dark:border-amber-800");
    expect(debateSrc).toContain("dark:bg-[#0d241b]");
    expect(debateSrc).toContain("dark:bg-[#2a1219]");
  });
});
