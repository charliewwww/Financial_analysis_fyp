/**
 * Cycle 227 — Track 227A (`310th` Vitest Suite, EXACTLY `20` tests):
 * 9th Permanent CI Hygiene Layer — 100% Zero Translucent Semantic Background Washes
 * (`bg-(background|muted|card|popover|secondary|accent|primary|destructive|input)/\d+`)
 * Across Global Navigation & Header Controls (`AppNav.tsx`, `MobileNav.tsx`,
 * `MarketToggle.tsx`, `ThemeToggle.tsx`, `MarketSessionPulseBar.tsx`):
 *
 * - Block 1 — Static Hygiene Fortress Across All 5 Owned Files (4 tests):
 *   1. 9th CI Fortress Layer: strictly `0` semantic translucent background washes
 *      `bg-(background|muted|card|popover|secondary|accent|primary|destructive|input)/\d+`
 *      across all 5 owned files (with non-vacuous positive & negative fixtures).
 *   2. All 8 Prior CI Fortress Layers: strictly `0` `color-mix(`, `.al-glass`,
 *      `backdrop-blur`, `/10|/15|/20`, `dark:bg-*-950/`, non-scrim translucent palette
 *      `bg-(white|slate|zinc|amber|emerald|rose|red|green)(-\d+)?/[3-9][05]`, and
 *      `ring-foreground/\d+` across all 5 owned files.
 *   3. Zero synchronous `setState` in `useEffect` + zero private host paths, personal
 *      handles, and duplicate checkmarks across all 5 owned files + this suite.
 *   4. Crisp solid Light/Dark museum-editorial classes (`bg-white dark:bg-[#161e2e]`,
 *      `bg-slate-50 dark:bg-[#1e293b]`, `bg-slate-100 dark:bg-[#1e293b]`,
 *      `hover:bg-slate-100 dark:hover:bg-[#1e293b]`, `bg-slate-200 dark:bg-[#0f172a]`)
 *      and `print:hidden` verified across all 5 owned files.
 *
 * - Block 2 — Behavioral RTL Verification Across All 5 Components (16 tests):
 *   - `AppNav` (4 tests: #5–#8):
 *     5. Active/inactive primary nav links, Portfolio holdings badge & Desk Audio toggle solid surfaces.
 *     6. Tools dropdown (`#workspace-tools-menu`) `print:hidden`, live Engine Ready/Offline & Escape focus.
 *     7. Alerts bell & portaled `nav-alerts-popover` (`print:hidden`, solid proximity track, US/HKEX filter, Hide $).
 *     8. `+ Quick Alert` HKEX shorthand (`700 → 0700.HK`), `Re-arm`, mobile `390×844` safety & 0 nested interactives.
 *   - `MobileNav` (4 tests: #9–#12):
 *     9. Solid hamburger trigger (`md:hidden print:hidden`), solid slide-in drawer, close button & Escape lock cleanup.
 *    10. Primary 5 destinations & Workspace Tools solid inactive hovers, active brushed-gold route & mobile wrap safety.
 *    11. Mobile Armed Alerts section: solid dismiss hover, dual-market US/HKEX chips, `700` search & Nearest/A–Z sort.
 *    12. Personal workspace pills (`Book`, `Pinned`, `Notes`, `Streak`, `Triaged`), `⌘K` search & Desk Audio sync.
 *   - `MarketToggle` (3 tests: #13–#15):
 *    13. US ↔ HKEX switching, `aria-pressed`, `playDeskSound("tick")` only on change, solid container & `print:hidden`.
 *    14. Held-position integer micro-badges (solid `#fef9eb` active badge, zero `/15`, zero currency/dollar leaks).
 *    15. Reactive portfolio store updates + single-market badges + zero semantic washes & zero nested interactives.
 *   - `ThemeToggle` (2 tests: #16–#17):
 *    16. Light ↔ Dark toggling, `aria-pressed`, `title`, `playDeskSound("tick")`, solid surface & `print:hidden`.
 *    17. External theme sync (`applyTheme` + cross-tab `StorageEvent`) with solid DOM & zero nested interactives.
 *   - `MarketSessionPulseBar` (3 tests: #18–#20):
 *    18. Compact pill solid non-live slate surface (0 `bg-muted/45`) & live emerald breathing dot + `print:hidden`.
 *    19. Full-width drawer pill & portaled `session-clock-popover` (`print:hidden`), US ↔ HKEX switch & Ritual Check-In.
 *    20. 3-tab HKT ritual timeline preview (`08:15 HK` / `12:15 Lunch` / `21:00 US`), Copy Markdown, mobile clamp & 0 nested interactives.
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
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AppNav,
  PORTFOLIO_HOLDINGS_CHANGE_EVENT,
  PORTFOLIO_HOLDINGS_STORAGE_KEY,
} from "@/components/AppNav";
import { MarketSessionPulseBar } from "@/components/MarketSessionPulseBar";
import { MarketToggle } from "@/components/MarketToggle";
import { MobileNav } from "@/components/MobileNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import * as api from "@/lib/api";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { setDeskSoundEnabled } from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  seedSampleDisciplineHistory,
} from "@/lib/discipline-streak-store";
import {
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
} from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  loadSampleHkUsPortfolio,
  removePortfolioHolding,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import { THEME_STORAGE_KEY, applyTheme } from "@/lib/theme";
import type { PipelineHealthResponse } from "@/types/api";

let mockedPathname = "/";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    prefetch,
    onClick,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    prefetch?: boolean;
  }) => {
    void prefetch;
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
    fetchMarketQuotes: vi.fn(),
    fetchPipelineHealth: vi.fn(),
  };
});

// ── Static Hygiene Fortress Constants & Scanners ─────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const OWNED_COMPONENT_NAMES = [
  "AppNav.tsx",
  "MobileNav.tsx",
  "MarketToggle.tsx",
  "ThemeToggle.tsx",
  "MarketSessionPulseBar.tsx",
] as const;

const OWNED_COMPONENT_FILES = OWNED_COMPONENT_NAMES.map((name) =>
  path.join(COMPONENTS_ROOT, name),
);

const SELF_SUITE_FILE = path.join(
  SRC_ROOT,
  "tests",
  "nav-and-toggles-zero-semantic-wash-polish.test.tsx",
);

// 9th CI Fortress Layer: semantic translucent background washes
const SEMANTIC_BG_ALPHA_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;

// 8 Prior CI Fortress Layers
const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const SLASH_10_15_20_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|text|from|to|via)-(?:[a-z0-9-]+|\[[^\]]+\])\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_PALETTE_BG_ALPHA_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;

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
  options?: { stripComments?: boolean },
): string[] {
  const violations: string[] = [];
  const shouldStrip = options?.stripComments ?? true;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const base = path.basename(filePath);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      if (pattern.test(line)) {
        violations.push(`${base}:${i + 1}: ${line.trim()}`);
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

/**
 * Strips nested function declarations & arrow callback blocks (`function f(...) { ... }`
 * and `(...) => { ... }`) from a `useEffect` body while preserving top-level statements
 * and control-flow (`if`/`else`/`for`) so synchronous `setState` inside `useEffect`
 * is detected without false positives on async listeners or `.then(...)` handlers.
 */
