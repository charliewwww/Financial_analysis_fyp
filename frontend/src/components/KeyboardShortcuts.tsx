"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  Compass,
  Eye,
  HelpCircle,
  Home,
  Keyboard,
  Search,
  Star,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";

const CHORD_TIMEOUT_MS = 900;

export const KEYBOARD_SHORTCUTS_EVENT = "marketpulse:keyboard-shortcuts-toggle";

/** Programmatically toggle the global Keyboard Shortcuts overlay (e.g. from a footer hint button). */
export function triggerKeyboardShortcutsModal(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(KEYBOARD_SHORTCUTS_EVENT));
  }
}

interface GoToShortcut {
  key: string;
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
}

const GO_TO_SHORTCUTS: GoToShortcut[] = [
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
];

interface SingleKeyShortcut {
  key: string;
  label: string;
  description: string;
  icon: LucideIcon;
}

const SIGNALS_TRIAGE_SHORTCUTS: SingleKeyShortcut[] = [
  {
    key: "J",
    label: "Next signal card",
    description: "Advance keyboard focus to the next visible signal",
    icon: ArrowDown,
  },
  {
    key: "K",
    label: "Previous signal card",
    description: "Move keyboard focus to the previous visible signal",
    icon: ArrowUp,
  },
  {
    key: "I",
    label: "Quick inspect focused card",
    description: "Open the Quick-Inspect drawer on the focused signal",
    icon: Eye,
  },
];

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
        "inline-flex min-w-[1.5rem] items-center justify-center rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-bold leading-none shadow-2xs",
        accent
          ? "border-[var(--al-gold)]/45 bg-[var(--al-gold-container)] text-[var(--al-gold)]"
          : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)]",
      )}
    >
      {children}
    </kbd>
  );
}

/**
 * KeyboardShortcuts — Linear/Bloomberg-style global keyboard navigation (`G` + letter chords)
 * and `?` shortcuts help modal. Strictly ignores modifier combos and editable form fields.
 */
