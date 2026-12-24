"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, Copy, Keyboard, Search, X } from "lucide-react";

import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

export const OPEN_SHORTCUTS_EVENT = "marketpulse:open-shortcuts";

export function openKeyboardShortcutsModal(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_SHORTCUTS_EVENT));
  }
}

export interface KeyboardShortcutsModalProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

interface ShortcutEntry {
  id: string;
  keys: readonly string[];
  separator?: "/";
  title: string;
  detail: string;
  scope:
    | "Global"
    | "/ · /list · /signals"
    | "30s Blitz · HKT"
    | "30s Drawer"
    | "/tickers Desk"
    | "Notes & Modals";
  accent?: boolean;
}

export type ShortcutScopeFilter = "all" | "global" | "blitz" | "desk";

export interface ShortcutMarkdownFilterOptions {
  query?: string;
  scope?: ShortcutScopeFilter;
}

interface ScopeFilterOption {
  id: ShortcutScopeFilter;
  label: string;
}

const SCOPE_FILTER_OPTIONS: readonly ScopeFilterOption[] = [
  { id: "all", label: "All" },
  { id: "global", label: "Global & List" },
  { id: "blitz", label: "30s Blitz" },
  { id: "desk", label: "Desk & Notes" },
] as const;

function matchesShortcutScope(
  entry: ShortcutEntry,
  scopeFilter: ShortcutScopeFilter,
): boolean {
  switch (scopeFilter) {
    case "all":
      return true;
    case "global":
      return entry.scope === "Global" || entry.scope === "/ · /list · /signals";
    case "blitz":
      return entry.scope === "30s Blitz · HKT" || entry.scope === "30s Drawer";
    case "desk":
      return entry.scope === "/tickers Desk" || entry.scope === "Notes & Modals";
  }
}

const SHORTCUT_ENTRIES: readonly ShortcutEntry[] = [
  {
    id: "command-palette",
    keys: ["⌘K", "Ctrl+K"],
    separator: "/",
    title: "Bilingual Ticker, Pair Compare & Workflow Palette",
    detail:
      "Search US/HKEX tickers (NVDA, 騰訊, 0700.HK), pairs (NVDA vs 0700.HK · NVDA vs MSFT), YOUR NOTES (筆記), PINNED IDEAS (書籤), YOUR ARMED ALERTS (止損/提醒), and Guided Demo",
    scope: "Global",
    accent: true,
  },
  {
    id: "signals-step",
    keys: ["J", "K"],
    separator: "/",
    title: "Move Down / Up",
    detail:
      "Step down / up rows in Library (/signals) & Watchlist (/list), plus Commute Brief (/)",
    scope: "/ · /list · /signals",
  },
  {
    id: "signals-inspect",
    keys: ["I"],
    title: "30s Instant Thesis Pulse Drawer (Blitz)",
    detail:
      "Open Quick-Inspect (/signals) or 30s Instant Brief (/list) & Commute Brief (/) in Blitz mode",
    scope: "/ · /list · /signals",
  },
  {
    id: "commute-blitz-review",
    keys: ["R"],
    title: "Mark Reviewed (HKT Sync) & Advance",
    detail:
      "Mark stock reviewed & auto-advance inside 30s Instant Brief (Commute Blitz) · HKT daily sync",
    scope: "30s Blitz · HKT",
  },
  {
    id: "commute-blitz-next-unreviewed",
    keys: ["U"],
    title: "Jump to Next Unreviewed Stock",
    detail:
      "Skip already-reviewed stocks and jump straight to the next unreviewed ticker inside the 30s Instant Brief drawer",
    scope: "30s Blitz · HKT",
    accent: true,
  },
  {
    id: "commute-blitz-pin",
    keys: ["P"],
    title: "Pin / Unpin Stock Inside 30s Blitz",
    detail:
      "Toggle ★ Pin on the active ticker inside the 30s Instant Brief drawer without leaving your queue",
    scope: "30s Drawer",
  },
  {
    id: "commute-blitz-buy-check",
    keys: ["B"],
    title: "Open Anti-FOMO Buy Check Inside 30s Blitz",
    detail:
      "Launch the 5-check Buy Reality Check modal directly for the active stock inside the 30s Instant Brief drawer",
    scope: "30s Drawer",
    accent: true,
  },
  {
    id: "drawer-step",
    keys: ["←", "→"],
    separator: "/",
    title: "Step Previous / Next Covered Stock",
    detail: "Step Prev / Next stock inside 30s Instant Brief & Quick-Inspect Drawers",
    scope: "30s Drawer",
  },
  {
    id: "toggle-cheatsheet",
    keys: ["?"],
    title: "Keyboard Shortcuts Cheat-Sheet",
    detail: "Toggle this Keyboard Shortcuts guide & cheat-sheet",
    scope: "Global",
    accent: true,
  },
  {
    id: "escape-dismiss",
    keys: ["Esc"],
    title: "Close Active Drawer, Modal, or Popover",
    detail:
      "Closes inline note/alert editors first before closing parent drawer or modal, or clears keyboard focus, popover, or compare picks",
    scope: "Global",
  },
] as const;

