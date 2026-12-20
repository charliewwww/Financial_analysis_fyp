"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  BookOpen,
  ChevronDown,
  Coins,
  Compass,
  GitBranch,
  Keyboard,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Users,
} from "lucide-react";

import { KeyboardShortcutsModal } from "@/components/KeyboardShortcutsModal";

export interface HubNavItem {
  href: string;
  label: string;
  description: string;
  icon: typeof Compass;
  matchPrefixes: string[];
}

export interface ToolNavItem {
  href: string;
  label: string;
  description: string;
  icon: typeof Compass;
  group: "workspace" | "system" | "plans";
}

/**
 * Unmistakable 4-step primary navigation:
 * 1. Insight (/) — Start here: one click to obtain market insight
 * 2. Analyze (/tickers) — Single-stock Decision Desk & Full Research Dossier
 * 3. Library (/signals) — Past signal cards & archived sector reports
 * 4. Track Record (/performance) — Verified 5-day accuracy & benchmark proof
 */
export const HUB_NAV_LINKS: HubNavItem[] = [
  {
    href: "/",
    label: "Insight",
    description: "Start here: one click to obtain market insight",
    icon: Sparkles,
    matchPrefixes: ["/"],
  },
  {
    href: "/tickers",
    label: "Analyze",
    description: "Single-stock Decision Desk & Full Research Dossier",
    icon: Compass,
    matchPrefixes: ["/tickers", "/list", "/sectors"],
  },
  {
    href: "/signals",
    label: "Library",
    description: "Past signal cards & archived sector reports",
    icon: BookOpen,
    matchPrefixes: ["/signals", "/reports"],
  },
  {
    href: "/performance",
    label: "Track Record",
    description: "Verified 5-day accuracy & benchmark proof",
    icon: BarChart3,
    matchPrefixes: ["/performance", "/accuracy"],
  },
];

/**
 * Power-user & system tools tucked quietly into the Tools dropdown (desktop)
 * and WORKSPACE TOOLS drawer section (mobile).
 */
export const TOOLS_NAV_LINKS: ToolNavItem[] = [
  {
    href: "/agents",
    label: "Specialist Analysts",
    description: "Customize 4-desk prompts & weighting",
    icon: Users,
    group: "workspace",
  },
  {
    href: "/supply-chain",
    label: "Supply Chain Map",
    description: "Upstream-to-downstream shock map",
    icon: GitBranch,
    group: "workspace",
  },
  {
    href: "/observability",
    label: "Telemetry & RAG",
    description: "Pipeline latency & retrieval health",
    icon: Activity,
    group: "system",
  },
  {
    href: "/spend",
    label: "Token Spend",
    description: "Model cost & token accounting",
    icon: Coins,
    group: "system",
  },
  {
    href: "/settings",
    label: "Model Settings",
    description: "BYO Gemini / OpenRouter / Ollama keys",
    icon: Settings,
    group: "system",
  },
  {
    href: "/plans",
    label: "Plans & Proof",
    description: "Why MarketPulse, ROI & tiers",
    icon: ShieldCheck,
    group: "plans",
  },
];

export function isHubActive(pathname: string, item: HubNavItem): boolean {
  return item.matchPrefixes.some((prefix) => {
    if (prefix === "/") return pathname === "/";
    return pathname === prefix || pathname.startsWith(`${prefix}/`);
  });
}

export function isToolItemActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isToolsRouteActive(pathname: string): boolean {
  return TOOLS_NAV_LINKS.some((item) => isToolItemActive(pathname, item.href));
}

function linkClass(active: boolean, mobile = false): string {
  const base = mobile
    ? "inline-flex items-center gap-1.5 text-xs whitespace-nowrap rounded-full px-3 py-1.5 font-medium transition-all duration-150 cursor-pointer"
    : "inline-flex items-center gap-1.5 text-sm whitespace-nowrap rounded-full px-3.5 py-1.5 font-medium transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 active:scale-[0.98]";
  return active
    ? `${base} bg-muted/90 text-foreground font-semibold shadow-2xs ring-1 ring-border`
    : `${base} text-muted-foreground hover:bg-muted/55 hover:text-foreground`;
}