export function KeyboardShortcuts() {
  const router = useRouter();
  const isClient = useIsClient();

  const [open, setOpen] = React.useState(false);
  const [chordActive, setChordActive] = React.useState(false);

  const openRef = React.useRef(false);
  const chordActiveRef = React.useRef(false);
  const chordTimerRef = React.useRef<number | null>(null);
  const closeButtonRef = React.useRef<HTMLButtonElement>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    openRef.current = open;
  }, [open]);

  const clearChord = React.useCallback(() => {
    if (chordTimerRef.current !== null) {
      window.clearTimeout(chordTimerRef.current);
      chordTimerRef.current = null;
    }
    chordActiveRef.current = false;
    setChordActive(false);
  }, []);

  const closeModal = React.useCallback(() => {
    setOpen(false);
    const prev = previousFocusRef.current;
    previousFocusRef.current = null;
    if (prev && typeof prev.focus === "function" && prev.isConnected) {
      requestAnimationFrame(() => prev.focus());
    }
  }, []);

  const toggleModal = React.useCallback(() => {
    clearChord();
    setOpen((prev) => {
      if (!prev) {
        previousFocusRef.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        return true;
      }
      const prevEl = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prevEl && typeof prevEl.focus === "function" && prevEl.isConnected) {
        requestAnimationFrame(() => prevEl.focus());
      }
      return false;
    });
  }, [clearChord]);

  // Listen for footer hint button / programmatic toggle events.
  React.useEffect(() => {
    const handleToggleEvent = () => toggleModal();
    window.addEventListener(KEYBOARD_SHORTCUTS_EVENT, handleToggleEvent);
    return () => window.removeEventListener(KEYBOARD_SHORTCUTS_EVENT, handleToggleEvent);
  }, [toggleModal]);

  // Global keyboard handler for `?` overlay toggle, `Escape` dismissal, and `G` -> key chords.
  React.useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      // Strictly ignore modifier shortcuts (Cmd/Ctrl/Alt) and IME composition.
      if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) {
        return;
      }

      // Allow Escape to dismiss an open shortcuts modal or cancel an active chord.
      if (event.key === "Escape") {
        if (openRef.current) {
          event.preventDefault();
          closeModal();
          return;
        }
        if (chordActiveRef.current) {
          clearChord();
        }
        return;
      }

      // Strictly ignore keystrokes inside editable elements or held-key repeats.
      if (event.repeat || isEditableTarget(event.target)) {
        return;
      }

      // `?` toggles the Keyboard Shortcuts Overlay Modal.
      if (event.key === "?") {
        event.preventDefault();
        toggleModal();
        return;
      }

      const lowerKey = event.key.toLowerCase();

      // If waiting for the second key of a `G` chord, navigate on match or cancel cleanly.
      if (chordActiveRef.current) {
        clearChord();
        const match = !event.shiftKey ? GO_TO_BY_KEY[lowerKey] : undefined;
        if (match) {
          event.preventDefault();
          if (openRef.current) {
            setOpen(false);
            previousFocusRef.current = null;
          }
          router.push(match.href);
        }
        return;
      }

      // Start `G` navigation chord (900ms window).
      if (lowerKey === "g" && !event.shiftKey) {
        // Avoid starting a background chord when another modal dialog (e.g. CommandPalette) is open.
        const anotherModalOpen =
          !openRef.current &&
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
  }, [clearChord, closeModal, router, toggleModal]);

  // Lock body scroll and focus close button while the overlay modal is open.
  React.useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!isClient) return null;

  return (
    <>
      {/* Transient unobtrusive corner chord indicator pill (900ms window after pressing G) */}
      {chordActive
        ? createPortal(
            <div
              role="status"
              aria-live="polite"
              className={cn(
                "al-glass pointer-events-none fixed bottom-5 left-5 z-50 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium shadow-[var(--al-shadow-hover)] backdrop-blur-md",
                "border-[var(--al-gold)]/45 bg-[var(--al-surface-elevated)]/95 text-[var(--al-on-surface)]",
              )}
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

      {/* Sleek .al-glass Keyboard Shortcuts Overlay Modal */}
      {open
        ? createPortal(
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4 py-6 backdrop-blur-sm dark:bg-black/65"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                  closeModal();
                }
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Keyboard shortcuts"
                className={cn(
                  "al-glass relative w-full max-w-lg overflow-hidden rounded-2xl border",
                  "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]",
                  "shadow-[var(--al-shadow-premium)]",
                )}
              >
                {/* Gold hairline accent */}
                <div
                  aria-hidden
                  className="h-[2px] w-full"
                  style={{
                    background:
                      "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
                  }}
                />

                {/* Modal Header */}
                <div className="flex items-center justify-between gap-3 border-b border-[var(--al-outline)] px-5 py-4">
                  <div className="flex items-center gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-[var(--al-gold)]/35 bg-[var(--al-gold-container)] text-[var(--al-gold)]">
                      <Keyboard className="size-4" aria-hidden />
                    </span>
                    <div>
                      <div className="al-eyebrow">Quick navigation</div>
                      <h2 className="font-heading text-base font-extrabold tracking-tight">
                        Keyboard Shortcuts
                      </h2>
                    </div>
                  </div>
                  <button
                    ref={closeButtonRef}
                    type="button"
                    onClick={closeModal}
                    aria-label="Close keyboard shortcuts"
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-[10px] font-semibold",
                      "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
                      "transition-colors duration-150 hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    )}
                  >
                    <span>ESC</span>
                    <X className="size-3.5" aria-hidden />
                  </button>
                </div>

                {/* Modal Body */}
                <div className="max-h-[70vh] space-y-5 overflow-y-auto px-5 py-4">
                  {/* Global Commands */}
                  <section aria-label="Global shortcuts" className="space-y-2">
                    <div className="al-eyebrow">Global</div>
                    <div className="divide-y divide-[var(--al-outline)]/70 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)]/70">
                      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Search className="size-3.5 shrink-0 text-[var(--al-gold)]" aria-hidden />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold leading-tight">Command Palette</div>
                            <div className="text-[11px] text-[var(--al-on-surface-muted)]">
                              Jump to any ticker, workspace, or theme action
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <KeyCap accent>⌘K</KeyCap>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <HelpCircle
                            className="size-3.5 shrink-0 text-[var(--al-gold)]"
                            aria-hidden
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold leading-tight">Toggle Help</div>
                            <div className="text-[11px] text-[var(--al-on-surface-muted)]">
                              Open or dismiss this keyboard shortcuts reference
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <KeyCap accent>?</KeyCap>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Signals Triage */}
                  <section aria-label="Signals triage shortcuts" className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="al-eyebrow">Signals Triage</span>
                      <span className="font-mono text-[10px] text-[var(--al-on-surface-muted)]">
                        On /signals
                      </span>
                    </div>
                    <div className="divide-y divide-[var(--al-outline)]/70 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)]/70">
                      {SIGNALS_TRIAGE_SHORTCUTS.map((item) => {
                        const Icon = item.icon;
                        return (
                          <div
                            key={item.key}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <Icon
                                className="size-3.5 shrink-0 text-[var(--al-gold)]"
                                aria-hidden
                              />
                              <div className="min-w-0">
                                <div className="text-sm font-semibold leading-tight text-[var(--al-on-surface)]">
                                  {item.label}
                                </div>
                                <div className="text-[11px] text-[var(--al-on-surface-muted)]">
                                  {item.description}
                                </div>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <KeyCap accent>{item.key}</KeyCap>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Go To Workspaces */}
                  <section aria-label="Workspace navigation chords" className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="al-eyebrow">Go to workspace</span>
                      <span className="font-mono text-[10px] text-[var(--al-on-surface-muted)]">
                        Press G, then key
                      </span>
                    </div>
                    <div className="divide-y divide-[var(--al-outline)]/70 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)]/70">
                      {GO_TO_SHORTCUTS.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => {
                              setOpen(false);
                              previousFocusRef.current = null;
                              router.push(item.href);
                            }}
                            className={cn(
                              "group flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors duration-150",
                              "first:rounded-t-xl last:rounded-b-xl",
                              "hover:bg-[var(--al-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--al-gold)]/50",
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <Icon
                                className="size-3.5 shrink-0 text-[var(--al-on-surface-muted)] transition-colors group-hover:text-[var(--al-gold)]"
                                aria-hidden
                              />
                              <div className="min-w-0">
                                <div className="text-sm font-semibold leading-tight text-[var(--al-on-surface)]">
                                  {item.label}
                                </div>
                                <div className="truncate text-[11px] text-[var(--al-on-surface-muted)]">
                                  {item.description}
                                </div>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-1 text-[10px] text-[var(--al-on-surface-muted)]">
                              <KeyCap>G</KeyCap>
                              <span className="px-0.5 text-[10px]">then</span>
                              <KeyCap accent>{item.key}</KeyCap>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </div>

                {/* Subtle Footer */}
                <div className="flex items-center justify-between gap-2 border-t border-[var(--al-outline)] bg-[var(--al-surface-card)]/50 px-5 py-2.5 text-[11px] text-[var(--al-on-surface-muted)]">
                  <span>Shortcuts pause automatically while typing in inputs.</span>
                  <span className="hidden font-mono sm:inline">900ms chord window</span>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
