/**
 * Cycle 247 — Track 247C (`371st` Vitest Suite — Shattering `9,000+` Total
 * Automated Tests Landmark, EXACTLY `20` tests):
 * `TickerBoard` Concise `Board Coverage & Evidence` Pill (`summarizeBoardCoverage`
 * + `ticker-board-coverage-pill`), Solid Light/Dark Emerald & Brushed-Gold Craft,
 * US (`NVDA`) + HKEX (`0700.HK`) Parity, Tab Coexistence & Full 13-Layer CI Fortress.
 *
 * - Block 1 — `summarizeBoardCoverage` Pure Helper Unit Tests (8 tests):
 *   1. Empty / null / undefined cards -> `empty` tier (`0/4`, `null`, `0`) & custom `totalDesks`.
 *   2. 2/4 partial desks with high confidence -> `partial` tier & accurate source sum.
 *   3. 4/4 desks with `< 75%` evidence (`74%` boundary) -> `partial` tier.
 *   4. 4/4 desks with `>= 75%` evidence (`75%` boundary & `87%` NVDA suite) -> `complete` tier.
 *   5. Non-finite / `NaN` / `Infinity` / `-Infinity` / `null` confidence resilience.
 *   6. Distinct active specialist deduplication (latest per `agent_id`, ignores archived, handles `agent_id: null`).
 *   7. Source count aggregation across US (`NVDA`) & HKEX (`0700.HK`) including `sources: null` / `[]`.
 *   8. Dynamic `totalDesks` expansion (`Math.max(4, coveredDesks)`), invalid `totalDesks` fallback, and input immutability.
 *
 * - Block 2 — Rendered `<TickerBoard />` Coverage Pill Integration Tests (8 tests):
 *   9. Complete US (`NVDA`) 4/4 high-evidence render -> solid emerald Light/Dark pill & exact copy.
 *  10. Partial US (`NVDA`) 2/4 render -> solid brushed-gold Light/Dark pill & exact copy.
 *  11. Full 4/4 desks with `< 75%` avg evidence -> solid brushed-gold `partial` tier pill.
 *  12. Cleanly hidden when 0 cards exist (zero empty clutter) and when switching to `Sector` scope.
 *  13. Omits `avg evid.` when all confidences are non-finite/null and omits `sources` when source count is `0`.
 *  14. HKEX (`0700.HK`) parity: complete solid emerald pill alongside bilingual header + live US <-> HKEX switch.
 *  15. Coexists seamlessly across all 3 workspace tabs (`Overview`, `Full Dossier`, `Trade Plan & Factors`), sort bar & overnight disclosure.
 *  16. Non-interactive `<span>` semantics with mobile wrap safety (`min-w-0 max-w-full flex-wrap tabular-nums`) & zero nested interactives.
 *
 * - Block 3 — Complete 13-Layer CI Hygiene Fortress Static & Rendered DOM Audits (4 tests):
 *  17. Static Layers 1–13 audit on `TickerBoard.tsx` (`0` glass/blur/color-mix, `0` non-scrim `/NN`, `0` rgba/hsla/hex-alpha/slash-alpha).
 *  18. Rendered DOM Layers 1–13 audit across BOTH emerald (`complete`) & brushed-gold (`partial`) `<TickerBoard />` states.
 *  19. Pure `useMemo` derivation guard (zero sync `setState` in `useEffect`) + non-vacuous Layer 12 & 13 scanner proofs.
 *  20. Privacy & copy hygiene guard (`0` private host paths, `0` personal handles, `0` duplicate checkmarks).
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
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearTickerHeroCatalystCache,
  clearTickerHeroQuoteCache,
  summarizeBoardCoverage,
  TickerBoard,
  type BoardCoverageSummary,
  type BoardCoverageTier,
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

// ── File Paths & 13-Layer CI Hygiene Fortress Scanners ───────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const TICKER_BOARD_PATH = path.join(SRC_ROOT, "components", "TickerBoard.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "ticker-board-coverage-pill-9000th-landmark.test.tsx",
);

const EMERALD_COMPLETE_TOKENS = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-700",
  "dark:border-emerald-700",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const GOLD_PARTIAL_TOKENS = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const LAYER_12A_BRACKET_ALPHA_RE =
  /(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/;
const LAYER_12B_ANY_ALPHA_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const ALLOWED_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;
const LAYER_13A_RGBA_HSLA_RE = /\b(?:rgba|hsla)\s*\(/i;
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function findNonScrimAlphaTokens(text: string): string[] {
  const hits: string[] = [];
  for (const match of ` ${text} `.matchAll(LAYER_12B_ANY_ALPHA_GLOBAL_RE)) {
    const token = match[1] ?? "";
    if (!ALLOWED_SCRIM_RE.test(token)) {
      hits.push(token);
    }
  }
  return hits;
}

function assertElementClasses(el: HTMLElement, tokens: readonly string[]): void {
  for (const token of tokens) {
    expect(el.className).toContain(token);
  }
}

function assertDomThirteenLayerClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";

    for (const val of [cls, styleAttr]) {
      expect(val).not.toMatch(COLOR_MIX_RE);
      expect(val).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(val).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(val).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(val).not.toMatch(BACKDROP_FILTER_RE);
    }

    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);

    const isThirdPartySlot = el.getAttribute("data-slot") === "button";
    if (!isThirdPartySlot) {
      expect(
        findNonScrimAlphaTokens(cls),
        `Unexpected non-scrim /NN alpha token on <${el.tagName.toLowerCase()}>`,
      ).toEqual([]);
    }
  }
}

// ── Shared Fixtures ──────────────────────────────────────────────────────────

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

function makeSources(count: number, ticker: string) {
  const isHk = ticker.toUpperCase().endsWith(".HK");
  return Array.from({ length: count }, (_, idx) => ({
    url: isHk
      ? `https://www.hkexnews.hk/listedco/2026/0700-${idx + 1}.pdf`
      : `https://www.sec.gov/Archives/edgar/data/1045810/doc-${idx + 1}.htm`,
    title: isHk ? `HKEXnews filing #${idx + 1}` : `SEC Form 10-Q #${idx + 1}`,
    domain: isHk ? "hkexnews.hk" : "sec.gov",
  }));
}

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.toUpperCase().endsWith(".HK");
  const spot = isHk ? 485.6 : 196.4;
  return {
    id: isHk ? 9701 : 9601,
    ticker,
    run_id: isHk ? "run-hk-247c" : "run-us-247c",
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
    confidence: 0.88,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    horizons: {
      short: { stance: "BUY", conviction: 4, why: "Holds above 20d SMA." },
    },
    price_snapshot: [
      {
        ticker,
        currency: isHk ? "HKD" : "USD",
        price: spot,
        change_1d_pct: isHk ? 1.9 : 1.4,
        change_1w_pct: 3.8,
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
        rsi_14: 57.0,
        macd_signal: "bullish",
        sma_20: Number((spot * 0.97).toFixed(2)),
        sma_50: Number((spot * 0.94).toFixed(2)),
        support_level: isHk ? 462.0 : 186.0,
        resistance_level: isHk ? 524.0 : 220.0,
      },
    ],
    sources: makeSources(1, ticker),
    numerical_claims: [
      {
        claim: isHk ? "Gross margin 53.8%" : "Data Center revenue +42% YoY",
        verified: true,
        source: isHk ? "HKEXnews" : "SEC 10-Q",
      },
    ],
    sector_context: isHk ? "HK Internet" : "AI Semiconductors",
    created_at: "2026-12-25T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

const NVDA_COMPLETE_CARDS: SignalCard[] = [
  makeCard({ id: 9601, ticker: "NVDA", agent_id: 1, confidence: 0.91, sources: makeSources(2, "NVDA") }),
  makeCard({ id: 9602, ticker: "NVDA", agent_id: 2, confidence: 0.87, sources: makeSources(2, "NVDA") }),
  makeCard({ id: 9603, ticker: "NVDA", agent_id: 3, confidence: 0.84, sources: makeSources(1, "NVDA") }),
  makeCard({ id: 9604, ticker: "NVDA", agent_id: 4, confidence: 0.85, sources: makeSources(1, "NVDA") }),
];

const NVDA_PARTIAL_TWO_CARDS: SignalCard[] = [
  makeCard({ id: 9611, ticker: "NVDA", agent_id: 1, confidence: 0.91, sources: makeSources(2, "NVDA") }),
  makeCard({ id: 9612, ticker: "NVDA", agent_id: 2, confidence: 0.87, sources: makeSources(1, "NVDA") }),
];

const NVDA_LOW_EVIDENCE_FOUR_CARDS: SignalCard[] = [
  makeCard({ id: 9621, ticker: "NVDA", agent_id: 1, confidence: 0.68, sources: makeSources(1, "NVDA") }),
  makeCard({ id: 9622, ticker: "NVDA", agent_id: 2, confidence: 0.71, sources: makeSources(1, "NVDA") }),
  makeCard({ id: 9623, ticker: "NVDA", agent_id: 3, confidence: 0.72, sources: makeSources(1, "NVDA") }),
  makeCard({ id: 9624, ticker: "NVDA", agent_id: 4, confidence: 0.73, sources: makeSources(1, "NVDA") }),
];

const HK_COMPLETE_CARDS: SignalCard[] = [
  makeCard({ id: 9701, ticker: "0700.HK", agent_id: 1, confidence: 0.88, sources: makeSources(2, "0700.HK") }),
  makeCard({ id: 9702, ticker: "0700.HK", agent_id: 2, confidence: 0.85, sources: makeSources(2, "0700.HK") }),
  makeCard({ id: 9703, ticker: "0700.HK", agent_id: 3, confidence: 0.82, sources: makeSources(2, "0700.HK") }),
  makeCard({ id: 9704, ticker: "0700.HK", agent_id: 4, confidence: 0.81, sources: makeSources(2, "0700.HK") }),
];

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

let activeClients: QueryClient[] = [];

function renderBoard(
  initialTicker = "NVDA",
  options?: { rerenderable?: boolean },
) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(qc);

  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>{children}</OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>
    );
  }

  void options;
  return render(<TickerBoard initialTicker={initialTicker} />, {
    wrapper: Wrapper,
  });
}

function setupBoardMocks(
  cardsByTicker: Record<string, SignalCard[]> = { NVDA: NVDA_COMPLETE_CARDS },
  agents: AgentSummary[] = FOUR_AGENTS,
): void {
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
  apiControl.fetchSignals.mockImplementation(
    async (params?: { ticker?: string }) => {
      const key = (params?.ticker ?? "NVDA").trim().toUpperCase();
      const items = cardsByTicker[key] ?? [];
      return { items, total: items.length, page: 1, page_size: 50 };
    },
  );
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
  apiControl.fetchWatchlist.mockResolvedValue([]);
  apiControl.fetchMarkets.mockResolvedValue([]);
  apiControl.fetchMarketCatalysts.mockResolvedValue({
    as_of: "2026-12-25T10:00:00Z",
    items: [],
  });
  apiControl.fetchMarketQuotes.mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    scanned_at: 1766656800,
    count: 0,
    rows: [],
  });
  apiControl.fetchMarketSectorCatalog.mockImplementation(
    async (mkt?: string) => {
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
    },
  );
  apiControl.fetchTickerDossier.mockResolvedValue(null);
  apiControl.fetchPipelineHealth.mockResolvedValue(makeHealth());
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
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
  setupBoardMocks();
});

afterEach(() => {
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  clearAllLevelAlerts();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  window.history.replaceState({}, "", "/tickers");
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — summarizeBoardCoverage Pure Helper Unit Tests (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — summarizeBoardCoverage pure helper (8 tests)", () => {
  // 1
  it("1. returns empty tier for [], null, and undefined inputs and honors custom totalDesks", () => {
    const emptyExpected: BoardCoverageSummary = {
      coveredDesks: 0,
      totalDesks: 4,
      avgEvidencePct: null,
      totalCitedSources: 0,
      tier: "empty",
    };

    expect(summarizeBoardCoverage([])).toEqual(emptyExpected);
    expect(summarizeBoardCoverage(null)).toEqual(emptyExpected);
    expect(summarizeBoardCoverage(undefined)).toEqual(emptyExpected);
    expect(summarizeBoardCoverage([], 6)).toEqual({
      coveredDesks: 0,
      totalDesks: 6,
      avgEvidencePct: null,
      totalCitedSources: 0,
      tier: "empty",
    });
  });

  // 2
  it("2. returns partial tier for 2/4 desks even when average evidence exceeds 75%", () => {
    const summary = summarizeBoardCoverage(NVDA_PARTIAL_TWO_CARDS, 4);
    expect(summary).toEqual({
      coveredDesks: 2,
      totalDesks: 4,
      avgEvidencePct: 89,
      totalCitedSources: 3,
      tier: "partial",
    });
  });

  // 3
  it("3. returns partial tier when 4/4 desks are covered but mean evidence is strictly below 75%", () => {
    const boundaryBelow75 = [
      makeCard({ id: 1, agent_id: 1, confidence: 0.72, sources: makeSources(1, "NVDA") }),
      makeCard({ id: 2, agent_id: 2, confidence: 0.74, sources: makeSources(1, "NVDA") }),
      makeCard({ id: 3, agent_id: 3, confidence: 0.75, sources: makeSources(1, "NVDA") }),
      makeCard({ id: 4, agent_id: 4, confidence: 0.75, sources: makeSources(1, "NVDA") }),
    ];

    const summary = summarizeBoardCoverage(boundaryBelow75, 4);
    // (72 + 74 + 75 + 75) / 4 = 74
    expect(summary.coveredDesks).toBe(4);
    expect(summary.totalDesks).toBe(4);
    expect(summary.avgEvidencePct).toBe(74);
    expect(summary.totalCitedSources).toBe(4);
    expect(summary.tier).toBe("partial");
  });

  // 4
  it("4. returns complete tier at exact 75% boundary and rounds mean confidence * 100 across 4/4 NVDA desks", () => {
    const exactBoundary = [
      makeCard({ id: 11, agent_id: 1, confidence: 0.75, sources: makeSources(1, "NVDA") }),
      makeCard({ id: 12, agent_id: 2, confidence: 0.75, sources: makeSources(1, "NVDA") }),
      makeCard({ id: 13, agent_id: 3, confidence: 0.75, sources: makeSources(1, "NVDA") }),
      makeCard({ id: 14, agent_id: 4, confidence: 0.75, sources: makeSources(1, "NVDA") }),
    ];
    const expectedTier: BoardCoverageTier = "complete";
    expect(summarizeBoardCoverage(exactBoundary, 4)).toEqual({
      coveredDesks: 4,
      totalDesks: 4,
      avgEvidencePct: 75,
      totalCitedSources: 4,
      tier: expectedTier,
    });

    // NVDA_COMPLETE_CARDS: (91 + 87 + 84 + 85) / 4 = 86.75 -> 87
    expect(summarizeBoardCoverage(NVDA_COMPLETE_CARDS, 4)).toEqual({
      coveredDesks: 4,
      totalDesks: 4,
      avgEvidencePct: 87,
      totalCitedSources: 6,
      tier: "complete",
    });
  });

  // 5
  it("5. stays resilient against NaN, Infinity, -Infinity, and null confidence values", () => {
    const mixedBad = [
      makeCard({ id: 21, agent_id: 1, confidence: Number.NaN, sources: makeSources(1, "NVDA") }),
      makeCard({ id: 22, agent_id: 2, confidence: Number.POSITIVE_INFINITY, sources: makeSources(2, "NVDA") }),
      makeCard({ id: 23, agent_id: 3, confidence: 0.82, sources: makeSources(1, "NVDA") }),
      makeCard({ id: 24, agent_id: 4, confidence: 0.86, sources: makeSources(1, "NVDA") }),
    ];
    expect(summarizeBoardCoverage(mixedBad, 4)).toEqual({
      coveredDesks: 4,
      totalDesks: 4,
      avgEvidencePct: 84,
      totalCitedSources: 5,
      tier: "complete",
    });

    const allNonFinite = [
      makeCard({ id: 25, agent_id: 1, confidence: Number.NaN, sources: makeSources(2, "NVDA") }),
      makeCard({ id: 26, agent_id: 2, confidence: Number.NEGATIVE_INFINITY, sources: makeSources(1, "NVDA") }),
      makeCard({ id: 27, agent_id: 3, confidence: null, sources: [] }),
      makeCard({ id: 28, agent_id: 4, confidence: Number.POSITIVE_INFINITY, sources: null }),
    ];
    expect(summarizeBoardCoverage(allNonFinite, 4)).toEqual({
      coveredDesks: 4,
      totalDesks: 4,
      avgEvidencePct: null,
      totalCitedSources: 3,
      tier: "partial",
    });
  });

  // 6
  it("6. deduplicates duplicate agent_id cards keeping newest active card, ignores archived cards, and preserves distinct agent_id: null cards", () => {
    const cards: SignalCard[] = [
      makeCard({
        id: 31,
        agent_id: 1,
        confidence: 0.5,
        sources: makeSources(1, "NVDA"),
        created_at: "2026-12-20T08:00:00Z",
        status: "active",
      }),
      makeCard({
        id: 32,
        agent_id: 1,
        confidence: 0.9,
        sources: makeSources(3, "NVDA"),
        created_at: "2026-12-25T08:00:00Z",
        status: "active",
      }),
      makeCard({
        id: 33,
        agent_id: 2,
        confidence: 0.95,
        sources: makeSources(5, "NVDA"),
        created_at: "2026-12-25T09:00:00Z",
        status: "archived",
      }),
      makeCard({
        id: 34,
        agent_id: null,
        confidence: 0.8,
        sources: makeSources(2, "NVDA"),
        created_at: "2026-12-25T09:30:00Z",
        status: "active",
      }),
    ];

    expect(summarizeBoardCoverage(cards, 4)).toEqual({
      coveredDesks: 2,
      totalDesks: 4,
      avgEvidencePct: 85,
      totalCitedSources: 5,
      tier: "partial",
    });
  });

  // 7
  it("7. aggregates cited source counts across US (NVDA) and HKEX (0700.HK) desks while tolerating null or empty sources", () => {
    // HK_COMPLETE_CARDS: (88 + 85 + 82 + 81) / 4 = 84, 8 total sources
    expect(summarizeBoardCoverage(HK_COMPLETE_CARDS, 4)).toEqual({
      coveredDesks: 4,
      totalDesks: 4,
      avgEvidencePct: 84,
      totalCitedSources: 8,
      tier: "complete",
    });

    const sparseSources = [
      makeCard({ id: 41, ticker: "0700.HK", agent_id: 1, confidence: 0.8, sources: null }),
      makeCard({ id: 42, ticker: "0700.HK", agent_id: 2, confidence: 0.82, sources: [] }),
    ];
    expect(summarizeBoardCoverage(sparseSources, 4)).toEqual({
      coveredDesks: 2,
      totalDesks: 4,
      avgEvidencePct: 81,
      totalCitedSources: 0,
      tier: "partial",
    });
  });

  // 8
  it("8. expands totalDesks dynamically for >4 desks, ignores invalid totalDesks values, and never mutates frozen inputs", () => {
    const fiveFrozen = Object.freeze([
      Object.freeze(makeCard({ id: 51, agent_id: 1, confidence: 0.8, sources: makeSources(1, "NVDA") })),
      Object.freeze(makeCard({ id: 52, agent_id: 2, confidence: 0.82, sources: makeSources(1, "NVDA") })),
      Object.freeze(makeCard({ id: 53, agent_id: 3, confidence: 0.84, sources: makeSources(1, "NVDA") })),
      Object.freeze(makeCard({ id: 54, agent_id: 4, confidence: 0.86, sources: makeSources(1, "NVDA") })),
      Object.freeze(makeCard({ id: 55, agent_id: 5, confidence: 0.88, sources: makeSources(2, "NVDA") })),
    ]);

    expect(summarizeBoardCoverage(fiveFrozen)).toEqual({
      coveredDesks: 5,
      totalDesks: 5,
      avgEvidencePct: 84,
      totalCitedSources: 6,
      tier: "complete",
    });

    // Invalid totalDesks (0, -2, NaN) safely falls back to Math.max(4, coveredDesks)
    expect(summarizeBoardCoverage(NVDA_PARTIAL_TWO_CARDS, 0).totalDesks).toBe(4);
    expect(summarizeBoardCoverage(NVDA_PARTIAL_TWO_CARDS, -2).totalDesks).toBe(4);
    expect(summarizeBoardCoverage(NVDA_PARTIAL_TWO_CARDS, Number.NaN).totalDesks).toBe(4);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Rendered <TickerBoard /> Coverage Pill Integration Tests (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Rendered <TickerBoard /> Coverage & Evidence Pill (8 tests)", () => {
  // 9
  it("9. renders solid emerald complete coverage pill with exact copy on full 4/4 high-evidence US (NVDA) board", async () => {
    setupBoardMocks({ NVDA: NVDA_COMPLETE_CARDS });
    renderBoard("NVDA");

    const pill = await screen.findByTestId("ticker-board-coverage-pill");
    expect(pill).toHaveAttribute("data-coverage-tier", "complete");
    expect(pill).toHaveTextContent("4/4 desks · 87% avg evid. · 6 sources");
    assertElementClasses(pill, EMERALD_COMPLETE_TOKENS);
    expect(pill.className).not.toContain("bg-[#fef9eb]");
  });

  // 10
  it("10. renders solid brushed-gold partial coverage pill with exact copy on 2/4 partial US (NVDA) coverage", async () => {
    setupBoardMocks({ NVDA: NVDA_PARTIAL_TWO_CARDS });
    renderBoard("NVDA");

    const pill = await screen.findByTestId("ticker-board-coverage-pill");
    expect(pill).toHaveAttribute("data-coverage-tier", "partial");
    expect(pill).toHaveTextContent("2/4 desks · 89% avg evid. · 3 sources");
    assertElementClasses(pill, GOLD_PARTIAL_TOKENS);
    expect(pill.className).not.toContain("bg-emerald-50");
  });

  // 11
  it("11. renders solid brushed-gold partial pill when 4/4 desks exist but average evidence is below 75%", async () => {
    setupBoardMocks({ NVDA: NVDA_LOW_EVIDENCE_FOUR_CARDS });
    renderBoard("NVDA");

    const pill = await screen.findByTestId("ticker-board-coverage-pill");
    // (68 + 71 + 72 + 73) / 4 = 71
    expect(pill).toHaveAttribute("data-coverage-tier", "partial");
    expect(pill).toHaveTextContent("4/4 desks · 71% avg evid. · 4 sources");
    assertElementClasses(pill, GOLD_PARTIAL_TOKENS);
  });

  // 12
  it("12. hides ticker-board-coverage-pill cleanly at 0 cards and in Sector scope (zero clutter)", async () => {
    setupBoardMocks({ NVDA: [] });
    const first = renderBoard("NVDA");

    await screen.findByTestId("desk-lane-card-1");
    expect(
      screen.queryByTestId("ticker-board-coverage-pill"),
    ).not.toBeInTheDocument();
    first.unmount();

    // Populated NVDA -> switching to Sector scope hides single-stock coverage pill cleanly
    setupBoardMocks({ NVDA: NVDA_COMPLETE_CARDS });
    renderBoard("NVDA");
    await screen.findByTestId("ticker-board-coverage-pill");

    fireEvent.click(screen.getByRole("button", { name: /^Sector$/i }));
    await waitFor(() =>
      expect(
        screen.queryByTestId("ticker-board-coverage-pill"),
      ).not.toBeInTheDocument(),
    );
  });

  // 13
  it("13. omits avg evid. cleanly when confidences are non-finite/null and omits sources cleanly when zero sources exist", async () => {
    setupBoardMocks({
      NVDA: [
        makeCard({ id: 9631, agent_id: 1, confidence: null, sources: makeSources(1, "NVDA") }),
        makeCard({ id: 9632, agent_id: 2, confidence: Number.NaN, sources: makeSources(1, "NVDA") }),
      ],
    });
    const first = renderBoard("NVDA");

    const noEvidPill = await screen.findByTestId("ticker-board-coverage-pill");
    expect(noEvidPill).toHaveAttribute("data-coverage-tier", "partial");
    expect(noEvidPill.textContent).toBe("2/4 desks · 2 sources");
    expect(noEvidPill.textContent).not.toContain("avg evid.");
    first.unmount();

    setupBoardMocks({
      NVDA: [
        makeCard({ id: 9641, agent_id: 1, confidence: 0.86, sources: [] }),
        makeCard({ id: 9642, agent_id: 2, confidence: 0.86, sources: [] }),
        makeCard({ id: 9643, agent_id: 3, confidence: 0.86, sources: null }),
        makeCard({ id: 9644, agent_id: 4, confidence: 0.86, sources: [] }),
      ],
    });
    renderBoard("NVDA");

    const noSourcesPill = await screen.findByTestId("ticker-board-coverage-pill");
    expect(noSourcesPill).toHaveAttribute("data-coverage-tier", "complete");
    expect(noSourcesPill.textContent).toBe("4/4 desks · 86% avg evid.");
    expect(noSourcesPill.textContent).not.toContain("sources");
  });

  // 14
  it("14. delivers full HKEX (0700.HK) parity with bilingual header and updates cleanly on US <-> HKEX ticker switches", async () => {
    setupBoardMocks({
      NVDA: NVDA_PARTIAL_TWO_CARDS,
      "0700.HK": HK_COMPLETE_CARDS,
    });
    const { rerender } = renderBoard("0700.HK");

    const hkPill = await screen.findByTestId("ticker-board-coverage-pill");
    expect(hkPill).toHaveAttribute("data-coverage-tier", "complete");
    expect(hkPill).toHaveTextContent("4/4 desks · 84% avg evid. · 8 sources");
    assertElementClasses(hkPill, EMERALD_COMPLETE_TOKENS);
    expect(
      screen.getByTestId("decision-hero-bilingual-name"),
    ).toHaveTextContent("Tencent");

    // Switch to NVDA (partial 2/4) -> pill transitions cleanly to brushed-gold
    rerender(<TickerBoard initialTicker="NVDA" />);
    await waitFor(() => {
      const usPill = screen.getByTestId("ticker-board-coverage-pill");
      expect(usPill).toHaveAttribute("data-coverage-tier", "partial");
      expect(usPill).toHaveTextContent("2/4 desks · 89% avg evid. · 3 sources");
      assertElementClasses(usPill, GOLD_PARTIAL_TOKENS);
    });
  });

  // 15
  it("15. coexists cleanly with all 3 TickerBoard workspace tabs, specialist sort bar, and Overnight disclosure", async () => {
    setupBoardMocks({ NVDA: NVDA_COMPLETE_CARDS });
    renderBoard("NVDA");

    const pill = await screen.findByTestId("ticker-board-coverage-pill");
    expect(pill).toHaveTextContent("4/4 desks · 87% avg evid. · 6 sources");
    expect(screen.getByTestId("desk-specialist-sort-bar")).toBeInTheDocument();
    expect(
      screen.getByTestId("ticker-board-overnight-section"),
    ).toBeInTheDocument();

    // Switch to Full Dossier tab -> coverage pill stays mounted and accurate
    fireEvent.click(screen.getByTestId("desk-tab-dossier"));
    expect(screen.getByTestId("desk-tab-dossier")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("ticker-board-coverage-pill")).toHaveTextContent(
      "4/4 desks · 87% avg evid. · 6 sources",
    );

    // Switch to Trade Plan & Factors tab -> coverage pill stays mounted and accurate
    fireEvent.click(screen.getByTestId("desk-tab-plan"));
    expect(screen.getByTestId("desk-tab-plan")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("ticker-board-coverage-pill")).toHaveTextContent(
      "4/4 desks · 87% avg evid. · 6 sources",
    );

    // Return to Overview -> specialist cards & sort bar coexist intact
    fireEvent.click(screen.getByTestId("desk-tab-overview"));
    expect(screen.getByTestId("desk-lane-card-1")).toBeInTheDocument();
    expect(screen.getByTestId("ticker-board-coverage-pill")).toHaveAttribute(
      "data-coverage-tier",
      "complete",
    );
  });

  // 16
  it("16. renders ticker-board-coverage-pill as a non-interactive <span> with mobile wrap classes (min-w-0 max-w-full flex-wrap tabular-nums)", async () => {
    setupBoardMocks({ NVDA: NVDA_COMPLETE_CARDS });
    renderBoard("NVDA");

    const pill = await screen.findByTestId("ticker-board-coverage-pill");
    expect(pill.tagName).toBe("SPAN");
    expect(pill.closest("a")).toBeNull();
    expect(pill.closest("button")).toBeNull();
    expect(
      pill.querySelectorAll("a, button, input, select, textarea"),
    ).toHaveLength(0);
    assertElementClasses(pill, [
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "tabular-nums",
    ]);
    expect(pill.parentElement?.className ?? "").toContain("min-w-0");
    expect(pill.parentElement?.className ?? "").toContain("max-w-full");
    expect(pill.parentElement?.className ?? "").toContain("flex-wrap");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Complete 13-Layer CI Hygiene Fortress Static & DOM Audits (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — 13-Layer CI Hygiene Fortress Static & DOM Audits (4 tests)", () => {
  // 17
  it("17. Static Layers 1–13 Fortress audit on TickerBoard.tsx enforces 0 forbidden glass/blur/color-mix/non-scrim-alpha/rgba/hsla/hex8/slash-alpha tokens", () => {
    const raw = fs.readFileSync(TICKER_BOARD_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    expect(raw).toContain("export type BoardCoverageTier");
    expect(raw).toContain("export interface BoardCoverageSummary");
    expect(raw).toContain("export function summarizeBoardCoverage");
    expect(raw).toContain('data-testid="ticker-board-coverage-pill"');

    for (const content of [stripped, raw]) {
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(BACKDROP_FILTER_RE);
      expect(content).not.toMatch(COLOR_MIX_RE);
      expect(content).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(content).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    }

    const lines = stripped.split(/\r?\n/);
    const nonScrimViolations: string[] = [];
    for (let i = 0; i < lines.length; i += 1) {
      for (const token of findNonScrimAlphaTokens(lines[i] ?? "")) {
        nonScrimViolations.push(`line ${i + 1}: ${token}`);
      }
    }
    expect(nonScrimViolations).toEqual([]);
  });

  // 18
  it("18. Rendered DOM Layers 1–13 Fortress audit passes across BOTH complete (emerald) and partial (brushed-gold) TickerBoard states", async () => {
    setupBoardMocks({ NVDA: NVDA_COMPLETE_CARDS });
    const completeRender = renderBoard("NVDA");
    const completePill = await screen.findByTestId("ticker-board-coverage-pill");
    expect(completePill).toHaveAttribute("data-coverage-tier", "complete");
    assertDomThirteenLayerClean(completeRender.container);
    completeRender.unmount();

    setupBoardMocks({ "0700.HK": [HK_COMPLETE_CARDS[0], HK_COMPLETE_CARDS[1]] });
    const partialRender = renderBoard("0700.HK");
    const partialPill = await screen.findByTestId("ticker-board-coverage-pill");
    expect(partialPill).toHaveAttribute("data-coverage-tier", "partial");
    assertDomThirteenLayerClean(partialRender.container);
  });

  // 19
  it("19. verifies pure useMemo coverage derivation (zero sync setState in useEffect) and non-vacuous Layer 12 & 13 scanner proofs", () => {
    const source = stripCommentsPreserveLines(
      fs.readFileSync(TICKER_BOARD_PATH, "utf8"),
    );

    expect(source).toMatch(
      /const\s+boardCoverage\s*=\s*useMemo\s*\(\s*\(\)\s*=>\s*summarizeBoardCoverage\(/,
    );
    expect(source).not.toMatch(/setBoardCoverage\s*\(/);

    // Non-vacuous positive & negative scanner proofs for Layers 12 & 13
    expect(
      findNonScrimAlphaTokens(
        "bg-emerald-500/15 border-[var(--al-gold)]/40 ring-amber-400/30 bg-black/50",
      ),
    ).toEqual([
      "bg-emerald-500/15",
      "border-[var(--al-gold)]/40",
      "ring-amber-400/30",
    ]);
    expect(
      findNonScrimAlphaTokens(
        "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300",
      ),
    ).toEqual([]);
    expect(LAYER_13A_RGBA_HSLA_RE.test("rgba(16, 185, 129, 0.12)")).toBe(true);
    expect(LAYER_13A_RGBA_HSLA_RE.test("hsla(42, 80%, 50%, 0.2)")).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#0d241b80")).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#0d241b")).toBe(false);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(0.7 0.1 160 / 15%)")).toBe(
      true,
    );
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(0.7 0.1 160)")).toBe(false);
  });

  // 20
  it("20. enforces privacy & copy hygiene (0 local host paths, 0 personal handles, 0 duplicate checkmarks) across TickerBoard.tsx and this 371st suite", () => {
    expect(`sample ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`sample ${FORBIDDEN_MAC_PATH}demo`).toContain(FORBIDDEN_MAC_PATH);
    expect(`sample ${FORBIDDEN_HOME_PATH}demo`).toContain(FORBIDDEN_HOME_PATH);
    expect(`sample ${FORBIDDEN_HANDLE}`).toContain(FORBIDDEN_HANDLE);
    expect(`sample ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [TICKER_BOARD_PATH, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const label = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
      expect(raw, `${label} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label} Linux home path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(raw.toLowerCase(), `${label} personal handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${label} duplicate checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});
