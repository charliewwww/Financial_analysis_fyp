/**
 * Cycle 249 — Track 249B (`376th` Vitest Suite, EXACTLY `20` tests):
 * Backend Chief Strategist Memory Repository Hardening (`chief_strategist_memory.py`)
 * Static Contracts + `<SignalDetailPage />` Tear-Sheet Header Cited Sources Pill
 * (`signal-detail-sources-pill`), Safe Citation URL Guards (`isSafeHttpCitationUrl`),
 * Strict Next.js 16 Default-Only Export, US (`NVDA`) & HKEX (`0700.HK`) Parity,
 * Mobile `390x844` Wrap Safety, and Full 13-Layer CI Fortress Static + DOM Audits.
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as SignalDetailModule from "@/app/signals/[id]/page";
import SignalDetailPage from "@/app/signals/[id]/page";
import { isSafeHttpCitationUrl } from "@/components/CitationDrawer";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { AgentSummary, Prediction, SignalCard, SignalSource } from "@/types/api";

// ── Navigation & API Mocks ───────────────────────────────────────────────────

let mockCardParamId = "249";

const mockFetchSignalCard = vi.fn();
const mockFetchSignalPredictions = vi.fn();
const mockFetchSignals = vi.fn();
const mockFetchAgents = vi.fn();

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: mockCardParamId }),
  usePathname: () => `/signals/${mockCardParamId}`,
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
  fetchSignalCard: (...args: unknown[]) => mockFetchSignalCard(...args),
  fetchSignalPredictions: (...args: unknown[]) =>
    mockFetchSignalPredictions(...args),
  fetchSignals: (...args: unknown[]) => mockFetchSignals(...args),
  fetchAgents: (...args: unknown[]) => mockFetchAgents(...args),
}));

// ── File Paths & 13-Layer CI Fortress Patterns ───────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const MEMORY_REPO_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "db",
  "repositories",
  "chief_strategist_memory.py",
);
const MEMORY_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_chief_memory_repo_hardening.py",
);
const SIGNAL_DETAIL_PAGE_PATH = path.join(
  SRC_ROOT,
  "app",
  "signals",
  "[id]",
  "page.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "chief-memory-repo-and-signal-detail-sources.test.tsx",
);

const ALL_TRACK_DELIVERABLES = [
  MEMORY_REPO_PATH,
  MEMORY_TEST_PATH,
  SIGNAL_DETAIL_PAGE_PATH,
  SELF_SUITE_PATH,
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
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|from|via|to|outline|decoration|placeholder:text|placeholder|caret|accent|fill|stroke)-(?:[a-z0-9#-]+|\[[^\]]+\])\/[0-9]{1,3})\b/g;
const ALLOWED_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;
const LAYER_13A_RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

const NEUTRAL_PILL_CLASSES = [
  "inline-flex",
  "min-w-0",
  "max-w-full",
  "shrink-0",
  "whitespace-nowrap",
  "rounded-full",
  "border-[var(--al-outline)]",
  "bg-slate-100",
  "text-slate-700",
  "dark:bg-[#1e293b]",
  "dark:text-slate-200",
  "tabular-nums",
] as const;

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function findAlphaTokens(code: string, allowScrim = false): string[] {
  const found: string[] = [];
  ANY_ALPHA_UTILITY_GLOBAL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(code)) !== null) {
    const token = match[1] ?? "";
    if (!token) continue;
    if (allowScrim && ALLOWED_SCRIM_RE.test(token)) continue;
    found.push(token);
  }
  return found;
}

function assertZeroNestedInteractives(root: HTMLElement): void {
  const selector = "a, button, input, select, textarea";
  for (const el of Array.from(root.querySelectorAll(selector))) {
    expect(el.querySelector(selector)).toBeNull();
  }
}

function assertDomThirteenLayerClean(
  root: HTMLElement,
  options: { allowBackdropScrim?: boolean } = {},
): void {
  const allowScrim = options.allowBackdropScrim ?? false;
  assertZeroNestedInteractives(root);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const html = root.innerHTML;
  expect(html).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
  expect(html).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
  expect(html).not.toMatch(COLOR_MIX_RE);
  expect(html).not.toMatch(AL_GLASS_RE);
  expect(html).not.toMatch(BACKDROP_BLUR_RE);
  expect(html).not.toMatch(BACKDROP_FILTER_RE);

  for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) {
    const cls = el.getAttribute("class") ?? "";
    const style = el.getAttribute("style") ?? "";
    const fill = el.getAttribute("fill") ?? "";
    const stroke = el.getAttribute("stroke") ?? "";

    for (const val of [cls, style, fill, stroke]) {
      expect(val).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(val).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(val).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(val).not.toMatch(COLOR_MIX_RE);
      expect(val).not.toMatch(BACKDROP_FILTER_RE);
    }

    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(findAlphaTokens(` ${cls} `, allowScrim)).toEqual([]);
  }
}

// ── Shared Realistic US (NVDA) & HKEX (0700.HK) Fixtures ─────────────────────

type RawStateCard = SignalCard & {
  raw_pipeline_state?: {
    prices?: Array<Record<string, unknown>>;
    technicals?: Array<Record<string, unknown>>;
  };
};

const MOCK_AGENTS: AgentSummary[] = [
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
    name: "Value Analyst",
    description: "Valuation & free-cash-flow checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

const RESOLVED_PREDICTION: Prediction = {
  id: 949,
  signal_card_id: 249,
  report_id: null,
  ticker: "NVDA",
  price_at_report: 196.4,
  change_1w_at_report: 2.1,
  price_1w_later: 205.8,
  actual_change_1w: 4.8,
  checked_at: "2026-12-24T16:00:00Z",
  prediction_correct: true,
  ai_direction: "BULLISH",
  ai_predicted_change: "+4% to +7%",
  ai_reasoning: "Blackwell rack deliveries expand datacenter earnings visibility.",
  ai_risk: "Daily close below $180.00 breaks breakout structure.",
};

function makeUsSources(count: number): SignalSource[] {
  const pool: SignalSource[] = [
    {
      id: "us-1",
      url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
      title: "NVIDIA Q1 FY2027 Form 10-Q",
      domain: "sec.gov",
      source_type: "sec_filing",
      section_path: "Part I > Item 2 > Data Center",
      page_number: 14,
      quote: "Data Center revenue expanded 42% YoY on Blackwell shipments.",
      retrieval_method: "page_index",
      published: "2026-05-28",
      verified: true,
    },
    {
      id: "us-2",
      url: "https://www.reuters.com/technology/tsmc-cowos-ramp",
      title: "TSMC CoWoS-L packaging lines booked through year-end",
      domain: "reuters.com",
      source_type: "web_news",
      quote: "Advanced packaging utilization stays near 100%.",
      retrieval_method: "hybrid_rrf",
      published: "2026-06-02",
      verified: true,
    },
    {
      id: "us-3",
      url: "https://fred.stlouisfed.org/series/DGS10",
      title: "US 10-Year Treasury Yield Macro Benchmark",
      domain: "fred.stlouisfed.org",
      source_type: "fred_macro",
      quote: "Long yields stabilized inside the 4.1%–4.3% band.",
      retrieval_method: "live_snapshot",
      published: "2026-06-04",
      verified: true,
    },
    {
      id: "us-4",
      url: "https://finance.yahoo.com/quote/NVDA",
      title: "NVDA Technical & Moving Average Snapshot",
      domain: "finance.yahoo.com",
      source_type: "market_data",
      quote: "Spot trades above rising 20-day and 50-day moving averages.",
      retrieval_method: "live_snapshot",
      published: "2026-06-05",
      verified: true,
    },
    {
      id: "us-5",
      url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-8k.htm",
      title: "NVIDIA Form 8-K Earnings Release",
      domain: "sec.gov",
      source_type: "sec_filing",
      section_path: "Exhibit 99.1 > Gross Margin Outlook",
      page_number: 3,
      quote: "Gross margins guided into the mid-70% range.",
      retrieval_method: "page_index",
      published: "2026-06-06",
      verified: true,
    },
  ];
  return pool.slice(0, count);
}

function makeHkSources(count: number): SignalSource[] {
  const pool: SignalSource[] = [
    {
      id: "hk-1",
      url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf",
      title: "Tencent Holdings 0700.HK Interim Results Filing",
      domain: "hkexnews.hk",
      source_type: "hkex_filing",
      section_path: "MD&A > Online Advertising",
      page_number: 8,
      quote: "WeChat Video Accounts AI targeting lifted gross margin to 54.2%.",
      retrieval_method: "page_index",
      published: "2026-08-14",
      verified: true,
    },
    {
      id: "hk-2",
      url: "https://www.reuters.com/markets/asia/tencent-buyback-pace",
      title: "Tencent sustains daily HKEX share repurchase cadence",
      domain: "reuters.com",
      source_type: "web_news",
      quote: "Steady buybacks support pullback floors on Hong Kong sessions.",
      retrieval_method: "hybrid_rrf",
      published: "2026-08-16",
      verified: true,
    },
    {
      id: "hk-3",
      url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700-nextday.pdf",
      title: "HKEX Next Day Disclosure Return — Share Repurchase",
      domain: "hkexnews.hk",
      source_type: "hkex_filing",
      section_path: "Part II > Repurchase Summary",
      page_number: 2,
      quote: "Daily share repurchases totaled HK$1.0B across consecutive sessions.",
      retrieval_method: "page_index",
      published: "2026-08-17",
      verified: true,
    },
    {
      id: "hk-4",
      url: "https://finance.yahoo.com/quote/0700.HK",
      title: "0700.HK Live Price & Technical Snapshot",
      domain: "finance.yahoo.com",
      source_type: "market_data",
      quote: "Price holds cleanly above 20d SMA HK$396.00.",
      retrieval_method: "live_snapshot",
      published: "2026-08-18",
      verified: true,
    },
    {
      id: "hk-5",
      url: "https://www.hkma.gov.hk/eng/news-and-media/press-releases/2026/08",
      title: "HKMA Monetary & Liquidity Bulletin",
      domain: "hkma.gov.hk",
      source_type: "fred_macro",
      quote: "Hong Kong interbank liquidity conditions remain orderly.",
      retrieval_method: "hybrid_rrf",
      published: "2026-08-19",
      verified: true,
    },
  ];
  return pool.slice(0, count);
}

function makeUsCard(overrides: Partial<RawStateCard> = {}): RawStateCard {
  return {
    id: 249,
    ticker: "NVDA",
    run_id: "run-249",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line:
      "Blackwell rack deliveries lift datacenter revenue [1] while packaging stays tight [2].",
    key_catalyst: "Data Center revenue expanded 42% YoY [1].",
    key_risk: "Invalidated on daily close below $180.00.",
    confidence: 0.9,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [
      { ticker: "TSM", direction: "▲", reason: "CoWoS packaging booked through Q4." },
    ],
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Momentum holds above 20d SMA [1].",
        invalidated_if: "Daily close below $180.00",
      },
      medium: {
        stance: "BUY",
        conviction: 5,
        why: "Gross-margin expansion lifts FY2027 visibility [1].",
        invalidated_if: "Hyperscaler capex guidance cut >10%",
      },
    },
    raw_pipeline_state: {
      prices: [{ ticker: "NVDA", price: 196.4, change_1d_pct: 1.8, currency: "USD" }],
      technicals: [
        {
          ticker: "NVDA",
          current_price: 196.4,
          sma_20: 188.2,
          sma_50: 176.5,
          support_level: 182.0,
          resistance_level: 229.2,
          rsi_14: 61.4,
          trend: "Uptrend",
        },
      ],
    },
    numerical_claims: [
      {
        claim: "Data Center revenue expanded 42% YoY.",
        verified: true,
        source: "NVIDIA Form 10-Q p. 14",
      },
    ],
    sources: makeUsSources(1),
    sector_context: "AI Semiconductors",
    analysis_text: [
      "## THESIS",
      "Blackwell rack deliveries lift datacenter revenue [1].",
      "",
      "## EVIDENCE",
      "- Form 10-Q confirms Data Center revenue surged 42% YoY [1].",
    ].join("\n"),
    rag_metadata: {
      total_results: 1,
      page_index_hits: 1,
      hybrid_hits: 0,
      memory_hits: 0,
    },
    created_at: "2026-12-20T12:00:00Z",
    status: "published",
    ...overrides,
  };
}

function makeHkCard(overrides: Partial<RawStateCard> = {}): RawStateCard {
  return makeUsCard({
    id: 700,
    ticker: "0700.HK",
    run_id: "run-700",
    agent_id: 2,
    one_line:
      "WeChat Video Accounts AI ad targeting lifts gross margin to 54.2% [1].",
    key_catalyst: "High-margin ad mix expands alongside daily HKEX buybacks [1].",
    key_risk: "Invalidated on daily close below HK$386.00.",
    sector_context: "HKEX Internet & Platforms",
    raw_pipeline_state: {
      prices: [{ ticker: "0700.HK", price: 418.0, change_1d_pct: 1.7, currency: "HKD" }],
      technicals: [
        {
          ticker: "0700.HK",
          current_price: 418.0,
          sma_20: 396.0,
          sma_50: 386.0,
          support_level: 386.0,
          resistance_level: 460.0,
          rsi_14: 60.2,
          trend: "Uptrend",
        },
      ],
    },
    sources: makeHkSources(1),
    ...overrides,
  });
}

function renderSignalDetail(cardId = 249) {
  mockCardParamId = String(cardId);
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <SignalDetailPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mockCardParamId = "249";
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTradeJournal();

  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

  const defaultCard = makeUsCard();
  mockFetchSignalCard.mockResolvedValue(defaultCard);
  mockFetchSignalPredictions.mockResolvedValue([RESOLVED_PREDICTION]);
  mockFetchSignals.mockResolvedValue({
    items: [defaultCard],
    total: 1,
    page: 1,
    page_size: 16,
  });
  mockFetchAgents.mockResolvedValue(MOCK_AGENTS);
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTradeJournal();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Backend chief_strategist_memory.py Static Contracts & Privacy (5)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend chief_strategist_memory.py Hardening & Privacy Contracts (5 tests)", () => {
  // 1
  it("1. verifies _normalize_email, _safe_nonneg_int, and _safe_unit_float hardening helpers in chief_strategist_memory.py", () => {
    const source = fs.readFileSync(MEMORY_REPO_PATH, "utf8");

    expect(source).toContain("def _normalize_email(email: str | None) -> str | None:");
    expect(source).toContain("isinstance(email, str)");
    expect(source).toContain("email.strip().lower()");

    expect(source).toContain("def _safe_nonneg_int(value: Any) -> int:");
    expect(source).toContain("isinstance(value, bool)");
    expect(source).toContain("math.isfinite");
    expect(source).toContain("max(0,");

    expect(source).toContain("def _safe_unit_float(value: Any) -> float | None:");
    expect(source).toContain("max(0.0, min(1.0,");
  });

  // 2
  it("2. verifies get_lessons and upsert_lessons apply _normalize_email, legacy mixed-case canonicalization, and sanitized fields", () => {
    const source = fs.readFileSync(MEMORY_REPO_PATH, "utf8");

    expect(source.match(/_normalize_email\s*\(/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(source).toContain("func.lower(func.trim(chief_strategist_memory.c.user_email))");
    expect(source).toContain("clean_lessons = str(lessons or \"\").strip()");
    expect(source).toContain("clean_sample_size = _safe_nonneg_int(sample_size)");
    expect(source).toContain("clean_hit_rate = _safe_unit_float(hit_rate)");
    expect(source).toContain("user_email=normalized");
  });

  // 3
  it("3. verifies backend/tests/test_chief_memory_repo_hardening.py defines strictly 5 pytest tests covering all hardening contracts", () => {
    const testSource = fs.readFileSync(MEMORY_TEST_PATH, "utf8");
    const testDefs = testSource.match(/^(?:async\s+)?def\s+test_[a-z0-9_]+\s*\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);

    expect(testSource).toContain("  Dev@Local ");
    expect(testSource).toContain("dev@local");
    expect(testSource).toContain('float("nan")');
    expect(testSource).toContain('float("inf")');
    expect(testSource).toContain("1.5");
    expect(testSource).toContain("-0.2");
  });

  // 4
  it("4. enforces strict Next.js 16 default-only export and isSafeHttpCitationUrl citation link guards on app/signals/[id]/page.tsx", () => {
    expect(Object.keys(SignalDetailModule)).toEqual(["default"]);
    expect(typeof SignalDetailModule.default).toBe("function");

    const source = fs.readFileSync(SIGNAL_DETAIL_PAGE_PATH, "utf8");
    expect(source.match(/^[ \t]*export\s+/gm)).toEqual(["export "]);
    expect(
      source.match(/^[ \t]*export\s+default\s+function\s+SignalDetailPage\b/gm),
    ).toHaveLength(1);

    expect(source).toContain("isSafeHttpCitationUrl");
    expect(source.match(/\bisSafeHttpCitationUrl\s*\(/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    // Old raw /^https?:\/\//i external href checks removed from MarkdownBlock & SourcePackGrid
    expect(source).not.toContain('href={url || "#source-pack"}');
    expect(source).not.toContain("hasHttpUrl");
  });

  // 5
  it("5. enforces privacy & copy hygiene (0 host paths, 0 personal handles, 0 duplicate checkmarks) across all 4 Track 249B deliverables", () => {
    expect(`bad ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`bad ${FORBIDDEN_MAC_PATH}demo`).toContain(FORBIDDEN_MAC_PATH);
    expect(`bad ${FORBIDDEN_HOME_PATH}demo`).toContain(FORBIDDEN_HOME_PATH);
    expect(`bad ${FORBIDDEN_HANDLE}`).toContain(FORBIDDEN_HANDLE);
    expect(`bad ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of ALL_TRACK_DELIVERABLES) {
      const raw = fs.readFileSync(filePath, "utf8");
      const label = path.relative(REPO_ROOT, filePath).replace(/\\/g, "/");
      expect(raw, `${label} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label} Linux path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${label} personal handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${label} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — app/signals/[id]/page.tsx 13-Layer Static Audits & URL Safety (4)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — SignalDetailPage 13-Layer CI Fortress Static Audits & URL Safety (4 tests)", () => {
  // 6
  it("6. passes Layers 1–12 static scan on app/signals/[id]/page.tsx with non-vacuous positive & negative proofs", () => {
    expect(findAlphaTokens(" bg-slate-100/80 border-[var(--al-gold)]/50 ")).toEqual([
      "bg-slate-100/80",
      "border-[var(--al-gold)]/50",
    ]);
    expect(findAlphaTokens(" bg-slate-100 border-[var(--al-outline)] ")).toEqual([]);

    const raw = fs.readFileSync(SIGNAL_DETAIL_PAGE_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(BACKDROP_FILTER_RE);
      expect(content).not.toMatch(COLOR_MIX_RE);
      expect(findAlphaTokens(content, false)).toEqual([]);
    }
  });

  // 7
  it("7. passes Layer 13 static scan (0 rgba/hsla, 0 hex-alpha, 0 slash-alpha) on app/signals/[id]/page.tsx", () => {
    expect(LAYER_13A_RGBA_HSLA_RE.test(`${["rg", "ba"].join("")}(15,23,42,0.5)`)).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#1e293b80")).toBe(true);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(1 0 0 / 10%)")).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#1e293b")).toBe(false);

    const raw = fs.readFileSync(SIGNAL_DETAIL_PAGE_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(content).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    }
  });

  // 8
  it("8. verifies signal-detail-sources-pill static markup uses solid Light/Dark editorial classes, FileText SVG, and mobile wrap safety", () => {
    const source = fs.readFileSync(SIGNAL_DETAIL_PAGE_PATH, "utf8");

    expect(source).toContain('data-testid="signal-detail-sources-pill"');
    expect(source).toContain("const citedSourcesCount = Array.isArray(card.sources) ? card.sources.length : 0;");
    expect(source).toContain('<FileText className="size-3 shrink-0" aria-hidden="true" />');
    for (const token of NEUTRAL_PILL_CLASSES) {
      expect(source).toContain(token);
    }
  });

  // 9
  it("9. verifies isSafeHttpCitationUrl accepts clean US SEC & HKEX URLs and rejects dangerous or malformed URI schemes", () => {
    expect(
      isSafeHttpCitationUrl("https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm"),
    ).toBe(true);
    expect(
      isSafeHttpCitationUrl("  https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf  "),
    ).toBe(true);
    expect(isSafeHttpCitationUrl("http://example.com/report")).toBe(true);

    for (const bad of [
      "",
      "   ",
      null,
      undefined,
      "javascript:alert(1)",
      "JAVASCRIPT:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "https://sec.gov/path with spaces",
      "https://",
      "/relative/path",
    ]) {
      expect(isSafeHttpCitationUrl(bad)).toBe(false);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Rendered <SignalDetailPage /> Cited Sources Pill & DOM Audits (11)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <SignalDetailPage /> Cited Sources Pill, Safe Links & 13-Layer DOM Audits (11 tests)", () => {
  // 10
  it("10. cleanly omits signal-detail-sources-pill when card.sources is empty ([]) while preserving header metadata", async () => {
    const card = makeUsCard({ sources: [] });
    mockFetchSignalCard.mockResolvedValue(card);
    mockFetchSignals.mockResolvedValue({ items: [card], total: 1, page: 1, page_size: 16 });

    renderSignalDetail(249);

    const masthead = await screen.findByRole("region", {
      name: /signal tear-sheet masthead/i,
    });
    expect(within(masthead).getByText("Card #249")).toBeInTheDocument();
    expect(within(masthead).queryByTestId("signal-detail-sources-pill")).toBeNull();
  });

  // 11
  it("11. omits signal-detail-sources-pill when card.sources is undefined even if article_evidence exists", async () => {
    const card = makeUsCard({
      sources: undefined,
      article_evidence: [
        {
          link: "https://www.reuters.com/technology/nvda-article",
          title: "Fallback article evidence",
          source: "reuters.com",
          condensed_summary: "Supply chain check.",
        },
      ],
    });
    mockFetchSignalCard.mockResolvedValue(card);
    mockFetchSignals.mockResolvedValue({ items: [card], total: 1, page: 1, page_size: 16 });

    renderSignalDetail(249);

    const masthead = await screen.findByRole("region", {
      name: /signal tear-sheet masthead/i,
    });
    expect(within(masthead).getByText("Card #249")).toBeInTheDocument();
    expect(within(masthead).queryByTestId("signal-detail-sources-pill")).toBeNull();
  });

  // 12
  it("12. renders singular '1 source' pill with FileText SVG, tabular-nums, and non-interactive span on US NVDA tear-sheet", async () => {
    const card = makeUsCard({ sources: makeUsSources(1) });
    mockFetchSignalCard.mockResolvedValue(card);
    mockFetchSignals.mockResolvedValue({ items: [card], total: 1, page: 1, page_size: 16 });

    renderSignalDetail(249);

    const masthead = await screen.findByRole("region", {
      name: /signal tear-sheet masthead/i,
    });
    const pill = within(masthead).getByTestId("signal-detail-sources-pill");
    expect(pill.tagName).toBe("SPAN");
    expect(pill.closest("a, button")).toBeNull();
    expect(pill).toHaveTextContent("1 source");
    expect(pill).not.toHaveTextContent("1 sources");
    expect(pill.querySelectorAll("svg")).toHaveLength(1);
    for (const cls of NEUTRAL_PILL_CLASSES) {
      expect(pill.className).toContain(cls);
    }
  });

  // 13
  it("13. renders plural '5 sources' pill on US NVDA tear-sheet without disturbing Pin -> Mark Reviewed masthead order", async () => {
    const card = makeUsCard({ sources: makeUsSources(5) });
    mockFetchSignalCard.mockResolvedValue(card);
    mockFetchSignals.mockResolvedValue({ items: [card], total: 1, page: 1, page_size: 16 });

    renderSignalDetail(249);

    const masthead = await screen.findByRole("region", {
      name: /signal tear-sheet masthead/i,
    });
    const pill = within(masthead).getByTestId("signal-detail-sources-pill");
    expect(pill).toHaveTextContent("5 sources");
    expect(pill.querySelectorAll("svg")).toHaveLength(1);

    const pinBtn = within(masthead).getByTestId("signal-detail-pin-btn");
    const reviewedBtn = within(masthead).getByTestId("signal-detail-reviewed-btn");
    expect(pinBtn.nextElementSibling).toBe(reviewedBtn);
  });

  // 14
  it("14. renders singular '1 source' pill on HKEX 0700.HK tear-sheet alongside HK$ price geometry", async () => {
    const hkCard = makeHkCard({ sources: makeHkSources(1) });
    mockFetchSignalCard.mockResolvedValue(hkCard);
    mockFetchSignalPredictions.mockResolvedValue([]);
    mockFetchSignals.mockResolvedValue({
      items: [hkCard],
      total: 1,
      page: 1,
      page_size: 16,
    });

    renderSignalDetail(700);

    const masthead = await screen.findByRole("region", {
      name: /signal tear-sheet masthead/i,
    });
    expect(within(masthead).getByRole("heading", { name: "0700.HK" })).toBeInTheDocument();
    const pill = within(masthead).getByTestId("signal-detail-sources-pill");
    expect(pill).toHaveTextContent("1 source");
    expect(pill.querySelectorAll("svg")).toHaveLength(1);

    const priceStrip = screen.getByTestId("price-technical-strip");
    expect(within(priceStrip).getByTestId("tech-cell-spot")).toHaveTextContent("HK$418.00");
  });

  // 15
  it("15. renders plural '5 sources' pill on HKEX 0700.HK tear-sheet alongside sibling desk stepper", async () => {
    const hkCard = makeHkCard({ id: 700, agent_id: 2, sources: makeHkSources(5) });
    const hkSibling = makeHkCard({
      id: 701,
      agent_id: 1,
      signal: "NEUTRAL",
      sources: makeHkSources(2),
    });
    mockFetchSignalCard.mockResolvedValue(hkCard);
    mockFetchSignalPredictions.mockResolvedValue([]);
    mockFetchSignals.mockResolvedValue({
      items: [hkCard, hkSibling],
      total: 2,
      page: 1,
      page_size: 16,
    });

    renderSignalDetail(700);

    const masthead = await screen.findByRole("region", {
      name: /signal tear-sheet masthead/i,
    });
    const pill = within(masthead).getByTestId("signal-detail-sources-pill");
    expect(pill).toHaveTextContent("5 sources");
    expect(pill.querySelectorAll("svg")).toHaveLength(1);
    expect(await screen.findByTestId("sibling-desk-stepper")).toBeInTheDocument();
  });

  // 16
  it("16. guards SourcePackGrid external citation links with isSafeHttpCitationUrl, suppressing unsafe URI schemes and whitespace URLs", async () => {
    const mixedSources: SignalSource[] = [
      {
        id: "safe-sec",
        url: "  https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm  ",
        title: "Safe SEC Filing",
        domain: "sec.gov",
        source_type: "sec_filing",
        verified: true,
      },
      {
        id: "bad-js",
        url: "javascript:alert(1)",
        title: "Unsafe JS Source",
        domain: "malicious.example",
        source_type: "web_news",
        verified: false,
      },
      {
        id: "bad-data",
        url: "data:text/html,<script>alert(1)</script>",
        title: "Unsafe Data Source",
        domain: "malicious.example",
        source_type: "web_news",
        verified: false,
      },
      {
        id: "bad-space",
        url: "https://example.com/bad path",
        title: "Unsafe Space URL Source",
        domain: "example.com",
        source_type: "web_news",
        verified: false,
      },
      {
        id: "bad-file",
        url: "file:///etc/passwd",
        title: "Unsafe File URL Source",
        domain: "local",
        source_type: "web_news",
        verified: false,
      },
    ];
    const card = makeUsCard({ sources: mixedSources });
    mockFetchSignalCard.mockResolvedValue(card);
    mockFetchSignals.mockResolvedValue({ items: [card], total: 1, page: 1, page_size: 16 });

    renderSignalDetail(249);

    await screen.findByTestId("signal-detail-sources-pill");
    const sourcePack = document.getElementById("source-pack") as HTMLElement;
    expect(sourcePack).toBeTruthy();

    // Only the safe trimmed SEC URL gets an external <a href>
    const safeLink = within(sourcePack).getByRole("link", { name: "Open Safe SEC Filing" });
    expect(safeLink).toHaveAttribute(
      "href",
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    );
    expect(safeLink).toHaveAttribute("target", "_blank");
    expect(safeLink).toHaveAttribute("rel", "noopener noreferrer");

    expect(within(sourcePack).queryByRole("link", { name: "Open Unsafe JS Source" })).toBeNull();
    expect(within(sourcePack).queryByRole("link", { name: "Open Unsafe Data Source" })).toBeNull();
    expect(within(sourcePack).queryByRole("link", { name: "Open Unsafe Space URL Source" })).toBeNull();
    expect(within(sourcePack).queryByRole("link", { name: "Open Unsafe File URL Source" })).toBeNull();

    for (const anchor of Array.from(sourcePack.querySelectorAll("a"))) {
      const href = anchor.getAttribute("href") ?? "";
      expect(isSafeHttpCitationUrl(href)).toBe(true);
    }
  });

  // 17
  it("17. guards MarkdownBlock prose links with isSafeHttpCitationUrl, preserving safe HTTPS links and neutralizing unsafe schemes", async () => {
    const card = makeUsCard({
      sources: makeUsSources(1),
      analysis_text: [
        "## EVIDENCE",
        "- Verified filing link: [SEC 10-Q](https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm).",
        "- Blocked script link: [Bad Script](javascript:alert(1)) and [Bad Data](data:text/html,boom).",
      ].join("\n"),
    });
    mockFetchSignalCard.mockResolvedValue(card);
    mockFetchSignals.mockResolvedValue({ items: [card], total: 1, page: 1, page_size: 16 });

    renderSignalDetail(249);

    const evidenceSection = await screen.findByTestId("memo-section-evidence");
    const secLink = within(evidenceSection).getByRole("link", { name: "SEC 10-Q" });
    expect(secLink).toHaveAttribute(
      "href",
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    );
    expect(secLink).toHaveAttribute("target", "_blank");
    expect(secLink).toHaveAttribute("rel", "noopener noreferrer");

    // Unsafe links must not render as <a> elements anywhere in the memo
    expect(within(evidenceSection).queryByRole("link", { name: "Bad Script" })).toBeNull();
    expect(within(evidenceSection).queryByRole("link", { name: "Bad Data" })).toBeNull();
    expect(within(evidenceSection).getByText("Bad Script").tagName).toBe("SPAN");
    expect(within(evidenceSection).getByText("Bad Data").tagName).toBe("SPAN");

    for (const anchor of Array.from(evidenceSection.querySelectorAll("a"))) {
      const href = anchor.getAttribute("href") ?? "";
      expect(href.toLowerCase()).not.toMatch(/^(?:javascript|data|vbscript|file):/);
    }
  });

  // 18
  it("18. omits signal-detail-sources-pill cleanly during loading and card-not-found error states", async () => {
    mockFetchSignalCard.mockReturnValueOnce(new Promise<SignalCard>(() => {}));
    const loadingView = renderSignalDetail(249);
    expect(screen.queryByTestId("signal-detail-sources-pill")).toBeNull();
    loadingView.unmount();

    mockFetchSignalCard.mockRejectedValueOnce(new Error("Signal not found"));
    renderSignalDetail(249);
    expect(await screen.findByText(/Signal card not found\./i)).toBeInTheDocument();
    expect(screen.queryByTestId("signal-detail-sources-pill")).toBeNull();
  });

  // 19
  it("19. enforces mobile 390x844 wrap safety and strictly 0 nested interactive controls across 5-source US and HKEX tear-sheets", async () => {
    for (const fixture of [
      { id: 249, card: makeUsCard({ sources: makeUsSources(5) }) },
      { id: 700, card: makeHkCard({ sources: makeHkSources(5) }) },
    ]) {
      mockFetchSignalCard.mockResolvedValue(fixture.card);
      mockFetchSignals.mockResolvedValue({
        items: [fixture.card],
        total: 1,
        page: 1,
        page_size: 16,
      });

      const view = renderSignalDetail(fixture.id);
      const pill = await screen.findByTestId("signal-detail-sources-pill");
      const metaStrip = pill.parentElement as HTMLElement;

      expect(pill.className).toContain("min-w-0");
      expect(pill.className).toContain("max-w-full");
      expect(pill.className).toContain("shrink-0");
      expect(pill.className).toContain("whitespace-nowrap");

      expect(metaStrip.className).toContain("min-w-0");
      expect(metaStrip.className).toContain("max-w-full");
      expect(metaStrip.className).toContain("flex-wrap");

      assertZeroNestedInteractives(view.container);
      view.unmount();
    }
  });

  // 20
  it("20. passes full 13-Layer CI Fortress rendered DOM audit across 0/1/5-source US & HKEX states plus open CitationDrawer", async () => {
    const variants = [
      { id: 249, card: makeUsCard({ sources: [] }), expectPill: null },
      { id: 249, card: makeUsCard({ sources: makeUsSources(1) }), expectPill: "1 source" },
      { id: 249, card: makeUsCard({ sources: makeUsSources(5) }), expectPill: "5 sources" },
      { id: 700, card: makeHkCard({ sources: makeHkSources(5) }), expectPill: "5 sources" },
    ];

    for (const variant of variants) {
      mockFetchSignalCard.mockResolvedValue(variant.card);
      mockFetchSignals.mockResolvedValue({
        items: [variant.card],
        total: 1,
        page: 1,
        page_size: 16,
      });

      const view = renderSignalDetail(variant.id);
      await screen.findByTestId("executive-summary-matrix");

      if (variant.expectPill) {
        expect(screen.getByTestId("signal-detail-sources-pill")).toHaveTextContent(
          variant.expectPill,
        );
      } else {
        expect(screen.queryByTestId("signal-detail-sources-pill")).toBeNull();
      }

      assertDomThirteenLayerClean(view.container, { allowBackdropScrim: false });

      if (variant.id === 700) {
        const coreRow = screen.getByTestId("thesis-row-core-thesis");
        const citeBtn = within(coreRow).getByRole("button", { name: /\[1\]/ });
        fireEvent.click(citeBtn);
        const drawer = await screen.findByRole("dialog", {
          name: /evidence & source provenance/i,
        });
        expect(drawer).toBeInTheDocument();
        assertDomThirteenLayerClean(document.body, { allowBackdropScrim: true });
      }

      view.unmount();
    }
  });
});
