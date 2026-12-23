"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Settings, Users } from "lucide-react";
import { fetchMe, logout } from "@/lib/api";
import { isAdminRole } from "@/lib/admin";
import { ThemeToggle } from "@/components/ThemeToggle";

/**
 * UserMenu — top-right cluster: theme toggle + identity dropdown.
 *
 * Keeps account actions clean (Profile, Operator console when admin, Sign out)
 * plus subtle workspace shortcuts to Analysts and Model Settings.
 *
 * If the `/users/me` call fails (dev without Cloudflare Access), we
 * still show the menu in a "guest" shape so navigation works.
 */
export function UserMenu() {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  const { data } = useQuery({
    queryKey: ["users", "me"],
    queryFn: fetchMe,
    retry: false,
    staleTime: 60_000,
  });

  const qc = useQueryClient();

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
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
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
            className="absolute right-0 z-50 mt-2 w-56 rounded-2xl border border-[var(--al-outline)] bg-white p-1.5 text-sm text-[var(--al-on-surface)] opacity-100 shadow-2xl dark:border-slate-700 dark:bg-[#161e2e]"
            style={{ opacity: 1, isolation: "isolate" }}
          >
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
