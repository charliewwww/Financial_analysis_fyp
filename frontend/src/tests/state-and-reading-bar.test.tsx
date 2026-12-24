/**
 * Track 150A — Unit & component tests for `StateMessage` (`ErrorState`, `EmptyState`,
 * `buildErrorStateMarkdown`) and `ReadingProgressBar` (`computeReadingProgress`,
 * `ReadingProgressBar`):
 * - Pure helper `buildErrorStateMarkdown`: title + detail, title-only, blank fallback, whitespace trimming
 * - `ErrorState`: solid museum-editorial container, rose medallion, retry + `playDeskSound("tick")`,
 *   conditional `Copy Details` button (`print:hidden`), Markdown clipboard copy, single-SVG `<Check />`
 *   + `"Copied"` emerald feedback (zero `"✓ "` prefix), 2000ms reset, failure handling, unmount cleanup
 * - `EmptyState`: `role="status"`, brushed-gold medallion, optional detail, optional action slot
 * - `computeReadingProgress`: 0 at top, 0.5 halfway, 1 at bottom, clamping `<0` / `>1`, non-scrollable `0`
 * - `ReadingProgressBar`: `role="progressbar"`, scroll/resize `aria-valuenow` + `scaleX(...)` + opacity
 *   transition, `print:hidden`, passive listener & rAF cleanup on unmount
 * - Static + DOM zero `.al-glass` & zero `backdrop-blur` craft invariants
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ReadingProgressBar,
  computeReadingProgress,
} from "@/components/ReadingProgressBar";
import {
  EmptyState,
  ErrorState,
  buildErrorStateMarkdown,
} from "@/components/StateMessage";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

function createManualRafController() {
  let nextId = 1;
  const callbacks = new Map<number, FrameRequestCallback>();

  const requestSpy = vi
    .spyOn(window, "requestAnimationFrame")
    .mockImplementation((cb: FrameRequestCallback) => {
      const id = nextId++;
      callbacks.set(id, cb);
      return id;
    });

  const cancelSpy = vi
    .spyOn(window, "cancelAnimationFrame")
    .mockImplementation((id: number) => {
      callbacks.delete(id);
    });

  const flushFrame = (timestamp = 16) => {
    const entries = Array.from(callbacks.entries());
    callbacks.clear();
    for (const [, cb] of entries) {
      cb(timestamp);
    }
  };

  return {
    requestSpy,
    cancelSpy,
    callbacks,
    flushFrame,
  };
}

function setDocumentScrollMetrics({
  scrollHeight,
  innerHeight,
  scrollY,
}: {
  scrollHeight: number;
  innerHeight: number;
  scrollY: number;
}) {
  Object.defineProperty(document.documentElement, "scrollHeight", {
    configurable: true,
    value: scrollHeight,
  });
  Object.defineProperty(document.body, "scrollHeight", {
    configurable: true,
    value: scrollHeight,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    writable: true,
    value: innerHeight,
  });
  Object.defineProperty(window, "scrollY", {
    configurable: true,
    writable: true,
    value: scrollY,
  });
}

function assertDomZeroGlassOrBlur(container: HTMLElement) {
  expect(container.querySelector(".al-glass")).toBeNull();
  const elements = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(/\bal-glass\b/);
    expect(cls).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
  }
}

beforeEach(() => {
  window.localStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  deskAudio.setDeskSoundEnabled(false);
  window.localStorage.clear();
});

// ── 1. buildErrorStateMarkdown ───────────────────────────────────────────────

describe("buildErrorStateMarkdown", () => {
  it("formats crisp Markdown with both Issue and Details bullets when title and detail are provided", () => {
    const md = buildErrorStateMarkdown(
      "Failed to load signals",
      "HTTP 503 upstream market feed timeout",
    );

    expect(md).toBe(
      [
        "# MarketPulse Error Report",
        "",
        "- **Issue:** Failed to load signals",
        "- **Details:** HTTP 503 upstream market feed timeout",
      ].join("\n"),
    );
  });

  it("omits the Details bullet when detail is undefined, empty, or whitespace-only", () => {
    const expected = [
      "# MarketPulse Error Report",
      "",
      "- **Issue:** Failed to load sector data",
    ].join("\n");

    expect(buildErrorStateMarkdown("Failed to load sector data")).toBe(expected);
    expect(buildErrorStateMarkdown("Failed to load sector data", "")).toBe(expected);
    expect(buildErrorStateMarkdown("Failed to load sector data", "   \n\t  ")).toBe(
      expected,
    );
  });

  it("trims surrounding whitespace on title and detail and defaults blank titles to 'Something went wrong'", () => {
    expect(
      buildErrorStateMarkdown("   Gateway error   ", "   Retry after 5s   "),
    ).toBe(
      [
        "# MarketPulse Error Report",
        "",
        "- **Issue:** Gateway error",
        "- **Details:** Retry after 5s",
      ].join("\n"),
    );

    expect(buildErrorStateMarkdown("   ", "Socket closed unexpectedly")).toBe(
      [
        "# MarketPulse Error Report",
        "",
        "- **Issue:** Something went wrong",
        "- **Details:** Socket closed unexpectedly",
      ].join("\n"),
    );

    expect(buildErrorStateMarkdown("")).toBe(
      [
        "# MarketPulse Error Report",
        "",
        "- **Issue:** Something went wrong",
      ].join("\n"),
    );
  });
});

// ── 2. <ErrorState /> ────────────────────────────────────────────────────────

describe("<ErrorState />", () => {
  it("renders default title, rose editorial medallion, and solid opaque mobile-safe container without action buttons when no retry or detail is supplied", () => {
    render(<ErrorState />);

    const card = screen.getByTestId("error-state");
    expect(card).toHaveAttribute("role", "alert");
    expect(card).toHaveClass("min-w-0", "max-w-full");
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");
    expect(card.className).toContain("border-[var(--al-outline)]");

    const medallion = screen.getByTestId("error-state-medallion");
    expect(medallion).toHaveClass(
      "inline-flex",
      "size-11",
      "items-center",
      "justify-center",
      "rounded-full",
      "bg-rose-50",
      "text-rose-600",
    );
    expect(medallion.className).toContain("border-rose-500/30");
    expect(medallion.className).toContain("dark:bg-[#2a1219]");
    expect(medallion.className).toContain("dark:text-rose-300");
    expect(medallion.querySelectorAll("svg")).toHaveLength(1);

    expect(card).toHaveTextContent("Something went wrong");
    expect(screen.queryByTestId("error-state-retry-btn")).not.toBeInTheDocument();
    expect(screen.queryByTestId("error-state-copy-btn")).not.toBeInTheDocument();
  });

  it("renders custom title, detail, and className and fires playDeskSound('tick') before invoking onRetry", () => {
    const callOrder: string[] = [];
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockImplementation(() => {
      callOrder.push("tick");
      return true;
    });
    const onRetry = vi.fn(() => {
      callOrder.push("retry");
    });

    render(
      <ErrorState
        title="Upstream feed interrupted"
        detail="Circuit breaker opened after 3 failed retries."
        onRetry={onRetry}
        className="mt-4"
      />,
    );

    const card = screen.getByTestId("error-state");
    expect(card).toHaveClass("mt-4");
    expect(card).toHaveTextContent("Upstream feed interrupted");
    expect(card).toHaveTextContent("Circuit breaker opened after 3 failed retries.");

    const retryBtn = screen.getByTestId("error-state-retry-btn");
    expect(retryBtn).toHaveTextContent("Try again");

    fireEvent.click(retryBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(["tick", "retry"]);
  });

  it("hides Copy Details when detail is absent or blank and renders compact print:hidden Copy Details beside Try again when detail is non-empty", () => {
    const { rerender } = render(
      <ErrorState title="No detail error" detail="   " onRetry={() => {}} />,
    );
    expect(screen.getByTestId("error-state-retry-btn")).toBeInTheDocument();
    expect(screen.queryByTestId("error-state-copy-btn")).not.toBeInTheDocument();

    rerender(
      <ErrorState
        title="Detailed error"
        detail="ERR_CONNECTION_REFUSED"
        onRetry={() => {}}
      />,
    );

    const retryBtn = screen.getByTestId("error-state-retry-btn");
    const copyBtn = screen.getByTestId("error-state-copy-btn");
    expect(copyBtn).toBeInTheDocument();
    expect(copyBtn).toHaveClass("print:hidden");
    expect(copyBtn).toHaveTextContent("Copy Details");

    const actionBar = retryBtn.parentElement;
    expect(actionBar).toBe(copyBtn.parentElement);
    expect(actionBar).toHaveClass("flex", "flex-wrap", "items-center", "justify-center", "gap-2");
  });

  it("copies Markdown details, plays tick cue, flips to single-SVG emerald Copied without '✓ ' prefix, and resets after 2000ms", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <ErrorState
        title="Signals endpoint unavailable"
        detail="502 Bad Gateway from edge proxy"
      />,
    );

    const copyBtn = screen.getByTestId("error-state-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Details");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith(
      buildErrorStateMarkdown(
        "Signals endpoint unavailable",
        "502 Bad Gateway from edge proxy",
      ),
    );
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");

    // Solid emerald state + single Lucide <Check /> SVG + "Copied" with zero "✓ " prefix
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("border-emerald-600/50");
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("text-emerald-700");
    expect(copyBtn.className).toContain("dark:bg-[#0d241b]");
    expect(copyBtn.className).toContain("dark:text-emerald-300");

    // Still Copied at 1999ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    // Resets cleanly at 2000ms
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveTextContent("Copy Details");
    expect(copyBtn.className).not.toContain("bg-emerald-50");
  });

  it("ignores failed clipboard writes cleanly without flipping state or playing desk audio", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Clipboard denied"));
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <ErrorState
        title="Audit query failed"
        detail="Permission denied on read replica"
      />,
    );

    const copyBtn = screen.getByTestId("error-state-copy-btn");

    // Case 1: copyTextToClipboard resolves false
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(playSpy).not.toHaveBeenCalled();
    expect(copyBtn).toHaveTextContent("Copy Details");
    expect(copyBtn.className).not.toContain("bg-emerald-50");

    // Case 2: copyTextToClipboard rejects
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(playSpy).not.toHaveBeenCalled();
    expect(copyBtn).toHaveTextContent("Copy Details");
  });

  it("clears the pending 2000ms reset timeout cleanly on unmount", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { unmount } = render(
      <ErrorState title="Transient timeout" detail="Gateway timed out" />,
    );

    const copyBtn = screen.getByTestId("error-state-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied");
    expect(vi.getTimerCount()).toBe(1);

    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

    // Advancing past 2000ms after unmount does not throw or trigger updates
    act(() => {
      vi.advanceTimersByTime(2500);
    });
  });
});

// ── 3. <EmptyState /> ────────────────────────────────────────────────────────

describe("<EmptyState />", () => {
  it("renders role='status', solid opaque container, and brushed-gold solid editorial medallion around Inbox", () => {
    render(<EmptyState title="No signal cards yet" />);

    const card = screen.getByTestId("empty-state");
    expect(card).toHaveAttribute("role", "status");
    expect(card).toHaveClass("min-w-0", "max-w-full");
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");
    expect(card.className).toContain("border-[var(--al-outline)]");
    expect(card).toHaveTextContent("No signal cards yet");

    const medallion = screen.getByTestId("empty-state-medallion");
    expect(medallion).toHaveClass(
      "inline-flex",
      "size-11",
      "items-center",
      "justify-center",
      "rounded-full",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
    );
    expect(medallion.className).toContain("border-[var(--al-gold)]/40");
    expect(medallion.className).toContain("dark:bg-[#241d0c]");
    expect(medallion.className).toContain("dark:text-[#f5d57a]");
    expect(medallion.querySelectorAll("svg")).toHaveLength(1);
  });

  it("renders optional detail, action slot, and custom className cleanly", () => {
    const onClear = vi.fn();
    render(
      <EmptyState
        title="No matching rows"
        detail="Clear the active filter to restore full sector coverage."
        className="my-6"
        action={
          <button type="button" onClick={onClear}>
            Reset filters
          </button>
        }
      />,
    );

    const card = screen.getByTestId("empty-state");
    expect(card).toHaveClass("my-6");
    expect(card).toHaveTextContent("No matching rows");
    expect(card).toHaveTextContent(
      "Clear the active filter to restore full sector coverage.",
    );

    const resetBtn = screen.getByRole("button", { name: "Reset filters" });
    fireEvent.click(resetBtn);
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});

// ── 4. computeReadingProgress ────────────────────────────────────────────────

describe("computeReadingProgress", () => {
  it("computes normalized document progress accurately at top (0), halfway (0.5), and bottom (1)", () => {
    // Max scrollable = 3000 - 1000 = 2000
    setDocumentScrollMetrics({ scrollHeight: 3000, innerHeight: 1000, scrollY: 0 });
    expect(computeReadingProgress()).toBe(0);

    setDocumentScrollMetrics({
      scrollHeight: 3000,
      innerHeight: 1000,
      scrollY: 1000,
    });
    expect(computeReadingProgress()).toBe(0.5);

    setDocumentScrollMetrics({
      scrollHeight: 3000,
      innerHeight: 1000,
      scrollY: 2000,
    });
    expect(computeReadingProgress()).toBe(1);
  });

  it("clamps negative and overscrolled offsets to [0, 1] and returns 0 when non-scrollable", () => {
    // Negative bounce scroll -> clamps to 0
    setDocumentScrollMetrics({
      scrollHeight: 2400,
      innerHeight: 800,
      scrollY: -120,
    });
    expect(computeReadingProgress()).toBe(0);

    // Overscroll past document bottom -> clamps to 1
    setDocumentScrollMetrics({
      scrollHeight: 2400,
      innerHeight: 800,
      scrollY: 5000,
    });
    expect(computeReadingProgress()).toBe(1);

    // Non-scrollable document (scrollHeight <= innerHeight) -> returns 0
    setDocumentScrollMetrics({
      scrollHeight: 800,
      innerHeight: 800,
      scrollY: 200,
    });
    expect(computeReadingProgress()).toBe(0);

    setDocumentScrollMetrics({
      scrollHeight: 500,
      innerHeight: 900,
      scrollY: 100,
    });
    expect(computeReadingProgress()).toBe(0);
  });
});

// ── 5. <ReadingProgressBar /> ────────────────────────────────────────────────

describe("<ReadingProgressBar />", () => {
  it("updates role='progressbar', aria-valuenow, scaleX(...), and opacity transition on scroll/resize while staying print:hidden", () => {
    const raf = createManualRafController();

    // Max scrollable = 2600 - 600 = 2000
    setDocumentScrollMetrics({ scrollHeight: 2600, innerHeight: 600, scrollY: 0 });
    render(<ReadingProgressBar label="Dossier reading progress" />);

    // Flush initial mount rAF sync
    act(() => {
      raf.flushFrame(16);
    });

    const bar = screen.getByTestId("reading-progress-bar");
    const fill = screen.getByTestId("reading-progress-fill");

    expect(bar).toHaveAttribute("role", "progressbar");
    expect(bar).toHaveAttribute("aria-label", "Dossier reading progress");
    expect(bar).toHaveAttribute("aria-valuemin", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "100");
    expect(bar).toHaveAttribute("aria-valuenow", "0");
    expect(bar).toHaveClass("print:hidden", "al-print-hide", "pointer-events-none");
    expect(fill).toHaveClass("transition-opacity");
    expect(fill.style.transform).toBe("scaleX(0)");
    expect(fill.style.opacity).toBe("0");

    // Scroll to 25% (500 / 2000)
    setDocumentScrollMetrics({ scrollHeight: 2600, innerHeight: 600, scrollY: 500 });
    act(() => {
      window.dispatchEvent(new Event("scroll"));
      raf.flushFrame(32);
    });
    expect(bar).toHaveAttribute("aria-valuenow", "25");
    expect(fill.style.transform).toBe("scaleX(0.25)");
    expect(fill.style.opacity).toBe("1");

    // Viewport resize changes maxScrollable to 1000 (2000 - 1000), scrollY stays 500 -> 50%
    setDocumentScrollMetrics({ scrollHeight: 2000, innerHeight: 1000, scrollY: 500 });
    act(() => {
      window.dispatchEvent(new Event("resize"));
      raf.flushFrame(48);
    });
    expect(bar).toHaveAttribute("aria-valuenow", "50");
    expect(fill.style.transform).toBe("scaleX(0.5)");
    expect(fill.style.opacity).toBe("1");
  });

  it("removes passive scroll and resize listeners and cancels pending rAF cleanly on unmount", () => {
    const raf = createManualRafController();
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");

    setDocumentScrollMetrics({ scrollHeight: 2500, innerHeight: 500, scrollY: 0 });
    const { unmount } = render(<ReadingProgressBar />);

    const scrollAdd = addSpy.mock.calls.find(([type]) => type === "scroll");
    const resizeAdd = addSpy.mock.calls.find(([type]) => type === "resize");
    expect(scrollAdd?.[2]).toEqual({ passive: true });
    expect(resizeAdd?.[2]).toEqual({ passive: true });

    // Initial mount rAF is queued; unmount cancels it and detaches listeners
    expect(raf.callbacks.size).toBe(1);
    unmount();

    expect(raf.cancelSpy).toHaveBeenCalled();
    expect(raf.callbacks.size).toBe(0);
    expect(removeSpy.mock.calls.some(([type]) => type === "scroll")).toBe(true);
    expect(removeSpy.mock.calls.some(([type]) => type === "resize")).toBe(true);
  });
});

// ── 6. Solid museum-editorial zero .al-glass & zero backdrop-blur guards ─────

describe("Zero .al-glass & zero backdrop-blur craft invariants", () => {
  it("enforces zero .al-glass and zero backdrop-blur statically in source files and across rendered DOM", () => {
    for (const relPath of [
      "../components/StateMessage.tsx",
      "../components/ReadingProgressBar.tsx",
    ] as const) {
      const source = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      expect(source, `${relPath} must contain zero .al-glass`).not.toMatch(
        /\bal-glass\b/,
      );
      expect(source, `${relPath} must contain zero backdrop-blur`).not.toMatch(
        /\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i,
      );
    }

    const { container } = render(
      <>
        <ErrorState
          title="Backend unreachable"
          detail="ECONNREFUSED 127.0.0.1:8000"
          onRetry={() => {}}
        />
        <EmptyState
          title="No watchlist items"
          detail="Add a ticker to begin tracking."
          action={<button type="button">Add ticker</button>}
        />
        <ReadingProgressBar />
      </>,
    );

    assertDomZeroGlassOrBlur(container);
  });
});
