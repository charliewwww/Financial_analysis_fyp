/**
 * Cycle 253 — Track 253A (`387th` Vitest Suite, EXACTLY `20` tests):
 * Backend `signals.py` Repository Hardening Static Contracts + `<SignalCardItem />`
 * Canonical `<TickerLogo size="xs" decorative />` Integration, US/HKEX Fallback Craft,
 * Action Coexistence, Mobile `390x844` Zero-Overflow & Permanent 15-Layer CI Fortress.
 *
 * - Block 1 — Backend `signals.py` & Hardening Suite Static Contracts (4 tests):
 *   1. Verifies `signals.py` imports `math`, uses deferred helper wrappers for
 *      `_canonicalize_ticker` (`app.services.prediction_resolver`) & `_safe_http_url`
 *      (`app.pipeline.signal_extractor`), and defines all required internal helpers.
 *   2. Verifies `signals.py` wires normalized email scoping, canonical + legacy HKEX
 *      candidates, `fail_stale_runs` `>= 1` minute clamping, and `_sanitize_sources`
 *      on BOTH write (`create_signal_card`) and read (`_row_to_signal_card`).
 *   3. Verifies `backend/tests/test_signals_repo_hardening.py` defines strictly 5
 *      pytest test functions covering all repository hardening invariants.
 *   4. Privacy & copy hygiene (`0` local host paths, `0` private handles, `0` double
 *      checkmarks) across all 4 Track 253A owned files.
 *
 * - Block 2 — Frontend `SignalCard.tsx` `<TickerLogo />` & 15-Layer Fortress (4 tests):
 *   5. Verifies `SignalCard.tsx` imports `{ TickerLogo }` from `@/components/TickerLogo`
 *      and renders `<TickerLogo ticker={card.ticker} size="xs" decorative />` beside
 *      `<CardTitle>` inside `<CardHeader>`.
 *   6. Passes Layers 1–12 static scan on `SignalCard.tsx` & `TickerLogo.tsx` with
 *      non-vacuous regex proof fixtures.
 *   7. Passes Layers 13 & 14 static scan on `SignalCard.tsx` & `TickerLogo.tsx` with
 *      non-vacuous regex proof fixtures.
 *   8. Passes Layer 15 static security scan (`eval`/DOM sinks/reverse-tabnabbing/
 *      insecure-http/`document.cookie`/synchronous `setState` in `useEffect`) on
 *      `SignalCard.tsx` & `TickerLogo.tsx` with non-vacuous regex proof fixtures.
 *
 * - Block 3 — Rendered `<SignalCardItem />` Logos, Fallback & Coexistence (12 tests):
 *   9. Renders decorative `xs` (`20x20`, `size-5`) `<TickerLogo />` inside US cards
 *      (`NVDA`, `MSFT`) targeting canonical `/api/v1/logos/<TICKER>` URLs.
 *  10. Renders decorative `xs` `<TickerLogo />` inside HKEX cards (`0700.HK`, `9988.HK`)
 *      targeting canonical padded `/api/v1/logos/<TICKER>` URLs with `data-market="hk"`.
 *  11. Canonicalizes unpadded lowercase HKEX card tickers (`700.hk` -> `0700.HK`,
 *      `5.hk` -> `0005.HK`) in `<TickerLogo />` while preserving visible ticker & Link.
 *  12. Graceful `onError` monogram fallback for US cards (`NVDA` -> `NV`, `MSFT` -> `MS`)
 *      with solid slate badges, zero console noise, and untouched sibling card images.
 *  13. Graceful `onError` monogram fallback for HKEX cards (`0700.HK`/`700.hk` -> `70`,
 *      `9988.HK` -> `99`, `5.hk` -> `5`) with solid brushed-gold badges & zero console noise.
 *  14. Renders immediate fallback monogram (`?`) with zero `<img>` request on blank
 *      or traversal tickers without crashing `<SignalCardItem />`.
 *  15. Preserves exact `<Link>` accessible label, `href="/signals/<id>"`, and header
 *      badge placement (`CardTitle`, `In Book`, `Reviewed`) across `<img>` & fallback states.
 *  16. Coexists cleanly with cited-sources pill (`signal-card-source-count-pill`),
 *      verified proof pill, PageIndex badge, `ConvictionPips`, `HorizonBadges`, and
 *      `DeskConsensusStrip`.
 *  17. Coexists cleanly with 1-click `Pin` / `Pinned` toggle and `Save Note` action.
 *  18. Coexists cleanly with 1-click `Copy Brief` and `Ask Desk` (`openEvidenceChat`).
 *  19. Coexists cleanly with `Quick Inspect`, `30s` brief, and `Review` / `Reviewed`
 *      toggles (all strictly outside `<a>`).
 *  20. Passes full live 15-Layer DOM audit across US & HKEX cards in `<img>`, `onError`
 *      fallback, and active action states (`0` nested interactives, `0` glass/blur/alpha/
 *      rgba/hex8/unsafe-href, mobile `390x844` `min-w-0 max-w-full` safety).
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  SignalCardItem,
  buildSignalCardBriefMarkdown,
} from "@/components/SignalCard";
import * as api from "@/lib/api";
import * as chatEvents from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPinnedTickers,
  readPinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
} from "@/lib/ticker-notes-store";
import type { SignalCard, SignalSource } from "@/types/api";

// ── File Paths & Permanent 15-Layer CI Fortress Patterns ─────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const SIGNAL_CARD_PATH = path.join(SRC_ROOT, "components", "SignalCard.tsx");
const TICKER_LOGO_PATH = path.join(SRC_ROOT, "components", "TickerLogo.tsx");
const BACKEND_SIGNALS_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "db",
  "repositories",
  "signals.py",
);
const BACKEND_SIGNALS_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_signals_repo_hardening.py",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "signals-repo-hardening-and-signal-card-logo.test.tsx",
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
const LAYER_15C_BLANK_TARGET_RE =
  /\btarget\s*=\s*(?:["']_blank["']|\{\s*["'`]_blank["'`]\s*\})/;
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

function extractUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\b(?:React\.)?useEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
  let match: RegExpExecArray | null = regex.exec(code);
  while (match !== null) {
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
    match = regex.exec(code);
  }
  return bodies;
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

function makeSources(count: number, prefix = "c253"): SignalSource[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `${prefix}-${idx + 1}`,
    url: `https://www.sec.gov/filing/${prefix}-${idx + 1}`,
    title: `Institutional Filing #${idx + 1}`,
    domain: "sec.gov",
    verified: true,
    ...(idx === 0
      ? { section_path: "Item 7 > MD&A", page_number: 18 }
      : {}),
  }));
}

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 25301,
    ticker: "NVDA",
    run_id: "run-253a-nvda",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line:
      "Blackwell rack deliveries sustain hyperscaler datacenter margin expansion.",
    key_catalyst: "CoWoS wafer ramp expands quarterly datacenter throughput.",
    key_risk: "Daily close below $180.00 invalidates breakout structure.",
    confidence: 0.89,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Near-term rack shipment checks remain constructive.",
      },
      medium: {
        stance: "BUY",
        conviction: 4,
        why: "Hyperscaler capex budgets confirm multi-quarter demand.",
      },
      long: {
        stance: "BUY",
        conviction: 5,
        why: "CUDA + networking ecosystem compounds share.",
      },
    },
    supply_chain_impact: [
      { ticker: "TSM", direction: "▲", reason: "CoWoS wafer expansion" },
    ],
    sources: makeSources(3),
    numerical_claims: [],
    sector_context: "AI Semiconductors",
    created_at: "2026-12-26T00:00:00Z",
    status: "published",
    ...overrides,
  };
}

function clearReviewedStore(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

beforeEach(() => {
  window.localStorage.clear();
  clearReviewedStore();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearReviewedStore();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Backend signals.py & Hardening Suite Static Contracts (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend signals.py & Hardening Suite Static Contracts (4 tests)", () => {
  const signalsPySrc = fs.readFileSync(BACKEND_SIGNALS_PATH, "utf8");
  const signalsTestPySrc = fs.readFileSync(BACKEND_SIGNALS_TEST_PATH, "utf8");

  // 1
  it("1. verifies signals.py imports math, uses deferred _canonicalize_ticker & _safe_http_url wrappers, and defines all required internal helpers", () => {
    expect(signalsPySrc).toContain("import math");
    expect(signalsPySrc).toContain("def _canonicalize_ticker(raw: Any) -> str:");
    expect(signalsPySrc).toContain("from app.services.prediction_resolver import");
    expect(signalsPySrc).toContain("def _safe_http_url(raw: Any) -> str:");
    expect(signalsPySrc).toContain("from app.pipeline.signal_extractor import");

    expect(signalsPySrc).toContain("def _normalize_email(email: str | None) -> str:");
    expect(signalsPySrc).toContain("def _legacy_hkex_alias(symbol: str) -> str | None:");
    expect(signalsPySrc).toContain(
      "def _ticker_candidates(ticker: str) -> tuple[str, list[str]]:",
    );
    expect(signalsPySrc).toContain("def _clamp_page(page: Any) -> int:");
    expect(signalsPySrc).toContain("def _clamp_page_size(");
    expect(signalsPySrc).toContain("def _clamp_conviction(");
    expect(signalsPySrc).toContain("def _finite_confidence(value: Any) -> float:");
    expect(signalsPySrc).toContain(
      "def _sanitize_sources(sources: list[dict] | None) -> list[dict]:",
    );
    expect(signalsPySrc).toContain(
      "def _sanitize_articles(articles: list[Any] | None) -> list[Any]:",
    );
  });

  // 2
  it("2. verifies signals.py wires email normalization, HKEX candidates, stale-run >= 1m clamp, and write+read URL sanitization", () => {
    expect(signalsPySrc).toContain(
      "func.lower(func.trim(pipeline_runs.c.user_email)) == norm_email",
    );
    expect(signalsPySrc).toContain(
      "func.lower(func.trim(signal_cards.c.user_email)) == norm_email",
    );
    expect(signalsPySrc).toContain(
      "func.upper(func.trim(pipeline_runs.c.ticker)).in_(candidates)",
    );
    expect(signalsPySrc).toContain(
      "func.upper(func.trim(signal_cards.c.ticker)).in_(candidates)",
    );
    expect(signalsPySrc).toContain("_clamp_stale_minutes(");
    expect(signalsPySrc).toContain("max(1, int(number))");

    const createCardSlice = signalsPySrc.slice(
      signalsPySrc.indexOf("async def create_signal_card("),
      signalsPySrc.indexOf("async def get_signal_card("),
    );
    expect(createCardSlice).toContain("_sanitize_sources(sources)");
    expect(createCardSlice).toContain("_clamp_conviction(conviction)");
    expect(createCardSlice).toContain("_finite_confidence(confidence)");

    const rowToCardSlice = signalsPySrc.slice(
      signalsPySrc.indexOf("def _row_to_signal_card("),
      signalsPySrc.indexOf("def _row_to_run("),
    );
    expect(rowToCardSlice).toContain("_sanitize_sources(d.get(\"sources\"))");
    expect(rowToCardSlice).toContain("_sanitize_articles(raw_state.get(\"articles\"))");
  });

  // 3
  it("3. verifies backend/tests/test_signals_repo_hardening.py defines strictly 5 pytest tests covering all hardening contracts", () => {
    const testDefs =
      signalsTestPySrc.match(/^(?:async\s+)?def\s+test_[a-z0-9_]+\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);
    expect(signalsTestPySrc).toContain("create_run");
    expect(signalsTestPySrc).toContain("fail_stale_runs");
    expect(signalsTestPySrc).toContain("create_signal_card");
    expect(signalsTestPySrc).toContain("get_latest_signal");
    expect(signalsTestPySrc).toContain("list_signal_cards");
    expect(signalsTestPySrc).toContain("raw_pipeline_state");
  });

  // 4
  it("4. enforces privacy & copy hygiene (0 host paths, 0 handles, 0 double checkmarks) across all 4 Track 253A owned files", () => {
    for (const filePath of [
      BACKEND_SIGNALS_PATH,
      BACKEND_SIGNALS_TEST_PATH,
      SIGNAL_CARD_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name} Win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${name} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${name} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${name} handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${name} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Frontend SignalCard.tsx TickerLogo Wiring & 15-Layer Fortress (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — SignalCard.tsx <TickerLogo /> Wiring & Static 15-Layer CI Fortress (4 tests)", () => {
  const signalCardSrc = fs.readFileSync(SIGNAL_CARD_PATH, "utf8");
  const tickerLogoSrc = fs.readFileSync(TICKER_LOGO_PATH, "utf8");

  // 5
  it("5. verifies SignalCard.tsx imports { TickerLogo } and renders <TickerLogo ticker={card.ticker} size='xs' decorative /> beside CardTitle", () => {
    expect(signalCardSrc).toContain(
      'import { TickerLogo } from "@/components/TickerLogo";',
    );
    expect(signalCardSrc).toContain(
      '<TickerLogo ticker={card.ticker} size="xs" decorative />',
    );

    const logoPos = signalCardSrc.indexOf(
      '<TickerLogo ticker={card.ticker} size="xs" decorative />',
    );
    const titlePos = signalCardSrc.indexOf("<CardTitle");
    expect(logoPos).toBeGreaterThan(0);
    expect(titlePos).toBeGreaterThan(logoPos);
  });

  // 6
  it("6. passes Layers 1–12 static scan on SignalCard.tsx & TickerLogo.tsx with non-vacuous regex proof fixtures", () => {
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
      ["SignalCard.tsx", signalCardSrc],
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

  // 7
  it("7. passes Layers 13 & 14 static scan on SignalCard.tsx & TickerLogo.tsx with non-vacuous regex proof fixtures", () => {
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
      LAYER_14A_LITERAL_UNSAFE_HREF_RE.test('href="/signals/123"'),
    ).toBe(false);

    for (const [label, raw] of [
      ["SignalCard.tsx", signalCardSrc],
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

  // 8
  it("8. passes Layer 15 static security scan & hook discipline on SignalCard.tsx & TickerLogo.tsx with non-vacuous proof fixtures", () => {
    expect(LAYER_15A_DYNAMIC_EXEC_RE.test('eval("1+1")')).toBe(true);
    expect(LAYER_15B_DOM_HTML_SINK_RE.test("el.innerHTML = x;")).toBe(true);
    expect(LAYER_15D_CLEARTEXT_HTTP_RE.test('"http://api.prod.io/v1"')).toBe(
      true,
    );
    expect(LAYER_15D_CLEARTEXT_HTTP_RE.test('"http://localhost:8000"')).toBe(
      false,
    );
    expect(
      LAYER_15E_DOCUMENT_COOKIE_WRITE_RE.test('document.cookie = "a=1"'),
    ).toBe(true);

    for (const [label, raw] of [
      ["SignalCard.tsx", signalCardSrc],
      ["TickerLogo.tsx", tickerLogoSrc],
    ] as const) {
      const stripped = stripCommentsPreserveLines(raw);
      expect(stripped, `${label} dynamic exec`).not.toMatch(
        LAYER_15A_DYNAMIC_EXEC_RE,
      );
      expect(stripped, `${label} DOM HTML sink`).not.toMatch(
        LAYER_15B_DOM_HTML_SINK_RE,
      );
      expect(stripped, `${label} target=_blank`).not.toMatch(
        LAYER_15C_BLANK_TARGET_RE,
      );
      expect(stripped, `${label} cleartext http`).not.toMatch(
        LAYER_15D_CLEARTEXT_HTTP_RE,
      );
      expect(stripped, `${label} document.cookie`).not.toMatch(
        LAYER_15E_DOCUMENT_COOKIE_WRITE_RE,
      );

      for (const body of extractUseEffectBodies(stripped)) {
        expect(body, `${label} setState in useEffect`).not.toMatch(
          /\bset[A-Z][A-Za-z0-9_]*\s*\(/,
        );
      }
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Rendered <SignalCardItem /> Canonical Logos & Coexistence (12 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <SignalCardItem /> Canonical <TickerLogo /> & Coexistence (12 tests)", () => {
  // 9
  it("9. renders decorative xs (20x20, size-5) <TickerLogo /> inside US SignalCardItem (NVDA, MSFT) targeting canonical /api/v1/logos/<TICKER>", () => {
    render(
      <div>
        <div data-testid="wrap-nvda">
          <SignalCardItem card={makeCard({ id: 25309, ticker: "NVDA" })} />
        </div>
        <div data-testid="wrap-msft">
          <SignalCardItem card={makeCard({ id: 25310, ticker: "MSFT" })} />
        </div>
      </div>,
    );

    for (const [wrapId, ticker] of [
      ["wrap-nvda", "NVDA"],
      ["wrap-msft", "MSFT"],
    ] as const) {
      const cardWrap = screen.getByTestId(wrapId);
      const img = within(cardWrap).getByTestId("ticker-logo-img");
      expect(img.getAttribute("src")).toBe(api.logoUrl(ticker));
      expect(img.getAttribute("src")).toMatch(
        new RegExp(`/api/v1/logos/${ticker}$`),
      );
      expect(img).toHaveAttribute("alt", "");
      expect(img).toHaveAttribute("aria-hidden", "true");
      expect(img).toHaveAttribute("width", "20");
      expect(img).toHaveAttribute("height", "20");
      expect(img).toHaveAttribute("data-canonical-ticker", ticker);
      expect(img).toHaveAttribute("data-market", "us");
      expect(img.className).toContain("size-5");
    }
  });

  // 10
  it("10. renders decorative xs <TickerLogo /> inside HKEX SignalCardItem (0700.HK, 9988.HK) targeting canonical padded URLs", () => {
    render(
      <div>
        <div data-testid="wrap-0700">
          <SignalCardItem card={makeCard({ id: 25311, ticker: "0700.HK" })} />
        </div>
        <div data-testid="wrap-9988">
          <SignalCardItem card={makeCard({ id: 25312, ticker: "9988.HK" })} />
        </div>
      </div>,
    );

    for (const [wrapId, ticker] of [
      ["wrap-0700", "0700.HK"],
      ["wrap-9988", "9988.HK"],
    ] as const) {
      const cardWrap = screen.getByTestId(wrapId);
      const img = within(cardWrap).getByTestId("ticker-logo-img");
      expect(img.getAttribute("src")).toBe(api.logoUrl(ticker));
      expect(img.getAttribute("src")).toMatch(
        new RegExp(`/api/v1/logos/${ticker.replace(".", "\\.")}$`),
      );
      expect(img).toHaveAttribute("alt", "");
      expect(img).toHaveAttribute("aria-hidden", "true");
      expect(img).toHaveAttribute("width", "20");
      expect(img).toHaveAttribute("height", "20");
      expect(img).toHaveAttribute("data-canonical-ticker", ticker);
      expect(img).toHaveAttribute("data-market", "hk");
      expect(img.className).toContain("size-5");
    }
  });

  // 11
  it("11. canonicalizes unpadded lowercase HKEX card tickers (700.hk -> 0700.HK, 5.hk -> 0005.HK) in <TickerLogo /> while preserving card Link", () => {
    render(
      <div>
        <div data-testid="wrap-700">
          <SignalCardItem card={makeCard({ id: 25313, ticker: "700.hk" })} />
        </div>
        <div data-testid="wrap-5">
          <SignalCardItem card={makeCard({ id: 25314, ticker: "5.hk" })} />
        </div>
      </div>,
    );

    const img700 = within(screen.getByTestId("wrap-700")).getByTestId(
      "ticker-logo-img",
    );
    expect(img700.getAttribute("src")).toBe(api.logoUrl("0700.HK"));
    expect(img700).toHaveAttribute("data-canonical-ticker", "0700.HK");
    expect(img700).toHaveAttribute("data-market", "hk");
    expect(
      within(screen.getByTestId("wrap-700")).getByRole("link"),
    ).toHaveAttribute("href", "/signals/25313");

    const img5 = within(screen.getByTestId("wrap-5")).getByTestId(
      "ticker-logo-img",
    );
    expect(img5.getAttribute("src")).toBe(api.logoUrl("0005.HK"));
    expect(img5).toHaveAttribute("data-canonical-ticker", "0005.HK");
    expect(img5).toHaveAttribute("data-market", "hk");
    expect(
      within(screen.getByTestId("wrap-5")).getByRole("link"),
    ).toHaveAttribute("href", "/signals/25314");
  });

  // 12
  it("12. falls back gracefully on US img onError to solid slate monogram badges (NV, MS) with zero console spam and untouched sibling images", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      render(
        <div>
          <div data-testid="card-nvda">
            <SignalCardItem card={makeCard({ id: 25315, ticker: "NVDA" })} />
          </div>
          <div data-testid="card-msft">
            <SignalCardItem card={makeCard({ id: 25316, ticker: "MSFT" })} />
          </div>
        </div>,
      );

      const nvdaWrap = screen.getByTestId("card-nvda");
      const msftWrap = screen.getByTestId("card-msft");

      fireEvent.error(within(nvdaWrap).getByTestId("ticker-logo-img"));

      const nvdaFb = within(nvdaWrap).getByTestId("ticker-logo-fallback");
      expect(nvdaFb).toHaveTextContent("NV");
      expect(nvdaFb).toHaveAttribute("aria-hidden", "true");
      expect(nvdaFb).toHaveAttribute("data-canonical-ticker", "NVDA");
      expect(nvdaFb).toHaveAttribute("data-market", "us");
      expect(nvdaFb.className).toContain("size-5");
      expect(nvdaFb.className).toContain("bg-slate-100");
      expect(nvdaFb.className).toContain("dark:bg-[#1e293b]");

      // Sibling MSFT keeps its live <img> untouched until its own error
      expect(within(msftWrap).getByTestId("ticker-logo-img")).toHaveAttribute(
        "src",
        api.logoUrl("MSFT"),
      );

      fireEvent.error(within(msftWrap).getByTestId("ticker-logo-img"));
      expect(within(msftWrap).getByTestId("ticker-logo-fallback")).toHaveTextContent(
        "MS",
      );

      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  // 13
  it("13. falls back gracefully on HKEX img onError (0700.HK / 700.hk -> 70, 9988.HK -> 99, 5.hk -> 5) to solid brushed-gold monogram badges", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      const cases = [
        { id: 25317, ticker: "700.hk", canonical: "0700.HK", monogram: "70" },
        { id: 25318, ticker: "9988.HK", canonical: "9988.HK", monogram: "99" },
        { id: 25319, ticker: "5.hk", canonical: "0005.HK", monogram: "5" },
      ] as const;

      render(
        <div>
          {cases.map((c) => (
            <div key={c.id} data-testid={`hk-${c.id}`}>
              <SignalCardItem card={makeCard({ id: c.id, ticker: c.ticker })} />
            </div>
          ))}
        </div>,
      );

      for (const c of cases) {
        const wrap = screen.getByTestId(`hk-${c.id}`);
        fireEvent.error(within(wrap).getByTestId("ticker-logo-img"));
        const fb = within(wrap).getByTestId("ticker-logo-fallback");
        expect(fb).toHaveTextContent(c.monogram);
        expect(fb).toHaveAttribute("aria-hidden", "true");
        expect(fb).toHaveAttribute("data-canonical-ticker", c.canonical);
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

  // 14
  it("14. renders immediate fallback monogram (?) with zero <img> request on blank or path-traversal tickers", () => {
    render(
      <div>
        <div data-testid="blank-card">
          <SignalCardItem card={makeCard({ id: 25320, ticker: "   " })} />
        </div>
        <div data-testid="traversal-card">
          <SignalCardItem card={makeCard({ id: 25321, ticker: "../etc/passwd" })} />
        </div>
      </div>,
    );

    for (const id of ["blank-card", "traversal-card"] as const) {
      const wrap = screen.getByTestId(id);
      expect(within(wrap).queryByTestId("ticker-logo-img")).not.toBeInTheDocument();
      const fb = within(wrap).getByTestId("ticker-logo-fallback");
      expect(fb).toHaveTextContent("?");
      expect(fb).toHaveAttribute("aria-hidden", "true");
    }
  });

  // 15
  it("15. preserves exact <Link> href, accessible text, and header badge sibling placement across <img> and onError fallback states", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 140,
      currency: "USD",
    });

    render(
      <SignalCardItem
        card={makeCard({ id: 25322, ticker: "NVDA" })}
        reviewedToday
      />,
    );

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/signals/25322");
    const img = screen.getByTestId("ticker-logo-img");
    const inBook = screen.getByTestId("signal-card-in-book-25322");
    const reviewed = screen.getByTestId("signal-card-reviewed-badge");

    expect(img.closest("a")).toBe(link);
    expect(img.parentElement).toBe(inBook.parentElement);
    expect(inBook.parentElement).toBe(reviewed.parentElement);

    const nameBefore = link.textContent ?? "";
    expect(nameBefore).toContain("NVDA");
    expect(nameBefore).toContain("In Book");

    fireEvent.error(img);
    const fb = screen.getByTestId("ticker-logo-fallback");
    expect(fb.closest("a")).toBe(link);
    expect(fb.parentElement).toBe(inBook.parentElement);
    expect(fb).toHaveAttribute("aria-hidden", "true");
  });

  // 16
  it("16. coexists cleanly with cited-sources pill (signal-card-source-count-pill), verified sources, PageIndex, ConvictionPips, HorizonBadges, and DeskConsensusStrip", () => {
    const { container } = render(
      <SignalCardItem
        card={makeCard({ id: 25323, ticker: "0700.HK", sources: makeSources(4, "hk") })}
        deskLabel="Supply Chain"
        deskSplit={{ bullish: 3, neutral: 1, bearish: 0 }}
        verifiedOutcome="correct"
      />,
    );

    expect(screen.getByTestId("ticker-logo-img")).toHaveAttribute(
      "data-canonical-ticker",
      "0700.HK",
    );
    expect(
      screen.getByTestId("signal-card-source-count-pill").textContent?.trim(),
    ).toBe("4 sources");
    expect(
      screen.getByTestId("signal-card-verified-sources-25323"),
    ).toHaveTextContent("4");
    expect(screen.getByTestId("signal-card-pageindex-25323")).toHaveTextContent(
      "p. 18",
    );
    expect(screen.getByTestId("desk-consensus-strip")).toBeInTheDocument();
    expect(screen.getByTestId("signal-card-outcome-25323")).toHaveTextContent(
      "Correct",
    );
    expect(container.querySelector('[role="meter"]')).not.toBeNull();
    expect(screen.getByText("S")).toBeInTheDocument();
    expect(screen.getByText("M")).toBeInTheDocument();
    expect(screen.getByText("L")).toBeInTheDocument();
  });

  // 17
  it("17. coexists cleanly with 1-click Pin / Pinned toggle and Save Note without disturbing <TickerLogo />", () => {
    render(
      <SignalCardItem
        card={makeCard({ id: 25324, ticker: "NVDA" })}
        deskLabel="Value"
      />,
    );

    const pinBtn = screen.getByTestId("signal-card-pin-25324");
    const noteBtn = screen.getByTestId("signal-card-note-25324");

    fireEvent.click(pinBtn);
    fireEvent.click(noteBtn);

    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(readPinnedTickers()).toEqual(["NVDA"]);
    expect(noteBtn).toHaveAttribute("data-saved", "true");
    expect(getTickerNote("NVDA")).not.toBeNull();

    expect(screen.getByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("NVDA"),
    );
  });

  // 18
  it("18. coexists cleanly with 1-click Copy Brief and Ask Desk (openEvidenceChat)", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const chatSpy = vi.spyOn(chatEvents, "openEvidenceChat");
    const card = makeCard({ id: 25325, ticker: "0700.HK" });

    render(<SignalCardItem card={card} deskLabel="Momentum" />);

    const copyBtn = screen.getByTestId("signal-card-copy-25325");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledWith(
      buildSignalCardBriefMarkdown(card, "Momentum"),
    );
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn.textContent?.trim()).toBe("Copied");

    fireEvent.click(screen.getByTestId("signal-card-ask-25325"));
    expect(chatSpy).toHaveBeenCalledWith({ ticker: "0700.HK", cardId: 25325 });
    expect(screen.getByTestId("ticker-logo-img")).toHaveAttribute(
      "data-canonical-ticker",
      "0700.HK",
    );
  });

  // 19
  it("19. coexists cleanly with Quick Inspect, 30s instant brief, and Review / Reviewed toggles (strictly outside <a>)", () => {
    const onQuickInspect = vi.fn();
    const onQuickBrief = vi.fn();
    const card = makeCard({ id: 25326, ticker: "700.hk" });

    render(
      <SignalCardItem
        card={card}
        deskLabel="Risk"
        onQuickInspect={onQuickInspect}
        onQuickBrief={onQuickBrief}
      />,
    );

    const inspectBtn = screen.getByTestId("signal-card-inspect-25326");
    const reviewBtn = screen.getByTestId("signal-card-review-25326");
    const briefBtn = screen.getByTestId("signal-card-30s-btn");

    for (const btn of [inspectBtn, reviewBtn, briefBtn]) {
      expect(btn.closest("a")).toBeNull();
    }

    fireEvent.click(inspectBtn);
    expect(onQuickInspect).toHaveBeenCalledWith(card);

    fireEvent.click(reviewBtn);
    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("signal-card-reviewed-badge")).toBeInTheDocument();

    fireEvent.click(briefBtn);
    expect(onQuickBrief).toHaveBeenCalledWith("700.hk");

    expect(screen.getByTestId("ticker-logo-img")).toHaveAttribute(
      "data-canonical-ticker",
      "0700.HK",
    );
  });

  // 20
  it("20. passes full live 15-Layer DOM audit across US & HKEX cards in image, onError fallback, and active action states with mobile wrap safety", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 355,
      currency: "HKD",
    });

    const { container } = render(
      <div>
        <div data-testid="audit-us">
          <SignalCardItem
            card={makeCard({ id: 25327, ticker: "NVDA", sources: makeSources(2) })}
            deskLabel="Supply Chain"
            deskSplit={{ bullish: 2, neutral: 1, bearish: 1 }}
            verifiedOutcome="correct"
            onQuickInspect={vi.fn()}
            onQuickBrief={vi.fn()}
          />
        </div>
        <div data-testid="audit-hk">
          <SignalCardItem
            card={makeCard({ id: 25328, ticker: "700.hk", sources: makeSources(3, "hk") })}
            deskLabel="Value"
            verifiedOutcome="pending"
            onQuickInspect={vi.fn()}
            onQuickBrief={vi.fn()}
          />
        </div>
      </div>,
    );

    // 1) Live 15-Layer audit in initial <img> state
    assertDomFifteenLayerClean(container);

    // 2) Trigger onError fallback on HKEX card + activate Pin, Note, Review, Copy Brief
    fireEvent.error(
      within(screen.getByTestId("audit-hk")).getByTestId("ticker-logo-img"),
    );
    fireEvent.click(screen.getByTestId("signal-card-pin-25327"));
    fireEvent.click(screen.getByTestId("signal-card-note-25327"));
    fireEvent.click(screen.getByTestId("signal-card-review-25327"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("signal-card-copy-25327"));
      await Promise.resolve();
    });

    // 3) Live 15-Layer audit after fallback + active button states
    assertDomFifteenLayerClean(container);

    // 4) Mobile 390x844 wrap safety on card roots and action buttons
    const cards = Array.from(
      container.querySelectorAll<HTMLElement>('[data-slot="card"]'),
    );
    expect(cards).toHaveLength(2);
    for (const cardEl of cards) {
      expect(cardEl.className).toContain("min-w-0");
      expect(cardEl.className).toContain("max-w-full");
    }
    for (const btn of Array.from(container.querySelectorAll("button"))) {
      expect(btn.className).toContain("min-w-0");
      expect(btn.className).toContain("max-w-full");
    }
  });
});
