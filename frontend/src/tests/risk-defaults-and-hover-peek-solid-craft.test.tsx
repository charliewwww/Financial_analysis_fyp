/**
 * Historic Landmark Cycle 232 — Track 232B (`325th` Vitest Suite, EXACTLY `20` tests):
 * `PersonalRiskDefaultsCard` & `TickerHoverPeek` Zero-Translucent Solid Editorial Craft,
 * Crisp Solid Emerald/Amber/Rose/Gold Light & Dark Tokens, US (`NVDA`) & HKEX (`0700.HK`)
 * Parity, `tabular-nums`, Mobile Wrap Safety & Full 9-Layer CI Hygiene Fortress.
 *
 * - Block 1 — Source-Level Zero-Translucent & 9-Layer CI Hygiene Fortress Guards (4 tests):
 *   1. Enforces ALL 9 CI Hygiene Fortress layers AND strictly `0` translucent
 *      `bg-* /NN`, `border-* /NN`, `ring-* /NN`, `divide-* /NN`, `text-* /NN`,
 *      `.al-glass`, `backdrop-blur`, `backdrop-filter`, and `color-mix(` across
 *      BOTH `PersonalRiskDefaultsCard.tsx` and `TickerHoverPeek.tsx` (with
 *      non-vacuous positive & negative fixtures).
 *   2. Verifies exact crisp solid Light & Dark editorial tokens (`border-emerald-300`,
 *      `dark:border-emerald-700`, `border-amber-300`, `dark:border-amber-700`,
 *      `border-rose-300`, `dark:border-rose-800`, `border-[var(--al-outline)]`,
 *      `border-[var(--al-gold)]`, `focus-visible:ring-[var(--al-gold)]`) across
 *      BOTH components.
 *   3. Enforces `0` private host paths, `0` personal handles, `0` duplicate
 *      checkmarks, and `0` synchronous top-level `setState` inside `useEffect`
 *      across BOTH components and this test suite.
 *   4. Verifies `tabular-nums`, mobile wrap safety (`min-w-0`, `max-w-full`,
 *      `break-words`), `print:hidden` / `al-print-hide`, and solid Light/Dark
 *      surface pairs across BOTH components.
 *
 * - Block 2 — Behavioral & DOM Solid Craft Verification on `PersonalRiskDefaultsCard` (8 tests):
 *   5. Default US (`$25,000`) & HKEX (`HK$250,000`) risk sizing defaults, 5%/8%/10%
 *      stop-width sizing matrix, solid `border-[var(--al-outline)]` rows & `tabular-nums`.
 *   6. 1-click Desk Persona presets (`conservative` / `active` / `balanced`), solid
 *      brushed-gold active tokens, crisp gold focus rings, and live `Synced` confirmation
 *      badge (`border-emerald-300 dark:border-emerald-700`) with 2500ms timeout reset.
 *   7. Custom US/HKEX account edits, quick presets, solid `focus:ring-[var(--al-gold)]`
 *      inputs, `Custom Profile` badge after sync clears, and `Reset Defaults` restore.
 *   8. Cap-clamped matrix rows & interactive Custom Stop % preview (`4%` quick preset,
 *      custom `6.5%`, `Clear`, out-of-range hint) with solid amber `Cap clamped` pills
 *      (`border-amber-300 dark:border-amber-700`).
 *   9. Drawdown Survival tier transitions (`resilient` emerald -> `balanced` brushed gold
 *      -> `elevated` amber), Recovery multiple toggles (`1R`/`1.5R`/`2R`), and solid dividers.
 *  10. HKEX Board-Lot Cap Check (`0700.HK`, `9988.HK`, `1299.HK`, `0005.HK`) across all-fit
 *      emerald and mixed-fit amber states, fit filters (`All`/`Fits Cap`/`Over Cap`), and
 *      1-click `Set HK$... to Fit All`.
 *  11. Privacy `Hide $` / `Show $` toggle & `Copy Risk Rules` Markdown confirmation
 *      (`Copied Rules` solid `border-emerald-300 dark:border-emerald-700`) redacting raw
 *      dollar amounts in DOM & Markdown while keeping `al-print-hide print:hidden`.
 *  12. Full rendered DOM solid-craft audit across `PersonalRiskDefaultsCard` enforcing
 *      `0` translucent tokens on every rendered node and `0` nested interactive controls.
 *
 * - Block 3 — Behavioral & DOM Solid Craft Verification on `TickerHoverPeek` (8 tests):
 *  13. US (`NVDA`) hover-intent peek card (250ms delay, `role="tooltip"`, solid opaque
 *      surface, `US` badge, solid bullish pill, `$196.40` spot, conviction, `Evid 90%`,
 *      sanitized thesis, `Open Desk →` footer) & keyboard focusable trigger + `Escape` dismiss.
 *  14. HKEX (`0700.HK`) hover peek readout: `HKEX` badge, bilingual `Tencent 騰訊`,
 *      `HK$485.60`, solid amber `Gap +3.6%`, bearish/muted solid signal borders, and
 *      canonical `700.HK` -> `0700.HK` personal store matching.
 *  15. Solid `In Book` emerald badge (`border-emerald-300 dark:border-emerald-700`) with
 *      percentage-only P&L (`gain`/`loss`/`flat`, zero raw dollar leak) plus solid
 *      brushed-gold `Alert(s)` & `★ Pinned` pills.
 *  16. Solid alert status pill lifecycle across all 4 alert states (`stop_hit` solid rose,
 *      `target_hit` solid emerald, `near_stop` solid amber, `near_target` brushed gold)
 *      plus armed `Stop / Target` levels readout.
 *  17. Solid private `My note:` snippet (`hover-peek-note` with `border-amber-300
 *      dark:border-amber-700`), live reactive update & removal, and clean omission.
 *  18. Viewport clamping (`computeHoverPeekPosition` clamp & above-flip), early `mouseLeave`/
 *      `click`/`scroll` dismissal, and coarse-pointer suppression.
 *  19. Thesis & deskSummary sanitizer + `disabled` / empty-metadata passthrough.
 *  20. Full rendered DOM solid-craft audit across populated US (`NVDA`) & HKEX (`0700.HK`)
 *      `TickerHoverPeek` triggers and portaled tooltip cards enforcing `0` translucent
 *      tokens on every rendered node and `0` nested interactive controls.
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
  PersonalRiskDefaultsCard,
  buildRiskRulesMarkdown,
} from "@/components/PersonalRiskDefaultsCard";
import {
  TickerHoverPeek,
  computeHoverPeekPosition,
  normalizeEvidencePct,
  sanitizePeekThesis,
} from "@/components/TickerHoverPeek";
import * as deskAudio from "@/lib/desk-audio";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  readPersonalRiskProfile,
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  removeTickerNote,
  saveTickerNote,
} from "@/lib/ticker-notes-store";

// ── File Paths & Zero-Wash CI Hygiene Fortress Scanners ──────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const RISK_CARD_PATH = path.join(
  SRC_ROOT,
  "components",
  "PersonalRiskDefaultsCard.tsx",
);
const HOVER_PEEK_PATH = path.join(
  SRC_ROOT,
  "components",
  "TickerHoverPeek.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "risk-defaults-and-hover-peek-solid-craft.test.tsx",
);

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
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|from|to|via)-(?:[a-z0-9-]+|\[[^\]]+\])\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const ANY_TRANSLUCENT_WASH_GLOBAL_RE =
  /(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|from|to|via|outline|shadow)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/g;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK_GLYPH = [CHECK_GLYPH, CHECK_GLYPH].join("");

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function findTranslucentTokens(code: string): string[] {
  const hits: string[] = [];
  const lines = code.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const matches = line.match(ANY_TRANSLUCENT_WASH_GLOBAL_RE) ?? [];
    for (const token of matches) {
      hits.push(`line ${i + 1}: ${token}`);
    }
  }
  return hits;
}

function extractTopLevelUseEffectStatements(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\b(?:React\.)?useEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(code)) !== null) {
    let idx = match.index + match[0].length;
    let depth = 1;
    let topLevel = "";
    while (idx < code.length && depth > 0) {
      const ch = code[idx];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      else if (depth === 1) topLevel += ch;
      idx += 1;
    }
    bodies.push(topLevel);
  }
  return bodies;
}

function assertSolidDomHygiene(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK_GLYPH);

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
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);

    const matches = cls.match(ANY_TRANSLUCENT_WASH_GLOBAL_RE) ?? [];
    expect(
      matches,
      `Unexpected translucent token(s) on <${el.tagName.toLowerCase()}>: ${matches.join(", ")}`,
    ).toEqual([]);
  }
}

function mockElementRect(
  el: Element,
  rect: Partial<DOMRect> & { top: number; bottom: number; left: number },
): void {
  const fullRect: DOMRect = {
    x: rect.left,
    y: rect.top,
    top: rect.top,
    bottom: rect.bottom,
    left: rect.left,
    right: rect.right ?? rect.left + (rect.width ?? 80),
    width: rect.width ?? 80,
    height: rect.height ?? rect.bottom - rect.top,
    toJSON: () => ({}),
  };
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue(fullRect);
}

function setViewportSize(width: number, height: number): void {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: width,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    writable: true,
    value: height,
  });
}

function mockCoarsePointer(matches: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(pointer: coarse)" ? matches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  resetPersonalRiskProfile();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  setViewportSize(1280, 800);
  mockCoarsePointer(false);
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  resetPersonalRiskProfile();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Source-Level Zero-Translucent & 9-Layer CI Hygiene Guards (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Source-Level Zero-Translucent & 9-Layer CI Hygiene Guards (4 tests)", () => {
  it("1. enforces strictly 0 translucent bg/border/ring/divide/text washes, 0 .al-glass, 0 backdrop-blur, and 0 color-mix( across PersonalRiskDefaultsCard.tsx & TickerHoverPeek.tsx", () => {
    // Non-vacuous positive & negative fixtures
    expect(
      findTranslucentTokens(
        "border-emerald-500/35 dark:border-emerald-400/35 border-amber-500/45 focus-visible:ring-[var(--al-gold)]/55 text-[#7c5a00]/90 border-[var(--al-outline)]/70 border-[#d4af37]/40",
      ),
    ).toHaveLength(7);
    expect(
      findTranslucentTokens(
        "border-emerald-300 dark:border-emerald-700 border-amber-300 dark:border-amber-700 border-rose-300 dark:border-rose-800 border-[var(--al-outline)] border-[var(--al-gold)] focus-visible:ring-[var(--al-gold)] text-[#7c5a00] dark:text-[#f5d57a]",
      ),
    ).toEqual([]);

    const riskCode = stripCommentsPreserveLines(
      fs.readFileSync(RISK_CARD_PATH, "utf8"),
    );
    const peekCode = stripCommentsPreserveLines(
      fs.readFileSync(HOVER_PEEK_PATH, "utf8"),
    );

    for (const code of [riskCode, peekCode]) {
      expect(code).not.toMatch(COLOR_MIX_RE);
      expect(code).not.toMatch(AL_GLASS_RE);
      expect(code).not.toMatch(BACKDROP_BLUR_RE);
      expect(code).not.toMatch(BACKDROP_FILTER_RE);
      expect(code).not.toMatch(SLASH_10_15_20_RE);
      expect(code).not.toMatch(DARK_950_TRANSLUCENT_RE);
      expect(code).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
      expect(code).not.toMatch(RING_FOREGROUND_ALPHA_RE);
      expect(code).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
      expect(findTranslucentTokens(code)).toEqual([]);
    }
  });

  it("2. verifies exact crisp solid Light & Dark editorial border, ring, and hover tokens across both components", () => {
    const riskCode = stripCommentsPreserveLines(
      fs.readFileSync(RISK_CARD_PATH, "utf8"),
    );
    for (const token of [
      "border-emerald-300",
      "dark:border-emerald-700",
      "border-amber-300",
      "dark:border-amber-700",
      "border-[var(--al-outline)]",
      "border-[var(--al-gold)]",
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "focus:ring-[var(--al-gold)]",
      "text-[#7c5a00] dark:text-[#f5d57a]",
    ]) {
      expect(riskCode).toContain(token);
    }

    const peekCode = stripCommentsPreserveLines(
      fs.readFileSync(HOVER_PEEK_PATH, "utf8"),
    );
    for (const token of [
      "border-rose-300",
      "dark:border-rose-800",
      "border-emerald-300",
      "dark:border-emerald-700",
      "border-amber-300",
      "dark:border-amber-700",
      "border-[var(--al-outline)]",
      "border-[var(--al-gold)]",
      "bg-white",
      "dark:bg-[#161e2e]",
    ]) {
      expect(peekCode).toContain(token);
    }
  });

  it("3. enforces 0 private host paths, 0 personal handles, 0 duplicate checkmarks, and 0 synchronous top-level setState inside useEffect", () => {
    for (const filePath of [RISK_CARD_PATH, HOVER_PEEK_PATH, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(DOUBLE_CHECK_GLYPH);
    }

    for (const filePath of [RISK_CARD_PATH, HOVER_PEEK_PATH]) {
      const code = stripCommentsPreserveLines(fs.readFileSync(filePath, "utf8"));
      const effects = extractTopLevelUseEffectStatements(code);
      expect(effects.length).toBeGreaterThanOrEqual(1);
      for (const body of effects) {
        expect(body).not.toMatch(/\bset(?!(?:Interval|Timeout)\b)[A-Z]\w*\s*\(/);
      }
    }
  });

  it("4. verifies tabular-nums, mobile wrap safety, print:hidden / al-print-hide, and solid Light/Dark surfaces across both files", () => {
    const riskCode = stripCommentsPreserveLines(
      fs.readFileSync(RISK_CARD_PATH, "utf8"),
    );
    for (const token of [
      "tabular-nums",
      "min-w-0",
      "max-w-full",
      "break-words",
      "al-print-hide print:hidden",
      "bg-white",
      "dark:bg-[#161e2e]",
      "bg-slate-50",
      "dark:bg-[#0f172a]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    ]) {
      expect(riskCode).toContain(token);
    }

    const peekCode = stripCommentsPreserveLines(
      fs.readFileSync(HOVER_PEEK_PATH, "utf8"),
    );
    for (const token of [
      "tabular-nums",
      "min-w-0",
      "max-w-full",
      "break-words",
      "print:hidden",
      "pointer-events-none",
      "bg-white",
      "dark:bg-[#161e2e]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    ]) {
      expect(peekCode).toContain(token);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — PersonalRiskDefaultsCard Behavioral & Solid Craft Tests (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — PersonalRiskDefaultsCard Behavioral & Solid Craft Tests (8 tests)", () => {
  it("5. renders default US ($25,000) & HKEX (HK$250,000) risk sizing defaults, 5%/8%/10% matrix with solid border-[var(--al-outline)] rows, and tabular-nums", () => {
    render(<PersonalRiskDefaultsCard />);

    const card = screen.getByTestId("personal-risk-defaults-card");
    expect(card).toHaveClass(
      "bg-white",
      "dark:bg-[#161e2e]",
      "border-[var(--al-outline)]",
    );
    expect(screen.getByTestId("risk-profile-us-badge")).toHaveTextContent(
      "$25,000",
    );
    expect(screen.getByTestId("risk-profile-hk-badge")).toHaveTextContent(
      "HK$250,000",
    );

    // 1.0% risk of $25k = $250; at 5% stop -> $5,000 (20.0%)
    const us5 = screen.getByTestId("risk-matrix-us-5");
    expect(us5).toHaveTextContent("5% Stop");
    expect(us5).toHaveTextContent("$5,000");
    expect(us5).toHaveTextContent("(20.0%)");
    expect(us5).toHaveClass("border-[var(--al-outline)]");
    expect(us5.className).not.toContain("/70");

    // 1.0% risk of HK$250k = HK$2,500; at 10% stop -> HK$25,000 (10.0%)
    const hk10 = screen.getByTestId("risk-matrix-hk-10");
    expect(hk10).toHaveTextContent("10% Stop");
    expect(hk10).toHaveTextContent("HK$25,000");
    expect(hk10).toHaveTextContent("(10.0%)");
    expect(hk10).toHaveClass("border-[var(--al-outline)]");

    const summaryStrip = screen.getByTestId("risk-profile-summary-strip");
    expect(summaryStrip).toHaveTextContent("US Max Loss: $250/trade");
    expect(summaryStrip).toHaveTextContent("HKEX Max Loss: HK$2,500/trade");
    expect(summaryStrip).toHaveClass("tabular-nums");
  });

  it("6. applies Desk Persona presets with crisp brushed-gold active tokens, solid focus rings, and live solid emerald Synced badge reset after 2500ms", () => {
    vi.useFakeTimers();
    render(<PersonalRiskDefaultsCard />);

    const balanced = screen.getByTestId("risk-persona-balanced");
    const conservative = screen.getByTestId("risk-persona-conservative");
    const active = screen.getByTestId("risk-persona-active");

    expect(balanced).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(conservative).toHaveClass(
      "border-[var(--al-outline)]",
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );

    // Apply Conservative (0.5% risk · 20% cap)
    fireEvent.click(conservative);
    expect(conservative).toHaveAttribute("aria-pressed", "true");
    expect(conservative).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(readPersonalRiskProfile().defaultRiskPct).toBe(0.5);
    expect(readPersonalRiskProfile().maxSingleNameCapPct).toBe(20);

    const synced = screen.getByTestId("risk-profile-synced-indicator");
    expect(synced).toHaveTextContent("Synced");
    expect(synced).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-700",
      "dark:border-emerald-700",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );
    expect(synced.querySelectorAll("svg")).toHaveLength(1);

    // Apply Active Conviction (1.5% risk · 35% cap)
    fireEvent.click(active);
    expect(active).toHaveAttribute("aria-pressed", "true");
    expect(active).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(readPersonalRiskProfile().defaultRiskPct).toBe(1.5);
    expect(readPersonalRiskProfile().maxSingleNameCapPct).toBe(35);

    // Synced indicator clears cleanly after 2500ms and shows Custom Profile
    act(() => {
      vi.advanceTimersByTime(2600);
    });
    expect(
      screen.queryByTestId("risk-profile-synced-indicator"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("risk-profile-custom-badge")).toHaveTextContent(
      "Custom Profile",
    );
  });

  it("7. supports custom US/HKEX account edits, quick presets, solid gold input focus rings, and Reset Defaults restoration", () => {
    render(<PersonalRiskDefaultsCard />);

    const usInput = screen.getByTestId("risk-profile-us-account");
    const hkInput = screen.getByTestId("risk-profile-hk-account");
    expect(usInput).toHaveClass(
      "focus:border-[var(--al-gold)]",
      "focus:ring-[var(--al-gold)]",
    );
    expect(hkInput).toHaveClass(
      "focus:border-[var(--al-gold)]",
      "focus:ring-[var(--al-gold)]",
    );

    // Custom US & HKEX typed edits
    fireEvent.change(usInput, { target: { value: "80000" } });
    fireEvent.blur(usInput);
    fireEvent.change(hkInput, { target: { value: "600000" } });
    fireEvent.blur(hkInput);

    expect(screen.getByTestId("risk-profile-us-badge")).toHaveTextContent(
      "$80,000",
    );
    expect(screen.getByTestId("risk-profile-hk-badge")).toHaveTextContent(
      "HK$600,000",
    );
    expect(screen.getByTestId("risk-profile-summary-strip")).toHaveTextContent(
      "US Max Loss: $800/trade",
    );
    expect(screen.getByTestId("risk-profile-summary-strip")).toHaveTextContent(
      "HKEX Max Loss: HK$6,000/trade",
    );

    // Quick preset chip & broker change
    const us100k = screen.getByTestId("risk-profile-us-preset-100000");
    fireEvent.click(us100k);
    expect(us100k).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(readPersonalRiskProfile().usAccountUsd).toBe(100_000);

    fireEvent.click(screen.getByTestId("risk-profile-broker-IBKR"));
    expect(readPersonalRiskProfile().preferredBroker).toBe("IBKR");

    // Reset Defaults restores baseline
    const resetBtn = screen.getByTestId("risk-profile-reset-btn");
    expect(resetBtn).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(resetBtn);

    expect(screen.getByTestId("risk-profile-us-badge")).toHaveTextContent(
      "$25,000",
    );
    expect(screen.getByTestId("risk-profile-hk-badge")).toHaveTextContent(
      "HK$250,000",
    );
    expect(readPersonalRiskProfile().preferredBroker).toBe("Futu / Moomoo");
    expect(readPersonalRiskProfile().defaultRiskPct).toBe(1);
    expect(readPersonalRiskProfile().maxSingleNameCapPct).toBe(30);
  });

  it("8. renders solid amber Cap clamped pills in both 5%/8%/10% matrix and interactive Custom Stop % preview with solid focus rings", () => {
    savePersonalRiskProfile({
      usAccountUsd: 50_000,
      hkAccountHkd: 500_000,
      defaultRiskPct: 2,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR",
    });

    render(<PersonalRiskDefaultsCard />);

    // 2% risk & 20% cap at 5% stop -> raw 40% clamped to 20%
    for (const testId of [
      "risk-matrix-us-5-clamped",
      "risk-matrix-hk-5-clamped",
    ]) {
      const badge = screen.getByTestId(testId);
      expect(badge).toHaveTextContent("Cap clamped");
      expect(badge).toHaveClass(
        "border-amber-300",
        "bg-amber-50",
        "text-amber-800",
        "dark:border-amber-700",
        "dark:bg-[#241d0c]",
        "dark:text-amber-200",
      );
    }

    // Quick preset 4% -> clamped in custom preview
    const preset4 = screen.getByTestId("risk-matrix-custom-stop-preset-4");
    fireEvent.click(preset4);
    expect(preset4).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(screen.getByTestId("risk-matrix-custom-us-clamped")).toHaveClass(
      "border-amber-300",
      "dark:border-amber-700",
      "bg-amber-50",
      "dark:bg-[#241d0c]",
    );
    expect(screen.getByTestId("risk-matrix-custom-hk-clamped")).toHaveClass(
      "border-amber-300",
      "dark:border-amber-700",
    );

    // Custom stop 12% -> within cap (2%/12% = 16.7% < 20%)
    const customInput = screen.getByTestId("risk-matrix-custom-stop-input");
    expect(customInput).toHaveClass(
      "placeholder:text-[var(--al-on-surface-muted)]",
      "focus:ring-[var(--al-gold)]",
    );
    fireEvent.change(customInput, { target: { value: "12" } });
    expect(screen.getByTestId("risk-matrix-custom-us")).toHaveTextContent(
      "12% Stop",
    );
    expect(
      screen.queryByTestId("risk-matrix-custom-us-clamped"),
    ).not.toBeInTheDocument();

    // Out-of-range hint + Clear
    fireEvent.change(customInput, { target: { value: "75" } });
    expect(screen.getByTestId("risk-matrix-custom-stop-hint")).toHaveTextContent(
      "Enter a stop width between 1% and 50%",
    );
    const clearBtn = screen.getByTestId("risk-matrix-custom-stop-clear");
    expect(clearBtn).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );
    fireEvent.click(clearBtn);
    expect(
      screen.queryByTestId("risk-matrix-custom-stop-results"),
    ).not.toBeInTheDocument();
  });

  it("9. transitions Drawdown Survival tier pills across solid emerald, brushed gold, and solid amber plus 1R/1.5R/2R recovery toggles", () => {
    render(<PersonalRiskDefaultsCard />);

    const tierBadge = screen.getByTestId("risk-survival-tier");
    expect(tierBadge).toHaveAttribute("data-tier", "resilient");
    expect(tierBadge).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-700",
      "dark:border-emerald-700",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );

    // Switch Recovery R multiple to 1R and verify wins readout updates
    const rr1 = screen.getByTestId("risk-survival-rr-1");
    expect(rr1).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );
    fireEvent.click(rr1);
    expect(rr1).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(screen.getByTestId("risk-survival-wins-10")).toHaveTextContent(
      "Wins @ 1R",
    );

    // 1.5% risk -> Balanced Drawdown (brushed gold)
    fireEvent.click(screen.getByTestId("risk-profile-risk-1.5"));
    expect(tierBadge).toHaveAttribute("data-tier", "balanced");
    expect(tierBadge).toHaveClass(...GOLD_ACTIVE_CLASSES);

    // 2.0% risk -> Elevated Swing (solid amber)
    fireEvent.click(screen.getByTestId("risk-profile-risk-2"));
    expect(tierBadge).toHaveAttribute("data-tier", "elevated");
    expect(tierBadge).toHaveClass(
      "border-amber-300",
      "bg-amber-50",
      "text-amber-800",
      "dark:border-amber-700",
      "dark:bg-[#241d0c]",
      "dark:text-amber-200",
    );
  });

  it("10. renders solid emerald/amber HKEX Board-Lot Cap Check verdicts, filters Fits/Over Cap, and applies 1-click Fit All account sizing", () => {
    render(<PersonalRiskDefaultsCard />);

    // Default HK$250k / 30% cap = HK$75k -> all 4 blue chips fit
    const summary = screen.getByTestId("hkex-lot-check-summary");
    expect(summary).toHaveTextContent("4/4 fit cap");
    expect(summary).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-700",
      "bg-emerald-50",
      "dark:bg-[#0d241b]",
    );
    expect(screen.getByTestId("hkex-lot-verdict-0700.HK")).toHaveClass(
      "border-emerald-300",
      "dark:border-emerald-700",
    );

    // Lower HK account to HK$100k + 20% cap = HK$20k -> 0700.HK (42k) & 0005.HK (28.8k) over cap
    fireEvent.click(screen.getByTestId("risk-profile-hk-preset-100000"));
    fireEvent.click(screen.getByTestId("risk-profile-cap-20"));

    expect(summary).toHaveTextContent("2/4 fit cap");
    expect(summary).toHaveClass(
      "border-amber-300",
      "dark:border-amber-700",
      "bg-amber-50",
      "dark:bg-[#241d0c]",
    );
    expect(screen.getByTestId("hkex-lot-verdict-0700.HK")).toHaveClass(
      "border-amber-300",
      "dark:border-amber-700",
    );

    // Filter to Over Cap only
    const overFilter = screen.getByTestId("hkex-lot-filter-over");
    fireEvent.click(overFilter);
    expect(overFilter).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(screen.getByTestId("hkex-lot-check-0700.HK")).toBeInTheDocument();
    expect(
      screen.queryByTestId("hkex-lot-check-9988.HK"),
    ).not.toBeInTheDocument();

    // 1-click Fit All raises HKEX account to HK$210,000 so all 4 fit 20% cap
    const fitAllBtn = screen.getByTestId("hkex-lot-fit-all-btn");
    expect(fitAllBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );
    fireEvent.click(fitAllBtn);

    expect(readPersonalRiskProfile().hkAccountHkd).toBe(210_000);
    expect(summary).toHaveTextContent("4/4 fit cap");
    expect(summary).toHaveClass("border-emerald-300", "dark:border-emerald-700");
  });

  it("11. toggles Hide $ privacy redaction and Copy Risk Rules solid emerald confirmation without leaking dollar figures", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(<PersonalRiskDefaultsCard />);

    const privacyBtn = screen.getByTestId("risk-profile-privacy-btn");
    const copyBtn = screen.getByTestId("risk-profile-copy-btn");
    expect(privacyBtn).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(copyBtn).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );

    // Enable Hide $
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);
    expect(screen.getByTestId("risk-profile-us-badge")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("risk-profile-hk-badge")).toHaveTextContent(
      "••••",
    );

    // Copy Risk Rules under Hide $
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(copiedMd).toContain("[Hidden]");
    expect(copiedMd).not.toContain("$25,000");
    expect(copiedMd).not.toContain("HK$250,000");
    expect(
      buildRiskRulesMarkdown(readPersonalRiskProfile(), { hideMoney: true }),
    ).toContain("[Hidden]");

    expect(copyBtn).toHaveTextContent("Copied Rules");
    expect(copyBtn).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-700",
      "dark:border-emerald-700",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );
  });

  it("12. passes full rendered DOM solid-craft audit across PersonalRiskDefaultsCard with 0 translucent classes and 0 nested interactive controls", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    savePersonalRiskProfile({
      usAccountUsd: 50_000,
      hkAccountHkd: 100_000,
      defaultRiskPct: 2,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR",
    });

    render(<PersonalRiskDefaultsCard />);

    // Activate custom stop clamped badge, Synced indicator, and Copied Rules pill simultaneously
    fireEvent.click(screen.getByTestId("risk-matrix-custom-stop-preset-4"));
    fireEvent.click(screen.getByTestId("risk-profile-broker-IBKR"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("risk-profile-copy-btn"));
      await Promise.resolve();
    });

    const card = screen.getByTestId("personal-risk-defaults-card");
    assertSolidDomHygiene(card);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — TickerHoverPeek Behavioral & Solid Craft Tests (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — TickerHoverPeek Behavioral & Solid Craft Tests (8 tests)", () => {
  it("13. renders US (NVDA) hover peek card after 250ms delay with solid Light/Dark surface, bullish badge, spot, conviction, Evid %, sanitized thesis & Escape dismissal", () => {
    vi.useFakeTimers();

    render(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        conviction={4.5}
        evidenceScore={0.9}
        spotPrice={196.4}
        changePct={1.6}
        thesis="**Blackwell** rack volume expands 22% QoQ [SOURCE: SEC 10-Q]."
        deskSummary="3 Bull · 1 Hold"
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "NVDA" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });

    // Focusable anchor trigger works cleanly without nested interactive elements
    link.focus();
    expect(document.activeElement).toBe(link);

    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(120);
    });
    const card = screen.getByTestId("ticker-hover-peek");
    expect(card).toHaveAttribute("role", "tooltip");
    expect(card).toHaveAttribute("data-ticker", "NVDA");
    expect(card).toHaveClass(
      "bg-white",
      "dark:bg-[#161e2e]",
      "border-slate-200",
      "dark:border-slate-700",
      "pointer-events-none",
      "print:hidden",
    );
    expect(within(card).getByTestId("ticker-hover-peek-market")).toHaveTextContent(
      "US",
    );
    expect(card).toHaveTextContent("NVIDIA");

    const sig = within(card).getByTestId("ticker-hover-peek-signal");
    expect(sig).toHaveTextContent("BULLISH");
    expect(sig).toHaveClass("border-emerald-300", "dark:border-emerald-800");
    expect(within(card).getByTestId("ticker-hover-peek-spot")).toHaveTextContent(
      "$196.40",
    );
    expect(
      within(card).getByTestId("ticker-hover-peek-conviction"),
    ).toHaveTextContent("4.5/5");
    expect(
      within(card).getByTestId("ticker-hover-peek-evidence"),
    ).toHaveTextContent("Evid 90%");
    expect(within(card).getByTestId("ticker-hover-peek-thesis")).toHaveTextContent(
      "Blackwell rack volume expands 22% QoQ.",
    );
    expect(
      within(card).getByTestId("ticker-hover-peek-desk-summary"),
    ).toHaveTextContent("3 Bull · 1 Hold");
    expect(
      within(card).getByTestId("ticker-hover-peek-footer-hint"),
    ).toHaveTextContent("Open Desk →");

    // Dismisses on Escape
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();
  });

  it("14. renders HKEX (0700.HK) peek with HKEX badge, bilingual Tencent subtitle, HK$ spot, solid amber Gap pill, bearish/muted signal borders & canonical 700.HK store match", () => {
    vi.useFakeTimers();
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 420,
    });
    togglePinnedTicker("700");

    const { rerender } = render(
      <TickerHoverPeek
        ticker="0700.HK"
        signal="BEARISH"
        conviction={3}
        spotPrice={485.6}
        changePct={3.6}
        thesis="WeChat AI ad mix offsets gaming seasonality."
      >
        <a href="/tickers?ticker=0700.HK">0700.HK</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "0700.HK" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    expect(within(card).getByTestId("ticker-hover-peek-market")).toHaveTextContent(
      "HKEX",
    );
    expect(card).toHaveTextContent("Tencent 騰訊");
    expect(within(card).getByTestId("ticker-hover-peek-spot")).toHaveTextContent(
      "HK$485.60",
    );

    const gapPill = within(card).getByTestId("ticker-hover-peek-gap");
    expect(gapPill).toHaveTextContent("Gap +3.6%");
    expect(gapPill).toHaveClass("border-amber-300", "dark:border-amber-800");

    const bearishSig = within(card).getByTestId("ticker-hover-peek-signal");
    expect(bearishSig).toHaveClass("border-rose-300", "dark:border-rose-800");

    // Canonical store match: 700.HK holding & 700 pin appear under 0700.HK
    expect(within(card).getByTestId("hover-peek-in-book")).toHaveTextContent(
      "In Book · 200 sh",
    );
    expect(within(card).getByTestId("hover-peek-pinned")).toHaveTextContent(
      "★ Pinned",
    );

    // Switch signal to NEUTRAL -> solid border-[var(--al-outline)]
    rerender(
      <TickerHoverPeek
        ticker="0700.HK"
        signal="NEUTRAL"
        spotPrice={485.6}
        changePct={3.6}
        thesis="Consolidating above 20d SMA."
      >
        <a href="/tickers?ticker=0700.HK">0700.HK</a>
      </TickerHoverPeek>,
    );
    expect(within(card).getByTestId("ticker-hover-peek-signal")).toHaveClass(
      "border-[var(--al-outline)]",
    );
  });

  it("15. renders solid emerald In Book badge (border-emerald-300 dark:border-emerald-700) with percentage-only gain/loss/flat P&L and solid brushed-gold Alerts & Pinned badges", () => {
    vi.useFakeTimers();
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 25,
      avgCost: 160,
    });
    upsertSingleLevelAlert({
      id: "NVDA:target",
      ticker: "NVDA",
      kind: "target",
      label: "Base Target",
      price: 240,
      direction: "above",
      currencyPrefix: "$",
    });
    togglePinnedTicker("NVDA");

    const { rerender } = render(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={200}
        thesis="Datacenter demand beats consensus."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "NVDA" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const inBook = screen.getByTestId("hover-peek-in-book");
    expect(inBook).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-800",
      "dark:border-emerald-700",
      "dark:bg-[#0f2922]",
      "dark:text-emerald-200",
    );
    expect(inBook).toHaveTextContent("In Book · 25 sh · +25.0%");
    expect(inBook.textContent).not.toContain("$1,000");
    expect(screen.getByTestId("hover-peek-in-book-pnl")).toHaveAttribute(
      "data-tone",
      "gain",
    );

    expect(screen.getByTestId("hover-peek-alerts")).toHaveClass(
      ...GOLD_ACTIVE_CLASSES,
    );
    expect(screen.getByTestId("hover-peek-pinned")).toHaveClass(
      ...GOLD_ACTIVE_CLASSES,
    );

    // Loss tone
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BEARISH"
        spotPrice={144}
        thesis="Testing support."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    expect(screen.getByTestId("hover-peek-in-book-pnl")).toHaveAttribute(
      "data-tone",
      "loss",
    );
    expect(screen.getByTestId("hover-peek-in-book-pnl")).toHaveTextContent(
      "· -10.0%",
    );

    // Flat tone
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="NEUTRAL"
        spotPrice={160}
        thesis="At cost basis."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    expect(screen.getByTestId("hover-peek-in-book-pnl")).toHaveAttribute(
      "data-tone",
      "flat",
    );
    expect(screen.getByTestId("hover-peek-in-book-pnl")).toHaveTextContent(
      "· 0.0%",
    );
  });

  it("16. renders crisp solid Light & Dark borders across all 4 alert status pills (stop_hit rose, target_hit emerald, near_stop amber, near_target brushed gold)", () => {
    vi.useFakeTimers();
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      stopPrice: 185,
      targetPrice: 220,
    });

    const { rerender } = render(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BEARISH"
        spotPrice={184}
        thesis="Stop triggered."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "NVDA" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    // 1. stop_hit -> solid rose
    let status = screen.getByTestId("hover-peek-alert-status");
    expect(status).toHaveAttribute("data-status", "stop_hit");
    expect(status).toHaveTextContent("Stop Hit");
    expect(status).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "text-rose-800",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
      "dark:text-rose-200",
    );
    expect(screen.getByTestId("hover-peek-alerts-levels")).toHaveTextContent(
      "Stop $185.00 · Target $220.00",
    );

    // 2. target_hit -> solid emerald
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={222}
        thesis="Target reached."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    status = screen.getByTestId("hover-peek-alert-status");
    expect(status).toHaveAttribute("data-status", "target_hit");
    expect(status).toHaveTextContent("Target Hit");
    expect(status).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-800",
      "dark:border-emerald-700",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-200",
    );

    // 3. near_stop -> solid amber
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="NEUTRAL"
        spotPrice={188}
        thesis="Approaching hard stop."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    status = screen.getByTestId("hover-peek-alert-status");
    expect(status).toHaveAttribute("data-status", "near_stop");
    expect(status).toHaveTextContent("Near Stop");
    expect(status).toHaveClass(
      "border-amber-300",
      "bg-amber-50",
      "text-amber-800",
      "dark:border-amber-700",
      "dark:bg-[#241d0c]",
      "dark:text-amber-200",
    );

    // 4. near_target -> solid brushed gold
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={216.5}
        thesis="Approaching base target."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    status = screen.getByTestId("hover-peek-alert-status");
    expect(status).toHaveAttribute("data-status", "near_target");
    expect(status).toHaveTextContent("Near Target");
    expect(status).toHaveClass(...GOLD_ACTIVE_CLASSES);
  });

  it("17. renders solid amber/gold private hover-peek-note (border-amber-300 dark:border-amber-700) and updates/removes reactively", () => {
    vi.useFakeTimers();
    saveTickerNote("700", "Add 1 board lot on pullback toward HK$465.");

    render(
      <TickerHoverPeek
        ticker="0700.HK"
        signal="BULLISH"
        spotPrice={485.6}
        thesis="Video Accounts monetization lifts gross margin."
      >
        <a href="/tickers?ticker=0700.HK">0700.HK</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "0700.HK" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const noteEl = screen.getByTestId("hover-peek-note");
    expect(noteEl).toHaveTextContent(
      "My note: Add 1 board lot on pullback toward HK$465.",
    );
    expect(noteEl).toHaveClass(
      "border-amber-300",
      "bg-[#fef9eb]",
      "dark:border-amber-700",
      "dark:bg-[#241d0c]",
    );

    act(() => {
      saveTickerNote("0700.HK", "Trim half above HK$520.");
    });
    expect(screen.getByTestId("hover-peek-note")).toHaveTextContent(
      "My note: Trim half above HK$520.",
    );

    act(() => {
      removeTickerNote("0700.HK");
    });
    expect(screen.queryByTestId("hover-peek-note")).not.toBeInTheDocument();
  });

  it("18. clamps viewport coordinates & flips above when overflowing, cancels on early mouseLeave/click/scroll, and suppresses on coarse pointer", () => {
    // Pure position helper checks
    const clampedRight = computeHoverPeekPosition(
      { top: 100, bottom: 130, left: 1200, width: 60 },
      1280,
      800,
    );
    expect(clampedRight.left).toBe(1280 - 320 - 12);
    expect(clampedRight.placement).toBe("below");

    const flippedAbove = computeHoverPeekPosition(
      { top: 720, bottom: 750, left: 40, width: 60 },
      1280,
      800,
    );
    expect(flippedAbove.placement).toBe("above");
    expect(flippedAbove.top).toBeLessThan(720);

    vi.useFakeTimers();
    const { rerender } = render(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={196.4}
        thesis="Holds above 20d SMA."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "NVDA" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });

    // Early mouseLeave cancels timer
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(100);
    });
    fireEvent.mouseLeave(link);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();

    // Open then dismiss on scroll
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(screen.getByTestId("ticker-hover-peek")).toBeInTheDocument();
    fireEvent.scroll(window);
    expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();

    // Coarse pointer touch device suppresses hover peek completely
    mockCoarsePointer(true);
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={196.4}
        thesis="Holds above 20d SMA."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    fireEvent.mouseEnter(screen.getByRole("link", { name: "NVDA" }));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();
  });

  it("19. sanitizes metadata/citation leaks in thesis & deskSummary and renders passthrough children untouched when disabled or lacking peek data", () => {
    expect(
      sanitizePeekThesis(
        "**Ticker:** NVDA — Check [SEC 10-Q](https://sec.gov/10q) margin expansion [SOURCE: Filing #2].",
      ),
    ).toBe("Check SEC 10-Q margin expansion.");
    expect(sanitizePeekThesis("Verdict: BUY")).toBe("");
    expect(normalizeEvidencePct(0.876)).toBe(88);
    expect(normalizeEvidencePct(92)).toBe(92);
    expect(normalizeEvidencePct(-1)).toBeNull();

    // Disabled passthrough renders bare child with zero wrapper
    const { container, rerender } = render(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={196.4}
        disabled
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    expect(container.firstElementChild?.tagName).toBe("A");

    // Missing signal/thesis/spot passthrough renders bare child
    rerender(
      <TickerHoverPeek ticker="NVDA">
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    expect(container.firstElementChild?.tagName).toBe("A");
  });

  it("20. passes full rendered DOM solid-craft audit across populated US (NVDA) & HKEX (0700.HK) TickerHoverPeek cards with 0 translucent classes and 0 nested interactive controls", () => {
    vi.useFakeTimers();
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 30,
      avgCost: 170,
    });
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 190,
      stopPrice: 185,
      targetPrice: 220,
    });
    togglePinnedTicker("NVDA");
    saveTickerNote("NVDA", "Hold above $185 stop through earnings.");

    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 420,
    });
    armTickerPlanAlerts({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 470,
      stopPrice: 460,
      targetPrice: 520,
    });
    togglePinnedTicker("0700.HK");
    saveTickerNote("0700.HK", "Tencent 騰訊 buyback floor HK$460.");

    const { container, rerender } = render(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        conviction={5}
        evidenceScore={0.94}
        spotPrice={188}
        changePct={-3.4}
        thesis="Blackwell ramp offsets near-term margin transition."
        deskSummary="3 Bull · 1 Bear"
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const nvdaLink = screen.getByRole("link", { name: "NVDA" });
    mockElementRect(nvdaLink.parentElement!, { top: 120, bottom: 152, left: 100 });
    fireEvent.mouseEnter(nvdaLink);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    assertSolidDomHygiene(container);
    assertSolidDomHygiene(screen.getByTestId("ticker-hover-peek"));

    // Switch to HKEX 0700.HK with stop_hit / target_hit solid states
    rerender(
      <TickerHoverPeek
        ticker="0700.HK"
        signal="BULLISH"
        conviction={4}
        evidenceScore={0.86}
        spotPrice={524}
        changePct={4.2}
        thesis="WeChat AI ad conversion accelerates gross margin."
        deskSummary="4 Bull · 0 Bear"
      >
        <a href="/tickers?ticker=0700.HK">0700.HK</a>
      </TickerHoverPeek>,
    );

    assertSolidDomHygiene(container);
    const hkPeek = screen.getByTestId("ticker-hover-peek");
    expect(hkPeek).toHaveAttribute("data-ticker", "0700.HK");
    expect(within(hkPeek).getByTestId("hover-peek-alert-status")).toHaveAttribute(
      "data-status",
      "target_hit",
    );
    assertSolidDomHygiene(hkPeek);
  });
});
