"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

export interface HubSubNavItem {
  href: string;
  label: string;
  badge?: string | number;
  description?: string;
}

export interface HubSubNavProps {
  items: HubSubNavItem[];
  ariaLabel?: string;
  className?: string;
}

function normalizePath(path: string): string {
  if (path.length > 1 && path.endsWith("/")) {
    return path.slice(0, -1);
  }
  return path;
}

/**
 * Pick the most specific matching item href for the current pathname so parent
 * routes (e.g. `/performance`) don't remain simultaneously highlighted when a
 * nested sibling tab (e.g. `/performance/history`) is active.
 */
function findActiveHref(pathname: string | null, items: HubSubNavItem[]): string | null {
  if (!pathname) return null;
  const current = normalizePath(pathname);

  let bestHref: string | null = null;
  let bestScore = -1;

  for (const item of items) {
    const target = normalizePath(item.href);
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

export function HubSubNav({ items, ariaLabel = "Section navigation", className }: HubSubNavProps) {
  const pathname = usePathname();
  const activeHref = React.useMemo(() => findActiveHref(pathname, items), [pathname, items]);

  if (items.length === 0) return null;

  return (
    <nav aria-label={ariaLabel} className={cn("inline-flex min-w-0 max-w-full", className)}>
      <div
        className={cn(
          "inline-flex min-w-0 max-w-full flex-wrap items-center gap-1 rounded-2xl border p-1",
          "border-[var(--al-outline)] bg-[var(--al-surface-card)]",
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
              className={cn(
                "group inline-flex items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-semibold",
                "cursor-pointer transition-all duration-150 active:scale-[0.985]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                active
                  ? "border-[var(--al-gold)]/50 bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] shadow-sm"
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
                  aria-hidden
                  className="inline-block size-1.5 shrink-0 rounded-full"
                  style={{ background: "var(--al-gold)" }}
                />
              )}
              <span className="whitespace-nowrap">{item.label}</span>
              {item.badge !== undefined && item.badge !== "" && (
                <span
                  className={cn(
                    "tabular-nums inline-flex items-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none transition-colors duration-150",
                    active
                      ? "bg-[var(--al-gold-container)] text-[var(--al-gold)]"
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
