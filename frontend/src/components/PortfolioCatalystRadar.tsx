"use client";

import Link from "next/link";
import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CalendarCheck2,
  CalendarClock,
  CalendarPlus,
  Check,
  Copy,
  Eye,
  EyeOff,
  NotebookPen,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";

import * as api from "@/lib/api";
import type { MarketCatalystItem } from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import {
  inferPortfolioCurrency,
  normalizePortfolioTicker,
  type PortfolioCurrency,
} from "@/lib/portfolio-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";

export const DEFAULT_CATALYST_HORIZON_DAYS = 45;
export type CatalystHorizonPreset = 14 | 45 | 90;
export const CATALYST_HORIZON_PRESETS: ReadonlyArray<{
  days: CatalystHorizonPreset;
  label: string;
}> = [
  { days: 14, label: "14d" },
  { days: 45, label: "45d" },
  { days: 90, label: "90d" },
];
export const AMBUSH_RISK_WINDOW_DAYS = 14;
export const PORTFOLIO_CATALYST_CACHE_TTL_MS = 10 * 60 * 1000;
const EARNINGS_MOVE_ESTIMATE_PCT = 0.08;
const MAX_CATALYST_TICKERS = 20;
const MONEY_MASK = "••••";

function resolveHorizonDays(raw: number | undefined): number {
  return typeof raw === "number" && Number.isFinite(raw) && raw >= 0
    ? raw
    : DEFAULT_CATALYST_HORIZON_DAYS;
}

export interface PortfolioCatalystHoldingInput {
  ticker: string;
  shares: number;
  avgCost: number;
  currency?: PortfolioCurrency;
  spotPrice?: number;
  hasStopArmed?: boolean;
  stopPrice?: number | null;
}

export type HoldingCatalystEventType = "earnings" | "dividend";
export type HoldingDividendKind = "ex_dividend" | "dividend";
export type CatalystRadarFilter =
  | "all"
  | "earnings"
  | "dividend"
  | "urgent"
  | "unprotected";
export type CatalystSortMode = "soonest" | "alpha";

const CATALYST_SORT_OPTIONS: ReadonlyArray<{
  id: CatalystSortMode;
  label: string;
}> = [
  { id: "soonest", label: "Soonest" },
  { id: "alpha", label: "Ticker A–Z" },
];

export interface HoldingCatalystEvent {
  ticker: string;
  type: HoldingCatalystEventType;
  dividendKind?: HoldingDividendKind;
  eventLabel?: "Earnings" | "Ex-Div" | "Dividend";
  date: string;
  daysAway: number;
  isAmbushRisk: boolean;
  shares: number;
  spotPrice: number;
  currency: PortfolioCurrency;
  currencyPrefix: "$" | "HK$";
  positionValueLocal: number;
  estimatedMove8PctLocal: number | null;
  isEstimate: boolean;
  epsEstimateAvg: number | null;
  hasStopArmed: boolean;
}

export interface PortfolioCatalystRadarProps {
  holdings: readonly PortfolioCatalystHoldingInput[];
  liveQuotesByTicker?:
    | Readonly<Record<string, number | null | undefined>>
    | ReadonlyMap<string, number | null | undefined>;
  armedStopTickers?: ReadonlySet<string> | readonly string[];
  onArmStop?: (ticker: string) => void;
  horizonDays?: number;
  now?: Date;
}

interface PortfolioCatalystCacheEntry {
  item: MarketCatalystItem | null;
  fetchedAt: number;
}

const portfolioCatalystCache = new Map<string, PortfolioCatalystCacheEntry>();

/** Clears the 10-minute module-level holdings catalyst cache (primarily for tests). */
export function clearPortfolioCatalystCache(): void {
  portfolioCatalystCache.clear();
}

function getFreshPortfolioCatalystEntry(
  ticker: string,
  nowMs: number = Date.now(),
): PortfolioCatalystCacheEntry | undefined {
  const sym = normalizePortfolioTicker(ticker);
  if (!sym) return undefined;
  const entry = portfolioCatalystCache.get(sym);
  if (!entry) return undefined;
  if (nowMs - entry.fetchedAt >= PORTFOLIO_CATALYST_CACHE_TTL_MS) {
    portfolioCatalystCache.delete(sym);
    return undefined;
  }
  return entry;
}

function readFreshPortfolioCatalystsSnapshot(
  nowMs: number = Date.now(),
): Record<string, PortfolioCatalystCacheEntry> {
  const snapshot: Record<string, PortfolioCatalystCacheEntry> = {};
  for (const [ticker, entry] of portfolioCatalystCache.entries()) {
    if (nowMs - entry.fetchedAt >= PORTFOLIO_CATALYST_CACHE_TTL_MS) {
      portfolioCatalystCache.delete(ticker);
    } else {
      snapshot[ticker] = entry;
    }
  }
  return snapshot;
}

function extractIsoDateKey(
  rawDate: string | null | undefined,
): string | null {
  if (!rawDate || typeof rawDate !== "string") return null;
  const match = rawDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function formatHktDateStamp(date: Date): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Hong_Kong",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const map = new Map(parts.map((p) => [p.type, p.value]));
    const year = map.get("year");
    const month = map.get("month");
    const day = map.get("day");
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    /* fallback to UTC ISO date */
  }
  return date.toISOString().slice(0, 10);
}

