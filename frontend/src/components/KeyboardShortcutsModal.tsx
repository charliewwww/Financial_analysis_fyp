"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Keyboard, X } from "lucide-react";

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
  scope: "Global" | "/signals · /list" | "Drawers" | "30s Brief";
  accent?: boolean;
}

const SHORTCUT_ENTRIES: readonly ShortcutEntry[] = [
  {
    id: "command-palette",
    keys: ["⌘K", "Ctrl+K"],
    separator: "/",
    title: "Command Palette & Pair Compare",
    detail: "Open Command Palette & Pair Compare (NVDA vs MSFT)",
    scope: "Global",
    accent: true,
  },
  {
    id: "signals-step",
    keys: ["J", "K"],
    separator: "/",
    title: "Row Navigation",
    detail: "Step down / up rows in Library (/signals) & Watchlist (/list)",
    scope: "/signals · /list",
  },
  {
    id: "signals-inspect",
    keys: ["I"],
    title: "Quick-Inspect & 30s Brief",
    detail: "Open Quick-Inspect (/signals) or 30s Instant Brief (/list) on focused row",
    scope: "/signals · /list",
  },
  {
    id: "drawer-step",
    keys: ["←", "→"],
    separator: "/",
    title: "Blitz & Drawer Stepper",
    detail: "Step Prev / Next stock inside 30s Instant Brief & Quick-Inspect Drawers",
    scope: "Drawers",
  },
  {
    id: "commute-blitz-review",
    keys: ["R"],
    title: "Mark Reviewed & Advance",
    detail: "Mark stock reviewed & auto-advance inside 30s Instant Brief (Commute Blitz)",
    scope: "30s Brief",
  },
  {
    id: "escape-dismiss",
    keys: ["Esc"],
    title: "Dismiss Active Surface",
    detail: "Close any open drawer, modal, or clear keyboard focus",
    scope: "Global",
  },
  {
    id: "toggle-cheatsheet",
    keys: ["?"],
    title: "Keyboard Shortcuts Guide",
    detail: "Toggle this Keyboard Shortcuts guide",
    scope: "Global",
    accent: true,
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
          ? "border-[var(--al-gold)]/45 bg-[var(--al-gold-container)]/70 text-[var(--al-gold)]"
          : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]",
      )}
    >
      {children}
    </kbd>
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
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
        className={cn(
          "relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--al-outline)]",
          "bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] shadow-[var(--al-shadow-premium)]",
        )}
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
        <div className="flex items-center justify-between gap-3 border-b border-[var(--al-outline)] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-[var(--al-gold)]/35 bg-[var(--al-gold-container)]/70 text-[var(--al-gold)]">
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
              "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--al-outline)]",
              "bg-[var(--al-surface)] text-[var(--al-on-surface-muted)] transition-colors duration-150",
              "hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
            )}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        {/* 2-Column Institutional Shortcut Grid */}
        <div className="max-h-[75vh] overflow-y-auto p-5">
          <div
            role="list"
            aria-label="Available keyboard shortcuts"
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
          >
            {SHORTCUT_ENTRIES.map((entry, entryIdx) => (
              <div
                key={entry.id}
                role="listitem"
                className={cn(
                  "flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface)] px-3.5 py-3",
                  SHORTCUT_ENTRIES.length % 2 === 1 && entryIdx === SHORTCUT_ENTRIES.length - 1
                    ? "sm:col-span-2"
                    : "",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                    {entry.scope}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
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
                  <div className="text-xs font-semibold leading-snug text-[var(--al-on-surface)]">
                    {entry.title}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-[var(--al-on-surface-muted)]">
                    {entry.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)] bg-[var(--al-surface)] px-5 py-2.5 text-[11px] text-[var(--al-on-surface-muted)]">
          <span>Paused automatically while typing in inputs or forms.</span>
          <span className="inline-flex items-center gap-1.5 font-mono">
            <span>Press</span>
            <KeyCap accent>?</KeyCap>
            <span>anytime</span>
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
