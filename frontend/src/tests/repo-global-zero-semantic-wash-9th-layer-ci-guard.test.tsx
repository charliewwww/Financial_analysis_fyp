/**
 * Historic Milestone Cycle 227 — Track 227B (`311th` Vitest Suite, EXACTLY `20` tests):
 * 9th Permanent Repo-Wide CI Hygiene Layer Across ALL `120 / 120` Frontend TSX/TS Files
 * (`29` `src/app/` + `91` `src/components/`, `>= 122` total incl. `*.css`) — `0` Semantic
 * Translucent Background Washes (`bg-(background|muted|card|popover|secondary|accent|primary|destructive|input)/\d+`)
 * + Behavioral RTL Verification across `Badge`, `Button`, `SettingsPage`, `SignalDetailPage`, & `TickerBoard`.
 *
 * - Block 1 — 9th Permanent Repo-Wide CI Hygiene Layer (6 tests):
 *   1. Enforces `0` semantic translucent background washes (`bg-(background|muted|card|popover|secondary|accent|primary|destructive|input)/\d+`)
 *      across ALL `>= 120` `.ts`/`.tsx` files (`app` `>= 29` + `components` `>= 91`) with non-vacuous fixtures,
 *      and verifies solid Light/Dark replacements across all 5 Track 227B owned source files.
 *   2. Enforces Prior Layers 1–3 (`0` `color-mix(`, `0` `.al-glass`, `0` `backdrop-blur`, `0` CSS `backdrop-filter`)
 *      across ALL `>= 122` frontend files (`app` + `components` + `*.css`) with non-vacuous fixtures.
 *   3. Enforces Prior Layers 4–5 (`0` `/10|/15|/20` translucent palette washes & `0` `dark:bg-*-950/`)
 *      across ALL `>= 120` TSX/TS files with non-vacuous fixtures.
 *   4. Enforces Prior Layers 6 & 8 (`0` non-scrim translucent `bg-(white|slate|zinc|amber|emerald|rose|red|green)(-\d+)?/[3-9][05]`
 *      & `0` `ring-foreground/\d+`) across ALL `>= 120` TSX/TS files with non-vacuous fixtures.
 *   5. Enforces strict Next.js 16 default-only exports (runtime + static) on `settings/page.tsx` & `signals/[id]/page.tsx`
 *      and `0` synchronous `setState` in `useEffect` across `settings/page.tsx`, `signals/[id]/page.tsx`, `badge.tsx`, & `button.tsx`.
 *   6. Enforces `0` private host paths, `0` personal handles, and `0` duplicate checkmarks across all 5 owned source files
 *      and this suite.
 *
 * - Block 2 — Behavioral RTL Verification (14 tests):
 *   7. `Badge` `default` & `secondary` variants + polymorphic `render={<Link />}` solid Light/Dark hover classes & `0` semantic washes.
 *   8. `Badge` all 6 variants + `badgeVariants` US (`NVDA`) & HKEX (`0700.HK · Tencent 騰訊`) pills pass full 9-layer DOM audit.
 *   9. `Button` `default` & `secondary` solid hover classes, click handling, disabled suppression, & `0` semantic washes.
 *  10. `Button` all 6 variants + `aria-invalid` + `aria-expanded` pass full 9-layer DOM audit.
 *  11. `buttonVariants` direct `<Link>` anchors for US (`NVDA`) & HKEX (`0700.HK`) with solid hover tokens & `0` nested interactives.
 *  12. `SettingsPage` solid Light/Dark inputs (`bg-slate-50 dark:bg-[#0f172a]`) & Show/Hide API key toggle switching password/text cleanly.
 *  13. `SettingsPage` Quick Presets -> Save -> Active Routing Status & Workspace & Costs tab switch with full 9-layer DOM audit.
 *  14. `SettingsPage` live engine probe (`fetchPipelineHealth(true)`) & Light/Dark theme toggle with `0` translucent semantic washes.
 *  15. `SignalDetailPage` (US `NVDA`) source cards solid external link hover (`hover:bg-slate-100 dark:hover:bg-[#1e293b]`) & interactive `[1]` citation drawer.
 *  16. `SignalDetailPage` (HKEX `0700.HK`) `HK$` parity, HKEX source link solid hover, full 9-layer DOM audit, & `0` nested interactives.
 *  17. `SignalDetailPage` provenance lens filter (`Filings`/`Web`/`All`), Reviewed toggle, & Save Note with `0` semantic washes.
 *  18. `TickerBoard` (US `NVDA`) solid header control bar (`bg-white dark:bg-[#161e2e]`) & `BoardControlPanel` (`bg-slate-50 dark:bg-[#0f172a]`), model select & scope switch.
 *  19. `TickerBoard` (HKEX `0700.HK`) bilingual `Tencent 騰訊` parity, solid control bar, workspace tabs (`Overview`/`Full Dossier`/`Trade Plan & Factors`), & `0` nested interactives.
 *  20. `TickerBoard` active pipeline progress run cards render solid `bg-slate-50 dark:bg-[#0f172a]` (`0` `bg-background/45`) with full 9-layer DOM audit.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import Link from "next/link";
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

import SettingsPage from "@/app/settings/page";
import SignalDetailPage from "@/app/signals/[id]/page";
import {
  clearTickerHeroCatalystCache,
  clearTickerHeroQuoteCache,
  TickerBoard,
} from "@/components/TickerBoard";
import { clearPlannerCatalystCache } from "@/components/TradeDisciplinePlanner";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import { Badge, badgeVariants } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import * as api from "@/lib/api";
import type { LocalLlmRuntimeSnapshot } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearLlmCreds, readLlmCreds } from "@/lib/llm-creds";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { applyTheme, getThemeSnapshot } from "@/lib/theme";
import { clearTickerNotes, getTickerNote } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type {
  AgentSummary,
  PipelineHealthResponse,
  PipelineRun,
  SignalCard,
} from "@/types/api";

// ── Navigation, Link & API Mocks ─────────────────────────────────────────────

let mockedPathname = "/settings";
let mockedParams: { id: string } = { id: "2271" };

vi.mock("next/navigation", () => ({
  useParams: () => mockedParams,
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

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    askSignalEvidence: vi.fn(),
    fetchAgents: vi.fn(),
    fetchLatestSignal: vi.fn(),
    fetchLocalLlmRuntime: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignalPredictions: vi.fn(),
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
    fetchTickerDossier: vi.fn(),
    generateTickerDossier: vi.fn(),
    triggerBoardRun: vi.fn(),
    triggerSectorSynthesis: vi.fn(),
    fetchPipelineHealth: vi.fn(),
  };
});

// ── Static 9-Layer Repo-Wide CI Hygiene Fortress Constants & Scanners ────────

const SRC_ROOT = path.resolve(__dirname, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const SETTINGS_PAGE_PATH = path.join(APP_ROOT, "settings", "page.tsx");
const SIGNAL_DETAIL_PAGE_PATH = path.join(
  APP_ROOT,
  "signals",
  "[id]",
  "page.tsx",
);
const TICKER_BOARD_PATH = path.join(COMPONENTS_ROOT, "TickerBoard.tsx");
const BADGE_PATH = path.join(COMPONENTS_ROOT, "ui", "badge.tsx");
const BUTTON_PATH = path.join(COMPONENTS_ROOT, "ui", "button.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "repo-global-zero-semantic-wash-9th-layer-ci-guard.test.tsx",
);

const OWNED_SOURCE_FILES = [
  SETTINGS_PAGE_PATH,
  SIGNAL_DETAIL_PAGE_PATH,
  TICKER_BOARD_PATH,
  BADGE_PATH,
  BUTTON_PATH,
] as const;

// 9th Permanent Layer: zero semantic translucent background washes repo-wide
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;

// Prior 8 Permanent Layers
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
const TRANSLUCENT_10_15_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function collectFilesRecursive(dir: string, extPattern: RegExp): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(fullPath, extPattern));
    } else if (entry.isFile() && extPattern.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanFilesLineByLine(
  files: readonly string[],
  pattern: RegExp,
  options?: { stripComments?: boolean },
): string[] {
  const violations: string[] = [];
  const shouldStrip = options?.stripComments ?? true;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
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

function extractUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\b(?:React\.)?useEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(code)) !== null) {
    let idx = match.index + match[0].length;
    let depth = 1;
    let body = "";
    while (idx < code.length && depth > 0) {
      const ch = code[idx];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      if (depth > 0) body += ch;
      idx += 1;
    }
    bodies.push(body);
  }
  return bodies;
}

// ── 9-Layer DOM Hygiene Verifier ─────────────────────────────────────────────

function assertDomNineLayerClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
  }
}

// ── Shared Test Fixtures & Render Helpers ────────────────────────────────────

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

function makeRuntime(
  overrides: Partial<LocalLlmRuntimeSnapshot> = {},
): LocalLlmRuntimeSnapshot {
  return {
    reachable: true,
    base_url: "http://127.0.0.1:11434/v1",
    server_provider: "ollama",
    server_model: "qwen3.5:9b",
    llm_max_concurrency: 2,
    deepseek_disabled: true,
    models: [{ name: "qwen3.5:9b", size_gb: 6.1, family: "qwen3" }],
    ...overrides,
  };
}

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.toUpperCase().endsWith(".HK");
  const spot = isHk ? 518.0 : 196.4;
  return {
    id: isHk ? 2272 : 2271,
    ticker,
    run_id: isHk ? "run-227b-hk" : "run-227b-us",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    one_line: isHk
      ? "Tencent 騰訊 WeChat Video Accounts AI ad conversion lifts gross margin [1]."
      : "NVIDIA Blackwell rack shipments accelerate hyperscaler datacenter growth [1].",
    key_catalyst: isHk
      ? "Mini-shop GMV expanded 24% YoY across domestic channels [1]."
      : "Hyperscaler AI capex guidance raised 18% YoY [1].",
    key_risk: isHk
      ? "Daily close below HK$478.00 breaks 50d trend support [2]."
      : "Daily close below $180.00 invalidates near-term breakout [2].",
    confidence: 0.91,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [
      {
        ticker: isHk ? "9988.HK" : "TSM",
        direction: "▲",
        reason: isHk
          ? "Domestic cloud AI workloads accelerate."
          : "CoWoS advanced packaging fully booked.",
      },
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
        change_1d_pct: 1.8,
        change_1w_pct: 3.6,
        volume: 38_000_000,
        market_cap: isHk ? 4_800_000_000_000 : 4_820_000_000_000,
        pe_ratio: isHk ? 18.2 : 31.4,
      },
    ],
    technical_snapshot: [
      {
        ticker,
        current_price: spot,
        trend: "bullish",
        rsi_14: 56.1,
        macd_signal: "bullish",
        sma_20: Number((spot * 0.98).toFixed(2)),
        sma_50: Number((spot * 0.94).toFixed(2)),
        support_level: Number((spot * 0.92).toFixed(2)),
        resistance_level: Number((spot * 1.12).toFixed(2)),
      },
    ],
    sources: [
      {
        id: isHk ? "hk-src-1" : "us-src-1",
        url: isHk
          ? "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf"
          : "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
        title: isHk ? "0700.HK HKEX Interim Filing" : "NVIDIA Q1 FY2027 Form 10-Q",
        domain: isHk ? "hkexnews.hk" : "sec.gov",
        source_type: isHk ? "hkex_filing" : "sec_filing",
        section_path: isHk ? "Interim Results > Gross Margin" : "Part I > Item 2",
        page_number: isHk ? 8 : 14,
        quote: isHk
          ? "Value-added services and online advertising gross margin expanded."
          : "Data Center revenue increased 42% year-over-year.",
        retrieval_method: "page_index",
        published: "2026-06-02",
        verified: true,
      },
      {
        id: isHk ? "hk-src-2" : "us-src-2",
        url: isHk
          ? "https://www.reuters.com/technology/tencent-ai-ads-2026"
          : "https://www.reuters.com/technology/nvda-cowos-2026",
        title: isHk ? "Tencent AI ad ranking channel check" : "TSMC CoWoS capacity update",
        domain: "reuters.com",
        source_type: "web_news",
        quote: isHk
          ? "Advertiser ROAS improves across Video Accounts inventory."
          : "Foundry utilization remains fully booked through Q4.",
        retrieval_method: "hybrid_rrf",
        published: "2026-06-12",
        verified: true,
      },
    ],
    numerical_claims: [
      {
        claim: isHk ? "Ad gross margin expanded 420bps YoY." : "Data Center revenue increased 42% YoY.",
        verified: true,
        source: isHk ? "HKEX Interim Filing p. 8" : "Form 10-Q p. 14",
      },
    ],
    analysis_text: [
      "## THESIS",
      isHk
        ? "Tencent 騰訊 WeChat Video Accounts AI ad conversion lifts gross margin [1]."
        : "NVIDIA Blackwell rack shipments accelerate hyperscaler datacenter growth [1].",
      "",
      "## EVIDENCE",
      isHk
        ? "HKEX interim filing confirms advertising gross margin expansion [1]."
        : "Form 10-Q confirms Data Center revenue surged 42% YoY [1].",
      "",
      "## RISK ASSESSMENT",
      isHk
        ? "Domestic gaming cadence moderation remains key watch item [2]."
        : "Export licensing delays remain the primary downside watch item [2].",
    ].join("\n"),
    rag_metadata: {
      total_results: 2,
      page_index_hits: 1,
      hybrid_hits: 1,
      memory_hits: 0,
    },
    sector_context: isHk ? "HK Internet" : "AI Semiconductors",
    created_at: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    status: "active",
    llm_model: "qwen3.5:9b",
    llm_prompt_tokens: 32_000,
    llm_completion_tokens: 6_400,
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

function renderSettingsHarness() {
  mockedPathname = "/settings";
  const qc = createTestClient();
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <SettingsPage />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function renderSignalDetailHarness(card: SignalCard) {
  mockedPathname = `/signals/${card.id}`;
  mockedParams = { id: String(card.id) };
  vi.mocked(api.fetchSignalCard).mockResolvedValue(card);
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [card],
    total: 1,
    page: 1,
    page_size: 16,
  });
  const qc = createTestClient();
  return render(
    <QueryClientProvider client={qc}>
      <SignalDetailPage />
    </QueryClientProvider>,
  );
}

function renderTickerBoardHarness(options: {
  initialTicker?: string;
  cardsByTicker?: Record<string, SignalCard[]>;
}) {
  mockedPathname = "/tickers";
  const initialTicker = options.initialTicker ?? "NVDA";
  const cardsByTicker = options.cardsByTicker ?? {
    NVDA: [
      makeSignalCard({ id: 2271, ticker: "NVDA", agent_id: 1 }),
      makeSignalCard({ id: 2273, ticker: "NVDA", agent_id: 2 }),
    ],
  };

  vi.mocked(api.fetchSignals).mockImplementation(
    async (params?: { ticker?: string }) => {
      const key = (params?.ticker ?? initialTicker).trim().toUpperCase();
      const items = cardsByTicker[key] ?? [];
      return { items, total: items.length, page: 1, page_size: 50 };
    },
  );
  vi.mocked(api.fetchSignalCard).mockImplementation(async (id: number) => {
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

const originalFetch = globalThis.fetch;
const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  vi.useRealTimers();
  applyTheme("light");
  deskAudio.setDeskSoundEnabled(false);
  resetPersonalRiskProfile();
  clearLlmCreds();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTradeJournal();
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
  clearPlannerCatalystCache();
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState({}, "", "/tickers?ticker=NVDA");
  vi.clearAllMocks();

  globalThis.fetch = vi.fn() as unknown as typeof fetch;
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });

  vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValue(makeRuntime());
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
  vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
  vi.mocked(api.fetchSignalPredictions).mockResolvedValue([]);
  vi.mocked(api.fetchMe).mockResolvedValue({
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
  vi.mocked(api.fetchModelCatalog).mockResolvedValue({
    provider: "ollama",
    default: "qwen3.5:9b",
    options: [
      { id: "qwen3.5:9b", label: "Qwen 3.5 9B (Local)", provider: "ollama" },
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", provider: "gemini" },
    ],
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
    as_of: "2026-12-25T09:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    scanned_at: 1766653200,
    count: 0,
    rows: [],
  });
  vi.mocked(api.fetchMarketSectorCatalog).mockImplementation(async (mkt?: string) => {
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
  vi.mocked(api.fetchTickerDossier).mockResolvedValue(null);
  vi.mocked(api.fetchChiefVerdict).mockRejectedValue(new Error("No verdict yet"));
  vi.mocked(api.fetchVectorDbStats).mockResolvedValue({
    news_articles: 420,
    total_docs: 980,
    collections: [],
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  clearLlmCreds();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTradeJournal();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
  globalThis.fetch = originalFetch;
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — 9th Permanent Repo-Wide CI Hygiene Layer (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — 9th Permanent Repo-Wide CI Hygiene Layer Across ALL 120/120 TSX/TS Files (6 tests)", () => {
  const appFiles = collectFilesRecursive(APP_ROOT, /\.(?:ts|tsx)$/);
  const compFiles = collectFilesRecursive(COMPONENTS_ROOT, /\.(?:ts|tsx)$/);
  const cssFiles = collectFilesRecursive(SRC_ROOT, /\.css$/);
  const allTsFiles = [...appFiles, ...compFiles];
  const allFrontendFiles = [...allTsFiles, ...cssFiles];

  it("1. enforces 0 semantic translucent background washes across ALL >= 120 TSX/TS files (app >= 29 + components >= 91) and verifies solid replacements on Track 227B owned files", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    expect(compFiles.length).toBeGreaterThanOrEqual(91);
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);

    // Non-vacuous positive & negative fixtures
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-background/50")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("hover:bg-muted/60")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("[a]:hover:bg-primary/80")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("hover:bg-secondary/75")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("dark:bg-card/80")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-popover/90")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-accent/50")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-destructive/15")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-input/30")).toBe(true);
    expect(
      SEMANTIC_TRANSLUCENT_BG_RE.test(
        "bg-slate-50 dark:bg-[#0f172a] bg-white dark:bg-[#161e2e] hover:bg-slate-800 dark:hover:bg-slate-200 hover:bg-slate-200 dark:hover:bg-[#293548]",
      ),
    ).toBe(false);

    // Verify Track 227B 5 owned files have strictly 0 semantic translucent washes & crisp solid replacements
    expect(
      scanFilesLineByLine(OWNED_SOURCE_FILES, SEMANTIC_TRANSLUCENT_BG_RE, {
        stripComments: false,
      }),
    ).toEqual([]);

    const settingsSrc = fs.readFileSync(SETTINGS_PAGE_PATH, "utf8");
    const signalDetailSrc = fs.readFileSync(SIGNAL_DETAIL_PAGE_PATH, "utf8");
    const tickerBoardSrc = fs.readFileSync(TICKER_BOARD_PATH, "utf8");
    const badgeSrc = fs.readFileSync(BADGE_PATH, "utf8");
    const buttonSrc = fs.readFileSync(BUTTON_PATH, "utf8");

    expect(settingsSrc).toContain("bg-slate-50");
    expect(settingsSrc).toContain("dark:bg-[#0f172a]");
    expect(signalDetailSrc).toContain("hover:bg-slate-100 dark:hover:bg-[#1e293b]");
    expect(tickerBoardSrc).toContain("bg-slate-50 p-3 dark:bg-[#0f172a]");
    expect(tickerBoardSrc).toContain("bg-white p-3 dark:bg-[#161e2e]");
    expect(badgeSrc).toContain("[a]:hover:bg-slate-800 dark:[a]:hover:bg-slate-200");
    expect(badgeSrc).toContain("[a]:hover:bg-slate-200 dark:[a]:hover:bg-[#293548]");
    expect(buttonSrc).toContain("hover:bg-slate-800 hover:shadow-sm dark:hover:bg-slate-200");
    expect(buttonSrc).toContain("hover:bg-slate-200");
    expect(buttonSrc).toContain("dark:hover:bg-[#293548]");

    // Permanent 9th repo-wide CI guard across ALL >= 120 app + components files
    expect(
      scanFilesLineByLine(allTsFiles, SEMANTIC_TRANSLUCENT_BG_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, SEMANTIC_TRANSLUCENT_BG_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
  });

  it("2. enforces Prior Layers 1–3: 0 color-mix( across >= 122 files, 0 .al-glass & 0 backdrop-blur across >= 120 TSX/TS files, and 0 backdrop-filter across *.css", () => {
    expect(allFrontendFiles.length).toBeGreaterThanOrEqual(122);
    expect(cssFiles.length).toBeGreaterThanOrEqual(2);

    // Non-vacuous positive & negative fixtures
    const cmToken = ["color", "mix"].join("-");
    expect(COLOR_MIX_RE.test(`background: ${cmToken}(in srgb, white 50%, transparent)`)).toBe(true);
    expect(COLOR_MIX_RE.test("background: #ffffff;")).toBe(false);
    expect(AL_GLASS_RE.test(`className="${["al", "glass"].join("-")}"`)).toBe(true);
    expect(AL_GLASS_RE.test('className="bg-white dark:bg-[#161e2e]"')).toBe(false);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(true);
    expect(BACKDROP_BLUR_RE.test("bg-slate-50")).toBe(false);
    expect(BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(8px);`)).toBe(true);
    expect(BACKDROP_FILTER_RE.test("border-color: var(--al-outline);")).toBe(false);

    expect(
      scanFilesLineByLine(allFrontendFiles, COLOR_MIX_RE, { stripComments: false }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, AL_GLASS_RE, { stripComments: false }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, BACKDROP_BLUR_RE, { stripComments: true }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(cssFiles, BACKDROP_FILTER_RE, { stripComments: false }),
    ).toEqual([]);
  });

  it("3. enforces Prior Layers 4–5: 0 /10|/15|/20 translucent palette washes & 0 dark:bg-*-950/ across ALL >= 120 TSX/TS files", () => {
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);

    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-500/15")).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("border-rose-500/20")).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-50 border-emerald-300")).toBe(false);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-[#2a1219]")).toBe(false);

    expect(
      scanFilesLineByLine(allTsFiles, TRANSLUCENT_10_15_20_RE, { stripComments: true }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, DARK_950_TRANSLUCENT_RE, { stripComments: true }),
    ).toEqual([]);
  });

  it("4. enforces Prior Layers 6 & 8: 0 non-scrim translucent bg-*/[3-9][05] washes & 0 ring-foreground/<n> across ALL >= 120 TSX/TS files", () => {
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);

    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("dark:bg-slate-900/65")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-slate-50 dark:bg-[#0f172a]")).toBe(false);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-1 ring-foreground/10")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("border border-[var(--al-outline)]")).toBe(false);

    expect(
      scanFilesLineByLine(allTsFiles, NON_SCRIM_TRANSLUCENT_BG_RE, { stripComments: true }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, RING_FOREGROUND_ALPHA_RE, { stripComments: true }),
    ).toEqual([]);
  });

  it("5. enforces strict Next.js 16 default-only exports (runtime + static) on settings/page.tsx & signals/[id]/page.tsx and 0 synchronous setState in useEffect on pages and UI primitives", async () => {
    const settingsMod = await import("@/app/settings/page");
    expect(Object.keys(settingsMod)).toEqual(["default"]);
    expect(typeof settingsMod.default).toBe("function");

    const signalDetailMod = await import("@/app/signals/[id]/page");
    expect(Object.keys(signalDetailMod)).toEqual(["default"]);
    expect(typeof signalDetailMod.default).toBe("function");

    for (const pagePath of [SETTINGS_PAGE_PATH, SIGNAL_DETAIL_PAGE_PATH]) {
      const code = stripCommentsPreserveLines(fs.readFileSync(pagePath, "utf8"));
      expect(code, path.basename(pagePath)).not.toMatch(
        /^\s*export\s+(?:const|let|var|function|class|interface|type|enum|\{)/m,
      );
      expect(code, path.basename(pagePath)).toMatch(/^\s*export\s+default\s+function\b/m);
    }

    // Non-vacuous check on useEffect setState scanner
    const badEffect = extractUseEffectBodies("useEffect(() => { setMode('x'); }, []);");
    expect(badEffect).toHaveLength(1);
    expect(badEffect[0]).toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);

    for (const filePath of [
      SETTINGS_PAGE_PATH,
      SIGNAL_DETAIL_PAGE_PATH,
      BADGE_PATH,
      BUTTON_PATH,
    ]) {
      const code = stripCommentsPreserveLines(fs.readFileSync(filePath, "utf8"));
      for (const body of extractUseEffectBodies(code)) {
        // Ignore nested async/event/timer callbacks when verifying synchronous top-level calls
        const withoutNestedCallbacks = body
          .replace(/=>\s*\{[\s\S]*?\}/g, "=> {}")
          .replace(/function\s*\([^)]*\)\s*\{[\s\S]*?\}/g, "function() {}");
        expect(withoutNestedCallbacks, path.basename(filePath)).not.toMatch(
          /\bset[A-Z][A-Za-z0-9_]*\s*\(/,
        );
      }
    }
  });

  it("6. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across all 5 owned source files and this suite", () => {
    expect(`path ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`bad ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [...OWNED_SOURCE_FILES, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${base} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${base} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral RTL Verification (14 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Behavioral RTL Verification for Badge, Button, SettingsPage, SignalDetailPage, & TickerBoard (14 tests)", () => {
  // 7
  it("7. renders Badge default & secondary variants (including polymorphic Link render) with solid Light/Dark hover classes and 0 semantic translucent washes", () => {
    const { container } = render(
      <div>
        <Badge variant="default" data-testid="b-default">
          NVDA Core
        </Badge>
        <Badge variant="secondary" data-testid="b-secondary">
          SEC 10-Q
        </Badge>
        <Badge
          variant="default"
          render={<Link href="/tickers?ticker=NVDA" />}
          data-testid="b-default-link"
        >
          Open NVDA
        </Badge>
        <Badge
          variant="secondary"
          render={<Link href="/tickers?ticker=0700.HK" />}
          data-testid="b-secondary-link"
        >
          Open 0700.HK
        </Badge>
      </div>,
    );

    const defBadge = screen.getByTestId("b-default");
    expect(defBadge.className).toContain("[a]:hover:bg-slate-800");
    expect(defBadge.className).toContain("dark:[a]:hover:bg-slate-200");
    expect(defBadge.className).not.toContain("bg-primary/");

    const secBadge = screen.getByTestId("b-secondary");
    expect(secBadge.className).toContain("[a]:hover:bg-slate-200");
    expect(secBadge.className).toContain("dark:[a]:hover:bg-[#293548]");
    expect(secBadge.className).not.toContain("bg-secondary/");

    const defLink = screen.getByTestId("b-default-link");
    expect(defLink.tagName).toBe("A");
    expect(defLink).toHaveAttribute("href", "/tickers?ticker=NVDA");

    const secLink = screen.getByTestId("b-secondary-link");
    expect(secLink.tagName).toBe("A");
    expect(secLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    assertDomNineLayerClean(container);
  });

  // 8
  it("8. renders Badge across all 6 variants and badgeVariants for US (NVDA) & HKEX (0700.HK · Tencent 騰訊) passing full 9-layer DOM audit", () => {
    const variants = [
      "default",
      "secondary",
      "destructive",
      "outline",
      "ghost",
      "link",
    ] as const;

    const { container } = render(
      <div>
        {variants.map((v) => (
          <Badge key={v} variant={v} data-testid={`all-badge-${v}`}>
            {v}
          </Badge>
        ))}
        <Link
          href="/tickers?ticker=0700.HK"
          className={badgeVariants({ variant: "secondary" })}
          data-testid="hkex-badge-link"
        >
          0700.HK · Tencent 騰訊
        </Link>
      </div>,
    );

    for (const v of variants) {
      expect(screen.getByTestId(`all-badge-${v}`)).toHaveAttribute("data-variant", v);
    }
    const hkLink = screen.getByTestId("hkex-badge-link");
    expect(hkLink).toHaveTextContent("0700.HK · Tencent 騰訊");
    expect(hkLink.className).toContain("[a]:hover:bg-slate-200");
    expect(hkLink.className).toContain("dark:[a]:hover:bg-[#293548]");

    assertDomNineLayerClean(container);
  });

  // 9
  it("9. renders Button default & secondary variants with solid Light/Dark hover classes, click handling, disabled suppression, and 0 semantic translucent washes", () => {
    const onPrimary = vi.fn();
    const onSecondary = vi.fn();
    const onDisabled = vi.fn();

    const { container } = render(
      <div>
        <Button variant="default" onClick={onPrimary} data-testid="btn-default">
          Run NVDA
        </Button>
        <Button variant="secondary" onClick={onSecondary} data-testid="btn-secondary">
          Switch to 0700.HK
        </Button>
        <Button variant="default" disabled onClick={onDisabled} data-testid="btn-off">
          Disabled
        </Button>
      </div>,
    );

    const primaryBtn = screen.getByTestId("btn-default");
    expect(primaryBtn.className).toContain("hover:bg-slate-800");
    expect(primaryBtn.className).toContain("dark:hover:bg-slate-200");
    expect(primaryBtn.className).not.toContain("bg-primary/");

    const secondaryBtn = screen.getByTestId("btn-secondary");
    expect(secondaryBtn.className).toContain("hover:bg-slate-200");
    expect(secondaryBtn.className).toContain("dark:hover:bg-[#293548]");
    expect(secondaryBtn.className).not.toContain("bg-secondary/");

    fireEvent.click(primaryBtn);
    fireEvent.click(secondaryBtn);
    fireEvent.click(screen.getByTestId("btn-off"));

    expect(onPrimary).toHaveBeenCalledTimes(1);
    expect(onSecondary).toHaveBeenCalledTimes(1);
    expect(onDisabled).not.toHaveBeenCalled();

    assertDomNineLayerClean(container);
  });

  // 10
  it("10. renders Button across all 6 variants with aria-invalid and aria-expanded states passing full 9-layer DOM audit", () => {
    const variants = [
      "default",
      "outline",
      "secondary",
      "ghost",
      "destructive",
      "link",
    ] as const;

    const { container } = render(
      <div>
        {variants.map((v) => (
          <Button
            key={v}
            variant={v}
            aria-expanded={v === "secondary" ? true : undefined}
            aria-invalid={v === "destructive" ? true : undefined}
            data-testid={`all-btn-${v}`}
          >
            {v}
          </Button>
        ))}
      </div>,
    );

    expect(screen.getByTestId("all-btn-secondary")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByTestId("all-btn-destructive")).toHaveAttribute(
      "aria-invalid",
      "true",
    );

    assertDomNineLayerClean(container);
  });

  // 11
  it("11. styles direct anchor links via buttonVariants (default, secondary, outline) for US & HKEX routes with 0 nested interactives and 0 semantic washes", () => {
    const { container } = render(
      <nav aria-label="Cross-market shortcuts">
        <Link
          href="/tickers?ticker=NVDA"
          className={buttonVariants({ variant: "default", size: "sm" })}
        >
          NVDA Desk
        </Link>
        <Link
          href="/tickers?ticker=0700.HK"
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          0700.HK Desk
        </Link>
        <Link
          href="/signals"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Signal Library
        </Link>
      </nav>,
    );

    const usLink = screen.getByRole("link", { name: "NVDA Desk" });
    expect(usLink.className).toContain("hover:bg-slate-800");
    expect(usLink.className).toContain("dark:hover:bg-slate-200");

    const hkLink = screen.getByRole("link", { name: "0700.HK Desk" });
    expect(hkLink.className).toContain("hover:bg-slate-200");
    expect(hkLink.className).toContain("dark:hover:bg-[#293548]");

    assertDomNineLayerClean(container);
  });

  // 12
  it("12. renders SettingsPage with crisp solid Light/Dark inputs (bg-slate-50 dark:bg-[#0f172a]) and Show/Hide API key toggle without bg-background/50", async () => {
    const { container } = renderSettingsHarness();

    await waitFor(() => {
      expect(screen.getByTestId("settings-live-engine-pill")).toHaveAttribute(
        "data-status",
        "ready",
      );
    });

    const apiKeyInput = screen.getByPlaceholderText("sk-...") as HTMLInputElement;
    const baseUrlInput = screen.getByPlaceholderText(
      "https://openrouter.ai/api/v1",
    ) as HTMLInputElement;
    const modelInput = screen.getByPlaceholderText(
      "e.g. google/gemini-2.5-flash",
    ) as HTMLInputElement;

    for (const input of [apiKeyInput, baseUrlInput, modelInput]) {
      expect(input.className).toContain("bg-slate-50");
      expect(input.className).toContain("dark:bg-[#0f172a]");
      expect(input.className).not.toContain("bg-background/");
    }

    expect(apiKeyInput.type).toBe("password");
    const toggleBtn = screen.getByRole("button", { name: "Show API key" });
    expect(toggleBtn.className).toContain("bg-slate-50");
    expect(toggleBtn.className).toContain("hover:bg-slate-100");
    expect(toggleBtn.className).toContain("dark:bg-[#0f172a]");
    expect(toggleBtn.className).toContain("dark:hover:bg-[#1e293b]");
    expect(toggleBtn.className).not.toContain("bg-background/");

    fireEvent.click(toggleBtn);
    expect(apiKeyInput.type).toBe("text");
    expect(screen.getByRole("button", { name: "Hide API key" })).toBeInTheDocument();

    assertDomNineLayerClean(container);
  });

  // 13
  it("13. runs SettingsPage Provider Quick Preset -> Save -> Active Routing & Workspace tab switch with 0 semantic washes and 0 nested interactives", async () => {
    const { container } = renderSettingsHarness();

    await waitFor(() => {
      expect(screen.getByTestId("settings-live-engine-pill")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("settings-preset-ollama"));
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    expect(readLlmCreds()).toEqual({
      apiKey: "",
      baseUrl: "http://localhost:11434/v1",
      model: "qwen2.5:14b",
    });

    assertDomNineLayerClean(container);

    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    await waitFor(() => {
      expect(screen.getByTestId("settings-tab-workspace")).toHaveAttribute(
        "aria-selected",
        "true",
      );
    });

    assertDomNineLayerClean(container);
  });

  // 14
  it("14. verifies SettingsPage live engine probe and Light/Dark theme toggle maintain solid editorial surfaces", async () => {
    const { container } = renderSettingsHarness();

    await waitFor(() => {
      expect(screen.getByTestId("settings-live-engine-pill")).toHaveAttribute(
        "data-status",
        "ready",
      );
    });

    fireEvent.click(screen.getByTestId("settings-live-probe-btn"));
    await waitFor(() => {
      expect(api.fetchPipelineHealth).toHaveBeenCalledWith(true);
    });

    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    const darkBtn = await screen.findByRole("button", { name: /^dark$/i });
    fireEvent.click(darkBtn);
    expect(getThemeSnapshot()).toBe("dark");

    assertDomNineLayerClean(container);
  });

  // 15
  it("15. renders SignalDetailPage (US NVDA) source cards with crisp solid external link hover (hover:bg-slate-100 dark:hover:bg-[#1e293b]) and opens [1] citation drawer", async () => {
    const { container } = renderSignalDetailHarness(makeSignalCard({ ticker: "NVDA" }));

    const sourceLink = await screen.findByRole("link", {
      name: "Open NVIDIA Q1 FY2027 Form 10-Q",
    });
    expect(sourceLink).toHaveAttribute(
      "href",
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    );
    expect(sourceLink.className).toContain("hover:bg-slate-100");
    expect(sourceLink.className).toContain("dark:hover:bg-[#1e293b]");
    expect(sourceLink.className).toContain("al-print-hide");
    expect(sourceLink.className).toContain("print:hidden");
    expect(sourceLink.className).not.toContain("hover:bg-muted/");

    const coreRow = screen.getByTestId("thesis-row-core-thesis");
    fireEvent.click(within(coreRow).getByRole("button", { name: /\[1\]/ }));
    await waitFor(() => {
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    assertDomNineLayerClean(container);
  });

  // 16
  it("16. renders SignalDetailPage (HKEX 0700.HK) with HK$ parity, solid HKEX source link hover, and full 9-layer DOM audit", async () => {
    const { container } = renderSignalDetailHarness(
      makeSignalCard({ id: 2272, ticker: "0700.HK" }),
    );

    const hkSourceLink = await screen.findByRole("link", {
      name: "Open 0700.HK HKEX Interim Filing",
    });
    expect(hkSourceLink).toHaveAttribute(
      "href",
      "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf",
    );
    expect(hkSourceLink.className).toContain("hover:bg-slate-100");
    expect(hkSourceLink.className).toContain("dark:hover:bg-[#1e293b]");
    expect(hkSourceLink.className).not.toContain("hover:bg-muted/");

    expect(container.textContent).toContain("HK$");
    expect(container.textContent).toContain("0700.HK");

    assertDomNineLayerClean(container);
  });

  // 17
  it("17. verifies SignalDetailPage interactive provenance lens filters, Reviewed toggle, and Save Note preserve 0 semantic washes & 0 nested interactives", async () => {
    const { container } = renderSignalDetailHarness(makeSignalCard({ ticker: "NVDA" }));

    await screen.findByRole("link", {
      name: "Open NVIDIA Q1 FY2027 Form 10-Q",
    });

    const filingsLens = screen.getByRole("button", { name: /filings/i });
    fireEvent.click(filingsLens);
    expect(
      screen.getByText(/showing 1 of 2 sources/i),
    ).toBeInTheDocument();

    const reviewedBtn = screen.getByTestId("signal-detail-reviewed-btn");
    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");

    const saveNoteBtn = screen.getByTestId("signal-detail-save-note-btn");
    fireEvent.click(saveNoteBtn);
    expect(getTickerNote("NVDA")?.note).toContain("Signal #2271");

    const clearLensBtn = screen.getByRole("button", { name: /clear lens/i });
    fireEvent.click(clearLensBtn);

    assertDomNineLayerClean(container);
  });

  // 18
  it("18. renders TickerBoard (US NVDA) with solid header control bar (bg-white dark:bg-[#161e2e]) and solid BoardControlPanel (bg-slate-50 dark:bg-[#0f172a])", async () => {
    vi.mocked(api.fetchMe).mockResolvedValueOnce({
      id: 1,
      email: "admin@fund.io",
      username: "DeskAdmin",
      saved_sectors: [],
      preferences: {},
      role: "admin",
      status: "active",
      picture: null,
      last_login_at: null,
      created_at: "2026-06-01T00:00:00Z",
      updated_at: null,
    });

    const { container } = renderTickerBoardHarness({ initialTicker: "NVDA" });

    const modelSelect = await screen.findByLabelText("Model for next run");
    const controlPanel = modelSelect.closest(".grid") as HTMLElement;
    expect(controlPanel).not.toBeNull();
    expect(controlPanel.className).toContain("bg-slate-50");
    expect(controlPanel.className).toContain("dark:bg-[#0f172a]");
    expect(controlPanel.className).not.toContain("bg-background/");

    const headerControlShell = controlPanel.parentElement as HTMLElement;
    expect(headerControlShell).not.toBeNull();
    expect(headerControlShell.className).toContain("bg-white");
    expect(headerControlShell.className).toContain("dark:bg-[#161e2e]");
    expect(headerControlShell.className).not.toContain("bg-background/");

    await screen.findByRole("option", { name: "Gemini 2.5 Flash" });
    fireEvent.change(modelSelect, { target: { value: "gemini-2.5-flash" } });
    expect((modelSelect as HTMLSelectElement).value).toBe("gemini-2.5-flash");

    fireEvent.click(screen.getByRole("button", { name: "Sector" }));
    expect(await screen.findByLabelText("Sector")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ticker" }));
    expect(await screen.findByLabelText("Search any ticker")).toBeInTheDocument();

    assertDomNineLayerClean(container);
  });

  // 19
  it("19. renders TickerBoard (HKEX 0700.HK) with Tencent 騰訊 bilingual parity, solid control bar, and interactive workspace tabs passing 9-layer DOM audit", async () => {
    const hkCards = [
      makeSignalCard({ id: 2281, ticker: "0700.HK", agent_id: 1 }),
      makeSignalCard({ id: 2282, ticker: "0700.HK", agent_id: 2 }),
    ];

    const { container } = renderTickerBoardHarness({
      initialTicker: "0700.HK",
      cardsByTicker: { "0700.HK": hkCards },
    });

    await waitFor(() => {
      expect(container.textContent).toContain("Tencent 騰訊");
    });

    const dossierTab = screen.getByTestId("desk-tab-dossier");
    fireEvent.click(dossierTab);
    expect(dossierTab).toHaveAttribute("aria-selected", "true");

    const planTab = screen.getByTestId("desk-tab-plan");
    fireEvent.click(planTab);
    expect(planTab).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByTestId("desk-tab-overview"));
    assertDomNineLayerClean(container);
  });

  // 20
  it("20. renders TickerBoard active pipeline progress run cards with solid bg-slate-50 dark:bg-[#0f172a] (0 bg-background/45) when a board run launches", async () => {
    const liveRun: PipelineRun = {
      run_id: "run-227b-live-1",
      ticker: "NVDA",
      sector_id: "us_technology",
      agent_id: 1,
      agent_name: "Supply Chain Analyst",
      status: "running",
      current_node: "synthesize_thesis",
      signal_card_id: null,
      error: null,
      created_at: new Date().toISOString(),
      started_at: new Date().toISOString(),
      finished_at: null,
      node_executions: [],
      llm_model: "qwen3.5:9b",
      llm_prompt_tokens: 12_000,
      llm_completion_tokens: 1_500,
    };

    vi.mocked(api.triggerBoardRun).mockResolvedValueOnce({
      ticker: "NVDA",
      sector_id: "us_technology",
      dry_run: false,
      runs: [
        {
          run_id: liveRun.run_id,
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          status: "pending",
        },
      ],
    });
    vi.mocked(api.fetchRun).mockResolvedValue(liveRun);

    const { container } = renderTickerBoardHarness({ initialTicker: "NVDA" });

    const launchBtn = await screen.findByRole("button", {
      name: /run board on nvda/i,
    });
    fireEvent.click(launchBtn);

    await waitFor(() => {
      expect(screen.getByText("Analysis progress")).toBeInTheDocument();
    });

    const progressSection = screen
      .getByText("Analysis progress")
      .closest("section") as HTMLElement;
    expect(progressSection).not.toBeNull();

    const runCard = progressSection.querySelector("article") as HTMLElement;
    expect(runCard).not.toBeNull();
    expect(runCard.className).toContain("bg-slate-50");
    expect(runCard.className).toContain("dark:bg-[#0f172a]");
    expect(runCard.className).not.toContain("bg-background/");
    expect(runCard).toHaveTextContent("Supply Chain Analyst");
    expect(runCard).toHaveTextContent("NVDA");

    assertDomNineLayerClean(container);
  });
});
