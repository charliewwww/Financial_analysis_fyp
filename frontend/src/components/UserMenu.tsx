"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Briefcase,
  Flame,
  HardDriveDownload,
  NotebookPen,
  Settings,
  Star,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { fetchMe, logout } from "@/lib/api";
import { isAdminRole } from "@/lib/admin";
import {
  playDeskSound,
  toggleDeskSound,
  useDeskSoundEnabled,
} from "@/lib/desk-audio";
import {
  computeDisciplineStreak,
  useDisciplineHistory,
} from "@/lib/discipline-streak-store";
import { usePinnedTickers } from "@/lib/pinned-tickers-store";
import { usePortfolioState } from "@/lib/portfolio-store";
import { useTickerNotes } from "@/lib/ticker-notes-store";
import { ThemeToggle } from "@/components/ThemeToggle";

/**
 * UserMenu — top-right cluster: theme toggle + identity dropdown.
 *
 * Keeps account actions clean (Profile, Operator console when admin, Sign out),
 * surfaces a zero-API-call Personal Workspace Quick-Snapshot strip (streak days,
 * holdings count, pinned count, private notes count — strictly counts only),
 * inline opt-in Desk Audio toggle, and subtle workspace shortcuts to Analysts,
 * Model Settings, and Workspace Backup.
 *
 * If the `/users/me` call fails (dev without Cloudflare Access), we
 * still show the menu in a "guest" shape so navigation works.
 */