function stripNestedFunctionBodies(effectBody: string): string {
  let out = "";
  let i = 0;
  const n = effectBody.length;

  const skipBraceBlock = (openIdx: number): number => {
    let depth = 1;
    let k = openIdx + 1;
    while (k < n && depth > 0) {
      if (effectBody[k] === "{") depth += 1;
      else if (effectBody[k] === "}") depth -= 1;
      k += 1;
    }
    return k;
  };

  while (i < n) {
    if (effectBody.startsWith("function", i)) {
      const prev = i > 0 ? effectBody[i - 1] : " ";
      const next = effectBody[i + 8] ?? " ";
      if (!/[A-Za-z0-9_$]/.test(prev) && !/[A-Za-z0-9_$]/.test(next)) {
        const braceIdx = effectBody.indexOf("{", i + 8);
        if (braceIdx !== -1) {
          i = skipBraceBlock(braceIdx);
          continue;
        }
      }
    }
    if (effectBody[i] === "=" && effectBody[i + 1] === ">") {
      let j = i + 2;
      while (j < n && /\s/.test(effectBody[j])) j += 1;
      if (effectBody[j] === "{") {
        i = skipBraceBlock(j);
        continue;
      }
    }
    out += effectBody[i];
    i += 1;
  }

  return out;
}

function assertDomZeroSemanticWashAndClean(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(SEMANTIC_BG_ALPHA_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(SLASH_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_PALETTE_BG_ALPHA_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
  }

  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);
}

// ── Test Fixtures & Helpers ──────────────────────────────────────────────────

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 34,
    category: null,
    label: "Engine ready",
    hint: "",
    ...overrides,
  };
}

let activeClients: QueryClient[] = [];

function createTestQueryClient(): QueryClient {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeClients.push(qc);
  return qc;
}

function renderWithProviders(ui: React.ReactElement) {
  const qc = createTestQueryClient();
  return {
    qc,
    ...render(
      <QueryClientProvider client={qc}>
        <MarketProvider>{ui}</MarketProvider>
      </QueryClientProvider>,
    ),
  };
}

function mockDualMarketQuotes(options: {
  usRows?: Array<{ ticker: string; price: number }>;
  hkRows?: Array<{ ticker: string; price: number }>;
}): void {
  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
    const isHk = market === "hk";
    const rows = (isHk ? options.hkRows : options.usRows) ?? [];
    return {
      market: isHk
        ? { id: "hk", name: "Hong Kong", currency: "HKD" }
        : { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1_766_656_800,
      count: rows.length,
      rows: rows.map((row) => ({
        ticker: row.ticker,
        sectors: [isHk ? "hk_china_tech" : "us_technology"],
        price: row.price,
        change_1d_pct: 1.2,
        change_1w_pct: 2.1,
        volume: 15_000_000,
        error: null,
      })),
    };
  });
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

function resetEnvironment(): void {
  const root = document.documentElement;
  root.classList.remove("dark", "al-theme-switching");
  delete root.dataset.theme;
  root.style.colorScheme = "";
  document.body.style.overflow = "";
  clearAllLevelAlerts();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearDisciplineHistory();
  setReviewedToday([]);
  setDeskSoundEnabled(false);
  window.localStorage.clear();
  window.sessionStorage.clear();
}

beforeEach(() => {
  mockedPathname = "/";
  resetEnvironment();
  vi.clearAllMocks();
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
  mockDualMarketQuotes({});
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  resetEnvironment();
  vi.restoreAllMocks();
});

// ── Block 1: Static Hygiene Fortress Across All 5 Owned Files (4 tests) ──────

