/**
 * Cycle 247 — Track 247A (`369th` Vitest Suite, EXACTLY `20` tests):
 * Backend `auth.py` Security Hardening Contract Verification + `<ListBoard />`
 * Canonical `<TickerLogo />` Integration (US & HKEX Cache-Coalesced URLs,
 * Solid Editorial Monogram Fallback, Control Coexistence & 13-Layer CI Fortress).
 *
 * - Block 1 — Backend `auth.py` Static Security & Privacy Contracts (5 tests):
 *   1. `is_admin()` requires BOTH `user.role == "admin"` AND `user.status == "active"`
 *      while preserving the `settings.bootstrap_admin_emails` check.
 *   2. `_sanitize_session_token()` defines `MAX_SESSION_TOKEN_LEN = 512`, rejects
 *      empty/oversized inputs, ASCII control chars (`ord < 32` / `ord == 127`),
 *      and embedded whitespace (`ch.isspace()`).
 *   3. Both `get_current_user()` and `_email_from_session()` call
 *      `_sanitize_session_token(...)` BEFORE `hash_token(...)` or DB lookup.
 *   4. `backend/tests/test_auth_security_hardening.py` defines strictly 5 pytest
 *      tests covering suspended-admin rejection, token sanitization, DoS guard,
 *      and deterministic SHA-256 `hash_token()`.
 *   5. Privacy & hygiene audit across all 4 Track 247A deliverables (`0` host
 *      paths, `0` personal handles, `0` double checkmarks).
 *
 * - Block 2 — Permanent 13-Layer CI Fortress & Architecture Audit on `ListBoard.tsx` (4 tests):
 *   6. Verifies `ListBoard.tsx` uses `<TickerLogo />` & `canonicalizeLogoTicker`
 *      and permanently removes legacy `logoMemory`/`logoLoads`/`loadLogo`/`CompanyLogo`.
 *   7. Passes Layers 1–12 static scan on `ListBoard.tsx` (`0` `.al-glass`,
 *      `0` `backdrop-blur`, `0` `color-mix(`, `0` non-scrim `/NN` or bracketed
 *      alpha) with non-vacuous regex fixture proofs.
 *   8. Passes Layer 13 static scan on `ListBoard.tsx` (`0` `rgba(`, `0` `hsla(`,
 *      `0` `#RRGGBBAA`/`#RGBA`, `0` CSS Color Level 4 slash-alpha) with non-vacuous
 *      regex fixture proofs.
 *   9. Verifies `src/components/` inventory (`>= 92` files including `ListBoard.tsx`
 *      and `TickerLogo.tsx`) and confirms `app/globals.css` remains Layer-13 clean.
 *
 * - Block 3 — Rendered `<ListBoard />` Canonical Logos, Fallbacks & Coexistence (11 tests):
 *  10. Renders US rows (`NVDA`, `AMD`, `LLY`) with canonical `/api/v1/logos/NVDA`
 *      `<img data-testid="ticker-logo-img">` URLs and zero manual `fetch()` logo calls.
 *  11. Renders HKEX rows including shorthand aliases (`700.hk`, `5.hk`, `9988.HK`)
 *      with canonical `/api/v1/logos/0700.HK`, `/api/v1/logos/0005.HK`, and
 *      `/api/v1/logos/9988.HK` browser cache URLs.
 *  12. Coalesces shorthand (`700.hk`) and padded (`0700.HK`) HKEX rows onto the
 *      exact same `/api/v1/logos/0700.HK` image URL.
 *  13. Graceful `onError` monogram fallback for US row (`NVDA` -> solid slate `NV`)
 *      without disrupting neighboring rows' canonical `<img>` marks.
 *  14. Graceful `onError` monogram fallback for HKEX rows (`700.hk` -> `70`,
 *      `5.hk` -> `5`, `9988.HK` -> `99`) with solid brushed-gold editorial badges.
 *  15. Coexistence with Buy Check (`list-row-buy-check-NVDA`): opening and closing
 *      Buy Reality Check keeps canonical logos and fallback badges intact.
 *  16. Coexistence with Pin (`list-row-pin-NVDA` & Pinned filter): pinning `NVDA`
 *      preserves its canonical `/api/v1/logos/NVDA` mark across filter toggling.
 *  17. Coexistence with Unreviewed (`list-filter-unreviewed`) & Blitz Filtered
 *      (`list-blitz-filtered-btn`): filtering unreviewed covered rows and opening
 *      Instant Thesis Pulse preserves canonical row logos.
 *  18. Coexistence with US <-> HKEX market switching: switching markets cleanly
 *      transitions row marks between `/api/v1/logos/NVDA` and `/api/v1/logos/0700.HK`
 *      with clean `onError` recovery across market switches.
 *  19. Row accessibility, decorative `aria-hidden="true"` marks, zero double
 *      checkmarks, and strictly zero nested interactive controls across US & HKEX.
 *  20. Full 13-Layer rendered DOM audit (Layers 1–13) + mobile overflow safety
 *      (`min-w-0` / `overflow-hidden`) across US & HKEX image and fallback states.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ListBoard, clearListCatalystCache } from "@/components/ListBoard";
import { clearPortfolioAllocatorCache } from "@/components/PortfolioRiskAllocator";
import { clearGuardRegimeCache } from "@/components/WatchlistRiskGuard";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as api from "@/lib/api";
import type { MarketQuotesResponse, PerformanceReport } from "@/lib/api";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider, useMarket } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard, WatchlistItem } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/list",
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    addToWatchlist: vi.fn(),
    cancelBatch: vi.fn(),
    createBatch: vi.fn(),
    fetchAgents: vi.fn(),
    fetchBatch: vi.fn(),
    fetchMarketCatalysts: vi.fn(),
    fetchMarketQuotes: vi.fn(),
    fetchMarketRegime: vi.fn(),
    fetchPerformance: vi.fn(),
    fetchRun: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignals: vi.fn(),
    fetchWatchlist: vi.fn(),
    logoUrl: actual.logoUrl,
    previewBatch: vi.fn(),
    removeFromWatchlist: vi.fn(),
    retryBatch: vi.fn(),
    triggerBoardRun: vi.fn(),
  };
});

// ── File Paths & Permanent 13-Layer CI Fortress Patterns ─────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");
const REPO_ROOT = path.resolve(SRC_ROOT, "../..");

const LIST_BOARD_PATH = path.join(COMPONENTS_ROOT, "ListBoard.tsx");
const TICKER_LOGO_PATH = path.join(COMPONENTS_ROOT, "TickerLogo.tsx");
const GLOBALS_CSS_PATH = path.join(SRC_ROOT, "app", "globals.css");
const BACKEND_AUTH_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "core",
  "auth.py",
);
const BACKEND_AUTH_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_auth_security_hardening.py",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "auth-security-and-list-board-logo-craft.test.tsx",
);

const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const ANY_ALPHA_MODIFIER_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)(?:bg|border|ring|divide|text|from|to|via)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/g;
const ALLOWED_MODAL_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;
const LAYER_13A_RGBA_HSLA_RE = /\b(?:rgba|hsla)\s*\(/i;
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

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

function findNonScrimAlphaTokens(source: string): string[] {
  const matches = source.match(ANY_ALPHA_MODIFIER_RE) ?? [];
  return matches.filter((tok) => !ALLOWED_MODAL_SCRIM_RE.test(tok));
}

function assertDomThirteenLayerClean(root: HTMLElement): void {
  const interactiveSelector = "a, button, input, select, textarea";
  for (const node of Array.from(root.querySelectorAll(interactiveSelector))) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const elements = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    const style = el.getAttribute("style") ?? "";
    for (const haystack of [cls, style]) {
      expect(haystack).not.toMatch(AL_GLASS_RE);
      expect(haystack).not.toMatch(BACKDROP_BLUR_RE);
      expect(haystack).not.toMatch(COLOR_MIX_RE);
      expect(findNonScrimAlphaTokens(haystack)).toEqual([]);
      expect(haystack).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(haystack).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(haystack).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    }
  }
}

// ── Test Fixtures & Helpers ──────────────────────────────────────────────────

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <OvernightProvider>{ui}</OvernightProvider>
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function MarketSwitchControls() {
  const { setMarket } = useMarket();
  return (
    <div>
      <button
        type="button"
        data-testid="test-switch-us"
        onClick={() => setMarket("us")}
      >
        US
      </button>
      <button
        type="button"
        data-testid="test-switch-hk"
        onClick={() => setMarket("hk")}
      >
        HK
      </button>
    </div>
  );
}

function clearCommuteReviewed(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function seedCommuteReviewed(tickers: readonly string[]): void {
  window.localStorage.setItem(
    getCommuteReviewedStorageKey(),
    JSON.stringify(tickers),
  );
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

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
    id: 24701,
    ticker: "NVDA",
    run_id: "run-247",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    one_line: "Datacenter rack ramp sustains high gross margin visibility.",
    key_catalyst: "Next-gen accelerator volume ramp",
    key_risk: "Export licensing uncertainty",
    confidence: 0.9,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
    technical_snapshot: [
      {
        ticker: "NVDA",
        current_price: 196.4,
        sma_20: 190.0,
        sma_50: 182.0,
        support_level: 184.0,
        resistance_level: 222.0,
      },
    ],
    llm_model: "ollama/qwen3.5:9b",
    llm_prompt_tokens: 10_000,
    llm_completion_tokens: 2_000,
    created_at: "2026-12-25T10:00:00Z",
    status: "active",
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
        change_1d_pct: 3.4,
        change_1w_pct: -2.1,
        volume: 42_000_000,
        error: null,
      },
      {
        ticker: "AMD",
        sectors: ["AI & Semiconductors"],
        price: 162.8,
        change_1d_pct: 1.5,
        change_1w_pct: 2.0,
        volume: 31_000_000,
        error: null,
      },
      {
        ticker: "LLY",
        sectors: ["Healthcare"],
        price: 785.0,
        change_1d_pct: -2.8,
        change_1w_pct: -3.2,
        volume: 4_100_000,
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
        ticker: "700.hk",
        sectors: ["HK Tech"],
        price: 412.6,
        change_1d_pct: 2.4,
        change_1w_pct: 3.8,
        volume: 15_000_000,
        error: null,
      },
      {
        ticker: "5.hk",
        sectors: ["HK Financials"],
        price: 74.2,
        change_1d_pct: 0.9,
        change_1w_pct: 1.4,
        volume: 18_000_000,
        error: null,
      },
      {
        ticker: "9988.HK",
        sectors: ["HK Tech"],
        price: 92.8,
        change_1d_pct: 1.2,
        change_1w_pct: 1.9,
        volume: 24_000_000,
        error: null,
      },
    ],
  };
}

function makePerformance(): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: { calls: 4, scored: 3, pending: 1, correct: 2 },
    hit_rate: 0.67,
    directional_hit_rate: 0.67,
    wilson_low: 0.3,
    wilson_high: 0.9,
    p_value_vs_coin: 0.5,
    significant: false,
    avg_followed_return_pct: 2.0,
    median_followed_return_pct: 1.5,
    avg_excess_followed_pct: 1.1,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.5,
      momentum: 0.5,
      benchmark_avg_pct: 0.8,
    },
    brier_score: 0.2,
    information_coefficient: 0.2,
    calibration: [],
    by_agent: [],
    by_source: [],
    by_market: [],
    equity_curve: [],
    max_drawdown_pct: 1.0,
    sharpe: 1.0,
    turnover: 1,
    cost_per_correct_usd: 0,
    estimated_cost_usd: 0,
    alerts: [],
    latest: {},
    calls: [],
  };
}

function makeStandardCards(): SignalCard[] {
  return [
    makeCard({
      id: 24701,
      ticker: "NVDA",
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.9,
    }),
    makeCard({
      id: 24702,
      ticker: "AMD",
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.85,
      price_snapshot: [{ ticker: "AMD", price: 162.8, currency: "USD" }],
      technical_snapshot: [
        { ticker: "AMD", support_level: 152.0, resistance_level: 184.0 },
      ],
    }),
    makeCard({
      id: 24703,
      ticker: "LLY",
      signal: "BEARISH",
      conviction: 4,
      confidence: 0.84,
      price_snapshot: [{ ticker: "LLY", price: 785.0, currency: "USD" }],
      technical_snapshot: [
        { ticker: "LLY", support_level: 740.0, resistance_level: 830.0 },
      ],
    }),
    makeCard({
      id: 24704,
      ticker: "0700.HK",
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.88,
      price_snapshot: [{ ticker: "0700.HK", price: 412.6, currency: "HKD" }],
      technical_snapshot: [
        { ticker: "0700.HK", support_level: 392.0, resistance_level: 448.0 },
      ],
    }),
  ];
}

function setupApiMocks(options?: {
  cards?: SignalCard[];
  watchlist?: WatchlistItem[];
  quotesImpl?: (mkt: string) => MarketQuotesResponse;
}): void {
  const cards = options?.cards ?? makeStandardCards();
  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (mkt) =>
    options?.quotesImpl
      ? options.quotesImpl(mkt)
      : mkt === "hk"
        ? makeHkQuotes()
        : makeUsQuotes(),
  );
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: cards,
    total: cards.length,
    page: 1,
    page_size: 100,
  });
  vi.mocked(api.fetchSignalCard).mockImplementation(async (id) => {
    return cards.find((c) => c.id === id) ?? cards[0];
  });
  vi.mocked(api.fetchAgents).mockResolvedValue([
    makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    makeAgent({ id: 2, name: "Momentum Analyst" }),
  ]);
  vi.mocked(api.fetchWatchlist).mockResolvedValue(options?.watchlist ?? []);
  vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T00:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketRegime).mockResolvedValue({
    as_of: "2026-12-25T00:00:00Z",
    regime: "risk_on",
    regime_label: "Risk-On",
    vix_level: 14.5,
    regime_note: "Steady breadth",
    indices: [],
  });
  vi.mocked(api.previewBatch).mockResolvedValue({
    stocks: 3,
    analysts: 2,
    runs: 6,
    eta_seconds: 90,
    estimated_cost_usd: 0.03,
    note: "Ready",
    exempt_from_daily_quota: false,
    exempt_from_active_cap: false,
  });
}

function getRowByTicker(ticker: string): HTMLElement {
  const rows = screen.getAllByTestId("list-quote-row");
  const match = rows.find((el) => el.getAttribute("data-ticker") === ticker);
  expect(match, `expected list-quote-row for ${ticker}`).toBeDefined();
  return match as HTMLElement;
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearCommuteReviewed();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearListCatalystCache();
  clearPortfolioAllocatorCache();
  clearGuardRegimeCache();
  deskAudio.setDeskSoundEnabled(false);
  document.body.style.overflow = "";
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
  clearCommuteReviewed();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearListCatalystCache();
  clearPortfolioAllocatorCache();
  clearGuardRegimeCache();
  document.body.style.overflow = "";
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Backend auth.py Static Security & Privacy Contracts (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend auth.py Static Security & Privacy Contracts (5 tests)", () => {
  const backendAuthSrc = fs.readFileSync(BACKEND_AUTH_PATH, "utf8");

  it("1. verifies is_admin() enforces both user.role == 'admin' and user.status == 'active' while preserving bootstrap admins", () => {
    expect(backendAuthSrc).toContain("async def is_admin(");
    expect(backendAuthSrc).toContain(
      "if email.lower().strip() in settings.bootstrap_admin_emails:",
    );
    expect(backendAuthSrc).toContain(
      'return bool(user and user.role == "admin" and user.status == "active")',
    );
    expect(backendAuthSrc).not.toContain('return bool(user and user.role == "admin")');
  });

  it("2. verifies _sanitize_session_token() enforces 512-char length cap, ASCII control-char rejection, and whitespace guard", () => {
    expect(backendAuthSrc).toContain("MAX_SESSION_TOKEN_LEN = 512");
    expect(backendAuthSrc).toContain(
      "def _sanitize_session_token(raw: str | None) -> str | None:",
    );
    expect(backendAuthSrc).toContain("len(raw) > MAX_SESSION_TOKEN_LEN");
    expect(backendAuthSrc).toContain("ord(ch) < 32 or ord(ch) == 127");
    expect(backendAuthSrc).toContain("ch.isspace()");
  });

  it("3. verifies get_current_user() and _email_from_session() both call _sanitize_session_token() before hashing or DB lookup", () => {
    const emailFromSessionIdx = backendAuthSrc.indexOf(
      "async def _email_from_session(",
    );
    const getCurrentUserIdx = backendAuthSrc.indexOf(
      "async def get_current_user(",
    );
    expect(emailFromSessionIdx).toBeGreaterThan(-1);
    expect(getCurrentUserIdx).toBeGreaterThan(emailFromSessionIdx);

    const emailBody = backendAuthSrc.slice(emailFromSessionIdx, getCurrentUserIdx);
    const sanitizeInEmailIdx = emailBody.indexOf("_sanitize_session_token(");
    const hashInEmailIdx = emailBody.indexOf("hash_token(");
    const dbInEmailIdx = emailBody.indexOf("auth_repo.get_valid_session(");
    expect(sanitizeInEmailIdx).toBeGreaterThan(-1);
    expect(sanitizeInEmailIdx).toBeLessThan(hashInEmailIdx);
    expect(hashInEmailIdx).toBeLessThan(dbInEmailIdx);

    const currentUserBody = backendAuthSrc.slice(getCurrentUserIdx);
    const sanitizeInCurrentIdx = currentUserBody.indexOf(
      "_sanitize_session_token(request.cookies.get(settings.session_cookie_name))",
    );
    const callEmailFromSessionIdx = currentUserBody.indexOf(
      "await _email_from_session(db, token)",
    );
    expect(sanitizeInCurrentIdx).toBeGreaterThan(-1);
    expect(sanitizeInCurrentIdx).toBeLessThan(callEmailFromSessionIdx);
  });

  it("4. verifies backend/tests/test_auth_security_hardening.py defines strictly 5 security hardening pytest tests", () => {
    const backendTestSrc = fs.readFileSync(BACKEND_AUTH_TEST_PATH, "utf8");
    const testDefs = backendTestSrc.match(/^(?:async\s+)?def\s+test_[a-z0-9_]+\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);
    expect(backendTestSrc).toContain("is_admin");
    expect(backendTestSrc).toContain("require_admin");
    expect(backendTestSrc).toContain("_sanitize_session_token");
    expect(backendTestSrc).toContain("get_valid_session");
    expect(backendTestSrc).toContain("hash_token");
  });

  it("5. enforces privacy hygiene and zero double checkmarks across all 4 Track 247A deliverables", () => {
    for (const filePath of [
      BACKEND_AUTH_PATH,
      BACKEND_AUTH_TEST_PATH,
      LIST_BOARD_PATH,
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
// BLOCK 2 — Permanent 13-Layer CI Fortress Audit on ListBoard.tsx (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Permanent 13-Layer CI Fortress & Architecture Audit on ListBoard.tsx (4 tests)", () => {
  const listBoardSrc = fs.readFileSync(LIST_BOARD_PATH, "utf8");

  it("6. verifies ListBoard.tsx uses <TickerLogo /> + canonicalizeLogoTicker and deletes legacy blob-fetch CompanyLogo", () => {
    expect(listBoardSrc).toContain(
      'import { canonicalizeLogoTicker, TickerLogo } from "@/components/TickerLogo";',
    );
    expect(listBoardSrc).toContain("<TickerLogo");
    expect(listBoardSrc).not.toContain("function CompanyLogo");
    expect(listBoardSrc).not.toContain("const logoMemory");
    expect(listBoardSrc).not.toContain("const logoLoads");
    expect(listBoardSrc).not.toContain("function loadLogo");
    expect(listBoardSrc).not.toContain("api.logoUrl(");
  });

  it("7. passes Layers 1–12 static scan on ListBoard.tsx with non-vacuous regex fixture proofs", () => {
    const cm = ["color", "mix"].join("-");
    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(true);
    expect(COLOR_MIX_RE.test(`${cm}(in srgb, white 50%, transparent)`)).toBe(true);
    expect(findNonScrimAlphaTokens("bg-slate-900/50 border-[var(--al-gold)]/40")).toEqual([
      "bg-slate-900/50",
      "border-[var(--al-gold)]/40",
    ]);
    expect(findNonScrimAlphaTokens("bg-black/50 dark:bg-black/65 bg-slate-100")).toEqual([]);

    expect(listBoardSrc).not.toMatch(AL_GLASS_RE);
    expect(listBoardSrc).not.toMatch(BACKDROP_BLUR_RE);
    expect(listBoardSrc).not.toMatch(COLOR_MIX_RE);
    expect(findNonScrimAlphaTokens(listBoardSrc)).toEqual([]);
  });

  it("8. passes Layer 13 static scan on ListBoard.tsx (0 rgba/hsla/hex-alpha/slash-alpha) with non-vacuous proofs", () => {
    expect(LAYER_13A_RGBA_HSLA_RE.test("rgba(15, 23, 42, 0.5)")).toBe(true);
    expect(LAYER_13A_RGBA_HSLA_RE.test("hsla(210, 40%, 96%, 0.8)")).toBe(true);
    expect(LAYER_13A_RGBA_HSLA_RE.test("rgb(15, 23, 42)")).toBe(false);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#fef9eb80")).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#fff8")).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#fef9eb")).toBe(false);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(1 0 0 / 10%)")).toBe(true);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(0.704 0.191 22.216)")).toBe(false);

    expect(listBoardSrc).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
    expect(listBoardSrc).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
    expect(listBoardSrc).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
  });

  it("9. verifies src/components inventory includes ListBoard.tsx + TickerLogo.tsx and globals.css stays Layer-13 clean", () => {
    const componentFiles = collectFilesRecursive(COMPONENTS_ROOT, /\.(?:ts|tsx)$/);
    expect(componentFiles.length).toBeGreaterThanOrEqual(92);
    expect(componentFiles).toContain(LIST_BOARD_PATH);
    expect(componentFiles).toContain(TICKER_LOGO_PATH);

    const globalsCss = fs.readFileSync(GLOBALS_CSS_PATH, "utf8");
    expect(globalsCss).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
    expect(globalsCss).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
    expect(globalsCss).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Rendered <ListBoard /> Canonical Logos, Fallbacks & Coexistence (11 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <ListBoard /> Canonical Logos, Monogram Fallbacks & Coexistence (11 tests)", () => {
  it("10. renders US rows (NVDA, AMD, LLY) with canonical /api/v1/logos/<TICKER> URLs and zero manual fetch() logo calls", async () => {
    setupApiMocks();
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    renderWithProviders(<ListBoard />);
    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(3);
    });

    const nvdaRow = getRowByTicker("NVDA");
    const nvdaImg = within(nvdaRow).getByTestId("ticker-logo-img");
    expect(nvdaImg.getAttribute("src")).toBe(api.logoUrl("NVDA"));
    expect(nvdaImg.getAttribute("src")).toMatch(/\/api\/v1\/logos\/NVDA$/);
    expect(nvdaImg).toHaveAttribute("data-canonical-ticker", "NVDA");
    expect(nvdaImg).toHaveAttribute("data-market", "us");
    expect(nvdaImg).toHaveAttribute("alt", "");
    expect(nvdaImg).toHaveAttribute("aria-hidden", "true");
    expect(nvdaImg).toHaveAttribute("width", "24");
    expect(nvdaImg).toHaveAttribute("height", "24");

    const amdImg = within(getRowByTicker("AMD")).getByTestId("ticker-logo-img");
    expect(amdImg.getAttribute("src")).toMatch(/\/api\/v1\/logos\/AMD$/);

    const llyImg = within(getRowByTicker("LLY")).getByTestId("ticker-logo-img");
    expect(llyImg.getAttribute("src")).toMatch(/\/api\/v1\/logos\/LLY$/);

    // No legacy fetch(api.logoUrl(...)) blob requests
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("11. renders HKEX rows including shorthand aliases (700.hk, 5.hk, 9988.HK) with canonical padded cache URLs", async () => {
    setupApiMocks();

    renderWithProviders(
      <>
        <MarketSwitchControls />
        <ListBoard />
      </>,
    );
    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(3);
    });

    fireEvent.click(screen.getByTestId("test-switch-hk"));

    await waitFor(() => {
      expect(
        screen
          .getAllByTestId("list-quote-row")
          .some((row) => row.getAttribute("data-ticker") === "700.hk"),
      ).toBe(true);
    });

    const tencentImg = within(getRowByTicker("700.hk")).getByTestId("ticker-logo-img");
    expect(tencentImg.getAttribute("src")).toBe(api.logoUrl("0700.HK"));
    expect(tencentImg.getAttribute("src")).toMatch(/\/api\/v1\/logos\/0700\.HK$/);
    expect(tencentImg).toHaveAttribute("data-canonical-ticker", "0700.HK");
    expect(tencentImg).toHaveAttribute("data-market", "hk");

    const hsbcImg = within(getRowByTicker("5.hk")).getByTestId("ticker-logo-img");
    expect(hsbcImg.getAttribute("src")).toBe(api.logoUrl("0005.HK"));
    expect(hsbcImg.getAttribute("src")).toMatch(/\/api\/v1\/logos\/0005\.HK$/);
    expect(hsbcImg).toHaveAttribute("data-canonical-ticker", "0005.HK");
    expect(hsbcImg).toHaveAttribute("data-market", "hk");

    const babaImg = within(getRowByTicker("9988.HK")).getByTestId("ticker-logo-img");
    expect(babaImg.getAttribute("src")).toBe(api.logoUrl("9988.HK"));
    expect(babaImg.getAttribute("src")).toMatch(/\/api\/v1\/logos\/9988\.HK$/);
    expect(babaImg).toHaveAttribute("data-canonical-ticker", "9988.HK");
  });

  it("12. coalesces shorthand 700.hk and padded 0700.HK rows to the exact same canonical /api/v1/logos/0700.HK URL", async () => {
    setupApiMocks({
      quotesImpl: (mkt) =>
        mkt === "hk"
          ? {
              market: { id: "hk", name: "Hong Kong", currency: "HKD" },
              scanned_at: Math.floor(Date.now() / 1000),
              count: 2,
              rows: [
                {
                  ticker: "700.hk",
                  sectors: ["HK Tech"],
                  price: 412.6,
                  change_1d_pct: 2.4,
                  change_1w_pct: 3.8,
                  volume: 15_000_000,
                  error: null,
                },
                {
                  ticker: "0700.HK",
                  sectors: ["HK Tech"],
                  price: 412.6,
                  change_1d_pct: 2.4,
                  change_1w_pct: 3.8,
                  volume: 15_000_000,
                  error: null,
                },
              ],
            }
          : makeUsQuotes(),
    });

    renderWithProviders(
      <>
        <MarketSwitchControls />
        <ListBoard />
      </>,
    );
    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(3);
    });

    fireEvent.click(screen.getByTestId("test-switch-hk"));

    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(2);
    });

    const shortImg = within(getRowByTicker("700.hk")).getByTestId("ticker-logo-img");
    const paddedImg = within(getRowByTicker("0700.HK")).getByTestId("ticker-logo-img");

    expect(shortImg.getAttribute("src")).toBe(api.logoUrl("0700.HK"));
    expect(paddedImg.getAttribute("src")).toBe(shortImg.getAttribute("src"));
    expect(shortImg).toHaveAttribute("data-canonical-ticker", "0700.HK");
    expect(paddedImg).toHaveAttribute("data-canonical-ticker", "0700.HK");
  });

  it("13. transitions gracefully on img onError for US NVDA row to solid slate monogram (NV) without affecting peers", async () => {
    setupApiMocks();

    renderWithProviders(<ListBoard />);
    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(3);
    });

    const nvdaRow = getRowByTicker("NVDA");
    fireEvent.error(within(nvdaRow).getByTestId("ticker-logo-img"));

    expect(within(nvdaRow).queryByTestId("ticker-logo-img")).not.toBeInTheDocument();
    const fallback = within(nvdaRow).getByTestId("ticker-logo-fallback");
    expect(fallback).toHaveTextContent("NV");
    expect(fallback).toHaveAttribute("aria-hidden", "true");
    expect(fallback).toHaveAttribute("data-canonical-ticker", "NVDA");
    expect(fallback).toHaveAttribute("data-market", "us");
    expect(fallback.className).toContain("bg-slate-100");
    expect(fallback.className).toContain("dark:bg-[#1e293b]");
    expect(fallback.className).toContain("tabular-nums");

    // Neighbor AMD still renders its canonical logo img
    const amdImg = within(getRowByTicker("AMD")).getByTestId("ticker-logo-img");
    expect(amdImg.getAttribute("src")).toMatch(/\/api\/v1\/logos\/AMD$/);
  });

  it("14. transitions gracefully on img onError for HKEX rows (700.hk, 5.hk, 9988.HK) to solid brushed-gold monograms", async () => {
    setupApiMocks();

    renderWithProviders(
      <>
        <MarketSwitchControls />
        <ListBoard />
      </>,
    );
    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(3);
    });

    fireEvent.click(screen.getByTestId("test-switch-hk"));
    await waitFor(() => {
      expect(
        screen
          .getAllByTestId("list-quote-row")
          .some((row) => row.getAttribute("data-ticker") === "700.hk"),
      ).toBe(true);
    });

    const expected = [
      { ticker: "700.hk", canonical: "0700.HK", monogram: "70" },
      { ticker: "5.hk", canonical: "0005.HK", monogram: "5" },
      { ticker: "9988.HK", canonical: "9988.HK", monogram: "99" },
    ] as const;

    for (const item of expected) {
      const row = getRowByTicker(item.ticker);
      fireEvent.error(within(row).getByTestId("ticker-logo-img"));
      const badge = within(row).getByTestId("ticker-logo-fallback");
      expect(badge).toHaveTextContent(item.monogram);
      expect(badge).toHaveAttribute("data-canonical-ticker", item.canonical);
      expect(badge).toHaveAttribute("data-market", "hk");
      expect(badge.className).toContain("bg-[#fef9eb]");
      expect(badge.className).toContain("text-[#7c5a00]");
      expect(badge.className).toContain("dark:bg-[#241d0c]");
      expect(badge.className).toContain("dark:text-[#f5d57a]");
    }
  });

  it("15. coexists cleanly with Buy Check modal (list-row-buy-check-NVDA) while keeping canonical row marks intact", async () => {
    setupApiMocks();

    renderWithProviders(<ListBoard />);
    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(3);
    });

    const buyCheckBtn = screen.getByTestId("list-row-buy-check-NVDA");
    fireEvent.click(buyCheckBtn);

    await waitFor(() => {
      expect(screen.getByTestId("buy-reality-check-modal")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("buy-reality-check-close-btn"));

    await waitFor(() => {
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
    });

    const nvdaImg = within(getRowByTicker("NVDA")).getByTestId("ticker-logo-img");
    expect(nvdaImg.getAttribute("src")).toMatch(/\/api\/v1\/logos\/NVDA$/);
  });

  it("16. coexists cleanly with row Pin action (list-row-pin-NVDA) and preserves canonical logos", async () => {
    setupApiMocks();

    renderWithProviders(<ListBoard />);
    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(3);
    });

    const pinBtn = screen.getByTestId("list-row-pin-NVDA");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(pinBtn);

    await waitFor(() => {
      expect(screen.getByTestId("list-row-pin-NVDA")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });

    // Activate Pinned filter chip so only NVDA remains visible
    const pinnedFilterBtn = screen.getByRole("button", { name: /^Pinned/i });
    fireEvent.click(pinnedFilterBtn);

    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(1);
    });

    const nvdaImg = within(getRowByTicker("NVDA")).getByTestId("ticker-logo-img");
    expect(nvdaImg.getAttribute("src")).toBe(api.logoUrl("NVDA"));
  });

  it("17. coexists cleanly with Unreviewed filter and Blitz Filtered launch without disturbing row logos", async () => {
    setupApiMocks();
    // Mark AMD reviewed so Unreviewed narrows covered rows cleanly
    seedCommuteReviewed(["AMD"]);

    renderWithProviders(<ListBoard />);
    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(3);
    });

    const unreviewedBtn = screen.getByTestId("list-filter-unreviewed");
    fireEvent.click(unreviewedBtn);

    await waitFor(() => {
      expect(screen.getByTestId("list-filter-unreviewed")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(2);
    });

    expect(
      within(getRowByTicker("NVDA"))
        .getByTestId("ticker-logo-img")
        .getAttribute("src"),
    ).toMatch(/\/api\/v1\/logos\/NVDA$/);

    const blitzBtn = screen.getByTestId("list-blitz-filtered-btn");
    fireEvent.click(blitzBtn);

    await waitFor(() => {
      expect(screen.getByTestId("instant-brief-drawer")).toBeInTheDocument();
    });
  });

  it("18. switches cleanly between US and HKEX markets, updating canonical logo URLs and recovering after onError", async () => {
    setupApiMocks();

    renderWithProviders(
      <>
        <MarketSwitchControls />
        <ListBoard />
      </>,
    );
    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(3);
    });

    // Error NVDA in US view
    fireEvent.error(within(getRowByTicker("NVDA")).getByTestId("ticker-logo-img"));
    expect(
      within(getRowByTicker("NVDA")).getByTestId("ticker-logo-fallback"),
    ).toHaveTextContent("NV");

    // Switch to HKEX -> fresh canonical 0700.HK and 0005.HK images render
    fireEvent.click(screen.getByTestId("test-switch-hk"));
    await waitFor(() => {
      expect(
        screen
          .getAllByTestId("list-quote-row")
          .some((row) => row.getAttribute("data-ticker") === "700.hk"),
      ).toBe(true);
    });

    expect(
      within(getRowByTicker("700.hk"))
        .getByTestId("ticker-logo-img")
        .getAttribute("src"),
    ).toMatch(/\/api\/v1\/logos\/0700\.HK$/);
    expect(
      within(getRowByTicker("5.hk"))
        .getByTestId("ticker-logo-img")
        .getAttribute("src"),
    ).toMatch(/\/api\/v1\/logos\/0005\.HK$/);

    // Switch back to US -> NVDA image mounts freshly with canonical /api/v1/logos/NVDA
    fireEvent.click(screen.getByTestId("test-switch-us"));
    await waitFor(() => {
      expect(
        screen
          .getAllByTestId("list-quote-row")
          .some((row) => row.getAttribute("data-ticker") === "NVDA"),
      ).toBe(true);
    });
    expect(
      within(getRowByTicker("NVDA"))
        .getByTestId("ticker-logo-img")
        .getAttribute("src"),
    ).toMatch(/\/api\/v1\/logos\/NVDA$/);
  });

  it("19. maintains row accessibility, decorative aria-hidden marks, zero double checkmarks, and zero nested interactives", async () => {
    setupApiMocks();

    const { container } = renderWithProviders(
      <>
        <MarketSwitchControls />
        <ListBoard />
      </>,
    );
    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(3);
    });

    const checkAccessibility = () => {
      const imgs = screen.getAllByTestId("ticker-logo-img");
      expect(imgs.length).toBeGreaterThanOrEqual(3);
      for (const img of imgs) {
        expect(img).toHaveAttribute("alt", "");
        expect(img).toHaveAttribute("aria-hidden", "true");
      }
      const interactiveSelector = "a, button, input, select, textarea";
      for (const el of Array.from(container.querySelectorAll(interactiveSelector))) {
        expect(el.querySelector(interactiveSelector)).toBeNull();
      }
      expect(container.textContent ?? "").not.toContain(DOUBLE_CHECK);
    };

    checkAccessibility();

    fireEvent.click(screen.getByTestId("test-switch-hk"));
    await waitFor(() => {
      expect(
        screen
          .getAllByTestId("list-quote-row")
          .some((row) => row.getAttribute("data-ticker") === "700.hk"),
      ).toBe(true);
    });

    checkAccessibility();
  });

  it("20. passes full 13-Layer rendered DOM audit & mobile-safe min-w-0 layout across US & HKEX image and fallback states", async () => {
    setupApiMocks();

    const { container } = renderWithProviders(
      <>
        <MarketSwitchControls />
        <ListBoard />
      </>,
    );
    await waitFor(() => {
      expect(screen.getAllByTestId("list-quote-row")).toHaveLength(3);
    });

    // US resting image state
    assertDomThirteenLayerClean(container);
    for (const row of screen.getAllByTestId("list-quote-row")) {
      expect(row.className).toContain("min-w-0");
    }

    // US fallback monogram state
    fireEvent.error(within(getRowByTicker("NVDA")).getByTestId("ticker-logo-img"));
    assertDomThirteenLayerClean(container);

    // Switch to HKEX image + fallback monogram state
    fireEvent.click(screen.getByTestId("test-switch-hk"));
    await waitFor(() => {
      expect(
        screen
          .getAllByTestId("list-quote-row")
          .some((row) => row.getAttribute("data-ticker") === "700.hk"),
      ).toBe(true);
    });
    assertDomThirteenLayerClean(container);

    fireEvent.error(within(getRowByTicker("700.hk")).getByTestId("ticker-logo-img"));
    fireEvent.error(within(getRowByTicker("5.hk")).getByTestId("ticker-logo-img"));
    assertDomThirteenLayerClean(container);
  });
});
