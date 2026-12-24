"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";

import { fetchMe } from "@/lib/api";
import { isAdminRole } from "@/lib/admin";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * RequireAdmin — gate component for operator-only surfaces.
 *
 * Behaviour:
 *  • While the current user is being fetched, render a solid editorial skeleton
 *    so we don't flash the protected UI nor a 403 wrongly.
 *  • If `/users/me` fails (e.g. unauthenticated), or the signed-in account does
 *    not carry the server-verified `admin` role, render a calm-luxury solid 403
 *    operator panel with clear navigation actions.
 *  • Otherwise render `children`.
 *
 * This is a defence-in-depth measure: the backend is the real authority
 * and must reject non-admin requests on its own. The component just keeps
 * non-admin users from seeing buttons that wouldn't work anyway.
 */
export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["users", "me"],
    queryFn: fetchMe,
    retry: false,
    staleTime: 60_000,
  });

  if (isLoading) {
    return (
      <div
        data-testid="require-admin-skeleton"
        aria-busy="true"
        aria-label="Checking operator access…"
        className="mx-auto mt-12 w-full min-w-0 max-w-full space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-6 shadow-[var(--al-shadow-premium)] sm:max-w-xl sm:p-8 dark:bg-[#161e2e]"
      >
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  const rawRole = !isError && data ? data.role : null;
  const role = typeof rawRole === "string" && rawRole.trim().length > 0 ? rawRole.trim() : null;
  const signedInEmail =
    !isError && typeof data?.email === "string" && data.email.trim().length > 0
      ? data.email.trim()
      : null;

  if (!isAdminRole(role)) {
    return (
      <div
        data-testid="require-admin-forbidden"
        role="alert"
        className="mx-auto mt-12 w-full min-w-0 max-w-full space-y-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-6 text-center shadow-[var(--al-shadow-premium)] sm:max-w-xl sm:p-8 dark:bg-[#161e2e]"
      >
        <div className="mx-auto inline-flex size-11 items-center justify-center rounded-full border border-[var(--al-gold)]/40 bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]">
          <ShieldAlert className="size-5" aria-hidden="true" />
        </div>

        <div className="space-y-1.5">
          <div className="al-eyebrow">403 — Operator only</div>
          <h1 className="font-heading text-2xl font-extrabold tracking-tight text-[var(--al-on-surface)]">
            Admin access required
          </h1>
        </div>

        <p className="text-sm leading-6 text-[var(--al-on-surface-muted)]">
          This surface is reserved for system operators. If you think you
          should have access, contact the workspace administrator.
        </p>

        {signedInEmail ? (
          <div className="flex justify-center">
            <span
              data-testid="require-admin-identity"
              className="inline-flex min-w-0 max-w-full items-center rounded-full border border-[var(--al-outline)] bg-[#f8fafc] px-3.5 py-1 text-xs font-medium text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]"
            >
              <span className="truncate">
                Signed in as {signedInEmail} · {role ?? "member"}
              </span>
            </span>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full al-gold-gradient px-4 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
          >
            ← Back to Today
          </Link>
          <Link
            href="/settings"
            data-testid="require-admin-settings-link"
            className="inline-flex items-center gap-2 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-2 text-sm font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/50 hover:bg-[var(--al-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
          >
            Model Settings
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
