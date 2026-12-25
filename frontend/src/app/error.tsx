"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Check, Copy, Home, RotateCw } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

const ROUTE_ERROR_TITLE = "This view ran into a problem";
const MAX_SANITIZED_MESSAGE_LENGTH = 240;

interface RouteErrorRecovery {
  hint: string;
  tone: "rose" | "amber";
  showSettingsLink: boolean;
}

function stripControlChars(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    out += code < 0x20 || code === 0x7f ? " " : input[i];
  }
  return out;
}

function normalizeRouteErrorText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return stripControlChars(raw).replace(/\s+/g, " ").trim();
}

function sanitizeRouteErrorMessage(raw: unknown): string {
  const collapsed = normalizeRouteErrorText(raw);
  if (!collapsed) return "";
  if (collapsed.length <= MAX_SANITIZED_MESSAGE_LENGTH) {
    return collapsed;
  }
  return `${collapsed.slice(0, MAX_SANITIZED_MESSAGE_LENGTH - 1).trimEnd()}…`;
}

function classifyRouteErrorRecovery(
  message: string,
): RouteErrorRecovery | null {
  const normalized = message.trim().toLowerCase();
  if (!normalized) return null;

  if (
    /\b401\b|\b403\b|api[\s_-]?key|unauthorized|forbidden|invalid key|auth(?:entication)? failed/.test(
      normalized,
    )
  ) {
    return {
      hint: "API authentication rejected — verify your provider key in Settings.",
      tone: "rose",
      showSettingsLink: true,
    };
  }

  if (
    /\b429\b|rate[\s_-]?limit|too many requests|quota exceeded/.test(normalized)
  ) {
    return {
      hint: "Provider rate limit reached — wait 30s and retry, or switch models.",
      tone: "amber",
      showSettingsLink: false,
    };
  }

  if (
    /\b503\b|ollama|econnrefused|connection refused|winerror 10061|engine offline|provider offline|service unavailable|\b11434\b/.test(
      normalized,
    )
  ) {
    return {
      hint: "Analysis engine appears offline — start Ollama or switch provider in Settings.",
      tone: "rose",
      showSettingsLink: true,
    };
  }

  if (
    /\b504\b|timeout|timed out|gateway timeout|deadline exceeded/.test(
      normalized,
    )
  ) {
    return {
      hint: "Upstream request timed out — retry now or switch to a faster model in Settings.",
      tone: "amber",
      showSettingsLink: true,
    };
  }

  if (
    /failed to fetch|networkerror|network error|load failed|err_connection/.test(
      normalized,
    )
  ) {
    return {
      hint: "Cannot reach the MarketPulse API — check your connection or endpoint in Settings.",
      tone: "rose",
      showSettingsLink: true,
    };
  }

  return null;
}

function sanitizeRouteErrorDigest(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return stripControlChars(raw).replace(/\s+/g, " ").trim();
}

function buildRouteErrorDiagnosticsMarkdown(
  message: string,
  digest: string,
): string {
  const lines = [
    "# MarketPulse Route Error Diagnostics",
    "",
    `- **Issue:** ${ROUTE_ERROR_TITLE}`,
  ];
  if (message.length > 0) {
    lines.push(`- **Message:** ${message}`);
  }
  if (digest.length > 0) {
    lines.push(`- **Reference:** ${digest}`);
  }
  return lines.join("\n");
}

/**
 * Route-segment error boundary.
 *
 * Catches render/runtime errors inside any page so a single broken component
 * never white-screens the whole app. The header, nav and footer from the root
 * layout stay in place — the user can recover with one click or copy compact
 * Markdown diagnostics.
 */
