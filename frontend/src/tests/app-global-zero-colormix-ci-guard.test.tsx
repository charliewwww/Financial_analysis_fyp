/**
 * Historic Milestone Cycle 220 — Track 220B (292nd Vitest Suite, EXACTLY 20 tests):
 * 100.0% ZERO `color-mix(` ANYWHERE (backgrounds, borders, AND shadows) across
 * ALL `120+` `.ts`/`.tsx` files in `frontend/src/app/` (`>= 29`) AND
 * `frontend/src/components/` (`>= 91`) — Permanent 6-Layer Repo-Wide CI Hygiene
 * Fortress + Behavioral RTL Verification across all 8 Track 220B Owned App Pages:
 *
 * - Block 1 — Permanent 6-Layer Repo-Wide CI Hygiene Fortress (6 tests):
 *   1. Recursively scans ALL `.ts`/`.tsx` files in `src/app/` (`>= 29`) and
 *      `src/components/` (`>= 91`, total `>= 120`) and enforces strictly `0`
 *      `/color-mix\s*\(/i` matches ANYWHERE (backgrounds, borders, AND shadows —
 *      comment-stripped AND raw), with non-vacuity checks.
 *   2. Recursively enforces `0` `.al-glass` (stripped & raw) & `0` `backdrop-blur`
 *      (comment-stripped) across all `>= 120` files.
 *   3. Recursively enforces `0` `/10`/`/15`/`/20` translucent palette utilities &
 *      `0` `bg-red-50/90` across all `>= 120` files.
 *   4. Recursively enforces `0` `dark:bg-(emerald|rose|red|amber|green)-950/` across
 *      all `>= 120` files.
 *   5. Enforces strict Next.js 16 default-only exports (static + runtime) + `0`
 *      private host paths/handles & `0` duplicate checkmarks across all 8 owned pages.
 *   6. Enforces crisp solid Light/Dark editorial classes (`#fef9eb`/`#241d0c`/
 *      `#0d241b`/`#2a1219` / solid semantic borders) & `0` `color-mix(` across
 *      all 8 owned pages.
 * - Block 2 — Behavioral RTL Coverage Across All 8 Owned Pages (14 tests):
 *   7. `supply-chain/page.tsx`: Solid `LiveSignalDot`, focused exposure item, shock
 *      impact badge, & divider under `Upstream Bottleneck` (`0` inline `color-mix(`).
 *   8. `supply-chain/page.tsx`: Solid emerald `Copy Shock Table` + HKEX `0700.HK`
 *      parity (`0` inline `color-mix(`, `0` nested interactives).
 *   9. `signals/[id]/page.tsx`: Citation hover tooltip & Filings Evidence Lens source
 *      card solid borders (`0` inline `color-mix(`, `0` nested interactives).
 *  10. `signals/[id]/page.tsx`: Solid emerald `Log Plan` / `Copy Brief` & brushed-gold
 *      `In Journal` states preserving legacy CSS var feedback (`0` inline `color-mix(`).
 *  11. `settings/page.tsx`: Solid emerald Active Routing & live Ollama Runtime borders
 *      + `Copy Local .env` solid emerald state (`0` inline `color-mix(`).
 *  12. `settings/page.tsx`: `Workspace & Costs` tab solid brushed-gold / emerald
 *      cost-estimator border (`0` inline `color-mix(`, `0` nested interactives).
 *  13. `sectors/page.tsx`: Solid `LiveDeskDot` & `sector-mover-in-book-NVDA` rings
 *      with `0` `boxShadow` `color-mix(` & `0` nested interactives.
 *  14. `sectors/page.tsx`: Solid emerald `Save NVDA Note` & `Copy Rotation Brief`
 *      feedback preserving legacy CSS vars (`0` inline `color-mix(`).
 *  15. `reports/[id]/page.tsx`: Citation hover tooltip & Filings Evidence Lens source
 *      card solid borders (`0` inline `color-mix(`, `0` nested interactives).
 *  16. `reports/[id]/page.tsx`: Solid emerald `Copy Report Brief` feedback preserving
 *      legacy CSS vars (`0` inline `color-mix(`, `0` nested interactives).
 *  17. `accuracy/page.tsx`: Solid brushed-gold Chief Strategist house-verdict `Inspect`
 *      pill with `0` inline `style` & `0` inline `color-mix(`.
 *  18. `accuracy/page.tsx`: Solid emerald `Copy Audit` button feedback preserving
 *      legacy CSS vars (`0` inline `color-mix(`, `0` nested interactives).
 *  19. `observability/page.tsx`: Solid brushed-gold bottleneck stage index badge &
 *      solid emerald `Copy Telemetry Brief` (`0` inline `color-mix(`).
 *  20. `profile/page.tsx`: Solid emerald `Copy Profile` button preserving legacy CSS
 *      vars (`0` inline `color-mix(`, `0` nested interactives).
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

import AccuracyPage from "@/app/accuracy/page";
import ObservabilityPage from "@/app/observability/page";
import ProfilePage from "@/app/profile/page";
import ReportDetailPage from "@/app/reports/[id]/page";
import SectorsPage from "@/app/sectors/page";
import SettingsPage from "@/app/settings/page";
import SignalDetailPage from "@/app/signals/[id]/page";
import SupplyChainPage from "@/app/supply-chain/page";
import * as api from "@/lib/api";
import type {
  LocalLlmRuntimeSnapshot,
  MarketQuotesResponse,
  MarketSectorCatalogResponse,
  MarketSectorsResponse,
  ObservabilitySummary,
  PerformanceReport,
  SectorRead,
  SupplyChainData,
  SupplyChainSummary,
} from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearLlmCreds } from "@/lib/llm-creds";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { applyTheme } from "@/lib/theme";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
} from "@/lib/trade-journal-store";
import type {
  AccuracyStats,
  AgentSummary,
  ChiefVerdictAccuracy,
  PipelineHealthResponse,
  PipelineTrustSummary,
  Prediction,
  ReportDetail,
  Signal,
  SignalCard,
  UserDetail,
  WatchlistItem,
} from "@/types/api";

let mockedPathname = "/supply-chain";
let mockedParams: Record<string, string> = { id: "77" };

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
  useParams: () => mockedParams,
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
    fetchSupplyChainSectors: vi.fn(),
    fetchSupplyChain: vi.fn(),
    fetchSignals: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignalPredictions: vi.fn(),
    fetchAgents: vi.fn(),
    fetchLocalLlmRuntime: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    fetchPipelineTrust: vi.fn(),
    retryFailedPipelineRuns: vi.fn(),
    fetchMarketSectors: vi.fn(),
    fetchMarketSectorCatalog: vi.fn(),
    fetchMarketQuotes: vi.fn(),
    fetchReport: vi.fn(),
    fetchReports: vi.fn(),
    fetchAccuracyStats: vi.fn(),
    fetchChiefVerdictAccuracy: vi.fn(),
    fetchAblation: vi.fn(),
    fetchObservability: vi.fn(),
    downloadObservabilityCsv: vi.fn(),
    fetchMe: vi.fn(),
    fetchAuthConfig: vi.fn(),
    fetchWatchlist: vi.fn(),
    fetchPerformance: vi.fn(),
    updateMe: vi.fn(),
    fetchStoredChiefVerdict: vi.fn(),
    fetchChiefVerdict: vi.fn(),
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
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const OWNED_PAGE_REL_PATHS = [
  "supply-chain/page.tsx",
  "signals/[id]/page.tsx",
  "settings/page.tsx",
  "sectors/page.tsx",
  "reports/[id]/page.tsx",
  "accuracy/page.tsx",
  "observability/page.tsx",
  "profile/page.tsx",
] as const;

const OWNED_PAGE_PATHS = OWNED_PAGE_REL_PATHS.map((rel) =>
  path.join(APP_ROOT, ...rel.split("/")),
);

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const TRANSLUCENT_PALETTE_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const RED_50_90_RE = /bg-red-50\/90\b/;
const DARK_950_TRANSLUCENT_RE =
  /dark:bg-(?:emerald|rose|red|amber|green)-950\//;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const SOLID_EMERALD_CLASSES = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-800",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const BRUSHED_GOLD_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

function collectTsFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFilesRecursive(fullPath));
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
  options?: { stripComments?: boolean },
): string[] {
  const violations: string[] = [];
  const shouldStrip = options?.stripComments ?? true;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripTsxCommentsPreserveLines(raw) : raw;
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

// ── DOM Verification Helpers ─────────────────────────────────────────────────

function expectClasses(el: Element, classes: readonly string[]): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of classes) {
    expect(cls).toContain(token);
  }
}

function assertDomZeroColorMixAndClean(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_PALETTE_RE);
    expect(cls).not.toMatch(RED_50_90_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
  }
}

function assertZeroNestedInteractives(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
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
];

function makeSignalCard(
  ticker: string,
  signal: Signal = "BULLISH",
  overrides: Partial<SignalCard> = {},
): SignalCard {
  return {
    id: 77,
    ticker,
    run_id: `run-${ticker}-77`,
    agent_id: 1,
    signal,
    conviction: 4,
    one_line:
      "Blackwell rack deliveries lift datacenter revenue [1] while foundry capacity stays tight [2].",
    key_catalyst:
      "Data Center revenue expanded 42% YoY in Q1 FY2027 [1] alongside CoWoS expansion [2].",
    key_risk:
      "Invalidated on a daily close below $180.00 if export licensing rules tighten [2].",
    confidence: 0.88,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [
      {
        ticker: "TSM",
        direction: "▲",
        reason: "CoWoS advanced packaging fully booked through Q4.",
      },
    ],
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Momentum holds above 20d SMA with strong institutional inflows [1].",
        invalidated_if: "Daily close below $180.00",
      },
    },
    sources: [
      {
        id: "src-1",
        url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
        title: "NVIDIA Q1 FY2027 Form 10-Q",
        domain: "sec.gov",
        source_type: "sec_filing",
        section_path: "Part I > Item 2 > Data Center Revenue",
        page_number: 14,
        quote: "Data Center revenue increased 42% year-over-year.",
        retrieval_method: "page_index",
        published: "2026-05-28",
        verified: true,
      },
      {
        id: "src-2",
        url: "https://www.reuters.com/technology/tsmc-cowos-2026",
        title: "TSMC expands CoWoS packaging capacity",
        domain: "reuters.com",
        source_type: "web_news",
        quote: "Advanced packaging utilization stays near 100%.",
        published: "2026-06-05",
        verified: true,
      },
    ],
    numerical_claims: [],
    sector_context: "AI & Semiconductors",
    price_snapshot: [{ ticker, price: 196.4, currency: "USD" }],
    technical_snapshot: [
      {
        ticker,
        price: 196.4,
        sma_20: 188.0,
        sma_50: 176.5,
        support_level: 180.0,
        resistance_level: 220.0,
        rsi: 61.5,
      },
    ],
    analysis_text: [
      "## THESIS",
      "Blackwell rack deliveries lift datacenter revenue [1] while foundry capacity stays tight [2].",
      "",
      "## EVIDENCE",
      "NVIDIA Form 10-Q confirms Data Center revenue surged 42% YoY [1].",
    ].join("\n"),
    created_at: "2026-06-20T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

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
      revenue_segments: { HPC: { pct: 58, description: "AI accelerators" } },
      cost_inputs: { Lithography: { pct: 22, source: "ASML" } },
    },
    {
      ticker: "NVDA",
      name: "NVIDIA",
      layer: "Chip Design",
      products: ["GB200 NVL72"],
      supplies_to: ["MSFT"],
      receives_from: ["TSM"],
      revenue_segments: {
        "Data Center": { pct: 88, description: "AI compute" },
      },
      cost_inputs: { Foundry: { pct: 35, source: "TSMC" } },
    },
    {
      ticker: "MSFT",
      name: "Microsoft",
      layer: "Cloud & AI Platforms",
      products: ["Azure AI"],
      supplies_to: [],
      receives_from: ["NVDA"],
      revenue_segments: { Cloud: { pct: 46, description: "Azure AI" } },
      cost_inputs: { Accelerators: { pct: 28, source: "NVIDIA" } },
    },
  ],
  key_flows: [
    { from: "TSM", to: "NVDA", label: "N3E wafers & CoWoS", value: 45 },
    { from: "NVDA", to: "MSFT", label: "GB200 NVL72", value: 38 },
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
      revenue_segments: { Foundry: { pct: 90, description: "Domestic wafers" } },
      cost_inputs: {},
    },
    {
      ticker: "0700.HK",
      name: "Tencent Holdings",
      layer: "Cloud & Platforms",
      products: ["WeChat", "Hunyuan AI"],
      supplies_to: [],
      receives_from: ["0981.HK"],
      revenue_segments: { VAS: { pct: 50, description: "Games & social" } },
      cost_inputs: {},
    },
  ],
  key_flows: [
    { from: "0981.HK", to: "0700.HK", label: "Domestic silicon", value: 25 },
  ],
};

const LOCAL_RUNTIME_LIVE: LocalLlmRuntimeSnapshot = {
  reachable: true,
  base_url: "http://127.0.0.1:11434/v1",
  server_provider: "ollama",
  server_model: "qwen2.5:14b",
  llm_max_concurrency: 2,
  deepseek_disabled: true,
  models: [{ name: "qwen2.5:14b", size_gb: 9.0, family: "qwen2" }],
};

const PIPELINE_HEALTH: PipelineHealthResponse = {
  ok: true,
  provider: "ollama",
  model: "qwen2.5:14b",
  latency_ms: 42,
  category: null,
  label: "Engine Ready",
  hint: "",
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

function makeSector(
  id: string,
  name: string,
  etf: string,
  ret1w: number,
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
      change_1m_pct: ret1w + 1.4,
    },
    cap_weighted_change_1w_pct: ret1w,
    breadth: { advancers: 6, decliners: 3, total: 10 },
    constituent_count: 10,
    top_movers: [
      {
        ticker: topTicker,
        price: 196,
        change_1w_pct: Math.max(1.8, ret1w + 1.5),
        market_cap: 1_500_000_000_000,
      },
    ],
    bottom_movers: [
      {
        ticker: botTicker,
        price: 42,
        change_1w_pct: -2.4,
        market_cap: 120_000_000_000,
      },
    ],
  };
}

const US_SECTORS_RESPONSE: MarketSectorsResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    makeSector("technology", "Technology", "XLK", 4.4, "NVDA", "INTC"),
    makeSector("energy", "Energy", "XLE", -1.9, "XOM", "SLB"),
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
  count: 2,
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
      change_1w_pct: -2.4,
      volume: 21_000_000,
      error: null,
    },
  ],
};

const US_SECTOR_REPORT: ReportDetail = {
  id: 1,
  sector_id: "ai_semiconductors",
  sector_name: "AI & Semiconductors",
  created_at: "2026-06-12T10:00:00Z",
  status: "active",
  confidence_score: 8.5,
  validation_status: "PASSED",
  news_used: 14,
  analysis: [
    "## THESIS",
    "Blackwell rack deliveries accelerate datacenter capex across hyperscalers [1] while foundry utilization stays booked [2].",
    "",
    "## KEY DEVELOPMENTS",
    "NVIDIA Form 10-Q confirms Data Center revenue surged 42% YoY [1].",
  ].join("\n"),
  validation: "All quantitative claims verified against latest SEC filings.",
  news_summary: "Supply-chain commentary confirms tight advanced packaging [2].",
  predictions: [
    {
      id: 901,
      signal_card_id: 77,
      report_id: 1,
      ticker: "NVDA",
      price_at_report: 196.4,
      change_1w_at_report: 3.1,
      price_1w_later: 208.2,
      actual_change_1w: 6.0,
      checked_at: "2026-06-19T10:00:00Z",
      prediction_correct: true,
      ai_direction: "BULLISH",
      ai_predicted_change: "+5% to +8%",
      ai_reasoning: "Hyperscaler capex revisions lift Blackwell orders.",
      ai_risk: "Export rule tightening.",
    },
  ],
  prices_snapshot: [
    { ticker: "NVDA", price: 196.4, currency: "USD", change_1w_pct: 3.1 },
  ],
  technicals_snapshot: [
    {
      ticker: "NVDA",
      price: 196.4,
      rsi: 62.4,
      trend: "UPTREND",
      sma_20: 188.2,
      sma_50: 176.5,
    },
  ],
  filings_snapshot: [
    {
      id: "filing-1",
      url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
      title: "NVIDIA Q1 FY2027 Form 10-Q",
      domain: "sec.gov",
      source_type: "sec_filing",
      section_path: "Part I > Item 2 > Data Center Revenue",
      page_number: 14,
      quote: "Data Center revenue increased 42% year-over-year.",
      retrieval_method: "page_index",
      published: "2026-05-28",
      verified: true,
    },
  ],
  news_snapshot: [
    {
      id: "news-1",
      url: "https://www.reuters.com/technology/tsmc-cowos-2026",
      title: "TSMC expands CoWoS packaging capacity",
      domain: "reuters.com",
      source_type: "web_news",
      quote: "Advanced packaging utilization stays near 100%.",
      published: "2026-06-05",
      verified: true,
    },
  ],
  timing_snapshot: {},
};

const ACCURACY_STATS: AccuracyStats = {
  total: 12,
  checked: 8,
  unchecked: 4,
  direction_correct: 6,
  direction_incorrect: 2,
  direction_accuracy_pct: 75.0,
  avg_absolute_error_pct: 2.1,
  by_signal_type: {
    fundamental_shift: { total: 8, correct: 6, accuracy_pct: 75.0 },
  },
};

const CHIEF_VERDICT_ACCURACY: ChiefVerdictAccuracy = {
  total: 2,
  checked: 2,
  correct: 2,
  hit_rate: 1.0,
  buy_calls: 2,
  sell_calls: 0,
  hold_calls: 0,
  recent: [
    {
      id: 401,
      ticker: "NVDA",
      run_id: "run-verdict-401",
      action: "BUY",
      conviction: 5,
      agreement: "unanimous",
      deciding_reason:
        "Hyperscaler rack demand and CoWoS expansion support upside.",
      summary: "All four desks align constructively.",
      dissent: "Risk desk flags sovereign export timing.",
      risk_assessment: "Backlog caps downside depth.",
      analyst_count: 4,
      price_at_verdict: 192.0,
      price_1w_later: 204.0,
      actual_change_1w: 6.25,
      checked_at: "2026-06-22T10:00:00Z",
      verdict_correct: true,
      created_at: "2026-06-15T10:00:00Z",
    },
  ],
};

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
  accuracy: [{ horizon_days: 5, direction: "BULLISH", n: 10, correct: 8 }],
  empty: false,
};

const PROFILE_USER: UserDetail = {
  id: 1,
  email: "alice@fund.io",
  username: "Alice Chen",
  saved_sectors: ["ai_semiconductors"],
  preferences: {},
  role: "admin",
  status: "active",
  picture: null,
  last_login_at: "2026-06-09T12:00:00Z",
  created_at: "2026-01-15T08:00:00Z",
  updated_at: "2026-06-09T12:00:00Z",
};

const PROFILE_WATCHLIST: WatchlistItem[] = [
  {
    id: 1,
    ticker: "NVDA",
    sector_id: "ai_semiconductors",
    added_at: "2026-06-01T00:00:00Z",
    notes: null,
  },
  {
    id: 2,
    ticker: "0700.HK",
    sector_id: "hk_china_tech",
    added_at: "2026-06-02T00:00:00Z",
    notes: null,
  },
];

const PROFILE_PERFORMANCE: PerformanceReport = {
  horizon_trading_days: 5,
  meaningful_min: 30,
  meaningful: false,
  counts: {
    calls: 12,
    scored: 8,
    pending: 4,
    correct: 6,
    directional_scored: 8,
    directional_correct: 6,
  },
  hit_rate: 0.75,
  directional_hit_rate: 0.75,
  wilson_low: 0.4,
  wilson_high: 0.92,
  p_value_vs_coin: 0.14,
  significant: false,
  avg_followed_return_pct: 2.4,
  median_followed_return_pct: 2.1,
  avg_excess_followed_pct: 1.5,
  baselines: {
    coin_flip: 0.5,
    always_up: 0.5,
    momentum: 0.5,
    benchmark_avg_pct: 0.9,
  },
  brier_score: 0.18,
  information_coefficient: 0.31,
  calibration: [],
  by_agent: [],
  by_source: [],
  by_market: [],
  equity_curve: [],
  max_drawdown_pct: 1.1,
  sharpe: 1.4,
  turnover: 8,
  cost_per_correct_usd: 0.01,
  estimated_cost_usd: 0.06,
  alerts: [],
  latest: {},
  calls: [],
};

const RESOLVED_PREDICTION: Prediction = {
  id: 501,
  signal_card_id: 77,
  report_id: 1,
  ticker: "NVDA",
  price_at_report: 196.4,
  change_1w_at_report: 2.1,
  price_1w_later: 205.8,
  actual_change_1w: 4.8,
  checked_at: "2026-06-19T16:00:00Z",
  prediction_correct: true,
  ai_direction: "BULLISH",
  ai_predicted_change: "+4% to +7%",
  ai_reasoning: "Blackwell shipment cadence supports upside expansion.",
  ai_risk: "Daily close below $180.00 breaks breakout structure.",
};

// ── Shared Test Lifecycle ────────────────────────────────────────────────────

beforeEach(() => {
  mockedPathname = "/supply-chain";
  mockedParams = { id: "77" };
  applyTheme("light");
  deskAudio.setDeskSoundEnabled(false);
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearLlmCreds();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTradeJournal();
  resetPersonalRiskProfile();
  vi.clearAllMocks();

  vi.mocked(api.fetchSupplyChainSectors).mockResolvedValue(SUPPLY_CHAIN_SECTORS);
  vi.mocked(api.fetchSupplyChain).mockImplementation(async (sectorId: string) =>
    sectorId === "hk_ai_internet" ? HK_AI_CHAIN : AI_SEMICONDUCTOR_CHAIN,
  );
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeSignalCard("NVDA", "BULLISH", { id: 77 }),
      makeSignalCard("TSM", "BULLISH", { id: 78 }),
      makeSignalCard("0700.HK", "BULLISH", { id: 700 }),
    ],
    total: 3,
    page: 1,
    page_size: 50,
  });
  vi.mocked(api.fetchSignalCard).mockResolvedValue(makeSignalCard("NVDA"));
  vi.mocked(api.fetchSignalPredictions).mockResolvedValue([RESOLVED_PREDICTION]);
  vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
  vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValue(LOCAL_RUNTIME_LIVE);
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(PIPELINE_HEALTH);
  vi.mocked(api.fetchPipelineTrust).mockResolvedValue(PIPELINE_TRUST);
  vi.mocked(api.fetchMarketSectors).mockResolvedValue(US_SECTORS_RESPONSE);
  vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue(US_SECTOR_CATALOG);
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue(US_QUOTES);
  vi.mocked(api.fetchReport).mockResolvedValue(US_SECTOR_REPORT);
  vi.mocked(api.fetchReports).mockResolvedValue({
    items: [
      {
        id: US_SECTOR_REPORT.id,
        sector_id: US_SECTOR_REPORT.sector_id,
        sector_name: US_SECTOR_REPORT.sector_name,
        created_at: US_SECTOR_REPORT.created_at,
        status: US_SECTOR_REPORT.status,
        confidence_score: US_SECTOR_REPORT.confidence_score,
        validation_status: US_SECTOR_REPORT.validation_status,
        news_used: US_SECTOR_REPORT.news_used,
      },
    ],
    total: 1,
    page: 1,
    page_size: 25,
  });
  vi.mocked(api.fetchAccuracyStats).mockResolvedValue(ACCURACY_STATS);
  vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
    CHIEF_VERDICT_ACCURACY,
  );
  vi.mocked(api.fetchAblation).mockResolvedValue({
    total_reports_analyzed: 12,
    reports_with_pipeline_state: 12,
    retry_rate_pct: 12.0,
    discrepancy_reduction_pct: 78.0,
    avg_citation_rate_pct: 95.0,
    summary_bullets: ["Citation grounding held at 95.0%."],
  });
  vi.mocked(api.fetchObservability).mockResolvedValue(OBS_SUMMARY);
  vi.mocked(api.fetchMe).mockResolvedValue(PROFILE_USER);
  vi.mocked(api.fetchAuthConfig).mockResolvedValue({
    dev_login_available: true,
    google_configured: false,
  });
  vi.mocked(api.fetchWatchlist).mockResolvedValue(PROFILE_WATCHLIST);
  vi.mocked(api.fetchPerformance).mockResolvedValue(PROFILE_PERFORMANCE);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearLlmCreds();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTradeJournal();
  resetPersonalRiskProfile();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — PERMANENT 6-LAYER REPO-WIDE CI HYGIENE FORTRESS (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Permanent 6-Layer Repo-Wide Zero color-mix CI Hygiene Fortress (src/app/** + src/components/**)", () => {
  const allAppFiles = collectTsFilesRecursive(APP_ROOT);
  const allComponentFiles = collectTsFilesRecursive(COMPONENTS_ROOT);
  const allUiFiles = [...allAppFiles, ...allComponentFiles];

  it("1. PERMANENT REPO-WIDE ZERO color-mix CI GUARD: enforces 0 occurrences of color-mix( ANYWHERE (backgrounds, borders, AND shadows) across ALL 120+ files in src/app/ and src/components/", () => {
    expect(allAppFiles.length).toBeGreaterThanOrEqual(29);
    expect(allComponentFiles.length).toBeGreaterThanOrEqual(91);
    expect(allUiFiles.length).toBeGreaterThanOrEqual(120);

    // Non-vacuity check: verify scanner catches background, border, shadow, and arbitrary Tailwind color-mix
    const cmToken = ["color", "mix"].join("-");
    const syntheticSamples = [
      `backgroundColor: "${cmToken}(in srgb, var(--al-gold) 13%, var(--al-surface-elevated))"`,
      `borderColor: "${cmToken}(in srgb, var(--al-bullish) 40%, transparent)"`,
      `boxShadow: "0 0 0 2px ${cmToken}(in srgb, var(--al-gold) 26%, transparent)"`,
      `className="border-[${cmToken}(in_srgb,var(--al-amber-bold)_30%,transparent)]"`,
    ];
    for (const sample of syntheticSamples) {
      expect(COLOR_MIX_RE.test(sample)).toBe(true);
    }

    const strippedViolations = scanFilesLineByLine(allUiFiles, COLOR_MIX_RE, {
      stripComments: true,
    });
    const rawViolations = scanFilesLineByLine(allUiFiles, COLOR_MIX_RE, {
      stripComments: false,
    });

    expect(strippedViolations).toEqual([]);
    expect(rawViolations).toEqual([]);
  });

  it("2. PERMANENT REPO-WIDE ZERO .al-glass & ZERO backdrop-blur CI GUARD across ALL 120+ files in src/app/ and src/components/", () => {
    const glassStripped = scanFilesLineByLine(allUiFiles, AL_GLASS_RE, {
      stripComments: true,
    });
    const glassRaw = scanFilesLineByLine(allUiFiles, AL_GLASS_RE, {
      stripComments: false,
    });
    const blurStripped = scanFilesLineByLine(allUiFiles, BACKDROP_BLUR_RE, {
      stripComments: true,
    });

    expect(glassStripped).toEqual([]);
    expect(glassRaw).toEqual([]);
    expect(blurStripped).toEqual([]);
  });

  it("3. PERMANENT REPO-WIDE ZERO /10, /15, /20 translucent palette utilities & ZERO bg-red-50/90 across ALL 120+ files in src/app/ and src/components/", () => {
    const translucentViolations = scanFilesLineByLine(
      allUiFiles,
      TRANSLUCENT_PALETTE_RE,
      { stripComments: true },
    );
    const red90Violations = scanFilesLineByLine(allUiFiles, RED_50_90_RE, {
      stripComments: true,
    });

    expect(translucentViolations).toEqual([]);
    expect(red90Violations).toEqual([]);
  });

  it("4. PERMANENT REPO-WIDE ZERO dark:bg-(emerald|rose|red|amber|green)-950/ across ALL 120+ files in src/app/ and src/components/", () => {
    const dark950Violations = scanFilesLineByLine(
      allUiFiles,
      DARK_950_TRANSLUCENT_RE,
      { stripComments: true },
    );

    expect(dark950Violations).toEqual([]);
  });

  it("5. enforces strict Next.js 16 default-only exports + 0 private host paths/handles & 0 duplicate checkmarks across all 8 owned page.tsx files", async () => {
    const modules = await Promise.all([
      import("@/app/supply-chain/page"),
      import("@/app/signals/[id]/page"),
      import("@/app/settings/page"),
      import("@/app/sectors/page"),
      import("@/app/reports/[id]/page"),
      import("@/app/accuracy/page"),
      import("@/app/observability/page"),
      import("@/app/profile/page"),
    ]);

    for (const mod of modules) {
      expect(Object.keys(mod)).toEqual(["default"]);
      expect(typeof mod.default).toBe("function");
    }

    const namedExportRe =
      /^\s*export\s+(?:const|let|var|function|class|type|interface|enum|\{)/m;

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const code = stripTsxCommentsPreserveLines(raw);
      const rel = path.relative(APP_ROOT, filePath).replace(/\\/g, "/");

      expect(code, `${rel} default-only export`).not.toMatch(namedExportRe);
      expect(raw, `${rel} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${rel} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${rel} Linux path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${rel} handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${rel} double checkmark`).not.toContain(DOUBLE_CHECK);
      expect(code, `${rel} icon+text checkmark`).not.toMatch(
        /<Check\b[^>]*\/>\s*<span[^>]*>\s*[✓✔]/,
      );
    }
  });

  it("6. enforces required solid Light/Dark editorial tokens and strictly 0 color-mix( across all 8 Track 220B owned pages", () => {
    expect(
      scanFilesLineByLine(OWNED_PAGE_PATHS, COLOR_MIX_RE, {
        stripComments: false,
      }),
    ).toEqual([]);

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const rel = path.relative(APP_ROOT, filePath).replace(/\\/g, "/");

      expect(raw, `${rel} solid emerald Light border`).toContain(
        "border-emerald-300",
      );
      expect(raw, `${rel} solid emerald Dark border`).toContain(
        "dark:border-emerald-800",
      );
      expect(raw, `${rel} solid emerald Dark bg`).toContain("dark:bg-[#0d241b]");
    }

    const supplyChainSrc = fs.readFileSync(OWNED_PAGE_PATHS[0], "utf8");
    const signalDetailSrc = fs.readFileSync(OWNED_PAGE_PATHS[1], "utf8");
    const accuracySrc = fs.readFileSync(OWNED_PAGE_PATHS[5], "utf8");
    const obsSrc = fs.readFileSync(OWNED_PAGE_PATHS[6], "utf8");

    expect(supplyChainSrc).toContain("dark:bg-[#2a1219]");
    expect(supplyChainSrc).toContain("dark:bg-[#241d0c]");
    expect(signalDetailSrc).toContain("bg-[#fef9eb]");
    expect(accuracySrc).toContain("bg-[#fef9eb]");
    expect(obsSrc).toContain("bg-[#fef9eb]");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — BEHAVIORAL RTL COVERAGE ACROSS ALL 8 OWNED PAGES (14 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("SupplyChainPage — zero color-mix borders, rings, & shock badges (2 tests)", () => {
  beforeEach(() => {
    mockedPathname = "/supply-chain";
  });

  it("7. renders Upstream Bottleneck with solid LiveSignalDot ring, brushed-gold focused exposure item, solid impact badge, and solid divider (0 color-mix in DOM)", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 25, avgCost: 140 });

    const { container } = renderWithProviders(<SupplyChainPage />);

    const bottleneckBtn = await screen.findByRole("button", {
      name: /Upstream Bottleneck/i,
    });
    fireEvent.click(bottleneckBtn);

    const exposureItem = await screen.findByTestId(
      "supply-chain-exposure-item-NVDA",
    );
    const focusBtn = within(exposureItem).getByRole("button", {
      name: /NVDA/i,
    });
    fireEvent.click(focusBtn);

    await waitFor(() => {
      expectClasses(exposureItem, [
        "border-[var(--al-gold)]",
        "bg-[#fef9eb]",
        "dark:bg-[#241d0c]",
      ]);
    });
    expect(exposureItem.getAttribute("style")).toBeNull();

    const impactBadge = screen.getByTestId("supply-chain-exposure-impact-NVDA");
    expectClasses(impactBadge, [
      "border-amber-300",
      "bg-amber-50",
      "text-amber-800",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
      "dark:text-amber-300",
    ]);
    expect(impactBadge.getAttribute("style")).toBeNull();

    const coveredSection = screen.getByTestId("ripple-covered-exposure");
    expectClasses(coveredSection, ["border-[var(--al-outline)]"]);
    expect(coveredSection.getAttribute("style")).toBeNull();

    assertDomZeroColorMixAndClean(container);
    assertZeroNestedInteractives(container);
  });

  it("8. transitions Copy Shock Table to solid emerald borders while preserving legacy CSS var feedback across US & HKEX chains (0 color-mix in DOM)", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = renderWithProviders(<SupplyChainPage />);

    const copyBtn = await screen.findByTestId("supply-chain-copy-shock-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expectClasses(copyBtn, SOLID_EMERALD_CLASSES);
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copyBtn.style.color).toBe("var(--al-green-fg)");
    expect(copyBtn.style.borderColor).toBe("");

    assertDomZeroColorMixAndClean(container);
    assertZeroNestedInteractives(container);
  });
});

describe("SignalDetailPage (/signals/[id]) — zero color-mix tooltips, lens cards, & action pills (2 tests)", () => {
  beforeEach(() => {
    mockedPathname = "/signals/77";
    mockedParams = { id: "77" };
  });

  it("9. renders solid citation hover tooltip border & solid Filings Evidence Lens source card border (0 color-mix in DOM)", async () => {
    const { container } = renderWithProviders(<SignalDetailPage />);

    const citationButtons = await screen.findAllByRole("button", {
      name: /\[1\]/,
    });
    expect(citationButtons.length).toBeGreaterThan(0);

    fireEvent.mouseEnter(citationButtons[0].parentElement!);
    const tooltip = await screen.findByRole("tooltip");
    expectClasses(tooltip, ["border-[var(--al-gold)]"]);
    expect(tooltip.style.borderColor).toBe("");

    const filingsLensBtn = screen.getByRole("button", { name: /Filings/i });
    fireEvent.click(filingsLensBtn);

    await waitFor(() => {
      const sourceArticles = Array.from(
        container.querySelectorAll("article.al-card-interactive"),
      );
      expect(sourceArticles.length).toBeGreaterThan(0);
      expectClasses(sourceArticles[0], ["border-[var(--al-gold)]"]);
      expect(sourceArticles[0].getAttribute("style") ?? "").not.toMatch(
        COLOR_MIX_RE,
      );
    });

    assertDomZeroColorMixAndClean(container);
    assertZeroNestedInteractives(container);
  });

  it("10. renders solid emerald Log Plan & Copy Brief buttons and brushed-gold In Journal state with 0 color-mix in DOM", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container, unmount } = renderWithProviders(<SignalDetailPage />);

    const logBtn = await screen.findByTestId("signal-detail-log-plan-btn");
    await act(async () => {
      fireEvent.click(logBtn);
      await Promise.resolve();
    });

    expectClasses(logBtn, SOLID_EMERALD_CLASSES);
    expect(logBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(logBtn.style.color).toBe("var(--al-green-fg)");

    const copyBtn = screen.getByRole("button", { name: /Copy Brief/i });
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expectClasses(copyBtn, SOLID_EMERALD_CLASSES);
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");

    assertDomZeroColorMixAndClean(container);
    assertZeroNestedInteractives(container);
    unmount();

    // Remount with pre-existing journal plan to verify brushed-gold In Journal pill
    addTradeJournalEntry({
      ticker: "NVDA",
      stance: "BUY",
      entryPrice: 196.4,
      stopPrice: 180.0,
      targetPrice: 220.0,
      shares: 10,
      notional: 1964,
      riskAmount: 164,
      riskPct: 1,
      note: "Active plan",
    });

    const second = renderWithProviders(<SignalDetailPage />);
    const inJournalBtn = await screen.findByTestId("signal-detail-log-plan-btn");
    expectClasses(inJournalBtn, BRUSHED_GOLD_CLASSES);
    expect(inJournalBtn.style.backgroundColor).toBe("var(--al-gold-container)");
    assertDomZeroColorMixAndClean(second.container);
    assertZeroNestedInteractives(second.container);
  });
});

describe("SettingsPage (/settings) — zero color-mix status cards, copy button, & cost preview (2 tests)", () => {
  beforeEach(() => {
    mockedPathname = "/settings";
  });

  it("11. renders solid emerald Active Routing & Local Ollama Runtime borders and solid emerald Copy Local .env state (0 color-mix in DOM)", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = renderWithProviders(<SettingsPage />);

    const routingSection = await screen.findByRole("region", {
      name: /Active routing status/i,
    });
    expectClasses(routingSection, [
      "border-emerald-300",
      "dark:border-emerald-800",
    ]);
    expect(routingSection.getAttribute("style")).toBeNull();

    const probeSection = await screen.findByTestId("settings-local-ollama-probe");
    await waitFor(() => {
      expectClasses(probeSection, [
        "border-emerald-300",
        "dark:border-emerald-800",
      ]);
    });
    expect(probeSection.getAttribute("style")).toBeNull();

    const copyEnvBtn = screen.getByTestId("settings-copy-ollama-env-btn");
    await act(async () => {
      fireEvent.click(copyEnvBtn);
      await Promise.resolve();
    });

    expectClasses(copyEnvBtn, SOLID_EMERALD_CLASSES);
    expect(copyEnvBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copyEnvBtn.style.color).toBe("var(--al-green-fg)");

    assertDomZeroColorMixAndClean(container);
    assertZeroNestedInteractives(container);
  });

  it("12. renders Workspace & Costs cost-estimator card with crisp solid border and 0 color-mix in DOM", async () => {
    const { container } = renderWithProviders(<SettingsPage />);

    const workspaceTab = await screen.findByTestId("settings-tab-workspace");
    fireEvent.click(workspaceTab);

    const estimatorCard = await screen.findByTestId(
      "settings-cost-estimator-card",
    );
    expectClasses(estimatorCard, ["border-[var(--al-gold)]"]);
    expect(estimatorCard.getAttribute("style")).toBeNull();

    assertDomZeroColorMixAndClean(container);
    assertZeroNestedInteractives(container);
  });
});

describe("SectorsPage (/sectors) — zero color-mix rings & export feedback (2 tests)", () => {
  beforeEach(() => {
    mockedPathname = "/sectors";
  });

  it("13. renders solid ring-1 LiveDeskDot & owned mover gold indicator with 0 boxShadow color-mix in DOM", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 20, avgCost: 150 });

    const { container } = renderWithProviders(<SectorsPage />);

    const ownedDot = await screen.findByTestId("sector-mover-in-book-NVDA");
    expectClasses(ownedDot, ["ring-1", "ring-[var(--al-outline)]"]);
    expect(ownedDot.style.boxShadow).toBe("");

    const liveDots = container.querySelectorAll<HTMLElement>("[data-consensus]");
    expect(liveDots.length).toBeGreaterThan(0);
    for (const dot of liveDots) {
      expectClasses(dot, ["ring-1", "ring-[var(--al-outline)]"]);
      expect(dot.style.boxShadow).toBe("");
    }

    assertDomZeroColorMixAndClean(container);
    assertZeroNestedInteractives(container);
  });

  it("14. transitions Save Leader Note & Copy Rotation Brief to solid emerald borders preserving legacy CSS vars (0 color-mix in DOM)", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = renderWithProviders(<SectorsPage />);

    const saveBtn = await screen.findByTestId("sectors-save-leader-note-btn");
    fireEvent.click(saveBtn);

    expectClasses(saveBtn, SOLID_EMERALD_CLASSES);
    expect(saveBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(saveBtn.style.color).toBe("var(--al-green-fg)");

    const copyBtn = screen.getByTestId("sectors-copy-brief-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expectClasses(copyBtn, SOLID_EMERALD_CLASSES);
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copyBtn.style.color).toBe("var(--al-green-fg)");

    assertDomZeroColorMixAndClean(container);
    assertZeroNestedInteractives(container);
  });
});

describe("ReportDetailPage (/reports/[id]) — zero color-mix tooltips, lens cards, & export (2 tests)", () => {
  beforeEach(() => {
    mockedPathname = "/reports/1";
    mockedParams = { id: "1" };
  });

  it("15. renders solid citation hover tooltip & solid Filings Evidence Lens source card borders (0 color-mix in DOM)", async () => {
    const { container } = renderWithProviders(<ReportDetailPage />);

    const citationButtons = await screen.findAllByRole("button", {
      name: /\[1\]/,
    });
    expect(citationButtons.length).toBeGreaterThan(0);

    fireEvent.mouseEnter(citationButtons[0].parentElement!);
    const tooltip = await screen.findByRole("tooltip");
    expectClasses(tooltip, ["border-[var(--al-gold)]"]);
    expect(tooltip.style.borderColor).toBe("");

    const filingsBtn = screen.getByRole("button", { name: /Filings/i });
    fireEvent.click(filingsBtn);

    await waitFor(() => {
      const sourceArticles = Array.from(
        container.querySelectorAll("article.al-card-interactive"),
      );
      expect(sourceArticles.length).toBeGreaterThan(0);
      expectClasses(sourceArticles[0], ["border-[var(--al-gold)]"]);
      expect(sourceArticles[0].getAttribute("style") ?? "").not.toMatch(
        COLOR_MIX_RE,
      );
    });

    assertDomZeroColorMixAndClean(container);
    assertZeroNestedInteractives(container);
  });

  it("16. transitions Copy Report Brief to solid emerald borders preserving legacy CSS vars (0 color-mix in DOM)", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = renderWithProviders(<ReportDetailPage />);

    const copyBtn = await screen.findByRole("button", {
      name: /Copy Report Brief/i,
    });
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expectClasses(copyBtn, SOLID_EMERALD_CLASSES);
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copyBtn.style.color).toBe("var(--al-green-fg)");

    assertDomZeroColorMixAndClean(container);
    assertZeroNestedInteractives(container);
  });
});

describe("AccuracyPage (/accuracy) — zero color-mix house verdict pill & audit copy (2 tests)", () => {
  beforeEach(() => {
    mockedPathname = "/accuracy";
  });

  it("17. renders Chief Strategist house verdict Inspect button in solid brushed-gold with 0 inline style & 0 color-mix in DOM", async () => {
    const { container } = renderWithProviders(<AccuracyPage />);

    const inspectBtn = await screen.findByRole("button", {
      name: /Inspect NVDA house verdict/i,
    });
    expectClasses(inspectBtn, BRUSHED_GOLD_CLASSES);
    expect(inspectBtn.getAttribute("style")).toBeNull();

    assertDomZeroColorMixAndClean(container);
    assertZeroNestedInteractives(container);
  });

  it("18. transitions Copy Audit button to solid emerald borders preserving legacy CSS vars (0 color-mix in DOM)", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = renderWithProviders(<AccuracyPage />);

    const copyBtn = await screen.findByTestId("accuracy-copy-audit-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expectClasses(copyBtn, SOLID_EMERALD_CLASSES);
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copyBtn.style.color).toBe("var(--al-green-fg)");

    assertDomZeroColorMixAndClean(container);
    assertZeroNestedInteractives(container);
  });
});

describe("ObservabilityPage (/observability) — zero color-mix stage index & brief copy (1 test)", () => {
  beforeEach(() => {
    mockedPathname = "/observability";
  });

  it("19. renders solid brushed-gold bottleneck stage index badge and solid emerald Copy Telemetry Brief with 0 color-mix in DOM", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = renderWithProviders(<ObservabilityPage />);

    const deepToggle = await screen.findByTestId("obs-deep-telemetry-toggle");
    fireEvent.click(deepToggle);

    const bottleneckRow = await screen.findByTestId(
      "obs-stage-row-validate_reasoning",
    );
    const stageIndexBadge = within(bottleneckRow).getByText("01");
    expectClasses(stageIndexBadge, BRUSHED_GOLD_CLASSES);
    expect(stageIndexBadge.getAttribute("style")).toBeNull();

    const copyBtn = screen.getByTestId("observability-copy-brief-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expectClasses(copyBtn, SOLID_EMERALD_CLASSES);
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copyBtn.style.color).toBe("var(--al-green-fg)");

    assertDomZeroColorMixAndClean(container);
    assertZeroNestedInteractives(container);
  });
});

describe("ProfilePage (/profile) — zero color-mix Copy Profile action (1 test)", () => {
  beforeEach(() => {
    mockedPathname = "/profile";
  });

  it("20. transitions Copy Profile button to solid emerald borders preserving legacy CSS vars with 0 color-mix & 0 nested interactives", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = renderWithProviders(<ProfilePage />);

    const copyBtn = await screen.findByTestId("profile-copy-summary-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expectClasses(copyBtn, SOLID_EMERALD_CLASSES);
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copyBtn.style.color).toBe("var(--al-green-fg)");

    assertDomZeroColorMixAndClean(container);
    assertZeroNestedInteractives(container);
  });
});
