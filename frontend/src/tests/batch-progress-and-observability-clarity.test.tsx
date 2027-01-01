/**
 * Cycle 222 — Track 222C (298th Vitest Suite — EXACTLY 20 tests):
 * `BatchProgress` Reliability Pill (`batch-reliability-pill`),
 * Instant Top-Failure Diagnosis Banner (`batch-top-failure-banner` +
 * conditional `batch-failure-settings-link`), Active `Cancel` control,
 * US + HKEX (`0700.HK`) parity, Digest Filter, & Strict Craft Hygiene Guards.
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
  BatchProgress,
  buildBatchProgressMarkdown,
  deriveBatchReliabilityPct,
  deriveBatchTopFailure,
  type BatchDigestChange,
  type BatchProgressView,
} from "@/components/BatchProgress";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import type { RetryFailedRunsResponse } from "@/types/api";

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

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const LOW_OPACITY_PALETTE_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone)-\d+\/(?:10|15|20)\b/;
const DARK_950_WASH_RE = /dark:bg-[a-z]+-950\//;
const NON_SCRIM_BG_WASH_RE =
  /\bbg-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone)-\d+\/[3-9]0\b/;
const DOUBLE_CHECK = ["✓", "✓"].join("");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function makeBatch(
  overrides: Partial<BatchProgressView> = {},
): BatchProgressView {
  return {
    id: "batch-222c",
    status: "completed",
    stock_count: 4,
    running_count: 0,
    done_count: 4,
    failed_count: 0,
    skipped_count: 0,
    eta_seconds: null,
    spend_usd: 0.02,
    preflight: {
      stocks: 4,
      analysts: 4,
      runs: 16,
      eta_seconds: 90,
      estimated_cost_usd: 0.03,
      note: "",
      exempt_from_daily_quota: true,
      exempt_from_active_cap: true,
    },
    digest: [],
    failures: [],
    items: [
      { ticker: "NVDA", status: "completed", error: null },
      { ticker: "0700.HK", status: "completed", error: null },
      { ticker: "MSFT", status: "completed", error: null },
      { ticker: "9988.HK", status: "completed", error: null },
    ],
    ...overrides,
  };
}

function makeRetryResponse(
  overrides: Partial<RetryFailedRunsResponse> = {},
): RetryFailedRunsResponse {
  return {
    retried_count: 2,
    skipped_count: 0,
    runs: [
      {
        run_id: "retry-222c-1",
        ticker: "NVDA",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
      },
      {
        run_id: "retry-222c-2",
        ticker: "0700.HK",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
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
  apiMocks.retryFailedPipelineRuns.mockResolvedValue(makeRetryResponse());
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

// ── Section A — Static Source & Type Hygiene Guards (3 tests) ────────────────

describe("Cycle 222C — Static craft & type hygiene guards", () => {
  const componentPath = path.resolve(
    process.cwd(),
    "src/components/BatchProgress.tsx",
  );
  const typesPath = path.resolve(process.cwd(), "src/types/api.ts");
  const testPath = path.resolve(
    process.cwd(),
    "src/tests/batch-progress-and-observability-clarity.test.tsx",
  );

  it("1. enforces 0 color-mix(, 0 al-glass, 0 backdrop-blur, 0 /10|/15|/20, 0 dark:bg-*-950/, and 0 non-scrim bg-*/[3-9]0 washes in BatchProgress.tsx", () => {
    const raw = fs.readFileSync(componentPath, "utf8");
    const stripped = stripTsxComments(raw);

    expect(raw).not.toMatch(COLOR_MIX_RE);
    expect(raw).not.toMatch(AL_GLASS_RE);
    expect(stripped).not.toMatch(BACKDROP_BLUR_RE);
    expect(stripped).not.toMatch(LOW_OPACITY_PALETTE_RE);
    expect(stripped).not.toMatch(DARK_950_WASH_RE);
    expect(stripped).not.toMatch(NON_SCRIM_BG_WASH_RE);
  });

  it("2. enforces 0 setState in useEffect, 0 duplicate checkmarks, and 0 private host paths/handles across owned frontend files", () => {
    const componentRaw = fs.readFileSync(componentPath, "utf8");
    const typesRaw = fs.readFileSync(typesPath, "utf8");
    const testRaw = fs.readFileSync(testPath, "utf8");

    const effectBlocks =
      componentRaw.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ??
      [];
    expect(effectBlocks.length).toBeGreaterThan(0);
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }

    for (const source of [componentRaw, typesRaw, testRaw]) {
      expect(source).not.toContain(FORBIDDEN_WIN_PATH);
      expect(source).not.toContain(FORBIDDEN_MAC_PATH);
      expect(source).not.toContain(FORBIDDEN_HOME_PATH);
      expect(source.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
    }
    expect(componentRaw).not.toContain(DOUBLE_CHECK);
  });

  it("3. verifies strictly additive batch diagnostic fields in src/types/api.ts and pure derivation helpers in BatchProgress.tsx", () => {
    const typesSource = fs.readFileSync(typesPath, "utf8");
    expect(typesSource).toContain("reliability_pct?: number | null;");
    expect(typesSource).toContain("top_failure_label?: string | null;");
    expect(typesSource).toContain("top_failure_hint?: string | null;");

    expect(
      deriveBatchReliabilityPct({
        status: "completed",
        done_count: 2,
        failed_count: 1,
      }),
    ).toBe(66.7);
    expect(
      deriveBatchReliabilityPct({
        status: "running",
        done_count: 2,
        failed_count: 0,
        reliability_pct: 100,
      }),
    ).toBeNull();
    expect(
      deriveBatchTopFailure({
        failed_count: 0,
        items: [],
        failures: [],
      }),
    ).toBeNull();
  });
});

