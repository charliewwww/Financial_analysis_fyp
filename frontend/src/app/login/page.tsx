"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";

import {
  fetchAuthConfig,
  devLoginUrl,
  googleLoginUrl,
  type AuthConfig,
} from "@/lib/api";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { BrandMark } from "@/components/BrandMark";

const ERROR_MESSAGES: Record<string, string> = {
  not_configured: "Sign-in isn't available yet. Please contact the administrator.",
  oauth_failed: "Google sign-in didn't complete. Please try again.",
  email_unverified:
    "Your Google email isn't verified. Verify it with Google, then try again.",
  suspended: "Your access has been suspended. Contact the administrator.",
};

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.71-1.57 2.68-3.89 2.68-6.62z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.81.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"
      />
    </svg>
  );
}

type AuthModeBadge = {
  mode: "google" | "dev" | "unconfigured";
  label: string;
  pillClassName: string;
  dotClassName: string;
};

function resolveAuthModeBadge(
  cfg: AuthConfig | undefined,
): AuthModeBadge | null {
  if (!cfg) {
    return null;
  }
  if (cfg.google_configured) {
    return {
      mode: "google",
      label: "Google OIDC Active",
      pillClassName:
        "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300",
      dotClassName: "bg-emerald-600 dark:bg-emerald-400",
    };
  }
  if (cfg.dev_login_available) {
    return {
      mode: "dev",
      label: "Local Dev Mode",
      pillClassName:
        "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]",
      dotClassName: "bg-[var(--al-gold)]",
    };
  }
  return {
    mode: "unconfigured",
    label: "Sign-In Setup Pending",
    pillClassName:
      "border-[var(--al-outline)] bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-[#0f172a] dark:text-slate-300",
    dotClassName: "bg-slate-500 dark:bg-slate-400",
  };
}

function LoginInner() {
  const params = useSearchParams();
  const error = params.get("error");
  const magneticAuthProps = useMagneticPointerProps<HTMLDivElement>();

  const { data: cfg } = useQuery({
    queryKey: ["auth", "config"],
    queryFn: fetchAuthConfig,
    retry: false,
    staleTime: 300_000,
  });
  // Default to "configured" so we don't flash a scary message while loading.
  const configured = cfg?.google_configured ?? true;
  const devLogin = cfg?.dev_login_available ?? false;
  const authMode = resolveAuthModeBadge(cfg);

  return (
    <div className="flex min-h-[70vh] w-full min-w-0 max-w-full items-center justify-center px-4 py-8">
      <div
        data-testid="login-auth-card"
        {...magneticAuthProps}
        className="al-magnetic-card w-full min-w-0 max-w-full space-y-5 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] bg-white p-6 text-center shadow-[var(--al-shadow-premium)] sm:max-w-md sm:p-8 dark:bg-[#161e2e]"
      >
        <div className="flex min-w-0 max-w-full flex-col items-center gap-3">
          <BrandMark size={40} />
          <div className="min-w-0 max-w-full space-y-1">
            <div className="al-eyebrow">Welcome back</div>
            <h1 className="font-heading text-2xl font-extrabold tracking-tight text-[var(--al-on-surface)]">
              Sign in to MarketPulse
            </h1>
          </div>
          <div
            data-testid="auth-proof-strip"
            className="flex max-w-full flex-wrap items-center justify-center gap-1.5"
          >
            <span className="inline-flex items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-0.5 text-[11px] font-semibold tracking-tight text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]">
              US + HKEX
            </span>
            <span className="inline-flex items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-[#0f172a] dark:text-slate-300">
              4-Desk AI Debate
            </span>
            <span className="inline-flex items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-[#0f172a] dark:text-slate-300">
              $0 Local Ollama
            </span>
          </div>
          <p
            data-testid="auth-audited-proof"
            className="max-w-full break-words text-[11px] leading-4 tabular-nums text-[var(--al-on-surface-muted)]"
          >
            60 US &amp; HKEX stocks · 5Y (2022–2026) · 1,538 evals · 5/5 yrs
            positive · 0 hallucinations · 0 memorization
          </p>
          {authMode && (
            <span
              data-testid="login-auth-mode-pill"
              data-auth-mode={authMode.mode}
              className={`inline-flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight ${authMode.pillClassName}`}
            >
              <span
                aria-hidden="true"
                className={`size-1.5 shrink-0 rounded-full ${authMode.dotClassName}`}
              />
              <span>{authMode.label}</span>
            </span>
          )}
        </div>

        {error && (
          <div
            data-testid="login-error-alert"
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-left text-sm text-rose-700 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span className="min-w-0 break-words">
              {ERROR_MESSAGES[error] ?? "Sign-in failed. Please try again."}
            </span>
          </div>
        )}

        {configured ? (
          <a
            href={googleLoginUrl()}
            data-testid="login-google-link"
            className="inline-flex w-full min-w-0 max-w-full items-center justify-center gap-3 rounded-full border border-[var(--al-outline)] bg-slate-50 px-5 py-3 text-sm font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:hover:bg-[#1e293b]"
          >
            <GoogleIcon />
            Continue with Google
          </a>
        ) : devLogin ? (
          <div className="min-w-0 max-w-full space-y-2.5">
            <a
              href={devLoginUrl()}
              data-testid="login-dev-login-link"
              className="inline-flex w-full min-w-0 max-w-full items-center justify-center gap-2 al-gold-gradient rounded-full px-5 py-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
            >
              Continue in development mode
            </a>
            <p
              data-testid="login-dev-helper"
              className="text-xs leading-5 text-[var(--al-on-surface-muted)]"
            >
              Google sign-in isn&apos;t configured, so this uses the local dev
              account.
            </p>
          </div>
        ) : (
          <div
            data-testid="login-unconfigured-notice"
            className="rounded-xl border border-[var(--al-outline)] bg-slate-50 px-4 py-3 text-sm text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]"
          >
            Sign-in isn&apos;t configured yet. Please contact the administrator.
          </div>
        )}

        <p
          data-testid="login-disclaimer"
          className="text-xs leading-5 text-[var(--al-on-surface-muted)]"
        >
          Research workspace only — not financial advice.
        </p>

        <div className="text-sm text-[var(--al-on-surface-muted)]">
          Don&apos;t have an account?{" "}
          <Link
            href="/signup"
            className="font-semibold text-[var(--al-on-surface)] underline underline-offset-4 transition-colors hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
          >
            Create one
          </Link>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-center gap-2 border-t border-[var(--al-outline)] pt-4">
          <Link
            href="/showcase"
            data-testid="auth-showcase-link"
            className="inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-full border border-[var(--al-outline)] bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-slate-700 dark:bg-[#0f172a]"
          >
            Explore 60-stock showcase →
          </Link>
          <Link
            href="/plans"
            data-testid="auth-plans-link"
            className="inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-1.5 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fcf1cf] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810]"
          >
            Explore Plans &amp; Verified Proof →
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-[70vh]" />}>
      <LoginInner />
    </Suspense>
  );
}