const DESK_AND_NOTES_SHORTCUT_ENTRIES: readonly ShortcutEntry[] = [
  {
    id: "desk-buy-reality-check",
    keys: ["B"],
    title: "Anti-FOMO Buy Reality Check",
    detail:
      'Open 5-check "Should I Buy Now?" gate & pullback limit presets on /tickers',
    scope: "/tickers Desk",
    accent: true,
  },
  {
    id: "desk-trade-discipline-planner",
    keys: ["P"],
    title: "Jump to Trade Discipline Planner",
    detail:
      "Smooth-scroll straight to Position Sizing, 3-Tranche Entry & HKEX Fee Reality",
    scope: "/tickers Desk",
  },
  {
    id: "notes-save-private-note",
    keys: ["⌘+↵", "Ctrl+↵"],
    separator: "/",
    title: "Save Private Ticker Note",
    detail:
      "Save thesis reminder inside Decision Desk Jump Bar or 30s Blitz note editor",
    scope: "Notes & Modals",
  },
] as const;

const TOTAL_SHORTCUT_COUNT =
  SHORTCUT_ENTRIES.length + DESK_AND_NOTES_SHORTCUT_ENTRIES.length;

const COPY_FEEDBACK_MS = 1800;

function escapeMarkdownTableCell(text: string): string {
  return text.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

function formatShortcutKeysMarkdown(entry: ShortcutEntry): string {
  const sep = entry.separator ? ` ${entry.separator} ` : " ";
  return entry.keys.map((keyLabel) => `\`${keyLabel}\``).join(sep);
}

/**
 * Pure deterministic formatter for workspace, 30s Blitz, Decision Desk,
 * and private notes keyboard shortcuts as a Markdown cheat-sheet table.
 * When `options` is omitted or unfiltered, emits the exact full cheat-sheet.
 */
export function buildKeyboardShortcutsMarkdown(
  options?: ShortcutMarkdownFilterOptions,
): string {
  const scope: ShortcutScopeFilter = options?.scope ?? "all";
  const trimmedQuery = options?.query?.trim() ?? "";
  const isFiltered = trimmedQuery.length > 0 || scope !== "all";

  const workspaceEntries = isFiltered
    ? SHORTCUT_ENTRIES.filter(
        (entry) =>
          matchesShortcutScope(entry, scope) &&
          matchesShortcutQuery(entry, trimmedQuery),
      )
    : SHORTCUT_ENTRIES;

  const deskNotesEntries = isFiltered
    ? DESK_AND_NOTES_SHORTCUT_ENTRIES.filter(
        (entry) =>
          matchesShortcutScope(entry, scope) &&
          matchesShortcutQuery(entry, trimmedQuery),
      )
    : DESK_AND_NOTES_SHORTCUT_ENTRIES;

  const lines: string[] = ["# MarketPulse Keyboard Shortcuts"];

  if (isFiltered) {
    const matchedCount = workspaceEntries.length + deskNotesEntries.length;
    const scopeLabel =
      scope === "all"
        ? null
        : (SCOPE_FILTER_OPTIONS.find((opt) => opt.id === scope)?.label ?? null);
    lines.push(
      "",
      `> Filtered view (${matchedCount} of ${TOTAL_SHORTCUT_COUNT} shortcuts${scopeLabel ? ` · Scope: ${scopeLabel}` : ""}${trimmedQuery ? ` · Query: "${trimmedQuery}"` : ""})`,
    );
  }

  if (workspaceEntries.length > 0) {
    lines.push(
      "",
      "## Workspace & 30s Blitz Commands",
      "",
      "| Keys | Action | Scope | Details |",
      "| --- | --- | --- | --- |",
    );

    for (const entry of workspaceEntries) {
      lines.push(
        `| ${escapeMarkdownTableCell(formatShortcutKeysMarkdown(entry))} | ${escapeMarkdownTableCell(entry.title)} | ${escapeMarkdownTableCell(entry.scope)} | ${escapeMarkdownTableCell(entry.detail)} |`,
      );
    }
  }

  if (deskNotesEntries.length > 0) {
    lines.push(
      "",
      "## Decision Desk & Private Notes",
      "",
      "| Keys | Action | Scope | Details |",
      "| --- | --- | --- | --- |",
    );

    for (const entry of deskNotesEntries) {
      lines.push(
        `| ${escapeMarkdownTableCell(formatShortcutKeysMarkdown(entry))} | ${escapeMarkdownTableCell(entry.title)} | ${escapeMarkdownTableCell(entry.scope)} | ${escapeMarkdownTableCell(entry.detail)} |`,
      );
    }
  }

  lines.push("", "> Paused automatically while typing in inputs or forms.");
  return lines.join("\n");
}

function matchesShortcutQuery(entry: ShortcutEntry, rawQuery: string): boolean {
  const normalized = rawQuery.trim().toLowerCase();
  if (!normalized) return true;
  const haystack = [
    ...entry.keys,
    entry.keys.join(" "),
    entry.separator ? entry.keys.join(entry.separator) : "",
    entry.title,
    entry.detail,
    entry.scope,
  ]
    .join(" ")
    .toLowerCase();
  const tokens = normalized.split(/\s+/).filter(Boolean);
  return tokens.every((token) => haystack.includes(token));
}

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean(target.closest('[contenteditable="true"], [contenteditable=""]'));
}

