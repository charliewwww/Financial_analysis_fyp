"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { RotateCw } from "lucide-react";

import { ApiError, fetchMe } from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/BrandMark";
import { Skeleton } from "@/components/ui/skeleton";

/** Route prefixes that never require authentication. */
const PUBLIC_PREFIXES = ["/login", "/signup"] as const;

function normalizeAuthPathname(pathname: string): string {
  let normalized = pathname.trim();
  while (normalized.length > 1 && normalized.endsWith("/")) {
    normalized = normalized.slice(0, -1);
  }
  return normalized;
}

/**
 * Pure route classifier for public authentication pages (`/login`, `/signup`,
 * and nested sub-paths such as `/login/callback` or `/signup/step-2`) with
 * trailing-slash tolerance.
 */
export function isPublicAuthPath(pathname: string | null): boolean {
  if (!pathname) return false;
  const normalized = normalizeAuthPathname(pathname);
  if (!normalized) return false;
  return PUBLIC_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}

/**
 * A generic solid page skeleton shown while we verify the session (and on first
 * paint before data arrives). It mimics the common page shape—eyebrow +
 * title + subtitle, a row of metric tiles, and a large content block—so a
 * cold load reads as "content is coming" rather than a blank "Loading…".
 */
function AppSkeleton() {
  return (
    <div
      className="min-w-0 max-w-full space-y-6"
      aria-busy="true"
      aria-label="Loading…"
    >
      <div className="space-y-3">
        <Skeleton className="h-3.5 w-32" />
        <Skeleton className="h-9 w-2/3 max-w-md" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Skeleton className="h-20 rounded-2xl" />
        <Skeleton className="h-20 rounded-2xl" />
        <Skeleton className="h-20 rounded-2xl" />
        <Skeleton className="h-20 rounded-2xl" />
      </div>
      <Skeleton className="h-80 w-full rounded-2xl" />
    </div>
  );
}

/**
 * AuthGate — keeps signed-out users out of the app.
 *
 * It reads the current user from `/users/me`. If the server says we're not
 * authenticated (401/403), it sends the browser to `/login`. Public routes
 * (the login and signup flows) render straight through, so there's no redirect
 * loop. Transient network or server errors present a solid editorial recovery
 * card with 1-click retry instead of stranding the user.
 *
 * In local development the backend returns a dev identity, so this never blocks
 * you while building.
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isPublic = isPublicAuthPath(pathname);

  const [retrySnapshot, setRetrySnapshot] = React.useState<{
    errorDetail: string | null;
  } | null>(null);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["users", "me"],
    queryFn: fetchMe,
    retry: false,
    staleTime: 60_000,
    enabled: !isPublic,
  });

  const unauthenticated =
    isError &&
    error instanceof ApiError &&
    (error.status === 401 || error.status === 403);

  React.useEffect(() => {
    if (!isPublic && unauthenticated) {
      router.replace("/login");
    }
  }, [isPublic, unauthenticated, router]);

  if (isPublic) return <>{children}</>;

  if (unauthenticated) {
    return (
      <div className="flex min-h-[40vh] w-full min-w-0 max-w-full items-center justify-center px-4">
        <div
          data-testid="auth-gate-redirect"
          role="status"
          aria-live="polite"
          className="inline-flex min-w-0 max-w-full items-center gap-2.5 rounded-full border border-[var(--al-outline)] bg-white px-5 py-3 text-sm font-medium text-[var(--al-on-surface)] shadow-[var(--al-shadow-premium)] dark:border-slate-700 dark:bg-[#161e2e]"
        >
          <BrandMark size={20} className="shrink-0" />
          <span className="truncate">Redirecting to sign in…</span>
        </div>
      </div>
    );
  }

  const showErrorCard = isError || (retrySnapshot !== null && !data);

  if (showErrorCard) {
    const liveErrorDetail =
      error instanceof Error && error.message.trim().length > 0
        ? error.message.trim()
        : null;
    const errorDetail = liveErrorDetail ?? retrySnapshot?.errorDetail ?? null;
    const retrying = isFetching || retrySnapshot !== null;

    const handleRetry = () => {
      playDeskSound("tick");
      setRetrySnapshot({ errorDetail });
      void refetch().finally(() => {
        if (mountedRef.current) {
          setRetrySnapshot(null);
        }
      });
    };

    return (
      <div className="flex min-h-[45vh] w-full min-w-0 max-w-full items-center justify-center px-4 py-8">
        <div
          data-testid="auth-gate-error-card"
          role="alert"
          className="w-full min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-6 text-center shadow-[var(--al-shadow-premium)] sm:max-w-md sm:p-8 dark:border-slate-700 dark:bg-[#161e2e]"
        >
          <div className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl border border-[var(--al-gold)] bg-[#fef9eb] shadow-[var(--al-shadow-gold)] dark:bg-[#241d0c]">
            <BrandMark size={32} />
          </div>

          <div className="mt-4 space-y-1.5">
            <p className="al-eyebrow">Session status</p>
            <h2 className="font-heading break-words text-lg font-extrabold tracking-tight text-[var(--al-on-surface)]">
              Session check interrupted
            </h2>
          </div>

          <p className="mt-2.5 break-words text-sm leading-6 text-[var(--al-on-surface-muted)]">
            Couldn&apos;t verify your session. Retry below or refresh the page
            to try again.
          </p>

          {errorDetail ? (
            <p
              data-testid="auth-gate-error-detail"
              className="mt-4 rounded-xl border border-[var(--al-outline)] bg-[#f8fafc] px-3.5 py-2.5 text-xs leading-5 text-[var(--al-on-surface-muted)] break-words dark:border-slate-700 dark:bg-[#0f172a]"
            >
              {errorDetail}
            </p>
          ) : null}

          <div className="mt-6 flex justify-center">
            <button
              type="button"
              data-testid="auth-gate-retry-btn"
              disabled={retrying}
              aria-busy={retrying}
              onClick={handleRetry}
              className={cn(
                "al-print-hide print:hidden inline-flex min-w-0 max-w-full cursor-pointer items-center justify-center gap-2 rounded-full border px-5 py-2.5 text-sm font-semibold shadow-xs",
                "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf3d0]",
                "dark:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312710]",
                "transition-all duration-150 active:scale-[0.985]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                "disabled:cursor-not-allowed disabled:opacity-65",
              )}
            >
              <RotateCw
                className={cn("size-4 shrink-0", retrying && "animate-spin")}
                aria-hidden="true"
              />
              <span>{retrying ? "Retrying…" : "Retry Session"}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isLoading || !data) return <AppSkeleton />;
  return <>{children}</>;
}
