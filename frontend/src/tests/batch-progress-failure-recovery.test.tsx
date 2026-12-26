/**
 * Cycle 205 — Track 205A (249th Vitest Suite — 20 focused tests):
 * `BatchProgress` Failed-Batch Diagnosis (`deriveBatchFailureHint`),
 * solid-opaque failure recovery bar (`batch-failure-recovery-bar`),
 * direct `Settings ->` & `Telemetry ->` recovery links, and 1-click
 * brushed-gold `Retry Failed (N)` with safe partial-mock API guard.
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
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  BatchProgress,
  deriveBatchFailureHint,
  type BatchFailureHintInput,
} from "@/components/BatchProgress";
import type { PipelineBatchView } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import type { RetryFailedRunsResponse } from "@/types/api";

const apiControl = vi.hoisted(() => ({
  retryMode: "present" as "present" | "undefined" | "throw",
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
  get fetchBatch() {
    return apiControl.fetchBatch;
  },
  get retryFailedPipelineRuns() {
    if (apiControl.retryMode === "throw") {
      throw new Error(
        '[vitest] No "retryFailedPipelineRuns" export is defined on the "@/lib/api" mock.',
      );
    }
    if (apiControl.retryMode === "undefined") {
      return undefined;
    }
    return apiControl.retryFailedPipelineRuns;
  },
}));

vi.mock("@/lib/desk-audio", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/desk-audio")>("@/lib/desk-audio");
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

function makeBatch(
  overrides: Partial<PipelineBatchView> & { error?: string | null } = {},
): PipelineBatchView & { error?: string | null } {
  return {
    id: "batch-205a",
    status: "failed",
    stock_count: 4,
    running_count: 0,
    done_count: 1,
    failed_count: 3,
    skipped_count: 0,
    eta_seconds: null,
    spend_usd: 0.015,
    preflight: {
      stocks: 4,
      analysts: 4,
      runs: 16,
      eta_seconds: 120,
      estimated_cost_usd: 0.03,
      note: "",
      exempt_from_daily_quota: false,
      exempt_from_active_cap: false,
    },
    digest: [],
    failures: [
      { ticker: "NVDA", error: "Connection refused on port 11434" },
      { ticker: "0700.HK", error: "Connection refused on port 11434" },
    ],
    items: [
      { ticker: "MSFT", status: "done", error: null },
      {
        ticker: "NVDA",
        status: "failed",
        error: "Connection refused on port 11434",
      },
      {
        ticker: "0700.HK",
        status: "failed",
        error: "Connection refused on port 11434",
      },
      { ticker: "LLY", status: "failed", error: "Ollama daemon unreachable" },
    ],
    ...overrides,
  };
}

function makeRetryResponse(
  overrides: Partial<RetryFailedRunsResponse> = {},
): RetryFailedRunsResponse {
  return {
    retried_count: 3,
    skipped_count: 0,
    runs: [
      {
        run_id: "retry-1",
        ticker: "NVDA",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
      },
      {
        run_id: "retry-2",
        ticker: "0700.HK",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
      },
      {
        run_id: "retry-3",
        ticker: "LLY",
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
      },
    ],
    ...overrides,
  };
}

let activeQueryClients: QueryClient[] = [];

function renderWithQueryClient(
  batch: PipelineBatchView,
  opts: { onRetry?: () => void; queryClient?: QueryClient } = {},
) {
  const qc =
    opts.queryClient ??
    new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
  activeQueryClients.push(qc);
  return {
    queryClient: qc,
    ...render(
      <QueryClientProvider client={qc}>
        <BatchProgress batch={batch} onRetry={opts.onRetry} />
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  apiControl.retryMode = "present";
  apiControl.retryFailedPipelineRuns.mockResolvedValue(makeRetryResponse());
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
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

// ── 1. Pure Helper: deriveBatchFailureHint (6 tests) ─────────────────────────

describe("Cycle 205A — deriveBatchFailureHint pure helper", () => {
  it("1. classifies engine offline, connection refused, WinError 10061, and Ollama errors", () => {
    const expected = "Engine offline — start Ollama or switch provider.";

    const cases: BatchFailureHintInput[] = [
      {
        items: [
          {
            ticker: "NVDA",
            status: "failed",
            error: "[WinError 10061] No connection could be made",
          },
        ],
      },
      {
        items: [
          {
            ticker: "0700.HK",
            status: "failed",
            error: "ECONNREFUSED connection refused on 127.0.0.1:11434",
          },
        ],
      },
      {
        items: [
          { ticker: "MSFT", status: "failed", error: "Ollama daemon offline" },
        ],
      },
      {
        items: [],
        error: "Engine offline on local runtime",
      },
    ];

    for (const input of cases) {
      expect(deriveBatchFailureHint(input)).toBe(expected);
    }
  });

  it("2. classifies HTTP 429, rate limit, quota, and overloaded errors", () => {
    const expected = "Rate limit hit — retry in a moment.";

    const cases: BatchFailureHintInput[] = [
      {
        items: [
          {
            ticker: "NVDA",
            status: "failed",
            error: "HTTP 429 Too Many Requests",
          },
        ],
      },
      {
        items: [
          { ticker: "AAPL", status: "failed", error: "Provider quota exceeded" },
        ],
      },
      {
        items: [],
        error: "Upstream model rate-limit triggered",
      },
    ];

    for (const input of cases) {
      expect(deriveBatchFailureHint(input)).toBe(expected);
    }
  });

  it("3. classifies timeout, timed out, and 504 errors including connection timed out", () => {
    const expected = "Model timeout — retry or switch to faster model.";

    const cases: BatchFailureHintInput[] = [
      {
        items: [
          {
            ticker: "NVDA",
            status: "failed",
            error: "LLM completion timeout after 90s",
          },
        ],
      },
      {
        items: [
          {
            ticker: "0700.HK",
            status: "failed",
            error: "Connection timed out waiting for Ollama response",
          },
        ],
      },
      {
        items: [],
        error: "HTTP 504 Gateway deadline exceeded",
      },
    ];

    for (const input of cases) {
      expect(deriveBatchFailureHint(input)).toBe(expected);
    }
  });

  it("4. classifies 401/403, API key, and provider auth issues", () => {
    const expected = "API key or provider auth issue — check Settings.";

    const cases: BatchFailureHintInput[] = [
      {
        items: [
          {
            ticker: "NVDA",
            status: "failed",
            error: "HTTP 401 Unauthorized: invalid API key",
          },
        ],
      },
      {
        items: [
          {
            ticker: "MSFT",
            status: "failed",
            error: "403 Forbidden for provider workspace",
          },
        ],
      },
      {
        items: [],
        error: "Provider authentication failed (missing api_key)",
      },
    ];

    for (const input of cases) {
      expect(deriveBatchFailureHint(input)).toBe(expected);
    }
  });

  it("5. falls back to generic hint for empty/unknown errors and prefers first specific classification", () => {
    const generic = "Check engine status and retry failed stocks.";

    expect(deriveBatchFailureHint(null)).toBe(generic);
    expect(deriveBatchFailureHint(undefined)).toBe(generic);
    expect(deriveBatchFailureHint({ items: [], failures: [], error: "" })).toBe(
      generic,
    );
    expect(
      deriveBatchFailureHint({
        items: [
          { ticker: "NVDA", status: "failed", error: "Unexpected schema drift" },
        ],
      }),
    ).toBe(generic);

    // Skips generic item error and resolves the first specific error across items
    expect(
      deriveBatchFailureHint({
        items: [
          { ticker: "NVDA", status: "failed", error: "Unknown error" },
          { ticker: "0700.HK", status: "failed", error: "HTTP 429 quota hit" },
        ],
      }),
    ).toBe("Rate limit hit — retry in a moment.");
  });

  it("6. inspects batch.failures and batch.error cleanly when batch.items carries no error text", () => {
    expect(
      deriveBatchFailureHint({
        items: [{ ticker: "NVDA", status: "failed", error: null }],
        failures: [{ ticker: "NVDA", error: "Request timed out" }],
      }),
    ).toBe("Model timeout — retry or switch to faster model.");

    expect(
      deriveBatchFailureHint({
        items: [],
        failures: [],
        error: "Invalid API key rejected by provider",
      }),
    ).toBe("API key or provider auth issue — check Settings.");
  });
});

// ── 2. Failure Recovery Bar Visibility, Links & Styling (5 tests) ────────────

describe("Cycle 205A — BatchProgress failure recovery banner & links", () => {
  it("7. renders batch-failure-recovery-bar on terminal failed batch with solid opaque surfaces, hint, brushed-gold Retry Failed (N), Settings -> and Telemetry ->", () => {
    renderWithQueryClient(makeBatch({ status: "failed", failed_count: 3 }));

    const bar = screen.getByTestId("batch-failure-recovery-bar");
    expect(bar.className).toContain("border-rose-300");
    expect(bar.className).toContain("dark:border-rose-800");
    expect(bar.className).toContain("bg-rose-50");
    expect(bar.className).toContain("dark:bg-[#2a1219]");

    expect(screen.getByTestId("batch-failure-hint")).toHaveTextContent(
      "Engine offline — start Ollama or switch provider.",
    );

    const retryBtn = screen.getByTestId("batch-retry-failed-btn");
    expect(retryBtn).toHaveTextContent("Retry Failed (3)");
    expect(screen.getByTestId("batch-settings-link")).toHaveTextContent(
      "Settings →",
    );
    expect(screen.getByTestId("batch-telemetry-link")).toHaveTextContent(
      "Telemetry →",
    );
  });

  it("8. renders recovery bar on partial-failure completed batch and clamps Retry Failed count to at least 1 when status is failed with failed_count 0", () => {
    const { rerender, queryClient } = renderWithQueryClient(
      makeBatch({
        status: "completed",
        stock_count: 4,
        done_count: 2,
        failed_count: 2,
        items: [
          { ticker: "NVDA", status: "done" },
          { ticker: "MSFT", status: "done" },
          { ticker: "0700.HK", status: "failed", error: "429 Too Many Requests" },
          { ticker: "9988.HK", status: "failed", error: "429 Too Many Requests" },
        ],
        failures: [
          { ticker: "0700.HK", error: "429 Too Many Requests" },
          { ticker: "9988.HK", error: "429 Too Many Requests" },
        ],
      }),
    );

    expect(screen.getByTestId("batch-failure-recovery-bar")).toBeInTheDocument();
    expect(screen.getByTestId("batch-failure-hint")).toHaveTextContent(
      "Rate limit hit — retry in a moment.",
    );
    expect(screen.getByTestId("batch-retry-failed-btn")).toHaveTextContent(
      "Retry Failed (2)",
    );

    // Terminal status === "failed" with failed_count === 0 -> still renders and clamps to (1)
    rerender(
      <QueryClientProvider client={queryClient}>
        <BatchProgress
          batch={makeBatch({
            id: "batch-zero-count",
            status: "failed",
            done_count: 0,
            failed_count: 0,
            items: [],
            failures: [],
            error: "Model timeout",
          })}
        />
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("batch-failure-recovery-bar")).toBeInTheDocument();
    expect(screen.getByTestId("batch-failure-hint")).toHaveTextContent(
      "Model timeout — retry or switch to faster model.",
    );
    expect(screen.getByTestId("batch-retry-failed-btn")).toHaveTextContent(
      "Retry Failed (1)",
    );
  });

  it("9. hides batch-failure-recovery-bar when failed_count === 0 on completed batch or while batch is active (running, queued, cancelling)", () => {
    const { rerender, queryClient } = renderWithQueryClient(
      makeBatch({
        status: "completed",
        stock_count: 4,
        done_count: 4,
        failed_count: 0,
        failures: [],
        items: [{ ticker: "NVDA", status: "done" }],
      }),
    );
    expect(screen.queryByTestId("batch-failure-recovery-bar")).toBeNull();

    for (const activeStatus of ["running", "queued", "cancelling"] as const) {
      rerender(
        <QueryClientProvider client={queryClient}>
          <BatchProgress
            batch={makeBatch({
              status: activeStatus,
              done_count: 1,
              failed_count: 2,
              items: [
                { ticker: "NVDA", status: "running" },
                { ticker: "0700.HK", status: "failed", error: "Connection refused" },
              ],
            })}
          />
        </QueryClientProvider>,
      );
      expect(screen.queryByTestId("batch-failure-recovery-bar")).toBeNull();
    }
  });

  it("10. renders direct non-nested Settings -> and Telemetry -> links with solid opaque Light/Dark classes", () => {
    renderWithQueryClient(makeBatch());

    const settingsLink = screen.getByTestId("batch-settings-link");
    const telemetryLink = screen.getByTestId("batch-telemetry-link");
    const retryBtn = screen.getByTestId("batch-retry-failed-btn");

    expect(settingsLink.tagName).toBe("A");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink.className).toContain("border-[var(--al-outline)]");
    expect(settingsLink.className).toContain("bg-white");
    expect(settingsLink.className).toContain("dark:bg-[#161e2e]");

    expect(telemetryLink.tagName).toBe("A");
    expect(telemetryLink).toHaveAttribute("href", "/observability");
    expect(telemetryLink).toHaveTextContent("Telemetry →");
    expect(telemetryLink.className).toContain("border-[var(--al-outline)]");
    expect(telemetryLink.className).toContain("bg-white");
    expect(telemetryLink.className).toContain("dark:bg-[#161e2e]");

    // All three controls are siblings with zero nested interactives
    expect(settingsLink.parentElement).toBe(retryBtn.parentElement);
    expect(telemetryLink.parentElement).toBe(retryBtn.parentElement);
    expect(settingsLink.closest("button")).toBeNull();
    expect(telemetryLink.closest("button")).toBeNull();
    expect(retryBtn.closest("a")).toBeNull();
  });

  it("11. gracefully omits Retry Failed button when retryFailedPipelineRuns is missing or throws in a partial @/lib/api mock while preserving hint, Settings -> and Telemetry ->", () => {
    // Case A: undefined export
    apiControl.retryMode = "undefined";
    const viewA = renderWithQueryClient(makeBatch());

    expect(screen.getByTestId("batch-failure-recovery-bar")).toBeInTheDocument();
    expect(screen.getByTestId("batch-failure-hint")).toHaveTextContent(
      "Engine offline — start Ollama or switch provider.",
    );
    expect(screen.queryByTestId("batch-retry-failed-btn")).toBeNull();
    expect(screen.getByTestId("batch-settings-link")).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(screen.getByTestId("batch-telemetry-link")).toHaveAttribute(
      "href",
      "/observability",
    );
    viewA.unmount();

    // Case B: Vitest strict partial mock throwing on property access
    apiControl.retryMode = "throw";
    renderWithQueryClient(makeBatch());

    expect(screen.getByTestId("batch-failure-recovery-bar")).toBeInTheDocument();
    expect(screen.getByTestId("batch-failure-hint")).toHaveTextContent(
      "Engine offline — start Ollama or switch provider.",
    );
    expect(screen.queryByTestId("batch-retry-failed-btn")).toBeNull();
    expect(screen.getByTestId("batch-settings-link")).toBeInTheDocument();
    expect(screen.getByTestId("batch-telemetry-link")).toBeInTheDocument();
  });
});

// ── 3. 1-Click Retry Failed Action, Invalidation & Resilience (6 tests) ──────

describe("Cycle 205A — 1-click Retry Failed (N) action & resilience", () => {
  it("12. clicking Retry Failed calls retryFailedPipelineRuns({ limit }), plays tick, and invalidates pipeline-runs, pipeline-trust, and pipeline-batch queries", async () => {
    const batch = makeBatch({ id: "batch-retry-target", failed_count: 3 });
    const { queryClient } = renderWithQueryClient(batch);
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const retryBtn = screen.getByTestId("batch-retry-failed-btn");
    fireEvent.click(retryBtn);

    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    await waitFor(() => {
      expect(apiControl.retryFailedPipelineRuns).toHaveBeenCalledTimes(1);
    });
    expect(apiControl.retryFailedPipelineRuns).toHaveBeenCalledWith({
      limit: 3,
    });

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["pipeline-runs"],
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["pipeline-trust"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["pipeline-batch", "batch-retry-target"],
    });
  });

  it("13. displays clean single-icon emerald Retried N feedback with zero literal checkmarks and clears after 4000ms", async () => {
    apiControl.retryFailedPipelineRuns.mockResolvedValueOnce(
      makeRetryResponse({ retried_count: 2 }),
    );
    renderWithQueryClient(makeBatch({ failed_count: 2 }));

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(screen.getByTestId("batch-retry-failed-btn"));
      await Promise.resolve();
    });

    const feedback = screen.getByTestId("batch-retry-feedback");
    expect(feedback).toHaveTextContent("Retried 2");
    expect(feedback.textContent).not.toContain("✓");
    expect(feedback.querySelectorAll("svg")).toHaveLength(1);
    expect(feedback.className).toContain("bg-emerald-50");
    expect(feedback.className).toContain("dark:bg-[#0f2922]");
    expect(feedback.className).toContain("text-emerald-800");

    // Still visible just before 4000ms
    act(() => {
      vi.advanceTimersByTime(3999);
    });
    expect(screen.getByTestId("batch-retry-feedback")).toBeInTheDocument();

    // Auto-clears at 4000ms
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByTestId("batch-retry-feedback")).toBeNull();
  });

  it("14. locks double-clicks while retryFailedPipelineRuns is in-flight and re-enables on completion", async () => {
    let resolveRetry!: (value: RetryFailedRunsResponse) => void;
    apiControl.retryFailedPipelineRuns.mockImplementationOnce(
      () =>
        new Promise<RetryFailedRunsResponse>((resolve) => {
          resolveRetry = resolve;
        }),
    );

    renderWithQueryClient(makeBatch({ failed_count: 2 }));

    const retryBtn = screen.getByTestId("batch-retry-failed-btn");
    fireEvent.click(retryBtn);
    fireEvent.click(retryBtn);

    expect(apiControl.retryFailedPipelineRuns).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(retryBtn).toBeDisabled();
    expect(retryBtn).toHaveTextContent("Retrying…");

    await act(async () => {
      resolveRetry(makeRetryResponse({ retried_count: 2 }));
      await Promise.resolve();
    });

    expect(retryBtn).not.toBeDisabled();
    expect(retryBtn).toHaveTextContent("Retry Failed (2)");
    expect(screen.getByTestId("batch-retry-feedback")).toHaveTextContent(
      "Retried 2",
    );
  });

  it("15. renders inline role='alert' error message on retry failure and allows clean follow-up retry", async () => {
    apiControl.retryFailedPipelineRuns
      .mockRejectedValueOnce(new Error("Ollama still unreachable on port 11434"))
      .mockResolvedValueOnce(makeRetryResponse({ retried_count: 1 }));

    renderWithQueryClient(makeBatch({ failed_count: 1 }));

    const retryBtn = screen.getByTestId("batch-retry-failed-btn");
    fireEvent.click(retryBtn);

    const errAlert = await screen.findByTestId("batch-retry-error");
    expect(errAlert).toHaveAttribute("role", "alert");
    expect(errAlert).toHaveTextContent(
      "Ollama still unreachable on port 11434",
    );
    expect(retryBtn).not.toBeDisabled();

    // Subsequent click clears the error and succeeds
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.getByTestId("batch-retry-feedback")).toHaveTextContent(
        "Retried 1",
      );
    });
    expect(screen.queryByTestId("batch-retry-error")).toBeNull();
  });

  it("16. guards against post-unmount state updates and cleans up retry reset timer on unmount", async () => {
    // Part A: Unmount while promise is still pending -> resolving afterwards never throws
    let resolvePending!: (value: RetryFailedRunsResponse) => void;
    apiControl.retryFailedPipelineRuns.mockImplementationOnce(
      () =>
        new Promise<RetryFailedRunsResponse>((resolve) => {
          resolvePending = resolve;
        }),
    );

    const viewA = renderWithQueryClient(makeBatch({ failed_count: 2 }));
    fireEvent.click(screen.getByTestId("batch-retry-failed-btn"));
    viewA.unmount();

    await expect(
      act(async () => {
        resolvePending(makeRetryResponse({ retried_count: 2 }));
        await Promise.resolve();
      }),
    ).resolves.not.toThrow();

    // Part B: Unmount while 4000ms feedback reset timer is active -> clears timeout cleanly
    apiControl.retryFailedPipelineRuns.mockResolvedValueOnce(
      makeRetryResponse({ retried_count: 1 }),
    );
    const viewB = renderWithQueryClient(makeBatch({ failed_count: 1 }));
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    await act(async () => {
      fireEvent.click(screen.getByTestId("batch-retry-failed-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("batch-retry-feedback")).toBeInTheDocument();

    clearTimeoutSpy.mockClear();
    viewB.unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();

    expect(() => {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    }).not.toThrow();
    clearTimeoutSpy.mockRestore();
  });

  it("17. scopes retry feedback by batch.id automatically and avoids duplicate batch-retry-failed-btn when onRetry prop is supplied", async () => {
    apiControl.retryFailedPipelineRuns.mockResolvedValueOnce(
      makeRetryResponse({ retried_count: 2 }),
    );
    const { rerender, queryClient } = renderWithQueryClient(
      makeBatch({ id: "batch-one", failed_count: 2 }),
    );

    fireEvent.click(screen.getByTestId("batch-retry-failed-btn"));
    await screen.findByTestId("batch-retry-feedback");

    // Switching to another batch.id clears stale feedback purely from render state
    rerender(
      <QueryClientProvider client={queryClient}>
        <BatchProgress batch={makeBatch({ id: "batch-two", failed_count: 1 })} />
      </QueryClientProvider>,
    );
    expect(screen.queryByTestId("batch-retry-feedback")).toBeNull();
    expect(screen.getByTestId("batch-retry-failed-btn")).toHaveTextContent(
      "Retry Failed (1)",
    );

    // Passing custom onRetry keeps a single batch-retry-failed-btn while preserving recovery bar hint + links
    const onRetry = vi.fn();
    rerender(
      <QueryClientProvider client={queryClient}>
        <BatchProgress
          batch={makeBatch({ id: "batch-three", failed_count: 2 })}
          onRetry={onRetry}
        />
      </QueryClientProvider>,
    );

    expect(screen.getAllByTestId("batch-retry-failed-btn")).toHaveLength(1);
    expect(screen.getByTestId("batch-failure-recovery-bar")).toBeInTheDocument();
    expect(screen.getByTestId("batch-settings-link")).toBeInTheDocument();
    expect(screen.getByTestId("batch-telemetry-link")).toBeInTheDocument();
  });
});

// ── 4. Print, Mobile 390x844 & CI Craft Guards (3 tests) ─────────────────────

describe("Cycle 205A — Brushed-gold contrast, print, mobile 390x844 & craft guards", () => {
  it("18. enforces high-contrast brushed-gold pill styling and print:hidden / al-print-hide classes", () => {
    renderWithQueryClient(makeBatch({ failed_count: 2 }));

    const bar = screen.getByTestId("batch-failure-recovery-bar");
    expect(bar.className).toContain("al-print-hide");
    expect(bar.className).toContain("print:hidden");

    const retryBtn = screen.getByTestId("batch-retry-failed-btn");
    expect(retryBtn.className).toContain("al-print-hide");
    expect(retryBtn.className).toContain("print:hidden");
    expect(retryBtn.className).toContain("border-[var(--al-gold)]");
    expect(retryBtn.className).toContain("bg-[#fef9eb]");
    expect(retryBtn.className).toContain("text-[#7c5a00]");
    expect(retryBtn.className).toContain("dark:bg-[#241d0c]");
    expect(retryBtn.className).toContain("dark:text-[#f5d57a]");
  });

  it("19. enforces mobile 390x844 overflow-safe min-w-0 max-w-full flex-wrap classes and zero nested interactives", () => {
    const { container } = renderWithQueryClient(
      makeBatch({
        status: "failed",
        failed_count: 2,
        items: [
          {
            ticker: "0700.HK",
            status: "failed",
            error: "Connection refused on port 11434",
          },
        ],
      }),
    );

    const card = screen.getByTestId("batch-progress-card");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");

    const bar = screen.getByTestId("batch-failure-recovery-bar");
    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(bar.className).toContain("flex-wrap");

    const actionGroup = screen.getByTestId("batch-settings-link")
      .parentElement as HTMLElement;
    expect(actionGroup.className).toContain("min-w-0");
    expect(actionGroup.className).toContain("max-w-full");
    expect(actionGroup.className).toContain("flex-wrap");

    // Zero nested interactive controls anywhere inside rendered card
    expect(container.querySelector("a button")).toBeNull();
    expect(container.querySelector("button a")).toBeNull();
    expect(container.querySelector("a a")).toBeNull();
    expect(container.querySelector("button button")).toBeNull();
  });

  it("20. enforces zero .al-glass, zero backdrop-blur, zero setState in useEffect, zero duplicate checkmarks, and zero private paths", () => {
    const componentSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/BatchProgress.tsx"),
      "utf8",
    );
    const testSource = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "src/tests/batch-progress-failure-recovery.test.tsx",
      ),
      "utf8",
    );

    expect(componentSource).not.toMatch(/\bal-glass\b/);
    expect(componentSource).not.toMatch(/\bbackdrop-blur\b/);
    expect(componentSource).not.toContain("✓✓");

    // Zero setState inside useEffect blocks in BatchProgress.tsx
    const effectBlocks =
      componentSource.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ??
      [];
    expect(effectBlocks.length).toBeGreaterThan(0);
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }

    // Zero private machine paths in component or test source
    const winUsersSegment = ["[A-Za-z]:\\\\", "Users", "\\\\"].join("");
    const macUsersSegment = ["/", "Users", "/"].join("");
    const linuxHomeSegment = ["/", "home", "/"].join("");
    const privatePathPattern = new RegExp(
      `(?:${winUsersSegment}|${macUsersSegment}|${linuxHomeSegment})`,
    );
    expect(componentSource).not.toMatch(privatePathPattern);
    expect(testSource).not.toMatch(privatePathPattern);
  });
});