function fallbackDateFromDaysAway(daysAway: number, now?: Date): string {
  const base = now && !Number.isNaN(now.getTime()) ? now : new Date();
  const shifted = new Date(base.getTime() + daysAway * 24 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

interface ResolvedHoldingDividend {
  date: string;
  kind: HoldingDividendKind;
  label: "Ex-Div" | "Dividend";
}

function getTodayUtcIso(now?: Date): string {
  const refDate = now && !Number.isNaN(now.getTime()) ? now : new Date();
  return refDate.toISOString().slice(0, 10);
}

/**
 * Resolves the upcoming dividend date (>= todayUtc) from `ex_dividend_date` and
 * `dividend_date`. Prefers an upcoming `ex_dividend_date`; falls back to an
 * upcoming `dividend_date` labeled `"Dividend"` when `ex_dividend_date` is in
 * the past; returns `null` when all supplied dates are strictly in the past.
 */
function resolveUpcomingHoldingDividend(
  item: MarketCatalystItem,
  daysAway: number,
  now?: Date,
): ResolvedHoldingDividend | null {
  const todayUtc = getTodayUtcIso(now);
  const exDivIso = extractIsoDateKey(item.ex_dividend_date);
  const divIso = extractIsoDateKey(item.dividend_date);

  const exDivUpcoming = exDivIso !== null && exDivIso >= todayUtc;
  const divUpcoming = divIso !== null && divIso >= todayUtc;

  if (exDivUpcoming && exDivIso !== null) {
    return { date: exDivIso, kind: "ex_dividend", label: "Ex-Div" };
  }

  if (divUpcoming && divIso !== null) {
    return { date: divIso, kind: "dividend", label: "Dividend" };
  }

  if (exDivIso !== null || divIso !== null) {
    return null;
  }

  return {
    date: fallbackDateFromDaysAway(daysAway, now),
    kind: "dividend",
    label: "Dividend",
  };
}

function formatCatalystBadgeLabel(event: HoldingCatalystEvent): string {
  if (event.type === "earnings") {
    return event.daysAway === 0
      ? "Earnings Today"
      : `Earnings in ${event.daysAway}d`;
  }
  const baseLabel =
    event.eventLabel === "Dividend" || event.dividendKind === "dividend"
      ? "Dividend"
      : "Ex-Div";
  return event.daysAway === 0
    ? `${baseLabel} Today`
    : `${baseLabel} in ${event.daysAway}d`;
}

function buildQuotesLookup(
  liveQuotesByTicker:
    | Readonly<Record<string, number | null | undefined>>
    | ReadonlyMap<string, number | null | undefined>
    | null
    | undefined,
): Map<string, number> {
  const map = new Map<string, number>();
  if (!liveQuotesByTicker) return map;

  if (liveQuotesByTicker instanceof Map) {
    for (const [rawKey, value] of liveQuotesByTicker.entries()) {
      const sym = normalizePortfolioTicker(rawKey);
      if (sym && typeof value === "number" && Number.isFinite(value) && value > 0) {
        map.set(sym, value);
      }
    }
    return map;
  }

  for (const [rawKey, value] of Object.entries(liveQuotesByTicker)) {
    const sym = normalizePortfolioTicker(rawKey);
    if (sym && typeof value === "number" && Number.isFinite(value) && value > 0) {
      map.set(sym, value);
    }
  }
  return map;
}

function normalizeCatalystItems(
  catalysts:
    | readonly MarketCatalystItem[]
    | Readonly<Record<string, MarketCatalystItem | null | undefined>>
    | null
    | undefined,
): MarketCatalystItem[] {
  if (!catalysts) return [];
  if (Array.isArray(catalysts)) {
    return catalysts.filter(
      (item): item is MarketCatalystItem =>
        item != null && typeof item.ticker === "string",
    );
  }
  return Object.values(catalysts).filter(
    (item): item is MarketCatalystItem =>
      item != null && typeof item.ticker === "string",
  );
}

/**
 * Pure holdings catalyst matching, sorting, ambush detection (<= 14d earnings),
 * and illustrative ±8% earnings move exposure calculator.
 */
export function buildHoldingsCatalystEvents(
  holdings: readonly PortfolioCatalystHoldingInput[],
  liveQuotesByTicker:
    | Readonly<Record<string, number | null | undefined>>
    | ReadonlyMap<string, number | null | undefined>
    | null
    | undefined,
  catalysts:
    | readonly MarketCatalystItem[]
    | Readonly<Record<string, MarketCatalystItem | null | undefined>>
    | null
    | undefined,
  horizonDays: number = DEFAULT_CATALYST_HORIZON_DAYS,
  now?: Date,
): HoldingCatalystEvent[] {
  const effectiveHorizon =
    typeof horizonDays === "number" &&
    Number.isFinite(horizonDays) &&
    horizonDays >= 0
      ? horizonDays
      : DEFAULT_CATALYST_HORIZON_DAYS;

  const holdingsByTicker = new Map<string, PortfolioCatalystHoldingInput>();
  for (const holding of holdings) {
    if (!holding || typeof holding.ticker !== "string") continue;
    const sym = normalizePortfolioTicker(holding.ticker);
    if (!sym || holdingsByTicker.has(sym)) continue;
    holdingsByTicker.set(sym, holding);
  }

  if (holdingsByTicker.size === 0) return [];

  const quotesMap = buildQuotesLookup(liveQuotesByTicker);
  const catalystList = normalizeCatalystItems(catalysts);
  const seenCatalystTickers = new Set<string>();
  const events: HoldingCatalystEvent[] = [];

  for (const item of catalystList) {
    const sym = normalizePortfolioTicker(item.ticker);
    if (!sym || seenCatalystTickers.has(sym)) continue;

    const holding = holdingsByTicker.get(sym);
    if (!holding) continue;
    seenCatalystTickers.add(sym);

    const currency = inferPortfolioCurrency(sym, holding.currency);
    const currencyPrefix: "$" | "HK$" = currency === "HKD" ? "HK$" : "$";
    const shares =
      typeof holding.shares === "number" &&
      Number.isFinite(holding.shares) &&
      holding.shares > 0
        ? holding.shares
        : 0;

    const liveQuote = quotesMap.get(sym);
    const spotPrice =
      liveQuote != null
        ? liveQuote
        : typeof holding.spotPrice === "number" &&
            Number.isFinite(holding.spotPrice) &&
            holding.spotPrice > 0
          ? holding.spotPrice
          : typeof holding.avgCost === "number" &&
              Number.isFinite(holding.avgCost) &&
              holding.avgCost > 0
            ? holding.avgCost
            : 0;

    const positionValueLocal = shares * spotPrice;
    const hasStopArmed = Boolean(holding.hasStopArmed);

    // 1. Upcoming Earnings within [0, horizonDays]
    if (
      typeof item.days_to_earnings === "number" &&
      Number.isFinite(item.days_to_earnings) &&
      item.days_to_earnings >= 0 &&
      item.days_to_earnings <= effectiveHorizon
    ) {
      const daysAway = Math.round(item.days_to_earnings);
      if (daysAway >= 0 && daysAway <= effectiveHorizon) {
        const earningsDate =
          extractIsoDateKey(item.earnings_date) ??
          fallbackDateFromDaysAway(daysAway, now);
        const estimatedMove8PctLocal = Math.round(
          positionValueLocal * EARNINGS_MOVE_ESTIMATE_PCT,
        );

        events.push({
          ticker: sym,
          type: "earnings",
          eventLabel: "Earnings",
          date: earningsDate,
          daysAway,
          isAmbushRisk: daysAway <= AMBUSH_RISK_WINDOW_DAYS,
          shares,
          spotPrice,
          currency,
          currencyPrefix,
          positionValueLocal,
          estimatedMove8PctLocal,
          isEstimate: Boolean(item.is_earnings_estimate),
          epsEstimateAvg:
            typeof item.eps_estimate_avg === "number" &&
            Number.isFinite(item.eps_estimate_avg)
              ? item.eps_estimate_avg
              : null,
          hasStopArmed,
        });
      }
    }

    // 2. Upcoming Ex-Dividend / Dividend within [0, horizonDays]
    if (
      typeof item.days_to_dividend === "number" &&
      Number.isFinite(item.days_to_dividend) &&
      item.days_to_dividend >= 0 &&
      item.days_to_dividend <= effectiveHorizon
    ) {
      const daysAway = Math.round(item.days_to_dividend);
      if (daysAway >= 0 && daysAway <= effectiveHorizon) {
        const resolvedDividend = resolveUpcomingHoldingDividend(
          item,
          daysAway,
          now,
        );
        if (resolvedDividend !== null) {
          events.push({
            ticker: sym,
            type: "dividend",
            dividendKind: resolvedDividend.kind,
            eventLabel: resolvedDividend.label,
            date: resolvedDividend.date,
            daysAway,
            isAmbushRisk: false,
            shares,
            spotPrice,
            currency,
            currencyPrefix,
            positionValueLocal,
            estimatedMove8PctLocal: null,
            isEstimate: false,
            epsEstimateAvg: null,
            hasStopArmed,
          });
        }
      }
    }
  }

  // Sort chronologically by soonest daysAway ascending; earnings prioritized on tie.
  events.sort((a, b) => {
    if (a.daysAway !== b.daysAway) return a.daysAway - b.daysAway;
    if (a.type !== b.type) return a.type === "earnings" ? -1 : 1;
    return a.ticker.localeCompare(b.ticker);
  });

  return events;
}

function finiteDaysAway(daysAway: number): number {
  return typeof daysAway === "number" && Number.isFinite(daysAway)
    ? daysAway
    : Number.POSITIVE_INFINITY;
}

function normalizeHkexCatalystQueryTicker(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!cleaned) return null;
  const match = cleaned.match(/^(?:HKEX:)?0*(\d{1,5})(?:\.HK)?$/);
  if (!match) return null;
  const digits = match[1];
  if (!digits) return null;
  return `${digits.padStart(4, "0")}.hk`;
}

function matchesCatalystEventQuery(
  event: HoldingCatalystEvent,
  normalizedQuery: string,
  normalizedHkexTicker: string | null,
): boolean {
  const tickerLower = event.ticker.toLowerCase();
  if (tickerLower.includes(normalizedQuery)) return true;
  if (event.type.toLowerCase().includes(normalizedQuery)) return true;
  if (event.date.toLowerCase().includes(normalizedQuery)) return true;

  const eventLabelLower = (
    event.eventLabel ??
    (event.type === "earnings"
      ? "Earnings"
      : event.dividendKind === "dividend"
        ? "Dividend"
        : "Ex-Div")
  ).toLowerCase();
  if (eventLabelLower.includes(normalizedQuery)) return true;

  if (event.dividendKind) {
    const kindLower = event.dividendKind.toLowerCase();
    if (
      kindLower.includes(normalizedQuery) ||
      kindLower.replaceAll("_", "-").includes(normalizedQuery)
    ) {
      return true;
    }
  }

  if (normalizedHkexTicker && tickerLower === normalizedHkexTicker) {
    return true;
  }

  return false;
}

/**
 * Pure non-mutating search & 2-lens sort helper for personal holdings catalysts.
 * - Filters by trimmed case-insensitive query across ticker (including HKEX
 *   numeric shorthands such as `700` / `00700` / `HKEX:700`), event type/label,
 *   and ISO date.
 * - Sorts either by chronological urgency (`"soonest"`, preserving default
 *   `daysAway` asc → earnings before dividend → `ticker` asc order) or
 *   alphabetically (`"alpha"`: `ticker` asc → `daysAway` asc → `type` asc).
 */
export function filterAndSortCatalystEvents<T extends HoldingCatalystEvent>(
  events: readonly T[],
  query: string,
  sortBy: CatalystSortMode = "soonest",
): T[] {
  const normalizedQuery = query.trim().toLowerCase();
  const normalizedHkexTicker = normalizedQuery
    ? normalizeHkexCatalystQueryTicker(normalizedQuery)
    : null;

  const filtered = normalizedQuery
    ? events.filter((event) =>
        matchesCatalystEventQuery(event, normalizedQuery, normalizedHkexTicker),
      )
    : [...events];

  if (sortBy === "alpha") {
    return filtered.sort((a, b) => {
      const tickerCmp = a.ticker.localeCompare(b.ticker);
      if (tickerCmp !== 0) return tickerCmp;
      const daysDiff = finiteDaysAway(a.daysAway) - finiteDaysAway(b.daysAway);
      if (daysDiff !== 0) return daysDiff;
      const typeCmp = a.type.localeCompare(b.type);
      if (typeCmp !== 0) return typeCmp;
      return a.date.localeCompare(b.date);
    });
  }

  return filtered.sort((a, b) => {
    const daysDiff = finiteDaysAway(a.daysAway) - finiteDaysAway(b.daysAway);
    if (daysDiff !== 0) return daysDiff;
    if (a.type !== b.type) return a.type === "earnings" ? -1 : 1;
    const tickerCmp = a.ticker.localeCompare(b.ticker);
    if (tickerCmp !== 0) return tickerCmp;
    return a.date.localeCompare(b.date);
  });
}

// ── RFC-5545 Holdings Catalyst Calendar (.ics) Export ────────────────────────

function escapeIcsText(value: string): string {
  return value
    .replaceAll("\\", "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,");
}

function formatIcsUtcStamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function slugifyIcsIdPart(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "ticker"
  );
}

