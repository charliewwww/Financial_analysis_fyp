"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  QueryClient,
  QueryClientContext,
  useQuery,
} from "@tanstack/react-query";
import {
  Activity,
  ArrowUpDown,
  BarChart3,
  Bell,
  BellRing,
  BookOpen,
  Briefcase,
  Check,
  ChevronDown,
  Coins,
  Compass,
  Copy,
  Eye,
  EyeOff,
  GitBranch,
  Keyboard,
  Pencil,
  RotateCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

import {
  setKeyboardShortcutsModalOpen,
  UnifiedKeyboardShortcutsHost,
} from "@/components/KeyboardShortcuts";
import { MarketSessionPulseBar } from "@/components/MarketSessionPulseBar";
import * as api from "@/lib/api";
import {
  playDeskSound,
  toggleDeskSound,
  useDeskSoundEnabled,
} from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  evaluateLevelAlerts,
  removeLevelAlert,
  upsertSingleLevelAlert,
  useLevelAlerts,
  type EvaluatedLevelAlert,
  type LevelAlertDirection,
  type LevelAlertKind,
  type LevelAlertStatus,
  type LevelAlertsEvaluation,
} from "@/lib/level-alerts-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import type { PipelineHealthResponse } from "@/types/api";

export const PORTFOLIO_HOLDINGS_STORAGE_KEY = "marketpulse-portfolio-holdings-v1";
export const PORTFOLIO_HOLDINGS_CHANGE_EVENT = "mp-portfolio-change";

function getMarketQuotesFetcher(): typeof api.fetchMarketQuotes | null {
  try {
    if (
      "fetchMarketQuotes" in api &&
      typeof api.fetchMarketQuotes === "function"
    ) {
      return api.fetchMarketQuotes;
    }
  } catch {
    /* ignore partial-mock property errors */
  }
  return null;
}

function getPipelineHealthFetcher(): typeof api.fetchPipelineHealth | null {
  try {
    if (
      "fetchPipelineHealth" in api &&
      typeof api.fetchPipelineHealth === "function"
    ) {
      return api.fetchPipelineHealth;
    }
  } catch {
    /* ignore partial-mock property errors */
  }
  return null;
}

function formatConciseEngineModel(model?: string | null): string {
  const raw = (model ?? "").trim();
  if (!raw) return "";
  const segments = raw.split("/").filter(Boolean);
  const short = (segments[segments.length - 1] ?? raw).trim();
  if (short.length <= 22) return short;
  return `${short.slice(0, 21)}…`;
}

let cachedPortfolioRaw: string | null | undefined = undefined;
let cachedPortfolioCount = 0;

function parsePortfolioHoldingsCount(raw: string): number {
  try {
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed)
      ? parsed
      : parsed &&
          typeof parsed === "object" &&
          Array.isArray((parsed as { holdings?: unknown }).holdings)
        ? (parsed as { holdings: unknown[] }).holdings
        : null;
    if (!list) return 0;
    let count = 0;
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const ticker =
        typeof rec.ticker === "string"
          ? rec.ticker.trim()
          : typeof rec.symbol === "string"
            ? rec.symbol.trim()
            : "";
      if (!ticker) continue;
      if (
        typeof rec.shares === "number" &&
        (!Number.isFinite(rec.shares) || rec.shares <= 0)
      ) {
        continue;
      }
      if (
        typeof rec.quantity === "number" &&
        (!Number.isFinite(rec.quantity) || rec.quantity <= 0)
      ) {
        continue;
      }
      count += 1;
    }
    return count;
  } catch {
    return 0;
  }
}

function getPortfolioHoldingsCountSnapshot(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(PORTFOLIO_HOLDINGS_STORAGE_KEY);
    if (raw === cachedPortfolioRaw) return cachedPortfolioCount;
    cachedPortfolioRaw = raw;
    cachedPortfolioCount = raw ? parsePortfolioHoldingsCount(raw) : 0;
    return cachedPortfolioCount;
  } catch {
    return 0;
  }
}

function getServerPortfolioHoldingsCountSnapshot(): number {
  return 0;
}

function subscribePortfolioHoldingsCount(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key === PORTFOLIO_HOLDINGS_STORAGE_KEY) {
      onStoreChange();
    }
  };
  const handleCustom = () => onStoreChange();

  window.addEventListener("storage", handleStorage);
  window.addEventListener(PORTFOLIO_HOLDINGS_CHANGE_EVENT, handleCustom);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(PORTFOLIO_HOLDINGS_CHANGE_EVENT, handleCustom);
  };
}

/**
 * Lightweight decoupled reader for Personal Portfolio Co-Pilot holdings count.
 * Reads localStorage key "marketpulse-portfolio-holdings-v1" and reacts to
 * "mp-portfolio-change" and cross-tab "storage" events with SSR snapshot 0.
 */
export function usePortfolioHoldingsCount(): number {
  return React.useSyncExternalStore(
    subscribePortfolioHoldingsCount,
    getPortfolioHoldingsCountSnapshot,
    getServerPortfolioHoldingsCountSnapshot,
  );
}

export interface HubNavItem {
  href: string;
  label: string;
  description: string;
  icon: typeof Compass;
  matchPrefixes: string[];
  desktopTestId?: string;
  mobileTestId?: string;
}

export interface ToolNavItem {
  href: string;
  label: string;
  description: string;
  icon: typeof Compass;
  group: "workspace" | "system" | "plans";
}

/**
 * Unmistakable 5-step primary navigation:
 * 1. Insight (/) — Start here: one click to obtain market insight
 * 2. Analyze (/tickers) — Single-stock Decision Desk & Full Research Dossier
 * 3. Portfolio (/portfolio) — Personal Portfolio Co-Pilot: hold, trim, add & cash deployment
 * 4. Library (/signals) — Past signal cards & archived sector reports
 * 5. Track Record (/performance) — Verified 5-day accuracy & benchmark proof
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
    href: "/portfolio",
    label: "Portfolio",
    description: "Personal Portfolio Co-Pilot: hold, trim, add & cash deployment",
    icon: Briefcase,
    matchPrefixes: ["/portfolio"],
    desktopTestId: "nav-portfolio-link",
    mobileTestId: "mobile-nav-portfolio-link",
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
    : "inline-flex items-center gap-1 text-[13px] whitespace-nowrap rounded-full px-2.5 py-1.5 font-medium transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 active:scale-[0.98]";
  return active
    ? `${base} bg-muted/90 text-foreground font-semibold shadow-2xs ring-1 ring-border`
    : `${base} text-muted-foreground hover:bg-muted/55 hover:text-foreground`;
}

export function formatAlertPrice(price: number, prefix: string): string {
  if (!Number.isFinite(price)) return `${prefix}0.00`;
  return `${prefix}${price.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const MASKED_ALERT_PRICE = "••••";

/**
 * Formats an alert trigger or spot price with optional privacy masking.
 * When `hidePrices` is true, returns `"••••"` with zero currency prefix leaks.
 */
export function formatAlertTriggerPrice(
  price: number,
  prefix: string,
  hidePrices = false,
): string {
  if (hidePrices) return MASKED_ALERT_PRICE;
  return formatAlertPrice(price, prefix);
}

export type NavAlertKindFilter = "all" | "stop" | "target" | "entry";

/**
 * Maps a `LevelAlertKind` onto one of the three canonical filter buckets.
 */
export function classifyAlertKindBucket(
  kind: LevelAlertKind,
): Exclude<NavAlertKindFilter, "all"> {
  if (kind === "stop") return "stop";
  if (kind === "target") return "target";
  return "entry";
}

/**
 * Pure, non-mutating filter for Global Armed Alerts by kind bucket.
 */
export function filterNavAlertsByKind<T extends { kind: LevelAlertKind }>(
  items: readonly T[],
  kindFilter: NavAlertKindFilter = "all",
): T[] {
  if (kindFilter === "all") return [...items];
  return items.filter(
    (item) => classifyAlertKindBucket(item.kind) === kindFilter,
  );
}

export function alertKindLabel(kind: LevelAlertKind): string {
  if (kind === "entry") return "Entry";
  if (kind === "stop") return "Stop";
  return "Target";
}

export function alertKindColor(kind: LevelAlertKind): string {
  if (kind === "stop") return "var(--al-red-fg)";
  if (kind === "target") return "var(--al-green-fg)";
  return "var(--al-gold)";
}

export function defaultDirectionForAlertKind(
  kind: LevelAlertKind,
): LevelAlertDirection {
  return kind === "target" ? "above" : "below";
}

/**
 * Maps an alert's distance-to-trigger percentage into a 6–100% visual proximity
 * meter fill width on a 0%..10% scale:
 * - Triggered alerts always fill 100%.
 * - Missing/non-finite distancePct (no live quote or diverged quote) returns null.
 * - Closer levels fill fuller (0.5% away -> 95%, 5% away -> 50%, >=10% away -> 6% floor).
 */
export function computeAlertProximityPct(
  distancePct: number | null,
  status: LevelAlertStatus,
): number | null {
  if (status === "triggered") return 100;
  if (distancePct == null || !Number.isFinite(distancePct)) return null;
  return Math.round(
    Math.max(
      6,
      Math.min(96, (1 - Math.min(Math.abs(distancePct), 10) / 10) * 100),
    ),
  );
}

/**
 * Computes a 1-click ±2% ladder step price from live spot for re-arming a
 * triggered alert without manual typing:
 * - "below" -> spot * 0.98 (rounded to cents)
 * - "above" -> spot * 1.02 (rounded to cents)
 */
export function computeRearmPrice(
  spot: number,
  direction: LevelAlertDirection,
): number {
  if (!Number.isFinite(spot) || spot <= 0) return 0;
  const factor = direction === "below" ? 0.98 : 1.02;
  return Math.round(spot * factor * 100) / 100;
}

function alertProximityColor(alert: EvaluatedLevelAlert): string {
  if (alert.status === "triggered") {
    return alert.kind === "stop" ? "var(--al-bearish)" : "var(--al-bullish)";
  }
  if (alert.status === "approaching") {
    return "var(--al-gold)";
  }
  return "var(--al-neutral)";
}

