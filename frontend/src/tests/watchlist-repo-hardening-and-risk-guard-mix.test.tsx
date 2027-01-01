/**
 * MarketPulse Historic Milestone Cycle 250 — Track 250A (`378th` Vitest Suite, EXACTLY `20` tests):
 * Watchlist Repository Hardening Contracts + `WatchlistRiskGuard` Dual-Market Mix Pill
 * (`data-testid="risk-guard-market-mix-pill"`):
 *
 * - Block 1 — Backend Watchlist Repo Static Contracts & 14-Layer CI Fortress (5 tests):
 *   1. `backend/app/db/repositories/watchlist.py` imports `_canonicalize_ticker`, defines
 *      `_normalize_email` & `_legacy_hkex_alias`, and uses case/whitespace-insensitive email scoping.
 *   2. `watchlist.py` `list_for_user()`, `add()`, and `remove()` canonicalize HKEX tickers,
 *      handle legacy unpadded aliases, and stay DB-agnostic (zero `ON CONFLICT`).
 *   3. `backend/tests/test_watchlist_repo_hardening.py` defines EXACTLY 5 pytest hardening tests.
 *   4. 14-Layer CI Fortress static audit on `WatchlistRiskGuard.tsx` (with non-vacuous regex proof).
 *   5. Privacy & copy hygiene (`0` local paths, `0` personal handles, `0` double checkmarks,
 *      `0` `setState` in `useEffect`) across all 4 Track 250A owned files.
 *
 * - Block 2 — Pure Unit Tests for `computeWatchlistMarketMix` (4 tests):
 *   6. Counts US-only (`3 US`), HKEX-only (`4 HKEX`), and dual-market (`2 US · 2 HKEX`) watchlists.
 *   7. Canonicalizes & deduplicates HKEX aliases (`700.hk` <-> `0700.HK`, `5.HK` <-> `0005.HK`)
 *      and mixed-case/whitespace US symbols without double-counting.
 *   8. Returns zero totals & blank label for empty/whitespace inputs without mutating frozen inputs.
 *   9. Guarantees strictly privacy-safe labels (zero `$` / `HK$` / `US$` / share counts).
 *
 * - Block 3 — Rendered `<WatchlistRiskGuard />` Dual-Market Mix Pill & Integration (11 tests):
 *  10. US-only (`3 US`) non-interactive `<span>` pill with exact solid Light/Dark editorial classes.
 *  11. HKEX-only (`2 HKEX` and `4 HKEX` with unpadded aliases) pill text & data attributes.
 *  12. Dual-market (`2 US · 2 HKEX`) cross-border split pill in Risk Guard header.
 *  13. Canonical HKEX alias dedup in rendered DOM (`700.hk` + `0700.HK` -> `1 US · 1 HKEX`).
 *  14. Hidden / zero clutter when `rows` is empty (`[]`), single-stock (`< 2`), or blank.
 *  15. Dynamic `In Book` scope toggle updates `2 US · 2 HKEX` -> `2 HKEX` and restores cleanly.
 *  16. Dynamic `In Book` scope toggle across mixed (`1 US · 1 HKEX`) and single US (`1 US`)
 *      holdings with bidirectional HKEX matching (`700.HK` <-> `0700.HK`).
 *  17. Coexists cleanly with Health Score 4-pillar drawer (`risk-guard-health-drawer`) and
 *      overnight heat budget controls (`0.5%`/`2%` risk, `3%`/`8%` ceiling).
 *  18. Coexists cleanly with `Copy Risk Brief`, `Save Note`, and `Ask Chat on Risk` footer CTAs.
 *  19. Strictly privacy-safe pill text & tooltip even when Personal Portfolio holds large balances.
 *  20. Full 14-Layer CI Fortress rendered DOM audit (resting, `In Book`-scoped, and Health-Drawer
 *      expanded states; `0` nested interactives; `0px` mobile wrap safety).
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  WatchlistRiskGuard,
  clearGuardRegimeCache,
  computeWatchlistMarketMix,
  type WatchlistRiskRow,
} from "@/components/WatchlistRiskGuard";
import * as chatEvents from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
} from "@/lib/ticker-notes-store";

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
  fetchMarketRegime: vi.fn().mockRejectedValue(new Error("offline")),
}));

// ── Paths & Permanent 14-Layer CI Fortress Patterns ──────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const WATCHLIST_REPO_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "db",
  "repositories",
  "watchlist.py",
);
const WATCHLIST_REPO_TESTS_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_watchlist_repo_hardening.py",
);
const RISK_GUARD_PATH = path.join(
  SRC_ROOT,
  "components",
  "WatchlistRiskGuard.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "watchlist-repo-hardening-and-risk-guard-mix.test.tsx",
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
const RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const SLASH_ALPHA_RE = /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;
const TRANSLUCENT_10_15_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const BRACKET_ALPHA_RE =
  /(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|from|via|to|fill|stroke)-\[[^\]]+\]\/[0-9]{1,2}\b/;
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const UNSAFE_SCHEME_PATTERN = "(?:javascript|data|vbscript|file)";
const LITERAL_UNSAFE_HREF_RE = new RegExp(
  `\\bhref\\s*=\\s*(?:["']\\s*${UNSAFE_SCHEME_PATTERN}:|\\{\\s*["'\`]\\s*${UNSAFE_SCHEME_PATTERN}:)`,
  "i",
);
const DANGEROUS_HTML_RE = /\bdangerouslySetInnerHTML\b/;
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

function findAlphaUtilities(text: string): string[] {
  const hits: string[] = [];
  ANY_ALPHA_UTILITY_GLOBAL_RE.lastIndex = 0;
  let match: RegExpExecArray | null = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(text);
  while (match !== null) {
    if (match[1]) hits.push(match[1]);
    match = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(text);
  }
  return hits;
}

function assertDomFourteenLayerClean(root: HTMLElement): void {
  // Zero nested interactives
  const interactiveSelector = "a, button, input, select, textarea";
  for (const node of Array.from(
    root.querySelectorAll<HTMLElement>(interactiveSelector),
  )) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }

  // Zero duplicate checkmarks or privacy leaks
  const text = root.textContent ?? "";
  expect(text).not.toContain(DOUBLE_CHECK);
  expect(text).not.toContain(FORBIDDEN_WIN_PATH);
  expect(text).not.toContain(FORBIDDEN_MAC_PATH);
  expect(text).not.toContain(FORBIDDEN_HOME_PATH);
  expect(text.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);

  // Layer 14: strictly 0 unsafe anchor href schemes
  for (const anchor of Array.from(root.querySelectorAll<HTMLAnchorElement>("a"))) {
    const hrefAttr = anchor.getAttribute("href") ?? "";
    expect(UNSAFE_DOM_HREF_SCHEME_RE.test(hrefAttr)).toBe(false);
  }

  // Layers 1–13 across every element's class and style attributes
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";

    for (const attr of [cls, styleAttr]) {
      expect(attr).not.toMatch(RGBA_HSLA_RE);
      expect(attr).not.toMatch(HEX_ALPHA_RE);
      expect(attr).not.toMatch(SLASH_ALPHA_RE);
      expect(attr).not.toMatch(COLOR_MIX_RE);
      expect(attr).not.toMatch(BACKDROP_FILTER_RE);
    }

    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(BRACKET_ALPHA_RE);
    expect(findAlphaUtilities(` ${cls} `)).toEqual([]);
  }
}

// ── Shared Fixtures ──────────────────────────────────────────────────────────

const US_ONLY_THREE: WatchlistRiskRow[] = [
  { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 92 },
  { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 86 },
  { ticker: "JPM", sector: "Financials", signal: "NEUTRAL", evidencePct: 82 },
];

const HKEX_ONLY_TWO: WatchlistRiskRow[] = [
  { ticker: "0700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 90 },
  { ticker: "9988.HK", sector: "HK Tech", signal: "BEARISH", evidencePct: 84 },
];

const HKEX_ONLY_FOUR_ALIASES: WatchlistRiskRow[] = [
  { ticker: "700.hk", sector: "HK Tech", signal: "BULLISH", evidencePct: 90 },
  { ticker: "9988.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 84 },
  { ticker: "1299.HK", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 80 },
  { ticker: "5.HK", sector: "HK Financials", signal: "BEARISH", evidencePct: 82 },
];

const DUAL_MARKET_FOUR: WatchlistRiskRow[] = [
  { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 92 },
  { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 86 },
  { ticker: "0700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 90 },
  { ticker: "9988.HK", sector: "HK Tech", signal: "NEUTRAL", evidencePct: 82 },
];

beforeEach(() => {
  window.localStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
  clearPortfolioState();
  clearTickerNotes();
  clearGuardRegimeCache();
});

afterEach(() => {
  cleanup();
  deskAudio.setDeskSoundEnabled(false);
  clearPortfolioState();
  clearTickerNotes();
  clearGuardRegimeCache();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — BACKEND WATCHLIST REPO CONTRACTS & 14-LAYER FORTRESS (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Watchlist Repo Hardening Static Contracts & 14-Layer Fortress (5 tests)", () => {
  // 1
  it("1. verifies watchlist.py imports _canonicalize_ticker, defines _normalize_email & _legacy_hkex_alias, and scopes emails case/whitespace-insensitively", () => {
    const source = fs.readFileSync(WATCHLIST_REPO_PATH, "utf8");

    expect(source).toContain(
      "from app.services.prediction_resolver import _canonicalize_ticker",
    );
    expect(source).toMatch(/def _normalize_email\s*\(\s*email:\s*str\s*\)\s*->\s*str/);
    expect(source).toMatch(
      /def _legacy_hkex_alias\s*\(\s*symbol:\s*str\s*\)\s*->\s*str\s*\|\s*None/,
    );
    expect(source).toContain(
      "func.lower(func.trim(watchlist.c.user_email)) == user_email",
    );
  });

  // 2
  it("2. verifies watchlist.py list_for_user, add, and remove canonicalize HKEX tickers, upgrade/delete legacy aliases, and remain DB-agnostic", () => {
    const source = fs.readFileSync(WATCHLIST_REPO_PATH, "utf8");

    expect(source).toMatch(/async def list_for_user\s*\(/);
    expect(source).toMatch(/async def add\s*\(/);
    expect(source).toMatch(/async def remove\s*\(/);
    expect(source).toContain("_legacy_hkex_alias(symbol)");
    expect(source).toContain("func.upper(func.trim(watchlist.c.ticker)).in_(");
    expect(source).toContain('d["ticker"] = _canonicalize_ticker(');
    expect(source).toContain("user_email=user_email,");
    expect(source).toContain("ticker=symbol,");
    const codeWithoutDocstrings = source.replace(/"""[\s\S]*?"""/g, "");
    expect(codeWithoutDocstrings).not.toMatch(/on_conflict|ON CONFLICT/i);
    expect(codeWithoutDocstrings).not.toMatch(/dialects\.postgresql/);
  });

  // 3
  it("3. verifies test_watchlist_repo_hardening.py defines EXACTLY 5 pytest tests covering email normalization, legacy upgrade, alias deletion, and user isolation", () => {
    const source = fs.readFileSync(WATCHLIST_REPO_TESTS_PATH, "utf8");
    const testDefs = source.match(/^(?:async\s+)?def\s+test_[a-zA-Z0-9_]+\s*\(/gm) ?? [];

    expect(testDefs).toHaveLength(5);
    expect(source).toContain("  Dev@Local ");
    expect(source).toContain("700.hk");
    expect(source).toContain("0700.HK");
    expect(source).toContain("5.HK");
    expect(source).toContain("0005.HK");
    expect(source).toContain("list_for_user");
    expect(source).toContain("remove");
  });

  // 4
  it("4. enforces full 14-Layer CI Fortress static hygiene on WatchlistRiskGuard.tsx (with non-vacuous regex proof)", () => {
    // Non-vacuous positive checks proving scanners reject forbidden patterns
    expect(AL_GLASS_RE.test("al-glass card")).toBe(true);
    expect(BACKDROP_BLUR_RE.test("backdrop-blur-md")).toBe(true);
    expect(COLOR_MIX_RE.test("color-mix(in srgb, red 50%, white)")).toBe(true);
    expect(RGBA_HSLA_RE.test("rgba(15, 23, 42, 0.5)")).toBe(true);
    expect(HEX_ALPHA_RE.test("#1e293b80")).toBe(true);
    expect(SLASH_ALPHA_RE.test("oklch(1 0 0 / 10%)")).toBe(true);
    expect(findAlphaUtilities(" bg-slate-100/80 border-[var(--al-outline)]/50 ")).toEqual([
      "bg-slate-100/80",
      "border-[var(--al-outline)]/50",
    ]);
    expect(LITERAL_UNSAFE_HREF_RE.test('<a href="javascript:alert(1)">x</a>')).toBe(
      true,
    );

    const raw = fs.readFileSync(RISK_GUARD_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    expect(stripped).toContain('data-testid="risk-guard-market-mix-pill"');
    expect(stripped).toContain(
      "border-[var(--al-outline)] bg-slate-100",
    );
    expect(stripped).toContain("dark:bg-[#1e293b] dark:text-slate-200");

    for (const content of [stripped, raw]) {
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(BACKDROP_FILTER_RE);
      expect(content).not.toMatch(COLOR_MIX_RE);
      expect(content).not.toMatch(RGBA_HSLA_RE);
      expect(content).not.toMatch(HEX_ALPHA_RE);
      expect(content).not.toMatch(SLASH_ALPHA_RE);
      expect(content).not.toMatch(TRANSLUCENT_10_15_20_RE);
      expect(content).not.toMatch(DARK_950_TRANSLUCENT_RE);
      expect(content).not.toMatch(BRACKET_ALPHA_RE);
      expect(content).not.toMatch(LITERAL_UNSAFE_HREF_RE);
      expect(content).not.toMatch(DANGEROUS_HTML_RE);
      expect(findAlphaUtilities(content)).toEqual([]);
    }
  });

  // 5
  it("5. enforces privacy & copy hygiene (0 local paths, 0 personal handles, 0 double checkmarks, 0 setState in useEffect) across all 4 owned files", () => {
    const ownedPaths = [
      WATCHLIST_REPO_PATH,
      WATCHLIST_REPO_TESTS_PATH,
      RISK_GUARD_PATH,
      SELF_SUITE_PATH,
    ];

    for (const filePath of ownedPaths) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(DOUBLE_CHECK);
    }

    // Ensure no setState added inside useEffect blocks in WatchlistRiskGuard.tsx
    const guardSource = stripCommentsPreserveLines(
      fs.readFileSync(RISK_GUARD_PATH, "utf8"),
    );
    const useEffectBlocks = guardSource.match(/useEffect\s*\(\s*\(\)\s*=>\s*\{[\s\S]*?\},\s*\[[^\]]*\]\s*\)/g) ?? [];
    for (const block of useEffectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z][a-zA-Z0-9]*\s*\(/);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — PURE UNIT TESTS FOR computeWatchlistMarketMix (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — computeWatchlistMarketMix Pure Helper (4 tests)", () => {
  // 6
  it("6. classifies US-only (3 US), HKEX-only (4 HKEX), and dual-market (2 US · 2 HKEX) watchlists accurately", () => {
    expect(computeWatchlistMarketMix(US_ONLY_THREE)).toEqual({
      usCount: 3,
      hkCount: 0,
      total: 3,
      label: "3 US",
    });

    expect(computeWatchlistMarketMix(HKEX_ONLY_FOUR_ALIASES)).toEqual({
      usCount: 0,
      hkCount: 4,
      total: 4,
      label: "4 HKEX",
    });

    expect(computeWatchlistMarketMix(DUAL_MARKET_FOUR)).toEqual({
      usCount: 2,
      hkCount: 2,
      total: 4,
      label: "2 US · 2 HKEX",
    });
  });

  // 7
  it("7. canonicalizes and deduplicates HKEX aliases (700.hk <-> 0700.HK, 5.HK <-> 0005.HK) and mixed-case US tickers", () => {
    const duplicateRows: WatchlistRiskRow[] = [
      { ticker: " 700.hk ", sector: "HK Tech", signal: "BULLISH", evidencePct: 90 },
      { ticker: "0700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 90 },
      { ticker: "5.HK", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 80 },
      { ticker: "0005.hk", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 80 },
      { ticker: " nvda ", sector: "Semis", signal: "BULLISH", evidencePct: 92 },
      { ticker: "NVDA", sector: "Semis", signal: "BULLISH", evidencePct: 92 },
    ];

    expect(computeWatchlistMarketMix(duplicateRows)).toEqual({
      usCount: 1,
      hkCount: 2,
      total: 3,
      label: "1 US · 2 HKEX",
    });
  });

  // 8
  it("8. returns zero totals and empty label for empty/blank rows and never mutates deeply frozen inputs", () => {
    expect(computeWatchlistMarketMix([])).toEqual({
      usCount: 0,
      hkCount: 0,
      total: 0,
      label: "",
    });

    const blankRows: WatchlistRiskRow[] = [
      { ticker: "", sector: "Tech", signal: null, evidencePct: null },
      { ticker: "   ", sector: "Tech", signal: null, evidencePct: null },
    ];
    expect(computeWatchlistMarketMix(blankRows)).toEqual({
      usCount: 0,
      hkCount: 0,
      total: 0,
      label: "",
    });

    const frozen = Object.freeze(
      DUAL_MARKET_FOUR.map((row) => Object.freeze({ ...row })),
    );
    expect(computeWatchlistMarketMix(frozen)).toEqual({
      usCount: 2,
      hkCount: 2,
      total: 4,
      label: "2 US · 2 HKEX",
    });
  });

  // 9
  it("9. produces strictly privacy-safe labels across dotted US share classes (BRK.B) and HKEX codes with zero dollar symbols", () => {
    const mixedClassRows: WatchlistRiskRow[] = [
      { ticker: "BRK.B", sector: "Financials", signal: "BULLISH", evidencePct: 85 },
      { ticker: "NVDA", sector: "Semis", signal: "BULLISH", evidencePct: 92 },
      { ticker: "0388.HK", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 80 },
    ];

    const mix = computeWatchlistMarketMix(mixedClassRows);
    expect(mix.label).toBe("2 US · 1 HKEX");
    expect(mix.label).not.toContain("$");
    expect(mix.label).not.toMatch(/HK\$|US\$|shares?/i);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — RENDERED <WatchlistRiskGuard /> DUAL-MARKET MIX PILL (11 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <WatchlistRiskGuard /> Dual-Market Mix Pill (11 tests)", () => {
  // 10
  it("10. renders US-only (3 US) non-interactive <span> risk-guard-market-mix-pill with exact solid Light/Dark editorial classes", () => {
    render(<WatchlistRiskGuard rows={US_ONLY_THREE} scopeLabel="US Universe" />);

    const pill = screen.getByTestId("risk-guard-market-mix-pill");
    expect(pill.tagName).toBe("SPAN");
    expect(pill).toHaveTextContent("3 US");
    expect(pill).toHaveAttribute("data-us-count", "3");
    expect(pill).toHaveAttribute("data-hk-count", "0");
    expect(pill).toHaveClass(
      "tabular-nums",
      "border-[var(--al-outline)]",
      "bg-slate-100",
      "text-slate-700",
      "dark:bg-[#1e293b]",
      "dark:text-slate-200",
      "shrink-0",
      "whitespace-nowrap",
      "max-w-full",
    );
    expect(pill.closest("button")).toBeNull();
    expect(pill.closest("a")).toBeNull();
  });

  // 11
  it("11. renders HKEX-only (2 HKEX and 4 HKEX with unpadded aliases) accurately", () => {
    const { rerender } = render(
      <WatchlistRiskGuard rows={HKEX_ONLY_TWO} scopeLabel="HKEX Core" />,
    );

    const pillTwo = screen.getByTestId("risk-guard-market-mix-pill");
    expect(pillTwo).toHaveTextContent("2 HKEX");
    expect(pillTwo).toHaveAttribute("data-us-count", "0");
    expect(pillTwo).toHaveAttribute("data-hk-count", "2");

    rerender(
      <WatchlistRiskGuard rows={HKEX_ONLY_FOUR_ALIASES} scopeLabel="HKEX Core" />,
    );
    const pillFour = screen.getByTestId("risk-guard-market-mix-pill");
    expect(pillFour).toHaveTextContent("4 HKEX");
    expect(pillFour).toHaveAttribute("data-us-count", "0");
    expect(pillFour).toHaveAttribute("data-hk-count", "4");
  });

  // 12
  it("12. renders dual-market cross-border split (2 US · 2 HKEX) inside the Risk Guard header", () => {
    render(
      <WatchlistRiskGuard rows={DUAL_MARKET_FOUR} scopeLabel="Global Favourites" />,
    );

    const guard = screen.getByTestId("watchlist-risk-guard");
    const pill = within(guard).getByTestId("risk-guard-market-mix-pill");
    expect(pill).toHaveTextContent("2 US · 2 HKEX");
    expect(pill).toHaveAttribute("data-us-count", "2");
    expect(pill).toHaveAttribute("data-hk-count", "2");
    expect(pill.parentElement).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
  });

  // 13
  it("13. deduplicates canonical HKEX aliases in rendered DOM (700.hk + 0700.HK -> 1 US · 1 HKEX)", () => {
    const aliasMixRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "Semis", signal: "BULLISH", evidencePct: 92 },
      { ticker: "700.hk", sector: "HK Tech", signal: "BULLISH", evidencePct: 90 },
      { ticker: "0700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 90 },
    ];

    render(<WatchlistRiskGuard rows={aliasMixRows} />);

    const pill = screen.getByTestId("risk-guard-market-mix-pill");
    expect(pill).toHaveTextContent("1 US · 1 HKEX");
    expect(pill).toHaveAttribute("data-us-count", "1");
    expect(pill).toHaveAttribute("data-hk-count", "1");
  });

  // 14
  it("14. hides risk-guard-market-mix-pill completely with zero clutter when rows are empty, single-row, or whitespace-only", () => {
    const { rerender } = render(<WatchlistRiskGuard rows={[]} />);
    expect(
      screen.queryByTestId("risk-guard-market-mix-pill"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("watchlist-risk-guard"),
    ).not.toBeInTheDocument();

    rerender(<WatchlistRiskGuard rows={[US_ONLY_THREE[0]]} />);
    expect(
      screen.queryByTestId("risk-guard-market-mix-pill"),
    ).not.toBeInTheDocument();

    rerender(
      <WatchlistRiskGuard
        rows={[
          { ticker: "   ", sector: "Tech", signal: null, evidencePct: null },
          { ticker: "", sector: "Tech", signal: null, evidencePct: null },
        ]}
      />,
    );
    expect(
      screen.queryByTestId("risk-guard-market-mix-pill"),
    ).not.toBeInTheDocument();
  });

  // 15
  it("15. updates risk-guard-market-mix-pill dynamically on In Book scope toggle (2 US · 2 HKEX -> 2 HKEX -> 2 US · 2 HKEX)", () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 360,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "9988.HK",
      shares: 300,
      avgCost: 92,
      currency: "HKD",
    });

    render(
      <WatchlistRiskGuard rows={DUAL_MARKET_FOUR} scopeLabel="Global Favourites" />,
    );

    const mixPill = screen.getByTestId("risk-guard-market-mix-pill");
    expect(mixPill).toHaveTextContent("2 US · 2 HKEX");
    expect(mixPill).toHaveAttribute("data-us-count", "2");
    expect(mixPill).toHaveAttribute("data-hk-count", "2");

    const inBookBtn = screen.getByTestId("risk-guard-in-book-pill");
    fireEvent.click(inBookBtn);

    expect(mixPill).toHaveTextContent("2 HKEX");
    expect(mixPill).toHaveAttribute("data-us-count", "0");
    expect(mixPill).toHaveAttribute("data-hk-count", "2");

    // Toggle back off -> restores full dual-market split
    fireEvent.click(inBookBtn);
    expect(mixPill).toHaveTextContent("2 US · 2 HKEX");
    expect(mixPill).toHaveAttribute("data-us-count", "2");
    expect(mixPill).toHaveAttribute("data-hk-count", "2");
  });

  // 16
  it("16. updates risk-guard-market-mix-pill cleanly for mixed held subset (1 US · 1 HKEX) and single US held position (1 US) via bidirectional HKEX matching", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 135,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "700.hk",
      shares: 100,
      avgCost: 355,
      currency: "HKD",
    });

    const { unmount } = render(
      <WatchlistRiskGuard rows={DUAL_MARKET_FOUR} scopeLabel="Cross-Border" />,
    );

    fireEvent.click(screen.getByTestId("risk-guard-in-book-pill"));
    const mixedPill = screen.getByTestId("risk-guard-market-mix-pill");
    expect(mixedPill).toHaveTextContent("1 US · 1 HKEX");
    expect(mixedPill).toHaveAttribute("data-us-count", "1");
    expect(mixedPill).toHaveAttribute("data-hk-count", "1");

    // Single US held position -> 1 US when In Book scope is engaged
    unmount();
    clearPortfolioState();
    upsertPortfolioHolding({
      ticker: "LLY",
      shares: 5,
      avgCost: 750,
      currency: "USD",
    });

    render(<WatchlistRiskGuard rows={DUAL_MARKET_FOUR} scopeLabel="Cross-Border" />);
    fireEvent.click(screen.getByTestId("risk-guard-in-book-pill"));
    const singleUsPill = screen.getByTestId("risk-guard-market-mix-pill");
    expect(singleUsPill).toHaveTextContent("1 US");
    expect(singleUsPill).toHaveAttribute("data-us-count", "1");
    expect(singleUsPill).toHaveAttribute("data-hk-count", "0");
  });

  // 17
  it("17. coexists cleanly with Health Score 4-pillar drawer toggle and overnight heat budget controls", () => {
    render(
      <WatchlistRiskGuard rows={DUAL_MARKET_FOUR} scopeLabel="Global Desk" />,
    );

    const mixPill = screen.getByTestId("risk-guard-market-mix-pill");
    expect(mixPill).toHaveTextContent("2 US · 2 HKEX");

    // Open Health Score drawer
    fireEvent.click(screen.getByTestId("risk-guard-score-pill"));
    const drawer = screen.getByTestId("risk-guard-health-drawer");
    expect(drawer).toBeInTheDocument();
    expect(within(drawer).getByTestId("risk-guard-pillar-sector")).toBeInTheDocument();
    expect(within(drawer).getByTestId("risk-guard-pillar-heat")).toBeInTheDocument();

    // Switch risk/trade to 2% and ceiling to 3% -> market mix pill remains intact
    fireEvent.click(screen.getByTestId("heat-risk-pct-2"));
    fireEvent.click(screen.getByTestId("heat-ceiling-pct-3"));
    expect(screen.getByTestId("risk-guard-market-mix-pill")).toHaveTextContent(
      "2 US · 2 HKEX",
    );

    // Close drawer via Hide button
    fireEvent.click(screen.getByTestId("risk-guard-health-drawer-close"));
    expect(
      screen.queryByTestId("risk-guard-health-drawer"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("risk-guard-market-mix-pill")).toHaveTextContent(
      "2 US · 2 HKEX",
    );
  });

  // 18
  it("18. coexists cleanly with Copy Risk Brief, Save Note, and Ask Chat on Risk footer actions", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WatchlistRiskGuard rows={DUAL_MARKET_FOUR} scopeLabel="Global Desk" />,
    );

    expect(screen.getByTestId("risk-guard-market-mix-pill")).toHaveTextContent(
      "2 US · 2 HKEX",
    );

    // Copy Risk Brief
    await act(async () => {
      fireEvent.click(screen.getByTestId("risk-guard-copy-brief-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("risk-guard-copy-brief-btn")).toHaveTextContent(
      "Copied brief",
    );

    // Save Note
    const saveBtn = screen.getByTestId("risk-guard-save-note-btn");
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(getTickerNote("NVDA")).not.toBeNull();

    // Ask Chat on Risk
    fireEvent.click(screen.getByTestId("risk-guard-ask-chat-btn"));
    expect(openChatSpy).toHaveBeenCalledTimes(1);

    // Market mix pill unchanged and crisp
    expect(screen.getByTestId("risk-guard-market-mix-pill")).toHaveTextContent(
      "2 US · 2 HKEX",
    );
  });

  // 19
  it("19. enforces strict privacy hygiene on risk-guard-market-mix-pill with zero dollar figures or share counts even with funded holdings", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 250,
      avgCost: 138.75,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 1200,
      avgCost: 382.5,
      currency: "HKD",
    });

    render(
      <WatchlistRiskGuard rows={DUAL_MARKET_FOUR} scopeLabel="Global Desk" />,
    );

    const assertPillPrivacySafe = () => {
      const pill = screen.getByTestId("risk-guard-market-mix-pill");
      const text = pill.textContent ?? "";
      const title = pill.getAttribute("title") ?? "";
      for (const value of [text, title]) {
        expect(value).not.toContain("$");
        expect(value).not.toMatch(/HK\$|US\$|USD|HKD/i);
        expect(value).not.toContain("250");
        expect(value).not.toContain("1200");
        expect(value).not.toContain("138.75");
        expect(value).not.toContain("382.5");
        expect(value).not.toMatch(/\bshares?\b/i);
      }
    };

    assertPillPrivacySafe();
    fireEvent.click(screen.getByTestId("risk-guard-in-book-pill"));
    assertPillPrivacySafe();
  });

  // 20
  it("20. passes full 14-Layer CI Fortress rendered DOM audit (zero nested interactives, zero non-scrim alpha, mobile-safe wrapping) across resting, In-Book, and expanded-drawer states", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 135,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 360,
      currency: "HKD",
    });

    const { container } = render(
      <WatchlistRiskGuard rows={DUAL_MARKET_FOUR} scopeLabel="Global Desk" />,
    );

    const guard = screen.getByTestId("watchlist-risk-guard");
    expect(guard).toHaveClass("min-w-0", "max-w-full");

    // Resting state
    assertDomFourteenLayerClean(container);

    // Engage In-Book scope
    fireEvent.click(screen.getByTestId("risk-guard-in-book-pill"));
    expect(screen.getByTestId("risk-guard-market-mix-pill")).toHaveTextContent(
      "1 US · 1 HKEX",
    );
    assertDomFourteenLayerClean(container);

    // Expand Health Score 4-pillar drawer
    fireEvent.click(screen.getByTestId("risk-guard-score-pill"));
    expect(screen.getByTestId("risk-guard-health-drawer")).toBeInTheDocument();
    assertDomFourteenLayerClean(container);
  });
});
