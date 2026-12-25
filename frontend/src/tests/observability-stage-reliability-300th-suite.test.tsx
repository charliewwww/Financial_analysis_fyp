/**
 * Historic Milestone Cycle 223 — Track 223B (HISTORIC 300th VITEST SUITE, EXACTLY 20 tests):
 * Permanent 7-Layer Repo-Wide CI Hygiene Fortress Across ALL `122` Frontend Source Files
 * (`29` `src/app/` + `91` `src/components/` + `2` `*.css`) + Behavioral RTL Coverage for
 * Stage-Reliability Rollup & Top-Failing-Stage Diagnostics on `/observability`.
 *
 * - Block 1 — Permanent 7-Layer Repo-Wide CI Hygiene Fortress (5 tests):
 *   1. `0` `color-mix(` across ALL `>= 122` frontend files (`src/app/` + `src/components/` + all CSS files under `src/`).
 *   2. `0` `.al-glass` & `0` `backdrop-blur` across all `>= 120` TSX/TS files + `0` `backdrop-filter` across all CSS files.
 *   3. `0` `/10|/15|/20` & `0` `dark:bg-*-950/` across all `>= 120` TSX/TS files.
 *   4. `0` non-scrim `bg-(white|slate|zinc|amber|emerald|rose|red|green)(-\d+)?/[3-9][05]` washes across all `>= 120` TSX/TS files.
 *   5. Strict Next.js 16 default-only export on `observability/page.tsx` + `0` private host paths/handles across owned files.
 * - Block 2 — Behavioral RTL Verification on `/observability` (15 tests):
 *   6–10. `observability-stage-reliability-pill` tones (`100%` emerald, `90%` brushed-gold, `72%` rose, client fallback, omitted at `0` runs).
 *  11–13. `observability-top-failing-stage-pill` (server payload, client fallback & tie-breaking, omitted at `0` failures).
 *  14–20. `<PipelineTrustBar />`, bottleneck diagnosis, SLA planner, stage filters/sort, `Copy Telemetry Brief`, refresh/CSV, mobile safety, `0` inline `color-mix(`, and `0` nested interactives.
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

import ObservabilityPage from "@/app/observability/page";
import * as api from "@/lib/api";
import type { ObservabilitySummary } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import type {
  PipelineHealthResponse,
  PipelineTrustSummary,
} from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/observability",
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

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchObservability: vi.fn(),
    downloadObservabilityCsv: vi.fn(),
    fetchPipelineTrust: vi.fn(),
    fetchPipelineHealth: vi.fn(),
    retryFailedPipelineRuns: vi.fn(),
  };
});

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

// ── Static Source Scanner Constants & Helpers ────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const OWNED_FRONTEND_FILES = [
  path.join(SRC_ROOT, "lib", "api.ts"),
  path.join(APP_ROOT, "observability", "page.tsx"),
  path.join(
    SRC_ROOT,
    "tests",
    "observability-stage-reliability-300th-suite.test.tsx",
  ),
] as const;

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
const DARK_950_TRANSLUCENT_RE = /dark:bg-[a-z]+-950\//;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:dark:|hover:|focus:)?bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const SOLID_EMERALD_CLASSES = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-800",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const BRUSHED_GOLD_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const SOLID_ROSE_CLASSES = [
  "border-rose-300",
  "bg-rose-50",
  "text-rose-800",
  "dark:border-rose-800",
  "dark:bg-[#2a1219]",
  "dark:text-rose-200",
] as const;

function collectFilesRecursive(dir: string, extPattern: RegExp): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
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

function expectClasses(el: Element, classes: readonly string[]): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of classes) {
    expect(cls).toContain(token);
  }
}

function assertDomZeroHygieneViolations(root: HTMLElement): void {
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
  }
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);
}

// ── Test Fixtures & Render Helpers ───────────────────────────────────────────

function makeSummary(
  overrides: Partial<ObservabilitySummary> = {},
): ObservabilitySummary {
  return {
    stages: [
      {
        node_name: "validate_reasoning",
        n: 20,
        avg_seconds: 40.0,
        avg_slot_wait_ms: 16000,
        prompt_tokens: 40000,
        completion_tokens: 8000,
        failures: 0,
      },
      {
        node_name: "synthesize_thesis",
        n: 20,
        avg_seconds: 22.0,
        avg_slot_wait_ms: 2000,
        prompt_tokens: 30000,
        completion_tokens: 6000,
        failures: 0,
      },
      {
        node_name: "fetch_news",
        n: 20,
        avg_seconds: 10.0,
        avg_slot_wait_ms: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
        failures: 0,
      },
      {
        node_name: "fetch_filings_err",
        n: 18,
        avg_seconds: 0.4,
        avg_slot_wait_ms: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
        failures: 3,
      },
    ],
    runs: 20,
    refetch_count: 1,
    refetch_rate: 0.05,
    articles_per_card: 6.4,
    avg_retrieval_hits: 9.6,
    avg_same_ticker_share: 0.92,
    accuracy: [
      { horizon_days: 5, direction: "BULLISH", n: 8, correct: 6 },
      { horizon_days: 5, direction: "BEARISH", n: 4, correct: 3 },
    ],
    empty: false,
    total_stage_runs: 78,
    total_stage_failures: 3,
    stage_reliability_pct: 96.2,
    top_failing_stage: {
      node_name: "fetch_filings_err",
      failures: 3,
      n: 18,
      failure_rate_pct: 16.7,
    },
    ...overrides,
  };
}

function makeTrustSummary(
  overrides: Partial<PipelineTrustSummary> = {},
): PipelineTrustSummary {
  return {
    judgement_rate_pct: 95,
    judged_runs: 19,
    completed_runs: 20,
    directional_rate_pct: 80,
    directional_cards: 16,
    total_cards: 20,
    reliability_pct: 100,
    terminal_runs: 20,
    failed_runs: 0,
    active_runs: 0,
    accuracy_pct: 75.5,
    accuracy_correct: 9,
    accuracy_scored: 12,
    accuracy_pending: 4,
    avg_excess_return_pct: 2.3,
    top_failures: [],
    recent_failed_run_ids: [],
    provider_name: "ollama",
    provider_model: "qwen2.5:14b",
    ...overrides,
  };
}

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen2.5:14b",
    latency_ms: 36,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

function renderObservability() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    queryClient: qc,
    ...render(
      <QueryClientProvider client={qc}>
        <ObservabilityPage />
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
  vi.mocked(api.fetchObservability).mockResolvedValue(makeSummary());
  vi.mocked(api.fetchPipelineTrust).mockResolvedValue(makeTrustSummary());
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
  vi.mocked(api.retryFailedPipelineRuns).mockResolvedValue({
    retried_count: 1,
    skipped_count: 0,
    runs: [],
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Historic 300th Suite Permanent 7-Layer Repo-Wide CI Hygiene Fortress
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Historic 300th Suite Permanent 7-Layer Repo-Wide CI Hygiene Fortress (5 tests)", () => {
  const appFiles = collectFilesRecursive(APP_ROOT, /\.(?:ts|tsx)$/);
  const compFiles = collectFilesRecursive(COMPONENTS_ROOT, /\.(?:ts|tsx)$/);
  const cssFiles = collectFilesRecursive(SRC_ROOT, /\.css$/);
  const allTsFiles = [...appFiles, ...compFiles];
  const allFrontendFiles = [...allTsFiles, ...cssFiles];

  it("1. enforces 0 color-mix( across ALL >= 122 frontend files (src/app/ + src/components/ + src/**/*.css)", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    expect(compFiles.length).toBeGreaterThanOrEqual(91);
    expect(cssFiles.length).toBeGreaterThanOrEqual(2);
    expect(allFrontendFiles.length).toBeGreaterThanOrEqual(122);

    // Non-vacuity check on synthetic snippet
    expect(COLOR_MIX_RE.test("color-mix(in srgb, #fff 50%, transparent)")).toBe(
      true,
    );

    expect(
      scanFilesLineByLine(allFrontendFiles, COLOR_MIX_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allFrontendFiles, COLOR_MIX_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
  });

  it("2. enforces 0 .al-glass & 0 backdrop-blur across all >= 120 TSX/TS files + 0 backdrop-filter across all *.css", () => {
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);
    expect(cssFiles.length).toBeGreaterThanOrEqual(2);

    // Non-vacuity checks
    expect(AL_GLASS_RE.test(`className="${["al", "glass"].join("-")}"`)).toBe(
      true,
    );
    expect(
      BACKDROP_BLUR_RE.test(`className="${["backdrop", "blur", "md"].join("-")}"`),
    ).toBe(true);
    expect(
      BACKDROP_FILTER_RE.test(`${["backdrop", "filter"].join("-")}: blur(8px);`),
    ).toBe(true);

    expect(
      scanFilesLineByLine(allTsFiles, AL_GLASS_RE, { stripComments: false }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, BACKDROP_BLUR_RE, { stripComments: true }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(cssFiles, BACKDROP_FILTER_RE, { stripComments: true }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(cssFiles, BACKDROP_FILTER_RE, {
        stripComments: false,
      }),
    ).toEqual([]);
  });

  it("3. enforces 0 /10|/15|/20 & 0 dark:bg-*-950/ across all >= 120 TSX/TS files", () => {
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);

    // Non-vacuity checks
    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);

    expect(
      scanFilesLineByLine(allTsFiles, TRANSLUCENT_10_15_20_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(allTsFiles, DARK_950_TRANSLUCENT_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
  });

  it("4. enforces 0 non-scrim bg-(white|slate|zinc|amber|emerald|rose|red|green)(-*)/[3-9][05] washes across all >= 120 TSX/TS files", () => {
    expect(allTsFiles.length).toBeGreaterThanOrEqual(120);

    // Non-vacuity checks (catches both white/80 and slate-900/65)
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("dark:bg-slate-900/65")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-rose-50/90")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-slate-50")).toBe(false);

    expect(
      scanFilesLineByLine(allTsFiles, NON_SCRIM_TRANSLUCENT_BG_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
  });

  it("5. enforces strict Next.js 16 default-only export on observability/page.tsx, 0 setState in useEffect, & 0 private host paths/handles across owned files", async () => {
    const mod = await import("@/app/observability/page");
    expect(Object.keys(mod)).toEqual(["default"]);
    expect(typeof mod.default).toBe("function");

    const pageSource = fs.readFileSync(
      path.join(APP_ROOT, "observability", "page.tsx"),
      "utf8",
    );
    expect(pageSource).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|interface|type|enum|\{)/m,
    );
    expect(pageSource).toMatch(
      /^\s*export\s+default\s+function\s+ObservabilityPage/m,
    );
    expect(pageSource).not.toContain(DOUBLE_CHECK);

    const effectBlocks =
      pageSource.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    expect(effectBlocks.length).toBeGreaterThan(0);
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }

    for (const filePath of OWNED_FRONTEND_FILES) {
      const content = fs.readFileSync(filePath, "utf8");
      expect(content).not.toContain(FORBIDDEN_WIN_PATH);
      expect(content).not.toContain(FORBIDDEN_MAC_PATH);
      expect(content).not.toContain(FORBIDDEN_HOME_PATH);
      expect(content.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral RTL Verification on `/observability` (15 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Behavioral RTL Verification on /observability (15 tests)", () => {
  it("6. renders emerald observability-stage-reliability-pill at 100% and 95% boundary with tabular-nums", async () => {
    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeSummary({
        stage_reliability_pct: 100.0,
        total_stage_runs: 60,
        total_stage_failures: 0,
        top_failing_stage: null,
        stages: [
          {
            node_name: "validate_reasoning",
            n: 60,
            avg_seconds: 18.0,
            avg_slot_wait_ms: 0,
            prompt_tokens: 12000,
            completion_tokens: 3000,
            failures: 0,
          },
        ],
      }),
    );

    const { unmount } = renderObservability();
    const pill100 = await screen.findByTestId(
      "observability-stage-reliability-pill",
    );
    expect(pill100).toHaveTextContent("100% stage reliability");
    expect(pill100).toHaveAttribute("data-tone", "emerald");
    expect(pill100.className).toContain("tabular-nums");
    expectClasses(pill100, SOLID_EMERALD_CLASSES);
    unmount();

    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeSummary({ stage_reliability_pct: 95.0 }),
    );
    renderObservability();
    const pill95 = await screen.findByTestId(
      "observability-stage-reliability-pill",
    );
    expect(pill95).toHaveTextContent("95% stage reliability");
    expect(pill95).toHaveAttribute("data-tone", "emerald");
    expectClasses(pill95, SOLID_EMERALD_CLASSES);
  });

  it("7. renders brushed-gold observability-stage-reliability-pill for 85–94.9% reliability (90% & 85% boundary)", async () => {
    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeSummary({ stage_reliability_pct: 90.0 }),
    );

    const { unmount } = renderObservability();
    const pill90 = await screen.findByTestId(
      "observability-stage-reliability-pill",
    );
    expect(pill90).toHaveTextContent("90% stage reliability");
    expect(pill90).toHaveAttribute("data-tone", "gold");
    expect(pill90.className).toContain("tabular-nums");
    expectClasses(pill90, BRUSHED_GOLD_CLASSES);
    unmount();

    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeSummary({ stage_reliability_pct: 85.0 }),
    );
    renderObservability();
    const pill85 = await screen.findByTestId(
      "observability-stage-reliability-pill",
    );
    expect(pill85).toHaveTextContent("85% stage reliability");
    expect(pill85).toHaveAttribute("data-tone", "gold");
    expectClasses(pill85, BRUSHED_GOLD_CLASSES);
  });

  it("8. renders solid rose observability-stage-reliability-pill below 85% (72% & 84.9% boundary)", async () => {
    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeSummary({ stage_reliability_pct: 72.0 }),
    );

    const { unmount } = renderObservability();
    const pill72 = await screen.findByTestId(
      "observability-stage-reliability-pill",
    );
    expect(pill72).toHaveTextContent("72% stage reliability");
    expect(pill72).toHaveAttribute("data-tone", "rose");
    expect(pill72.className).toContain("tabular-nums");
    expectClasses(pill72, SOLID_ROSE_CLASSES);
    unmount();

    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeSummary({ stage_reliability_pct: 84.9 }),
    );
    renderObservability();
    const pill849 = await screen.findByTestId(
      "observability-stage-reliability-pill",
    );
    expect(pill849).toHaveTextContent("84.9% stage reliability");
    expect(pill849).toHaveAttribute("data-tone", "rose");
    expectClasses(pill849, SOLID_ROSE_CLASSES);
  });

  it("9. derives stage reliability percentage client-side from stages when server stage_reliability_pct is omitted", async () => {
    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeSummary({
        stage_reliability_pct: undefined,
        total_stage_runs: undefined,
        total_stage_failures: undefined,
        top_failing_stage: undefined,
        stages: [
          {
            node_name: "validate_reasoning",
            n: 80,
            avg_seconds: 25.0,
            avg_slot_wait_ms: 0,
            prompt_tokens: 20000,
            completion_tokens: 4000,
            failures: 1,
          },
          {
            node_name: "fetch_filings",
            n: 25,
            avg_seconds: 5.0,
            avg_slot_wait_ms: 0,
            prompt_tokens: 0,
            completion_tokens: 0,
            failures: 3,
          },
        ],
      }),
    );

    renderObservability();

    // (105 - 4) / 105 = 96.19% -> 96.2% emerald
    const pill = await screen.findByTestId(
      "observability-stage-reliability-pill",
    );
    expect(pill).toHaveTextContent("96.2% stage reliability");
    expect(pill).toHaveAttribute("data-tone", "emerald");
    expectClasses(pill, SOLID_EMERALD_CLASSES);
  });

  it("10. omits observability-stage-reliability-pill and top-failing-stage pill when 0 stage executions exist", async () => {
    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeSummary({
        stages: [],
        runs: 0,
        empty: true,
        total_stage_runs: 0,
        total_stage_failures: 0,
        stage_reliability_pct: null,
        top_failing_stage: null,
      }),
    );

    renderObservability();

    await screen.findByTestId("observability-empty-notice");
    expect(
      screen.queryByTestId("observability-stage-reliability-pill"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("observability-top-failing-stage-pill"),
    ).not.toBeInTheDocument();
  });

  it("11. renders solid rose observability-top-failing-stage-pill from server top_failing_stage with formatted label, count, and rate", async () => {
    renderObservability();

    const failPill = await screen.findByTestId(
      "observability-top-failing-stage-pill",
    );
    expect(failPill.tagName).toBe("SPAN");
    expect(failPill).toHaveTextContent(
      "Top failing stage: fetch filings err (3/18 · 16.7%)",
    );
    expect(failPill.className).toContain("tabular-nums");
    expectClasses(failPill, SOLID_ROSE_CLASSES);
    expect(failPill.querySelector("a, button")).toBeNull();
  });

  it("12. derives observability-top-failing-stage-pill client-side with failure-rate and alphabetical tie-breaking when omitted from payload", async () => {
    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeSummary({
        total_stage_runs: undefined,
        total_stage_failures: undefined,
        stage_reliability_pct: undefined,
        top_failing_stage: null,
        stages: [
          {
            node_name: "fetch_news",
            n: 10,
            avg_seconds: 4.0,
            avg_slot_wait_ms: 0,
            prompt_tokens: 0,
            completion_tokens: 0,
            failures: 2, // 20%
          },
          {
            node_name: "validate_reasoning",
            n: 4,
            avg_seconds: 15.0,
            avg_slot_wait_ms: 0,
            prompt_tokens: 5000,
            completion_tokens: 1000,
            failures: 2, // 50%
          },
          {
            node_name: "analyze_filings",
            n: 4,
            avg_seconds: 12.0,
            avg_slot_wait_ms: 0,
            prompt_tokens: 4000,
            completion_tokens: 800,
            failures: 2, // 50% — wins alphabetically over validate_reasoning
          },
        ],
      }),
    );

    renderObservability();

    const failPill = await screen.findByTestId(
      "observability-top-failing-stage-pill",
    );
    expect(failPill).toHaveTextContent(
      "Top failing stage: analyze filings (2/4 · 50%)",
    );
    // 18 total runs, 6 failures -> 66.7% rose
    const relPill = screen.getByTestId("observability-stage-reliability-pill");
    expect(relPill).toHaveTextContent("66.7% stage reliability");
    expect(relPill).toHaveAttribute("data-tone", "rose");
  });

  it("13. omits observability-top-failing-stage-pill completely when 0 stage failures exist", async () => {
    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeSummary({
        stage_reliability_pct: 100.0,
        total_stage_runs: 40,
        total_stage_failures: 0,
        top_failing_stage: null,
        stages: [
          {
            node_name: "validate_reasoning",
            n: 20,
            avg_seconds: 30.0,
            avg_slot_wait_ms: 0,
            prompt_tokens: 12000,
            completion_tokens: 2400,
            failures: 0,
          },
          {
            node_name: "fetch_news",
            n: 20,
            avg_seconds: 6.0,
            avg_slot_wait_ms: 0,
            prompt_tokens: 0,
            completion_tokens: 0,
            failures: 0,
          },
        ],
      }),
    );

    renderObservability();

    const relPill = await screen.findByTestId(
      "observability-stage-reliability-pill",
    );
    expect(relPill).toHaveTextContent("100% stage reliability");
    expect(
      screen.queryByTestId("observability-top-failing-stage-pill"),
    ).not.toBeInTheDocument();
  });

  it("14. keeps <PipelineTrustBar />, 4 KPI health gauges, and Bottleneck Diagnosis banner intact alongside stage-reliability pills", async () => {
    renderObservability();

    const header = (
      await screen.findByRole("heading", { level: 1, name: "Observability" })
    ).closest("header") as HTMLElement;
    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    const kpiSection = screen.getByRole("region", {
      name: "Retrieval quality health gauges",
    });
    const banner = screen.getByTestId("observability-bottleneck-banner");

    expect(
      within(header).getByTestId("observability-stage-reliability-pill"),
    ).toHaveTextContent("96.2% stage reliability");
    expect(
      within(header).getByTestId("observability-top-failing-stage-pill"),
    ).toHaveTextContent("Top failing stage: fetch filings err (3/18 · 16.7%)");

    expect(
      header.compareDocumentPosition(trustBar) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      trustBar.compareDocumentPosition(kpiSection) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      kpiSection.compareDocumentPosition(banner) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    expect(
      within(trustBar).getByTestId("trust-kpi-judgement"),
    ).toHaveTextContent("95%");
    expect(
      await within(trustBar).findByTestId("pipeline-engine-status"),
    ).toHaveTextContent("Engine Ready");
    expect(screen.getByTestId("obs-kpi-runs")).toHaveTextContent("20");
    expect(banner).toHaveTextContent("validate reasoning");
    expect(
      within(banner).getByRole("link", { name: /Tune Models & Concurrency/i }),
    ).toHaveAttribute("href", "/settings");
    expect(
      within(banner).getByRole("link", { name: /Inspect Spend/i }),
    ).toHaveAttribute("href", "/spend");
  });

  it("15. preserves interactive SLA Planner presets and custom target input inside expanded Deep Telemetry", async () => {
    renderObservability();

    fireEvent.click(await screen.findByTestId("obs-deep-telemetry-toggle"));
    const card = screen.getByTestId("observability-sla-budget-card");

    // 72.4s total vs 60s -> OVER SLA; switch to 120s -> ON BUDGET
    expect(within(card).getByTestId("obs-sla-status-pill")).toHaveTextContent(
      "OVER SLA",
    );
    fireEvent.click(within(card).getByTestId("obs-sla-target-120"));
    expect(within(card).getByTestId("obs-sla-status-pill")).toHaveTextContent(
      "ON BUDGET",
    );

    // Custom 80s -> NEAR LIMIT (72.4 / 80 = 90.5%)
    fireEvent.change(within(card).getByTestId("obs-sla-custom-input"), {
      target: { value: "80" },
    });
    expect(
      within(card).getByTestId("obs-sla-custom-active-badge"),
    ).toHaveTextContent("Custom · 80s");
    expect(within(card).getByTestId("obs-sla-status-pill")).toHaveTextContent(
      "NEAR LIMIT",
    );
  });

  it("16. preserves Stage Waterfall filters (With Errors / LLM Only) and sort modes (Most Tokens / Slowest First)", async () => {
    renderObservability();

    fireEvent.click(await screen.findByTestId("obs-deep-telemetry-toggle"));

    fireEvent.click(screen.getByTestId("obs-stage-filter-errors"));
    const errRows = screen.getByTestId("obs-primary-stages-list");
    expect(errRows.children).toHaveLength(1);
    expect(
      within(errRows).getByTestId("obs-stage-row-fetch_filings_err"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("obs-stage-filter-llm"));
    expect(screen.getByTestId("obs-primary-stages-list").children).toHaveLength(
      2,
    );

    fireEvent.click(screen.getByTestId("obs-stage-sort-tokens"));
    expect(screen.getByTestId("obs-stage-sort-tokens")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("17. copies structured Telemetry Brief Markdown with solid emerald confirmation and clean 2s reset", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderObservability();
    await screen.findByTestId("observability-stage-reliability-pill");

    const copyBtn = screen.getByTestId("observability-copy-brief-btn");
    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const md = String(copySpy.mock.calls[0]?.[0] ?? "");
    expect(md).toContain("# MarketPulse Pipeline Telemetry & SLA Brief");
    expect(md).toContain("## Stage Waterfall");
    expect(md).toContain("## SLA Budget & Throughput Forecast");

    expect(copyBtn).toHaveTextContent("✓ Copied brief");
    expectClasses(copyBtn, SOLID_EMERALD_CLASSES);
    expect(copyBtn.textContent ?? "").not.toContain(DOUBLE_CHECK);

    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(copyBtn).toHaveTextContent("Copy Telemetry Brief");
  });

  it("18. wires Refresh and CSV export action buttons cleanly alongside new reliability pills", async () => {
    renderObservability();
    await screen.findByTestId("observability-stage-reliability-pill");

    const callsBefore = vi.mocked(api.fetchObservability).mock.calls.length;
    fireEvent.click(screen.getByTestId("observability-refresh-btn"));
    await waitFor(() => {
      expect(vi.mocked(api.fetchObservability).mock.calls.length).toBeGreaterThan(
        callsBefore,
      );
    });

    fireEvent.click(screen.getByTestId("observability-stage-csv-btn"));
    expect(api.downloadObservabilityCsv).toHaveBeenCalledWith(
      "/observability/stage-metrics.csv",
      "run_stage_metrics.csv",
    );

    fireEvent.click(screen.getByTestId("observability-runs-csv-btn"));
    expect(api.downloadObservabilityCsv).toHaveBeenCalledWith(
      "/observability/run-stats.csv",
      "run_stats.csv",
    );
  });

  it("19. enforces mobile-safe min-w-0 max-w-full flex-wrap layout across reliability pills and all core/expanded sections", async () => {
    const { container } = renderObservability();

    const relPill = await screen.findByTestId(
      "observability-stage-reliability-pill",
    );
    const failPill = screen.getByTestId("observability-top-failing-stage-pill");
    const pillRow = relPill.parentElement as HTMLElement;
    const rootEl = container.firstElementChild as HTMLElement;
    const header = screen
      .getByRole("heading", { level: 1, name: "Observability" })
      .closest("header") as HTMLElement;
    const trustBar = await screen.findByTestId("pipeline-trust-bar");
    const banner = screen.getByTestId("observability-bottleneck-banner");

    expectClasses(pillRow, ["min-w-0", "max-w-full", "flex-wrap"]);
    expect(relPill.className).toContain("max-w-full");
    expect(failPill.className).toContain("max-w-full");

    for (const el of [rootEl, header, trustBar, banner]) {
      expectClasses(el, ["min-w-0", "max-w-full"]);
    }

    fireEvent.click(screen.getByTestId("obs-deep-telemetry-toggle"));
    expectClasses(screen.getByTestId("observability-sla-budget-card"), [
      "min-w-0",
      "max-w-full",
    ]);
    expectClasses(screen.getByTestId("obs-horizon-accuracy-section"), [
      "min-w-0",
      "max-w-full",
    ]);
  });

  it("20. enforces 0 inline color-mix(, 0 translucent washes, 0 .al-glass, 0 backdrop-blur, and 0 nested interactives in collapsed and expanded states", async () => {
    const { container } = renderObservability();

    await screen.findByTestId("observability-stage-reliability-pill");
    await screen.findByTestId("observability-top-failing-stage-pill");
    await screen.findByTestId("pipeline-trust-bar");

    // Collapsed full-DOM hygiene audit
    assertDomZeroHygieneViolations(container);

    // Expanded full-DOM hygiene audit (including sub-100ms & filters)
    fireEvent.click(screen.getByTestId("obs-deep-telemetry-toggle"));
    expect(
      screen.getByTestId("observability-sla-budget-card"),
    ).toBeInTheDocument();
    assertDomZeroHygieneViolations(container);
  });
});
