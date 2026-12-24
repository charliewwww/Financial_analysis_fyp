"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  BookOpen,
  Check,
  Compass,
  Copy,
  Home,
  Keyboard,
  Search,
  Star,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";

import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

const CHORD_TIMEOUT_MS = 900;

export const KEYBOARD_SHORTCUTS_EVENT = "marketpulse:keyboard-shortcuts-toggle";
export const OPEN_SHORTCUTS_EVENT = "marketpulse:open-shortcuts";

// ── Shared Singleton Shortcuts Store & Host Registry ──────────────────────────
// Ensures that even when BOTH <AppNav /> and <KeyboardShortcuts /> are mounted
// (as in AppChrome), pressing `?`, clicking footer `? Shortcuts`, or clicking
// Tools -> Keyboard Shortcuts opens EXACTLY ONE unified solid-opaque modal.

let shortcutsModalOpen = false;
let shortcutsPreviousFocus: HTMLElement | null = null;
const shortcutsStoreListeners = new Set<() => void>();
const shortcutsOpenCallbacks = new Set<() => void>();
const mountedHostIds: number[] = [];
let nextHostId = 0;

function notifyShortcutsStore(): void {
  for (const listener of shortcutsStoreListeners) {
    listener();
  }
}

function subscribeShortcutsStore(listener: () => void): () => void {
  shortcutsStoreListeners.add(listener);
  return () => {
    shortcutsStoreListeners.delete(listener);
  };
}

function getShortcutsModalOpen(): boolean {
  return shortcutsModalOpen;
}

function getPrimaryHostId(): number | null {
  return mountedHostIds.length > 0 ? mountedHostIds[0] : null;
}

function registerShortcutsHost(hostId: number): void {
  if (!mountedHostIds.includes(hostId)) {
    mountedHostIds.push(hostId);
    notifyShortcutsStore();
  }
}

function unregisterShortcutsHost(hostId: number): void {
  const idx = mountedHostIds.indexOf(hostId);
  if (idx !== -1) {
    mountedHostIds.splice(idx, 1);
  }
  if (mountedHostIds.length === 0) {
    shortcutsModalOpen = false;
    shortcutsPreviousFocus = null;
  }
  notifyShortcutsStore();
}

function registerShortcutsOpenCallback(cb: () => void): () => void {
  shortcutsOpenCallbacks.add(cb);
  return () => {
    shortcutsOpenCallbacks.delete(cb);
  };
}

function restorePreviousFocus(): void {
  const prevEl = shortcutsPreviousFocus;
  shortcutsPreviousFocus = null;
  if (prevEl && typeof prevEl.focus === "function" && prevEl.isConnected) {
    requestAnimationFrame(() => {
      if (prevEl.isConnected) {
        prevEl.focus();
      }
    });
  }
}

/** Open or close the unified Keyboard Shortcuts modal cleanly with focus restoration. */
export function setKeyboardShortcutsModalOpen(
  next: boolean,
  returnFocusTo?: HTMLElement | null,
): void {
  if (next === shortcutsModalOpen) return;
  if (next) {
    shortcutsPreviousFocus =
      returnFocusTo !== undefined
        ? returnFocusTo
        : typeof document !== "undefined" && document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
    for (const cb of shortcutsOpenCallbacks) {
      cb();
    }
  } else {
    restorePreviousFocus();
  }
  shortcutsModalOpen = next;
  notifyShortcutsStore();
}

function closeKeyboardShortcutsModalForNavigation(): void {
  shortcutsPreviousFocus = null;
  if (!shortcutsModalOpen) return;
  shortcutsModalOpen = false;
  notifyShortcutsStore();
}

/** Programmatically toggle the global Keyboard Shortcuts overlay (e.g. from the footer `? Shortcuts` button). */
export function triggerKeyboardShortcutsModal(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(KEYBOARD_SHORTCUTS_EVENT));
  }
}

// ── Shortcut Catalog (Workspace & 60s Blitz Commands + Quick Navigation Chords) ──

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
    | "Decision Desk (/tickers)"
    | "Notes & Modals";
  accent?: boolean;
}

const WORKSPACE_BLITZ_SHORTCUTS: readonly ShortcutEntry[] = [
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
      "Close any open drawer, modal, or clear keyboard focus, popover, or compare picks (layered: inline note/alert editors close first before parent drawer or modal)",
    scope: "Global",
  },
] as const;