export function UserMenu() {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  const portfolioState = usePortfolioState();
  const pinnedTickers = usePinnedTickers();
  const tickerNotes = useTickerNotes();
  const disciplineHistory = useDisciplineHistory();
  const audioEnabled = useDeskSoundEnabled();

  const streakDays = React.useMemo(
    () => computeDisciplineStreak(disciplineHistory).currentStreakDays,
    [disciplineHistory],
  );
  const holdingsCount = portfolioState.holdings.length;
  const pinnedCount = pinnedTickers.length;
  const notesCount = Object.keys(tickerNotes).length;

  const { data } = useQuery({
    queryKey: ["users", "me"],
    queryFn: fetchMe,
    retry: false,
    staleTime: 60_000,
  });

  const qc = useQueryClient();

  function handleToggleDeskAudio() {
    const nextEnabled = toggleDeskSound();
    if (nextEnabled) {
      playDeskSound("tick");
    }
  }

  async function handleSignOut() {
    setOpen(false);
    try {
      await logout();
    } catch {
      // Clear local state and redirect regardless of the network result.
    }
    qc.clear();
    window.location.href = "/login";
  }

  // Close on outside click, and on Escape (restoring focus to the trigger).
  React.useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      const container = ref.current;
      if (!container) return;
      const target = e.target as Node | null;
      const path =
        typeof e.composedPath === "function" ? e.composedPath() : [];
      const clickedInside =
        (target !== null && container.contains(target)) ||
        path.includes(container);
      if (!clickedInside) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const email = data?.email ?? null;
  const initial = (data?.username ?? email ?? "?").charAt(0).toUpperCase();
  const admin = isAdminRole(data?.role);

  return (
    <div className="flex items-center gap-1.5">
      <ThemeToggle />
      <div className="relative" ref={ref}>
        <button
          type="button"
          ref={triggerRef}
          data-testid="user-menu-trigger"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls="user-account-menu"
          aria-label={
            email ? `Account menu (${email})` : "Account menu (guest)"
          }
          title={email ?? "guest"}
          onClick={() => setOpen((v) => !v)}
          className="flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background/60 p-1 transition-colors hover:bg-muted/40 2xl:px-2 2xl:py-1"
        >
          <span
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
            style={{
              background:
                "linear-gradient(135deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
            }}
          >
            {initial}
          </span>
          <span
            data-testid="user-menu-email"
            className="hidden 2xl:inline max-w-[140px] truncate text-xs"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {email ?? "guest"}
          </span>
        </button>

        {open && (
          <div
            id="user-account-menu"
            role="menu"
            aria-label="Account menu"
            data-testid="user-menu-dropdown"
            className="absolute right-0 z-50 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-[var(--al-outline)] bg-white p-1.5 text-sm text-[var(--al-on-surface)] opacity-100 shadow-2xl dark:border-slate-700 dark:bg-[#161e2e]"
            style={{ opacity: 1, isolation: "isolate" }}
          >
            <div
              role="group"
              aria-label="Personal workspace snapshot"
              data-testid="user-menu-workspace-pulse"
              className="mb-1.5 grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-2 dark:border-slate-700/80 dark:bg-[#0f172a]"
            >
              <Link
                href="/profile"
                role="menuitem"
                data-testid="user-menu-pulse-streak"
                onClick={() => setOpen(false)}
                className={
                  streakDays > 0
                    ? "flex min-w-0 items-center gap-1.5 rounded-lg border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-1.5 text-[11px] font-semibold tabular-nums text-[#7c5a00] transition-colors hover:bg-[#fcf2d6] dark:border-[var(--al-gold)]/70 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2f2610]"
                    : "flex min-w-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)] transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#161e2e] dark:hover:border-slate-600 dark:hover:bg-[#1e293b]"
                }
              >
                <Flame
                  className={
                    streakDays > 0
                      ? "size-3.5 shrink-0 text-[var(--al-gold)]"
                      : "size-3.5 shrink-0 text-[var(--al-on-surface-muted)]"
                  }
                  aria-hidden
                />
                <span className="truncate">{`${streakDays}d Streak`}</span>
              </Link>

              <Link
                href="/portfolio"
                role="menuitem"
                data-testid="user-menu-pulse-book"
                onClick={() => setOpen(false)}
                className={
                  holdingsCount > 0
                    ? "flex min-w-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/50 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#161e2e] dark:hover:bg-[#1e293b]"
                    : "flex min-w-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)] transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#161e2e] dark:hover:border-slate-600 dark:hover:bg-[#1e293b]"
                }
              >
                <Briefcase
                  className={
                    holdingsCount > 0
                      ? "size-3.5 shrink-0 text-[var(--al-gold)]"
                      : "size-3.5 shrink-0 text-[var(--al-on-surface-muted)]"
                  }
                  aria-hidden
                />
                <span className="truncate">{`${holdingsCount} Held`}</span>
              </Link>

              <Link
                href="/"
                role="menuitem"
                data-testid="user-menu-pulse-pins"
                onClick={() => setOpen(false)}
                className={
                  pinnedCount > 0
                    ? "flex min-w-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/50 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#161e2e] dark:hover:bg-[#1e293b]"
                    : "flex min-w-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)] transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#161e2e] dark:hover:border-slate-600 dark:hover:bg-[#1e293b]"
                }
              >
                <Star
                  className={
                    pinnedCount > 0
                      ? "size-3.5 shrink-0 fill-current text-[var(--al-gold)]"
                      : "size-3.5 shrink-0 text-[var(--al-on-surface-muted)]"
                  }
                  aria-hidden
                />
                <span className="truncate">{`${pinnedCount} Pinned`}</span>
              </Link>

              <Link
                href="/profile#private-notebook"
                role="menuitem"
                data-testid="user-menu-pulse-notes"
                onClick={() => setOpen(false)}
                className={
                  notesCount > 0
                    ? "flex min-w-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/50 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#161e2e] dark:hover:bg-[#1e293b]"
                    : "flex min-w-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)] transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#161e2e] dark:hover:border-slate-600 dark:hover:bg-[#1e293b]"
                }
              >
                <NotebookPen
                  className={
                    notesCount > 0
                      ? "size-3.5 shrink-0 text-[var(--al-gold)]"
                      : "size-3.5 shrink-0 text-[var(--al-on-surface-muted)]"
                  }
                  aria-hidden
                />
                <span className="truncate">{`${notesCount} Notes`}</span>
              </Link>
            </div>

            <Link
              href="/profile"
              role="menuitem"
              className="block rounded-xl px-3 py-2 text-[var(--al-on-surface)] transition-colors hover:bg-slate-100 dark:hover:bg-[#1e293b]"
              onClick={() => setOpen(false)}
            >
              Profile
            </Link>
            {admin && (
              <Link
                href="/admin"
                role="menuitem"
                className="block rounded-xl px-3 py-2 text-[var(--al-on-surface)] transition-colors hover:bg-slate-100 dark:hover:bg-[#1e293b]"
                onClick={() => setOpen(false)}
              >
                <span className="al-eyebrow mr-2">admin</span>
                Operator console
              </Link>
            )}
            <div
              role="separator"
              className="my-1.5 border-t border-slate-200 dark:border-slate-700"
            />
            <Link
              href="/agents"
              role="menuitem"
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-muted-foreground transition-colors hover:bg-slate-100 hover:text-foreground dark:hover:bg-[#1e293b]"
              onClick={() => setOpen(false)}
            >
              <Users className="size-3.5 shrink-0" aria-hidden />
              <span>Analysts</span>
            </Link>
            <Link
              href="/settings"
              role="menuitem"
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-muted-foreground transition-colors hover:bg-slate-100 hover:text-foreground dark:hover:bg-[#1e293b]"
              onClick={() => setOpen(false)}
            >
              <Settings className="size-3.5 shrink-0" aria-hidden />
              <span>Model Settings</span>
            </Link>
            <Link
              href="/profile#workspace-backup"
              data-testid="user-menu-backup-link"
              role="menuitem"
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-muted-foreground transition-colors hover:bg-slate-100 hover:text-foreground dark:hover:bg-[#1e293b]"
              onClick={() => setOpen(false)}
            >
              <HardDriveDownload className="size-3.5 shrink-0" aria-hidden />
              <span>Workspace Backup</span>
            </Link>
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={audioEnabled}
              data-testid="user-menu-audio-toggle"
              onClick={handleToggleDeskAudio}
              className={
                audioEnabled
                  ? "mt-1 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-2 text-left text-xs font-medium text-[#7c5a00] transition-colors hover:bg-[#fcf2d6] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2f2610]"
                  : "mt-1 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-medium text-[var(--al-on-surface)] transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-[#0f172a] dark:hover:bg-[#1e293b]"
              }
            >
              <span className="flex min-w-0 items-center gap-2">
                {audioEnabled ? (
                  <Volume2
                    className="size-3.5 shrink-0 text-[var(--al-gold)]"
                    aria-hidden
                  />
                ) : (
                  <VolumeX
                    className="size-3.5 shrink-0 text-[var(--al-on-surface-muted)]"
                    aria-hidden
                  />
                )}
                <span className="truncate">Desk Audio</span>
              </span>
              <span
                className={
                  audioEnabled
                    ? "shrink-0 rounded-full border border-[var(--al-gold)] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-[#7c5a00] dark:bg-[#161e2e] dark:text-[#f5d57a]"
                    : "shrink-0 rounded-full border border-slate-300 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-[var(--al-on-surface-muted)] dark:border-slate-600 dark:bg-[#161e2e]"
                }
              >
                {audioEnabled ? "On" : "Muted"}
              </span>
            </button>
            <div
              role="separator"
              className="my-1.5 border-t border-slate-200 dark:border-slate-700"
            />
            <button
              type="button"
              role="menuitem"
              onClick={handleSignOut}
              className="block w-full cursor-pointer rounded-xl px-3 py-2 text-left text-[var(--al-on-surface)] transition-colors hover:bg-slate-100 dark:hover:bg-[#1e293b]"
            >
              Sign out
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
