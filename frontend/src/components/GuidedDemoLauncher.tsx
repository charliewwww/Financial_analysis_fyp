"use client";

import Link from "next/link";
import { RotateCcw, Sparkles } from "lucide-react";

import {
  resetGuidedDemoWorkspace,
  seedGuidedHkUsDemoWorkspace,
  useGuidedDemoActive,
} from "@/lib/demo-workspace-seed";
import { playDeskSound } from "@/lib/desk-audio";
import { cn } from "@/lib/utils";

export interface GuidedDemoLauncherProps {
  variant?: "inline" | "banner";
  className?: string;
}

const DEMO_JUMP_LINKS: ReadonlyArray<{ label: string; href: string }> = [
  { label: "Portfolio Co-Pilot →", href: "/portfolio" },
  { label: "Discipline & Autopsy →", href: "/profile" },
  { label: "Decision Desk →", href: "/tickers?ticker=0700.HK" },
];

export function GuidedDemoLauncher({
  variant = "inline",
  className,
}: GuidedDemoLauncherProps) {
  const demoActive = useGuidedDemoActive();

  function handleLoadDemo() {
    seedGuidedHkUsDemoWorkspace();
    playDeskSound("complete");
  }

  function handleResetDemo() {
    resetGuidedDemoWorkspace();
    playDeskSound("tick");
  }

  return (
    <aside
      aria-label="Interactive HK and US guided demo launcher"
      data-testid="guided-demo-launcher"
      data-variant={variant}
      data-demo-active={demoActive ? "true" : "false"}
      className={cn(
        "al-print-hide print:hidden relative min-w-0 max-w-full overflow-hidden rounded-2xl border bg-white text-[var(--al-on-surface)] shadow-2xs dark:bg-[#161e2e]",
        demoActive
          ? "border-[var(--al-bullish)]/40"
          : "border-[var(--al-outline)]",
        className,
      )}
    >
      {variant === "banner" ? (
        <div
          aria-hidden="true"
          className="h-[2px] w-full"
          style={{
            background: demoActive
              ? "linear-gradient(90deg, transparent 0%, var(--al-bullish) 35%, var(--al-gold) 70%, transparent 100%)"
              : "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
          }}
        />
      ) : null}

      <div
        className={cn(
          "min-w-0 max-w-full",
          variant === "banner"
            ? "px-4 py-4 sm:px-6 sm:py-4"
            : "px-4 py-3 sm:px-5 sm:py-3.5",
        )}
      >
        {!demoActive ? (
          <div className="flex min-w-0 max-w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <span
                aria-hidden="true"
                className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-xl border border-[var(--al-gold)]/35 bg-[var(--al-gold-container)]/30"
              >
                <Sparkles
                  className="size-3.5"
                  style={{ color: "var(--al-gold)" }}
                />
              </span>
              <div className="min-w-0 space-y-0.5">
                {variant === "banner" ? (
                  <div className="al-eyebrow">1-Click Interactive Test Drive</div>
                ) : null}
                <p className="break-words text-xs leading-5 text-[var(--al-on-surface-muted)] sm:text-[13px]">
                  Want to see the full HK/US Portfolio Co-Pilot, 5-day
                  Discipline Streak &amp; Autopsy Coach populated in 1 click?
                </p>
              </div>
            </div>

            <button
              type="button"
              data-testid="load-guided-demo-btn"
              onClick={handleLoadDemo}
              className="al-gold-gradient inline-flex max-w-full shrink-0 cursor-pointer items-center justify-center gap-1.5 self-start rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 sm:self-auto"
            >
              <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Try Guided Demo (HK/US)</span>
            </button>
          </div>
        ) : (
          <div className="flex min-w-0 max-w-full flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2.5 gap-y-1">
              <span
                aria-hidden="true"
                data-testid="guided-demo-status-dot"
                className="inline-block size-2 shrink-0 rounded-full"
                style={{ backgroundColor: "var(--al-bullish)" }}
              />
              <span className="text-xs font-bold tracking-tight text-[var(--al-on-surface)] sm:text-[13px]">
                Guided HK/US Demo Active
              </span>
              <span className="text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
                4 holdings · 4 trades · 5d streak · 2 stops
              </span>
            </div>

            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              {DEMO_JUMP_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex max-w-full items-center whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                >
                  {item.label}
                </Link>
              ))}

              <button
                type="button"
                data-testid="reset-guided-demo-btn"
                onClick={handleResetDemo}
                className="inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-transparent px-3 py-1 text-xs font-medium text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              >
                <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
                <span>Reset Demo</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
