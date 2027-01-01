/**
 * Track 147B — Unit & component tests for `BatchProgress`:
 * - Pure helpers: `batchStatusFor`, `computeBatchProgressPct`, `buildBatchProgressMarkdown`
 * - Calm-luxury opaque card (`batch-progress-card`), horizontal progress bar (`batch-progress-bar`) tones & widths
 * - High-contrast brushed-gold clickable running stock pills (`batch-running-link-*`)
 * - Clickable signal-change digest ticker links (`batch-digest-link-*`)
 * - 1-click `Copy Digest (.md)` (`batch-progress-copy-btn`, `print:hidden`) with `tick` cue,
 *   solid emerald single-SVG `Copied` state (zero duplicate checkmarks), 2000ms reset, & unmount timer cleanup
 * - `Retry failed` (`batch-retry-failed-btn`, `print:hidden`) firing `tick` strictly before `onRetry()`
 * - `useActiveBatch` sessionStorage hydration + `remember()` persistence
 * - Strict zero `.al-glass` / zero `backdrop-blur` / mobile-safe CI craft guards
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
  ACTIVE_BATCH_KEY,
  BatchProgress,
  batchStatusFor,
  buildBatchProgressMarkdown,
  computeBatchProgressPct,
  useActiveBatch,
} from "@/components/BatchProgress";
import * as api from "@/lib/api";
import type { PipelineBatchView } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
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

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    fetchBatch: vi.fn(),
  };
});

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

function makeBatch(overrides: Partial<PipelineBatchView> = {}): PipelineBatchView {
  return {
    id: "batch-147b",
    status: "completed",
    stock_count: 4,
    running_count: 0,
    done_count: 4,
    failed_count: 0,
    skipped_count: 0,
    eta_seconds: null,
    spend_usd: 0.0245,
    preflight: {
      stocks: 4,
      analysts: 4,
      runs: 16,
      eta_seconds: 90,
      estimated_cost_usd: 0.03,
      note: "",
      exempt_from_daily_quota: false,
      exempt_from_active_cap: false,
    },
    digest: [],
    failures: [],
    items: [],
    ...overrides,
  };
}

describe("Track 147B — BatchProgress pure helpers", () => {
  it("batchStatusFor returns matching ticker status and null when missing or undefined", () => {
    const batch = makeBatch({
      status: "running",
      items: [
        { ticker: "NVDA", status: "running" },
        { ticker: "0700.HK", status: "queued" },
        { ticker: "LLY", status: "done" },
      ],
    });

    expect(batchStatusFor(batch, "NVDA")).toBe("running");
    expect(batchStatusFor(batch, "0700.HK")).toBe("queued");
    expect(batchStatusFor(batch, "LLY")).toBe("done");
    expect(batchStatusFor(batch, "MSFT")).toBeNull();
    expect(batchStatusFor(undefined, "NVDA")).toBeNull();
  });

  it("computeBatchProgressPct enforces 4% active floor, accurate mid-run percentages, 100% terminal, and 0% when stock_count <= 0", () => {
    // Active queued with 0 progress -> 4% floor
    expect(
      computeBatchProgressPct({
        status: "queued",
        stock_count: 10,
        done_count: 0,
        skipped_count: 0,
        failed_count: 0,
      }),
    ).toBe(4);

    // Active cancelling with tiny progress below floor -> 4% floor
    expect(
      computeBatchProgressPct({
        status: "cancelling",
        stock_count: 100,
        done_count: 1,
        skipped_count: 0,
        failed_count: 0,
      }),
    ).toBe(4);

    // Active running mid-run (done + skipped + failed) / stock_count
    expect(
      computeBatchProgressPct({
        status: "running",
        stock_count: 10,
        done_count: 3,
        skipped_count: 1,
        failed_count: 1,
      }),
    ).toBe(50);

    // Clamps over-100 active counts
    expect(
      computeBatchProgressPct({
        status: "running",
        stock_count: 4,
        done_count: 5,
        skipped_count: 1,
        failed_count: 0,
      }),
    ).toBe(100);

    // Terminal statuses with stock_count > 0 -> 100%
    expect(
      computeBatchProgressPct({
        status: "completed",
        stock_count: 8,
        done_count: 6,
        skipped_count: 0,
        failed_count: 2,
      }),
    ).toBe(100);
    expect(
      computeBatchProgressPct({
        status: "failed",
        stock_count: 3,
        done_count: 0,
        skipped_count: 0,
        failed_count: 3,
      }),
    ).toBe(100);

    // Zero or negative stock_count -> 0% regardless of status
    expect(
      computeBatchProgressPct({
        status: "completed",
        stock_count: 0,
        done_count: 0,
        skipped_count: 0,
        failed_count: 0,
      }),
    ).toBe(0);
    expect(
      computeBatchProgressPct({
        status: "running",
        stock_count: -2,
        done_count: 0,
        skipped_count: 0,
        failed_count: 0,
      }),
    ).toBe(0);
  });

  it("buildBatchProgressMarkdown formats completed scan with spend, skipped count, and signal-change digest", () => {
    const md = buildBatchProgressMarkdown(
      makeBatch({
        status: "completed",
        stock_count: 6,
        done_count: 5,
        skipped_count: 1,
        failed_count: 0,
        spend_usd: 0.04,
        digest: [
          {
            ticker: "NVDA",
            horizon: "medium",
            from: "NEUTRAL",
            to: "BULLISH",
            kind: "flip",
          },
          {
            ticker: "0700.HK",
            horizon: "short",
            from: null,
            to: "BULLISH",
            kind: "coverage",
          },
        ],
      }),
    );

    expect(md).toContain("# MarketPulse Batch Scan Digest (completed)");
    expect(md).toContain("6 / 6 done (1 skipped) · 0 failed");
    expect(md).toContain("**Spend:** $0.04");
    expect(md).toContain("## Signal Changes");
    expect(md).toContain("- **NVDA** (medium, flip): NEUTRAL → BULLISH");
    expect(md).toContain("- **0700.HK** (short, coverage): new → BULLISH");
    expect(md).not.toContain("## Failures");
  });

  it("buildBatchProgressMarkdown formats failure items cleanly and omits spend when null", () => {
    const md = buildBatchProgressMarkdown(
      makeBatch({
        status: "failed",
        stock_count: 3,
        done_count: 1,
        skipped_count: 0,
        failed_count: 2,
        spend_usd: null,
        failures: [
          { ticker: "NVDA", error: "Upstream rate limit hit" },
          { ticker: "0700.HK", error: "" },
        ],
      }),
    );

    expect(md).toContain("# MarketPulse Batch Scan Digest (failed)");
    expect(md).toContain("1 / 3 done · 2 failed");
    expect(md).not.toContain("**Spend:**");
    expect(md).not.toContain("## Signal Changes");
    expect(md).toContain("## Failures");
    expect(md).toContain("- **NVDA**: Upstream rate limit hit");
    expect(md).toContain("- **0700.HK**: failed");
  });

  it("buildBatchProgressMarkdown formats zero-cost local Ollama spend as $0.00", () => {
    const md = buildBatchProgressMarkdown(
      makeBatch({
        status: "completed",
        stock_count: 2,
        done_count: 2,
        failed_count: 0,
        spend_usd: 0,
        digest: [
          {
            ticker: "MSFT",
            horizon: "long",
            from: "BEARISH",
            to: "NEUTRAL",
            kind: "upgrade",
          },
        ],
      }),
    );

    expect(md).toContain("# MarketPulse Batch Scan Digest (completed)");
    expect(md).toContain("2 / 2 done · 0 failed");
    expect(md).toContain("**Spend:** $0.00");
    expect(md).toContain("- **MSFT** (long, upgrade): BEARISH → NEUTRAL");
  });
});

describe("Track 147B — BatchProgress component UI & interactions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("renders active running state with brushed-gold clickable ticker links, ETA, gold progress bar, and hides Copy Digest when 0 done/failed/digest", () => {
    render(
      <BatchProgress
        batch={makeBatch({
          status: "running",
          stock_count: 5,
          running_count: 2,
          done_count: 0,
          skipped_count: 0,
          failed_count: 0,
          eta_seconds: 125,
          spend_usd: 0.0042,
          items: [
            { ticker: "NVDA", status: "running" },
            { ticker: "0700.HK", status: "running" },
            { ticker: "LLY", status: "queued" },
            { ticker: "MSFT", status: "queued" },
            { ticker: "AAPL", status: "queued" },
          ],
        })}
      />,
    );

    const card = screen.getByTestId("batch-progress-card");
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");

    expect(
      screen.getByText(/2 stocks running at once · about 3 min left · \$0\.0042/),
    ).toBeInTheDocument();
    expect(screen.getByText("0 of 5 done · 3 waiting")).toBeInTheDocument();

    const bar = screen.getByTestId("batch-progress-bar");
    expect(bar).toHaveAttribute("role", "progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "4");
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expect(bar).toHaveAttribute("data-tone", "gold");

    const fill = screen.getByTestId("batch-progress-bar-fill");
    expect(fill).toHaveStyle({ width: "4%" });
    expect(fill.className).toContain("bg-[var(--al-gold)]");

    const nvdaLink = screen.getByTestId("batch-running-link-NVDA");
    expect(nvdaLink.tagName).toBe("A");
    expect(nvdaLink).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(nvdaLink.className).toContain("border-[var(--al-gold)]");
    expect(nvdaLink.className).toContain("bg-[#fef9eb]");
    expect(nvdaLink.className).toContain("text-[#7c5a00]");
    expect(nvdaLink.className).toContain("dark:bg-[#241d0c]");
    expect(nvdaLink.className).toContain("dark:text-[#f5d57a]");

    const hkLink = screen.getByTestId("batch-running-link-0700.HK");
    expect(hkLink.tagName).toBe("A");
    expect(hkLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    expect(screen.queryByTestId("batch-progress-copy-btn")).toBeNull();
    expect(screen.queryByTestId("batch-retry-failed-btn")).toBeNull();
  });

  it("renders queued waiting copy with 4% gold progress floor when active with zero running stocks", () => {
    render(
      <BatchProgress
        batch={makeBatch({
          status: "queued",
          stock_count: 3,
          running_count: 0,
          done_count: 0,
          skipped_count: 0,
          failed_count: 0,
          eta_seconds: 30,
          spend_usd: null,
          items: [
            { ticker: "NVDA", status: "queued" },
            { ticker: "AMD", status: "queued" },
            { ticker: "TSM", status: "queued" },
          ],
        })}
        onRetry={vi.fn()}
      />,
    );

    expect(
      screen.getByText("Waiting for the next stocks to start · about 1 min left"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("batch-progress-bar")).toHaveAttribute(
      "aria-valuenow",
      "4",
    );
    expect(screen.getByTestId("batch-progress-bar")).toHaveAttribute(
      "data-tone",
      "gold",
    );
    expect(screen.queryByTestId("batch-progress-copy-btn")).toBeNull();
    expect(screen.queryByTestId("batch-retry-failed-btn")).toBeNull();
  });

  it("shows Copy Digest during an active run once done > 0 while keeping Retry failed hidden until terminal", () => {
    render(
      <BatchProgress
        batch={makeBatch({
          status: "running",
          stock_count: 4,
          running_count: 1,
          done_count: 2,
          failed_count: 1,
          eta_seconds: 45,
          items: [{ ticker: "NVDA", status: "running" }],
        })}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByTestId("batch-progress-bar")).toHaveAttribute(
      "aria-valuenow",
      "75",
    );
    expect(screen.getByTestId("batch-progress-bar-fill")).toHaveStyle({
      width: "75%",
    });
    expect(screen.getByTestId("batch-progress-copy-btn")).toBeInTheDocument();
    expect(screen.queryByTestId("batch-retry-failed-btn")).toBeNull();
  });

  it("renders completed state with emerald 100% progress bar and clickable digest ticker links", () => {
    const batch = makeBatch({
      status: "completed",
      stock_count: 4,
      done_count: 4,
      failed_count: 0,
      spend_usd: 0.02,
      digest: [
        {
          ticker: "NVDA",
          horizon: "medium",
          from: "NEUTRAL",
          to: "BULLISH",
          kind: "flip",
        },
        {
          ticker: "0700.HK",
          horizon: "short",
          from: null,
          to: "BULLISH",
          kind: "new",
        },
      ],
    });

    render(<BatchProgress batch={batch} />);

    expect(screen.getByText("Scan completed · $0.02")).toBeInTheDocument();
    expect(screen.getByText("4 of 4 done")).toBeInTheDocument();

    const bar = screen.getByTestId("batch-progress-bar");
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(bar).toHaveAttribute("data-tone", "emerald");
    const fill = screen.getByTestId("batch-progress-bar-fill");
    expect(fill).toHaveStyle({ width: "100%" });
    expect(fill.className).toContain("bg-emerald-600");

    const nvdaDigestLink = screen.getByTestId("batch-digest-link-NVDA");
    expect(nvdaDigestLink.tagName).toBe("A");
    expect(nvdaDigestLink).toHaveAttribute("href", "/tickers?ticker=NVDA");

    const hkDigestLink = screen.getByTestId("batch-digest-link-0700.HK");
    expect(hkDigestLink.tagName).toBe("A");
    expect(hkDigestLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    expect(screen.getByText("NEUTRAL → BULLISH")).toBeInTheDocument();
    expect(screen.getByText("new → BULLISH")).toBeInTheDocument();
  });

  it("copies Markdown digest, plays tick cue, flips to solid emerald single-SVG Copied with zero duplicate checkmarks, and resets at 2000ms", async () => {
    const batch = makeBatch({
      status: "completed",
      stock_count: 2,
      done_count: 2,
      failed_count: 0,
      spend_usd: 0,
      digest: [
        {
          ticker: "NVDA",
          horizon: "short",
          from: "NEUTRAL",
          to: "BULLISH",
          kind: "flip",
        },
      ],
    });

    render(<BatchProgress batch={batch} />);

    const copyBtn = screen.getByTestId("batch-progress-copy-btn");
    expect(copyBtn).toBeInTheDocument();
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn).toHaveTextContent("Copy Digest");

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledWith(
      buildBatchProgressMarkdown(batch),
    );
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    // Solid emerald single-SVG Copied state with ZERO duplicate "✓" glyphs
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-600");

    // Still Copied just before 2000ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    // Resets back to Copy Digest at 2000ms
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveTextContent("Copy Digest");
  });

  it("cleans up the 2000ms Copy Digest timer cleanly on unmount without throwing", async () => {
    const { unmount } = render(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          stock_count: 1,
          done_count: 1,
          failed_count: 0,
        })}
      />,
    );

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    await act(async () => {
      fireEvent.click(screen.getByTestId("batch-progress-copy-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("batch-progress-copy-btn")).toHaveTextContent(
      "Copied",
    );

    clearTimeoutSpy.mockClear();
    unmount();

    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    }).not.toThrow();

    clearTimeoutSpy.mockRestore();
  });

  it("does not flip to Copied or play tick cue when copyTextToClipboard returns false", async () => {
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValueOnce(false);

    render(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          stock_count: 1,
          done_count: 1,
          failed_count: 0,
        })}
      />,
    );

    const copyBtn = screen.getByTestId("batch-progress-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveTextContent("Copy Digest");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();
  });

  it("renders failed state with rose 100% progress bar, failure details, and Retry failed firing tick strictly before onRetry", () => {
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
          status: "failed",
          stock_count: 2,
          done_count: 0,
          skipped_count: 0,
          failed_count: 2,
          failures: [
            { ticker: "NVDA", error: "Provider quota exceeded" },
            { ticker: "0700.HK", error: "" },
          ],
        })}
        onRetry={onRetry}
      />,
    );

    const bar = screen.getByTestId("batch-progress-bar");
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(bar).toHaveAttribute("data-tone", "rose");
    const fill = screen.getByTestId("batch-progress-bar-fill");
    expect(fill.className).toContain("bg-rose-600");

    const failuresBox = screen.getByTestId("batch-failures-list");
    expect(failuresBox).toHaveTextContent("NVDA: Provider quota exceeded");
    expect(failuresBox).toHaveTextContent("0700.HK: failed");

    const retryBtn = screen.getByTestId("batch-retry-failed-btn");
    expect(retryBtn).toBeInTheDocument();
    expect(retryBtn.className).toContain("print:hidden");
    expect(retryBtn).toHaveTextContent("Retry failed");

    // Copy Digest is also available because failed_count > 0
    expect(screen.getByTestId("batch-progress-copy-btn")).toBeInTheDocument();

    fireEvent.click(retryBtn);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(["sound:tick", "onRetry"]);
  });

  it("renders partial-failure completed state in gold tone and omits Retry failed when onRetry is omitted", () => {
    render(
      <BatchProgress
        batch={makeBatch({
          status: "completed",
          stock_count: 3,
          done_count: 2,
          failed_count: 1,
          failures: [{ ticker: "INTC", error: "Timeout" }],
        })}
      />,
    );

    const bar = screen.getByTestId("batch-progress-bar");
    expect(bar).toHaveAttribute("aria-valuenow", "100");
    expect(bar).toHaveAttribute("data-tone", "gold");
    expect(screen.getByTestId("batch-progress-bar-fill").className).toContain(
      "bg-[var(--al-gold)]",
    );
    expect(screen.queryByTestId("batch-retry-failed-btn")).toBeNull();
  });

  it("useActiveBatch hydrates from sessionStorage, fetches batch, and persists remember(id)", async () => {
    window.sessionStorage.setItem(ACTIVE_BATCH_KEY, "batch-initial");
    vi.mocked(api.fetchBatch).mockImplementation(async (id: string) =>
      makeBatch({ id, status: "completed", stock_count: 1, done_count: 1 }),
    );

    function Harness() {
      const { batchId, batch, remember } = useActiveBatch();
      return (
        <div>
          <span data-testid="active-batch-id">{batchId ?? "none"}</span>
          <span data-testid="active-batch-loaded">{batch.data?.id ?? "loading"}</span>
          <button
            type="button"
            data-testid="remember-next"
            onClick={() => remember("batch-next")}
          >
            Remember
          </button>
        </div>
      );
    }

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <Harness />
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("active-batch-id")).toHaveTextContent("batch-initial");
    await waitFor(() => {
      expect(screen.getByTestId("active-batch-loaded")).toHaveTextContent(
        "batch-initial",
      );
    });

    fireEvent.click(screen.getByTestId("remember-next"));

    expect(window.sessionStorage.getItem(ACTIVE_BATCH_KEY)).toBe("batch-next");
    expect(screen.getByTestId("active-batch-id")).toHaveTextContent("batch-next");
    await waitFor(() => {
      expect(screen.getByTestId("active-batch-loaded")).toHaveTextContent("batch-next");
    });
  });

  it("enforces strict zero .al-glass, zero backdrop-blur, and zero duplicate checkmarks in DOM and source", () => {
    const states: PipelineBatchView[] = [
      makeBatch({
        status: "running",
        stock_count: 3,
        done_count: 1,
        items: [{ ticker: "NVDA", status: "running" }],
      }),
      makeBatch({
        status: "completed",
        stock_count: 2,
        done_count: 2,
        digest: [
          {
            ticker: "0700.HK",
            horizon: "short",
            from: "NEUTRAL",
            to: "BULLISH",
            kind: "flip",
          },
        ],
      }),
      makeBatch({
        status: "failed",
        stock_count: 2,
        done_count: 0,
        failed_count: 2,
        failures: [{ ticker: "NVDA", error: "Rate limited" }],
      }),
    ];

    for (const state of states) {
      const { container, unmount } = render(
        <BatchProgress batch={state} onRetry={vi.fn()} />,
      );
      expect(container.querySelector(".al-glass")).toBeNull();
      expect(container.innerHTML).not.toContain("al-glass");
      expect(container.innerHTML).not.toContain("backdrop-blur");
      expect(container.textContent).not.toContain("✓✓");
      unmount();
    }

    const source = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/BatchProgress.tsx"),
      "utf8",
    );
    expect(source).not.toContain("al-glass");
    expect(source).not.toContain("backdrop-blur");
  });
});
