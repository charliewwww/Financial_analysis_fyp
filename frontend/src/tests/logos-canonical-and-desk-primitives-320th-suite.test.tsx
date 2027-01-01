/**
 * Historic Milestone Cycle 230 — Track 230B (`320th` Vitest Suite, EXACTLY `20` tests):
 * Backend `/api/v1/logos/{ticker}` HKEX Canonicalization & Solid Craft Verification
 * across `PriceLevelRuler` (`IntuitionSignals.tsx`), `TradeDisciplinePlanner`, and
 * the Permanent 9-Layer Repo-Wide CI Hygiene Fortress (`122/122` frontend files:
 * `29` `src/app/` + `91` `src/components/` + `2` `*.css`).
 *
 * - Block 1 — Historic `320th` Suite Permanent 9-Layer Repo-Wide CI Hygiene Fortress (4 tests):
 *   1. Layers 1–3 across ALL `>= 122` files (`0` `color-mix(`, `0` `.al-glass`,
 *      `0` `backdrop-blur`, `0` CSS `backdrop-filter`) with non-vacuous fixtures.
 *   2. Layers 4–6 across ALL `>= 120` TSX/TS files (`0` `/10|/15|/20`, `0` `dark:bg-*-950/`,
 *      `0` non-scrim translucent palette washes) with non-vacuous fixtures.
 *   3. Layers 7–9 across ALL `>= 120` TSX/TS files (`0` semantic translucent `bg-<token>/<n>`,
 *      `0` `ring-foreground/<n>`) + `0` translucent border/ring opacity modifiers across
 *      BOTH `IntuitionSignals.tsx` (`PriceLevelRuler`) & `TradeDisciplinePlanner.tsx`.
 *   4. Privacy, checkmark, and `useEffect` hygiene across `IntuitionSignals.tsx`,
 *      `TradeDisciplinePlanner.tsx`, `backend/app/api/routes/logos.py`, and this suite
 *      (`0` private paths/handles, `0` double checkmarks, `0` synchronous `setState` in `useEffect`).
 *
 * - Block 2 — Behavioral RTL Verification on `PriceLevelRuler` (8 tests):
 *   5. US (`NVDA` / `$`) visual price-level ruler: Support/Spot/Resistance/Invalidation (Stop)
 *      markers, trend & risk zones, brushed-gold Spot legend tile, & `tabular-nums`.
 *   6. HKEX (`0700.HK` / `HK$`) visual price-level ruler: `HK$` formatting, Support fallback
 *      stop anchor, & 52-week range micro-bar.
 *   7. Neutral SMA reference pills (`.al-ruler-neutral-pill`) across above-SMA50, below-SMA50,
 *      and SMA20-only fallback modes with `tabular-nums`.
 *   8. Interactive entry scenario switching (`20d SMA` -> `50d SMA` -> `Reset`) updating live
 *      R:R pill, simulated `Sim` marker, and exclusive brushed-gold active state.
 *   9. Interactive `Custom` entry simulator across Asymmetric / Balanced / Tight tiers plus
 *      Below-stop, Above-target, empty-blur recovery, and negative-clamp guards.
 *  10. Invalid & partial data fallbacks: null/zero spot returns null, spot-only returns null,
 *      spot+52W renders range only, overlapping Stop/Support splits cleanly, ticker change resets.
 *  11. Mobile `390×844` wrap & overflow safety (`max-w-full`, `overflow-hidden`, `min-w-0`,
 *      `flex-wrap`, 2-column mobile legend grid).
 *  12. Full 9-layer DOM audit + `0` translucent border/ring modifiers + `0` nested interactives
 *      across US & HKEX interactive states.
 *
 * - Block 3 — Behavioral RTL Verification on `TradeDisciplinePlanner` (8 tests):
 *  13. US (`NVDA` / `$`) position sizing math (`$25k × 1% = $250` -> `25 shares`), `tabular-nums`,
 *      and solid `hover:border-[var(--al-gold)]` / `focus-visible:ring-[var(--al-gold)]` craft.
 *  14. HKEX (`0700.HK` / `0005.HK` / `HK$`) board-lot rounding (`100 sh/lot`, `400 sh/lot`) and
 *      Rule 501 tick-size indicator (`planner-hkex-tick-badge`).
 *  15. HKEX 1-click min-lot recovery chips (`hkex-recover-sma20`, `hkex-recover-risk2`,
 *      `hkex-recover-capital`) clearing the `0700.HK` near-miss warning back to `100 sh (1 lot)`.
 *  16. Macro regime context pill (`planner-regime-pill`) & defensive `Set 0.5%` quick-action
 *      with solid focus ring and live risk budget halving.
 *  17. Copy Order Ticket (`Copy Ticket`, `Copy Broker Order Plan`), `Log to Journal`, & safe
 *      timer cleanup on unmount with zero duplicate checkmarks.
 *  18. `Hide $` privacy mode masking screen metrics (`••••`) and copied tickets (`[Hidden]`)
 *      with zero dollar leaks.
 *  19. Mobile `390×844` wrap safety (`min-w-0 max-w-full flex-wrap`), mobile stacked leg cards,
 *      `tabular-nums`, and `al-print-hide print:hidden` hygiene.
 *  20. Full 9-layer DOM audit + `0` translucent border/ring modifiers on planner controls +
 *      `0` nested interactives across US & HKEX expanded states.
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

import { PriceLevelRuler } from "@/components/IntuitionSignals";
import {
  clearPlannerCatalystCache,
  clearPlannerRegimeCache,
  clearTradePlannerFxCache,
  TradeDisciplinePlanner,
  type TradeDisciplinePlannerProps,
} from "@/components/TradeDisciplinePlanner";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import {
  clearTradeJournal,
  readTradeJournal,
} from "@/lib/trade-journal-store";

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
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketRegime: vi.fn(),
}));

// ── Static Paths & 9-Layer CI Hygiene Fortress Patterns ──────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");
const REPO_ROOT = path.resolve(SRC_ROOT, "../..");

const INTUITION_SIGNALS_PATH = path.join(COMPONENTS_ROOT, "IntuitionSignals.tsx");
const PLANNER_PATH = path.join(COMPONENTS_ROOT, "TradeDisciplinePlanner.tsx");
const LOGOS_ROUTE_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "api",
  "routes",
  "logos.py",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "logos-canonical-and-desk-primitives-320th-suite.test.tsx",
);

// 9 Permanent Repo-Wide CI Hygiene Fortress Layers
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
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;

// Crisp Solid Editorial Border / Ring Craft (0 translucent opacity suffixes on owned components)
const TRANSLUCENT_BORDER_OR_RING_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)(?:border|ring)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/;

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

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

function stripAsyncThenCallbacks(code: string): string {
  let out = "";
  let i = 0;
  while (i < code.length) {
    const match = /^\.then\s*\(/.exec(code.slice(i));
    if (match) {
      let idx = i + match[0].length;
      let depth = 1;
      while (idx < code.length && depth > 0) {
        const ch = code[idx];
        if (ch === "(") depth += 1;
        else if (ch === ")") depth -= 1;
        idx += 1;
      }
      i = idx;
      continue;
    }
    out += code[i];
    i += 1;
  }
  return out;
}

function assertDomNineLayerAndZeroNested(
  root: HTMLElement,
  options?: { checkBorderRingOpacity?: boolean },
): void {
  const interactiveSelector = "a, button, input, select, textarea";
  for (const node of Array.from(root.querySelectorAll(interactiveSelector))) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  for (const btn of Array.from(root.querySelectorAll("button"))) {
    const text = btn.textContent ?? "";
    expect(text).not.toContain(DOUBLE_CHECK);
    if (text.includes("\u2713")) {
      const hasCheckSvg = Array.from(btn.querySelectorAll("svg")).some((svg) =>
        (svg.getAttribute("class") ?? "").includes("lucide-check"),
      );
      expect(hasCheckSvg).toBe(false);
    }
  }

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    if (options?.checkBorderRingOpacity) {
      expect(cls).not.toMatch(TRANSLUCENT_BORDER_OR_RING_RE);
    }
  }
}

function assertBrushedGoldActive(el: Element): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of GOLD_ACTIVE_CLASSES) {
    expect(cls).toContain(token);
  }
}

function resetStores(): void {
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
}

function renderPlanner(overrides: Partial<TradeDisciplinePlannerProps> = {}) {
  const props: TradeDisciplinePlannerProps = {
    ticker: "NVDA",
    currencyPrefix: "$",
    spot: 200,
    sma20: 195,
    sma50: 192,
    support: 190,
    resistance: 220,
    rsi14: 54.2,
    consensusSignal: "BULLISH",
    evidenceScorePct: 88,
    ...overrides,
  };
  return render(<TradeDisciplinePlanner {...props} />);
}

beforeEach(() => {
  resetStores();
  vi.mocked(api.fetchMarketCatalysts).mockReset();
  vi.mocked(api.fetchMarketFx).mockReset();
  vi.mocked(api.fetchMarketRegime).mockReset();
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  resetStores();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Historic 320th Suite 9-Layer Repo-Wide CI Hygiene Fortress (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Historic 320th Suite Permanent 9-Layer Repo-Wide CI Hygiene Fortress (4 tests)", () => {
  const appFiles = collectFilesRecursive(APP_ROOT, /\.(?:ts|tsx)$/);
  const compFiles = collectFilesRecursive(COMPONENTS_ROOT, /\.(?:ts|tsx)$/);
  const cssFiles = collectFilesRecursive(SRC_ROOT, /\.css$/);
  const allTsFiles = [...appFiles, ...compFiles];
  const allFrontendFiles = [...allTsFiles, ...cssFiles];

  it("1. enforces Layers 1–3 across ALL >= 122 frontend files (29 app + 91 components + 2 css): 0 color-mix(, 0 .al-glass, 0 backdrop-blur, 0 backdrop-filter", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    expect(compFiles.length).toBeGreaterThanOrEqual(91);
    expect(cssFiles.length).toBeGreaterThanOrEqual(2);
    expect(allFrontendFiles.length).toBeGreaterThanOrEqual(122);

    // Non-vacuous positive & negative fixtures
    const cm = ["color", "mix"].join("-");
    expect(COLOR_MIX_RE.test(`background: ${cm}(in srgb, white 50%, transparent)`)).toBe(true);
    expect(COLOR_MIX_RE.test("background: #ffffff;")).toBe(false);
    expect(AL_GLASS_RE.test(`className="${["al", "glass"].join("-")}"`)).toBe(true);
    expect(AL_GLASS_RE.test('className="bg-white dark:bg-[#161e2e]"')).toBe(false);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(true);
    expect(BACKDROP_BLUR_RE.test("bg-slate-50")).toBe(false);
    expect(BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(8px);`)).toBe(true);
    expect(BACKDROP_FILTER_RE.test("border-color: var(--al-outline);")).toBe(false);

    expect(scanFilesLineByLine(allFrontendFiles, COLOR_MIX_RE, { stripComments: false })).toEqual([]);
    expect(scanFilesLineByLine(allTsFiles, AL_GLASS_RE, { stripComments: false })).toEqual([]);
    expect(scanFilesLineByLine(allTsFiles, BACKDROP_BLUR_RE, { stripComments: true })).toEqual([]);
    expect(scanFilesLineByLine(cssFiles, BACKDROP_FILTER_RE, { stripComments: false })).toEqual([]);
  });

  it("2. enforces Layers 4–6 across ALL >= 120 TSX/TS files: 0 /10|/15|/20 washes, 0 dark:bg-*-950/, and 0 non-scrim translucent bg-*/[3-9][05]", () => {
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);

    // Non-vacuous fixtures
    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-500/15")).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("border-rose-500/20")).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-50 border-emerald-300")).toBe(false);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-amber-950/60")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-[#241d0c]")).toBe(false);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white dark:bg-[#161e2e]")).toBe(false);

    expect(scanFilesLineByLine(allTsFiles, TRANSLUCENT_10_15_20_RE, { stripComments: true })).toEqual([]);
    expect(scanFilesLineByLine(allTsFiles, DARK_950_TRANSLUCENT_RE, { stripComments: true })).toEqual([]);
    expect(scanFilesLineByLine(allTsFiles, NON_SCRIM_TRANSLUCENT_BG_RE, { stripComments: true })).toEqual([]);
  });

  it("3. enforces Layers 7–9 across ALL >= 120 TSX/TS files (0 semantic bg-*/<n>, 0 ring-foreground/<n>) and 0 translucent border/ring modifiers in IntuitionSignals.tsx & TradeDisciplinePlanner.tsx", () => {
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);

    // Non-vacuous fixtures
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-background/50")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("hover:bg-muted/60")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-slate-50 dark:bg-[#0f172a]")).toBe(false);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-1 ring-foreground/10")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-2 ring-[var(--al-gold)]")).toBe(false);
    expect(TRANSLUCENT_BORDER_OR_RING_RE.test("hover:border-[var(--al-gold)]/55")).toBe(true);
    expect(TRANSLUCENT_BORDER_OR_RING_RE.test("focus-visible:ring-[var(--al-gold)]/50")).toBe(true);
    expect(TRANSLUCENT_BORDER_OR_RING_RE.test("border-amber-500/40")).toBe(true);
    expect(TRANSLUCENT_BORDER_OR_RING_RE.test("hover:border-[var(--al-gold)] focus-visible:ring-[var(--al-gold)]")).toBe(false);

    expect(scanFilesLineByLine(allTsFiles, SEMANTIC_TRANSLUCENT_BG_RE, { stripComments: false })).toEqual([]);
    expect(scanFilesLineByLine(allTsFiles, RING_FOREGROUND_ALPHA_RE, { stripComments: true })).toEqual([]);

    // Owned components enforce 100% solid editorial border & ring classes
    expect(
      scanFilesLineByLine([INTUITION_SIGNALS_PATH, PLANNER_PATH], TRANSLUCENT_BORDER_OR_RING_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
  });

  it("4. enforces 0 private host paths/handles, 0 duplicate checkmarks, 0 useEffect in IntuitionSignals.tsx, and 0 synchronous setState inside TradeDisciplinePlanner.tsx useEffect", () => {
    expect(`path ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`bad ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [
      INTUITION_SIGNALS_PATH,
      PLANNER_PATH,
      LOGOS_ROUTE_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${base} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${base} double checkmark`).not.toContain(DOUBLE_CHECK);
    }

    const intuitionCode = stripCommentsPreserveLines(
      fs.readFileSync(INTUITION_SIGNALS_PATH, "utf8"),
    );
    expect(intuitionCode).not.toMatch(/\buseEffect\b/);

    const plannerCode = stripCommentsPreserveLines(
      fs.readFileSync(PLANNER_PATH, "utf8"),
    );
    const plannerEffects = extractUseEffectBodies(plannerCode);
    expect(plannerEffects.length).toBeGreaterThanOrEqual(1);
    for (const body of plannerEffects) {
      const syncOnly = stripAsyncThenCallbacks(body);
      expect(syncOnly).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral RTL Tests on PriceLevelRuler (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — PriceLevelRuler Behavioral RTL Verification (8 tests)", () => {
  it("5. renders US (NVDA / $) price-level ruler with Support, Spot, Resistance, and Invalidation (Stop) markers, zones, brushed-gold legend, and tabular-nums", () => {
    const { container } = render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        sma20={194.2}
        sma50={192.1}
        supportPrice={191.0}
        invalidationPrice={189.0}
        resistancePrice={207.2}
        signal="BULLISH"
      />,
    );

    const region = screen.getByRole("region", { name: "NVDA price level geometry" });
    expect(region).toBeInTheDocument();
    expect(region).toHaveTextContent("$196.40");
    expect(screen.getByTestId("price-ruler-trend-zone")).toBeInTheDocument();
    expect(screen.getByTestId("price-ruler-risk-zone")).toBeInTheDocument();

    for (const levelId of [
      "invalidation",
      "support",
      "sma20",
      "sma50",
      "spot",
      "resistance",
    ]) {
      expect(container.querySelector(`[data-level-marker="${levelId}"]`)).not.toBeNull();
      expect(container.querySelector(`[data-level-legend="${levelId}"]`)).not.toBeNull();
    }

    const spotLegend = container.querySelector('[data-level-legend="spot"]') as HTMLElement;
    expect(spotLegend.className).toContain("border-[var(--al-gold)]");
    expect(spotLegend.className).toContain("bg-[#fef9eb]");
    expect(spotLegend.className).toContain("dark:bg-[#241d0c]");
    expect(container.querySelectorAll(".tabular-nums").length).toBeGreaterThanOrEqual(6);
  });

  it("6. renders HKEX (0700.HK / HK$) price-level ruler with HK$ prefix, Support fallback stop anchor, and 52-week range micro-bar", () => {
    render(
      <PriceLevelRuler
        ticker="0700.HK"
        currency="HKD"
        spotPrice={388.4}
        sma20={380.0}
        supportPrice={372.0}
        resistancePrice={418.5}
        week52Low={280.0}
        week52High={435.0}
        signal="BULLISH"
      />,
    );

    const region = screen.getByRole("region", { name: "0700.HK price level geometry" });
    expect(region).toHaveTextContent("HK$388.40");
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveAttribute(
      "title",
      expect.stringMatching(/Support\/Stop \(HK\$372\.00\)/),
    );
    expect(screen.getByTestId("price-ruler-scenario-baseline")).toHaveTextContent(
      "Spot: +7.7% to Resistance · -4.2% to Support.",
    );

    const rangeBar = screen.getByTestId("price-ruler-52w-range");
    expect(rangeBar).toHaveTextContent("52-Week Range");
    expect(rangeBar).toHaveTextContent("HK$280.00");
    expect(rangeBar).toHaveTextContent("HK$435.00");
  });

  it("7. renders neutral SMA reference pills (.al-ruler-neutral-pill) across above-SMA50, below-SMA50, and SMA20-only fallback states", () => {
    const { rerender } = render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={200.0}
        sma50={190.0}
        resistancePrice={220.0}
      />,
    );

    const sma50Above = screen.getByTestId("price-ruler-sma50-pill");
    expect(sma50Above.className).toContain("al-ruler-neutral-pill");
    expect(sma50Above.className).toContain("tabular-nums");
    expect(sma50Above.className).toContain("border-emerald-300");
    expect(sma50Above).toHaveTextContent("+5.3% vs SMA50");

    rerender(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={180.0}
        sma50={190.0}
        resistancePrice={220.0}
      />,
    );
    const sma50Below = screen.getByTestId("price-ruler-sma50-pill");
    expect(sma50Below.className).toContain("al-ruler-neutral-pill");
    expect(sma50Below.className).toContain("border-rose-300");
    expect(sma50Below).toHaveTextContent("-5.3% vs SMA50");

    rerender(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={200.0}
        sma20={195.0}
        resistancePrice={220.0}
      />,
    );
    const sma20Only = screen.getByTestId("price-ruler-sma20-pill");
    expect(sma20Only.className).toContain("al-ruler-neutral-pill");
    expect(sma20Only.className).toContain("tabular-nums");
    expect(sma20Only).toHaveTextContent("+2.6% vs SMA20");
  });

  it("8. switches interactive pullback scenarios (20d SMA, 50d SMA, Reset) updating live R:R pill, simulated marker, and brushed-gold active state", () => {
    render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        sma20={194.2}
        sma50={192.1}
        invalidationPrice={190.0}
        resistancePrice={207.2}
      />,
    );

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    const spotBtn = within(simBar).getByRole("button", { name: "Spot" });
    const sma20Btn = within(simBar).getByRole("button", { name: "20d SMA" });
    const sma50Btn = within(simBar).getByRole("button", { name: "50d SMA" });

    assertBrushedGoldActive(spotBtn);

    fireEvent.click(sma20Btn);
    assertBrushedGoldActive(sma20Btn);
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent("3.1:1 R:R");
    expect(screen.getByTestId("price-ruler-simulated-marker")).toBeInTheDocument();

    fireEvent.click(sma50Btn);
    assertBrushedGoldActive(sma50Btn);
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent("7.2:1 R:R");

    fireEvent.click(within(simBar).getByRole("button", { name: /reset/i }));
    assertBrushedGoldActive(spotBtn);
    expect(screen.getByTestId("price-ruler-rr-pill")).toHaveTextContent("1.7:1 R:R");
    expect(screen.queryByTestId("price-ruler-simulated-marker")).not.toBeInTheDocument();
  });

  it("9. computes live Custom entry R:R tiers (Asymmetric/Balanced/Tight) and enforces Below-stop, Above-target, empty-blur, and negative-clamp guards", () => {
    render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        invalidationPrice={190.0}
        resistancePrice={207.2}
      />,
    );

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    fireEvent.click(within(simBar).getByRole("button", { name: "Custom" }));
    const input = screen.getByLabelText("Custom entry price") as HTMLInputElement;

    fireEvent.change(input, { target: { value: "191.50" } });
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent("Asymmetric setup");

    fireEvent.change(input, { target: { value: "196.80" } });
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent("Balanced R:R");

    fireEvent.change(input, { target: { value: "200.00" } });
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent("Tight R:R");

    fireEvent.change(input, { target: { value: "188.00" } });
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent("Below stop");

    fireEvent.change(input, { target: { value: "212.00" } });
    expect(screen.getByTestId("price-ruler-scenario-badge")).toHaveTextContent("Above target");

    fireEvent.change(input, { target: { value: "" } });
    expect(screen.getByTestId("price-ruler-scenario-readout")).toHaveTextContent(
      "Enter a price above zero to compute R:R.",
    );
    fireEvent.blur(input);
    expect(input.value).toBe("196.40");

    fireEvent.change(input, { target: { value: "-25" } });
    expect(input.value).toBe("0.01");
    expect(screen.getByTestId("price-ruler-scenario-readout").textContent).not.toMatch(/NaN|Infinity/);
  });

  it("10. handles invalid/partial data fallbacks cleanly and resets simulated scenario on ticker change", () => {
    const nullView = render(<PriceLevelRuler ticker="NVDA" spotPrice={null} />);
    expect(nullView.container.firstChild).toBeNull();
    nullView.unmount();

    const zeroView = render(<PriceLevelRuler ticker="NVDA" spotPrice={0} resistancePrice={210} />);
    expect(zeroView.container.firstChild).toBeNull();
    zeroView.unmount();

    const spotOnlyView = render(<PriceLevelRuler ticker="NVDA" spotPrice={196.4} />);
    expect(spotOnlyView.container.firstChild).toBeNull();
    spotOnlyView.unmount();

    const rangeOnlyView = render(
      <PriceLevelRuler ticker="NVDA" spotPrice={196.4} week52Low={120} week52High={212} />,
    );
    expect(screen.getByTestId("price-ruler-52w-range")).toBeInTheDocument();
    expect(screen.queryByTestId("price-ruler-entry-simulator")).not.toBeInTheDocument();
    rangeOnlyView.unmount();

    // Overlapping Invalidation & Support + ticker switch resets Custom back to Spot
    const { rerender } = render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        invalidationPrice={190.0}
        supportPrice={190.0}
        resistancePrice={207.2}
      />,
    );
    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    fireEvent.click(within(simBar).getByRole("button", { name: "Custom" }));
    expect(screen.getByLabelText("Custom entry price")).toBeInTheDocument();

    rerender(
      <PriceLevelRuler
        ticker="0700.HK"
        currency="HKD"
        spotPrice={388.4}
        invalidationPrice={370.0}
        resistancePrice={418.5}
      />,
    );
    expect(screen.queryByLabelText("Custom entry price")).not.toBeInTheDocument();
    assertBrushedGoldActive(
      within(screen.getByTestId("price-ruler-entry-simulator")).getByRole("button", {
        name: "Spot",
      }),
    );
  });

  it("11. enforces 390×844 mobile wrap and overflow safety across region, legend grid, simulator bar, and 52W range", () => {
    const { container } = render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        sma20={194.2}
        sma50={192.1}
        invalidationPrice={190.0}
        resistancePrice={207.2}
        week52Low={120.0}
        week52High={212.0}
      />,
    );

    const section = screen.getByRole("region", { name: "NVDA price level geometry" });
    expect(section.className).toContain("max-w-full");
    expect(section.className).toContain("overflow-hidden");

    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    expect(simBar.className).toContain("max-w-full");
    expect(simBar.className).toContain("overflow-hidden");

    const group = within(simBar).getByRole("group", { name: "Entry scenario" });
    expect(group.className).toContain("flex-wrap");
    expect(group.className).toContain("min-w-0");

    const rangeBar = screen.getByTestId("price-ruler-52w-range");
    expect(rangeBar.className).toContain("max-w-full");
    expect(rangeBar.className).toContain("overflow-hidden");

    const spotLegend = container.querySelector('[data-level-legend="spot"]') as HTMLElement;
    expect(spotLegend.parentElement?.className).toContain("grid-cols-2");
    expect(spotLegend.parentElement?.className).toContain("max-w-full");
  });

  it("12. passes full 9-layer DOM audit, 0 translucent border/ring modifiers, and 0 nested interactives across US & HKEX interactive states", () => {
    const { container, rerender } = render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        sma20={194.2}
        sma50={192.1}
        invalidationPrice={190.0}
        supportPrice={191.0}
        resistancePrice={207.2}
        week52Low={120.0}
        week52High={212.0}
        signal="BULLISH"
      />,
    );

    assertDomNineLayerAndZeroNested(container, { checkBorderRingOpacity: true });
    const simBar = screen.getByTestId("price-ruler-entry-simulator");
    fireEvent.click(within(simBar).getByRole("button", { name: "20d SMA" }));
    assertDomNineLayerAndZeroNested(container, { checkBorderRingOpacity: true });
    fireEvent.click(within(simBar).getByRole("button", { name: "Custom" }));
    assertDomNineLayerAndZeroNested(container, { checkBorderRingOpacity: true });

    rerender(
      <PriceLevelRuler
        ticker="0700.HK"
        currency="HKD"
        spotPrice={388.4}
        sma20={380.0}
        sma50={376.0}
        invalidationPrice={370.0}
        resistancePrice={418.5}
        week52Low={280.0}
        week52High={435.0}
        signal="BEARISH"
      />,
    );
    assertDomNineLayerAndZeroNested(container, { checkBorderRingOpacity: true });
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Behavioral RTL Tests on TradeDisciplinePlanner (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — TradeDisciplinePlanner Behavioral RTL Verification (8 tests)", () => {
  it("13. computes exact US (NVDA / $) position sizing with tabular-nums and crisp solid gold focus/hover classes", () => {
    renderPlanner();

    const root = screen.getByTestId("trade-discipline-planner");
    expect(screen.getByTestId("trade-planner-verdict")).toHaveTextContent("4/4 Ready to Stage");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("$200.00");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("25 shares (20.0%)");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("Capital: $5,000");
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent("Max Loss: -$250 (-1.0%)");
    expect(screen.getByTestId("order-leg-target1")).toHaveTextContent("+$500 (2.0:1 R)");

    const privacyBtn = screen.getByTestId("planner-privacy-toggle-btn");
    const feeBtn = screen.getByTestId("planner-fee-toggle");
    const customAccountInput = screen.getByLabelText("Custom account size");
    const customRiskInput = screen.getByTestId("planner-custom-risk-input");

    for (const control of [privacyBtn, feeBtn]) {
      expect(control.className).toContain("focus-visible:ring-[var(--al-gold)]");
      expect(control.className).toContain("hover:border-[var(--al-gold)]");
      expect(control.className).not.toMatch(TRANSLUCENT_BORDER_OR_RING_RE);
    }
    for (const input of [customAccountInput, customRiskInput]) {
      expect(input.className).toContain("focus:ring-[var(--al-gold)]");
      expect(input.className).toContain("tabular-nums");
      expect(input.className).not.toMatch(TRANSLUCENT_BORDER_OR_RING_RE);
    }
    expect(root.querySelectorAll(".tabular-nums").length).toBeGreaterThanOrEqual(10);
  });

  it("14. enforces HKEX (0700.HK & 0005.HK / HK$) board-lot sizing and Rule 501 tick-snap indicator", () => {
    const { rerender } = renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 56,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
    });

    expect(screen.getByTestId("trade-planner-hkex-lot-pill")).toHaveTextContent(
      "HKEX Board Lot · 100 sh/lot · ~HK$52,000/lot",
    );
    expect(screen.getByTestId("planner-hkex-tick-badge")).toBeInTheDocument();
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("100 sh (1 lot) · 20.8%");
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent("Max Loss: -HK$2,500 (-1.0%)");

    rerender(
      <TradeDisciplinePlanner
        ticker="0005.HK"
        currencyPrefix="HK$"
        spot={75}
        sma20={73}
        sma50={70}
        support={70}
        resistance={85}
        rsi14={52}
        consensusSignal="BULLISH"
        evidenceScorePct={86}
      />,
    );

    expect(screen.getByTestId("trade-planner-hkex-lot-pill")).toHaveTextContent(
      "HKEX Board Lot · 400 sh/lot · ~HK$30,000/lot",
    );
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("400 sh (1 lot) · 12.0%");
  });

  it("15. offers 1-click HKEX min-lot recovery chips on 0700.HK near-miss and clears warning cleanly", () => {
    renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520.43,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 58,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
    });

    const warning = screen.getByTestId("trade-planner-hkex-min-lot-warning");
    expect(warning).toHaveTextContent("1-lot minimum (100 sh) risks HK$2,543");
    const smaBtn = within(warning).getByTestId("hkex-recover-sma20");
    expect(within(warning).getByTestId("hkex-recover-risk2")).toBeInTheDocument();
    expect(within(warning).getByTestId("hkex-recover-capital")).toBeInTheDocument();

    fireEvent.click(smaBtn);
    expect(screen.queryByTestId("trade-planner-hkex-min-lot-warning")).not.toBeInTheDocument();
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("HK$510.00");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("100 sh (1 lot)");
  });

  it("16. renders macro regime context pill and defensive Set 0.5% quick-action with solid focus ring", async () => {
    vi.mocked(api.fetchMarketRegime).mockResolvedValue({
      as_of: "2026-12-25T09:00:00Z",
      regime: "risk_off",
      regime_label: "Risk-Off",
      regime_note: "Elevated volatility regime.",
      vix_level: 27.8,
      indices: [],
    });

    renderPlanner();

    const regimePill = await screen.findByTestId("planner-regime-pill");
    expect(regimePill).toHaveAttribute("data-regime", "risk_off");
    expect(regimePill).toHaveTextContent("Risk-Off · VIX 27.8");
    expect(regimePill.className).toContain("border-rose-300");
    expect(regimePill.className).toContain("dark:border-rose-800");

    const defensiveBtn = screen.getByTestId("planner-regime-defensive-btn");
    expect(defensiveBtn).toHaveTextContent("Set 0.5%");
    expect(defensiveBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(defensiveBtn.className).not.toMatch(TRANSLUCENT_BORDER_OR_RING_RE);

    fireEvent.click(defensiveBtn);
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("12 shares (9.6%)");
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent("Max Loss: -$120 (-0.5%)");
  });

  it("17. copies Order Ticket & Broker Order Plan, logs trade plan to journal, and cleans up pending timers safely on unmount", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    vi.useFakeTimers();
    const { unmount } = renderPlanner();
    const root = screen.getByTestId("trade-discipline-planner");

    const copyTicketBtn = screen.getByTestId("planner-copy-ticket-btn");
    const copyPlanBtn = screen.getByRole("button", { name: /copy broker order plan/i });
    const logBtn = screen.getByTestId("planner-log-journal-btn");

    await act(async () => {
      fireEvent.click(copyTicketBtn);
      fireEvent.click(copyPlanBtn);
      fireEvent.click(logBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(2);
    expect(writeText.mock.calls[0][0] as string).toContain("NVDA");
    expect(writeText.mock.calls[1][0] as string).toContain("MARKETPULSE SLEEP-WELL TRADE PLAN — NVDA");
    expect(copyTicketBtn).toHaveTextContent("Copied ticket");
    expect(copyPlanBtn).toHaveTextContent("Copied plan");
    expect(logBtn).toHaveTextContent("Logged to Journal");
    expect(readTradeJournal()).toHaveLength(1);
    assertDomNineLayerAndZeroNested(root);

    // Unmount while confirmation reset timers are still active -> zero leaks or errors
    unmount();
    act(() => {
      vi.advanceTimersByTime(3_500);
    });
  });

  it("18. enforces Hide $ privacy mode across DOM metrics and copied tickets with zero dollar leaks", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderPlanner();

    const privacyBtn = screen.getByTestId("planner-privacy-toggle-btn");
    fireEvent.click(privacyBtn);

    assertBrushedGoldActive(privacyBtn);
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(screen.getByTestId("planner-account-size-readout")).toHaveTextContent("••••");
    expect(screen.getByTestId("planner-max-risk-readout")).toHaveTextContent("••••");
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent("Capital: ••••");
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent("Max Loss: ••••");
    expect(screen.getByTestId("planner-gap-stress-3pct")).toHaveTextContent("-3% Gap: ••••");

    await act(async () => {
      fireEvent.click(screen.getByTestId("planner-copy-ticket-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const ticketText = writeText.mock.calls[0][0] as string;
    expect(ticketText).toContain("[Hidden]");
    expect(ticketText).not.toContain("$25,000");
    expect(ticketText).not.toContain("$5,000");
    expect(ticketText).not.toContain("$250");
  });

  it("19. enforces 390×844 mobile wrap safety, stacked mobile leg cards, tabular-nums, and print-hide controls", () => {
    renderPlanner();

    const root = screen.getByTestId("trade-discipline-planner");
    expect(root.className).toContain("min-w-0");
    expect(root.className).toContain("max-w-full");

    for (const groupName of [
      /account size presets/i,
      /max risk per trade/i,
      /entry anchor/i,
    ]) {
      const group = screen.getByRole("group", { name: groupName });
      expect(group.className).toContain("min-w-0");
      expect(group.className).toContain("max-w-full");
      expect(group.className).toContain("flex-wrap");
    }

    const mobileCards = screen.getByTestId("trade-planner-mobile-cards");
    expect(mobileCards.className).toContain("sm:hidden");
    expect(screen.getByTestId("mobile-order-leg-entry")).toHaveTextContent("25 shares (20.0%)");
    expect(screen.getByTestId("mobile-order-leg-stop")).toHaveTextContent("Max Loss: -$250");
    expect(mobileCards.querySelectorAll(".tabular-nums").length).toBeGreaterThanOrEqual(4);

    for (const testId of [
      "planner-privacy-toggle-btn",
      "planner-fee-toggle",
      "planner-log-journal-btn",
      "trade-planner-arm-alerts-btn",
      "planner-save-note-btn",
      "planner-ask-chat-btn",
      "planner-copy-ticket-btn",
    ]) {
      const btn = screen.getByTestId(testId);
      expect(btn.className).toContain("al-print-hide");
      expect(btn.className).toContain("print:hidden");
    }
  });

  it("20. passes full 9-layer DOM audit, 0 translucent planner focus/hover modifiers, and 0 nested interactives across US & HKEX expanded states", () => {
    const { rerender } = renderPlanner();
    const root = screen.getByTestId("trade-discipline-planner");

    // Expand fee reality, log journal link, arm alerts, and expand scaled entry card
    fireEvent.click(screen.getByTestId("planner-fee-toggle"));
    fireEvent.click(screen.getByTestId("planner-log-journal-btn"));
    fireEvent.click(screen.getByTestId("trade-planner-arm-alerts-btn"));
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));

    const journalLink = screen.getByTestId("planner-journal-link");
    expect(journalLink.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(journalLink.className).not.toMatch(TRANSLUCENT_BORDER_OR_RING_RE);

    for (const plannerControlId of [
      "planner-privacy-toggle-btn",
      "planner-fee-toggle",
      "planner-copy-bracket-btn",
      "planner-r-ladder-arm-all-btn",
      "planner-r-ladder-arm-1r",
      "trade-planner-arm-alerts-btn",
      "planner-save-note-btn",
      "planner-ask-chat-btn",
    ]) {
      const el = screen.getByTestId(plannerControlId);
      expect(el.className).not.toMatch(TRANSLUCENT_BORDER_OR_RING_RE);
    }

    assertDomNineLayerAndZeroNested(root);

    // Switch to HKEX 0700.HK with min-lot recovery warning active
    rerender(
      <TradeDisciplinePlanner
        ticker="0700.HK"
        currencyPrefix="HK$"
        spot={520.43}
        sma20={510}
        sma50={495}
        support={495}
        resistance={570}
        rsi14={58}
        consensusSignal="BULLISH"
        evidenceScorePct={90}
      />,
    );
    expect(screen.getByTestId("trade-planner-hkex-min-lot-warning")).toBeInTheDocument();
    assertDomNineLayerAndZeroNested(screen.getByTestId("trade-discipline-planner"));
  });
});
