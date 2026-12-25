/**
 * MarketPulse Cycle 242 — Track 242B (355th Vitest Suite — EXACTLY 20 tests):
 * - Backend `prediction_resolver.py` static hardening contract guards
 *   (numeric bool/NaN/Inf safety, ISO 'Z' datetime parsing, HKEX 4-digit
 *   canonicalization + cache coalescing, horizon-scaled maturity)
 * - Pure helper `buildBatchFailureReportMarkdown(batch)` (metadata, counts,
 *   top diagnosis, US + HKEX ticker bullets, deduplication, privacy redaction,
 *   reason/item capping, and zero-failure/non-finite resilience)
 * - Rendered `<BatchProgress />` 1-click `Copy Failures` pill
 *   (`data-testid="batch-copy-failures-btn"`): conditional visibility, clipboard
 *   payload accuracy, solid emerald single-SVG `Copied` 2s cycle + unmount timer
 *   cleanup, clipboard error fallback, state isolation, mobile 390x844 wrap
 *   safety, and full 13-Layer CI Fortress static + rendered DOM hygiene.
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
  buildBatchFailureReportMarkdown,
  type BatchProgressView,
} from "@/components/BatchProgress";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

const apiMocks = vi.hoisted(() => ({
  fetchBatch: vi.fn(),
  retryFailedPipelineRuns: vi.fn(),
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

vi.mock("@/lib/api", () => ({
  fetchBatch: apiMocks.fetchBatch,
  retryFailedPipelineRuns: apiMocks.retryFailedPipelineRuns,
}));

vi.mock("@/lib/desk-audio", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/desk-audio")>("@/lib/desk-audio");
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

vi.mock("@/lib/tear-sheet", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/tear-sheet")>("@/lib/tear-sheet");
  return {
    ...actual,
    copyTextToClipboard: vi.fn(async () => true),
  };
});

// ── Paths & 13-Layer CI Fortress Regexes ─────────────────────────────────────

const FRONTEND_ROOT = process.cwd();
const REPO_ROOT = path.resolve(FRONTEND_ROOT, "..");
const RESOLVER_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "services",
  "prediction_resolver.py",
);
const RESOLVER_TEST_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_prediction_resolver_hardening.py",
);
const BATCH_PROGRESS_PATH = path.join(
  FRONTEND_ROOT,
  "src",
  "components",
  "BatchProgress.tsx",
);
const SELF_SUITE_PATH = path.join(
  FRONTEND_ROOT,
  "src",
  "tests",
  "prediction-resolver-and-batch-copy-failures.test.tsx",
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

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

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

  let foundLightSurface = false;
  let foundDarkSurface = false;

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const style = el.getAttribute("style") ?? "";
    if (/\bbg-white\b/.test(cls)) foundLightSurface = true;
    if (/(?:^|\s)dark:bg-\[#(?:161e2e|0f172a|2a1219)\](?=\s|$)/.test(cls)) {
      foundDarkSurface = true;
    }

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
        `Unexpected /NN opacity token "${match[1]}" on <${el.tagName.toLowerCase()}> (class="${cls}")`,
      );
    }
  }

  expect(foundLightSurface).toBe(true);
  expect(foundDarkSurface).toBe(true);
}

function makeBatch(
  overrides: Partial<BatchProgressView> = {},
): BatchProgressView {
  return {
    id: "batch-242b",
    status: "failed",
    stock_count: 4,
    running_count: 0,
    done_count: 1,
    failed_count: 2,
    skipped_count: 1,
    eta_seconds: null,
    spend_usd: 0.012,
    preflight: {
      stocks: 4,
      analysts: 4,
      runs: 16,
      eta_seconds: 90,
      estimated_cost_usd: 0.02,
      note: "",
      exempt_from_daily_quota: false,
      exempt_from_active_cap: false,
    },
    digest: [],
    top_failure_label: "Engine offline",
    top_failure_hint: "Start Ollama or switch provider in Settings.",
    failures: [
      { ticker: "NVDA", error: "Connection refused on port 11434" },
      { ticker: "0700.HK", error: "Ollama daemon unreachable" },
    ],
    items: [
      { ticker: "MSFT", status: "done", error: null },
      { ticker: "AAPL", status: "skipped", error: "Scanned recently" },
      {
        ticker: "NVDA",
        status: "failed",
        error: "Connection refused on port 11434",
      },
      {
        ticker: "0700.HK",
        status: "failed",
        error: "Ollama daemon unreachable",
      },
    ],
    ...overrides,
  };
}

let activeQueryClients: QueryClient[] = [];

function renderWithQueryClient(
  batch: BatchProgressView,
  opts: { onRetry?: () => void; onCancel?: () => void } = {},
) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeQueryClients.push(qc);
  return {
    queryClient: qc,
    ...render(
      <QueryClientProvider client={qc}>
        <BatchProgress
          batch={batch}
          onRetry={opts.onRetry}
          onCancel={opts.onCancel}
        />
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  apiMocks.retryFailedPipelineRuns.mockResolvedValue({
    retried_count: 2,
    skipped_count: 0,
    runs: [],
  });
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
// BLOCK 1 — BACKEND prediction_resolver.py STATIC HARDENING CONTRACTS (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — prediction_resolver.py static hardening contracts (4 tests)", () => {
  const resolverSrc = fs.readFileSync(RESOLVER_PY_PATH, "utf8");
  const backendTestSrc = fs.readFileSync(RESOLVER_TEST_PY_PATH, "utf8");

  it("1. enforces strict finite-positive non-bool price validation across _is_valid_price, _as_outcome, _default_price_fetcher, and resolve_predictions", () => {
    expect(resolverSrc).toContain("def _is_valid_price(");
    expect(resolverSrc).toContain("not isinstance(value, bool)");
    expect(resolverSrc).toContain("math.isfinite(value)");
    expect(resolverSrc).toContain("value > 0");
    // Reused in _default_price_fetcher, _as_outcome (scalar + dict), and resolve_predictions
    const usageCount = (resolverSrc.match(/_is_valid_price\(/g) ?? []).length;
    expect(usageCount).toBeGreaterThanOrEqual(5);
  });

  it("2. enforces _parse_source_datetime ISO 'Z' + naive-UTC helper reused in both _age_days and resolve_predictions", () => {
    expect(resolverSrc).toContain("def _parse_source_datetime(");
    expect(resolverSrc).toContain("+00:00");
    expect(resolverSrc).toContain("timezone.utc");
    const usageCount = (resolverSrc.match(/_parse_source_datetime\(/g) ?? [])
      .length;
    // Definition + _age_days + resolve_predictions
    expect(usageCount).toBeGreaterThanOrEqual(3);
  });

  it("3. enforces HKEX 4-digit zfill ticker canonicalization before price_cache lookup and fetcher invocation", () => {
    expect(resolverSrc).toContain("def _canonicalize_ticker(");
    expect(resolverSrc).toContain(".zfill(4)}.HK");

    const canonIdx = resolverSrc.indexOf(
      'ticker = _canonicalize_ticker(row.get("ticker"))',
    );
    const cacheKeyIdx = resolverSrc.indexOf(
      "key = _cache_key(ticker, as_of, horizon_days)",
    );
    const invokeIdx = resolverSrc.indexOf(
      "_invoke_fetcher, fetch, ticker, as_of, horizon_days",
    );
    expect(canonIdx).toBeGreaterThan(-1);
    expect(cacheKeyIdx).toBeGreaterThan(canonIdx);
    expect(invokeIdx).toBeGreaterThan(cacheKeyIdx);
  });

  it("4. verifies horizon scaling helper and 5-test backend hardening pytest file with zero private host paths", () => {
    expect(resolverSrc).toContain("def _needed_age_days(");
    const testDefs = backendTestSrc.match(/^(?:async )?def test_/gm) ?? [];
    expect(testDefs).toHaveLength(5);

    for (const source of [resolverSrc, backendTestSrc]) {
      expect(source).not.toContain(FORBIDDEN_WIN_PATH);
      expect(source).not.toContain(FORBIDDEN_MAC_PATH);
      expect(source).not.toContain(FORBIDDEN_HOME_PATH);
      expect(source.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — buildBatchFailureReportMarkdown PURE HELPER (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — buildBatchFailureReportMarkdown pure helper (6 tests)", () => {
  it("5. formats Batch ID, status, completed/failed/skipped counts, top diagnosis, and US + HKEX failed ticker bullets", () => {
    const md = buildBatchFailureReportMarkdown(makeBatch());

    expect(md).toContain("# MarketPulse Batch Failure Report");
    expect(md).toContain("- **Batch ID:** `batch-242b`");
    expect(md).toContain("- **Status:** failed");
    expect(md).toContain(
      "- **Counts:** 1 completed · 2 failed · 1 skipped (of 4 stocks)",
    );
    expect(md).toContain(
      "- **Top Diagnosis:** Engine offline — Start Ollama or switch provider in Settings.",
    );
    expect(md).toContain("## Failed Tickers (2)");
    expect(md).toContain("- **NVDA**: Connection refused on port 11434");
    expect(md).toContain("- **0700.HK**: Ollama daemon unreachable");
    expect(md).not.toContain("MSFT");
    expect(md).not.toContain("AAPL");
  });

  it("6. deduplicates overlapping tickers across batch.failures and failed items and upgrades generic reasons", () => {
    const md = buildBatchFailureReportMarkdown(
      makeBatch({
        failures: [
          { ticker: "NVDA", error: "" },
          { ticker: "0700.HK", error: "HTTP 429 rate limit exceeded" },
        ],
        items: [
          { ticker: "MSFT", status: "done", error: null },
          {
            ticker: "nvda",
            status: "failed",
            error: "HTTP 429 too many requests",
          },
          {
            ticker: "0700.HK",
            status: "failed",
            error: "HTTP 429 rate limit exceeded",
          },
          {
            ticker: "9988.HK",
            status: "failed",
            error: "Model timeout after 90s",
          },
        ],
      }),
    );

    expect(md).toContain("## Failed Tickers (3)");
    expect(md).toContain("- **NVDA**: HTTP 429 too many requests");
    expect(md).toContain("- **0700.HK**: HTTP 429 rate limit exceeded");
    expect(md).toContain("- **9988.HK**: Model timeout after 90s");
    expect(md.match(/\*\*NVDA\*\*/gi)).toHaveLength(1);
    expect(md.match(/\*\*0700\.HK\*\*/g)).toHaveLength(1);
  });

  it("7. derives client-side top failure diagnosis when server top_failure_label is omitted and handles empty error text", () => {
    const clientDerived = buildBatchFailureReportMarkdown(
      makeBatch({
        top_failure_label: null,
        top_failure_hint: null,
        failures: [{ ticker: "0700.HK", error: "401 Unauthorized API key" }],
        items: [
          {
            ticker: "0700.HK",
            status: "failed",
            error: "401 Unauthorized API key",
          },
        ],
      }),
    );
    expect(clientDerived).toContain(
      "- **Top Diagnosis:** Auth / API key — Verify your API key in Settings.",
    );

    const noDetails = buildBatchFailureReportMarkdown(
      makeBatch({
        top_failure_label: null,
        top_failure_hint: null,
        failed_count: 2,
        failures: [],
        items: [],
      }),
    );
    expect(noDetails).toContain(
      "- **Top Diagnosis:** Pipeline error — Check engine status and retry failed stocks.",
    );
    expect(noDetails).toContain("- _No per-ticker error details recorded._");
  });

  it("8. redacts local host paths and API secret tokens cleanly for privacy-safe reports", () => {
    const winLeak = ["C:", "Users", "alice", "workspace", "runner.py"].join(
      "\\",
    );
    const macLeak = ["", "Users", "alice", "app", "pipeline.ts"].join("/");
    const linuxLeak = ["", "home", "ubuntu", "srv", "worker.py"].join("/");

    const md = buildBatchFailureReportMarkdown(
      makeBatch({
        failures: [
          {
            ticker: "NVDA",
            error: `Crash at ${winLeak} with key sk-proj1234567890abcdef`,
          },
          {
            ticker: "0700.HK",
            error: `Failed in ${macLeak} (${linuxLeak}) Bearer eyJhbGciOi12345678`,
          },
        ],
        items: [],
      }),
    );

    expect(md).not.toContain(FORBIDDEN_WIN_PATH);
    expect(md).not.toContain(FORBIDDEN_MAC_PATH);
    expect(md).not.toContain(FORBIDDEN_HOME_PATH);
    expect(md).not.toContain("sk-proj1234567890abcdef");
    expect(md).not.toContain("eyJhbGciOi12345678");
    expect(md).toContain("[redacted-path]");
    expect(md).toContain("[redacted-secret]");
  });

  it("9. caps overly long error reasons at <= 180 chars with ellipsis and caps bullet lists at 25 items", () => {
    const veryLongReason = `Upstream provider failure: ${"timeout_detail ".repeat(24)}`;
    const manyFailures = Array.from({ length: 28 }, (_, idx) => ({
      ticker: idx % 2 === 0 ? `US${idx + 1}` : `${String(idx + 1).padStart(4, "0")}.HK`,
      error: idx === 0 ? veryLongReason : `Error detail ${idx + 1}`,
    }));

    const md = buildBatchFailureReportMarkdown(
      makeBatch({
        stock_count: 30,
        done_count: 2,
        failed_count: 28,
        skipped_count: 0,
        failures: manyFailures,
        items: [],
      }),
    );

    expect(md).toContain("## Failed Tickers (28)");
    expect(md).toContain("- _…and 3 more failed tickers._");

    const firstBullet = md
      .split("\n")
      .find((line) => line.startsWith("- **US1**: "));
    expect(firstBullet).toBeDefined();
    const reasonText = (firstBullet ?? "").slice("- **US1**: ".length);
    expect(reasonText.length).toBeLessThanOrEqual(180);
    expect(reasonText.endsWith("…")).toBe(true);
  });

  it("10. handles healthy zero-failure batches and non-finite counts safely without throwing", () => {
    const md = buildBatchFailureReportMarkdown(
      makeBatch({
        id: "   ",
        status: "completed",
        stock_count: Number.NaN,
        done_count: 4,
        failed_count: 0,
        skipped_count: -2,
        top_failure_label: null,
        top_failure_hint: null,
        failures: [],
        items: [{ ticker: "NVDA", status: "done", error: null }],
      }),
    );

    expect(md).toContain("- **Batch ID:** `unknown`");
    expect(md).toContain(
      "- **Counts:** 4 completed · 0 failed · 0 skipped (of 0 stocks)",
    );
    expect(md).not.toContain("**Top Diagnosis:**");
    expect(md).toContain("## Failed Tickers (0)");
    expect(md).toContain("- _No failed tickers recorded._");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — RENDERED <BatchProgress /> Copy Failures & 13-LAYER FORTRESS (10 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <BatchProgress /> Copy Failures & 13-Layer Fortress (10 tests)", () => {
  it("11. hides Copy Failures on healthy batches, zero-failure failed status, and active batches (running/queued/cancelling)", () => {
    const { rerender } = render(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          done_count: 4,
          failed_count: 0,
          skipped_count: 0,
          top_failure_label: null,
          top_failure_hint: null,
          failures: [],
          items: [{ ticker: "NVDA", status: "done", error: null }],
        })}
      />,
    );
    expect(screen.queryByTestId("batch-copy-failures-btn")).toBeNull();

    // status === "failed" with 0 failed_count, 0 failedItems, 0 failures
    rerender(
      <BatchProgress
        batch={makeBatch({
          status: "failed",
          done_count: 0,
          failed_count: 0,
          skipped_count: 0,
          top_failure_label: null,
          top_failure_hint: null,
          failures: [],
          items: [],
        })}
      />,
    );
    expect(screen.queryByTestId("batch-copy-failures-btn")).toBeNull();

    for (const activeStatus of ["running", "queued", "cancelling"] as const) {
      rerender(
        <BatchProgress
          batch={makeBatch({
            status: activeStatus,
            failed_count: 2,
          })}
        />,
      );
      expect(screen.queryByTestId("batch-copy-failures-btn")).toBeNull();
    }
  });

  it("12. renders Copy Failures on failed batch, partial-failure completed batch, and when failedItems.length > 0 with failed_count === 0", () => {
    const { rerender } = render(<BatchProgress batch={makeBatch()} />);
    const btn = screen.getByTestId("batch-copy-failures-btn");
    expect(btn).toBeInTheDocument();
    expect(btn).toHaveTextContent("Copy Failures");
    expect(btn.className).toContain("print:hidden");
    expect(btn.className).toContain("al-print-hide");

    // Partial failure completed batch
    rerender(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          done_count: 3,
          failed_count: 1,
          skipped_count: 0,
          failures: [{ ticker: "0700.HK", error: "Read timeout" }],
          items: [
            { ticker: "NVDA", status: "done", error: null },
            { ticker: "0700.HK", status: "failed", error: "Read timeout" },
          ],
        })}
      />,
    );
    expect(screen.getByTestId("batch-copy-failures-btn")).toBeInTheDocument();

    // failedItems.length > 0 even when failed_count === 0
    rerender(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          done_count: 1,
          failed_count: 0,
          skipped_count: 0,
          failures: [],
          items: [
            { ticker: "NVDA", status: "done", error: null },
            { ticker: "0700.HK", status: "failed", error: "Timeout" },
          ],
        })}
      />,
    );
    expect(screen.getByTestId("batch-copy-failures-btn")).toBeInTheDocument();
  });

  it("13. clicking Copy Failures copies exact Markdown report (US + HKEX), plays tick, and shows solid emerald single-SVG Copied with zero duplicate checkmarks", async () => {
    const batch = makeBatch();
    render(<BatchProgress batch={batch} />);

    const copyBtn = screen.getByTestId("batch-copy-failures-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    const copiedText = vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0];
    expect(copiedText).toBe(buildBatchFailureReportMarkdown(batch));
    expect(copiedText).toContain("NVDA");
    expect(copiedText).toContain("0700.HK");
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("text-white");
    expect(copyBtn).toHaveAttribute("aria-label", "Copied batch failure report");
  });

  it("14. resets Copied back to Copy Failures at exactly 2000ms", async () => {
    render(<BatchProgress batch={makeBatch()} />);
    vi.useFakeTimers();

    const copyBtn = screen.getByTestId("batch-copy-failures-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied");

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveTextContent("Copy Failures");
  });

  it("15. cleans up 2000ms timer on unmount and ignores pending clipboard resolution after unmount", async () => {
    // Part A: unmount with active 2000ms reset timer
    const viewA = render(<BatchProgress batch={makeBatch()} />);
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    await act(async () => {
      fireEvent.click(screen.getByTestId("batch-copy-failures-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("batch-copy-failures-btn")).toHaveTextContent(
      "Copied",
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

    const viewB = render(<BatchProgress batch={makeBatch()} />);
    fireEvent.click(screen.getByTestId("batch-copy-failures-btn"));
    viewB.unmount();

    await expect(
      act(async () => {
        resolveCopy(true);
        await Promise.resolve();
      }),
    ).resolves.not.toThrow();
  });

  it("16. stays Copy Failures and skips tick cue when copyTextToClipboard returns false or rejects", async () => {
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValueOnce(false);
    render(<BatchProgress batch={makeBatch()} />);

    const copyBtn = screen.getByTestId("batch-copy-failures-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copy Failures");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();

    // Also handles rejected clipboard promise safely
    vi.mocked(tearSheet.copyTextToClipboard).mockRejectedValueOnce(
      new Error("Clipboard permission denied"),
    );
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copy Failures");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();
  });

  it("17. isolates Copy Failures Copied state from Copy Digest and resets automatically when batch.id changes", async () => {
    const { rerender } = render(
      <BatchProgress batch={makeBatch({ id: "batch-one" })} />,
    );

    const failuresBtn = screen.getByTestId("batch-copy-failures-btn");
    const digestBtn = screen.getByTestId("batch-progress-copy-btn");

    await act(async () => {
      fireEvent.click(failuresBtn);
      await Promise.resolve();
    });

    expect(failuresBtn).toHaveTextContent("Copied");
    expect(digestBtn).toHaveTextContent("Copy Digest");

    // Switching batch.id clears Copied automatically from pure render state
    rerender(<BatchProgress batch={makeBatch({ id: "batch-two" })} />);
    expect(screen.getByTestId("batch-copy-failures-btn")).toHaveTextContent(
      "Copy Failures",
    );
  });

  it("18. coexists as a non-nested mobile-wrap-safe sibling of Retry Failed, Settings ->, and Telemetry -> inside batch-failure-recovery-bar", () => {
    const { container } = renderWithQueryClient(makeBatch());

    const bar = screen.getByTestId("batch-failure-recovery-bar");
    const retryBtn = screen.getByTestId("batch-retry-failed-btn");
    const copyFailuresBtn = screen.getByTestId("batch-copy-failures-btn");
    const settingsLink = screen.getByTestId("batch-settings-link");
    const telemetryLink = screen.getByTestId("batch-telemetry-link");

    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(bar.className).toContain("flex-wrap");

    expect(copyFailuresBtn.parentElement).toBe(retryBtn.parentElement);
    expect(copyFailuresBtn.parentElement).toBe(settingsLink.parentElement);
    expect(copyFailuresBtn.parentElement).toBe(telemetryLink.parentElement);

    const actionGroup = copyFailuresBtn.parentElement as HTMLElement;
    expect(actionGroup.className).toContain("min-w-0");
    expect(actionGroup.className).toContain("max-w-full");
    expect(actionGroup.className).toContain("flex-wrap");

    expect(copyFailuresBtn.className).toContain("shrink-0");
    expect(copyFailuresBtn.className).toContain("whitespace-nowrap");
    expect(copyFailuresBtn.className).toContain("max-w-full");
    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
  });

  it("19. passes full 13-Layer CI Fortress static audit on BatchProgress.tsx and this 355th suite", () => {
    const componentRaw = fs.readFileSync(BATCH_PROGRESS_PATH, "utf8");
    const componentStripped = stripTsxComments(componentRaw);
    const selfRaw = fs.readFileSync(SELF_SUITE_PATH, "utf8");

    expect(componentRaw).not.toMatch(AL_GLASS_RE);
    expect(componentStripped).not.toMatch(BACKDROP_BLUR_RE);
    expect(componentStripped).not.toMatch(BACKDROP_FILTER_RE);
    expect(componentRaw).not.toMatch(COLOR_MIX_RE);
    expect(componentStripped).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);
    expect(
      Array.from(componentStripped.matchAll(LAYER_12B_NON_SCRIM_ALPHA_GLOBAL_RE)),
    ).toEqual([]);
    expect(componentRaw).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
    expect(componentRaw).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
    expect(componentRaw).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);

    // Zero setState calls inside useEffect blocks
    const effectBlocks =
      componentRaw.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ??
      [];
    expect(effectBlocks.length).toBeGreaterThan(0);
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }

    for (const source of [componentRaw, selfRaw]) {
      expect(source).not.toContain(FORBIDDEN_WIN_PATH);
      expect(source).not.toContain(FORBIDDEN_MAC_PATH);
      expect(source).not.toContain(FORBIDDEN_HOME_PATH);
      expect(source.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(source).not.toContain(DOUBLE_CHECK);
    }
  });

  it("20. passes full 13-Layer CI Fortress rendered DOM audit across resting Copy Failures and active emerald Copied states", async () => {
    const { container } = renderWithQueryClient(makeBatch());

    // Resting state
    assertDomThirteenLayerClean(container);

    // Copied emerald state
    await act(async () => {
      fireEvent.click(screen.getByTestId("batch-copy-failures-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("batch-copy-failures-btn")).toHaveTextContent(
      "Copied",
    );
    assertDomThirteenLayerClean(container);
  });
});
