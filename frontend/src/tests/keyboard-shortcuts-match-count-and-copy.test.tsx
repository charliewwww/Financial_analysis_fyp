/**
 * 150th Vitest Suite Landmark — Cycle 169 Track 169B:
 * KeyboardShortcutsModal Live Match Counter (`shortcuts-match-count`),
 * Slash (`/`) Instant Filter Focus Hotkey & Keycap Hint (`shortcuts-slash-hint`),
 * and Filtered-Aware `buildKeyboardShortcutsMarkdown` + Smart `shortcuts-copy-btn`.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  UnifiedKeyboardShortcutsHost,
  setKeyboardShortcutsModalOpen,
} from "@/components/KeyboardShortcuts";
import {
  KeyboardShortcutsModal,
  buildKeyboardShortcutsMarkdown,
  type ShortcutMarkdownFilterOptions,
  type ShortcutScopeFilter,
} from "@/components/KeyboardShortcutsModal";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

function openShortcutsModal(): HTMLElement {
  fireEvent.keyDown(window, { key: "?", shiftKey: true });
  return screen.getByTestId("keyboard-shortcuts-modal");
}

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

beforeEach(() => {
  window.localStorage.clear();
  deskAudio.setDeskSoundEnabled(true);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── 1. Filtered-Aware buildKeyboardShortcutsMarkdown ─────────────────────────

describe("buildKeyboardShortcutsMarkdown filtered-aware formatter", () => {
  it("returns exact byte-for-byte parity when called with no args, empty options, or whitespace query with scope all", () => {
    const baseline = buildKeyboardShortcutsMarkdown();
    const emptyOpts: ShortcutMarkdownFilterOptions = {};
    const whitespaceAllOpts: ShortcutMarkdownFilterOptions = {
      query: "   \t  ",
      scope: "all",
    };

    expect(buildKeyboardShortcutsMarkdown(emptyOpts)).toBe(baseline);
    expect(buildKeyboardShortcutsMarkdown(whitespaceAllOpts)).toBe(baseline);
    expect(baseline).toContain("# MarketPulse Keyboard Shortcuts");
    expect(baseline).not.toContain("> Filtered view");
    expect(baseline).toContain("## Workspace & 30s Blitz Commands");
    expect(baseline).toContain("## Decision Desk & Private Notes");
    expect(baseline.endsWith("> Paused automatically while typing in inputs or forms.")).toBe(
      true,
    );

    // 10 Workspace + 3 Desk/Notes data rows = 13 rows total
    const dataRows = baseline
      .split("\n")
      .filter((line) => line.startsWith("| `"));
    expect(dataRows).toHaveLength(13);
  });

  it("filters Markdown strictly to Global & List scope and omits the empty Desk & Notes section", () => {
    const scope: ShortcutScopeFilter = "global";
    const md = buildKeyboardShortcutsMarkdown({ scope });

    expect(md).toContain("# MarketPulse Keyboard Shortcuts\n\n> Filtered view (5 of 13 shortcuts · Scope: Global & List)");
    expect(md).toContain("## Workspace & 30s Blitz Commands");
    expect(md).not.toContain("## Decision Desk & Private Notes");
    expect(md).toContain("`⌘K` / `Ctrl+K`");
    expect(md).toContain("`J` / `K`");
    expect(md).toContain("| `I` |");
    expect(md).toContain("| `?` |");
    expect(md).toContain("| `Esc` |");
    expect(md).not.toContain("Jump to Next Unreviewed Stock");
    expect(md).not.toContain("Save Private Ticker Note");
    expect(md.endsWith("> Paused automatically while typing in inputs or forms.")).toBe(
      true,
    );

    const dataRows = md.split("\n").filter((line) => line.startsWith("| `"));
    expect(dataRows).toHaveLength(5);
  });

  it("filters Markdown strictly to 30s Blitz scope and omits the empty Desk & Notes section", () => {
    const md = buildKeyboardShortcutsMarkdown({ scope: "blitz" });

    expect(md).toContain("# MarketPulse Keyboard Shortcuts\n\n> Filtered view (5 of 13 shortcuts · Scope: 30s Blitz)");
    expect(md).toContain("## Workspace & 30s Blitz Commands");
    expect(md).not.toContain("## Decision Desk & Private Notes");
    expect(md).toContain("| `R` | Mark Reviewed (HKT Sync) & Advance |");
    expect(md).toContain("| `U` | Jump to Next Unreviewed Stock |");
    expect(md).toContain("| `P` | Pin / Unpin Stock Inside 30s Blitz |");
    expect(md).toContain("| `B` | Open Anti-FOMO Buy Check Inside 30s Blitz |");
    expect(md).toContain("| `←` / `→` | Step Previous / Next Covered Stock |");
    expect(md).not.toContain("Move Down / Up");

    const dataRows = md.split("\n").filter((line) => line.startsWith("| `"));
    expect(dataRows).toHaveLength(5);
  });

  it("filters Markdown strictly to Desk & Notes scope and omits the empty Workspace section", () => {
    const md = buildKeyboardShortcutsMarkdown({ scope: "desk" });

    expect(md).toContain("# MarketPulse Keyboard Shortcuts\n\n> Filtered view (3 of 13 shortcuts · Scope: Desk & Notes)");
    expect(md).not.toContain("## Workspace & 30s Blitz Commands");
    expect(md).toContain("## Decision Desk & Private Notes");
    expect(md).toContain("| `B` | Anti-FOMO Buy Reality Check | /tickers Desk |");
    expect(md).toContain("| `P` | Jump to Trade Discipline Planner | /tickers Desk |");
    expect(md).toContain("| `⌘+↵` / `Ctrl+↵` | Save Private Ticker Note | Notes & Modals |");
    expect(md.endsWith("> Paused automatically while typing in inputs or forms.")).toBe(
      true,
    );

    const dataRows = md.split("\n").filter((line) => line.startsWith("| `"));
    expect(dataRows).toHaveLength(3);
  });

  it("filters Markdown by free-text query across both sections with trimmed query metadata", () => {
    const md = buildKeyboardShortcutsMarkdown({ query: "  buy  " });

    expect(md).toContain('# MarketPulse Keyboard Shortcuts\n\n> Filtered view (2 of 13 shortcuts · Query: "buy")');
    expect(md).not.toContain("· Scope:");
    expect(md).toContain("## Workspace & 30s Blitz Commands");
    expect(md).toContain("## Decision Desk & Private Notes");
    expect(md).toContain("Open Anti-FOMO Buy Check Inside 30s Blitz");
    expect(md).toContain("Anti-FOMO Buy Reality Check");

    const dataRows = md.split("\n").filter((line) => line.startsWith("| `"));
    expect(dataRows).toHaveLength(2);
  });

  it("composes scope + query filtering cleanly and omits both table sections on zero matches", () => {
    const blitzBuy = buildKeyboardShortcutsMarkdown({
      scope: "blitz",
      query: "buy",
    });
    expect(blitzBuy).toContain(
      '# MarketPulse Keyboard Shortcuts\n\n> Filtered view (1 of 13 shortcuts · Scope: 30s Blitz · Query: "buy")',
    );
    expect(blitzBuy).toContain("## Workspace & 30s Blitz Commands");
    expect(blitzBuy).not.toContain("## Decision Desk & Private Notes");
    expect(blitzBuy.split("\n").filter((line) => line.startsWith("| `"))).toHaveLength(1);

    const zeroMatch = buildKeyboardShortcutsMarkdown({
      scope: "desk",
      query: "nonexistent-hotkey",
    });
    expect(zeroMatch).toContain(
      '# MarketPulse Keyboard Shortcuts\n\n> Filtered view (0 of 13 shortcuts · Scope: Desk & Notes · Query: "nonexistent-hotkey")',
    );
    expect(zeroMatch).not.toContain("## Workspace & 30s Blitz Commands");
    expect(zeroMatch).not.toContain("## Decision Desk & Private Notes");
    expect(zeroMatch.endsWith("> Paused automatically while typing in inputs or forms.")).toBe(
      true,
    );
  });
});

// ── 2. Live Match Counter Pill (`shortcuts-match-count`) ─────────────────────

describe("KeyboardShortcutsModal live match counter pill", () => {
  it("renders shortcuts-match-count unfiltered inside shortcuts-scope-filter with aria-live, neutral slate styling, and exact scope button labels", () => {
    render(<KeyboardShortcutsModal />);
    const modal = openShortcutsModal();
    const scopeGroup = within(modal).getByTestId("shortcuts-scope-filter");
    const counter = within(scopeGroup).getByTestId("shortcuts-match-count");

    expect(counter).toHaveTextContent("13 shortcuts");
    expect(counter).toHaveAttribute("aria-live", "polite");
    expect(counter).toHaveAttribute("data-filtered", "false");
    expect(counter).toHaveClass("ml-auto", "min-w-0", "max-w-full");
    expect(counter.className).toContain("border-slate-200");
    expect(counter.className).toContain("bg-slate-50");
    expect(counter.className).toContain("text-[var(--al-on-surface-muted)]");
    expect(counter.className).toContain("dark:border-slate-700");
    expect(counter.className).toContain("dark:bg-[#1e293b]");

    // Existing scope filter button labels remain untouched
    expect(within(scopeGroup).getByTestId("shortcuts-scope-all")).toHaveTextContent("All");
    expect(within(scopeGroup).getByTestId("shortcuts-scope-global")).toHaveTextContent(
      "Global & List",
    );
    expect(within(scopeGroup).getByTestId("shortcuts-scope-blitz")).toHaveTextContent(
      "30s Blitz",
    );
    expect(within(scopeGroup).getByTestId("shortcuts-scope-desk")).toHaveTextContent(
      "Desk & Notes",
    );
  });

  it("updates shortcuts-match-count live across scope filters with brushed-gold Light/Dark surface", () => {
    render(<KeyboardShortcutsModal />);
    const modal = openShortcutsModal();
    const counter = within(modal).getByTestId("shortcuts-match-count");

    fireEvent.click(within(modal).getByTestId("shortcuts-scope-global"));
    expect(counter).toHaveTextContent("Showing 5 of 13");
    expect(counter).toHaveAttribute("data-filtered", "true");
    expect(counter.className).toContain("border-[var(--al-gold)]");
    expect(counter.className).toContain("bg-[#fef9eb]");
    expect(counter.className).toContain("text-[#7c5a00]");
    expect(counter.className).toContain("dark:bg-[#241d0c]");
    expect(counter.className).toContain("dark:text-[#f5d57a]");

    fireEvent.click(within(modal).getByTestId("shortcuts-scope-blitz"));
    expect(counter).toHaveTextContent("Showing 5 of 13");
    expect(counter).toHaveAttribute("data-filtered", "true");

    fireEvent.click(within(modal).getByTestId("shortcuts-scope-desk"));
    expect(counter).toHaveTextContent("Showing 3 of 13");
    expect(counter).toHaveAttribute("data-filtered", "true");

    fireEvent.click(within(modal).getByTestId("shortcuts-scope-all"));
    expect(counter).toHaveTextContent("13 shortcuts");
    expect(counter).toHaveAttribute("data-filtered", "false");
    expect(counter.className).not.toContain("bg-[#fef9eb]");
  });

  it("updates shortcuts-match-count live on search queries and switches to rose-tinted styling on zero matches", () => {
    render(<KeyboardShortcutsModal />);
    const modal = openShortcutsModal();
    const input = within(modal).getByTestId("shortcuts-filter-input");
    const counter = within(modal).getByTestId("shortcuts-match-count");

    // Whitespace-only query remains unfiltered
    fireEvent.change(input, { target: { value: "   " } });
    expect(counter).toHaveTextContent("13 shortcuts");
    expect(counter).toHaveAttribute("data-filtered", "false");

    // Positive match query -> brushed-gold filtered pill
    fireEvent.change(input, { target: { value: "unreviewed" } });
    expect(counter).toHaveTextContent("Showing 1 of 13");
    expect(counter).toHaveAttribute("data-filtered", "true");
    expect(counter.className).toContain("border-[var(--al-gold)]");
    expect(counter.className).toContain("bg-[#fef9eb]");

    // Zero matches -> rose-tinted neutral pill
    fireEvent.change(input, { target: { value: "zzz-no-match" } });
    expect(counter).toHaveTextContent("Showing 0 of 13");
    expect(counter).toHaveAttribute("data-filtered", "true");
    expect(counter.className).toContain("border-rose-300");
    expect(counter.className).toContain("bg-rose-50");
    expect(counter.className).toContain("text-rose-700");
    expect(counter.className).toContain("dark:border-rose-500/40");
    expect(counter.className).toContain("dark:bg-[#2b141a]");
    expect(counter.className).toContain("dark:text-rose-300");
    expect(counter.className).not.toContain("bg-[#fef9eb]");
  });

  it("resets shortcuts-match-count back to 13 shortcuts via Reset filter, inline clear button, Escape, and reopen", () => {
    render(<KeyboardShortcutsModal />);
    const modal = openShortcutsModal();
    const input = within(modal).getByTestId("shortcuts-filter-input");
    const counter = within(modal).getByTestId("shortcuts-match-count");

    // 1. Empty-state Reset filter resets both scope and query
    fireEvent.click(within(modal).getByTestId("shortcuts-scope-blitz"));
    fireEvent.change(input, { target: { value: "/tickers" } });
    expect(counter).toHaveTextContent("Showing 0 of 13");

    fireEvent.click(within(modal).getByTestId("shortcuts-filter-reset"));
    expect(counter).toHaveTextContent("13 shortcuts");
    expect(counter).toHaveAttribute("data-filtered", "false");

    // 2. Inline clear button resets query back to 13 shortcuts
    fireEvent.change(input, { target: { value: "buy" } });
    expect(counter).toHaveTextContent("Showing 2 of 13");
    fireEvent.click(within(modal).getByTestId("shortcuts-filter-clear"));
    expect(counter).toHaveTextContent("13 shortcuts");
    expect(counter).toHaveAttribute("data-filtered", "false");

    // 3. Escape clears query and resets counter, closing + reopening resets scope
    fireEvent.click(within(modal).getByTestId("shortcuts-scope-desk"));
    fireEvent.change(input, { target: { value: "note" } });
    expect(counter).toHaveTextContent("Showing 1 of 13");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(counter).toHaveTextContent("Showing 3 of 13");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("keyboard-shortcuts-modal")).not.toBeInTheDocument();

    const reopened = openShortcutsModal();
    const reopenedCounter = within(reopened).getByTestId("shortcuts-match-count");
    expect(reopenedCounter).toHaveTextContent("13 shortcuts");
    expect(reopenedCounter).toHaveAttribute("data-filtered", "false");
  });
});

// ── 3. Slash (`/`) Instant Filter Focus & Keycap Hint ────────────────────────

describe("KeyboardShortcutsModal slash (/) filter focus hotkey & keycap hint", () => {
  it("focuses shortcuts-filter-input, selects existing text, prevents default, and plays tick audio when pressing /", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(<KeyboardShortcutsModal />);
    const modal = openShortcutsModal();
    const input = within(modal).getByTestId(
      "shortcuts-filter-input",
    ) as HTMLInputElement;
    const closeBtn = within(modal).getByRole("button", {
      name: "Close keyboard shortcuts",
    });

    closeBtn.focus();
    expect(document.activeElement).toBe(closeBtn);
    soundSpy.mockClear();

    const slashEvent = new KeyboardEvent("keydown", {
      key: "/",
      bubbles: true,
      cancelable: true,
    });
    const dispatchResult = window.dispatchEvent(slashEvent);

    expect(dispatchResult).toBe(false);
    expect(slashEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(input);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Populate query, move focus to a scope pill, press / again -> refocuses & selects text
    fireEvent.change(input, { target: { value: "buy" } });
    const blitzBtn = within(modal).getByTestId("shortcuts-scope-blitz");
    blitzBtn.focus();
    expect(document.activeElement).toBe(blitzBtn);

    const selectSpy = vi.spyOn(input, "select");
    soundSpy.mockClear();
    fireEvent.keyDown(window, { key: "/" });

    expect(document.activeElement).toBe(input);
    expect(selectSpy).toHaveBeenCalledTimes(1);
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(3);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("ignores / when modal is closed, when modifier keys are held, or when focus is already inside an editable element", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <>
        <textarea data-testid="external-notes-input" />
        <KeyboardShortcutsModal />
      </>,
    );

    // 1. Modal closed -> / does nothing
    const closedEvent = new KeyboardEvent("keydown", {
      key: "/",
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(closedEvent);
    expect(closedEvent.defaultPrevented).toBe(false);
    expect(soundSpy).not.toHaveBeenCalled();

    // 2. Open modal -> modifiers (ctrl/meta/alt/isComposing) are ignored
    const modal = openShortcutsModal();
    const input = within(modal).getByTestId("shortcuts-filter-input");
    const closeBtn = within(modal).getByRole("button", {
      name: "Close keyboard shortcuts",
    });
    closeBtn.focus();
    soundSpy.mockClear();

    for (const modifierInit of [
      { ctrlKey: true },
      { metaKey: true },
      { altKey: true },
      { isComposing: true },
    ]) {
      const modEvent = new KeyboardEvent("keydown", {
        key: "/",
        bubbles: true,
        cancelable: true,
        ...modifierInit,
      });
      window.dispatchEvent(modEvent);
      expect(modEvent.defaultPrevented).toBe(false);
      expect(document.activeElement).toBe(closeBtn);
    }
    expect(soundSpy).not.toHaveBeenCalled();

    // 3. Focus already inside shortcuts-filter-input -> / passes through natively (e.g. typing "/tickers")
    input.focus();
    const insideInputEvent = new KeyboardEvent("keydown", {
      key: "/",
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(insideInputEvent);
    expect(insideInputEvent.defaultPrevented).toBe(false);
    expect(soundSpy).not.toHaveBeenCalled();

    // 4. Focus inside an external textarea -> / passes through natively
    const externalTextarea = screen.getByTestId("external-notes-input");
    externalTextarea.focus();
    const textareaEvent = new KeyboardEvent("keydown", {
      key: "/",
      bubbles: true,
      cancelable: true,
    });
    externalTextarea.dispatchEvent(textareaEvent);
    expect(textareaEvent.defaultPrevented).toBe(false);
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("renders pointer-events-none shortcuts-slash-hint when empty and swaps cleanly with shortcuts-filter-clear while keeping pr-8", () => {
    render(<KeyboardShortcutsModal />);
    const modal = openShortcutsModal();
    const input = within(modal).getByTestId("shortcuts-filter-input");

    // Empty state: input has pr-8, slash hint shown, clear button hidden
    expect(input).toHaveClass("pr-8");
    const slashHint = within(modal).getByTestId("shortcuts-slash-hint");
    expect(slashHint.tagName).toBe("KBD");
    expect(slashHint).toHaveTextContent("/");
    expect(slashHint).toHaveAttribute("aria-hidden", "true");
    expect(slashHint).toHaveClass("pointer-events-none");
    expect(within(modal).queryByTestId("shortcuts-filter-clear")).not.toBeInTheDocument();

    // Typing swaps slash hint out for clear button while preserving pr-8
    fireEvent.change(input, { target: { value: "/tickers" } });
    expect(input).toHaveClass("pr-8");
    expect(within(modal).queryByTestId("shortcuts-slash-hint")).not.toBeInTheDocument();
    const clearBtn = within(modal).getByTestId("shortcuts-filter-clear");
    expect(clearBtn).toBeInTheDocument();

    // Clearing restores slash hint and keeps pr-8
    fireEvent.click(clearBtn);
    expect(input).toHaveClass("pr-8");
    expect(within(modal).getByTestId("shortcuts-slash-hint")).toBeInTheDocument();
    expect(within(modal).queryByTestId("shortcuts-filter-clear")).not.toBeInTheDocument();
  });

  it("preserves layered Escape clearing and ? toggling seamlessly alongside the / hotkey", () => {
    render(<KeyboardShortcutsModal />);
    const modal = openShortcutsModal();
    const input = within(modal).getByTestId("shortcuts-filter-input");
    const closeBtn = within(modal).getByRole("button", {
      name: "Close keyboard shortcuts",
    });

    closeBtn.focus();
    fireEvent.keyDown(window, { key: "/" });
    expect(document.activeElement).toBe(input);

    fireEvent.change(input, { target: { value: "blitz" } });
    expect(within(modal).queryByTestId("shortcuts-slash-hint")).not.toBeInTheDocument();

    // 1st Escape clears query without closing modal and restores slash hint
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.getByTestId("keyboard-shortcuts-modal")).toBeInTheDocument();
    expect(input).toHaveValue("");
    expect(within(modal).getByTestId("shortcuts-slash-hint")).toBeInTheDocument();

    // 2nd Escape closes modal
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByTestId("keyboard-shortcuts-modal")).not.toBeInTheDocument();
  });
});

// ── 4. Filtered-Aware shortcuts-copy-btn & Solid Architecture Guards ─────────

describe("KeyboardShortcutsModal filtered-aware copy button & architecture guards", () => {
  it("copies full cheat-sheet when unfiltered and filtered Markdown with dynamic Copy Filtered (N) label when filtered", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(<KeyboardShortcutsModal />);
    const modal = openShortcutsModal();
    const copyBtn = within(modal).getByTestId("shortcuts-copy-btn");

    // 1. Unfiltered -> "Copy Cheat-Sheet" copies full Markdown
    expect(copyBtn).toBeEnabled();
    expect(copyBtn.textContent).toBe("Copy Cheat-Sheet");
    expect(copyBtn.textContent).not.toContain("✓");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenLastCalledWith(buildKeyboardShortcutsMarkdown());
    expect(copyBtn.textContent).toBe("Copied");
    expect(copyBtn.textContent).not.toContain("✓");

    // 2. Scope filter "30s Blitz" -> "Copy Filtered (5)" copies scoped Markdown
    fireEvent.click(within(modal).getByTestId("shortcuts-scope-blitz"));
    expect(copyBtn).toBeEnabled();
    expect(copyBtn.textContent).toBe("Copy Filtered (5)");

    soundSpy.mockClear();
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenLastCalledWith(
      buildKeyboardShortcutsMarkdown({ query: "", scope: "blitz" }),
    );
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(copyBtn.textContent).toBe("Copied");
    expect(copyBtn.textContent).not.toContain("✓");

    // 3. Combined scope "30s Blitz" + query "buy" -> "Copy Filtered (1)"
    fireEvent.change(within(modal).getByTestId("shortcuts-filter-input"), {
      target: { value: "buy" },
    });
    expect(copyBtn.textContent).toBe("Copy Filtered (1)");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenLastCalledWith(
      buildKeyboardShortcutsMarkdown({ query: "buy", scope: "blitz" }),
    );
    expect(copyBtn.textContent).toBe("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
  });

  it("disables shortcuts-copy-btn with clear muted styling when 0 matches exist and re-enables on reset", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(<KeyboardShortcutsModal />);
    const modal = openShortcutsModal();
    const input = within(modal).getByTestId("shortcuts-filter-input");
    const copyBtn = within(modal).getByTestId("shortcuts-copy-btn");

    fireEvent.change(input, { target: { value: "zzz-impossible" } });

    expect(copyBtn).toBeDisabled();
    expect(copyBtn.textContent).toBe("Copy Filtered (0)");
    expect(copyBtn.className).toContain("cursor-not-allowed");
    expect(copyBtn.className).toContain("bg-slate-100");
    expect(copyBtn.className).toContain("text-slate-400");
    expect(copyBtn.className).toContain("dark:text-slate-500");

    soundSpy.mockClear();
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).not.toHaveBeenCalled();
    expect(soundSpy).not.toHaveBeenCalled();

    // Resetting filter re-enables the copy button cleanly
    fireEvent.click(within(modal).getByTestId("shortcuts-filter-reset"));
    expect(copyBtn).toBeEnabled();
    expect(copyBtn.textContent).toBe("Copy Cheat-Sheet");
  });

  it("clears Copied feedback immediately when scopeFilter or filterQuery changes and guards against stale async clipboard resolves", async () => {
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(<KeyboardShortcutsModal />);
    const modal = openShortcutsModal();
    const input = within(modal).getByTestId("shortcuts-filter-input");
    const copyBtn = within(modal).getByTestId("shortcuts-copy-btn");

    // 1. Copy unfiltered -> change scope -> Copied clears immediately + timer cancelled
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn.textContent).toBe("Copied");

    clearTimeoutSpy.mockClear();
    fireEvent.click(within(modal).getByTestId("shortcuts-scope-desk"));
    expect(copyBtn.textContent).toBe("Copy Filtered (3)");
    expect(clearTimeoutSpy).toHaveBeenCalled();

    // 2. Copy filtered -> change query -> Copied clears immediately
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn.textContent).toBe("Copied");

    fireEvent.change(input, { target: { value: "note" } });
    expect(copyBtn.textContent).toBe("Copy Filtered (1)");

    // 3. Stale in-flight clipboard Promise cannot resurrect "Copied" after a filter change
    let resolveDeferred: ((ok: boolean) => void) | null = null;
    copySpy.mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          resolveDeferred = resolve;
        }),
    );

    fireEvent.click(copyBtn);
    fireEvent.change(input, { target: { value: "buy" } });
    expect(copyBtn.textContent).toBe("Copy Filtered (1)");

    await act(async () => {
      resolveDeferred?.(true);
      await Promise.resolve();
    });
    expect(copyBtn.textContent).toBe("Copy Filtered (1)");
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero duplicate checkmarks, and zero setState-in-useEffect in KeyboardShortcutsModal", async () => {
    const componentPath = path.resolve(
      __dirname,
      "../components/KeyboardShortcutsModal.tsx",
    );
    const rawSource = fs.readFileSync(componentPath, "utf8");
    const codeOnly = stripTsxComments(rawSource);

    expect(codeOnly).not.toMatch(/\bal-glass\b/);
    expect(codeOnly).not.toMatch(/\bbackdrop-blur\b/i);
    expect(rawSource).not.toContain("✓");

    // Confirm no useEffect calls setCopied/setFilterQuery/setScopeFilter directly
    const effectBlocks = codeOnly.match(/React\.useEffect\(\(\)\s*=>\s*\{[\s\S]*?\},\s*\[[^\]]*\]\);/g) ?? [];
    expect(effectBlocks.length).toBeGreaterThan(0);
    for (const block of effectBlocks) {
      expect(block).not.toContain("setCopied(");
      expect(block).not.toContain("setFilterQuery(");
      expect(block).not.toContain("setScopeFilter(");
    }

    // Verify rendered DOM across default, filtered, copied, and zero-match states
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    render(<KeyboardShortcutsModal />);
    const modal = openShortcutsModal();
    const portalRoot = modal.parentElement!;

    const assertCleanDom = () => {
      expect(portalRoot.querySelector(".al-glass")).toBeNull();
      const allNodes = [portalRoot, ...Array.from(portalRoot.querySelectorAll("*"))];
      for (const node of allNodes) {
        const cls = node.getAttribute("class") ?? "";
        expect(cls).not.toMatch(/\bal-glass\b/);
        expect(cls).not.toMatch(/\bbackdrop-blur/i);
      }
      for (const btn of within(modal).getAllByRole("button")) {
        expect(btn.textContent ?? "").not.toContain("✓");
      }
    };

    assertCleanDom();

    fireEvent.click(within(modal).getByTestId("shortcuts-scope-blitz"));
    assertCleanDom();

    await act(async () => {
      fireEvent.click(within(modal).getByTestId("shortcuts-copy-btn"));
      await Promise.resolve();
    });
    assertCleanDom();

    fireEvent.change(within(modal).getByTestId("shortcuts-filter-input"), {
      target: { value: "zzz" },
    });
    assertCleanDom();
  });
});

// ── 5. Live-Host Parity (`UnifiedKeyboardShortcutsHost` in KeyboardShortcuts.tsx) ─

describe("UnifiedKeyboardShortcutsHost live-host parity", () => {
  afterEach(() => {
    act(() => {
      setKeyboardShortcutsModalOpen(false);
    });
  });

  it("renders shortcuts-match-count (20 shortcuts), shortcuts-slash-hint (/), and Copy Cheat-Sheet when opened via ?", () => {
    render(<UnifiedKeyboardShortcutsHost />);
    const modal = openShortcutsModal();

    const scopeGroup = within(modal).getByTestId("shortcuts-scope-filter");
    const counter = within(scopeGroup).getByTestId("shortcuts-match-count");
    expect(counter).toHaveTextContent("20 shortcuts");
    expect(counter).toHaveAttribute("aria-live", "polite");
    expect(counter).toHaveAttribute("data-filtered", "false");
    expect(counter).toHaveClass("ml-auto", "min-w-0", "max-w-full");
    expect(counter.className).toContain("border-slate-200");
    expect(counter.className).toContain("bg-slate-50");
    expect(counter.className).toContain("dark:border-slate-700");
    expect(counter.className).toContain("dark:bg-[#1e293b]");

    const slashHint = within(modal).getByTestId("shortcuts-slash-hint");
    expect(slashHint.tagName).toBe("KBD");
    expect(slashHint).toHaveTextContent("/");
    expect(slashHint).toHaveAttribute("aria-hidden", "true");
    expect(slashHint).toHaveClass("pointer-events-none");
    expect(within(modal).queryByTestId("shortcuts-filter-clear")).not.toBeInTheDocument();

    const copyBtn = within(modal).getByTestId("shortcuts-copy-btn");
    expect(copyBtn).toBeEnabled();
    expect(copyBtn.textContent).toBe("Copy Cheat-Sheet");
    expect(copyBtn.textContent).not.toContain("✓");

    // Solid-surface architecture guard (zero .al-glass / backdrop-blur)
    const portalRoot = modal.parentElement!;
    expect(portalRoot.querySelector(".al-glass")).toBeNull();
    expect(modal.className).not.toMatch(/\bbackdrop-blur/i);
    expect(screen.getByTestId("keyboard-shortcuts-backdrop").className).not.toMatch(
      /\bbackdrop-blur/i,
    );
  });

  it("focuses shortcuts-filter-input & plays tick on / and swaps shortcuts-slash-hint to shortcuts-filter-clear on input", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(<UnifiedKeyboardShortcutsHost />);
    const modal = openShortcutsModal();
    const input = within(modal).getByTestId(
      "shortcuts-filter-input",
    ) as HTMLInputElement;
    const closeBtn = within(modal).getByRole("button", {
      name: "Close keyboard shortcuts",
    });

    closeBtn.focus();
    expect(document.activeElement).toBe(closeBtn);
    soundSpy.mockClear();

    const slashEvent = new KeyboardEvent("keydown", {
      key: "/",
      bubbles: true,
      cancelable: true,
    });
    const dispatchResult = window.dispatchEvent(slashEvent);
    expect(dispatchResult).toBe(false);
    expect(slashEvent.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(input);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Typing swaps slash hint to inline clear button
    fireEvent.change(input, { target: { value: "blitz" } });
    expect(within(modal).queryByTestId("shortcuts-slash-hint")).not.toBeInTheDocument();
    const clearBtn = within(modal).getByTestId("shortcuts-filter-clear");
    expect(clearBtn).toBeInTheDocument();

    // Pressing / again while focused elsewhere refocuses and selects non-empty text
    const blitzBtn = within(modal).getByTestId("shortcuts-scope-blitz");
    blitzBtn.focus();
    const selectSpy = vi.spyOn(input, "select");
    soundSpy.mockClear();
    fireEvent.keyDown(window, { key: "/" });
    expect(document.activeElement).toBe(input);
    expect(selectSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Clicking clear restores slash hint and keeps focus on filter input
    fireEvent.click(clearBtn);
    expect(input).toHaveValue("");
    expect(document.activeElement).toBe(input);
    expect(within(modal).getByTestId("shortcuts-slash-hint")).toBeInTheDocument();
    expect(within(modal).queryByTestId("shortcuts-filter-clear")).not.toBeInTheDocument();
  });

  it("updates shortcuts-match-count to Showing 5 of 20 (brushed-gold) & Copy Filtered (5) on 30s Blitz, copying ONLY filtered Markdown with emerald Copied & single SVG check", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(<UnifiedKeyboardShortcutsHost />);
    const modal = openShortcutsModal();
    const counter = within(modal).getByTestId("shortcuts-match-count");
    const copyBtn = within(modal).getByTestId("shortcuts-copy-btn");

    fireEvent.click(within(modal).getByTestId("shortcuts-scope-blitz"));

    expect(counter).toHaveTextContent("Showing 5 of 20");
    expect(counter).toHaveAttribute("data-filtered", "true");
    expect(counter.className).toContain("border-[var(--al-gold)]");
    expect(counter.className).toContain("bg-[#fef9eb]");
    expect(counter.className).toContain("text-[#7c5a00]");
    expect(counter.className).toContain("dark:bg-[#241d0c]");
    expect(counter.className).toContain("dark:text-[#f5d57a]");

    expect(copyBtn).toBeEnabled();
    expect(copyBtn.textContent).toBe("Copy Filtered (5)");

    soundSpy.mockClear();
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMd = String(copySpy.mock.calls[0]?.[0] ?? "");
    expect(copiedMd).toContain(
      "> Filtered view (5 of 20 shortcuts · Scope: 30s Blitz)",
    );
    expect(copiedMd).toContain("## Workspace & 60s Blitz Commands");
    expect(copiedMd).toContain("Jump to Next Unreviewed Stock");
    expect(copiedMd).toContain("Mark Reviewed (HKT Sync) & Advance");
    expect(copiedMd).not.toContain("## Decision Desk & Private Notes");
    expect(copiedMd).not.toContain("## Quick Navigation Chords (G then key)");
    expect(copiedMd).not.toContain("Move Down / Up");

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(copyBtn.textContent).toBe("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("text-emerald-700");
    expect(copyBtn.className).toContain("dark:bg-[#0f2922]");
    expect(copyBtn.className).toContain("dark:text-emerald-300");

    // Changing scope clears Copied synchronously back to unfiltered label
    fireEvent.click(within(modal).getByTestId("shortcuts-scope-all"));
    expect(copyBtn.textContent).toBe("Copy Cheat-Sheet");
    expect(counter).toHaveTextContent("20 shortcuts");
  });

  it("shows Showing 0 of 20, disables shortcuts-copy-btn on non-matching query (zzzz), and resets cleanly via shortcuts-filter-reset", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(<UnifiedKeyboardShortcutsHost />);
    const modal = openShortcutsModal();
    const input = within(modal).getByTestId("shortcuts-filter-input");
    const counter = within(modal).getByTestId("shortcuts-match-count");
    const copyBtn = within(modal).getByTestId("shortcuts-copy-btn");

    fireEvent.change(input, { target: { value: "zzzz" } });

    expect(counter).toHaveTextContent("Showing 0 of 20");
    expect(counter).toHaveAttribute("data-filtered", "true");
    expect(counter.className).toContain("border-rose-300");
    expect(counter.className).toContain("bg-rose-50");
    expect(counter.className).toContain("text-rose-700");
    expect(counter.className).toContain("dark:border-rose-500/40");
    expect(counter.className).toContain("dark:bg-[#2b141a]");
    expect(counter.className).toContain("dark:text-rose-300");

    expect(copyBtn).toBeDisabled();
    expect(copyBtn.textContent).toBe("Copy Filtered (0)");
    expect(copyBtn.className).toContain("cursor-not-allowed");
    expect(copyBtn.className).toContain("opacity-50");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).not.toHaveBeenCalled();

    // Reset via empty-state reset button restores unfiltered 20 shortcuts & enabled Copy Cheat-Sheet
    fireEvent.click(within(modal).getByTestId("shortcuts-filter-reset"));
    expect(input).toHaveValue("");
    expect(document.activeElement).toBe(input);
    expect(counter).toHaveTextContent("20 shortcuts");
    expect(counter).toHaveAttribute("data-filtered", "false");
    expect(copyBtn).toBeEnabled();
    expect(copyBtn.textContent).toBe("Copy Cheat-Sheet");
    expect(within(modal).getByTestId("shortcuts-slash-hint")).toBeInTheDocument();
  });
});
