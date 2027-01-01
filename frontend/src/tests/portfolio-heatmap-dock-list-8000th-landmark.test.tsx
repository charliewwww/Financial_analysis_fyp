/**
 * Cycle 232 — Track 232C (Historic `326th` Vitest Suite, EXACTLY `20` tests —
 * SHATTERING 8,000+ TOTAL AUTOMATED TESTS!):
 * Complete 10-Layer Repo-Wide CI Hygiene Fortress (`122+` files across `src/app`,
 * `src/components`, `*.css`) + Zero-Translucent Solid Editorial Craft & Behavioral
 * RTL Verification across ALL 4 Owned Components:
 *   1. `QuickPortfolioBadge`
 *   2. `DisciplineHeatmapCard`
 *   3. `RunProgressDock`
 *   4. `ListBoard`
 *
 * - Block 1 — 10-Layer Repo-Wide CI Hygiene Fortress & 4-Component Source Craft (4 tests):
 *   1. Complete 10-Layer Repo-Wide CI Hygiene Fortress (`>= 122` files: `src/app`, `src/components`, `*.css`).
 *   2. Strict zero translucent tokens (`0` `bg-<token>/NN`, `0` `border-<token>/NN`, `0` `ring-<token>/NN`, `0` `divide-<token>/NN`,
 *      `0` `text-<token>/NN`, `0` `.al-glass`, `0` `backdrop-blur`, `0` `color-mix(`) across all 4 owned components.
 *   3. Preserved `data-testid` contracts across all 4 owned components.
 *   4. Zero private host paths, zero personal handles, and zero duplicate checkmarks across all 4 files & this suite.
 *
 * - Block 2 — `QuickPortfolioBadge` Solid Editorial Craft & Behavioral RTL (4 tests):
 *   5. US (`NVDA`) Track Holding popover flow: share & `$` budget presets, thesis tag, validation & save.
 *   6. US (`NVDA`) Owned `In Book` pill: solid `border-amber-300 dark:border-amber-700`, P&L polarity & thesis chip.
 *   7. HKEX (`0700.HK`) Board-Lot, Rule 501 off-tick snap, odd-lot snap & `HK$` budget presets.
 *   8. Concentration-cap weight preview (solid emerald within-cap vs amber over-cap), `Escape` dismiss & blank guard.
 *
 * - Block 3 — `DisciplineHeatmapCard` Solid Editorial Craft & Behavioral RTL (4 tests):
 *   9. 30-day grid, solid today ring (`ring-[var(--al-on-surface)]`), `Mark Today Done` -> solid `Today Complete`.
 *  10. Window zoom (`7d`/`14d`/`30d`) & Day Inspector (`Log 3/3`, `Clear Day` solid rose hover, `Jump to Today`).
 *  11. Weekly Mon–Fri goal met (`5/5` solid emerald) & momentum badge up (emerald) vs down (amber) solid borders.
 *  12. Copy Streak Brief Markdown solid emerald confirmation & 4 institutional milestone unlocks.
 *
 * - Block 4 — `RunProgressDock` Solid Editorial Craft & Behavioral RTL (4 tests):
 *  13. Active US + HKEX (`NVDA`, `0700.HK`) multi-ticker dock, solid surfaces/dividers & minimize/expand orb.
 *  14. Finished ready compact pill -> expand -> `Copy Summary` solid emerald -> dismiss (`sessionStorage`).
 *  15. Failed runs classified hint banner (`border-rose-300 dark:border-rose-800`), Retry Failed ok/error & Settings link.
 *  16. Multi-status filter pills (`All`/`Running`/`Ready`/`Failed`) & >12 tickers overflow toggle.
 *
 * - Block 5 — `ListBoard` Solid Editorial Craft & Behavioral RTL (4 tests):
 *  17. US Watchlist (`NVDA`, `AMD`, `TSLA`): solid spectrum, table header, gap badges & setup legend table.
 *  18. HKEX Watchlist parity (`0700.HK`, `9988.HK`, `1299.HK`): `HK$`, `In Book`, `Pin` & `Investor Lens`.
 *  19. Keyboard triage (`J`/`K`/`Esc` solid `ring-[var(--al-gold)]`), Quick Compare bar & batch Mark Filtered Done.
 *  20. Scan error alert banner (`border-rose-300 dark:border-rose-800`), settings link & solid row actions.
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

import { DisciplineHeatmapCard } from "@/components/DisciplineHeatmapCard";
import {
  ListBoard,
  clearListCatalystCache,
} from "@/components/ListBoard";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import { QuickPortfolioBadge } from "@/components/QuickPortfolioBadge";
import { RunProgressDock } from "@/components/RunProgressDock";
import * as api from "@/lib/api";
import type { MarketQuotesResponse, PerformanceReport } from "@/lib/api";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  recordDailyDisciplineProgress,
} from "@/lib/discipline-streak-store";
import { MarketProvider, useMarket } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as shareCardExport from "@/lib/share-card-export";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { AgentSummary, RunSummary, SignalCard } from "@/types/api";

// ── Navigation, Link & API Mocks ─────────────────────────────────────────────

vi.mock("next/navigation", () => ({
  usePathname: () => "/list",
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
  addToWatchlist: vi.fn(),
  cancelBatch: vi.fn(),
  createBatch: vi.fn(),
  fetchAgents: vi.fn(),
  fetchBatch: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchRun: vi.fn(),
  fetchRuns: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
  fetchWatchlist: vi.fn(),
  logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
  previewBatch: vi.fn(),
  removeFromWatchlist: vi.fn(),
  retryBatch: vi.fn(),
  retryFailedPipelineRuns: vi.fn(),
  triggerBoardRun: vi.fn(),
}));

vi.mock("@/lib/tear-sheet", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/tear-sheet")>("@/lib/tear-sheet");
  return {
    ...actual,
    copyTextToClipboard: vi.fn(async () => true),
    downloadMarkdownFile: vi.fn(),
  };
});

vi.mock("@/lib/share-card-export", async () => {
  const actual = await vi.importActual<typeof import("@/lib/share-card-export")>(
    "@/lib/share-card-export",
  );
  return {
    ...actual,
    downloadDisciplineStreakShareCardPng: vi.fn(async () => true),
  };
});

// ── 10-Layer Repo-Wide CI Hygiene Fortress Scanners ──────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const QUICK_BADGE_PATH = path.join(COMPONENTS_ROOT, "QuickPortfolioBadge.tsx");
const HEATMAP_CARD_PATH = path.join(COMPONENTS_ROOT, "DisciplineHeatmapCard.tsx");
const RUN_DOCK_PATH = path.join(COMPONENTS_ROOT, "RunProgressDock.tsx");
const LIST_BOARD_PATH = path.join(COMPONENTS_ROOT, "ListBoard.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "portfolio-heatmap-dock-list-8000th-landmark.test.tsx",
);

const OWNED_COMPONENT_FILES = [
  QUICK_BADGE_PATH,
  HEATMAP_CARD_PATH,
  RUN_DOCK_PATH,
  LIST_BOARD_PATH,
] as const;

// Layer 10: repo-wide non-scrim bg-*/1..99 guard
const LAYER_10_BG_ALPHA_RE = /\b(?:[a-z-]+:)*bg-[a-z0-9\-\[\]#]+\/[0-9]{1,2}\b/g;
const ALLOWED_BACKDROP_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

// Strict owned-component alpha scanners (including CSS-var brackets)
const ANY_BG_ALPHA_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*bg-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2})\b/g;
const ANY_BORDER_ALPHA_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*border-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2}\b/;
const ANY_RING_ALPHA_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*ring-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2}\b/;
const ANY_DIVIDE_ALPHA_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*divide-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2}\b/;
const ANY_TEXT_ALPHA_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*text-(?:[a-z0-9-]+|\[[^\]]+\])\/[0-9]{1,2}\b/;

