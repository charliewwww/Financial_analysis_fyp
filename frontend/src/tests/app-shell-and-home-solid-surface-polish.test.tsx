/**
 * Cycle 222 — Track 222A (296th Vitest Suite, EXACTLY 20 tests):
 * 100.0% ZERO Non-Scrim Translucent Surface Washes Across ALL 29 Files in
 * `frontend/src/app/` + Permanent Recursive `src/app/` Solid Surface CI Guard
 * + Behavioral RTL Coverage Across All 4 Owned App Pages:
 *
 * - Block 1 — Permanent Recursive `src/app/` Solid Surface CI Guard (5 tests):
 *   1. Recursively scans ALL `>= 29` `.ts`/`.tsx` files under `frontend/src/app/`
 *      and enforces `0` non-scrim `bg-(white|slate|zinc|amber|emerald|rose|red|green)/[3-9]0`
 *      (and `/\d+`) surface washes (with non-vacuous positive/negative verification).
 *   2. Recursively enforces `0` `color-mix(` (raw + comment-stripped), `0` `.al-glass`,
 *      and `0` `backdrop-blur` across ALL `>= 29` files under `frontend/src/app/`.
 *   3. Recursively enforces `0` `/10|/15|/20` translucent palette utilities and `0`
 *      `dark:bg-(emerald|rose|red|amber|green)-950/` across ALL `>= 29` files under `src/app/`.
 *   4. Enforces strict Next.js 16 default-only route exports (static + runtime),
 *      `0` private host paths/names, and `0` synchronous `setState` inside `useEffect`
 *      across all 4 owned pages (`page.tsx`, `accuracy/page.tsx`, `observability/page.tsx`,
 *      `profile/page.tsx`).
 *   5. Verifies crisp solid Light/Dark museum-editorial tokens (`bg-white`, `bg-slate-50`,
 *      `dark:bg-[#161e2e]`, `dark:bg-[#0f172a]`, `dark:bg-[#1e293b]`, `bg-[#fef9eb]`,
 *      `dark:bg-[#241d0c]`, `dark:bg-[#0d241b]`, solid slate indicators) across all 4 pages.
 * - Block 2 — Behavioral RTL Coverage Across All 4 Owned Pages (15 tests):
 *   6. `app/page.tsx`: Home Hero + `<PipelineTrustBar />` above the fold & solid starter chips.
 *   7. `app/page.tsx`: US <-> HKEX (`0700.HK`) market toggle syncing starter chips, Pulse & TrustBar.
 *   8. `app/page.tsx`: Pulse cards solid surfaces, brushed-gold `30s Brief` & solid `Compare` pill.
 *   9. `app/page.tsx`: Single-card `CompactTickerPreview` solid Key Catalyst/Risk boxes & close.
 *  10. `app/page.tsx`: Progressive disclosure `Daily Desk & Tools` drawer collapsed -> expanded.
 *  11. `app/page.tsx`: Mobile-safe classes (`min-w-0 max-w-full`), zero nested interactives & solid DOM.
 *  12. `app/accuracy/page.tsx`: Trust Ledger KPIs, outcome ledger, HKEX parity & brushed-gold Inspect.
 *  13. `app/accuracy/page.tsx`: Expanded Deep Audit solid 50% coin-flip reference line & sort toggle.
 *  14. `app/accuracy/page.tsx`: Solid emerald `Copy Audit` feedback, mobile safety & zero nested interactives.
 *  15. `app/observability/page.tsx`: Above-the-fold `<PipelineTrustBar />`, gauges & bottleneck banner.
 *  16. `app/observability/page.tsx`: Expanded Deep Telemetry solid `Stage compute` swatch, SLA & filters.
 *  17. `app/observability/page.tsx`: Solid emerald `Copy Telemetry Brief`, Horizon Accuracy & DOM hygiene.
 *  18. `app/profile/page.tsx`: Identity Hero, 3-KPI snapshot, brushed-gold active tab & `Copy Profile`.
 *  19. `app/profile/page.tsx`: `Notes & Backup` watchlist strip with solid no-signal dot (`data-signal="NONE"`).
 *  20. `app/profile/page.tsx`: Keyboard tab nav, `Hide $` privacy, mobile safety & 3-tab solid DOM audit.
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

import HomePage from "@/app/page";
import AccuracyPage from "@/app/accuracy/page";
import ObservabilityPage from "@/app/observability/page";
import ProfilePage from "@/app/profile/page";
import * as api from "@/lib/api";
import type { ObservabilitySummary, PerformanceReport } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearLlmCreds } from "@/lib/llm-creds";
import { MarketProvider, useMarket } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { applyTheme } from "@/lib/theme";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import { resetGuidedDemoWorkspace } from "@/lib/demo-workspace-seed";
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

const mockPush = vi.fn();
let mockedPathname = "/";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn() }),
  usePathname: () => mockedPathname,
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
    fetchSignals: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignalPredictions: vi.fn(),
    fetchWatchlist: vi.fn(),
    fetchAgents: vi.fn(),
    fetchPipelineTrust: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    retryFailedPipelineRuns: vi.fn(),
    fetchMarketCatalysts: vi.fn(),
    fetchMarketQuotes: vi.fn(),
    fetchMarketRegime: vi.fn(),
    createBatch: vi.fn(),
    fetchAccuracyStats: vi.fn(),
    fetchChiefVerdictAccuracy: vi.fn(),
    fetchAblation: vi.fn(),
    fetchReports: vi.fn(),
    fetchReport: vi.fn(),
    fetchObservability: vi.fn(),
    downloadObservabilityCsv: vi.fn(),
    fetchMe: vi.fn(),
    fetchAuthConfig: vi.fn(),
    fetchPerformance: vi.fn(),
    updateMe: vi.fn(),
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

const OWNED_PAGE_REL_PATHS = [
  "page.tsx",
  "accuracy/page.tsx",
  "observability/page.tsx",
  "profile/page.tsx",
] as const;

const OWNED_PAGE_PATHS = OWNED_PAGE_REL_PATHS.map((rel) =>
  path.join(APP_ROOT, ...rel.split("/")),
);

// Non-scrim translucent card/panel/chip/indicator surface washes
const TRANSLUCENT_SURFACE_30_90_RE =
  /\b(?:dark:|hover:|focus:)?bg-(?:white|slate-\d+|zinc-\d+|amber-\d+|emerald-\d+|rose-\d+|red-\d+|green-\d+)\/[3-9]0\b/;
const TRANSLUCENT_SURFACE_ANY_ALPHA_RE =
  /\b(?:dark:|hover:|focus:)?bg-(?:white|slate-\d+|zinc-\d+|amber-\d+|emerald-\d+|rose-\d+|red-\d+|green-\d+)\/\d+\b/;

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const TRANSLUCENT_PALETTE_10_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE =
  /dark:bg-(?:emerald|rose|red|amber|green)-950\//;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const BRUSHED_GOLD_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const SOLID_EMERALD_CLASSES = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-800",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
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

// ── DOM Verification Helpers ─────────────────────────────────────────────────

function expectClasses(el: Element, classes: readonly string[]): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of classes) {
    expect(cls).toContain(token);
  }
}

function assertDomSolidSurfaces(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(TRANSLUCENT_SURFACE_30_90_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_PALETTE_10_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
  }
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);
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

// ── Shared Test Fixtures ─────────────────────────────────────────────────────

let nextCardId = 1;

function makeSignalCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  conviction: number,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? nextCardId++;
  return {
    id,
    ticker,
    run_id: `run-222a-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction,
    one_line: `${ticker} specialist thesis highlights durable earnings leverage [SOURCE: Filing p.6].`,
    key_catalyst: `${ticker} quarterly datacenter & cloud revenue acceleration.`,
    key_risk: `${ticker} valuation multiple compression on macro slowdown.`,
    confidence: 0.87,
    signal_type: "fundamental_shift",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [
      {
        title: "Filing 10-Q",
        url: "https://www.sec.gov/example-filing",
        domain: "sec.gov",
      },
    ],
    numerical_claims: [],
    sector_context: "AI & Semiconductors",
    horizons: {
      short: { stance: "BUY" },
      medium: { stance: "BUY" },
      long: { stance: "BUY" },
    },
    created_at: `2026-12-24T10:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function buildCrossMarketCards(): SignalCard[] {
  return [
    makeSignalCard("NVDA", 1, "BULLISH", 4, { confidence: 0.89 }),
    makeSignalCard("NVDA", 2, "BULLISH", 4, { confidence: 0.87 }),
    makeSignalCard("NVDA", 3, "NEUTRAL", 3, { confidence: 0.82 }),
    makeSignalCard("NVDA", 4, "BEARISH", 3, { confidence: 0.8 }),
    makeSignalCard("MSFT", 1, "BULLISH", 4, { confidence: 0.86 }),
    makeSignalCard("MSFT", 2, "BULLISH", 4, { confidence: 0.84 }),
    makeSignalCard("MSFT", 3, "BULLISH", 3, { confidence: 0.82 }),
    makeSignalCard("MSFT", 4, "NEUTRAL", 3, { confidence: 0.8 }),
    makeSignalCard("LLY", 1, "BULLISH", 4, { confidence: 0.84 }),
    makeSignalCard("LLY", 2, "BULLISH", 3, { confidence: 0.82 }),
    makeSignalCard("LLY", 3, "BEARISH", 4, { confidence: 0.84 }),
    makeSignalCard("LLY", 4, "BEARISH", 3, { confidence: 0.82 }),
    makeSignalCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.9 }),
    makeSignalCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
    makeSignalCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.86 }),
    makeSignalCard("0700.HK", 4, "NEUTRAL", 3, { confidence: 0.82 }),
    makeSignalCard("9988.HK", 1, "BEARISH", 4, { confidence: 0.82 }),
    makeSignalCard("9988.HK", 2, "BEARISH", 3, { confidence: 0.8 }),
    makeSignalCard("9988.HK", 3, "NEUTRAL", 2, { confidence: 0.78 }),
    makeSignalCard("9988.HK", 4, "BULLISH", 3, { confidence: 0.78 }),
    makeSignalCard("1299.HK", 1, "BULLISH", 3, { confidence: 0.82 }),
    makeSignalCard("1299.HK", 2, "BULLISH", 3, { confidence: 0.8 }),
    makeSignalCard("1299.HK", 3, "NEUTRAL", 3, { confidence: 0.78 }),
    makeSignalCard("1299.HK", 4, "NEUTRAL", 3, { confidence: 0.76 }),
  ];
}

const TRUST_SUMMARY_US: PipelineTrustSummary = {
  judgement_rate_pct: 95,
  judged_runs: 19,
  completed_runs: 20,
  directional_rate_pct: 80,
  directional_cards: 16,
  total_cards: 20,
  reliability_pct: 100,
  terminal_runs: 20,
  failed_runs: 0,
  active_runs: 0,
  accuracy_pct: 75.5,
  accuracy_correct: 9,
  accuracy_scored: 12,
  accuracy_pending: 4,
  avg_excess_return_pct: 2.3,
  top_failures: [],
  recent_failed_run_ids: [],
  provider_name: "ollama",
  provider_model: "qwen2.5:14b",
};

const TRUST_SUMMARY_HK: PipelineTrustSummary = {
  ...TRUST_SUMMARY_US,
  judgement_rate_pct: 92,
  accuracy_pct: 81.2,
  reliability_pct: 96,
};

const ENGINE_HEALTH_READY: PipelineHealthResponse = {
  ok: true,
  provider: "ollama",
  model: "qwen2.5:14b",
  latency_ms: 36,
  category: null,
  label: "Engine Ready",
  hint: "",
};

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Fundamental Desk",
    description: "Earnings & margin checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Supply Chain Desk",
    description: "Channel & foundry checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

const ACCURACY_STATS: AccuracyStats = {
  total: 36,
  checked: 32,
  unchecked: 4,
  direction_correct: 24,
  direction_incorrect: 8,
  direction_accuracy_pct: 75.0,
  avg_absolute_error_pct: 2.05,
  by_signal_type: {
    technical_only: { total: 8, correct: 7, accuracy_pct: 87.5 },
    fundamental_shift: { total: 14, correct: 10, accuracy_pct: 71.4 },
    media_narrative: { total: 10, correct: 5, accuracy_pct: 50.0 },
  },
};

const US_PREDICTIONS: Prediction[] = [
  {
    id: 801,
    signal_card_id: 1,
    report_id: 41,
    ticker: "NVDA",
    price_at_report: 196.4,
    change_1w_at_report: 2.8,
    price_1w_later: 208.2,
    actual_change_1w: 6.0,
    checked_at: "2026-12-20T10:00:00Z",
    prediction_correct: true,
    ai_direction: "BULLISH",
    ai_predicted_change: "+5% to +8%",
    ai_reasoning: "Blackwell rack deliveries beat consensus.",
    ai_risk: "Export rule tightening.",
  },
];

const HK_PREDICTIONS: Prediction[] = [
  {
    id: 802,
    signal_card_id: 13,
    report_id: 42,
    ticker: "0700.HK",
    price_at_report: 410.0,
    change_1w_at_report: 1.9,
    price_1w_later: 432.5,
    actual_change_1w: 5.5,
    checked_at: "2026-12-20T10:00:00Z",
    prediction_correct: true,
    ai_direction: "BULLISH",
    ai_predicted_change: "+4% to +6%",
    ai_reasoning: "Tencent evergreen gaming & buyback pace strengthen.",
    ai_risk: "Domestic macro ad softness.",
  },
];

const ACCURACY_REPORTS: ReportDetail[] = [
  {
    id: 41,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-12-13T10:00:00Z",
    status: "active",
    confidence_score: 8.6,
    validation_status: "PASSED",
    news_used: 12,
    analysis: "## THESIS\nHyperscaler rack demand accelerates.",
    validation: "Numerical claims verified.",
    news_summary: "Foundry checks remain tight.",
    predictions: US_PREDICTIONS,
    prices_snapshot: [],
    technicals_snapshot: [],
    news_snapshot: [],
    filings_snapshot: [],
    timing_snapshot: {},
  },
  {
    id: 42,
    sector_id: "hk_ai_internet",
    sector_name: "HKEX AI & Internet",
    created_at: "2026-12-13T10:00:00Z",
    status: "active",
    confidence_score: 8.4,
    validation_status: "PASSED",
    news_used: 10,
    analysis: "## THESIS\nHKEX platform margins expand.",
    validation: "Numerical claims verified.",
    news_summary: "Buybacks support floor.",
    predictions: HK_PREDICTIONS,
    prices_snapshot: [],
    technicals_snapshot: [],
    news_snapshot: [],
    filings_snapshot: [],
    timing_snapshot: {},
  },
];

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
      deciding_reason: "CoWoS capacity and hyperscaler capex support upside.",
      summary: "All four desks aligned.",
      dissent: "Risk desk flags export cadence.",
      risk_assessment: "Bounded downside.",
      analyst_count: 4,
      price_at_verdict: 196.4,
      price_1w_later: 208.2,
      actual_change_1w: 6.0,
      checked_at: "2026-12-20T10:00:00Z",
      verdict_correct: true,
      created_at: "2026-12-13T10:00:00Z",
    },
    {
      id: 402,
      ticker: "0700.HK",
      run_id: "run-verdict-402",
      action: "BUY",
      conviction: 4,
      agreement: "3/4 desks aligned",
      deciding_reason: "WeChat Video Accounts monetization and share buybacks.",
      summary: "Constructive HKEX flagship posture.",
      dissent: "Macro desk flags FX sensitivity.",
      risk_assessment: "Strong balance sheet.",
      analyst_count: 4,
      price_at_verdict: 410.0,
      price_1w_later: 432.5,
      actual_change_1w: 5.5,
      checked_at: "2026-12-20T10:00:00Z",
      verdict_correct: true,
      created_at: "2026-12-13T10:00:00Z",
    },
  ],
};

const ABLATION_PAYLOAD = {
  total_reports_analyzed: 24,
  reports_with_pipeline_state: 24,
  retry_rate_pct: 12.5,
  avg_discrepancies_before: 2.0,
  avg_discrepancies_after: 0.5,
  discrepancy_reduction_pct: 75.0,
  intervention_rate_pct: 20.0,
  avg_citation_rate_pct: 94.5,
  summary_bullets: [
    "Numerical claim validator cut factual discrepancies by 75.0%.",
    "Inline citation grounding reached 94.5% across 24 reports.",
  ],
};

const OBS_SUMMARY: ObservabilitySummary = {
  stages: [
    {
      node_name: "validate_reasoning",
      n: 18,
      avg_seconds: 43.1,
      avg_slot_wait_ms: 18500,
      prompt_tokens: 42000,
      completion_tokens: 8400,
      failures: 0,
    },
    {
      node_name: "synthesize_thesis",
      n: 18,
      avg_seconds: 24.4,
      avg_slot_wait_ms: 3200,
      prompt_tokens: 31000,
      completion_tokens: 6100,
      failures: 0,
    },
    {
      node_name: "fetch_news",
      n: 18,
      avg_seconds: 10.9,
      avg_slot_wait_ms: 0,
      prompt_tokens: 0,
      completion_tokens: 0,
      failures: 0,
    },
    {
      node_name: "rag_query",
      n: 18,
      avg_seconds: 0.03,
      avg_slot_wait_ms: 0,
      prompt_tokens: 0,
      completion_tokens: 0,
      failures: 0,
    },
  ],
  runs: 18,
  refetch_count: 1,
  refetch_rate: 0.06,
  articles_per_card: 6.2,
  avg_retrieval_hits: 9.4,
  avg_same_ticker_share: 0.91,
  accuracy: [
    { horizon_days: 5, direction: "BULLISH", n: 8, correct: 6 },
    { horizon_days: 5, direction: "BEARISH", n: 4, correct: 3 },
  ],
  empty: false,
};

const PROFILE_USER: UserDetail = {
  id: 7,
  email: "analyst@marketpulse.local",
  username: "Alex Chen",
  saved_sectors: ["ai_semiconductors"],
  preferences: {},
  role: "admin",
  status: "active",
  picture: null,
  last_login_at: "2026-12-24T10:00:00Z",
  created_at: "2026-01-15T00:00:00Z",
  updated_at: "2026-12-24T10:00:00Z",
};

const PROFILE_WATCHLIST: WatchlistItem[] = [
  {
    id: 1,
    ticker: "NVDA",
    sector_id: "ai_semiconductors",
    added_at: "2026-12-01T00:00:00Z",
    notes: null,
  },
  {
    id: 2,
    ticker: "0700.HK",
    sector_id: "hk_china_tech",
    added_at: "2026-12-02T00:00:00Z",
    notes: null,
  },
  {
    id: 3,
    ticker: "AMD",
    sector_id: "ai_semiconductors",
    added_at: "2026-12-03T00:00:00Z",
    notes: null,
  },
];

const PROFILE_PERF: PerformanceReport = {
  horizon_trading_days: 5,
  meaningful_min: 30,
  meaningful: false,
  counts: {
    calls: 12,
    scored: 10,
    pending: 2,
    correct: 7,
    directional_scored: 10,
    directional_correct: 7,
  },
  hit_rate: 0.75,
  directional_hit_rate: 0.75,
  wilson_low: 0.4,
  wilson_high: 0.92,
  p_value_vs_coin: 0.14,
  significant: false,
  avg_followed_return_pct: 2.8,
  median_followed_return_pct: 2.3,
  avg_excess_followed_pct: 1.9,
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

beforeEach(() => {
  nextCardId = 1;
  mockedPathname = "/";
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  clearLlmCreds();
  resetPersonalRiskProfile();
  resetGuidedDemoWorkspace();
  applyTheme("light");
  mockPush.mockReset();
  vi.clearAllMocks();
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);

  const cards = buildCrossMarketCards();
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: cards,
    total: cards.length,
    page: 1,
    page_size: 80,
  });
  vi.mocked(api.fetchSignalCard).mockImplementation(async (id) => {
    return cards.find((c) => c.id === id) ?? cards[0];
  });
  vi.mocked(api.fetchSignalPredictions).mockResolvedValue([]);
  vi.mocked(api.fetchWatchlist).mockResolvedValue(PROFILE_WATCHLIST);
  vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
  vi.mocked(api.fetchPipelineTrust).mockImplementation(async (mkt) =>
    mkt === "hk" ? TRUST_SUMMARY_HK : TRUST_SUMMARY_US,
  );
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(ENGINE_HEALTH_READY);
  vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
    retried_count: 1,
    skipped_count: 0,
    runs: [],
  });
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-24T00:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockRejectedValue(new Error("offline"));
  vi.mocked(api.fetchMarketRegime).mockRejectedValue(new Error("offline"));
  vi.mocked(api.fetchAccuracyStats).mockResolvedValue(ACCURACY_STATS);
  vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(
    CHIEF_VERDICT_ACCURACY,
  );
  vi.mocked(api.fetchAblation).mockResolvedValue(ABLATION_PAYLOAD);
  vi.mocked(api.fetchReports).mockResolvedValue({
    items: ACCURACY_REPORTS.map((r) => ({
      id: r.id,
      sector_id: r.sector_id,
      sector_name: r.sector_name,
      created_at: r.created_at,
      status: r.status,
      confidence_score: r.confidence_score,
      validation_status: r.validation_status,
      news_used: r.news_used,
    })),
    total: ACCURACY_REPORTS.length,
    page: 1,
    page_size: 25,
  });
  vi.mocked(api.fetchReport).mockImplementation(async (id) => {
    return ACCURACY_REPORTS.find((r) => r.id === id) ?? ACCURACY_REPORTS[0];
  });
  vi.mocked(api.fetchObservability).mockResolvedValue(OBS_SUMMARY);
  vi.mocked(api.fetchMe).mockResolvedValue(PROFILE_USER);
  vi.mocked(api.fetchAuthConfig).mockResolvedValue({
    dev_login_available: true,
    google_configured: false,
  });
  vi.mocked(api.fetchPerformance).mockResolvedValue(PROFILE_PERF);
  vi.mocked(api.updateMe).mockResolvedValue(PROFILE_USER);
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  clearLlmCreds();
  resetPersonalRiskProfile();
  resetGuidedDemoWorkspace();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Permanent Recursive `src/app/` Solid Surface CI Guard (5 Tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Permanent Recursive src/app/ Solid Surface CI Guard (5 tests)", () => {
  it("1. recursively scans ALL >= 29 .ts/.tsx files under src/app/ and enforces 0 non-scrim translucent bg-(white|slate|zinc|amber|emerald|rose|red|green)/[3-9]0 (and /\\d+) washes", () => {
    const appFiles = collectTsFilesRecursive(APP_ROOT);
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    for (const ownedPath of OWNED_PAGE_PATHS) {
      expect(appFiles).toContain(ownedPath);
    }

    // Non-vacuous positive checks (must detect translucent card/chip/indicator washes)
    expect(TRANSLUCENT_SURFACE_30_90_RE.test("dark:bg-slate-900/60")).toBe(true);
    expect(TRANSLUCENT_SURFACE_30_90_RE.test("bg-slate-50/80")).toBe(true);
    expect(TRANSLUCENT_SURFACE_30_90_RE.test("bg-white/90")).toBe(true);
    expect(TRANSLUCENT_SURFACE_30_90_RE.test("bg-slate-400/50")).toBe(true);
    expect(TRANSLUCENT_SURFACE_30_90_RE.test("bg-slate-500/80")).toBe(true);
    expect(TRANSLUCENT_SURFACE_30_90_RE.test("bg-slate-400/70")).toBe(true);
    expect(TRANSLUCENT_SURFACE_30_90_RE.test("bg-emerald-500/40")).toBe(true);
    expect(TRANSLUCENT_SURFACE_ANY_ALPHA_RE.test("dark:bg-slate-400/75")).toBe(
      true,
    );

    // Non-vacuous negative checks (must allow crisp solid surfaces & modal black scrims)
    expect(
      TRANSLUCENT_SURFACE_30_90_RE.test(
        "bg-white dark:bg-[#161e2e] bg-slate-50 dark:bg-[#0f172a] bg-slate-300 dark:bg-slate-600",
      ),
    ).toBe(false);
    expect(
      TRANSLUCENT_SURFACE_ANY_ALPHA_RE.test(
        "fixed inset-0 z-50 bg-black/45 dark:bg-black/65",
      ),
    ).toBe(false);

    const violations30to90 = scanFilesLineByLine(
      appFiles,
      TRANSLUCENT_SURFACE_30_90_RE,
    );
    const violationsAnyAlpha = scanFilesLineByLine(
      appFiles,
      TRANSLUCENT_SURFACE_ANY_ALPHA_RE,
    );

    expect(violations30to90).toEqual([]);
    expect(violationsAnyAlpha).toEqual([]);
  });

  it("2. recursively enforces 0 color-mix(, 0 .al-glass, and 0 backdrop-blur across ALL >= 29 src/app/ files", () => {
    const appFiles = collectTsFilesRecursive(APP_ROOT);
    expect(appFiles.length).toBeGreaterThanOrEqual(29);

    // Non-vacuous positive checks
    expect(COLOR_MIX_RE.test("background: color-mix(in srgb, #fff 50%, #000)")).toBe(
      true,
    );
    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(
      true,
    );

    expect(
      scanFilesLineByLine(appFiles, COLOR_MIX_RE, { stripComments: true }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(appFiles, COLOR_MIX_RE, { stripComments: false }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(appFiles, AL_GLASS_RE, { stripComments: false }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(appFiles, BACKDROP_BLUR_RE, { stripComments: true }),
    ).toEqual([]);
  });

  it("3. recursively enforces 0 /10|/15|/20 translucent palette washes and 0 dark:bg-*-950/ across ALL >= 29 src/app/ files", () => {
    const appFiles = collectTsFilesRecursive(APP_ROOT);
    expect(appFiles.length).toBeGreaterThanOrEqual(29);

    // Non-vacuous checks
    expect(TRANSLUCENT_PALETTE_10_20_RE.test("bg-amber-500/15")).toBe(true);
    expect(TRANSLUCENT_PALETTE_10_20_RE.test("bg-emerald-500/10")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-emerald-950/40")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-[#0d241b]")).toBe(false);

    expect(
      scanFilesLineByLine(appFiles, TRANSLUCENT_PALETTE_10_20_RE),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(appFiles, DARK_950_TRANSLUCENT_RE),
    ).toEqual([]);
  });

  it("4. enforces strict Next.js 16 default-only route exports, 0 private host paths/names, and 0 synchronous setState in useEffect across all 4 owned pages", async () => {
    const [homeMod, accMod, obsMod, profMod] = await Promise.all([
      import("@/app/page"),
      import("@/app/accuracy/page"),
      import("@/app/observability/page"),
      import("@/app/profile/page"),
    ]);

    for (const mod of [homeMod, accMod, obsMod, profMod]) {
      expect(Object.keys(mod)).toEqual(["default"]);
      expect(typeof mod.default).toBe("function");
    }

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const code = stripTsxCommentsPreserveLines(raw);

      // Strictly default-only export
      expect(code).not.toMatch(
        /^\s*export\s+(?:const|let|var|function|class|type|interface|enum|\{)/m,
      );
      expect(code).toMatch(/^\s*export\s+default\s+function\s+/m);

      // Zero private host paths or handles
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);

      // Zero synchronous setState directly inside useEffect body (cleanup timer callbacks only)
      const effectBodies = extractUseEffectBodies(code);
      for (const body of effectBodies) {
        expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
      }
    }
  });

  it("5. verifies crisp solid Light/Dark editorial tokens exist across all 4 owned pages with zero legacy translucent tokens", () => {
    const homeSrc = fs.readFileSync(OWNED_PAGE_PATHS[0], "utf8");
    expect(homeSrc).toContain("bg-white");
    expect(homeSrc).toContain("dark:bg-[#161e2e]");
    expect(homeSrc).toContain("bg-slate-50");
    expect(homeSrc).toContain("dark:bg-[#0f172a]");
    expect(homeSrc).toContain("bg-[#fef9eb]");
    expect(homeSrc).toContain("dark:bg-[#241d0c]");
    expect(homeSrc).not.toContain("bg-slate-50/80");
    expect(homeSrc).not.toContain("dark:bg-slate-900/60");

    const accuracySrc = fs.readFileSync(OWNED_PAGE_PATHS[1], "utf8");
    expect(accuracySrc).toContain("bg-slate-300 dark:bg-slate-600");
    expect(accuracySrc).toContain("bg-[#fef9eb]");
    expect(accuracySrc).toContain("dark:bg-[#241d0c]");
    expect(accuracySrc).toContain("dark:bg-[#0d241b]");
    expect(accuracySrc).not.toContain("bg-slate-400/50");
    expect(accuracySrc).not.toContain("dark:bg-slate-500/60");

    const obsSrc = fs.readFileSync(OWNED_PAGE_PATHS[2], "utf8");
    expect(obsSrc).toContain("bg-slate-500 dark:bg-slate-400");
    expect(obsSrc).toContain("dark:bg-[#1e293b]");
    expect(obsSrc).toContain("dark:bg-[#0f172a]");
    expect(obsSrc).toContain("dark:bg-[#241d0c]");
    expect(obsSrc).not.toContain("bg-slate-500/80");
    expect(obsSrc).not.toContain("dark:bg-slate-400/75");

    const profileSrc = fs.readFileSync(OWNED_PAGE_PATHS[3], "utf8");
    expect(profileSrc).toContain('return "bg-slate-400 dark:bg-slate-500"');
    expect(profileSrc).toContain("bg-[#fef9eb]");
    expect(profileSrc).toContain("dark:bg-[#241d0c]");
    expect(profileSrc).toContain("dark:bg-[#0d241b]");
    expect(profileSrc).not.toContain("bg-slate-400/70");
    expect(profileSrc).not.toContain("dark:bg-slate-500/70");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral RTL Coverage Across All 4 Owned Pages (15 Tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2A — app/page.tsx (Home) Solid Surfaces & Interactive Behavior (6 tests)", () => {
  beforeEach(() => {
    mockedPathname = "/";
  });

  it("6. renders solid Home Hero, solid starter symbol chips (bg-slate-50 dark:bg-[#0f172a]), and above-the-fold <PipelineTrustBar />", async () => {
    const { container } = renderWithProviders(<HomePage />);

    const hero = screen.getByRole("region", {
      name: /one click to market insight/i,
    });
    expectClasses(hero, ["bg-white", "dark:bg-[#161e2e]"]);

    const nvdaChip = within(hero).getByRole("link", { name: /NVDA/i });
    const msftChip = within(hero).getByRole("link", { name: /MSFT/i });
    const llyChip = within(hero).getByRole("link", { name: /LLY/i });
    for (const chip of [nvdaChip, msftChip, llyChip]) {
      expectClasses(chip, ["bg-slate-50", "dark:bg-[#0f172a]"]);
      expect(chip.className).not.toContain("dark:bg-slate-900/60");
    }

    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    expect(within(trustBar).getByTestId("trust-kpi-judgement")).toHaveTextContent(
      "95%",
    );
    expect(within(trustBar).getByTestId("trust-kpi-accuracy")).toHaveTextContent(
      "75.5%",
    );
    expect(
      await within(trustBar).findByTestId("pipeline-engine-status"),
    ).toHaveTextContent("Engine Ready");

    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);
  });

  it("7. toggles US <-> HKEX (0700.HK) syncing solid starter chips, <PipelineTrustBar market='hk' />, and Tencent Pulse card", async () => {
    const { container } = renderWithProviders(<HomePage />);

    const hkBtn = await screen.findByRole("button", {
      name: "HKEX · 3 covered",
    });
    fireEvent.click(hkBtn);

    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expectClasses(hkBtn, BRUSHED_GOLD_CLASSES);

    await waitFor(() => {
      expect(api.fetchPipelineTrust).toHaveBeenCalledWith("hk");
    });
    await waitFor(() => {
      expect(screen.getByTestId("trust-kpi-accuracy")).toHaveTextContent(
        "81.2%",
      );
    });

    const hero = screen.getByRole("region", {
      name: /one click to market insight/i,
    });
    const tencentChip = within(hero).getByRole("link", { name: /0700\.HK/i });
    expectClasses(tencentChip, ["bg-slate-50", "dark:bg-[#0f172a]"]);

    const tencentCard = await screen.findByTestId("pulse-card-0700.HK");
    expect(tencentCard).toHaveTextContent("Tencent 騰訊");
    expectClasses(tencentCard, ["bg-white", "dark:bg-[#161e2e]"]);

    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);
  });

  it("8. renders Pulse cards with solid Compare pills (bg-slate-50 dark:bg-[#0f172a]), brushed-gold 30s Brief, and opens quick-brief modal", async () => {
    const { container } = renderWithProviders(<HomePage />);

    const nvdaCard = await screen.findByTestId("pulse-card-NVDA");
    expectClasses(nvdaCard, ["bg-white", "dark:bg-[#161e2e]"]);

    const compareLink = within(nvdaCard).getByRole("link", {
      name: "Compare NVDA with MSFT",
    });
    expectClasses(compareLink, ["bg-slate-50", "dark:bg-[#0f172a]"]);
    expect(compareLink.className).not.toContain("dark:bg-slate-900/60");

    const briefBtn = within(nvdaCard).getByRole("button", {
      name: "30s Read for NVDA",
    });
    expectClasses(briefBtn, BRUSHED_GOLD_CLASSES);

    fireEvent.click(briefBtn);
    const drawer = screen.getByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "NVDA" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("home-workspace-tools-content"),
    ).not.toBeInTheDocument();

    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);
  });

  it("9. toggles CompactTickerPreview with upgraded solid Key Catalyst & Key Risk panels (bg-slate-50 dark:bg-[#0f172a]) and closes cleanly", async () => {
    const { container } = renderWithProviders(<HomePage />);

    const previewBtn = await screen.findByRole("button", {
      name: "Preview NVDA insight",
    });
    fireEvent.click(previewBtn);

    const preview = screen.getByTestId("home-ticker-preview");
    expectClasses(preview, ["bg-white", "dark:bg-[#161e2e]"]);

    const catalystBox = within(preview).getByText("Key Catalyst").parentElement!;
    const riskBox = within(preview).getByText("Key Risk").parentElement!;
    for (const box of [catalystBox, riskBox]) {
      expectClasses(box, ["bg-slate-50", "dark:bg-[#0f172a]"]);
      expect(box.className).not.toContain("bg-slate-50/80");
      expect(box.className).not.toContain("dark:bg-slate-900/60");
    }

    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);

    fireEvent.click(
      within(preview).getByRole("button", { name: "Close preview" }),
    );
    expect(screen.queryByTestId("home-ticker-preview")).not.toBeInTheDocument();
  });

  it("10. keeps Daily Desk & Tools collapsed with solid Expand pill (bg-slate-50 dark:bg-[#0f172a]) and reveals all 4 secondary tools on demand", async () => {
    togglePinnedTicker("LLY");
    const { container } = renderWithProviders(<HomePage />);

    await screen.findByTestId("pulse-card-NVDA");
    const toggle = screen.getByTestId("home-workspace-tools-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    const expandPill = within(toggle).getByText("Expand").parentElement!;
    expectClasses(expandPill, ["bg-slate-50", "dark:bg-[#0f172a]"]);
    expect(expandPill.className).not.toContain("dark:bg-slate-900/60");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const hidePill = within(toggle).getByText("Hide").parentElement!;
    expectClasses(hidePill, BRUSHED_GOLD_CLASSES);

    const content = screen.getByTestId("home-workspace-tools-content");
    expect(within(content).getByTestId("daily-action-queue")).toBeInTheDocument();
    expect(
      within(content).getByTestId("home-pinned-ideas-ribbon"),
    ).toBeInTheDocument();
    expect(
      within(content).getByRole("region", { name: /60-second commute brief/i }),
    ).toBeInTheDocument();
    expect(
      within(content).getByTestId("guided-demo-launcher"),
    ).toBeInTheDocument();

    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);
  });

  it("11. enforces mobile-safe min-w-0 max-w-full layout and zero translucent surfaces across full expanded Home state", async () => {
    togglePinnedTicker("NVDA");
    const { container } = renderWithProviders(<HomePage />);

    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    await screen.findByTestId("pulse-card-NVDA");

    fireEvent.click(
      screen.getByRole("button", { name: "Preview NVDA insight" }),
    );
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));

    const rootEl = container.firstElementChild as HTMLElement;
    const hero = screen.getByRole("region", {
      name: /one click to market insight/i,
    });
    const preview = screen.getByTestId("home-ticker-preview");
    const toolsContent = screen.getByTestId("home-workspace-tools-content");

    for (const el of [rootEl, hero, trustBar, preview, toolsContent]) {
      expectClasses(el, ["min-w-0", "max-w-full"]);
    }

    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);
  });
});

describe("Block 2B — app/accuracy/page.tsx Solid Surfaces & Deep Audit (3 tests)", () => {
  beforeEach(() => {
    mockedPathname = "/accuracy";
  });

  it("12. renders Trust Ledger KPIs, outcome cards, brushed-gold House Verdict Inspect pill, and switches cleanly to HKEX 0700.HK", async () => {
    function Harness() {
      const { setMarket } = useMarket();
      return (
        <>
          <button
            type="button"
            data-testid="acc-switch-hk"
            onClick={() => setMarket("hk")}
          >
            HK
          </button>
          <AccuracyPage />
        </>
      );
    }

    const { container } = renderWithProviders(<Harness />);

    expect(await screen.findAllByTestId("accuracy-kpi-card")).toHaveLength(4);
    expect(
      await screen.findByTestId("accuracy-prediction-card-801"),
    ).toHaveTextContent("NVDA");

    const inspectBtn = await screen.findByRole("button", {
      name: /Inspect NVDA house verdict/i,
    });
    expectClasses(inspectBtn, BRUSHED_GOLD_CLASSES);

    fireEvent.click(screen.getByTestId("acc-switch-hk"));
    expect(
      await screen.findByTestId("accuracy-prediction-card-802"),
    ).toHaveTextContent("0700.HK");

    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);
  });

  it("13. expands Deep Audit & Ablation and renders solid 50% coin-flip reference line (bg-slate-300 dark:bg-slate-600) with interactive sort", async () => {
    const { container } = renderWithProviders(<AccuracyPage />);

    const deepToggle = await screen.findByTestId("accuracy-deep-audit-toggle");
    fireEvent.click(deepToggle);

    const deepContent = await screen.findByTestId("accuracy-deep-audit-content");
    expect(
      await within(deepContent).findByTestId("accuracy-ablation-section"),
    ).toBeInTheDocument();
    expect(
      await within(deepContent).findByTestId("accuracy-timeline-section"),
    ).toBeInTheDocument();

    const refLines = within(deepContent).getAllByTitle(
      "50% coin-flip reference",
    );
    expect(refLines.length).toBeGreaterThanOrEqual(3);
    for (const line of refLines) {
      expectClasses(line, ["bg-slate-300", "dark:bg-slate-600"]);
      expect(line.className).not.toContain("bg-slate-400/50");
      expect(line.className).not.toContain("dark:bg-slate-500/60");
    }

    fireEvent.click(
      within(deepContent).getByRole("button", { name: "Volume" }),
    );
    const rows = deepContent.querySelectorAll(
      '[data-testid^="accuracy-page-signal-type-row-"]',
    );
    expect(rows[0]).toHaveAttribute("data-signal-type", "fundamental_shift");

    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);
  });

  it("14. transitions Copy Audit to solid emerald confirmation and enforces mobile-safe wrapping & zero nested interactives", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = renderWithProviders(<AccuracyPage />);

    const copyBtn = await screen.findByTestId("accuracy-copy-audit-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expectClasses(copyBtn, SOLID_EMERALD_CLASSES);
    expect(copyBtn).toHaveTextContent("Copied Audit");

    const rootEl = container.firstElementChild as HTMLElement;
    expectClasses(rootEl, ["min-w-0", "max-w-full"]);

    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);
  });
});

describe("Block 2C — app/observability/page.tsx Solid Surfaces & Telemetry (3 tests)", () => {
  beforeEach(() => {
    mockedPathname = "/observability";
  });

  it("15. renders above-the-fold <PipelineTrustBar />, 4 Health Gauge KPIs, and Bottleneck Diagnosis with mobile-safe classes", async () => {
    const { container } = renderWithProviders(<ObservabilityPage />);

    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    expect(within(trustBar).getByTestId("trust-kpi-judgement")).toHaveTextContent(
      "95%",
    );
    expect(screen.getByTestId("obs-kpi-runs")).toHaveTextContent("18");
    expect(screen.getByTestId("obs-kpi-precision")).toHaveTextContent("91%");

    const banner = screen.getByTestId("observability-bottleneck-banner");
    expect(banner).toHaveTextContent("validate reasoning");
    expectClasses(banner, ["min-w-0", "max-w-full"]);

    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);
  });

  it("16. expands Deep Telemetry & SLA Planner with upgraded solid Stage compute swatch (bg-slate-500 dark:bg-slate-400), SLA presets & stage filters", async () => {
    const { container } = renderWithProviders(<ObservabilityPage />);

    const deepToggle = await screen.findByTestId("obs-deep-telemetry-toggle");
    fireEvent.click(deepToggle);

    const content = screen.getByTestId("obs-deep-telemetry-content");
    const stageComputeLabel = within(content).getByText("Stage compute");
    const swatch = stageComputeLabel.querySelector("span")!;
    expect(swatch).toBeTruthy();
    expectClasses(swatch, ["bg-slate-500", "dark:bg-slate-400"]);
    expect(swatch.className).not.toContain("bg-slate-500/80");
    expect(swatch.className).not.toContain("dark:bg-slate-400/75");

    // Interactive SLA 120s preset & LLM stage filter
    const sla120 = within(content).getByTestId("obs-sla-target-120");
    fireEvent.click(sla120);
    expectClasses(sla120, BRUSHED_GOLD_CLASSES);
    expect(
      within(content).getByTestId("obs-sla-status-pill"),
    ).toHaveTextContent("ON BUDGET");

    const llmFilter = within(content).getByTestId("obs-stage-filter-llm");
    fireEvent.click(llmFilter);
    expectClasses(llmFilter, BRUSHED_GOLD_CLASSES);

    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);
  });

  it("17. transitions Copy Telemetry Brief to solid emerald confirmation and renders Horizon Accuracy calibration cleanly", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = renderWithProviders(<ObservabilityPage />);

    const copyBtn = await screen.findByTestId("observability-copy-brief-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expectClasses(copyBtn, SOLID_EMERALD_CLASSES);
    expect(copyBtn).toHaveTextContent("Copied brief");

    fireEvent.click(screen.getByTestId("obs-deep-telemetry-toggle"));
    const horizon = screen.getByTestId("obs-horizon-accuracy-section");
    expect(within(horizon).getByText("75.0%")).toBeInTheDocument();

    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);
  });
});

describe("Block 2D — app/profile/page.tsx Solid Surfaces & 3-Tab Hub (3 tests)", () => {
  beforeEach(() => {
    mockedPathname = "/profile";
  });

  it("18. renders Identity Hero, 3-KPI Snapshot row, brushed-gold active Defaults tab, and solid emerald Copy Profile action", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = renderWithProviders(<ProfilePage />);

    expect(
      await screen.findByRole("heading", { name: "Alex Chen" }),
    ).toBeInTheDocument();
    const defaultsTab = screen.getByTestId("profile-tab-defaults");
    expect(defaultsTab).toHaveAttribute("aria-selected", "true");
    expectClasses(defaultsTab, BRUSHED_GOLD_CLASSES);

    const copyBtn = screen.getByTestId("profile-copy-summary-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expectClasses(copyBtn, SOLID_EMERALD_CLASSES);

    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);
  });

  it("19. switches to Notes & Backup tab and renders Saved Watchlist Strip with solid no-signal dot (bg-slate-400 dark:bg-slate-500) + HKEX 0700.HK", async () => {
    const { container } = renderWithProviders(<ProfilePage />);

    const notesTab = await screen.findByTestId("profile-tab-notes");
    fireEvent.click(notesTab);
    expectClasses(notesTab, BRUSHED_GOLD_CLASSES);

    const strip = await screen.findByTestId("watchlist-strip-grid");
    expect(within(strip).getByRole("link", { name: /NVDA/i })).toBeInTheDocument();
    expect(
      within(strip).getByRole("link", { name: /0700\.HK/i }),
    ).toBeInTheDocument();
    expect(within(strip).getByRole("link", { name: /AMD/i })).toBeInTheDocument();

    // AMD has no matching signal card -> exercises solid neutral signalDotClass fallback
    const noSignalDot = strip.querySelector('[data-signal="NONE"]')!;
    expect(noSignalDot).toBeTruthy();
    expectClasses(noSignalDot, ["bg-slate-400", "dark:bg-slate-500"]);
    expect(noSignalDot.className).not.toContain("bg-slate-400/70");
    expect(noSignalDot.className).not.toContain("dark:bg-slate-500/70");

    expect(screen.getByTestId("profile-notebook-card")).toBeInTheDocument();
    expect(screen.getByTestId("workspace-backup-card")).toBeInTheDocument();

    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);
  });

  it("20. supports keyboard tab navigation across all 3 tabs, Hide $ privacy masking, mobile-safe classes, and zero translucent washes", async () => {
    const { container } = renderWithProviders(<ProfilePage />);

    const tablist = await screen.findByTestId("profile-workspace-tabs");
    expectClasses(tablist, ["min-w-0", "max-w-full"]);

    // Hide $ privacy toggle masks amounts in Defaults tab
    const hideBtn = screen.getByTestId("profile-defaults-privacy-btn");
    fireEvent.click(hideBtn);
    expectClasses(hideBtn, BRUSHED_GOLD_CLASSES);
    expect(screen.getByTestId("profile-us-account-readout")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("profile-hk-account-readout")).toHaveTextContent(
      "••••",
    );

    // ArrowRight -> Journal & Streaks tab
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    const journalTab = screen.getByTestId("profile-tab-journal");
    expect(journalTab).toHaveAttribute("aria-selected", "true");
    expectClasses(journalTab, BRUSHED_GOLD_CLASSES);
    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);

    // Home -> returns cleanly to Defaults & Risk tab
    fireEvent.keyDown(tablist, { key: "Home" });
    expect(screen.getByTestId("profile-tab-defaults")).toHaveAttribute(
      "aria-selected",
      "true",
    );

    assertDomSolidSurfaces(container);
    assertZeroNestedInteractives(container);
  });
});
