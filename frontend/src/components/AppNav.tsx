"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bell,
  BellRing,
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
  X,
} from "lucide-react";

import { KeyboardShortcutsModal } from "@/components/KeyboardShortcutsModal";
import { fetchMarketQuotes } from "@/lib/api";
import {
  clearAllLevelAlerts,
  evaluateLevelAlerts,
  removeLevelAlert,
  useLevelAlerts,
  type EvaluatedLevelAlert,
  type LevelAlertKind,
} from "@/lib/level-alerts-store";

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

function formatAlertPrice(price: number, prefix: string): string {
  if (!Number.isFinite(price)) return `${prefix}0.00`;
  return `${prefix}${price.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function alertKindLabel(kind: LevelAlertKind): string {
  if (kind === "entry") return "Entry";
  if (kind === "stop") return "Stop";
  return "Target";
}

function alertKindColor(kind: LevelAlertKind): string {
  if (kind === "stop") return "var(--al-red-fg)";
  if (kind === "target") return "var(--al-green-fg)";
  return "var(--al-gold)";
}

function alertStatusMeta(alert: EvaluatedLevelAlert): {
  label: string;
  style: React.CSSProperties;
} {
  if (alert.status === "triggered") {
    if (alert.kind === "stop") {
      return {
        label: "Triggered",
        style: {
          backgroundColor: "var(--al-red-bg)",
          color: "var(--al-red-fg)",
          borderColor: "color-mix(in srgb, var(--al-bearish) 30%, transparent)",
        },
      };
    }
    return {
      label: "Triggered",
      style: {
        backgroundColor: "var(--al-green-bg)",
        color: "var(--al-green-fg)",
        borderColor: "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
      },
    };
  }
  if (alert.status === "approaching") {
    return {
      label: "≤2% Near",
      style: {
        backgroundColor: "var(--al-amber-bg)",
        color: "var(--al-amber-fg)",
        borderColor: "color-mix(in srgb, var(--al-amber-bold) 32%, transparent)",
      },
    };
  }
  return {
    label: "Watching",
    style: {
      backgroundColor: "var(--al-gray-bg)",
      color: "var(--al-gray-fg)",
      borderColor: "var(--al-outline)",
    },
  };
}

export function AppNav({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname() || "/";
  const [openedPath, setOpenedPath] = React.useState<string | null>(null);
  const [alertsOpenedPath, setAlertsOpenedPath] = React.useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);
  const [spotByTicker, setSpotByTicker] = React.useState<ReadonlyMap<string, number>>(
    () => new Map(),
  );
  const [quotesBusy, setQuotesBusy] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const alertsRef = React.useRef<HTMLDivElement>(null);
  const alertsTriggerRef = React.useRef<HTMLButtonElement>(null);

  const alerts = useLevelAlerts();
  const evaluatedAlerts = React.useMemo(
    () => evaluateLevelAlerts(alerts, spotByTicker),
    [alerts, spotByTicker],
  );
  const alertMarketsKey = React.useMemo(() => {
    const hasHk = alerts.some((rule) =>
      rule.ticker.trim().toUpperCase().endsWith(".HK"),
    );
    const hasUs = alerts.some(
      (rule) => !rule.ticker.trim().toUpperCase().endsWith(".HK"),
    );
    return `${hasUs ? "us" : ""}:${hasHk ? "hk" : ""}`;
  }, [alerts]);

  const handleShortcutsOpenChange = React.useCallback((next: boolean) => {
    if (next) {
      setOpenedPath(null);
      setAlertsOpenedPath(null);
      setQuotesBusy(false);
    }
    setShortcutsOpen(next);
  }, []);

  const toolsOpen = openedPath === pathname;
  const alertsOpen = alertsOpenedPath === pathname;
  const toolsActive = isToolsRouteActive(pathname);
  const workspaceTools = TOOLS_NAV_LINKS.filter((item) => item.group === "workspace");
  const systemTools = TOOLS_NAV_LINKS.filter((item) => item.group === "system");
  const planTools = TOOLS_NAV_LINKS.filter((item) => item.group === "plans");

  const hasTriggeredStop = evaluatedAlerts.items.some(
    (item) => item.status === "triggered" && item.kind === "stop",
  );
  const hasActiveAttention =
    evaluatedAlerts.triggeredCount > 0 || evaluatedAlerts.approachingCount > 0;
  const badgeCountLabel =
    evaluatedAlerts.totalCount > 9 ? "9+" : String(evaluatedAlerts.totalCount);
  const statusDotColor =
    evaluatedAlerts.triggeredCount > 0
      ? hasTriggeredStop
        ? "var(--al-bearish)"
        : "var(--al-bullish)"
      : "var(--al-gold)";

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

  // Close Level Alerts popover on outside click or Escape (restoring focus to bell).
  React.useEffect(() => {
    if (!alertsOpen) return;
    function onDocClick(e: MouseEvent) {
      if (!alertsRef.current?.contains(e.target as Node)) {
        setAlertsOpenedPath(null);
        setQuotesBusy(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setAlertsOpenedPath(null);
        setQuotesBusy(false);
        alertsTriggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [alertsOpen]);

  // Lightweight guarded live-quote fetch ONLY when the popover is open AND alerts are armed.
  React.useEffect(() => {
    if (!alertsOpen || alerts.length === 0) return;
    if (typeof fetchMarketQuotes !== "function") return;
    const markets: string[] = [];
    if (alertMarketsKey.includes("us")) markets.push("us");
    if (alertMarketsKey.includes("hk")) markets.push("hk");
    if (markets.length === 0) return;

    let cancelled = false;
    Promise.allSettled(
      markets.map((market) =>
        Promise.resolve().then(() => fetchMarketQuotes(market)),
      ),
    ).then((results) => {
      if (cancelled) return;
      const next = new Map<string, number>();
      for (const result of results) {
        if (result.status !== "fulfilled" || !result.value?.rows) continue;
        for (const row of result.value.rows) {
          if (
            row &&
            typeof row.ticker === "string" &&
            typeof row.price === "number" &&
            Number.isFinite(row.price) &&
            row.price > 0
          ) {
            next.set(row.ticker.trim().toUpperCase(), row.price);
          }
        }
      }
      if (next.size > 0) {
        setSpotByTicker(next);
      }
      setQuotesBusy(false);
    });

    return () => {
      cancelled = true;
    };
  }, [alertsOpen, alerts.length, alertMarketsKey]);

  const handleToggleTools = () => {
    setAlertsOpenedPath(null);
    setQuotesBusy(false);
    setOpenedPath((prev) => (prev === pathname ? null : pathname));
  };

  const handleToggleAlerts = () => {
    setOpenedPath(null);
    if (alertsOpen) {
      setAlertsOpenedPath(null);
      setQuotesBusy(false);
    } else {
      setAlertsOpenedPath(pathname);
      if (alerts.length > 0 && typeof fetchMarketQuotes === "function") {
        setQuotesBusy(true);
      }
    }
  };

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
          onClick={handleToggleTools}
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

      {/* Quiet Price Level Alerts Bell + Solid-Surface Popover */}
      <div className="relative" ref={alertsRef}>
        <button
          type="button"
          ref={alertsTriggerRef}
          data-testid="nav-alerts-bell"
          aria-label="Price level alerts"
          aria-haspopup="dialog"
          aria-expanded={alertsOpen}
          aria-controls="nav-level-alerts-popover"
          title={
            evaluatedAlerts.totalCount === 0
              ? "Price level alerts"
              : `${evaluatedAlerts.totalCount} price level alert${evaluatedAlerts.totalCount === 1 ? "" : "s"} armed`
          }
          onClick={handleToggleAlerts}
          className={
            alertsOpen
              ? "inline-flex items-center gap-1.5 rounded-full bg-muted/90 px-2.5 py-1.5 text-foreground shadow-2xs ring-1 ring-border transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 active:scale-[0.98]"
              : "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-muted-foreground transition-all duration-150 cursor-pointer hover:bg-muted/55 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 active:scale-[0.98]"
          }
        >
          {hasActiveAttention ? (
            <BellRing
              className="size-3.5 shrink-0 transition-colors"
              style={{ color: statusDotColor }}
              aria-hidden
            />
          ) : (
            <Bell
              className="size-3.5 shrink-0 transition-colors"
              style={
                evaluatedAlerts.totalCount > 0 ? { color: "var(--al-gold)" } : undefined
              }
              aria-hidden
            />
          )}

          {hasActiveAttention && (
            <span
              data-testid="nav-alerts-status-dot"
              className="size-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: statusDotColor }}
              aria-hidden
            />
          )}

          {evaluatedAlerts.totalCount > 0 && (
            <span
              data-testid="nav-alerts-badge"
              className="inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold leading-none tabular-nums"
              style={{
                backgroundColor: "var(--al-gold-container)",
                color: "var(--al-gold)",
                border: "1px solid color-mix(in srgb, var(--al-gold) 35%, transparent)",
              }}
            >
              {badgeCountLabel}
            </span>
          )}
        </button>

        {alertsOpen && (
          <div
            id="nav-level-alerts-popover"
            role="dialog"
            aria-label="Price level alerts"
            data-testid="nav-alerts-popover"
            className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] shadow-xl z-50"
          >
            {/* Subtle warm-gold editorial hairline */}
            <span
              aria-hidden="true"
              className="pointer-events-none block h-[2px] w-full"
              style={{
                background:
                  "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
              }}
            />

            {/* Header */}
            <div
              className="flex items-center justify-between gap-2 border-b px-3.5 py-2.5"
              style={{ borderColor: "var(--al-outline)" }}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold leading-4 text-[var(--al-on-surface)]">
                  Price Level Alerts
                </div>
                {evaluatedAlerts.totalCount > 0 ? (
                  <div className="mt-0.5 font-mono text-[10px] leading-3 text-[var(--al-on-surface-muted)] tabular-nums">
                    {quotesBusy
                      ? `Checking live quotes · ${evaluatedAlerts.totalCount} armed`
                      : evaluatedAlerts.triggeredCount > 0
                        ? `${evaluatedAlerts.triggeredCount} triggered · ${evaluatedAlerts.totalCount} armed`
                        : evaluatedAlerts.approachingCount > 0
                          ? `${evaluatedAlerts.approachingCount} near level · ${evaluatedAlerts.totalCount} armed`
                          : `${evaluatedAlerts.totalCount} armed`}
                  </div>
                ) : null}
              </div>

              {evaluatedAlerts.totalCount > 0 ? (
                <button
                  type="button"
                  data-testid="nav-alerts-clear-all"
                  onClick={() => {
                    clearAllLevelAlerts();
                    setQuotesBusy(false);
                  }}
                  className="shrink-0 cursor-pointer rounded-md px-2 py-1 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:bg-muted/60 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  Clear all
                </button>
              ) : null}
            </div>

            {/* Body */}
            {evaluatedAlerts.items.length === 0 ? (
              <div className="space-y-2.5 px-3.5 py-4">
                <p className="text-xs leading-5 text-[var(--al-on-surface-muted)]">
                  No price alerts armed yet. Open any stock&apos;s Sleep-Well Trade Plan to arm Entry, Stop, and Target alerts in one click.
                </p>
                <Link
                  href="/tickers"
                  onClick={() => setAlertsOpenedPath(null)}
                  className="inline-flex items-center text-xs font-semibold text-[var(--al-gold)] transition-opacity hover:opacity-85"
                >
                  Open Decision Desk →
                </Link>
              </div>
            ) : (
              <ul
                aria-label="Armed price level alerts"
                className="max-h-80 divide-y overflow-y-auto"
                style={{ borderColor: "var(--al-outline)" }}
              >
                {evaluatedAlerts.items.map((alert) => {
                  const statusMeta = alertStatusMeta(alert);
                  const kindLabel = alertKindLabel(alert.kind);
                  const dirSymbol = alert.direction === "below" ? "≤" : "≥";
                  return (
                    <li
                      key={alert.id}
                      data-testid={`nav-alert-row-${alert.id}`}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 transition-colors hover:bg-[var(--al-hover)]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            href={`/tickers?ticker=${encodeURIComponent(alert.ticker)}`}
                            onClick={() => setAlertsOpenedPath(null)}
                            className="font-mono text-xs font-bold tracking-tight text-[var(--al-on-surface)] hover:text-[var(--al-gold)]"
                          >
                            {alert.ticker}
                          </Link>
                          <span
                            className="text-[11px] font-semibold"
                            style={{ color: alertKindColor(alert.kind) }}
                          >
                            {kindLabel}
                          </span>
                          <span className="font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)]">
                            {`${dirSymbol} ${formatAlertPrice(alert.price, alert.currencyPrefix)}`}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[10px] leading-4 text-[var(--al-on-surface-muted)] tabular-nums">
                          {alert.spot != null
                            ? alert.status === "triggered"
                              ? `Spot ${formatAlertPrice(alert.spot, alert.currencyPrefix)} · level hit`
                              : `Spot ${formatAlertPrice(alert.spot, alert.currencyPrefix)} · ${alert.distancePct?.toFixed(1)}% away`
                            : alert.label}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          data-status={alert.status}
                          className="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold leading-4 whitespace-nowrap"
                          style={statusMeta.style}
                        >
                          {statusMeta.label}
                        </span>
                        <button
                          type="button"
                          data-testid={`nav-alert-dismiss-${alert.id}`}
                          aria-label={`Dismiss ${alert.ticker} ${kindLabel} alert`}
                          onClick={() => removeLevelAlert(alert.id)}
                          className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-[var(--al-on-surface-muted)] transition-colors hover:bg-muted/70 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                        >
                          <X className="size-3.5" aria-hidden />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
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