/** Deterministic HKT date-stamped RFC-5545 filename for personal holdings catalysts. */
export function holdingsCatalystIcsFilename(now?: Date): string {
  const effectiveNow = now && !Number.isNaN(now.getTime()) ? now : new Date();
  return `marketpulse-holdings-catalysts-${formatHktDateStamp(effectiveNow)}.ics`;
}

/**
 * Pure RFC-5545 `.ics` builder emitting a 08:30 HKT morning reminder VEVENT
 * (Asia/Hong_Kong VTIMEZONE + VALARM) for every upcoming holding earnings or
 * ex-dividend catalyst.
 */
export function buildHoldingsCatalystIcs(
  events: readonly HoldingCatalystEvent[],
  now?: Date,
): string {
  const effectiveNow = now && !Number.isNaN(now.getTime()) ? now : new Date();
  const dtstamp = formatIcsUtcStamp(effectiveNow);

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MarketPulse//Holdings Catalyst Radar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:MarketPulse Holdings Catalysts",
    "X-WR-TIMEZONE:Asia/Hong_Kong",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Hong_Kong",
    "X-LIC-LOCATION:Asia/Hong_Kong",
    "BEGIN:STANDARD",
    "TZOFFSETFROM:+0800",
    "TZOFFSETTO:+0800",
    "TZNAME:HKT",
    "DTSTART:19700101T000000",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];

  for (const event of events) {
    const isoDate = extractIsoDateKey(event.date);
    if (!isoDate) continue;
    const compactDate = isoDate.replaceAll("-", "");
    const tickerSlug = slugifyIcsIdPart(event.ticker);
    const isEarnings = event.type === "earnings";

    const isDividendPayDate =
      !isEarnings &&
      (event.dividendKind === "dividend" || event.eventLabel === "Dividend");

    const summary = isEarnings
      ? `MarketPulse Holdings Radar: ${event.ticker} Earnings${event.isAmbushRisk ? " (Verify Stop)" : ""}`
      : isDividendPayDate
        ? `MarketPulse Holdings Radar: ${event.ticker} Dividend`
        : `MarketPulse Holdings Radar: ${event.ticker} Ex-Dividend`;

    const sharesText = event.shares.toLocaleString("en-US");
    const moveText =
      event.estimatedMove8PctLocal != null
        ? `${event.currencyPrefix}${event.estimatedMove8PctLocal.toLocaleString("en-US")}`
        : null;

    const description = isEarnings
      ? `${event.ticker} ${event.isEstimate ? "estimated " : ""}earnings on ${isoDate}. Hold ${sharesText} sh${moveText ? ` · ±8% move ≈ ±${moveText}` : ""}${event.epsEstimateAvg != null ? ` · Est. EPS ${event.epsEstimateAvg.toFixed(2)}` : ""}.\n08:30 HKT morning check-in: verify stop and position sizing in MarketPulse.`
      : isDividendPayDate
        ? `${event.ticker} dividend date on ${isoDate}. Hold ${sharesText} sh.\n08:30 HKT morning check-in: confirm dividend payout and review position sizing in MarketPulse.`
        : `${event.ticker} ex-dividend date on ${isoDate}. Hold ${sharesText} sh.\n08:30 HKT morning check-in: verify overnight price adjustment and open stops in MarketPulse.`;

    const alarmDesc = isEarnings
      ? `08:30 HKT Reminder: ${event.ticker} Earnings today — verify stop in MarketPulse`
      : isDividendPayDate
        ? `08:30 HKT Reminder: ${event.ticker} Dividend today — review position in MarketPulse`
        : `08:30 HKT Reminder: ${event.ticker} Ex-Dividend today — check stops in MarketPulse`;

    lines.push(
      "BEGIN:VEVENT",
      `UID:marketpulse-holding-${tickerSlug}-${event.type}-${compactDate}@marketpulse.app`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;TZID=Asia/Hong_Kong:${compactDate}T083000`,
      `DTEND;TZID=Asia/Hong_Kong:${compactDate}T084500`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:PT0M",
      `DESCRIPTION:${escapeIcsText(alarmDesc)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

function downloadHoldingsCatalystIcsFile(
  filename: string,
  content: string,
): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  if (typeof URL.createObjectURL !== "function") {
    return false;
  }
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    if (typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(url);
    }
  }, 1000);
  return true;
}

function fmtWholeMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  return `${prefix}${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

function escapeMarkdownTableCell(value: string): string {
  return value.replaceAll("|", "\\|").replace(/\r?\n/g, " ").trim();
}

function formatMarkdownCountdown(daysAway: number): string {
  if (!Number.isFinite(daysAway) || daysAway <= 0) return "Today";
  return `In ${Math.round(daysAway)}d`;
}

function formatMarkdownEventType(event: HoldingCatalystEvent): string {
  if (event.type === "earnings") {
    if (event.isAmbushRisk && event.isEstimate) {
      return "Earnings (Est. · ≤14d)";
    }
    if (event.isAmbushRisk) {
      return "Earnings (≤14d)";
    }
    if (event.isEstimate) {
      return "Earnings (Est.)";
    }
    return "Earnings";
  }
  return event.eventLabel === "Dividend" || event.dividendKind === "dividend"
    ? "Dividend"
    : "Ex-Div";
}

export interface PortfolioCatalystMarkdownOptions {
  hideMoney?: boolean;
}

/**
 * Pure Markdown catalyst brief builder for personal holdings catalysts.
 * Emits a `# MarketPulse Holdings Catalyst Calendar (YYYY-MM-DD)` heading
 * followed by a scannable Markdown table with countdown, position value,
 * illustrative ±8% earnings stakes (`—` for dividends), and stop status.
 *
 * Pass `{ hideMoney: true }` to redact dollar/HK$ values as `[Hidden]` while
 * preserving Date, Countdown, Ticker, Event, Shares, and Stop Status.
 */