const DECISION_DESK_SHORTCUTS: readonly ShortcutEntry[] = [
  {
    id: "desk-buy-check",
    keys: ["B"],
    title: 'Open "Should I Buy Now?" Anti-FOMO check',
    detail:
      "Launch the 5-point Buy Reality Check modal (20d SMA chase, R:R, earnings, HKEX lot) on the active ticker",
    scope: "Decision Desk (/tickers)",
    accent: true,
  },
  {
    id: "desk-trade-plan",
    keys: ["P"],
    title: "Jump to Sleep-Well Trade Plan",
    detail:
      "Smooth-scroll directly to the Sleep-Well Trade Plan & Position Sizer (#trade-discipline-planner)",
    scope: "Decision Desk (/tickers)",
  },
] as const;

const PRIVATE_NOTES_SHORTCUTS: readonly ShortcutEntry[] = [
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

interface GoToShortcut {
  key: string;
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
}

const GO_TO_SHORTCUTS: readonly GoToShortcut[] = [
  {
    key: "H",
    label: "Home",
    description: "Morning brief & desk overview",
    href: "/",
    icon: Home,
  },
  {
    key: "D",
    label: "Decision Desk",
    description: "Multi-analyst ticker verdicts & live runs",
    href: "/tickers",
    icon: Compass,
  },
  {
    key: "L",
    label: "Watchlist",
    description: "Saved US & HKEX tickers and quotes",
    href: "/list",
    icon: Star,
  },
  {
    key: "R",
    label: "Research Signals",
    description: "Signal cards & grounded citations",
    href: "/signals",
    icon: BookOpen,
  },
  {
    key: "P",
    label: "Performance",
    description: "Directional hit rate & calibration",
    href: "/performance",
    icon: BarChart3,
  },
  {
    key: "A",
    label: "Analysts",
    description: "Specialist desks & research skills",
    href: "/agents",
    icon: Users,
  },
  {
    key: "S",
    label: "System Observability",
    description: "Pipeline latency, RAG telemetry & spend",
    href: "/observability",
    icon: Activity,
  },
] as const;

const GO_TO_BY_KEY: Record<string, GoToShortcut> = Object.fromEntries(
  GO_TO_SHORTCUTS.map((item) => [item.key.toLowerCase(), item]),
);

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return Boolean(target.closest('[contenteditable="true"], [contenteditable=""]'));
}

function KeyCap({ children, accent = false }: { children: React.ReactNode; accent?: boolean }) {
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

function formatUnifiedKeysMarkdown(entry: ShortcutEntry): string {
  return entry.separator
    ? entry.keys.join(` ${entry.separator} `)
    : entry.keys.join(" ");
}

function escapeUnifiedMarkdownCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
}