describe("Block 1 — 9-Layer CI Hygiene Fortress across AppNav, MobileNav, MarketToggle, ThemeToggle, and MarketSessionPulseBar", () => {
  it("1. enforces strictly 0 semantic translucent background washes (bg-(background|muted|card|popover|secondary|accent|primary|destructive|input)/<n>) across all 5 owned files", () => {
    // Non-vacuous positive & negative proofs
    const forbiddenSamples = [
      "bg-background/70",
      "bg-background/95",
      "bg-muted/90",
      "hover:bg-muted/55",
      "hover:bg-muted/50",
      "hover:bg-muted/40",
      "hover:bg-muted/60",
      "hover:bg-muted/70",
      "bg-muted/45",
      "bg-card/80",
      "bg-popover/90",
      "bg-secondary/60",
      "bg-accent/50",
      "bg-primary/90",
      "dark:hover:bg-destructive/30",
      "dark:bg-input/30",
    ];
    for (const sample of forbiddenSamples) {
      expect(SEMANTIC_BG_ALPHA_RE.test(sample), sample).toBe(true);
    }
    expect(
      SEMANTIC_BG_ALPHA_RE.test(
        "bg-white dark:bg-[#161e2e] bg-slate-100 dark:bg-[#1e293b] hover:bg-slate-100 dark:hover:bg-[#1e293b]",
      ),
    ).toBe(false);

    expect(
      scanFilesLineByLine(OWNED_COMPONENT_FILES, SEMANTIC_BG_ALPHA_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_FILES, SEMANTIC_BG_ALPHA_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
  });

  it("2. enforces strictly 0 violations across all 8 prior CI Fortress layers across all 5 owned files", () => {
    // Non-vacuous positive proofs for all 8 prior layers
    expect(COLOR_MIX_RE.test("color-mix(in srgb, white 40%, transparent)")).toBe(
      true,
    );
    expect(AL_GLASS_RE.test(`panel ${["al", "glass"].join("-")}`)).toBe(true);
    expect(
      BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`),
    ).toBe(true);
    expect(SLASH_10_15_20_RE.test(" bg-[#1a1206]/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-emerald-950/60")).toBe(true);
    expect(NON_SCRIM_PALETTE_BG_ALPHA_RE.test("bg-white/80")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-foreground/10")).toBe(true);

    for (const pattern of [
      COLOR_MIX_RE,
      AL_GLASS_RE,
      BACKDROP_BLUR_RE,
      SLASH_10_15_20_RE,
      DARK_950_TRANSLUCENT_RE,
      NON_SCRIM_PALETTE_BG_ALPHA_RE,
      RING_FOREGROUND_ALPHA_RE,
    ]) {
      expect(
        scanFilesLineByLine(OWNED_COMPONENT_FILES, pattern, {
          stripComments: true,
        }),
      ).toEqual([]);
    }
  });

  it("3. enforces 0 synchronous setState in useEffect and 0 private host paths, handles, or duplicate checkmarks across all 5 owned files and this suite", () => {
    // Non-vacuous proof for synchronous setState detection vs async listener callback
    const syncBad = extractUseEffectBodies(
      "React.useEffect(() => { if (open) { setReady(true); } }, [open]);",
    );
    expect(syncBad).toHaveLength(1);
    expect(stripNestedFunctionBodies(syncBad[0])).toMatch(
      /\bset[A-Z][A-Za-z0-9_]*\s*\(/,
    );

    const asyncSafe = extractUseEffectBodies(
      "React.useEffect(() => { function onKey() { setOpen(false); } document.addEventListener('keydown', onKey); return () => { document.removeEventListener('keydown', onKey); }; }, []);",
    );
    expect(asyncSafe).toHaveLength(1);
    expect(stripNestedFunctionBodies(asyncSafe[0])).not.toMatch(
      /\bset[A-Z][A-Za-z0-9_]*\s*\(/,
    );

    for (const filePath of OWNED_COMPONENT_FILES) {
      const code = stripCommentsPreserveLines(fs.readFileSync(filePath, "utf8"));
      for (const body of extractUseEffectBodies(code)) {
        const topLevel = stripNestedFunctionBodies(body);
        expect(topLevel, path.basename(filePath)).not.toMatch(
          /\bset[A-Z][A-Za-z0-9_]*\s*\(/,
        );
      }
    }

    // Non-vacuous private path & double checkmark proofs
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
      expect(raw, `${base} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });

  it("4. verifies crisp solid Light/Dark editorial surfaces and print:hidden hygiene across all 5 owned component files", () => {
    const appNavSrc = fs.readFileSync(OWNED_COMPONENT_FILES[0], "utf8");
    const mobileNavSrc = fs.readFileSync(OWNED_COMPONENT_FILES[1], "utf8");
    const marketToggleSrc = fs.readFileSync(OWNED_COMPONENT_FILES[2], "utf8");
    const themeToggleSrc = fs.readFileSync(OWNED_COMPONENT_FILES[3], "utf8");
    const pulseBarSrc = fs.readFileSync(OWNED_COMPONENT_FILES[4], "utf8");

    expect(appNavSrc).toContain("bg-slate-100 dark:bg-[#1e293b]");
    expect(appNavSrc).toContain("hover:bg-slate-100 dark:hover:bg-[#1e293b]");
    expect(appNavSrc).toContain("bg-slate-200 dark:bg-[#0f172a]");
    expect(appNavSrc).toContain("print:hidden");

    expect(mobileNavSrc).toContain("bg-white");
    expect(mobileNavSrc).toContain("dark:bg-[#161e2e]");
    expect(mobileNavSrc).toContain("hover:bg-slate-100");
    expect(mobileNavSrc).toContain("dark:hover:bg-[#1e293b]");
    expect(mobileNavSrc).toContain("print:hidden");

    expect(marketToggleSrc).toContain("bg-white");
    expect(marketToggleSrc).toContain("dark:bg-[#161e2e]");
    expect(marketToggleSrc).toContain("hover:bg-slate-100");
    expect(marketToggleSrc).toContain("dark:hover:bg-[#1e293b]");
    expect(marketToggleSrc).toContain("bg-[#fef9eb]");
    expect(marketToggleSrc).toContain("print:hidden");

    expect(themeToggleSrc).toContain("bg-white");
    expect(themeToggleSrc).toContain("dark:bg-[#161e2e]");
    expect(themeToggleSrc).toContain("hover:bg-slate-100");
    expect(themeToggleSrc).toContain("dark:hover:bg-[#1e293b]");
    expect(themeToggleSrc).toContain("print:hidden");

    expect(pulseBarSrc).toContain(
      "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-300",
    );
    expect(pulseBarSrc).toContain("print:hidden");
  });
});

// ── Block 2A: AppNav Behavioral RTL Tests (4 tests: #5–#8) ───────────────────

describe("Block 2A — AppNav Solid Light/Dark Editorial Behavior", () => {
  it("5. renders solid active/inactive primary nav links, reactive Portfolio count pill, and Desk Audio toggle with zero semantic washes", () => {
    mockedPathname = "/portfolio";
    window.localStorage.setItem(
      PORTFOLIO_HOLDINGS_STORAGE_KEY,
      JSON.stringify([
        { ticker: "NVDA", shares: 20 },
        { ticker: "0700.HK", shares: 100 },
      ]),
    );

    const { container } = renderWithProviders(<AppNav />);

    const portfolioLink = screen.getByTestId("nav-portfolio-link");
    expect(portfolioLink).toHaveAttribute("aria-current", "page");
    expect(portfolioLink.className).toContain("bg-slate-100");
    expect(portfolioLink.className).toContain("dark:bg-[#1e293b]");
    expect(screen.getByTestId("nav-portfolio-count")).toHaveTextContent("2");

    const insightLink = screen.getByRole("link", { name: /^Insight$/i });
    expect(insightLink.className).toContain("hover:bg-slate-100");
    expect(insightLink.className).toContain("dark:hover:bg-[#1e293b]");

    const soundBtn = screen.getByTestId("nav-sound-toggle");
    expect(soundBtn).toHaveAttribute("aria-pressed", "false");
    expect(soundBtn.className).toContain("hover:bg-slate-100");
    expect(soundBtn.className).toContain("dark:hover:bg-[#1e293b]");

    fireEvent.click(soundBtn);
    expect(soundBtn).toHaveAttribute("aria-pressed", "true");
    expect(soundBtn.className).toContain("bg-slate-100");
    expect(soundBtn.className).toContain("dark:bg-[#1e293b]");

    assertDomZeroSemanticWashAndClean(container);
  });

  it("6. opens print-hidden solid Tools menu with live Engine Ready/Offline status, mobile clamp, and Escape focus restore", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({ ok: true, model: "qwen3.5:9b" }),
    );

    const { container } = renderWithProviders(<AppNav />);

    const toolsTrigger = screen.getByRole("button", { name: /tools/i });
    fireEvent.click(toolsTrigger);

    const menu = screen.getByRole("menu", { name: /workspace tools/i });
    expect(menu.className).toContain("bg-white");
    expect(menu.className).toContain("dark:bg-[#161e2e]");
    expect(menu.className).toContain("max-w-[calc(100vw-1.5rem)]");
    expect(menu.className).toContain("print:hidden");

    const engineStatus = await within(menu).findByTestId(
      "app-nav-tools-engine-status",
    );
    await waitFor(() =>
      expect(engineStatus).toHaveAttribute("data-engine-state", "ready"),
    );
    expect(engineStatus).toHaveTextContent("Engine Ready");

    expect(
      within(menu).getByTestId("tools-keyboard-shortcuts-btn"),
    ).toBeInTheDocument();

    assertDomZeroSemanticWashAndClean(container);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByRole("menu", { name: /workspace tools/i }),
    ).not.toBeInTheDocument();
    expect(document.activeElement).toBe(toolsTrigger);
  });

  it("7. opens print-hidden solid Price Level Alerts popover with solid proximity track, US/HKEX filter, and Hide $ privacy mask", async () => {
    upsertSingleLevelAlert({
      id: "nvda-entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Entry Zone",
      price: 190,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 198,
    });
    upsertSingleLevelAlert({
      id: "hk-stop",
      ticker: "0700.HK",
      kind: "stop",
      label: "Protective Stop",
      price: 390,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 410,
    });
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 194 }],
      hkRows: [{ ticker: "0700.HK", price: 398 }],
    });

    const { container } = renderWithProviders(<AppNav />);

    const bell = screen.getByTestId("nav-alerts-bell");
    expect(bell.className).toContain("hover:bg-slate-100");
    expect(bell.className).toContain("dark:hover:bg-[#1e293b]");

    fireEvent.click(bell);
    expect(bell.className).toContain("bg-slate-100");
    expect(bell.className).toContain("dark:bg-[#1e293b]");

    const popover = await screen.findByTestId("nav-alerts-popover");
    expect(popover.className).toContain("bg-white");
    expect(popover.className).toContain("dark:bg-[#161e2e]");
    expect(popover.className).toContain("print:hidden");

    const proximityFill = await within(popover).findByTestId(
      "nav-alert-proximity-nvda-entry",
    );
    const proximityTrack = proximityFill.parentElement as HTMLElement;
    expect(proximityTrack.className).toContain("bg-slate-200");
    expect(proximityTrack.className).toContain("dark:bg-[#0f172a]");

    // Dual-market filter switches cleanly to HKEX
    fireEvent.click(within(popover).getByTestId("nav-alerts-market-hk"));
    expect(
      within(popover).getByTestId("nav-alert-row-hk-stop"),
    ).toBeInTheDocument();
    expect(
      within(popover).queryByTestId("nav-alert-row-nvda-entry"),
    ).not.toBeInTheDocument();

    // Hide $ privacy toggle masks trigger prices cleanly
    const privacyBtn = within(popover).getByTestId("nav-alerts-privacy-btn");
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(within(popover).getByTestId("nav-alert-row-hk-stop")).toHaveTextContent(
      "••••",
    );

    assertDomZeroSemanticWashAndClean(container);
    assertDomZeroSemanticWashAndClean(popover);
  });

  it("8. supports + Quick Alert HKEX shorthand (700 -> 0700.HK) and Re-arm on triggered stops with mobile wrap safety and 0 nested interactives", async () => {
    upsertSingleLevelAlert({
      id: "nvda-triggered-stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 200,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 205,
    });
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 195 }],
    });

    const { container } = renderWithProviders(<AppNav />);
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));

    const popover = await screen.findByTestId("nav-alerts-popover");
    expect(popover.className).toContain("w-[min(22rem,calc(100vw-1.5rem))]");
    expect(popover.className).toContain("max-w-full");

    // Re-arm triggered alert -2% from spot ($195 * 0.98 = $191.10)
    const rearmBtn = await within(popover).findByTestId(
      "nav-alert-rearm-nvda-triggered-stop",
    );
    fireEvent.click(rearmBtn);
    expect(
      within(popover).getByTestId("nav-alert-row-nvda-triggered-stop"),
    ).toHaveTextContent("$191.10");

    // Open + Quick Alert and arm HKEX shorthand 700 -> 0700.HK
    fireEvent.click(within(popover).getByTestId("nav-alerts-quick-add-toggle"));
    fireEvent.change(within(popover).getByTestId("nav-alerts-quick-ticker"), {
      target: { value: "700" },
    });
    expect(
      within(popover).getByTestId("nav-alerts-quick-ticker-preview"),
    ).toHaveTextContent("→ 0700.HK");
    expect(
      within(popover).getByTestId("nav-alerts-quick-currency"),
    ).toHaveTextContent("HK$");

    fireEvent.change(within(popover).getByTestId("nav-alerts-quick-price"), {
      target: { value: "388.50" },
    });
    fireEvent.click(within(popover).getByTestId("nav-alerts-quick-submit"));

    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("hk");
    });
    expect(popover).toHaveTextContent("0700.HK");
    expect(popover).toHaveTextContent("HK$388.50");

    assertDomZeroSemanticWashAndClean(container);
    assertDomZeroSemanticWashAndClean(popover);
  });
});