export function AppNav({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname() || "/";
  const [openedPath, setOpenedPath] = React.useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  const handleShortcutsOpenChange = React.useCallback((next: boolean) => {
    if (next) setOpenedPath(null);
    setShortcutsOpen(next);
  }, []);

  const toolsOpen = openedPath === pathname;
  const toolsActive = isToolsRouteActive(pathname);
  const workspaceTools = TOOLS_NAV_LINKS.filter((item) => item.group === "workspace");
  const systemTools = TOOLS_NAV_LINKS.filter((item) => item.group === "system");
  const planTools = TOOLS_NAV_LINKS.filter((item) => item.group === "plans");

  // Close dropdown on outside click or Escape (restoring focus to trigger).
  React.useEffect(() => {
    if (!toolsOpen) return;
    function onDocClick(e: MouseEvent) {
      if (!menuRef.current?.contains(e.target as Node)) {
        setOpenedPath(null);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenedPath(null);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [toolsOpen]);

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

      {/* Compact Tools dropdown for power-user & system routes */}
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          ref={triggerRef}
          aria-haspopup="menu"
          aria-expanded={toolsOpen}
          aria-controls="workspace-tools-menu"
          data-active={toolsActive ? "true" : "false"}
          onClick={() => setOpenedPath((prev) => (prev === pathname ? null : pathname))}
          className={linkClass(toolsActive || toolsOpen, mobile)}
        >
          <SlidersHorizontal
            className="size-3.5 shrink-0 transition-colors"
            style={toolsActive ? { color: "var(--al-gold)" } : undefined}
            aria-hidden
          />
          <span>Tools</span>
          <ChevronDown
            className={`size-3.5 shrink-0 opacity-70 transition-transform duration-150 ${
              toolsOpen ? "rotate-180" : ""
            }`}
            aria-hidden
          />
        </button>

        {toolsOpen && (
          <div
            id="workspace-tools-menu"
            role="menu"
            aria-label="Workspace tools"
            className="al-glass absolute left-0 mt-2 w-72 p-1.5 z-50 shadow-xl"
            style={{ background: "var(--al-surface-elevated)" }}
          >
            <div className="space-y-0.5">
              {workspaceTools.map((item) => {
                const active = isToolItemActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    role="menuitem"
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpenedPath(null)}
                    className={
                      active
                        ? "flex items-start gap-2.5 rounded-xl bg-muted/85 px-2.5 py-2 text-foreground transition-colors"
                        : "flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-muted-foreground transition-colors hover:bg-muted/55 hover:text-foreground"
                    }
                  >
                    <Icon
                      className="mt-0.5 size-4 shrink-0"
                      style={active ? { color: "var(--al-gold)" } : undefined}
                      aria-hidden
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold leading-4 text-[var(--al-on-surface)]">
                        {item.label}
                      </div>
                      <div className="mt-0.5 text-[11px] leading-4 text-[var(--al-on-surface-muted)]">
                        {item.description}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>

            <div
              role="separator"
              className="my-1.5 border-t"
              style={{ borderColor: "var(--al-outline)" }}
            />

            <div className="space-y-0.5">
              {systemTools.map((item) => {
                const active = isToolItemActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    role="menuitem"
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpenedPath(null)}
                    className={
                      active
                        ? "flex items-start gap-2.5 rounded-xl bg-muted/85 px-2.5 py-2 text-foreground transition-colors"
                        : "flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-muted-foreground transition-colors hover:bg-muted/55 hover:text-foreground"
                    }
                  >
                    <Icon
                      className="mt-0.5 size-4 shrink-0"
                      style={active ? { color: "var(--al-gold)" } : undefined}
                      aria-hidden
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold leading-4 text-[var(--al-on-surface)]">
                        {item.label}
                      </div>
                      <div className="mt-0.5 text-[11px] leading-4 text-[var(--al-on-surface-muted)]">
                        {item.description}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>

            {planTools.length > 0 && (
              <>
                <div
                  role="separator"
                  className="my-1.5 border-t"
                  style={{ borderColor: "var(--al-outline)" }}
                />

                <div className="space-y-0.5">
                  {planTools.map((item) => {
                    const active = isToolItemActive(pathname, item.href);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        role="menuitem"
                        aria-current={active ? "page" : undefined}
                        onClick={() => setOpenedPath(null)}
                        className={
                          active
                            ? "flex items-start gap-2.5 rounded-xl bg-muted/85 px-2.5 py-2 text-foreground transition-colors"
                            : "flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-muted-foreground transition-colors hover:bg-muted/55 hover:text-foreground"
                        }
                      >
                        <Icon
                          className="mt-0.5 size-4 shrink-0"
                          style={{ color: "var(--al-gold)" }}
                          aria-hidden
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold leading-4 text-[var(--al-on-surface)]">
                            {item.label}
                          </div>
                          <div className="mt-0.5 text-[11px] leading-4 text-[var(--al-on-surface-muted)]">
                            {item.description}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </>
            )}

            <div
              role="separator"
              className="my-1.5 border-t"
              style={{ borderColor: "var(--al-outline)" }}
            />

            <button
              type="button"
              role="menuitem"
              data-testid="tools-keyboard-shortcuts-btn"
              onClick={() => {
                setOpenedPath(null);
                setShortcutsOpen(true);
              }}
              className="flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-muted-foreground transition-colors hover:bg-muted/55 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Keyboard className="size-4 shrink-0" aria-hidden />
                <span className="truncate text-xs font-semibold leading-4 text-[var(--al-on-surface)]">
                  Keyboard Shortcuts
                </span>
              </span>
              <kbd className="inline-flex size-5 shrink-0 items-center justify-center rounded-md border border-[var(--al-outline)] bg-[var(--al-surface-card)] font-mono text-[10px] font-bold leading-none text-[var(--al-on-surface-muted)]">
                ?
              </kbd>
            </button>
          </div>
        )}
      </div>

      <KeyboardShortcutsModal
        open={shortcutsOpen}
        onOpenChange={handleShortcutsOpenChange}
      />
    </>
  );
}
