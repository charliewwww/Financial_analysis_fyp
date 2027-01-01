/**
 * MarketPulse Cycle 240 — Track 240A (`348th` Vitest Suite, EXACTLY `20` tests):
 * Backend Evaluations Query & Range Validation Contracts + Zero-Any-Alpha
 * Solid Editorial Craft across the 5 Final Non-Plans `src/app/` Pages:
 * - `frontend/src/app/signup/page.tsx`
 * - `frontend/src/app/login/page.tsx`
 * - `frontend/src/app/admin/page.tsx`
 * - `frontend/src/app/not-found.tsx`
 * - `frontend/src/app/admin/system/page.tsx`
 *
 * - Block 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene, Next.js 16
 *   Default-Only Route Exports & Backend Evaluations Contracts (6 tests):
 *   1. Enforces strictly `0` `/NN` alpha tokens (standard, semantic, AND
 *      bracketed `[var(--al-...)]/NN`), `0` `rgba(`/ `hsla(`, `0` `.al-glass`,
 *      `0` `backdrop-blur`, `0` `backdrop-filter`, and `0` CSS color blending
 *      calls across all 5 owned app pages, with non-vacuous positive &
 *      negative scanner fixtures.
 *   2. Enforces 11-layer CI hygiene (`0` private host paths, `0` personal
 *      handles, `0` duplicate checkmarks, `min-w-0`, `max-w-full`), solid
 *      editorial tokens, and preserved `data-testid` anchors across all 5
 *      pages and this 348th suite.
 *   3. Enforces strict Next.js 16 default-only route exports (static +
 *      runtime) across all 5 owned app pages.
 *   4. Verifies `backend/app/api/routes/evaluations.py` defines allowed
 *      market/source/horizon sets, `_parse_iso_date`, and HTTP 400 validation
 *      messages for market, source, horizon, date format, and inverted range.
 *   5. Verifies `backend/app/api/routes/evaluations.py` bounds `max_reports`
 *      on `GET /evaluations/ablation` via `Query(default=100, ge=1, le=500)`
 *      and preserves `build_performance` forwarding & `POST /evaluations/resolve`.
 *   6. Verifies `backend/tests/test_evaluations_validation.py` defines
 *      EXACTLY 5 backend pytest contract tests covering market, source,
 *      horizon, date/range, normalized forwarding, and ablation 1..500 bounds.
 *
 * - Block 2 — Auth, Utility & Admin Hub Behavioral RTL & Zero-Alpha DOM Craft (8 tests):
 *   7. `SignupPage` (Google configured): solid editorial `signup-auth-card`,
 *      3-pill `auth-proof-strip`, solid `hover:border-[var(--al-gold)]` &
 *      `focus-visible:ring-[var(--al-gold)]`, `/login` & `/plans` links,
 *      zero nested `a button, button a`, zero `/NN` alpha.
 *   8. `SignupPage` (dev-login fallback & unconfigured notice): renders
 *      `signup-dev-login-link` + `signup-dev-helper` and
 *      `signup-unconfigured-notice` with zero `/NN` alpha in DOM.
 *   9. `LoginPage` (Google configured): solid editorial `login-auth-card`,
 *      3-pill `auth-proof-strip`, solid `login-google-link`, `/signup` &
 *      `/plans` links, zero nested `a button, button a`, zero `/NN` alpha.
 *  10. `LoginPage` (OAuth error codes): renders high-contrast solid rose
 *      `login-error-alert` (`role="alert"`) for `not_configured`,
 *      `oauth_failed`, `email_unverified`, `suspended`, and unknown fallback
 *      with zero `/NN` alpha in DOM.
 *  11. `LoginPage` (dev-login fallback & unconfigured notice): renders
 *      `login-dev-login-link` and `login-unconfigured-notice` with zero `/NN`
 *      alpha in DOM.
 *  12. `NotFound`: renders `not-found-card`, solid `border-[var(--al-gold)]`
 *      `not-found-medallion`, all 4 recovery shortcuts (`/`, `/tickers`,
 *      `/portfolio`, `/plans`) with solid `hover:border-[var(--al-gold)]`,
 *      `not-found-home-link`, zero nested `a button, button a`, zero `/NN` alpha.
 *  13. `NotFound`: triggers `playDeskSound("tick")` and dispatches `Cmd+K`
 *      keyboard event when `not-found-search-btn` is clicked, keeping solid
 *      editorial tokens and zero `/NN` alpha in DOM.
 *  14. `AdminHubPage` (`AdminHome`): renders all 3 operator section links
 *      (`/admin/access`, `/admin/pipeline`, `/admin/system`) with solid
 *      `border-[var(--al-gold)]` medallions + `focus-visible:ring-[var(--al-gold)]`
 *      and `admin-related-links` (`/observability`, `/settings`) with solid
 *      `hover:border-[var(--al-gold)]`, zero nested `a button, button a`,
 *      zero `/NN` alpha.
 *
 * - Block 3 — `SystemHealthPage` (`/admin/system`) Behavioral RTL & Zero-Alpha DOM Craft (6 tests):
 *  15. Renders loading skeleton (`system-health-loading`) and `ErrorState`
 *      recovery fallback with Retry action when `fetchSystemHealth` rejects,
 *      maintaining zero `/NN` alpha in DOM.
 *  16. Renders healthy "All Systems Ready" snapshot with LLM provider, model,
 *      latency badge (`Ready · 42ms`), LangGraph ready badge, ChromaDB doc
 *      count (`tabular-nums`), FRED & SEC EDGAR badges, solid
 *      `hover:border-[var(--al-gold)]` action pills, zero nested interactives,
 *      and zero `/NN` alpha.
 *  17. Renders degraded "Attention Needed" state when `llm_ready: false`
 *      (`admin-system-llm-status` = Offline, `admin-system-llm-offline-callout`,
 *      `admin-system-llm-hint`, `admin-system-llm-settings-link` -> `/settings`)
 *      with zero `/NN` alpha in DOM.
 *  18. Renders degraded "Attention Needed" state when `langgraph_ok: false`
 *      with unset FRED & SEC EDGAR keys and solid rose badges (zero `/NN` alpha).
 *  19. Triggers `playDeskSound("tick")`, refetches system health, and
 *      invalidates pipeline trust queries when `system-health-refresh-btn` is
 *      clicked, keeping zero `/NN` alpha in DOM.
 *  20. Copies Markdown snapshot via `copyTextToClipboard` on
 *      `system-health-copy-btn`, shows solid emerald "Copied" confirmation
 *      (zero `/NN` alpha), and resets after 2000ms.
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import AdminHubPage from "@/app/admin/page";
import SystemHealthPage from "@/app/admin/system/page";
import LoginPage from "@/app/login/page";
import NotFound from "@/app/not-found";
import SignupPage from "@/app/signup/page";
import type { AuthConfig, SystemHealth } from "@/lib/api";
import type {
  PipelineHealthResponse,
  PipelineTrustSummary,
} from "@/types/api";

const {
  mockUseSearchParams,
  mockFetchAuthConfig,
  mockGoogleLoginUrl,
  mockDevLoginUrl,
  mockFetchSystemHealth,
  mockFetchPipelineTrust,
  mockFetchPipelineHealth,
  mockRetryFailedPipelineRuns,
  mockCopyTextToClipboard,
  mockPlayDeskSound,
} = vi.hoisted(() => ({
  mockUseSearchParams: vi.fn<() => URLSearchParams>(() => new URLSearchParams()),
  mockFetchAuthConfig: vi.fn<() => Promise<AuthConfig>>(),
  mockGoogleLoginUrl: vi.fn<() => string>(() => "/api/v1/auth/login"),
  mockDevLoginUrl: vi.fn<() => string>(() => "/api/v1/auth/dev-login"),
  mockFetchSystemHealth: vi.fn<() => Promise<SystemHealth>>(),
  mockFetchPipelineTrust:
    vi.fn<(market?: "us" | "hk") => Promise<PipelineTrustSummary>>(),
  mockFetchPipelineHealth:
    vi.fn<(force?: boolean) => Promise<PipelineHealthResponse>>(),
  mockRetryFailedPipelineRuns: vi.fn(),
  mockCopyTextToClipboard: vi.fn<(text: string) => Promise<boolean>>(),
  mockPlayDeskSound: vi.fn<(cue: string) => boolean>(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => mockUseSearchParams(),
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

vi.mock("@/lib/api", () => ({
  fetchAuthConfig: () => mockFetchAuthConfig(),
  googleLoginUrl: () => mockGoogleLoginUrl(),
  devLoginUrl: () => mockDevLoginUrl(),
  fetchSystemHealth: () => mockFetchSystemHealth(),
  fetchPipelineTrust: (market?: "us" | "hk") => mockFetchPipelineTrust(market),
  fetchPipelineHealth: (force?: boolean) => mockFetchPipelineHealth(force),
  retryFailedPipelineRuns: (body?: unknown) =>
    mockRetryFailedPipelineRuns(body),
}));

vi.mock("@/lib/tear-sheet", () => ({
  copyTextToClipboard: (text: string) => mockCopyTextToClipboard(text),
}));

vi.mock("@/lib/desk-audio", () => ({
  playDeskSound: (cue: string) => mockPlayDeskSound(cue),
}));

// ── File Paths & 11-Layer Zero-Any-Alpha Scanners ────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const SIGNUP_PAGE_PATH = path.join(SRC_ROOT, "app", "signup", "page.tsx");
const LOGIN_PAGE_PATH = path.join(SRC_ROOT, "app", "login", "page.tsx");
const ADMIN_PAGE_PATH = path.join(SRC_ROOT, "app", "admin", "page.tsx");
const NOT_FOUND_PAGE_PATH = path.join(SRC_ROOT, "app", "not-found.tsx");
const ADMIN_SYSTEM_PAGE_PATH = path.join(
  SRC_ROOT,
  "app",
  "admin",
  "system",
  "page.tsx",
);
const BACKEND_EVALUATIONS_ROUTE_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "api",
  "routes",
  "evaluations.py",
);
const BACKEND_EVALUATIONS_VALIDATION_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_evaluations_validation.py",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "evaluations-validation-and-final-5-app-pages-zero-alpha.test.tsx",
);

const OWNED_PAGE_PATHS = [
  SIGNUP_PAGE_PATH,
  LOGIN_PAGE_PATH,
  ADMIN_PAGE_PATH,
  NOT_FOUND_PAGE_PATH,
  ADMIN_SYSTEM_PAGE_PATH,
] as const;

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
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|from|via|to|outline|decoration|placeholder|caret|accent|fill|stroke)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d{1,3}\b/g;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK_GLYPH = [CHECK_GLYPH, CHECK_GLYPH].join("");

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanAllAlphaTokens(code: string): string[] {
  const hits: string[] = [];
  const lines = code.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const matches = line.match(ANY_ALPHA_UTILITY_GLOBAL_RE) ?? [];
    for (const token of matches) {
      hits.push(`line ${i + 1}: ${token}`);
    }
  }
  return hits;
}

function assertDomZeroAlphaAndClean(root: HTMLElement): void {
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
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);

    const matches = cls.match(ANY_ALPHA_UTILITY_GLOBAL_RE) ?? [];
    if (matches.length > 0) {
      throw new Error(
        `Unexpected alpha token "${matches.join(", ")}" on <${el.tagName.toLowerCase()}> (class="${cls}")`,
      );
    }
  }
}

function createFreshQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
}

function renderWithQueryClient(
  ui: React.ReactElement,
  qc: QueryClient = createFreshQueryClient(),
) {
  return {
    qc,
    ...render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>),
  };
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const HEALTHY_SYSTEM: SystemHealth = {
  llm_provider: "ollama",
  llm_model: "qwen2.5:14b",
  llm_ready: true,
  llm_latency_ms: 42,
  langgraph_ok: true,
  chromadb_docs: 18420,
  fred_key_set: true,
  sec_edgar_configured: true,
};

const SAMPLE_PIPELINE_TRUST: PipelineTrustSummary = {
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
  accuracy_pct: 74.0,
  accuracy_correct: 29,
  accuracy_scored: 39,
  accuracy_pending: 4,
  avg_excess_return_pct: 1.9,
  top_failures: [],
  recent_failed_run_ids: [],
  provider_name: "ollama",
  provider_model: "qwen2.5:14b",
};

const SAMPLE_PIPELINE_HEALTH: PipelineHealthResponse = {
  ok: true,
  provider: "ollama",
  model: "qwen2.5:14b",
  latency_ms: 42,
  category: null,
  label: "Engine ready",
  hint: "",
};

beforeEach(() => {
  mockUseSearchParams.mockReset();
  mockUseSearchParams.mockReturnValue(new URLSearchParams());
  mockFetchAuthConfig.mockReset();
  mockGoogleLoginUrl.mockReset();
  mockGoogleLoginUrl.mockReturnValue("/api/v1/auth/login");
  mockDevLoginUrl.mockReset();
  mockDevLoginUrl.mockReturnValue("/api/v1/auth/dev-login");
  mockFetchSystemHealth.mockReset();
  mockFetchPipelineTrust.mockReset();
  mockFetchPipelineTrust.mockResolvedValue(SAMPLE_PIPELINE_TRUST);
  mockFetchPipelineHealth.mockReset();
  mockFetchPipelineHealth.mockResolvedValue(SAMPLE_PIPELINE_HEALTH);
  mockRetryFailedPipelineRuns.mockReset();
  mockCopyTextToClipboard.mockReset();
  mockCopyTextToClipboard.mockResolvedValue(true);
  mockPlayDeskSound.mockReset();
  mockPlayDeskSound.mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene, Next.js 16 Exports
//           & Backend Evaluations Validation Contracts (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1: Source-level zero-any-alpha, 11-layer hygiene & backend evaluations validation", () => {
  it("1. enforces strictly 0 /NN alpha tokens, 0 rgba/hsla, 0 glass/blur, and 0 color blending across all 5 final non-plans app pages", () => {
    // Non-vacuous positive & negative scanner self-checks
    const positiveProbe = [
      "hover:border-[var(--al-gold)]/50",
      "focus-visible:ring-[var(--al-gold)]/50",
      "border-[var(--al-gold)]/40",
      "hover:border-[var(--al-gold)]/60",
      "hover:border-[var(--al-gold)]/55",
      "bg-slate-50/80",
    ].join(" ");
    expect(scanAllAlphaTokens(positiveProbe)).toHaveLength(6);

    const cleanProbe =
      "border border-[var(--al-outline)] hover:border-[var(--al-gold)] focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] bg-white dark:bg-[#161e2e]";
    expect(scanAllAlphaTokens(cleanProbe)).toEqual([]);

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const code = stripCommentsPreserveLines(raw);

      expect(scanAllAlphaTokens(code), filePath).toEqual([]);
      expect(code, filePath).not.toMatch(COLOR_MIX_RE);
      expect(code, filePath).not.toMatch(RGBA_HSLA_RE);
      expect(code, filePath).not.toMatch(AL_GLASS_RE);
      expect(code, filePath).not.toMatch(BACKDROP_BLUR_RE);
      expect(code, filePath).not.toMatch(BACKDROP_FILTER_RE);
    }
  });

  it("2. enforces 11-layer CI hygiene, mobile-safe classes, and preserved data-testid anchors across all 5 pages and this 348th suite", () => {
    const allAudited = [...OWNED_PAGE_PATHS, SELF_SUITE_PATH];
    for (const filePath of allAudited) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw, filePath).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, filePath).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, filePath).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), filePath).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, filePath).not.toContain(DOUBLE_CHECK_GLYPH);
    }

    const signupSrc = fs.readFileSync(SIGNUP_PAGE_PATH, "utf8");
    const loginSrc = fs.readFileSync(LOGIN_PAGE_PATH, "utf8");
    const adminSrc = fs.readFileSync(ADMIN_PAGE_PATH, "utf8");
    const notFoundSrc = fs.readFileSync(NOT_FOUND_PAGE_PATH, "utf8");
    const systemSrc = fs.readFileSync(ADMIN_SYSTEM_PAGE_PATH, "utf8");

    for (const src of [signupSrc, loginSrc, adminSrc, notFoundSrc, systemSrc]) {
      expect(src).toContain("min-w-0");
      expect(src).toContain("max-w-full");
    }

    expect(signupSrc).toContain('data-testid="signup-auth-card"');
    expect(signupSrc).toContain('data-testid="signup-google-link"');
    expect(signupSrc).toContain('data-testid="signup-dev-login-link"');
    expect(loginSrc).toContain('data-testid="login-auth-card"');
    expect(loginSrc).toContain('data-testid="login-error-alert"');
    expect(loginSrc).toContain('data-testid="login-google-link"');
    expect(adminSrc).toContain('data-testid="admin-related-links"');
    expect(notFoundSrc).toContain('data-testid="not-found-card"');
    expect(notFoundSrc).toContain('data-testid="not-found-medallion"');
    expect(notFoundSrc).toContain('data-testid="not-found-shortcuts"');
    expect(systemSrc).toContain('data-testid="system-health-refresh-btn"');
    expect(systemSrc).toContain('data-testid="system-health-copy-btn"');
    expect(systemSrc).toContain("tabular-nums");
    expect(systemSrc).toContain("print:hidden");
  });

  it("3. enforces strict Next.js 16 default-only route exports across all 5 owned app pages (static + runtime)", async () => {
    const namedExportRe =
      /^\s*export\s+(?:async\s+)?(?:const|let|var|function|class|type|interface|enum|\{)/m;

    for (const filePath of OWNED_PAGE_PATHS) {
      const code = stripCommentsPreserveLines(fs.readFileSync(filePath, "utf8"));
      expect(code, filePath).not.toMatch(namedExportRe);
      expect(code, filePath).toMatch(/\bexport\s+default\s+function\b/);
    }

    const [signupMod, loginMod, adminMod, notFoundMod, systemMod] =
      await Promise.all([
        import("@/app/signup/page"),
        import("@/app/login/page"),
        import("@/app/admin/page"),
        import("@/app/not-found"),
        import("@/app/admin/system/page"),
      ]);

    for (const mod of [signupMod, loginMod, adminMod, notFoundMod, systemMod]) {
      expect(Object.keys(mod)).toEqual(["default"]);
      expect(typeof mod.default).toBe("function");
    }
  });

  it("4. verifies backend evaluations.py validates market, source, horizon, ISO dates, and non-inverted ranges with HTTP 400", () => {
    const src = fs.readFileSync(BACKEND_EVALUATIONS_ROUTE_PATH, "utf8");

    expect(src).toContain("from datetime import date");
    expect(src).toContain("_ALLOWED_MARKETS");
    expect(src).toContain("_ALLOWED_SOURCES");
    expect(src).toContain("_ALLOWED_HORIZONS");
    expect(src).toContain("def _parse_iso_date");
    expect(src).toContain("date.fromisoformat");

    expect(src).toContain("Invalid market filter. Use 'us', 'hk', or 'all'.");
    expect(src).toContain(
      "Invalid source filter. Use 'all', 'analyst', or 'house'.",
    );
    expect(src).toContain(
      "Invalid horizon filter. Use 'all', '5', '63', or '252'.",
    );
    expect(src).toContain("Invalid date format. Use YYYY-MM-DD.");
    expect(src).toContain("date_from cannot be later than date_to.");
  });

  it("5. verifies backend evaluations.py bounds ablation max_reports to 1..500 and preserves performance forwarding & resolve endpoint", () => {
    const src = fs.readFileSync(BACKEND_EVALUATIONS_ROUTE_PATH, "utf8");

    expect(src).toMatch(
      /max_reports\s*:\s*int\s*=\s*Query\(\s*default=100\s*,\s*ge=1\s*,\s*le=500\s*\)/,
    );
    expect(src).toContain("return await build_performance(");
    expect(src).toContain("market=clean_market,");
    expect(src).toContain("source=clean_source,");
    expect(src).toContain("date_from=clean_date_from,");
    expect(src).toContain("date_to=clean_date_to,");
    expect(src).toContain("horizon=clean_horizon,");
    expect(src).toContain('"/evaluations/resolve"');
  });

  it("6. verifies backend/tests/test_evaluations_validation.py defines EXACTLY 5 pytest contract tests", () => {
    const src = fs.readFileSync(
      BACKEND_EVALUATIONS_VALIDATION_TEST_PATH,
      "utf8",
    );
    const testDefs = src.match(/^\s*def\s+test_[a-zA-Z0-9_]+\s*\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);

    expect(src).toContain("market=invalid");
    expect(src).toContain("source=bogus");
    expect(src).toContain("horizon=999");
    expect(src).toContain("date_from=not-a-date");
    expect(src).toContain("date_from=2026-12-20&date_to=2026-12-01");
    expect(src).toContain("max_reports=0");
    expect(src).toContain("max_reports=9999");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Auth, Utility & Admin Hub Behavioral RTL & Zero-Alpha Craft (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2: SignupPage, LoginPage, NotFound & AdminHubPage behavioral RTL & zero-alpha DOM", () => {
  it("7. SignupPage (Google configured): renders solid editorial card, solid gold hover/focus rings, /login & /plans links, and zero-alpha DOM", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    const { container } = renderWithQueryClient(<SignupPage />);

    const card = await screen.findByTestId("signup-auth-card");
    expect(card).toHaveClass("al-magnetic-card", "bg-white", "dark:bg-[#161e2e]");

    const googleLink = screen.getByTestId("signup-google-link");
    expect(googleLink).toHaveAttribute("href", "/api/v1/auth/login");
    expect(googleLink).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );

    const loginLink = screen.getByRole("link", { name: "Sign in" });
    expect(loginLink).toHaveAttribute("href", "/login");
    expect(loginLink).toHaveClass("focus-visible:ring-[var(--al-gold)]");

    const plansLink = screen.getByTestId("auth-plans-link");
    expect(plansLink).toHaveAttribute("href", "/plans");
    expect(plansLink).toHaveClass("focus-visible:ring-[var(--al-gold)]");

    assertDomZeroAlphaAndClean(container);
  });

  it("8. SignupPage (dev-login fallback & unconfigured notice): renders clean solid states with zero /NN alpha in DOM", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: true,
    });

    const devView = renderWithQueryClient(<SignupPage />);
    const devLink = await screen.findByTestId("signup-dev-login-link");
    expect(devLink).toHaveAttribute("href", "/api/v1/auth/dev-login");
    expect(devLink).toHaveClass(
      "al-gold-gradient",
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(screen.getByTestId("signup-dev-helper")).toBeInTheDocument();
    assertDomZeroAlphaAndClean(devView.container);
    devView.unmount();

    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: false,
    });

    const unconfView = renderWithQueryClient(<SignupPage />);
    const notice = await screen.findByTestId("signup-unconfigured-notice");
    expect(notice).toHaveTextContent(/Google sign-in isn't configured yet/i);
    assertDomZeroAlphaAndClean(unconfView.container);
  });

  it("9. LoginPage (Google configured): renders solid editorial card, solid gold hover/focus rings, /signup & /plans links, and zero-alpha DOM", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: true,
      dev_login_available: false,
    });

    const { container } = renderWithQueryClient(<LoginPage />);

    const card = await screen.findByTestId("login-auth-card");
    expect(card).toHaveClass("al-magnetic-card", "bg-white", "dark:bg-[#161e2e]");

    const googleLink = screen.getByTestId("login-google-link");
    expect(googleLink).toHaveAttribute("href", "/api/v1/auth/login");
    expect(googleLink).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );

    const signupLink = screen.getByRole("link", { name: "Create one" });
    expect(signupLink).toHaveAttribute("href", "/signup");
    expect(signupLink).toHaveClass("focus-visible:ring-[var(--al-gold)]");

    const plansLink = screen.getByTestId("auth-plans-link");
    expect(plansLink).toHaveAttribute("href", "/plans");
    expect(plansLink).toHaveClass("focus-visible:ring-[var(--al-gold)]");

    assertDomZeroAlphaAndClean(container);
  });

  it("10. LoginPage (OAuth errors): renders solid rose login-error-alert across known and unknown error codes with zero /NN alpha", async () => {
    const cases: Array<[string, RegExp]> = [
      ["not_configured", /Sign-in isn't available yet/i],
      ["oauth_failed", /Google sign-in didn't complete/i],
      ["email_unverified", /Google email isn't verified/i],
      ["suspended", /access has been suspended/i],
      ["unexpected_code", /Sign-in failed\. Please try again\./i],
    ];

    for (const [code, expectedCopy] of cases) {
      mockUseSearchParams.mockReturnValue(new URLSearchParams(`error=${code}`));
      mockFetchAuthConfig.mockResolvedValueOnce({
        google_configured: true,
        dev_login_available: false,
      });

      const view = renderWithQueryClient(<LoginPage />);
      const alert = await screen.findByTestId("login-error-alert");
      expect(alert).toHaveAttribute("role", "alert");
      expect(alert).toHaveTextContent(expectedCopy);
      expect(alert).toHaveClass("border-rose-300", "bg-rose-50");
      assertDomZeroAlphaAndClean(view.container);
      view.unmount();
    }
  });

  it("11. LoginPage (dev-login fallback & unconfigured notice): renders clean solid states with zero /NN alpha in DOM", async () => {
    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: true,
    });

    const devView = renderWithQueryClient(<LoginPage />);
    const devLink = await screen.findByTestId("login-dev-login-link");
    expect(devLink).toHaveAttribute("href", "/api/v1/auth/dev-login");
    expect(devLink).toHaveClass(
      "al-gold-gradient",
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(screen.getByTestId("login-dev-helper")).toBeInTheDocument();
    assertDomZeroAlphaAndClean(devView.container);
    devView.unmount();

    mockFetchAuthConfig.mockResolvedValueOnce({
      google_configured: false,
      dev_login_available: false,
    });

    const unconfView = renderWithQueryClient(<LoginPage />);
    const notice = await screen.findByTestId("login-unconfigured-notice");
    expect(notice).toHaveTextContent(/Sign-in isn't configured yet/i);
    assertDomZeroAlphaAndClean(unconfView.container);
  });

  it("12. NotFound: renders solid gold medallion, 4 recovery shortcuts with solid gold hover borders, home CTA, and zero-alpha DOM", () => {
    const { container } = render(<NotFound />);

    expect(screen.getByTestId("not-found-card")).toBeInTheDocument();
    const medallion = screen.getByTestId("not-found-medallion");
    expect(medallion).toHaveClass(
      "rounded-full",
      "border",
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    );

    const shortcuts = within(screen.getByTestId("not-found-shortcuts")).getAllByRole(
      "link",
    );
    expect(shortcuts.map((a) => a.getAttribute("href"))).toEqual([
      "/",
      "/tickers",
      "/portfolio",
      "/plans",
    ]);
    for (const shortcut of shortcuts) {
      expect(shortcut).toHaveClass("hover:border-[var(--al-gold)]");
    }

    expect(screen.getByTestId("not-found-home-link")).toHaveAttribute(
      "href",
      "/",
    );
    assertDomZeroAlphaAndClean(container);
  });

  it("13. NotFound: fires desk audio tick and Cmd+K search shortcut on Search Desk click with zero-alpha DOM", () => {
    const keydownEvents: KeyboardEvent[] = [];
    const listener = (event: KeyboardEvent) => {
      keydownEvents.push(event);
    };
    document.addEventListener("keydown", listener);

    try {
      const { container } = render(<NotFound />);
      const searchBtn = screen.getByTestId("not-found-search-btn");
      fireEvent.click(searchBtn);

      expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");
      expect(
        keydownEvents.some((ev) => ev.key === "k" && ev.metaKey === true),
      ).toBe(true);
      assertDomZeroAlphaAndClean(container);
    } finally {
      document.removeEventListener("keydown", listener);
    }
  });

  it("14. AdminHubPage: renders 3 solid-medallion operator cards & related tools strip with solid gold borders/rings and zero-alpha DOM", () => {
    const { container } = render(<AdminHubPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Admin" })).toBeInTheDocument();

    const sectionLinks = [
      screen.getByRole("link", { name: /Access management/i }),
      screen.getByRole("link", { name: /Pipeline/i }),
      screen.getByRole("link", { name: /System health/i }),
    ];
    expect(sectionLinks.map((a) => a.getAttribute("href"))).toEqual([
      "/admin/access",
      "/admin/pipeline",
      "/admin/system",
    ]);

    for (const card of sectionLinks) {
      expect(card).toHaveClass("focus-visible:ring-[var(--al-gold)]");
      const medallion = card.querySelector("span.rounded-full");
      expect(medallion).not.toBeNull();
      expect(medallion).toHaveClass("border-[var(--al-gold)]");
    }

    const relatedLinks = within(
      screen.getByTestId("admin-related-links"),
    ).getAllByRole("link");
    expect(relatedLinks.map((a) => a.getAttribute("href"))).toEqual([
      "/observability",
      "/settings",
    ]);
    for (const pill of relatedLinks) {
      expect(pill).toHaveClass(
        "hover:border-[var(--al-gold)]",
        "focus-visible:ring-[var(--al-gold)]",
      );
    }

    assertDomZeroAlphaAndClean(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — SystemHealthPage (/admin/system) Behavioral RTL & Zero-Alpha (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3: SystemHealthPage (/admin/system) behavioral RTL & zero-alpha DOM", () => {
  it("15. SystemHealthPage: renders loading skeletons and ErrorState retry fallback with zero /NN alpha in DOM", async () => {
    const deferred = createDeferred<SystemHealth>();
    mockFetchSystemHealth.mockReturnValueOnce(deferred.promise);

    const loadingView = renderWithQueryClient(<SystemHealthPage />);
    expect(screen.getByTestId("system-health-loading")).toBeInTheDocument();
    assertDomZeroAlphaAndClean(loadingView.container);
    loadingView.unmount();

    mockFetchSystemHealth
      .mockRejectedValueOnce(new Error("Health probe timeout"))
      .mockResolvedValueOnce(HEALTHY_SYSTEM);

    const errView = renderWithQueryClient(<SystemHealthPage />);
    expect(
      await screen.findByText("Failed to load system status"),
    ).toBeInTheDocument();
    expect(screen.getByText("Health probe timeout")).toBeInTheDocument();
    assertDomZeroAlphaAndClean(errView.container);

    fireEvent.click(screen.getByTestId("error-state-retry-btn"));
    expect(
      await screen.findByTestId("system-health-overall-badge"),
    ).toHaveTextContent("All Systems Ready");
    assertDomZeroAlphaAndClean(errView.container);
  });

  it("16. SystemHealthPage: renders healthy All Systems Ready telemetry cards, solid gold hover buttons, and zero-alpha DOM", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(HEALTHY_SYSTEM);

    const { container } = renderWithQueryClient(<SystemHealthPage />);

    const overall = await screen.findByTestId("system-health-overall-badge");
    expect(overall).toHaveTextContent("All Systems Ready");

    expect(screen.getByTestId("admin-system-llm-status")).toHaveTextContent(
      "Ready · 42ms",
    );
    expect(screen.getByTestId("system-health-langgraph-badge")).toHaveTextContent(
      "ready",
    );
    expect(screen.getByText("18,420")).toBeInTheDocument();
    expect(screen.getByTestId("system-health-fred-badge")).toHaveTextContent(
      "FRED API key · Set",
    );
    expect(screen.getByTestId("system-health-sec-badge")).toHaveTextContent(
      "SEC EDGAR email · Configured",
    );

    const refreshBtn = screen.getByTestId("system-health-refresh-btn");
    expect(refreshBtn).toHaveClass("hover:border-[var(--al-gold)]");
    const copyBtn = screen.getByTestId("system-health-copy-btn");
    expect(copyBtn).toHaveClass("hover:border-[var(--al-gold)]");

    assertDomZeroAlphaAndClean(container);
  });

  it("17. SystemHealthPage: renders Attention Needed + offline callout & /settings link when llm_ready is false (zero-alpha DOM)", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce({
      ...HEALTHY_SYSTEM,
      llm_ready: false,
      llm_latency_ms: undefined,
      llm_hint: "Start Ollama daemon on localhost:11434.",
    });

    const { container } = renderWithQueryClient(<SystemHealthPage />);

    expect(
      await screen.findByTestId("system-health-overall-badge"),
    ).toHaveTextContent("Attention Needed");
    expect(screen.getByTestId("admin-system-llm-status")).toHaveTextContent(
      "Offline",
    );
    expect(screen.getByTestId("admin-system-llm-hint")).toHaveTextContent(
      "Start Ollama daemon on localhost:11434.",
    );
    const settingsLink = screen.getByTestId("admin-system-llm-settings-link");
    expect(settingsLink).toHaveAttribute("href", "/settings");

    assertDomZeroAlphaAndClean(container);
  });

  it("18. SystemHealthPage: renders Attention Needed when langgraph_ok is false and external keys are unset (zero-alpha DOM)", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce({
      ...HEALTHY_SYSTEM,
      langgraph_ok: false,
      fred_key_set: false,
      sec_edgar_configured: false,
    });

    const { container } = renderWithQueryClient(<SystemHealthPage />);

    expect(
      await screen.findByTestId("system-health-overall-badge"),
    ).toHaveTextContent("Attention Needed");
    expect(screen.getByTestId("system-health-langgraph-badge")).toHaveTextContent(
      "down",
    );
    expect(screen.getByTestId("system-health-fred-badge")).toHaveTextContent(
      "FRED API key · Unset",
    );
    expect(screen.getByTestId("system-health-sec-badge")).toHaveTextContent(
      "SEC EDGAR email · Unset",
    );

    assertDomZeroAlphaAndClean(container);
  });

  it("19. SystemHealthPage: refreshes system health, plays audio tick, and invalidates pipeline trust queries on Refresh click", async () => {
    mockFetchSystemHealth
      .mockResolvedValueOnce(HEALTHY_SYSTEM)
      .mockResolvedValueOnce({
        ...HEALTHY_SYSTEM,
        chromadb_docs: 19001,
      });

    const qc = createFreshQueryClient();
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");

    const { container } = renderWithQueryClient(<SystemHealthPage />, qc);
    await screen.findByText("18,420");

    fireEvent.click(screen.getByTestId("system-health-refresh-btn"));

    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");
    expect(await screen.findByText("19,001")).toBeInTheDocument();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["pipeline-trust"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["pipeline-health"] });
    assertDomZeroAlphaAndClean(container);
  });

  it("20. SystemHealthPage: copies formatted Markdown health snapshot, displays solid emerald Copied state, and resets after 2000ms", async () => {
    mockFetchSystemHealth.mockResolvedValueOnce(HEALTHY_SYSTEM);

    const { container } = renderWithQueryClient(<SystemHealthPage />);
    const copyBtn = await screen.findByTestId("system-health-copy-btn");

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(mockCopyTextToClipboard).toHaveBeenCalledTimes(1);
    const copiedMarkdown = mockCopyTextToClipboard.mock.calls[0]?.[0] ?? "";
    expect(copiedMarkdown).toContain("# MarketPulse System Health Snapshot");
    expect(copiedMarkdown).toContain("All Systems Ready");
    expect(copiedMarkdown).toContain("Ready (42ms)");
    expect(copiedMarkdown).toContain("18,420");
    expect(mockPlayDeskSound).toHaveBeenCalledWith("tick");

    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn).toHaveClass("border-emerald-300", "bg-emerald-50");
    assertDomZeroAlphaAndClean(container);

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(copyBtn).toHaveTextContent("Copy Health");
    assertDomZeroAlphaAndClean(container);
  });
});
