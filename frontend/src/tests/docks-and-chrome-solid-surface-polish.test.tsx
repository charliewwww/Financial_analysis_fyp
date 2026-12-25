/**
 * Cycle 222 — Track 222B (297th Vitest Suite, EXACTLY 20 tests):
 * Docks, Navigation Chrome & Remaining Components Solid Surface Sweep +
 * PERMANENT RECURSIVE `frontend/src/components/` NON-SCRIM SOLID SURFACE CI GUARD:
 *
 * - Block 1 — Permanent Recursive `src/components/` Solid Surface CI Guard (5 tests):
 *   1. Recursively discovers all `>= 91` `.ts`/`.tsx` files under `frontend/src/components/`
 *      (including nested `overnight/`, `primitives/`, `ui/`) and confirms all 8 owned files.
 *   2. PERMANENT NON-SCRIM SOLID SURFACE CI GUARD: scans ALL `>= 91` component files
 *      verifying strictly `0` non-scrim `bg-(white|slate|zinc|amber|emerald|rose|red|green)(-\d+)?/[3-9]0`
 *      surface washes (with non-vacuity checks & scrim awareness).
 *   3. PERMANENT ZERO `color-mix(`, `.al-glass`, & `backdrop-blur` CI GUARD across ALL `>= 91` files.
 *   4. PERMANENT ZERO `/10|/15|/20` translucent palette utilities & ZERO `dark:bg-*-950/` CI GUARD
 *      across ALL `>= 91` files in `frontend/src/components/`.
 *   5. Enforces `0` private host paths/names across ALL `>= 91` files and verifies crisp solid
 *      Light/Dark museum-editorial classes across all 8 Track 222B owned files.
 *
 * - Block 2 — Behavioral RTL Coverage Across All 8 Owned Components (15 tests):
 *   - `RunProgressDock` (3 tests: active run + filter/overflow, failed run recovery + Retry Failed + Settings, completed run + Copy Summary)
 *   - `AppNav` (2 tests: Tools Engine Ready solid hover, Engine Offline + solid alerts popover)
 *   - `KeyboardShortcuts` (2 tests: unified modal + intentional scrim + solid filter clear, scope/copy + G chord pill)
 *   - `MarketSessionPulseBar` (2 tests: live HKEX pulsing dot + solid popover, non-live neutral dot + drawer & rituals)
 *   - `OvernightDock` (2 tests: running dock + solid Copy Summary, failed warning + compact pill & dismiss)
 *   - `PortfolioCopilotPanel` (2 tests: CSV modal `bg-black/55` scrim + solid dialog, US/HKEX holdings & tabs)
 *   - `PortfolioPaydayDcaCard` (1 test: lot-constrained disabled button solid `dark:bg-[#1e293b]` + brushed-gold presets)
 *   - `TickerDeskJumpBar` (1 test: solid sticky bar, `jumpbar-in-book-badge` solid `hover:bg-emerald-100`, & note popover)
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

import { AppNav } from "@/components/AppNav";
import {
  KeyboardShortcuts,
  setKeyboardShortcutsModalOpen,
} from "@/components/KeyboardShortcuts";
import { MarketSessionPulseBar } from "@/components/MarketSessionPulseBar";
import { PortfolioCopilotPanel } from "@/components/PortfolioCopilotPanel";
import {
  PortfolioPaydayDcaCard,
  type PaydayDcaHoldingInput,
} from "@/components/PortfolioPaydayDcaCard";
import { RunProgressDock } from "@/components/RunProgressDock";
import { TickerDeskJumpBar } from "@/components/TickerDeskJumpBar";
import type { OvernightStatus } from "@/components/overnight/OvernightContext";
import { OvernightDock } from "@/components/overnight/OvernightDock";
import * as api from "@/lib/api";
import { COMMUTE_REVIEWED_CHANGED_EVENT } from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { clearDisciplineHistory } from "@/lib/discipline-streak-store";
import {
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
} from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type {
  PipelineHealthResponse,
  RunStatus,
  RunSummary,
  SignalCard,
} from "@/types/api";

let mockedPathname = "/portfolio";

const { mockRouterPush, mockUseOvernight } = vi.hoisted(() => ({
  mockRouterPush: vi.fn(),
  mockUseOvernight: vi.fn(() => ({
    status: {
      running: false,
      mode: null,
      label: null,
      tickers: [],
      currentTicker: null,
      currentIndex: 0,
      cycle: 0,
      completedRuns: 0,
      failedRuns: 0,
      startedAt: null,
      lastError: null,
    } as OvernightStatus,
    start: vi.fn(),
    stop: vi.fn(),
  })),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
  useRouter: () => ({
    push: mockRouterPush,
    replace: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    prefetch,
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

vi.mock("@/components/overnight/OvernightContext", () => ({
  useOvernight: () => mockUseOvernight(),
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchRuns: vi.fn(),
    retryFailedPipelineRuns: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    fetchMarketQuotes: vi.fn(),
    fetchMarketFx: vi.fn(),
    fetchMarketCatalysts: vi.fn(),
    fetchSignals: vi.fn(),
  };
});

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

vi.mock("@/lib/tear-sheet", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/tear-sheet")>();
  return {
    ...actual,
    copyTextToClipboard: vi.fn(async () => true),
  };
});

// ── Static Source Scanner Constants & Helpers ────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const OWNED_COMPONENT_REL_PATHS = [
  "RunProgressDock.tsx",
  "KeyboardShortcuts.tsx",
  "AppNav.tsx",
  "MarketSessionPulseBar.tsx",
  "overnight/OvernightDock.tsx",
  "PortfolioCopilotPanel.tsx",
  "PortfolioPaydayDcaCard.tsx",
  "TickerDeskJumpBar.tsx",
] as const;

const OWNED_COMPONENT_PATHS = OWNED_COMPONENT_REL_PATHS.map((rel) =>
  path.join(COMPONENTS_ROOT, ...rel.split("/")),
);

const NON_SCRIM_TRANSLUCENT_SURFACE_RE =
  /(?:^|[\s"'`:])bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d{2,3})?\/[3-9][05]\b/;
const MODAL_SCRIM_LINE_RE = /\bfixed\s+inset-0\b/;
const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const GLOBAL_TRANSLUCENT_PALETTE_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone)-\d+\/(?:10|15|20)\b/;
const OWNED_LOW_OPACITY_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:[a-z0-9-]+|\[[^\]]+\])\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /dark:bg-[a-z]+-950\//;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");

function collectTsFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFilesRecursive(fullPath));
    } else if (entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanFilesLineByLine(
  files: readonly string[],
  pattern: RegExp,
  options?: { stripComments?: boolean; ignoreScrimLines?: boolean },
): string[] {
  const violations: string[] = [];
  const shouldStrip = options?.stripComments ?? true;
  const ignoreScrimLines = options?.ignoreScrimLines ?? false;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripTsxCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(COMPONENTS_ROOT, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      if (ignoreScrimLines && MODAL_SCRIM_LINE_RE.test(line)) {
        continue;
      }
      if (pattern.test(line)) {
        violations.push(`${relPath}:${i + 1}: ${line.trim()}`);
      }
    }
  }

  return violations;
}

// ── DOM Verification Helpers ─────────────────────────────────────────────────

function assertDomSolidSurfacesAndZeroNestedInteractives(
  root: HTMLElement,
): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(GLOBAL_TRANSLUCENT_PALETTE_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);

    if (!MODAL_SCRIM_LINE_RE.test(cls)) {
      expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_SURFACE_RE);
    }
  }

  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

function renderWithQueryClient(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

// ── Shared Fixtures ──────────────────────────────────────────────────────────

function makeRun(
  runId: string,
  ticker: string,
  status: RunStatus,
  error: string | null = null,
): RunSummary {
  const nowIso = new Date().toISOString();
  const isActive = status === "pending" || status === "running";
  return {
    run_id: runId,
    ticker,
    sector_id: ticker.endsWith(".HK") ? "china_internet" : "ai_semiconductors",
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    status,
    current_node: status === "running" ? "analyze" : "publish",
    error,
    created_at: nowIso,
    started_at: nowIso,
    finished_at: isActive ? null : nowIso,
    signal_card_id: status === "completed" ? 222 : null,
  };
}

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 42,
    category: null,
    label: "Engine ready",
    hint: "",
    ...overrides,
  };
}

function makeOvernightStatus(
  overrides: Partial<OvernightStatus> = {},
): OvernightStatus {
  return {
    running: false,
    mode: null,
    label: null,
    tickers: [],
    currentTicker: null,
    currentIndex: 0,
    cycle: 0,
    completedRuns: 0,
    failedRuns: 0,
    startedAt: null,
    lastError: null,
    ...overrides,
  };
}

function makeSignalCard(ticker: string, spot: number): SignalCard {
  const isHk = ticker.endsWith(".HK");
  return {
    id: isHk ? 700 : 101,
    ticker,
    run_id: `run-222b-${ticker}`,
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: `${ticker} thesis supported by verified channel checks.`,
    key_catalyst: "Quarterly earnings momentum",
    key_risk: "Macro rate volatility",
    confidence: 0.89,
    signal_type: "equity",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: isHk ? "China Internet" : "AI & Semiconductors",
    price_snapshot: [{ ticker, price: spot, currency: isHk ? "HKD" : "USD" }],
    technical_snapshot: [
      {
        ticker,
        current_price: spot,
        sma_20: Math.round(spot * 0.96 * 100) / 100,
        support_level: Math.round(spot * 0.92 * 100) / 100,
        resistance_level: Math.round(spot * 1.12 * 100) / 100,
      },
    ],
    created_at: "2026-12-25T09:00:00Z",
    status: "published",
  };
}

function resetStores(): void {
  setKeyboardShortcutsModalOpen(false);
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearDisciplineHistory();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearTradeJournal();
  resetPersonalRiskProfile();
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
  document.body.style.overflow = "";
}

beforeEach(() => {
  mockedPathname = "/portfolio";
  resetStores();
  vi.clearAllMocks();
  mockUseOvernight.mockReturnValue({
    status: makeOvernightStatus(),
    start: vi.fn(),
    stop: vi.fn(),
  });
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
  vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
  vi.mocked(api.fetchRuns).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 48,
  });
  vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
    retried_count: 1,
    skipped_count: 0,
    runs: [
      {
        run_id: "r-fail-ollama",
        ticker: "0700.HK",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
      },
    ],
  });
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766500000,
    count: 0,
    rows: [],
  });
  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-25T09:00:00Z",
    source: "yfinance",
    cached: false,
  });
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T09:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 100,
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  resetStores();
  vi.restoreAllMocks();
});

// ── Block 1 — Permanent Recursive src/components/ Solid Surface CI Guard (5 tests) ──

describe("Block 1 — Permanent Recursive src/components/ Solid Surface CI Guard", () => {
  const allComponentFiles = collectTsFilesRecursive(COMPONENTS_ROOT);

  it("1. recursively discovers all 91+ .ts/.tsx files under frontend/src/components/ including nested subdirectories and all 8 Track 222B owned files", () => {
    expect(allComponentFiles.length).toBeGreaterThanOrEqual(91);

    const relSet = new Set(
      allComponentFiles.map((filePath) =>
        path.relative(COMPONENTS_ROOT, filePath).replace(/\\/g, "/"),
      ),
    );

    for (const rel of OWNED_COMPONENT_REL_PATHS) {
      expect(relSet.has(rel), `Expected ${rel} in component inventory`).toBe(
        true,
      );
    }
    expect(Array.from(relSet).some((rel) => rel.startsWith("overnight/"))).toBe(
      true,
    );
    expect(
      Array.from(relSet).some((rel) => rel.startsWith("primitives/")),
    ).toBe(true);
    expect(Array.from(relSet).some((rel) => rel.startsWith("ui/"))).toBe(true);
  });

  it("2. PERMANENT RECURSIVE NON-SCRIM SOLID SURFACE CI GUARD: enforces 0 non-scrim bg-(white|slate|zinc|amber|emerald|rose|red|green)/[3-9][05] surface washes across ALL 91+ files in frontend/src/components/ (non-vacuous)", () => {
    // Non-vacuity proof: synthetic washes must be caught, while modal black scrims are exempt
    const forbiddenSamples = [
      'className="bg-white/95"',
      'className="bg-slate-50/80 dark:bg-slate-800/80"',
      'className="hover:bg-slate-200/70 dark:hover:bg-slate-700/70"',
      'className="dark:hover:bg-emerald-900/60"',
      'className="bg-slate-400/80"',
      'className="hover:bg-emerald-100/80"',
      'className="dark:bg-slate-800/60"',
      'className="bg-amber-50/90 bg-rose-50/50 bg-red-50/40 bg-green-50/30 bg-zinc-900/80"',
    ];
    for (const sample of forbiddenSamples) {
      expect(NON_SCRIM_TRANSLUCENT_SURFACE_RE.test(sample)).toBe(true);
    }

    const allowedModalScrim =
      'className="fixed inset-0 cursor-default bg-black/45 dark:bg-black/65"';
    expect(NON_SCRIM_TRANSLUCENT_SURFACE_RE.test(allowedModalScrim)).toBe(
      false,
    );

    // Enforce 0 non-scrim matches AND 0 total palette /[3-9]0 matches across ALL 91+ component files
    const nonScrimViolations = scanFilesLineByLine(
      allComponentFiles,
      NON_SCRIM_TRANSLUCENT_SURFACE_RE,
      { stripComments: true, ignoreScrimLines: true },
    );
    const allPaletteViolations = scanFilesLineByLine(
      allComponentFiles,
      NON_SCRIM_TRANSLUCENT_SURFACE_RE,
      { stripComments: true, ignoreScrimLines: false },
    );

    expect(nonScrimViolations).toEqual([]);
    expect(allPaletteViolations).toEqual([]);
  });

  it("3. PERMANENT RECURSIVE ZERO color-mix(, .al-glass, & backdrop-blur CI GUARD across ALL 91+ files in frontend/src/components/", () => {
    expect(
      COLOR_MIX_RE.test("color-mix(in srgb, var(--al-gold) 14%, transparent)"),
    ).toBe(true);
    expect(AL_GLASS_RE.test(`className="${["al", "glass"].join("-")}"`)).toBe(
      true,
    );
    expect(
      BACKDROP_BLUR_RE.test(`className="${["backdrop", "blur"].join("-")}-md"`),
    ).toBe(true);

    expect(
      scanFilesLineByLine(allComponentFiles, COLOR_MIX_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allComponentFiles, AL_GLASS_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allComponentFiles, BACKDROP_BLUR_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
  });

  it("4. PERMANENT RECURSIVE ZERO /10|/15|/20 translucent palette utilities & ZERO dark:bg-*-950/ CI GUARD across ALL 91+ files in frontend/src/components/", () => {
    expect(GLOBAL_TRANSLUCENT_PALETTE_RE.test("bg-amber-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-emerald-950/50")).toBe(true);

    expect(
      scanFilesLineByLine(allComponentFiles, GLOBAL_TRANSLUCENT_PALETTE_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allComponentFiles, DARK_950_TRANSLUCENT_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_PATHS, OWNED_LOW_OPACITY_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
  });

  it("5. enforces 0 private host paths/names across ALL 91+ files and confirms crisp solid museum-editorial classes across all 8 Track 222B owned files", () => {
    for (const filePath of allComponentFiles) {
      const raw = fs.readFileSync(filePath, "utf8");
      const rel = path.relative(COMPONENTS_ROOT, filePath).replace(/\\/g, "/");
      expect(raw, `${rel} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${rel} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${rel} Linux path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${rel} private handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
    }

    // Confirm zero raw backdrop-blur even in comments across our 8 owned files
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_PATHS, BACKDROP_BLUR_RE, {
        stripComments: false,
      }),
    ).toEqual([]);

    const runDockSrc = fs.readFileSync(OWNED_COMPONENT_PATHS[0], "utf8");
    const shortcutsSrc = fs.readFileSync(OWNED_COMPONENT_PATHS[1], "utf8");
    const appNavSrc = fs.readFileSync(OWNED_COMPONENT_PATHS[2], "utf8");
    const pulseSrc = fs.readFileSync(OWNED_COMPONENT_PATHS[3], "utf8");
    const overnightSrc = fs.readFileSync(OWNED_COMPONENT_PATHS[4], "utf8");
    const portfolioSrc = fs.readFileSync(OWNED_COMPONENT_PATHS[5], "utf8");
    const paydaySrc = fs.readFileSync(OWNED_COMPONENT_PATHS[6], "utf8");
    const jumpBarSrc = fs.readFileSync(OWNED_COMPONENT_PATHS[7], "utf8");

    expect(runDockSrc).toContain("dark:bg-[#1e293b]");
    expect(shortcutsSrc).toContain("hover:bg-slate-200");
    expect(shortcutsSrc).toContain("dark:hover:bg-[#1e293b]");
    expect(appNavSrc).toContain("dark:hover:bg-[#14352c]");
    expect(pulseSrc).toContain("bg-slate-400 dark:bg-slate-500");
    expect(pulseSrc).toContain("bg-emerald-300 dark:bg-emerald-700");
    expect(overnightSrc).toContain("dark:bg-[#1e293b]");
    expect(portfolioSrc).toContain("bg-black/55 dark:bg-black/70");
    expect(paydaySrc).toContain("dark:bg-[#1e293b]");
    expect(jumpBarSrc).toContain("hover:bg-emerald-100");
  });
});

// ── Block 2 — Behavioral RTL Coverage Across All 8 Owned Components (15 tests) ──

describe("Block 2A — RunProgressDock (3 behavioral tests)", () => {
  it("6. renders active run dock with solid dark:bg-[#1e293b] status filter pills & >12 ticker overflow toggle and zero nested interactives", async () => {
    const batchRuns: RunSummary[] = [
      makeRun("r-run-1", "NVDA", "running"),
      makeRun("r-done-1", "0700.HK", "completed"),
      ...Array.from({ length: 12 }, (_, idx) =>
        makeRun(`r-extra-${idx}`, `SYM${idx + 1}`, "running"),
      ),
    ];
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: batchRuns,
      total: batchRuns.length,
      page: 1,
      page_size: 48,
    });

    renderWithQueryClient(<RunProgressDock />);

    const dock = await screen.findByTestId("run-progress-dock");
    expect(dock).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    const readyFilter = within(dock).getByTestId("run-dock-filter-ready");
    expect(readyFilter).toHaveClass("bg-slate-50", "dark:bg-[#1e293b]");

    const expandListBtn = within(dock).getByTestId("run-dock-expand-list-btn");
    expect(expandListBtn).toHaveClass("bg-slate-50", "dark:bg-[#1e293b]");

    fireEvent.click(readyFilter);
    expect(readyFilter).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    );

    assertDomSolidSurfacesAndZeroNestedInteractives(dock);
  });

  it("7. renders failed runs solid rose recovery banner, Retry Failed feedback, and solid Settings link with zero nested interactives", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [
        makeRun(
          "r-fail-ollama",
          "0700.HK",
          "failed",
          "Cannot connect to local engine (Ollama connection refused on 11434)",
        ),
      ],
      total: 1,
      page: 1,
      page_size: 48,
    });

    renderWithQueryClient(<RunProgressDock />);

    const dock = await screen.findByTestId("run-progress-dock");
    const hint = within(dock).getByTestId("run-dock-failure-hint");
    expect(hint).toHaveClass("bg-rose-50", "dark:bg-[#2a1219]");

    const settingsLink = within(dock).getByTestId("run-dock-settings-link");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveClass("bg-slate-50", "dark:bg-[#1e293b]");

    const retryBtn = within(dock).getByTestId("dock-retry-failed-btn");
    expect(retryBtn).toHaveClass("bg-[#fef9eb]", "dark:bg-[#241d0c]");

    await act(async () => {
      fireEvent.click(retryBtn);
      await Promise.resolve();
    });

    expect(api.retryFailedPipelineRuns).toHaveBeenCalledWith({
      run_ids: ["r-fail-ollama"],
    });
    const feedback = await within(dock).findByTestId("dock-retry-feedback");
    expect(feedback).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");

    assertDomSolidSurfacesAndZeroNestedInteractives(dock);
  });

  it("8. renders completed run compact pill, expands to solid dock, and transitions Copy Summary from solid slate to solid emerald", async () => {
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [makeRun("r-done-nvda", "NVDA", "completed")],
      total: 1,
      page: 1,
      page_size: 48,
    });

    renderWithQueryClient(<RunProgressDock />);

    const compactPill = await screen.findByTestId("run-dock-compact-pill");
    expect(compactPill).toHaveClass("bg-white", "dark:bg-[#161e2e]");
    assertDomSolidSurfacesAndZeroNestedInteractives(compactPill);

    fireEvent.click(within(compactPill).getByTestId("run-dock-expand-btn"));

    const dock = await screen.findByTestId("run-progress-dock");
    const copyBtn = within(dock).getByTestId("run-dock-copy-summary-btn");
    expect(copyBtn).toHaveClass("bg-slate-50", "dark:bg-[#1e293b]");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");
    assertDomSolidSurfacesAndZeroNestedInteractives(dock);
  });
});

describe("Block 2B — AppNav (2 behavioral tests)", () => {
  it("9. renders Tools dropdown Engine Ready banner with solid emerald Telemetry link (dark:hover:bg-[#14352c]) and zero nested interactives", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({ ok: true, model: "qwen3.5:9b" }),
    );

    const { container } = renderWithQueryClient(<AppNav />);

    fireEvent.click(screen.getByRole("button", { name: /tools/i }));
    const statusRow = await screen.findByTestId("app-nav-tools-engine-status");
    await waitFor(() =>
      expect(statusRow).toHaveAttribute("data-engine-state", "ready"),
    );

    expect(statusRow).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");
    const link = within(statusRow).getByTestId("app-nav-tools-engine-link");
    expect(link).toHaveAttribute("href", "/observability");
    expect(link.className).toContain("dark:hover:bg-[#14352c]");
    expect(link.className).not.toContain("emerald-900/60");

    assertDomSolidSurfacesAndZeroNestedInteractives(container);
  });

  it("10. renders Tools Engine Offline solid rose banner and solid armed Price Level Alerts popover with zero nested interactives", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValue(
      makeHealth({ ok: false, label: "Engine offline", hint: "Start Ollama" }),
    );
    upsertSingleLevelAlert({
      id: "alert-nvda-stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Stop Loss",
      price: 175,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 192,
    });

    const { container } = renderWithQueryClient(<AppNav />);

    fireEvent.click(screen.getByRole("button", { name: /tools/i }));
    const statusRow = await screen.findByTestId("app-nav-tools-engine-status");
    await waitFor(() =>
      expect(statusRow).toHaveAttribute("data-engine-state", "offline"),
    );
    expect(statusRow).toHaveClass("bg-rose-50", "dark:bg-[#2a1219]");

    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = await screen.findByRole("dialog", {
      name: /price level alerts/i,
    });
    expect(popover).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    assertDomSolidSurfacesAndZeroNestedInteractives(container);
    assertDomSolidSurfacesAndZeroNestedInteractives(popover);
  });
});

describe("Block 2C — KeyboardShortcuts (2 behavioral tests)", () => {
  it("11. opens solid Keyboard Shortcuts dialog over bg-black/45 scrim and renders crisp solid shortcuts-filter-clear hover classes with zero nested interactives", async () => {
    renderWithQueryClient(<KeyboardShortcuts />);

    fireEvent.keyDown(window, { key: "?" });

    const modal = await screen.findByTestId("keyboard-shortcuts-modal");
    const backdrop = screen.getByTestId("keyboard-shortcuts-backdrop");
    expect(backdrop).toHaveClass(
      "fixed",
      "inset-0",
      "bg-black/45",
      "dark:bg-black/65",
    );
    expect(modal).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    const filterInput = within(modal).getByTestId("shortcuts-filter-input");
    fireEvent.change(filterInput, { target: { value: "blitz" } });

    const clearBtn = within(modal).getByTestId("shortcuts-filter-clear");
    expect(clearBtn.className).toContain("hover:bg-slate-200");
    expect(clearBtn.className).toContain("dark:hover:bg-[#1e293b]");
    expect(clearBtn.className).not.toContain("/70");

    fireEvent.click(clearBtn);
    expect(
      within(modal).queryByTestId("shortcuts-filter-clear"),
    ).not.toBeInTheDocument();

    assertDomSolidSurfacesAndZeroNestedInteractives(modal);
  });

  it("12. renders solid brushed-gold scope filter, emerald Copy Cheat-Sheet confirmation, and solid G-chord indicator pill with zero nested interactives", async () => {
    renderWithQueryClient(<KeyboardShortcuts />);

    fireEvent.keyDown(window, { key: "?" });
    const modal = await screen.findByTestId("keyboard-shortcuts-modal");

    const blitzScopeBtn = within(modal).getByTestId("shortcuts-scope-blitz");
    fireEvent.click(blitzScopeBtn);
    expect(blitzScopeBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    );

    const copyBtn = within(modal).getByTestId("shortcuts-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveClass("bg-emerald-50", "dark:bg-[#0f2922]");
    assertDomSolidSurfacesAndZeroNestedInteractives(modal);

    // Close modal and trigger G navigation chord pill
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(
        screen.queryByTestId("keyboard-shortcuts-modal"),
      ).not.toBeInTheDocument(),
    );

    fireEvent.keyDown(document, { key: "g" });
    const chordPill = await screen.findByRole("status");
    expect(chordPill).toHaveClass("bg-white", "dark:bg-[#161e2e]");
    assertDomSolidSurfacesAndZeroNestedInteractives(chordPill);
  });
});

describe("Block 2D — MarketSessionPulseBar (2 behavioral tests)", () => {
  it("13. renders live HKEX session dot with solid pulsing halo (bg-emerald-300 dark:bg-emerald-700) and opens solid desk clock popover with zero nested interactives", async () => {
    // 2026-06-15 02:15 UTC = Monday 10:15 HKT -> HKEX LIVE
    const liveDate = new Date("2026-06-15T02:15:00Z");
    const { container } = renderWithQueryClient(
      <MarketSessionPulseBar compact now={liveDate} />,
    );

    const trigger = screen.getByTestId("live-session-pulse");
    expect(trigger).toHaveAttribute("data-live", "true");
    const liveDot = screen.getByTestId("live-session-pulse-dot");
    expect(liveDot.innerHTML).toContain("bg-emerald-300");
    expect(liveDot.innerHTML).toContain("dark:bg-emerald-700");
    expect(liveDot.innerHTML).not.toContain("/45");

    fireEvent.click(trigger);
    const popover = await screen.findByTestId("session-clock-popover");
    expect(popover).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    assertDomSolidSurfacesAndZeroNestedInteractives(container);
    assertDomSolidSurfacesAndZeroNestedInteractives(popover);
  });

  it("14. renders non-live session neutral dot with solid bg-slate-400 (zero bg-slate-400/80), drawer card surface, and ritual tab switching with zero nested interactives", async () => {
    // 2026-06-13 02:00 UTC = Saturday 10:00 HKT -> Weekend
    const weekendDate = new Date("2026-06-13T02:00:00Z");
    const { container } = renderWithQueryClient(
      <MarketSessionPulseBar now={weekendDate} />,
    );

    const trigger = screen.getByTestId("live-session-pulse");
    expect(trigger).toHaveAttribute("data-live", "false");
    expect(trigger).toHaveClass("bg-slate-50", "dark:bg-[#1e293b]");
    expect(trigger.innerHTML).toContain("bg-slate-400");
    expect(trigger.innerHTML).not.toContain("bg-slate-400/80");

    fireEvent.click(trigger);
    const popover = await screen.findByTestId("session-clock-popover");
    const lunchTab = within(popover).getByTestId("session-ritual-tab-lunch");
    fireEvent.click(lunchTab);
    expect(lunchTab).toHaveClass("bg-[#fef9eb]", "dark:bg-[#241d0c]");

    assertDomSolidSurfacesAndZeroNestedInteractives(container);
    assertDomSolidSurfacesAndZeroNestedInteractives(popover);
  });
});

describe("Block 2E — OvernightDock (2 behavioral tests)", () => {
  it("15. renders active overnight dock with solid dark:bg-[#1e293b] Copy Summary button transitioning to solid emerald on copy with zero nested interactives", async () => {
    mockUseOvernight.mockReturnValue({
      status: makeOvernightStatus({
        running: true,
        mode: "once",
        tickers: ["NVDA", "0700.HK"],
        currentTicker: "NVDA",
        currentIndex: 0,
        cycle: 1,
        completedRuns: 1,
        startedAt: Date.now() - 12_000,
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });

    renderWithQueryClient(<OvernightDock />);

    const dock = screen.getByTestId("overnight-dock");
    expect(dock).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    const copyBtn = within(dock).getByTestId("overnight-dock-copy-btn");
    expect(copyBtn).toHaveClass("bg-slate-50", "dark:bg-[#1e293b]");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn).toHaveClass("bg-emerald-50", "dark:bg-[#0d241b]");
    assertDomSolidSurfacesAndZeroNestedInteractives(dock);
  });

  it("16. renders partial/error overnight dock with solid amber warning, collapses to solid pill, and dismisses cleanly with zero nested interactives", () => {
    mockUseOvernight.mockReturnValue({
      status: makeOvernightStatus({
        running: false,
        mode: "once",
        tickers: ["0700.HK"],
        completedRuns: 1,
        failedRuns: 1,
        startedAt: Date.now() - 45_000,
        lastError: "Rate limit hit on 0700.HK",
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });

    renderWithQueryClient(<OvernightDock />);

    const dock = screen.getByTestId("overnight-dock");
    const errBox = within(dock).getByTestId("overnight-dock-error");
    expect(errBox).toHaveClass("bg-amber-50", "dark:bg-[#241d0c]");
    assertDomSolidSurfacesAndZeroNestedInteractives(dock);

    fireEvent.click(within(dock).getByTestId("overnight-dock-toggle-btn"));
    const pill = screen.getByTestId("overnight-dock-pill");
    expect(pill).toHaveClass("bg-white", "dark:bg-[#161e2e]");
    assertDomSolidSurfacesAndZeroNestedInteractives(pill);

    fireEvent.click(within(pill).getByTestId("overnight-dock-dismiss-btn"));
    expect(screen.queryByTestId("overnight-dock-pill")).not.toBeInTheDocument();
  });
});

describe("Block 2F — PortfolioCopilotPanel (2 behavioral tests)", () => {
  it("17. renders Import CSV modal with standardized bg-black/55 dark:bg-black/70 scrim (zero bg-slate-950/60) and solid dialog surface with zero nested interactives", async () => {
    const { container } = renderWithQueryClient(<PortfolioCopilotPanel />);

    fireEvent.click(screen.getByTestId("portfolio-import-csv-btn"));
    const modal = await screen.findByTestId("portfolio-import-csv-modal");
    const scrim = modal.parentElement;

    expect(scrim).not.toBeNull();
    expect(scrim).toHaveClass(
      "fixed",
      "inset-0",
      "bg-black/55",
      "dark:bg-black/70",
    );
    expect(scrim?.className).not.toContain("bg-slate-950/60");
    expect(modal).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    assertDomSolidSurfacesAndZeroNestedInteractives(container);
  });

  it("18. renders US (NVDA) and HKEX (0700.HK) portfolio holdings & tabs with crisp solid Light/Dark surfaces and zero nested interactives", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 20, avgCost: 140 });
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 100, avgCost: 390 });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeSignalCard("NVDA", 195), makeSignalCard("0700.HK", 480)],
      total: 2,
      page: 1,
      page_size: 100,
    });

    const { container } = renderWithQueryClient(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-NVDA")).toBeInTheDocument();
      expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
    });

    const holdingsTab = screen.getByTestId("portfolio-tab-holdings");
    expect(holdingsTab).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
    );

    assertDomSolidSurfacesAndZeroNestedInteractives(container);
  });
});

describe("Block 2G — PortfolioPaydayDcaCard (1 behavioral test)", () => {
  it("19. renders lot-constrained disabled Record Payday Fill button with crisp solid dark:bg-[#1e293b] (zero dark:bg-slate-800/60) and zero nested interactives", () => {
    const lotConstrainedHoldings: PaydayDcaHoldingInput[] = [
      {
        ticker: "0700.HK",
        shares: 100,
        spotPrice: 390,
        currency: "HKD",
        boardLot: 100,
      },
    ];

    const { container } = renderWithQueryClient(
      <PortfolioPaydayDcaCard
        holdings={lotConstrainedHoldings}
        displayCurrency="HKD"
        fxRate={7.78}
        maxSingleNameCapPct={100}
      />,
    );

    const card = screen.getByTestId("portfolio-payday-dca-card");
    expect(card).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    const applyBtn = screen.getByTestId("payday-apply-plan-btn");
    expect(applyBtn).toBeDisabled();
    expect(applyBtn).toHaveClass("bg-slate-100", "dark:bg-[#1e293b]");
    expect(applyBtn.className).not.toContain("dark:bg-slate-800/60");

    assertDomSolidSurfacesAndZeroNestedInteractives(container);
  });
});

describe("Block 2H — TickerDeskJumpBar (1 behavioral test)", () => {
  it("20. renders solid sticky jump bar, jumpbar-in-book-badge with solid hover:bg-emerald-100 (zero /80), solid note popover, and zero nested interactives", async () => {
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 385 });

    const { container } = renderWithQueryClient(
      <TickerDeskJumpBar ticker="0700.HK" onOpenBuyCheck={vi.fn()} />,
    );

    const bar = screen.getByTestId("ticker-desk-jump-bar");
    expect(bar).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    const inBookBadge = within(bar).getByTestId("jumpbar-in-book-badge");
    expect(inBookBadge).toHaveTextContent("In Book · 200 sh");
    expect(inBookBadge.className).toContain("hover:bg-emerald-100");
    expect(inBookBadge.className).not.toContain("hover:bg-emerald-100/80");

    fireEvent.click(within(bar).getByTestId("jump-bar-note-btn"));
    const notePopover = await screen.findByTestId("ticker-note-popover");
    expect(notePopover).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    assertDomSolidSurfacesAndZeroNestedInteractives(container);
    assertDomSolidSurfacesAndZeroNestedInteractives(notePopover);
  });
});
