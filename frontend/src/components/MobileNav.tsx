"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Briefcase,
  Copy,
  Menu,
  NotebookPen,
  Search,
  Star,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

import {
  HUB_NAV_LINKS,
  TOOLS_NAV_LINKS,
  alertKindColor,
  alertKindLabel,
  alertStatusMeta,
  buildLevelAlertsChecklistMarkdown,
  formatAlertPrice,
  formatAlertSubtitle,
  isHubActive,
  isToolItemActive,
  usePortfolioHoldingsCount,
} from "@/components/AppNav";
import { MarketSessionPulseBar } from "@/components/MarketSessionPulseBar";
import { fetchMarketQuotes } from "@/lib/api";
import {
  playDeskSound,
  toggleDeskSound,
  useDeskSoundEnabled,
} from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  evaluateLevelAlerts,
  removeLevelAlert,
  useLevelAlerts,
  type LevelAlertsEvaluation,
} from "@/lib/level-alerts-store";
import { usePinnedTickers } from "@/lib/pinned-tickers-store";
import { usePortfolioState } from "@/lib/portfolio-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { useTickerNotes } from "@/lib/ticker-notes-store";

type AlertMarketFilter = "all" | "hk" | "us";

const PERSONAL_WORKSPACE_PILL_CLASS =
  "inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)]/45 bg-[#fef9eb] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#7c5a00] transition-colors hover:border-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50";

function isHkAlertTicker(ticker: string): boolean {
  return ticker.trim().toUpperCase().endsWith(".HK");
}

function copyWithFocusedTextareaFallback(text: string): boolean {
  if (typeof document === "undefined" || !text) return false;
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "0";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  document.body.appendChild(textarea);
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return typeof document.execCommand === "function"
      ? document.execCommand("copy")
      : false;
  } catch {
    return false;
  } finally {
    if (textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
  }
}

/**
 * MobileNav — hamburger button + slide-in drawer for narrow viewports.
 * Mirrors the 5-step primary navigation + separated WORKSPACE TOOLS section.
 */
