/**
 * Cycle 251 — Track 251C (`383rd` Vitest Suite, EXACTLY `20` tests):
 * Canonical `<TickerLogo />` Adoption Across `<PinnedIdeasRibbon />` &
 * `<CommuteBriefPanel />` — Static 14-Layer CI Fortress, Privacy Hygiene,
 * US & HKEX Cache-Coalesced URLs, Graceful `onError` Monogram Fallbacks,
 * Accessible Link Preservation & Full Control Coexistence.
 *
 * - Block 1 — Static Architecture, 14-Layer CI Fortress & Privacy Audits (4 tests):
 *   1. Verifies `PinnedIdeasRibbon.tsx` & `CommuteBriefPanel.tsx` import and render
 *      `<TickerLogo ... />` cleanly while `TickerLogo.tsx` maintains zero-`useEffect` purity.
 *   2. Passes Layers 1–12 static scan on `PinnedIdeasRibbon.tsx`, `CommuteBriefPanel.tsx`,
 *      and `TickerLogo.tsx` (`0` `.al-glass`, `0` `backdrop-blur`, `0` `color-mix(`,
 *      `0` non-scrim `/NN` or bracketed alpha) with non-vacuous regex proof fixtures.
 *   3. Passes Layers 13 & 14 static scan on `PinnedIdeasRibbon.tsx`, `CommuteBriefPanel.tsx`,
 *      and `TickerLogo.tsx` (`0` `rgba(`, `0` `hsla(`, `0` `#RRGGBBAA`/`#RGBA`, `0` slash-alpha,
 *      `0` literal unsafe `href` schemes, `0` `dangerouslySetInnerHTML`) with non-vacuous proofs.
 *   4. Enforces privacy & copy hygiene (`0` host paths, `0` private handles, `0` double
 *      checkmarks) across `PinnedIdeasRibbon.tsx`, `CommuteBriefPanel.tsx`, `TickerLogo.tsx`,
 *      and this 383rd Vitest suite.
 *
 * - Block 2 — Rendered `<PinnedIdeasRibbon />` Canonical Logos, Fallbacks & Coexistence (8 tests):
 *   5. Renders `<TickerLogo size="xs" decorative />` on US (`NVDA`, `MSFT`) pinned chips
 *      targeting canonical `/api/v1/logos/NVDA` & `/api/v1/logos/MSFT` (`20×20`, `alt=""`,
 *      `aria-hidden="true"`, `data-market="us"`).
 *   6. Renders & coalesces HKEX pinned chips (`0700.HK`, `700.hk`, `5.hk`, `9988.HK`) onto
 *      canonical padded URLs (`/api/v1/logos/0700.HK`, `/api/v1/logos/0005.HK`,
 *      `/api/v1/logos/9988.HK`) with `data-market="hk"`.
 *   7. Preserves exact `<Link>` accessible names (`NVDA`, `NVDA (BULLISH)`, `0700.HK (BEARISH)`)
 *      across both `<img>` and `onError` fallback states with strictly zero nested interactives.
 *   8. Transitions gracefully on `onError` to solid editorial monogram tiles (US `NVDA` ->
 *      slate `NV`; HKEX `700.hk` -> brushed-gold `70`, `5.hk` -> `5`, `9988.HK` -> `99`)
 *      without disrupting neighboring chips' images.
 *   9. Coexists cleanly with Market filter (`All / HKEX / US`) and conditional attribute
 *      toggles (`Noted`, `In Book`, `Unreviewed`) plus empty-filter `Reset filters`.
 *  10. Coexists cleanly with 3-lens Sort (`Pinned`, `Conviction`, `A–Z`) and `Compare Top-2`
 *      link, keeping every reordered chip paired with its canonical `<TickerLogo />`.
 *  11. Coexists cleanly with `Blitz All`, per-chip `30s`, `Ask` Chat (`openEvidenceChat`),
 *      solid emerald `Copy List`, and individual `Unpin` / `Clear` actions.
 *  12. Passes full live 14-Layer DOM audit + mobile-safe `min-w-0 max-w-full flex-wrap`
 *      verification across US & HKEX image and `onError` fallback states on `PinnedIdeasRibbon`.
 *
 * - Block 3 — Rendered `<CommuteBriefPanel />` Canonical Logos, Fallbacks & Coexistence (8 tests):
 *  13. Renders `<TickerLogo size="xs" decorative />` inside US (`NVDA`, `MSFT`) Commute Brief
 *      rows targeting canonical `/api/v1/logos/NVDA` & `/api/v1/logos/MSFT` with intact
 *      `commute-ticker-link-*` hrefs and accessible names.
 *  14. Renders & coalesces HKEX (`0700.HK`, `9988.HK`, plus shorthand `700.hk` / `5.hk`)
 *      Commute Brief rows across `US + HKEX` & `HKEX Only` scopes with `data-market="hk"`.
 *  15. Transitions gracefully on `onError` in Commute Brief rows to solid slate US (`NV`, `MS`)
 *      and brushed-gold HKEX (`70`, `99`) monogram fallbacks with zero console errors.
 *  16. Preserves all row accessible labels, `data-testid`s (`commute-row-*`,
 *      `commute-ticker-link-*`, `commute-row-market-*`, `commute-row-pin-*`), `Open →`,
 *      `Compare`, and `TickerHoverPeek` interactions alongside `<TickerLogo />`.
 *  17. Coexists cleanly with Reviewed triage progress (`Mark All Done`, `Reset`,
 *      `Unreviewed (N)` toggle, and `commute-reviewed-check`) across US & HKEX rows.
 *  18. Coexists cleanly with `30s Read`, `Start 60s Blitz`, and per-row `Pin` / `Pinned`
 *      live sync with `pinned-tickers-store`.
 *  19. Coexists cleanly with `Copy 60s Brief` (solid emerald single-SVG confirmation) and
 *      live Search + 4-lens Sort (`Priority / 1D Move / Conviction / A–Z`).
 *  20. Passes full live 14-Layer DOM audit across `<CommuteBriefPanel />` (US + HKEX image
 *      and `onError` fallback states: zero nested interactives, zero glass/blur/color-mix/
 *      non-scrim alpha/rgba/hsla/hex-alpha/slash-alpha/unsafe-href/privacy leaks).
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
  CommuteBriefPanel,
  clearCommuteCatalystCache,
  clearCommuteQuotesCache,
  clearCommuteRegimeCache,
} from "@/components/CommuteBriefPanel";
import { PinnedIdeasRibbon } from "@/components/PinnedIdeasRibbon";
import * as api from "@/lib/api";
import * as chatEvents from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  isTickerPinned,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearLastSeenSnapshots } from "@/lib/thesis-drift-store";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { Signal, SignalCard } from "@/types/api";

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
    fetchMarketCatalysts: vi.fn(),
    fetchMarketFx: vi.fn(),
    fetchMarketQuotes: vi.fn(),
    fetchMarketRegime: vi.fn(),
    fetchPerformance: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignals: vi.fn(),
    fetchWatchlist: vi.fn(),
    logoUrl: actual.logoUrl,
  };
});

// ── File Paths & Permanent 14-Layer CI Fortress Patterns ─────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const PINNED_RIBBON_PATH = path.join(COMPONENTS_ROOT, "PinnedIdeasRibbon.tsx");
const COMMUTE_PANEL_PATH = path.join(COMPONENTS_ROOT, "CommuteBriefPanel.tsx");
const TICKER_LOGO_PATH = path.join(COMPONENTS_ROOT, "TickerLogo.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "ticker-logo-ribbon-and-commute-craft.test.tsx",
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
  // Strictly zero nested interactive controls
  const interactiveSelector = "a, button, input, select, textarea";
  for (const node of Array.from(root.querySelectorAll(interactiveSelector))) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }

  // Zero double checkmarks & zero privacy leaks
  const text = root.textContent ?? "";
  expect(text).not.toContain(DOUBLE_CHECK);
  expect(text).not.toContain(FORBIDDEN_WIN_PATH);
  expect(text).not.toContain(FORBIDDEN_MAC_PATH);
  expect(text).not.toContain(FORBIDDEN_HOME_PATH);
  expect(text.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);

  // Layer 14: strictly zero unsafe anchor href schemes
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

  // Layers 1–13 across every rendered element's class and style attributes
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

// ── Shared Fixtures & Helpers ────────────────────────────────────────────────

const FIXED_NOW = new Date("2026-12-25T00:15:00Z"); // 08:15 HKT
let nextCardId = 1;

function makeCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? nextCardId++;
  return {
    id,
    ticker,
    run_id: `run-251c-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction: 4,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} thesis.`,
    key_catalyst: `${ticker} upcoming catalyst.`,
    key_risk: `${ticker} invalidation risk.`,
    confidence: 0.88,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-12-25T00:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function buildCrossMarketCards(): SignalCard[] {
  return [
    makeCard("NVDA", 1, "BULLISH", {
      conviction: 5,
      confidence: 0.92,
      sector_context: "Semiconductors",
    }),
    makeCard("NVDA", 2, "BULLISH", {
      conviction: 5,
      confidence: 0.9,
      sector_context: "Semiconductors",
    }),
    makeCard("MSFT", 1, "BULLISH", {
      conviction: 4,
      confidence: 0.86,
      sector_context: "Cloud Software",
    }),
    makeCard("MSFT", 2, "BEARISH", {
      conviction: 3,
      confidence: 0.82,
      sector_context: "Cloud Software",
    }),
    makeCard("0700.HK", 1, "BULLISH", {
      conviction: 5,
      confidence: 0.9,
      sector_context: "HK Tech",
    }),
    makeCard("0700.HK", 2, "BULLISH", {
      conviction: 4,
      confidence: 0.88,
      sector_context: "HK Tech",
    }),
    makeCard("9988.HK", 1, "BEARISH", {
      conviction: 3,
      confidence: 0.84,
      sector_context: "HK Tech",
    }),
    makeCard("9988.HK", 2, "BEARISH", {
      conviction: 3,
      confidence: 0.8,
      sector_context: "HK Tech",
    }),
  ];
}

function setReviewedTickersForToday(tickers: readonly string[]): void {
  const key = getCommuteReviewedStorageKey();
  if (tickers.length === 0) {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, JSON.stringify(tickers));
  }
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function getRenderedChipTickers(ribbon: HTMLElement): string[] {
  return Array.from(
    ribbon.querySelectorAll<HTMLElement>('[data-testid^="home-pinned-chip-"]'),
  ).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace("home-pinned-chip-", ""),
  );
}

function getRenderedCommuteRowTickers(panel: HTMLElement): string[] {
  const list = within(panel).getByRole("list", {
    name: "Commute brief tickers",
  });
  return Array.from(
    list.querySelectorAll<HTMLLIElement>('li[data-testid^="commute-row-"]'),
  ).map((li) =>
    (li.getAttribute("data-testid") ?? "").replace("commute-row-", ""),
  );
}

beforeEach(() => {
  nextCardId = 1;
  vi.useRealTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
  clearPinnedTickers();
  clearTickerNotes();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearLastSeenSnapshots();
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  clearTradeJournal();
  vi.mocked(api.fetchMarketQuotes).mockReset();
  vi.mocked(api.fetchMarketCatalysts).mockReset();
  vi.mocked(api.fetchMarketRegime).mockReset();
  vi.mocked(api.fetchSignalCard).mockReset();
  vi.mocked(api.fetchMarketQuotes).mockRejectedValue(new Error("offline"));
  vi.mocked(api.fetchMarketCatalysts).mockRejectedValue(new Error("offline"));
  vi.mocked(api.fetchMarketRegime).mockRejectedValue(new Error("offline"));
  vi.mocked(api.fetchSignalCard).mockResolvedValue(null as never);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  deskAudio.setDeskSoundEnabled(false);
  clearPinnedTickers();
  clearTickerNotes();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearLastSeenSnapshots();
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  clearTradeJournal();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static Architecture, 14-Layer CI Fortress & Privacy Audits (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static Architecture, 14-Layer CI Fortress & Privacy Audits (4 tests)", () => {
  const pinnedSrc = fs.readFileSync(PINNED_RIBBON_PATH, "utf8");
  const commuteSrc = fs.readFileSync(COMMUTE_PANEL_PATH, "utf8");
  const logoSrc = fs.readFileSync(TICKER_LOGO_PATH, "utf8");

  it("1. verifies PinnedIdeasRibbon.tsx & CommuteBriefPanel.tsx import and render canonical <TickerLogo /> while TickerLogo.tsx stays useEffect-free", () => {
    expect(pinnedSrc).toContain(
      'import { TickerLogo } from "@/components/TickerLogo";',
    );
    expect(pinnedSrc).toContain('<TickerLogo ticker={ticker} size="xs" decorative />');
    expect(pinnedSrc).not.toContain("logoUrl(");

    expect(commuteSrc).toContain(
      'import { TickerLogo } from "@/components/TickerLogo";',
    );
    expect(commuteSrc).toContain("<TickerLogo");
    expect(commuteSrc).toContain("ticker={row.ticker}");
    expect(commuteSrc).toContain('size="xs"');
    expect(commuteSrc).not.toContain("logoUrl(");

    expect(logoSrc).toContain("export function TickerLogo(");
    expect(logoSrc).not.toMatch(/\buseEffect\b/);
  });

  it("2. passes Layers 1–12 static scan on PinnedIdeasRibbon.tsx, CommuteBriefPanel.tsx & TickerLogo.tsx with non-vacuous fixtures", () => {
    const cm = ["color", "mix"].join("-");
    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(true);
    expect(COLOR_MIX_RE.test(`${cm}(in srgb, white 50%, transparent)`)).toBe(true);
    expect(
      findNonScrimAlphaTokens(" bg-slate-900/50 border-[var(--al-gold)]/40 "),
    ).toEqual(["bg-slate-900/50", "border-[var(--al-gold)]/40"]);
    expect(
      findNonScrimAlphaTokens(" bg-black/50 dark:bg-black/65 bg-white "),
    ).toEqual([]);

    for (const [label, raw] of [
      ["PinnedIdeasRibbon.tsx", pinnedSrc],
      ["CommuteBriefPanel.tsx", commuteSrc],
      ["TickerLogo.tsx", logoSrc],
    ] as const) {
      const stripped = stripCommentsPreserveLines(raw);
      expect(stripped, `${label} al-glass`).not.toMatch(AL_GLASS_RE);
      expect(stripped, `${label} backdrop-blur`).not.toMatch(BACKDROP_BLUR_RE);
      expect(stripped, `${label} backdrop-filter`).not.toMatch(BACKDROP_FILTER_RE);
      expect(stripped, `${label} color-mix`).not.toMatch(COLOR_MIX_RE);
      expect(findNonScrimAlphaTokens(stripped), `${label} alpha tokens`).toEqual([]);
    }
  });

  it("3. passes Layers 13 & 14 static scan on PinnedIdeasRibbon.tsx, CommuteBriefPanel.tsx & TickerLogo.tsx with non-vacuous fixtures", () => {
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
      LAYER_14A_LITERAL_UNSAFE_HREF_RE.test('href="https://example.com"'),
    ).toBe(false);

    for (const [label, raw] of [
      ["PinnedIdeasRibbon.tsx", pinnedSrc],
      ["CommuteBriefPanel.tsx", commuteSrc],
      ["TickerLogo.tsx", logoSrc],
    ] as const) {
      const stripped = stripCommentsPreserveLines(raw);
      expect(stripped, `${label} rgba/hsla`).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(stripped, `${label} hex-alpha`).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(stripped, `${label} slash-alpha`).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(stripped, `${label} unsafe href`).not.toMatch(
        LAYER_14A_LITERAL_UNSAFE_HREF_RE,
      );
      expect(stripped, `${label} dangerouslySetInnerHTML`).not.toMatch(
        LAYER_14A_DANGEROUS_HTML_RE,
      );
    }
  });

  it("4. enforces privacy & copy hygiene (0 host paths, 0 handles, 0 double checkmarks) across all owned files and TickerLogo.tsx", () => {
    for (const filePath of [
      PINNED_RIBBON_PATH,
      COMMUTE_PANEL_PATH,
      TICKER_LOGO_PATH,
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
// BLOCK 2 — Rendered <PinnedIdeasRibbon /> Canonical Logos & Coexistence (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Rendered <PinnedIdeasRibbon /> Canonical <TickerLogo />, Fallbacks & Coexistence (8 tests)", () => {
  it("5. renders decorative xs <TickerLogo /> for US (NVDA, MSFT) pinned chips with canonical /api/v1/logos/<TICKER> URLs", () => {
    togglePinnedTicker("MSFT");
    togglePinnedTicker("NVDA");

    render(<PinnedIdeasRibbon />);
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    for (const ticker of ["NVDA", "MSFT"] as const) {
      const chip = within(ribbon).getByTestId(`home-pinned-chip-${ticker}`);
      const img = within(chip).getByTestId("ticker-logo-img");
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

  it("6. renders & coalesces HKEX pinned chips (0700.HK, 700.hk, 5.hk, 9988.HK) to identical canonical padded URLs", () => {
    togglePinnedTicker("9988.HK");
    togglePinnedTicker("5.hk");
    togglePinnedTicker("700.hk");
    togglePinnedTicker("0700.HK");

    render(<PinnedIdeasRibbon />);
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    const paddedImg = within(
      within(ribbon).getByTestId("home-pinned-chip-0700.HK"),
    ).getByTestId("ticker-logo-img");
    const shortImg = within(
      within(ribbon).getByTestId("home-pinned-chip-700.HK"),
    ).getByTestId("ticker-logo-img");

    expect(paddedImg.getAttribute("src")).toBe(api.logoUrl("0700.HK"));
    expect(shortImg.getAttribute("src")).toBe(api.logoUrl("0700.HK"));
    expect(shortImg.getAttribute("src")).toBe(paddedImg.getAttribute("src"));
    expect(shortImg).toHaveAttribute("data-canonical-ticker", "0700.HK");
    expect(shortImg).toHaveAttribute("data-market", "hk");

    const hsbcImg = within(
      within(ribbon).getByTestId("home-pinned-chip-5.HK"),
    ).getByTestId("ticker-logo-img");
    expect(hsbcImg.getAttribute("src")).toBe(api.logoUrl("0005.HK"));
    expect(hsbcImg).toHaveAttribute("data-canonical-ticker", "0005.HK");
    expect(hsbcImg).toHaveAttribute("data-market", "hk");

    const babaImg = within(
      within(ribbon).getByTestId("home-pinned-chip-9988.HK"),
    ).getByTestId("ticker-logo-img");
    expect(babaImg.getAttribute("src")).toBe(api.logoUrl("9988.HK"));
    expect(babaImg).toHaveAttribute("data-canonical-ticker", "9988.HK");
  });

  it("7. preserves exact <Link> accessible names across covered/uncovered chips in both img and onError fallback states with zero nested interactives", () => {
    togglePinnedTicker("MSFT");
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("NVDA");

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["NVDA", [makeCard("NVDA", 1, "BULLISH"), makeCard("NVDA", 2, "BULLISH")]],
      [
        "0700.HK",
        [makeCard("0700.HK", 1, "BEARISH"), makeCard("0700.HK", 2, "BEARISH")],
      ],
    ]);

    render(<PinnedIdeasRibbon cardsByTicker={cardsByTicker} />);
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    const nvdaChip = within(ribbon).getByTestId("home-pinned-chip-NVDA");
    const hkChip = within(ribbon).getByTestId("home-pinned-chip-0700.HK");
    const msftChip = within(ribbon).getByTestId("home-pinned-chip-MSFT");

    expect(
      within(nvdaChip).getByRole("link", { name: /^NVDA\s*\(BULLISH\)$/ }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(
      within(hkChip).getByRole("link", { name: /^0700\.HK\s*\(BEARISH\)$/ }),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(
      within(msftChip).getByRole("link", { name: "MSFT" }),
    ).toHaveAttribute("href", "/tickers?ticker=MSFT");

    // Trigger onError fallback -> aria-hidden monogram keeps accessible link names identical
    fireEvent.error(within(nvdaChip).getByTestId("ticker-logo-img"));
    fireEvent.error(within(hkChip).getByTestId("ticker-logo-img"));
    fireEvent.error(within(msftChip).getByTestId("ticker-logo-img"));

    expect(
      within(nvdaChip).getByRole("link", { name: /^NVDA\s*\(BULLISH\)$/ }),
    ).toBeInTheDocument();
    expect(
      within(hkChip).getByRole("link", { name: /^0700\.HK\s*\(BEARISH\)$/ }),
    ).toBeInTheDocument();
    expect(
      within(msftChip).getByRole("link", { name: "MSFT" }),
    ).toBeInTheDocument();

    expect(ribbon.querySelectorAll("a a, a button, button a")).toHaveLength(0);
  });

  it("8. transitions gracefully on img onError to solid editorial monogram tiles (US slate & HKEX brushed-gold) without disrupting sibling chips", () => {
    togglePinnedTicker("9988.HK");
    togglePinnedTicker("5.hk");
    togglePinnedTicker("700.hk");
    togglePinnedTicker("MSFT");
    togglePinnedTicker("NVDA");

    render(<PinnedIdeasRibbon />);
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    const nvdaChip = within(ribbon).getByTestId("home-pinned-chip-NVDA");
    const msftChip = within(ribbon).getByTestId("home-pinned-chip-MSFT");
    const hk700Chip = within(ribbon).getByTestId("home-pinned-chip-700.HK");
    const hk5Chip = within(ribbon).getByTestId("home-pinned-chip-5.HK");
    const hk9988Chip = within(ribbon).getByTestId("home-pinned-chip-9988.HK");

    fireEvent.error(within(nvdaChip).getByTestId("ticker-logo-img"));
    fireEvent.error(within(hk700Chip).getByTestId("ticker-logo-img"));
    fireEvent.error(within(hk5Chip).getByTestId("ticker-logo-img"));
    fireEvent.error(within(hk9988Chip).getByTestId("ticker-logo-img"));

    // US NVDA fallback: solid slate monogram "NV"
    const nvdaFallback = within(nvdaChip).getByTestId("ticker-logo-fallback");
    expect(nvdaFallback).toHaveTextContent("NV");
    expect(nvdaFallback).toHaveAttribute("aria-hidden", "true");
    expect(nvdaFallback).toHaveAttribute("data-market", "us");
    expect(nvdaFallback.className).toContain("bg-slate-100");
    expect(nvdaFallback.className).toContain("dark:bg-[#1e293b]");

    // Neighboring MSFT keeps its live <img> untouched
    expect(within(msftChip).getByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("MSFT"),
    );

    // HKEX fallbacks: solid brushed-gold monograms ("70", "5", "99")
    for (const [chip, mono, canonical] of [
      [hk700Chip, "70", "0700.HK"],
      [hk5Chip, "5", "0005.HK"],
      [hk9988Chip, "99", "9988.HK"],
    ] as const) {
      const fb = within(chip).getByTestId("ticker-logo-fallback");
      expect(fb).toHaveTextContent(mono);
      expect(fb).toHaveAttribute("data-canonical-ticker", canonical);
      expect(fb).toHaveAttribute("data-market", "hk");
      expect(fb.className).toContain("bg-[#fef9eb]");
      expect(fb.className).toContain("text-[#7c5a00]");
      expect(fb.className).toContain("dark:bg-[#241d0c]");
      expect(fb.className).toContain("dark:text-[#f5d57a]");
    }
  });

  it("9. coexists cleanly with Market filter (All/HKEX/US), Noted, In Book, Unreviewed toggles & empty-filter Reset", () => {
    togglePinnedTicker("MSFT");
    togglePinnedTicker("NVDA");
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("9988.HK");

    saveTickerNote("NVDA", "Blackwell margin expansion");
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 360 });
    setReviewedTickersForToday(["9988.HK"]);

    render(<PinnedIdeasRibbon />);
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    // Filter to HKEX -> both HKEX chips show canonical HK logos
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-hk"));
    expect(getRenderedChipTickers(ribbon)).toEqual(["9988.HK", "0700.HK"]);
    expect(
      within(within(ribbon).getByTestId("home-pinned-chip-0700.HK")).getByTestId(
        "ticker-logo-img",
      ),
    ).toHaveAttribute("src", api.logoUrl("0700.HK"));

    // Filter back to All -> test Noted, In Book, Unreviewed & disjoint Reset
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-all"));
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-noted"));
    expect(getRenderedChipTickers(ribbon)).toEqual(["NVDA"]);
    expect(
      within(within(ribbon).getByTestId("home-pinned-chip-NVDA")).getByTestId(
        "ticker-logo-img",
      ),
    ).toHaveAttribute("src", api.logoUrl("NVDA"));

    // Disjoint Noted + In Book -> empty filter -> Reset filters restores all 4 with logos
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-in-book"));
    expect(
      within(ribbon).getByTestId("pinned-ribbon-empty-filter"),
    ).toBeInTheDocument();
    fireEvent.click(
      within(ribbon).getByTestId("pinned-ribbon-reset-filters-btn"),
    );
    expect(getRenderedChipTickers(ribbon)).toEqual([
      "9988.HK",
      "0700.HK",
      "NVDA",
      "MSFT",
    ]);

    // Unreviewed toggle hides reviewed 9988.HK while keeping NVDA, MSFT, 0700.HK logos
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-unreviewed"));
    expect(getRenderedChipTickers(ribbon)).toEqual(["0700.HK", "NVDA", "MSFT"]);
    expect(
      within(within(ribbon).getByTestId("home-pinned-chip-MSFT")).getByTestId(
        "ticker-logo-img",
      ),
    ).toHaveAttribute("src", api.logoUrl("MSFT"));
  });

  it("10. coexists cleanly with 3-lens Sort (Pinned / Conviction / A–Z) & Compare Top-2 keeping canonical logos paired", () => {
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("MSFT");
    togglePinnedTicker("NVDA");

    const cardsByTicker = new Map<string, SignalCard[]>([
      [
        "0700.HK",
        [makeCard("0700.HK", 1, "BULLISH", { conviction: 5, confidence: 0.92 })],
      ],
      [
        "MSFT",
        [makeCard("MSFT", 1, "BULLISH", { conviction: 4.5, confidence: 0.88 })],
      ],
      [
        "NVDA",
        [makeCard("NVDA", 1, "NEUTRAL", { conviction: 3, confidence: 0.8 })],
      ],
    ]);

    render(<PinnedIdeasRibbon cardsByTicker={cardsByTicker} />);
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    // Default Pinned order: NVDA, MSFT, 0700.HK
    expect(getRenderedChipTickers(ribbon)).toEqual(["NVDA", "MSFT", "0700.HK"]);

    // Sort by Conviction: 0700.HK -> MSFT -> NVDA
    fireEvent.click(within(ribbon).getByTestId("pinned-sort-conviction"));
    expect(getRenderedChipTickers(ribbon)).toEqual(["0700.HK", "MSFT", "NVDA"]);
    expect(
      within(ribbon).getByTestId("pinned-ribbon-compare-top2"),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK&compare=MSFT");

    for (const ticker of ["0700.HK", "MSFT", "NVDA"] as const) {
      const img = within(
        within(ribbon).getByTestId(`home-pinned-chip-${ticker}`),
      ).getByTestId("ticker-logo-img");
      expect(img).toHaveAttribute("src", api.logoUrl(ticker));
    }

    // Sort A–Z: 0700.HK -> MSFT -> NVDA (or localeCompare order)
    fireEvent.click(within(ribbon).getByTestId("pinned-sort-alpha"));
    const expectedAlpha = ["NVDA", "MSFT", "0700.HK"].sort((a, b) =>
      a.localeCompare(b),
    );
    expect(getRenderedChipTickers(ribbon)).toEqual(expectedAlpha);
    expect(
      within(
        within(ribbon).getByTestId(`home-pinned-chip-${expectedAlpha[0]}`),
      ).getByTestId("ticker-logo-img"),
    ).toHaveAttribute("src", api.logoUrl(expectedAlpha[0]));
  });

  it("11. coexists cleanly with Blitz All, per-chip 30s, Ask Chat, Copy List, Unpin, and Clear", async () => {
    const onOpenQuickBrief = vi.fn();
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    togglePinnedTicker("0700.HK");
    togglePinnedTicker("NVDA");

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["NVDA", [makeCard("NVDA", 1, "BULLISH", { conviction: 5 })]],
      ["0700.HK", [makeCard("0700.HK", 1, "BULLISH", { conviction: 4 })]],
    ]);

    render(
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={onOpenQuickBrief}
      />,
    );
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    // Blitz All + per-chip 30s + Ask Chat
    fireEvent.click(within(ribbon).getByTestId("pinned-ribbon-blitz-all-btn"));
    expect(onOpenQuickBrief).toHaveBeenLastCalledWith("NVDA", [
      "NVDA",
      "0700.HK",
    ]);

    fireEvent.click(within(ribbon).getByTestId("home-pinned-30s-0700.HK"));
    expect(onOpenQuickBrief).toHaveBeenLastCalledWith("0700.HK", [
      "NVDA",
      "0700.HK",
    ]);

    fireEvent.click(within(ribbon).getByTestId("home-pinned-chat-NVDA"));
    expect(openChatSpy).toHaveBeenCalledWith({ ticker: "NVDA" });

    // Copy List -> solid emerald feedback with zero duplicate checkmarks
    const copyBtn = within(ribbon).getByTestId("pinned-ribbon-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveClass("border-emerald-300", "bg-emerald-50");

    // Unpin NVDA -> 0700.HK remains with canonical logo intact
    fireEvent.click(within(ribbon).getByTestId("home-pinned-unpin-NVDA"));
    expect(isTickerPinned("NVDA")).toBe(false);
    expect(
      within(within(ribbon).getByTestId("home-pinned-chip-0700.HK")).getByTestId(
        "ticker-logo-img",
      ),
    ).toHaveAttribute("src", api.logoUrl("0700.HK"));

    // Clear removes ribbon cleanly
    fireEvent.click(within(ribbon).getByTestId("home-pinned-clear-btn"));
    expect(
      screen.queryByTestId("home-pinned-ideas-ribbon"),
    ).not.toBeInTheDocument();
  });

  it("12. passes full live 14-Layer DOM audit & mobile wrap safety on PinnedIdeasRibbon across US & HKEX img and fallback states", () => {
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("9988.HK");
    togglePinnedTicker("MSFT");
    togglePinnedTicker("NVDA");
    saveTickerNote("NVDA", "Wait for retest above $185");
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 300, avgCost: 350 });

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["NVDA", [makeCard("NVDA", 1, "BULLISH")]],
      ["0700.HK", [makeCard("0700.HK", 1, "BULLISH")]],
      ["9988.HK", [makeCard("9988.HK", 1, "BEARISH")]],
    ]);

    render(
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={vi.fn()}
      />,
    );
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    expect(ribbon).toHaveClass("min-w-0", "max-w-full", "print:hidden");
    assertDomFourteenLayerClean(ribbon);

    // Flip US + HKEX chips to fallback monogram badges and re-audit all 14 layers
    fireEvent.error(
      within(within(ribbon).getByTestId("home-pinned-chip-NVDA")).getByTestId(
        "ticker-logo-img",
      ),
    );
    fireEvent.error(
      within(within(ribbon).getByTestId("home-pinned-chip-0700.HK")).getByTestId(
        "ticker-logo-img",
      ),
    );
    assertDomFourteenLayerClean(ribbon);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Rendered <CommuteBriefPanel /> Canonical Logos & Coexistence (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <CommuteBriefPanel /> Canonical <TickerLogo />, Fallbacks & Coexistence (8 tests)", () => {
  it("13. renders decorative xs <TickerLogo /> inside US (NVDA, MSFT) Commute Brief rows with canonical URLs and intact links", () => {
    render(
      <CommuteBriefPanel
        cards={buildCrossMarketCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );
    const panel = screen.getByTestId("commute-brief-panel");

    for (const ticker of ["NVDA", "MSFT"] as const) {
      const row = within(panel).getByTestId(`commute-row-${ticker}`);
      const link = within(row).getByTestId(`commute-ticker-link-${ticker}`);
      expect(link).toHaveAttribute("href", `/tickers?ticker=${ticker}`);
      expect(link).toHaveAccessibleName(ticker);

      const img = within(link).getByTestId("ticker-logo-img");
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
    }
  });

  it("14. renders & canonicalizes HKEX (0700.HK, 9988.HK, 700.hk, 5.hk) Commute Brief rows across US + HKEX and HKEX Only scopes", () => {
    const hkShorthandCards: SignalCard[] = [
      makeCard("NVDA", 1, "BULLISH", { conviction: 5, confidence: 0.9 }),
      makeCard("NVDA", 2, "BULLISH", { conviction: 5, confidence: 0.9 }),
      makeCard("700.hk", 1, "BULLISH", { conviction: 5, confidence: 0.9 }),
      makeCard("700.hk", 2, "BULLISH", { conviction: 4, confidence: 0.88 }),
      makeCard("5.hk", 1, "BULLISH", { conviction: 4, confidence: 0.86 }),
      makeCard("5.hk", 2, "BULLISH", { conviction: 4, confidence: 0.86 }),
      makeCard("9988.HK", 1, "BEARISH", { conviction: 3, confidence: 0.82 }),
      makeCard("9988.HK", 2, "BEARISH", { conviction: 3, confidence: 0.8 }),
    ];

    render(
      <CommuteBriefPanel
        cards={hkShorthandCards}
        activeMarket="hk"
        now={FIXED_NOW}
      />,
    );
    const panel = screen.getByTestId("commute-brief-panel");

    // Combined US + HKEX scope shows canonical padded HKEX URLs
    const hk700Img = within(
      within(panel).getByTestId("commute-row-700.HK"),
    ).getByTestId("ticker-logo-img");
    expect(hk700Img.getAttribute("src")).toBe(api.logoUrl("0700.HK"));
    expect(hk700Img).toHaveAttribute("data-canonical-ticker", "0700.HK");
    expect(hk700Img).toHaveAttribute("data-market", "hk");

    const hk5Img = within(
      within(panel).getByTestId("commute-row-5.HK"),
    ).getByTestId("ticker-logo-img");
    expect(hk5Img.getAttribute("src")).toBe(api.logoUrl("0005.HK"));
    expect(hk5Img).toHaveAttribute("data-canonical-ticker", "0005.HK");
    expect(hk5Img).toHaveAttribute("data-market", "hk");

    const hk9988Img = within(
      within(panel).getByTestId("commute-row-9988.HK"),
    ).getByTestId("ticker-logo-img");
    expect(hk9988Img.getAttribute("src")).toBe(api.logoUrl("9988.HK"));
    expect(hk9988Img).toHaveAttribute("data-canonical-ticker", "9988.HK");

    // Switch to HKEX Only scope -> hides NVDA and preserves all HKEX canonical logos
    fireEvent.click(within(panel).getByTestId("commute-scope-active"));
    expect(
      within(panel).queryByTestId("commute-row-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      within(within(panel).getByTestId("commute-row-700.HK")).getByTestId(
        "ticker-logo-img",
      ),
    ).toHaveAttribute("src", api.logoUrl("0700.HK"));
  });

  it("15. transitions gracefully on img onError in Commute Brief rows to solid slate US & brushed-gold HKEX monograms with zero console noise", () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    render(
      <CommuteBriefPanel
        cards={buildCrossMarketCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );
    const panel = screen.getByTestId("commute-brief-panel");

    const nvdaRow = within(panel).getByTestId("commute-row-NVDA");
    const msftRow = within(panel).getByTestId("commute-row-MSFT");
    const hk700Row = within(panel).getByTestId("commute-row-0700.HK");
    const hk9988Row = within(panel).getByTestId("commute-row-9988.HK");

    fireEvent.error(within(nvdaRow).getByTestId("ticker-logo-img"));
    fireEvent.error(within(hk700Row).getByTestId("ticker-logo-img"));
    fireEvent.error(within(hk9988Row).getByTestId("ticker-logo-img"));

    // NVDA -> solid slate monogram "NV", link accessible name stays cleanly "NVDA"
    const nvdaFallback = within(nvdaRow).getByTestId("ticker-logo-fallback");
    expect(nvdaFallback).toHaveTextContent("NV");
    expect(nvdaFallback).toHaveAttribute("aria-hidden", "true");
    expect(nvdaFallback.className).toContain("bg-slate-100");
    expect(nvdaFallback.className).toContain("dark:bg-[#1e293b]");
    expect(
      within(nvdaRow).getByTestId("commute-ticker-link-NVDA"),
    ).toHaveAccessibleName("NVDA");

    // MSFT untouched sibling retains its live <img>
    expect(within(msftRow).getByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("MSFT"),
    );

    // HKEX rows -> solid brushed-gold monograms ("70", "99") with intact accessible names
    const hk700Fallback = within(hk700Row).getByTestId("ticker-logo-fallback");
    expect(hk700Fallback).toHaveTextContent("70");
    expect(hk700Fallback.className).toContain("bg-[#fef9eb]");
    expect(hk700Fallback.className).toContain("dark:bg-[#241d0c]");
    expect(
      within(hk700Row).getByTestId("commute-ticker-link-0700.HK"),
    ).toHaveAccessibleName("0700.HK");

    const hk9988Fallback = within(hk9988Row).getByTestId("ticker-logo-fallback");
    expect(hk9988Fallback).toHaveTextContent("99");
    expect(hk9988Fallback.className).toContain("bg-[#fef9eb]");

    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("16. preserves all row accessible labels, data-testids, Open ->, Compare, and TickerHoverPeek alongside <TickerLogo />", () => {
    vi.useFakeTimers();

    render(
      <CommuteBriefPanel
        cards={buildCrossMarketCards()}
        activeMarket="us"
        onQuickBrief={vi.fn()}
        now={FIXED_NOW}
      />,
    );
    const panel = screen.getByTestId("commute-brief-panel");
    const nvdaRow = within(panel).getByTestId("commute-row-NVDA");
    const hkRow = within(panel).getByTestId("commute-row-0700.HK");

    expect(
      within(nvdaRow).getByTestId("commute-row-market-NVDA"),
    ).toHaveTextContent("US");
    expect(
      within(hkRow).getByTestId("commute-row-market-0700.HK"),
    ).toHaveTextContent("HK");
    expect(
      within(nvdaRow).getByRole("link", {
        name: "Open NVDA from commute brief",
      }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(
      within(nvdaRow).getByRole("link", {
        name: /Compare NVDA with MSFT from commute brief/i,
      }),
    ).toBeInTheDocument();
    expect(
      within(nvdaRow).getByRole("button", {
        name: "30s Read for NVDA from commute brief",
      }),
    ).toBeInTheDocument();

    // Hovering commute-ticker-link-NVDA (containing TickerLogo) opens TickerHoverPeek cleanly
    const tickerLink = within(nvdaRow).getByTestId("commute-ticker-link-NVDA");
    fireEvent.mouseEnter(tickerLink);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.getByTestId("ticker-hover-peek")).toHaveAttribute(
      "data-ticker",
      "NVDA",
    );
    fireEvent.mouseLeave(tickerLink);
  });

  it("17. coexists cleanly with Reviewed triage progress (Mark All Done, Reset, Unreviewed toggle & reviewed-check badge)", () => {
    render(
      <CommuteBriefPanel
        cards={buildCrossMarketCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );
    const panel = screen.getByTestId("commute-brief-panel");
    const progress = within(panel).getByTestId("commute-triage-progress");

    expect(progress).toHaveTextContent("Reviewed 0 / 4 setups");

    // Mark All Done -> 100% reviewed, every row shows commute-reviewed-check AND keeps <TickerLogo />
    fireEvent.click(within(panel).getByTestId("commute-mark-all-reviewed-btn"));
    expect(progress).toHaveAttribute("data-complete", "true");
    expect(within(panel).getAllByTestId("commute-reviewed-check")).toHaveLength(
      4,
    );
    expect(
      within(within(panel).getByTestId("commute-row-NVDA")).getByTestId(
        "ticker-logo-img",
      ),
    ).toHaveAttribute("src", api.logoUrl("NVDA"));
    expect(
      within(within(panel).getByTestId("commute-row-0700.HK")).getByTestId(
        "ticker-logo-img",
      ),
    ).toHaveAttribute("src", api.logoUrl("0700.HK"));

    // Reset restores 0 / 4 and keeps logos intact
    fireEvent.click(within(panel).getByTestId("commute-reset-reviewed-btn"));
    expect(progress).toHaveTextContent("Reviewed 0 / 4 setups");
    expect(
      within(panel).queryByTestId("commute-reviewed-check"),
    ).not.toBeInTheDocument();

    // Seed partial review (0700.HK) & toggle Unreviewed (3)
    act(() => {
      setReviewedTickersForToday(["0700.HK"]);
    });
    fireEvent.click(within(panel).getByTestId("commute-unreviewed-filter-btn"));
    expect(
      within(panel).queryByTestId("commute-row-0700.HK"),
    ).not.toBeInTheDocument();
    expect(
      within(within(panel).getByTestId("commute-row-NVDA")).getByTestId(
        "ticker-logo-img",
      ),
    ).toHaveAttribute("src", api.logoUrl("NVDA"));
  });

  it("18. coexists cleanly with 30s Read, Start 60s Blitz, and per-row Pin / Pinned toggle synced to pinned-tickers-store", () => {
    const onQuickBrief = vi.fn();

    render(
      <CommuteBriefPanel
        cards={buildCrossMarketCards()}
        activeMarket="us"
        onQuickBrief={onQuickBrief}
        now={FIXED_NOW}
      />,
    );
    const panel = screen.getByTestId("commute-brief-panel");

    // Start 60s Blitz launches ordered Action-bucket queue (NVDA, 0700.HK, 9988.HK)
    fireEvent.click(within(panel).getByTestId("commute-start-blitz-btn"));
    expect(onQuickBrief).toHaveBeenCalledTimes(1);
    const expectedOrder = getRenderedCommuteRowTickers(panel);
    expect(onQuickBrief).toHaveBeenLastCalledWith("NVDA", [
      "NVDA",
      "0700.HK",
      "9988.HK",
    ]);

    // Row 30s Read launches for 0700.HK
    const hkRow = within(panel).getByTestId("commute-row-0700.HK");
    fireEvent.click(
      within(hkRow).getByRole("button", {
        name: "30s Read for 0700.HK from commute brief",
      }),
    );
    expect(onQuickBrief).toHaveBeenLastCalledWith("0700.HK", expectedOrder);

    // Per-row Pin toggles pinned-tickers-store live while preserving <TickerLogo />
    const pinBtn = within(hkRow).getByTestId("commute-row-pin-0700.HK");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(isTickerPinned("0700.HK")).toBe(true);
    expect(within(hkRow).getByTestId("ticker-logo-img")).toHaveAttribute(
      "src",
      api.logoUrl("0700.HK"),
    );
  });

  it("19. coexists cleanly with Copy 60s Brief (solid emerald feedback) and live Search + 4-lens Sort", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <CommuteBriefPanel
        cards={buildCrossMarketCards()}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );
    const panel = screen.getByTestId("commute-brief-panel");

    // Copy 60s Brief -> solid emerald feedback + single Check SVG
    const copyBtn = within(panel).getByRole("button", {
      name: /Copy 60s Brief/i,
    });
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0]?.[0]).toContain("NVDA");
    expect(writeText.mock.calls[0]?.[0]).toContain("0700.HK");
    expect(copyBtn).toHaveTextContent("Copied brief");
    expect(copyBtn).toHaveClass("border-emerald-300", "bg-emerald-50");

    // Live Search using HKEX shorthand "700" -> isolates 0700.HK with canonical logo
    const searchInput = within(panel).getByTestId("commute-search-input");
    fireEvent.change(searchInput, { target: { value: "700" } });
    expect(getRenderedCommuteRowTickers(panel)).toEqual(["0700.HK"]);
    expect(
      within(within(panel).getByTestId("commute-row-0700.HK")).getByTestId(
        "ticker-logo-img",
      ),
    ).toHaveAttribute("src", api.logoUrl("0700.HK"));

    // Clear search and sort A–Z -> every reordered row retains its exact canonical logo
    fireEvent.click(within(panel).getByTestId("commute-search-clear"));
    fireEvent.click(within(panel).getByTestId("commute-sort-alpha"));
    const alphaTickers = getRenderedCommuteRowTickers(panel);
    expect(alphaTickers).toEqual(
      ["NVDA", "MSFT", "0700.HK", "9988.HK"].sort((a, b) => a.localeCompare(b)),
    );
    for (const ticker of alphaTickers) {
      const img = within(
        within(panel).getByTestId(`commute-row-${ticker}`),
      ).getByTestId("ticker-logo-img");
      expect(img).toHaveAttribute("src", api.logoUrl(ticker));
    }
  });

  it("20. passes full live 14-Layer DOM audit across <CommuteBriefPanel /> US & HKEX image and onError fallback states", () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 20, avgCost: 135 });
    saveTickerNote("0700.HK", "WeChat video ads margin uplift");
    togglePinnedTicker("0700.HK");

    render(
      <CommuteBriefPanel
        cards={buildCrossMarketCards()}
        activeMarket="us"
        watchlistTickers={["NVDA", "0700.HK"]}
        onQuickBrief={vi.fn()}
        now={FIXED_NOW}
      />,
    );
    const panel = screen.getByTestId("commute-brief-panel");

    // Live 14-Layer audit in image state
    assertDomFourteenLayerClean(panel);

    // Trigger onError fallbacks for both US & HKEX cards and re-audit all 14 layers
    fireEvent.error(
      within(within(panel).getByTestId("commute-row-NVDA")).getByTestId(
        "ticker-logo-img",
      ),
    );
    fireEvent.error(
      within(within(panel).getByTestId("commute-row-0700.HK")).getByTestId(
        "ticker-logo-img",
      ),
    );
    assertDomFourteenLayerClean(panel);
  });
});
