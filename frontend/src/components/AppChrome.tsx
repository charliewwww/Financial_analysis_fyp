"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { AppNav } from "@/components/AppNav";
import { CommandPalette } from "@/components/CommandPalette";
import { MobileNav } from "@/components/MobileNav";
import { MarketToggle } from "@/components/MarketToggle";
import { FloatingEvidenceChat } from "@/components/FloatingEvidenceChat";
import { UserMenu } from "@/components/UserMenu";
import { BrandMark } from "@/components/BrandMark";
import { RunProgressDock } from "@/components/RunProgressDock";
import { OvernightDock } from "@/components/overnight/OvernightDock";
import { AuthGate } from "@/components/AuthGate";
import {
  KeyboardShortcuts,
  triggerKeyboardShortcutsModal,
} from "@/components/KeyboardShortcuts";
import { playDeskSound } from "@/lib/desk-audio";

/**
 * Routes that render WITHOUT the app chrome (nav, user menu, docks, footer)
 * and without AuthGate. Auth screens (`/login`, `/signup`) must look signed-out
 * and public showcase routes (`/showcase`) must stay guest-accessible with zero
 * workspace chrome, floating docks, or double headers.
 */
const BARE_ROUTES = ["/login", "/signup", "/showcase"] as const;

/**
 * Pure route classifier for bare public/auth routes (`/login`, `/signup`,
 * `/showcase`, and nested sub-paths such as `/login/callback`,
 * `/signup/step-2`, or `/showcase/audit`) with trailing-slash normalization.
 */
export function isBareRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  const trimmed = pathname.trim();
  if (!trimmed) return false;
  const normalized = trimmed.replace(/\/+$/, "") || "/";
  return BARE_ROUTES.some(
    (p) => normalized === p || normalized.startsWith(`${p}/`),
  );
}

/**
 * AppChrome — the persistent shell around every page.
 *
 * On normal routes it renders an accessible skip-to-main link, the sticky
 * solid header, navigation, footer disclaimer with quick links and shortcuts
 * trigger, and the floating docks, and gates the content behind AuthGate. On
 * bare routes (e.g. /login) it renders the page on its own so a signed-out
 * user never sees account chrome or active-run docks.
 */
export function AppChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  if (isBareRoute(pathname)) {
    return <div className="flex min-h-full flex-col">{children}</div>;
  }

  const handleOpenShortcuts = () => {
    playDeskSound("tick");
    triggerKeyboardShortcutsModal();
  };

  return (
    <div className="flex min-h-full flex-col">
      <a
        href="#main-content"
        data-testid="skip-to-main-link"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[100] focus:rounded-full focus:border focus:border-[var(--al-gold)] focus:bg-[#fef9eb] focus:px-3.5 focus:py-1.5 focus:text-xs focus:font-semibold focus:text-[#7c5a00] focus:shadow-md dark:focus:bg-[#241d0c] dark:focus:text-[#f5d57a] print:hidden"
      >
        Skip to main content
      </a>
      <header className="sticky top-0 z-40 border-b border-[var(--al-outline)] bg-white dark:bg-[#0f172a] print:hidden">
        <nav
          aria-label="Primary navigation"
          className="mx-auto flex w-full max-w-7xl xl:max-w-[90rem] items-center gap-1.5 px-3 py-2.5 sm:gap-2 sm:px-4 sm:py-3"
        >
          <Link
            href="/"
            className="group flex shrink-0 items-center gap-2 sm:mr-0.5 cursor-pointer"
            aria-label="MarketPulse — Desk"
          >
            <BrandMark size={24} aria-hidden />
            <span className="hidden sm:inline whitespace-nowrap font-heading font-extrabold tracking-tight text-base transition-colors group-hover:text-[var(--al-gold)]">
              MarketPulse
            </span>
          </Link>

          <div className="hidden md:flex min-w-0 flex-1 xl:shrink-0 items-center gap-0.5">
            <AppNav />
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <CommandPalette />
            <MarketToggle />
            <UserMenu />
            <MobileNav />
          </div>
        </nav>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 overflow-x-clip focus:outline-none"
      >
        <AuthGate>{children}</AuthGate>
      </main>
      <footer className="border-t border-border">
        <div
          className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-3 px-4 py-5 text-xs leading-5 sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:pr-28"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          <p className="min-w-0 flex-1">
            <strong>Not financial advice.</strong> MarketPulse is a research and
            educational tool. Signals are AI-generated from public data and may be
            incomplete, delayed, or wrong. Nothing here is a recommendation to buy or
            sell any security. Always do your own research and consult a licensed
            financial advisor before making investment decisions.
          </p>
          <div className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-3 print:hidden">
            <nav
              aria-label="Footer quick links"
              data-testid="footer-quick-links"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-3 text-[11px] font-medium print:hidden"
            >
              <Link
                href="/showcase"
                data-testid="footer-showcase-link"
                className="whitespace-nowrap text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:text-[var(--al-gold)] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
              >
                Showcase
              </Link>
              <span
                aria-hidden="true"
                className="select-none text-[var(--al-outline)]"
              >
                ·
              </span>
              <Link
                href="/plans"
                className="whitespace-nowrap text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:text-[var(--al-gold)] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
              >
                Plans &amp; Proof
              </Link>
              <span
                aria-hidden="true"
                className="select-none text-[var(--al-outline)]"
              >
                ·
              </span>
              <Link
                href="/settings"
                className="whitespace-nowrap text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:text-[var(--al-gold)] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
              >
                Settings
              </Link>
            </nav>
            <button
              type="button"
              data-testid="footer-shortcuts-btn"
              onClick={handleOpenShortcuts}
              aria-label="Show keyboard shortcuts"
              title="Keyboard shortcuts (?)"
              className="hidden shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] sm:inline-flex print:hidden"
            >
              <kbd className="inline-flex size-4 items-center justify-center rounded border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] font-mono text-[10px] font-bold leading-none text-[var(--al-gold)]">
                ?
              </kbd>
              <span>Shortcuts</span>
            </button>
          </div>
        </div>
      </footer>
      <KeyboardShortcuts />
      <FloatingEvidenceChat />
      <RunProgressDock />
      <OvernightDock />
    </div>
  );
}