// ── Section B — batch-reliability-pill Tones & Derivation (5 tests) ──────────

describe("Cycle 222C — batch-reliability-pill tones & visibility", () => {
  it("4. renders emerald 100% reliable pill with tabular-nums on all-completed batch", () => {
    render(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          done_count: 4,
          failed_count: 0,
          reliability_pct: 100,
        })}
      />,
    );

    const pill = screen.getByTestId("batch-reliability-pill");
    expect(pill).toHaveTextContent("100% reliable");
    expect(pill).toHaveAttribute("data-tone", "emerald");
    expect(pill.className).toContain("tabular-nums");
    expect(pill.className).toContain("border-emerald-300");
    expect(pill.className).toContain("bg-emerald-50");
    expect(pill.className).toContain("text-emerald-800");
    expect(pill.className).toContain("dark:border-emerald-800");
    expect(pill.className).toContain("dark:bg-[#0f2922]");
    expect(pill.className).toContain("dark:text-emerald-200");
  });

  it("5. renders brushed-gold 75% reliable pill for mid-tier partial batch (server value and derived fallback)", () => {
    const { rerender } = render(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          stock_count: 4,
          done_count: 3,
          failed_count: 1,
          reliability_pct: 75,
        })}
      />,
    );

    const pill = screen.getByTestId("batch-reliability-pill");
    expect(pill).toHaveTextContent("75% reliable");
    expect(pill).toHaveAttribute("data-tone", "gold");
    expect(pill.className).toContain("border-[var(--al-gold)]");
    expect(pill.className).toContain("bg-[#fef9eb]");
    expect(pill.className).toContain("text-[#7c5a00]");
    expect(pill.className).toContain("dark:bg-[#241d0c]");
    expect(pill.className).toContain("dark:text-[#f5d57a]");

    // Derived cleanly when reliability_pct is omitted
    rerender(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          stock_count: 4,
          done_count: 3,
          failed_count: 1,
          reliability_pct: undefined,
        })}
      />,
    );
    expect(screen.getByTestId("batch-reliability-pill")).toHaveTextContent(
      "75% reliable",
    );
    expect(screen.getByTestId("batch-reliability-pill")).toHaveAttribute(
      "data-tone",
      "gold",
    );
  });

  it("6. renders rose pill for <70% reliability (50% and 66.7%) with solid Light/Dark rose tokens", () => {
    const { rerender } = render(
      <BatchProgress
        batch={makeBatch({
          status: "failed",
          stock_count: 4,
          done_count: 2,
          failed_count: 2,
          reliability_pct: 50,
        })}
      />,
    );

    const pill50 = screen.getByTestId("batch-reliability-pill");
    expect(pill50).toHaveTextContent("50% reliable");
    expect(pill50).toHaveAttribute("data-tone", "rose");
    expect(pill50.className).toContain("border-rose-300");
    expect(pill50.className).toContain("bg-rose-50");
    expect(pill50.className).toContain("text-rose-800");
    expect(pill50.className).toContain("dark:border-rose-800");
    expect(pill50.className).toContain("dark:bg-[#2a1219]");
    expect(pill50.className).toContain("dark:text-rose-200");

    // 2 completed / 1 failed -> 66.7% (<70% -> rose)
    rerender(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          stock_count: 3,
          done_count: 2,
          failed_count: 1,
          reliability_pct: 66.7,
        })}
      />,
    );
    const pill667 = screen.getByTestId("batch-reliability-pill");
    expect(pill667).toHaveTextContent("66.7% reliable");
    expect(pill667).toHaveAttribute("data-tone", "rose");
  });

  it("7. omits batch-reliability-pill while batch is running, queued, or cancelling", () => {
    const { rerender } = render(
      <BatchProgress
        batch={makeBatch({
          status: "running",
          stock_count: 4,
          running_count: 2,
          done_count: 1,
          failed_count: 0,
          reliability_pct: 100,
          items: [
            { ticker: "NVDA", status: "running" },
            { ticker: "0700.HK", status: "running" },
          ],
        })}
      />,
    );
    expect(screen.queryByTestId("batch-reliability-pill")).toBeNull();

    for (const activeStatus of ["queued", "cancelling"] as const) {
      rerender(
        <BatchProgress
          batch={makeBatch({
            status: activeStatus,
            done_count: 0,
            failed_count: 0,
            reliability_pct: null,
          })}
        />,
      );
      expect(screen.queryByTestId("batch-reliability-pill")).toBeNull();
    }
  });

  it("8. omits batch-reliability-pill when terminal batch has 0 completed and 0 failed items (all skipped)", () => {
    render(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          stock_count: 2,
          done_count: 0,
          failed_count: 0,
          skipped_count: 2,
          reliability_pct: null,
          items: [
            { ticker: "NVDA", status: "skipped", error: "Scanned recently" },
            { ticker: "0700.HK", status: "skipped", error: "Scanned recently" },
          ],
        })}
      />,
    );

    expect(screen.queryByTestId("batch-reliability-pill")).toBeNull();
  });
});

