/**
 * Cycle 228 — Track 228B (`314th` Vitest Suite, EXACTLY `20` tests):
 * Solid Museum-Editorial Craft, `tabular-nums`, Mobile Wrap Safety & Behavioral
 * RTL Verification for `PipelineTopology` (`PipelineTopology.tsx`) and
 * `OutcomeStreakRibbon` (`PerformanceCharts.tsx`).
 *
 * - Block 1 (4 static hygiene tests):
 *   1. Full 9-layer CI Hygiene Fortress across `PipelineTopology.tsx` & `PerformanceCharts.tsx`
 *      (`0` `color-mix(`, `.al-glass`, `backdrop-blur`, `/10|/15|/20`, `dark:bg-*-950/`,
 *      non-scrim translucent `bg-<color>/[3-9][05]`, `ring-foreground/\d+`, semantic translucent
 *      `bg-(background|muted|card|popover|secondary|accent|primary|destructive|input)/\d+`,
 *      plus `0` translucent `rgba(` shadow glow in `PipelineTopology.tsx` and `0` translucent
 *      `border-emerald-500/35` / `border-rose-500/35` / `focus-visible:ring-<token>/55` in `OutcomeStreakRibbon`).
 *   2. `0` `setState` in `useEffect` across both source files (`0` `useEffect` in
 *      `PipelineTopology.tsx` & `OutcomeStreakRibbon`).
 *   3. `0` private host paths, `0` personal handles, and `0` duplicate checkmarks across
 *      both components and this suite.
 *   4. Crisp solid Light/Dark editorial tokens (`ring-1 ring-[var(--al-gold)]`,
 *      `border-emerald-300 dark:border-emerald-800`, `border-rose-300 dark:border-rose-800`,
 *      `focus-visible:ring-[var(--al-gold)]`), `tabular-nums`, and `min-w-0 max-w-full`.
 *
 * - Block 2 (8 behavioral RTL tests on `PipelineTopology` & `summarizePipelineTopology`):
 *   5. `pending`, `running`, `completed`, & `failed` states with crisp solid Light/Dark craft.
 *   6. Per-stage `tabular-nums` duration formatting via `formatDuration` & invalid-value filtering.
 *   7. Compact mode (`p-3`, `min-h-24`) omitting stage outputs while preserving durations & aria-labels.
 *   8. Duplicate-node last-write-wins collapse in helper & rendered DOM.
 *   9. Unknown stage IDs ignored cleanly without skewing counts or percentages.
 *  10. Running, failed, combined running+failed, in-progress, and complete summary labels & tones.
 *  11. Mobile `390×844` wrap safety (`min-w-0 max-w-full`, `flex-wrap`, `break-words`).
 *  12. Full 9-layer DOM audit & `0` nested interactives across all lifecycle states.
 *
 * - Block 3 (8 behavioral RTL tests on `OutcomeStreakRibbon`):
 *  13. Win (`Hit`) & loss (`Miss`) streak chips, unscored fallback, activeFilterLabel, & tally.
 *  14. Interactive outcome filter chips (`All` / `Hits` / `Misses` / `Pending`), audio, & auto-fallback.
 *  15. Live ticker search (US + HKEX shorthand without `007`->`0700.HK` false match), Clear & Escape.
 *  16. US (`NVDA`) & HKEX (`0700.HK`) outcome pills, `/signals/[id]` links vs non-link spans, & hover/focus.
 *  17. 1-click `Copy Streak` Markdown export, solid emerald single-SVG confirmation, `2000ms` reset & unmount cleanup.
 *  18. Graceful empty fallback (with/without `activeFilterLabel`) & `maxItems` truncation indicator.
 *  19. Mobile `390×844` vertical stacking, full-width search, & `al-print-hide print:hidden`.
 *  20. Full 9-layer DOM audit across all interactive states (`0` translucent washes, `0` nested interactives).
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
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  PipelineTopology,
  summarizePipelineTopology,
  type TopologyNodeState,
} from "@/components/PipelineTopology";
import {
  buildOutcomeStreakMarkdown,
  OutcomeStreakRibbon,
} from "@/components/PerformanceCharts";
import type { PerformanceCall } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { PIPELINE_STAGES, formatDuration } from "@/lib/pipeline-progress";
import * as tearSheet from "@/lib/tear-sheet";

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

// ── Static 9-Layer CI Hygiene Fortress Constants & Helpers ───────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const PIPELINE_TOPOLOGY_FILE = path.join(
  SRC_ROOT,
  "components",
  "PipelineTopology.tsx",
);
const PERFORMANCE_CHARTS_FILE = path.join(
  SRC_ROOT,
  "components",
  "PerformanceCharts.tsx",
);
const SELF_SUITE_FILE = path.join(
  SRC_ROOT,
  "tests",
  "pipeline-topology-and-streak-craft.test.tsx",
);

const OWNED_COMPONENT_FILES = [
  PIPELINE_TOPOLOGY_FILE,
  PERFORMANCE_CHARTS_FILE,
] as const;

// 9 Permanent CI Hygiene Fortress Patterns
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
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const STREAK_TRANSLUCENT_BORDER_RING_RE =
  /\b(?:border-emerald-500\/35|border-rose-500\/35|focus-visible:ring-[^\s"'`]+\/55)\b/;
const TRANSLUCENT_RGBA_SHADOW_RE = /shadow-\[[^\]]*rgba\(/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECKMARK_GLYPH = "\u2713";
const DOUBLE_CHECK = [CHECKMARK_GLYPH, CHECKMARK_GLYPH].join("");

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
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

function assertDomNineLayerClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(SLASH_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(TRANSLUCENT_RGBA_SHADOW_RE);
  }
}

// ── Shared Fixtures ──────────────────────────────────────────────────────────

function allCompletedStates(): TopologyNodeState[] {
  return PIPELINE_STAGES.map((stage) => ({
    node: stage.id,
    status: "completed",
  }));
}

function makeCall(overrides: Partial<PerformanceCall> = {}): PerformanceCall {
  return {
    id: 1,
    source: "house",
    ticker: "NVDA",
    agent_name: null,
    direction: "BULLISH",
    conviction: 4,
    change_pct: 4.6,
    excess_return_pct: 2.2,
    correct: true,
    created_at: "2026-12-21",
    signal_card_id: 401,
    market: "us",
    ...overrides,
  };
}

const MIXED_STREAK_CALLS: PerformanceCall[] = [
  makeCall({
    id: 104,
    ticker: "AAPL",
    direction: "BUY",
    change_pct: null,
    correct: null,
    signal_card_id: 504,
    created_at: "2026-12-24",
    market: "us",
  }),
  makeCall({
    id: 103,
    ticker: "NVDA",
    direction: "BULLISH",
    change_pct: 4.6,
    correct: true,
    signal_card_id: 503,
    created_at: "2026-12-23",
    market: "us",
  }),
  makeCall({
    id: 102,
    ticker: "MSFT",
    direction: "BUY",
    change_pct: 2.3,
    correct: true,
    signal_card_id: 502,
    created_at: "2026-12-22",
    market: "us",
  }),
  makeCall({
    id: 101,
    ticker: "0700.HK",
    direction: "BEARISH",
    change_pct: 1.9,
    correct: false,
    signal_card_id: null,
    created_at: "2026-12-21",
    market: "hk",
  }),
];

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static 9-Layer CI Hygiene Fortress & Solid Token Audit (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — 9-Layer CI Hygiene Fortress & solid editorial tokens (4 tests)", () => {
  it("1. enforces all 9 CI Hygiene Fortress layers and zero translucent border/ring/shadow washes across PipelineTopology.tsx & OutcomeStreakRibbon (PerformanceCharts.tsx)", () => {
    // Non-vacuous positive & negative fixtures
    const cmWord = ["color", "mix"].join("-");
    expect(COLOR_MIX_RE.test(`${cmWord}(in srgb, white 40%, transparent)`)).toBe(
      true,
    );
    expect(AL_GLASS_RE.test(`panel ${["al", "glass"].join("-")}`)).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(
      true,
    );
    expect(BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(4px)`)).toBe(
      true,
    );
    expect(SLASH_10_15_20_RE.test(" border-current/20")).toBe(true);
    expect(SLASH_10_15_20_RE.test(" border-current/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-emerald-950/60")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-1 ring-foreground/10")).toBe(
      true,
    );
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-background/50")).toBe(true);
    expect(
      STREAK_TRANSLUCENT_BORDER_RING_RE.test("border-emerald-500/35"),
    ).toBe(true);
    expect(
      STREAK_TRANSLUCENT_BORDER_RING_RE.test("focus-visible:ring-[var(--al-gold)]/55"),
    ).toBe(true);
    expect(
      TRANSLUCENT_RGBA_SHADOW_RE.test("shadow-[0_0_0_1px_rgba(184,134,11,0.18)]"),
    ).toBe(true);

    expect(scanFilesLineByLine(OWNED_COMPONENT_FILES, COLOR_MIX_RE)).toEqual([]);
    expect(scanFilesLineByLine(OWNED_COMPONENT_FILES, AL_GLASS_RE)).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_FILES, BACKDROP_BLUR_RE),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_FILES, BACKDROP_FILTER_RE),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_FILES, SLASH_10_15_20_RE),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_FILES, DARK_950_TRANSLUCENT_RE),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_FILES, NON_SCRIM_TRANSLUCENT_BG_RE),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_FILES, RING_FOREGROUND_ALPHA_RE),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_FILES, SEMANTIC_TRANSLUCENT_BG_RE),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(
        OWNED_COMPONENT_FILES,
        STREAK_TRANSLUCENT_BORDER_RING_RE,
      ),
    ).toEqual([]);
    expect(
      scanFilesLineByLine([PIPELINE_TOPOLOGY_FILE], TRANSLUCENT_RGBA_SHADOW_RE),
    ).toEqual([]);
  });

  it("2. enforces zero setState inside useEffect across PipelineTopology.tsx and PerformanceCharts.tsx (0 useEffect inside PipelineTopology & OutcomeStreakRibbon)", () => {
    const badEffect = extractUseEffectBodies(
      "React.useEffect(() => { setFilter('hit'); }, []);",
    );
    expect(badEffect).toHaveLength(1);
    expect(badEffect[0]).toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);

    const topologyCode = stripCommentsPreserveLines(
      fs.readFileSync(PIPELINE_TOPOLOGY_FILE, "utf8"),
    );
    expect(topologyCode).not.toMatch(/\buseEffect\s*\(/);

    const perfCode = stripCommentsPreserveLines(
      fs.readFileSync(PERFORMANCE_CHARTS_FILE, "utf8"),
    );
    const ribbonStart = perfCode.indexOf("export function OutcomeStreakRibbon(");
    expect(ribbonStart).toBeGreaterThan(-1);
    expect(perfCode.slice(ribbonStart)).not.toMatch(/\buseEffect\s*\(/);

    const perfEffects = extractUseEffectBodies(perfCode);
    for (const body of perfEffects) {
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  it("3. enforces zero private host paths, personal handles, and duplicate checkmarks across both components and this suite", () => {
    expect(`prefix ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`bad ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [...OWNED_COMPONENT_FILES, SELF_SUITE_FILE]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${base} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${base} duplicate checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });

  it("4. enforces solid Light/Dark editorial tokens, tabular-nums, and min-w-0 max-w-full across PipelineTopology.tsx & OutcomeStreakRibbon", () => {
    const topologySrc = fs.readFileSync(PIPELINE_TOPOLOGY_FILE, "utf8");
    const perfSrc = fs.readFileSync(PERFORMANCE_CHARTS_FILE, "utf8");
    const ribbonSrc = perfSrc.slice(
      perfSrc.indexOf("export function OutcomeStreakRibbon("),
    );

    expect(topologySrc).toContain("ring-1 ring-[var(--al-gold)]");
    expect(topologySrc).toContain("border-emerald-300 dark:border-emerald-800");
    expect(topologySrc).toContain("border-rose-300 dark:border-rose-800");
    expect(topologySrc).toContain("dark:border-slate-700");
    expect(topologySrc).toContain("bg-white");
    expect(topologySrc).toContain("dark:bg-[#161e2e]");
    expect(topologySrc).toContain("tabular-nums");
    expect(topologySrc).toContain("min-w-0 max-w-full");

    expect(ribbonSrc).toContain("border-emerald-300 dark:border-emerald-800");
    expect(ribbonSrc).toContain("border-rose-300 dark:border-rose-800");
    expect(ribbonSrc).toContain("bg-[#fef9eb]");
    expect(ribbonSrc).toContain("dark:bg-[#241d0c]");
    expect(ribbonSrc).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(ribbonSrc).toContain("tabular-nums");
    expect(ribbonSrc).toContain("min-w-0 max-w-full");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral RTL Verification on PipelineTopology (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — PipelineTopology & summarizePipelineTopology behavioral craft (8 tests)", () => {
  it("5. renders pending, running, completed, and failed stage cards with crisp solid Light/Dark editorial classes and zero rgba shadow", () => {
    const { container } = render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "running" },
          { node: "reflect", status: "failed" },
          { node: "analyze", status: "pending" },
        ]}
      />,
    );

    const completedCard = screen.getByTestId("topology-stage-fetch");
    expect(completedCard).toHaveAttribute("data-status", "completed");
    expect(completedCard.className).toContain("bg-emerald-50");
    expect(completedCard.className).toContain("dark:border-emerald-800");
    expect(completedCard.className).toContain("dark:bg-[#0f2922]");
    expect(
      screen.getByTestId("topology-stage-output-fetch").className,
    ).toContain("border-emerald-300 dark:border-emerald-800");

    const runningCard = screen.getByTestId("topology-stage-summarize");
    expect(runningCard).toHaveAttribute("data-status", "running");
    expect(runningCard.className).toContain("ring-1");
    expect(runningCard.className).toContain("ring-[var(--al-gold)]");
    expect(runningCard.className).toContain("bg-[#fef9eb]");
    expect(runningCard.className).toContain("dark:bg-[#241d0c]");
    expect(runningCard.className).not.toContain("rgba(");
    expect(
      screen.getByTestId("topology-stage-output-summarize").className,
    ).toContain("border-[var(--al-gold)]");

    const failedCard = screen.getByTestId("topology-stage-reflect");
    expect(failedCard).toHaveAttribute("data-status", "failed");
    expect(failedCard.className).toContain("bg-rose-50");
    expect(failedCard.className).toContain("dark:border-rose-800");
    expect(failedCard.className).toContain("dark:bg-[#2c1419]");
    expect(
      screen.getByTestId("topology-stage-output-reflect").className,
    ).toContain("border-rose-300 dark:border-rose-800");

    const pendingCard = screen.getByTestId("topology-stage-analyze");
    expect(pendingCard).toHaveAttribute("data-status", "pending");
    expect(pendingCard.className).toContain("bg-slate-50");
    expect(pendingCard.className).toContain("dark:border-slate-700");
    expect(pendingCard.className).toContain("dark:bg-[#0f172a]");

    assertDomNineLayerClean(container);
  });

  it("6. renders crisp tabular-nums per-stage duration badges with solid status-matched borders and filters invalid durations", () => {
    const { container } = render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "running" },
          { node: "reflect", status: "failed" },
          { node: "analyze", status: "pending" },
        ]}
        durationsByNode={{
          fetch: 1.6,
          summarize: 48,
          reflect: 135,
          analyze: 0,
          validate: -5,
          score: null,
          save: Number.NaN,
        }}
      />,
    );

    const fetchDur = screen.getByTestId("topology-stage-duration-fetch");
    expect(fetchDur).toHaveTextContent(formatDuration(1.6));
    expect(fetchDur.className).toContain("tabular-nums");
    expect(fetchDur.className).toContain("min-w-0");
    expect(fetchDur.className).toContain("max-w-full");
    expect(fetchDur.className).toContain("border-emerald-300");
    expect(fetchDur.className).toContain("dark:border-emerald-800");

    const sumDur = screen.getByTestId("topology-stage-duration-summarize");
    expect(sumDur).toHaveTextContent(formatDuration(48));
    expect(sumDur.className).toContain("border-[var(--al-gold)]");

    const refDur = screen.getByTestId("topology-stage-duration-reflect");
    expect(refDur).toHaveTextContent(formatDuration(135));
    expect(refDur.className).toContain("border-rose-300");
    expect(refDur.className).toContain("dark:border-rose-800");

    expect(screen.queryByTestId("topology-stage-duration-analyze")).toBeNull();
    expect(screen.queryByTestId("topology-stage-duration-validate")).toBeNull();
    expect(screen.queryByTestId("topology-stage-duration-score")).toBeNull();
    expect(screen.queryByTestId("topology-stage-duration-save")).toBeNull();

    assertDomNineLayerClean(container);
  });

  it("7. renders compact mode with p-3 / min-h-24, omitting verbose output boxes while keeping descriptions, aria-labels, and durations", () => {
    const { container } = render(
      <PipelineTopology
        compact
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "running" },
        ]}
        durationsByNode={{ fetch: 22 }}
      />,
    );

    const root = screen.getByTestId("pipeline-topology");
    expect(root.className).toContain("p-3");
    expect(root.className).toContain("space-y-3");

    const orderedList = root.querySelector("ol");
    expect(orderedList?.className).toContain("sm:grid-cols-2");
    expect(orderedList?.className).toContain("xl:grid-cols-7");

    for (const stage of PIPELINE_STAGES) {
      const card = screen.getByTestId(`topology-stage-${stage.id}`);
      expect(card.className).toContain("min-h-24");
      expect(card).toHaveAttribute(
        "aria-label",
        expect.stringContaining(stage.label),
      );
      expect(
        screen.getByTestId(`topology-stage-desc-${stage.id}`),
      ).toHaveTextContent(stage.description);
      expect(
        screen.queryByTestId(`topology-stage-output-${stage.id}`),
      ).toBeNull();
    }

    const fetchCard = screen.getByTestId("topology-stage-fetch");
    expect(
      within(fetchCard).getByTestId("topology-stage-duration-fetch"),
    ).toHaveTextContent(formatDuration(22));

    assertDomNineLayerClean(container);
  });

  it("8. collapses duplicate stage entries with last-write-wins semantics in summarizePipelineTopology and rendered DOM", () => {
    const duplicateStates: TopologyNodeState[] = [
      { node: "fetch", status: "running" },
      { node: "fetch", status: "failed" },
      { node: "fetch", status: "completed" },
      { node: "summarize", status: "completed" },
      { node: "summarize", status: "running" },
    ];

    const summary = summarizePipelineTopology(duplicateStates);
    expect(summary).toEqual({
      totalStages: 7,
      completedCount: 1,
      runningCount: 1,
      failedCount: 0,
      runningStageLabel: "Signal extraction",
      failedStageLabel: null,
      pct: 20,
    });

    render(<PipelineTopology states={duplicateStates} />);

    expect(screen.getByTestId("topology-stage-fetch")).toHaveAttribute(
      "data-status",
      "completed",
    );
    expect(screen.getByTestId("topology-stage-summarize")).toHaveAttribute(
      "data-status",
      "running",
    );
    expect(screen.getByTestId("pipeline-topology-summary")).toHaveAttribute(
      "aria-valuenow",
      "20",
    );
    expect(screen.getByTestId("pipeline-topology-summary")).toHaveTextContent(
      "1/7 stages completed",
    );
  });

  it("9. ignores unknown stage IDs cleanly so phantom nodes never skew summary counts, labels, or percentages", () => {
    const withUnknowns: TopologyNodeState[] = [
      { node: "ghost_intake", status: "completed" },
      { node: "shadow_agent", status: "running" },
      { node: "mystery_fail", status: "failed" },
      { node: "fetch", status: "completed" },
      { node: "summarize", status: "completed" },
    ];

    expect(summarizePipelineTopology(withUnknowns)).toEqual({
      totalStages: 7,
      completedCount: 2,
      runningCount: 0,
      failedCount: 0,
      runningStageLabel: null,
      failedStageLabel: null,
      pct: 29,
    });

    render(<PipelineTopology states={withUnknowns} />);

    const summary = screen.getByTestId("pipeline-topology-summary");
    expect(summary).toHaveAttribute("aria-valuenow", "29");
    expect(summary).toHaveAttribute("data-tone", "gold");
    expect(summary).toHaveTextContent("2/7 stages completed");
    expect(
      screen.getByTestId("pipeline-topology-summary-status"),
    ).toHaveTextContent("In progress");
    expect(screen.queryByTestId("topology-stage-ghost_intake")).toBeNull();
  });

  it("10. updates summary status pill labels, tones, and progress fill accurately across running, failed, combined, and complete states", () => {
    const { rerender } = render(<PipelineTopology states={[]} />);

    const summary = screen.getByTestId("pipeline-topology-summary");
    const statusPill = screen.getByTestId("pipeline-topology-summary-status");
    const pctEl = screen.getByTestId("pipeline-topology-summary-pct");
    expect(statusPill).toHaveTextContent("Awaiting start");
    expect(statusPill).toHaveAttribute("data-status", "pending");
    expect(pctEl).toHaveTextContent("0%");
    expect(pctEl.className).toContain("tabular-nums");

    rerender(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "analyze", status: "running" },
        ]}
      />,
    );
    expect(summary).toHaveAttribute("data-tone", "gold");
    expect(statusPill).toHaveAttribute("data-status", "running");
    expect(statusPill).toHaveTextContent("Running: Analyst reasoning");
    expect(statusPill.className).toContain("ring-1");
    expect(statusPill.className).toContain("ring-[var(--al-gold)]");

    rerender(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "validate", status: "failed" },
        ]}
      />,
    );
    expect(summary).toHaveAttribute("data-tone", "rose");
    expect(statusPill).toHaveAttribute("data-status", "failed");
    expect(statusPill).toHaveTextContent("Failed: Claim validation");

    rerender(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "running" },
          { node: "score", status: "failed" },
        ]}
      />,
    );
    expect(summary).toHaveAttribute("data-tone", "rose");
    expect(statusPill).toHaveAttribute("data-status", "failed");
    expect(statusPill).toHaveTextContent(
      "Running: Signal extraction · Failed: Trust scoring",
    );

    rerender(<PipelineTopology states={allCompletedStates()} />);
    expect(summary).toHaveAttribute("data-tone", "emerald");
    expect(summary).toHaveAttribute("aria-valuenow", "100");
    expect(statusPill).toHaveAttribute("data-status", "completed");
    expect(statusPill).toHaveTextContent("Pipeline complete");
    expect(pctEl).toHaveTextContent("100%");
  });

  it("11. enforces mobile 390×844 wrap safety (min-w-0, max-w-full, flex-wrap, break-words, truncate) across PipelineTopology", () => {
    render(
      <PipelineTopology
        states={[
          { node: "fetch", status: "completed" },
          { node: "summarize", status: "running" },
          { node: "reflect", status: "failed" },
        ]}
        durationsByNode={{ fetch: 14, summarize: 62 }}
      />,
    );

    const root = screen.getByTestId("pipeline-topology");
    expect(root.className).toContain("min-w-0");
    expect(root.className).toContain("max-w-full");

    const summary = screen.getByTestId("pipeline-topology-summary");
    expect(summary.className).toContain("min-w-0");
    expect(summary.className).toContain("max-w-full");

    const statusPill = screen.getByTestId("pipeline-topology-summary-status");
    expect(statusPill.className).toContain("min-w-0");
    expect(statusPill.className).toContain("max-w-full");
    expect(statusPill.querySelector("span")?.className).toContain("truncate");

    const ol = root.querySelector("ol");
    expect(ol?.className).toContain("min-w-0");
    expect(ol?.className).toContain("max-w-full");

    for (const stage of PIPELINE_STAGES) {
      const card = screen.getByTestId(`topology-stage-${stage.id}`);
      const desc = screen.getByTestId(`topology-stage-desc-${stage.id}`);
      const output = screen.getByTestId(`topology-stage-output-${stage.id}`);
      expect(card.className).toContain("min-w-0");
      expect(card.className).toContain("max-w-full");
      expect(desc.className).toContain("min-w-0");
      expect(desc.className).toContain("max-w-full");
      expect(desc.className).toContain("break-words");
      expect(output.className).toContain("min-w-0");
      expect(output.className).toContain("max-w-full");
      expect(output.className).toContain("break-words");
    }
  });

  it("12. passes full 9-layer DOM hygiene audit with zero translucent washes and zero nested interactives across all lifecycle renders", () => {
    const scenarios: TopologyNodeState[][] = [
      [],
      [
        { node: "fetch", status: "completed" },
        { node: "summarize", status: "running" },
        { node: "reflect", status: "failed" },
      ],
      allCompletedStates(),
    ];

    for (const states of scenarios) {
      const { container, unmount } = render(
        <PipelineTopology
          states={states}
          durationsByNode={{ fetch: 11, summarize: 74, reflect: 33 }}
        />,
      );
      assertDomNineLayerClean(container);
      unmount();
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Behavioral RTL Verification on OutcomeStreakRibbon (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — OutcomeStreakRibbon behavioral craft, filters, search & copy (8 tests)", () => {
  it("13. renders win (Hit) & loss (Miss) streak chips, unscored fallback, brushed-gold activeFilterLabel, and tabular-nums tally", () => {
    const { rerender, container } = render(
      <OutcomeStreakRibbon
        calls={MIXED_STREAK_CALLS}
        activeFilterLabel="Core Desk"
      />,
    );

    const hitBadge = screen.getByTestId("current-streak-badge");
    expect(hitBadge).toHaveTextContent("2 Hit streak");
    expect(hitBadge.className).toContain("border-emerald-300");
    expect(hitBadge.className).toContain("dark:border-emerald-800");

    const filterBadge = screen.getByTestId("streak-filter-badge");
    expect(filterBadge).toHaveTextContent("Core Desk");
    expect(filterBadge.className).toContain("border-[var(--al-gold)]");
    expect(filterBadge.className).toContain("bg-[#fef9eb]");
    expect(filterBadge.className).toContain("dark:bg-[#241d0c]");

    const tally = screen.getByTestId("streak-tally");
    expect(tally.className).toContain("tabular-nums");
    expect(tally).toHaveTextContent("2 Hit");
    expect(tally).toHaveTextContent("1 Miss");
    expect(tally).toHaveTextContent("1 Pending");

    // Loss streak chip
    rerender(
      <OutcomeStreakRibbon
        calls={[
          makeCall({ id: 1, ticker: "0700.HK", correct: false, change_pct: -2.4 }),
          makeCall({ id: 2, ticker: "NVDA", correct: false, change_pct: -1.8 }),
          makeCall({ id: 3, ticker: "MSFT", correct: true, change_pct: 3.1 }),
        ]}
      />,
    );
    const missBadge = screen.getByTestId("current-streak-badge");
    expect(missBadge).toHaveTextContent("2 Miss streak");
    expect(missBadge.className).toContain("border-rose-300");
    expect(missBadge.className).toContain("dark:border-rose-800");

    // Unscored / pending-only fallback
    rerender(
      <OutcomeStreakRibbon
        calls={[
          makeCall({ id: 9, ticker: "AAPL", correct: null, change_pct: null }),
        ]}
      />,
    );
    expect(screen.getByTestId("current-streak-badge")).toHaveTextContent(
      "No scored streak yet",
    );

    assertDomNineLayerClean(container);
  });

  it("14. filters calls via All / Hits (Correct) / Misses (Missed) / Pending chips with audio tick and auto-fallbacks when prop drops bucket", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { rerender } = render(
      <OutcomeStreakRibbon calls={MIXED_STREAK_CALLS} />,
    );

    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(screen.getByTestId("streak-filter-all")).toHaveTextContent("All (4)");
    expect(screen.getByTestId("streak-filter-hit")).toHaveTextContent(
      "Hits (2)",
    );
    expect(screen.getByTestId("streak-filter-miss")).toHaveTextContent(
      "Misses (1)",
    );
    expect(screen.getByTestId("streak-filter-pending")).toHaveTextContent(
      "Pending (1)",
    );

    // Select Hits (correct)
    fireEvent.click(screen.getByTestId("streak-filter-hit"));
    expect(screen.getByTestId("streak-filter-hit")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getAllByRole("listitem").map((el) => el.textContent)).toEqual(
      ["NVDA", "MSFT"],
    );
    expect(screen.getByTestId("streak-hover-readout")).toHaveTextContent(
      "Showing 2 hit calls of 4 · Hover to inspect",
    );

    // Select Misses (missed)
    fireEvent.click(screen.getByTestId("streak-filter-miss"));
    expect(screen.getAllByRole("listitem").map((el) => el.textContent)).toEqual(
      ["0700.HK"],
    );
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Parent updates calls to drop Misses -> auto-fallback to All & Misses disabled
    rerender(
      <OutcomeStreakRibbon
        calls={[
          makeCall({ id: 201, ticker: "NVDA", correct: true }),
          makeCall({ id: 202, ticker: "AAPL", correct: null, change_pct: null }),
        ]}
      />,
    );
    expect(screen.getByTestId("streak-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("streak-filter-miss")).toBeDisabled();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("15. supports live ticker search (US & HKEX shorthand without 007 false match), Clear button, Escape key, and Reset Filters", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<OutcomeStreakRibbon calls={MIXED_STREAK_CALLS} />);

    const searchInput = screen.getByTestId("streak-ticker-search-input");
    expect(searchInput.className).toContain("focus-visible:ring-[var(--al-gold)]");

    // HKEX shorthand "700" resolves to 0700.HK
    fireEvent.change(searchInput, { target: { value: "700" } });
    expect(screen.getAllByRole("listitem").map((el) => el.textContent)).toEqual(
      ["0700.HK"],
    );

    // "007" must NOT false-match 0700.HK -> shows graceful empty search state + Reset Filters
    fireEvent.change(searchInput, { target: { value: "007" } });
    expect(screen.getByTestId("streak-search-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("streak-copy-btn")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("streak-search-reset-btn"));
    expect(searchInput).toHaveValue("");
    expect(screen.getAllByRole("listitem")).toHaveLength(4);

    // Search US ticker then clear via Clear button
    fireEvent.change(searchInput, { target: { value: "nvda" } });
    expect(screen.getAllByRole("listitem").map((el) => el.textContent)).toEqual(
      ["NVDA"],
    );
    fireEvent.click(screen.getByTestId("streak-ticker-search-clear"));
    expect(searchInput).toHaveValue("");
    expect(screen.getAllByRole("listitem")).toHaveLength(4);

    // Search then clear via Escape key
    fireEvent.change(searchInput, { target: { value: "MSFT" } });
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    fireEvent.keyDown(searchInput, { key: "Escape" });
    expect(searchInput).toHaveValue("");
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("16. renders US (NVDA) & HKEX (0700.HK) outcome pills with solid borders, /signals/[id] links vs non-link spans, and hover/focus readouts", () => {
    render(<OutcomeStreakRibbon calls={MIXED_STREAK_CALLS} />);

    const nvdaLink = screen.getByRole("link", {
      name: "NVDA · BULLISH · +4.6% · HIT",
    });
    expect(nvdaLink).toHaveAttribute("href", "/signals/503");
    expect(nvdaLink).toHaveAttribute("data-outcome", "hit");
    expect(nvdaLink.className).toContain("border-emerald-300");
    expect(nvdaLink.className).toContain("dark:border-emerald-800");

    const hkSpan = screen.getByTitle("0700.HK · BEARISH · +1.9% · MISS");
    expect(hkSpan.tagName).toBe("SPAN");
    expect(hkSpan).toHaveAttribute("tabIndex", "0");
    expect(hkSpan).toHaveAttribute("data-outcome", "miss");
    expect(hkSpan.className).toContain("border-rose-300");
    expect(hkSpan.className).toContain("dark:border-rose-800");

    const readout = screen.getByTestId("streak-hover-readout");
    fireEvent.mouseEnter(nvdaLink);
    expect(readout).toHaveTextContent(
      "NVDA · BULLISH · +4.6% · HIT · Dec 23, 2026",
    );
    fireEvent.mouseLeave(nvdaLink);

    fireEvent.focus(hkSpan);
    expect(readout).toHaveTextContent(
      "0700.HK · BEARISH · +1.9% · MISS · Dec 21, 2026",
    );
    fireEvent.blur(hkSpan);
    expect(readout).toHaveTextContent(
      "Latest 4 calls (newest first) · Hover to inspect",
    );
  });

  it("17. copies filtered streak brief via Copy Streak, shows solid emerald single-SVG Copied Streak, resets at 2000ms, and cleans up on unmount", async () => {
    vi.useFakeTimers();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    const { unmount } = render(
      <OutcomeStreakRibbon
        calls={MIXED_STREAK_CALLS}
        activeFilterLabel="US + HKEX"
      />,
    );

    const copyBtn = screen.getByTestId("streak-copy-btn");
    expect(copyBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(copyBtn).toHaveTextContent("Copy Streak");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledWith(
      buildOutcomeStreakMarkdown({
        calls: MIXED_STREAK_CALLS,
        streakText: "2 Hit streak",
        activeFilterLabel: "US + HKEX",
        outcomeFilter: "all",
        query: "",
      }),
    );
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied Streak");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.textContent).not.toContain(CHECKMARK_GLYPH);
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("dark:bg-emerald-500");

    // Resets at exactly 2000ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveTextContent("Copied Streak");
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveTextContent("Copy Streak");

    // Re-trigger then unmount mid-timer -> clearTimeout cleans up cleanly
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(3000);
      });
    }).not.toThrow();
  });

  it("18. renders graceful empty fallback (with and without activeFilterLabel) and maxItems truncation readout", () => {
    const { rerender, container } = render(<OutcomeStreakRibbon calls={[]} />);

    const emptyDefault = screen.getByRole("status");
    expect(emptyDefault).toHaveTextContent(
      "No recent calls in this filter yet.",
    );
    expect(screen.queryByTestId("streak-controls-bar")).not.toBeInTheDocument();
    expect(screen.queryByTestId("streak-copy-btn")).not.toBeInTheDocument();

    rerender(
      <OutcomeStreakRibbon calls={[]} activeFilterLabel="HKEX Semiconductors" />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "No recent calls for HKEX Semiconductors in this filter yet.",
    );

    rerender(<OutcomeStreakRibbon calls={MIXED_STREAK_CALLS} maxItems={2} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("Showing 2 of 4")).toBeInTheDocument();
    expect(screen.getByText("Showing 2 of 4").className).toContain(
      "tabular-nums",
    );

    assertDomNineLayerClean(container);
  });

  it("19. enforces mobile 390×844 stacking, wrap safety (min-w-0 max-w-full), and print:hidden on interactive controls", () => {
    render(<OutcomeStreakRibbon calls={MIXED_STREAK_CALLS} />);

    const ribbon = screen.getByTestId("outcome-streak-ribbon");
    expect(ribbon.className).toContain("min-w-0");
    expect(ribbon.className).toContain("max-w-full");

    const controlsBar = screen.getByTestId("streak-controls-bar");
    expect(controlsBar).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "flex-col",
      "sm:flex-row",
      "sm:flex-wrap",
      "min-w-0",
      "max-w-full",
    );

    const filterGroup = screen.getByTestId("streak-outcome-filter");
    expect(filterGroup).toHaveClass("flex-wrap", "min-w-0", "max-w-full");

    const searchInput = screen.getByTestId("streak-ticker-search-input");
    expect(searchInput.parentElement).toHaveClass(
      "w-full",
      "min-w-0",
      "max-w-full",
      "sm:w-44",
    );

    const copyBtn = screen.getByTestId("streak-copy-btn");
    expect(copyBtn).toHaveClass("al-print-hide", "print:hidden");

    const readout = screen.getByTestId("streak-hover-readout");
    expect(readout).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
  });

  it("20. passes full 9-layer DOM hygiene audit with zero translucent washes, zero checkmarks, and zero nested interactives across all ribbon states", async () => {
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { container } = render(
      <OutcomeStreakRibbon
        calls={MIXED_STREAK_CALLS}
        activeFilterLabel="Desk Audit"
      />,
    );

    // 1. Default state
    assertDomNineLayerClean(container);
    expect(container.textContent).not.toContain(CHECKMARK_GLYPH);

    // 2. Filtered state
    fireEvent.click(screen.getByTestId("streak-filter-hit"));
    assertDomNineLayerClean(container);

    // 3. Copied state
    await act(async () => {
      fireEvent.click(screen.getByTestId("streak-copy-btn"));
      await Promise.resolve();
    });
    assertDomNineLayerClean(container);
    expect(container.textContent).not.toContain(CHECKMARK_GLYPH);

    // 4. Empty search state with brushed-gold Reset Filters
    fireEvent.change(screen.getByTestId("streak-ticker-search-input"), {
      target: { value: "UNMATCHED_TICKER" },
    });
    expect(screen.getByTestId("streak-search-empty")).toBeInTheDocument();
    assertDomNineLayerClean(container);
  });
});
