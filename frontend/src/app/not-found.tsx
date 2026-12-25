"use client";

import Link from "next/link";
import { ArrowRight, Home, Search } from "lucide-react";

import { BrandMark } from "@/components/BrandMark";
import { Button, buttonVariants } from "@/components/ui/button";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { cn } from "@/lib/utils";

interface RecoveryShortcut {
  href: string;
  label: string;
  description: string;
}

const RECOVERY_SHORTCUTS: readonly RecoveryShortcut[] = [
  {
    href: "/",
    label: "Today's Brief",
    description: "60-second US + HKEX commute queue",
  },
  {
    href: "/tickers",
    label: "Decision Desk",
    description: "4-analyst consensus & full dossiers",
  },
  {
    href: "/portfolio",
    label: "Portfolio Co-Pilot",
    description: "HKD/USD holdings & risk guard",
  },
  {
    href: "/plans",
    label: "Plans & Proof",
    description: "Verified 5-day eval & ROI",
  },
];

export default function NotFound() {
  const magneticProps = useMagneticPointerProps<HTMLDivElement>();

  const handleOpenSearch = () => {
    playDeskSound("tick");
    if (typeof document !== "undefined") {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "k",
          metaKey: true,
          bubbles: true,
        }),
      );
    }
  };

  return (
    <div className="flex min-h-[65vh] w-full min-w-0 max-w-full items-center justify-center overflow-x-clip px-4 py-10">
      <div
        data-testid="not-found-card"
        {...magneticProps}
        className="al-magnetic-card w-full max-w-xl min-w-0 space-y-6 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-6 text-center shadow-[var(--al-shadow-premium)] sm:p-8 dark:bg-[#161e2e]"
      >
        <div className="flex min-w-0 max-w-full flex-col items-center gap-3">
          <div
            data-testid="not-found-medallion"
            className="flex size-14 items-center justify-center rounded-full border border-[var(--al-gold)]/40 bg-[#fef9eb] dark:bg-[#241d0c]"
          >
            <BrandMark size={32} aria-hidden />
          </div>
          <div className="min-w-0 max-w-full space-y-1.5">
            <div className="al-eyebrow">404 — Desk Route Not Found</div>
            <h1 className="break-words text-2xl font-heading font-extrabold tracking-tight text-[var(--al-on-surface)]">
              This page isn&apos;t on the desk
            </h1>
            <p className="mx-auto max-w-md break-words text-sm leading-relaxed text-[var(--al-on-surface-muted)]">
              The ticker, report, or route you opened may have moved or
              doesn&apos;t exist. Jump straight back to an active desk below.
            </p>
          </div>
        </div>

        <nav
          aria-label="Active desk destinations"
          data-testid="not-found-shortcuts"
          className="grid w-full min-w-0 max-w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-2"
        >
          {RECOVERY_SHORTCUTS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group flex min-w-0 max-w-full items-center justify-between gap-3 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3.5 py-3 transition-colors hover:border-[var(--al-gold)]/60 hover:bg-[#fef9eb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:hover:bg-[#241d0c]"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-[var(--al-on-surface)]">
                  {item.label}
                </span>
                <span className="mt-0.5 block break-words text-xs leading-snug text-[var(--al-on-surface-muted)]">
                  {item.description}
                </span>
              </span>
              <ArrowRight
                className="size-4 shrink-0 text-[var(--al-on-surface-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--al-gold)]"
                aria-hidden="true"
              />
            </Link>
          ))}
        </nav>

        <div className="flex w-full min-w-0 max-w-full flex-wrap items-center justify-center gap-2.5 pt-1">
          <Link
            href="/"
            data-testid="not-found-home-link"
            className={cn(
              buttonVariants({ variant: "default" }),
              "al-gold-gradient max-w-full rounded-full px-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
            )}
          >
            <Home
              data-icon="inline-start"
              className="size-4"
              aria-hidden="true"
            />
            Back to Today
          </Link>

          <Button
            type="button"
            variant="outline"
            data-testid="not-found-search-btn"
            className="al-print-hide print:hidden max-w-full cursor-pointer rounded-full border-[var(--al-gold)] bg-[#fef9eb] px-5 text-[#7c5a00] transition-colors hover:bg-[#fcf1cf] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810] dark:hover:text-[#f5d57a]"
            onClick={handleOpenSearch}
          >
            <Search
              data-icon="inline-start"
              className="size-4"
              aria-hidden="true"
            />
            Search Desk
            <kbd className="ml-0.5 inline-flex items-center rounded-md border border-[var(--al-gold)] bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-[#7c5a00] dark:bg-[#161e2e] dark:text-[#f5d57a]">
              ⌘K
            </kbd>
          </Button>
        </div>
      </div>
    </div>
  );
}