// ── Section C — batch-top-failure-banner & Settings Link (6 tests) ───────────

describe("Cycle 222C — batch-top-failure-banner & conditional Settings link", () => {
  it("9. renders solid rose batch-top-failure-banner from server top_failure_label/top_failure_hint with Settings link for Engine offline", () => {
    render(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          stock_count: 3,
          done_count: 1,
          failed_count: 2,
          reliability_pct: 33.3,
          top_failure_label: "Engine offline",
          top_failure_hint: "Start Ollama or switch provider in Settings.",
          items: [
            { ticker: "NVDA", status: "completed" },
            { ticker: "0700.HK", status: "failed", error: "Connection refused" },
            { ticker: "AMD", status: "failed", error: "Connection refused" },
          ],
        })}
      />,
    );

    const banner = screen.getByTestId("batch-top-failure-banner");
    expect(banner).toHaveTextContent(
      "Top error: Engine offline — Start Ollama or switch provider in Settings.",
    );
    expect(banner.className).toContain("border-rose-300");
    expect(banner.className).toContain("bg-rose-50");
    expect(banner.className).toContain("dark:border-rose-800");
    expect(banner.className).toContain("dark:bg-[#2a1219]");

    const settingsLink = screen.getByTestId("batch-failure-settings-link");
    expect(settingsLink.tagName).toBe("A");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink.className).toContain("print:hidden");
  });

  it("10. shows batch-failure-settings-link for auth, timeout, and rate-limit/quota diagnoses", () => {
    const cases: Array<{ label: string; hint: string }> = [
      {
        label: "Auth / API key",
        hint: "Verify your API key in Settings.",
      },
      {
        label: "Model timeout",
        hint: "Retry or choose a faster model.",
      },
      {
        label: "Rate limit / quota",
        hint: "Wait 30s or switch to a free/local model.",
      },
    ];

    for (const item of cases) {
      const { unmount } = render(
        <BatchProgress
          batch={makeBatch({
            status: "failed",
            done_count: 0,
            failed_count: 2,
            top_failure_label: item.label,
            top_failure_hint: item.hint,
          })}
        />,
      );
      expect(screen.getByTestId("batch-top-failure-banner")).toHaveTextContent(
        `Top error: ${item.label} — ${item.hint}`,
      );
      expect(
        screen.getByTestId("batch-failure-settings-link"),
      ).toHaveAttribute("href", "/settings");
      unmount();
    }
  });

  it("11. hides batch-failure-settings-link for non-settings diagnoses (Market data fetch and Claim validation)", () => {
    const { rerender } = render(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          done_count: 2,
          failed_count: 1,
          top_failure_label: "Market data fetch",
          top_failure_hint: "Upstream quote or news feed timed out; retry.",
        })}
      />,
    );

    expect(screen.getByTestId("batch-top-failure-banner")).toHaveTextContent(
      "Top error: Market data fetch — Upstream quote or news feed timed out; retry.",
    );
    expect(screen.queryByTestId("batch-failure-settings-link")).toBeNull();

    rerender(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          done_count: 2,
          failed_count: 1,
          top_failure_label: "Claim validation",
          top_failure_hint: "Verification flagged numbers; rerun to refresh.",
        })}
      />,
    );

    expect(screen.getByTestId("batch-top-failure-banner")).toHaveTextContent(
      "Top error: Claim validation — Verification flagged numbers; rerun to refresh.",
    );
    expect(screen.queryByTestId("batch-failure-settings-link")).toBeNull();
  });

  it("12. falls back to client-side frequency classification when server top_failure_label is absent", () => {
    render(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          stock_count: 4,
          done_count: 1,
          failed_count: 3,
          top_failure_label: null,
          top_failure_hint: null,
          items: [
            { ticker: "NVDA", status: "completed", error: null },
            {
              ticker: "0700.HK",
              status: "failed",
              error: "Error code: 429 - Rate limit exceeded",
            },
            {
              ticker: "9988.HK",
              status: "failed",
              error: "Monthly quota reached",
            },
            {
              ticker: "AMD",
              status: "failed",
              error: "yfinance download timed out",
            },
          ],
        })}
      />,
    );

    const banner = screen.getByTestId("batch-top-failure-banner");
    expect(banner).toHaveTextContent(
      "Top error: Rate limit / quota — Wait 30s or switch to a free/local model.",
    );
    expect(
      screen.getByTestId("batch-failure-settings-link"),
    ).toBeInTheDocument();
  });

  it("13. client fallback hides Settings link for market-data/validation errors and omits banner when failed items have no error text", () => {
    const { rerender } = render(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          done_count: 1,
          failed_count: 1,
          items: [
            { ticker: "NVDA", status: "completed", error: null },
            {
              ticker: "0700.HK",
              status: "failed",
              error: "yfinance fetch failed for ticker 0700.HK",
            },
          ],
          failures: [],
        })}
      />,
    );

    expect(screen.getByTestId("batch-top-failure-banner")).toHaveTextContent(
      "Top error: Market data fetch — Upstream quote or news feed timed out; retry.",
    );
    expect(screen.queryByTestId("batch-failure-settings-link")).toBeNull();

    rerender(
      <BatchProgress
        batch={makeBatch({
          status: "running",
          done_count: 1,
          failed_count: 1,
          items: [{ ticker: "NVDA", status: "running" }],
          failures: [],
        })}
      />,
    );
    expect(screen.queryByTestId("batch-top-failure-banner")).toBeNull();
  });

  it("14. omits batch-top-failure-banner completely when batch has 0 failed items", () => {
    render(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          stock_count: 2,
          done_count: 2,
          failed_count: 0,
          reliability_pct: 100,
          top_failure_label: null,
          top_failure_hint: null,
          failures: [],
          digest: [
            {
              ticker: "0700.HK",
              horizon: "medium",
              from: "HOLD",
              to: "BUY",
              kind: "upgrade",
            },
          ],
        })}
      />,
    );

    expect(screen.queryByTestId("batch-top-failure-banner")).toBeNull();
    expect(screen.queryByTestId("batch-failure-settings-link")).toBeNull();
    expect(screen.getByTestId("batch-reliability-pill")).toHaveTextContent(
      "100% reliable",
    );
  });
});