function KeyCap({
  children,
  accent = false,
}: {
  children: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <kbd
      className={cn(
        "inline-flex min-w-[1.5rem] items-center justify-center rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none shadow-2xs",
        accent
          ? "border-[var(--al-gold)]/45 bg-[var(--al-gold-container)] text-[var(--al-gold)]"
          : "border-slate-200 bg-white text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#0f172a]",
      )}
    >
      {children}
    </kbd>
  );
}

function ShortcutCard({
  entry,
  spanFull = false,
}: {
  entry: ShortcutEntry;
  spanFull?: boolean;
}) {
  return (
    <div
      role="listitem"
      className={cn(
        "flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 dark:border-slate-700 dark:bg-[#1e293b]",
        spanFull ? "sm:col-span-2" : "",
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 break-words font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
          {entry.scope}
        </span>
        <div className="flex shrink-0 flex-wrap items-center gap-1">
          {entry.keys.map((keyLabel, idx) => (
            <React.Fragment key={keyLabel}>
              {idx > 0 && entry.separator ? (
                <span
                  aria-hidden="true"
                  className="font-mono text-[10px] text-[var(--al-on-surface-muted)]"
                >
                  {entry.separator}
                </span>
              ) : null}
              <KeyCap accent={entry.accent}>{keyLabel}</KeyCap>
            </React.Fragment>
          ))}
        </div>
      </div>
      <div className="min-w-0">
        <div className="break-words text-xs font-semibold leading-snug text-[var(--al-on-surface)]">
          {entry.title}
        </div>
        <p className="mt-0.5 break-words text-[11px] leading-snug text-[var(--al-on-surface-muted)]">
          {entry.detail}
        </p>
      </div>
    </div>
  );
}

/**
 * KeyboardShortcutsModal — Linear/Bloomberg-style solid-surface cheatsheet
 * toggled globally with `?` or opened programmatically via `open`/`onOpenChange`
 * or the `marketpulse:open-shortcuts` window event.
 */
export function KeyboardShortcutsModal({
  open: controlledOpen,
  onOpenChange,
}: KeyboardShortcutsModalProps) {
  const isClient = useIsClient();
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(false);
  const [filterQuery, setFilterQuery] = React.useState("");
  const [scopeFilter, setScopeFilter] =
    React.useState<ShortcutScopeFilter>("all");
  const [copied, setCopied] = React.useState(false);

  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : uncontrolledOpen;

  const openRef = React.useRef(isOpen);
  const onOpenChangeRef = React.useRef(onOpenChange);
  const closeButtonRef = React.useRef<HTMLButtonElement>(null);
  const filterInputRef = React.useRef<HTMLInputElement>(null);
  const filterQueryRef = React.useRef("");
  const scopeFilterRef = React.useRef<ShortcutScopeFilter>("all");
  const previousFocusRef = React.useRef<HTMLElement | null>(null);
  const copyTimerRef = React.useRef<number | null>(null);
  const copyRequestIdRef = React.useRef(0);
  const isMountedRef = React.useRef(true);

  React.useEffect(() => {
    openRef.current = isOpen;
  }, [isOpen]);

  React.useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  const clearCopyTimer = React.useCallback(() => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, []);

  const clearCopyFeedback = React.useCallback(() => {
    copyRequestIdRef.current += 1;
    clearCopyTimer();
    setCopied(false);
  }, [clearCopyTimer]);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearCopyTimer();
    };
  }, [clearCopyTimer]);

  const updateFilterQuery = React.useCallback(
    (next: string) => {
      filterQueryRef.current = next;
      setFilterQuery(next);
      clearCopyFeedback();
    },
    [clearCopyFeedback],
  );

  const updateScopeFilter = React.useCallback(
    (next: ShortcutScopeFilter) => {
      scopeFilterRef.current = next;
      setScopeFilter(next);
      clearCopyFeedback();
    },
    [clearCopyFeedback],
  );

  const handleScopeFilterChange = React.useCallback(
    (next: ShortcutScopeFilter) => {
      if (next === scopeFilterRef.current) return;
      updateScopeFilter(next);
      playDeskSound("tick");
    },
    [updateScopeFilter],
  );

  const setOpenState = React.useCallback(
    (next: boolean) => {
      if (next && !openRef.current) {
        previousFocusRef.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
      } else if (!next && openRef.current) {
        const prevEl = previousFocusRef.current;
        previousFocusRef.current = null;
        if (prevEl && typeof prevEl.focus === "function" && prevEl.isConnected) {
          requestAnimationFrame(() => prevEl.focus());
        }
      }

      if (!next) {
        updateFilterQuery("");
        updateScopeFilter("all");
      }

      if (!isControlled) {
        setUncontrolledOpen(next);
      }
      onOpenChangeRef.current?.(next);
    },
    [isControlled, updateFilterQuery, updateScopeFilter],
  );

  const handleClose = React.useCallback(() => {
    setOpenState(false);
  }, [setOpenState]);

  const filteredWorkspaceShortcuts = React.useMemo(
    () =>
      SHORTCUT_ENTRIES.filter(
        (entry) =>
          matchesShortcutScope(entry, scopeFilter) &&
          matchesShortcutQuery(entry, filterQuery),
      ),
    [filterQuery, scopeFilter],
  );

  const filteredDeskNotesShortcuts = React.useMemo(
    () =>
      DESK_AND_NOTES_SHORTCUT_ENTRIES.filter(
        (entry) =>
          matchesShortcutScope(entry, scopeFilter) &&
          matchesShortcutQuery(entry, filterQuery),
      ),
    [filterQuery, scopeFilter],
  );

  const totalVisibleShortcuts =
    filteredWorkspaceShortcuts.length + filteredDeskNotesShortcuts.length;

  const isFiltered = filterQuery.trim().length > 0 || scopeFilter !== "all";

  const handleCopyCheatSheet = React.useCallback(async () => {
    if (totalVisibleShortcuts === 0) return;
    const markdown = isFiltered
      ? buildKeyboardShortcutsMarkdown({
          query: filterQuery,
          scope: scopeFilter,
        })
      : buildKeyboardShortcutsMarkdown();
    const requestId = ++copyRequestIdRef.current;
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !isMountedRef.current || copyRequestIdRef.current !== requestId) {
      return;
    }
    playDeskSound("tick");
    setCopied(true);
    clearCopyTimer();
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      if (isMountedRef.current) {
        setCopied(false);
      }
    }, COPY_FEEDBACK_MS);
  }, [clearCopyTimer, filterQuery, isFiltered, scopeFilter, totalVisibleShortcuts]);

  const activeScopeLabel =
    scopeFilter === "all"
      ? null
      : (SCOPE_FILTER_OPTIONS.find((opt) => opt.id === scopeFilter)?.label ??
        null);

  const handleLaunchCommandPalette = React.useCallback(() => {
    playDeskSound("tick");
    previousFocusRef.current = null;
    handleClose();
    if (typeof document !== "undefined") {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "k",
          metaKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    }
  }, [handleClose]);

  // Listen for programmatic open requests (`marketpulse:open-shortcuts`).
  React.useEffect(() => {
    const handleOpenEvent = () => setOpenState(true);
    window.addEventListener(OPEN_SHORTCUTS_EVENT, handleOpenEvent);
    return () => window.removeEventListener(OPEN_SHORTCUTS_EVENT, handleOpenEvent);
  }, [setOpenState]);

  // Global `?` toggle & `Escape` dismissal (capture phase so legacy overlays do not double-open).
  React.useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) {
        return;
      }

      if (event.key === "Escape" && openRef.current) {
        event.preventDefault();
        event.stopPropagation();
        if (filterQueryRef.current.length > 0) {
          updateFilterQuery("");
          return;
        }
        handleClose();
        return;
      }

      if (
        event.repeat ||
        isEditableElement(event.target) ||
        isEditableElement(document.activeElement)
      ) {
        return;
      }

      if (event.key === "/" && openRef.current) {
        event.preventDefault();
        event.stopPropagation();
        const inputEl = filterInputRef.current;
        if (inputEl) {
          inputEl.focus();
          if (inputEl.value.length > 0) {
            inputEl.select();
          }
        }
        playDeskSound("tick");
        return;
      }

      if (event.key === "?") {
        event.preventDefault();
        event.stopPropagation();
        setOpenState(!openRef.current);
      }
    }

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [handleClose, setOpenState, updateFilterQuery]);

  // Lock body scroll and focus the close button when opened.
  React.useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  if (!isClient || !isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-x-hidden p-3 sm:p-4">
      {/* Clean translucent backdrop scrim */}
      <button
        type="button"
        aria-label="Close keyboard shortcuts backdrop"
        data-testid="keyboard-shortcuts-backdrop"
        onClick={handleClose}
        className="fixed inset-0 cursor-default bg-black/45 dark:bg-black/65"
      />

      {/* Solid-surface institutional modal dialog */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="keyboard-shortcuts-title"
        data-testid="keyboard-shortcuts-modal"
        className="relative z-10 flex max-h-[85vh] w-full min-w-0 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-[var(--al-surface-elevated)] bg-white text-[var(--al-on-surface)] opacity-100 shadow-[var(--al-shadow-premium)] dark:border-slate-700 dark:bg-[#161e2e] sm:max-w-2xl"
        style={{ opacity: 1, isolation: "isolate" }}
      >
        {/* Warm-gold editorial hairline */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[2px]"
          style={{
            background:
              "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
          }}
        />

        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4 dark:border-slate-700 dark:bg-[#161e2e]">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-[var(--al-gold)]/35 bg-[var(--al-gold-container)] text-[var(--al-gold)]">
              <Keyboard className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="al-eyebrow">Workspace Commands</div>
              <h2
                id="keyboard-shortcuts-title"
                className="truncate font-heading text-base font-extrabold tracking-tight text-[var(--al-on-surface)]"
              >
                Keyboard Shortcuts
              </h2>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={handleClose}
            aria-label="Close keyboard shortcuts"
            className={cn(
              "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700",
              "bg-slate-50 text-[var(--al-on-surface-muted)] transition-colors duration-150 dark:bg-[#1e293b]",
              "hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#161e2e]",
            )}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        {/* 2-Column Institutional Shortcut Grid */}
        <div
          data-testid="keyboard-shortcuts-body"
          className="min-h-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto bg-white p-4 sm:p-5 dark:bg-[#161e2e]"
        >
          {/* Live Instant Shortcut Filter */}
          <div className="relative flex min-w-0 max-w-full items-center">
            <Search
              className="pointer-events-none absolute left-3 size-3.5 shrink-0 text-[var(--al-on-surface-muted)]"
              aria-hidden
            />
            <input
              ref={filterInputRef}
              type="text"
              value={filterQuery}
              onChange={(event) => updateFilterQuery(event.target.value)}
              data-testid="shortcuts-filter-input"
              aria-label="Filter keyboard shortcuts"
              placeholder="Filter shortcuts by key, action, or route…"
              autoComplete="off"
              spellCheck={false}
              className={cn(
                "h-9 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-8 text-xs text-[var(--al-on-surface)]",
                "placeholder:text-[var(--al-on-surface-muted)] transition-colors duration-150",
                "dark:border-slate-700 dark:bg-[#1e293b]",
                "focus:border-[var(--al-gold)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25 dark:focus:bg-[#0f172a]",
              )}
            />
            {filterQuery.length > 0 ? (
              <button
                type="button"
                data-testid="shortcuts-filter-clear"
                aria-label="Clear shortcut filter"
                onClick={() => {
                  updateFilterQuery("");
                  filterInputRef.current?.focus();
                }}
                className={cn(
                  "absolute right-2 inline-flex size-5 cursor-pointer items-center justify-center rounded-md text-[var(--al-on-surface-muted)] transition-colors duration-150",
                  "hover:bg-slate-200 hover:text-[var(--al-on-surface)] dark:hover:bg-slate-700",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                )}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            ) : (
              <kbd
                data-testid="shortcuts-slash-hint"
                aria-hidden="true"
                className="pointer-events-none absolute right-2 inline-flex size-5 items-center justify-center rounded-md border border-slate-200 bg-white font-mono text-[10px] font-semibold leading-none text-[var(--al-on-surface-muted)] dark:border-slate-700 dark:bg-[#0f172a]"
              >
                /
              </kbd>
            )}
          </div>

          {/* 1-Click Category Scope Filter Pills + Live Match Counter */}
          <div
            role="group"
            aria-label="Filter shortcuts by scope"
            data-testid="shortcuts-scope-filter"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
          >
            {SCOPE_FILTER_OPTIONS.map((option) => {
              const active = scopeFilter === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  data-testid={`shortcuts-scope-${option.id}`}
                  aria-pressed={active}
                  onClick={() => handleScopeFilterChange(option.id)}
                  className={cn(
                    "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 active:scale-[0.985]",
                    active
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)]/55 dark:bg-[#1e293b] dark:text-slate-200",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#161e2e]",
                  )}
                >
                  {option.label}
                </button>
              );
            })}

            <span
              data-testid="shortcuts-match-count"
              aria-live="polite"
              data-filtered={isFiltered ? "true" : "false"}
              className={cn(
                "ml-auto inline-flex min-w-0 max-w-full shrink-0 items-center whitespace-nowrap rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors duration-150",
                !isFiltered
                  ? "border-slate-200 bg-slate-50 text-[var(--al-on-surface-muted)] dark:border-slate-700 dark:bg-[#1e293b]"
                  : totalVisibleShortcuts === 0
                    ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-[#2b141a] dark:text-rose-300"
                    : "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
              )}
            >
              {isFiltered
                ? `Showing ${totalVisibleShortcuts} of ${TOTAL_SHORTCUT_COUNT}`
                : `${TOTAL_SHORTCUT_COUNT} shortcuts`}
            </span>
          </div>

          {totalVisibleShortcuts === 0 ? (
            <div
              data-testid="shortcuts-filter-empty"
              className="flex min-w-0 max-w-full flex-col items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-6 text-center dark:border-slate-700 dark:bg-[#1e293b]"
            >
              <p className="max-w-full break-words text-xs font-semibold text-[var(--al-on-surface)]">
                No shortcuts match &ldquo;{filterQuery.trim()}&rdquo;
                {activeScopeLabel ? ` in ${activeScopeLabel}` : ""}.
              </p>
              <p className="max-w-full break-words text-[11px] text-[var(--al-on-surface-muted)]">
                Try a key (U, R, P, B, ⌘K), action, or route (/tickers, /signals).
              </p>
              <button
                type="button"
                data-testid="shortcuts-filter-reset"
                onClick={() => {
                  updateFilterQuery("");
                  updateScopeFilter("all");
                  filterInputRef.current?.focus();
                }}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 active:scale-[0.985]",
                  "border-[var(--al-gold)]/45 bg-[var(--al-gold-container)] text-[var(--al-gold)]",
                  "hover:border-[var(--al-gold)] hover:bg-[var(--al-gold)]/15",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                )}
              >
                Reset filter
              </button>
            </div>
          ) : (
            <>
              {filteredWorkspaceShortcuts.length > 0 ? (
                <div
                  role="list"
                  aria-label="Available keyboard shortcuts"
                  className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                >
                  {filteredWorkspaceShortcuts.map((entry, entryIdx) => (
                    <ShortcutCard
                      key={entry.id}
                      entry={entry}
                      spanFull={
                        filteredWorkspaceShortcuts.length % 2 === 1 &&
                        entryIdx === filteredWorkspaceShortcuts.length - 1
                      }
                    />
                  ))}
                </div>
              ) : null}

              {filteredDeskNotesShortcuts.length > 0 ? (
                <section
                  aria-label="Decision Desk and Notes shortcuts"
                  data-testid="shortcuts-desk-notes-section"
                  className={cn(
                    "space-y-2",
                    filteredWorkspaceShortcuts.length > 0
                      ? "border-t border-slate-200 pt-3.5 dark:border-slate-700"
                      : "",
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="al-eyebrow">Decision Desk &amp; Private Notes</span>
                    <span className="font-mono text-[10px] text-[var(--al-on-surface-muted)]">
                      /tickers &amp; Editors
                    </span>
                  </div>

                  <div
                    role="list"
                    aria-label="Decision Desk and Notes shortcuts"
                    className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                  >
                    {filteredDeskNotesShortcuts.map((entry, entryIdx) => (
                      <ShortcutCard
                        key={entry.id}
                        entry={entry}
                        spanFull={
                          filteredDeskNotesShortcuts.length % 2 === 1 &&
                          entryIdx === filteredDeskNotesShortcuts.length - 1
                        }
                      />
                    ))}
                  </div>
                </section>
              ) : null}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-[var(--al-on-surface-muted)] sm:px-5 dark:border-slate-700 dark:bg-[#0f172a]">
          <span className="min-w-0">Paused automatically while typing in inputs or forms.</span>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="shortcuts-copy-btn"
              disabled={totalVisibleShortcuts === 0}
              onClick={handleCopyCheatSheet}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150",
                totalVisibleShortcuts === 0
                  ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-500"
                  : copied
                    ? "cursor-pointer border-emerald-600/40 bg-emerald-50 text-emerald-700 active:scale-[0.985] dark:border-emerald-500/45 dark:bg-[#0f2922] dark:text-emerald-300"
                    : "cursor-pointer border-slate-200 bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)] active:scale-[0.985] dark:border-slate-700 dark:bg-[#1e293b]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:focus-visible:ring-offset-[#0f172a]",
              )}
            >
              {copied ? (
                <>
                  <Check className="size-3 shrink-0" aria-hidden />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3 shrink-0" aria-hidden />
                  <span>
                    {isFiltered
                      ? `Copy Filtered (${totalVisibleShortcuts})`
                      : "Copy Cheat-Sheet"}
                  </span>
                </>
              )}
            </button>
            <button
              type="button"
              data-testid="shortcuts-launch-cmdk"
              onClick={handleLaunchCommandPalette}
              className={cn(
                "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 active:scale-[0.985]",
                "border-[var(--al-gold)]/45 bg-[var(--al-gold-container)] text-[var(--al-gold)]",
                "hover:border-[var(--al-gold)] hover:bg-[var(--al-gold)]/15",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:focus-visible:ring-offset-[#0f172a]",
              )}
            >
              <Search className="size-3 shrink-0" aria-hidden />
              <span>Open Search (⌘K)</span>
            </button>
            <span className="inline-flex shrink-0 items-center gap-1.5 font-mono">
              <span>Press</span>
              <KeyCap accent>?</KeyCap>
              <span>anytime</span>
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
