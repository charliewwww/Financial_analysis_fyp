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

/**
 * Routes that render WITHOUT the app chrome (nav, user menu, docks, footer).
 * The login screen must look signed-out — no header showing an account and no
 * floating run docks bleeding through.
 */
const BARE_ROUTES = ["/login", "/signup"];

function isBareRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return BARE_ROUTES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * AppChrome — the persistent shell around every page.
 *
 * On normal routes it renders the header, navigation, footer disclaimer, and
 * the floating docks, and gates the content behind AuthGate. On bare routes
 * (e.g. /login) it renders the page on its own so a signed-out user never sees
 * account chrome or active-run docks.
 */
export function AppChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  if (isBareRoute(pathname)) {
    return <div className="flex min-h-full flex-col">{children}</div>;
  }

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-40 border-b border-[var(--al-outline)] bg-white dark:bg-[#0f172a]">
        <nav className="mx-auto flex w-full max-w-7xl items-center gap-1.5 px-3 py-2.5 sm:gap-2.5 sm:px-4 sm:py-3">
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

          <div className="hidden md:flex min-w-0 items-center gap-0.5">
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
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 overflow-x-clip">
        <AuthGate>{children}</AuthGate>
      </main>
      <footer className="border-t border-border">
        <div
          className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-5 text-xs leading-5 sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:pr-28"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          <p className="min-w-0 flex-1">
            <strong>Not financial advice.</strong> MarketPulse is a research and
            educational tool. Signals are AI-generated from public data and may be
            incomplete, delayed, or wrong. Nothing here is a recommendation to buy or
            sell any security. Always do your own research and consult a licensed
            financial advisor before making investment decisions.
          </p>
          <button
            type="button"
            onClick={triggerKeyboardShortcutsModal}
            aria-label="Show keyboard shortcuts"
            title="Keyboard shortcuts (?)"
            className="hidden shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-card)] px-2.5 py-1 text-[11px] font-medium text-[var(--al-on-surface-muted)] transition-colors duration-150 hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 sm:inline-flex"
          >
            <kbd className="inline-flex size-4 items-center justify-center rounded border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] font-mono text-[10px] font-bold leading-none text-[var(--al-gold)]">
              ?
            </kbd>
            <span>Shortcuts</span>
          </button>
        </div>
      </footer>
      <KeyboardShortcuts />
      <FloatingEvidenceChat />
      <RunProgressDock />
      <OvernightDock />
    </div>
  );
}