export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    // Surface to the console for debugging; wire to a real reporter (Sentry, etc.) later.
    console.error("Route error boundary caught:", error);
  }, [error]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const fullNormalizedMessage = normalizeRouteErrorText(error?.message);
  const sanitizedMessage = sanitizeRouteErrorMessage(error?.message);
  const trimmedDigest = sanitizeRouteErrorDigest(error?.digest);
  const recovery = classifyRouteErrorRecovery(fullNormalizedMessage);

  const handleRetry = () => {
    playDeskSound("tick");
    reset();
  };

  const handleCopyDiagnostics = async () => {
    let ok = false;
    try {
      ok = await copyTextToClipboard(
        buildRouteErrorDiagnosticsMarkdown(sanitizedMessage, trimmedDigest),
      );
    } catch {
      ok = false;
    }
    if (!ok || !mountedRef.current) return;

    playDeskSound("tick");
    setCopied(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      copyTimerRef.current = null;
      if (mountedRef.current) {
        setCopied(false);
      }
    }, 2000);
  };

  return (
    <div className="flex min-h-[60vh] w-full min-w-0 max-w-full items-center justify-center overflow-x-clip px-4 py-8">
      <div
        role="alert"
        data-testid="route-error-card"
        className="flex w-full max-w-md min-w-0 flex-col items-center gap-4 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-6 text-center shadow-[var(--al-shadow-premium)] sm:p-8 dark:bg-[#161e2e]"
      >
        <span
          data-testid="route-error-medallion"
          aria-hidden="true"
          className="inline-flex size-12 items-center justify-center rounded-full border border-rose-500/30 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300"
        >
          <AlertTriangle className="size-6" aria-hidden />
        </span>

        <div className="min-w-0 max-w-full space-y-1.5">
          <div className="al-eyebrow">Desk Recovery</div>
          <h1 className="font-heading text-lg font-bold tracking-tight text-[var(--al-on-surface)]">
            {ROUTE_ERROR_TITLE}
          </h1>
          <p
            data-testid="route-error-subtitle"
            className="text-sm leading-6 text-[var(--al-on-surface-muted)]"
          >
            The rest of the app is still fine. You can retry this screen, or
            head back to the dashboard.
          </p>
        </div>

        {sanitizedMessage ? (
          <p
            data-testid="route-error-message"
            className="w-full min-w-0 break-words rounded-lg border border-[var(--al-outline)] bg-slate-50 px-3 py-2 font-mono text-xs leading-5 text-rose-700 dark:bg-[#0f172a] dark:text-rose-300"
          >
            {sanitizedMessage}
          </p>
        ) : null}

        {recovery ? (
          <p
            data-testid="route-error-classified-hint"
            data-tone={recovery.tone}
            className={cn(
              "w-full min-w-0 max-w-full break-words rounded-xl border px-3.5 py-2 text-xs font-medium leading-snug",
              recovery.tone === "amber"
                ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-[#2a1f0a] dark:text-amber-200"
                : "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200",
            )}
          >
            {recovery.hint}
          </p>
        ) : null}

        <div className="flex w-full min-w-0 max-w-full flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            data-testid="route-error-retry-btn"
            className="al-gold-gradient cursor-pointer rounded-full px-5"
            onClick={handleRetry}
          >
            <RotateCw data-icon="inline-start" className="size-4" aria-hidden />
            Try again
          </Button>

          <Link
            href="/"
            data-testid="route-error-home-link"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "rounded-full border-[var(--al-outline)] bg-white px-5 text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:bg-[#1e293b] dark:text-slate-100 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
            )}
          >
            <Home className="size-4" aria-hidden />
            Go to dashboard
          </Link>

          {recovery?.showSettingsLink ? (
            <Link
              href="/settings"
              data-testid="route-error-settings-link"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "al-print-hide print:hidden max-w-full rounded-full border-[var(--al-gold)] bg-[#fef9eb] px-5 text-[#7c5a00] hover:border-[var(--al-gold)] hover:bg-[#fcf1cf] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810] dark:hover:text-[#f5d57a]",
              )}
            >
              Settings →
            </Link>
          ) : null}

          <Button
            type="button"
            variant="outline"
            data-testid="route-error-copy-btn"
            className={cn(
              "al-print-hide print:hidden cursor-pointer rounded-full px-4 transition-colors",
              copied
                ? "border-emerald-600/50 bg-emerald-50 text-emerald-700 hover:border-emerald-600/50 hover:bg-emerald-50 hover:text-emerald-700 dark:border-emerald-600/50 dark:bg-[#0d241b] dark:text-emerald-300 dark:hover:bg-[#0d241b] dark:hover:text-emerald-300"
                : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:bg-[#1e293b] dark:text-slate-100 dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
            )}
            onClick={handleCopyDiagnostics}
          >
            {copied ? (
              <>
                <Check data-icon="inline-start" className="size-4" aria-hidden />
                Copied
              </>
            ) : (
              <>
                <Copy data-icon="inline-start" className="size-4" aria-hidden />
                Copy Diagnostics
              </>
            )}
          </Button>
        </div>

        <nav
          aria-label="Quick recovery routes"
          data-testid="route-error-recovery-links"
          className="flex w-full min-w-0 max-w-full flex-wrap items-center justify-center gap-2 border-t border-[var(--al-outline)] pt-4"
        >
          <Link
            href="/observability"
            data-testid="route-error-observability-link"
            className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fcf1cf] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810]"
          >
            Pipeline Telemetry →
          </Link>
          <Link
            href="/tickers"
            data-testid="route-error-tickers-link"
            className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-full border border-[var(--al-outline)] bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
          >
            Decision Desk →
          </Link>
        </nav>

        {trimmedDigest ? (
          <p
            data-testid="route-error-digest"
            className="text-[0.65rem] tabular-nums text-[var(--al-on-surface-muted)]"
          >
            Reference: {trimmedDigest}
          </p>
        ) : null}
      </div>
    </div>
  );
}
