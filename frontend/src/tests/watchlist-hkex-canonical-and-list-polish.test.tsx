/**
 * Cycle 227 — Track 227C (`312th` Vitest suite, EXACTLY `20` tests):
 * Watchlist HKEX Canonicalization Parity & Pinned Ribbon / Risk Guard Solid Craft:
 *
 * - Block 1 (4 static hygiene tests):
 *   1. Zero forbidden tokens across ALL 9 CI Hygiene Fortress layers in
 *      `PinnedIdeasRibbon.tsx` and `WatchlistRiskGuard.tsx` (with non-vacuous checks).
 *   2. Zero `setState` calls inside `useEffect` hooks in both components.
 *   3. Zero private host paths, personal handles, and double checkmarks across
 *      all 5 owned files (`watchlist.py`, `test_watchlist_canonicalization.py`,
 *      `PinnedIdeasRibbon.tsx`, `WatchlistRiskGuard.tsx`, and this suite).
 *   4. Solid Light/Dark editorial surfaces, `min-w-0 max-w-full` mobile safety,
 *      and `tabular-nums` in both components.
 *
 * - Block 2 (8 behavioral RTL tests on `PinnedIdeasRibbon`):
 *   5. US (`NVDA`) & HKEX (`0700.HK` / `Tencent 騰訊`) pinned cards with canonical
 *      HKEX normalization, stance dots, and `tabular-nums` counter.
 *   6. Market (`All` / `HKEX` / `US`) & status (`Noted` / `In Book` / `Unreviewed`)
 *      filters with solid brushed-gold active pills.
 *   7. 3-lens sort controls (`Pinned` / `Conviction` / `A–Z`) synced to chips,
 *      `Compare Top 2`, `Blitz All`, and `Copy List` Markdown export.
 *   8. Individual unpin & `Clear` actions cleanly updating store/DOM + desk tick audio.
 *   9. `Compare Top 2` US/HKEX query encoding & ticker inspection callback (`onSelectTicker`).
 *  10. `30s` quick-brief, `Blitz All`, and sibling `Ask` chat dispatches.
 *  11. Empty omission (`null` at 0 pinned) & disjoint empty-filter reset strip.
 *  12. Mobile `390×844` wrap safety, solid DOM hygiene (`0` translucent washes),
 *      and `0` nested interactive controls.
 *
 * - Block 3 (8 behavioral RTL tests on `WatchlistRiskGuard`):
 *  13. Concentration alert (solid amber `Concentrated` pill & sector tile) vs
 *      `Balanced Spread` neutral presentation.
 *  14. Interactive 1-click `In Book` scope toggle re-scoping concentration, crowding,
 *      heat budget, and Health Score cleanly.
 *  15. HKEX (`0700.HK` / `9988.HK` / `0005.HK`, bidirectional `700.HK` <-> `0700.HK`)
 *      + US sector risk pills with clickable `onSelectSector` & active `×` clear cue.
 *  16. Health Score 4-pillar diagnostic drawer (`Sector`, `Crowding`, `Evidence`, `Heat`)
 *      with solid Emerald/Gold/Rose badges and `Hide` control.
 *  17. 1-click privacy-safe `Ask Chat on Risk` dispatch anchored on canonical HKEX/US
 *      ticker with zero currency/share leaks.
 *  18. Overnight heat budget (`0.5% / 1% / 2%`, `3% / 5% / 8%`, `Cut to 0.5%/trade`)
 *      and live macro regime pill (`risk_off` / `cautious` / `risk_on` + `Set 0.5%`).
 *  19. `Copy Risk Brief` & privacy-safe `Save Note` single-SVG `<Check />` confirmations
 *      plus `tabular-nums` enforcement across KPI readouts.
 *  20. Mobile `390×844` wrap safety, `0` translucent DOM washes across all 9 CI Hygiene
 *      Fortress layers, and `0` nested interactive controls under full active state.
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

import { PinnedIdeasRibbon } from "@/components/PinnedIdeasRibbon";
import {
  WatchlistRiskGuard,
  clearGuardRegimeCache,
  type WatchlistRiskRow,
} from "@/components/WatchlistRiskGuard";
import * as api from "@/lib/api";
import * as chatEvents from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import type { Signal, SignalCard } from "@/types/api";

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

// ── Static Hygiene Fortress Constants & Helpers ──────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const PINNED_RIBBON_FILE = path.join(
  SRC_ROOT,
  "components",
  "PinnedIdeasRibbon.tsx",
);
const RISK_GUARD_FILE = path.join(
  SRC_ROOT,
  "components",
  "WatchlistRiskGuard.tsx",
);
const SELF_SUITE_FILE = path.join(
  SRC_ROOT,
  "tests",
  "watchlist-hkex-canonical-and-list-polish.test.tsx",
);
const WATCHLIST_ROUTE_FILE = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "api",
  "routes",
  "watchlist.py",
);
const WATCHLIST_BACKEND_TEST_FILE = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_watchlist_canonicalization.py",
);

const OWNED_COMPONENT_FILES = [PINNED_RIBBON_FILE, RISK_GUARD_FILE] as const;
const ALL_OWNED_FILES = [
  WATCHLIST_ROUTE_FILE,
  WATCHLIST_BACKEND_TEST_FILE,
  PINNED_RIBBON_FILE,
  RISK_GUARD_FILE,
  SELF_SUITE_FILE,
] as const;

// 9 CI Hygiene Fortress layers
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
const SLASH_10_15_20_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|text|from|to|via)-(?:[a-z0-9-]+|\[[^\]]+\])\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const SURFACE_CARD_BG_RE = /\bbg-\[var\(--al-surface-card\)\]/;
const TRANSLUCENT_SHADCN_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)(?:bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)|ring-foreground)\/\d+\b/;
const TRANSLUCENT_BORDER_AND_FOCUS_RING_RE =
  /\b(?:(?:dark:|hover:|focus-visible:)?border-(?:amber|emerald|rose|red|green)-500\/\d+|(?:dark:|hover:|focus-visible:)?border-\[var\(--al-gold\)\]\/\d+|focus-visible:ring-\[var\(--al-gold\)\]\/\d+)\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECKMARK_GLYPH = "\u2713";
const DOUBLE_CHECK = [CHECKMARK_GLYPH, CHECKMARK_GLYPH].join("");

const BRUSHED_GOLD_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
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

function scanFilesLineByLine(
  files: readonly string[],
  pattern: RegExp,
): string[] {
  const violations: string[] = [];
  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = stripCommentsPreserveLines(raw);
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

function assertDomHygieneAndZeroNestedInteractives(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(SLASH_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(SURFACE_CARD_BG_RE);
    expect(cls).not.toMatch(TRANSLUCENT_SHADCN_BG_RE);
    expect(cls).not.toMatch(TRANSLUCENT_BORDER_AND_FOCUS_RING_RE);
  }

  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);
}

function setReviewedToday(tickers: readonly string[]): void {
  const key = getCommuteReviewedStorageKey();
  if (tickers.length === 0) {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, JSON.stringify([...tickers]));
  }
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

// ── Test Fixtures ────────────────────────────────────────────────────────────

let nextCardId = 1;

function makeSignalCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? nextCardId++;
  return {
    id,
    ticker,
    run_id: `run-227c-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction: 4,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} thesis.`,
    key_catalyst: `${ticker} earnings catalyst.`,
    key_risk: `${ticker} macro drawdown risk.`,
    confidence: 0.87,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-12-25T16:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

const US_CONCENTRATED_ROWS: WatchlistRiskRow[] = [
  { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 92 },
  { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 86 },
  { ticker: "AVGO", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 84 },
  { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 88 },
  { ticker: "JPM", sector: "Financials", signal: "NEUTRAL", evidencePct: 80 },
];

const US_BALANCED_ROWS: WatchlistRiskRow[] = [
  { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 90 },
  { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 86 },
  { ticker: "JPM", sector: "Financials", signal: "NEUTRAL", evidencePct: 84 },
  { ticker: "COST", sector: "Consumer Staples", signal: "BULLISH", evidencePct: 82 },
];

const HKEX_AND_US_MIXED_ROWS: WatchlistRiskRow[] = [
  { ticker: "700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 91 },
  { ticker: "9988.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 85 },
  { ticker: "5.HK", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 79 },
  { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BEARISH", evidencePct: 87 },
];

function getRenderedPinnedTickers(ribbon: HTMLElement): string[] {
  return Array.from(
    ribbon.querySelectorAll<HTMLElement>('[data-testid^="home-pinned-chip-"]'),
  ).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace("home-pinned-chip-", ""),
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
  clearGuardRegimeCache();
  vi.mocked(api.fetchMarketRegime).mockReset();
  vi.mocked(api.fetchMarketRegime).mockRejectedValue(new Error("offline"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  deskAudio.setDeskSoundEnabled(false);
  clearPinnedTickers();
  clearTickerNotes();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearGuardRegimeCache();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static Hygiene Fortress Across Owned Files (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — 9-Layer CI Hygiene Fortress static guards (4 tests)", () => {
  it("1. enforces zero forbidden tokens across ALL 9 CI Hygiene Fortress layers in PinnedIdeasRibbon.tsx and WatchlistRiskGuard.tsx", () => {
    // Non-vacuous positive checks confirming every layer catches real violations
    expect(COLOR_MIX_RE.test("color-mix(in srgb, #fff 50%, transparent)")).toBe(true);
    expect(AL_GLASS_RE.test(`panel ${["al", "glass"].join("-")}`)).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(true);
    expect(BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(8px)`)).toBe(true);
    expect(SLASH_10_15_20_RE.test(" bg-amber-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(SURFACE_CARD_BG_RE.test("bg-[var(--al-surface-card)]")).toBe(true);
    expect(TRANSLUCENT_SHADCN_BG_RE.test("bg-muted/40 bg-background/60")).toBe(true);
    expect(
      TRANSLUCENT_BORDER_AND_FOCUS_RING_RE.test(
        "border-amber-500/30 border-emerald-500/30 border-rose-500/30 border-[var(--al-gold)]/50 focus-visible:ring-[var(--al-gold)]/55",
      ),
    ).toBe(true);

    for (const pattern of [
      COLOR_MIX_RE,
      AL_GLASS_RE,
      BACKDROP_BLUR_RE,
      BACKDROP_FILTER_RE,
      SLASH_10_15_20_RE,
      DARK_950_TRANSLUCENT_RE,
      NON_SCRIM_TRANSLUCENT_BG_RE,
      SURFACE_CARD_BG_RE,
      TRANSLUCENT_SHADCN_BG_RE,
      TRANSLUCENT_BORDER_AND_FOCUS_RING_RE,
    ]) {
      expect(scanFilesLineByLine(OWNED_COMPONENT_FILES, pattern)).toEqual([]);
    }
  });

  it("2. enforces zero setState calls inside useEffect hooks across PinnedIdeasRibbon.tsx and WatchlistRiskGuard.tsx", () => {
    // Non-vacuous positive fixture
    const badEffect = extractUseEffectBodies(
      "React.useEffect(() => { setStale(true); }, []);",
    );
    expect(badEffect).toHaveLength(1);
    expect(badEffect[0]).toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);

    for (const filePath of OWNED_COMPONENT_FILES) {
      const code = stripCommentsPreserveLines(fs.readFileSync(filePath, "utf8"));
      const effectBodies = extractUseEffectBodies(code);
      expect(effectBodies.length).toBeGreaterThanOrEqual(1);
      for (const body of effectBodies) {
        expect(body, path.basename(filePath)).not.toMatch(
          /\bset[A-Z][A-Za-z0-9_]*\s*\(/,
        );
      }
    }
  });

  it("3. enforces zero private host paths, zero personal handles, and zero double checkmarks across all 5 owned files", () => {
    for (const filePath of ALL_OWNED_FILES) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, name).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, name).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, name).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), name).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, name).not.toContain(DOUBLE_CHECK);
    }
  });

  it("4. verifies crisp solid Light/Dark editorial surfaces, min-w-0 max-w-full mobile safety, and tabular-nums in both components", () => {
    for (const filePath of OWNED_COMPONENT_FILES) {
      const stripped = stripCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      const name = path.basename(filePath);
      for (const requiredToken of [
        "bg-white",
        "dark:bg-[#161e2e]",
        "bg-slate-50",
        "dark:bg-[#0f172a]",
        ...BRUSHED_GOLD_CLASSES,
        "border-emerald-300",
        "bg-emerald-50",
        "dark:border-emerald-800",
        "min-w-0",
        "max-w-full",
        "tabular-nums",
        "hover:border-[var(--al-gold)]",
        "focus-visible:ring-[var(--al-gold)]",
      ]) {
        expect(stripped, `${name} missing ${requiredToken}`).toContain(
          requiredToken,
        );
      }
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral RTL Tests on PinnedIdeasRibbon (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — PinnedIdeasRibbon behavioral RTL verification (8 tests)", () => {
  it("5. renders US (NVDA) and HKEX (0700.HK / Tencent 騰訊) pinned cards with canonical HKEX note sync, stance dots, and tabular-nums", () => {
    togglePinnedTicker("nvda");
    togglePinnedTicker("0700.hk");
    saveTickerNote("700.hk", "Tencent 騰訊 — WeChat video ads compounding");

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["NVDA", [makeSignalCard("NVDA", 1, "BULLISH", { conviction: 5 })]],
      ["0700.HK", [makeSignalCard("0700.HK", 1, "BULLISH", { conviction: 4.5 })]],
    ]);

    render(<PinnedIdeasRibbon cardsByTicker={cardsByTicker} />);

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    expect(ribbon).toHaveTextContent("STALKING · PINNED IDEAS (2)");
    expect(within(ribbon).getByTestId("home-pinned-chip-0700.HK")).toBeInTheDocument();
    expect(within(ribbon).getByTestId("home-pinned-chip-NVDA")).toBeInTheDocument();
    expect(within(ribbon).getByTestId("pinned-idea-note-0700.HK")).toHaveTextContent(
      "Tencent 騰訊 — WeChat video ads compounding",
    );
    expect(
      within(ribbon).getByTestId("home-pinned-signal-dot-0700.HK"),
    ).toHaveAttribute("data-signal", "BULLISH");
    expect(
      within(ribbon).getByTestId("home-pinned-signal-dot-NVDA"),
    ).toHaveAttribute("data-signal", "BULLISH");

    const eyebrow = ribbon.querySelector(".al-eyebrow");
    expect(eyebrow?.className).toContain("tabular-nums");
    assertDomHygieneAndZeroNestedInteractives(ribbon);
  });

  it("6. filters US (NVDA) vs HKEX (0700.HK) via market pills and conditional Noted / In Book / Unreviewed toggles in solid brushed-gold", () => {
    togglePinnedTicker("NVDA");
    togglePinnedTicker("MSFT");
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("9988.HK");
    saveTickerNote("0700.HK", "Tencent 騰訊 core hold");
    upsertPortfolioHolding({ ticker: "NVDA", shares: 25, avgCost: 132 });
    setReviewedToday(["9988.HK"]);

    render(<PinnedIdeasRibbon />);
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    const hkBtn = within(ribbon).getByTestId("pinned-filter-hk");
    const usBtn = within(ribbon).getByTestId("pinned-filter-us");
    const allBtn = within(ribbon).getByTestId("pinned-filter-all");

    fireEvent.click(hkBtn);
    expect(hkBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkBtn).toHaveClass(...BRUSHED_GOLD_CLASSES);
    expect(getRenderedPinnedTickers(ribbon)).toEqual(["9988.HK", "0700.HK"]);

    fireEvent.click(usBtn);
    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(getRenderedPinnedTickers(ribbon)).toEqual(["MSFT", "NVDA"]);

    fireEvent.click(allBtn);
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-noted"));
    expect(getRenderedPinnedTickers(ribbon)).toEqual(["0700.HK"]);

    fireEvent.click(within(ribbon).getByTestId("pinned-filter-noted"));
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-in-book"));
    expect(getRenderedPinnedTickers(ribbon)).toEqual(["NVDA"]);

    fireEvent.click(within(ribbon).getByTestId("pinned-filter-in-book"));
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-unreviewed"));
    expect(getRenderedPinnedTickers(ribbon)).toEqual(["0700.HK", "MSFT", "NVDA"]);
    assertDomHygieneAndZeroNestedInteractives(ribbon);
  });

  it("7. sorts US and HKEX pinned cards across Pinned, Conviction, and A–Z lenses and syncs Copy List Markdown export", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const onOpenQuickBrief = vi.fn();

    togglePinnedTicker("NVDA");
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("LLY");

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["NVDA", [makeSignalCard("NVDA", 1, "BULLISH", { conviction: 3.5, confidence: 0.8 })]],
      ["0700.HK", [makeSignalCard("0700.HK", 1, "BULLISH", { conviction: 5, confidence: 0.94 })]],
      ["LLY", [makeSignalCard("LLY", 1, "NEUTRAL", { conviction: 4.2, confidence: 0.85 })]],
    ]);

    render(
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={onOpenQuickBrief}
      />,
    );
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    // Default Pinned newest-first order
    expect(getRenderedPinnedTickers(ribbon)).toEqual(["LLY", "0700.HK", "NVDA"]);

    // Conviction order: 0700.HK (5.0) -> LLY (4.2) -> NVDA (3.5)
    fireEvent.click(within(ribbon).getByTestId("pinned-sort-conviction"));
    expect(getRenderedPinnedTickers(ribbon)).toEqual(["0700.HK", "LLY", "NVDA"]);
    expect(within(ribbon).getByTestId("pinned-ribbon-compare-top2")).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=LLY",
    );

    // Copy List reflects sorted conviction order
    await act(async () => {
      fireEvent.click(within(ribbon).getByTestId("pinned-ribbon-copy-btn"));
      await Promise.resolve();
    });
    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md.indexOf("| 0700.HK |")).toBeGreaterThan(-1);
    expect(md.indexOf("| 0700.HK |")).toBeLessThan(md.indexOf("| LLY |"));
    expect(md.indexOf("| LLY |")).toBeLessThan(md.indexOf("| NVDA |"));

    // A–Z order: 0700.HK -> LLY -> NVDA
    fireEvent.click(within(ribbon).getByTestId("pinned-sort-alpha"));
    expect(getRenderedPinnedTickers(ribbon)).toEqual(["0700.HK", "LLY", "NVDA"]);
  });

  it("8. unpins individual tickers and clears all pinned ideas with desk tick audio and store sync", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    togglePinnedTicker("NVDA");
    togglePinnedTicker("0700.HK");

    render(<PinnedIdeasRibbon />);
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    fireEvent.click(within(ribbon).getByTestId("home-pinned-unpin-NVDA"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(readPinnedTickers()).toEqual(["0700.HK"]);
    expect(within(ribbon).queryByTestId("home-pinned-chip-NVDA")).not.toBeInTheDocument();
    expect(within(ribbon).getByTestId("home-pinned-chip-0700.HK")).toBeInTheDocument();

    soundSpy.mockClear();
    fireEvent.click(within(ribbon).getByTestId("home-pinned-clear-btn"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(readPinnedTickers()).toEqual([]);
    expect(screen.queryByTestId("home-pinned-ideas-ribbon")).not.toBeInTheDocument();
  });

  it("9. encodes Compare Top 2 link for US/HKEX pairs and invokes onSelectTicker when inspecting a pinned ticker", () => {
    const onSelectTicker = vi.fn();

    togglePinnedTicker("NVDA");
    togglePinnedTicker("0700.HK");

    render(<PinnedIdeasRibbon onSelectTicker={onSelectTicker} />);
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    const compareLink = within(ribbon).getByTestId("pinned-ribbon-compare-top2");
    expect(compareLink).toHaveTextContent("Compare 0700.HK vs NVDA");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=NVDA",
    );

    const hkChip = within(ribbon).getByTestId("home-pinned-chip-0700.HK");
    const hkLink = within(hkChip).getByRole("link", { name: /0700\.HK/i });
    expect(hkLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    fireEvent.click(hkLink);
    expect(onSelectTicker).toHaveBeenCalledTimes(1);
    expect(onSelectTicker).toHaveBeenCalledWith("0700.HK");
  });

  it("10. dispatches per-chip 30s quick-brief, Blitz All queue, and sibling Ask Evidence Chat cleanly", () => {
    const onOpenQuickBrief = vi.fn();
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");

    togglePinnedTicker("NVDA");
    togglePinnedTicker("0700.HK");

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["NVDA", [makeSignalCard("NVDA", 1, "BULLISH")]],
      ["0700.HK", [makeSignalCard("0700.HK", 1, "BULLISH")]],
    ]);

    render(
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={onOpenQuickBrief}
      />,
    );
    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");

    fireEvent.click(within(ribbon).getByTestId("pinned-ribbon-blitz-all-btn"));
    expect(onOpenQuickBrief).toHaveBeenLastCalledWith("0700.HK", [
      "0700.HK",
      "NVDA",
    ]);

    fireEvent.click(within(ribbon).getByTestId("home-pinned-30s-NVDA"));
    expect(onOpenQuickBrief).toHaveBeenLastCalledWith("NVDA", [
      "0700.HK",
      "NVDA",
    ]);

    fireEvent.click(within(ribbon).getByTestId("home-pinned-chat-0700.HK"));
    expect(openChatSpy).toHaveBeenCalledWith({ ticker: "0700.HK" });
  });

  it("11. omits chrome completely when 0 ideas are pinned and renders a solid reset strip on disjoint filters", () => {
    const { container, rerender } = render(<PinnedIdeasRibbon />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId("home-pinned-ideas-ribbon")).not.toBeInTheDocument();

    act(() => {
      togglePinnedTicker("NVDA");
      togglePinnedTicker("0700.HK");
      saveTickerNote("NVDA", "Blackwell demand");
      upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 360 });
    });
    rerender(<PinnedIdeasRibbon />);

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-noted"));
    fireEvent.click(within(ribbon).getByTestId("pinned-filter-in-book"));

    const emptyStrip = within(ribbon).getByTestId("pinned-ribbon-empty-filter");
    expect(emptyStrip).toHaveTextContent(
      "No pinned ideas match the active filters.",
    );
    fireEvent.click(
      within(emptyStrip).getByTestId("pinned-ribbon-reset-filters-btn"),
    );
    expect(getRenderedPinnedTickers(ribbon)).toEqual(["0700.HK", "NVDA"]);
  });

  it("12. enforces mobile 390×844 wrap safety, solid DOM hygiene, and zero nested interactive controls across full ribbon state", () => {
    togglePinnedTicker("NVDA");
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("9988.HK");
    saveTickerNote("0700.HK", "Tencent 騰訊 — high-margin ad growth");
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 360 });
    armTickerPlanAlerts({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 370,
      stopPrice: 345,
      targetPrice: 430,
    });

    const cardsByTicker = new Map<string, SignalCard[]>([
      ["NVDA", [makeSignalCard("NVDA", 1, "BULLISH")]],
      ["0700.HK", [makeSignalCard("0700.HK", 1, "BULLISH")]],
      ["9988.HK", [makeSignalCard("9988.HK", 1, "NEUTRAL")]],
    ]);

    render(
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={vi.fn()}
      />,
    );

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    expect(ribbon).toHaveClass("min-w-0", "max-w-full", "bg-white", "dark:bg-[#161e2e]");
    expect(within(ribbon).getByTestId("pinned-ribbon-market-filter")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    expect(within(ribbon).getByTestId("pinned-ribbon-sort-group")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
    assertDomHygieneAndZeroNestedInteractives(ribbon);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Behavioral RTL Tests on WatchlistRiskGuard (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — WatchlistRiskGuard behavioral RTL verification (8 tests)", () => {
  it("13. triggers solid amber concentration alert at >= 45% top sector vs neutral Balanced Spread when diversified", () => {
    const { rerender } = render(
      <WatchlistRiskGuard rows={US_CONCENTRATED_ROWS} scopeLabel="US Universe" />,
    );

    const guard = screen.getByTestId("watchlist-risk-guard");
    expect(within(guard).getByTestId("risk-guard-status-pill")).toHaveTextContent(
      "Concentrated · 60% AI & Semiconductors",
    );
    const sectorTile = within(guard).getByTestId("risk-tile-sector");
    expect(sectorTile).toHaveClass(
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
    );
    expect(sectorTile).toHaveTextContent(
      "Correlated drawdown risk if this theme reverses.",
    );

    rerender(<WatchlistRiskGuard rows={US_BALANCED_ROWS} scopeLabel="Balanced" />);
    expect(within(guard).getByTestId("risk-guard-status-pill")).toHaveTextContent(
      "Balanced Spread · 4 sectors",
    );
    expect(within(guard).getByTestId("risk-tile-sector")).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-slate-50",
      "dark:bg-[#0f172a]",
    );
    assertDomHygieneAndZeroNestedInteractives(guard);
  });

  it("14. scopes concentration, directional crowding, heat budget, and Health Score via 1-click In Book toggle", () => {
    upsertPortfolioHolding({ ticker: "LLY", shares: 5, avgCost: 770, currency: "USD" });
    upsertPortfolioHolding({ ticker: "JPM", shares: 14, avgCost: 235, currency: "USD" });

    render(
      <WatchlistRiskGuard rows={US_CONCENTRATED_ROWS} scopeLabel="US Universe" />,
    );
    const guard = screen.getByTestId("watchlist-risk-guard");
    const inBookBtn = within(guard).getByTestId("risk-guard-in-book-pill");

    expect(inBookBtn).toHaveTextContent("In Book 2/5");
    expect(within(guard).getByTestId("risk-guard-status-pill")).toHaveTextContent(
      "Concentrated · 60% AI & Semiconductors",
    );

    fireEvent.click(inBookBtn);
    expect(inBookBtn).toHaveAttribute("aria-pressed", "true");
    expect(inBookBtn).toHaveAttribute("data-scoped", "in-book");
    expect(within(guard).getByTestId("risk-guard-scope-caption")).toHaveTextContent(
      "· 2 names (US Universe · In Book)",
    );
    expect(within(guard).getByTestId("risk-guard-status-pill")).toHaveTextContent(
      "Balanced Spread · 2 sectors",
    );
    expect(within(guard).getByTestId("watchlist-heat-readout")).toHaveTextContent(
      "1 × 1% = 1% total risk",
    );

    fireEvent.click(inBookBtn);
    expect(inBookBtn).toHaveAttribute("data-scoped", "all");
    expect(within(guard).getByTestId("risk-guard-status-pill")).toHaveTextContent(
      "Concentrated · 60% AI & Semiconductors",
    );
  });

  it("15. renders HKEX (0700.HK / 9988.HK / 0005.HK) + US sector risk pills with bidirectional In Book sync and clickable onSelectSector", () => {
    const onSelectSector = vi.fn();
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 360,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "0005.HK",
      shares: 400,
      avgCost: 68,
      currency: "HKD",
    });

    render(
      <WatchlistRiskGuard
        rows={HKEX_AND_US_MIXED_ROWS}
        activeSector="HK Tech"
        onSelectSector={onSelectSector}
        scopeLabel="HKEX + US"
      />,
    );
    const guard = screen.getByTestId("watchlist-risk-guard");

    // Bidirectional 700.HK <-> 0700.HK and 5.HK <-> 0005.HK matching
    expect(within(guard).getByTestId("risk-guard-in-book-pill")).toHaveTextContent(
      "In Book 2/4",
    );
    expect(within(guard).getByTestId("risk-guard-status-pill")).toHaveTextContent(
      "Concentrated · 50% HK Tech",
    );

    const hkTechChip = within(guard).getByRole("button", {
      name: /HK Tech · 50% \(2\)/i,
    });
    expect(hkTechChip).toHaveAttribute("aria-pressed", "true");
    expect(hkTechChip).toHaveClass(...BRUSHED_GOLD_CLASSES);
    expect(within(hkTechChip).getByTestId("risk-sector-clear-cue")).toHaveTextContent("×");

    fireEvent.click(hkTechChip);
    expect(onSelectSector).toHaveBeenCalledWith("HK Tech");

    const usSemiChip = within(guard).getByRole("button", {
      name: /AI & Semiconductors · 25% \(1\)/i,
    });
    fireEvent.click(usSemiChip);
    expect(onSelectSector).toHaveBeenCalledWith("AI & Semiconductors");
    assertDomHygieneAndZeroNestedInteractives(guard);
  });

  it("16. opens and closes the 4-pillar Health Score diagnostic drawer with solid Emerald/Gold/Rose badges", () => {
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "2");

    // 3/5 Semis (60% -> risk), 3/4 Bullish (75% -> watch), 86% avg evidence (-> strong), 8%/5% heat (-> risk)
    const crowdedDrawerRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 92 },
      { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 86 },
      { ticker: "AVGO", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 84 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 88 },
      { ticker: "JPM", sector: "Financials", signal: null, evidencePct: 80 },
    ];

    render(
      <WatchlistRiskGuard rows={crowdedDrawerRows} scopeLabel="US Universe" />,
    );
    const guard = screen.getByTestId("watchlist-risk-guard");
    const scorePill = within(guard).getByTestId("risk-guard-score-pill");

    expect(scorePill).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(scorePill);
    expect(scorePill).toHaveAttribute("aria-expanded", "true");

    const drawer = within(guard).getByTestId("risk-guard-health-drawer");
    expect(drawer).toHaveClass("bg-white", "dark:bg-[#161e2e]");
    expect(within(drawer).getByTestId("risk-guard-pillar-sector")).toHaveAttribute(
      "data-status",
      "risk",
    );
    expect(within(drawer).getByTestId("risk-guard-pillar-crowding")).toHaveAttribute(
      "data-status",
      "watch",
    );
    expect(within(drawer).getByTestId("risk-guard-pillar-evidence")).toHaveAttribute(
      "data-status",
      "strong",
    );
    expect(within(drawer).getByTestId("risk-guard-pillar-heat")).toHaveAttribute(
      "data-status",
      "risk",
    );

    fireEvent.click(within(drawer).getByTestId("risk-guard-health-drawer-close"));
    expect(scorePill).toHaveAttribute("aria-expanded", "false");
    expect(within(guard).queryByTestId("risk-guard-health-drawer")).not.toBeInTheDocument();
  });

  it("17. dispatches privacy-safe Ask Chat on Risk anchored on canonical HKEX ticker with zero currency or share-count leaks", () => {
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 300,
      avgCost: 368.5,
      currency: "HKD",
    });

    render(
      <WatchlistRiskGuard rows={HKEX_AND_US_MIXED_ROWS} scopeLabel="HKEX Core" />,
    );
    const guard = screen.getByTestId("watchlist-risk-guard");
    const askBtn = within(guard).getByTestId("risk-guard-ask-chat-btn");

    expect(askBtn).toHaveAttribute("data-target-ticker", "0700.HK");
    expect(askBtn).toHaveClass(...BRUSHED_GOLD_CLASSES);

    fireEvent.click(askBtn);
    expect(openChatSpy).toHaveBeenCalledTimes(1);
    const detail = openChatSpy.mock.calls[0]?.[0] as {
      ticker: string;
      prompt?: string;
    };
    expect(detail.ticker).toBe("0700.HK");
    expect(detail.prompt).toContain("HKEX Core");
    expect(detail.prompt).toContain("50% in HK Tech");
    expect(detail.prompt).not.toMatch(/HK\$|\$/i);
    expect(detail.prompt).not.toContain("368.5");
    expect(detail.prompt).not.toContain("300");
  });

  it("18. manages overnight heat ceilings/risk presets and hydrates live macro regime banner via external store with zero console errors", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    vi.mocked(api.fetchMarketRegime).mockResolvedValueOnce({
      as_of: "2026-12-25T16:30:00Z",
      regime: "risk_off",
      regime_label: "Risk-Off",
      vix_level: 28.6,
      regime_note: "Elevated vol regime",
      indices: [],
    });

    render(
      <WatchlistRiskGuard rows={US_CONCENTRATED_ROWS} scopeLabel="US Universe" />,
    );
    const guard = screen.getByTestId("watchlist-risk-guard");

    const regimePill = await screen.findByTestId("risk-guard-regime-pill");
    expect(regimePill).toHaveAttribute("data-regime", "risk_off");
    expect(regimePill).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );

    // Raise risk/trade to 2% -> 8% > 5% ceiling -> elevated rose banner
    fireEvent.click(within(guard).getByTestId("heat-risk-pct-2"));
    expect(within(guard).getByTestId("watchlist-heat-budget")).toHaveAttribute(
      "data-heat-status",
      "elevated",
    );

    // 1-click defensive CTA drops risk/trade to 0.5% -> 2% safe
    fireEvent.click(within(guard).getByTestId("risk-guard-defensive-btn"));
    expect(within(guard).getByTestId("watchlist-heat-budget")).toHaveAttribute(
      "data-heat-status",
      "safe",
    );
    expect(within(guard).getByTestId("watchlist-heat-readout")).toHaveTextContent(
      "4 × 0.5% = 2% total risk",
    );
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it("19. confirms Copy Risk Brief & privacy-safe Save Note with single Lucide <Check /> and enforces tabular-nums across KPIs", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <WatchlistRiskGuard rows={US_BALANCED_ROWS} scopeLabel="Core Book" />,
    );
    const guard = screen.getByTestId("watchlist-risk-guard");

    expect(within(guard).getByTestId("risk-guard-score-pill")).toHaveClass("tabular-nums");
    expect(within(guard).getByTestId("watchlist-heat-readout")).toHaveClass("tabular-nums");
    expect(within(guard).getByTestId("risk-guard-scope-caption")).toHaveClass("tabular-nums");

    const copyBtn = within(guard).getByTestId("risk-guard-copy-brief-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Copied brief");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.textContent).not.toContain(CHECKMARK_GLYPH);

    const saveBtn = within(guard).getByTestId("risk-guard-save-note-btn");
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveTextContent("Saved Note");
    expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(saveBtn.textContent).not.toContain(CHECKMARK_GLYPH);

    const saved = getTickerNote("NVDA");
    expect(saved).not.toBeNull();
    expect(saved!.note).not.toMatch(/HK\$|\$/i);
  });

  it("20. enforces mobile 390×844 wrap safety, 0 translucent DOM washes across all 9 CI Hygiene Fortress layers, and 0 nested interactives", async () => {
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "2");
    upsertPortfolioHolding({ ticker: "LLY", shares: 4, avgCost: 760, currency: "USD" });
    vi.mocked(api.fetchMarketRegime).mockResolvedValueOnce({
      as_of: "2026-12-25T16:45:00Z",
      regime: "cautious",
      regime_label: "Cautious",
      vix_level: 22.1,
      regime_note: "Elevated tape volatility",
      indices: [],
    });

    render(
      <WatchlistRiskGuard
        rows={US_CONCENTRATED_ROWS}
        activeSector="AI & Semiconductors"
        onSelectSector={vi.fn()}
        scopeLabel="US Universe"
      />,
    );

    await screen.findByTestId("risk-guard-regime-pill");
    fireEvent.click(screen.getByTestId("risk-guard-score-pill"));

    const guard = screen.getByTestId("watchlist-risk-guard");
    expect(guard).toHaveClass("min-w-0", "max-w-full", "bg-white", "dark:bg-[#161e2e]");
    expect(within(guard).getByTestId("watchlist-heat-budget")).toHaveClass(
      "min-w-0",
      "max-w-full",
    );
    expect(within(guard).getByTestId("risk-guard-health-drawer")).toHaveClass(
      "min-w-0",
      "max-w-full",
    );
    assertDomHygieneAndZeroNestedInteractives(guard);
  });
});