export function buildPortfolioCatalystMarkdown(
  events: readonly HoldingCatalystEvent[],
  now?: Date,
  options?: PortfolioCatalystMarkdownOptions,
): string {
  const hideMoney = Boolean(options?.hideMoney);
  const effectiveNow = now && !Number.isNaN(now.getTime()) ? now : new Date();
  const isoDate = formatHktDateStamp(effectiveNow);
  const lines: string[] = [
    `# MarketPulse Holdings Catalyst Calendar (${isoDate})`,
    "",
  ];

  if (events.length === 0) {
    lines.push("_No upcoming holdings catalysts within window._");
    return lines.join("\n");
  }

  lines.push(
    "| Date | Countdown | Ticker | Event | Position | Est. ±8% Stakes | Stop Status |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  );

  for (const event of events) {
    const dateCell = escapeMarkdownTableCell(event.date);
    const countdownCell = formatMarkdownCountdown(event.daysAway);
    const tickerCell = escapeMarkdownTableCell(event.ticker);
    const eventCell = escapeMarkdownTableCell(formatMarkdownEventType(event));
    const positionValueText = hideMoney
      ? "[Hidden]"
      : fmtWholeMoney(event.positionValueLocal, event.currencyPrefix);
    const positionCell = `${event.shares.toLocaleString("en-US")} sh (${positionValueText})`;
    const stakesCell =
      event.type === "earnings" && event.estimatedMove8PctLocal != null
        ? hideMoney
          ? "[Hidden]"
          : `±${fmtWholeMoney(event.estimatedMove8PctLocal, event.currencyPrefix)}`
        : "—";
    const stopCell = event.hasStopArmed ? "Stop Armed" : "Unprotected";

    lines.push(
      `| ${dateCell} | ${countdownCell} | ${tickerCell} | ${eventCell} | ${positionCell} | ${stakesCell} | ${stopCell} |`,
    );
  }

  return lines.join("\n");
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function truncateToNoteLimit(
  raw: string,
  maxLength: number = TICKER_NOTE_MAX_LENGTH,
): string {
  const collapsed = collapseWhitespace(raw);
  if (collapsed.length <= maxLength) return collapsed;
  const budget = Math.max(1, maxLength - 1);
  return `${collapsed.slice(0, budget).trimEnd()}…`;
}

/**
 * Pure helper that builds a crisp single-line private ticker notebook reminder
 * for a holding catalyst event, strictly capped at `TICKER_NOTE_MAX_LENGTH`
 * (200 chars) with clean `…` truncation.
 */
export function buildCatalystEventNoteSummary(
  event: HoldingCatalystEvent,
): string {
  const ticker = collapseWhitespace(event.ticker);
  const date = collapseWhitespace(event.date);
  const daysText =
    !Number.isFinite(event.daysAway) || event.daysAway <= 0
      ? "Today"
      : `in ${Math.round(event.daysAway)}d`;
  const sharesText = Number.isFinite(event.shares)
    ? event.shares.toLocaleString("en-US")
    : "0";

  if (event.type === "earnings") {
    const stopText = event.hasStopArmed ? "Stop armed" : "Verify stop";
    const moveSegment =
      event.estimatedMove8PctLocal != null &&
      Number.isFinite(event.estimatedMove8PctLocal)
        ? `±8% est. move ${fmtWholeMoney(event.estimatedMove8PctLocal, event.currencyPrefix)}`
        : `${sharesText} sh position`;
    const raw = `[Catalyst · Earnings ${date} (${daysText})] ${ticker} · ${moveSegment} · ${stopText}`;
    return truncateToNoteLimit(raw, TICKER_NOTE_MAX_LENGTH);
  }

  const label = collapseWhitespace(
    event.eventLabel ??
      (event.dividendKind === "dividend" ? "Dividend" : "Ex-Div"),
  );
  const raw = `[Catalyst · ${label || "Ex-Div"} ${date} (${daysText})] ${ticker} · ${sharesText} sh position`;
  return truncateToNoteLimit(raw, TICKER_NOTE_MAX_LENGTH);
}

export function PortfolioCatalystRadar({
  holdings,
  liveQuotesByTicker,
  armedStopTickers,
  onArmStop,
  horizonDays = DEFAULT_CATALYST_HORIZON_DAYS,
  now,
}: PortfolioCatalystRadarProps) {
  const normalizedHorizonProp = resolveHorizonDays(horizonDays);
  const [selectedHorizon, setSelectedHorizon] = useState<number>(
    normalizedHorizonProp,
  );
  const [prevHorizonProp, setPrevHorizonProp] = useState<number>(
    normalizedHorizonProp,
  );
  if (normalizedHorizonProp !== prevHorizonProp) {
    setPrevHorizonProp(normalizedHorizonProp);
    setSelectedHorizon(normalizedHorizonProp);
  }

  const [catalystsByTicker, setCatalystsByTicker] = useState<
    Record<string, PortfolioCatalystCacheEntry>
  >(() => readFreshPortfolioCatalystsSnapshot());
  const [activeFilter, setActiveFilter] = useState<CatalystRadarFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortMode, setSortMode] = useState<CatalystSortMode>("soonest");
  const [hideMoney, setHideMoney] = useState(false);
  const [armedAllCount, setArmedAllCount] = useState<number | null>(null);
  const [savedIcs, setSavedIcs] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [savedRowKey, setSavedRowKey] = useState<string | null>(null);

  const icsTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const saveNoteTimerRef = useRef<number | null>(null);
  const armAllTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (icsTimerRef.current !== null) {
        window.clearTimeout(icsTimerRef.current);
        icsTimerRef.current = null;
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (saveNoteTimerRef.current !== null) {
        window.clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
      if (armAllTimerRef.current !== null) {
        window.clearTimeout(armAllTimerRef.current);
        armAllTimerRef.current = null;
      }
    };
  }, []);

  const uniqueTickers = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    for (const h of holdings) {
      if (!h || typeof h.ticker !== "string") continue;
      const sym = normalizePortfolioTicker(h.ticker);
      if (!sym || seen.has(sym)) continue;
      seen.add(sym);
      list.push(sym);
      if (list.length >= MAX_CATALYST_TICKERS) break;
    }
    return list;
  }, [holdings]);

  const orderedTickersKey = useMemo(
    () => uniqueTickers.join(","),
    [uniqueTickers],
  );

  // Hydrate catalysts strictly for user's own holdings with a 10-minute module cache.
  useEffect(() => {
    if (!orderedTickersKey) return;
    const tickers = orderedTickersKey.split(",").filter(Boolean);
    if (tickers.length === 0) return;

    const nowMs = Date.now();
    const cachedUpdates: Record<string, PortfolioCatalystCacheEntry> = {};
    const missing: string[] = [];

    for (const sym of tickers) {
      const fresh = getFreshPortfolioCatalystEntry(sym, nowMs);
      if (fresh) {
        cachedUpdates[sym] = fresh;
      } else {
        missing.push(sym);
      }
    }

    let cancelled = false;

    if (Object.keys(cachedUpdates).length > 0) {
      void Promise.resolve(cachedUpdates).then((entries) => {
        if (cancelled) return;
        setCatalystsByTicker((prev) => {
          let changed = false;
          for (const [key, entry] of Object.entries(entries)) {
            if (prev[key] !== entry) {
              changed = true;
              break;
            }
          }
          return changed ? { ...prev, ...entries } : prev;
        });
      });
    }

    if (missing.length === 0) {
      return () => {
        cancelled = true;
      };
    }

    let fetcher: typeof api.fetchMarketCatalysts | undefined;
    try {
      if (
        "fetchMarketCatalysts" in api &&
        typeof api.fetchMarketCatalysts === "function"
      ) {
        fetcher = api.fetchMarketCatalysts;
      }
    } catch {
      return () => {
        cancelled = true;
      };
    }

    if (!fetcher) {
      return () => {
        cancelled = true;
      };
    }

    let request: unknown;
    try {
      request = fetcher(missing);
    } catch {
      return () => {
        cancelled = true;
      };
    }

    if (
      !request ||
      typeof (request as PromiseLike<unknown>).then !== "function"
    ) {
      return () => {
        cancelled = true;
      };
    }

    void Promise.resolve(request as PromiseLike<unknown>)
      .then((raw) => {
        if (cancelled || !raw) return;

        let items: MarketCatalystItem[] | null = null;
        if (Array.isArray(raw)) {
          items = raw as MarketCatalystItem[];
        } else if (
          typeof raw === "object" &&
          "items" in raw &&
          Array.isArray((raw as api.MarketCatalystsResponse).items)
        ) {
          items = (raw as api.MarketCatalystsResponse).items;
        }
        if (!items) return;

        const fetchedAt = Date.now();
        const returnedSet = new Set<string>();
        const updates: Record<string, PortfolioCatalystCacheEntry> = {};

        for (const item of items) {
          if (!item || typeof item.ticker !== "string") continue;
          const sym = normalizePortfolioTicker(item.ticker);
          if (!sym) continue;
          returnedSet.add(sym);
          const entry: PortfolioCatalystCacheEntry = { item, fetchedAt };
          portfolioCatalystCache.set(sym, entry);
          updates[sym] = entry;
        }

        for (const sym of missing) {
          if (!returnedSet.has(sym)) {
            const emptyEntry: PortfolioCatalystCacheEntry = {
              item: null,
              fetchedAt,
            };
            portfolioCatalystCache.set(sym, emptyEntry);
            updates[sym] = emptyEntry;
          }
        }

        setCatalystsByTicker((prev) => ({ ...prev, ...updates }));
      })
      .catch(() => {
        /* omit silently on offline / API rejection */
      });

    return () => {
      cancelled = true;
    };
  }, [orderedTickersKey]);

  const armedStopSet = useMemo(() => {
    const set = new Set<string>();
    if (!armedStopTickers) return set;
    for (const raw of armedStopTickers) {
      const sym = normalizePortfolioTicker(raw);
      if (sym) set.add(sym);
    }
    return set;
  }, [armedStopTickers]);

  const enrichedHoldings = useMemo(
    () =>
      holdings.map((h) => ({
        ...h,
        hasStopArmed:
          Boolean(h.hasStopArmed) ||
          armedStopSet.has(normalizePortfolioTicker(h.ticker)),
      })),
    [holdings, armedStopSet],
  );

  const catalystItemsForHoldings = useMemo(() => {
    const items: MarketCatalystItem[] = [];
    for (const sym of uniqueTickers) {
      const entry = catalystsByTicker[sym];
      if (entry?.item) {
        items.push(entry.item);
      }
    }
    return items;
  }, [uniqueTickers, catalystsByTicker]);

  const effectiveHorizon = resolveHorizonDays(selectedHorizon);

  const events = useMemo(
    () =>
      buildHoldingsCatalystEvents(
        enrichedHoldings,
        liveQuotesByTicker,
        catalystItemsForHoldings,
        effectiveHorizon,
        now,
      ),
    [
      enrichedHoldings,
      liveQuotesByTicker,
      catalystItemsForHoldings,
      effectiveHorizon,
      now,
    ],
  );

  const allHoldingsLoaded = useMemo(
    () =>
      uniqueTickers.length > 0 &&
      uniqueTickers.every((sym) =>
        Object.prototype.hasOwnProperty.call(catalystsByTicker, sym),
      ),
    [uniqueTickers, catalystsByTicker],
  );

  if (holdings.length === 0 || uniqueTickers.length === 0) {
    return null;
  }

  // Still loading or silently omitted on API failure with no cached events
  if (events.length === 0 && !allHoldingsLoaded) {
    return null;
  }

  function handleSelectHorizon(nextHorizon: CatalystHorizonPreset) {
    if (effectiveHorizon === nextHorizon) {
      return;
    }
    setSelectedHorizon(nextHorizon);
    playDeskSound("tick");
  }

  const horizonSelectorBar = (
    <div
      data-testid="catalyst-horizon-bar"
      role="group"
      aria-label="Catalyst horizon window"
      className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1"
    >
      <span className="mr-0.5 text-[11px] font-medium text-[var(--al-on-surface-muted)]">
        Window
      </span>
      {CATALYST_HORIZON_PRESETS.map((preset) => {
        const isActive = effectiveHorizon === preset.days;
        return (
          <button
            key={preset.days}
            type="button"
            data-testid={`catalyst-horizon-${preset.days}`}
            data-active={isActive ? "true" : "false"}
            aria-pressed={isActive}
            onClick={() => handleSelectHorizon(preset.days)}
            className={cn(
              "inline-flex shrink-0 max-w-full cursor-pointer select-none items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              isActive
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
            )}
          >
            {preset.label}
          </button>
        );
      })}
    </div>
  );

  // Loaded cleanly with 0 catalysts within horizon -> calm 1-line peace-of-mind ribbon
  if (events.length === 0) {
    return (
      <section
        data-testid="portfolio-catalyst-radar"
        data-state="clear"
        aria-label="My Holdings Catalyst Radar"
        className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] px-4 py-2.5 shadow-xs"
      >
        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <CalendarCheck2
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-green-fg)" }}
              aria-hidden="true"
            />
            <span
              data-testid="catalyst-radar-clear-skies"
              className="min-w-0 break-words font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              No holdings earnings or ex-dividend dates in the next{" "}
              {effectiveHorizon} days · Clear skies
            </span>
          </div>
          {horizonSelectorBar}
        </div>
      </section>
    );
  }

  const earningsCount = events.filter((event) => event.type === "earnings").length;
  const dividendCount = events.filter((event) => event.type === "dividend").length;
  const ambushCount = events.filter((event) => event.isAmbushRisk).length;
  const unprotectedCount = events.filter(
    (event) => event.type === "earnings" && !event.hasStopArmed,
  ).length;

  const filterChips: Array<{
    id: CatalystRadarFilter;
    label: string;
    count: number;
  }> = [
    { id: "all", label: "All", count: events.length },
    ...(earningsCount > 0
      ? [{ id: "earnings" as const, label: "Earnings", count: earningsCount }]
      : []),
    ...(dividendCount > 0
      ? [{ id: "dividend" as const, label: "Dividends", count: dividendCount }]
      : []),
    ...(ambushCount > 0
      ? [{ id: "urgent" as const, label: "≤14d Urgent", count: ambushCount }]
      : []),
    ...(unprotectedCount > 0
      ? [
          {
            id: "unprotected" as const,
            label: "Unprotected",
            count: unprotectedCount,
          },
        ]
      : []),
  ];

  // Show filter bar when >= 2 events and at least 2 distinct secondary buckets have items
  const showFilterBar = events.length >= 2 && filterChips.length - 1 >= 2;

  // Derived active filter: auto-resets to "all" if active bucket empties (zero useEffect setState)
  const effectiveFilter: CatalystRadarFilter = !showFilterBar
    ? "all"
    : activeFilter === "earnings" && earningsCount === 0
      ? "all"
      : activeFilter === "dividend" && dividendCount === 0
        ? "all"
        : activeFilter === "urgent" && ambushCount === 0
          ? "all"
          : activeFilter === "unprotected" && unprotectedCount === 0
            ? "all"
            : activeFilter;

  const chipFilteredEvents =
    effectiveFilter === "earnings"
      ? events.filter((event) => event.type === "earnings")
      : effectiveFilter === "dividend"
        ? events.filter((event) => event.type === "dividend")
        : effectiveFilter === "urgent"
          ? events.filter((event) => event.isAmbushRisk)
          : effectiveFilter === "unprotected"
            ? events.filter(
                (event) => event.type === "earnings" && !event.hasStopArmed,
              )
            : events;

  // Show live search & 2-lens sort controls whenever horizon-scoped events has >1 row
  const showSearchAndSort = events.length > 1;
  const effectiveSearchQuery = showSearchAndSort ? searchQuery : "";
  const effectiveSortMode: CatalystSortMode = showSearchAndSort
    ? sortMode
    : "soonest";
  const trimmedSearchQuery = effectiveSearchQuery.trim();

  const visibleEvents = filterAndSortCatalystEvents(
    chipFilteredEvents,
    effectiveSearchQuery,
    effectiveSortMode,
  );
  const showEmptySearchState =
    visibleEvents.length === 0 && trimmedSearchQuery.length > 0;

  const unprotectedVisibleTickers: string[] = [];
  const seenUnprotectedTickers = new Set<string>();
  for (const event of visibleEvents) {
    if (event.hasStopArmed) continue;
    if (seenUnprotectedTickers.has(event.ticker)) continue;
    seenUnprotectedTickers.add(event.ticker);
    unprotectedVisibleTickers.push(event.ticker);
  }

  const showArmAllBtn =
    typeof onArmStop === "function" &&
    (unprotectedVisibleTickers.length > 0 || armedAllCount !== null);

  function handleToggleHideMoney() {
    setHideMoney((prev) => !prev);
    playDeskSound("tick");
  }

  function handleArmAllUnprotected() {
    if (typeof onArmStop !== "function") return;
    if (unprotectedVisibleTickers.length === 0) return;

    const tickersToArm = [...unprotectedVisibleTickers];
    for (const ticker of tickersToArm) {
      onArmStop(ticker);
    }
    playDeskSound("arm");

    if (!mountedRef.current) return;
    setArmedAllCount(tickersToArm.length);
    if (armAllTimerRef.current !== null) {
      window.clearTimeout(armAllTimerRef.current);
    }
    armAllTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setArmedAllCount(null);
      }
      armAllTimerRef.current = null;
    }, 2000);
  }

  function handleSelectFilter(nextFilter: CatalystRadarFilter) {
    if (nextFilter === effectiveFilter) {
      if (activeFilter !== nextFilter) {
        setActiveFilter(nextFilter);
      }
      return;
    }
    setActiveFilter(nextFilter);
    playDeskSound("tick");
  }

  function handleClearSearch() {
    if (searchQuery.length === 0) return;
    setSearchQuery("");
    playDeskSound("tick");
  }

  function handleSelectSort(nextSort: CatalystSortMode) {
    if (sortMode === nextSort) return;
    setSortMode(nextSort);
    playDeskSound("tick");
  }

  function handleSaveCatalystNote(event: HoldingCatalystEvent) {
    const summary = buildCatalystEventNoteSummary(event);
    if (!summary) return;
    const saved = saveTickerNote(event.ticker, summary);
    if (!saved) return;
    playDeskSound("complete");

    const rowKey = `${event.ticker}:${event.type}:${event.date}`;
    setSavedRowKey(rowKey);
    if (saveNoteTimerRef.current !== null) {
      window.clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedRowKey((current) => (current === rowKey ? null : current));
      }
      saveNoteTimerRef.current = null;
    }, 1800);
  }

  async function handleCopyBrief() {
    if (visibleEvents.length === 0) return;
    const markdown = buildPortfolioCatalystMarkdown(visibleEvents, now, {
      hideMoney,
    });
    playDeskSound("tick");

    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }

    if (!mountedRef.current || !copied) return;
    setCopiedBrief(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedBrief(false);
      }
      copyTimerRef.current = null;
    }, 2000);
  }

  function handleExportIcs() {
    if (events.length === 0) return;
    const icsContent = buildHoldingsCatalystIcs(events, now);
    const filename = holdingsCatalystIcsFilename(now);
    const downloaded = downloadHoldingsCatalystIcsFile(filename, icsContent);
    playDeskSound("tick");

    if (!mountedRef.current || !downloaded) return;
    setSavedIcs(true);
    if (icsTimerRef.current !== null) {
      window.clearTimeout(icsTimerRef.current);
    }
    icsTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedIcs(false);
      }
      icsTimerRef.current = null;
    }, 2000);
  }

  const seenArmStopTickers = new Set<string>();

  return (
    <section
      data-testid="portfolio-catalyst-radar"
      data-state="active"
      aria-label="My Holdings Catalyst Radar"
      className="min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-5 sm:p-6 shadow-xs space-y-3.5"
    >
      {/* Header Row */}
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <div
            className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border"
            style={{
              borderColor:
                "color-mix(in srgb, var(--al-gold) 35%, var(--al-outline))",
              backgroundColor: "var(--al-gold-container)",
              color: "var(--al-gold)",
            }}
          >
            <CalendarClock className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="al-eyebrow">
                MY HOLDINGS CATALYST RADAR ({effectiveHorizon}D)
              </span>
              {ambushCount > 0 && (
                <span
                  data-testid="catalyst-radar-ambush-pill"
                  role="status"
                  className="inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums"
                  style={{
                    backgroundColor: "var(--al-amber-bg)",
                    color: "var(--al-amber-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-amber-bold) 34%, transparent)",
                  }}
                >
                  <AlertTriangle
                    className="size-3 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {ambushCount} Earnings ≤14d · Verify Stop
                  </span>
                </span>
              )}
            </div>
            <p
              className="text-xs"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Upcoming earnings &amp; ex-dividend dates strictly for your held positions with illustrative ±8% move stakes.
            </p>
          </div>
        </div>

        {/* Header Action Bar: Arm All (conditional), Hide $, Copy Brief (.md), RFC-5545 .ics Export */}
        <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
          {showArmAllBtn && (
            <button
              type="button"
              data-testid="catalyst-radar-arm-all-btn"
              data-armed={armedAllCount !== null ? "true" : "false"}
              onClick={handleArmAllUnprotected}
              title={
                armedAllCount !== null
                  ? `Armed stop alerts for ${armedAllCount} visible holding${armedAllCount === 1 ? "" : "s"}`
                  : `Arm stop alerts for all ${unprotectedVisibleTickers.length} unprotected visible holding${unprotectedVisibleTickers.length === 1 ? "" : "s"}`
              }
              className="al-chip-btn al-print-hide print:hidden shrink-0 max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              style={
                armedAllCount !== null
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                    }
                  : undefined
              }
            >
              {armedAllCount !== null ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Armed {armedAllCount}</span>
                </>
              ) : (
                <>
                  <Bell
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>Arm All ({unprotectedVisibleTickers.length})</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            data-testid="catalyst-radar-privacy-btn"
            aria-pressed={hideMoney}
            data-hidden={hideMoney ? "true" : "false"}
            onClick={handleToggleHideMoney}
            title={
              hideMoney
                ? "Show dollar & HK$ position values and ±8% stakes"
                : "Mask dollar & HK$ position values and ±8% stakes on screen and in copied brief"
            }
            className={cn(
              "al-print-hide print:hidden inline-flex shrink-0 max-w-full cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              hideMoney
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
            )}
          >
            {hideMoney ? (
              <>
                <Eye className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Show $</span>
              </>
            ) : (
              <>
                <EyeOff
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Hide $</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="catalyst-radar-copy-btn"
            disabled={visibleEvents.length === 0}
            onClick={() => void handleCopyBrief()}
            title="Copy visible holdings catalyst calendar as Markdown table"
            className="al-chip-btn al-print-hide print:hidden shrink-0 max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 disabled:cursor-not-allowed disabled:opacity-50"
            style={
              copiedBrief
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                  }
                : undefined
            }
          >
            {copiedBrief ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copied brief</span>
              </>
            ) : (
              <>
                <Copy
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Copy Brief</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="portfolio-catalyst-ics-btn"
            onClick={handleExportIcs}
            title="Download RFC-5545 Calendar (.ics) with 08:30 HKT morning reminders for your holdings catalysts"
            className="al-chip-btn al-print-hide print:hidden shrink-0 max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            style={
              savedIcs
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                  }
                : undefined
            }
          >
            {savedIcs ? (
              <span>✓ Saved .ics</span>
            ) : (
              <>
                <CalendarPlus
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Export .ics</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Interactive Horizon Window Selector & Compact Catalyst Filter Chips */}
      <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
        {horizonSelectorBar}

        {showFilterBar && (
          <div
            data-testid="catalyst-radar-filter-bar"
            role="group"
            aria-label="Filter holdings catalysts"
            className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
          >
            {filterChips.map((chip) => {
              const isActive = effectiveFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  data-testid={`catalyst-filter-${chip.id}`}
                  data-active={isActive ? "true" : "false"}
                  aria-pressed={isActive}
                  onClick={() => handleSelectFilter(chip.id)}
                  className={cn(
                    "inline-flex shrink-0 max-w-full cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    isActive
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
                  )}
                >
                  {chip.label} ({chip.count})
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Ticker Search & 2-Lens Sort Controls */}
      {showSearchAndSort && (
        <div
          data-testid="catalyst-radar-search-and-sort"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2"
        >
          <div className="relative flex min-w-0 max-w-full flex-1 basis-48 items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 transition-colors focus-within:border-[var(--al-gold)] focus-within:ring-2 focus-within:ring-[var(--al-gold)]/40 dark:bg-[#1e293b]">
            <Search
              className="mr-1.5 size-3.5 shrink-0 text-[var(--al-on-surface-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              data-testid="catalyst-radar-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter ticker or event…"
              aria-label="Filter catalysts by ticker or type"
              autoComplete="off"
              spellCheck={false}
              className="w-full min-w-0 bg-transparent text-xs text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                data-testid="catalyst-radar-search-clear"
                aria-label="Clear catalyst search"
                onClick={handleClearSearch}
                className="ml-1 inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-200 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:hover:bg-slate-700"
              >
                <X className="size-3 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            data-testid="catalyst-radar-sort-bar"
            role="group"
            aria-label="Sort holdings catalysts"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-1"
          >
            <span className="mr-0.5 text-[11px] font-medium text-[var(--al-on-surface-muted)]">
              Sort
            </span>
            {CATALYST_SORT_OPTIONS.map((option) => {
              const active = effectiveSortMode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  data-testid={`catalyst-sort-${option.id}`}
                  data-active={active ? "true" : "false"}
                  aria-pressed={active}
                  onClick={() => handleSelectSort(option.id)}
                  className={cn(
                    "inline-flex shrink-0 max-w-full cursor-pointer select-none items-center whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    active
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Empty-Search State or Per-Event Crisp Rows */}
      {showEmptySearchState ? (
        <div
          data-testid="catalyst-radar-empty-search"
          role="status"
          className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--al-outline)] bg-slate-50 px-3.5 py-3 text-xs dark:bg-[#1e293b]"
        >
          <span
            className="min-w-0 break-words font-medium"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            No catalysts match &quot;{trimmedSearchQuery}&quot;.
          </span>
          <button
            type="button"
            data-testid="catalyst-radar-search-reset"
            onClick={handleClearSearch}
            className="inline-flex shrink-0 max-w-full cursor-pointer items-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#7c5a00] transition-colors hover:bg-[#fcf2d6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#312811]"
          >
            Reset search
          </button>
        </div>
      ) : (
        <div className="space-y-2">
        {visibleEvents.map((event) => {
          const isEarnings = event.type === "earnings";
          const rowKey = `${event.ticker}:${event.type}:${event.date}`;
          const isSavedRow = savedRowKey === rowKey;
          const showArmStop = !event.hasStopArmed && typeof onArmStop === "function";
          const isFirstArmForTicker =
            showArmStop && !seenArmStopTickers.has(event.ticker);
          if (showArmStop) {
            seenArmStopTickers.add(event.ticker);
          }

          return (
            <div
              key={`${event.ticker}-${event.type}`}
              data-testid={`catalyst-radar-row-${event.ticker}-${event.type}`}
              className="flex min-w-0 max-w-full flex-col gap-2 rounded-xl border bg-slate-50 dark:bg-[#1e293b] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              style={{
                borderColor: event.isAmbushRisk
                  ? "color-mix(in srgb, var(--al-amber-bold) 36%, var(--al-outline))"
                  : "var(--al-outline)",
              }}
            >
              {/* Left: Ticker + Event Badge + Date + Stakes Caption */}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <Link
                    href={`/tickers?ticker=${encodeURIComponent(event.ticker)}`}
                    className="font-mono text-xs font-bold text-[var(--al-on-surface)] underline-offset-2 hover:text-[var(--al-gold)] hover:underline"
                  >
                    {event.ticker}
                  </Link>

                  <span
                    data-testid={`catalyst-radar-badge-${event.ticker}-${event.type}`}
                    data-ambush={event.isAmbushRisk ? "true" : "false"}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums",
                      !event.isAmbushRisk &&
                        "border-[var(--al-outline)] bg-white dark:bg-[#161e2e]",
                    )}
                    style={
                      event.isAmbushRisk
                        ? {
                            backgroundColor: "var(--al-amber-bg)",
                            color: "var(--al-amber-fg)",
                            borderColor:
                              "color-mix(in srgb, var(--al-amber-bold) 34%, transparent)",
                          }
                        : { color: "var(--al-on-surface-muted)" }
                    }
                  >
                    {formatCatalystBadgeLabel(event)}
                  </span>

                  <span
                    className="font-mono text-[11px] tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {event.date}
                  </span>

                  {event.hasStopArmed && (
                    <span
                      className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                      style={{
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                        borderColor:
                          "color-mix(in srgb, var(--al-bullish) 28%, transparent)",
                      }}
                    >
                      <ShieldCheck
                        className="size-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Stop Armed</span>
                    </span>
                  )}
                </div>

                <div
                  className="min-w-0 break-words font-mono text-[11px] tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {isEarnings && event.estimatedMove8PctLocal != null ? (
                    <span>
                      Hold {event.shares.toLocaleString("en-US")} sh · ±8% move
                      ≈{" "}
                      {hideMoney
                        ? MONEY_MASK
                        : `±${fmtWholeMoney(
                            event.estimatedMove8PctLocal,
                            event.currencyPrefix,
                          )}`}
                    </span>
                  ) : (
                    <span>
                      Hold {event.shares.toLocaleString("en-US")} sh · Position{" "}
                      {hideMoney
                        ? MONEY_MASK
                        : fmtWholeMoney(
                            event.positionValueLocal,
                            event.currencyPrefix,
                          )}
                    </span>
                  )}
                </div>
              </div>

              {/* Right Actions (print:hidden) */}
              <div className="al-print-hide print:hidden flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-1.5">
                {showArmStop && (
                  <button
                    type="button"
                    data-testid={
                      isFirstArmForTicker
                        ? `catalyst-radar-arm-stop-${event.ticker}`
                        : `catalyst-radar-arm-stop-${event.ticker}-${event.type}`
                    }
                    onClick={() => onArmStop(event.ticker)}
                    className="al-chip-btn whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  >
                    <Bell className="size-3 shrink-0" aria-hidden="true" />
                    <span>Arm Stop</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid={`catalyst-save-note-${event.ticker}-${event.type}`}
                  data-saved={isSavedRow ? "true" : "false"}
                  onClick={() => handleSaveCatalystNote(event)}
                  title={`Save ${event.ticker} catalyst reminder to private ticker notebook`}
                  className={cn(
                    "al-chip-btn max-w-full shrink-0 whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    isSavedRow &&
                      "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                  )}
                >
                  {isSavedRow ? (
                    <>
                      <Check className="size-3 shrink-0" aria-hidden="true" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <NotebookPen
                        className="size-3 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden="true"
                      />
                      <span>Save Note</span>
                    </>
                  )}
                </button>

                <Link
                  href={`/tickers?ticker=${encodeURIComponent(event.ticker)}#trade-discipline-planner`}
                  data-testid={`catalyst-radar-plan-link-${event.ticker}-${event.type}`}
                  className="al-chip-btn whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  Plan →
                </Link>
              </div>
            </div>
          );
        })}
        </div>
      )}
    </section>
  );
}
