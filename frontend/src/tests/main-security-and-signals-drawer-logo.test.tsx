/**
 * Cycle 254 — Track 254A (`390th` Vitest Suite Landmark, EXACTLY `20` tests):
 * Backend `config.py` / `main.py` Security Hardening Static Contracts +
 * Live `/signals` Inline Quick Inspect Drawer Canonical `24x24px` `<TickerLogo />`
 * Integration, US/HKEX Fallback & Prev/Next Recovery, Citation Safety &
 * Permanent 15-Layer CI Fortress Audit.
 *
 * - Block 1 — Backend `config.py`, `main.py` & Pytest Static Contracts (4 tests):
 *   1. Verifies `config.py` deduplicates `bootstrap_admin_emails` preserving order
 *      and defines `@property def sanitized_cors_origins(self) -> list[str]`.
 *   2. Verifies `main.py` defines pure-ASGI `SecurityHeadersMiddleware` (zero
 *      `BaseHTTPMiddleware`), registers it via `app.add_middleware`, and wires
 *      `settings.sanitized_cors_origins` into `CORSMiddleware`.
 *   3. Verifies `main.py` extracts `validate_production_settings(cfg: Any = settings)`
 *      wired into `lifespan` using `app.core.oauth` helpers, and verifies
 *      `test_main_security_and_config_hardening.py` defines strictly `5` pytest tests.
 *   4. Privacy & copy hygiene (`0` local host paths, `0` private handles, `0` double
 *      checkmarks) across all 5 Track 254A owned files.
 *
 * - Block 2 — Frontend `app/signals/page.tsx` Export & 15-Layer Fortress (4 tests):
 *   5. Enforces strict Next.js 16 default-only export on `app/signals/page.tsx`
 *      (zero named exports) and verifies `<TickerLogo ticker={card.ticker} size="sm"
 *      decorative />` alongside `signals-drawer-sources-pill` and `isSafeHttpCitationUrl`.
 *   6. Passes Layers 1–12 static scan on `app/signals/page.tsx` & `TickerLogo.tsx`
 *      with non-vacuous regex proof fixtures.
 *   7. Passes Layers 13 & 14 static scan on `app/signals/page.tsx` & `TickerLogo.tsx`
 *      with non-vacuous regex proof fixtures.
 *   8. Passes Layer 15 static security scan on `app/signals/page.tsx` & `TickerLogo.tsx`
 *      with non-vacuous regex proof fixtures.
 *
 * - Block 3 — Rendered `<SignalsPage />` Inline Quick Inspect Drawer (12 tests):
 *   9. Renders decorative `sm` (`24x24px`, `size-6`) `<TickerLogo />` inside
 *      `[role="dialog"]` header for US card `NVDA` (`/api/v1/logos/NVDA`).
 *  10. Renders decorative `sm` (`24x24px`) `<TickerLogo />` inside `[role="dialog"]`
 *      header for US card `MSFT` (`/api/v1/logos/MSFT`, `data-market="us"`).
 *  11. Renders decorative `sm` (`24x24px`) `<TickerLogo />` inside `[role="dialog"]`
 *      header for HKEX card `0700.HK` (`/api/v1/logos/0700.HK`, `data-market="hk"`).
 *  12. Canonicalizes shorthand lowercase HKEX ticker `700.hk` -> `/api/v1/logos/0700.HK`
 *      (`data-canonical-ticker="0700.HK"`) inside `[role="dialog"]` while preserving
 *      canonical `Open Desk →` href `/tickers?ticker=0700.HK`.
 *  13. Graceful `onError` monogram fallback for US `NVDA` (`NV`, solid Light/Dark
 *      slate tile) inside `[role="dialog"]` without disturbing header semantics.
 *  14. Graceful `onError` monogram fallback for HKEX `0700.HK` / `700.hk` (`70`, solid
 *      brushed-gold badge) and immediate `?` fallback with zero `<img>` for invalid
 *      path-traversal ticker input.
 *  15. Clean `onError` fallback recovery when stepping Prev / Next (and keyboard
 *      `ArrowRight` / `ArrowLeft`) across `NVDA` -> `MSFT` -> `0700.HK` -> `MSFT`.
 *  16. Coexists cleanly with solid `signals-drawer-sources-pill` (`FileText` icon)
 *      and enforces safe citation links via `isSafeHttpCitationUrl` (blocking
 *      `javascript:` / `data:` / `file:` URLs while keeping valid `https://` links).
 *  17. Preserves 1-click `Mark Reviewed` / `Reviewed` toggle inside `[role="dialog"]`
 *      synced with HKT `commute-review-store` (including HKEX `700.hk` -> `0700.HK`).
 *  18. Preserves `Ask Chat` (`openEvidenceChat` dispatch + close) and `Copy Brief`
 *      (`copyTextToClipboard` + `"Copied brief"` feedback) inside `[role="dialog"]`.
 *  19. Preserves `Escape`, close button, and backdrop mouseDown dismissal cleanly
 *      restoring `document.body.style.overflow`.
 *  20. Passes full live 15-Layer DOM audit on rendered `[role="dialog"]` across US
 *      `<img>`, HKEX `<img>`, `onError` fallback, and reviewed states.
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

import * as SignalsPageModule from "@/app/signals/page";
import SignalsPage from "@/app/signals/page";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import { getCommuteReviewedStorageKey } from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";

// ── API Mocks ────────────────────────────────────────────────────────────────

const mockFetchSignals = vi.fn();
const mockFetchAgents = vi.fn();
const mockFetchSignalCard = vi.fn();
const mockFetchPerformance = vi.fn();
const mockFetchWatchlist = vi.fn();
const mockFetchMarketCatalysts = vi.fn();
const mockFetchMarketQuotes = vi.fn();
const mockFetchMarketRegime = vi.fn();
const mockFetchMarketFx = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/signals",
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    fetchSignals: (...args: unknown[]) => mockFetchSignals(...args),
    fetchAgents: (...args: unknown[]) => mockFetchAgents(...args),
    fetchSignalCard: (...args: unknown[]) => mockFetchSignalCard(...args),
    fetchPerformance: (...args: unknown[]) => mockFetchPerformance(...args),
    fetchWatchlist: (...args: unknown[]) => mockFetchWatchlist(...args),
    fetchMarketCatalysts: (...args: unknown[]) =>
      mockFetchMarketCatalysts(...args),
    fetchMarketQuotes: (...args: unknown[]) => mockFetchMarketQuotes(...args),
    fetchMarketRegime: (...args: unknown[]) => mockFetchMarketRegime(...args),
    fetchMarketFx: (...args: unknown[]) => mockFetchMarketFx(...args),
    logoUrl: actual.logoUrl,
  };
});

// ── File Paths & Permanent 15-Layer CI Fortress Patterns ─────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const BACKEND_CONFIG_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "core",
  "config.py",
);
const BACKEND_MAIN_PATH = path.join(REPO_ROOT, "backend", "app", "main.py");
const BACKEND_HARDENING_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_main_security_and_config_hardening.py",
);
const SIGNALS_PAGE_PATH = path.join(SRC_ROOT, "app", "signals", "page.tsx");
const TICKER_LOGO_PATH = path.join(SRC_ROOT, "components", "TickerLogo.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "main-security-and-signals-drawer-logo.test.tsx",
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

const LAYER_15A_DYNAMIC_EXEC_RE =
  /\beval\s*\(|\bnew\s+Function\s*\(|\bsetTimeout\s*\(\s*["'`]|\bsetInterval\s*\(\s*["'`]/;
const LAYER_15B_DOM_HTML_SINK_RE =
  /\.innerHTML\s*=|\.outerHTML\s*=|\bdocument\.write(?:ln)?\s*\(|\.insertAdjacentHTML\s*\(/;
const LAYER_15C_JSX_BLANK_TARGET_RE =
  /\btarget\s*=\s*(?:["']_blank["']|\{\s*["'`]_blank["'`]\s*\})/;
const LAYER_15C_JSX_REL_VALUE_RE =
  /\brel\s*=\s*(?:["']([^"']*)["']|\{\s*["'`]([^"'`]*)["'`]\s*\})/;
const LAYER_15D_CLEARTEXT_HTTP_RE =
  /http:\/\/(?!localhost|127\.0\.0\.1|0\.0\.0\.0|www\.w3\.org|example\.)[a-z0-9.-]+/i;
const LAYER_15E_DOCUMENT_COOKIE_WRITE_RE = /\bdocument\.cookie\s*=/;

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

function findBlankTargetTagsWithoutRel(code: string): string[] {
  const violations: string[] = [];
  const tagRe = /<[a-zA-Z][\w.-]*(?:\s+(?:[^>"'{]|\{[^}]*\}|"[^"]*"|'[^']*')*)?>/g;
  let match: RegExpExecArray | null = tagRe.exec(code);
  while (match !== null) {
    const tag = match[0];
    if (LAYER_15C_JSX_BLANK_TARGET_RE.test(tag)) {
      const relMatch = LAYER_15C_JSX_REL_VALUE_RE.exec(tag);
      const relVal = (relMatch?.[1] ?? relMatch?.[2] ?? "").toLowerCase();
      if (!relVal.includes("noopener") || !relVal.includes("noreferrer")) {
        violations.push(tag);
      }
    }
    match = tagRe.exec(code);
  }
  return violations;
}

function assertDomFifteenLayerClean(root: HTMLElement): void {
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

// ── Shared Test Fixtures ─────────────────────────────────────────────────────

const MOCK_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain & semiconductor checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Value Analyst",
    description: "Valuation & margin-of-safety checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Momentum Analyst",
    description: "Trend & technical breakout checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeCard(overrides: Partial<SignalCard>): SignalCard {
  return {
    id: 901,
    ticker: "NVDA",
    run_id: "run-901",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    one_line: "CoWoS wafer allocations expand into 2H hyperscaler rack ramps.",
    key_catalyst: "Blackwell rack deliveries beat Q3 shipment cadence.",
    key_risk: "Export licensing delays slow regional datacenter rollouts.",
    confidence: 0.91,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [
      {
        id: "src-safe-1",
        title: "NVIDIA FY26 Form 10-K",
        domain: "sec.gov",
        url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10k.htm",
        page_number: 42,
        section_path: "Item 7 > Data Center",
        quote: "Data center compute revenue grew 94% year-over-year.",
      },
    ],
    numerical_claims: [],
    sector_context: "AI & Semiconductors",
    analysis_text:
      "## THESIS\nCoWoS wafer allocations expand into 2H hyperscaler rack ramps.",
    created_at: "2026-12-26T00:00:00Z",
    status: "published",
    ...overrides,
  };
}

const NVDA_CARD = makeCard({
  id: 901,
  ticker: "NVDA",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 5,
  confidence: 0.91,
  created_at: "2026-12-26T00:00:00Z",
});

const MSFT_CARD = makeCard({
  id: 902,
  ticker: "MSFT",
  agent_id: 3,
  signal: "NEUTRAL",
  conviction: 3,
  confidence: 0.84,
  one_line: "Azure AI growth offsets elevated datacenter depreciation.",
  analysis_text:
    "## THESIS\nAzure AI growth offsets elevated datacenter depreciation.",
  created_at: "2026-12-25T23:00:00Z",
});

const HK_TENCENT_CARD = makeCard({
  id: 903,
  ticker: "0700.HK",
  agent_id: 2,
  signal: "BULLISH",
  conviction: 4,
  confidence: 0.88,
  one_line: "WeChat Video Accounts AI ad load lifts operating margin.",
  analysis_text:
    "## THESIS\nWeChat Video Accounts AI ad load lifts operating margin.",
  sources: [
    {
      id: "src-hk-1",
      title: "Tencent Holdings HKEX Interim Report",
      domain: "hkexnews.hk",
      url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf",
      page_number: 18,
      section_path: "Management Discussion > Online Advertising",
      quote: "Marketing services revenue rose 19% year-on-year.",
    },
  ],
  created_at: "2026-12-25T22:00:00Z",
});

function mockCards(items: SignalCard[]): void {
  mockFetchSignals.mockResolvedValue({
    items,
    total: items.length,
    page: 1,
    page_size: 12,
  });
}

function renderSignalsPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <SignalsPage />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function readStoredReviewed(): string[] {
  const raw = window.localStorage.getItem(getCommuteReviewedStorageKey());
  if (!raw) return [];
  return JSON.parse(raw) as string[];
}

async function openQuickInspectFor(card: SignalCard): Promise<HTMLElement> {
  const btn = await screen.findByRole("button", {
    name: `Quick inspect ${card.ticker} signal #${card.id}`,
  });
  fireEvent.click(btn);
  return screen.findByRole("dialog", { name: /signal quick inspect/i });
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  document.body.style.overflow = "";

  mockFetchAgents.mockResolvedValue(MOCK_AGENTS);
  mockFetchSignalCard.mockResolvedValue(null);
  mockFetchPerformance.mockResolvedValue(null);
  mockFetchWatchlist.mockResolvedValue([]);
  mockFetchMarketCatalysts.mockResolvedValue({
    as_of: "2026-12-26T00:00:00Z",
    items: [],
  });
  mockFetchMarketQuotes.mockResolvedValue({
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: 1766707200,
    count: 0,
    rows: [],
  });
  mockFetchMarketRegime.mockResolvedValue(null);
  mockFetchMarketFx.mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-26T00:00:00Z",
    source: "yfinance",
    cached: true,
  });
  mockCards([NVDA_CARD, MSFT_CARD, HK_TENCENT_CARD]);
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Backend config.py, main.py & Pytest Hardening Contracts (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend config.py, main.py & Pytest Hardening Contracts (4 tests)", () => {
  const configSrc = fs.readFileSync(BACKEND_CONFIG_PATH, "utf8");
  const mainSrc = fs.readFileSync(BACKEND_MAIN_PATH, "utf8");
  const backendTestSrc = fs.readFileSync(BACKEND_HARDENING_TEST_PATH, "utf8");

  it("1. verifies backend/app/core/config.py deduplicates bootstrap_admin_emails and defines sanitized_cors_origins", () => {
    expect(configSrc).toContain("def bootstrap_admin_emails(self) -> list[str]:");
    expect(configSrc).toContain("dict.fromkeys(");
    expect(configSrc).toContain("def sanitized_cors_origins(self) -> list[str]:");
    expect(configSrc).toContain('origin != "*"');
    expect(configSrc).toContain('origin.rstrip("/")');
  });

  it("2. verifies backend/app/main.py registers pure-ASGI SecurityHeadersMiddleware and sanitized_cors_origins", () => {
    expect(mainSrc).toContain("class SecurityHeadersMiddleware:");
    expect(mainSrc).not.toMatch(
      /from\s+starlette\.middleware\.base\s+import\s+BaseHTTPMiddleware/,
    );
    expect(mainSrc).not.toMatch(
      /class\s+SecurityHeadersMiddleware\s*\(\s*BaseHTTPMiddleware/,
    );
    expect(mainSrc).toContain(
      "async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:",
    );
    expect(mainSrc).toContain('b"x-content-type-options", b"nosniff"');
    expect(mainSrc).toContain('b"x-frame-options", b"DENY"');
    expect(mainSrc).toContain(
      'b"referrer-policy", b"strict-origin-when-cross-origin"',
    );
    expect(mainSrc).toContain(
      'b"permissions-policy", b"camera=(), microphone=(), geolocation=()"',
    );
    expect(mainSrc).toContain("app.add_middleware(SecurityHeadersMiddleware)");
    expect(mainSrc).toContain("allow_origins=settings.sanitized_cors_origins");
  });

  it("3. verifies validate_production_settings in main.py and exact 5 pytest tests in backend hardening suite", () => {
    expect(mainSrc).toContain(
      "from app.core.oauth import MIN_PRODUCTION_SESSION_SECRET_LEN, _is_real_secret",
    );
    expect(mainSrc).toContain(
      "def validate_production_settings(cfg: Any = settings) -> None:",
    );
    expect(mainSrc).toContain("validate_production_settings(settings)");
    expect(mainSrc).toContain(
      "COOKIE_SECURE must be True when APP_ENV=production.",
    );
    expect(mainSrc).toContain(
      "CORS_ORIGINS must not contain '*' when allow_credentials is enabled in production.",
    );

    const testDefs = backendTestSrc.match(/^(?:async\s+)?def\s+test_[a-zA-Z0-9_]+\s*\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);
  });

  it("4. enforces privacy and copy hygiene across all 5 Track 254A owned files", () => {
    for (const filePath of [
      BACKEND_CONFIG_PATH,
      BACKEND_MAIN_PATH,
      BACKEND_HARDENING_TEST_PATH,
      SIGNALS_PAGE_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name} Windows host path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${name} macOS host path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${name} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${name} handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${name} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Frontend app/signals/page.tsx Export & 15-Layer Fortress (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Frontend app/signals/page.tsx Export & 15-Layer Fortress (4 tests)", () => {
  const signalsPageRaw = fs.readFileSync(SIGNALS_PAGE_PATH, "utf8");
  const signalsPageCode = stripCommentsPreserveLines(signalsPageRaw);
  const tickerLogoCode = stripCommentsPreserveLines(
    fs.readFileSync(TICKER_LOGO_PATH, "utf8"),
  );

  it("5. enforces strict Next.js 16 default-only export on app/signals/page.tsx and TickerLogo drawer wiring", () => {
    expect(Object.keys(SignalsPageModule)).toEqual(["default"]);
    expect(typeof SignalsPageModule.default).toBe("function");

    const exportLines = (
      signalsPageCode.match(/^[ \t]*export\b.*$/gm) ?? []
    ).map((line) => line.trim());
    expect(exportLines).toEqual(["export default function SignalsPage() {"]);

    expect(signalsPageCode).toContain(
      'import { TickerLogo } from "@/components/TickerLogo";',
    );
    expect(signalsPageCode).toContain(
      '<TickerLogo ticker={card.ticker} size="sm" decorative />',
    );
    expect(signalsPageCode).toContain('data-testid="signals-drawer-sources-pill"');
    expect(signalsPageCode).toContain("isSafeHttpCitationUrl(src.url)");
  });

  it("6. passes Layers 1–12 static scan on app/signals/page.tsx & TickerLogo.tsx with non-vacuous fixtures", () => {
    const cm = ["color", "mix"].join("-");
    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(
      true,
    );
    expect(COLOR_MIX_RE.test(`${cm}(in srgb, white 50%, transparent)`)).toBe(
      true,
    );
    expect(findNonScrimAlphaTokens(" bg-slate-900/40 ")).toEqual([
      "bg-slate-900/40",
    ]);
    expect(findNonScrimAlphaTokens(" bg-black/45 dark:bg-black/65 ")).toEqual(
      [],
    );

    for (const [label, src] of [
      ["signals/page.tsx", signalsPageCode],
      ["TickerLogo.tsx", tickerLogoCode],
    ] as const) {
      expect(src, `${label} glass`).not.toMatch(AL_GLASS_RE);
      expect(src, `${label} backdrop-blur`).not.toMatch(BACKDROP_BLUR_RE);
      expect(src, `${label} backdrop-filter`).not.toMatch(BACKDROP_FILTER_RE);
      expect(src, `${label} color-mix`).not.toMatch(COLOR_MIX_RE);
      expect(findNonScrimAlphaTokens(src), `${label} non-scrim alpha`).toEqual(
        [],
      );
    }
  });

  it("7. passes Layers 13 & 14 static scan on app/signals/page.tsx & TickerLogo.tsx with non-vacuous fixtures", () => {
    const fakeRgba = `${["rg", "ba"].join("")}(15, 23, 42, 0.5)`;
    const fakeJsHref = `href="${["java", "script"].join("")}:alert(1)"`;
    expect(LAYER_13A_RGBA_HSLA_RE.test(fakeRgba)).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#fef9eb80")).toBe(true);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(1 0 0 / 10%)")).toBe(true);
    expect(LAYER_14A_LITERAL_UNSAFE_HREF_RE.test(fakeJsHref)).toBe(true);
    expect(
      LAYER_14A_LITERAL_UNSAFE_HREF_RE.test('href="https://www.sec.gov/10k"'),
    ).toBe(false);

    for (const [label, src] of [
      ["signals/page.tsx", signalsPageCode],
      ["TickerLogo.tsx", tickerLogoCode],
    ] as const) {
      expect(src, `${label} rgba/hsla`).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(src, `${label} hex-alpha`).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(src, `${label} slash-alpha`).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(src, `${label} unsafe href`).not.toMatch(
        LAYER_14A_LITERAL_UNSAFE_HREF_RE,
      );
      expect(src, `${label} dangerous HTML`).not.toMatch(
        LAYER_14A_DANGEROUS_HTML_RE,
      );
    }
  });

  it("8. passes Layer 15 static security scan on app/signals/page.tsx & TickerLogo.tsx with non-vacuous fixtures", () => {
    expect(LAYER_15A_DYNAMIC_EXEC_RE.test('eval("1+1")')).toBe(true);
    expect(LAYER_15B_DOM_HTML_SINK_RE.test("el.innerHTML = x")).toBe(true);
    expect(
      findBlankTargetTagsWithoutRel('<a href="https://a.com" target="_blank">x</a>'),
    ).toHaveLength(1);
    expect(
      findBlankTargetTagsWithoutRel(
        '<a href="https://a.com" target="_blank" rel="noopener noreferrer">x</a>',
      ),
    ).toEqual([]);
    expect(LAYER_15D_CLEARTEXT_HTTP_RE.test("http://api.insecure.io/v1")).toBe(
      true,
    );
    expect(LAYER_15D_CLEARTEXT_HTTP_RE.test("http://localhost:8000/api")).toBe(
      false,
    );
    expect(LAYER_15E_DOCUMENT_COOKIE_WRITE_RE.test('document.cookie = "a=1"')).toBe(
      true,
    );

    for (const [label, src] of [
      ["signals/page.tsx", signalsPageCode],
      ["TickerLogo.tsx", tickerLogoCode],
    ] as const) {
      expect(src, `${label} dynamic exec`).not.toMatch(LAYER_15A_DYNAMIC_EXEC_RE);
      expect(src, `${label} DOM HTML sink`).not.toMatch(
        LAYER_15B_DOM_HTML_SINK_RE,
      );
      expect(
        findBlankTargetTagsWithoutRel(src),
        `${label} reverse tabnabbing`,
      ).toEqual([]);
      expect(src, `${label} cleartext HTTP`).not.toMatch(
        LAYER_15D_CLEARTEXT_HTTP_RE,
      );
      expect(src, `${label} document.cookie`).not.toMatch(
        LAYER_15E_DOCUMENT_COOKIE_WRITE_RE,
      );
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Rendered <SignalsPage /> Inline Quick Inspect Drawer (12 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <SignalsPage /> Inline Quick Inspect Drawer (12 tests)", () => {
  it("9. renders decorative 24x24px <TickerLogo /> inside [role=dialog] header for US NVDA", async () => {
    renderSignalsPage();
    const dialog = await openQuickInspectFor(NVDA_CARD);

    const img = within(dialog).getByTestId("ticker-logo-img");
    expect(img.tagName).toBe("IMG");
    expect(img).toHaveAttribute("width", "24");
    expect(img).toHaveAttribute("height", "24");
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveAttribute("aria-hidden", "true");
    expect(img).toHaveAttribute("data-canonical-ticker", "NVDA");
    expect(img).toHaveAttribute("data-market", "us");
    expect(img.getAttribute("src")).toContain("/api/v1/logos/NVDA");
    expect(img.className).toContain("size-6");

    const heading = within(dialog).getByRole("heading", { level: 2 });
    expect(heading).toHaveTextContent("NVDA");
  });

  it("10. renders decorative 24x24px <TickerLogo /> inside [role=dialog] header for US MSFT", async () => {
    renderSignalsPage();
    const dialog = await openQuickInspectFor(MSFT_CARD);

    const img = within(dialog).getByTestId("ticker-logo-img");
    expect(img).toHaveAttribute("width", "24");
    expect(img).toHaveAttribute("height", "24");
    expect(img).toHaveAttribute("data-canonical-ticker", "MSFT");
    expect(img).toHaveAttribute("data-market", "us");
    expect(img.getAttribute("src")).toContain("/api/v1/logos/MSFT");

    const heading = within(dialog).getByRole("heading", { level: 2 });
    expect(heading).toHaveTextContent("MSFT");
  });

  it("11. renders decorative 24x24px <TickerLogo /> inside [role=dialog] header for HKEX 0700.HK", async () => {
    renderSignalsPage();
    const dialog = await openQuickInspectFor(HK_TENCENT_CARD);

    const img = within(dialog).getByTestId("ticker-logo-img");
    expect(img).toHaveAttribute("width", "24");
    expect(img).toHaveAttribute("height", "24");
    expect(img).toHaveAttribute("alt", "");
    expect(img).toHaveAttribute("aria-hidden", "true");
    expect(img).toHaveAttribute("data-canonical-ticker", "0700.HK");
    expect(img).toHaveAttribute("data-market", "hk");
    expect(img.getAttribute("src")).toContain("/api/v1/logos/0700.HK");
  });

  it("12. canonicalizes shorthand lowercase HKEX 700.hk to /api/v1/logos/0700.HK inside [role=dialog]", async () => {
    const shorthandHkCard = makeCard({
      id: 904,
      ticker: "700.hk",
      agent_id: 2,
      signal: "BULLISH",
    });
    mockCards([shorthandHkCard]);
    renderSignalsPage();

    const dialog = await openQuickInspectFor(shorthandHkCard);

    const img = within(dialog).getByTestId("ticker-logo-img");
    expect(img).toHaveAttribute("data-canonical-ticker", "0700.HK");
    expect(img).toHaveAttribute("data-market", "hk");
    expect(img.getAttribute("src")).toContain("/api/v1/logos/0700.HK");

    const openDeskLink = within(dialog).getByTestId(
      "signals-drawer-open-desk-link",
    );
    expect(openDeskLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");
  });

  it("13. falls back cleanly on image onError for US NVDA to solid Light/Dark slate monogram (NV)", async () => {
    renderSignalsPage();
    const dialog = await openQuickInspectFor(NVDA_CARD);

    const img = within(dialog).getByTestId("ticker-logo-img");
    fireEvent.error(img);

    const fallback = within(dialog).getByTestId("ticker-logo-fallback");
    expect(fallback.tagName).toBe("SPAN");
    expect(fallback).toHaveTextContent("NV");
    expect(fallback).toHaveAttribute("aria-hidden", "true");
    expect(fallback).toHaveAttribute("data-canonical-ticker", "NVDA");
    expect(fallback).toHaveAttribute("data-market", "us");
    expect(fallback.className).toContain("size-6");
    expect(fallback.className).toContain("bg-slate-100");
    expect(fallback.className).toContain("dark:bg-[#1e293b]");
    expect(within(dialog).queryByTestId("ticker-logo-img")).toBeNull();
    expect(within(dialog).getByRole("heading", { level: 2 })).toHaveTextContent(
      "NVDA",
    );
  });

  it("14. falls back cleanly for HKEX 700.hk (brushed-gold 70) and rejects traversal ticker with immediate ? fallback", async () => {
    const shorthandHkCard = makeCard({ id: 905, ticker: "700.hk" });
    const traversalCard = makeCard({
      id: 906,
      ticker: "../etc/passwd",
      created_at: "2026-12-25T21:00:00Z",
    });
    mockCards([shorthandHkCard, traversalCard]);
    renderSignalsPage();

    const dialog = await openQuickInspectFor(shorthandHkCard);
    fireEvent.error(within(dialog).getByTestId("ticker-logo-img"));

    const hkFallback = within(dialog).getByTestId("ticker-logo-fallback");
    expect(hkFallback).toHaveTextContent("70");
    expect(hkFallback).toHaveAttribute("data-market", "hk");
    expect(hkFallback.className).toContain("bg-[#fef9eb]");
    expect(hkFallback.className).toContain("dark:bg-[#241d0c]");

    // Step to traversal card — must render immediate '?' fallback with zero <img>
    fireEvent.click(within(dialog).getByRole("button", { name: "Next signal" }));
    expect(within(dialog).queryByTestId("ticker-logo-img")).toBeNull();
    const invalidFallback = within(dialog).getByTestId("ticker-logo-fallback");
    expect(invalidFallback).toHaveTextContent("?");
  });

  it("15. recovers from onError monogram fallback when stepping Prev/Next and ArrowLeft/ArrowRight", async () => {
    renderSignalsPage();
    const dialog = await openQuickInspectFor(NVDA_CARD);

    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "1 / 3",
    );
    fireEvent.error(within(dialog).getByTestId("ticker-logo-img"));
    expect(within(dialog).getByTestId("ticker-logo-fallback")).toHaveTextContent(
      "NV",
    );

    // Step Next -> MSFT should recover with fresh <img>
    fireEvent.click(within(dialog).getByRole("button", { name: "Next signal" }));
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "2 / 3",
    );
    const msftImg = within(dialog).getByTestId("ticker-logo-img");
    expect(msftImg).toHaveAttribute("data-canonical-ticker", "MSFT");
    expect(within(dialog).queryByTestId("ticker-logo-fallback")).toBeNull();

    // Trigger error on MSFT, then step via ArrowRight -> 0700.HK fresh <img>
    fireEvent.error(msftImg);
    expect(within(dialog).getByTestId("ticker-logo-fallback")).toHaveTextContent(
      "MS",
    );

    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "3 / 3",
    );
    const hkImg = within(dialog).getByTestId("ticker-logo-img");
    expect(hkImg).toHaveAttribute("data-canonical-ticker", "0700.HK");
    expect(hkImg).toHaveAttribute("data-market", "hk");

    // Trigger error on 0700.HK -> fallback '70', then step Prev via ArrowLeft -> MSFT recovers fresh <img>
    fireEvent.error(hkImg);
    expect(within(dialog).getByTestId("ticker-logo-fallback")).toHaveTextContent(
      "70",
    );

    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "2 / 3",
    );
    expect(within(dialog).getByTestId("ticker-logo-img")).toHaveAttribute(
      "data-canonical-ticker",
      "MSFT",
    );
    expect(within(dialog).queryByTestId("ticker-logo-fallback")).toBeNull();
  });

  it("16. coexists with signals-drawer-sources-pill and enforces isSafeHttpCitationUrl on citation anchors", async () => {
    const jsScheme = `${["java", "script"].join("")}:alert(1)`;
    const mixedSourcesCard = makeCard({
      id: 907,
      ticker: "NVDA",
      sources: [
        {
          id: "safe-1",
          title: "SEC Form 10-K",
          domain: "sec.gov",
          url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10k.htm",
          page_number: 42,
        },
        {
          id: "unsafe-js",
          title: "Malicious Script Link",
          domain: "bad.example",
          url: jsScheme,
        },
        {
          id: "unsafe-data",
          title: "Malicious Data Payload",
          domain: "bad.example",
          url: "data:text/html,<script>alert(1)</script>",
        },
      ],
    });
    mockCards([mixedSourcesCard]);
    renderSignalsPage();

    const dialog = await openQuickInspectFor(mixedSourcesCard);

    expect(within(dialog).getByTestId("ticker-logo-img")).toHaveAttribute(
      "data-canonical-ticker",
      "NVDA",
    );

    const sourcesPill = within(dialog).getByTestId("signals-drawer-sources-pill");
    expect(sourcesPill).toHaveTextContent("3 sources");
    expect(sourcesPill.className).toContain("bg-slate-100");
    expect(sourcesPill.className).toContain("dark:bg-[#1e293b]");
    expect(sourcesPill.querySelector("svg")).not.toBeNull();

    // Valid HTTPS citation renders safe external anchor
    const safeLink = within(dialog).getByRole("link", {
      name: "Open external source SEC Form 10-K",
    });
    expect(safeLink).toHaveAttribute(
      "href",
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10k.htm",
    );
    expect(safeLink).toHaveAttribute("target", "_blank");
    expect(safeLink).toHaveAttribute("rel", "noopener noreferrer");

    // Unsafe URI schemes degrade to plain non-link text
    expect(within(dialog).getByText("Malicious Script Link").closest("a")).toBeNull();
    expect(within(dialog).getByText("Malicious Data Payload").closest("a")).toBeNull();
  });

  it("17. preserves 1-click Mark Reviewed / Reviewed toggle and HKEX canonical HKT sync", async () => {
    const shorthandHkCard = makeCard({ id: 908, ticker: "700.hk" });
    mockCards([shorthandHkCard]);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSignalsPage();
    const dialog = await openQuickInspectFor(shorthandHkCard);

    const reviewBtn = within(dialog).getByTestId("signals-drawer-reviewed-btn");
    expect(reviewBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewBtn).toHaveTextContent("Mark Reviewed");

    fireEvent.click(reviewBtn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewBtn).toHaveAttribute("data-reviewed", "true");
    expect(reviewBtn).toHaveTextContent("Reviewed");
    expect(reviewBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(readStoredReviewed()).toContain("0700.HK");

    // Toggle back to unreviewed
    fireEvent.click(reviewBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(reviewBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewBtn).toHaveTextContent("Mark Reviewed");
    expect(readStoredReviewed()).not.toContain("0700.HK");
  });

  it("18. preserves Copy Brief and Ask Chat actions inside [role=dialog]", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const receivedDetails: OpenEvidenceChatDetail[] = [];
    const onOpenChat = (event: Event) => {
      receivedDetails.push((event as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);

    try {
      renderSignalsPage();
      const dialog = await openQuickInspectFor(NVDA_CARD);

      const copyBtn = within(dialog).getByRole("button", { name: /copy brief/i });
      fireEvent.click(copyBtn);

      await waitFor(() => {
        expect(copySpy).toHaveBeenCalledTimes(1);
        expect(
          within(dialog).getByRole("button", { name: /copied brief/i }),
        ).toBeInTheDocument();
      });

      const askBtn = within(dialog).getByRole("button", { name: /ask chat/i });
      fireEvent.click(askBtn);

      expect(receivedDetails).toHaveLength(1);
      expect(receivedDetails[0]).toMatchObject({
        ticker: "NVDA",
        cardId: 901,
      });
      expect(
        screen.queryByRole("dialog", { name: /signal quick inspect/i }),
      ).toBeNull();
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenChat);
    }
  });

  it("19. preserves Escape, close button, and backdrop dismissal restoring body scroll", async () => {
    renderSignalsPage();

    // 1. Escape dismissal
    await openQuickInspectFor(NVDA_CARD);
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: /signal quick inspect/i }),
    ).toBeNull();
    expect(document.body.style.overflow).toBe("");

    // 2. Close button dismissal
    const dialog2 = await openQuickInspectFor(MSFT_CARD);
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.click(
      within(dialog2).getByRole("button", {
        name: "Close quick inspect drawer",
      }),
    );
    expect(
      screen.queryByRole("dialog", { name: /signal quick inspect/i }),
    ).toBeNull();
    expect(document.body.style.overflow).toBe("");

    // 3. Backdrop mouseDown dismissal
    const dialog3 = await openQuickInspectFor(HK_TENCENT_CARD);
    const backdrop = dialog3.parentElement as HTMLElement;
    fireEvent.mouseDown(backdrop);
    expect(
      screen.queryByRole("dialog", { name: /signal quick inspect/i }),
    ).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("20. passes full live 15-Layer DOM audit on rendered [role=dialog] across US, HKEX, fallback, and reviewed states", async () => {
    renderSignalsPage();

    // US <img> state + reviewed toggle
    const dialog = await openQuickInspectFor(NVDA_CARD);
    assertDomFifteenLayerClean(dialog);

    fireEvent.click(within(dialog).getByTestId("signals-drawer-reviewed-btn"));
    assertDomFifteenLayerClean(dialog);

    // US fallback monogram state
    fireEvent.error(within(dialog).getByTestId("ticker-logo-img"));
    expect(within(dialog).getByTestId("ticker-logo-fallback")).toHaveTextContent(
      "NV",
    );
    assertDomFifteenLayerClean(dialog);

    // Step to HKEX 0700.HK <img> and fallback states
    fireEvent.click(within(dialog).getByRole("button", { name: "Next signal" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Next signal" }));
    expect(within(dialog).getByTestId("ticker-logo-img")).toHaveAttribute(
      "data-canonical-ticker",
      "0700.HK",
    );
    assertDomFifteenLayerClean(dialog);

    fireEvent.error(within(dialog).getByTestId("ticker-logo-img"));
    expect(within(dialog).getByTestId("ticker-logo-fallback")).toHaveTextContent(
      "70",
    );
    assertDomFifteenLayerClean(dialog);
  });
});