// ── Block 2B: MobileNav Behavioral RTL Tests (4 tests: #9–#12) ───────────────

describe("Block 2B — MobileNav Solid Light/Dark Drawer Behavior", () => {
  it("9. renders solid print-hidden trigger and slide-in drawer with solid close button and Escape body-overflow cleanup", () => {
    const { container } = renderWithProviders(<MobileNav />);

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain("md:hidden");
    expect(wrapper.className).toContain("print:hidden");

    const trigger = screen.getByRole("button", { name: /open navigation menu/i });
    expect(trigger.className).toContain("bg-white");
    expect(trigger.className).toContain("dark:bg-[#161e2e]");
    expect(trigger.className).toContain("hover:bg-slate-100");
    expect(trigger.className).toContain("dark:hover:bg-[#1e293b]");

    fireEvent.click(trigger);
    expect(document.body.style.overflow).toBe("hidden");

    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    expect(dialog.className).toContain("print:hidden");

    const drawer = document.getElementById("mobile-nav-drawer") as HTMLElement;
    expect(drawer).not.toBeNull();
    expect(drawer.className).toContain("bg-white");
    expect(drawer.className).toContain("dark:bg-[#161e2e]");
    expect(drawer.className).toContain("w-[min(19.5rem,86vw)]");

    const closeBtn = within(drawer).getByRole("button", {
      name: /close navigation menu/i,
    });
    expect(closeBtn.className).toContain("bg-white");
    expect(closeBtn.className).toContain("dark:bg-[#161e2e]");
    expect(closeBtn.className).toContain("hover:bg-slate-100");
    expect(closeBtn.className).toContain("dark:hover:bg-[#1e293b]");

    assertDomZeroSemanticWashAndClean(container);
    assertDomZeroSemanticWashAndClean(dialog);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.getElementById("mobile-nav-drawer")).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("10. styles primary destinations and Workspace Tools links with solid inactive hover, brushed-gold active state, and 390×844 wrap safety", () => {
    mockedPathname = "/agents";
    window.localStorage.setItem(
      PORTFOLIO_HOLDINGS_STORAGE_KEY,
      JSON.stringify([{ ticker: "NVDA", shares: 15 }]),
    );
    window.dispatchEvent(new Event(PORTFOLIO_HOLDINGS_CHANGE_EVENT));

    renderWithProviders(<MobileNav />);
    fireEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );

    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    const drawer = document.getElementById("mobile-nav-drawer") as HTMLElement;

    // Inactive primary link -> solid Light/Dark hover + min-w-0 max-w-full
    const portfolioLink = within(drawer).getByTestId("mobile-nav-portfolio-link");
    expect(portfolioLink.className).toContain("hover:bg-slate-100");
    expect(portfolioLink.className).toContain("dark:hover:bg-[#1e293b]");
    expect(portfolioLink.className).toContain("min-w-0");
    expect(portfolioLink.className).toContain("max-w-full");
    expect(
      within(drawer).getByTestId("mobile-nav-portfolio-count"),
    ).toHaveTextContent("1");

    // Active tool route (/agents) -> solid brushed gold
    const agentsLink = within(drawer).getByRole("link", {
      name: /Specialist Analysts/i,
    });
    expect(agentsLink).toHaveAttribute("aria-current", "page");
    expect(agentsLink.className).toContain("bg-[#fef9eb]");
    expect(agentsLink.className).toContain("dark:bg-[#241d0c]");

    // Inactive tool route (/settings) -> solid Light/Dark hover
    const settingsLink = within(drawer).getByRole("link", {
      name: /Model Settings/i,
    });
    expect(settingsLink.className).toContain("hover:bg-slate-100");
    expect(settingsLink.className).toContain("dark:hover:bg-[#1e293b]");

    assertDomZeroSemanticWashAndClean(dialog);
  });

  it("11. renders MobileNav Armed Alerts with solid dismiss button, dual-market US/HKEX chips, 700 shorthand search, and A-Z sort", async () => {
    upsertSingleLevelAlert({
      id: "mob-nvda",
      ticker: "NVDA",
      kind: "entry",
      label: "Pullback Entry",
      price: 185,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 196,
    });
    upsertSingleLevelAlert({
      id: "mob-hk",
      ticker: "0700.HK",
      kind: "target",
      label: "Take Profit",
      price: 440,
      direction: "above",
      currencyPrefix: "HK$",
      armedSpot: 410,
    });
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 196 }],
      hkRows: [{ ticker: "0700.HK", price: 412 }],
    });

    renderWithProviders(<MobileNav />);
    fireEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );

    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    const alertsSection = within(dialog).getByTestId("mobile-nav-alerts-section");

    await waitFor(() => {
      expect(
        within(alertsSection).getByTestId("mobile-nav-alert-row-mob-hk"),
      ).toHaveTextContent("Spot HK$412.00");
    });

    const dismissBtn = within(alertsSection).getByTestId(
      "mobile-nav-alert-dismiss-mob-hk",
    );
    expect(dismissBtn.className).toContain("hover:bg-slate-200");
    expect(dismissBtn.className).toContain("dark:hover:bg-slate-700");

    // Search HKEX shorthand 700 -> matches 0700.HK
    const searchInput = within(alertsSection).getByTestId(
      "mobile-nav-alerts-search",
    );
    fireEvent.change(searchInput, { target: { value: "700" } });
    expect(
      within(alertsSection).getByTestId("mobile-nav-alert-row-mob-hk"),
    ).toBeInTheDocument();
    expect(
      within(alertsSection).queryByTestId("mobile-nav-alert-row-mob-nvda"),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(alertsSection).getByTestId("mobile-nav-alerts-search-clear"),
    );

    // Toggle sort to A-Z (0700.HK before NVDA)
    const sortBtn = within(alertsSection).getByTestId(
      "mobile-nav-alerts-sort-toggle",
    );
    fireEvent.click(sortBtn);
    expect(sortBtn).toHaveAttribute("aria-pressed", "true");

    // Dismiss 0700.HK leaves NVDA cleanly
    const callsBeforeDismiss = vi.mocked(api.fetchMarketQuotes).mock.calls.length;
    fireEvent.click(dismissBtn);
    await waitFor(() => {
      expect(vi.mocked(api.fetchMarketQuotes).mock.calls.length).toBeGreaterThan(
        callsBeforeDismiss,
      );
    });
    expect(
      within(alertsSection).queryByTestId("mobile-nav-alert-row-mob-hk"),
    ).not.toBeInTheDocument();
    expect(
      within(alertsSection).getByTestId("mobile-nav-alert-row-mob-nvda"),
    ).toBeInTheDocument();

    assertDomZeroSemanticWashAndClean(dialog);
  });

  it("12. integrates personal workspace pills, Cmd+K search button, Desk Audio toggle, and MarketSessionPulseBar inside solid MobileNav drawer", () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 150 });
    togglePinnedTicker("0700.HK");
    saveTickerNote("NVDA", "Watch support.");
    seedSampleDisciplineHistory();
    setReviewedToday(["NVDA"]);

    const keyEvents: KeyboardEvent[] = [];
    const onKeyDown = (event: KeyboardEvent) => keyEvents.push(event);
    document.addEventListener("keydown", onKeyDown);

    try {
      renderWithProviders(<MobileNav />);
      fireEvent.click(
        screen.getByRole("button", { name: /open navigation menu/i }),
      );

      const dialog = screen.getByRole("dialog", { name: "Navigation" });
      expect(
        within(dialog).getByTestId("mobile-nav-pill-portfolio"),
      ).toHaveTextContent("Book (1)");
      expect(
        within(dialog).getByTestId("mobile-nav-pill-pinned"),
      ).toHaveTextContent("Pinned (1)");
      expect(
        within(dialog).getByTestId("mobile-nav-pill-notes"),
      ).toHaveTextContent("Notes (1)");
      expect(
        within(dialog).getByTestId("mobile-nav-pill-streak"),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByTestId("mobile-nav-pill-triaged"),
      ).toHaveTextContent("Triaged (1)");
      expect(within(dialog).getByTestId("live-session-pulse")).toBeInTheDocument();

      const soundToggle = within(dialog).getByTestId("mobile-nav-sound-toggle");
      fireEvent.click(soundToggle);
      expect(soundToggle).toHaveAttribute("aria-pressed", "true");

      assertDomZeroSemanticWashAndClean(dialog);

      // Clicking search dispatches Cmd+K and closes drawer
      fireEvent.click(within(dialog).getByTestId("mobile-nav-search-btn"));
      expect(document.getElementById("mobile-nav-drawer")).toBeNull();
      expect(
        keyEvents.some((evt) => evt.key === "k" && (evt.metaKey || evt.ctrlKey)),
      ).toBe(true);
    } finally {
      document.removeEventListener("keydown", onKeyDown);
    }
  });
});

