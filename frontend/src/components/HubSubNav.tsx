"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { playDeskSound } from "@/lib/desk-audio";
import { cn } from "@/lib/utils";

export interface HubSubNavItem {
  href: string;
  label: string;
  badge?: string | number;
  description?: string;
}

export interface HubSubNavProps {
  items: readonly HubSubNavItem[];
  ariaLabel?: string;
  className?: string;
}

function normalizePath(path: string): string {
  const trimmed = path.trim();
  if (!trimmed) return "";
  let normalized = trimmed;
  while (normalized.length > 1 && normalized.endsWith("/")) {
    normalized = normalized.slice(0, -1);
  }
  return normalized;
}

/**
 * Pick the most specific matching item href for the current pathname so parent
 * routes (e.g. `/performance`) don't remain simultaneously highlighted when a
 * nested sibling tab (e.g. `/performance/history`) is active.
 */
export function findActiveHubSubNavHref(
  pathname: string | null,
  items: readonly HubSubNavItem[],
): string | null {
  if (!pathname || items.length === 0) return null;
  const current = normalizePath(pathname);
  if (!current) return null;

  let bestHref: string | null = null;
  let bestScore = -1;

  for (const item of items) {
    const target = normalizePath(item.href);
    if (!target) continue;
    if (current === target) {
      return item.href;
    }
    if (target !== "/" && current.startsWith(`${target}/`)) {
      if (target.length > bestScore) {
        bestScore = target.length;
        bestHref = item.href;
      }
    }
  }

  return bestHref;
}

export function HubSubNav({
  items,
  ariaLabel = "Section navigation",
  className,
}: HubSubNavProps) {
  const pathname = usePathname();
  const activeHref = React.useMemo(
    () => findActiveHubSubNavHref(pathname, items),
    [pathname, items],
  );

  if (items.length === 0) return null;

  return (
    <nav
      data-testid="hub-sub-nav"
      aria-label={ariaLabel}
      className={cn(
        "al-print-hide print:hidden inline-flex min-w-0 max-w-full",
        className,
      )}
    >
      <div
        className={cn(
          "inline-flex min-w-0 max-w-full flex-wrap items-center gap-1 rounded-2xl border p-1",
          "border-[var(--al-outline)] bg-white dark:bg-[#161e2e] shadow-xs",
        )}
      >
        {items.map((item) => {
          const active = activeHref === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.description}
              aria-current={active ? "page" : undefined}
              data-active={active ? "true" : "false"}
              onClick={() => {
                if (!active) {
                  playDeskSound("tick");
                }
              }}
              className={cn(
                "group inline-flex min-w-0 max-w-full items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-semibold",
                "cursor-pointer transition-all duration-150 active:scale-[0.985]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                active
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a] shadow-xs"
                  : "border-transparent bg-transparent text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)]",
              )}
              style={
                active
                  ? {
                      boxShadow:
                        "0 2px 10px color-mix(in srgb, var(--al-gold) 14%, transparent)",
                    }
                  : undefined
              }
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="inline-block size-1.5 shrink-0 rounded-full"
                  style={{ background: "var(--al-gold)" }}
                />
              )}
              <span className="truncate">{item.label}</span>
              {item.badge !== undefined && item.badge !== "" && (
                <span
                  className={cn(
                    "tabular-nums inline-flex items-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none transition-colors duration-150",
                    active
                      ? "bg-[#7c5a00]/12 text-[#7c5a00] dark:bg-[#f5d57a]/15 dark:text-[#f5d57a]"
                      : "bg-[var(--al-gray-bg)] text-[var(--al-gray-fg)] group-hover:text-[var(--al-on-surface)]",
                  )}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