type AlertStatusFilter = "all" | "triggered" | "approaching";
type AlertMarketFilter = "all" | "hk" | "us";

function isHkAlertTicker(ticker: string): boolean {
  return ticker.trim().toUpperCase().endsWith(".HK");
}

/**
 * Normalizes a quick-alert ticker symbol across US and HKEX conventions:
 * - 1–5 digit numeric HKEX codes (`700`, `0700`, `00700`, `700.HK`, `HKEX:700`) -> `0700.HK` (`HK$`)
 * - Standard US/alpha tickers (`nvda`, `BRK.B`, `NASDAQ:MSFT`) -> `NVDA`, `BRK.B`, `MSFT` (`$`)
 */
export function normalizeQuickAlertTicker(
  raw: string,
): { ticker: string; currencyPrefix: "$" | "HK$" } | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return null;

  let sym = cleaned.replace(/\s+/g, "");
  let forcedHk = false;

  const hkPrefixMatch = sym.match(/^(?:HKEX|SEHK|HKG|HK)[:.](.+)$/);
  if (hkPrefixMatch) {
    sym = hkPrefixMatch[1];
    forcedHk = true;
  }

  const usPrefixMatch = sym.match(
    /^(?:NASDAQ|NYSE|AMEX|ARCA|BATS|US)[:.](.+)$/,
  );
  if (usPrefixMatch) {
    sym = usPrefixMatch[1];
    forcedHk = false;
  }

  if (sym.endsWith(".HK") || sym.endsWith(".HKG")) {
    sym = sym.replace(/\.HKG?$/, "");
    forcedHk = true;
  }

  if (
    /\s/.test(cleaned) &&
    !hkPrefixMatch &&
    !usPrefixMatch &&
    !/^\d{1,5}\s*\.HKG?$/.test(cleaned)
  ) {
    return null;
  }

  if (/^\d{1,5}$/.test(sym)) {
    const num = Number.parseInt(sym, 10);
    if (!Number.isFinite(num) || num <= 0 || num > 99999) {
      return null;
    }
    const padded = num > 9999 ? String(num) : String(num).padStart(4, "0");
    return {
      ticker: `${padded}.HK`,
      currencyPrefix: "HK$",
    };
  }

  if (!/^[A-Z][A-Z0-9.-]{0,11}$/.test(sym)) {
    return null;
  }

  if (forcedHk) {
    return {
      ticker: `${sym}.HK`,
      currencyPrefix: "HK$",
    };
  }

  return {
    ticker: sym,
    currencyPrefix: "$",
  };
}

export type NavAlertSortMode = "nearest" | "alpha";

const NAV_ALERT_STATUS_RANK: Readonly<Record<LevelAlertStatus, number>> = {
  triggered: 0,
  approaching: 1,
  watching: 2,
};