// ── Block 2C: MarketToggle Behavioral RTL Tests (3 tests: #13–#15) ───────────

describe("Block 2C — MarketToggle Solid Light/Dark Editorial Behavior", () => {
  it("13. switches US <-> HKEX with solid container, print:hidden, solid hover surface, and tick audio only on actual change", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = renderWithProviders(<MarketToggle />);

    const group = screen.getByRole("group", { name: "Market" });
    expect(group.className).toContain("bg-white");
    expect(group.className).toContain("dark:bg-[#161e2e]");
    expect(group.className).toContain("print:hidden");

    const usBtn = screen.getByTestId("market-toggle-us");
    const hkBtn = screen.getByTestId("market-toggle-hk");
    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkBtn.className).toContain("hover:bg-slate-100");
    expect(hkBtn.className).toContain("dark:hover:bg-[#1e293b]");

    // Clicking already-active US is silent
    fireEvent.click(usBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching US -> HK plays tick and flips solid hover to US
    fireEvent.click(hkBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(hkBtn).toHaveAttribute("aria-pressed", "true");
    expect(usBtn).toHaveAttribute("aria-pressed", "false");
    expect(usBtn.className).toContain("hover:bg-slate-100");
    expect(usBtn.className).toContain("dark:hover:bg-[#1e293b]");

    assertDomZeroSemanticWashAndClean(container);
  });

  it("14. renders solid ivory active held-count micro-badges (zero /15 wash) with strict zero currency/dollar privacy leaks", () => {
    loadSampleHkUsPortfolio();
    setPortfolioIdleCash({ idleCashUsd: 88123, idleCashHkd: 420500 });

    const { container } = renderWithProviders(<MarketToggle />);

    const usCount = screen.getByTestId("market-toggle-count-us");
    const hkCount = screen.getByTestId("market-toggle-count-hk");
    expect(usCount).toHaveTextContent("2");
    expect(hkCount).toHaveTextContent("2");

    // Active market micro-badge uses solid #fef9eb ivory (zero bg-[#1a1206]/15)
    expect(usCount.className).toContain("bg-[#fef9eb]");
    expect(usCount.className).toContain("text-[#1a1206]");
    expect(hkCount.className).toContain("bg-slate-100");
    expect(hkCount.className).toContain("dark:bg-slate-800");

    expect(container.innerHTML).not.toMatch(/\$|HK\$|USD|HKD|88123|420500/i);
    assertDomZeroSemanticWashAndClean(container);
  });

  it("15. reactively updates single-market badges on portfolio-store changes with 0 semantic washes and 0 nested interactives across both active states", () => {
    const { container } = renderWithProviders(<MarketToggle />);

    expect(
      screen.queryByTestId("market-toggle-count-us"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("market-toggle-count-hk"),
    ).not.toBeInTheDocument();

    let hkId = "";
    act(() => {
      const saved = upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 375,
      });
      hkId = saved?.id ?? "";
    });

    expect(screen.getByTestId("market-toggle-count-hk")).toHaveTextContent("1");
    expect(
      screen.queryByTestId("market-toggle-count-us"),
    ).not.toBeInTheDocument();

    // Switch active market to HK -> HK badge flips to solid #fef9eb
    fireEvent.click(screen.getByTestId("market-toggle-hk"));
    expect(screen.getByTestId("market-toggle-count-hk").className).toContain(
      "bg-[#fef9eb]",
    );
    assertDomZeroSemanticWashAndClean(container);

    act(() => {
      removePortfolioHolding(hkId);
    });
    expect(
      screen.queryByTestId("market-toggle-count-hk"),
    ).not.toBeInTheDocument();
    assertDomZeroSemanticWashAndClean(container);
  });
});

