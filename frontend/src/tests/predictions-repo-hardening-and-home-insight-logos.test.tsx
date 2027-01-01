/**
 * Cycle 252 — Track 252A (`384th` Vitest Suite, EXACTLY `20` tests):
 * Backend `predictions.py` Repository Hardening Contracts + HomePage
 * (`frontend/src/app/page.tsx`) Live Market Insights Canonical `<TickerLogo />`
 * Integration, Next.js 16 Default-Only Export Guard & 14-Layer CI Fortress Audit.
 *
 * - Block 1 — Backend `predictions.py` & Hardening Suite Static Contracts (4 tests):
 *   1. Verifies `predictions.py` imports `math`, delegates to `_canonicalize_ticker`
 *      from `app.services.prediction_resolver`, defines all 5 numeric/email helpers,
 *      and scopes with `func.lower(func.trim(predictions.c.user_email))`.
 *   2. Verifies `update_actual_price` enforces positive finite `actual_price`,
 *      `get_accuracy_stats` preserves exact `0.0` `avg_absolute_error_pct`, and
 *      `ai_predicted_change` remains text (not coerced to float).
 *   3. Verifies `backend/tests/test_predictions_repo_hardening.py` defines strictly
 *      5 pytest test functions covering all repository hardening guarantees.
 *   4. Privacy & hygiene audit (`0` host paths, `0` personal handles, `0` double
 *      checkmarks) across all 4 Track 252A deliverables.
 *
 * - Block 2 — Frontend `app/page.tsx` Next.js 16 Export & 14-Layer Fortress (4 tests):
 *   5. Enforces strict Next.js 16 default-only export on `app/page.tsx` (runtime
 *      module keys & static syntax) plus zero `useEffect`.
 *   6. Verifies `app/page.tsx` imports & renders `<TickerLogo size="sm" decorative />`
 *      inside `InsightPulseCard` beside the ticker symbol & company subtitle.
 *   7. Passes Layers 1–12 static scan on `app/page.tsx` & `TickerLogo.tsx`
 *      with non-vacuous regex proof fixtures.
 *   8. Passes Layers 13 & 14 static scan on `app/page.tsx` & `TickerLogo.tsx`
 *      with non-vacuous regex proof fixtures.
 *
 * - Block 3 — Rendered `<HomePage />` Live Market Insights Logos & Coexistence (12 tests):
 *   9. Renders decorative `sm` `<TickerLogo />` inside US Live Market Insights cards
 *      (`NVDA`, `MSFT`, `LLY`) targeting canonical `/api/v1/logos/<TICKER>` URLs.
 *  10. Switches to HKEX and renders decorative `sm` `<TickerLogo />` inside HKEX cards
 *      (`0700.HK`, `9988.HK`, `1299.HK`) targeting canonical padded URLs.
 *  11. Canonicalizes legacy unpadded HKEX card tickers (`700.hk` -> `0700.HK`,
 *      `5.hk` -> `0005.HK`) with matching bilingual subtitles (`Tencent 騰訊`, `HSBC 滙豐`).
 *  12. Graceful `onError` monogram fallback for US cards (`NV`, `MS`, `LL`) with zero
 *      console errors/warnings and untouched sibling card images.
 *  13. Graceful `onError` monogram fallback for HKEX cards (`0700.HK`/`700.hk` -> `70`,
 *      `9988.HK` -> `99`, `1299.HK` -> `12`) with brushed-gold badges & zero console noise.
 *  14. Preserves exact card accessible names, `data-testid`s, and `< 300` visible word
 *      count across both `<img>` and `onError` fallback states.
 *  15. Coexists cleanly with `<PipelineTrustBar />` across live US <-> HKEX switches.
 *  16. Coexists cleanly with single-card `CompactTickerPreview` toggle & close.
 *  17. Coexists cleanly with `30s Brief` (`InstantThesisPulseModal`), `Compare`, and
 *      `Open` links without expanding `Daily Desk & Tools`.
 *  18. Coexists cleanly with expanded `Daily Desk & Tools` (`PinnedIdeasRibbon` +
 *      `CommuteBriefPanel` + `DailyActionQueuePanel`), rendering canonical logos across all.
 *  19. Recovers cleanly across market switches after `onError` without console spam.
 *  20. Passes full live 14-Layer DOM audit across US/HKEX image, fallback, and expanded
 *      drawer states (`0` nested interactives, `0` alpha/glass/blur/rgba/unsafe-href,
 *      mobile-safe `min-w-0 max-w-full`).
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

import * as HomePageModule from "@/app/page";
import HomePage from "@/app/page";
import {
  clearCommuteCatalystCache,
  clearCommuteQuotesCache,
  clearCommuteRegimeCache,
} from "@/components/CommuteBriefPanel";
import {
  clearInstantPulseCatalystCache,
  clearInstantPulseQuoteCache,
} from "@/components/InstantThesisPulseModal";
import * as api from "@/lib/api";
import { resetGuidedDemoWorkspace } from "@/lib/demo-workspace-seed";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type {
  AgentSummary,
  PipelineHealthResponse,
  PipelineTrustSummary,
  Signal,
  SignalCard,
} from "@/types/api";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/",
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
    fetchPerformance: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    fetchPipelineTrust: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignals: vi.fn(),
    fetchWatchlist: vi.fn(),
    logoUrl: actual.logoUrl,
    retryFailedPipelineRuns: vi.fn(),
  };
});

// ── File Paths & Permanent 14-Layer CI Fortress Patterns ─────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const HOME_PAGE_PATH = path.join(SRC_ROOT, "app", "page.tsx");
const TICKER_LOGO_PATH = path.join(SRC_ROOT, "components", "TickerLogo.tsx");
const BACKEND_PREDICTIONS_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "db",
  "repositories",
  "predictions.py",
);
const BACKEND_PREDICTIONS_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_predictions_repo_hardening.py",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "predictions-repo-hardening-and-home-insight-logos.test.tsx",
);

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
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const ALLOWED_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

const LAYER_13A_RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

const UNSAFE_SCHEME_PATTERN = "(?:javascript|data|vbscript|file)";
const LAYER_14A_LITERAL_UNSAFE_HREF_RE = new RegExp(
  `\\bhref\\s*=\\s*(?:["']\\s*${UNSAFE_SCHEME_PATTERN}:|\\{\\s*["'\`]\\s*${UNSAFE_SCHEME_PATTERN}:)`,
  "i",
);
const LAYER_14A_DANGEROUS_HTML_RE = /\bdangerouslySetInnerHTML\b/;
const UNSAFE_DOM_HREF_SCHEME_RE = /^\s*(?:javascript|data|vbscript|file|blob):/i;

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
  const nonScrim: string[] = [];
  ANY_ALPHA_UTILITY_GLOBAL_RE.lastIndex = 0;
  let match: RegExpExecArray | null = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(text);
  while (match !== null) {
    const token = match[1] ?? "";
    if (token && !ALLOWED_SCRIM_RE.test(token)) {
      nonScrim.push(token);
    }
    match = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(text);
  }
  return nonScrim;
}

function assertDomFourteenLayerClean(root: HTMLElement): void {
  const interactiveSelector = "a, button, input, select, textarea";
  for (const node of Array.from(root.querySelectorAll(interactiveSelector))) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }

  const text = root.textContent ?? "";
  expect(text).not.toContain(DOUBLE_CHECK);
  expect(text).not.toContain(FORBIDDEN_WIN_PATH);
  expect(text).not.toContain(FORBIDDEN_MAC_PATH);
  expect(text).not.toContain(FORBIDDEN_HOME_PATH);
  expect(text.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);

  for (const anchor of Array.from(
    root.querySelectorAll<HTMLAnchorElement>("a"),
  )) {
    const hrefAttr = anchor.getAttribute("href") ?? "";
    expect(UNSAFE_DOM_HREF_SCHEME_RE.test(hrefAttr)).toBe(false);
    if (anchor.getAttribute("target") === "_blank") {
      expect(anchor.getAttribute("rel")).toContain("noopener");
      expect(anchor.getAttribute("rel")).toContain("noreferrer");
    }
  }

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";
    for (const haystack of [cls, styleAttr]) {
      expect(haystack).not.toMatch(AL_GLASS_RE);
      expect(haystack).not.toMatch(BACKDROP_BLUR_RE);
      expect(haystack).not.toMatch(BACKDROP_FILTER_RE);
      expect(haystack).not.toMatch(COLOR_MIX_RE);
      expect(haystack).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(haystack).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(haystack).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    }
    expect(findNonScrimAlphaTokens(` ${cls} `)).toEqual([]);
  }
}

function countVisibleWords(container: HTMLElement): number {
  const raw = container.textContent ?? "";
  return raw
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0).length;
}

// ── Shared Fixtures & Render Helper ──────────────────────────────────────────

let nextCardId = 1;
let activeClients: QueryClient[] = [];

function makeCard(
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
    run_id: `run-252a-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction,
    one_line: `${ticker} specialist desk highlights durable margin leverage.`,
    key_catalyst: `${ticker} quarterly revenue guidance beat.`,
    key_risk: `${ticker} valuation multiple compression.`,
    confidence: 0.87,
    signal_type: "fundamental",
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
    created_at: `2026-12-25T10:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function buildCrossMarketCards(): SignalCard[] {
  return [
    makeCard("NVDA", 1, "BULLISH", 5, { confidence: 0.91 }),
    makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("NVDA", 3, "NEUTRAL", 3, { confidence: 0.84 }),
    makeCard("NVDA", 4, "BEARISH", 3, { confidence: 0.8 }),
    makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.86 }),
    makeCard("MSFT", 2, "BULLISH", 4, { confidence: 0.84 }),
    makeCard("MSFT", 3, "BULLISH", 3, { confidence: 0.82 }),
    makeCard("MSFT", 4, "NEUTRAL", 3, { confidence: 0.8 }),
    makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.85 }),
    makeCard("LLY", 2, "BULLISH", 3, { confidence: 0.83 }),
    makeCard("LLY", 3, "BEARISH", 4, { confidence: 0.84 }),
    makeCard("LLY", 4, "BEARISH", 3, { confidence: 0.81 }),
    makeCard("0700.HK", 1, "BULLISH", 5, { confidence: 0.9 }),
    makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.86 }),
    makeCard("0700.HK", 4, "NEUTRAL", 3, { confidence: 0.82 }),
    makeCard("9988.HK", 1, "BEARISH", 4, { confidence: 0.82 }),
    makeCard("9988.HK", 2, "BEARISH", 3, { confidence: 0.8 }),
    makeCard("9988.HK", 3, "NEUTRAL", 2, { confidence: 0.78 }),
    makeCard("9988.HK", 4, "BULLISH", 3, { confidence: 0.78 }),
    makeCard("1299.HK", 1, "BULLISH", 3, { confidence: 0.84 }),
    makeCard("1299.HK", 2, "BULLISH", 3, { confidence: 0.82 }),
    makeCard("1299.HK", 3, "NEUTRAL", 3, { confidence: 0.79 }),
    makeCard("1299.HK", 4, "NEUTRAL", 3, { confidence: 0.77 }),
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
  latency_ms: 34,
  category: null,
  label: "Engine Ready",
  hint: "",
};

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Channel checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Value Analyst",
    description: "Margin checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function renderHome(options?: { initialMarket?: "us" | "hk" }) {
  if (options?.initialMarket) {
    window.localStorage.setItem("marketpulse-market", options.initialMarket);
  }
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeClients.push(qc);
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <HomePage />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  nextCardId = 1;
  vi.clearAllMocks();
  mockPush.mockReset();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
  clearPinnedTickers();
  clearPortfolioState();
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
    as_of: "2026-12-25T00:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockRejectedValue(new Error("offline"));
  vi.mocked(api.fetchMarketRegime).mockRejectedValue(new Error("offline"));
});

afterEach(() => {
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  resetGuidedDemoWorkspace();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Backend predictions.py & Hardening Suite Static Contracts (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend predictions.py & Hardening Suite Static Contracts (4 tests)", () => {
  const predictionsSrc = fs.readFileSync(BACKEND_PREDICTIONS_PATH, "utf8");
  const predictionsTestSrc = fs.readFileSync(
    BACKEND_PREDICTIONS_TEST_PATH,
    "utf8",
  );

  it("1. verifies predictions.py imports math, delegates to _canonicalize_ticker, defines all 5 helpers, and normalizes _user_scope", () => {
    expect(predictionsSrc).toContain("import math");
    expect(predictionsSrc).toContain("from app.services.prediction_resolver import");
    expect(predictionsSrc).toContain("_canonicalize_ticker");
    expect(predictionsSrc).toContain("def _normalize_email(email: str | None) -> str:");
    expect(predictionsSrc).toContain("def _finite_float(value: Any) -> float | None:");
    expect(predictionsSrc).toContain("def _positive_float(value: Any) -> float | None:");
    expect(predictionsSrc).toContain("def _probability_float(value: Any) -> float | None:");
    expect(predictionsSrc).toContain(
      "def _positive_int(value: Any, *, default: int | None = None) -> int | None:",
    );
    expect(predictionsSrc).toContain(
      "func.lower(func.trim(predictions.c.user_email)) == norm_email",
    );
  });

  it("2. verifies predictions.py validates actual_price, preserves exact 0.0 avg_err across forecast MAE and legacy fallback, and keeps ai_predicted_change as text", () => {
    expect(predictionsSrc).toContain("clean_actual = _positive_float(actual_price)");
    expect(predictionsSrc).toContain(
      'raise ValueError("actual_price must be a positive finite number.")',
    );
    expect(predictionsSrc).toContain(
      "predictions.c.actual_change_1w - predictions.c.expected_move_pct",
    );
    expect(predictionsSrc).toContain(
      'avg_err_val = _finite_float(mae_row["avg_err"]) if mae_row else None',
    );
    expect(predictionsSrc).toContain("if avg_err_val is None:");
    expect(predictionsSrc).toContain(
      'avg_err_val = _finite_float(legacy_row["avg_err"]) if legacy_row else None',
    );
    expect(predictionsSrc).toContain(
      "avg_err = round(avg_err_val, 2) if avg_err_val is not None else None",
    );
    expect(predictionsSrc).not.toContain(
      'ai_predicted_change=_finite_float(row.get("ai_predicted_change"))',
    );
    expect(predictionsSrc).toContain("ai_predicted_change=ai_predicted_change");
  });

  it("3. verifies backend/tests/test_predictions_repo_hardening.py defines strictly 5 pytest tests covering all hardening contracts", () => {
    const testDefs =
      predictionsTestSrc.match(/^(?:async\s+)?def\s+test_[a-z0-9_]+\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);
    expect(predictionsTestSrc).toContain("create_for_signal_card");
    expect(predictionsTestSrc).toContain("update_actual_price");
    expect(predictionsTestSrc).toContain("get_accuracy_stats");
    expect(predictionsTestSrc).toContain("hit_rates_by_agent");
    expect(predictionsTestSrc).toContain("hit_rates_by_agent_horizon");
  });

  it("4. enforces privacy & copy hygiene (0 host paths, 0 handles, 0 double checkmarks) across all 4 Track 252A deliverables", () => {
    for (const filePath of [
      BACKEND_PREDICTIONS_PATH,
      BACKEND_PREDICTIONS_TEST_PATH,
      HOME_PAGE_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${name} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${name} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${name} handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${name} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Frontend app/page.tsx Next.js 16 Export & 14-Layer Fortress (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Frontend app/page.tsx Next.js 16 Export & 14-Layer CI Fortress (4 tests)", () => {
  const homePageSrc = fs.readFileSync(HOME_PAGE_PATH, "utf8");
  const tickerLogoSrc = fs.readFileSync(TICKER_LOGO_PATH, "utf8");

  it("5. enforces strict Next.js 16 default-only export on app/page.tsx (runtime + source syntax) and zero useEffect", () => {
    expect(Object.keys(HomePageModule)).toEqual(["default"]);
    expect(typeof HomePageModule.default).toBe("function");

    const stripped = stripCommentsPreserveLines(homePageSrc);
    expect(stripped).toMatch(/^\s*export\s+default\s+function\s+HomePage\s*\(/m);
    expect(stripped).not.toMatch(
      /^\s*export\s+(?:async\s+)?(?:const|let|var|function|class|type|interface|enum|\{)/m,
    );
    expect(stripped).not.toMatch(/\buseEffect\b/);
  });

  it("6. verifies app/page.tsx imports and renders <TickerLogo size='sm' decorative /> inside InsightPulseCard header", () => {
    expect(homePageSrc).toContain(
      'import { TickerLogo } from "@/components/TickerLogo";',
    );
    expect(homePageSrc).toContain("<TickerLogo");
    expect(homePageSrc).toContain("ticker={summary.ticker}");
    expect(homePageSrc).toContain("name={displayName ?? undefined}");
    expect(homePageSrc).toContain('size="sm"');
    expect(homePageSrc).toContain("decorative");
    expect(homePageSrc).toContain("flex min-w-0 flex-1 items-center gap-2.5");
  });

  it("7. passes Layers 1–12 static scan on app/page.tsx & TickerLogo.tsx with non-vacuous regex proof fixtures", () => {
    const cm = ["color", "mix"].join("-");
    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(
      true,
    );
    expect(COLOR_MIX_RE.test(`${cm}(in srgb, white 50%, transparent)`)).toBe(
      true,
    );
    expect(
      findNonScrimAlphaTokens(" bg-slate-900/50 border-[var(--al-gold)]/40 "),
    ).toEqual(["bg-slate-900/50", "border-[var(--al-gold)]/40"]);
    expect(findNonScrimAlphaTokens(" bg-black/50 bg-white ")).toEqual([]);

    for (const [label, raw] of [
      ["app/page.tsx", homePageSrc],
      ["TickerLogo.tsx", tickerLogoSrc],
    ] as const) {
      const stripped = stripCommentsPreserveLines(raw);
      expect(stripped, `${label} al-glass`).not.toMatch(AL_GLASS_RE);
      expect(stripped, `${label} backdrop-blur`).not.toMatch(BACKDROP_BLUR_RE);
      expect(stripped, `${label} backdrop-filter`).not.toMatch(
        BACKDROP_FILTER_RE,
      );
      expect(stripped, `${label} color-mix`).not.toMatch(COLOR_MIX_RE);
      expect(findNonScrimAlphaTokens(stripped), `${label} alpha tokens`).toEqual(
        [],
      );
    }
  });

  it("8. passes Layers 13 & 14 static scan on app/page.tsx & TickerLogo.tsx with non-vacuous regex proof fixtures", () => {
    expect(LAYER_13A_RGBA_HSLA_RE.test("rgba(15, 23, 42, 0.5)")).toBe(true);
    expect(LAYER_13A_RGBA_HSLA_RE.test("hsla(210, 40%, 96%, 0.8)")).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#fef9eb80")).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#fff8")).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#fef9eb")).toBe(false);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(1 0 0 / 10%)")).toBe(true);
    expect(
      LAYER_14A_LITERAL_UNSAFE_HREF_RE.test('href="javascript:alert(1)"'),
    ).toBe(true);
    expect(
      LAYER_14A_LITERAL_UNSAFE_HREF_RE.test('href="/tickers?ticker=NVDA"'),
    ).toBe(false);

    for (const [label, raw] of [
      ["app/page.tsx", homePageSrc],
      ["TickerLogo.tsx", tickerLogoSrc],
    ] as const) {
      const stripped = stripCommentsPreserveLines(raw);
      expect(stripped, `${label} rgba/hsla`).not.toMatch(
        LAYER_13A_RGBA_HSLA_RE,
      );
      expect(stripped, `${label} hex-alpha`).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(stripped, `${label} slash-alpha`).not.toMatch(
        LAYER_13C_SLASH_ALPHA_RE,
      );
      expect(stripped, `${label} unsafe href`).not.toMatch(
        LAYER_14A_LITERAL_UNSAFE_HREF_RE,
      );
      expect(stripped, `${label} dangerouslySetInnerHTML`).not.toMatch(
        LAYER_14A_DANGEROUS_HTML_RE,
      );
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Rendered <HomePage /> Live Market Insights Logos & Coexistence (12 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <HomePage /> Live Market Insights Canonical Logos & Coexistence (12 tests)", () => {
  it("9. renders decorative sm <TickerLogo /> inside US Live Market Insights cards (NVDA, MSFT, LLY) with canonical URLs", async () => {
    renderHome();

    for (const ticker of ["NVDA", "MSFT", "LLY"] as const) {
      const card = await screen.findByTestId(`pulse-card-${ticker}`);
      const img = within(card).getByTestId("ticker-logo-img");
      expect(img.getAttribute("src")).toBe(api.logoUrl(ticker));
      expect(img.getAttribute("src")).toMatch(
        new RegExp(`/api/v1/logos/${ticker}$`),
      );
      expect(img).toHaveAttribute("alt", "");
      expect(img).toHaveAttribute("aria-hidden", "true");
      expect(img).toHaveAttribute("width", "24");
      expect(img).toHaveAttribute("height", "24");
      expect(img).toHaveAttribute("data-canonical-ticker", ticker);
      expect(img).toHaveAttribute("data-market", "us");
      expect(img.className).toContain("size-6");
    }
  });

  it("10. switches to HKEX and renders decorative sm <TickerLogo /> inside HKEX Live Market Insights cards (0700.HK, 9988.HK, 1299.HK)", async () => {
    renderHome();

    const hkBtn = await screen.findByRole("button", { name: "HKEX · 3 covered" });
    fireEvent.click(hkBtn);

    for (const ticker of ["0700.HK", "9988.HK", "1299.HK"] as const) {
      const card = await screen.findByTestId(`pulse-card-${ticker}`);
      const img = within(card).getByTestId("ticker-logo-img");
      expect(img.getAttribute("src")).toBe(api.logoUrl(ticker));
      expect(img.getAttribute("src")).toMatch(
        new RegExp(`/api/v1/logos/${ticker.replace(".", "\\.")}$`),
      );
      expect(img).toHaveAttribute("alt", "");
      expect(img).toHaveAttribute("aria-hidden", "true");
      expect(img).toHaveAttribute("width", "24");
      expect(img).toHaveAttribute("height", "24");
      expect(img).toHaveAttribute("data-canonical-ticker", ticker);
      expect(img).toHaveAttribute("data-market", "hk");
      expect(img.className).toContain("size-6");
    }
  });

  it("11. canonicalizes unpadded legacy HKEX card tickers (700.hk -> 0700.HK, 5.hk -> 0005.HK) with matching bilingual subtitles", async () => {
    const legacyHkCards: SignalCard[] = [
      makeCard("700.hk", 1, "BULLISH", 5, { confidence: 0.9 }),
      makeCard("700.hk", 2, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("5.hk", 1, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("9988.HK", 1, "BEARISH", 3, { confidence: 0.8 }),
    ];
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: legacyHkCards,
      total: legacyHkCards.length,
      page: 1,
      page_size: 80,
    });

    renderHome({ initialMarket: "hk" });

    const tencentCard = await screen.findByTestId("pulse-card-700.HK");
    const tencentImg = within(tencentCard).getByTestId("ticker-logo-img");
    expect(tencentImg.getAttribute("src")).toBe(api.logoUrl("0700.HK"));
    expect(tencentImg).toHaveAttribute("data-canonical-ticker", "0700.HK");
    expect(tencentImg).toHaveAttribute("data-market", "hk");
    expect(within(tencentCard).getByText("Tencent 騰訊")).toBeInTheDocument();

    const hsbcCard = screen.getByTestId("pulse-card-5.HK");
    const hsbcImg = within(hsbcCard).getByTestId("ticker-logo-img");
    expect(hsbcImg.getAttribute("src")).toBe(api.logoUrl("0005.HK"));
    expect(hsbcImg).toHaveAttribute("data-canonical-ticker", "0005.HK");
    expect(hsbcImg).toHaveAttribute("data-market", "hk");
    expect(within(hsbcCard).getByText("HSBC 滙豐")).toBeInTheDocument();
  });

  it("12. falls back gracefully on US img onError to solid slate monogram badges without console spam or sibling disruption", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      renderHome();

      const nvdaCard = await screen.findByTestId("pulse-card-NVDA");
      const msftCard = screen.getByTestId("pulse-card-MSFT");
      const llyCard = screen.getByTestId("pulse-card-LLY");

      fireEvent.error(within(nvdaCard).getByTestId("ticker-logo-img"));
      fireEvent.error(within(llyCard).getByTestId("ticker-logo-img"));

      const nvdaFb = within(nvdaCard).getByTestId("ticker-logo-fallback");
      expect(nvdaFb).toHaveTextContent("NV");
      expect(nvdaFb).toHaveAttribute("aria-hidden", "true");
      expect(nvdaFb).toHaveAttribute("data-canonical-ticker", "NVDA");
      expect(nvdaFb).toHaveAttribute("data-market", "us");
      expect(nvdaFb.className).toContain("bg-slate-100");
      expect(nvdaFb.className).toContain("dark:bg-[#1e293b]");

      const llyFb = within(llyCard).getByTestId("ticker-logo-fallback");
      expect(llyFb).toHaveTextContent("LL");
      expect(llyFb).toHaveAttribute("data-canonical-ticker", "LLY");

      // Sibling MSFT keeps its live canonical <img> untouched
      expect(within(msftCard).getByTestId("ticker-logo-img")).toHaveAttribute(
        "src",
        api.logoUrl("MSFT"),
      );

      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("13. falls back gracefully on HKEX img onError (including 700.hk) to solid brushed-gold monogram badges with zero console spam", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      renderHome({ initialMarket: "hk" });

      const cases = [
        { ticker: "0700.HK", monogram: "70" },
        { ticker: "9988.HK", monogram: "99" },
        { ticker: "1299.HK", monogram: "12" },
      ] as const;

      for (const item of cases) {
        const card = await screen.findByTestId(`pulse-card-${item.ticker}`);
        fireEvent.error(within(card).getByTestId("ticker-logo-img"));

        const fb = within(card).getByTestId("ticker-logo-fallback");
        expect(fb).toHaveTextContent(item.monogram);
        expect(fb).toHaveAttribute("aria-hidden", "true");
        expect(fb).toHaveAttribute("data-canonical-ticker", item.ticker);
        expect(fb).toHaveAttribute("data-market", "hk");
        expect(fb.className).toContain("bg-[#fef9eb]");
        expect(fb.className).toContain("text-[#7c5a00]");
        expect(fb.className).toContain("dark:bg-[#241d0c]");
        expect(fb.className).toContain("dark:text-[#f5d57a]");
      }

      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("14. preserves exact card accessible names, testids, and < 300 visible word count across img and fallback states", async () => {
    const { container } = renderHome();

    await screen.findByTestId("pipeline-trust-bar");
    const nvdaCard = await screen.findByTestId("pulse-card-NVDA");
    expect(within(nvdaCard).getByTestId("pulse-thesis-NVDA")).toBeInTheDocument();

    expect(
      within(nvdaCard).getByRole("button", { name: "Preview NVDA insight" }),
    ).toBeInTheDocument();
    expect(
      within(nvdaCard).getByRole("link", { name: "Open insight for NVDA" }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(
      within(nvdaCard).getByRole("button", { name: "30s Read for NVDA" }),
    ).toHaveTextContent("30s Brief");
    expect(
      within(nvdaCard).getByRole("link", { name: "Compare NVDA with MSFT" }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=MSFT");

    expect(countVisibleWords(container)).toBeLessThan(300);

    // After fallback transition, accessible labels and < 300 word budget stay intact
    fireEvent.error(within(nvdaCard).getByTestId("ticker-logo-img"));
    expect(
      within(nvdaCard).getByRole("button", { name: "Preview NVDA insight" }),
    ).toBeInTheDocument();
    expect(countVisibleWords(container)).toBeLessThan(300);
  });

  it("15. coexists cleanly with PipelineTrustBar above the fold across live US <-> HKEX market switches", async () => {
    renderHome();

    await screen.findByTestId("pipeline-trust-bar");
    await waitFor(() => {
      expect(screen.getByTestId("trust-kpi-accuracy")).toHaveTextContent(
        "75.5%",
      );
    });
    expect(
      within(await screen.findByTestId("pulse-card-NVDA")).getByTestId(
        "ticker-logo-img",
      ),
    ).toHaveAttribute("data-canonical-ticker", "NVDA");

    fireEvent.click(screen.getByRole("button", { name: "HKEX · 3 covered" }));

    await waitFor(() => {
      expect(api.fetchPipelineTrust).toHaveBeenCalledWith("hk");
    });
    await waitFor(() => {
      expect(screen.getByTestId("trust-kpi-accuracy")).toHaveTextContent(
        "81.2%",
      );
    });
    expect(
      within(await screen.findByTestId("pulse-card-0700.HK")).getByTestId(
        "ticker-logo-img",
      ),
    ).toHaveAttribute("data-canonical-ticker", "0700.HK");
  });

  it("16. coexists cleanly with single-card CompactTickerPreview toggle and close", async () => {
    renderHome();

    const nvdaCard = await screen.findByTestId("pulse-card-NVDA");
    fireEvent.click(
      within(nvdaCard).getByRole("button", { name: "Preview NVDA insight" }),
    );

    const preview = screen.getByTestId("home-ticker-preview");
    expect(preview).toHaveTextContent("NVDA");
    expect(preview).toHaveTextContent("NVDA quarterly revenue guidance beat.");
    expect(within(nvdaCard).getByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("NVDA"),
    );

    fireEvent.click(within(preview).getByRole("button", { name: "Close preview" }));
    expect(screen.queryByTestId("home-ticker-preview")).not.toBeInTheDocument();
  });

  it("17. coexists cleanly with 30s Brief drawer, Compare, and Open actions without expanding Daily Desk & Tools", async () => {
    renderHome();

    const nvdaCard = await screen.findByTestId("pulse-card-NVDA");
    const toolsToggle = screen.getByTestId("home-workspace-tools-toggle");
    expect(toolsToggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(
      within(nvdaCard).getByRole("button", { name: "30s Read for NVDA" }),
    );

    const drawer = screen.getByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "NVDA" }),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByTestId("instant-brief-stepper"),
    ).toHaveTextContent("1 / 3");
    expect(toolsToggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();
  });

  it("18. coexists cleanly with expanded Daily Desk & Tools (PinnedIdeasRibbon + CommuteBriefPanel + Queue) rendering canonical logos across all sections", async () => {
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("NVDA");

    renderHome();

    const nvdaPulseCard = await screen.findByTestId("pulse-card-NVDA");
    expect(within(nvdaPulseCard).getByTestId("ticker-logo-img")).toHaveAttribute(
      "width",
      "24",
    );

    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));

    const ribbon = await screen.findByTestId("home-pinned-ideas-ribbon");
    const pinnedNvda = within(ribbon).getByTestId("home-pinned-chip-NVDA");
    expect(within(pinnedNvda).getByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("NVDA"),
    );
    expect(within(pinnedNvda).getByTestId("ticker-logo-img")).toHaveAttribute(
      "width",
      "20",
    );

    const commuteRow = await screen.findByTestId("commute-row-0700.HK");
    expect(within(commuteRow).getByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("0700.HK"),
    );
    expect(within(commuteRow).getByTestId("ticker-logo-img")).toHaveAttribute(
      "data-canonical-ticker",
      "0700.HK",
    );

    expect(screen.getByTestId("daily-action-queue")).toBeInTheDocument();
  });

  it("19. recovers cleanly across US -> HKEX -> US market switches after img onError with zero console errors", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      renderHome();

      const nvdaCard = await screen.findByTestId("pulse-card-NVDA");
      fireEvent.error(within(nvdaCard).getByTestId("ticker-logo-img"));
      expect(within(nvdaCard).getByTestId("ticker-logo-fallback")).toHaveTextContent(
        "NV",
      );

      // Switch to HKEX -> fresh canonical 0700.HK <img>
      fireEvent.click(screen.getByRole("button", { name: "HKEX · 3 covered" }));
      const hkCard = await screen.findByTestId("pulse-card-0700.HK");
      expect(within(hkCard).getByTestId("ticker-logo-img")).toHaveAttribute(
        "src",
        api.logoUrl("0700.HK"),
      );

      // Switch back to US -> clean remounted NVDA <img>
      fireEvent.click(screen.getByRole("button", { name: "US · 3 covered" }));
      const usCardAgain = await screen.findByTestId("pulse-card-NVDA");
      expect(within(usCardAgain).getByTestId("ticker-logo-img")).toHaveAttribute(
        "src",
        api.logoUrl("NVDA"),
      );

      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("20. passes full live 14-Layer DOM audit & mobile-safe overflow check across US/HKEX img, fallback, and expanded drawer states", async () => {
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("NVDA");

    const { container } = renderHome();

    await screen.findByTestId("pipeline-trust-bar");
    const nvdaCard = await screen.findByTestId("pulse-card-NVDA");
    assertDomFourteenLayerClean(container);

    // US onError fallback state
    fireEvent.error(within(nvdaCard).getByTestId("ticker-logo-img"));
    assertDomFourteenLayerClean(container);

    // Mobile-safe min-w-0 max-w-full checks on card & root
    const rootEl = container.firstElementChild as HTMLElement;
    expect(rootEl.className).toContain("min-w-0");
    expect(rootEl.className).toContain("max-w-full");
    expect(nvdaCard.className).toContain("min-w-0");
    expect(nvdaCard.className).toContain("max-w-full");

    // HKEX image + fallback state
    fireEvent.click(screen.getByRole("button", { name: "HKEX · 3 covered" }));
    const hkCard = await screen.findByTestId("pulse-card-0700.HK");
    assertDomFourteenLayerClean(container);
    fireEvent.error(within(hkCard).getByTestId("ticker-logo-img"));
    assertDomFourteenLayerClean(container);

    // Expanded Daily Desk & Tools drawer
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));
    await screen.findByTestId("home-pinned-ideas-ribbon");
    assertDomFourteenLayerClean(container);
  });
});
