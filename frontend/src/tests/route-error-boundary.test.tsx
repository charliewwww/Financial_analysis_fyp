/**
 * Track 152B (102nd Vitest suite) — Unit & component tests for `src/app/error.tsx` (`RouteError`):
 * - Solid museum-editorial `route-error-card` (`role="alert"`), solid rose medallion,
 *   exact title/subtitle, concise sanitized `route-error-message`, optional `route-error-digest`,
 *   and `console.error` boundary logging
 * - Fixes nested interactive HTML: `route-error-home-link` is an `<a>` linking to `/`
 *   styled via `buttonVariants({ variant: "outline" })` with zero nested `<button>` inside `<a>`
 * - `route-error-retry-btn`: fires `playDeskSound("tick")` strictly before invoking `reset()`
 * - `route-error-copy-btn`: copies structured Markdown (with & without message/digest),
 *   plays `"tick"`, flips to solid emerald single-SVG `<Check />` + `"Copied"` (zero `"✓ "` prefix),
 *   resets at 2000ms, ignores clipboard failures (`false` & rejected promise), and cleans up
 *   timers cleanly on unmount
 * - Strict Next.js 16 default-only export guard, mobile-safe `min-w-0`, and static + DOM
 *   zero `.al-glass` & zero `backdrop-blur` craft invariants
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import RouteError from "@/app/error";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

function makeRouteError(
  message: string,
  digest?: string,
): Error & { digest?: string } {
  const err = new Error(message) as Error & { digest?: string };
  if (digest !== undefined) {
    err.digest = digest;
  }
  return err;
}

function assertDomZeroGlassOrBlur(container: HTMLElement): void {
  expect(container.querySelector(".al-glass")).toBeNull();
  const elements = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(/\bal-glass\b/);
    expect(cls).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
  }
}

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  window.localStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  deskAudio.setDeskSoundEnabled(false);
  window.localStorage.clear();
});

// ── 1. Surface, Medallion, Copy, Optional Fields & Console Logging ───────────

describe("<RouteError /> rendering & logging", () => {
  it("renders route-error-card with role='alert', solid museum-editorial surface, rose medallion, exact title/subtitle, and logs via console.error", () => {
    const err = makeRouteError("Failed to hydrate signal matrix", "DIGEST-9042");

    render(<RouteError error={err} reset={vi.fn()} />);

    const card = screen.getByTestId("route-error-card");
    expect(card).toHaveAttribute("role", "alert");
    expect(card).toHaveClass("w-full", "max-w-md", "min-w-0");
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");
    expect(card.className).toContain("border-[var(--al-outline)]");
    expect(card.className).toContain("shadow-[var(--al-shadow-premium)]");

    const medallion = screen.getByTestId("route-error-medallion");
    expect(medallion).toHaveAttribute("aria-hidden", "true");
    expect(medallion).toHaveClass(
      "inline-flex",
      "size-12",
      "items-center",
      "justify-center",
      "rounded-full",
      "bg-rose-50",
      "text-rose-600",
    );
    expect(medallion.className).toContain("border-rose-300");
    expect(medallion.className).toContain("dark:bg-[#2a1219]");
    expect(medallion.className).toContain("dark:text-rose-300");
    expect(medallion.querySelectorAll("svg")).toHaveLength(1);

    expect(
      screen.getByRole("heading", { level: 1, name: "This view ran into a problem" }),
    ).toBeInTheDocument();
    expect(card).toHaveTextContent(
      "The rest of the app is still fine. You can retry this screen, or head back to the dashboard.",
    );

    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "Route error boundary caught:",
      err,
    );
  });

  it("renders concise sanitized route-error-message with break-words font-mono text-xs and truncates overly long messages cleanly", () => {
    const noisyError = makeRouteError(
      "  ChunkLoadError:\n\tLoading   chunk 42\r\nfailed\u0007  ",
    );
    const { rerender } = render(<RouteError error={noisyError} reset={vi.fn()} />);

    const msgEl = screen.getByTestId("route-error-message");
    expect(msgEl).toHaveClass("break-words", "text-xs", "font-mono", "min-w-0");
    expect(msgEl).toHaveTextContent("ChunkLoadError: Loading chunk 42 failed");

    const longMessage = "E".repeat(320);
    rerender(<RouteError error={makeRouteError(longMessage)} reset={vi.fn()} />);

    const truncatedEl = screen.getByTestId("route-error-message");
    expect(truncatedEl.textContent?.length).toBeLessThanOrEqual(240);
    expect(truncatedEl.textContent?.endsWith("…")).toBe(true);
  });

  it("omits route-error-message when error.message is empty or whitespace-only", () => {
    const { rerender } = render(
      <RouteError error={makeRouteError("")} reset={vi.fn()} />,
    );
    expect(screen.queryByTestId("route-error-message")).not.toBeInTheDocument();

    rerender(<RouteError error={makeRouteError("   \n\t  ")} reset={vi.fn()} />);
    expect(screen.queryByTestId("route-error-message")).not.toBeInTheDocument();
  });

  it("renders optional route-error-digest with Reference label when digest is present and omits it when absent or blank", () => {
    const { rerender } = render(
      <RouteError error={makeRouteError("Boom")} reset={vi.fn()} />,
    );
    expect(screen.queryByTestId("route-error-digest")).not.toBeInTheDocument();

    rerender(
      <RouteError error={makeRouteError("Boom", "   ")} reset={vi.fn()} />,
    );
    expect(screen.queryByTestId("route-error-digest")).not.toBeInTheDocument();

    rerender(
      <RouteError
        error={makeRouteError("Boom", "  NEXT_ERR_8821  ")}
        reset={vi.fn()}
      />,
    );
    const digestEl = screen.getByTestId("route-error-digest");
    expect(digestEl).toHaveTextContent("Reference: NEXT_ERR_8821");
    expect(digestEl).toHaveClass("tabular-nums");
  });

  it("logs again via console.error when the error prop updates on rerender", () => {
    const firstErr = makeRouteError("First failure");
    const secondErr = makeRouteError("Second failure");

    const { rerender } = render(<RouteError error={firstErr} reset={vi.fn()} />);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
    expect(consoleErrorSpy).toHaveBeenLastCalledWith(
      "Route error boundary caught:",
      firstErr,
    );

    rerender(<RouteError error={secondErr} reset={vi.fn()} />);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(2);
    expect(consoleErrorSpy).toHaveBeenLastCalledWith(
      "Route error boundary caught:",
      secondErr,
    );
  });
});

// ── 2. Nested-Button HTML Bug Fix ────────────────────────────────────────────

describe("<RouteError /> nested-button fix & dashboard navigation", () => {
  it("renders route-error-home-link as an outline-styled <a> to '/' with ZERO nested <button> inside <a>", () => {
    const { container } = render(
      <RouteError error={makeRouteError("Render failure")} reset={vi.fn()} />,
    );

    const homeLink = screen.getByTestId("route-error-home-link");
    expect(homeLink.tagName).toBe("A");
    expect(homeLink).toHaveAttribute("href", "/");
    expect(homeLink).toHaveTextContent("Go to dashboard");
    expect(homeLink).toHaveClass("rounded-full", "px-5", "inline-flex");
    expect(homeLink.querySelectorAll("svg")).toHaveLength(1);

    // Zero nested interactive controls anywhere in the boundary
    expect(homeLink.querySelector("button")).toBeNull();
    expect(container.querySelectorAll("a button")).toHaveLength(0);
    expect(container.querySelectorAll("button a")).toHaveLength(0);
  });
});

// ── 3. Retry Action & Desk Audio ─────────────────────────────────────────────

describe("<RouteError /> Try again action", () => {
  it("fires playDeskSound('tick') strictly before invoking reset() on Try again click", () => {
    const callOrder: string[] = [];
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockImplementation(() => {
      callOrder.push("tick");
      return true;
    });
    const reset = vi.fn(() => {
      callOrder.push("reset");
    });

    render(<RouteError error={makeRouteError("Transient glitch")} reset={reset} />);

    const retryBtn = screen.getByTestId("route-error-retry-btn");
    expect(retryBtn).toHaveTextContent("Try again");
    expect(retryBtn).toHaveClass("al-gold-gradient", "rounded-full", "px-5", "cursor-pointer");

    fireEvent.click(retryBtn);

    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(reset).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(["tick", "reset"]);
  });
});

// ── 4. Copy Diagnostics Action ───────────────────────────────────────────────

describe("<RouteError /> Copy Diagnostics action", () => {
  it("copies full structured Markdown (issue + message + digest), plays tick, flips to solid emerald single-SVG <Check /> + 'Copied' (zero '✓ '), and resets at 2000ms", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <RouteError
        error={makeRouteError("503 upstream market feed timeout", "REF-4091")}
        reset={vi.fn()}
      />,
    );

    const copyBtn = screen.getByTestId("route-error-copy-btn");
    expect(copyBtn).toHaveClass("print:hidden", "rounded-full");
    expect(copyBtn).toHaveTextContent("Copy Diagnostics");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith(
      [
        "# MarketPulse Route Error Diagnostics",
        "",
        "- **Issue:** This view ran into a problem",
        "- **Message:** 503 upstream market feed timeout",
        "- **Reference:** REF-4091",
      ].join("\n"),
    );
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");

    // Solid emerald state + single Lucide <Check /> SVG + "Copied" (zero "✓ " prefix)
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("dark:border-emerald-700");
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
    expect(copyBtn).toHaveTextContent("Copy Diagnostics");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).not.toContain("bg-emerald-50");
  });

  it("copies minimal structured Markdown without Message or Reference bullets when both are absent or whitespace-only", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(<RouteError error={makeRouteError("   ", "  ")} reset={vi.fn()} />);

    const copyBtn = screen.getByTestId("route-error-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith(
      [
        "# MarketPulse Route Error Diagnostics",
        "",
        "- **Issue:** This view ran into a problem",
      ].join("\n"),
    );
  });

  it("includes only the present optional bullet when either message or digest is provided individually", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { rerender } = render(
      <RouteError error={makeRouteError("Timeout on /api/signals")} reset={vi.fn()} />,
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("route-error-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenNthCalledWith(
      1,
      [
        "# MarketPulse Route Error Diagnostics",
        "",
        "- **Issue:** This view ran into a problem",
        "- **Message:** Timeout on /api/signals",
      ].join("\n"),
    );

    rerender(<RouteError error={makeRouteError("", "DIGEST-ONLY-7")} reset={vi.fn()} />);

    await act(async () => {
      fireEvent.click(screen.getByTestId("route-error-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenNthCalledWith(
      2,
      [
        "# MarketPulse Route Error Diagnostics",
        "",
        "- **Issue:** This view ran into a problem",
        "- **Reference:** DIGEST-ONLY-7",
      ].join("\n"),
    );
  });

  it("sanitizes multiline and control-character error messages inside the copied Markdown diagnostics", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <RouteError
        error={makeRouteError("TypeError:\n\tCannot read   property 'rows'", "D-11")}
        reset={vi.fn()}
      />,
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("route-error-copy-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledWith(
      [
        "# MarketPulse Route Error Diagnostics",
        "",
        "- **Issue:** This view ran into a problem",
        "- **Message:** TypeError: Cannot read property 'rows'",
        "- **Reference:** D-11",
      ].join("\n"),
    );
  });

  it("ignores failed clipboard writes cleanly (both false resolution and rejected promise) without flipping state or playing audio", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Clipboard permission denied"));
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <RouteError
        error={makeRouteError("Failed fetch", "REF-FAIL")}
        reset={vi.fn()}
      />,
    );

    const copyBtn = screen.getByTestId("route-error-copy-btn");

    // Case 1: resolves false
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(playSpy).not.toHaveBeenCalled();
    expect(copyBtn).toHaveTextContent("Copy Diagnostics");
    expect(copyBtn.className).not.toContain("bg-emerald-50");

    // Case 2: rejects
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(playSpy).not.toHaveBeenCalled();
    expect(copyBtn).toHaveTextContent("Copy Diagnostics");
    expect(copyBtn.className).not.toContain("bg-emerald-50");
  });

  it("cleans up pending 2000ms timeout on unmount and skips state updates if unmounted before clipboard resolves", async () => {
    vi.useFakeTimers();
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValueOnce(true);

    const firstRender = render(
      <RouteError error={makeRouteError("Unmount test")} reset={vi.fn()} />,
    );

    const timersBeforeClick = vi.getTimerCount();

    await act(async () => {
      fireEvent.click(screen.getByTestId("route-error-copy-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("route-error-copy-btn")).toHaveTextContent("Copied");
    expect(vi.getTimerCount()).toBe(timersBeforeClick + 1);

    const resetTimerCallIndex = setTimeoutSpy.mock.calls.findIndex(
      ([, delay]) => delay === 2000,
    );
    expect(resetTimerCallIndex).toBeGreaterThanOrEqual(0);
    const resetTimerHandle = setTimeoutSpy.mock.results[resetTimerCallIndex]?.value;

    firstRender.unmount();
    expect(clearTimeoutSpy).toHaveBeenCalledWith(resetTimerHandle);
    expect(vi.getTimerCount()).toBe(0);

    act(() => {
      vi.advanceTimersByTime(2500);
    });

    // Also verify unmount while async clipboard write is still pending ignores resolution cleanly
    setTimeoutSpy.mockClear();
    let resolvePending!: (val: boolean) => void;
    vi.spyOn(tearSheet, "copyTextToClipboard").mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          resolvePending = resolve;
        }),
    );
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const secondRender = render(
      <RouteError error={makeRouteError("Pending copy unmount")} reset={vi.fn()} />,
    );

    fireEvent.click(screen.getByTestId("route-error-copy-btn"));
    secondRender.unmount();

    await act(async () => {
      resolvePending(true);
      await Promise.resolve();
    });

    expect(playSpy).not.toHaveBeenCalled();
    expect(
      setTimeoutSpy.mock.calls.some(([, delay]) => delay === 2000),
    ).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("resets the 2000ms copied timer cleanly when Copy Diagnostics is clicked again mid-window", async () => {
    vi.useFakeTimers();
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    render(<RouteError error={makeRouteError("Double click test")} reset={vi.fn()} />);
    const copyBtn = screen.getByTestId("route-error-copy-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied");

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    // Second click restarts the 2000ms timer
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(vi.getTimerCount()).toBe(1);

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(copyBtn).toHaveTextContent("Copied");

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(copyBtn).toHaveTextContent("Copy Diagnostics");
  });
});

// ── 5. Next.js 16 Default-Only Export, Mobile Safety & Zero-Glass Guards ─────

describe("Next.js 16 compliance & museum-editorial craft guards", () => {
  it("enforces strict Next.js 16 default-only export on src/app/error.tsx", async () => {
    const mod = await import("@/app/error");
    expect(Object.keys(mod)).toEqual(["default"]);
    expect(typeof mod.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/error.tsx"),
      "utf8",
    );
    const namedExports = source.match(
      /^\s*export\s+(?!default\b)(?:async\s+)?(?:const|let|var|function|class|type|interface|\{|\*)/gm,
    );
    expect(namedExports).toBeNull();
  });

  it("enforces mobile-safe min-w-0 and static + rendered DOM zero .al-glass & zero backdrop-blur invariants", () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/error.tsx"),
      "utf8",
    );
    expect(source, "src/app/error.tsx must contain zero .al-glass").not.toMatch(
      /\bal-glass\b/,
    );
    expect(source, "src/app/error.tsx must contain zero backdrop-blur").not.toMatch(
      /\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i,
    );

    const { container } = render(
      <RouteError
        error={makeRouteError("UnbreakableTokenWithoutSpaces".repeat(4), "DIGEST-99")}
        reset={vi.fn()}
      />,
    );

    expect(screen.getByTestId("route-error-card")).toHaveClass("min-w-0");
    expect(screen.getByTestId("route-error-message")).toHaveClass("min-w-0", "break-words");
    assertDomZeroGlassOrBlur(container);
  });
});
