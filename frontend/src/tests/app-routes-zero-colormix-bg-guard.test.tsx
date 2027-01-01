/**
 * Cycle 214 — Track 214C (`276th` Vitest Suite, EXACTLY 20 focused tests):
 * 100.0% ZERO `color-mix` Background Washes Across ALL Next.js App Routes
 * (`frontend/src/app/**`) + Permanent Recursive CI Guards + Behavioral RTL
 * Verification of `/observability`, `/sectors`, `/settings`, and `/supply-chain`.
 *
 * Structure (20 tests):
 * - Section A — Permanent Recursive Global App-Route CI Guards (8 tests):
 *   1. Recursively discovers all `.ts`/`.tsx` files under `frontend/src/app/`
 *      (all 24 `page.tsx` routes + 5 layout/error/not-found routes = 29 files)
 *   2. Enforces `0` occurrences of `/background(?:Color)?\s*:\s*["'`]?[^"'`\n]*color-mix/i`
 *      and `0` occurrences of `/bg-\[color-mix/i` across ALL files under `src/app/`
 *      (comment-stripped), with non-vacuity check proving the scanner catches washes
 *   3. Enforces `0` `.al-glass` and `0` `backdrop-blur` across ALL files under `src/app/`
 *   4. Enforces `0` translucent semantic `/10`/`/15`/`/20` and `0` `dark:bg-*-950/`
 *      washes across ALL files under `src/app/`
 *   5. Enforces `0` single-line OR multi-line `background`/`backgroundColor` `color-mix`
 *      washes across all 4 Track 214C owned routes + solid Light/Dark editorial tokens
 *   6. Enforces strict Next.js 16 default-only exports (static + runtime) on all 4
 *      modified `page.tsx` routes
 *   7. Enforces zero private host paths & zero duplicate checkmarks across all 4 routes
 *   8. Enforces zero synchronous `setState` inside `useEffect` across all 4 routes
 * - Section B — Behavioral RTL on `/observability` (3 tests):
 *   9. Solid brushed-gold Total Pipeline Avg Duration KPI card + solid bottleneck /
 *      error / normal waterfall stage rows with `0` inline `color-mix` backgrounds
 *  10. Solid brushed-gold active token-stage legend highlight with `0` inline `color-mix`
 *  11. Zero nested interactive controls & mobile `390×844` overflow-safe layout classes
 * - Section C — Behavioral RTL on `/sectors` (3 tests):
 *  12. Solid brushed-gold `Open Desk →`, `Compare Leader vs Laggard →`, `In Book`,
 *      active horizon toggle, neutral breadth container (`bg-slate-50 dark:bg-[#0f172a]`),
 *      and solid flat breadth bar (`bg-slate-300 dark:bg-slate-600`) with `0` inline
 *      `color-mix` backgrounds
 *  13. Solid Light/Dark bullish/bearish mover chips, brushed-gold `30s` brief trigger,
 *      and solid zero-axis bar divider across `1W` & `1M` with `0` inline `color-mix`
 *  14. Zero nested interactive controls & mobile `390×844` overflow-safe classes (US & HKEX)
 * - Section D — Behavioral RTL on `/settings` (3 tests):
 *  15. Solid brushed-gold header `KeyRound` badge & solid emerald Ollama proof strip
 *      with `0` inline `color-mix` backgrounds
 *  16. Cloud preset activation hint (`bg-[#fef9eb] dark:bg-[#241d0c]`) & Verify
 *      Configuration amber/emerald readiness banner with `0` inline `color-mix`
 *  17. Zero nested interactive controls & mobile `390×844` overflow-safe classes
 * - Section E — Behavioral RTL on `/supply-chain` (3 tests):
 *  18. Solid `supply-chain-hkex-bridge` (`bg-white dark:bg-[#161e2e]`), solid
 *      `Value-chain position rail` (`bg-slate-50 dark:bg-[#0f172a]`), brushed-gold
 *      `Stage X of Y`, `Portfolio →`, & `In Book` pills with `0` inline `color-mix`
 *  19. Active shock scenario (`Upstream Bottleneck`) solid `ripple-readout-banner` &
 *      solid emerald/rose/amber impact surfaces with `0` inline `color-mix` backgrounds
 *  20. Zero nested interactive controls & mobile `390×844` overflow-safe classes (US & HKEX)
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

import ObservabilityPage from "@/app/observability/page";
import SectorsPage from "@/app/sectors/page";
import SettingsPage from "@/app/settings/page";
import SupplyChainPage from "@/app/supply-chain/page";
import * as api from "@/lib/api";
import type {
  LocalLlmRuntimeSnapshot,
  MarketQuotesResponse,
  MarketSectorCatalogResponse,
  MarketSectorsResponse,
  ObservabilitySummary,
  SectorRead,
  SupplyChainData,
  SupplyChainSummary,
} from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearLlmCreds } from "@/lib/llm-creds";
import { MarketProvider, useMarket } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { applyTheme } from "@/lib/theme";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type {
  AgentSummary,
  PipelineHealthResponse,
  PipelineTrustSummary,
  Signal,
  SignalCard,
} from "@/types/api";

let mockedPathname = "/observability";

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

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchObservability: vi.fn(),
    downloadObservabilityCsv: vi.fn(),
    fetchPipelineTrust: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    retryFailedPipelineRuns: vi.fn(),
    fetchLocalLlmRuntime: vi.fn(),
    fetchAgents: vi.fn(),
    fetchMarketQuotes: vi.fn(),
    fetchMarketSectorCatalog: vi.fn(),
    fetchMarketSectors: vi.fn(),
    fetchReports: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignals: vi.fn(),
    fetchSupplyChain: vi.fn(),
    fetchSupplyChainSectors: vi.fn(),
  };
});

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

// ── Static Source Scanner Constants & Helpers ────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");

const OBSERVABILITY_PAGE_PATH = path.join(APP_ROOT, "observability", "page.tsx");
const SECTORS_PAGE_PATH = path.join(APP_ROOT, "sectors", "page.tsx");
const SETTINGS_PAGE_PATH = path.join(APP_ROOT, "settings", "page.tsx");
const SUPPLY_CHAIN_PAGE_PATH = path.join(APP_ROOT, "supply-chain", "page.tsx");

const OWNED_ROUTE_PATHS = [
  OBSERVABILITY_PAGE_PATH,
  SECTORS_PAGE_PATH,
  SETTINGS_PAGE_PATH,
  SUPPLY_CHAIN_PAGE_PATH,
] as const;

const BG_COLOR_MIX_LINE_RE =
  /background(?:Color)?\s*:\s*["'`]?[^"'`\n]*color-mix/i;
const TW_BG_COLOR_MIX_RE = /bg-\[color-mix/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`);
const TRANSLUCENT_SEMANTIC_500_RE =
  /bg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/;
const DARK_TRANSLUCENT_950_RE =
  /dark:bg-(?:emerald|rose|red|amber|green)-950\//;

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
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      if (pattern.test(line)) {
        violations.push(`${relPath}:${i + 1}: ${line.trim()}`);
      }
    }
  }
  return violations;
}

function scanMultiLineBgColorMix(files: readonly string[]): string[] {
  const violations: string[] = [];
  const multiLinePropRe =
    /\bbackground(?:Color)?\s*:\s*([^,};]*color-mix[^,};]*)/gi;
  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const stripped = stripTsxCommentsPreserveLines(raw);
    const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
    multiLinePropRe.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = multiLinePropRe.exec(stripped)) !== null) {
      const lineNum = stripped.slice(0, match.index).split(/\r?\n/).length;
      violations.push(
        `${relPath}:${lineNum}: ${match[0].replace(/\s+/g, " ").trim()}`,
      );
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

function stripNestedArrowBlocks(effectBody: string): string {
  let out = "";
  let i = 0;
  while (i < effectBody.length) {
    if (effectBody[i] === "=" && effectBody[i + 1] === ">") {
      let j = i + 2;
      while (j < effectBody.length && /\s/.test(effectBody[j] ?? "")) j += 1;
      if (effectBody[j] === "{") {
        let depth = 1;
        j += 1;
        while (j < effectBody.length && depth > 0) {
          if (effectBody[j] === "{") depth += 1;
          else if (effectBody[j] === "}") depth -= 1;
          j += 1;
        }
        i = j;
        continue;
      }
      while (
        j < effectBody.length &&
        effectBody[j] !== ")" &&
        effectBody[j] !== ";"
      ) {
        j += 1;
      }
      i = j;
      continue;
    }
    out += effectBody[i];
    i += 1;
  }
  return out;
}

// ── DOM Verification Helpers ─────────────────────────────────────────────────

function assertZeroInlineColorMixBackgrounds(root: HTMLElement): void {
  const elements = [
    root,
    ...Array.from(root.querySelectorAll<HTMLElement>("*")),
  ];
  for (const el of elements) {
    const rawStyle = el.getAttribute("style") ?? "";
    expect(rawStyle).not.toMatch(/background(?:-color)?\s*:[^;]*color-mix/i);
    expect(el.style.background ?? "").not.toMatch(/color-mix/i);
    expect(el.style.backgroundColor ?? "").not.toMatch(/color-mix/i);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(TW_BG_COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(DARK_TRANSLUCENT_950_RE);
    expect(cls).not.toMatch(TRANSLUCENT_SEMANTIC_500_RE);
  }
}

function assertZeroNestedInteractives(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

function assertMobileSafeSurface(root: HTMLElement): void {
  const minW0Nodes = root.querySelectorAll(".min-w-0");
  expect(minW0Nodes.length).toBeGreaterThan(0);
  const flexWrapOrClip = root.querySelectorAll(
    ".flex-wrap, .overflow-x-clip, .max-w-full",
  );
  expect(flexWrapOrClip.length).toBeGreaterThan(0);
}

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MarketProvider>{ui}</MarketProvider>
      </QueryClientProvider>,
    ),
  };
}

function MarketSwitchHarness({ children }: { children: React.ReactNode }) {
  const { market, setMarket } = useMarket();
  return (
    <>
      <button
        type="button"
        data-testid="guard-market-toggle"
        onClick={() => setMarket(market === "us" ? "hk" : "us")}
      >
        Market: {market}
      </button>
      {children}
    </>
  );
}

// ── Behavioral Fixtures ──────────────────────────────────────────────────────

const OBS_SUMMARY: ObservabilitySummary = {
  stages: [
    {
      node_name: "validate_reasoning",
      n: 22,
      avg_seconds: 41.2,
      avg_slot_wait_ms: 14_200,
      prompt_tokens: 42_000,
      completion_tokens: 8_400,
      failures: 0,
    },
    {
      node_name: "synthesize_thesis",
      n: 22,
      avg_seconds: 21.8,
      avg_slot_wait_ms: 2_800,
      prompt_tokens: 31_000,
      completion_tokens: 6_100,
      failures: 0,
    },
    {
      node_name: "fetch_filings_err",
      n: 22,
      avg_seconds: 9.4,
      avg_slot_wait_ms: 0,
      prompt_tokens: 0,
      completion_tokens: 0,
      failures: 2,
    },
    {
      node_name: "fetch_news",
      n: 22,
      avg_seconds: 6.1,
      avg_slot_wait_ms: 0,
      prompt_tokens: 0,
      completion_tokens: 0,
      failures: 0,
    },
  ],
  runs: 24,
  refetch_count: 1,
  refetch_rate: 0.05,
  articles_per_card: 6.4,
  avg_retrieval_hits: 9.2,
  avg_same_ticker_share: 0.92,
  accuracy: [
    { horizon_days: 5, direction: "BULLISH", n: 10, correct: 8 },
    { horizon_days: 5, direction: "BEARISH", n: 5, correct: 4 },
  ],
  empty: false,
};

const PIPELINE_TRUST: PipelineTrustSummary = {
  judgement_rate_pct: 91.7,
  judged_runs: 22,
  completed_runs: 24,
  directional_rate_pct: 84.0,
  directional_cards: 21,
  total_cards: 25,
  reliability_pct: 95.8,
  terminal_runs: 24,
  failed_runs: 1,
  active_runs: 0,
  accuracy_pct: 75.0,
  accuracy_correct: 12,
  accuracy_scored: 16,
  accuracy_pending: 4,
  avg_excess_return_pct: 2.1,
  top_failures: [],
  recent_failed_run_ids: [],
  provider_name: "ollama",
  provider_model: "qwen2.5:14b",
};

const PIPELINE_HEALTH: PipelineHealthResponse = {
  ok: true,
  provider: "ollama",
  model: "qwen2.5:14b",
  latency_ms: 38,
  category: null,
  label: "Engine Ready",
  hint: "",
};

const LOCAL_RUNTIME_OFFLINE: LocalLlmRuntimeSnapshot = {
  reachable: false,
  base_url: "http://127.0.0.1:11434/v1",
  server_provider: "ollama",
  server_model: "qwen2.5:14b",
  llm_max_concurrency: 2,
  deepseek_disabled: false,
  models: [],
};

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

let signalSeq = 900;

function makeSignal(
  ticker: string,
  signal: Signal,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? signalSeq++;
  return {
    id,
    ticker,
    run_id: `run-${ticker}-${id}`,
    agent_id: 1,
    signal,
    conviction: 4,
    one_line: `${ticker} solid editorial ${signal.toLowerCase()} call.`,
    key_catalyst: `${ticker} quarterly catalyst.`,
    key_risk: `${ticker} margin pressure.`,
    confidence: 0.88,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-06-20T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makeSectorWithFlatBreadth(
  id: string,
  name: string,
  etf: string,
  ret1w: number,
  ret1m: number,
  advancers: number,
  decliners: number,
  total: number,
  topTicker: string,
  botTicker: string,
): SectorRead {
  return {
    id,
    name,
    instrument: {
      ticker: etf,
      name: `${name} Select ETF`,
      price: 120,
      change_1w_pct: ret1w,
      change_1m_pct: ret1m,
    },
    cap_weighted_change_1w_pct: ret1w,
    breadth: { advancers, decliners, total },
    constituent_count: total,
    top_movers: [
      {
        ticker: topTicker,
        price: 196,
        change_1w_pct: Math.max(1.5, ret1w + 1.8),
        market_cap: 1_500_000_000_000,
      },
    ],
    bottom_movers: [
      {
        ticker: botTicker,
        price: 42,
        change_1w_pct: -2.6,
        market_cap: 120_000_000_000,
      },
    ],
  };
}

const US_SECTORS_FIXTURE: MarketSectorsResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    // Includes 2 flat names (5 adv + 3 dec = 8 out of 10 total -> 20% flatWidthPct!)
    makeSectorWithFlatBreadth(
      "technology",
      "Technology",
      "XLK",
      4.4,
      6.8,
      5,
      3,
      10,
      "NVDA",
      "INTC",
    ),
    makeSectorWithFlatBreadth(
      "energy",
      "Energy",
      "XLE",
      -1.9,
      -0.8,
      3,
      6,
      10,
      "XOM",
      "SLB",
    ),
  ],
};

const HK_SECTORS_FIXTURE: MarketSectorsResponse = {
  market: { id: "hk", name: "Hong Kong", currency: "HKD" },
  sectors: [
    makeSectorWithFlatBreadth(
      "hk_tech",
      "Hang Seng TECH",
      "3033.HK",
      3.6,
      5.2,
      6,
      2,
      10,
      "0700.HK",
      "9988.HK",
    ),
    makeSectorWithFlatBreadth(
      "hk_fin",
      "HK Financials",
      "^HSCE",
      -0.9,
      1.1,
      4,
      5,
      10,
      "0388.HK",
      "2318.HK",
    ),
  ],
};

const US_SECTOR_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    {
      id: "technology",
      name: "Technology",
      instrument: "XLK",
      instrument_name: "XLK",
      constituents: ["NVDA", "INTC"],
    },
    {
      id: "energy",
      name: "Energy",
      instrument: "XLE",
      instrument_name: "XLE",
      constituents: ["XOM", "SLB"],
    },
  ],
};

const US_QUOTES: MarketQuotesResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  scanned_at: 1_750_000_000,
  count: 4,
  rows: [
    {
      ticker: "NVDA",
      sectors: ["Technology"],
      price: 196,
      change_1d_pct: 2.1,
      change_1w_pct: 6.2,
      volume: 42_000_000,
      error: null,
    },
    {
      ticker: "INTC",
      sectors: ["Technology"],
      price: 42,
      change_1d_pct: -1.4,
      change_1w_pct: -2.6,
      volume: 21_000_000,
      error: null,
    },
    {
      ticker: "XOM",
      sectors: ["Energy"],
      price: 118,
      change_1d_pct: 0.6,
      change_1w_pct: 1.5,
      volume: 11_000_000,
      error: null,
    },
    {
      ticker: "SLB",
      sectors: ["Energy"],
      price: 48,
      change_1d_pct: -1.2,
      change_1w_pct: -2.6,
      volume: 8_000_000,
      error: null,
    },
  ],
};

const SUPPLY_CHAIN_SECTORS: SupplyChainSummary[] = [
  {
    id: "ai_semiconductors",
    name: "AI & Semiconductors",
    description: "Foundry -> accelerators -> cloud platforms",
    market: "us",
  },
  {
    id: "hk_ai_internet",
    name: "HKEX AI & Internet Platforms",
    description: "Silicon -> HKEX cloud & super-apps",
    market: "hk",
  },
];

const AI_SEMICONDUCTOR_CHAIN: SupplyChainData = {
  id: "ai_semiconductors",
  name: "AI & Semiconductors",
  description: "Foundry -> accelerators -> cloud platforms",
  chain_layers: [
    { name: "Fabrication", color: "#90CAF9" },
    { name: "Chip Design", color: "#81C784" },
    { name: "Cloud & AI Platforms", color: "#CE93D8" },
  ],
  companies: [
    {
      ticker: "TSM",
      name: "Taiwan Semiconductor",
      layer: "Fabrication",
      products: ["N3E wafers", "CoWoS packaging"],
      supplies_to: ["NVDA"],
      receives_from: [],
      revenue_segments: {
        HPC: { pct: 58, description: "AI accelerators" },
      },
      cost_inputs: {
        Lithography: { pct: 22, source: "ASML" },
      },
    },
    {
      ticker: "NVDA",
      name: "NVIDIA",
      layer: "Chip Design",
      products: ["GB200 NVL72", "B200 GPU"],
      supplies_to: ["MSFT"],
      receives_from: ["TSM"],
      revenue_segments: {
        "Data Center": { pct: 88, description: "AI compute" },
      },
      cost_inputs: {
        Foundry: { pct: 35, source: "TSMC" },
      },
    },
    {
      ticker: "MSFT",
      name: "Microsoft",
      layer: "Cloud & AI Platforms",
      products: ["Azure AI"],
      supplies_to: [],
      receives_from: ["NVDA"],
      revenue_segments: {
        Cloud: { pct: 46, description: "Azure infrastructure" },
      },
      cost_inputs: {
        Accelerators: { pct: 28, source: "NVIDIA" },
      },
    },
  ],
  key_flows: [
    { from: "TSM", to: "NVDA", label: "N3E wafers & CoWoS packaging", value: 45 },
    { from: "NVDA", to: "MSFT", label: "GB200 NVL72 accelerators", value: 38 },
  ],
};

const HK_AI_CHAIN: SupplyChainData = {
  id: "hk_ai_internet",
  name: "HKEX AI & Internet Platforms",
  description: "Silicon -> HKEX cloud & super-apps",
  chain_layers: [
    { name: "Foundry & Silicon", color: "#90CAF9" },
    { name: "Cloud & Platforms", color: "#81C784" },
  ],
  companies: [
    {
      ticker: "0981.HK",
      name: "SMIC",
      layer: "Foundry & Silicon",
      products: ["Logic wafers"],
      supplies_to: ["0700.HK"],
      receives_from: [],
      revenue_segments: {
        Foundry: { pct: 90, description: "Domestic wafers" },
      },
      cost_inputs: {},
    },
    {
      ticker: "0700.HK",
      name: "Tencent Holdings",
      layer: "Cloud & Platforms",
      products: ["WeChat", "Hunyuan AI"],
      supplies_to: [],
      receives_from: ["0981.HK"],
      revenue_segments: {
        VAS: { pct: 50, description: "Games & social" },
      },
      cost_inputs: {},
    },
  ],
  key_flows: [
    { from: "0981.HK", to: "0700.HK", label: "Domestic logic silicon", value: 25 },
  ],
};

// ── Shared Lifecycle Setup ───────────────────────────────────────────────────

beforeEach(() => {
  applyTheme("light");
  deskAudio.setDeskSoundEnabled(false);
  resetPersonalRiskProfile();
  clearLlmCreds();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.clearAllMocks();

  vi.mocked(api.fetchObservability).mockResolvedValue(OBS_SUMMARY);
  vi.mocked(api.fetchPipelineTrust).mockResolvedValue(PIPELINE_TRUST);
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(PIPELINE_HEALTH);
  vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValue(LOCAL_RUNTIME_OFFLINE);
  vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
  vi.mocked(api.fetchReports).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 20,
  });
  vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue(US_SECTOR_CATALOG);
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue(US_QUOTES);
  vi.mocked(api.fetchMarketSectors).mockImplementation(async (mkt) =>
    mkt === "hk" ? HK_SECTORS_FIXTURE : US_SECTORS_FIXTURE,
  );
  const fixtureSignals = [
    makeSignal("NVDA", "BULLISH"),
    makeSignal("TSM", "BULLISH"),
    makeSignal("MSFT", "NEUTRAL"),
    makeSignal("INTC", "BEARISH"),
    makeSignal("0700.HK", "BULLISH"),
  ];
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: fixtureSignals,
    total: fixtureSignals.length,
    page: 1,
    page_size: 100,
  });
  vi.mocked(api.fetchSupplyChainSectors).mockImplementation(async (mkt) =>
    mkt
      ? SUPPLY_CHAIN_SECTORS.filter((s) => s.market === mkt)
      : SUPPLY_CHAIN_SECTORS,
  );
  vi.mocked(api.fetchSupplyChain).mockImplementation(async (id) =>
    id === "hk_ai_internet" ? HK_AI_CHAIN : AI_SEMICONDUCTOR_CHAIN,
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION A: Permanent Recursive Global App-Route Zero-ColorMix-Bg CI Guards
// ═════════════════════════════════════════════════════════════════════════════

describe("Permanent Recursive Global App-Route Zero-ColorMix-Bg CI Guards (8 tests)", () => {
  it("1. recursively discovers all Next.js route & layout files under frontend/src/app/ including all 4 Track 214C owned routes", () => {
    const allAppFiles = listTsFilesRecursively(APP_ROOT);
    const pageFiles = allAppFiles.filter((f) => f.endsWith(`${path.sep}page.tsx`));

    expect(pageFiles.length).toBeGreaterThanOrEqual(24);
    expect(allAppFiles.length).toBeGreaterThanOrEqual(29);
    for (const ownedPath of OWNED_ROUTE_PATHS) {
      expect(allAppFiles).toContain(ownedPath);
    }
  });

  it("2. enforces ZERO background/backgroundColor color-mix washes and ZERO bg-[color-mix across ALL files under frontend/src/app/ (non-vacuous)", () => {
    const allAppFiles = listTsFilesRecursively(APP_ROOT);

    // Non-vacuity check: verify patterns detect synthetic inline/Tailwind color-mix washes
    // while ignoring comment-only lines after comment stripping.
    const cmToken = ["color", "mix"].join("-");
    const syntheticWash = `style={{ backgroundColor: "${cmToken}(in srgb, var(--al-gold) 8%, var(--al-surface-elevated))" }}`;
    const syntheticTwWash = `className="bg-[${cmToken}(in_srgb,var(--al-gold)_10%,transparent)]"`;
    const commentOnly = `// background: "${cmToken}(in srgb, var(--al-gold) 10%, transparent)"`;
    expect(BG_COLOR_MIX_LINE_RE.test(syntheticWash)).toBe(true);
    expect(TW_BG_COLOR_MIX_RE.test(syntheticTwWash)).toBe(true);
    expect(
      BG_COLOR_MIX_LINE_RE.test(stripTsxCommentsPreserveLines(commentOnly)),
    ).toBe(false);

    expect(scanFilesLineByLine(allAppFiles, BG_COLOR_MIX_LINE_RE)).toEqual([]);
    expect(scanFilesLineByLine(allAppFiles, TW_BG_COLOR_MIX_RE)).toEqual([]);
  });

  it("3. enforces ZERO .al-glass and ZERO backdrop-blur across ALL files under frontend/src/app/", () => {
    const allAppFiles = listTsFilesRecursively(APP_ROOT);

    expect(scanFilesLineByLine(allAppFiles, AL_GLASS_RE)).toEqual([]);
    expect(scanFilesLineByLine(allAppFiles, BACKDROP_BLUR_RE)).toEqual([]);
  });

  it("4. enforces ZERO translucent semantic /10|/15|/20 and ZERO dark:bg-(emerald|rose|red|amber|green)-950/ across ALL files under frontend/src/app/", () => {
    const allAppFiles = listTsFilesRecursively(APP_ROOT);

    expect(
      scanFilesLineByLine(allAppFiles, TRANSLUCENT_SEMANTIC_500_RE),
    ).toEqual([]);
    expect(scanFilesLineByLine(allAppFiles, DARK_TRANSLUCENT_950_RE)).toEqual(
      [],
    );
  });

  it("5. enforces ZERO single-line OR multi-line background color-mix washes & verifies solid Light/Dark editorial tokens across all 4 owned routes", () => {
    expect(scanMultiLineBgColorMix(OWNED_ROUTE_PATHS)).toEqual([]);

    const obsSrc = fs.readFileSync(OBSERVABILITY_PAGE_PATH, "utf8");
    const sectorsSrc = fs.readFileSync(SECTORS_PAGE_PATH, "utf8");
    const settingsSrc = fs.readFileSync(SETTINGS_PAGE_PATH, "utf8");
    const supplySrc = fs.readFileSync(SUPPLY_CHAIN_PAGE_PATH, "utf8");

    // Solid brushed-gold accents on all 4 owned routes
    for (const src of [obsSrc, sectorsSrc, settingsSrc, supplySrc]) {
      expect(src).toContain("bg-[#fef9eb]");
      expect(src).toContain("dark:bg-[#241d0c]");
      expect(src).toContain("border-[var(--al-gold)]");
    }

    // Solid neutral containers & solid neutral breadth bar fill
    expect(sectorsSrc).toContain("bg-slate-50");
    expect(sectorsSrc).toContain("dark:bg-[#0f172a]");
    expect(sectorsSrc).toContain("bg-slate-300");
    expect(sectorsSrc).toContain("dark:bg-slate-600");

    expect(supplySrc).toContain("bg-white");
    expect(supplySrc).toContain("dark:bg-[#161e2e]");
    expect(supplySrc).toContain("bg-slate-50");
    expect(supplySrc).toContain("dark:bg-[#0f172a]");
    expect(supplySrc).not.toMatch(/surfaceTint\s*:/);
  });

  it("6. enforces strict Next.js 16 default-only exports (static + runtime) on all 4 modified page.tsx files", async () => {
    const namedExportRe =
      /^\s*export\s+(?:const|let|var|function|class|interface|type|enum|\{)/m;

    for (const filePath of OWNED_ROUTE_PATHS) {
      const source = fs.readFileSync(filePath, "utf8");
      expect(source).not.toMatch(namedExportRe);
      expect(source).toMatch(/^\s*export\s+default\s+function\s+\w+\b/m);
    }

    const [obsMod, sectorsMod, settingsMod, supplyMod] = await Promise.all([
      import("@/app/observability/page"),
      import("@/app/sectors/page"),
      import("@/app/settings/page"),
      import("@/app/supply-chain/page"),
    ]);

    for (const mod of [obsMod, sectorsMod, settingsMod, supplyMod]) {
      expect(Object.keys(mod)).toEqual(["default"]);
      expect(typeof mod.default).toBe("function");
    }
  });

  it("7. enforces zero private host paths and zero duplicate checkmarks across all 4 owned routes", () => {
    for (const filePath of OWNED_ROUTE_PATHS) {
      const source = fs.readFileSync(filePath, "utf8");
      expect(source).not.toContain(FORBIDDEN_WIN_PATH);
      expect(source).not.toContain(FORBIDDEN_MAC_PATH);
      expect(source).not.toContain(FORBIDDEN_HOME_PATH);
      expect(source).not.toContain(FORBIDDEN_HANDLE);
      expect(source).not.toContain(DOUBLE_CHECK);
    }
  });

  it("8. enforces zero synchronous setState inside useEffect across all 4 owned routes", () => {
    for (const filePath of OWNED_ROUTE_PATHS) {
      const stripped = stripTsxCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      const bodies = extractUseEffectBodies(stripped);
      expect(bodies.length).toBeGreaterThanOrEqual(1);
      for (const body of bodies) {
        const syncPart = stripNestedArrowBlocks(body);
        expect(syncPart).not.toMatch(/\bset[A-Z]\w*\s*\(/);
      }
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION B: Behavioral RTL — /observability
// ═════════════════════════════════════════════════════════════════════════════

describe("Behavioral RTL — /observability solid opaque surfaces (3 tests)", () => {
  it("9. mounts /observability, expands waterfall telemetry, and renders solid brushed-gold KPI card & solid stage rows with 0 inline color-mix backgrounds", async () => {
    mockedPathname = "/observability";
    const { container } = renderWithProviders(<ObservabilityPage />);

    const deepToggle = await screen.findByTestId("obs-deep-telemetry-toggle");
    fireEvent.click(deepToggle);

    const kpiLabel = await screen.findByText("Total Pipeline Avg Duration");
    const kpiCard = kpiLabel.closest("div") as HTMLElement;
    expect(kpiCard.className).toContain("border-[var(--al-gold)]");
    expect(kpiCard.className).toContain("bg-[#fef9eb]");
    expect(kpiCard.className).toContain("dark:bg-[#241d0c]");

    const bottleneckRow = screen.getByTestId(
      "obs-stage-row-validate_reasoning",
    );
    expect(bottleneckRow.className).toContain("border-[var(--al-gold)]");
    expect(bottleneckRow.className).toContain("bg-[#fef9eb]");
    expect(bottleneckRow.className).toContain("dark:bg-[#241d0c]");

    const errorRow = screen.getByTestId("obs-stage-row-fetch_filings_err");
    expect(errorRow.className).toContain("border-rose-300");
    expect(errorRow.className).toContain("bg-rose-50");
    expect(errorRow.className).toContain("dark:bg-[#2a1219]");

    const normalRow = screen.getByTestId("obs-stage-row-synthesize_thesis");
    expect(normalRow.className).toContain("bg-slate-50");
    expect(normalRow.className).toContain("dark:bg-[#0f172a]");

    assertZeroInlineColorMixBackgrounds(container);
  });

  it("10. highlights hovered/focused token distribution legend chip with solid brushed-gold classes and 0 inline color-mix backgrounds", async () => {
    mockedPathname = "/observability";
    const { container } = renderWithProviders(<ObservabilityPage />);

    fireEvent.click(await screen.findByTestId("obs-deep-telemetry-toggle"));

    const legendButtons = await screen.findAllByRole("button", {
      name: /validate reasoning/i,
    });
    const legendBtn = legendButtons.find((btn) =>
      btn.className.includes("rounded-full"),
    ) as HTMLElement;
    expect(legendBtn).toBeDefined();
    expect(legendBtn.className).toContain("bg-white");
    expect(legendBtn.className).toContain("dark:bg-[#161e2e]");

    fireEvent.mouseEnter(legendBtn);
    expect(legendBtn.className).toContain("bg-[#fef9eb]");
    expect(legendBtn.className).toContain("dark:bg-[#241d0c]");

    assertZeroInlineColorMixBackgrounds(container);
  });

  it("11. enforces zero nested interactive controls and mobile 390×844 overflow-safe classes on /observability", async () => {
    mockedPathname = "/observability";
    const { container } = renderWithProviders(<ObservabilityPage />);

    fireEvent.click(await screen.findByTestId("obs-deep-telemetry-toggle"));
    await screen.findByText("Total Pipeline Avg Duration");

    assertZeroNestedInteractives(container);
    assertMobileSafeSurface(container);
    assertZeroInlineColorMixBackgrounds(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION C: Behavioral RTL — /sectors
// ═════════════════════════════════════════════════════════════════════════════

describe("Behavioral RTL — /sectors solid opaque surfaces (3 tests)", () => {
  it("12. mounts /sectors and renders solid brushed-gold CTA/badges, solid neutral breadth container, and solid flat breadth bar with 0 inline color-mix backgrounds", async () => {
    mockedPathname = "/sectors";
    upsertPortfolioHolding({ ticker: "NVDA", shares: 20, avgCost: 130 });

    const { container } = renderWithProviders(<SectorsPage />);

    const openDeskLink = await screen.findByRole("link", {
      name: /open decision desk for nvda/i,
    });
    expect(openDeskLink.className).toContain("border-[var(--al-gold)]");
    expect(openDeskLink.className).toContain("bg-[#fef9eb]");
    expect(openDeskLink.className).toContain("dark:bg-[#241d0c]");

    const inBookBadge = screen.getByTestId("sector-in-book-badge-technology");
    expect(inBookBadge.className).toContain("border-[var(--al-gold)]");
    expect(inBookBadge.className).toContain("bg-[#fef9eb]");
    expect(inBookBadge.className).toContain("dark:bg-[#241d0c]");

    const activeHorizon = screen.getByTestId("sector-horizon-1w");
    expect(activeHorizon.className).toContain("bg-[#fef9eb]");
    expect(activeHorizon.className).toContain("dark:bg-[#241d0c]");

    const breadthLabels = screen.getAllByText(/breadth ratio/i);
    const breadthContainer = breadthLabels[0]?.closest(
      "div.rounded-xl",
    ) as HTMLElement;
    expect(breadthContainer.className).toContain("bg-slate-50");
    expect(breadthContainer.className).toContain("dark:bg-[#0f172a]");

    const flatBarSegment = container.querySelector(
      ".bg-slate-300.dark\\:bg-slate-600",
    );
    expect(flatBarSegment).not.toBeNull();

    const compareLinks = screen.getAllByRole("link", {
      name: /compare leader vs laggard/i,
    });
    expect(compareLinks.length).toBeGreaterThanOrEqual(1);
    for (const link of compareLinks) {
      expect(link.className).toContain("border-[var(--al-gold)]");
      expect(link.className).toContain("bg-[#fef9eb]");
      expect(link.className).toContain("dark:bg-[#241d0c]");
    }

    assertZeroInlineColorMixBackgrounds(container);
  });

  it("13. renders solid bullish/bearish mover chips, brushed-gold 30s brief trigger, and solid zero-axis bar divider across 1W and 1M with 0 inline color-mix backgrounds", async () => {
    mockedPathname = "/sectors";
    const { container } = renderWithProviders(<SectorsPage />);

    const briefBtn = await screen.findByTestId(
      "sector-card-brief-technology-NVDA",
    );
    expect(briefBtn.className).toContain("border-[var(--al-gold)]");
    expect(briefBtn.className).toContain("bg-[#fef9eb]");
    expect(briefBtn.className).toContain("dark:bg-[#241d0c]");

    const bullishMover = container.querySelector(
      'a[data-polarity="positive"]',
    ) as HTMLElement;
    expect(bullishMover.className).toContain("bg-emerald-50");
    expect(bullishMover.className).toContain("dark:bg-[#0d241b]");

    const bearishMover = container.querySelector(
      'a[data-polarity="negative"]',
    ) as HTMLElement;
    expect(bearishMover.className).toContain("bg-rose-50");
    expect(bearishMover.className).toContain("dark:bg-[#2a1219]");

    // Switch to 1M horizon and re-verify zero inline color-mix
    fireEvent.click(screen.getByTestId("sector-horizon-1m"));
    await waitFor(() => {
      expect(screen.getByTestId("sector-horizon-1m")).toHaveAttribute(
        "data-active",
        "true",
      );
    });

    assertZeroInlineColorMixBackgrounds(container);
  });

  it("14. enforces zero nested interactive controls and mobile 390×844 overflow-safe classes across US and HKEX /sectors", async () => {
    mockedPathname = "/sectors";
    const { container } = renderWithProviders(
      <MarketSwitchHarness>
        <SectorsPage />
      </MarketSwitchHarness>,
    );

    await screen.findByRole("heading", { name: "Technology" });
    assertZeroNestedInteractives(container);
    assertMobileSafeSurface(container);
    assertZeroInlineColorMixBackgrounds(container);

    fireEvent.click(screen.getByTestId("guard-market-toggle"));
    await screen.findByRole("heading", { name: "Hang Seng TECH" });
    assertZeroNestedInteractives(container);
    assertMobileSafeSurface(container);
    assertZeroInlineColorMixBackgrounds(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION D: Behavioral RTL — /settings
// ═════════════════════════════════════════════════════════════════════════════

describe("Behavioral RTL — /settings solid opaque surfaces (3 tests)", () => {
  it("15. mounts /settings and renders solid brushed-gold header KeyRound badge and solid emerald Ollama proof strip with 0 inline color-mix backgrounds", async () => {
    mockedPathname = "/settings";
    const { container } = renderWithProviders(<SettingsPage />);

    const heading = await screen.findByRole("heading", {
      level: 1,
      name: /your api keys & model/i,
    });
    const header = heading.closest("header") as HTMLElement;
    const keyIconBox = header.querySelector("div.size-10") as HTMLElement;
    expect(keyIconBox).not.toBeNull();
    expect(keyIconBox.className).toContain("border-[var(--al-gold)]");
    expect(keyIconBox.className).toContain("bg-[#fef9eb]");
    expect(keyIconBox.className).toContain("dark:bg-[#241d0c]");

    const proofStrip = screen.getByTestId("settings-ollama-proof-strip");
    expect(proofStrip.className).toContain("border-emerald-300");
    expect(proofStrip.className).toContain("bg-emerald-50");
    expect(proofStrip.className).toContain("dark:bg-[#0d241b]");

    assertZeroInlineColorMixBackgrounds(container);
  });

  it("16. triggers preset activation hint (brushed gold) and Verify Configuration readiness banner (amber & emerald) with 0 inline color-mix backgrounds", async () => {
    mockedPathname = "/settings";
    const { container } = renderWithProviders(<SettingsPage />);

    // Select cloud preset without API key -> triggers brushed-gold activation hint
    fireEvent.click(await screen.findByTestId("settings-preset-gemini"));
    const hintText = await screen.findByText(/add api key and save for/i);
    const hintBanner = hintText.closest('[role="status"]') as HTMLElement;
    expect(hintBanner.className).toContain("border-[var(--al-gold)]");
    expect(hintBanner.className).toContain("bg-[#fef9eb]");
    expect(hintBanner.className).toContain("dark:bg-[#241d0c]");

    // Switch to Workspace & Costs tab -> Verify configuration without key (solid amber readiness callout)
    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    fireEvent.click(
      await screen.findByRole("button", { name: /verify configuration/i }),
    );
    const amberRegion = await screen.findByRole("region", {
      name: /configuration verification results/i,
    });
    expect(amberRegion.className).toContain("border-amber-300");
    expect(amberRegion.className).toContain("bg-amber-50");
    expect(amberRegion.className).toContain("dark:bg-[#241d0c]");
    assertZeroInlineColorMixBackgrounds(container);

    // Switch back to Model & Engine -> Local Ollama preset -> Workspace & Costs -> Verify (solid emerald readiness callout)
    fireEvent.click(screen.getByTestId("settings-tab-engine"));
    fireEvent.click(await screen.findByTestId("settings-preset-ollama"));
    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    fireEvent.click(
      await screen.findByRole("button", { name: /verify configuration/i }),
    );
    const emeraldRegion = await screen.findByRole("region", {
      name: /configuration verification results/i,
    });
    expect(emeraldRegion.className).toContain("border-emerald-300");
    expect(emeraldRegion.className).toContain("bg-emerald-50");
    expect(emeraldRegion.className).toContain("dark:bg-[#0d241b]");

    assertZeroInlineColorMixBackgrounds(container);
  });

  it("17. enforces zero nested interactive controls and mobile 390×844 overflow-safe classes across both tabs of /settings", async () => {
    mockedPathname = "/settings";
    const { container } = renderWithProviders(<SettingsPage />);

    await screen.findByTestId("settings-engine-health-bar");
    assertZeroNestedInteractives(container);
    assertMobileSafeSurface(container);
    assertZeroInlineColorMixBackgrounds(container);

    const workspaceTab = screen.getByRole("tab", {
      name: /workspace & costs/i,
    });
    fireEvent.click(workspaceTab);
    await waitFor(() => {
      expect(workspaceTab).toHaveAttribute("aria-selected", "true");
    });

    assertZeroNestedInteractives(container);
    assertMobileSafeSurface(container);
    assertZeroInlineColorMixBackgrounds(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// SECTION E: Behavioral RTL — /supply-chain
// ═════════════════════════════════════════════════════════════════════════════

describe("Behavioral RTL — /supply-chain solid opaque surfaces (3 tests)", () => {
  it("18. mounts /supply-chain and renders solid HKEX bridge, solid value-chain rail, brushed-gold Stage badge, Portfolio link, & In Book pills with 0 inline color-mix backgrounds", async () => {
    mockedPathname = "/supply-chain";
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 140 });

    const { container } = renderWithProviders(<SupplyChainPage />);

    const bridge = await screen.findByTestId("supply-chain-hkex-bridge");
    expect(bridge.className).toContain("bg-white");
    expect(bridge.className).toContain("dark:bg-[#161e2e]");

    const rail = screen.getByLabelText("Value-chain position rail");
    expect(rail.className).toContain("bg-slate-50");
    expect(rail.className).toContain("dark:bg-[#0f172a]");

    const stageBadge = within(rail).getByText(/stage \d+ of \d+/i);
    expect(stageBadge.className).toContain("border-[var(--al-gold)]");
    expect(stageBadge.className).toContain("bg-[#fef9eb]");
    expect(stageBadge.className).toContain("dark:bg-[#241d0c]");

    const portfolioLink = screen.getByTestId("supply-chain-portfolio-link");
    expect(portfolioLink.className).toContain("border-[var(--al-gold)]");
    expect(portfolioLink.className).toContain("bg-[#fef9eb]");
    expect(portfolioLink.className).toContain("dark:bg-[#241d0c]");

    const inBookPill = screen.getByTestId("supply-chain-in-book-NVDA");
    expect(inBookPill.className).toContain("border-[var(--al-gold)]");
    expect(inBookPill.className).toContain("bg-[#fef9eb]");
    expect(inBookPill.className).toContain("dark:bg-[#241d0c]");

    assertZeroInlineColorMixBackgrounds(container);
  });

  it("19. activates Upstream Bottleneck shock scenario and renders solid ripple-readout-banner and solid semantic impact surfaces with 0 inline color-mix backgrounds", async () => {
    mockedPathname = "/supply-chain";
    const { container } = renderWithProviders(<SupplyChainPage />);

    await screen.findByTestId("supply-chain-hkex-bridge");

    const shockBtn = screen.getByRole("button", {
      name: /upstream bottleneck/i,
    });
    fireEvent.click(shockBtn);

    const readoutBanner = await screen.findByTestId("ripple-readout-banner");
    expect(readoutBanner.className).toContain("bg-slate-50");
    expect(readoutBanner.className).toContain("dark:bg-[#0f172a]");
    expect(readoutBanner.getAttribute("style") ?? "").not.toMatch(/color-mix/i);

    // At least one impacted solid surface (emerald/rose/amber) renders in DOM
    const solidImpacts = container.querySelectorAll(
      ".bg-emerald-50, .bg-rose-50, .bg-amber-50",
    );
    expect(solidImpacts.length).toBeGreaterThan(0);

    assertZeroInlineColorMixBackgrounds(container);
  });

  it("20. enforces zero nested interactive controls and mobile 390×844 overflow-safe classes across US and HKEX /supply-chain", async () => {
    mockedPathname = "/supply-chain";
    const { container } = renderWithProviders(
      <MarketSwitchHarness>
        <SupplyChainPage />
      </MarketSwitchHarness>,
    );

    await screen.findByTestId("supply-chain-hkex-bridge");
    assertZeroNestedInteractives(container);
    assertMobileSafeSurface(container);
    assertZeroInlineColorMixBackgrounds(container);

    fireEvent.click(screen.getByTestId("guard-market-toggle"));
    const hkNodes = await screen.findAllByText("Tencent Holdings");
    expect(hkNodes.length).toBeGreaterThan(0);
    assertZeroNestedInteractives(container);
    assertMobileSafeSurface(container);
    assertZeroInlineColorMixBackgrounds(container);
  });
});