function matchesUnifiedShortcutEntry(
  entry: ShortcutEntry,
  normalizedQuery: string,
): boolean {
  if (!normalizedQuery) return true;
  const haystack = [
    ...entry.keys,
    entry.title,
    entry.detail,
    entry.scope,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(normalizedQuery);
}

function matchesGoToShortcut(
  item: GoToShortcut,
  normalizedQuery: string,
): boolean {
  if (!normalizedQuery) return true;
  const haystack = [
    `g ${item.key}`,
    `g then ${item.key}`,
    item.label,
    item.description,
    item.href,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(normalizedQuery);
}

type UnifiedShortcutScopeFilter = "all" | "global" | "blitz" | "desk";

const UNIFIED_SCOPE_FILTER_OPTIONS: readonly {
  id: UnifiedShortcutScopeFilter;
  label: string;
}[] = [
  { id: "all", label: "All" },
  { id: "global", label: "Global & List" },
  { id: "blitz", label: "30s Blitz" },
  { id: "desk", label: "Desk & Notes" },
] as const;

const TOTAL_UNIFIED_SHORTCUTS =
  WORKSPACE_BLITZ_SHORTCUTS.length +
  DECISION_DESK_SHORTCUTS.length +
  PRIVATE_NOTES_SHORTCUTS.length +
  GO_TO_SHORTCUTS.length;

interface UnifiedShortcutsMarkdownOptions {
  workspaceShortcuts: readonly ShortcutEntry[];
  deskShortcuts: readonly ShortcutEntry[];
  notesShortcuts: readonly ShortcutEntry[];
  goToShortcuts: readonly GoToShortcut[];
  query?: string;
  scope?: UnifiedShortcutScopeFilter;
}

function buildUnifiedShortcutsMarkdown(
  options?: UnifiedShortcutsMarkdownOptions,
): string {
  const scope: UnifiedShortcutScopeFilter = options?.scope ?? "all";
  const trimmedQuery = options?.query?.trim() ?? "";
  const isFiltered = trimmedQuery.length > 0 || scope !== "all";

  const workspaceEntries = options
    ? options.workspaceShortcuts
    : WORKSPACE_BLITZ_SHORTCUTS;
  const deskAndNotesEntries = options
    ? [...options.deskShortcuts, ...options.notesShortcuts]
    : [...DECISION_DESK_SHORTCUTS, ...PRIVATE_NOTES_SHORTCUTS];
  const goToEntries = options ? options.goToShortcuts : GO_TO_SHORTCUTS;

  const lines: string[] = ["# MarketPulse Keyboard Shortcuts Cheat-Sheet"];

  if (isFiltered) {
    const matchedCount =
      workspaceEntries.length +
      deskAndNotesEntries.length +
      goToEntries.length;
    const scopeLabel =
      scope === "all"
        ? null
        : (UNIFIED_SCOPE_FILTER_OPTIONS.find((opt) => opt.id === scope)
            ?.label ?? null);
    lines.push(
      "",
      `> Filtered view (${matchedCount} of ${TOTAL_UNIFIED_SHORTCUTS} shortcuts${scopeLabel ? ` · Scope: ${scopeLabel}` : ""}${trimmedQuery ? ` · Query: "${trimmedQuery}"` : ""})`,
    );
  }

  if (workspaceEntries.length > 0) {
    lines.push(
      "",
      "## Workspace & 60s Blitz Commands",
      "",
      "| Keys | Action | Scope | Details |",
      "| --- | --- | --- | --- |",
      ...workspaceEntries.map(
        (entry) =>
          `| ${escapeUnifiedMarkdownCell(formatUnifiedKeysMarkdown(entry))} | ${escapeUnifiedMarkdownCell(entry.title)} | ${escapeUnifiedMarkdownCell(entry.scope)} | ${escapeUnifiedMarkdownCell(entry.detail)} |`,
      ),
    );
  }

  if (deskAndNotesEntries.length > 0) {
    lines.push(
      "",
      "## Decision Desk & Private Notes",
      "",
      "| Keys | Action | Scope | Details |",
      "| --- | --- | --- | --- |",
      ...deskAndNotesEntries.map(
        (entry) =>
          `| ${escapeUnifiedMarkdownCell(formatUnifiedKeysMarkdown(entry))} | ${escapeUnifiedMarkdownCell(entry.title)} | ${escapeUnifiedMarkdownCell(entry.scope)} | ${escapeUnifiedMarkdownCell(entry.detail)} |`,
      ),
    );
  }

  if (goToEntries.length > 0) {
    lines.push(
      "",
      "## Quick Navigation Chords (G then key)",
      "",
      "| Keys | Destination | Route | Details |",
      "| --- | --- | --- | --- |",
      ...goToEntries.map(
        (item) =>
          `| G then ${escapeUnifiedMarkdownCell(item.key)} | ${escapeUnifiedMarkdownCell(item.label)} | ${escapeUnifiedMarkdownCell(item.href)} | ${escapeUnifiedMarkdownCell(item.description)} |`,
      ),
    );
  }

  return lines.join("\n");
}

/**
 * UnifiedKeyboardShortcutsHost — Router-free singleton modal host mounted by
 * both `AppNav` and `KeyboardShortcuts`. Only the primary mounted host binds
 * global `?` / `Escape` / custom event listeners and portals the dialog, so
 * two shortcuts modals can never stack or diverge.
 */
export function UnifiedKeyboardShortcutsHost({ onOpen }: { onOpen?: () => void }) {
  const isClient = useIsClient();
  const [hostId] = React.useState<number>(() => {
    nextHostId += 1;
    return nextHostId;
  });
  const closeButtonRef = React.useRef<HTMLButtonElement>(null);
  const filterInputRef = React.useRef<HTMLInputElement>(null);
  const [filterQuery, setFilterQuery] = React.useState("");
  const filterQueryRef = React.useRef("");
  const [scopeFilter, setScopeFilter] =
    React.useState<UnifiedShortcutScopeFilter>("all");
  const scopeFilterRef = React.useRef<UnifiedShortcutScopeFilter>("all");
  const [copiedCheatSheet, setCopiedCheatSheet] = React.useState(false);
  const copyTimerRef = React.useRef<number | null>(null);
  const copyRequestIdRef = React.useRef(0);
  const isMountedRef = React.useRef(true);

  const clearCopyTimer = React.useCallback(() => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, []);

  const clearCopyState = React.useCallback(() => {
    copyRequestIdRef.current += 1;
    clearCopyTimer();
    setCopiedCheatSheet(false);
  }, [clearCopyTimer]);

  const updateFilterQuery = React.useCallback(
    (next: string) => {
      filterQueryRef.current = next;
      setFilterQuery(next);
      clearCopyState();
    },
    [clearCopyState],
  );

  const updateScopeFilter = React.useCallback(
    (next: UnifiedShortcutScopeFilter) => {
      scopeFilterRef.current = next;
      setScopeFilter(next);
      clearCopyState();
    },
    [clearCopyState],
  );

  const handleScopeFilterChange = React.useCallback(
    (next: UnifiedShortcutScopeFilter) => {
      if (next === scopeFilterRef.current) return;
      updateScopeFilter(next);
      playDeskSound("tick");
    },
    [updateScopeFilter],
  );

  const closeModal = React.useCallback(
    (forNavigation = false) => {
      updateFilterQuery("");
      updateScopeFilter("all");
      if (forNavigation) {
        closeKeyboardShortcutsModalForNavigation();
      } else {
        setKeyboardShortcutsModalOpen(false);
      }
    },
    [updateFilterQuery, updateScopeFilter],
  );

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      copyRequestIdRef.current += 1;
      clearCopyTimer();
    };
  }, [clearCopyTimer]);

  const isOpen = React.useSyncExternalStore(
    subscribeShortcutsStore,
    getShortcutsModalOpen,
    () => false,
  );
  const primaryHostId = React.useSyncExternalStore(
    subscribeShortcutsStore,
    getPrimaryHostId,
    () => null,
  );
  const isPrimaryHost = primaryHostId === hostId;

  React.useEffect(() => {
    registerShortcutsHost(hostId);
    return () => unregisterShortcutsHost(hostId);
  }, [hostId]);

  React.useEffect(() => {
    if (!onOpen) return;
    return registerShortcutsOpenCallback(onOpen);
  }, [onOpen]);

  // Listen for footer `? Shortcuts` toggle event and programmatic open event on the primary host only.
  React.useEffect(() => {
    if (!isPrimaryHost) return;
    const handleToggleEvent = () => {
      if (getShortcutsModalOpen()) {
        closeModal(false);
      } else {
        setKeyboardShortcutsModalOpen(true);
      }
    };
    const handleOpenEvent = () => setKeyboardShortcutsModalOpen(true);
    window.addEventListener(KEYBOARD_SHORTCUTS_EVENT, handleToggleEvent);
    window.addEventListener(OPEN_SHORTCUTS_EVENT, handleOpenEvent);
    return () => {
      window.removeEventListener(KEYBOARD_SHORTCUTS_EVENT, handleToggleEvent);
      window.removeEventListener(OPEN_SHORTCUTS_EVENT, handleOpenEvent);
    };
  }, [closeModal, isPrimaryHost]);

  // Global `?` toggle, `/` instant filter focus & layered `Escape` dismissal (capture phase on primary host only).
  React.useEffect(() => {
    if (!isPrimaryHost) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) {
        return;
      }

      if (event.key === "Escape" && getShortcutsModalOpen()) {
        event.preventDefault();
        event.stopPropagation();
        if (filterQueryRef.current.length > 0) {
          updateFilterQuery("");
          return;
        }
        closeModal(false);
        return;
      }

      if (
        event.repeat ||
        isEditableTarget(event.target) ||
        isEditableTarget(document.activeElement)
      ) {
        return;
      }

      if (event.key === "/" && getShortcutsModalOpen()) {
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
        if (getShortcutsModalOpen()) {
          closeModal(false);
        } else {
          setKeyboardShortcutsModalOpen(true);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [closeModal, isPrimaryHost, updateFilterQuery]);

  // Lock body scroll and focus the close button while open on the primary host.
  React.useEffect(() => {
    if (!isPrimaryHost || !isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
    };
  }, [isPrimaryHost, isOpen]);

  const normalizedQuery = filterQuery.trim().toLowerCase();
  const filteredWorkspaceShortcuts = React.useMemo(
    () =>
      WORKSPACE_BLITZ_SHORTCUTS.filter((entry) => {
        if (scopeFilter === "global") {
          if (entry.scope !== "Global" && entry.scope !== "/ · /list · /signals") {
            return false;
          }
        } else if (scopeFilter === "blitz") {
          if (entry.scope !== "30s Blitz · HKT" && entry.scope !== "30s Drawer") {
            return false;
          }
        } else if (scopeFilter === "desk") {
          return false;
        }
        return matchesUnifiedShortcutEntry(entry, normalizedQuery);
      }),
    [normalizedQuery, scopeFilter],
  );
  const filteredDeskShortcuts = React.useMemo(
    () =>
      scopeFilter === "all" || scopeFilter === "desk"
        ? DECISION_DESK_SHORTCUTS.filter((entry) =>
            matchesUnifiedShortcutEntry(entry, normalizedQuery),
          )
        : [],
    [normalizedQuery, scopeFilter],
  );
  const filteredNotesShortcuts = React.useMemo(
    () =>
      scopeFilter === "all" || scopeFilter === "desk"
        ? PRIVATE_NOTES_SHORTCUTS.filter((entry) =>
            matchesUnifiedShortcutEntry(entry, normalizedQuery),
          )
        : [],
    [normalizedQuery, scopeFilter],
  );
  const filteredGoToShortcuts = React.useMemo(
    () =>
      scopeFilter === "all" || scopeFilter === "global"
        ? GO_TO_SHORTCUTS.filter((item) =>
            matchesGoToShortcut(item, normalizedQuery),
          )
        : [],
    [normalizedQuery, scopeFilter],
  );
  const totalMatches =
    filteredWorkspaceShortcuts.length +
    filteredDeskShortcuts.length +
    filteredNotesShortcuts.length +
    filteredGoToShortcuts.length;
  const isFiltered = normalizedQuery.length > 0 || scopeFilter !== "all";

  const handleCopyCheatSheet = React.useCallback(async () => {
    if (totalMatches === 0) return;
    const markdown = isFiltered
      ? buildUnifiedShortcutsMarkdown({
          workspaceShortcuts: filteredWorkspaceShortcuts,
          deskShortcuts: filteredDeskShortcuts,
          notesShortcuts: filteredNotesShortcuts,
          goToShortcuts: filteredGoToShortcuts,
          query: filterQuery,
          scope: scopeFilter,
        })
      : buildUnifiedShortcutsMarkdown();
    const requestId = ++copyRequestIdRef.current;
    const ok = await copyTextToClipboard(markdown);
    if (
      !ok ||
      !isMountedRef.current ||
      copyRequestIdRef.current !== requestId
    ) {
      return;
    }
    playDeskSound("tick");
    setCopiedCheatSheet(true);
    clearCopyTimer();
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      if (isMountedRef.current) {
        setCopiedCheatSheet(false);
      }
    }, 1800);
  }, [
    clearCopyTimer,
    filterQuery,
    filteredDeskShortcuts,
    filteredGoToShortcuts,
    filteredNotesShortcuts,
    filteredWorkspaceShortcuts,
    isFiltered,
    scopeFilter,
    totalMatches,
  ]);

  if (!isClient || !isPrimaryHost || !isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-x-hidden p-3 sm:p-4">
      {/* Crisp solid translucent scrim — zero backdrop-blur */}
      <button
        type="button"
        aria-label="Close keyboard shortcuts backdrop"
        data-testid="keyboard-shortcuts-backdrop"
        onClick={() => closeModal(false)}
        className="fixed inset-0 cursor-default bg-black/45 dark:bg-black/65"
      />

      {/* 100% Solid-surface institutional modal dialog (Light & Dark) */}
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

        {/* Modal Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4 dark:border-slate-700 dark:bg-[#161e2e]">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-[var(--al-gold)]/35 bg-[var(--al-gold-container)] text-[var(--al-gold)]">
              <Keyboard className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="al-eyebrow">Workspace &amp; Navigation Commands</div>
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
            onClick={() => closeModal(false)}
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

        {/* Scrollable Body */}
        <div
          data-testid="keyboard-shortcuts-body"
          className="min-h-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto bg-white p-4 sm:p-5 dark:bg-[#161e2e]"
        >
          {/* Live Instant Filter Input */}
          <div className="relative flex min-w-0 max-w-full items-center">
            <Search
              className="pointer-events-none absolute left-3 size-3.5 shrink-0 text-[var(--al-on-surface-muted)]"
              aria-hidden="true"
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
                "min-h-9 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]",
                "transition-colors duration-150 focus:border-[var(--al-gold)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/30",
                "dark:border-slate-700 dark:bg-[#0f172a] dark:focus:bg-[#0f172a]",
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
                  "absolute right-2 inline-flex size-5 cursor-pointer items-center justify-center rounded-md",
                  "text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-200/70 hover:text-[var(--al-on-surface)]",
                  "dark:hover:bg-slate-700/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                )}
              >
                <X className="size-3.5" aria-hidden="true" />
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
            data-testid="shortcuts-scope-filter"
            role="group"
            aria-label="Filter shortcuts by scope"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
          >
            {UNIFIED_SCOPE_FILTER_OPTIONS.map((opt) => {
              const active = scopeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`shortcuts-scope-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => handleScopeFilterChange(opt.id)}
                  className={cn(
                    "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    active
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)]/55 dark:bg-[#1e293b] dark:text-slate-200",
                  )}
                >
                  {opt.label}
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
                  : totalMatches === 0
                    ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-[#2b141a] dark:text-rose-300"
                    : "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
              )}
            >
              {isFiltered
                ? `Showing ${totalMatches} of ${TOTAL_UNIFIED_SHORTCUTS}`
                : `${TOTAL_UNIFIED_SHORTCUTS} shortcuts`}
            </span>
          </div>

          {totalMatches === 0 ? (
            <div
              data-testid="shortcuts-filter-empty"
              className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center dark:border-slate-700 dark:bg-[#1e293b]"
            >
              <p className="text-xs font-semibold text-[var(--al-on-surface)]">
                No shortcuts matching{" "}
                {filterQuery.trim()
                  ? `“${filterQuery.trim()}”`
                  : "the active scope"}
              </p>
              <p className="text-[11px] text-[var(--al-on-surface-muted)]">
                Try searching by key (U, R, P, B, ⌘K), route (/tickers, /signals), or action.
              </p>
              <button
                type="button"
                data-testid="shortcuts-filter-reset"
                onClick={() => {
                  updateFilterQuery("");
                  updateScopeFilter("all");
                  filterInputRef.current?.focus();
                }}
                className="inline-flex cursor-pointer items-center rounded-lg border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#241d0c] dark:text-[#f5d57a]"
              >
                Reset filter
              </button>
            </div>
          ) : (
            <>
              {/* Section 1: Workspace & 60s Blitz Commands */}
              {filteredWorkspaceShortcuts.length > 0 ? (
                <section aria-label="Workspace and 60s Blitz commands" className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="al-eyebrow">Workspace &amp; 60s Blitz Commands</span>
                    <span className="font-mono text-[10px] text-[var(--al-on-surface-muted)]">
                      Global &amp; Triage
                    </span>
                  </div>

                  <div
                    role="list"
                    aria-label="Available keyboard shortcuts"
                    className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                  >
                    {filteredWorkspaceShortcuts.map((entry, entryIdx) => (
                      <div
                        key={entry.id}
                        role="listitem"
                        className={cn(
                          "flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 dark:border-slate-700 dark:bg-[#1e293b]",
                          filteredWorkspaceShortcuts.length % 2 === 1 &&
                            entryIdx === filteredWorkspaceShortcuts.length - 1
                            ? "sm:col-span-2"
                            : "",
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
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Section 2: Decision Desk (/tickers) Power-User Shortcuts */}
              {filteredDeskShortcuts.length > 0 || filteredNotesShortcuts.length > 0 ? (
                <section
                  aria-label="Decision Desk shortcuts"
                  data-testid="keyboard-shortcuts-decision-desk"
                  className="space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="al-eyebrow">Decision Desk (/tickers)</span>
                    <span className="font-mono text-[10px] text-[var(--al-on-surface-muted)]">
                      Single-Stock Desk
                    </span>
                  </div>

                  {filteredDeskShortcuts.length > 0 ? (
                    <div
                      role="list"
                      aria-label="Decision Desk shortcuts"
                      className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                    >
                      {filteredDeskShortcuts.map((entry) => (
                        <div
                          key={entry.id}
                          role="listitem"
                          className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 dark:border-slate-700 dark:bg-[#1e293b]"
                        >
                          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                            <span className="min-w-0 break-words font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                              {entry.scope}
                            </span>
                            <div className="flex shrink-0 flex-wrap items-center gap-1">
                              {entry.keys.map((keyLabel) => (
                                <KeyCap key={keyLabel} accent={entry.accent}>
                                  {keyLabel}
                                </KeyCap>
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
                      ))}
                    </div>
                  ) : null}

                  {filteredNotesShortcuts.length > 0 ? (
                    <div
                      role="list"
                      aria-label="Private ticker notes shortcuts"
                      className="grid grid-cols-1 gap-2.5"
                    >
                      {filteredNotesShortcuts.map((entry) => (
                        <div
                          key={entry.id}
                          role="listitem"
                          className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 dark:border-slate-700 dark:bg-[#1e293b]"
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
                      ))}
                    </div>
                  ) : null}
                </section>
              ) : null}

              {/* Section 3: Quick Navigation Chords (G then key) */}
              {filteredGoToShortcuts.length > 0 ? (
                <section aria-label="Workspace navigation chords" className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="al-eyebrow">Quick Navigation Chords</span>
                    <span className="font-mono text-[10px] text-[var(--al-on-surface-muted)]">
                      Press G, then key
                    </span>
                  </div>

                  <div
                    role="list"
                    aria-label="Quick navigation chords"
                    className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                  >
                    {filteredGoToShortcuts.map((item, idx) => {
                      const Icon = item.icon;
                      return (
                        <div
                          key={item.key}
                          role="listitem"
                          className={cn(
                            "min-w-0",
                            filteredGoToShortcuts.length % 2 === 1 &&
                              idx === filteredGoToShortcuts.length - 1
                              ? "sm:col-span-2"
                              : "",
                          )}
                        >
                          <Link
                            href={item.href}
                            prefetch={false}
                            onClick={() => closeModal(true)}
                            className={cn(
                              "group flex w-full min-w-0 cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-left transition-colors duration-150",
                              "hover:border-[var(--al-gold)]/45 hover:bg-slate-100",
                              "dark:border-slate-700 dark:bg-[#1e293b] dark:hover:bg-[#263348]",
                              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <Icon
                                className="size-3.5 shrink-0 text-[var(--al-on-surface-muted)] transition-colors group-hover:text-[var(--al-gold)]"
                                aria-hidden
                              />
                              <div className="min-w-0">
                                <div className="truncate text-xs font-semibold leading-tight text-[var(--al-on-surface)]">
                                  {item.label}
                                </div>
                                <div className="mt-0.5 truncate text-[11px] leading-snug text-[var(--al-on-surface-muted)]">
                                  {item.description}
                                </div>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1 text-[10px] text-[var(--al-on-surface-muted)]">
                              <KeyCap>G</KeyCap>
                              <span className="px-0.5 text-[10px]">then</span>
                              <KeyCap accent>{item.key}</KeyCap>
                            </div>
                          </Link>
                        </div>
                      );
                    })}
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
              disabled={totalMatches === 0}
              onClick={() => void handleCopyCheatSheet()}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:focus-visible:ring-offset-[#0f172a]",
                totalMatches === 0
                  ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-50 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-500"
                  : copiedCheatSheet
                    ? "cursor-pointer border-emerald-600/40 bg-emerald-50 text-emerald-700 active:scale-[0.985] dark:border-emerald-500/45 dark:bg-[#0f2922] dark:text-emerald-300"
                    : "cursor-pointer border-slate-200 bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)] active:scale-[0.985] dark:border-slate-700 dark:bg-[#1e293b]",
              )}
            >
              {copiedCheatSheet ? (
                <>
                  <Check className="size-3 shrink-0" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="size-3 shrink-0" aria-hidden="true" />
                  <span>
                    {isFiltered
                      ? `Copy Filtered (${totalMatches})`
                      : "Copy Cheat-Sheet"}
                  </span>
                </>
              )}
            </button>
            <button
              type="button"
              data-testid="shortcuts-launch-cmdk"
              onClick={() => {
                playDeskSound("tick");
                closeModal(true);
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
              }}
              className={cn(
                "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 active:scale-[0.985]",
                "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
                "hover:opacity-90",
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
              <span className="hidden sm:inline">· 900ms G chord</span>
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * KeyboardShortcuts — Linear/Bloomberg-style global keyboard navigation (`G` + letter chords)
 * paired with the unified solid-opaque `?` shortcuts reference modal. Strictly ignores
 * modifier combos and editable form fields.
 */
export function KeyboardShortcuts() {
  const router = useRouter();
  const isClient = useIsClient();

  const [chordActive, setChordActive] = React.useState(false);

  const routerRef = React.useRef(router);
  const chordActiveRef = React.useRef(false);
  const chordTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    routerRef.current = router;
  }, [router]);

  const clearChord = React.useCallback(() => {
    if (chordTimerRef.current !== null) {
      window.clearTimeout(chordTimerRef.current);
      chordTimerRef.current = null;
    }
    chordActiveRef.current = false;
    setChordActive(false);
  }, []);

  // Global keyboard handler for `G` -> key navigation chords and chord cancellation on `Escape`.
  React.useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      // Strictly ignore modifier shortcuts (Cmd/Ctrl/Alt) and IME composition.
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) {
        return;
      }

      // Cancel an active chord on Escape (modal dismissal is handled by UnifiedKeyboardShortcutsHost).
      if (event.key === "Escape") {
        if (chordActiveRef.current) {
          clearChord();
        }
        return;
      }

      // Strictly ignore keystrokes inside editable elements or held-key repeats.
      if (
        event.repeat ||
        isEditableTarget(event.target) ||
        isEditableTarget(document.activeElement)
      ) {
        return;
      }

      const lowerKey = event.key.toLowerCase();

      // If waiting for the second key of a `G` chord, navigate on match or cancel cleanly.
      if (chordActiveRef.current) {
        clearChord();
        const match = !event.shiftKey ? GO_TO_BY_KEY[lowerKey] : undefined;
        if (match) {
          event.preventDefault();
          if (getShortcutsModalOpen()) {
            closeKeyboardShortcutsModalForNavigation();
          }
          routerRef.current.push(match.href);
        }
        return;
      }

      // Start `G` navigation chord (900ms window).
      if (lowerKey === "g" && !event.shiftKey) {
        // Avoid starting a background chord when another modal dialog (e.g. CommandPalette) is open.
        const anotherModalOpen =
          !getShortcutsModalOpen() &&
          Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));
        if (anotherModalOpen) return;

        chordActiveRef.current = true;
        setChordActive(true);
        if (chordTimerRef.current !== null) {
          window.clearTimeout(chordTimerRef.current);
        }
        chordTimerRef.current = window.setTimeout(() => {
          chordTimerRef.current = null;
          chordActiveRef.current = false;
          setChordActive(false);
        }, CHORD_TIMEOUT_MS);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      clearChord();
    };
  }, [clearChord]);

  return (
    <>
      <UnifiedKeyboardShortcutsHost onOpen={clearChord} />

      {/* Transient unobtrusive corner chord indicator pill (900ms window after pressing G) */}
      {isClient && chordActive
        ? createPortal(
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-none fixed bottom-5 left-5 z-50 inline-flex items-center gap-2 rounded-full border border-[var(--al-gold)]/45 bg-white px-3 py-1.5 text-xs font-medium text-[var(--al-on-surface)] shadow-xl dark:bg-[#161e2e]"
              style={{ opacity: 1, isolation: "isolate" }}
            >
              <span
                className="size-1.5 rounded-full"
                style={{ backgroundColor: "var(--al-gold)" }}
                aria-hidden
              />
              <KeyCap accent>G</KeyCap>
              <span className="font-mono text-[11px] tracking-tight text-[var(--al-on-surface-muted)]">
                Go to… <span className="font-semibold text-[var(--al-on-surface)]">(H/D/L/R/P/A/S)</span>
              </span>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
