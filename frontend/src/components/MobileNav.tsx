"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Menu, X } from "lucide-react";

import {
  HUB_NAV_LINKS,
  TOOLS_NAV_LINKS,
  alertKindColor,
  alertKindLabel,
  alertStatusMeta,
  formatAlertPrice,
  formatAlertSubtitle,
  isHubActive,
  isToolItemActive,
} from "@/components/AppNav";
import { fetchMarketQuotes } from "@/lib/api";
import {
  clearAllLevelAlerts,
  evaluateLevelAlerts,
  removeLevelAlert,
  useLevelAlerts,
} from "@/lib/level-alerts-store";

/**
 * MobileNav — hamburger button + slide-in drawer for narrow viewports.
 * Mirrors the 4-step primary navigation + separated WORKSPACE TOOLS section.
 */
export function MobileNav() {
  const pathname = usePathname() || "/";
  const [openedPath, setOpenedPath] = React.useState<string | null>(null);
  const [spotByTicker, setSpotByTicker] = React.useState<ReadonlyMap<string, number>>(
    () => new Map(),
  );
  const open = openedPath === pathname;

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
  const badgeCountLabel =
    evaluatedAlerts.totalCount > 9 ? "9+" : String(evaluatedAlerts.totalCount);

  React.useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenedPath(null);
    }
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Lightweight guarded live-quote fetch ONLY when the mobile drawer is open AND alerts are armed.
  React.useEffect(() => {
    if (!open || alerts.length === 0) return;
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
    });

    return () => {
      cancelled = true;
    };
  }, [open, alerts.length, alertMarketsKey]);

  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-label="Open navigation menu"
        aria-expanded={open}
        aria-controls="mobile-nav-drawer"
        title={
          evaluatedAlerts.totalCount > 0
            ? `Open navigation menu (${evaluatedAlerts.totalCount} price alert${evaluatedAlerts.totalCount === 1 ? "" : "s"} armed)`
            : "Open navigation menu"
        }
        onClick={() => setOpenedPath(pathname)}
        className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border bg-background/70 transition-all duration-150 hover:border-[var(--al-gold)]/50 hover:bg-muted/50 active:scale-95"
      >
        <Menu className="size-5" aria-hidden />
        {evaluatedAlerts.totalCount > 0 && (
          <span
            data-testid="mobile-nav-alerts-badge"
            className="pointer-events-none absolute -top-1 -right-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold leading-none tabular-nums"
            style={{
              backgroundColor: "var(--al-gold-container)",
              color: "var(--al-gold)",
              border: "1px solid color-mix(in srgb, var(--al-gold) 45%, transparent)",
            }}
            aria-hidden="true"
          >
            {badgeCountLabel}
          </span>
        )}
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[80] md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
            <button
              type="button"
              aria-label="Close navigation menu"
              className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
              onClick={() => setOpenedPath(null)}
            />
            <nav
              id="mobile-nav-drawer"
              className="absolute inset-y-0 right-0 flex h-dvh w-[min(19.5rem,86vw)] flex-col gap-1.5 overflow-x-hidden overflow-y-auto border-l border-border p-4 shadow-2xl"
              style={{ background: "var(--background)" }}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-heading font-extrabold tracking-tight text-base">
                  MarketPulse
                </span>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setOpenedPath(null)}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border transition-all hover:border-[var(--al-gold)]/50 hover:bg-muted/50 active:scale-95"
                >
                  <X className="size-5" aria-hidden />
                </button>
              </div>

              {/* 4 Primary Destinations */}
              <div className="space-y-1">
                {HUB_NAV_LINKS.map((item) => {
                  const active = isHubActive(pathname, item);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setOpenedPath(null)}
                      className={
                        active
                          ? "flex items-start gap-3 rounded-xl border border-border bg-muted/80 px-3 py-2.5 text-foreground shadow-2xs"
                          : "flex items-start gap-3 rounded-xl border border-transparent px-3 py-2.5 text-muted-foreground transition-all hover:border-border/60 hover:bg-muted/40 hover:text-foreground"
                      }
                    >
                      <Icon
                        className="mt-0.5 size-4 shrink-0"
                        style={active ? { color: "var(--al-gold)" } : undefined}
                        aria-hidden
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold">{item.label}</div>
                        <div className="text-xs leading-4 text-muted-foreground">{item.description}</div>
                      </div>
                    </Link>
                  );
                })}
              </div>

              {/* Armed Price Level Alerts Section for Mobile Commuters */}
              {evaluatedAlerts.items.length > 0 && (
                <section
                  data-testid="mobile-nav-alerts-section"
                  aria-label="Armed price level alerts"
                  className="mt-3 min-w-0 border-t pt-3"
                  style={{ borderColor: "var(--al-outline)" }}
                >
                  <div className="flex items-center justify-between gap-2 px-1 pb-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Bell
                        className="size-3.5 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden
                      />
                      <span className="al-eyebrow truncate">Price Level Alerts</span>
                      <span
                        className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold leading-none tabular-nums"
                        style={{
                          backgroundColor: "var(--al-gold-container)",
                          color: "var(--al-gold)",
                          border: "1px solid color-mix(in srgb, var(--al-gold) 35%, transparent)",
                        }}
                      >
                        {badgeCountLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid="mobile-nav-alerts-clear-all"
                      onClick={() => clearAllLevelAlerts()}
                      className="shrink-0 cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:bg-muted/60 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                    >
                      Clear all
                    </button>
                  </div>

                  <ul
                    aria-label="Armed price level alerts"
                    className="max-h-56 divide-y overflow-y-auto rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]"
                    style={{
                      borderColor: "var(--al-outline)",
                      backgroundColor: "var(--al-surface-elevated)",
                    }}
                  >
                    {evaluatedAlerts.items.map((alert) => {
                      const statusMeta = alertStatusMeta(alert);
                      const kindLabel = alertKindLabel(alert.kind);
                      const dirSymbol = alert.direction === "below" ? "≤" : "≥";
                      return (
                        <li
                          key={alert.id}
                          data-testid={`mobile-nav-alert-row-${alert.id}`}
                          className="flex min-w-0 items-center justify-between gap-2 px-2.5 py-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                              <Link
                                href={`/tickers?ticker=${encodeURIComponent(alert.ticker)}`}
                                onClick={() => setOpenedPath(null)}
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
                              <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)]">
                                {`${dirSymbol} ${formatAlertPrice(alert.price, alert.currencyPrefix)}`}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate font-mono text-[10px] leading-4 text-[var(--al-on-surface-muted)] tabular-nums">
                              {formatAlertSubtitle(alert)}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <span
                              data-status={alert.status}
                              className="inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-bold leading-4 whitespace-nowrap"
                              style={statusMeta.style}
                            >
                              {statusMeta.label}
                            </span>
                            <button
                              type="button"
                              data-testid={`mobile-nav-alert-dismiss-${alert.id}`}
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
                </section>
              )}

              {/* Clearly Separated Workspace Tools Section (includes Plans & Proof at bottom) */}
              <div
                className="mt-3 border-t pt-3"
                style={{ borderColor: "var(--al-outline)" }}
              >
                <div className="al-eyebrow px-3 pb-2">Workspace Tools</div>
                <div className="space-y-1">
                  {TOOLS_NAV_LINKS.map((item) => {
                    const active = isToolItemActive(pathname, item.href);
                    const Icon = item.icon;
                    const isPlans = item.group === "plans";
                    return (
                      <div
                        key={item.href}
                        className={isPlans ? "mt-2 border-t pt-2" : undefined}
                        style={isPlans ? { borderColor: "var(--al-outline)" } : undefined}
                      >
                        <Link
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          onClick={() => setOpenedPath(null)}
                          className={
                            active
                              ? "flex items-start gap-3 rounded-xl border border-border bg-muted/80 px-3 py-2 text-foreground shadow-2xs"
                              : "flex items-start gap-3 rounded-xl border border-transparent px-3 py-2 text-muted-foreground transition-all hover:border-border/60 hover:bg-muted/40 hover:text-foreground"
                          }
                        >
                          <Icon
                            className="mt-0.5 size-4 shrink-0"
                            style={
                              active || isPlans
                                ? { color: "var(--al-gold)" }
                                : undefined
                            }
                            aria-hidden
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold">{item.label}</div>
                            <div className="text-xs leading-4 text-muted-foreground">{item.description}</div>
                          </div>
                        </Link>
                      </div>
                    );
                  })}
                </div>
              </div>
            </nav>
          </div>,
          document.body,
        )}
    </div>
  );
}