export function MobileNav() {
  const pathname = usePathname() || "/";
  const [openedPath, setOpenedPath] = React.useState<string | null>(null);
  const [spotByTicker, setSpotByTicker] = React.useState<ReadonlyMap<string, number>>(
    () => new Map(),
  );
  const [alertsCopied, setAlertsCopied] = React.useState(false);
  const [marketFilter, setMarketFilter] =
    React.useState<AlertMarketFilter>("all");
  const copyAlertsTimerRef = React.useRef<number | null>(null);
  const mountedRef = React.useRef(true);
  const open = openedPath === pathname;

  const closeDrawer = React.useCallback(() => {
    setOpenedPath(null);
    setMarketFilter("all");
  }, []);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyAlertsTimerRef.current != null) {
        window.clearTimeout(copyAlertsTimerRef.current);
        copyAlertsTimerRef.current = null;
      }
    };
  }, []);

  const alerts = useLevelAlerts();
  const soundOn = useDeskSoundEnabled();
  const portfolioHoldingsCount = usePortfolioHoldingsCount();
  const portfolio = usePortfolioState();
  const pinnedTickers = usePinnedTickers();
  const tickerNotes = useTickerNotes();

  const holdingsCount = portfolio.holdings.filter((h) => h.shares > 0).length;
  const pinnedCount = pinnedTickers.length;
  const notesCount = Object.keys(tickerNotes).length;
  const hasPersonalPills =
    holdingsCount > 0 || pinnedCount > 0 || notesCount > 0;

  const handlePersonalPillClick = React.useCallback(() => {
    playDeskSound("tick");
    closeDrawer();
  }, [closeDrawer]);

  const handleToggleDeskSound = React.useCallback(() => {
    const next = toggleDeskSound();
    if (next) {
      playDeskSound("tick");
    }
  }, []);

  const handleOpenSearch = React.useCallback(() => {
    playDeskSound("tick");
    closeDrawer();
    if (typeof document !== "undefined") {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "k",
          ctrlKey: true,
          metaKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    }
  }, [closeDrawer]);

  const portfolioBadgeLabel =
    portfolioHoldingsCount > 99 ? "99+" : String(portfolioHoldingsCount);
  const evaluatedAlerts = React.useMemo(
    () => evaluateLevelAlerts(alerts, spotByTicker),
    [alerts, spotByTicker],
  );
  const alertMarketsKey = React.useMemo(() => {
    const hasHk = alerts.some((rule) => isHkAlertTicker(rule.ticker));
    const hasUs = alerts.some((rule) => !isHkAlertTicker(rule.ticker));
    return `${hasUs ? "us" : ""}:${hasHk ? "hk" : ""}`;
  }, [alerts]);
  const { hkAlertCount, usAlertCount } = React.useMemo(() => {
    let hk = 0;
    let us = 0;
    for (const item of evaluatedAlerts.items) {
      if (isHkAlertTicker(item.ticker)) {
        hk += 1;
      } else {
        us += 1;
      }
    }
    return { hkAlertCount: hk, usAlertCount: us };
  }, [evaluatedAlerts.items]);
  const showMarketFilter = hkAlertCount > 0 && usAlertCount > 0;
  const effectiveMarketFilter: AlertMarketFilter = showMarketFilter
    ? marketFilter
    : "all";
  const marketScopedAlerts = React.useMemo<LevelAlertsEvaluation>(() => {
    if (effectiveMarketFilter === "all") return evaluatedAlerts;
    const items = evaluatedAlerts.items.filter((item) =>
      effectiveMarketFilter === "hk"
        ? isHkAlertTicker(item.ticker)
        : !isHkAlertTicker(item.ticker),
    );
    let triggeredCount = 0;
    let approachingCount = 0;
    for (const item of items) {
      if (item.status === "triggered") triggeredCount += 1;
      else if (item.status === "approaching") approachingCount += 1;
    }
    return {
      items,
      triggeredCount,
      approachingCount,
      totalCount: items.length,
    };
  }, [evaluatedAlerts, effectiveMarketFilter]);
  const badgeCountLabel =
    evaluatedAlerts.totalCount > 9 ? "9+" : String(evaluatedAlerts.totalCount);
  const alertsSummaryText =
    evaluatedAlerts.totalCount === 0
      ? "0 armed"
      : evaluatedAlerts.triggeredCount > 0
        ? `${evaluatedAlerts.totalCount} armed · ${evaluatedAlerts.triggeredCount} triggered`
        : `${evaluatedAlerts.totalCount} armed`;
  const primaryAlertTicker = evaluatedAlerts.items[0]?.ticker ?? null;
  const alertsTradePlanHref = primaryAlertTicker
    ? `/tickers?ticker=${encodeURIComponent(primaryAlertTicker)}#trade-discipline-planner`
    : "/tickers#trade-discipline-planner";

  const handleSelectMarketFilter = React.useCallback(
    (next: AlertMarketFilter) => {
      setMarketFilter(next);
      if (next !== effectiveMarketFilter) {
        setAlertsCopied(false);
        if (copyAlertsTimerRef.current != null) {
          window.clearTimeout(copyAlertsTimerRef.current);
          copyAlertsTimerRef.current = null;
        }
        playDeskSound("tick");
      }
    },
    [effectiveMarketFilter],
  );

  const handleCopyAlerts = React.useCallback(async () => {
    if (marketScopedAlerts.items.length === 0) return;
    const markdown = buildLevelAlertsChecklistMarkdown(marketScopedAlerts);
    if (!markdown) return;

    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }

    if (!copied) {
      copyWithFocusedTextareaFallback(markdown);
    }

    if (!mountedRef.current) return;
    setAlertsCopied(true);
    if (copyAlertsTimerRef.current != null) {
      window.clearTimeout(copyAlertsTimerRef.current);
    }
    copyAlertsTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setAlertsCopied(false);
      }
      copyAlertsTimerRef.current = null;
    }, 2000);
  }, [marketScopedAlerts]);

  const handleClearTriggeredAlerts = React.useCallback(() => {
    const triggered = evaluatedAlerts.items.filter(
      (alert) => alert.status === "triggered",
    );
    if (triggered.length === 0) return;
    const triggeredIds = new Set(triggered.map((alert) => alert.id));
    for (const alert of triggered) {
      removeLevelAlert(alert.id);
    }
    const remaining = evaluatedAlerts.items.filter(
      (alert) => !triggeredIds.has(alert.id),
    );
    const remainingHasHk = remaining.some((alert) =>
      isHkAlertTicker(alert.ticker),
    );
    const remainingHasUs = remaining.some(
      (alert) => !isHkAlertTicker(alert.ticker),
    );
    if (!remainingHasHk || !remainingHasUs) {
      setMarketFilter("all");
    }
    setAlertsCopied(false);
    if (copyAlertsTimerRef.current != null) {
      window.clearTimeout(copyAlertsTimerRef.current);
      copyAlertsTimerRef.current = null;
    }
  }, [evaluatedAlerts.items]);

  const handleDismissAlert = React.useCallback(
    (alertId: string) => {
      removeLevelAlert(alertId);
      const remaining = evaluatedAlerts.items.filter(
        (item) => item.id !== alertId,
      );
      const remainingHasHk = remaining.some((item) =>
        isHkAlertTicker(item.ticker),
      );
      const remainingHasUs = remaining.some(
        (item) => !isHkAlertTicker(item.ticker),
      );
      if (!remainingHasHk || !remainingHasUs) {
        setMarketFilter("all");
      }
      setAlertsCopied(false);
      if (copyAlertsTimerRef.current != null) {
        window.clearTimeout(copyAlertsTimerRef.current);
        copyAlertsTimerRef.current = null;
      }
    },
    [evaluatedAlerts.items],
  );

  const handleClearAllAlerts = React.useCallback(() => {
    clearAllLevelAlerts();
    setMarketFilter("all");
    setAlertsCopied(false);
    if (copyAlertsTimerRef.current != null) {
      window.clearTimeout(copyAlertsTimerRef.current);
      copyAlertsTimerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") closeDrawer();
    }
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, closeDrawer]);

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
        onClick={() => {
          setMarketFilter("all");
          setOpenedPath(pathname);
        }}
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
              className="absolute inset-0 bg-black/50 dark:bg-black/65"
              onClick={closeDrawer}
            />
            <nav
              id="mobile-nav-drawer"
              className="absolute inset-y-0 right-0 flex h-dvh w-[min(19.5rem,86vw)] flex-col gap-1.5 overflow-x-hidden overflow-y-auto border-l border-slate-200 bg-white p-4 text-[var(--al-on-surface)] opacity-100 shadow-2xl dark:border-slate-700 dark:bg-[#161e2e]"
              style={{ opacity: 1, isolation: "isolate" }}
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-heading font-extrabold tracking-tight text-base">
                  MarketPulse
                </span>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={closeDrawer}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border transition-all hover:border-[var(--al-gold)]/50 hover:bg-muted/50 active:scale-95"
                >
                  <X className="size-5" aria-hidden />
                </button>
              </div>

              {/* Quick Command Search, Live HKT Market Session Pulse & Opt-In Desk Audio Controls */}
              <div className="mb-2 flex min-w-0 flex-col gap-1.5 border-b border-slate-200 pb-3 dark:border-slate-700">
                <button
                  type="button"
                  data-testid="mobile-nav-search-btn"
                  title="Search stocks, notes, alerts (⌘K)"
                  onClick={handleOpenSearch}
                  className="flex w-full min-w-0 max-w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs font-medium text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/55 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 active:scale-[0.99] dark:border-slate-700 dark:bg-[#1e293b] dark:hover:bg-[#263348]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Search
                      className="size-3.5 shrink-0"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden
                    />
                    <span className="truncate">Search stocks, notes, alerts…</span>
                  </span>
                  <kbd
                    aria-hidden="true"
                    className="shrink-0 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-[var(--al-on-surface-muted)] dark:border-slate-600 dark:bg-[#161e2e]"
                  >
                    ⌘K
                  </kbd>
                </button>
                {hasPersonalPills ? (
                  <div
                    data-testid="mobile-nav-personal-pills"
                    className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                  >
                    {holdingsCount > 0 ? (
                      <Link
                        data-testid="mobile-nav-pill-portfolio"
                        href="/portfolio"
                        onClick={handlePersonalPillClick}
                        className={PERSONAL_WORKSPACE_PILL_CLASS}
                      >
                        <Briefcase
                          className="size-3 shrink-0"
                          style={{ color: "var(--al-gold)" }}
                          aria-hidden="true"
                        />
                        <span>Book ({holdingsCount})</span>
                      </Link>
                    ) : null}
                    {pinnedCount > 0 ? (
                      <Link
                        data-testid="mobile-nav-pill-pinned"
                        href="/list"
                        onClick={handlePersonalPillClick}
                        className={PERSONAL_WORKSPACE_PILL_CLASS}
                      >
                        <Star
                          className="size-3 shrink-0 fill-current"
                          style={{ color: "var(--al-gold)" }}
                          aria-hidden="true"
                        />
                        <span>Pinned ({pinnedCount})</span>
                      </Link>
                    ) : null}
                    {notesCount > 0 ? (
                      <Link
                        data-testid="mobile-nav-pill-notes"
                        href="/profile#private-notebook"
                        onClick={handlePersonalPillClick}
                        className={PERSONAL_WORKSPACE_PILL_CLASS}
                      >
                        <NotebookPen
                          className="size-3 shrink-0"
                          style={{ color: "var(--al-gold)" }}
                          aria-hidden="true"
                        />
                        <span>Notes ({notesCount})</span>
                      </Link>
                    ) : null}
                  </div>
                ) : null}
                <MarketSessionPulseBar />
                <button
                  type="button"
                  data-testid="mobile-nav-sound-toggle"
                  aria-pressed={soundOn}
                  aria-label={
                    soundOn
                      ? "Mute desk audio cues"
                      : "Enable subtle desk audio cues"
                  }
                  onClick={handleToggleDeskSound}
                  className="flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:border-slate-700 dark:bg-[#1e293b]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    {soundOn ? (
                      <Volume2
                        className="size-3.5 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden
                      />
                    ) : (
                      <VolumeX
                        className="size-3.5 shrink-0 text-[var(--al-on-surface-muted)]"
                        aria-hidden
                      />
                    )}
                    <span className="truncate">Desk Audio Cues</span>
                  </span>
                  <span
                    className="shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide"
                    style={
                      soundOn
                        ? {
                            backgroundColor: "var(--al-gold-container)",
                            color: "var(--al-gold)",
                            borderColor:
                              "color-mix(in srgb, var(--al-gold) 40%, transparent)",
                          }
                        : {
                            backgroundColor: "var(--al-gray-bg)",
                            color: "var(--al-gray-fg)",
                            borderColor: "var(--al-outline)",
                          }
                    }
                  >
                    {soundOn ? "On" : "Muted"}
                  </span>
                </button>
                <div
                  data-testid="mobile-nav-alerts-summary"
                  data-armed-count={evaluatedAlerts.totalCount}
                  data-triggered-count={evaluatedAlerts.triggeredCount}
                  className="flex w-full min-w-0 flex-col gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#1e293b]"
                >
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 font-medium">
                      <Bell
                        className="size-3.5 shrink-0"
                        style={{
                          color:
                            evaluatedAlerts.totalCount > 0
                              ? "var(--al-gold)"
                              : "var(--al-on-surface-muted)",
                        }}
                        aria-hidden
                      />
                      <span className="truncate">Price Alerts</span>
                    </span>
                    <span
                      data-testid="mobile-nav-alerts-summary-count"
                      className="shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums"
                      style={
                        evaluatedAlerts.triggeredCount > 0
                          ? {
                              backgroundColor: "var(--al-amber-bg)",
                              color: "var(--al-amber-fg)",
                              borderColor:
                                "color-mix(in srgb, var(--al-amber-fg) 35%, transparent)",
                            }
                          : evaluatedAlerts.totalCount > 0
                            ? {
                                backgroundColor: "var(--al-gold-container)",
                                color: "var(--al-gold)",
                                borderColor:
                                  "color-mix(in srgb, var(--al-gold) 40%, transparent)",
                              }
                            : {
                                backgroundColor: "var(--al-gray-bg)",
                                color: "var(--al-gray-fg)",
                                borderColor: "var(--al-outline)",
                              }
                      }
                    >
                      {alertsSummaryText}
                    </span>
                  </div>
                  {evaluatedAlerts.totalCount > 0 ? (
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <Link
                        href="/portfolio"
                        data-testid="mobile-nav-alerts-portfolio-jump"
                        onClick={closeDrawer}
                        className="inline-flex min-w-0 shrink-0 items-center whitespace-nowrap rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/60 hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:border-slate-600 dark:bg-[#161e2e] dark:hover:border-[var(--al-gold)]/60"
                      >
                        Portfolio →
                      </Link>
                      <Link
                        href={alertsTradePlanHref}
                        data-testid="mobile-nav-alerts-trade-plan-jump"
                        onClick={closeDrawer}
                        className="inline-flex min-w-0 shrink-0 items-center whitespace-nowrap rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/60 hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:border-slate-600 dark:bg-[#161e2e] dark:hover:border-[var(--al-gold)]/60"
                      >
                        Trade Plan →
                      </Link>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* 5 Primary Destinations */}
              <div className="space-y-1">
                {HUB_NAV_LINKS.map((item) => {
                  const active = isHubActive(pathname, item);
                  const Icon = item.icon;
                  const showPortfolioCount =
                    item.href === "/portfolio" && portfolioHoldingsCount > 0;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      data-testid={item.mobileTestId}
                      aria-current={active ? "page" : undefined}
                      onClick={closeDrawer}
                      className={
                        active
                          ? "flex min-w-0 items-start gap-3 rounded-xl border border-border bg-muted/80 px-3 py-2.5 text-foreground shadow-2xs"
                          : "flex min-w-0 items-start gap-3 rounded-xl border border-transparent px-3 py-2.5 text-muted-foreground transition-all hover:border-border/60 hover:bg-muted/40 hover:text-foreground"
                      }
                    >
                      <Icon
                        className="mt-0.5 size-4 shrink-0"
                        style={active ? { color: "var(--al-gold)" } : undefined}
                        aria-hidden
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-sm font-semibold">
                            {item.label}
                          </span>
                          {showPortfolioCount && (
                            <span
                              data-testid="mobile-nav-portfolio-count"
                              className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold leading-none tabular-nums"
                              style={{
                                backgroundColor: "var(--al-gold-container)",
                                color: "var(--al-gold)",
                                border:
                                  "1px solid color-mix(in srgb, var(--al-gold) 35%, transparent)",
                              }}
                            >
                              {portfolioBadgeLabel}
                            </span>
                          )}
                        </div>
                        <div className="text-xs leading-4 text-muted-foreground">
                          {item.description}
                        </div>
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
                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-1 pb-2">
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
                    <div className="flex min-w-0 flex-wrap items-center gap-1">
                      <button
                        type="button"
                        data-testid="mobile-nav-alerts-copy-btn"
                        aria-label={
                          alertsCopied
                            ? "Copied armed price level alerts"
                            : "Copy armed price level alerts"
                        }
                        title={
                          effectiveMarketFilter === "hk"
                            ? "Copy HKEX armed alerts Markdown checklist"
                            : effectiveMarketFilter === "us"
                              ? "Copy US armed alerts Markdown checklist"
                              : "Copy broker-ready Markdown checklist of armed alerts"
                        }
                        onClick={() => void handleCopyAlerts()}
                        className="al-chip-btn shrink-0 whitespace-nowrap bg-slate-50 px-2 py-0.5 text-[11px] text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:bg-[#1e293b]"
                        style={
                          alertsCopied
                            ? {
                                backgroundColor: "var(--al-green-bg)",
                                color: "var(--al-green-fg)",
                                borderColor:
                                  "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                              }
                            : undefined
                        }
                      >
                        {alertsCopied ? (
                          <span>✓ Copied</span>
                        ) : (
                          <>
                            <Copy className="size-3 shrink-0" aria-hidden />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      {evaluatedAlerts.triggeredCount > 0 ? (
                        <button
                          type="button"
                          data-testid="mobile-nav-alerts-clear-triggered-btn"
                          title={`Dismiss ${evaluatedAlerts.triggeredCount} triggered alert${evaluatedAlerts.triggeredCount === 1 ? "" : "s"} while keeping active levels`}
                          onClick={handleClearTriggeredAlerts}
                          className="min-w-0 shrink-0 cursor-pointer whitespace-nowrap rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 transition-colors hover:border-[var(--al-gold)]/60 hover:bg-amber-100 hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:border-amber-500/35 dark:bg-[#2a2215] dark:text-amber-300 dark:hover:border-[var(--al-gold)]/60 dark:hover:bg-[#342a18] dark:hover:text-amber-200"
                        >
                          {`Clear Triggered (${evaluatedAlerts.triggeredCount})`}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        data-testid="mobile-nav-alerts-clear-all"
                        onClick={handleClearAllAlerts}
                        className="shrink-0 cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-100 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:hover:bg-slate-800"
                      >
                        Clear all
                      </button>
                    </div>
                  </div>

                  {showMarketFilter ? (
                    <div
                      data-testid="mobile-nav-alerts-market-filter"
                      role="group"
                      aria-label="Filter alerts by market"
                      className="flex min-w-0 max-w-full flex-wrap items-center gap-1 px-1 pb-2"
                    >
                      {(
                        [
                          {
                            id: "all",
                            label: `All (${evaluatedAlerts.totalCount})`,
                            testId: "mobile-nav-alerts-market-all",
                          },
                          {
                            id: "hk",
                            label: `HKEX (${hkAlertCount})`,
                            testId: "mobile-nav-alerts-market-hk",
                          },
                          {
                            id: "us",
                            label: `US (${usAlertCount})`,
                            testId: "mobile-nav-alerts-market-us",
                          },
                        ] as const
                      ).map((chip) => {
                        const isActive = effectiveMarketFilter === chip.id;
                        return (
                          <button
                            key={chip.id}
                            type="button"
                            data-testid={chip.testId}
                            aria-pressed={isActive}
                            onClick={() => handleSelectMarketFilter(chip.id)}
                            className={`inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] leading-4 tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 ${
                              isActive
                                ? "font-bold border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                                : "border-slate-200 bg-slate-50 font-semibold text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:bg-slate-100 hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#1e293b] dark:hover:bg-[#263348]"
                            }`}
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  <ul
                    aria-label="Armed price level alerts"
                    className="max-h-56 divide-y divide-slate-200 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 dark:divide-slate-700 dark:border-slate-700 dark:bg-[#1e293b]"
                  >
                    {marketScopedAlerts.items.map((alert) => {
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
                                onClick={closeDrawer}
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
                            <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
                              <span
                                title={formatAlertSubtitle(alert)}
                                className="min-w-0 truncate font-mono text-[10px] leading-4 text-[var(--al-on-surface-muted)] tabular-nums"
                              >
                                {formatAlertSubtitle(alert)}
                              </span>
                              <Link
                                href={`/tickers?ticker=${encodeURIComponent(alert.ticker)}#trade-discipline-planner`}
                                data-testid={`mobile-nav-alert-plan-link-${alert.id}`}
                                aria-label={`Open ${alert.ticker} Trade Plan`}
                                title={`Jump to ${alert.ticker} Sleep-Well Trade Plan`}
                                onClick={closeDrawer}
                                className="shrink-0 whitespace-nowrap rounded-sm font-sans text-[10px] font-semibold leading-4 text-[var(--al-gold)] transition-opacity hover:underline hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                              >
                                Plan →
                              </Link>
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
                              onClick={() => handleDismissAlert(alert.id)}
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
                          onClick={closeDrawer}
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