function matchesNavAlertQuery(
  item: EvaluatedLevelAlert,
  normalizedQuery: string,
  normalizedTickerQuery: string | null,
): boolean {
  const tickerLower = item.ticker.toLowerCase();
  if (tickerLower.includes(normalizedQuery)) return true;
  if (item.label.toLowerCase().includes(normalizedQuery)) return true;
  if (item.kind.toLowerCase().includes(normalizedQuery)) return true;
  if (normalizedTickerQuery) {
    if (tickerLower === normalizedTickerQuery) return true;
    const itemNormalized = normalizeQuickAlertTicker(item.ticker);
    if (
      itemNormalized &&
      itemNormalized.ticker.toLowerCase() === normalizedTickerQuery
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Pure search & sort helper for the global Armed Price Level Alerts popover.
 * Always returns a new array without mutating `items`.
 */
export function filterAndSortNavAlerts(
  items: readonly EvaluatedLevelAlert[],
  query: string,
  sortMode: NavAlertSortMode,
): EvaluatedLevelAlert[] {
  const normalizedQuery = query.trim().toLowerCase();
  const normalizedTickerQuery = normalizedQuery
    ? (normalizeQuickAlertTicker(normalizedQuery)?.ticker.toLowerCase() ?? null)
    : null;

  const filtered = normalizedQuery
    ? items.filter((item) =>
        matchesNavAlertQuery(item, normalizedQuery, normalizedTickerQuery),
      )
    : [...items];

  if (sortMode === "alpha") {
    return filtered.sort((a, b) => {
      const tickerCmp = a.ticker.localeCompare(b.ticker);
      if (tickerCmp !== 0) return tickerCmp;
      const aPrice = Number.isFinite(a.price)
        ? a.price
        : Number.POSITIVE_INFINITY;
      const bPrice = Number.isFinite(b.price)
        ? b.price
        : Number.POSITIVE_INFINITY;
      if (aPrice !== bPrice) return aPrice - bPrice;
      return 0;
    });
  }

  return filtered.sort((a, b) => {
    const rankDiff =
      NAV_ALERT_STATUS_RANK[a.status] - NAV_ALERT_STATUS_RANK[b.status];
    if (rankDiff !== 0) return rankDiff;
    const aDist =
      a.distancePct != null && Number.isFinite(a.distancePct)
        ? Math.abs(a.distancePct)
        : Number.POSITIVE_INFINITY;
    const bDist =
      b.distancePct != null && Number.isFinite(b.distancePct)
        ? Math.abs(b.distancePct)
        : Number.POSITIVE_INFINITY;
    if (aDist !== bDist) return aDist - bDist;
    const tickerCmp = a.ticker.localeCompare(b.ticker);
    if (tickerCmp !== 0) return tickerCmp;
    const aPrice = Number.isFinite(a.price)
      ? a.price
      : Number.POSITIVE_INFINITY;
    const bPrice = Number.isFinite(b.price)
      ? b.price
      : Number.POSITIVE_INFINITY;
    if (aPrice !== bPrice) return aPrice - bPrice;
    return 0;
  });
}

export function alertStatusMeta(alert: EvaluatedLevelAlert): {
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

export function formatAlertSubtitle(
  alert: EvaluatedLevelAlert,
  hidePrices = false,
): string {
  if (alert.quoteDiverged && alert.armedSpot != null) {
    return `Plan anchor ${formatAlertTriggerPrice(alert.armedSpot, alert.currencyPrefix, hidePrices)} · quote feed differs`;
  }
  if (alert.spot != null) {
    return alert.status === "triggered"
      ? `Spot ${formatAlertTriggerPrice(alert.spot, alert.currencyPrefix, hidePrices)} · level hit`
      : `Spot ${formatAlertTriggerPrice(alert.spot, alert.currencyPrefix, hidePrices)} · ${alert.distancePct?.toFixed(1)}% away`;
  }
  return alert.label;
}

function escapeMarkdownTableCell(value: string): string {
  return value.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

export interface BuildLevelAlertsChecklistOptions {
  hidePrices?: boolean;
}

/**
 * Pure helper generating a concise broker-ready Markdown alert checklist
 * from the currently evaluated armed price level alerts.
 */
export function buildLevelAlertsChecklistMarkdown(
  evaluatedAlerts: LevelAlertsEvaluation,
  options?: BuildLevelAlertsChecklistOptions,
): string {
  const hidePrices = Boolean(options?.hidePrices);
  const lines: string[] = [
    `# MarketPulse Armed Price Level Alerts (${evaluatedAlerts.totalCount} active · ${evaluatedAlerts.triggeredCount} triggered)`,
    "",
  ];

  if (evaluatedAlerts.items.length === 0) {
    lines.push("_No price level alerts armed._");
  } else {
    lines.push("| Ticker | Level | Trigger | Spot | Status |");
    lines.push("| --- | --- | --- | --- | --- |");

    for (const alert of evaluatedAlerts.items) {
      const ticker = escapeMarkdownTableCell(alert.ticker);
      const level = escapeMarkdownTableCell(alert.label || alertKindLabel(alert.kind));
      const dirText = alert.direction === "below" ? "<=" : ">=";
      const trigger = `${dirText} ${formatAlertTriggerPrice(alert.price, alert.currencyPrefix, hidePrices)}`;
      const spotCell =
        alert.quoteDiverged && alert.armedSpot != null
          ? `${formatAlertTriggerPrice(alert.armedSpot, alert.currencyPrefix, hidePrices)} (anchor)`
          : alert.spot != null
            ? formatAlertTriggerPrice(alert.spot, alert.currencyPrefix, hidePrices)
            : alert.armedSpot != null
              ? `${formatAlertTriggerPrice(alert.armedSpot, alert.currencyPrefix, hidePrices)} (anchor)`
              : "—";

      let statusCell: string;
      if (alert.status === "triggered") {
        statusCell = "TRIGGERED";
      } else if (alert.quoteDiverged) {
        statusCell = "Armed (quote differs)";
      } else if (alert.spot != null && alert.spot > 0) {
        const movePct = ((alert.price - alert.spot) / alert.spot) * 100;
        const formattedPct =
          !Number.isFinite(movePct) || Math.abs(movePct) < 0.05
            ? "0.0%"
            : `${movePct > 0 ? "+" : ""}${movePct.toFixed(1)}%`;
        statusCell = `Armed (${formattedPct})`;
      } else {
        statusCell = "Armed";
      }

      lines.push(`| ${ticker} | ${level} | ${trigger} | ${spotCell} | ${statusCell} |`);
    }
  }

  lines.push("");
  lines.push(
    "> Generated by MarketPulse · Set brokerage price alerts before market open.",
  );
  return lines.join("\n");
}

const ALERTS_POPOVER_MARGIN = 12;
const ALERTS_POPOVER_MAX_WIDTH = 352; // 22rem
const ALERTS_POPOVER_FALLBACK_POS: { top: number; left?: number; right?: number } = {
  top: 60,
  right: 16,
};

function computeAlertsPopoverPosition(
  trigger: HTMLElement | null,
): { top: number; left?: number; right?: number } {
  if (typeof window === "undefined" || !trigger) {
    return ALERTS_POPOVER_FALLBACK_POS;
  }
  const rect = trigger.getBoundingClientRect();
  const hasLayoutRect =
    rect.width > 0 || rect.height > 0 || rect.bottom > 0 || rect.right > 0;
  if (!hasLayoutRect) {
    return ALERTS_POPOVER_FALLBACK_POS;
  }
  const viewportWidth = window.innerWidth || 1024;
  const popoverWidth = Math.min(
    ALERTS_POPOVER_MAX_WIDTH,
    Math.max(240, viewportWidth - ALERTS_POPOVER_MARGIN * 2),
  );
  const idealLeft = rect.right - popoverWidth;
  const clampedLeft = Math.max(
    ALERTS_POPOVER_MARGIN,
    Math.min(idealLeft, viewportWidth - popoverWidth - ALERTS_POPOVER_MARGIN),
  );
  const top = Math.max(ALERTS_POPOVER_MARGIN, Math.round(rect.bottom + 8));
  return { top, left: Math.round(clampedLeft) };
}

export function AppNav({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname() || "/";
  const [openedPath, setOpenedPath] = React.useState<string | null>(null);
  const [alertsOpenedPath, setAlertsOpenedPath] = React.useState<string | null>(null);
  const [spotByTicker, setSpotByTicker] = React.useState<ReadonlyMap<string, number>>(
    () => new Map(),
  );
  const [quotesBusy, setQuotesBusy] = React.useState(false);
  const [alertsCopied, setAlertsCopied] = React.useState(false);
  const [quickAddOpen, setQuickAddOpen] = React.useState(false);
  const [quickTicker, setQuickTicker] = React.useState("");
  const [quickKind, setQuickKind] = React.useState<LevelAlertKind>("entry");
  const [quickDirection, setQuickDirection] =
    React.useState<LevelAlertDirection>("below");
  const [quickPrice, setQuickPrice] = React.useState("");
  const [quickError, setQuickError] = React.useState<string | null>(null);
  const [alertFilter, setAlertFilter] =
    React.useState<AlertStatusFilter>("all");
  const [marketFilter, setMarketFilter] =
    React.useState<AlertMarketFilter>("all");
  const [kindFilter, setKindFilter] =
    React.useState<NavAlertKindFilter>("all");
  const [hideAlertPrices, setHideAlertPrices] = React.useState(false);
  const [alertSearch, setAlertSearch] = React.useState("");
  const [alertSort, setAlertSort] =
    React.useState<NavAlertSortMode>("nearest");
  const [editingAlertId, setEditingAlertId] = React.useState<string | null>(
    null,
  );
  const [editingPriceInput, setEditingPriceInput] = React.useState("");
  const [editingError, setEditingError] = React.useState<string | null>(null);
  const [popoverPos, setPopoverPos] = React.useState<{
    top: number;
    left?: number;
    right?: number;
  }>(ALERTS_POPOVER_FALLBACK_POS);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const alertsRef = React.useRef<HTMLDivElement>(null);
  const alertsTriggerRef = React.useRef<HTMLButtonElement>(null);
  const popoverRef = React.useRef<HTMLDivElement>(null);
  const quickTickerInputRef = React.useRef<HTMLInputElement>(null);
  const alertSearchInputRef = React.useRef<HTMLInputElement>(null);
  const editInputRef = React.useRef<HTMLInputElement>(null);
  const copyAlertsTimerRef = React.useRef<number | null>(null);
  const mountedRef = React.useRef(true);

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

  const closeAlertsPopover = React.useCallback(() => {
    setAlertsOpenedPath(null);
    setQuotesBusy(false);
    setQuickAddOpen(false);
    setQuickError(null);
    setEditingAlertId(null);
    setEditingPriceInput("");
    setEditingError(null);
    setAlertFilter("all");
    setMarketFilter("all");
    setKindFilter("all");
    setAlertSearch("");
    setAlertSort("nearest");
  }, []);

  const handleShortcutsOpened = React.useCallback(() => {
    setOpenedPath(null);
    closeAlertsPopover();
  }, [closeAlertsPopover]);

  const quickNormalizedPreview = React.useMemo(
    () => normalizeQuickAlertTicker(quickTicker),
    [quickTicker],
  );
  const quickCurrencyPrefix = quickNormalizedPreview?.currencyPrefix ?? "$";

  const toolsOpen = openedPath === pathname;
  const alertsOpen = alertsOpenedPath === pathname;
  const toolsActive = isToolsRouteActive(pathname);
  const workspaceTools = TOOLS_NAV_LINKS.filter((item) => item.group === "workspace");
  const systemTools = TOOLS_NAV_LINKS.filter((item) => item.group === "system");
  const planTools = TOOLS_NAV_LINKS.filter((item) => item.group === "plans");

  const ambientQueryClient = React.useContext(QueryClientContext);
  const [fallbackQueryClient] = React.useState<QueryClient | undefined>(() =>
    ambientQueryClient
      ? undefined
      : new QueryClient({
          defaultOptions: { queries: { retry: false } },
        }),
  );
  const resolvedQueryClient = ambientQueryClient ?? fallbackQueryClient;
  const hasHealthFetcher = getPipelineHealthFetcher() !== null;
  const engineHealthQuery = useQuery<PipelineHealthResponse | null>(
    {
      queryKey: ["pipeline-health"],
      enabled: hasHealthFetcher && toolsOpen,
      staleTime: 30_000,
      retry: false,
      queryFn: async () => {
        const fetcher = getPipelineHealthFetcher();
        if (!fetcher) return null;
        try {
          const res = await fetcher(false);
          return res ?? null;
        } catch {
          return null;
        }
      },
    },
    resolvedQueryClient,
  );
  const engineHealth = engineHealthQuery.data ?? null;
  const showToolsEngineStatus =
    toolsOpen &&
    hasHealthFetcher &&
    (engineHealth !== null ||
      engineHealthQuery.isLoading ||
      engineHealthQuery.isFetching);
  const conciseEngineModel = engineHealth
    ? formatConciseEngineModel(engineHealth.model)
    : "";
  const fullEngineModelTitle = engineHealth
    ? [engineHealth.provider, engineHealth.model]
        .map((part) => (part ?? "").trim())
        .filter(Boolean)
        .join(" / ")
    : "";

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

  const showMarketFilter = usAlertCount > 0 && hkAlertCount > 0;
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

  const { stopCount, targetCount, entryCount, distinctKindBuckets } =
    React.useMemo(() => {
      let stops = 0;
      let targets = 0;
      let entries = 0;
      for (const item of marketScopedAlerts.items) {
        const bucket = classifyAlertKindBucket(item.kind);
        if (bucket === "stop") stops += 1;
        else if (bucket === "target") targets += 1;
        else entries += 1;
      }
      const distinct =
        (stops > 0 ? 1 : 0) + (targets > 0 ? 1 : 0) + (entries > 0 ? 1 : 0);
      return {
        stopCount: stops,
        targetCount: targets,
        entryCount: entries,
        distinctKindBuckets: distinct,
      };
    }, [marketScopedAlerts.items]);

  const showKindFilter = distinctKindBuckets >= 2;
  const effectiveKindFilter: NavAlertKindFilter = !showKindFilter
    ? "all"
    : kindFilter === "stop" && stopCount === 0
      ? "all"
      : kindFilter === "target" && targetCount === 0
        ? "all"
        : kindFilter === "entry" && entryCount === 0
          ? "all"
          : kindFilter;

  const kindScopedAlerts = React.useMemo<LevelAlertsEvaluation>(() => {
    if (effectiveKindFilter === "all") return marketScopedAlerts;
    const items = filterNavAlertsByKind(
      marketScopedAlerts.items,
      effectiveKindFilter,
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
  }, [marketScopedAlerts, effectiveKindFilter]);

  const showAlertFilterBar =
    kindScopedAlerts.totalCount >= 2 &&
    (kindScopedAlerts.triggeredCount > 0 ||
      kindScopedAlerts.approachingCount > 0);
  const effectiveAlertFilter: AlertStatusFilter = !showAlertFilterBar
    ? "all"
    : alertFilter === "triggered" && kindScopedAlerts.triggeredCount === 0
      ? "all"
      : alertFilter === "approaching" &&
          kindScopedAlerts.approachingCount === 0
        ? "all"
        : alertFilter;
  const showAlertSearch = alerts.length >= 3;
  const showAlertSort = alerts.length >= 2;
  const showSearchSortBar = showAlertSearch || showAlertSort;
  const effectiveAlertSearch = showAlertSearch ? alertSearch : "";
  const effectiveAlertSort: NavAlertSortMode = showAlertSort
    ? alertSort
    : "nearest";

  const statusFilteredAlerts = React.useMemo(() => {
    if (effectiveAlertFilter === "all") return kindScopedAlerts.items;
    return kindScopedAlerts.items.filter(
      (item) => item.status === effectiveAlertFilter,
    );
  }, [kindScopedAlerts.items, effectiveAlertFilter]);

  const visibleAlerts = React.useMemo(
    () =>
      filterAndSortNavAlerts(
        statusFilteredAlerts,
        effectiveAlertSearch,
        effectiveAlertSort,
      ),
    [statusFilteredAlerts, effectiveAlertSearch, effectiveAlertSort],
  );

  const visibleAlertsEvaluation = React.useMemo<LevelAlertsEvaluation>(() => {
    let triggeredCount = 0;
    let approachingCount = 0;
    for (const item of visibleAlerts) {
      if (item.status === "triggered") triggeredCount += 1;
      else if (item.status === "approaching") approachingCount += 1;
    }
    return {
      items: visibleAlerts,
      triggeredCount,
      approachingCount,
      totalCount: visibleAlerts.length,
    };
  }, [visibleAlerts]);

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

  // Close Level Alerts popover on outside click or Escape (restoring focus to bell)
  // and reposition on window resize/scroll while portaled into document.body.
  React.useEffect(() => {
    if (!alertsOpen) return;
    function onDocClick(e: MouseEvent) {
      const target = e.target as Node | null;
      const path =
        typeof e.composedPath === "function" ? e.composedPath() : [];
      const insideAlerts =
        (alertsRef.current != null &&
          ((target != null && alertsRef.current.contains(target)) ||
            path.includes(alertsRef.current))) ||
        (popoverRef.current != null &&
          ((target != null && popoverRef.current.contains(target)) ||
            path.includes(popoverRef.current)));
      if (!insideAlerts) {
        closeAlertsPopover();
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (editingAlertId !== null) {
          e.preventDefault();
          setEditingAlertId(null);
          setEditingPriceInput("");
          setEditingError(null);
          return;
        }
        closeAlertsPopover();
        alertsTriggerRef.current?.focus();
      }
    }
    function onViewportChange() {
      setPopoverPos(computeAlertsPopoverPosition(alertsTriggerRef.current));
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onViewportChange, { passive: true });
    window.addEventListener("scroll", onViewportChange, {
      passive: true,
      capture: true,
    });
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
  }, [alertsOpen, closeAlertsPopover, editingAlertId]);

  // Lightweight guarded live-quote fetch ONLY when the popover is open AND alerts are armed.
  React.useEffect(() => {
    if (!alertsOpen || alerts.length === 0) return;
    const marketQuotesFetcher = getMarketQuotesFetcher();
    if (!marketQuotesFetcher) return;
    const markets: string[] = [];
    if (alertMarketsKey.includes("us")) markets.push("us");
    if (alertMarketsKey.includes("hk")) markets.push("hk");
    if (markets.length === 0) return;

    let cancelled = false;
    Promise.allSettled(
      markets.map((market) =>
        Promise.resolve().then(() => marketQuotesFetcher(market)),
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

  React.useEffect(() => {
    if (alertsOpen && quickAddOpen) {
      quickTickerInputRef.current?.focus();
    }
  }, [alertsOpen, quickAddOpen]);

  React.useEffect(() => {
    if (alertsOpen && editingAlertId !== null) {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }
  }, [alertsOpen, editingAlertId]);

  const handleToggleDeskSound = React.useCallback(() => {
    const next = toggleDeskSound();
    if (next) {
      playDeskSound("tick");
    }
  }, []);

  const handleToggleTools = () => {
    closeAlertsPopover();
    setOpenedPath((prev) => (prev === pathname ? null : pathname));
  };

  const handleToggleAlerts = () => {
    setOpenedPath(null);
    if (alertsOpen) {
      closeAlertsPopover();
    } else {
      setPopoverPos(computeAlertsPopoverPosition(alertsTriggerRef.current));
      setAlertsOpenedPath(pathname);
      if (alerts.length > 0 && getMarketQuotesFetcher() !== null) {
        setQuotesBusy(true);
      }
    }
  };

  const handleToggleQuickAdd = React.useCallback(() => {
    setQuickAddOpen((prev) => !prev);
    setQuickError(null);
    setEditingAlertId(null);
    setEditingPriceInput("");
    setEditingError(null);
  }, []);

  const handleSelectAlertFilter = React.useCallback(
    (next: AlertStatusFilter) => {
      setAlertFilter(next);
      if (next !== effectiveAlertFilter) {
        setEditingAlertId(null);
        setEditingPriceInput("");
        setEditingError(null);
        setAlertsCopied(false);
        if (copyAlertsTimerRef.current != null) {
          window.clearTimeout(copyAlertsTimerRef.current);
          copyAlertsTimerRef.current = null;
        }
        playDeskSound("tick");
      }
    },
    [effectiveAlertFilter],
  );

  const handleSelectMarketFilter = React.useCallback(
    (next: AlertMarketFilter) => {
      setMarketFilter(next);
      if (next !== effectiveMarketFilter) {
        setEditingAlertId(null);
        setEditingPriceInput("");
        setEditingError(null);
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

  const handleSelectKindFilter = React.useCallback(
    (next: NavAlertKindFilter) => {
      setKindFilter(next);
      if (next !== effectiveKindFilter) {
        setEditingAlertId(null);
        setEditingPriceInput("");
        setEditingError(null);
        setAlertsCopied(false);
        if (copyAlertsTimerRef.current != null) {
          window.clearTimeout(copyAlertsTimerRef.current);
          copyAlertsTimerRef.current = null;
        }
        playDeskSound("tick");
      }
    },
    [effectiveKindFilter],
  );

  const handleToggleHideAlertPrices = React.useCallback(() => {
    const next = !hideAlertPrices;
    setHideAlertPrices(next);
    if (next) {
      setEditingAlertId(null);
      setEditingPriceInput("");
      setEditingError(null);
    }
    setAlertsCopied(false);
    if (copyAlertsTimerRef.current != null) {
      window.clearTimeout(copyAlertsTimerRef.current);
      copyAlertsTimerRef.current = null;
    }
    playDeskSound("tick");
  }, [hideAlertPrices]);

  const handleAlertSearchChange = React.useCallback((nextValue: string) => {
    setAlertSearch(nextValue);
    setAlertsCopied(false);
    if (copyAlertsTimerRef.current != null) {
      window.clearTimeout(copyAlertsTimerRef.current);
      copyAlertsTimerRef.current = null;
    }
  }, []);

  const handleClearAlertSearch = React.useCallback(() => {
    setAlertSearch("");
    setAlertsCopied(false);
    if (copyAlertsTimerRef.current != null) {
      window.clearTimeout(copyAlertsTimerRef.current);
      copyAlertsTimerRef.current = null;
    }
    playDeskSound("tick");
    alertSearchInputRef.current?.focus();
  }, []);

  const handleToggleAlertSort = React.useCallback(() => {
    setAlertSort((prev) => (prev === "nearest" ? "alpha" : "nearest"));
    setEditingAlertId(null);
    setEditingPriceInput("");
    setEditingError(null);
    setAlertsCopied(false);
    if (copyAlertsTimerRef.current != null) {
      window.clearTimeout(copyAlertsTimerRef.current);
      copyAlertsTimerRef.current = null;
    }
    playDeskSound("tick");
  }, []);

  const handleCancelInlineEdit = React.useCallback(() => {
    setEditingAlertId(null);
    setEditingPriceInput("");
    setEditingError(null);
  }, []);

  const handleStartInlineEdit = React.useCallback(
    (alert: EvaluatedLevelAlert) => {
      if (editingAlertId === alert.id) {
        setEditingAlertId(null);
        setEditingPriceInput("");
        setEditingError(null);
        return;
      }
      setQuickAddOpen(false);
      setQuickError(null);
      setEditingAlertId(alert.id);
      setEditingPriceInput(alert.price.toFixed(2));
      setEditingError(null);
    },
    [editingAlertId],
  );

  const handleSaveInlineEdit = React.useCallback(
    (alert: EvaluatedLevelAlert) => {
      const trimmed = editingPriceInput.trim();
      const parsed = trimmed ? Number(trimmed) : Number.NaN;
      const nextPrice = Number.isFinite(parsed)
        ? Math.round((parsed + Number.EPSILON) * 100) / 100
        : Number.NaN;
      if (!Number.isFinite(parsed) || parsed <= 0 || !(nextPrice > 0)) {
        setEditingError("Enter a price greater than 0.");
        return;
      }

      const updated = upsertSingleLevelAlert({
        id: alert.id,
        ticker: alert.ticker,
        kind: alert.kind,
        label: alert.label,
        price: nextPrice,
        direction: alert.direction,
        currencyPrefix: alert.currencyPrefix,
        armedSpot: alert.spot ?? alert.armedSpot,
      });

      if (!updated) {
        setEditingError("Unable to update alert price.");
        return;
      }

      playDeskSound("arm");
      setEditingAlertId(null);
      setEditingPriceInput("");
      setEditingError(null);
      setAlertsCopied(false);
      if (copyAlertsTimerRef.current != null) {
        window.clearTimeout(copyAlertsTimerRef.current);
        copyAlertsTimerRef.current = null;
      }
    },
    [editingPriceInput],
  );

  const handleRearmAlert = React.useCallback((alert: EvaluatedLevelAlert) => {
    if (alert.spot == null || !Number.isFinite(alert.spot) || alert.spot <= 0) {
      return;
    }
    const nextPrice = computeRearmPrice(alert.spot, alert.direction);
    if (!(nextPrice > 0)) return;

    const updated = upsertSingleLevelAlert({
      id: alert.id,
      ticker: alert.ticker,
      kind: alert.kind,
      label: alert.label,
      price: nextPrice,
      direction: alert.direction,
      currencyPrefix: alert.currencyPrefix,
      armedSpot: alert.spot,
    });
    if (!updated) return;

    playDeskSound("arm");
    setEditingAlertId((prev) => (prev === alert.id ? null : prev));
    setEditingPriceInput("");
    setEditingError(null);
    setAlertsCopied(false);
    if (copyAlertsTimerRef.current != null) {
      window.clearTimeout(copyAlertsTimerRef.current);
      copyAlertsTimerRef.current = null;
    }
  }, []);

  const handleQuickAlertSubmit = React.useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const normalized = normalizeQuickAlertTicker(quickTicker);
      if (!normalized) {
        setQuickError("Enter a valid ticker (e.g. NVDA or 0700.HK).");
        return;
      }

      const trimmedPrice = quickPrice.trim();
      const parsedPrice = trimmedPrice ? Number(trimmedPrice) : Number.NaN;
      const roundedPrice = Number.isFinite(parsedPrice)
        ? Math.round((parsedPrice + Number.EPSILON) * 100) / 100
        : Number.NaN;
      if (
        !Number.isFinite(parsedPrice) ||
        parsedPrice <= 0 ||
        !(roundedPrice > 0)
      ) {
        setQuickError("Enter a trigger price greater than 0.");
        return;
      }

      const priceCents = Math.round(roundedPrice * 100);
      const created = upsertSingleLevelAlert({
        id: `${normalized.ticker}:custom-${quickKind}-${quickDirection}-${priceCents}`,
        ticker: normalized.ticker,
        kind: quickKind,
        label: `Custom ${alertKindLabel(quickKind)}`,
        price: roundedPrice,
        direction: quickDirection,
        currencyPrefix: normalized.currencyPrefix,
      });

      if (!created) {
        setQuickError("Unable to arm alert. Check ticker and price.");
        return;
      }

      playDeskSound("arm");
      setQuickTicker("");
      setQuickKind("entry");
      setQuickDirection("below");
      setQuickPrice("");
      setQuickError(null);
      setQuickAddOpen(false);
      setAlertsCopied(false);
      if (copyAlertsTimerRef.current != null) {
        window.clearTimeout(copyAlertsTimerRef.current);
        copyAlertsTimerRef.current = null;
      }
    },
    [quickTicker, quickPrice, quickKind, quickDirection],
  );

  const handleCopyAlerts = React.useCallback(async () => {
    if (visibleAlertsEvaluation.items.length === 0) return;
    playDeskSound("tick");
    const markdown = buildLevelAlertsChecklistMarkdown(
      visibleAlertsEvaluation,
      { hidePrices: hideAlertPrices },
    );
    try {
      await copyTextToClipboard(markdown);
    } catch {
      // Gracefully fall through in restricted/headless contexts where clipboard API rejects.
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
  }, [visibleAlertsEvaluation, hideAlertPrices]);

  const handleClearTriggeredAlerts = React.useCallback(() => {
    const triggered = evaluatedAlerts.items.filter(
      (alert) => alert.status === "triggered",
    );
    if (triggered.length === 0) return;
    const triggeredIds = new Set(triggered.map((alert) => alert.id));
    for (const alert of triggered) {
      removeLevelAlert(alert.id);
    }
    playDeskSound("tick");
    if (triggered.length >= evaluatedAlerts.items.length) {
      setQuotesBusy(false);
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
    const remainingBuckets = new Set(
      remaining.map((alert) => classifyAlertKindBucket(alert.kind)),
    );
    if (
      remainingBuckets.size < 2 ||
      (kindFilter !== "all" && !remainingBuckets.has(kindFilter))
    ) {
      setKindFilter("all");
    }
    if (remaining.length < 3) {
      setAlertSearch("");
    }
    if (remaining.length < 2) {
      setAlertSort("nearest");
    }
    setAlertFilter((prev) => (prev === "triggered" ? "all" : prev));
    if (editingAlertId !== null && triggeredIds.has(editingAlertId)) {
      setEditingAlertId(null);
      setEditingPriceInput("");
      setEditingError(null);
    }
    setAlertsCopied(false);
    if (copyAlertsTimerRef.current != null) {
      window.clearTimeout(copyAlertsTimerRef.current);
      copyAlertsTimerRef.current = null;
    }
  }, [editingAlertId, evaluatedAlerts.items, kindFilter]);

  const handleClearAllAlerts = React.useCallback(() => {
    clearAllLevelAlerts();
    playDeskSound("tick");
    setQuotesBusy(false);
    setAlertFilter("all");
    setMarketFilter("all");
    setKindFilter("all");
    setAlertSearch("");
    setAlertSort("nearest");
    setEditingAlertId(null);
    setEditingPriceInput("");
    setEditingError(null);
    setAlertsCopied(false);
    if (copyAlertsTimerRef.current != null) {
      window.clearTimeout(copyAlertsTimerRef.current);
      copyAlertsTimerRef.current = null;
    }
  }, []);

  return (
    <>
      {HUB_NAV_LINKS.map((item) => {
        const active = isHubActive(pathname, item);
        const Icon = item.icon;
        const showPortfolioCount =
          item.href === "/portfolio" && portfolioHoldingsCount > 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            data-testid={item.desktopTestId}
            title={
              showPortfolioCount
                ? `${item.description} (${portfolioHoldingsCount} holding${portfolioHoldingsCount === 1 ? "" : "s"})`
                : item.description
            }
            aria-current={active ? "page" : undefined}
            className={linkClass(active, mobile)}
          >
            <Icon
              className="size-3.5 shrink-0 transition-colors"
              style={active ? { color: "var(--al-gold)" } : undefined}
              aria-hidden
            />
            <span>{item.label}</span>
            {showPortfolioCount && (
              <span
                data-testid="nav-portfolio-count"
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
            className="absolute left-0 z-50 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-[var(--al-outline)] bg-white p-1.5 text-[var(--al-on-surface)] opacity-100 shadow-2xl dark:border-slate-700 dark:bg-[#161e2e]"
            style={{ opacity: 1, isolation: "isolate" }}
          >
            {showToolsEngineStatus ? (
              <>
                <div
                  data-testid="app-nav-tools-engine-status"
                  data-engine-state={
                    engineHealth === null
                      ? "loading"
                      : engineHealth.ok
                        ? "ready"
                        : "offline"
                  }
                  role={engineHealth === null ? "status" : undefined}
                  className={
                    engineHealth === null
                      ? "flex min-w-0 max-w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-300"
                      : engineHealth.ok
                        ? "flex min-w-0 max-w-full items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-50 px-2.5 py-1.5 text-[11px] text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-950/60 dark:text-emerald-200"
                        : "flex min-w-0 max-w-full items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/60 dark:text-rose-200"
                  }
                >
                  {engineHealth === null ? (
                    <span className="flex min-w-0 items-center gap-1.5 font-medium">
                      <span
                        data-testid="app-nav-tools-engine-dot"
                        className="size-1.5 shrink-0 rounded-full bg-slate-400 dark:bg-slate-500"
                        aria-hidden="true"
                      />
                      <span className="truncate">Checking engine…</span>
                    </span>
                  ) : engineHealth.ok ? (
                    <>
                      <span
                        className="flex min-w-0 items-center gap-1.5"
                        title={fullEngineModelTitle || "Engine Ready"}
                      >
                        <span
                          data-testid="app-nav-tools-engine-dot"
                          className="size-1.5 shrink-0 rounded-full bg-emerald-500"
                          aria-hidden="true"
                        />
                        <span className="shrink-0 font-semibold text-emerald-700 dark:text-emerald-300">
                          Engine Ready
                        </span>
                        {conciseEngineModel ? (
                          <span
                            data-testid="app-nav-tools-engine-model"
                            className="min-w-0 truncate font-mono text-[10px] text-emerald-700/85 dark:text-emerald-200/85"
                          >
                            {conciseEngineModel}
                          </span>
                        ) : null}
                      </span>
                      <Link
                        href="/observability"
                        data-testid="app-nav-tools-engine-link"
                        onClick={() => setOpenedPath(null)}
                        className="shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:text-emerald-300 dark:hover:bg-emerald-900/60 dark:hover:text-emerald-100"
                      >
                        Telemetry →
                      </Link>
                    </>
                  ) : (
                    <>
                      <span
                        className="flex min-w-0 items-center gap-1.5"
                        title={
                          (engineHealth.hint ?? "").trim() ||
                          (engineHealth.label ?? "").trim() ||
                          "Engine Offline"
                        }
                      >
                        <span
                          data-testid="app-nav-tools-engine-dot"
                          className="size-1.5 shrink-0 rounded-full bg-rose-500"
                          aria-hidden="true"
                        />
                        <span className="truncate font-semibold text-rose-700 dark:text-rose-300">
                          Engine Offline
                        </span>
                      </span>
                      <Link
                        href="/settings"
                        data-testid="app-nav-tools-engine-link"
                        onClick={() => setOpenedPath(null)}
                        className="shrink-0 whitespace-nowrap rounded-md border border-[var(--al-gold)]/50 bg-[#fef9eb] px-1.5 py-0.5 text-[10px] font-semibold text-[#7c5a00] transition-colors hover:border-[var(--al-gold)] hover:bg-[#fdf2cc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312810]"
                      >
                        Fix in Settings →
                      </Link>
                    </>
                  )}
                </div>

                <div
                  role="separator"
                  className="my-1.5 border-t border-slate-200 dark:border-slate-700"
                />
              </>
            ) : null}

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
                        ? "flex items-start gap-2.5 rounded-xl bg-slate-100 px-2.5 py-2 text-foreground transition-colors dark:bg-[#1e293b]"
                        : "flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-muted-foreground transition-colors hover:bg-slate-100 hover:text-foreground dark:hover:bg-[#1e293b]"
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
              className="my-1.5 border-t border-slate-200 dark:border-slate-700"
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
                        ? "flex items-start gap-2.5 rounded-xl bg-slate-100 px-2.5 py-2 text-foreground transition-colors dark:bg-[#1e293b]"
                        : "flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-muted-foreground transition-colors hover:bg-slate-100 hover:text-foreground dark:hover:bg-[#1e293b]"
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
                  className="my-1.5 border-t border-slate-200 dark:border-slate-700"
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
                            ? "flex items-start gap-2.5 rounded-xl bg-slate-100 px-2.5 py-2 text-foreground transition-colors dark:bg-[#1e293b]"
                            : "flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-muted-foreground transition-colors hover:bg-slate-100 hover:text-foreground dark:hover:bg-[#1e293b]"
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
              className="my-1.5 border-t border-slate-200 dark:border-slate-700"
            />

            <button
              type="button"
              role="menuitem"
              data-testid="tools-keyboard-shortcuts-btn"
              onClick={() => {
                setOpenedPath(null);
                setKeyboardShortcutsModalOpen(true, triggerRef.current);
              }}
              className="flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-muted-foreground transition-colors hover:bg-slate-100 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:hover:bg-[#1e293b]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Keyboard className="size-4 shrink-0" aria-hidden />
                <span className="truncate text-xs font-semibold leading-4 text-[var(--al-on-surface)]">
                  Keyboard Shortcuts
                </span>
              </span>
              <kbd className="inline-flex size-5 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 font-mono text-[10px] font-bold leading-none text-[var(--al-on-surface-muted)] dark:border-slate-700 dark:bg-[#0f172a]">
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
              ? "inline-flex items-center gap-1 rounded-full bg-muted/90 px-2 py-1.5 text-foreground shadow-2xs ring-1 ring-border transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 active:scale-[0.98]"
              : "inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-muted-foreground transition-all duration-150 cursor-pointer hover:bg-muted/55 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 active:scale-[0.98]"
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

        {alertsOpen &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              ref={popoverRef}
              id="nav-level-alerts-popover"
              role="dialog"
              aria-label="Price level alerts"
              data-testid="nav-alerts-popover"
              className="fixed z-[70] w-[min(22rem,calc(100vw-1.5rem))] max-w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-[var(--al-on-surface)] opacity-100 shadow-2xl dark:border-slate-700 dark:bg-[#161e2e]"
              style={{
                position: "fixed",
                top: popoverPos.top,
                ...(popoverPos.left != null
                  ? { left: popoverPos.left }
                  : { right: popoverPos.right ?? 16 }),
                opacity: 1,
                isolation: "isolate",
              }}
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
              <div className="space-y-2 border-b border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-700 dark:bg-[#161e2e]">
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold leading-4 text-[var(--al-on-surface)]">
                      Price Level Alerts
                    </div>
                    {evaluatedAlerts.totalCount > 0 ? (
                      <div className="mt-0.5 truncate font-mono text-[10px] leading-3 text-[var(--al-on-surface-muted)] tabular-nums">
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

                  <button
                    type="button"
                    data-testid="nav-alerts-quick-add-toggle"
                    aria-expanded={quickAddOpen}
                    aria-controls="nav-alerts-quick-add-form"
                    onClick={handleToggleQuickAdd}
                    className={`shrink-0 cursor-pointer whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 ${
                      quickAddOpen ? "ring-1 ring-[var(--al-gold)]/40" : ""
                    }`}
                    style={{
                      backgroundColor: "var(--al-gold-container)",
                      color: "var(--al-gold)",
                      borderColor: quickAddOpen
                        ? "color-mix(in srgb, var(--al-gold) 55%, transparent)"
                        : "color-mix(in srgb, var(--al-gold) 32%, transparent)",
                    }}
                  >
                    + Quick Alert
                  </button>
                </div>

                {alerts.length > 0 ? (
                  <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="nav-alerts-copy-btn"
                      onClick={() => void handleCopyAlerts()}
                      title={
                        hideAlertPrices
                          ? "Copy privacy-masked armed alerts Markdown checklist"
                          : effectiveMarketFilter === "hk"
                            ? "Copy HKEX armed alerts Markdown checklist"
                            : effectiveMarketFilter === "us"
                              ? "Copy US armed alerts Markdown checklist"
                              : "Copy broker-ready Markdown checklist of armed alerts"
                      }
                      className="al-chip-btn min-w-0 max-w-full shrink-0 whitespace-nowrap bg-slate-50 px-2.5 py-1 text-[11px] text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:bg-[#1e293b]"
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
                          <span>Copy Alerts</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      data-testid="nav-alerts-privacy-btn"
                      aria-pressed={hideAlertPrices}
                      data-active={hideAlertPrices ? "true" : "false"}
                      aria-label={
                        hideAlertPrices
                          ? "Show alert prices"
                          : "Hide alert prices"
                      }
                      title={
                        hideAlertPrices
                          ? "Show alert prices"
                          : "Hide alert prices for screen-sharing"
                      }
                      onClick={handleToggleHideAlertPrices}
                      className={`inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 ${
                        hideAlertPrices
                          ? "font-bold border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:opacity-90 dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-slate-200 bg-slate-50 font-semibold text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:bg-slate-100 hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#1e293b] dark:hover:bg-[#263348]"
                      }`}
                    >
                      {hideAlertPrices ? (
                        <>
                          <Eye className="size-3 shrink-0" aria-hidden />
                          <span>Show $</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="size-3 shrink-0" aria-hidden />
                          <span>Hide $</span>
                        </>
                      )}
                    </button>
                    {evaluatedAlerts.triggeredCount > 0 ? (
                      <button
                        type="button"
                        data-testid="nav-alerts-clear-triggered-btn"
                        title={`Dismiss ${evaluatedAlerts.triggeredCount} triggered alert${evaluatedAlerts.triggeredCount === 1 ? "" : "s"} while keeping active levels`}
                        onClick={handleClearTriggeredAlerts}
                        className="min-w-0 max-w-full shrink-0 cursor-pointer whitespace-nowrap rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 transition-colors hover:border-[var(--al-gold)]/60 hover:bg-amber-100 hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:border-amber-500/35 dark:bg-[#2a2215] dark:text-amber-300 dark:hover:border-[var(--al-gold)]/60 dark:hover:bg-[#342a18] dark:hover:text-amber-200"
                      >
                        {`Clear Triggered (${evaluatedAlerts.triggeredCount})`}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      data-testid="nav-alerts-clear-all"
                      onClick={handleClearAllAlerts}
                      className="min-w-0 max-w-full shrink-0 cursor-pointer rounded-md px-2 py-1 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-100 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:hover:bg-slate-800"
                    >
                      Clear all
                    </button>
                  </div>
                ) : null}

                {showMarketFilter ? (
                  <div
                    data-testid="nav-alerts-market-filter"
                    role="group"
                    aria-label="Filter alerts by market"
                    className="flex min-w-0 max-w-full flex-wrap items-center gap-1 pt-0.5"
                  >
                    {(
                      [
                        {
                          id: "all",
                          label: `All (${evaluatedAlerts.totalCount})`,
                          testId: "nav-alerts-market-all",
                        },
                        {
                          id: "hk",
                          label: `HKEX (${hkAlertCount})`,
                          testId: "nav-alerts-market-hk",
                        },
                        {
                          id: "us",
                          label: `US (${usAlertCount})`,
                          testId: "nav-alerts-market-us",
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

                {showKindFilter ? (
                  <div
                    data-testid="nav-alerts-kind-filter"
                    role="group"
                    aria-label="Filter alerts by type"
                    className="flex min-w-0 max-w-full flex-wrap items-center gap-1 pt-0.5"
                  >
                    {(
                      [
                        {
                          id: "all" as const,
                          label: `All Types (${marketScopedAlerts.totalCount})`,
                          testId: "nav-alerts-kind-all",
                          show: true,
                        },
                        {
                          id: "stop" as const,
                          label: `Stops (${stopCount})`,
                          testId: "nav-alerts-kind-stop",
                          show: stopCount > 0,
                        },
                        {
                          id: "target" as const,
                          label: `Targets (${targetCount})`,
                          testId: "nav-alerts-kind-target",
                          show: targetCount > 0,
                        },
                        {
                          id: "entry" as const,
                          label: `Entries (${entryCount})`,
                          testId: "nav-alerts-kind-entry",
                          show: entryCount > 0,
                        },
                      ] as const
                    )
                      .filter((chip) => chip.show)
                      .map((chip) => {
                        const isActive = effectiveKindFilter === chip.id;
                        return (
                          <button
                            key={chip.id}
                            type="button"
                            data-testid={chip.testId}
                            aria-pressed={isActive}
                            data-active={isActive ? "true" : "false"}
                            onClick={() => handleSelectKindFilter(chip.id)}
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

                {showAlertFilterBar ? (
                  <div
                    data-testid="nav-alerts-filter-bar"
                    role="tablist"
                    aria-label="Filter alerts by status"
                    className="flex min-w-0 max-w-full flex-wrap items-center gap-1 pt-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={effectiveAlertFilter === "all"}
                      data-testid="nav-alerts-filter-all"
                      onClick={() => handleSelectAlertFilter("all")}
                      className={`min-w-0 max-w-full shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] leading-4 tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 ${
                        effectiveAlertFilter === "all"
                          ? "font-bold"
                          : "border-slate-200 bg-slate-50 font-semibold text-[var(--al-on-surface-muted)] hover:bg-slate-100 hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#1e293b] dark:hover:bg-[#263348]"
                      }`}
                      style={
                        effectiveAlertFilter === "all"
                          ? {
                              backgroundColor: "var(--al-gold-container)",
                              color: "var(--al-gold)",
                              borderColor:
                                "color-mix(in srgb, var(--al-gold) 45%, transparent)",
                            }
                          : undefined
                      }
                    >
                      {`All (${kindScopedAlerts.totalCount})`}
                    </button>
                    {kindScopedAlerts.triggeredCount > 0 ? (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={effectiveAlertFilter === "triggered"}
                        data-testid="nav-alerts-filter-triggered"
                        onClick={() => handleSelectAlertFilter("triggered")}
                        className={`min-w-0 max-w-full shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] leading-4 tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 ${
                          effectiveAlertFilter === "triggered"
                            ? "font-bold"
                            : "border-slate-200 bg-slate-50 font-semibold text-[var(--al-on-surface-muted)] hover:bg-slate-100 hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#1e293b] dark:hover:bg-[#263348]"
                        }`}
                        style={
                          effectiveAlertFilter === "triggered"
                            ? {
                                backgroundColor: "var(--al-gold-container)",
                                color: "var(--al-gold)",
                                borderColor:
                                  "color-mix(in srgb, var(--al-gold) 45%, transparent)",
                              }
                            : undefined
                        }
                      >
                        {`Triggered (${kindScopedAlerts.triggeredCount})`}
                      </button>
                    ) : null}
                    {kindScopedAlerts.approachingCount > 0 ? (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={effectiveAlertFilter === "approaching"}
                        data-testid="nav-alerts-filter-approaching"
                        onClick={() => handleSelectAlertFilter("approaching")}
                        className={`min-w-0 max-w-full shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] leading-4 tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 ${
                          effectiveAlertFilter === "approaching"
                            ? "font-bold"
                            : "border-slate-200 bg-slate-50 font-semibold text-[var(--al-on-surface-muted)] hover:bg-slate-100 hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#1e293b] dark:hover:bg-[#263348]"
                        }`}
                        style={
                          effectiveAlertFilter === "approaching"
                            ? {
                                backgroundColor: "var(--al-gold-container)",
                                color: "var(--al-gold)",
                                borderColor:
                                  "color-mix(in srgb, var(--al-gold) 45%, transparent)",
                              }
                            : undefined
                        }
                      >
                        {`Approaching (${kindScopedAlerts.approachingCount})`}
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {showSearchSortBar ? (
                  <div
                    data-testid="nav-alerts-search-sort-bar"
                    className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 pt-0.5 print:hidden"
                  >
                    {showAlertSearch ? (
                      <div className="relative flex min-w-0 max-w-full flex-1 items-center rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 focus-within:border-[var(--al-gold)] focus-within:ring-2 focus-within:ring-[var(--al-gold)]/40 dark:border-slate-700 dark:bg-[#0f172a]">
                        <Search
                          className="mr-1.5 size-3 shrink-0 text-[var(--al-on-surface-muted)]"
                          aria-hidden
                        />
                        <input
                          ref={alertSearchInputRef}
                          type="text"
                          data-testid="nav-alerts-search-input"
                          value={alertSearch}
                          onChange={(e) =>
                            handleAlertSearchChange(e.target.value)
                          }
                          placeholder="Filter ticker or note…"
                          aria-label="Filter armed alerts by ticker or note"
                          autoComplete="off"
                          spellCheck={false}
                          className="w-full min-w-0 bg-transparent text-[11px] font-medium leading-4 text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus:outline-none"
                        />
                        {alertSearch.length > 0 ? (
                          <button
                            type="button"
                            data-testid="nav-alerts-search-clear"
                            aria-label="Clear alert search"
                            title="Clear search"
                            onClick={handleClearAlertSearch}
                            className="ml-1 inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-200 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:hover:bg-slate-700"
                          >
                            <X className="size-2.5" aria-hidden />
                          </button>
                        ) : null}
                      </div>
                    ) : null}

                    {showAlertSort ? (
                      <button
                        type="button"
                        data-testid="nav-alerts-sort-toggle"
                        aria-pressed={effectiveAlertSort === "alpha"}
                        aria-label={
                          effectiveAlertSort === "alpha"
                            ? "Sorted A–Z, click to sort by nearest"
                            : "Sorted by nearest, click to sort A–Z"
                        }
                        title={
                          effectiveAlertSort === "alpha"
                            ? "Sorted A–Z · click to sort by nearest"
                            : "Sorted by nearest · click to sort A–Z"
                        }
                        onClick={handleToggleAlertSort}
                        className={`inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-1 font-mono text-[10px] leading-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 ${
                          effectiveAlertSort === "alpha"
                            ? "font-bold border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-slate-200 bg-slate-50 font-semibold text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:bg-slate-100 hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#1e293b] dark:hover:bg-[#263348]"
                        }`}
                      >
                        <ArrowUpDown className="size-3 shrink-0" aria-hidden />
                        <span>
                          {effectiveAlertSort === "alpha" ? "A–Z" : "Nearest"}
                        </span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {/* Inline Quick Custom Price Alert Creator (100% solid opaque surface) */}
              {quickAddOpen && (
                <form
                  id="nav-alerts-quick-add-form"
                  data-testid="nav-alerts-quick-add-form"
                  noValidate
                  onSubmit={handleQuickAlertSubmit}
                  className="space-y-2.5 border-b border-slate-200 bg-slate-50 px-3.5 py-3 dark:border-slate-700 dark:bg-[#1e293b]"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block min-w-0">
                      <span className="mb-1 flex items-center justify-between gap-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--al-on-surface-muted)]">
                        <span>Ticker</span>
                        {quickNormalizedPreview &&
                        quickNormalizedPreview.ticker !==
                          quickTicker.trim().toUpperCase() ? (
                          <span
                            data-testid="nav-alerts-quick-ticker-preview"
                            className="truncate font-mono text-[10px] font-bold normal-case tracking-normal text-[var(--al-gold)]"
                          >
                            {`→ ${quickNormalizedPreview.ticker}`}
                          </span>
                        ) : null}
                      </span>
                      <input
                        ref={quickTickerInputRef}
                        type="text"
                        data-testid="nav-alerts-quick-ticker"
                        value={quickTicker}
                        onChange={(e) => {
                          setQuickTicker(e.target.value);
                          if (quickError) setQuickError(null);
                        }}
                        placeholder="NVDA or 0700.HK"
                        autoComplete="off"
                        spellCheck={false}
                        aria-label="Ticker symbol"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-[var(--al-on-surface)] placeholder:font-sans placeholder:font-normal placeholder:text-[var(--al-on-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:border-slate-600 dark:bg-[#0f172a]"
                      />
                    </label>

                    <label className="block min-w-0">
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[var(--al-on-surface-muted)]">
                        Price
                      </span>
                      <div className="flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:ring-2 focus-within:ring-[var(--al-gold)]/50 dark:border-slate-600 dark:bg-[#0f172a]">
                        <span
                          data-testid="nav-alerts-quick-currency"
                          className="shrink-0 select-none border-r border-slate-200 bg-slate-100 px-2 py-1.5 font-mono text-[11px] font-bold text-[var(--al-on-surface-muted)] dark:border-slate-700 dark:bg-[#161e2e]"
                        >
                          {quickCurrencyPrefix}
                        </span>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min="0.01"
                          data-testid="nav-alerts-quick-price"
                          value={quickPrice}
                          onChange={(e) => {
                            setQuickPrice(e.target.value);
                            if (quickError) setQuickError(null);
                          }}
                          placeholder="0.00"
                          aria-label="Alert trigger price"
                          className="w-full min-w-0 bg-white px-2 py-1.5 font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus:outline-none dark:bg-[#0f172a]"
                        />
                      </div>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block min-w-0">
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[var(--al-on-surface-muted)]">
                        Kind
                      </span>
                      <select
                        data-testid="nav-alerts-quick-kind"
                        aria-label="Alert level kind"
                        value={quickKind}
                        onChange={(e) => {
                          const nextKind = e.target.value as LevelAlertKind;
                          setQuickKind(nextKind);
                          setQuickDirection(
                            defaultDirectionForAlertKind(nextKind),
                          );
                          if (quickError) setQuickError(null);
                        }}
                        className="w-full cursor-pointer rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:border-slate-600 dark:bg-[#0f172a]"
                      >
                        <option value="entry">Entry</option>
                        <option value="stop">Stop</option>
                        <option value="target">Target</option>
                      </select>
                    </label>

                    <label className="block min-w-0">
                      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-[var(--al-on-surface-muted)]">
                        Direction
                      </span>
                      <select
                        data-testid="nav-alerts-quick-direction"
                        aria-label="Trigger direction"
                        value={quickDirection}
                        onChange={(e) => {
                          setQuickDirection(
                            e.target.value as LevelAlertDirection,
                          );
                          if (quickError) setQuickError(null);
                        }}
                        className="w-full cursor-pointer rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:border-slate-600 dark:bg-[#0f172a]"
                      >
                        <option value="below">≤ Below</option>
                        <option value="above">≥ Above</option>
                      </select>
                    </label>
                  </div>

                  {quickError ? (
                    <p
                      role="alert"
                      data-testid="nav-alerts-quick-error"
                      className="text-[11px] font-medium leading-4 text-[var(--al-red-fg)]"
                    >
                      {quickError}
                    </p>
                  ) : null}

                  <div className="flex items-center justify-end gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddOpen(false);
                        setQuickError(null);
                      }}
                      className="cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-200 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:hover:bg-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      data-testid="nav-alerts-quick-submit"
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border px-3 py-1 text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                      style={{
                        backgroundColor: "var(--al-gold-container)",
                        color: "var(--al-gold)",
                        borderColor:
                          "color-mix(in srgb, var(--al-gold) 45%, transparent)",
                      }}
                    >
                      Arm Alert
                    </button>
                  </div>
                </form>
              )}

              {/* Body */}
              {evaluatedAlerts.items.length === 0 ? (
                <div className="space-y-2.5 bg-white px-3.5 py-4 dark:bg-[#161e2e]">
                  <p className="text-xs leading-5 text-[var(--al-on-surface-muted)]">
                    No price alerts armed yet. Open any stock&apos;s Sleep-Well Trade Plan to arm Entry, Stop, and Target alerts in one click.
                  </p>
                  <Link
                    href="/tickers"
                    onClick={closeAlertsPopover}
                    className="inline-flex items-center text-xs font-semibold text-[var(--al-gold)] transition-opacity hover:opacity-85"
                  >
                    Open Decision Desk →
                  </Link>
                </div>
              ) : visibleAlerts.length === 0 && effectiveAlertSearch.trim() ? (
                <div
                  data-testid="nav-alerts-empty-search"
                  className="flex min-w-0 max-w-full flex-col items-start gap-2 bg-white px-3.5 py-4 dark:bg-[#161e2e]"
                >
                  <p className="min-w-0 max-w-full break-words text-xs leading-5 text-[var(--al-on-surface-muted)]">
                    {`No alerts match "${effectiveAlertSearch.trim()}"`}
                  </p>
                  <button
                    type="button"
                    data-testid="nav-alerts-empty-clear-search"
                    onClick={handleClearAlertSearch}
                    className="inline-flex min-w-0 max-w-full cursor-pointer items-center rounded-md border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-[11px] font-bold text-[#7c5a00] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                <ul
                  aria-label="Armed price level alerts"
                  className="max-h-80 divide-y divide-slate-200 overflow-y-auto bg-white dark:divide-slate-700 dark:bg-[#161e2e]"
                >
                  {visibleAlerts.map((alert) => {
                    const statusMeta = alertStatusMeta(alert);
                    const kindLabel = alertKindLabel(alert.kind);
                    const dirSymbol = alert.direction === "below" ? "≤" : "≥";
                    const proximityPct = computeAlertProximityPct(
                      alert.distancePct,
                      alert.status,
                    );
                    const isEditing = editingAlertId === alert.id;
                    const canRearm =
                      alert.status === "triggered" &&
                      alert.spot != null &&
                      alert.spot > 0;
                    const rearmStepLabel =
                      alert.direction === "below" ? "-2%" : "+2%";
                    const rearmPrice = canRearm
                      ? computeRearmPrice(alert.spot as number, alert.direction)
                      : 0;
                    return (
                      <li
                        key={alert.id}
                        data-testid={`nav-alert-row-${alert.id}`}
                        data-price-masked={hideAlertPrices ? "true" : "false"}
                        className="bg-slate-50 px-3.5 py-2.5 transition-colors hover:bg-slate-100 dark:bg-[#1e293b] dark:hover:bg-[#263348]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                              <Link
                                href={`/tickers?ticker=${encodeURIComponent(alert.ticker)}`}
                                onClick={closeAlertsPopover}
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
                                {`${dirSymbol} ${formatAlertTriggerPrice(alert.price, alert.currencyPrefix, hideAlertPrices)}`}
                              </span>
                            </div>
                            <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                              <span
                                title={formatAlertSubtitle(
                                  alert,
                                  hideAlertPrices,
                                )}
                                className="min-w-0 truncate font-mono text-[10px] leading-4 text-[var(--al-on-surface-muted)] tabular-nums"
                              >
                                {formatAlertSubtitle(alert, hideAlertPrices)}
                              </span>
                              <Link
                                href={`/tickers?ticker=${encodeURIComponent(alert.ticker)}#trade-discipline-planner`}
                                data-testid={`nav-alert-plan-link-${alert.id}`}
                                aria-label={`Open ${alert.ticker} Trade Plan`}
                                title={`Jump to ${alert.ticker} Sleep-Well Trade Plan`}
                                onClick={closeAlertsPopover}
                                className="shrink-0 whitespace-nowrap rounded-sm font-sans text-[10px] font-semibold leading-4 text-[var(--al-gold)] transition-opacity hover:underline hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                              >
                                Plan →
                              </Link>
                              {canRearm ? (
                                <button
                                  type="button"
                                  data-testid={`nav-alert-rearm-${alert.id}`}
                                  title={`Re-arm ${alert.ticker} ${kindLabel} at ${formatAlertTriggerPrice(rearmPrice, alert.currencyPrefix, hideAlertPrices)} (${rearmStepLabel} from spot)`}
                                  aria-label={`Re-arm ${alert.ticker} ${kindLabel} ${rearmStepLabel} to ${formatAlertTriggerPrice(rearmPrice, alert.currencyPrefix, hideAlertPrices)}`}
                                  onClick={() => handleRearmAlert(alert)}
                                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 font-mono text-[10px] font-bold leading-3 tabular-nums transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                                  style={{
                                    backgroundColor: "var(--al-gold-container)",
                                    color: "var(--al-gold)",
                                    borderColor:
                                      "color-mix(in srgb, var(--al-gold) 42%, transparent)",
                                  }}
                                >
                                  <RotateCw
                                    className="size-2.5 shrink-0"
                                    aria-hidden
                                  />
                                  <span>{`Re-arm ${rearmStepLabel}`}</span>
                                </button>
                              ) : null}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <span
                              data-status={alert.status}
                              className="inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold leading-4 whitespace-nowrap"
                              style={statusMeta.style}
                            >
                              {statusMeta.label}
                            </span>
                            <button
                              type="button"
                              data-testid={`nav-alert-edit-btn-${alert.id}`}
                              aria-label={`Edit price for ${alert.ticker} ${kindLabel}`}
                              title="Edit alert price"
                              aria-expanded={isEditing}
                              onClick={() => handleStartInlineEdit(alert)}
                              className={`inline-flex size-6 cursor-pointer items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 ${
                                isEditing
                                  ? "bg-slate-200 text-[var(--al-gold)] dark:bg-slate-700"
                                  : "text-[var(--al-on-surface-muted)] hover:bg-slate-200 hover:text-[var(--al-on-surface)] dark:hover:bg-slate-700"
                              }`}
                            >
                              <Pencil className="size-3" aria-hidden />
                            </button>
                            <button
                              type="button"
                              data-testid={`nav-alert-dismiss-${alert.id}`}
                              aria-label={`Dismiss ${alert.ticker} ${kindLabel} alert`}
                              onClick={() => {
                                removeLevelAlert(alert.id);
                                const remaining = evaluatedAlerts.items.filter(
                                  (item) => item.id !== alert.id,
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
                                const remainingBuckets = new Set(
                                  remaining.map((item) =>
                                    classifyAlertKindBucket(item.kind),
                                  ),
                                );
                                if (
                                  remainingBuckets.size < 2 ||
                                  (kindFilter !== "all" &&
                                    !remainingBuckets.has(kindFilter))
                                ) {
                                  setKindFilter("all");
                                }
                                if (remaining.length < 3) {
                                  setAlertSearch("");
                                }
                                if (remaining.length < 2) {
                                  setAlertSort("nearest");
                                }
                                if (editingAlertId === alert.id) {
                                  setEditingAlertId(null);
                                  setEditingPriceInput("");
                                  setEditingError(null);
                                }
                                setAlertsCopied(false);
                                if (copyAlertsTimerRef.current != null) {
                                  window.clearTimeout(copyAlertsTimerRef.current);
                                  copyAlertsTimerRef.current = null;
                                }
                                playDeskSound("tick");
                              }}
                              className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-200 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:hover:bg-slate-700"
                            >
                              <X className="size-3.5" aria-hidden />
                            </button>
                          </div>
                        </div>

                        {isEditing ? (
                          <form
                            noValidate
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleSaveInlineEdit(alert);
                            }}
                            className="mt-2 space-y-1 rounded-lg border border-slate-200 bg-white p-1.5 dark:border-slate-600 dark:bg-[#0f172a]"
                          >
                            <div className="flex min-w-0 items-center gap-1.5">
                              <div className="flex min-w-0 flex-1 items-center overflow-hidden rounded-md border border-slate-300 bg-white focus-within:ring-2 focus-within:ring-[var(--al-gold)]/50 dark:border-slate-600 dark:bg-[#161e2e]">
                                <span className="shrink-0 select-none border-r border-slate-200 bg-slate-100 px-1.5 py-1 font-mono text-[10px] font-bold text-[var(--al-on-surface-muted)] dark:border-slate-700 dark:bg-[#1e293b]">
                                  {`${dirSymbol} ${alert.currencyPrefix}`}
                                </span>
                                <input
                                  ref={editInputRef}
                                  type="number"
                                  inputMode="decimal"
                                  step="any"
                                  min="0.01"
                                  data-testid={`nav-alert-edit-input-${alert.id}`}
                                  aria-label={`Edit trigger price for ${alert.ticker} ${kindLabel}`}
                                  value={editingPriceInput}
                                  onChange={(e) => {
                                    setEditingPriceInput(e.target.value);
                                    if (editingError) setEditingError(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === "Escape") {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      e.nativeEvent.stopImmediatePropagation?.();
                                      handleCancelInlineEdit();
                                    } else if (e.key === "Enter") {
                                      e.preventDefault();
                                      handleSaveInlineEdit(alert);
                                    }
                                  }}
                                  className="w-full min-w-0 bg-white px-2 py-1 font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)] focus:outline-none dark:bg-[#161e2e]"
                                />
                              </div>
                              <button
                                type="submit"
                                data-testid={`nav-alert-edit-save-${alert.id}`}
                                aria-label={`Save price for ${alert.ticker} ${kindLabel}`}
                                title="Save price"
                                className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-bold transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                                style={{
                                  backgroundColor: "var(--al-gold-container)",
                                  color: "var(--al-gold)",
                                  borderColor:
                                    "color-mix(in srgb, var(--al-gold) 45%, transparent)",
                                }}
                              >
                                <Check className="size-3 shrink-0" aria-hidden />
                                <span>Save</span>
                              </button>
                              <button
                                type="button"
                                data-testid={`nav-alert-edit-cancel-${alert.id}`}
                                aria-label={`Cancel editing ${alert.ticker} ${kindLabel}`}
                                title="Cancel"
                                onClick={handleCancelInlineEdit}
                                className="inline-flex h-7 shrink-0 cursor-pointer items-center justify-center rounded-md px-1.5 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-100 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:hover:bg-slate-800"
                              >
                                Cancel
                              </button>
                            </div>
                            {editingError ? (
                              <p
                                role="alert"
                                data-testid={`nav-alert-edit-error-${alert.id}`}
                                className="text-[10px] font-medium leading-4 text-[var(--al-red-fg)]"
                              >
                                {editingError}
                              </p>
                            ) : null}
                          </form>
                        ) : null}

                        {proximityPct != null ? (
                          <div
                            className="mt-2 h-1 w-full overflow-hidden rounded-full bg-muted/60"
                            aria-hidden="true"
                          >
                            <div
                              data-testid={`nav-alert-proximity-${alert.id}`}
                              data-proximity-pct={proximityPct}
                              className="h-full rounded-full transition-[width] duration-300 ease-out"
                              style={{
                                width: `${proximityPct}%`,
                                backgroundColor: alertProximityColor(alert),
                              }}
                            />
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>,
            document.body,
          )}
      </div>

      {/* Discreet opt-in tactile desk audio toggle */}
      <button
        type="button"
        data-testid="nav-sound-toggle"
        aria-pressed={soundOn}
        aria-label={
          soundOn ? "Mute desk audio cues" : "Enable subtle desk audio cues"
        }
        title={
          soundOn
            ? "Desk audio cues enabled — click to mute"
            : "Enable subtle desk audio cues (muted by default)"
        }
        onClick={handleToggleDeskSound}
        className={
          soundOn
            ? "inline-flex items-center justify-center rounded-full bg-muted/90 px-1.5 py-1.5 text-foreground shadow-2xs ring-1 ring-border transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 active:scale-[0.98]"
            : "inline-flex items-center justify-center rounded-full px-1.5 py-1.5 text-muted-foreground transition-all duration-150 cursor-pointer hover:bg-muted/55 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 active:scale-[0.98]"
        }
      >
        {soundOn ? (
          <Volume2
            className="size-3.5 shrink-0 transition-colors"
            style={{ color: "var(--al-gold)" }}
            aria-hidden
          />
        ) : (
          <VolumeX
            className="size-3.5 shrink-0 transition-colors"
            aria-hidden
          />
        )}
      </button>

      {/* Living HKT market session countdown pill (shown on xl+ so desktop nav never wraps) */}
      <MarketSessionPulseBar compact className="hidden xl:inline-flex" />

      <UnifiedKeyboardShortcutsHost onOpen={handleShortcutsOpened} />
    </>
  );
}
