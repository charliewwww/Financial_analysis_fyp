/**
 * Unit & component tests for Cycle 170 Track 170A:
 * 1-Click `Copy Link` Desk Share Utility (`buildDeskShareUrl` + `jump-bar-copy-link-btn`)
 * & Conditional Private Note Popover `Copy Note` (`ticker-note-copy-btn`) inside `TickerDeskJumpBar`.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildDeskShareUrl,
  TickerDeskJumpBar,
} from "@/components/TickerDeskJumpBar";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
  useRouter: () => ({ push: vi.fn() }),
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

const INITIAL_PATH =
  window.location.pathname + window.location.search + window.location.hash;

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  window.history.replaceState(null, "", "/tickers");
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  window.localStorage.clear();
  window.history.replaceState(null, "", INITIAL_PATH || "/");
});

// ── 1. Pure Deterministic Helper: buildDeskShareUrl ──────────────────────────

describe("buildDeskShareUrl", () => {
  it("builds absolute share URL with valid http/https origin, normalizes ticker casing/whitespace, encodes special symbols, and trims trailing slashes", () => {
    expect(
      buildDeskShareUrl("  nvda  ", "https://desk.marketpulse.app/"),
    ).toBe("https://desk.marketpulse.app/tickers?ticker=NVDA");

    expect(
      buildDeskShareUrl(" a a p l ", "  http://localhost:3000///  "),
    ).toBe("http://localhost:3000/tickers?ticker=AAPL");

    expect(
      buildDeskShareUrl("0700.hk", "https://marketpulse.example"),
    ).toBe("https://marketpulse.example/tickers?ticker=0700.HK");

    expect(
      buildDeskShareUrl("brk/b", "https://marketpulse.example/"),
    ).toBe("https://marketpulse.example/tickers?ticker=BRK%2FB");
  });

  it("falls back to relative /tickers?ticker=... when origin is omitted, opaque, non-http(s), or malformed, and returns empty string for blank ticker", () => {
    expect(buildDeskShareUrl("NVDA")).toBe("/tickers?ticker=NVDA");
    expect(buildDeskShareUrl("NVDA", null)).toBe("/tickers?ticker=NVDA");
    expect(buildDeskShareUrl("NVDA", undefined)).toBe("/tickers?ticker=NVDA");
    expect(buildDeskShareUrl("NVDA", "")).toBe("/tickers?ticker=NVDA");
    expect(buildDeskShareUrl("NVDA", "   ")).toBe("/tickers?ticker=NVDA");
    expect(buildDeskShareUrl("NVDA", "null")).toBe("/tickers?ticker=NVDA");
    expect(buildDeskShareUrl("NVDA", "javascript:alert(1)")).toBe(
      "/tickers?ticker=NVDA",
    );
    expect(buildDeskShareUrl("NVDA", "https://")).toBe("/tickers?ticker=NVDA");
    expect(buildDeskShareUrl("0700.HK", null)).toBe("/tickers?ticker=0700.HK");
    expect(buildDeskShareUrl("   ", "https://desk.example")).toBe("");
  });

  it("preserves a valid non-self compare query param (including HKEX symbols) while dropping unrelated search params", () => {
    expect(
      buildDeskShareUrl(
        "0700.HK",
        "https://desk.example/",
        "?ticker=OLD&compare=9988.hk&tab=audit&utm_source=x",
      ),
    ).toBe("https://desk.example/tickers?ticker=0700.HK&compare=9988.HK");

    expect(
      buildDeskShareUrl("nvda", null, "compare= 0700.hk &foo=bar"),
    ).toBe("/tickers?ticker=NVDA&compare=0700.HK");
  });

  it("ignores blank, whitespace-only, exact self-compare, and HKEX alias self-compare query params", () => {
    expect(
      buildDeskShareUrl("NVDA", "https://desk.example", "?compare="),
    ).toBe("https://desk.example/tickers?ticker=NVDA");

    expect(
      buildDeskShareUrl("NVDA", "https://desk.example", "?compare=%20%20"),
    ).toBe("https://desk.example/tickers?ticker=NVDA");

    expect(
      buildDeskShareUrl("NVDA", "https://desk.example", "?ticker=NVDA&compare=nvda"),
    ).toBe("https://desk.example/tickers?ticker=NVDA");

    expect(
      buildDeskShareUrl("0700.HK", "https://desk.example", "?compare=700.hk"),
    ).toBe("https://desk.example/tickers?ticker=0700.HK");

    expect(
      buildDeskShareUrl("0700.HK", "https://desk.example", "?compare=700"),
    ).toBe("https://desk.example/tickers?ticker=0700.HK");

    expect(
      buildDeskShareUrl("NVDA", "https://desk.example", "?other=MSFT"),
    ).toBe("https://desk.example/tickers?ticker=NVDA");
  });
});

// ── 2. 1-Click Copy Link Button inside TickerDeskJumpBar ─────────────────────

describe("TickerDeskJumpBar jump-bar-copy-link-btn", () => {
  it("renders inside jump-bar-actions-row with solid editorial styling, print:hidden, mobile-safe classes, single SVG icon, and idle Copy Link label", () => {
    render(<TickerDeskJumpBar ticker="0700.HK" onOpenBuyCheck={vi.fn()} />);

    const actionsRow = screen.getByTestId("jump-bar-actions-row");
    const btn = within(actionsRow).getByTestId("jump-bar-copy-link-btn");

    expect(btn.tagName).toBe("BUTTON");
    expect(btn).toHaveAttribute("type", "button");
    expect(btn).toHaveAttribute("data-copied", "false");
    expect(btn).toHaveTextContent("Copy Link");
    expect(btn.textContent).not.toContain("✓");
    expect(btn.textContent).not.toContain("✔");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);

    expect(btn.className).toContain("al-print-hide");
    expect(btn.className).toContain("print:hidden");
    expect(btn.className).toContain("min-w-0");
    expect(btn.className).toContain("max-w-full");
    expect(btn.className).toContain("shrink-0");
    expect(btn.className).toContain("whitespace-nowrap");
    expect(btn.className).toContain("bg-slate-50");
    expect(btn.className).toContain("dark:bg-[#0f172a]");
    expect(btn.className).not.toContain("al-glass");
    expect(btn.className).not.toContain("backdrop-blur");
  });

  it("copies full share URL with and without compare param, plays tick sound, and flips to emerald Copied with single SVG and zero duplicate checkmark", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const expectedOrigin = window.location.origin;

    window.history.replaceState(null, "", "/tickers?ticker=NVDA");
    const { rerender } = render(<TickerDeskJumpBar ticker="nvda" />);

    const btn = screen.getByTestId("jump-bar-copy-link-btn");
    await act(async () => {
      fireEvent.click(btn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith(
      buildDeskShareUrl("NVDA", expectedOrigin, "?ticker=NVDA"),
    );
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    expect(btn).toHaveAttribute("data-copied", "true");
    expect(btn).toHaveTextContent("Copied");
    expect(btn).not.toHaveTextContent("Copy Link");
    expect(btn.textContent).not.toContain("✓");
    expect(btn.textContent).not.toContain("✔");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);
    expect(btn.className).toContain("bg-emerald-50");
    expect(btn.className).toContain("text-emerald-800");
    expect(btn.className).toContain("dark:bg-[#0f2922]");
    expect(btn.className).toContain("dark:text-emerald-200");

    // With compare param active in URL -> preserves &compare=0700.HK and drops extra params
    copySpy.mockClear();
    soundSpy.mockClear();
    window.history.replaceState(
      null,
      "",
      "/tickers?ticker=MSFT&compare=0700.hk&view=full",
    );
    rerender(<TickerDeskJumpBar ticker="MSFT" />);

    await act(async () => {
      fireEvent.click(screen.getByTestId("jump-bar-copy-link-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledWith(
      buildDeskShareUrl(
        "MSFT",
        expectedOrigin,
        "?ticker=MSFT&compare=0700.hk&view=full",
      ),
    );
    expect(copySpy.mock.calls[0]?.[0]).toContain(
      "/tickers?ticker=MSFT&compare=0700.HK",
    );
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("resets Copied feedback back to idle Copy Link after 1800ms", async () => {
    vi.useFakeTimers();
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<TickerDeskJumpBar ticker="NVDA" />);
    const btn = screen.getByTestId("jump-bar-copy-link-btn");

    await act(async () => {
      fireEvent.click(btn);
      await Promise.resolve();
    });
    expect(btn).toHaveAttribute("data-copied", "true");
    expect(btn).toHaveTextContent("Copied");

    act(() => {
      vi.advanceTimersByTime(1799);
    });
    expect(btn).toHaveAttribute("data-copied", "true");
    expect(btn).toHaveTextContent("Copied");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(btn).toHaveAttribute("data-copied", "false");
    expect(btn).toHaveTextContent("Copy Link");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);
  });

  it("resets Copied state immediately when ticker prop changes without leaking previous confirmation", async () => {
    vi.useFakeTimers();
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { rerender } = render(<TickerDeskJumpBar ticker="NVDA" />);
    const btn = screen.getByTestId("jump-bar-copy-link-btn");

    await act(async () => {
      fireEvent.click(btn);
      await Promise.resolve();
    });
    expect(btn).toHaveAttribute("data-copied", "true");
    expect(btn).toHaveTextContent("Copied");

    // Switching ticker resets derived copied state immediately before 1800ms elapses
    rerender(<TickerDeskJumpBar ticker="0700.HK" />);
    const nextBtn = screen.getByTestId("jump-bar-copy-link-btn");
    expect(nextBtn).toHaveAttribute("data-copied", "false");
    expect(nextBtn).toHaveTextContent("Copy Link");
    expect(nextBtn.className).toContain("bg-slate-50");
  });

  it("guards stale async clipboard resolution when ticker changes before copy completes", async () => {
    const deferred = createDeferred<boolean>();
    vi.spyOn(tearSheet, "copyTextToClipboard").mockReturnValueOnce(
      deferred.promise,
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { rerender } = render(<TickerDeskJumpBar ticker="NVDA" />);
    fireEvent.click(screen.getByTestId("jump-bar-copy-link-btn"));

    // Switch ticker while clipboard write is still pending
    rerender(<TickerDeskJumpBar ticker="0700.HK" />);

    await act(async () => {
      deferred.resolve(true);
      await Promise.resolve();
    });

    expect(soundSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId("jump-bar-copy-link-btn")).toHaveAttribute(
      "data-copied",
      "false",
    );
    expect(screen.getByTestId("jump-bar-copy-link-btn")).toHaveTextContent(
      "Copy Link",
    );
  });

  it("handles clipboard failure (false result or rejection) cleanly without playing audio or flipping to Copied", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Clipboard blocked"));
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<TickerDeskJumpBar ticker="NVDA" />);
    const btn = screen.getByTestId("jump-bar-copy-link-btn");

    await act(async () => {
      fireEvent.click(btn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(btn).toHaveAttribute("data-copied", "false");
    expect(btn).toHaveTextContent("Copy Link");

    await act(async () => {
      fireEvent.click(btn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(btn).toHaveAttribute("data-copied", "false");
    expect(btn).toHaveTextContent("Copy Link");
  });

  it("clears pending reset timer on unmount and ignores post-unmount clipboard resolution", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
    const deferred = createDeferred<boolean>();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(true)
      .mockReturnValueOnce(deferred.promise);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const first = render(<TickerDeskJumpBar ticker="NVDA" />);
    await act(async () => {
      fireEvent.click(screen.getByTestId("jump-bar-copy-link-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("jump-bar-copy-link-btn")).toHaveTextContent(
      "Copied",
    );

    clearTimeoutSpy.mockClear();
    first.unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();

    // Advance past 1800ms after unmount -> must not throw or warn
    act(() => {
      vi.advanceTimersByTime(2500);
    });

    // Unmount while async clipboard call is still pending -> resolves quietly
    soundSpy.mockClear();
    const second = render(<TickerDeskJumpBar ticker="MSFT" />);
    fireEvent.click(screen.getByTestId("jump-bar-copy-link-btn"));
    second.unmount();

    await act(async () => {
      deferred.resolve(true);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).not.toHaveBeenCalled();
  });
});

// ── 3. Conditional Copy Note Button inside ticker-note-popover ───────────────

describe("TickerDeskJumpBar ticker-note-copy-btn inside note popover", () => {
  it("hides ticker-note-copy-btn when draft is empty or whitespace-only and renders it when populated via typing, quick snippet, or saved note", () => {
    const { rerender } = render(<TickerDeskJumpBar ticker="NVDA" />);

    fireEvent.click(screen.getByTestId("jump-bar-note-btn"));
    const popover = screen.getByTestId("ticker-note-popover");

    // Empty draft -> hidden
    expect(
      within(popover).queryByTestId("ticker-note-copy-btn"),
    ).not.toBeInTheDocument();

    // Whitespace-only draft -> still hidden
    const textarea = within(popover).getByTestId("ticker-note-textarea");
    fireEvent.change(textarea, { target: { value: "   \n\t  " } });
    expect(
      within(popover).queryByTestId("ticker-note-copy-btn"),
    ).not.toBeInTheDocument();

    // Populated by typing -> visible with idle label & mobile-safe classes
    fireEvent.change(textarea, { target: { value: "Hold core above SMA20" } });
    const copyBtn = within(popover).getByTestId("ticker-note-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Note");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("al-print-hide");
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn.className).toContain("whitespace-nowrap");
    expect(copyBtn.className).not.toContain("al-glass");
    expect(copyBtn.className).not.toContain("backdrop-blur");

    // Clearing draft back to empty hides button again
    fireEvent.change(textarea, { target: { value: "" } });
    expect(
      within(popover).queryByTestId("ticker-note-copy-btn"),
    ).not.toBeInTheDocument();

    // Populated via quick snippet -> appears
    fireEvent.click(within(popover).getByTestId("ticker-note-snippet-0"));
    expect(
      within(popover).getByTestId("ticker-note-copy-btn"),
    ).toBeInTheDocument();

    // Populated from existing saved note on another ticker -> appears immediately upon open
    act(() => {
      saveTickerNote("0700.HK", "Respect HK$334 stop discipline");
    });
    rerender(<TickerDeskJumpBar ticker="0700.HK" />);
    fireEvent.click(screen.getByTestId("jump-bar-note-btn"));
    expect(
      within(screen.getByTestId("ticker-note-popover")).getByTestId(
        "ticker-note-copy-btn",
      ),
    ).toHaveTextContent("Copy Note");
  });

  it("copies `[TICKER] trimmed-note`, plays tick sound, flips to emerald Copied with single SVG and zero duplicate checkmark, and resets after 1800ms", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<TickerDeskJumpBar ticker="  0700.hk  " />);
    fireEvent.click(screen.getByTestId("jump-bar-note-btn"));
    soundSpy.mockClear();

    fireEvent.change(screen.getByTestId("ticker-note-textarea"), {
      target: { value: "  Wait for HKEX pullback below HK$360  " },
    });

    const copyBtn = screen.getByTestId("ticker-note-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith(
      "[0700.HK] Wait for HKEX pullback below HK$360",
    );
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn).not.toHaveTextContent("Copy Note");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.textContent).not.toContain("✔");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("text-emerald-800");
    expect(copyBtn.className).toContain("dark:bg-[#0f2922]");
    expect(copyBtn.className).toContain("dark:text-emerald-200");

    act(() => {
      vi.advanceTimersByTime(1799);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Note");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
  });

  it("clears Copied state synchronously when editing the textarea or inserting a quick snippet", async () => {
    vi.useFakeTimers();
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<TickerDeskJumpBar ticker="NVDA" />);
    fireEvent.click(screen.getByTestId("jump-bar-note-btn"));

    const textarea = screen.getByTestId("ticker-note-textarea");
    fireEvent.change(textarea, { target: { value: "Watch earnings margin" } });

    const copyBtn = screen.getByTestId("ticker-note-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied");

    // Typing resets copied state synchronously
    fireEvent.change(textarea, { target: { value: "Watch earnings margin!" } });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Note");

    // Copy again, then click a quick snippet -> resets copied state synchronously
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");

    fireEvent.click(screen.getByTestId("ticker-note-snippet-1"));
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Note");
  });

  it("clears Copied state cleanly on Close button, Escape key, and outside click so reopening within 1800ms starts idle", async () => {
    vi.useFakeTimers();
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    saveTickerNote("NVDA", "Core Blackwell thesis");
    render(<TickerDeskJumpBar ticker="NVDA" />);
    const noteTrigger = screen.getByTestId("jump-bar-note-btn");

    // 1. Close via X button
    fireEvent.click(noteTrigger);
    await act(async () => {
      fireEvent.click(screen.getByTestId("ticker-note-copy-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("ticker-note-copy-btn")).toHaveTextContent("Copied");

    fireEvent.click(screen.getByTestId("ticker-note-close-btn"));
    expect(screen.queryByTestId("ticker-note-popover")).not.toBeInTheDocument();

    fireEvent.click(noteTrigger);
    expect(screen.getByTestId("ticker-note-copy-btn")).toHaveAttribute(
      "data-copied",
      "false",
    );
    expect(screen.getByTestId("ticker-note-copy-btn")).toHaveTextContent(
      "Copy Note",
    );

    // 2. Close via Escape key
    await act(async () => {
      fireEvent.click(screen.getByTestId("ticker-note-copy-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("ticker-note-copy-btn")).toHaveTextContent("Copied");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("ticker-note-popover")).not.toBeInTheDocument();

    fireEvent.click(noteTrigger);
    expect(screen.getByTestId("ticker-note-copy-btn")).toHaveAttribute(
      "data-copied",
      "false",
    );

    // 3. Close via outside mousedown
    await act(async () => {
      fireEvent.click(screen.getByTestId("ticker-note-copy-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("ticker-note-copy-btn")).toHaveTextContent("Copied");

    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId("ticker-note-popover")).not.toBeInTheDocument();

    fireEvent.click(noteTrigger);
    expect(screen.getByTestId("ticker-note-copy-btn")).toHaveAttribute(
      "data-copied",
      "false",
    );
    expect(screen.getByTestId("ticker-note-copy-btn")).toHaveTextContent(
      "Copy Note",
    );
  });

  it("clears Copied state cleanly when clicking Clear on a saved note and hides Copy Note upon reopen", async () => {
    vi.useFakeTimers();
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    saveTickerNote("NVDA", "Trim into resistance");
    render(<TickerDeskJumpBar ticker="NVDA" />);
    const noteTrigger = screen.getByTestId("jump-bar-note-btn");

    fireEvent.click(noteTrigger);
    await act(async () => {
      fireEvent.click(screen.getByTestId("ticker-note-copy-btn"));
      await Promise.resolve();
    });
    expect(screen.getByTestId("ticker-note-copy-btn")).toHaveTextContent("Copied");

    // Click Clear -> deletes note, closes popover, clears copied state
    fireEvent.click(screen.getByTestId("ticker-note-clear-btn"));
    expect(screen.queryByTestId("ticker-note-popover")).not.toBeInTheDocument();

    // Reopen -> empty draft, Copy Note hidden; retyping identical text starts idle
    fireEvent.click(noteTrigger);
    expect(
      screen.queryByTestId("ticker-note-copy-btn"),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByTestId("ticker-note-textarea"), {
      target: { value: "Trim into resistance" },
    });
    const freshCopyBtn = screen.getByTestId("ticker-note-copy-btn");
    expect(freshCopyBtn).toHaveAttribute("data-copied", "false");
    expect(freshCopyBtn).toHaveTextContent("Copy Note");
  });

  it("handles clipboard failure cleanly on Copy Note and ignores stale async resolution after closing popover", async () => {
    const deferred = createDeferred<boolean>();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockReturnValueOnce(deferred.promise);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    saveTickerNote("MSFT", "Azure capex discipline");
    render(<TickerDeskJumpBar ticker="MSFT" />);
    const noteTrigger = screen.getByTestId("jump-bar-note-btn");

    fireEvent.click(noteTrigger);
    soundSpy.mockClear();

    // 1. Clipboard returns false -> stays idle, no sound
    await act(async () => {
      fireEvent.click(screen.getByTestId("ticker-note-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId("ticker-note-copy-btn")).toHaveAttribute(
      "data-copied",
      "false",
    );
    expect(screen.getByTestId("ticker-note-copy-btn")).toHaveTextContent(
      "Copy Note",
    );

    // 2. Async copy in flight when user closes popover via Escape -> stale resolution ignored
    fireEvent.click(screen.getByTestId("ticker-note-copy-btn"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("ticker-note-popover")).not.toBeInTheDocument();

    await act(async () => {
      deferred.resolve(true);
      await Promise.resolve();
    });
    expect(soundSpy).not.toHaveBeenCalled();

    // Reopening shows idle Copy Note
    fireEvent.click(noteTrigger);
    expect(screen.getByTestId("ticker-note-copy-btn")).toHaveAttribute(
      "data-copied",
      "false",
    );
    expect(screen.getByTestId("ticker-note-copy-btn")).toHaveTextContent(
      "Copy Note",
    );
  });
});

// ── 4. Static Architecture & Surface Hygiene Guard ───────────────────────────

describe("TickerDeskJumpBar static surface & state hygiene guard", () => {
  it("enforces zero .al-glass, zero backdrop-blur, exported buildDeskShareUrl, and derived ticker copy state in TickerDeskJumpBar.tsx", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/TickerDeskJumpBar.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");

    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    expect(source).toContain("export function buildDeskShareUrl");
    expect(source).toContain('data-testid="jump-bar-copy-link-btn"');
    expect(source).toContain('data-testid="ticker-note-copy-btn"');
    expect(source).toContain("copiedLinkTicker === normalizedTicker");
    expect(source).toContain("copyTextToClipboard");
  });
});
