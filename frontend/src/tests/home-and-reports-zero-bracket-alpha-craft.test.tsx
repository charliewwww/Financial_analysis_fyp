/**
 * MarketPulse Cycle 239 — Track 239B (`346th` Vitest Suite, EXACTLY `20` tests):
 * Zero-Bracket-Alpha & Zero-Any-Alpha Solid Editorial Craft across
 * `/` (`frontend/src/app/page.tsx`) and `/reports`
 * (`frontend/src/app/reports/page.tsx`), Complete 11-Layer CI Hygiene Fortress,
 * Strict Next.js 16 Default-Only Route Exports, and Dual-Market (US & HKEX)
 * Behavioral RTL Coverage.
 *
 * - Block 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene & Exports (5 tests):
 *   1. Enforces strictly `0` `/NN` alpha tokens of ANY kind (bracketed `[var(...)]/NN`,
 *      semantic, standard, AND scrim) plus `0` `rgba(`/`hsla(` across both
 *      `app/page.tsx` and `app/reports/page.tsx` (raw & stripped), with non-vacuous
 *      positive & negative fixtures.
 *   2. Enforces the complete 11-layer CI hygiene fortress across both owned pages
 *      (`color-mix(`, `.al-glass`, `backdrop-blur`, `backdrop-filter`, `/10|/15|/20`,
 *      `dark:bg-<color>-950/`, non-scrim translucent bgs, `ring-foreground/`, semantic
 *      `bg-<token>/NN`, Layer 10 `bg-<color>/NN`, Layer 11 `(border|ring|divide)-<color>/NN`).
 *   3. Enforces strict Next.js 16 App Router default-only route exports (`default`
 *      only) at both runtime module-key level and source syntax level on both pages.
 *   4. Verifies crisp solid editorial replacement tokens (including the Cycle 237
 *      Live QA insight card footer divider `border-t border-[var(--al-outline)]`
 *      with zero `/70`) and preserves critical `data-testid` contracts on both pages.
 *   5. Enforces `0` private host paths, `0` personal handles, `0` duplicate
 *      checkmarks, `0` synchronous `setState` inside `useEffect`, plus `tabular-nums`,
 *      `min-w-0`, `max-w-full`, and `print:hidden` across owned pages & this suite.
 *
 * - Block 2 — `HomePage` (`/`) Behavioral RTL & Solid Editorial Craft (7 tests):
 *   6. Focused Hero (`One click to market insight.`), concise 7-word subtitle,
 *      solid `focus:ring-[var(--al-gold)]` search launch, starter chips, & live DOM audit.
 *   7. Above-the-fold `<PipelineTrustBar />` rendering & live US <-> HKEX metric sync.
 *   8. US (`NVDA`, `MSFT`, `LLY`) Live Market Insights cards: explicitly verifies solid
 *      insight card footer divider `border-t border-[var(--al-outline)]` (zero `/70`),
 *      solid brushed-gold `30s Brief`, solid `Compare` pill, & zero nested interactives.
 *   9. HKEX (`0700.HK` Tencent 騰訊, `9988.HK`, `1299.HK`) market switch parity,
 *      solid market toggle focus rings, & live zero-alpha DOM audit.
 *  10. Single-card `CompactTickerPreview` toggle: solid `ring-1 ring-[var(--al-gold)]`
 *      active card border, solid preview footer divider (zero `/70`), solid close button.
 *  11. `30s Brief` `InstantThesisPulseModal` launch from Pulse card without expanding
 *      `Daily Desk & Tools`, stepper navigation, & `Escape` dismissal.
 *  12. Collapsible `Daily Desk & Tools` drawer (solid toggle & expanded panels) plus
 *      concise US & HKEX empty-market recovery CTA with zero nested `a button, button a`.
 *
 * - Block 3 — `ReportsPage` (`/reports`) Behavioral RTL & Solid Editorial Craft (8 tests):
 *  13. US Report Archive header, Archive Health strip, covered ticker 30s pills
 *      (`hover:border-[var(--al-gold)]`, `focus-visible:ring-[var(--al-gold)]`),
 *      stripped thesis excerpts, & live zero-alpha DOM audit.
 *  14. US / All / HKEX `ArchiveScopeToggle` market filtering & solid `US`/`HKEX`
 *      market badges under `All` scope with zero-alpha DOM audit.
 *  15. 3-Lens Archive Sort (`Newest`, `Confidence`, `News`): deterministic reordering,
 *      brushed-gold active pill, solid `hover:border-[var(--al-gold)]` inactive pills.
 *  16. Archive sector/ticker search (`focus:ring-[var(--al-gold)]`), clear button,
 *      validation chips (`Passed`/`Warnings`/`Failed`), & solid brushed-gold Reset CTA.
 *  17. Personal workspace badges & filters (`In Book`, `★ Pinned`, `Note`) + live pin
 *      toggle button (`hover:border-[var(--al-gold)]`, zero `/55` or `/60`).
 *  18. Smart top-6 card slicing (`reports-cards-pagination-bar`), expand/collapse
 *      solid toggle, auto-collapse on filter change, & multi-page server pagination.
 *  19. Export & Blitz flows: `Copy Archive Digest` (single emerald checkmark, zero
 *      duplicates), `Print / PDF` (`reports-print-masthead`), & `Blitz Filtered` modal.
 *  20. Empty Archive state across US & HKEX (solid gold icon badge & `Analyze` CTA
 *      with zero `/50`) + full multi-state zero-alpha & zero-nested DOM audit.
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

import * as HomePageModule from "@/app/page";
import HomePage from "@/app/page";
import * as ReportsPageModule from "@/app/reports/page";
import ReportsPage from "@/app/reports/page";
import * as api from "@/lib/api";
import type { MarketSectorCatalogResponse } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { resetGuidedDemoWorkspace } from "@/lib/demo-workspace-seed";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import type {
  AgentSummary,
  PipelineHealthResponse,
  PipelineTrustSummary,
  ReportSummary,
  Signal,
  SignalCard,
} from "@/types/api";

// ── Router, Link & API Mocks ─────────────────────────────────────────────────

const mockPush = vi.fn();
let mockPathname = "/";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    prefetch: _prefetch,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    prefetch?: boolean;
  }) => {
    void _prefetch;
    return (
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
    );
  },
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    createBatch: vi.fn(),
    fetchAgents: vi.fn(),
    fetchMarketCatalysts: vi.fn(),
    fetchMarketQuotes: vi.fn(),
    fetchMarketRegime: vi.fn(),
    fetchMarketSectorCatalog: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    fetchPipelineTrust: vi.fn(),
    fetchReports: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignals: vi.fn(),
    fetchWatchlist: vi.fn(),
    retryFailedPipelineRuns: vi.fn(),
  };
});

// ── Paths & 11-Layer Zero-Any-Alpha Scanners ─────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const HOME_PAGE_PATH = path.join(SRC_ROOT, "app", "page.tsx");
const REPORTS_PAGE_PATH = path.join(SRC_ROOT, "app", "reports", "page.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "home-and-reports-zero-bracket-alpha-craft.test.tsx",
);

const OWNED_PAGE_PATHS = [HOME_PAGE_PATH, REPORTS_PAGE_PATH] as const;

const GLOBAL_BRACKET_ALPHA_RE =
  /(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|from|via|to|fill|stroke)-\[[^\]]+\]\/[0-9]{1,3}\b/;

const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,3})\b/g;

const ALLOWED_MODAL_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const RGBA_HSLA_RE = /\b(?:rgba|hsla)\s*\(/i;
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
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const LAYER_10_BG_ALPHA_RE = /\b(?:[a-z-]+:)*bg-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/g;
const LAYER_11_BORDER_RING_DIVIDE_RE =
  /(?:border|ring|divide)-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,2}\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK_GLYPH = [CHECK_GLYPH, CHECK_GLYPH].join("");

const BRUSHED_GOLD_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanAllAlphaTokens(source: string): string[] {
  const hits: string[] = [];
  const lines = source.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    for (const match of line.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE)) {
      const token = match[1] ?? "";
      hits.push(`line ${i + 1}: ${token}`);
    }
  }
  return hits;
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

function assertLiveDomSolidCraft(
  root: HTMLElement,
  options?: { allowModalScrim?: boolean },
): void {
  const allowScrim = options?.allowModalScrim ?? false;

  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK_GLYPH);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    expect(styleAttr).not.toMatch(RGBA_HSLA_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(RGBA_HSLA_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(GLOBAL_BRACKET_ALPHA_RE);
    expect(cls).not.toMatch(LAYER_11_BORDER_RING_DIVIDE_RE);

    for (const match of ` ${cls} `.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE)) {
      const token = match[1] ?? "";
      if (allowScrim && ALLOWED_MODAL_SCRIM_RE.test(token)) {
        continue;
      }
      throw new Error(
        `Unexpected alpha token "${token}" on <${el.tagName.toLowerCase()}> (class="${cls}")`,
      );
    }
  }
}

// ── Shared Dual-Market Fixtures (US & HKEX) ──────────────────────────────────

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
    run_id: `run-239b-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction,
    one_line: `${ticker} specialist thesis highlights durable earnings leverage [SOURCE: Filing p.6].`,
    key_catalyst: `${ticker} quarterly datacenter & margin momentum.`,
    key_risk: `${ticker} multiple compression on macro deceleration.`,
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
    sector_context: null,
    created_at: `2026-12-24T10:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function buildCrossMarketCards(): SignalCard[] {
  return [
    makeSignalCard("NVDA", 1, "BULLISH", 5, { confidence: 0.91 }),
    makeSignalCard("NVDA", 2, "BULLISH", 4, { confidence: 0.88 }),
    makeSignalCard("NVDA", 3, "NEUTRAL", 3, { confidence: 0.82 }),
    makeSignalCard("NVDA", 4, "BEARISH", 3, { confidence: 0.8 }),
    makeSignalCard("MSFT", 1, "BULLISH", 4, { confidence: 0.86 }),
    makeSignalCard("MSFT", 2, "BULLISH", 4, { confidence: 0.84 }),
    makeSignalCard("MSFT", 3, "BULLISH", 3, { confidence: 0.82 }),
    makeSignalCard("MSFT", 4, "NEUTRAL", 3, { confidence: 0.8 }),
    makeSignalCard("LLY", 1, "BULLISH", 4, { confidence: 0.85 }),
    makeSignalCard("LLY", 2, "BULLISH", 3, { confidence: 0.83 }),
    makeSignalCard("LLY", 3, "BEARISH", 4, { confidence: 0.84 }),
    makeSignalCard("LLY", 4, "BEARISH", 3, { confidence: 0.81 }),
    makeSignalCard("0700.HK", 1, "BULLISH", 5, { confidence: 0.9 }),
    makeSignalCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
    makeSignalCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.86 }),
    makeSignalCard("0700.HK", 4, "NEUTRAL", 3, { confidence: 0.82 }),
    makeSignalCard("9988.HK", 1, "BEARISH", 4, { confidence: 0.82 }),
    makeSignalCard("9988.HK", 2, "BEARISH", 3, { confidence: 0.8 }),
    makeSignalCard("9988.HK", 3, "NEUTRAL", 2, { confidence: 0.78 }),
    makeSignalCard("9988.HK", 4, "BULLISH", 3, { confidence: 0.78 }),
    makeSignalCard("1299.HK", 1, "BULLISH", 3, { confidence: 0.84 }),
    makeSignalCard("1299.HK", 2, "BULLISH", 3, { confidence: 0.82 }),
    makeSignalCard("1299.HK", 3, "NEUTRAL", 3, { confidence: 0.79 }),
    makeSignalCard("1299.HK", 4, "NEUTRAL", 3, { confidence: 0.77 }),
    makeSignalCard("0005.HK", 1, "NEUTRAL", 3, { confidence: 0.8 }),
  ];
}

function makeReport(overrides: Partial<ReportSummary> = {}): ReportSummary {
  return {
    id: 301,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-12-20T08:00:00Z",
    confidence_score: 7.5,
    validation_status: "PASSED",
    news_used: 12,
    status: "active",
    ...overrides,
  };
}

const DEFAULT_US_REPORTS: ReportSummary[] = [
  makeReport({
    id: 301,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-12-20T08:00:00Z",
    confidence_score: 6.5,
    validation_status: "PASSED",
    news_used: 9,
  }),
  makeReport({
    id: 302,
    sector_id: "cloud_software",
    sector_name: "Cloud & Software",
    created_at: "2026-12-19T08:00:00Z",
    confidence_score: 9.2,
    validation_status: "PASSED (1 warning)",
    news_used: 16,
  }),
  makeReport({
    id: 303,
    sector_id: "healthcare_biotech",
    sector_name: "Healthcare & Biotech",
    created_at: "2026-12-18T08:00:00Z",
    confidence_score: 7.8,
    validation_status: "FAILED",
    news_used: 27,
  }),
];

const DEFAULT_HK_REPORTS: ReportSummary[] = [
  makeReport({
    id: 401,
    sector_id: "hk_tech",
    sector_name: "HKEX Hang Seng TECH",
    created_at: "2026-12-20T06:00:00Z",
    confidence_score: 7.2,
    validation_status: "PASSED",
    news_used: 21,
  }),
  makeReport({
    id: 402,
    sector_id: "hk_financials",
    sector_name: "HKEX Financials & Banks",
    created_at: "2026-12-17T08:00:00Z",
    confidence_score: 9.4,
    validation_status: "PASSED (1 warning)",
    news_used: 11,
  }),
];

const US_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    {
      id: "ai_semiconductors",
      name: "AI & Semiconductors",
      instrument: "SOXX",
      instrument_name: "iShares Semiconductor ETF",
      constituents: ["NVDA"],
    },
    {
      id: "cloud_software",
      name: "Cloud & Software",
      instrument: "IGV",
      instrument_name: "iShares Software ETF",
      constituents: ["MSFT"],
    },
    {
      id: "healthcare_biotech",
      name: "Healthcare & Biotech",
      instrument: "XLV",
      instrument_name: "Health Care SPDR",
      constituents: ["LLY"],
    },
  ],
};

const HK_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "hk", name: "Hong Kong", currency: "HKD" },
  sectors: [
    {
      id: "hk_tech",
      name: "HKEX Hang Seng TECH",
      instrument: "3033.HK",
      instrument_name: "CSOP Hang Seng TECH ETF",
      constituents: ["0700.HK", "9988.HK"],
    },
    {
      id: "hk_financials",
      name: "HKEX Financials & Banks",
      instrument: "2800.HK",
      instrument_name: "Tracker Fund of Hong Kong",
      constituents: ["1299.HK", "0005.HK"],
    },
  ],
};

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
  latency_ms: 34,
  category: null,
  label: "Engine Ready",
  hint: "",
};

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Channel & foundry checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Value Analyst",
    description: "Valuation & margin checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

let activeClients: QueryClient[] = [];

function renderWithProviders(
  ui: React.ReactElement,
  options?: { pathname?: string; initialMarket?: "us" | "hk" },
) {
  mockPathname = options?.pathname ?? "/";
  if (options?.initialMarket) {
    window.localStorage.setItem("marketpulse-market", options.initialMarket);
  }
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeClients.push(qc);
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

function getRenderedReportIds(): number[] {
  return screen
    .queryAllByTestId("report-archive-row")
    .map((row) => Number(row.getAttribute("data-report-id")));
}

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  nextCardId = 1;
  mockPathname = "/";
  mockPush.mockReset();

  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  resetGuidedDemoWorkspace();
  deskAudio.setDeskSoundEnabled(false);

  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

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
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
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
  vi.mocked(api.fetchMarketSectorCatalog).mockImplementation(async (mkt) =>
    mkt === "hk" ? HK_CATALOG : US_CATALOG,
  );
  vi.mocked(api.fetchReports).mockImplementation(async (params) => {
    if (params?.market === "hk") {
      return {
        items: DEFAULT_HK_REPORTS,
        total: DEFAULT_HK_REPORTS.length,
        page: params.page ?? 1,
        page_size: params.page_size ?? 15,
      };
    }
    if (params?.market === undefined) {
      const combined = [...DEFAULT_US_REPORTS, ...DEFAULT_HK_REPORTS];
      return {
        items: combined,
        total: combined.length,
        page: params?.page ?? 1,
        page_size: params?.page_size ?? 15,
      };
    }
    return {
      items: DEFAULT_US_REPORTS,
      total: DEFAULT_US_REPORTS.length,
      page: params.page ?? 1,
      page_size: params.page_size ?? 15,
    };
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  resetGuidedDemoWorkspace();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene & Exports (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene & Next.js 16 Exports (5 tests)", () => {
  // 1
  it("1. enforces strictly 0 /NN alpha tokens of ANY kind (bracketed, semantic, standard, or scrim) and 0 rgba/hsla across app/page.tsx and app/reports/page.tsx", () => {
    // Non-vacuous positive (disallowed) fixtures covering every previously removed token
    const dirtySamples = [
      "border-[var(--al-outline)]/70",
      "ring-[var(--al-gold)]/35",
      "hover:border-[var(--al-gold)]/50",
      "hover:border-[var(--al-gold)]/55",
      "hover:border-[var(--al-gold)]/60",
      "focus-visible:ring-[var(--al-gold)]/50",
      "focus-visible:ring-[var(--al-gold)]/55",
      "focus-visible:ring-[var(--al-gold)]/60",
      "focus:ring-[var(--al-gold)]/25",
      "bg-emerald-500/15",
      "bg-muted/50",
      "bg-black/45",
    ];
    for (const sample of dirtySamples) {
      expect(
        scanAllAlphaTokens(` ${sample} `).length,
        `Expected scanner to flag "${sample}"`,
      ).toBeGreaterThanOrEqual(1);
    }

    // Non-vacuous negative (allowed solid editorial) fixtures
    const cleanSamples = [
      "border-t border-[var(--al-outline)] pt-2.5",
      "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
      "hover:border-[var(--al-gold)] focus-visible:ring-[var(--al-gold)]",
      "ring-1 ring-[var(--al-gold)] focus:ring-[var(--al-gold)]",
      "ring-2 ring-emerald-200 dark:ring-emerald-900",
      "top-1/2 -translate-y-1/2",
    ];
    for (const sample of cleanSamples) {
      expect(scanAllAlphaTokens(` ${sample} `)).toEqual([]);
      expect(GLOBAL_BRACKET_ALPHA_RE.test(sample)).toBe(false);
    }

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripCommentsPreserveLines(raw);
      const rel = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

      expect(raw, `${rel} raw bracket alpha`).not.toMatch(
        GLOBAL_BRACKET_ALPHA_RE,
      );
      expect(stripped, `${rel} stripped bracket alpha`).not.toMatch(
        GLOBAL_BRACKET_ALPHA_RE,
      );
      expect(
        scanAllAlphaTokens(raw),
        `${rel} must have 0 raw /NN alpha tokens`,
      ).toEqual([]);
      expect(
        scanAllAlphaTokens(stripped),
        `${rel} must have 0 stripped /NN alpha tokens`,
      ).toEqual([]);
      expect(stripped, `${rel} must have 0 rgba/hsla`).not.toMatch(
        RGBA_HSLA_RE,
      );
    }
  });

  // 2
  it("2. enforces Complete 11-Layer CI Hygiene Fortress across app/page.tsx and app/reports/page.tsx", () => {
    // Non-vacuous verification of Layers 1-11 patterns
    expect(
      COLOR_MIX_RE.test(
        `${["color", "mix"].join("-")}(in srgb, white 40%, transparent)`,
      ),
    ).toBe(true);
    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(
      true,
    );
    expect(
      BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(4px)`),
    ).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("bg-amber-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-emerald-950/50")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-foreground/10")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-muted/50")).toBe(true);
    expect(
      LAYER_11_BORDER_RING_DIVIDE_RE.test("border-[var(--al-outline)]/70"),
    ).toBe(true);

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const code = stripCommentsPreserveLines(raw);
      const rel = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

      expect(raw, `${rel} L1 color-mix`).not.toMatch(COLOR_MIX_RE);
      expect(raw, `${rel} L2 al-glass`).not.toMatch(AL_GLASS_RE);
      expect(code, `${rel} L3 backdrop-blur`).not.toMatch(BACKDROP_BLUR_RE);
      expect(raw, `${rel} L4 backdrop-filter`).not.toMatch(BACKDROP_FILTER_RE);
      expect(code, `${rel} L5 translucent 10/15/20`).not.toMatch(
        TRANSLUCENT_10_15_20_RE,
      );
      expect(code, `${rel} L6 dark 950 translucent`).not.toMatch(
        DARK_950_TRANSLUCENT_RE,
      );
      expect(code, `${rel} L7 non-scrim translucent bg`).not.toMatch(
        NON_SCRIM_TRANSLUCENT_BG_RE,
      );
      expect(code, `${rel} L8 ring-foreground alpha`).not.toMatch(
        RING_FOREGROUND_ALPHA_RE,
      );
      expect(raw, `${rel} L9 semantic translucent bg`).not.toMatch(
        SEMANTIC_TRANSLUCENT_BG_RE,
      );
      expect(
        Array.from(code.matchAll(LAYER_10_BG_ALPHA_RE)).map((m) => m[0]),
        `${rel} L10 bg alpha`,
      ).toEqual([]);
      expect(code, `${rel} L11 border/ring/divide alpha`).not.toMatch(
        LAYER_11_BORDER_RING_DIVIDE_RE,
      );
    }
  });

  // 3
  it("3. enforces strict Next.js 16 default-only route exports (runtime & static) on BOTH app/page.tsx and app/reports/page.tsx", () => {
    expect(Object.keys(HomePageModule)).toEqual(["default"]);
    expect(typeof HomePageModule.default).toBe("function");

    expect(Object.keys(ReportsPageModule)).toEqual(["default"]);
    expect(typeof ReportsPageModule.default).toBe("function");

    const namedExportRe =
      /^\s*export\s+(?:async\s+)?(?:const|let|var|function|class|type|interface|\{)/m;

    for (const filePath of OWNED_PAGE_PATHS) {
      const code = stripCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      const rel = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
      expect(code, `${rel} must export default function`).toMatch(
        /^\s*export\s+default\s+function\s+/m,
      );
      expect(code, `${rel} must not contain named exports`).not.toMatch(
        namedExportRe,
      );
    }
  });

  // 4
  it("4. verifies crisp solid editorial tokens (including solid footer divider border-[var(--al-outline)]) and preserved data-testid contracts", () => {
    const homeSrc = fs.readFileSync(HOME_PAGE_PATH, "utf8");
    const reportsSrc = fs.readFileSync(REPORTS_PAGE_PATH, "utf8");

    // Home solid editorial tokens & Cycle 237 Live QA footer divider fix
    expect(homeSrc).toContain("border-t border-[var(--al-outline)] pt-2.5");
    expect(homeSrc).toContain("border-t border-[var(--al-outline)] pt-3");
    expect(homeSrc).not.toContain("border-[var(--al-outline)]/70");
    expect(homeSrc).toContain("ring-1 ring-[var(--al-gold)]");
    expect(homeSrc).toContain("hover:border-[var(--al-gold)]");
    expect(homeSrc).toContain("focus:ring-[var(--al-gold)]");
    expect(homeSrc).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(homeSrc).toContain("bg-[#fef9eb]");
    expect(homeSrc).toContain("dark:bg-[#241d0c]");
    for (const testId of [
      "pulse-card-${summary.ticker}",
      "pulse-thesis-${summary.ticker}",
      "home-ticker-preview",
      "home-workspace-tools-section",
      "home-workspace-tools-toggle",
      "home-workspace-tools-summary",
      "home-workspace-tools-content",
    ]) {
      expect(homeSrc, `home testId ${testId}`).toContain(testId);
    }

    // Reports solid editorial tokens & preserved data-testid contracts
    expect(reportsSrc).toContain("border-[var(--al-outline)]");
    expect(reportsSrc).toContain("border-[var(--al-gold)]");
    expect(reportsSrc).toContain("hover:border-[var(--al-gold)]");
    expect(reportsSrc).toContain("focus:ring-[var(--al-gold)]");
    expect(reportsSrc).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(reportsSrc).toContain("bg-[var(--al-surface-elevated)]");
    expect(reportsSrc).toContain("bg-[#fef9eb]");
    expect(reportsSrc).toContain("dark:bg-[#241d0c]");
    for (const testId of [
      "reports-print-masthead",
      "reports-header-subtitle",
      "reports-market-scope",
      "reports-scope-all",
      "reports-scope-us",
      "reports-scope-hk",
      "reports-page-sort-bar",
      "reports-page-sort-newest",
      "reports-page-sort-confidence",
      "reports-page-sort-news",
      "reports-personal-filters",
      "reports-filter-in-book",
      "reports-filter-pinned",
      "reports-filter-noted",
      "reports-blitz-filtered-btn",
      "reports-copy-digest-btn",
      "reports-print-btn",
      "report-archive-row",
      "reports-cards-pagination-bar",
      "reports-toggle-all-cards",
      "reports-reset-filters-btn",
      "reports-empty-subtitle",
    ]) {
      expect(reportsSrc, `reports testId ${testId}`).toContain(testId);
    }
  });

  // 5
  it("5. enforces 0 private host paths, 0 personal handles, 0 duplicate checkmarks, 0 useEffect setState, and mobile/print safety", () => {
    for (const filePath of [...OWNED_PAGE_PATHS, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name}: Win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${name}: Mac path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${name}: Home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw, `${name}: Handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${name}: Double check`).not.toContain(DOUBLE_CHECK_GLYPH);
    }

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const code = stripCommentsPreserveLines(raw);
      const rel = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

      expect(raw, `${rel}: tabular-nums`).toContain("tabular-nums");
      expect(raw, `${rel}: min-w-0`).toContain("min-w-0");
      expect(raw, `${rel}: max-w-full`).toContain("max-w-full");
      expect(raw, `${rel}: print:hidden`).toContain("print:hidden");

      for (const body of extractUseEffectBodies(code)) {
        expect(body, `${rel}: zero setState in useEffect`).not.toMatch(
          /\bset[A-Z]\w*\s*\(/,
        );
      }
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — HomePage (/) Behavioral RTL & Solid Editorial Craft (7 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — HomePage (/) Behavioral RTL & Solid Editorial Craft (7 tests)", () => {
  // 6
  it("6. renders focused Hero ('One click to market insight.') with solid gold-focus search launch, starter chips, and zero-alpha live DOM", async () => {
    const { container } = renderWithProviders(<HomePage />, { pathname: "/" });

    const hero = screen.getByRole("region", {
      name: /one click to market insight/i,
    });
    expect(
      within(hero).getByRole("heading", {
        level: 1,
        name: "One click to market insight.",
      }),
    ).toBeInTheDocument();
    expect(
      within(hero).getByText("4 AI analysts · cited sources · tracked accuracy."),
    ).toBeInTheDocument();

    const searchInput = within(hero).getByLabelText(
      /enter ticker symbol for instant market insight/i,
    );
    expect(searchInput.className).toContain("focus:ring-[var(--al-gold)]");
    expect(searchInput.className).not.toContain("/25");

    // Solid starter chips (US -> switches cleanly to HKEX when HKEX ticker submitted)
    const nvdaChip = within(hero).getByRole("link", { name: /NVDA/i });
    expect(nvdaChip).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(nvdaChip.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(nvdaChip.className).not.toContain("/55");

    fireEvent.change(searchInput, { target: { value: " 0700.hk " } });
    fireEvent.click(within(hero).getByRole("button", { name: "Get Insight →" }));
    expect(mockPush).toHaveBeenCalledWith("/tickers?ticker=0700.HK");

    await screen.findByTestId("pulse-card-0700.HK");
    expect(within(hero).getByRole("link", { name: /0700\.HK/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK",
    );

    assertLiveDomSolidCraft(container);
  });

  // 7
  it("7. mounts <PipelineTrustBar /> directly beneath Hero above the fold and syncs live metrics across US <-> HKEX switch", async () => {
    const { container } = renderWithProviders(<HomePage />, { pathname: "/" });

    const hero = screen.getByRole("region", {
      name: /one click to market insight/i,
    });
    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    const pulseSection = screen.getByRole("region", {
      name: /ready-to-read market insights for us/i,
    });

    expect(
      hero.compareDocumentPosition(trustBar) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      trustBar.compareDocumentPosition(pulseSection) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(within(trustBar).getByTestId("trust-kpi-judgement")).toHaveTextContent(
      "95%",
    );
    expect(within(trustBar).getByTestId("trust-kpi-accuracy")).toHaveTextContent(
      "75.5%",
    );
    expect(
      within(trustBar).getByTestId("trust-kpi-reliability"),
    ).toHaveTextContent("100%");
    expect(
      await within(trustBar).findByTestId("pipeline-engine-status"),
    ).toHaveTextContent("Engine Ready");

    // Switch to HKEX -> PipelineTrustBar updates live
    const hkToggle = await screen.findByRole("button", {
      name: "HKEX · 4 covered",
    });
    fireEvent.click(hkToggle);
    await waitFor(() => {
      expect(api.fetchPipelineTrust).toHaveBeenCalledWith("hk");
    });
    await waitFor(() => {
      expect(screen.getByTestId("trust-kpi-accuracy")).toHaveTextContent("81.2%");
    });
    expect(screen.getByTestId("trust-kpi-judgement")).toHaveTextContent("92%");

    assertLiveDomSolidCraft(container);
  });

  // 8
  it("8. renders US Live Market Insights cards with crisp solid footer divider border-[var(--al-outline)] (zero /70) and solid gold action controls", async () => {
    const { container } = renderWithProviders(<HomePage />, { pathname: "/" });

    const nvdaCard = await screen.findByTestId("pulse-card-NVDA");
    const msftCard = screen.getByTestId("pulse-card-MSFT");
    const llyCard = screen.getByTestId("pulse-card-LLY");

    for (const card of [nvdaCard, msftCard, llyCard]) {
      expect(card.className).toContain("border-[var(--al-outline)]");
      expect(card.className).toContain("hover:border-[var(--al-gold)]");
      expect(card.className).not.toContain("/50");

      // Cycle 237 Live QA fix: solid insight card footer divider (zero border-[var(--al-outline)]/70)
      const openLink = within(card).getByRole("link", {
        name: /^Open insight for /,
      });
      const footerDiv = openLink.parentElement!;
      expect(footerDiv.className).toContain("border-t");
      expect(footerDiv.className).toContain("border-[var(--al-outline)]");
      expect(footerDiv.className).not.toContain("border-[var(--al-outline)]/70");

      expect(openLink.className).toContain("focus-visible:ring-[var(--al-gold)]");
      expect(openLink.className).not.toContain("/55");

      const briefBtn = within(card).getByRole("button", {
        name: /^30s Read for /,
      });
      for (const cls of BRUSHED_GOLD_CLASSES) {
        expect(briefBtn.className).toContain(cls);
      }
      expect(briefBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
      expect(briefBtn.className).not.toContain("/55");

      const compareLink = within(card).getByRole("link", {
        name: /^Compare /,
      });
      expect(compareLink.className).toContain("hover:border-[var(--al-gold)]");
      expect(compareLink.className).toContain(
        "focus-visible:ring-[var(--al-gold)]",
      );
      expect(compareLink.className).not.toContain("/50");
      expect(compareLink.className).not.toContain("/55");
    }

    const thesis = within(nvdaCard).getByTestId("pulse-thesis-NVDA");
    expect(thesis).toHaveTextContent(
      "NVDA specialist thesis highlights durable earnings leverage.",
    );
    expect(thesis).not.toHaveTextContent("[SOURCE:");

    assertLiveDomSolidCraft(container);
  });

  // 9
  it("9. renders HKEX bilingual flagship cards (0700.HK Tencent 騰訊, 9988.HK Alibaba 阿里巴巴, 1299.HK AIA 友邦) with solid gold focus rings and zero-alpha DOM", async () => {
    const { container } = renderWithProviders(<HomePage />, { pathname: "/" });

    const usBtn = await screen.findByRole("button", { name: "US · 3 covered" });
    const hkBtn = screen.getByRole("button", { name: "HKEX · 4 covered" });
    expect(usBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(hkBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(usBtn.className).not.toContain("/55");
    expect(hkBtn.className).not.toContain("/55");

    fireEvent.click(hkBtn);

    const tencentCard = await screen.findByTestId("pulse-card-0700.HK");
    const babaCard = screen.getByTestId("pulse-card-9988.HK");
    const aiaCard = screen.getByTestId("pulse-card-1299.HK");

    expect(tencentCard).toHaveTextContent("Tencent 騰訊");
    expect(babaCard).toHaveTextContent("Alibaba 阿里巴巴");
    expect(aiaCard).toHaveTextContent("AIA 友邦");

    // Solid footer divider on HKEX cards as well
    const hkOpenLink = within(tencentCard).getByRole("link", {
      name: "Open insight for 0700.HK",
    });
    expect(hkOpenLink.parentElement!.className).toContain(
      "border-[var(--al-outline)]",
    );
    expect(hkOpenLink.parentElement!.className).not.toContain("/70");

    expect(
      within(tencentCard).getByRole("link", {
        name: "Compare 0700.HK with 9988.HK",
      }),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK&compare=9988.HK");

    assertLiveDomSolidCraft(container);
  });

  // 10
  it("10. toggles CompactTickerPreview with solid active card ring-[var(--al-gold)] (zero /35), solid preview footer divider (zero /70), and solid close button", async () => {
    const { container } = renderWithProviders(<HomePage />, { pathname: "/" });

    const nvdaCard = await screen.findByTestId("pulse-card-NVDA");
    const previewTrigger = within(nvdaCard).getByRole("button", {
      name: "Preview NVDA insight",
    });
    expect(previewTrigger.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(previewTrigger.className).not.toContain("/55");

    fireEvent.click(previewTrigger);

    // Active card uses solid ring-1 ring-[var(--al-gold)] (zero /35)
    expect(nvdaCard.className).toContain("ring-1");
    expect(nvdaCard.className).toContain("ring-[var(--al-gold)]");
    expect(nvdaCard.className).not.toContain("/35");

    const preview = screen.getByTestId("home-ticker-preview");
    expect(preview).toHaveTextContent("NVDA");
    expect(preview).toHaveTextContent("NVDA quarterly datacenter & margin momentum.");

    // Preview footer uses solid border-t border-[var(--al-outline)] (zero /70)
    const dossierLink = within(preview).getByRole("link", {
      name: /Open Full Dossier/i,
    });
    const previewFooter = dossierLink.parentElement!.parentElement!;
    expect(previewFooter.className).toContain("border-t");
    expect(previewFooter.className).toContain("border-[var(--al-outline)]");
    expect(previewFooter.className).not.toContain("/70");

    const closeBtn = within(preview).getByRole("button", {
      name: "Close preview",
    });
    expect(closeBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(closeBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(closeBtn.className).not.toContain("/50");
    expect(closeBtn.className).not.toContain("/55");

    assertLiveDomSolidCraft(container);

    fireEvent.click(closeBtn);
    expect(screen.queryByTestId("home-ticker-preview")).not.toBeInTheDocument();
  });

  // 11
  it("11. opens 30s Brief InstantThesisPulseModal from Pulse card without expanding Daily Desk & Tools and closes via Escape", async () => {
    const { container } = renderWithProviders(<HomePage />, { pathname: "/" });

    const briefBtn = await screen.findByRole("button", {
      name: "30s Read for NVDA",
    });
    fireEvent.click(briefBtn);

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "NVDA" }),
    ).toBeInTheDocument();
    expect(within(drawer).getByTestId("instant-brief-stepper")).toHaveTextContent(
      "1 / 3",
    );
    expect(screen.getByTestId("home-workspace-tools-toggle")).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    assertLiveDomSolidCraft(container, { allowModalScrim: true });

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();
  });

  // 12
  it("12. expands Daily Desk & Tools drawer with solid toggle styling and handles empty US & HKEX states with zero nested interactives", async () => {
    togglePinnedTicker("NVDA");
    const firstView = renderWithProviders(<HomePage />, { pathname: "/" });

    await screen.findByTestId("pulse-card-NVDA");
    const toggleBtn = screen.getByTestId("home-workspace-tools-toggle");
    expect(toggleBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(toggleBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(toggleBtn.className).not.toContain("/55");

    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");
    const content = screen.getByTestId("home-workspace-tools-content");
    expect(
      within(content).getByTestId("daily-action-queue"),
    ).toBeInTheDocument();
    expect(
      within(content).getByTestId("home-pinned-ideas-ribbon"),
    ).toBeInTheDocument();
    expect(
      within(content).getByRole("region", { name: /60-second commute brief/i }),
    ).toBeInTheDocument();
    expect(
      within(content).getByTestId("guided-demo-launcher"),
    ).toBeInTheDocument();

    assertLiveDomSolidCraft(firstView.container);
    firstView.unmount();

    // Empty market coverage fallback (US & HKEX)
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 80,
    });
    const emptyView = renderWithProviders(<HomePage />, { pathname: "/" });
    expect(await screen.findByText("No US insights yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Analyze NVDA/i })).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA",
    );
    fireEvent.click(screen.getByRole("button", { name: "HKEX · 0 covered" }));
    expect(screen.getByText("No HKEX insights yet")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Analyze 0700\.HK/i }),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    assertLiveDomSolidCraft(emptyView.container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — ReportsPage (/reports) Behavioral RTL & Solid Editorial Craft (8)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — ReportsPage (/reports) Behavioral RTL & Solid Editorial Craft (8 tests)", () => {
  // 13
  it("13. renders US Report Archive header, Archive Health strip, covered 30s brief pills (solid hover/focus), stripped excerpts, and zero-alpha live DOM", async () => {
    const { container } = renderWithProviders(<ReportsPage />, {
      pathname: "/reports",
    });

    await screen.findByTestId("report-row-brief-301-NVDA");
    expect(
      screen.getByRole("heading", { level: 1, name: "Recent Reports" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("reports-header-subtitle")).toHaveTextContent(
      "Archived runs with validation status and confidence.",
    );

    const healthStrip = screen.getByRole("region", { name: /archive health/i });
    expect(healthStrip).toHaveTextContent("Total archived");
    expect(healthStrip).toHaveTextContent("Passed validation");
    expect(healthStrip).toHaveTextContent("Avg confidence");

    const nvdaBriefBtn = screen.getByTestId("report-row-brief-301-NVDA");
    expect(nvdaBriefBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(nvdaBriefBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(nvdaBriefBtn.className).not.toContain("/60");

    const rowLink = screen
      .getAllByTestId("report-archive-row")[0]
      .querySelector("a")!;
    expect(rowLink.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(rowLink.className).not.toContain("/55");

    const excerpt = screen.getByTestId("report-row-excerpt-301");
    expect(excerpt).toHaveTextContent("NVDA:");
    expect(excerpt).not.toHaveTextContent("[SOURCE:");

    assertLiveDomSolidCraft(container);
  });

  // 14
  it("14. filters reports cleanly across US, All (with solid US/HKEX badges), and HKEX scopes with solid brushed-gold scope controls", async () => {
    const { container } = renderWithProviders(<ReportsPage />, {
      pathname: "/reports",
    });

    await screen.findByTestId("report-row-brief-301-NVDA");
    const usScope = screen.getByTestId("reports-scope-us");
    const allScope = screen.getByTestId("reports-scope-all");
    const hkScope = screen.getByTestId("reports-scope-hk");

    for (const btn of [usScope, allScope, hkScope]) {
      expect(btn.className).toContain("focus-visible:ring-[var(--al-gold)]");
      expect(btn.className).not.toContain("/60");
    }
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(usScope.className).toContain(cls);
    }

    // Switch to All -> combines US + HKEX and displays crisp solid market badges
    fireEvent.click(allScope);
    await waitFor(() => {
      expect(getRenderedReportIds()).toEqual([301, 401, 302, 303, 402]);
    });
    const rows = screen.getAllByTestId("report-archive-row");
    expect(rows[0]).toHaveTextContent("US");
    expect(rows[1]).toHaveTextContent("HKEX");

    // Switch to HKEX -> renders HKEX Hang Seng TECH & Financials with 0700.HK / 1299.HK coverage
    fireEvent.click(screen.getByTestId("reports-scope-hk"));
    await waitFor(() => {
      expect(getRenderedReportIds()).toEqual([401, 402]);
    });
    expect(
      await screen.findByTestId("report-row-brief-401-0700.HK"),
    ).toBeInTheDocument();
    expect(
      await screen.findByTestId("report-row-brief-402-1299.HK"),
    ).toBeInTheDocument();

    assertLiveDomSolidCraft(container);
  });

  // 15
  it("15. sorts archive deterministically across Newest, Confidence, and News with solid hover:border-[var(--al-gold)] and zero /55 or /60", async () => {
    const { container } = renderWithProviders(<ReportsPage />, {
      pathname: "/reports",
    });

    const sortBar = await screen.findByTestId("reports-page-sort-bar");
    const newestBtn = within(sortBar).getByTestId("reports-page-sort-newest");
    const confBtn = within(sortBar).getByTestId("reports-page-sort-confidence");
    const newsBtn = within(sortBar).getByTestId("reports-page-sort-news");

    expect(getRenderedReportIds()).toEqual([301, 302, 303]);

    for (const inactive of [confBtn, newsBtn]) {
      expect(inactive.className).toContain("hover:border-[var(--al-gold)]");
      expect(inactive.className).toContain(
        "focus-visible:ring-[var(--al-gold)]",
      );
      expect(inactive.className).not.toContain("/55");
      expect(inactive.className).not.toContain("/60");
    }

    // Confidence: 302 (9.2) > 303 (7.8) > 301 (6.5)
    fireEvent.click(confBtn);
    expect(getRenderedReportIds()).toEqual([302, 303, 301]);
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(confBtn.className).toContain(cls);
    }

    // News: 303 (27) > 302 (16) > 301 (9)
    fireEvent.click(newsBtn);
    expect(getRenderedReportIds()).toEqual([303, 302, 301]);

    // Newest restores chronological descending order
    fireEvent.click(newestBtn);
    expect(getRenderedReportIds()).toEqual([301, 302, 303]);

    assertLiveDomSolidCraft(container);
  });

  // 16
  it("16. exercises archive search, clear button, validation filter chips, and solid brushed-gold Reset recovery with zero-alpha DOM", async () => {
    const { container } = renderWithProviders(<ReportsPage />, {
      pathname: "/reports",
    });

    await screen.findByTestId("report-row-brief-301-NVDA");

    const searchInput = screen.getByLabelText(
      /search archived memos by sector/i,
    );
    expect(searchInput.className).toContain("focus:ring-[var(--al-gold)]");
    expect(searchInput.className).not.toContain("/25");

    // Search by covered ticker symbol
    fireEvent.change(searchInput, { target: { value: "MSFT" } });
    expect(getRenderedReportIds()).toEqual([302]);

    const clearBtn = screen.getByRole("button", {
      name: "Clear archive search",
    });
    expect(clearBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(clearBtn.className).not.toContain("/50");

    fireEvent.click(clearBtn);
    expect(getRenderedReportIds()).toEqual([301, 302, 303]);

    // Validation status filter chips (Passed / Warnings / Failed)
    const validationGroup = screen.getByRole("group", {
      name: /filter reports by validation status/i,
    });
    fireEvent.click(
      within(validationGroup).getByRole("button", { name: /warnings/i }),
    );
    expect(getRenderedReportIds()).toEqual([302]);

    // Non-matching query displays solid brushed-gold Reset button
    fireEvent.change(searchInput, { target: { value: "Quantum" } });
    expect(getRenderedReportIds()).toEqual([]);

    const resetBtn = screen.getByTestId("reports-reset-filters-btn");
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(resetBtn.className).toContain(cls);
    }
    expect(resetBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(resetBtn.className).not.toContain("/60");

    assertLiveDomSolidCraft(container);

    fireEvent.click(resetBtn);
    expect(getRenderedReportIds()).toEqual([301, 302, 303]);
  });

  // 17
  it("17. renders solid In Book, Private Note, and Pin badges/filters across US & HKEX and toggles pins cleanly", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 25,
      avgCost: 140,
      currency: "USD",
    });
    togglePinnedTicker("MSFT");
    saveTickerNote("LLY", "Watch GLP-1 ramp capacity.");

    const { container } = renderWithProviders(<ReportsPage />, {
      pathname: "/reports",
    });

    await screen.findByTestId("report-row-brief-301-NVDA");

    // Solid In Book & Note badges on rows
    const inBookBadge = screen.getByTestId("report-in-book-NVDA");
    expect(inBookBadge).toHaveTextContent("In Book · 25 sh");
    expect(inBookBadge.className).toContain("bg-emerald-50");
    expect(inBookBadge.className).toContain("dark:bg-[#10261f]");

    const noteBadge = screen.getByTestId("report-note-badge-LLY");
    expect(noteBadge).toHaveTextContent("Note");
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(noteBadge.className).toContain(cls);
    }

    // Unpinned pin button uses solid hover:border-[var(--al-gold)] (zero /55, zero /60)
    const pinNvdaBtn = screen.getByTestId("report-pin-btn-NVDA");
    expect(pinNvdaBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinNvdaBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(pinNvdaBtn.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(pinNvdaBtn.className).not.toContain("/55");
    expect(pinNvdaBtn.className).not.toContain("/60");

    // Personal workspace filter buttons use solid hover/focus classes
    const inBookFilter = screen.getByTestId("reports-filter-in-book");
    const pinnedFilter = screen.getByTestId("reports-filter-pinned");
    const notedFilter = screen.getByTestId("reports-filter-noted");
    for (const filterBtn of [inBookFilter, pinnedFilter, notedFilter]) {
      expect(filterBtn.className).toContain("hover:border-[var(--al-gold)]");
      expect(filterBtn.className).toContain(
        "focus-visible:ring-[var(--al-gold)]",
      );
      expect(filterBtn.className).not.toContain("/55");
      expect(filterBtn.className).not.toContain("/60");
    }

    fireEvent.click(inBookFilter);
    expect(getRenderedReportIds()).toEqual([301]);
    fireEvent.click(inBookFilter);

    fireEvent.click(screen.getByTestId("report-pin-btn-NVDA"));
    expect(screen.getByTestId("report-pin-btn-NVDA")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    assertLiveDomSolidCraft(container);
  });

  // 18
  it("18. slices >6 reports cleanly via solid reports-cards-pagination-bar, resets on sort switch, and supports multi-page navigation", async () => {
    const page1 = Array.from({ length: 8 }, (_, idx) =>
      makeReport({
        id: 1101 + idx,
        sector_id: `sector_${idx + 1}`,
        sector_name: `Sector ${idx + 1} Memo`,
        created_at: `2026-12-${String(20 - idx).padStart(2, "0")}T08:00:00Z`,
        confidence_score: 6 + (idx % 4),
        news_used: 10 + idx * 2,
      }),
    );
    const page2 = Array.from({ length: 2 }, (_, idx) =>
      makeReport({
        id: 1201 + idx,
        sector_id: `sector_p2_${idx + 1}`,
        sector_name: `Page 2 Sector ${idx + 1}`,
        created_at: `2026-12-${String(10 - idx).padStart(2, "0")}T08:00:00Z`,
      }),
    );

    vi.mocked(api.fetchReports).mockImplementation(async (params) => {
      const requested = params?.page ?? 1;
      return {
        items: requested === 2 ? page2 : page1,
        total: 20,
        page: requested,
        page_size: params?.page_size ?? 15,
      };
    });

    const { container } = renderWithProviders(<ReportsPage />, {
      pathname: "/reports",
    });

    await screen.findAllByTestId("report-archive-row");
    expect(getRenderedReportIds()).toHaveLength(6);

    const toggleBtn = screen.getByTestId("reports-toggle-all-cards");
    expect(toggleBtn).toHaveTextContent("Show all 8");
    expect(toggleBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(toggleBtn.className).not.toContain("/60");

    fireEvent.click(toggleBtn);
    expect(getRenderedReportIds()).toHaveLength(8);
    expect(toggleBtn).toHaveTextContent("Show top 6");

    // Switching sort auto-collapses cleanly to top 6
    fireEvent.click(screen.getByTestId("reports-page-sort-news"));
    expect(getRenderedReportIds()).toHaveLength(6);

    // Server pagination moves to Page 2
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    await waitFor(() => {
      expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    });
    expect(getRenderedReportIds()).toEqual([1201, 1202]);

    assertLiveDomSolidCraft(container);
  });

  // 19
  it("19. exercises Copy Archive Digest (single emerald checkmark), Print / PDF masthead, and Blitz Filtered modal across covered tickers", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    try {
      const { container } = renderWithProviders(<ReportsPage />, {
        pathname: "/reports",
      });

      await screen.findByTestId("report-row-brief-301-NVDA");

      const copyBtn = screen.getByTestId("reports-copy-digest-btn");
      const printBtn = screen.getByTestId("reports-print-btn");
      const blitzBtn = screen.getByTestId("reports-blitz-filtered-btn");

      for (const btn of [copyBtn, printBtn, blitzBtn]) {
        expect(btn.className).toContain("focus-visible:ring-[var(--al-gold)]");
        expect(btn.className).not.toContain("/60");
      }

      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(writeText).toHaveBeenCalledTimes(1);
      const md = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(md).toContain("MarketPulse Research Archive Digest");
      expect(md).toContain("AI & Semiconductors");
      expect(copyBtn).toHaveTextContent(`${CHECK_GLYPH} Copied digest`);
      expect(
        (copyBtn.textContent?.match(new RegExp(CHECK_GLYPH, "g")) ?? []).length,
      ).toBe(1);

      expect(screen.getByTestId("reports-print-masthead")).toHaveTextContent(
        "MarketPulse · Research Reports Archive",
      );
      fireEvent.click(printBtn);
      expect(printSpy).toHaveBeenCalledTimes(1);

      // Launch Blitz Filtered modal across the 3 covered US tickers
      expect(blitzBtn).toHaveTextContent("Blitz Filtered (3)");
      fireEvent.click(blitzBtn);
      const drawer = await screen.findByTestId("instant-brief-drawer");
      expect(
        within(drawer).getByRole("heading", { name: "NVDA" }),
      ).toBeInTheDocument();
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("1 / 3");

      assertLiveDomSolidCraft(container, { allowModalScrim: true });
    } finally {
      printSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  // 20
  it("20. renders solid empty-archive state across US & HKEX (zero /50 on Analyze CTA) and passes full zero-alpha & zero-nested DOM audit", async () => {
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 15,
    });

    const { container } = renderWithProviders(<ReportsPage />, {
      pathname: "/reports",
    });

    const emptySection = await screen.findByRole("status", {
      name: /empty report archive/i,
    });
    expect(emptySection).toHaveTextContent("US Archive");
    expect(screen.getByTestId("reports-empty-subtitle")).toHaveTextContent(
      "Finished analyses archive here automatically.",
    );

    const usCta = within(emptySection).getByRole("link", {
      name: /Analyze NVDA/i,
    });
    expect(usCta).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(usCta.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(usCta.className).not.toContain("/50");

    assertLiveDomSolidCraft(container);

    // Switch scope to HKEX empty archive -> updates to HKEX Archive & Analyze 0700.HK CTA
    fireEvent.click(screen.getByTestId("reports-scope-hk"));
    await waitFor(() => {
      expect(
        screen.getByRole("status", { name: /empty report archive/i }),
      ).toHaveTextContent("HKEX Archive");
    });
    const hkCta = screen.getByRole("link", { name: /Analyze 0700\.HK/i });
    expect(hkCta).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(hkCta.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(hkCta.className).not.toContain("/50");

    assertLiveDomSolidCraft(container);
  });
});