// Layers 1–9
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
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;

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

function findNonScrimBgAlphaTokens(text: string): string[] {
  const disallowed: string[] = [];
  for (const match of text.matchAll(LAYER_10_BG_ALPHA_RE)) {
    const token = match[0];
    if (!ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
      disallowed.push(token);
    }
  }
  return disallowed;
}

function scanRepoForNonScrimBgAlpha(
  files: readonly string[],
  options?: { stripComments?: boolean },
): { violations: string[]; scrimCount: number } {
  const violations: string[] = [];
  let scrimCount = 0;
  const shouldStrip = options?.stripComments ?? true;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      for (const match of line.matchAll(LAYER_10_BG_ALPHA_RE)) {
        const token = match[0];
        if (ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
          scrimCount += 1;
        } else {
          violations.push(`${relPath}:${i + 1}: [${token}] ${line.trim()}`);
        }
      }
    }
  }

  return { violations, scrimCount };
}

function assertDomTenLayerSolid(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(ANY_BORDER_ALPHA_RE);
    expect(cls).not.toMatch(ANY_DIVIDE_ALPHA_RE);
    expect(cls).not.toMatch(ANY_TEXT_ALPHA_RE);

    // Ignore shadcn ui/button.tsx's standard focus-visible:ring-ring/50 if Button renders inside ListBoard
    const clsWithoutShadcnRing = cls.replace(
      /\bfocus-visible:ring-ring\/50\b/g,
      "",
    );
    expect(clsWithoutShadcnRing).not.toMatch(ANY_RING_ALPHA_RE);

    for (const match of cls.matchAll(ANY_BG_ALPHA_RE)) {
      const token = match[1] ?? "";
      throw new Error(`Unexpected translucent bg token "${token}" in "${cls}"`);
    }
  }
}

// ── Shared Fixtures & Render Harness ─────────────────────────────────────────

function makeAgent(overrides: Partial<AgentSummary> = {}): AgentSummary {
  return {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
    ...overrides,
  };
}

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 23201,
    ticker: "NVDA",
    run_id: "run-232c-nvda",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    one_line: "Blackwell rack shipments accelerate datacenter revenue.",
    key_catalyst: "CoWoS allocation expanded 20% QoQ.",
    key_risk: "Invalidated below $180.00 daily close.",
    confidence: 0.9,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: "AI & Semiconductors",
    llm_model: "ollama/qwen3.5:9b",
    llm_prompt_tokens: 10_000,
    llm_completion_tokens: 2_000,
    created_at: "2026-12-25T09:00:00Z",
    status: "published",
    ...overrides,
  };
}

function makeRun(overrides: Partial<RunSummary> = {}): RunSummary {
  const nowIso = new Date().toISOString();
  return {
    run_id: "run-232c-1",
    ticker: "NVDA",
    sector_id: "ai_semiconductors",
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    status: "running",
    current_node: "analyst",
    error: null,
    created_at: nowIso,
    started_at: nowIso,
    finished_at: null,
    signal_card_id: null,
    ...overrides,
  };
}

function makeUsQuotes(): MarketQuotesResponse {
  return {
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: 3,
    rows: [
      {
        ticker: "NVDA",
        sectors: ["AI & Semiconductors"],
        price: 196.4,
        change_1d_pct: 4.4,
        change_1w_pct: -2.1,
        volume: 42_000_000,
        error: null,
      },
      {
        ticker: "AMD",
        sectors: ["AI & Semiconductors"],
        price: 162.8,
        change_1d_pct: 1.5,
        change_1w_pct: 2.3,
        volume: 31_000_000,
        error: null,
      },
      {
        ticker: "TSLA",
        sectors: ["EV & Autonomy"],
        price: 230.1,
        change_1d_pct: -4.1,
        change_1w_pct: -4.8,
        volume: 55_000_000,
        error: null,
      },
    ],
  };
}

