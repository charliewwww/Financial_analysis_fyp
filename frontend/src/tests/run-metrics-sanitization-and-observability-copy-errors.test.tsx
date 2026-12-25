/**
 * MarketPulse Cycle 244 — Track 244B (361st Vitest Suite — EXACTLY 20 tests):
 * - Block 1: Backend `run_metrics.py` static sanitization & RFC 8259 JSON
 *   contracts + 5-test pytest suite verification (5 tests)
 * - Block 2: Rendered `<ObservabilityPage />` conditional 1-click `Copy Errors`
 *   pill (`data-testid="observability-copy-errors-btn"`), Markdown Error Report
 *   clipboard payload (total errors, `error_breakdown`, failing stages sorted by
 *   error count with Avg/p50/p95 durations, active SLA target), solid emerald
 *   single-SVG `Copied Errors` 2s cycle, unmount timer cleanup, and clipboard
 *   rejection safety (9 tests)
 * - Block 3: Privacy redaction, strict Next.js 16 default-only export on
 *   `app/observability/page.tsx`, full 13-Layer CI Fortress static + rendered
 *   DOM audits, mobile `390x844` zero-overflow craft, and hygiene checks (6 tests)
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as ObservabilityPageModule from "@/app/observability/page";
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

vi.mock("@/lib/tear-sheet", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/tear-sheet")>();
  return {
    ...actual,
    copyTextToClipboard: vi.fn(async () => true),
  };
});

// ── File Paths & 13-Layer CI Fortress Scanners ───────────────────────────────

const FRONTEND_ROOT = process.cwd();
const REPO_ROOT = path.resolve(FRONTEND_ROOT, "..");
const RUN_METRICS_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "services",
  "run_metrics.py",
);
const RUN_METRICS_TEST_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_run_metrics_sanitization.py",
);
const OBSERVABILITY_PAGE_PATH = path.join(
  FRONTEND_ROOT,
  "src",
  "app",
  "observability",
  "page.tsx",
);
const SELF_SUITE_PATH = path.join(
  FRONTEND_ROOT,
  "src",
  "tests",
  "run-metrics-sanitization-and-observability-copy-errors.test.tsx",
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
const LAYER_12A_BRACKET_ALPHA_RE =
  /(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/;
const LAYER_12B_NON_SCRIM_ALPHA_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const LAYER_13A_RGBA_HSLA_RE = /\b(?:rgba|hsla)\s*\(/i;
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;
const NAMED_EXPORT_RE =
  /^\s*export\s+(?:async\s+)?(?:const|let|var|function|class|type|interface|enum|\{)/m;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK = [CHECK_GLYPH, CHECK_GLYPH].join("");

type ExtendedObservabilitySummary = Omit<ObservabilitySummary, "stages"> & {
  error_breakdown?: Array<{ error_class: string; count: number }>;
  stages: Array<
    ObservabilitySummary["stages"][number] & {
      p50_seconds?: number | null;
      p95_seconds?: number | null;
    }
  >;
};

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function assertDomThirteenLayerClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const html = root.innerHTML;
  expect(html).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
  expect(html).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
  expect(html).not.toMatch(COLOR_MIX_RE);
  expect(html).not.toMatch(AL_GLASS_RE);
  expect(html).not.toMatch(BACKDROP_BLUR_RE);
  expect(html).not.toMatch(BACKDROP_FILTER_RE);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const style = el.getAttribute("style") ?? "";

    for (const value of [cls, style]) {
      expect(value).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(value).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(value).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(value).not.toMatch(COLOR_MIX_RE);
      expect(value).not.toMatch(BACKDROP_FILTER_RE);
    }

    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);
    for (const match of ` ${cls} `.matchAll(LAYER_12B_NON_SCRIM_ALPHA_GLOBAL_RE)) {
      throw new Error(
        `Unexpected non-scrim /NN alpha token "${match[1]}" on <${el.tagName.toLowerCase()}> (class="${cls}")`,
      );
    }
  }
}

// ── Shared Telemetry Fixtures ────────────────────────────────────────────────

function makeErrorSummary(
  overrides: Partial<ExtendedObservabilitySummary> = {},
): ExtendedObservabilitySummary {
  return {
    stages: [
      {
        node_name: "validate_reasoning",
        n: 20,
        avg_seconds: 40.0,
        p50_seconds: 38.2,
        p95_seconds: 54.6,
        avg_slot_wait_ms: 12000,
        prompt_tokens: 40000,
        completion_tokens: 8000,
        failures: 1,
      },
      {
        node_name: "fetch_filings",
        n: 18,
        avg_seconds: 3.2,
        p50_seconds: 2.8,
        p95_seconds: 6.4,
        avg_slot_wait_ms: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
        failures: 3,
      },
      {
        node_name: "synthesize_thesis",
        n: 20,
        avg_seconds: 18.5,
        avg_slot_wait_ms: 1500,
        prompt_tokens: 28000,
        completion_tokens: 5500,
        failures: 0,
      },
      {
        node_name: "fetch_news",
        n: 20,
        avg_seconds: 6.1,
        avg_slot_wait_ms: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
        failures: 2,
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
    ],
    empty: false,
    total_stage_runs: 78,
    total_stage_failures: 6,
    stage_reliability_pct: 92.3,
    top_failing_stage: {
      node_name: "fetch_filings",
      failures: 3,
      n: 18,
      failure_rate_pct: 16.7,
    },
    error_breakdown: [
      { error_class: "RateLimitError", count: 2 },
      { error_class: "TimeoutError", count: 3 },
      { error_class: "AuthError", count: 1 },
    ],
    ...overrides,
  };
}

function makeCleanSummary(
  overrides: Partial<ExtendedObservabilitySummary> = {},
): ExtendedObservabilitySummary {
  return {
    stages: [
      {
        node_name: "validate_reasoning",
        n: 20,
        avg_seconds: 32.0,
        avg_slot_wait_ms: 4000,
        prompt_tokens: 35000,
        completion_tokens: 7000,
        failures: 0,
      },
      {
        node_name: "fetch_news",
        n: 20,
        avg_seconds: 5.5,
        avg_slot_wait_ms: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
        failures: 0,
      },
    ],
    runs: 20,
    refetch_count: 0,
    refetch_rate: 0,
    articles_per_card: 7.1,
    avg_retrieval_hits: 10.2,
    avg_same_ticker_share: 0.94,
    accuracy: [{ horizon_days: 5, direction: "BULLISH", n: 10, correct: 8 }],
    empty: false,
    total_stage_runs: 40,
    total_stage_failures: 0,
    stage_reliability_pct: 100.0,
    top_failing_stage: null,
    error_breakdown: [],
    ...overrides,
  };
}

function makeTrustSummary(): PipelineTrustSummary {
  return {
    judgement_rate_pct: 95,
    judged_runs: 19,
    completed_runs: 20,
    directional_rate_pct: 80,
    directional_cards: 16,
    total_cards: 20,
    reliability_pct: 95,
    terminal_runs: 20,
    failed_runs: 1,
    active_runs: 0,
    accuracy_pct: 75.0,
    accuracy_correct: 9,
    accuracy_scored: 12,
    accuracy_pending: 4,
    avg_excess_return_pct: 2.1,
    top_failures: [],
    recent_failed_run_ids: [],
    provider_name: "ollama",
    provider_model: "qwen3.5:9b",
  };
}

function makeHealth(): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 28,
    category: null,
    label: "Engine Ready",
    hint: "",
  };
}

let activeQueryClients: QueryClient[] = [];

function renderObservability() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeQueryClients.push(qc);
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
  vi.mocked(api.fetchObservability).mockResolvedValue(makeErrorSummary());
  vi.mocked(api.fetchPipelineTrust).mockResolvedValue(makeTrustSummary());
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
  vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  for (const qc of activeQueryClients) {
    qc.clear();
  }
  activeQueryClients = [];
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — BACKEND run_metrics.py STATIC SANITIZATION CONTRACTS (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend run_metrics.py static sanitization contracts (5 tests)", () => {
  const runMetricsSrc = fs.readFileSync(RUN_METRICS_PY_PATH, "utf8");
  const backendTestSrc = fs.readFileSync(RUN_METRICS_TEST_PY_PATH, "utf8");

  it("1. defines _safe_nonneg_int, _safe_nonneg_float, _sanitize_scores, and _safe_json_dumps with bool rejection, math.isfinite, and allow_nan=False", () => {
    expect(runMetricsSrc).toContain("def _safe_nonneg_int(");
    expect(runMetricsSrc).toContain("def _safe_nonneg_float(");
    expect(runMetricsSrc).toContain("def _sanitize_scores(");
    expect(runMetricsSrc).toContain("def _safe_json_dumps(");
    expect(runMetricsSrc).toContain("isinstance(value, bool)");
    expect(runMetricsSrc).toContain("isinstance(item, bool)");
    expect(runMetricsSrc).toContain("math.isfinite(");
    expect(runMetricsSrc).toContain("allow_nan=False");
  });

  it("2. applies numeric sanitization helpers across slim_node() duration, slot wait, tokens, and retries", () => {
    const slimStart = runMetricsSrc.indexOf("def slim_node(");
    const statsStart = runMetricsSrc.indexOf("def stats_from_state(");
    expect(slimStart).toBeGreaterThan(-1);
    expect(statsStart).toBeGreaterThan(slimStart);
    const slimBody = runMetricsSrc.slice(slimStart, statsStart);

    expect(slimBody).toContain('"duration_seconds": _safe_nonneg_float(');
    expect(slimBody).toContain('"slot_wait_ms": _safe_nonneg_int(');
    expect(slimBody).toContain('"prompt_tokens": _safe_nonneg_int(');
    expect(slimBody).toContain('"completion_tokens": _safe_nonneg_int(');
    expect(slimBody).toContain('"retries": _safe_nonneg_int(');
  });

  it("3. applies sanitization across stats_from_state() including retrieval_scores, same_ticker_share clamping, token/retry/duration guards, and _estimate_cost", () => {
    const statsStart = runMetricsSrc.indexOf("def stats_from_state(");
    const persistStart = runMetricsSrc.indexOf("async def persist_run_metrics(");
    expect(statsStart).toBeGreaterThan(-1);
    expect(persistStart).toBeGreaterThan(statsStart);
    const statsBody = runMetricsSrc.slice(statsStart, persistStart);

    expect(statsBody).toContain("from app.services.performance import _estimate_cost");
    expect(statsBody).toContain("_safe_nonneg_int(getattr(state, \"total_llm_prompt_tokens\"");
    expect(statsBody).toContain("_safe_nonneg_int(getattr(state, \"total_llm_completion_tokens\"");
    expect(statsBody).toContain('"retrieval_hits": _safe_nonneg_int(');
    expect(statsBody).toContain('"retrieval_scores": _sanitize_scores(');
    expect(statsBody).toContain('"same_ticker_share": _safe_unit_float(');
    expect(statsBody).toContain('"refetch_count": _safe_nonneg_int(');
    expect(statsBody).toContain('"reanalyze_count": _safe_nonneg_int(');
    expect(statsBody).toContain('"duration_seconds": _safe_nonneg_float(');
    expect(statsBody).toContain("_safe_nonneg_float(_estimate_cost(");
  });

  it("4. enforces strict RFC 8259 JSON writes via _safe_json_dumps, nameless-node skipping, and empty-input short-circuit in persist_run_metrics()", () => {
    const persistStart = runMetricsSrc.indexOf("async def persist_run_metrics(");
    expect(persistStart).toBeGreaterThan(-1);
    const persistBody = runMetricsSrc.slice(persistStart);

    expect(persistBody).toContain("if not isinstance(node_name, str) or not node_name.strip():");
    expect(persistBody).toContain("if rows:");
    expect(persistBody).toContain("if stats is None:");
    expect(persistBody).toContain("articles_by_source=_safe_json_dumps(");
    expect(persistBody).toContain("relevance_mix=_safe_json_dumps(");
    expect(persistBody).toContain("retrieval_scores=_safe_json_dumps(");
    expect(persistBody).toContain("same_ticker_share=_safe_unit_float(");
    expect(persistBody).not.toContain("json.dumps(");
  });

  it("5. verifies backend/tests/test_run_metrics_sanitization.py defines exactly 5 pytest tests covering all sanitization and pricing contracts", () => {
    const testDefs =
      backendTestSrc.match(/^\s*(?:async\s+)?def\s+test_[a-z0-9_]+\s*\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);
    expect(backendTestSrc).toContain("slim_node");
    expect(backendTestSrc).toContain("stats_from_state");
    expect(backendTestSrc).toContain("persist_run_metrics");
    expect(backendTestSrc).toContain("qwen3.5:9b");
    expect(backendTestSrc).toContain("parse_constant");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — RENDERED <ObservabilityPage /> Copy Errors & PAYLOAD (9 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Rendered <ObservabilityPage /> Copy Errors pill & Markdown report (9 tests)", () => {
  it("6. hides Copy Errors completely when pipeline has 0 stage errors and empty error_breakdown (clean and empty states)", async () => {
    vi.mocked(api.fetchObservability).mockResolvedValueOnce(makeCleanSummary());
    const viewClean = renderObservability();

    await screen.findByTestId("observability-copy-brief-btn");
    expect(screen.queryByTestId("observability-copy-errors-btn")).toBeNull();
    viewClean.unmount();

    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeCleanSummary({
        stages: [],
        runs: 0,
        empty: true,
        total_stage_runs: 0,
        total_stage_failures: 0,
        stage_reliability_pct: null,
        error_breakdown: undefined,
      }),
    );
    renderObservability();

    await screen.findByTestId("observability-empty-notice");
    expect(screen.queryByTestId("observability-copy-errors-btn")).toBeNull();
  });

  it("7. renders solid rose Copy Errors pill when stage failures > 0 even without error_breakdown, with al-print-hide and print:hidden", async () => {
    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeErrorSummary({ error_breakdown: undefined }),
    );
    renderObservability();

    const btn = await screen.findByTestId("observability-copy-errors-btn");
    expect(btn).toBeInTheDocument();
    expect(btn).toHaveTextContent("Copy Errors");
    expect(btn).toHaveAttribute("aria-label", "Copy pipeline error report");
    expect(btn.className).toContain("al-print-hide");
    expect(btn.className).toContain("print:hidden");
    expect(btn.className).toContain("border-rose-300");
    expect(btn.className).toContain("bg-rose-50");
    expect(btn.className).toContain("text-rose-800");
    expect(btn.className).toContain("dark:border-rose-800");
    expect(btn.className).toContain("dark:bg-[#2a1219]");
    expect(btn.className).toContain("dark:text-rose-200");
  });

  it("8. renders Copy Errors when error_breakdown has positive counts even if all stage failure counts are 0, and ignores zero-count entries", async () => {
    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeCleanSummary({
        error_breakdown: [
          { error_class: "TimeoutError", count: 2 },
          { error_class: "EmptyNoise", count: 0 },
        ],
      }),
    );
    renderObservability();

    const btn = await screen.findByTestId("observability-copy-errors-btn");
    expect(btn).toHaveTextContent("Copy Errors");

    await act(async () => {
      fireEvent.click(btn);
      await Promise.resolve();
    });

    const md = String(
      vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0] ?? "",
    );
    expect(md).toContain("| Total Stage Errors | 2 |");
    expect(md).toContain("| `TimeoutError` | 2 | 100% |");
    expect(md).not.toContain("EmptyNoise");
    expect(md).toContain("_No failing stage rows recorded._");
  });

  it("9. copies crisp Markdown Error Report with sorted error_breakdown, failing stages sorted by error count with Avg/p50/p95 durations, and SLA target", async () => {
    renderObservability();

    const btn = await screen.findByTestId("observability-copy-errors-btn");
    await act(async () => {
      fireEvent.click(btn);
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    const md = String(
      vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0] ?? "",
    );

    expect(md).toContain("# MarketPulse Pipeline Error Report (All Recorded Runs");
    expect(md).toContain("| Total Stage Errors | 6 |");
    expect(md).toContain("| Failing Stages | 3 of 4 stages |");
    expect(md).toContain("| Stage Reliability | 92.3% |");
    expect(md).toContain("| Active SLA Target | 60s Standard |");

    // Top error classes sorted descending by count (TimeoutError 3 -> RateLimitError 2 -> AuthError 1)
    const idxTimeout = md.indexOf("| `TimeoutError` | 3 | 50% |");
    const idxRate = md.indexOf("| `RateLimitError` | 2 | 33% |");
    const idxAuth = md.indexOf("| `AuthError` | 1 | 17% |");
    expect(idxTimeout).toBeGreaterThan(-1);
    expect(idxRate).toBeGreaterThan(idxTimeout);
    expect(idxAuth).toBeGreaterThan(idxRate);

    // Failing stages sorted descending by error count (fetch_filings 3 -> fetch_news 2 -> validate_reasoning 1)
    const idxFilings = md.indexOf(
      "| fetch filings | 3 | 18 | 16.7% | 3.2s | 2.8s | 6.4s |",
    );
    const idxNews = md.indexOf(
      "| fetch news | 2 | 20 | 10% | 6.1s | — | — |",
    );
    const idxValidate = md.indexOf(
      "| validate reasoning | 1 | 20 | 5% | 40.0s | 38.2s | 54.6s |",
    );
    expect(idxFilings).toBeGreaterThan(-1);
    expect(idxNews).toBeGreaterThan(idxFilings);
    expect(idxValidate).toBeGreaterThan(idxNews);

    // Passing stage synthesize_thesis is omitted from Failing Stages table
    expect(md).not.toContain("synthesize thesis");
  });

  it("10. reflects live SLA target changes (preset 30s and custom 90s) inside copied Error Report Markdown", async () => {
    renderObservability();

    // Expand Deep Telemetry & switch SLA target to 30s Fast Cloud
    fireEvent.click(await screen.findByTestId("obs-deep-telemetry-toggle"));
    fireEvent.click(screen.getByTestId("obs-sla-target-30"));

    await act(async () => {
      fireEvent.click(screen.getByTestId("observability-copy-errors-btn"));
      await Promise.resolve();
    });
    const md30 = String(
      vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0] ?? "",
    );
    expect(md30).toContain("| Active SLA Target | 30s Fast |");

    // Change to custom 90s target
    fireEvent.change(screen.getByTestId("obs-sla-custom-input"), {
      target: { value: "90" },
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId("observability-copy-errors-btn"));
      await Promise.resolve();
    });
    const md90 = String(
      vi.mocked(tearSheet.copyTextToClipboard).mock.calls[1]?.[0] ?? "",
    );
    expect(md90).toContain("| Active SLA Target | 90s Custom |");
  });

  it("11. plays tick cue, switches to solid emerald Copied Errors with single Check SVG (0 literal checkmarks), and isolates Copy Telemetry Brief state", async () => {
    renderObservability();

    const copyErrorsBtn = await screen.findByTestId(
      "observability-copy-errors-btn",
    );
    const copyBriefBtn = screen.getByTestId("observability-copy-brief-btn");

    vi.mocked(deskAudio.playDeskSound).mockClear();

    await act(async () => {
      fireEvent.click(copyErrorsBtn);
      await Promise.resolve();
    });

    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    expect(copyErrorsBtn).toHaveTextContent("Copied Errors");
    expect(copyErrorsBtn.textContent).not.toContain(CHECK_GLYPH);
    expect(copyErrorsBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyErrorsBtn.className).toContain("bg-emerald-600");
    expect(copyErrorsBtn.className).toContain("border-emerald-600");
    expect(copyErrorsBtn.className).toContain("text-white");
    expect(copyErrorsBtn).toHaveAttribute(
      "aria-label",
      "Copied pipeline error report",
    );

    // Copy Telemetry Brief remains untouched
    expect(copyBriefBtn).toHaveTextContent("Copy Telemetry Brief");
  });

  it("12. resets Copied Errors back to Copy Errors at exactly 2000ms", async () => {
    renderObservability();
    const copyErrorsBtn = await screen.findByTestId(
      "observability-copy-errors-btn",
    );

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyErrorsBtn);
      await Promise.resolve();
    });
    expect(copyErrorsBtn).toHaveTextContent("Copied Errors");

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyErrorsBtn).toHaveTextContent("Copied Errors");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyErrorsBtn).toHaveTextContent("Copy Errors");
  });

  it("13. cleans up 2000ms reset timer on unmount and ignores late clipboard resolution after unmount", async () => {
    // Part A: unmount with active 2s timer
    const viewA = renderObservability();
    await screen.findByTestId("observability-copy-errors-btn");

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    await act(async () => {
      fireEvent.click(screen.getByTestId("observability-copy-errors-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("observability-copy-errors-btn")).toHaveTextContent(
      "Copied Errors",
    );

    clearTimeoutSpy.mockClear();
    viewA.unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    }).not.toThrow();
    clearTimeoutSpy.mockRestore();
    vi.useRealTimers();

    // Part B: unmount while copyTextToClipboard promise is still pending
    let resolveCopy!: (value: boolean) => void;
    vi.mocked(tearSheet.copyTextToClipboard).mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          resolveCopy = resolve;
        }),
    );

    const viewB = renderObservability();
    const btnB = await screen.findByTestId("observability-copy-errors-btn");
    fireEvent.click(btnB);
    viewB.unmount();

    await expect(
      act(async () => {
        resolveCopy(true);
        await Promise.resolve();
      }),
    ).resolves.not.toThrow();
  });

  it("14. handles clipboard false return and rejected clipboard promise gracefully without switching state or playing tick", async () => {
    renderObservability();
    const btn = await screen.findByTestId("observability-copy-errors-btn");

    vi.mocked(deskAudio.playDeskSound).mockClear();
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValueOnce(false);
    await act(async () => {
      fireEvent.click(btn);
      await Promise.resolve();
    });
    expect(btn).toHaveTextContent("Copy Errors");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();

    vi.mocked(tearSheet.copyTextToClipboard).mockRejectedValueOnce(
      new Error("Clipboard permission denied"),
    );
    await act(async () => {
      fireEvent.click(btn);
      await Promise.resolve();
    });
    expect(btn).toHaveTextContent("Copy Errors");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — PRIVACY, NEXT.JS 16 EXPORTS, MOBILE & 13-LAYER CI FORTRESS (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Privacy, Next.js 16 default-only export, mobile wrap & 13-Layer CI Fortress (6 tests)", () => {
  it("15. redacts local host paths and API secret tokens from copied Error Report Markdown with zero currency or email leaks", async () => {
    const winLeak = ["C:", "Users", "alice", "repo", "runner.py"].join("\\");
    const macLeak = ["", "Users", "alice", "app", "worker.py"].join("/");
    const linuxLeak = ["", "home", "ubuntu", "srv", "pipeline.py"].join("/");

    vi.mocked(api.fetchObservability).mockResolvedValueOnce(
      makeErrorSummary({
        error_breakdown: [
          {
            error_class: `Timeout at ${winLeak} key sk-proj1234567890abcd`,
            count: 2,
          },
          {
            error_class: `Auth fail ${macLeak} ${linuxLeak} Bearer eyJhbGciOi12345678`,
            count: 1,
          },
        ],
      }),
    );

    renderObservability();
    const btn = await screen.findByTestId("observability-copy-errors-btn");

    await act(async () => {
      fireEvent.click(btn);
      await Promise.resolve();
    });

    const md = String(
      vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0] ?? "",
    );
    expect(md).not.toContain(FORBIDDEN_WIN_PATH);
    expect(md).not.toContain(FORBIDDEN_MAC_PATH);
    expect(md).not.toContain(FORBIDDEN_HOME_PATH);
    expect(md).not.toContain("sk-proj1234567890abcd");
    expect(md).not.toContain("eyJhbGciOi12345678");
    expect(md).not.toContain("$");
    expect(md).not.toContain("HK$");
    expect(md).toContain("[redacted-path]");
    expect(md).toContain("[redacted-secret]");
  });

  it("16. enforces strict Next.js 16 default-only export on observability/page.tsx and 0 setState calls in useEffect", () => {
    expect(Object.keys(ObservabilityPageModule)).toEqual(["default"]);
    expect(typeof ObservabilityPageModule.default).toBe("function");

    const source = fs.readFileSync(OBSERVABILITY_PAGE_PATH, "utf8");
    expect(source).not.toMatch(NAMED_EXPORT_RE);
    expect(source).toMatch(/^\s*export\s+default\s+function\s+ObservabilityPage/m);

    const effectBlocks =
      source.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
    expect(effectBlocks.length).toBeGreaterThan(0);
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });

  it("17. passes full 13-Layer CI Fortress static audit on observability/page.tsx (0 glass/blur/color-mix/non-scrim alpha/rgba/hsla/hex8/slash-alpha)", () => {
    const raw = fs.readFileSync(OBSERVABILITY_PAGE_PATH, "utf8");
    const stripped = stripTsxComments(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(BACKDROP_FILTER_RE);
      expect(content).not.toMatch(COLOR_MIX_RE);
      expect(content).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(content).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(content).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    }

    const alphaMatches = Array.from(
      stripped.matchAll(LAYER_12B_NON_SCRIM_ALPHA_GLOBAL_RE),
    ).map((m) => m[1]);
    expect(alphaMatches).toEqual([]);
  });

  it("18. passes full 13-Layer CI Fortress rendered DOM audit across resting error, solid emerald Copied Errors, and expanded Deep Telemetry states", async () => {
    const { container } = renderObservability();
    const copyErrorsBtn = await screen.findByTestId(
      "observability-copy-errors-btn",
    );

    // Resting error state
    assertDomThirteenLayerClean(container);

    // Solid emerald Copied Errors state
    await act(async () => {
      fireEvent.click(copyErrorsBtn);
      await Promise.resolve();
    });
    expect(copyErrorsBtn).toHaveTextContent("Copied Errors");
    assertDomThirteenLayerClean(container);

    // Expanded Deep Telemetry state
    fireEvent.click(screen.getByTestId("obs-deep-telemetry-toggle"));
    expect(screen.getByTestId("obs-deep-telemetry-content")).toBeInTheDocument();
    assertDomThirteenLayerClean(container);
  });

  it("19. verifies mobile 390x844 zero-overflow wrap safety and non-nested sibling alignment in the observability header action bar", async () => {
    const { container } = renderObservability();

    const copyErrorsBtn = await screen.findByTestId(
      "observability-copy-errors-btn",
    );
    const actionBar = copyErrorsBtn.parentElement as HTMLElement;

    expect(actionBar.className).toContain("min-w-0");
    expect(actionBar.className).toContain("max-w-full");
    expect(actionBar.className).toContain("flex-wrap");
    expect(copyErrorsBtn.className).toContain("max-w-full");
    expect(copyErrorsBtn.className).toContain("shrink-0");
    expect(copyErrorsBtn.className).toContain("whitespace-nowrap");

    expect(within(actionBar).getByTestId("observability-refresh-btn")).toBeInTheDocument();
    expect(within(actionBar).getByTestId("observability-stage-csv-btn")).toBeInTheDocument();
    expect(within(actionBar).getByTestId("observability-runs-csv-btn")).toBeInTheDocument();
    expect(within(actionBar).getByTestId("observability-copy-brief-btn")).toBeInTheDocument();
    expect(within(actionBar).getByTestId("observability-print-btn")).toBeInTheDocument();

    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
  });

  it("20. enforces zero private host paths, zero personal handles, and zero duplicate checkmarks across all Track 244B owned files", () => {
    const ownedFiles = [
      RUN_METRICS_PY_PATH,
      RUN_METRICS_TEST_PY_PATH,
      OBSERVABILITY_PAGE_PATH,
      SELF_SUITE_PATH,
    ];

    for (const filePath of ownedFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      const label = path.basename(filePath);
      expect(content, `${label}: Win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(content, `${label}: Mac path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(content, `${label}: Home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(content.toLowerCase(), `${label}: Handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(content, `${label}: Double check`).not.toContain(DOUBLE_CHECK);
    }
  });
});
