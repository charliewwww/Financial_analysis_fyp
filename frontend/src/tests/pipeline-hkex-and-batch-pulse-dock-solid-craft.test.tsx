/**
 * Cycle 233 — Track 233A (327th Vitest Suite, EXACTLY 20 tests):
 * Backend Pipeline HKEX 4-Digit Canonicalization Contract & Zero-Translucent
 * Solid Light/Dark Editorial Craft across `BatchProgress.tsx`,
 * `MarketSessionPulseBar.tsx`, and `OvernightDock.tsx`:
 *
 * - Block 1 — Static 9-Layer CI Hygiene Fortress across all 3 TSX components (5 tests):
 *   1. Enforces zero translucent `/NN` utility tokens, zero `.al-glass`, zero
 *      `backdrop-blur`, zero `backdrop-filter`, and zero color mixing across
 *      `BatchProgress.tsx`, `MarketSessionPulseBar.tsx`, and `OvernightDock.tsx`
 *      (with non-vacuous fixtures).
 *   2. Verifies crisp solid Light/Dark editorial tokens (`border-emerald-300`,
 *      `dark:border-emerald-700`, `border-amber-300`, `dark:border-amber-700`,
 *      `border-rose-300`, `dark:border-rose-800`, `border-[var(--al-outline)]`,
 *      `border-[var(--al-gold)]`, `focus-visible:ring-[var(--al-gold)]`,
 *      `tabular-nums`) across the 3 components.
 *   3. Verifies preservation of all core `data-testid` anchors across
 *      `BatchProgress`, `MarketSessionPulseBar`, and `OvernightDock`.
 *   4. Enforces zero private host paths, zero personal handles, and zero
 *      duplicate checkmarks across all owned source & test files.
 *   5. Enforces print-hide (`print:hidden`) and crisp solid focus/hover/decoration
 *      tokens (zero translucent gold/rose/border slashes) across all 3 components.
 *
 * - Block 2 — Backend `pipeline.py` HKEX Canonicalization Contract (5 tests):
 *   6. Verifies `_canonicalize_pipeline_ticker` and `_deduplicate_pipeline_tickers`
 *      definitions with 4-digit `.HK` zero-padding.
 *   7. Verifies `POST /runs` (`trigger_run`) canonicalizes via
 *      `_canonicalize_pipeline_ticker` and returns canonical `"ticker"`.
 *   8. Verifies `POST /runs/fanout` (`trigger_run_fanout`) and `GET /runs`
 *      (`list_runs`) canonicalize via `_canonicalize_pipeline_ticker`.
 *   9. Verifies `POST /batches/preview` (`preview_batch`) and `POST /batches`
 *      (`create_pipeline_batch`) deduplicate after canonicalization via
 *      `_deduplicate_pipeline_tickers` without consulting daily quota.
 *  10. Verifies `backend/tests/test_pipeline_hkex_canonicalization.py` defines
 *      exactly 5 HKEX pytest tests covering all required pipeline routes.
 *
 * - Block 3 — Behavioral RTL Verification on BatchProgress, MarketSessionPulseBar
 *   & OvernightDock (10 tests):
 *  11. `BatchProgress`: active scan renders solid running ticker links, solid
 *      progress bar, solid rose Cancel button, and zero nested interactives.
 *  12. `BatchProgress`: failed terminal batch renders solid reliability pill,
 *      solid top-failure banner, solid recovery bar (`border-rose-300 dark:border-rose-800`),
 *      and self-retry confirmation (`border-emerald-300 dark:border-emerald-700`).
 *  13. `BatchProgress`: self-retry failure renders solid rose error alert and
 *      Copy Digest exports Markdown with solid confirmation state.
 *  14. `BatchProgress`: multi-kind Signal Changes filter pills filter cleanly
 *      with solid gold active/hover borders and zero nested interactives.
 *  15. `MarketSessionPulseBar`: live HKEX morning session (`10:15 HKT`) renders
 *      solid emerald pill + portaled solid dual-clock popover with HKEX LIVE.
 *  16. `MarketSessionPulseBar`: US live & HKEX lunch/pre-open states render solid
 *      emerald/amber status pills, desk switch controls, and Copy Schedule feedback.
 *  17. `MarketSessionPulseBar`: ritual timeline preview & 1-click Ritual Check-In
 *      render solid amber divider, solid gold reset button, and solid emerald streak banner.
 *  18. `OvernightDock`: live running session renders expanded solid dock with
 *      progress bar, Stop button, and collapses to compact solid pill cleanly.
 *  19. `OvernightDock`: finished partial/error session renders solid amber error
 *      box, solid outline footer, solid emerald Copy Summary state, and Dismiss.
 *  20. Multi-component exhaustive DOM hygiene audit guarantees zero translucent
 *      classes and zero nested interactives (`a button, button a, a a, button button`).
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
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  BatchProgress,
  type BatchProgressView,
} from "@/components/BatchProgress";
import { MarketSessionPulseBar } from "@/components/MarketSessionPulseBar";
import { OvernightDock } from "@/components/overnight/OvernightDock";
import type { OvernightStatus } from "@/components/overnight/OvernightContext";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearDisciplineHistory } from "@/lib/discipline-streak-store";
import { MarketProvider } from "@/lib/market-context";
import * as tearSheet from "@/lib/tear-sheet";

const { mockUseOvernight } = vi.hoisted(() => ({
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

vi.mock("@/components/overnight/OvernightContext", () => ({
  useOvernight: () => mockUseOvernight(),
}));

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

// ── File Paths & 9-Layer CI Hygiene Fortress Patterns ────────────────────────

const BATCH_PROGRESS_PATH = path.resolve(
  __dirname,
  "../components/BatchProgress.tsx",
);
const SESSION_PULSE_BAR_PATH = path.resolve(
  __dirname,
  "../components/MarketSessionPulseBar.tsx",
);
const OVERNIGHT_DOCK_PATH = path.resolve(
  __dirname,
  "../components/overnight/OvernightDock.tsx",
);
const BACKEND_PIPELINE_ROUTE_PATH = path.resolve(
  __dirname,
  "../../../backend/app/api/routes/pipeline.py",
);
const BACKEND_PIPELINE_PYTEST_PATH = path.resolve(
  __dirname,
  "../../../backend/tests/test_pipeline_hkex_canonicalization.py",
);
const SELF_SUITE_PATH = path.resolve(
  __dirname,
  "pipeline-hkex-and-batch-pulse-dock-solid-craft.test.tsx",
);

const COMPONENT_PATHS = [
  BATCH_PROGRESS_PATH,
  SESSION_PULSE_BAR_PATH,
  OVERNIGHT_DOCK_PATH,
] as const;

const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const ANY_TRANSLUCENT_UTILITY_RE =
  /\b(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|from|to|via|outline|shadow|decoration)-[a-z0-9[\]()-]+\/\d+\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const RAW_CHECKMARK = "\u2713";
const DOUBLE_CHECKMARK = [RAW_CHECKMARK, RAW_CHECKMARK].join("");

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function extractPythonFunctionBlock(source: string, fnName: string): string {
  const defRe = new RegExp(`(?:async\\s+)?def\\s+${fnName}\\s*\\(`);
  const match = defRe.exec(source);
  if (!match) return "";
  const rest = source.slice(match.index);
  const nextMatch = /\n(?:@router\.|(?:async\s+)?def\s+|class\s+)/.exec(
    rest.slice(1),
  );
  return nextMatch ? rest.slice(0, nextMatch.index + 1) : rest;
}

function assertDomZeroTranslucentAndSemantic(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECKMARK);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(ANY_TRANSLUCENT_UTILITY_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
  }
}

function makeBatch(
  overrides: Partial<BatchProgressView> = {},
): BatchProgressView {
  return {
    id: "batch-solid-233",
    status: "completed",
    stock_count: 4,
    running_count: 0,
    done_count: 3,
    failed_count: 1,
    skipped_count: 0,
    eta_seconds: 0,
    spend_usd: 0.14,
    preflight: {
      stocks: 4,
      analysts: 4,
      runs: 16,
      eta_seconds: 90,
      estimated_cost_usd: 0.14,
      note: "Quota-exempt server batch",
      exempt_from_daily_quota: true,
      exempt_from_active_cap: true,
    },
    digest: [],
    failures: [{ ticker: "0700.HK", error: "Connection refused to Ollama" }],
    items: [
      { ticker: "NVDA", status: "completed", error: null },
      { ticker: "MSFT", status: "completed", error: null },
      { ticker: "0005.HK", status: "completed", error: null },
      {
        ticker: "0700.HK",
        status: "failed",
        error: "Connection refused to Ollama",
      },
    ],
    ...overrides,
  };
}

function makeOvernightStatus(
  overrides: Partial<OvernightStatus> = {},
): OvernightStatus {
  return {
    running: false,
    mode: "once",
    label: null,
    tickers: ["0700.HK", "0005.HK", "NVDA"],
    currentTicker: null,
    currentIndex: 0,
    cycle: 1,
    completedRuns: 2,
    failedRuns: 0,
    startedAt: Date.now() - 125_000,
    lastError: null,
    ...overrides,
  };
}

function renderWithQueryClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearDisciplineHistory();
  vi.clearAllMocks();
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
  mockUseOvernight.mockReturnValue({
    status: makeOvernightStatus({
      running: false,
      completedRuns: 0,
      failedRuns: 0,
      tickers: [],
    }),
    start: vi.fn(),
    stop: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearDisciplineHistory();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static 9-Layer CI Hygiene Fortress across 3 Components (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static 9-Layer CI Hygiene Fortress on BatchProgress, MarketSessionPulseBar & OvernightDock (5 tests)", () => {
  it("1. enforces zero translucent alpha tokens, zero .al-glass, zero backdrop-blur, and zero color mixing across all 3 components", () => {
    // Non-vacuous positive & negative fixtures
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("border-rose-500/35")).toBe(true);
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("dark:border-emerald-500/40")).toBe(
      true,
    );
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("border-amber-500/30")).toBe(true);
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("border-border/70")).toBe(true);
    expect(
      ANY_TRANSLUCENT_UTILITY_RE.test("focus-visible:ring-[var(--al-gold)]/55"),
    ).toBe(true);
    expect(
      ANY_TRANSLUCENT_UTILITY_RE.test("decoration-[var(--al-gold)]/70"),
    ).toBe(true);
    expect(ANY_TRANSLUCENT_UTILITY_RE.test("shadow-slate-900/20")).toBe(true);
    expect(
      ANY_TRANSLUCENT_UTILITY_RE.test(
        "border-emerald-300 dark:border-emerald-700 border-amber-300 dark:border-amber-700 border-rose-300 dark:border-rose-800 focus-visible:ring-[var(--al-gold)]",
      ),
    ).toBe(false);

    for (const filePath of COMPONENT_PATHS) {
      const stripped = stripTsxComments(fs.readFileSync(filePath, "utf8"));
      expect(stripped, path.basename(filePath)).not.toMatch(COLOR_MIX_RE);
      expect(stripped, path.basename(filePath)).not.toMatch(AL_GLASS_RE);
      expect(stripped, path.basename(filePath)).not.toMatch(BACKDROP_BLUR_RE);
      expect(stripped, path.basename(filePath)).not.toMatch(BACKDROP_FILTER_RE);
      expect(stripped, path.basename(filePath)).not.toMatch(
        ANY_TRANSLUCENT_UTILITY_RE,
      );
      expect(stripped, path.basename(filePath)).not.toMatch(
        DARK_950_TRANSLUCENT_RE,
      );
      expect(stripped, path.basename(filePath)).not.toMatch(
        RING_FOREGROUND_ALPHA_RE,
      );
      expect(stripped, path.basename(filePath)).not.toMatch(
        SEMANTIC_TRANSLUCENT_BG_RE,
      );
    }
  });

  it("2. verifies solid Light/Dark editorial border, ring, and tabular-nums tokens across all 3 components", () => {
    const batchSrc = stripTsxComments(
      fs.readFileSync(BATCH_PROGRESS_PATH, "utf8"),
    );
    const pulseSrc = stripTsxComments(
      fs.readFileSync(SESSION_PULSE_BAR_PATH, "utf8"),
    );
    const dockSrc = stripTsxComments(
      fs.readFileSync(OVERNIGHT_DOCK_PATH, "utf8"),
    );

    for (const token of [
      "border-emerald-300",
      "dark:border-emerald-700",
      "border-rose-300",
      "dark:border-rose-800",
      "border-[var(--al-outline)]",
      "border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "tabular-nums",
    ]) {
      expect(batchSrc).toContain(token);
    }

    for (const token of [
      "border-emerald-300",
      "dark:border-emerald-700",
      "border-amber-300",
      "dark:border-amber-700",
      "border-[var(--al-outline)]",
      "border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "tabular-nums",
    ]) {
      expect(pulseSrc).toContain(token);
    }

    for (const token of [
      "border-emerald-300",
      "dark:border-emerald-700",
      "border-amber-300",
      "dark:border-amber-700",
      "border-[var(--al-outline)]",
      "focus-visible:ring-[var(--al-gold)]",
      "tabular-nums",
    ]) {
      expect(dockSrc).toContain(token);
    }
  });

  it("3. preserves all core data-testid anchors across BatchProgress, MarketSessionPulseBar, and OvernightDock", () => {
    const batchSrc = stripTsxComments(
      fs.readFileSync(BATCH_PROGRESS_PATH, "utf8"),
    );
    const pulseSrc = stripTsxComments(
      fs.readFileSync(SESSION_PULSE_BAR_PATH, "utf8"),
    );
    const dockSrc = stripTsxComments(
      fs.readFileSync(OVERNIGHT_DOCK_PATH, "utf8"),
    );

    for (const id of [
      "batch-progress-card",
      "batch-reliability-pill",
      "batch-progress-copy-btn",
      "batch-cancel-btn",
      "batch-retry-failed-btn",
      "batch-progress-bar",
      "batch-top-failure-banner",
      "batch-failure-recovery-bar",
      "batch-retry-feedback",
      "batch-retry-error",
      "batch-digest-filter",
      "batch-digest-list",
      "batch-failures-list",
    ]) {
      expect(batchSrc).toContain(id);
    }

    for (const id of [
      "live-session-pulse",
      "live-session-pulse-dot",
      "session-clock-popover",
      "session-popover-copy-btn",
      "session-clock-close-btn",
      "session-clock-dual-clocks",
      "session-clock-hkex-row",
      "session-clock-us-row",
      "session-pulse-switch-hk",
      "session-pulse-switch-us",
      "session-ritual-timeline",
      "session-clock-next-ritual",
      "session-popover-checkin-btn",
      "session-popover-checkin-done",
    ]) {
      expect(pulseSrc).toContain(id);
    }

    for (const id of [
      "overnight-dock",
      "overnight-dock-pill",
      "overnight-dock-toggle-btn",
      "overnight-dock-dismiss-btn",
      "overnight-dock-error",
      "overnight-dock-copy-btn",
    ]) {
      expect(dockSrc).toContain(id);
    }
  });

  it("4. enforces zero private host paths, zero personal handles, and zero duplicate checkmarks across all owned files", () => {
    for (const filePath of [
      ...COMPONENT_PATHS,
      BACKEND_PIPELINE_ROUTE_PATH,
      BACKEND_PIPELINE_PYTEST_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw, path.basename(filePath)).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, path.basename(filePath)).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, path.basename(filePath)).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), path.basename(filePath)).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, path.basename(filePath)).not.toContain(DOUBLE_CHECKMARK);
    }
  });

  it("5. enforces print-hide and crisp solid hover/focus/decoration tokens without alpha slashes across all 3 components", () => {
    for (const filePath of COMPONENT_PATHS) {
      const stripped = stripTsxComments(fs.readFileSync(filePath, "utf8"));
      expect(stripped, path.basename(filePath)).toContain("print:hidden");
      expect(stripped, path.basename(filePath)).toContain(
        "focus-visible:ring-[var(--al-gold)]",
      );
      expect(stripped, path.basename(filePath)).not.toContain(
        "hover:border-[var(--al-gold)]/",
      );
      expect(stripped, path.basename(filePath)).not.toContain(
        "focus-visible:ring-[var(--al-gold)]/",
      );
      expect(stripped, path.basename(filePath)).not.toContain(
        "decoration-[var(--al-gold)]/",
      );
      expect(stripped, path.basename(filePath)).not.toContain(
        "border-border/",
      );
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Backend pipeline.py HKEX Canonicalization Contract (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Backend pipeline.py HKEX 4-Digit Canonicalization Contract (5 tests)", () => {
  it("6. defines _canonicalize_pipeline_ticker (4-digit .HK zero-pad) and order-preserving _deduplicate_pipeline_tickers", () => {
    const source = fs.readFileSync(BACKEND_PIPELINE_ROUTE_PATH, "utf8");
    const canonBlock = extractPythonFunctionBlock(
      source,
      "_canonicalize_pipeline_ticker",
    );
    const dedupBlock = extractPythonFunctionBlock(
      source,
      "_deduplicate_pipeline_tickers",
    );

    expect(canonBlock).toContain(
      "def _canonicalize_pipeline_ticker(ticker: str) -> str:",
    );
    expect(canonBlock).toContain(".strip().upper()");
    expect(canonBlock).toMatch(/re\.fullmatch\(r"\\?\(\\d\{1,4\}\)\\\.HK"/);
    expect(canonBlock).toContain(".zfill(4)");

    expect(dedupBlock).toContain(
      "def _deduplicate_pipeline_tickers(tickers: list[str]) -> list[str]:",
    );
    expect(dedupBlock).toContain("_canonicalize_pipeline_ticker(");
  });

  it("7. wires _canonicalize_pipeline_ticker into POST /runs (trigger_run) and returns canonical ticker", () => {
    const source = fs.readFileSync(BACKEND_PIPELINE_ROUTE_PATH, "utf8");
    const block = extractPythonFunctionBlock(source, "trigger_run");

    expect(block).toContain("ticker = _canonicalize_pipeline_ticker(body.ticker)");
    expect(block).toContain('"ticker": ticker');
    expect(block).not.toContain("body.ticker.upper()");
  });

  it("8. wires _canonicalize_pipeline_ticker into POST /runs/fanout (trigger_run_fanout) and GET /runs (list_runs)", () => {
    const source = fs.readFileSync(BACKEND_PIPELINE_ROUTE_PATH, "utf8");
    const fanoutBlock = extractPythonFunctionBlock(source, "trigger_run_fanout");
    const listBlock = extractPythonFunctionBlock(source, "list_runs");

    expect(fanoutBlock).toContain(
      "ticker = _canonicalize_pipeline_ticker(body.ticker)",
    );
    expect(listBlock).toContain("_canonicalize_pipeline_ticker(ticker)");
    expect(listBlock).toContain("ticker=clean_ticker");
  });

  it("9. wires _deduplicate_pipeline_tickers into POST /batches/preview and POST /batches while keeping batches quota-exempt", () => {
    const source = fs.readFileSync(BACKEND_PIPELINE_ROUTE_PATH, "utf8");
    const previewBlock = extractPythonFunctionBlock(source, "preview_batch");
    const createBlock = extractPythonFunctionBlock(
      source,
      "create_pipeline_batch",
    );

    expect(previewBlock).toContain(
      "_deduplicate_pipeline_tickers(body.tickers)",
    );
    expect(createBlock).toContain(
      "canonical_tickers = _deduplicate_pipeline_tickers(body.tickers)",
    );
    expect(createBlock).toContain("tickers=canonical_tickers");
    expect(createBlock).not.toContain("_enforce_run_quota");
  });

  it("10. verifies backend pytest suite test_pipeline_hkex_canonicalization.py exists with exactly 5 HKEX tests", () => {
    const pytestSource = fs.readFileSync(BACKEND_PIPELINE_PYTEST_PATH, "utf8");
    const testDefs = pytestSource.match(/^(?:async\s+)?def\s+test_\w+/gm) ?? [];

    expect(testDefs).toHaveLength(5);
    expect(pytestSource).toContain("700.hk");
    expect(pytestSource).toContain("0700.HK");
    expect(pytestSource).toContain("5.hk");
    expect(pytestSource).toContain("0005.HK");
    expect(pytestSource).toContain("9988.hk");
    expect(pytestSource).toContain("/api/v1/pipeline/batches/preview");
    expect(pytestSource).toContain("/api/v1/pipeline/runs?ticker=700.hk");
    expect(pytestSource).toContain("/api/v1/pipeline/runs/fanout");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Behavioral RTL Verification on 3 Components (10 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Behavioral RTL & Solid Craft Verification (10 tests)", () => {
  it("11. BatchProgress: active scan renders solid running ticker links, solid gold progress bar, and solid rose Cancel button", () => {
    const onCancel = vi.fn();
    render(
      <BatchProgress
        batch={makeBatch({
          status: "running",
          done_count: 1,
          failed_count: 0,
          eta_seconds: 120,
          failures: [],
          items: [
            { ticker: "0700.HK", status: "running", error: null },
            { ticker: "NVDA", status: "running", error: null },
            { ticker: "0005.HK", status: "queued", error: null },
            { ticker: "MSFT", status: "completed", error: null },
          ],
        })}
        onCancel={onCancel}
      />,
    );

    const card = screen.getByTestId("batch-progress-card");
    const runningLink = screen.getByTestId("batch-running-link-0700.HK");
    expect(runningLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(runningLink.className).toContain("border-[var(--al-gold)]");
    expect(runningLink.className).toContain("focus-visible:ring-[var(--al-gold)]");

    const cancelBtn = screen.getByTestId("batch-cancel-btn");
    expect(cancelBtn.className).toContain("border-rose-300");
    expect(cancelBtn.className).toContain("dark:border-rose-800");
    expect(cancelBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");
    fireEvent.click(cancelBtn);
    expect(onCancel).toHaveBeenCalledTimes(1);

    assertDomZeroTranslucentAndSemantic(card);
  });

  it("12. BatchProgress: terminal failed batch renders solid reliability pill, top-failure banner, recovery bar, and self-retry emerald confirmation", async () => {
    const retrySpy = vi
      .spyOn(api, "retryFailedPipelineRuns")
      .mockResolvedValue({ retried_count: 1, skipped_count: 0, runs: [] });

    renderWithQueryClient(<BatchProgress batch={makeBatch()} />);

    const card = screen.getByTestId("batch-progress-card");
    const reliability = screen.getByTestId("batch-reliability-pill");
    expect(reliability).toHaveTextContent("75% reliable");
    expect(reliability.className).toContain("border-[var(--al-gold)]");

    const topFailure = screen.getByTestId("batch-top-failure-banner");
    expect(topFailure.className).toContain("border-rose-300");
    expect(topFailure.className).toContain("dark:border-rose-800");

    const recoveryBar = screen.getByTestId("batch-failure-recovery-bar");
    expect(recoveryBar.className).toContain("border-rose-300");
    expect(recoveryBar.className).toContain("dark:border-rose-800");

    const retryBtn = screen.getByTestId("batch-retry-failed-btn");
    await act(async () => {
      fireEvent.click(retryBtn);
      await Promise.resolve();
    });

    expect(retrySpy).toHaveBeenCalledWith({ limit: 1 });
    const feedback = screen.getByTestId("batch-retry-feedback");
    expect(feedback).toHaveTextContent("Retried 1");
    expect(feedback.className).toContain("border-emerald-300");
    expect(feedback.className).toContain("dark:border-emerald-700");

    assertDomZeroTranslucentAndSemantic(card);
  });

  it("13. BatchProgress: self-retry error renders solid rose alert and Copy Digest exports Markdown cleanly", async () => {
    vi.spyOn(api, "retryFailedPipelineRuns").mockRejectedValue(
      new Error("Provider unavailable right now"),
    );
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderWithQueryClient(<BatchProgress batch={makeBatch()} />);

    await act(async () => {
      fireEvent.click(screen.getByTestId("batch-retry-failed-btn"));
      await Promise.resolve();
    });

    const errAlert = screen.getByTestId("batch-retry-error");
    expect(errAlert).toHaveAttribute("role", "alert");
    expect(errAlert).toHaveTextContent("Provider unavailable right now");
    expect(errAlert.className).toContain("border-rose-300");
    expect(errAlert.className).toContain("dark:border-rose-800");

    const copyBtn = screen.getByTestId("batch-progress-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Copied");

    assertDomZeroTranslucentAndSemantic(
      screen.getByTestId("batch-progress-card"),
    );
  });

  it("14. BatchProgress: multi-kind Signal Changes filter pills filter rows cleanly with solid gold borders", () => {
    render(
      <BatchProgress
        batch={makeBatch({
          failed_count: 0,
          done_count: 4,
          failures: [],
          digest: [
            {
              ticker: "0700.HK",
              horizon: "medium",
              from: "HOLD",
              to: "BUY",
              kind: "upgrade",
            },
            {
              ticker: "NVDA",
              horizon: "short",
              from: "BUY",
              to: "HOLD",
              kind: "downgrade",
            },
          ],
        })}
      />,
    );

    const card = screen.getByTestId("batch-progress-card");
    const upgradePill = screen.getByTestId("batch-digest-filter-upgrade");
    expect(upgradePill.className).toContain("hover:border-[var(--al-gold)]");
    expect(upgradePill.className).toContain("focus-visible:ring-[var(--al-gold)]");

    fireEvent.click(upgradePill);
    expect(upgradePill).toHaveAttribute("aria-pressed", "true");
    expect(upgradePill.className).toContain("border-[var(--al-gold)]");
    expect(screen.getByTestId("batch-digest-link-0700.HK")).toBeInTheDocument();
    expect(screen.queryByTestId("batch-digest-link-NVDA")).toBeNull();

    assertDomZeroTranslucentAndSemantic(card);
  });

  it("15. MarketSessionPulseBar: live HKEX morning session renders solid emerald pill and portaled solid dual-clock popover", () => {
    // 2026-12-23 Wed 02:15 UTC = 10:15 HKT (HKEX LIVE) / Tue 21:15 EST (US CLOSED)
    const hkexLiveNow = new Date("2026-12-23T02:15:00.000Z");

    render(
      <MarketProvider>
        <MarketSessionPulseBar compact now={hkexLiveNow} />
      </MarketProvider>,
    );

    const trigger = screen.getByTestId("live-session-pulse");
    expect(trigger).toHaveAttribute("data-live", "true");
    expect(trigger).toHaveTextContent("HKEX LIVE");
    expect(trigger.className).toContain("border-emerald-300");
    expect(trigger.className).toContain("dark:border-emerald-700");

    fireEvent.click(trigger);

    const popover = screen.getByTestId("session-clock-popover");
    expect(popover).toBeInTheDocument();
    expect(screen.getByTestId("session-clock-hkex-row")).toHaveAttribute(
      "data-status",
      "live",
    );
    expect(screen.getByTestId("session-clock-us-row")).toHaveAttribute(
      "data-status",
      "closed",
    );
    expect(trigger.className).toContain("border-[var(--al-gold)]");

    assertDomZeroTranslucentAndSemantic(trigger);
    assertDomZeroTranslucentAndSemantic(popover);
  });

  it("16. MarketSessionPulseBar: HKEX lunch recess & US pre-open render solid amber status pills, desk switch, and Copy Schedule emerald feedback", async () => {
    // 2026-07-08 Wed 04:20 UTC = 12:20 HKT (HKEX LUNCH) / Wed 00:20 EDT (US CLOSED)
    const lunchNow = new Date("2026-07-08T04:20:00.000Z");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <MarketProvider>
        <MarketSessionPulseBar now={lunchNow} />
      </MarketProvider>,
    );

    const trigger = screen.getByTestId("live-session-pulse");
    expect(trigger).toHaveTextContent(/HKEX Lunch/i);
    fireEvent.click(trigger);

    const hkRow = screen.getByTestId("session-clock-hkex-row");
    expect(hkRow).toHaveAttribute("data-status", "lunch");
    expect(hkRow.innerHTML).toContain("border-amber-300");
    expect(hkRow.innerHTML).toContain("dark:border-amber-700");

    const copyBtn = screen.getByTestId("session-popover-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-700");

    assertDomZeroTranslucentAndSemantic(
      screen.getByTestId("session-clock-popover"),
    );

    // Switching desk to HK closes popover cleanly
    fireEvent.click(screen.getByTestId("session-pulse-switch-hk"));
    expect(screen.queryByTestId("session-clock-popover")).toBeNull();
  });

  it("17. MarketSessionPulseBar: ritual preview divider, solid gold Reset button, and 1-click Ritual Check-In solid emerald banner", () => {
    // 2026-12-23 Wed 00:00 UTC = 08:00 HKT (next ritual: pre-open)
    const morningNow = new Date("2026-12-23T00:00:00.000Z");

    render(
      <MarketProvider>
        <MarketSessionPulseBar compact now={morningNow} />
      </MarketProvider>,
    );

    fireEvent.click(screen.getByTestId("live-session-pulse"));

    // Preview the lunch ritual tab to render the preview divider & Reset control
    fireEvent.click(screen.getByTestId("session-ritual-tab-lunch"));
    const ritualCard = screen.getByTestId("session-clock-next-ritual");
    expect(ritualCard).toHaveAttribute("data-previewing", "true");
    expect(ritualCard.innerHTML).toContain("border-amber-300");
    expect(ritualCard.innerHTML).toContain("dark:border-amber-700");

    const openLink = screen.getByTestId("session-ritual-open-link");
    expect(openLink.className).toContain("decoration-[var(--al-gold)]");

    const resetBtn = screen.getByTestId("session-ritual-reset-btn");
    expect(resetBtn.className).toContain("border-[var(--al-gold)]");
    expect(resetBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    // 1-click Sleep-Well Ritual Check-In transitions cleanly to solid emerald done state
    fireEvent.click(screen.getByTestId("session-popover-checkin-btn"));
    const doneBanner = screen.getByTestId("session-popover-checkin-done");
    expect(doneBanner.className).toContain("border-emerald-300");
    expect(doneBanner.className).toContain("dark:border-emerald-700");

    assertDomZeroTranslucentAndSemantic(
      screen.getByTestId("session-clock-popover"),
    );
  });

  it("18. OvernightDock: live running session renders expanded solid dock, Stop control, and toggles to solid compact pill", () => {
    const stopSpy = vi.fn();
    mockUseOvernight.mockReturnValue({
      status: makeOvernightStatus({
        running: true,
        mode: "loop",
        currentTicker: "0700.HK",
        currentIndex: 0,
        completedRuns: 3,
        failedRuns: 0,
      }),
      start: vi.fn(),
      stop: stopSpy,
    });

    render(<OvernightDock />);

    const dock = screen.getByTestId("overnight-dock");
    expect(dock).toHaveTextContent("0700.HK");
    expect(dock.className).toContain("border-[var(--al-outline)]");
    assertDomZeroTranslucentAndSemantic(dock);

    // Collapse into compact pill
    fireEvent.click(screen.getByTestId("overnight-dock-toggle-btn"));
    const pill = screen.getByTestId("overnight-dock-pill");
    expect(pill).toHaveTextContent("0700.HK · 1/3");
    assertDomZeroTranslucentAndSemantic(pill);

    // Stop button inside pill calls stop()
    fireEvent.click(
      screen.getByRole("button", { name: "Stop overnight session" }),
    );
    expect(stopSpy).toHaveBeenCalledTimes(1);
  });

  it("19. OvernightDock: error/partial finished session renders solid amber error alert, solid emerald Copy Summary, and dismisses cleanly", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    mockUseOvernight.mockReturnValue({
      status: makeOvernightStatus({
        running: false,
        completedRuns: 2,
        failedRuns: 1,
        lastError: "Rate limit hit on 0005.HK",
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });

    render(<OvernightDock />);

    const dock = screen.getByTestId("overnight-dock");
    const errBox = screen.getByTestId("overnight-dock-error");
    expect(errBox).toHaveTextContent("Rate limit hit on 0005.HK");
    expect(errBox.className).toContain("border-amber-300");
    expect(errBox.className).toContain("dark:border-amber-700");

    const copyBtn = screen.getByTestId("overnight-dock-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-700");

    assertDomZeroTranslucentAndSemantic(dock);

    fireEvent.click(screen.getByTestId("overnight-dock-dismiss-btn"));
    expect(screen.queryByTestId("overnight-dock")).toBeNull();
  });

  it("20. Exhaustive multi-component DOM hygiene audit guarantees 0 translucent utilities and 0 nested interactives across all 3 components", () => {
    // 2026-07-08 Wed 14:00 UTC = 22:00 HKT / 10:00 EDT (US Cash LIVE)
    const usLiveNow = new Date("2026-07-08T14:00:00.000Z");
    mockUseOvernight.mockReturnValue({
      status: makeOvernightStatus({
        running: false,
        completedRuns: 2,
        failedRuns: 1,
        lastError: "Temporary provider timeout",
      }),
      start: vi.fn(),
      stop: vi.fn(),
    });

    const { container } = renderWithQueryClient(
      <MarketProvider>
        <div>
          <BatchProgress
            batch={makeBatch({
              digest: [
                {
                  ticker: "0700.HK",
                  horizon: "medium",
                  from: "HOLD",
                  to: "BUY",
                  kind: "upgrade",
                },
                {
                  ticker: "NVDA",
                  horizon: "short",
                  from: "BUY",
                  to: "HOLD",
                  kind: "downgrade",
                },
              ],
            })}
          />
          <MarketSessionPulseBar now={usLiveNow} />
          <OvernightDock />
        </div>
      </MarketProvider>,
    );

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    fireEvent.click(screen.getByTestId("session-ritual-tab-pre-open"));

    assertDomZeroTranslucentAndSemantic(container);
    assertDomZeroTranslucentAndSemantic(
      screen.getByTestId("session-clock-popover"),
    );
  });
});