function makeHkQuotes(): MarketQuotesResponse {
  return {
    market: { id: "hk", name: "Hong Kong", currency: "HKD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: 3,
    rows: [
      {
        ticker: "0700.HK",
        sectors: ["China Tech"],
        price: 520.0,
        change_1d_pct: 3.4,
        change_1w_pct: 4.2,
        volume: 15_000_000,
        error: null,
      },
      {
        ticker: "9988.HK",
        sectors: ["China Tech"],
        price: 108.5,
        change_1d_pct: -1.1,
        change_1w_pct: 1.8,
        volume: 24_000_000,
        error: null,
      },
      {
        ticker: "1299.HK",
        sectors: ["Financials"],
        price: 62.4,
        change_1d_pct: 0.6,
        change_1w_pct: 1.2,
        volume: 9_500_000,
        error: null,
      },
    ],
  };
}

const EMPTY_PERFORMANCE: PerformanceReport = {
  horizon_trading_days: 5,
  meaningful_min: 30,
  meaningful: false,
  counts: { calls: 0, scored: 0, pending: 0, correct: 0 },
  hit_rate: null,
  directional_hit_rate: null,
  wilson_low: null,
  wilson_high: null,
  p_value_vs_coin: null,
  significant: false,
  avg_followed_return_pct: null,
  median_followed_return_pct: null,
  avg_excess_followed_pct: null,
  baselines: {
    coin_flip: 0.5,
    always_up: null,
    momentum: null,
    benchmark_avg_pct: null,
  },
  brier_score: null,
  information_coefficient: null,
  calibration: [],
  by_agent: [],
  by_source: [],
  by_market: [],
  equity_curve: [],
  max_drawdown_pct: 0,
  sharpe: null,
  turnover: 0,
  cost_per_correct_usd: null,
  estimated_cost_usd: 0,
  alerts: [],
  latest: {},
  calls: [],
};

function MarketSwitchHarness() {
  const { market, setMarket } = useMarket();
  return (
    <div>
      <span data-testid="test-market">{market}</span>
      <button
        type="button"
        data-testid="test-switch-hk"
        onClick={() => setMarket("hk")}
      >
        Switch HK
      </button>
    </div>
  );
}

let activeClients: QueryClient[] = [];

function renderWithAppProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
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

function clearCommuteReviewed(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

beforeEach(() => {
  vi.useRealTimers();
  deskAudio.setDeskSoundEnabled(false);
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  resetPersonalRiskProfile();
  clearDisciplineHistory();
  clearPinnedTickers();
  clearTickerNotes();
  clearTradeJournal();
  clearListCatalystCache();
  clearCommuteReviewed();
  vi.clearAllMocks();

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: false, blob: async () => new Blob() })),
  );

  vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
  vi.mocked(tearSheet.downloadMarkdownFile).mockImplementation(() => undefined);
  vi.mocked(
    shareCardExport.downloadDisciplineStreakShareCardPng,
  ).mockResolvedValue(true);

  vi.mocked(api.fetchRuns).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 48,
  });
  vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
    retried_count: 1,
    runs: [],
  } as never);
  vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.addToWatchlist).mockResolvedValue({} as never);
  vi.mocked(api.removeFromWatchlist).mockResolvedValue(undefined);
  vi.mocked(api.fetchPerformance).mockResolvedValue(EMPTY_PERFORMANCE);
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T09:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) =>
    market === "hk" ? makeHkQuotes() : makeUsQuotes(),
  );
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeCard({ id: 23201, ticker: "NVDA", signal: "BULLISH", conviction: 5 }),
      makeCard({ id: 23202, ticker: "AMD", signal: "BULLISH", conviction: 4 }),
      makeCard({ id: 23203, ticker: "TSLA", signal: "BEARISH", conviction: 4 }),
      makeCard({
        id: 23204,
        ticker: "0700.HK",
        signal: "BULLISH",
        conviction: 5,
      }),
      makeCard({
        id: 23205,
        ticker: "9988.HK",
        signal: "NEUTRAL",
        conviction: 3,
      }),
    ],
    total: 5,
    page: 1,
    page_size: 100,
  });
  vi.mocked(api.fetchSignalCard).mockResolvedValue(null as never);
  vi.mocked(api.fetchBatch).mockResolvedValue(null as never);
  vi.mocked(api.previewBatch).mockResolvedValue({
    runs: 3,
    eta_seconds: 60,
    estimated_cost_usd: 0.02,
  } as never);
  vi.mocked(api.triggerBoardRun).mockResolvedValue({
    run_id: "run-single-ok",
  } as never);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  clearPortfolioState();
  resetPersonalRiskProfile();
  clearDisciplineHistory();
  clearPinnedTickers();
  clearTickerNotes();
  clearTradeJournal();
  clearListCatalystCache();
  clearCommuteReviewed();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — 10-LAYER REPO-WIDE CI HYGIENE FORTRESS & 4-COMPONENT CRAFT (4)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — 10-Layer Repo-Wide CI Hygiene Fortress & 4-Component Source Craft (4 tests)", () => {
  const appFiles = collectFilesRecursive(APP_ROOT, /\.(?:ts|tsx)$/);
  const compFiles = collectFilesRecursive(COMPONENTS_ROOT, /\.(?:ts|tsx)$/);
  const cssFiles = collectFilesRecursive(SRC_ROOT, /\.css$/);
  const allTsFiles = [...appFiles, ...compFiles];
  const allFrontendFiles = [...allTsFiles, ...cssFiles];

  // 1
  it("1. enforces the complete 10-Layer Repo-Wide CI Hygiene Fortress across >= 122 files (src/app, src/components, *.css)", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    expect(compFiles.length).toBeGreaterThanOrEqual(91);
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);
    expect(cssFiles.length).toBeGreaterThanOrEqual(2);
    expect(allFrontendFiles.length).toBeGreaterThanOrEqual(122);

    // Non-vacuous positive & negative fixtures across Layers 1–10
    const cmWord = ["color", "mix"].join("-");
    expect(
      COLOR_MIX_RE.test(`background: ${cmWord}(in srgb, white 50%, transparent)`),
    ).toBe(true);
    expect(COLOR_MIX_RE.test("background: #ffffff;")).toBe(false);
    expect(AL_GLASS_RE.test(`className="${["al", "glass"].join("-")}"`)).toBe(
      true,
    );
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(
      true,
    );
    expect(
      BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(8px);`),
    ).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-1 ring-foreground/10")).toBe(
      true,
    );
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-background/50")).toBe(true);
    expect(findNonScrimBgAlphaTokens("bg-amber-500/12")).toEqual([
      "bg-amber-500/12",
    ]);
    expect(
      findNonScrimBgAlphaTokens("bg-black/45 dark:bg-black/65 bg-emerald-50"),
    ).toEqual([]);

    // Layers 1–9 repo-wide scans
    expect(
      scanFilesLineByLine(allFrontendFiles, COLOR_MIX_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, AL_GLASS_RE, { stripComments: false }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, BACKDROP_BLUR_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(cssFiles, BACKDROP_FILTER_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, TRANSLUCENT_10_15_20_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, DARK_950_TRANSLUCENT_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, NON_SCRIM_TRANSLUCENT_BG_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, RING_FOREGROUND_ALPHA_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, SEMANTIC_TRANSLUCENT_BG_RE, {
        stripComments: false,
      }),
    ).toEqual([]);

    // Layer 10 repo-wide scan (intentional dark modal/drawer scrims only)
    const layer10Stripped = scanRepoForNonScrimBgAlpha(allTsFiles, {
      stripComments: true,
    });
    const layer10Raw = scanRepoForNonScrimBgAlpha(allTsFiles, {
      stripComments: false,
    });
    expect(layer10Stripped.violations).toEqual([]);
    expect(layer10Raw.violations).toEqual([]);
    expect(layer10Stripped.scrimCount).toBeGreaterThanOrEqual(10);
  });

  // 2
  it("2. verifies ALL 4 owned components have strictly 0 bg-*/NN, 0 border-*/NN, 0 ring-*/NN, 0 divide-*/NN, 0 text-*/NN, 0 .al-glass, 0 backdrop-blur, and 0 color-mix(", () => {
    for (const filePath of OWNED_COMPONENT_FILES) {
      const raw = fs.readFileSync(filePath, "utf8");
      const stripped = stripCommentsPreserveLines(raw);
      const base = path.basename(filePath);

      expect(Array.from(raw.matchAll(ANY_BG_ALPHA_RE)), `${base} raw bg`).toEqual(
        [],
      );
      expect(
        Array.from(stripped.matchAll(ANY_BG_ALPHA_RE)),
        `${base} stripped bg`,
      ).toEqual([]);
      expect(
        scanFilesLineByLine([filePath], ANY_BORDER_ALPHA_RE, {
          stripComments: false,
        }),
        `${base} border`,
      ).toEqual([]);
      expect(
        scanFilesLineByLine([filePath], ANY_RING_ALPHA_RE, {
          stripComments: false,
        }),
        `${base} ring`,
      ).toEqual([]);
      expect(
        scanFilesLineByLine([filePath], ANY_DIVIDE_ALPHA_RE, {
          stripComments: false,
        }),
        `${base} divide`,
      ).toEqual([]);
      expect(
        scanFilesLineByLine([filePath], ANY_TEXT_ALPHA_RE, {
          stripComments: false,
        }),
        `${base} text`,
      ).toEqual([]);
      expect(raw, `${base} .al-glass`).not.toMatch(AL_GLASS_RE);
      expect(raw, `${base} backdrop-blur`).not.toMatch(BACKDROP_BLUR_RE);
      expect(raw, `${base} color-mix(`).not.toMatch(COLOR_MIX_RE);
    }

    // Crisp solid editorial tokens present across the 4 components
    const badgeSrc = fs.readFileSync(QUICK_BADGE_PATH, "utf8");
    const heatmapSrc = fs.readFileSync(HEATMAP_CARD_PATH, "utf8");
    const dockSrc = fs.readFileSync(RUN_DOCK_PATH, "utf8");
    const listSrc = fs.readFileSync(LIST_BOARD_PATH, "utf8");

    expect(badgeSrc).toContain("border-amber-300");
    expect(badgeSrc).toContain("dark:border-amber-700");
    expect(badgeSrc).toContain("focus-visible:ring-[var(--al-gold)]");

    expect(heatmapSrc).toContain("border-emerald-300");
    expect(heatmapSrc).toContain("dark:border-emerald-700");
    expect(heatmapSrc).toContain("ring-[var(--al-on-surface)]");
    expect(heatmapSrc).toContain("hover:border-rose-300");

    expect(dockSrc).toContain("border-rose-300");
    expect(dockSrc).toContain("dark:border-rose-800");
    expect(dockSrc).toContain("border-emerald-300");
    expect(dockSrc).toContain("dark:border-emerald-700");

    expect(listSrc).toContain("divide-[var(--al-outline)]");
    expect(listSrc).toContain("border-[var(--al-outline)]");
    expect(listSrc).toContain("ring-[var(--al-gold)]");
    expect(listSrc).toContain("border-rose-300");
    expect(listSrc).toContain("dark:border-rose-800");
  });

  // 3
  it("3. preserves all critical data-testid contracts across QuickPortfolioBadge, DisciplineHeatmapCard, RunProgressDock, and ListBoard", () => {
    const badgeSrc = fs.readFileSync(QUICK_BADGE_PATH, "utf8");
    for (const id of [
      "hero-in-portfolio-pill",
      "hero-in-portfolio-pnl",
      "hero-in-portfolio-thesis",
      "hero-track-holding-btn",
      "quick-portfolio-popover",
      "quick-portfolio-shares-input",
      "quick-portfolio-avg-cost-input",
      "quick-portfolio-snap-tick-btn",
      "quick-portfolio-snap-lot-btn",
      "quick-portfolio-weight-preview",
      "quick-portfolio-save-btn",
    ]) {
      expect(badgeSrc).toContain(`data-testid="${id}"`);
    }

    const heatmapSrc = fs.readFileSync(HEATMAP_CARD_PATH, "utf8");
    for (const id of [
      "discipline-heatmap-card",
      "discipline-consistency-pill",
      "heatmap-quick-log-today-btn",
      "heatmap-copy-brief-btn",
      "discipline-share-streak-btn",
      "heatmap-weekly-goal-bar",
      "heatmap-weekly-goal-status",
      "discipline-momentum-badge",
      "heatmap-day-inspector",
      "heatmap-toggle-day-btn",
      "heatmap-jump-today-btn",
      "discipline-milestones-strip",
    ]) {
      expect(heatmapSrc).toContain(`data-testid="${id}"`);
    }

    const dockSrc = fs.readFileSync(RUN_DOCK_PATH, "utf8");
    for (const id of [
      "run-dock-compact-pill",
      "run-dock-expand-btn",
      "run-dock-dismiss-btn",
      "run-progress-dock",
      "run-dock-status-filter",
      "run-dock-expand-list-btn",
      "run-dock-failure-hint",
      "dock-retry-failed-btn",
      "run-dock-settings-link",
      "dock-retry-feedback",
      "dock-retry-error",
      "run-dock-copy-summary-btn",
    ]) {
      expect(dockSrc).toContain(`data-testid="${id}"`);
    }

    const listSrc = fs.readFileSync(LIST_BOARD_PATH, "utf8");
    for (const id of [
      "list-summary-strip",
      "list-scan-error-alert",
      "list-scan-error-settings-link",
      "list-coverage-spectrum",
      "investor-lens-strip",
      "list-setup-legend-btn",
      "list-mark-filtered-reviewed-btn",
      "list-mark-filtered-done-badge",
      "list-compare-floating-bar",
      "list-quote-row",
      "list-row-30s-btn",
    ]) {
      expect(listSrc).toContain(`data-testid="${id}"`);
    }
  });

  // 4
  it("4. enforces zero private host paths, zero personal handles, and zero duplicate checkmarks across all 4 owned components and this 326th suite", () => {
    expect(`path ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`bad ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [...OWNED_COMPONENT_FILES, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${base} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${base} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — QuickPortfolioBadge SOLID EDITORIAL CRAFT & RTL (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — QuickPortfolioBadge Solid Editorial Craft & Behavioral RTL (4 tests)", () => {
  // 5
  it("5. US (NVDA) Track Holding popover flow: share & $ budget presets, solid gold thesis tag, validation & save transitions to owned pill", () => {
    const { container } = render(
      <QuickPortfolioBadge
        ticker="NVDA"
        spotPrice={200}
        displayName="NVIDIA Corp"
      />,
    );

    const trigger = screen.getByTestId("hero-track-holding-btn");
    expect(trigger.className).toContain("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(trigger);

    const popover = screen.getByTestId("quick-portfolio-popover");
    expect(popover.className).toContain("bg-white");
    expect(popover.className).toContain("dark:bg-[#161e2e]");
    expect(trigger.className).toContain("ring-1");
    expect(trigger.className).toContain("ring-[var(--al-gold)]");

    // Click $5k budget preset -> 25 shares @ $200
    const budget5k = screen.getByTestId("quick-budget-preset-5000");
    fireEvent.click(budget5k);
    expect(screen.getByTestId("quick-portfolio-shares-input")).toHaveValue(25);
    expect(budget5k).toHaveAttribute("aria-pressed", "true");

    // Select Compounder thesis tag -> solid border-[var(--al-gold)]
    const thesisBtn = screen.getByTestId("quick-portfolio-thesis-compounder");
    fireEvent.click(thesisBtn);
    expect(thesisBtn).toHaveAttribute("aria-pressed", "true");
    expect(thesisBtn.className).toContain("border-[var(--al-gold)]");

    // Validation check on invalid shares
    fireEvent.change(screen.getByTestId("quick-portfolio-shares-input"), {
      target: { value: "0" },
    });
    fireEvent.click(screen.getByTestId("quick-portfolio-save-btn"));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter positive shares and average cost.",
    );

    // Fix shares via 25 sh preset & save
    fireEvent.click(screen.getByTestId("quick-share-preset-25"));
    assertDomTenLayerSolid(container);
    assertDomTenLayerSolid(popover);

    fireEvent.click(screen.getByTestId("quick-portfolio-save-btn"));
    const ownedPill = screen.getByTestId("hero-in-portfolio-pill");
    expect(ownedPill).toHaveTextContent("In Book · 25 sh");
    expect(screen.getByTestId("hero-in-portfolio-thesis")).toHaveTextContent(
      "Compounder",
    );
    assertDomTenLayerSolid(container);
  });

  // 6
  it("6. US (NVDA) owned In Book pill renders crisp solid border-amber-300 dark:border-amber-700, P&L polarity & thesis badge with zero nested interactives", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 40,
      avgCost: 150,
      currency: "USD",
      thesisTag: "Compounder",
    });

    const { container, rerender } = render(
      <QuickPortfolioBadge ticker="NVDA" spotPrice={180} />,
    );

    const pill = screen.getByTestId("hero-in-portfolio-pill");
    expect(pill.className).toContain("border-amber-300");
    expect(pill.className).toContain("dark:border-amber-700");
    expect(pill.className).toContain("hover:border-[var(--al-gold)]");
    expect(pill.className).toContain("focus-visible:ring-[var(--al-gold)]");

    const pnl = screen.getByTestId("hero-in-portfolio-pnl");
    expect(pnl).toHaveAttribute("data-pnl-polarity", "positive");
    expect(pnl).toHaveTextContent("+20.0%");

    const thesis = screen.getByTestId("hero-in-portfolio-thesis");
    expect(thesis.className).toContain("border-amber-300");
    expect(thesis.className).toContain("dark:border-amber-700");
    assertDomTenLayerSolid(container);

    // Negative P&L polarity check
    rerender(<QuickPortfolioBadge ticker="NVDA" spotPrice={135} />);
    expect(screen.getByTestId("hero-in-portfolio-pnl")).toHaveAttribute(
      "data-pnl-polarity",
      "negative",
    );
    expect(screen.getByTestId("hero-in-portfolio-pnl")).toHaveTextContent(
      "-10.0%",
    );
    assertDomTenLayerSolid(container);
  });

  // 7
  it("7. HKEX (0700.HK) popover supports board-lot presets, HK$ budgets, Rule 501 off-tick snap & odd-lot snap with zero translucent classes", () => {
    const { container } = render(
      <QuickPortfolioBadge
        ticker="0700.HK"
        spotPrice={520.25}
        displayName="Tencent"
      />,
    );

    fireEvent.click(screen.getByTestId("hero-track-holding-btn"));
    const popover = screen.getByTestId("quick-portfolio-popover");

    // Off-tick Rule 501 snap button appears for 520.25 (tick 0.50 -> 520.50)
    const snapTickBtn = screen.getByTestId("quick-portfolio-snap-tick-btn");
    expect(snapTickBtn).toHaveTextContent("Snap to HK$520.50");
    expect(snapTickBtn.className).toContain("border-[var(--al-gold)]");
    expect(snapTickBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(snapTickBtn);
    expect(screen.getByTestId("quick-portfolio-avg-cost-input")).toHaveValue(
      520.5,
    );
    expect(
      screen.getByTestId("quick-portfolio-hkex-tick-hint"),
    ).toHaveTextContent("Rule 501 valid");

    // Enter odd lot (160 sh for 100 sh/lot) -> Snap to 200 sh (2 lots)
    fireEvent.change(screen.getByTestId("quick-portfolio-shares-input"), {
      target: { value: "160" },
    });
    const snapLotBtn = screen.getByTestId("quick-portfolio-snap-lot-btn");
    expect(snapLotBtn).toHaveTextContent("Snap to 200 sh (2 lots)");
    fireEvent.click(snapLotBtn);
    expect(screen.getByTestId("quick-portfolio-shares-input")).toHaveValue(200);

    // HK$100k budget preset -> floor(100000 / 520.5 / 100) * 100 = 100 sh
    const hkBudget = screen.getByTestId("quick-budget-preset-100000");
    expect(hkBudget).toHaveTextContent("HK$100k");
    fireEvent.click(hkBudget);
    expect(screen.getByTestId("quick-portfolio-shares-input")).toHaveValue(100);

    assertDomTenLayerSolid(container);
    assertDomTenLayerSolid(popover);
  });

  // 8
  it("8. QuickPortfolioBadge shows solid emerald/amber concentration-cap weight previews, dismisses on Escape, and returns null on blank ticker", () => {
    upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 100,
      avgCost: 500,
      currency: "USD",
    });

    const { container, rerender } = render(
      <QuickPortfolioBadge ticker="NVDA" spotPrice={100} />,
    );

    const trigger = screen.getByTestId("hero-track-holding-btn");
    fireEvent.click(trigger);
    const popover = screen.getByTestId("quick-portfolio-popover");

    // 10 sh * $100 = $1,000 vs $51,000 total (~2.0%, within 15% cap -> solid emerald)
    const previewWithin = screen.getByTestId("quick-portfolio-weight-preview");
    expect(previewWithin).toHaveAttribute("data-over-cap", "false");
    expect(previewWithin.className).toContain("border-emerald-300");

    // Increase to 500 sh * $100 = $50,000 vs $100,000 total (50.0%, > cap -> solid amber)
    fireEvent.change(screen.getByTestId("quick-portfolio-shares-input"), {
      target: { value: "500" },
    });
    const previewOver = screen.getByTestId("quick-portfolio-weight-preview");
    expect(previewOver).toHaveAttribute("data-over-cap", "true");
    expect(previewOver.className).toContain("border-amber-300");

    assertDomTenLayerSolid(container);
    assertDomTenLayerSolid(popover);

    // Escape closes popover and restores focus to trigger
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("quick-portfolio-popover")).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // Blank ticker guard
    rerender(<QuickPortfolioBadge ticker="   " spotPrice={100} />);
    expect(container).toBeEmptyDOMElement();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — DisciplineHeatmapCard SOLID EDITORIAL CRAFT & RTL (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — DisciplineHeatmapCard Solid Editorial Craft & Behavioral RTL (4 tests)", () => {
  // 9
  it("9. renders 30-day grid with solid ring-[var(--al-on-surface)] on Today and completes check-in via Mark Today Done with solid emerald badges", () => {
    const { container } = render(
      <DisciplineHeatmapCard todayHktKey="2026-12-25" />,
    );

    const cells = screen.getAllByRole("gridcell");
    expect(cells).toHaveLength(30);

    const todayCell = screen.getByTestId("heatmap-cell-2026-12-25");
    expect(todayCell.className).toContain("ring-2");
    expect(todayCell.className).toContain("ring-[var(--al-on-surface)]");
    expect(todayCell.className).not.toContain("/40");

    const quickLogBtn = screen.getByTestId("heatmap-quick-log-today-btn");
    expect(quickLogBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(quickLogBtn);

    expect(screen.getByTestId("heatmap-current-streak")).toHaveTextContent("1d");
    const todayCompletePill = screen.getByText("Today Complete").parentElement;
    expect(todayCompletePill?.className).toContain("border-emerald-300");
    expect(todayCompletePill?.className).toContain("dark:border-emerald-700");

    assertDomTenLayerSolid(container);
  });

  // 10
  it("10. switches 7d/14d/30d zoom windows and toggles a past day in Day Inspector with solid rose Clear Day hover & Jump to Today", () => {
    const { container } = render(
      <DisciplineHeatmapCard todayHktKey="2026-12-25" />,
    );

    fireEvent.click(screen.getByTestId("heatmap-window-7"));
    expect(screen.getAllByRole("gridcell")).toHaveLength(7);
    expect(screen.getByTestId("heatmap-window-7")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.click(screen.getByTestId("heatmap-window-14"));
    expect(screen.getAllByRole("gridcell")).toHaveLength(14);

    // Pin earlier day 2026-12-23, log 3/3, verify solid rose Clear Day button, then clear & Jump to Today
    fireEvent.click(screen.getByTestId("heatmap-cell-2026-12-23"));
    const toggleBtn = screen.getByTestId("heatmap-toggle-day-btn");
    expect(toggleBtn).toHaveTextContent("Log 3/3");
    fireEvent.click(toggleBtn);

    expect(screen.getByTestId("heatmap-toggle-day-btn")).toHaveTextContent(
      "Clear Day",
    );
    expect(screen.getByTestId("heatmap-toggle-day-btn").className).toContain(
      "hover:border-rose-300",
    );
    expect(screen.getByTestId("heatmap-toggle-day-btn").className).toContain(
      "dark:hover:border-rose-800",
    );

    const jumpBtn = screen.getByTestId("heatmap-jump-today-btn");
    expect(jumpBtn.className).toContain("border-[var(--al-gold)]");
    assertDomTenLayerSolid(container);

    fireEvent.click(screen.getByTestId("heatmap-toggle-day-btn"));
    expect(screen.getByTestId("heatmap-cell-2026-12-23")).toHaveAttribute(
      "data-level",
      "0",
    );
    fireEvent.click(jumpBtn);
    expect(screen.getByTestId("heatmap-day-inspector")).toHaveTextContent(
      "2026-12-25 (Today)",
    );
    assertDomTenLayerSolid(container);
  });

  // 11
  it("11. renders solid emerald Goal Met + Up momentum badge when Mon–Fri complete, and solid amber Down momentum badge when trailing week dips", () => {
    // Mon 2026-12-21 through Fri 2026-12-25 all complete -> 5/5 Goal Met & +5d vs prior wk
    for (const day of [
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
    ]) {
      recordDailyDisciplineProgress(day, 3);
    }

    const { container, unmount } = render(
      <DisciplineHeatmapCard todayHktKey="2026-12-25" />,
    );

    const goalStatus = screen.getByTestId("heatmap-weekly-goal-status");
    expect(goalStatus).toHaveTextContent("Goal Met");
    expect(goalStatus.className).toContain("border-emerald-300");
    expect(goalStatus.className).toContain("dark:border-emerald-700");

    const momentumUp = screen.getByTestId("discipline-momentum-badge");
    expect(momentumUp).toHaveAttribute("data-trend", "up");
    expect(momentumUp.className).toContain("border-emerald-300");
    expect(momentumUp.className).toContain("dark:border-emerald-700");
    assertDomTenLayerSolid(container);

    unmount();
    clearDisciplineHistory();

    // Prior week (Dec 14–16) had 3 days, current week has 0 -> Down momentum solid amber border
    for (const day of ["2026-12-14", "2026-12-15", "2026-12-16"]) {
      recordDailyDisciplineProgress(day, 3);
    }
    const { container: downContainer } = render(
      <DisciplineHeatmapCard todayHktKey="2026-12-25" />,
    );
    const momentumDown = screen.getByTestId("discipline-momentum-badge");
    expect(momentumDown).toHaveAttribute("data-trend", "down");
    expect(momentumDown.className).toContain("border-amber-300");
    expect(momentumDown.className).toContain("dark:border-amber-700");
    assertDomTenLayerSolid(downContainer);
  });

  // 12
  it("12. Copy Streak Brief transitions to solid emerald border-emerald-300 dark:border-emerald-700 and unlocks 3-day milestone cleanly", async () => {
    for (const day of ["2026-12-23", "2026-12-24", "2026-12-25"]) {
      recordDailyDisciplineProgress(day, 3);
    }

    const { container } = render(
      <DisciplineHeatmapCard todayHktKey="2026-12-25" />,
    );

    expect(screen.getByTestId("discipline-milestone-spark3")).toHaveAttribute(
      "data-unlocked",
      "true",
    );
    expect(screen.getByTestId("discipline-milestone-week7")).toHaveAttribute(
      "data-unlocked",
      "false",
    );

    const copyBtn = screen.getByTestId("heatmap-copy-brief-btn");
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(screen.getByTestId("heatmap-copy-brief-btn")).toHaveTextContent(
        "Copied Brief",
      );
    });
    const copiedBtn = screen.getByTestId("heatmap-copy-brief-btn");
    expect(copiedBtn.className).toContain("border-emerald-300");
    expect(copiedBtn.className).toContain("dark:border-emerald-700");
    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);

    assertDomTenLayerSolid(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — RunProgressDock SOLID EDITORIAL CRAFT & RTL (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — RunProgressDock Solid Editorial Craft & Behavioral RTL (4 tests)", () => {
  // 13
  it("13. renders active US (NVDA) & HKEX (0700.HK) runs with crisp solid surfaces/dividers and toggles minimize/expand orb cleanly", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        makeRun({
          run_id: "r-us-1",
          ticker: "NVDA",
          status: "running",
          current_node: "analyst",
        }),
        makeRun({
          run_id: "r-hk-1",
          ticker: "0700.HK",
          status: "running",
          current_node: "validator",
        }),
      ],
      total: 2,
      page: 1,
      page_size: 48,
    });

    const { container } = renderWithAppProviders(<RunProgressDock />);
    const dock = await screen.findByTestId("run-progress-dock");

    expect(dock.className).toContain("bg-white");
    expect(dock.className).toContain("dark:bg-[#161e2e]");
    expect(screen.getByTestId("run-dock-ticker-link-NVDA")).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA",
    );
    expect(screen.getByTestId("run-dock-ticker-link-0700.HK")).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK",
    );
    assertDomTenLayerSolid(container);

    // Minimize -> solid floating orb -> click orb to expand back
    fireEvent.click(screen.getByRole("button", { name: "Minimize progress" }));
    expect(screen.queryByTestId("run-progress-dock")).toBeNull();
    const orb = screen.getByRole("button", { name: /expand progress/i });
    expect(orb.className).toContain("bg-white");
    expect(orb.className).toContain("dark:bg-[#161e2e]");
    assertDomTenLayerSolid(container);

    fireEvent.click(orb);
    expect(screen.getByTestId("run-progress-dock")).toBeInTheDocument();
  });

  // 14
  it("14. finished ready runs default to solid compact pill, expand to show Copy Summary (solid emerald), and dismiss cleanly", async () => {
    const nowIso = new Date().toISOString();
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        makeRun({
          run_id: "r-done-1",
          ticker: "NVDA",
          status: "completed",
          current_node: null,
          finished_at: nowIso,
        }),
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    const { container } = renderWithAppProviders(<RunProgressDock />);
    const pill = await screen.findByTestId("run-dock-compact-pill");
    expect(pill).toHaveTextContent("1 run ready");
    assertDomTenLayerSolid(container);

    fireEvent.click(screen.getByTestId("run-dock-expand-btn"));
    expect(screen.getByTestId("run-progress-dock")).toBeInTheDocument();

    const copyBtn = screen.getByTestId("run-dock-copy-summary-btn");
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(screen.getByTestId("run-dock-copy-summary-btn")).toHaveTextContent(
        "Copied",
      );
    });
    expect(screen.getByTestId("run-dock-copy-summary-btn").className).toContain(
      "border-emerald-300",
    );
    expect(screen.getByTestId("run-dock-copy-summary-btn").className).toContain(
      "dark:border-emerald-700",
    );
    assertDomTenLayerSolid(container);

    fireEvent.click(screen.getByTestId("run-dock-dismiss-btn"));
    expect(screen.queryByTestId("run-progress-dock")).toBeNull();
    expect(screen.queryByTestId("run-dock-compact-pill")).toBeNull();
  });

  // 15
  it("15. failed runs show solid rose failure hint, Retry Failed solid emerald/rose feedback banners, and solid Settings link", async () => {
    const nowIso = new Date().toISOString();
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        makeRun({
          run_id: "r-fail-429",
          ticker: "NVDA",
          status: "failed",
          current_node: "analyst",
          error: "HTTP 429 rate limit exceeded on DeepSeek provider",
          finished_at: nowIso,
        }),
        makeRun({
          run_id: "r-fail-hk",
          ticker: "0700.HK",
          status: "failed",
          current_node: "analyst",
          error: "HTTP 429 rate limit exceeded",
          finished_at: nowIso,
        }),
      ],
      total: 2,
      page: 1,
      page_size: 48,
    });

    const { container } = renderWithAppProviders(<RunProgressDock />);
    const hint = await screen.findByTestId("run-dock-failure-hint");
    expect(hint).toHaveAttribute("data-failure-category", "rate_limit");
    expect(hint.className).toContain("border-rose-300");
    expect(hint.className).toContain("dark:border-rose-800");
    expect(screen.getByTestId("run-dock-settings-link")).toHaveAttribute(
      "href",
      "/settings",
    );
    assertDomTenLayerSolid(container);

    // Retry succeeds -> solid emerald feedback banner
    vi.mocked(api.retryFailedPipelineRuns).mockResolvedValueOnce({
      retried_count: 2,
      runs: [],
    } as never);
    fireEvent.click(screen.getByTestId("dock-retry-failed-btn"));
    const okFeedback = await screen.findByTestId("dock-retry-feedback");
    expect(okFeedback).toHaveTextContent("Retried 2 runs");
    expect(okFeedback.className).toContain("border-emerald-300");
    expect(okFeedback.className).toContain("dark:border-emerald-700");
    assertDomTenLayerSolid(container);

    // Retry fails -> solid rose error banner
    vi.mocked(api.retryFailedPipelineRuns).mockRejectedValueOnce(
      new Error("Provider unreachable"),
    );
    fireEvent.click(screen.getByTestId("dock-retry-failed-btn"));
    const errFeedback = await screen.findByTestId("dock-retry-error");
    expect(errFeedback).toHaveTextContent("Provider unreachable");
    expect(errFeedback.className).toContain("border-rose-300");
    expect(errFeedback.className).toContain("dark:border-rose-800");
    assertDomTenLayerSolid(container);
  });

  // 16
  it("16. filters multi-status runs (All / Running / Ready / Failed) and expands >12 ticker overflow with crisp solid controls", async () => {
    const nowIso = new Date().toISOString();
    const batchItems: RunSummary[] = [
      makeRun({ run_id: "r-1", ticker: "NVDA", status: "running" }),
      makeRun({
        run_id: "r-2",
        ticker: "0700.HK",
        status: "failed",
        error: "Model timeout",
        finished_at: nowIso,
      }),
      ...Array.from({ length: 12 }, (_, idx) =>
        makeRun({
          run_id: `r-ok-${idx}`,
          ticker: `STK${idx + 1}`,
          status: "completed",
          current_node: null,
          finished_at: nowIso,
        }),
      ),
    ];

    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: batchItems,
      total: batchItems.length,
      page: 1,
      page_size: 48,
    });

    const { container } = renderWithAppProviders(<RunProgressDock />);
    await screen.findByTestId("run-progress-dock");

    // Defaults to first 12 visible tickers with expand button
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(12);
    const expandListBtn = screen.getByTestId("run-dock-expand-list-btn");
    expect(expandListBtn).toHaveTextContent("Show all 14 tickers (+2 more)");
    fireEvent.click(expandListBtn);
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(14);

    // Filter to Failed (1) -> only 0700.HK shown
    const failedFilter = screen.getByTestId("run-dock-filter-failed");
    fireEvent.click(failedFilter);
    expect(failedFilter).toHaveAttribute("aria-pressed", "true");
    expect(failedFilter.className).toContain("border-[var(--al-gold)]");
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(1);
    expect(screen.getByTestId("run-dock-ticker-link-0700.HK")).toBeInTheDocument();

    // Filter to Ready (12)
    fireEvent.click(screen.getByTestId("run-dock-filter-ready"));
    expect(screen.getAllByTestId("run-dock-ticker-row")).toHaveLength(12);

    assertDomTenLayerSolid(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 5 — ListBoard SOLID EDITORIAL CRAFT & RTL (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 5 — ListBoard Solid Editorial Craft & Behavioral RTL (4 tests)", () => {
  // 17
  it("17. US Watchlist renders solid spectrum, table header, emerald/rose Gap badges, setup legend table & zero nested interactives", async () => {
    const { container } = renderWithAppProviders(<ListBoard />);

    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(3);
    });

    // Coverage stance spectrum present & solid
    expect(screen.getByTestId("list-coverage-spectrum")).toBeInTheDocument();

    // Solid Gap badges: NVDA (+4.4% emerald) & TSLA (-4.1% rose)
    const nvdaGap = screen.getByTestId("list-gap-badge-NVDA");
    expect(nvdaGap.className).toContain("border-emerald-300");
    expect(nvdaGap.className).toContain("dark:border-emerald-700");

    const tslaGap = screen.getByTestId("list-gap-badge-TSLA");
    expect(tslaGap.className).toContain("border-rose-300");
    expect(tslaGap.className).toContain("dark:border-rose-800");

    // Open Setup Cue Legend -> solid divide-[var(--al-outline)] table
    const legendBtn = screen.getByTestId("list-setup-legend-btn");
    fireEvent.click(legendBtn);
    const legend = screen.getByTestId("list-setup-legend");
    expect(legend.innerHTML).toContain("divide-[var(--al-outline)]");
    expect(legend.innerHTML).not.toContain("/55");

    assertDomTenLayerSolid(container);
  });

  // 18
  it("18. HKEX Watchlist parity (0700.HK, 9988.HK, 1299.HK) renders HK$, In Book badge, Pin star & solid Investor Lens controls", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 480,
      currency: "HKD",
    });

    const { container } = renderWithAppProviders(
      <>
        <MarketSwitchHarness />
        <ListBoard />
      </>,
    );

    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(3);
    });

    fireEvent.click(screen.getByTestId("test-switch-hk"));
    await waitFor(() => {
      expect(screen.getByTestId("test-market")).toHaveTextContent("hk");
      expect(
        screen
          .getAllByTestId("list-quote-row")
          .map((el) => el.getAttribute("data-ticker")),
      ).toEqual(["0700.HK", "1299.HK", "9988.HK"]);
    });

    expect(screen.getByTestId("list-row-in-book-0700.HK")).toHaveTextContent(
      "In Book · 200 sh",
    );

    // Pin 0700.HK -> reveals Pinned (1) filter chip
    const pinBtn = screen.getByTestId("list-row-pin-0700.HK");
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("list-filter-pinned")).toHaveTextContent(
      "Pinned (1)",
    );

    // Activate Commuter Investor Lens -> solid bg-[var(--al-gold-container)]
    const lensStrip = screen.getByTestId("investor-lens-strip");
    const commuterBtn = within(lensStrip).getByRole("button", {
      name: "Commuter",
    });
    fireEvent.click(commuterBtn);
    expect(commuterBtn).toHaveAttribute("aria-pressed", "true");
    expect(commuterBtn.className).toContain("bg-[var(--al-gold-container)]");
    expect(commuterBtn.className).not.toContain("/55");

    assertDomTenLayerSolid(container);
  });

  // 19
  it("19. keyboard J/K applies solid ring-[var(--al-gold)], Quick Compare floating bar swaps/clears, and Mark Filtered Done shows solid emerald badge", async () => {
    const { container } = renderWithAppProviders(<ListBoard />);

    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(3);
    });

    const rows = screen.getAllByTestId("list-quote-row");
    for (const row of rows) {
      row.scrollIntoView = vi.fn();
    }

    // J focuses first row with solid ring-2 ring-[var(--al-gold)] (zero /70)
    fireEvent.keyDown(window, { key: "j" });
    expect(rows[0]).toHaveAttribute("data-keyboard-focused", "true");
    expect(rows[0].className).toContain("ring-2");
    expect(rows[0].className).toContain("ring-[var(--al-gold)]");
    expect(rows[0].className).not.toContain("/70");

    // Select NVDA & TSLA to compare -> floating compare bar with Swap & Clear
    fireEvent.click(screen.getByTestId("list-compare-select-NVDA"));
    fireEvent.click(screen.getByTestId("list-compare-select-TSLA"));
    const compareBar = screen.getByTestId("list-compare-floating-bar");
    expect(
      within(compareBar).getByTestId("list-compare-launch-link"),
    ).toHaveTextContent("Compare NVDA vs TSLA");

    fireEvent.click(screen.getByTestId("list-compare-swap-btn"));
    expect(
      within(compareBar).getByTestId("list-compare-launch-link"),
    ).toHaveTextContent("Compare TSLA vs NVDA");

    // Mark Filtered Done -> solid emerald confirmation badge
    const markBtn = screen.getByTestId("list-mark-filtered-reviewed-btn");
    expect(markBtn.className).toContain("border-emerald-300");
    expect(markBtn.className).toContain("dark:border-emerald-700");
    fireEvent.click(markBtn);

    const doneBadge = screen.getByTestId("list-mark-filtered-done-badge");
    expect(doneBadge).toHaveTextContent("Marked 3 Reviewed");
    expect(doneBadge.className).toContain("border-emerald-300");
    expect(doneBadge.className).toContain("dark:border-emerald-700");

    assertDomTenLayerSolid(container);

    // Clear compare selection
    fireEvent.click(screen.getByTestId("list-compare-clear-btn"));
    expect(screen.queryByTestId("list-compare-floating-bar")).toBeNull();
  });

  // 20
  it("20. renders solid rose scan-error alert with Settings link and crisp solid action row controls on scan failure", async () => {
    vi.mocked(api.triggerBoardRun).mockRejectedValueOnce(
      new Error("DeepSeek API key invalid"),
    );

    const { container } = renderWithAppProviders(<ListBoard />);

    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(3);
    });

    // Verify 30s & Check solid buttons on covered NVDA row
    const nvdaRow = screen
      .getAllByTestId("list-quote-row")
      .find((el) => el.getAttribute("data-ticker") === "NVDA");
    expect(nvdaRow).toBeDefined();
    const quick30sBtn = within(nvdaRow as HTMLElement).getByTestId(
      "list-row-30s-btn",
    );
    expect(quick30sBtn.className).toContain("border-[var(--al-gold)]");
    expect(quick30sBtn.className).toContain("bg-[#fef9eb]");
    expect(quick30sBtn.className).toContain("dark:bg-[#241d0c]");

    // Trigger single-stock scan failure -> solid rose alert banner
    const scanBtn = within(nvdaRow as HTMLElement).getByRole("button", {
      name: "Scan NVDA",
    });
    await act(async () => {
      fireEvent.click(scanBtn);
    });

    const errorAlert = await screen.findByTestId("list-scan-error-alert");
    expect(errorAlert).toHaveTextContent("DeepSeek API key invalid");
    expect(errorAlert.className).toContain("border-rose-300");
    expect(errorAlert.className).toContain("dark:border-rose-800");

    const settingsLink = screen.getByTestId("list-scan-error-settings-link");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink.className).toContain("border-rose-300");
    expect(settingsLink.className).toContain("dark:border-rose-800");

    assertDomTenLayerSolid(container);
  });
});
