"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Keyboard, Search, X } from "lucide-react";

import { playDeskSound } from "@/lib/desk-audio";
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

const SHORTCUT_ENTRIES: readonly ShortcutEntry[] = [
  {
    id: "command-palette",
    keys: ["⌘K", "Ctrl+K"],
    separator: "/",
    title: "Bilingual Ticker, Pair Compare & Workflow Palette",
    detail:
      "Search US/HKEX tickers (NVDA, 騰訊, 0700.HK), pairs (NVDA vs 0700.HK · NVDA vs MSFT), YOUR NOTES (筆記), PINNED IDEAS (書籤), and Guided Demo",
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

  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : uncontrolledOpen;

  const openRef = React.useRef(isOpen);
  const onOpenChangeRef = React.useRef(onOpenChange);
  const closeButtonRef = React.useRef<HTMLButtonElement>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    openRef.current = isOpen;
  }, [isOpen]);

  React.useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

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

      if (!isControlled) {
        setUncontrolledOpen(next);
      }
      onOpenChangeRef.current?.(next);
    },
    [isControlled],
  );

  const handleLaunchCommandPalette = React.useCallback(() => {
    playDeskSound("tick");
    previousFocusRef.current = null;
    setOpenState(false);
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
  }, [setOpenState]);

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
        setOpenState(false);
        return;
      }

      if (
        event.repeat ||
        isEditableElement(event.target) ||
        isEditableElement(document.activeElement)
      ) {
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
  }, [setOpenState]);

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
      {/* Separate backdrop button with blur so the solid modal surface never uses backdrop-filter */}
      <button
        type="button"
        aria-label="Close keyboard shortcuts backdrop"
        data-testid="keyboard-shortcuts-backdrop"
        onClick={() => setOpenState(false)}
        className="fixed inset-0 cursor-default bg-black/40 backdrop-blur-sm dark:bg-black/60"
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
            onClick={() => setOpenState(false)}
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
          <div
            role="list"
            aria-label="Available keyboard shortcuts"
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
          >
            {SHORTCUT_ENTRIES.map((entry, entryIdx) => (
              <ShortcutCard
                key={entry.id}
                entry={entry}
                spanFull={
                  SHORTCUT_ENTRIES.length % 2 === 1 &&
                  entryIdx === SHORTCUT_ENTRIES.length - 1
                }
              />
            ))}
          </div>

          <section
            aria-label="Decision Desk and Notes shortcuts"
            data-testid="shortcuts-desk-notes-section"
            className="space-y-2 border-t border-slate-200 pt-3.5 dark:border-slate-700"
          >
            <div className="flex items-center justify-between gap-2">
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
              {DESK_AND_NOTES_SHORTCUT_ENTRIES.map((entry, entryIdx) => (
                <ShortcutCard
                  key={entry.id}
                  entry={entry}
                  spanFull={
                    DESK_AND_NOTES_SHORTCUT_ENTRIES.length % 2 === 1 &&
                    entryIdx === DESK_AND_NOTES_SHORTCUT_ENTRIES.length - 1
                  }
                />
              ))}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-[var(--al-on-surface-muted)] sm:px-5 dark:border-slate-700 dark:bg-[#0f172a]">
          <span className="min-w-0">Paused automatically while typing in inputs or forms.</span>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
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