// ── Block 2D: ThemeToggle Behavioral RTL Tests (2 tests: #16–#17) ────────────

describe("Block 2D — ThemeToggle Solid Light/Dark Editorial Behavior", () => {
  it("16. toggles Light <-> Dark with solid surface, print:hidden, aria-pressed, title, and playDeskSound('tick')", () => {
    vi.useFakeTimers();
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(<ThemeToggle />);

    const btn = screen.getByTestId("theme-toggle-btn");
    expect(btn.className).toContain("bg-white");
    expect(btn.className).toContain("dark:bg-[#161e2e]");
    expect(btn.className).toContain("hover:bg-slate-100");
    expect(btn.className).toContain("dark:hover:bg-[#1e293b]");
    expect(btn.className).toContain("print:hidden");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("title", "Switch to dark mode");

    fireEvent.click(btn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("title", "Switch to light mode");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    assertDomZeroSemanticWashAndClean(container);

    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("title", "Switch to dark mode");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    assertDomZeroSemanticWashAndClean(container);
  });

  it("17. syncs externally via applyTheme and cross-tab StorageEvent with zero semantic washes and zero nested interactives", () => {
    const { container } = render(<ThemeToggle />);
    const btn = screen.getByTestId("theme-toggle-btn");

    act(() => {
      applyTheme("dark");
    });
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("title", "Switch to light mode");
    assertDomZeroSemanticWashAndClean(container);

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: THEME_STORAGE_KEY,
          newValue: "light",
        }),
      );
    });
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("title", "Switch to dark mode");
    assertDomZeroSemanticWashAndClean(container);
  });
});