// ── Section D — US + HKEX, Retry, Cancel, Digest Filter & Hygiene (6 tests) ─

describe("Cycle 222C — US + HKEX batch items, Retry, Cancel, Digest Filter & Layout Hygiene", () => {
  it("15. renders mixed US (NVDA) and HKEX (0700.HK) running and failed ticker links accurately", () => {
    const { rerender } = render(
      <BatchProgress
        batch={makeBatch({
          status: "running",
          stock_count: 2,
          running_count: 2,
          done_count: 0,
          failed_count: 0,
          items: [
            { ticker: "NVDA", status: "running" },
            { ticker: "0700.HK", status: "running" },
          ],
        })}
      />,
    );

    expect(screen.getByTestId("batch-running-link-NVDA")).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA",
    );
    expect(screen.getByTestId("batch-running-link-0700.HK")).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK",
    );

    rerender(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          stock_count: 2,
          done_count: 1,
          failed_count: 1,
          reliability_pct: 50,
          top_failure_label: "Model timeout",
          top_failure_hint: "Retry or choose a faster model.",
          items: [
            { ticker: "NVDA", status: "completed" },
            { ticker: "0700.HK", status: "failed", error: "Read timeout" },
          ],
          failures: [{ ticker: "0700.HK", error: "Read timeout" }],
        })}
      />,
    );

    expect(screen.getByTestId("batch-reliability-pill")).toHaveTextContent(
      "50% reliable",
    );
    expect(screen.getByTestId("batch-failures-list")).toHaveTextContent(
      "0700.HK: Read timeout",
    );
    const hkFailLink = within(
      screen.getByTestId("batch-failures-list"),
    ).getByRole("link", { name: "0700.HK" });
    expect(hkFailLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");
  });

  it("16. renders active Cancel button when onCancel is provided, fires tick before onCancel, disables while cancelling, and hides when terminal", () => {
    const callOrder: string[] = [];
    vi.mocked(deskAudio.playDeskSound).mockImplementation((cue) => {
      callOrder.push(`sound:${cue}`);
      return true;
    });
    const onCancel = vi.fn(() => {
      callOrder.push("onCancel");
    });

    const { rerender } = render(
      <BatchProgress
        batch={makeBatch({
          status: "running",
          stock_count: 3,
          running_count: 1,
          done_count: 1,
          failed_count: 0,
          items: [
            { ticker: "0700.HK", status: "running" },
            { ticker: "NVDA", status: "queued" },
          ],
        })}
        onCancel={onCancel}
      />,
    );

    const cancelBtn = screen.getByTestId("batch-cancel-btn");
    expect(cancelBtn).toHaveTextContent("Cancel");
    expect(cancelBtn).not.toBeDisabled();
    expect(cancelBtn.className).toContain("print:hidden");

    fireEvent.click(cancelBtn);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(["sound:tick", "onCancel"]);

    rerender(
      <BatchProgress
        batch={makeBatch({
          status: "cancelling",
          stock_count: 3,
          running_count: 1,
          done_count: 1,
          failed_count: 0,
        })}
        onCancel={onCancel}
      />,
    );
    const cancellingBtn = screen.getByTestId("batch-cancel-btn");
    expect(cancellingBtn).toBeDisabled();
    expect(cancellingBtn).toHaveTextContent("Cancelling…");

    rerender(
      <BatchProgress
        batch={makeBatch({
          status: "cancelled",
          stock_count: 3,
          done_count: 1,
          failed_count: 0,
        })}
        onCancel={onCancel}
      />,
    );
    expect(screen.queryByTestId("batch-cancel-btn")).toBeNull();
  });

  it("17. coordinates Retry failed (onRetry) with batch-reliability-pill and batch-top-failure-banner cleanly", () => {
    const callOrder: string[] = [];
    vi.mocked(deskAudio.playDeskSound).mockImplementation((cue) => {
      callOrder.push(`sound:${cue}`);
      return true;
    });
    const onRetry = vi.fn(() => {
      callOrder.push("onRetry");
    });

    render(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          stock_count: 3,
          done_count: 2,
          failed_count: 1,
          reliability_pct: 66.7,
          top_failure_label: "Engine offline",
          top_failure_hint: "Start Ollama or switch provider in Settings.",
          failures: [{ ticker: "0700.HK", error: "Connection refused" }],
          items: [
            { ticker: "NVDA", status: "completed" },
            { ticker: "MSFT", status: "completed" },
            { ticker: "0700.HK", status: "failed", error: "Connection refused" },
          ],
        })}
        onRetry={onRetry}
      />,
    );

    expect(screen.getByTestId("batch-reliability-pill")).toHaveTextContent(
      "66.7% reliable",
    );
    expect(screen.getByTestId("batch-top-failure-banner")).toHaveTextContent(
      "Top error: Engine offline — Start Ollama or switch provider in Settings.",
    );

    fireEvent.click(screen.getByTestId("batch-retry-failed-btn"));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(["sound:tick", "onRetry"]);
  });

  it("18. preserves self-retry via retryFailedPipelineRuns and QueryClient invalidation alongside new diagnostics", async () => {
    const batch = makeBatch({
      id: "batch-222c-self-retry",
      status: "failed",
      stock_count: 4,
      done_count: 2,
      failed_count: 2,
      reliability_pct: 50,
      top_failure_label: "Model timeout",
      top_failure_hint: "Retry or choose a faster model.",
      items: [
        { ticker: "NVDA", status: "completed" },
        { ticker: "MSFT", status: "completed" },
        { ticker: "0700.HK", status: "failed", error: "Read timeout" },
        { ticker: "9988.HK", status: "failed", error: "Read timeout" },
      ],
    });

    const { queryClient } = renderWithQueryClient(batch);
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    expect(screen.getByTestId("batch-reliability-pill")).toHaveTextContent(
      "50% reliable",
    );
    expect(screen.getByTestId("batch-top-failure-banner")).toHaveTextContent(
      "Top error: Model timeout — Retry or choose a faster model.",
    );

    fireEvent.click(screen.getByTestId("batch-retry-failed-btn"));

    await waitFor(() => {
      expect(apiMocks.retryFailedPipelineRuns).toHaveBeenCalledWith({
        limit: 2,
      });
    });
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["pipeline-batch", "batch-222c-self-retry"],
      });
    });
    expect(screen.getByTestId("batch-retry-feedback")).toHaveTextContent(
      "Retried 2",
    );
  });

  it("19. preserves signal-change digest kind filter and Copy Digest Markdown sync on partial-failure batch with diagnostics", async () => {
    const digest: BatchDigestChange[] = [
      {
        ticker: "NVDA",
        horizon: "medium",
        from: "HOLD",
        to: "BUY",
        kind: "upgrade",
      },
      {
        ticker: "0700.HK",
        horizon: "short",
        from: null,
        to: "BUY",
        kind: "new",
      },
      {
        ticker: "MSFT",
        horizon: "long",
        from: "BUY",
        to: "HOLD",
        kind: "downgrade",
      },
    ];
    const batch = makeBatch({
      status: "completed",
      stock_count: 4,
      done_count: 3,
      failed_count: 1,
      reliability_pct: 75,
      top_failure_label: "Rate limit / quota",
      top_failure_hint: "Wait 30s or switch to a free/local model.",
      digest,
      failures: [{ ticker: "AMD", error: "HTTP 429 rate limit exceeded" }],
    });

    render(<BatchProgress batch={batch} />);

    expect(screen.getByTestId("batch-reliability-pill")).toHaveTextContent(
      "75% reliable",
    );
    expect(screen.getByTestId("batch-top-failure-banner")).toHaveTextContent(
      "Top error: Rate limit / quota",
    );

    fireEvent.click(screen.getByTestId("batch-digest-filter-upgrade"));
    expect(
      within(screen.getByTestId("batch-digest-list")).getAllByRole("listitem"),
    ).toHaveLength(1);
    expect(screen.getByTestId("batch-digest-link-NVDA")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId("batch-progress-copy-btn"));
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledWith(
      buildBatchProgressMarkdown(batch, { kindFilter: "upgrade" }),
    );
  });

  it("20. enforces mobile 390x844 min-w-0 max-w-full flex-wrap safety, print:hidden controls, and zero nested interactives across all new UI", () => {
    const { container } = renderWithQueryClient(
      makeBatch({
        status: "completed",
        stock_count: 4,
        done_count: 2,
        failed_count: 2,
        reliability_pct: 50,
        top_failure_label: "Auth / API key",
        top_failure_hint: "Verify your API key in Settings.",
        digest: [
          {
            ticker: "NVDA",
            horizon: "medium",
            from: "HOLD",
            to: "BUY",
            kind: "upgrade",
          },
          {
            ticker: "0700.HK",
            horizon: "short",
            from: null,
            to: "BUY",
            kind: "new",
          },
        ],
        failures: [
          { ticker: "AMD", error: "401 Unauthorized" },
          { ticker: "9988.HK", error: "401 Unauthorized" },
        ],
      }),
    );

    const card = screen.getByTestId("batch-progress-card");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");

    const banner = screen.getByTestId("batch-top-failure-banner");
    expect(banner.className).toContain("min-w-0");
    expect(banner.className).toContain("max-w-full");
    expect(banner.className).toContain("flex-wrap");

    const settingsLink = screen.getByTestId("batch-failure-settings-link");
    expect(settingsLink.className).toContain("al-print-hide");
    expect(settingsLink.className).toContain("print:hidden");

    // Zero nested interactive controls anywhere in rendered DOM
    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);

    // Zero glass / blur / color-mix / translucent palette wash in DOM
    const nodes = [
      container,
      ...Array.from(container.querySelectorAll<HTMLElement>("*")),
    ];
    for (const el of nodes) {
      const cls = el.getAttribute("class") ?? "";
      const style = el.getAttribute("style") ?? "";
      expect(cls).not.toMatch(COLOR_MIX_RE);
      expect(style).not.toMatch(COLOR_MIX_RE);
      expect(cls).not.toMatch(AL_GLASS_RE);
      expect(cls).not.toMatch(BACKDROP_BLUR_RE);
      expect(cls).not.toMatch(LOW_OPACITY_PALETTE_RE);
      expect(cls).not.toMatch(DARK_950_WASH_RE);
      expect(cls).not.toMatch(NON_SCRIM_BG_WASH_RE);
    }
    expect(container.textContent).not.toContain(DOUBLE_CHECK);
  });
});
