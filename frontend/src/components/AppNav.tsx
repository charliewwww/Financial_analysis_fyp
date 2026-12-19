"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  BookOpen,
  Compass,
  Users,
} from "lucide-react";

export interface HubNavItem {
  href: string;
  label: string;
  description: string;
  icon: typeof Compass;
  matchPrefixes: string[];
}

/**
 * Consolidated 5-hub navigation architecture.
 * Old routes (/list, /sectors, /reports, /supply-chain, /accuracy, /spend, /settings)
 * remain fully reachable and highlight their parent hub automatically.
 */
export const HUB_NAV_LINKS: HubNavItem[] = [
  {
    href: "/tickers",
    label: "Desk",
    description: "Stocks, watchlist, sectors & live House Verdicts",
    icon: Compass,
    matchPrefixes: ["/", "/tickers", "/list", "/sectors"],
  },
  {
    href: "/signals",
    label: "Research",
    description: "Signal cards, reports archive & supply-chain map",
    icon: BookOpen,
    matchPrefixes: ["/signals", "/reports", "/supply-chain"],
  },
  {
    href: "/performance",
    label: "Performance",
    description: "Directional hit rate, baselines, calibration & track record",
    icon: BarChart3,
    matchPrefixes: ["/performance", "/accuracy"],
  },
  {
    href: "/agents",
    label: "Analysts",
    description: "Specialist lenses, skills & agent memory",
    icon: Users,
    matchPrefixes: ["/agents"],
  },
  {
    href: "/observability",
    label: "System",
    description: "Pipeline & RAG telemetry, token spend & model settings",
    icon: Activity,
    matchPrefixes: ["/observability", "/spend", "/settings"],
  },
];

export function isHubActive(pathname: string, item: HubNavItem): boolean {
  return item.matchPrefixes.some((prefix) => {
    if (prefix === "/") return pathname === "/";
    return pathname === prefix || pathname.startsWith(`${prefix}/`);
  });
}

function linkClass(active: boolean, mobile = false): string {
  const base = mobile
    ? "inline-flex items-center gap-1.5 text-xs whitespace-nowrap rounded-full px-3 py-1.5 font-medium transition-all duration-150 cursor-pointer"
    : "inline-flex items-center gap-1.5 text-sm rounded-full px-3.5 py-1.5 font-medium transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 active:scale-[0.98]";
  return active
    ? `${base} bg-muted/90 text-foreground font-semibold shadow-2xs ring-1 ring-border`
    : `${base} text-muted-foreground hover:bg-muted/55 hover:text-foreground`;
}

export function AppNav({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname() || "/";

  return (
    <>
      {HUB_NAV_LINKS.map((item) => {
        const active = isHubActive(pathname, item);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            title={item.description}
            aria-current={active ? "page" : undefined}
            className={linkClass(active, mobile)}
          >
            <Icon
              className="size-3.5 shrink-0 transition-colors"
              style={active ? { color: "var(--al-gold)" } : undefined}
              aria-hidden
            />
            {item.label}
          </Link>
        );
      })}
    </>
  );
}