// ── Block 2E: MarketSessionPulseBar Behavioral RTL Tests (3 tests: #18–#20) ──

describe("Block 2E — MarketSessionPulseBar Solid Light/Dark Editorial Behavior", () => {
  it("18. renders compact non-live pill with solid slate Light/Dark classes (zero bg-muted/45) and live HKEX pill with emerald dot + print:hidden", () => {
    // Non-live weekend state -> Sat 2026-06-13 10:00 HKT
    const { container, rerender } = render(
      <MarketProvider>
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-13T02:00:00Z")}
        />
      </MarketProvider>,
    );

    const idlePill = screen.getByTestId("live-session-pulse");
    expect(idlePill).toHaveAttribute("data-live", "false");
    expect(idlePill.className).toContain("border-slate-200");
    expect(idlePill.className).toContain("bg-slate-50");
    expect(idlePill.className).toContain("text-slate-700");
    expect(idlePill.className).toContain("dark:border-slate-700");
    expect(idlePill.className).toContain("dark:bg-[#1e293b]");
    expect(idlePill.className).toContain("dark:text-slate-300");
    expect(idlePill.className).toContain("print:hidden");
    assertDomZeroSemanticWashAndClean(container);

    // Live HKEX session -> Mon 2026-06-15 10:15 HKT
    rerender(
      <MarketProvider>
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-15T02:15:00Z")}
        />
      </MarketProvider>,
    );

    const livePill = screen.getByTestId("live-session-pulse");
    expect(livePill).toHaveAttribute("data-live", "true");
    expect(livePill.className).toContain("bg-emerald-50");
    expect(livePill.className).toContain("dark:bg-[#0d241b]");
    expect(livePill.className).toContain("print:hidden");
    expect(screen.getByTestId("live-session-pulse-dot")).toBeInTheDocument();
    assertDomZeroSemanticWashAndClean(container);
  });

  it("19. opens print-hidden solid session-clock-popover from full-width pill, switches US <-> HKEX market context, and completes Ritual Check-In", () => {
    const { container } = render(
      <MarketProvider>
        <MarketToggle />
        <MarketSessionPulseBar now={new Date("2026-06-15T02:30:00Z")} />
      </MarketProvider>,
    );

    const trigger = screen.getByTestId("live-session-pulse");
    expect(trigger.className).toContain("print:hidden");
    fireEvent.click(trigger);

    const popover = screen.getByTestId("session-clock-popover");
    expect(popover.className).toContain("bg-white");
    expect(popover.className).toContain("dark:bg-[#161e2e]");
    expect(popover.className).toContain("print:hidden");

    // 1-click Ritual Check-In transitions to solid emerald done state
    fireEvent.click(within(popover).getByTestId("session-popover-checkin-btn"));
    expect(
      within(popover).getByTestId("session-popover-checkin-done"),
    ).toHaveTextContent("Today's Ritual Complete");

    assertDomZeroSemanticWashAndClean(container);
    assertDomZeroSemanticWashAndClean(popover);

    // Switch active workspace desk to HKEX via popover -> updates MarketToggle and closes popover
    fireEvent.click(within(popover).getByTestId("session-pulse-switch-hk"));
    expect(screen.getByTestId("market-toggle-hk")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.queryByTestId("session-clock-popover")).not.toBeInTheDocument();
  });

  it("20. previews 3-tab HKT daily rituals (08:15 HK / 12:15 Lunch / 21:00 US), copies schedule Markdown, and enforces mobile width clamp & 0 nested interactives", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { container } = render(
      <MarketProvider>
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-15T02:30:00Z")}
        />
      </MarketProvider>,
    );

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    const popover = screen.getByTestId("session-clock-popover");
    expect(popover.className).toContain("max-w-[calc(100vw-24px)]");

    // Preview 08:15 HK -> Earlier Today · Preview + Reset button
    fireEvent.click(within(popover).getByTestId("session-ritual-tab-pre-open"));
    const ritualCard = within(popover).getByTestId("session-clock-next-ritual");
    expect(ritualCard).toHaveAttribute("data-previewing", "true");
    expect(ritualCard).toHaveTextContent("Earlier Today · Preview");

    // Reset back to next ritual (12:15 Lunch)
    fireEvent.click(within(popover).getByTestId("session-ritual-reset-btn"));
    expect(ritualCard).toHaveAttribute("data-previewing", "false");
    expect(ritualCard).toHaveAttribute("data-ritual-id", "lunch");

    // Copy dual-market schedule Markdown
    await act(async () => {
      fireEvent.click(within(popover).getByTestId("session-popover-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(String(copySpy.mock.calls[0]?.[0] ?? "")).toContain(
      "# MarketPulse Dual-Market Desk Schedule",
    );

    assertDomZeroSemanticWashAndClean(container);
    assertDomZeroSemanticWashAndClean(popover);
  });
});
