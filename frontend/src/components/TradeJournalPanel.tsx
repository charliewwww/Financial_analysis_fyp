"use client";

import Link from "next/link";
import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Bell,
  BellRing,
  BookOpen,
  Compass,
  Copy,
  Download,
  NotebookPen,
  Printer,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";

import { Pill, type PillVariant } from "@/components/primitives";
import * as api from "@/lib/api";
import {
  LEVEL_ALERTS_CHANGE_EVENT,
  LEVEL_ALERTS_STORAGE_KEY,
  armTickerPlanAlerts,
  useLevelAlerts,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  buildTradeJournalCsv,
  clearTradeJournal,
  computeAggregatedOpenPnl,
  computeEntryRealizedR,
  computeJournalDisciplineStats,
  computeOpenUnrealizedPnl,
  removeTradeJournalEntry,
  updateTradeJournalLesson,
  updateTradeJournalStatus,
  useTradeJournal,
  type OpenUnrealizedPnl,
  type TradeJournalEntry,
  type TradeJournalStatus,
} from "@/lib/trade-journal-store";
import { cn } from "@/lib/utils";

export type JournalFilter = "all" | "active" | "closed" | "skipped";
export type JournalCurrencyFilter = "all" | "usd" | "hkd";
type JournalUnifiedCurrency = "hkd" | "usd";

export type JournalRCurvePointStatus = "baseline" | "hit_target" | "stopped";

export interface JournalRCurvePoint {
  index: number;
  ticker: string;
  deltaR: number;
  cumulativeR: number;
  status: JournalRCurvePointStatus;
}

export interface JournalRCurveSummary {
  points: JournalRCurvePoint[];
  closedCount: number;
  netR: number;
  peakR: number;
  maxDrawdownR: number;
}

export interface TradeJournalBriefOptions {
  /** All entries in the active currency scope (used for discipline KPIs; defaults to `entries`). */
  currencyScopedEntries?: readonly TradeJournalEntry[];
  /** Active currency scope filter (defaults to `"all"`). */
  currencyFilter?: JournalCurrencyFilter;
  /** Active status filter (defaults to `"all"`). */
  statusFilter?: JournalFilter;
  /** Optional live quotes map/record to enrich Open rows with unrealized P&L & live R-Multiple. */
  livePricesByTicker?:
    | ReadonlyMap<string, number>
    | Readonly<Record<string, number>>;
  /** Optional date override for deterministic ISO YYYY-MM-DD stamping (defaults to `new Date()`). */
  now?: Date;
}

const CURRENCY_SCOPE_LABELS: Record<JournalCurrencyFilter, string> = {
  all: "All Currencies",
  usd: "USD ($)",
  hkd: "HKD (HK$)",
};

const STATUS_FILTER_LABELS: Record<JournalFilter, string> = {
  all: "All",
  active: "Active (Planned/Open)",
  closed: "Closed",
  skipped: "Skipped",
};

const STATUS_DISPLAY_LABELS: Record<TradeJournalStatus, string> = {
  planned: "Planned",
  open: "Open",
  hit_target: "Hit Target",
  stopped: "Stopped",
  skipped: "Skipped",
};

const JOURNAL_FX_CACHE_TTL_MS = 10 * 60 * 1000;

interface JournalFxCacheEntry {
  rate: number;
  fetchedAt: number;
}

let journalFxCache: JournalFxCacheEntry | null = null;

/** Clear the in-memory USD/HKD FX rate cache (primarily for isolated tests). */
export function clearTradeJournalFxCache(): void {
  journalFxCache = null;
}

function readFreshJournalFxRate(): number | null {
  if (!journalFxCache) return null;
  if (Date.now() - journalFxCache.fetchedAt > JOURNAL_FX_CACHE_TTL_MS) {
    journalFxCache = null;
    return null;
  }
  return journalFxCache.rate;
}

function isHkdEntry(entry: TradeJournalEntry): boolean {
  return (
    entry.currencyPrefix === "HK$" ||
    entry.ticker.trim().toUpperCase().endsWith(".HK")
  );
}

function matchesCurrencyFilter(
  entry: TradeJournalEntry,
  currencyFilter: JournalCurrencyFilter,
): boolean {
  if (currencyFilter === "all") return true;
  if (currencyFilter === "hkd") return isHkdEntry(entry);
  return !isHkdEntry(entry);
}

const STATUS_OPTIONS: ReadonlyArray<{
  value: TradeJournalStatus;
  label: string;
}> = [
  { value: "planned", label: "Planned" },
  { value: "open", label: "Open" },
  { value: "hit_target", label: "Hit Target" },
  { value: "stopped", label: "Stopped" },
  { value: "skipped", label: "Skipped" },
];

function fmtPrice(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtCash(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  const abs = Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100;
  const hasCents = Math.abs(abs - Math.round(abs)) >= 0.005;
  return `${prefix}${abs.toLocaleString("en-US", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

function fmtRiskPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0";
  if (Math.abs(value * 10 - Math.round(value * 10)) >= 0.01) {
    return value.toFixed(2);
  }
  return value.toFixed(1);
}

function fmtPct(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function fmtSignedMoney(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  if (rounded === 0) return `${prefix}0.00`;
  const sign = rounded > 0 ? "+" : "-";
  const abs = Math.abs(rounded).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${sign}${prefix}${abs}`;
}

function fmtSignedPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0%";
  const rounded = Math.round((value + Number.EPSILON) * 10) / 10;
  if (rounded === 0) return "0.0%";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(1)}%`;
}

function fmtSignedR(value: number): string {
  if (!Number.isFinite(value)) return "0.0R";
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  if (rounded === 0) return "0.0R";
  const sign = rounded > 0 ? "+" : "-";
  const abs = Math.abs(rounded);
  const formatted =
    Math.abs(abs * 10 - Math.round(abs * 10)) >= 0.01
      ? abs.toFixed(2)
      : abs.toFixed(1);
  return `${sign}${formatted}R`;
}

function fmtSignedR2(value: number): string {
  if (!Number.isFinite(value)) return "0.00R";
  const rounded = round2(value);
  if (rounded === 0) return "0.00R";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(2)}R`;
}

function livePnlPillStyle(pnlAmount: number): React.CSSProperties {
  if (pnlAmount > 0) {
    return {
      backgroundColor: "var(--al-green-bg)",
      color: "var(--al-green-fg)",
      borderColor: "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
    };
  }
  if (pnlAmount < 0) {
    return {
      backgroundColor: "var(--al-red-bg)",
      color: "var(--al-red-fg)",
      borderColor: "color-mix(in srgb, var(--al-bearish) 30%, transparent)",
    };
  }
  return {
    backgroundColor: "var(--al-surface-card)",
    color: "var(--al-on-surface-muted)",
    borderColor: "var(--al-outline)",
  };
}

function pnlValueColor(pnlAmount: number): string {
  if (pnlAmount > 0) return "var(--al-green-fg)";
  if (pnlAmount < 0) return "var(--al-red-fg)";
  return "var(--al-on-surface-muted)";
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function compareAscii(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Pure computation of the chronological cumulative realized R-multiple equity curve
 * across closed trades (`hit_target` + `stopped`).
 */
export function buildJournalCumulativeRSeries(
  entries: readonly TradeJournalEntry[],
): JournalRCurveSummary {
  const closedWithR: Array<{
    entry: TradeJournalEntry & { status: "hit_target" | "stopped" };
    realizedR: number;
  }> = [];

  for (const entry of entries) {
    if (entry.status !== "hit_target" && entry.status !== "stopped") continue;
    const realizedR = computeEntryRealizedR(entry);
    if (realizedR == null || !Number.isFinite(realizedR)) continue;
    closedWithR.push({
      entry: entry as TradeJournalEntry & { status: "hit_target" | "stopped" },
      realizedR: round2(realizedR),
    });
  }

  closedWithR.sort((a, b) => {
    const timeA = a.entry.createdAt ? Date.parse(a.entry.createdAt) : Number.NaN;
    const timeB = b.entry.createdAt ? Date.parse(b.entry.createdAt) : Number.NaN;
    const hasTimeA = Number.isFinite(timeA);
    const hasTimeB = Number.isFinite(timeB);
    if (hasTimeA && hasTimeB) {
      if (timeA !== timeB) return timeA - timeB;
      return compareAscii(a.entry.id, b.entry.id);
    }
    if (hasTimeA !== hasTimeB) {
      return hasTimeA ? -1 : 1;
    }
    const createdCmp = compareAscii(a.entry.createdAt, b.entry.createdAt);
    if (createdCmp !== 0) return createdCmp;
    return compareAscii(a.entry.id, b.entry.id);
  });

  const points: JournalRCurvePoint[] = [
    {
      index: 0,
      ticker: "Start",
      deltaR: 0,
      cumulativeR: 0,
      status: "baseline",
    },
  ];

  let runningR = 0;
  let peakR = 0;
  let maxDrawdownR = 0;

  for (let i = 0; i < closedWithR.length; i += 1) {
    const { entry, realizedR } = closedWithR[i];
    runningR = round2(runningR + realizedR);
    if (runningR > peakR) {
      peakR = runningR;
    }
    const drawdown = round2(runningR - peakR);
    if (drawdown < maxDrawdownR) {
      maxDrawdownR = drawdown;
    }
    points.push({
      index: i + 1,
      ticker: entry.ticker,
      deltaR: realizedR,
      cumulativeR: runningR,
      status: entry.status,
    });
  }

  return {
    points,
    closedCount: closedWithR.length,
    netR: runningR,
    peakR,
    maxDrawdownR,
  };
}

function normalizeTicker(ticker: string): string {
  return ticker.trim().toUpperCase();
}

function canArmJournalStop(entry: TradeJournalEntry): boolean {
  return (
    (entry.status === "planned" || entry.status === "open") &&
    Number.isFinite(entry.stopPrice) &&
    entry.stopPrice > 0
  );
}

function isShortStopEntry(entry: TradeJournalEntry): boolean {
  return (
    entry.direction === "SHORT" ||
    (Number.isFinite(entry.entryPrice) &&
      entry.entryPrice > 0 &&
      entry.stopPrice > entry.entryPrice)
  );
}

function isEntryStopArmed(
  entry: TradeJournalEntry,
  alerts: readonly LevelAlertRule[],
): boolean {
  if (!Number.isFinite(entry.stopPrice) || entry.stopPrice <= 0) return false;
  const sym = normalizeTicker(entry.ticker);
  const expectedPrice = round2(entry.stopPrice);
  const expectedDirection = isShortStopEntry(entry) ? "above" : "below";
  return alerts.some(
    (rule) =>
      normalizeTicker(rule.ticker) === sym &&
      rule.kind === "stop" &&
      rule.direction === expectedDirection &&
      Math.abs(rule.price - expectedPrice) < 0.005,
  );
}

/**
 * Upserts a directional-above hard-stop alert for BEARISH / SHORT journal plans into
 * the shared level-alerts store so short stops (stop > entry) sync live with AppNav & MobileNav.
 */
function upsertShortStopAlert(params: {
  ticker: string;
  currencyPrefix: string;
  stopPrice: number;
  armedSpot: number;
}): void {
  if (typeof window === "undefined") return;
  const sym = normalizeTicker(params.ticker);
  if (!sym || !Number.isFinite(params.stopPrice) || params.stopPrice <= 0) {
    return;
  }

  const roundedStop = round2(params.stopPrice);
  const roundedSpot =
    Number.isFinite(params.armedSpot) && params.armedSpot > 0
      ? round2(params.armedSpot)
      : undefined;
  const prefix =
    params.currencyPrefix.trim() || (sym.endsWith(".HK") ? "HK$" : "$");
  const shortStopRule: LevelAlertRule = {
    id: `${sym}:stop`,
    ticker: sym,
    kind: "stop",
    label: "Short Stop",
    price: roundedStop,
    direction: "above",
    currencyPrefix: prefix,
    createdAt: new Date().toISOString(),
    ...(roundedSpot != null ? { armedSpot: roundedSpot } : {}),
  };

  let existing: LevelAlertRule[] = [];
  try {
    const raw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) {
      existing = parsed as LevelAlertRule[];
    }
  } catch {
    existing = [];
  }

  const remaining = existing.filter(
    (rule) =>
      !(
        rule &&
        typeof rule === "object" &&
        ((typeof rule.id === "string" && rule.id === `${sym}:stop`) ||
          (typeof rule.ticker === "string" &&
            normalizeTicker(rule.ticker) === sym &&
            rule.kind === "stop"))
      ),
  );

  try {
    window.localStorage.setItem(
      LEVEL_ALERTS_STORAGE_KEY,
      JSON.stringify([shortStopRule, ...remaining]),
    );
    window.dispatchEvent(new Event(LEVEL_ALERTS_CHANGE_EVENT));
  } catch {
    /* ignore storage quota / private mode failures */
  }
}

function fmtLoggedDate(iso: string): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function formatSizeLabel(entry: TradeJournalEntry): string {
  if (entry.lotSize != null && entry.lots != null) {
    const lotWord = entry.lots === 1 ? "lot" : "lots";
    return `${entry.shares.toLocaleString("en-US")} sh (${entry.lots.toLocaleString("en-US")} ${lotWord})`;
  }
  return `${entry.shares.toLocaleString("en-US")} ${entry.shares === 1 ? "share" : "shares"}`;
}

function stancePillVariant(stance: string): PillVariant {
  const norm = stance.trim().toUpperCase();
  if (norm === "BULLISH") return "green";
  if (norm === "BEARISH") return "red";
  if (norm === "MIXED" || norm === "NEUTRAL") return "amber";
  return "gray";
}

function statusSelectStyle(status: TradeJournalStatus): React.CSSProperties {
  if (status === "hit_target") {
    return {
      backgroundColor: "var(--al-green-bg)",
      color: "var(--al-green-fg)",
      borderColor: "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
    };
  }
  if (status === "stopped") {
    return {
      backgroundColor: "var(--al-red-bg)",
      color: "var(--al-red-fg)",
      borderColor: "color-mix(in srgb, var(--al-bearish) 30%, transparent)",
    };
  }
  if (status === "open") {
    return {
      backgroundColor:
        "color-mix(in srgb, var(--al-gold) 14%, var(--al-surface-card))",
      color: "var(--al-gold)",
      borderColor: "color-mix(in srgb, var(--al-gold) 42%, transparent)",
    };
  }
  if (status === "skipped") {
    return {
      backgroundColor: "var(--al-surface-card)",
      color: "var(--al-on-surface-muted)",
      borderColor: "var(--al-outline)",
    };
  }
  return {
    backgroundColor: "var(--al-surface-card)",
    color: "var(--al-on-surface)",
    borderColor: "var(--al-outline)",
  };
}

function matchesFilter(
  entry: TradeJournalEntry,
  filter: JournalFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "active") {
    return entry.status === "planned" || entry.status === "open";
  }
  if (filter === "closed") {
    return entry.status === "hit_target" || entry.status === "stopped";
  }
  return entry.status === "skipped";
}

function triggerCsvDownload(csv: string, filename: string): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return;
  }
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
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
}

function escapeMarkdownTableCell(text: string): string {
  return text
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replaceAll("|", "\\|");
}

function lookupLivePrice(
  livePricesByTicker:
    | ReadonlyMap<string, number>
    | Readonly<Record<string, number>>
    | undefined,
  ticker: string,
): number | undefined {
  if (!livePricesByTicker) return undefined;
  const sym = normalizeTicker(ticker);
  if (livePricesByTicker instanceof Map) {
    const direct = livePricesByTicker.get(sym);
    if (typeof direct === "number" && Number.isFinite(direct)) return direct;
    for (const [k, v] of livePricesByTicker.entries()) {
      if (normalizeTicker(k) === sym && Number.isFinite(v)) return v;
    }
    return undefined;
  }
  const record = livePricesByTicker as Readonly<Record<string, number>>;
  if (typeof record[sym] === "number" && Number.isFinite(record[sym])) {
    return record[sym];
  }
  for (const [k, v] of Object.entries(record)) {
    if (normalizeTicker(k) === sym && Number.isFinite(v)) return v;
  }
  return undefined;
}

function formatEntryOutcomeCell(
  entry: TradeJournalEntry,
  livePricesByTicker?:
    | ReadonlyMap<string, number>
    | Readonly<Record<string, number>>,
): string {
  const realizedR = computeEntryRealizedR(entry);
  if (realizedR != null) {
    return fmtSignedR(realizedR);
  }

  if (entry.status === "open") {
    const livePrice = lookupLivePrice(livePricesByTicker, entry.ticker);
    const livePnl = computeOpenUnrealizedPnl(entry, livePrice);
    if (livePnl) {
      const parts: string[] = [
        `Live ${fmtSignedMoney(livePnl.pnlAmount, entry.currencyPrefix)} (${fmtSignedPct(livePnl.pnlPct)})`,
      ];
      if (livePnl.rMultiple != null) {
        parts.push(fmtSignedR(livePnl.rMultiple));
      }
      if (livePnl.nearStop) {
        parts.push("Near stop");
      } else if (livePnl.nearTarget) {
        parts.push("Near target");
      }
      return parts.join(" · ");
    }
  }

  return entry.plannedRr != null ? `${entry.plannedRr.toFixed(1)}:1 planned` : "—";
}

/**
 * Build an institutional Markdown Trade Discipline Ledger summary reflecting
 * the active currency scope, status filter, discipline KPIs, and visible entries.
 * Pure & deterministic: performs no network I/O and escapes Markdown table delimiters.
 */
export function buildTradeJournalBriefMarkdown(
  entries: readonly TradeJournalEntry[],
  options?: TradeJournalBriefOptions,
): string {
  const currencyFilter: JournalCurrencyFilter = options?.currencyFilter ?? "all";
  const statusFilter: JournalFilter = options?.statusFilter ?? "all";
  const currencyScopeLabel = CURRENCY_SCOPE_LABELS[currencyFilter];
  const statusFilterLabel = STATUS_FILTER_LABELS[statusFilter];
  const stampDate =
    options?.now instanceof Date && !Number.isNaN(options.now.getTime())
      ? options.now
      : new Date();
  const isoDate = stampDate.toISOString().slice(0, 10);

  const kpiEntries = options?.currencyScopedEntries ?? entries;
  const stats = computeJournalDisciplineStats(kpiEntries);
  const hitTargetCount = kpiEntries.filter(
    (entry) => entry.status === "hit_target",
  ).length;

  const loggedPlansValue =
    entries.length !== stats.total
      ? `${stats.total} (${stats.openCount} active · ${stats.closedCount} closed · ${entries.length} shown)`
      : `${stats.total} (${stats.openCount} active · ${stats.closedCount} closed)`;
  const definedStopValue =
    stats.withDefinedStopPct != null
      ? `${fmtPct(stats.withDefinedStopPct)}%${
          stats.avgRiskPct != null
            ? ` (Avg ${fmtRiskPct(stats.avgRiskPct)}% risk/trade)`
            : ""
        }`
      : "—";
  const avgRrValue =
    stats.avgPlannedRr != null ? `${stats.avgPlannedRr.toFixed(1)}:1` : "—";
  const winRateValue =
    stats.winRatePct != null && stats.closedCount > 0
      ? `${fmtPct(stats.winRatePct)}% (${hitTargetCount}/${stats.closedCount} hit target)`
      : "—";

  const lines: string[] = [
    `# MarketPulse Personal Trade Journal (${currencyScopeLabel} · ${statusFilterLabel} · ${isoDate})`,
    "",
    "## Discipline KPIs",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Logged Plans | ${escapeMarkdownTableCell(loggedPlansValue)} |`,
    `| Defined Stop % | ${escapeMarkdownTableCell(definedStopValue)} |`,
    `| Avg Planned R:R | ${escapeMarkdownTableCell(avgRrValue)} |`,
    `| Closed Win Rate | ${escapeMarkdownTableCell(winRateValue)} |`,
  ];

  if (
    stats.closedCount > 0 &&
    stats.expectancyR != null &&
    stats.totalRealizedR != null
  ) {
    lines.push(
      `| Realized Expectancy | ${escapeMarkdownTableCell(`${fmtSignedR(stats.expectancyR)} avg (${fmtSignedR(stats.totalRealizedR)} net)`)} |`,
    );
  }

  lines.push("", "## Trade Entries", "");

  if (entries.length === 0) {
    lines.push("_No trade entries in current view._");
  } else {
    lines.push(
      "| Ticker | Side | Entry | Stop | Target | Size | Status | R / Outcome | Lesson |",
    );
    lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- |");

    for (const entry of entries) {
      const tickerCell = escapeMarkdownTableCell(entry.ticker);
      const sideCell = escapeMarkdownTableCell(entry.direction);
      const entryCell = fmtPrice(entry.entryPrice, entry.currencyPrefix);
      const stopCell = fmtPrice(entry.stopPrice, entry.currencyPrefix);
      const targetCell =
        entry.targetPrice != null
          ? fmtPrice(entry.targetPrice, entry.currencyPrefix)
          : "—";
      const sizeCell = escapeMarkdownTableCell(formatSizeLabel(entry));
      const statusCell = STATUS_DISPLAY_LABELS[entry.status];
      const outcomeCell = escapeMarkdownTableCell(
        formatEntryOutcomeCell(entry, options?.livePricesByTicker),
      );
      const rawLesson =
        (typeof entry.lesson === "string" && entry.lesson.trim()) ||
        (typeof entry.note === "string" && entry.note.trim()) ||
        "";
      const lessonCell = rawLesson ? escapeMarkdownTableCell(rawLesson) : "—";

      lines.push(
        `| ${tickerCell} | ${sideCell} | ${entryCell} | ${stopCell} | ${targetCell} | ${sizeCell} | ${statusCell} | ${outcomeCell} | ${lessonCell} |`,
      );
    }
  }

  lines.push(
    "",
    "> Generated by MarketPulse · Personal Trade Plan & Discipline Ledger · Not financial advice.",
  );

  return lines.join("\n");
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

function LivePnlBadge({
  entry,
  livePrice,
  livePnl,
  testId,
}: {
  entry: TradeJournalEntry;
  livePrice: number;
  livePnl: OpenUnrealizedPnl;
  testId: string;
}) {
  return (
    <span
      data-testid={testId}
      title={`Live quote ${fmtPrice(livePrice, entry.currencyPrefix)} · after-hours quotes may match entry spot`}
      className="inline-flex max-w-full flex-wrap items-center gap-x-1 gap-y-0.5 whitespace-normal rounded-xl border px-2 py-0.5 font-mono text-[10px] font-bold leading-tight tabular-nums"
      style={livePnlPillStyle(livePnl.pnlAmount)}
    >
      <span>
        Live {fmtSignedMoney(livePnl.pnlAmount, entry.currencyPrefix)} (
        {fmtSignedPct(livePnl.pnlPct)})
      </span>
      {livePnl.rMultiple != null ? (
        <>
          {" "}
          <span aria-hidden="true" className="opacity-60">
            ·
          </span>{" "}
          <span className="whitespace-nowrap">
            {fmtSignedR(livePnl.rMultiple)}
          </span>
        </>
      ) : null}
      {livePnl.nearStop ? (
        <>
          {" "}
          <span aria-hidden="true" className="opacity-60">
            ·
          </span>{" "}
          <span
            className="whitespace-nowrap rounded-full border px-1.5 py-px text-[9px] font-extrabold uppercase tracking-wide"
            style={{
              backgroundColor:
                "color-mix(in srgb, var(--al-bearish) 16%, var(--al-surface-card))",
              borderColor:
                "color-mix(in srgb, var(--al-bearish) 42%, transparent)",
              color: "var(--al-red-fg)",
            }}
          >
            Near stop
          </span>
        </>
      ) : livePnl.nearTarget ? (
        <>
          {" "}
          <span aria-hidden="true" className="opacity-60">
            ·
          </span>{" "}
          <span
            className="whitespace-nowrap rounded-full border px-1.5 py-px text-[9px] font-extrabold uppercase tracking-wide"
            style={{
              backgroundColor:
                "color-mix(in srgb, var(--al-bullish) 14%, var(--al-surface-card))",
              borderColor:
                "color-mix(in srgb, var(--al-bullish) 38%, transparent)",
              color: "var(--al-green-fg)",
            }}
          >
            Near target
          </span>
        </>
      ) : null}
    </span>
  );
}

function RealizedRBadge({
  realizedR,
  status,
  testId,
}: {
  realizedR: number;
  status: TradeJournalStatus;
  testId: string;
}) {
  const formatted = fmtSignedR(realizedR);
  const tooltip =
    status === "stopped"
      ? `Realized outcome: ${formatted} (hard stop honored)`
      : `Realized outcome: ${formatted} (target reached)`;

  return (
    <span
      data-testid={testId}
      title={tooltip}
      aria-label={`Realized ${formatted}`}
      className="inline-flex max-w-full shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold leading-tight tabular-nums"
      style={livePnlPillStyle(realizedR)}
    >
      {formatted}
    </span>
  );
}

function JournalArmStopButton({
  entry,
  isArmed,
  testId,
  onArm,
}: {
  entry: TradeJournalEntry;
  isArmed: boolean;
  testId: string;
  onArm: () => void;
}) {
  const directionLabel = isShortStopEntry(entry) ? "above" : "below";
  const formattedStop = fmtPrice(entry.stopPrice, entry.currencyPrefix);

  return (
    <button
      type="button"
      data-testid={testId}
      data-armed={isArmed ? "true" : "false"}
      aria-pressed={isArmed}
      onClick={onArm}
      title={
        isArmed
          ? `Hard stop alert armed at ${formattedStop} (${directionLabel})`
          : `Arm hard stop alert at ${formattedStop} (${directionLabel})`
      }
      className="al-chip-btn h-7 max-w-full shrink-0 whitespace-nowrap px-2 py-0 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
      style={
        isArmed
          ? {
              borderColor: "var(--al-gold)",
              backgroundColor:
                "color-mix(in srgb, var(--al-gold) 12%, var(--al-surface-card))",
              color: "var(--al-gold)",
            }
          : undefined
      }
    >
      {isArmed ? (
        <>
          <BellRing className="size-3 shrink-0" aria-hidden="true" />
          <span>Stop Armed</span>
        </>
      ) : (
        <>
          <Bell className="size-3 shrink-0" aria-hidden="true" />
          <span>Arm Stop</span>
        </>
      )}
    </button>
  );
}

interface JournalStatusUndoState {
  entryId: string;
  ticker: string;
  fromStatus: TradeJournalStatus;
  toStatus: TradeJournalStatus;
}

function formatQuickHitLabel(entry: TradeJournalEntry): string {
  if (
    entry.plannedRr != null &&
    Number.isFinite(entry.plannedRr) &&
    entry.plannedRr > 0
  ) {
    return `Hit +${entry.plannedRr.toFixed(1)}R`;
  }
  return "Hit Target";
}

function JournalQuickLifecycleButtons({
  entry,
  variant,
  onQuickTransition,
}: {
  entry: TradeJournalEntry;
  variant: "desktop" | "mobile";
  onQuickTransition: (
    entry: TradeJournalEntry,
    nextStatus: TradeJournalStatus,
  ) => void;
}) {
  const prefix = variant === "mobile" ? "journal-mobile" : "journal";

  if (entry.status === "planned") {
    return (
      <div
        className={cn(
          "al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1",
          variant === "mobile" && "justify-end",
        )}
      >
        <button
          type="button"
          data-testid={`${prefix}-quick-open-${entry.id}`}
          onClick={() => onQuickTransition(entry, "open")}
          title={`Mark ${entry.ticker} filled and open`}
          style={{ color: "var(--al-gold)" }}
          className="al-chip-btn al-print-hide print:hidden h-6 max-w-full shrink-0 whitespace-nowrap border-[var(--al-gold)]/45 px-1.5 py-0 text-[10px] font-semibold hover:border-[var(--al-gold)] hover:bg-[var(--al-gold)]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
        >
          Fill → Open
        </button>
      </div>
    );
  }

  if (entry.status === "open") {
    const hitLabel = formatQuickHitLabel(entry);
    return (
      <div
        className={cn(
          "al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1",
          variant === "mobile" && "justify-end",
        )}
      >
        <button
          type="button"
          data-testid={`${prefix}-quick-hit-${entry.id}`}
          onClick={() => onQuickTransition(entry, "hit_target")}
          title={`Mark ${entry.ticker} as Hit Target`}
          style={{ color: "var(--al-green-fg)" }}
          className="al-chip-btn al-print-hide print:hidden h-6 max-w-full shrink-0 whitespace-nowrap px-1.5 py-0 text-[10px] font-semibold tabular-nums hover:border-[var(--al-bullish)]/45 hover:bg-[var(--al-green-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
        >
          {hitLabel}
        </button>
        <button
          type="button"
          data-testid={`${prefix}-quick-stop-${entry.id}`}
          onClick={() => onQuickTransition(entry, "stopped")}
          title={`Mark ${entry.ticker} as Stopped (-1R)`}
          style={{ color: "var(--al-red-fg)" }}
          className="al-chip-btn al-print-hide print:hidden h-6 max-w-full shrink-0 whitespace-nowrap px-1.5 py-0 text-[10px] font-semibold tabular-nums hover:border-[var(--al-bearish)]/45 hover:bg-[var(--al-red-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
        >
          Stopped -1R
        </button>
      </div>
    );
  }

  return null;
}

function JournalLessonInput({
  entryId,
  initialLesson,
  testId,
  ariaLabel,
  className,
}: {
  entryId: string;
  initialLesson: string;
  testId: string;
  ariaLabel: string;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const skipBlurRef = useRef(false);
  const value = draft ?? initialLesson;

  function commit(nextValue: string) {
    updateTradeJournalLesson(entryId, nextValue);
    setDraft(null);
  }

  return (
    <div
      className={cn(
        "flex min-w-0 max-w-full items-center gap-1.5",
        className,
      )}
    >
      <NotebookPen
        className="size-3 shrink-0 opacity-65"
        style={{ color: "var(--al-gold)" }}
        aria-hidden="true"
      />
      <input
        type="text"
        maxLength={240}
        data-testid={testId}
        aria-label={ariaLabel}
        value={value}
        placeholder="Add quick lesson (e.g. waited for 20d SMA pullback)..."
        onFocus={() => {
          skipBlurRef.current = false;
        }}
        onChange={(event) => {
          skipBlurRef.current = false;
          setDraft(event.target.value);
        }}
        onBlur={(event) => {
          if (skipBlurRef.current) {
            skipBlurRef.current = false;
            return;
          }
          if (draft !== null) {
            commit(event.currentTarget.value);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            skipBlurRef.current = true;
            commit(event.currentTarget.value);
            event.currentTarget.blur();
          } else if (event.key === "Escape") {
            event.preventDefault();
            skipBlurRef.current = true;
            setDraft(null);
            event.currentTarget.blur();
          }
        }}
        className="h-7 min-w-0 flex-1 rounded-lg border border-transparent bg-[var(--al-surface-card)]/60 px-2 text-[11px] text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]/75 transition-colors hover:border-[var(--al-outline)] focus:border-[var(--al-gold)]/55 focus:bg-[var(--al-surface-card)] focus:outline-none focus:ring-1 focus:ring-[var(--al-gold)]/35"
      />
    </div>
  );
}

const R_CURVE_VIEW_W = 360;
const R_CURVE_VIEW_H = 68;
const R_CURVE_PAD_X = 8;
const R_CURVE_PAD_Y = 8;

function JournalRCurveStrip({ summary }: { summary: JournalRCurveSummary }) {
  if (summary.closedCount < 2) return null;

  const plotW = R_CURVE_VIEW_W - R_CURVE_PAD_X * 2;
  const plotH = R_CURVE_VIEW_H - R_CURVE_PAD_Y * 2;
  const values = summary.points.map((pt) => pt.cumulativeR);
  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const isFlat = rawMax - rawMin < 1e-6;
  const yMin = isFlat ? rawMin - 1 : rawMin;
  const yMax = isFlat ? rawMax + 1 : rawMax;
  const ySpan = yMax - yMin;
  const xDenom = Math.max(1, summary.points.length - 1);

  const toX = (index: number) =>
    round2(R_CURVE_PAD_X + (index / xDenom) * plotW);
  const toY = (val: number) =>
    round2(R_CURVE_PAD_Y + ((yMax - val) / ySpan) * plotH);

  const zeroY = toY(0);
  const plottedPoints = summary.points.map((pt) => ({
    ...pt,
    x: toX(pt.index),
    y: toY(pt.cumulativeR),
  }));
  const polylinePoints = plottedPoints
    .map((pt) => `${pt.x.toFixed(2)},${pt.y.toFixed(2)}`)
    .join(" ");

  return (
    <div
      data-testid="journal-r-curve"
      className="al-print-block min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3.5 py-2.5"
    >
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="al-eyebrow">Cumulative R-Curve</span>
          <span
            data-testid="journal-r-curve-net"
            className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold leading-tight tabular-nums"
            style={livePnlPillStyle(summary.netR)}
          >
            {fmtSignedR2(summary.netR)}
          </span>
        </div>
        <div
          data-testid="journal-r-curve-meta"
          className="min-w-0 font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]"
        >
          {summary.closedCount} closed · Peak {fmtSignedR(summary.peakR)} · Max DD{" "}
          {fmtSignedR(summary.maxDrawdownR)}
        </div>
      </div>

      <svg
        role="img"
        aria-label="Cumulative realized R-multiple equity curve"
        viewBox={`0 0 ${R_CURVE_VIEW_W} ${R_CURVE_VIEW_H}`}
        className="mt-2 h-[68px] w-full overflow-visible"
      >
        <line
          x1={R_CURVE_PAD_X}
          y1={zeroY}
          x2={R_CURVE_VIEW_W - R_CURVE_PAD_X}
          y2={zeroY}
          stroke="var(--al-outline)"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <polyline
          points={polylinePoints}
          fill="none"
          stroke="var(--al-gold)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {plottedPoints.slice(1).map((pt) => (
          <circle
            key={`r-curve-node-${pt.index}-${pt.ticker}`}
            cx={pt.x}
            cy={pt.y}
            r="3.2"
            fill={
              pt.status === "hit_target"
                ? "var(--al-green-fg)"
                : "var(--al-red-fg)"
            }
            stroke="var(--al-surface-elevated)"
            strokeWidth="1.25"
          >
            <title>
              {`${pt.ticker}: ${fmtSignedR2(pt.deltaR)} (Cum ${fmtSignedR2(pt.cumulativeR)})`}
            </title>
          </circle>
        ))}
      </svg>
    </div>
  );
}

export function TradeJournalPanel() {
  const entries = useTradeJournal();
  const levelAlerts = useLevelAlerts();
  const [filter, setFilter] = useState<JournalFilter>("all");
  const [currencyFilter, setCurrencyFilter] =
    useState<JournalCurrencyFilter>("all");
  const [unifiedCurrency, setUnifiedCurrency] =
    useState<JournalUnifiedCurrency>("hkd");
  const [fxRate, setFxRate] = useState<number | null>(() =>
    readFreshJournalFxRate(),
  );
  const [livePricesByTicker, setLivePricesByTicker] = useState<
    ReadonlyMap<string, number>
  >(() => new Map());
  const [copiedBrief, setCopiedBrief] = useState(false);
  const copyBriefTimerRef = useRef<number | null>(null);
  const [undoState, setUndoState] = useState<JournalStatusUndoState | null>(
    null,
  );
  const undoTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyBriefTimerRef.current !== null) {
        window.clearTimeout(copyBriefTimerRef.current);
        copyBriefTimerRef.current = null;
      }
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
    };
  }, []);

  const openMarketsKey = useMemo(() => {
    let hasUs = false;
    let hasHk = false;
    for (const entry of entries) {
      if (entry.status !== "open") continue;
      if (isHkdEntry(entry)) {
        hasHk = true;
      } else {
        hasUs = true;
      }
    }
    if (hasUs && hasHk) return "us,hk";
    if (hasUs) return "us";
    if (hasHk) return "hk";
    return "";
  }, [entries]);

  // Lazily hydrate live quotes ONLY when at least one journal entry is Open.
  useEffect(() => {
    if (!openMarketsKey) return;
    if (typeof api.fetchMarketQuotes !== "function") return;
    const markets = openMarketsKey.split(",").filter(Boolean);
    if (markets.length === 0) return;

    let cancelled = false;
    Promise.allSettled(
      markets.map((market) =>
        Promise.resolve().then(() => api.fetchMarketQuotes(market)),
      ),
    ).then((results) => {
      if (cancelled) return;
      setLivePricesByTicker((prev) => {
        const next = new Map(prev);
        let updated = false;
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
              const key = row.ticker.trim().toUpperCase();
              if (next.get(key) !== row.price) {
                next.set(key, row.price);
                updated = true;
              }
            }
          }
        }
        return updated ? next : prev;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [openMarketsKey]);

  const currencyCounts = useMemo(() => {
    let usd = 0;
    let hkd = 0;
    for (const entry of entries) {
      if (isHkdEntry(entry)) {
        hkd += 1;
      } else {
        usd += 1;
      }
    }
    return { all: entries.length, usd, hkd };
  }, [entries]);

  const currencyScopedEntries = useMemo(
    () =>
      entries.filter((entry) => matchesCurrencyFilter(entry, currencyFilter)),
    [entries, currencyFilter],
  );

  const stats = useMemo(
    () => computeJournalDisciplineStats(currencyScopedEntries),
    [currencyScopedEntries],
  );

  const rCurve = useMemo(
    () => buildJournalCumulativeRSeries(currencyScopedEntries),
    [currencyScopedEntries],
  );

  const aggregatedOpenPnl = useMemo(
    () => computeAggregatedOpenPnl(currencyScopedEntries, livePricesByTicker),
    [currencyScopedEntries, livePricesByTicker],
  );

  const hasMixedOpenCurrencies =
    currencyFilter === "all" &&
    aggregatedOpenPnl.usdPnl != null &&
    aggregatedOpenPnl.hkdPnl != null;

  // Lazily fetch USD/HKD FX ONLY when Open entries exist in BOTH USD and HKD under "All".
  useEffect(() => {
    if (!hasMixedOpenCurrencies) return;
    const cached = readFreshJournalFxRate();
    if (cached != null) {
      if (fxRate === cached) return;
      let cancelled = false;
      void Promise.resolve(cached).then((rate) => {
        if (!cancelled) setFxRate(rate);
      });
      return () => {
        cancelled = true;
      };
    }
    if (
      !("fetchMarketFx" in api) ||
      typeof api.fetchMarketFx !== "function"
    ) {
      return;
    }

    let cancelled = false;
    let pending: unknown;
    try {
      pending = api.fetchMarketFx();
    } catch {
      return;
    }
    if (
      !pending ||
      typeof (pending as PromiseLike<api.MarketFxResponse>).then !== "function"
    ) {
      return;
    }

    void Promise.resolve(pending as PromiseLike<api.MarketFxResponse>)
      .then((res) => {
        if (
          cancelled ||
          !res ||
          typeof res.rate !== "number" ||
          !Number.isFinite(res.rate) ||
          res.rate <= 0
        ) {
          return;
        }
        journalFxCache = { rate: res.rate, fetchedAt: Date.now() };
        setFxRate(res.rate);
      })
      .catch(() => {
        /* non-blocking enhancement: omit unified FX strip if endpoint is unavailable */
      });

    return () => {
      cancelled = true;
    };
  }, [hasMixedOpenCurrencies, fxRate]);

  const unifiedCombinedPnl = useMemo(() => {
    if (
      !hasMixedOpenCurrencies ||
      fxRate == null ||
      !Number.isFinite(fxRate) ||
      fxRate <= 0 ||
      aggregatedOpenPnl.usdPnl == null ||
      aggregatedOpenPnl.hkdPnl == null
    ) {
      return null;
    }
    const raw =
      unifiedCurrency === "hkd"
        ? aggregatedOpenPnl.usdPnl * fxRate + aggregatedOpenPnl.hkdPnl
        : aggregatedOpenPnl.usdPnl + aggregatedOpenPnl.hkdPnl / fxRate;
    return round2(raw);
  }, [
    hasMixedOpenCurrencies,
    fxRate,
    aggregatedOpenPnl.usdPnl,
    aggregatedOpenPnl.hkdPnl,
    unifiedCurrency,
  ]);

  const counts = useMemo(() => {
    let active = 0;
    let closed = 0;
    let skipped = 0;
    let hitTarget = 0;
    for (const entry of currencyScopedEntries) {
      if (entry.status === "planned" || entry.status === "open") {
        active += 1;
      } else if (entry.status === "hit_target") {
        closed += 1;
        hitTarget += 1;
      } else if (entry.status === "stopped") {
        closed += 1;
      } else if (entry.status === "skipped") {
        skipped += 1;
      }
    }
    return {
      all: currencyScopedEntries.length,
      active,
      closed,
      skipped,
      hitTarget,
    };
  }, [currencyScopedEntries]);

  const visibleEntries = useMemo(
    () => currencyScopedEntries.filter((entry) => matchesFilter(entry, filter)),
    [currencyScopedEntries, filter],
  );

  function handleExportCsv() {
    if (currencyScopedEntries.length === 0) return;
    const csv = buildTradeJournalCsv(currencyScopedEntries);
    const stamp = new Date().toISOString().slice(0, 10);
    const scopeSuffix = currencyFilter === "all" ? "" : `-${currencyFilter}`;
    triggerCsvDownload(
      csv,
      `marketpulse-trade-journal${scopeSuffix}-${stamp}.csv`,
    );
  }

  async function handleCopyBrief() {
    if (visibleEntries.length === 0) return;
    const markdown = buildTradeJournalBriefMarkdown(visibleEntries, {
      currencyScopedEntries,
      currencyFilter,
      statusFilter: filter,
      livePricesByTicker,
    });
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
    setCopiedBrief(true);
    if (copyBriefTimerRef.current !== null) {
      window.clearTimeout(copyBriefTimerRef.current);
    }
    copyBriefTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedBrief(false);
      }
      copyBriefTimerRef.current = null;
    }, 2000);
  }

  function handlePrintJournal() {
    if (visibleEntries.length === 0) return;
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  function clearUndoBanner() {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoState(null);
  }

  function handleStatusChange(id: string, value: string) {
    if (undoState?.entryId === id) {
      clearUndoBanner();
    }
    updateTradeJournalStatus(id, value as TradeJournalStatus);
  }

  function handleQuickStatusTransition(
    entry: TradeJournalEntry,
    nextStatus: TradeJournalStatus,
  ) {
    if (entry.status === nextStatus) return;
    const fromStatus = entry.status;
    updateTradeJournalStatus(entry.id, nextStatus);
    setUndoState({
      entryId: entry.id,
      ticker: entry.ticker,
      fromStatus,
      toStatus: nextStatus,
    });
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setUndoState(null);
      }
      undoTimerRef.current = null;
    }, 5000);
  }

  function handleUndoStatusTransition() {
    if (!undoState) return;
    const { entryId, fromStatus } = undoState;
    clearUndoBanner();
    updateTradeJournalStatus(entryId, fromStatus);
  }

  function handleRemoveEntry(id: string) {
    if (undoState?.entryId === id) {
      clearUndoBanner();
    }
    removeTradeJournalEntry(id);
  }

  function handleClearJournal() {
    clearUndoBanner();
    clearTradeJournal();
  }

  function handleArmEntryStop(entry: TradeJournalEntry) {
    if (!canArmJournalStop(entry)) return;
    const sym = normalizeTicker(entry.ticker);
    const prefix =
      entry.currencyPrefix.trim() || (sym.endsWith(".HK") ? "HK$" : "$");

    if (isShortStopEntry(entry)) {
      upsertShortStopAlert({
        ticker: sym,
        currencyPrefix: prefix,
        stopPrice: entry.stopPrice,
        armedSpot: entry.entryPrice,
      });
      return;
    }

    const existingForTicker = levelAlerts.filter(
      (rule) => normalizeTicker(rule.ticker) === sym,
    );
    const existingEntry = existingForTicker.find(
      (rule) => rule.kind === "entry",
    );
    const existingTarget = existingForTicker.find(
      (rule) => rule.kind === "target",
    );
    armTickerPlanAlerts({
      ticker: sym,
      currencyPrefix: prefix,
      entryPrice: existingEntry?.price ?? 0,
      entryLabel: existingEntry?.label,
      stopPrice: entry.stopPrice,
      targetPrice: existingTarget?.price ?? 0,
      armedSpot: entry.entryPrice,
    });
  }

  const filterOptions: ReadonlyArray<{
    id: JournalFilter;
    label: string;
    count: number;
  }> = [
    { id: "all", label: "All", count: counts.all },
    { id: "active", label: "Active (Planned/Open)", count: counts.active },
    { id: "closed", label: "Closed", count: counts.closed },
    { id: "skipped", label: "Skipped", count: counts.skipped },
  ];

  const currencyOptions: ReadonlyArray<{
    id: JournalCurrencyFilter;
    label: string;
    count: number;
  }> = [
    { id: "all", label: "All", count: currencyCounts.all },
    { id: "usd", label: "USD ($)", count: currencyCounts.usd },
    { id: "hkd", label: "HKD (HK$)", count: currencyCounts.hkd },
  ];

  const currencyScopeLabel = CURRENCY_SCOPE_LABELS[currencyFilter];
  const statusFilterLabel = STATUS_FILTER_LABELS[filter];
  const printDateStamp = new Date().toISOString().slice(0, 10);
  const showCopiedBrief = copiedBrief && visibleEntries.length > 0;

  return (
    <section
      id="trade-journal"
      data-testid="trade-journal-panel"
      aria-label="Personal Trade Plan Journal"
      className="al-glass scroll-mt-24 min-w-0 max-w-full overflow-hidden p-5 sm:p-6 space-y-4"
    >
      {/* Print-Only Institutional Discipline Ledger Masthead (uses <section> so @media print preserves it) */}
      <section
        data-testid="journal-print-masthead"
        aria-label="Personal trade plan and discipline ledger print masthead"
        className="al-print-block hidden border-b-2 border-[var(--al-gold)] pb-3 mb-4 print:block"
      >
        <div
          aria-hidden="true"
          className="mb-2 h-[2px] w-full"
          style={{ backgroundColor: "var(--al-gold)" }}
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse · Personal Trade Plan &amp; Discipline Ledger
          </div>
          <span
            suppressHydrationWarning
            className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]"
          >
            {printDateStamp}
          </span>
        </div>
        <div className="mt-1.5 flex min-w-0 max-w-full flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Currency:
            </strong>{" "}
            {currencyScopeLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Status:
            </strong>{" "}
            {statusFilterLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Entries:
            </strong>{" "}
            {visibleEntries.length}{" "}
            {visibleEntries.length === 1 ? "plan" : "plans"}
            {currencyScopedEntries.length !== visibleEntries.length
              ? ` of ${currencyScopedEntries.length}`
              : ""}
          </span>
        </div>
      </section>

      {/* Header Toolbar */}
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <BookOpen
            className="mt-0.5 size-4 shrink-0"
            style={{ color: "var(--al-gold)" }}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="al-eyebrow">Trade discipline ledger</div>
            <h2 className="mt-0.5 text-base font-bold text-[var(--al-on-surface)]">
              Personal Trade Plan Journal
            </h2>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Track planned entries, live open P&amp;L, hard stops, R:R discipline, and post-trade lessons.
            </p>
          </div>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            data-testid="journal-copy-brief-btn"
            onClick={() => void handleCopyBrief()}
            disabled={visibleEntries.length === 0}
            title={`Copy ${currencyScopeLabel} trade discipline ledger as Markdown`}
            className={cn(
              "al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              visibleEntries.length === 0 && "cursor-not-allowed opacity-45",
            )}
            style={
              showCopiedBrief
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                  }
                : undefined
            }
          >
            {showCopiedBrief ? (
              <span>✓ Copied brief</span>
            ) : (
              <>
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copy Brief</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="journal-print-btn"
            onClick={handlePrintJournal}
            disabled={visibleEntries.length === 0}
            title="Print or save Personal Trade Plan & Discipline Ledger as PDF"
            className={cn(
              "al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
              visibleEntries.length === 0 && "cursor-not-allowed opacity-45",
            )}
          >
            <Printer className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Print / PDF</span>
          </button>
          <button
            type="button"
            data-testid="journal-export-csv-btn"
            onClick={handleExportCsv}
            disabled={currencyScopedEntries.length === 0}
            className={cn(
              "al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold",
              currencyScopedEntries.length === 0 &&
                "cursor-not-allowed opacity-45",
            )}
          >
            <Download className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            data-testid="journal-clear-btn"
            onClick={handleClearJournal}
            disabled={entries.length === 0}
            className={cn(
              "al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold",
              entries.length === 0 && "cursor-not-allowed opacity-45",
            )}
          >
            <Trash2 className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* 4-Tile Plan Discipline KPI Strip */}
      <div
        data-testid="journal-kpi-strip"
        className="grid min-w-0 grid-cols-2 gap-2.5 lg:grid-cols-4"
      >
        <div
          data-testid="journal-kpi-total"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3.5 py-3"
        >
          <div className="al-eyebrow truncate">Logged Plans</div>
          <div className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]">
            {stats.total}
          </div>
          <div
            className="mt-0.5 text-[11px] leading-snug tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {stats.openCount} active · {stats.closedCount} closed
          </div>
        </div>

        <div
          data-testid="journal-kpi-stop-pct"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3.5 py-3"
        >
          <div className="al-eyebrow truncate">Defined Stop %</div>
          <div className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]">
            {stats.withDefinedStopPct != null
              ? `${fmtPct(stats.withDefinedStopPct)}%`
              : "—"}
          </div>
          <div
            title={
              stats.avgRiskPct != null
                ? `Average ${fmtRiskPct(stats.avgRiskPct)}% account risk per trade`
                : "Hard-stop check"
            }
            className="mt-0.5 text-[11px] leading-snug tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {stats.avgRiskPct != null
              ? `Avg ${fmtRiskPct(stats.avgRiskPct)}% risk/trade`
              : "Hard-stop check"}
          </div>
        </div>

        <div
          data-testid="journal-kpi-avg-rr"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3.5 py-3"
        >
          <div className="al-eyebrow truncate">Avg Planned R:R</div>
          <div className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]">
            {stats.avgPlannedRr != null ? `${stats.avgPlannedRr.toFixed(1)}:1` : "—"}
          </div>
          <div
            title="Base target reward-to-risk asymmetry"
            className="mt-0.5 text-[11px] leading-snug"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Target asymmetry
          </div>
        </div>

        <div
          data-testid="journal-kpi-win-rate"
          className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3.5 py-3"
        >
          <div className="al-eyebrow truncate">Closed Win Rate</div>
          <div
            className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums"
            style={{
              color:
                stats.winRatePct == null
                  ? "var(--al-on-surface)"
                  : stats.winRatePct >= 50
                    ? "var(--al-green-fg)"
                    : "var(--al-red-fg)",
            }}
          >
            {stats.winRatePct != null ? `${fmtPct(stats.winRatePct)}%` : "—"}
          </div>
          <div
            className="mt-0.5 text-[11px] leading-snug tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {stats.closedCount > 0
              ? `${counts.hitTarget}/${stats.closedCount} hit target`
              : "Mark closed trades"}
          </div>
          {stats.expectancyR != null && stats.totalRealizedR != null ? (
            <div
              data-testid="journal-kpi-expectancy"
              title={`Realized Expectancy: ${fmtSignedR(stats.expectancyR)} avg per closed trade (${fmtSignedR(stats.totalRealizedR)} net)`}
              className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] font-semibold leading-snug tabular-nums"
              style={{ color: pnlValueColor(stats.expectancyR) }}
            >
              <span className="whitespace-nowrap">
                Exp {fmtSignedR(stats.expectancyR)}
              </span>{" "}
              <span aria-hidden="true" className="opacity-60">
                ·
              </span>{" "}
              <span className="whitespace-nowrap">
                {fmtSignedR(stats.totalRealizedR)} net
              </span>
            </div>
          ) : null}
        </div>

        {aggregatedOpenPnl.openWithQuoteCount > 0 ? (
          <div
            data-testid="journal-open-pnl-summary"
            className="col-span-2 flex min-w-0 max-w-full flex-col gap-1.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 px-3.5 py-2 text-xs lg:col-span-4"
          >
            <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono tabular-nums">
                <span
                  className="font-sans text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Open P&amp;L:
                </span>{" "}
                {aggregatedOpenPnl.usdPnl != null ? (
                  <span
                    data-testid="journal-open-pnl-usd"
                    className="font-bold"
                    style={{ color: pnlValueColor(aggregatedOpenPnl.usdPnl) }}
                  >
                    {fmtSignedMoney(aggregatedOpenPnl.usdPnl, "$")}
                  </span>
                ) : null}
                {aggregatedOpenPnl.usdPnl != null &&
                aggregatedOpenPnl.hkdPnl != null ? (
                  <>
                    {" "}
                    <span
                      aria-hidden="true"
                      className="opacity-60"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      ·
                    </span>{" "}
                  </>
                ) : null}
                {aggregatedOpenPnl.hkdPnl != null ? (
                  <span
                    data-testid="journal-open-pnl-hkd"
                    className="font-bold"
                    style={{ color: pnlValueColor(aggregatedOpenPnl.hkdPnl) }}
                  >
                    {fmtSignedMoney(aggregatedOpenPnl.hkdPnl, "HK$")}
                  </span>
                ) : null}
              </div>{" "}
              <span
                className="text-[11px] tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {aggregatedOpenPnl.openWithQuoteCount}{" "}
                {aggregatedOpenPnl.openWithQuoteCount === 1
                  ? "open trade"
                  : "open trades"}{" "}
                · live quotes
              </span>
            </div>

            {hasMixedOpenCurrencies &&
            unifiedCombinedPnl != null &&
            fxRate != null &&
            fxRate > 0 ? (
              <div
                data-testid="journal-unified-pnl"
                className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-[var(--al-outline)]/65 pt-1.5"
              >
                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono tabular-nums">
                  <span
                    className="font-sans text-[11px] font-semibold"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    Combined ≈
                  </span>{" "}
                  <span
                    data-testid="journal-unified-pnl-value"
                    className="font-bold"
                    style={{ color: pnlValueColor(unifiedCombinedPnl) }}
                  >
                    {fmtSignedMoney(
                      unifiedCombinedPnl,
                      unifiedCurrency === "hkd" ? "HK$" : "$",
                    )}
                  </span>{" "}
                  <span
                    className="text-[11px]"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    @ {fxRate.toFixed(2)} USD/HKD
                  </span>
                </div>

                <button
                  type="button"
                  data-testid="journal-unified-currency-toggle"
                  aria-pressed={unifiedCurrency === "usd"}
                  onClick={() =>
                    setUnifiedCurrency((prev) =>
                      prev === "hkd" ? "usd" : "hkd",
                    )
                  }
                  title={
                    unifiedCurrency === "hkd"
                      ? "Switch combined open P&L equivalent to USD ($)"
                      : "Switch combined open P&L equivalent to HKD (HK$)"
                  }
                  className="al-chip-btn h-6 max-w-full shrink-0 whitespace-nowrap px-2.5 py-0 font-mono text-[10px] font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  style={{
                    borderColor:
                      "color-mix(in srgb, var(--al-gold) 42%, var(--al-outline))",
                    color: "var(--al-on-surface)",
                  }}
                >
                  {unifiedCurrency === "hkd" ? "HK$ Equiv" : "US$ Equiv"}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Institutional Inline SVG Cumulative Realized R-Multiple Equity Curve */}
      {rCurve.closedCount >= 2 ? <JournalRCurveStrip summary={rCurve} /> : null}

      {/* Filter Toolbar: Status Tabs + Currency Scope Segmented Toggle */}
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Filter trade journal"
          className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
        >
          {filterOptions.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`journal-filter-${opt.id}`}
                aria-pressed={active}
                data-active={active ? "true" : "false"}
                onClick={() => setFilter(opt.id)}
                className="al-chip-btn px-3 py-1 text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                <span>{opt.label}</span>
                <span className="font-mono text-[11px] opacity-75">
                  {opt.count}
                </span>
              </button>
            );
          })}
        </div>

        <div
          data-testid="journal-currency-filter"
          role="group"
          aria-label="Filter trade journal by currency"
          className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-0.5 sm:rounded-full"
        >
          {currencyOptions.map((opt) => {
            const active = currencyFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`journal-currency-${opt.id}`}
                aria-pressed={active}
                data-active={active ? "true" : "false"}
                onClick={() => setCurrencyFilter(opt.id)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs tabular-nums transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                  active
                    ? "font-bold"
                    : "border-transparent font-semibold text-[var(--al-on-surface-muted)] hover:text-[var(--al-on-surface)]",
                )}
                style={
                  active
                    ? {
                        color: "var(--al-gold)",
                        borderColor:
                          "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                        background:
                          "color-mix(in srgb, var(--al-gold) 12%, var(--al-surface-card))",
                      }
                    : undefined
                }
              >
                <span>{opt.label}</span>
                {entries.length > 0 ? (
                  <>
                    {" "}
                    <span className="font-mono text-[11px] opacity-75">
                      {opt.count}
                    </span>
                  </>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* 5-Second Calm Inline Undo Banner */}
      {undoState ? (
        <div
          data-testid="journal-undo-banner"
          role="status"
          aria-live="polite"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
          style={{
            borderColor:
              "color-mix(in srgb, var(--al-gold) 42%, var(--al-outline))",
            backgroundColor:
              "color-mix(in srgb, var(--al-gold) 8%, var(--al-surface-elevated))",
          }}
        >
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[var(--al-on-surface)]">
            <span>
              Updated{" "}
              <strong className="font-mono font-bold">
                {undoState.ticker}
              </strong>
              :{" "}
              <span style={{ color: "var(--al-on-surface-muted)" }}>
                {STATUS_DISPLAY_LABELS[undoState.fromStatus]}
              </span>{" "}
              →{" "}
              <strong className="font-semibold">
                {STATUS_DISPLAY_LABELS[undoState.toStatus]}
              </strong>
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-testid="journal-undo-btn"
              onClick={handleUndoStatusTransition}
              style={{
                borderColor:
                  "color-mix(in srgb, var(--al-gold) 48%, var(--al-outline))",
                color: "var(--al-gold)",
              }}
              className="al-chip-btn h-6 whitespace-nowrap px-2.5 py-0 text-[11px] font-bold hover:bg-[var(--al-gold)]/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              data-testid="journal-undo-dismiss-btn"
              aria-label="Dismiss status update notice"
              onClick={clearUndoBanner}
              className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-outline)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Empty State vs Ledger */}
      {entries.length === 0 ? (
        <div
          data-testid="journal-empty-state"
          className="flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed p-4 sm:flex-row sm:items-center"
          style={{ borderColor: "var(--al-outline)" }}
        >
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold text-[var(--al-on-surface)]">
              No trade plans logged yet
            </p>
            <p
              className="text-xs"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Size a setup on /tickers and click Log to Journal to track stops, R:R, and outcomes.
            </p>
          </div>
          <Link
            href="/tickers"
            className="al-gold-gradient inline-flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
            style={{ color: "var(--al-gold-on)" }}
          >
            <Compass className="size-3.5" aria-hidden="true" />
            Open Trade Sizer →
          </Link>
        </div>
      ) : currencyScopedEntries.length === 0 ? (
        <div
          data-testid="journal-currency-empty"
          className="flex min-w-0 flex-wrap items-center justify-between gap-2.5 rounded-xl border border-dashed px-4 py-3.5 text-xs"
          style={{
            borderColor: "var(--al-outline)",
            color: "var(--al-on-surface-muted)",
          }}
        >
          <span className="min-w-0">
            No {currencyFilter === "hkd" ? "HKD (HK$)" : "USD ($)"} trade plans
            logged yet ({entries.length}{" "}
            {entries.length === 1 ? "plan" : "plans"} in{" "}
            {currencyFilter === "hkd" ? "USD ($)" : "HKD (HK$)"}).
          </span>
          <button
            type="button"
            data-testid="journal-reset-currency-btn"
            onClick={() => setCurrencyFilter("all")}
            className="al-chip-btn shrink-0 px-3 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            style={{
              borderColor:
                "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
              color: "var(--al-gold)",
            }}
          >
            Show All Currencies
          </button>
        </div>
      ) : visibleEntries.length === 0 ? (
        <div
          data-testid="journal-filter-empty"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed px-4 py-3 text-xs"
          style={{
            borderColor: "var(--al-outline)",
            color: "var(--al-on-surface-muted)",
          }}
        >
          <span>No plans match this filter yet.</span>
          <button
            type="button"
            onClick={() => setFilter("all")}
            className="font-semibold hover:underline"
            style={{ color: "var(--al-gold)" }}
          >
            Show all ({currencyScopedEntries.length})
          </button>
        </div>
      ) : (
        <>
          {/* Mobile Stacked Cards (< md, 0px overflow at 390x844) */}
          <div
            data-testid="journal-mobile-cards"
            className="space-y-2.5 md:hidden"
          >
            {visibleEntries.map((entry) => {
              const livePrice = livePricesByTicker.get(entry.ticker);
              const livePnl = computeOpenUnrealizedPnl(entry, livePrice);
              const realizedR = computeEntryRealizedR(entry);
              const showArmStop = canArmJournalStop(entry);
              const stopArmed = showArmStop
                ? isEntryStopArmed(entry, levelAlerts)
                : false;

              return (
                <article
                  key={entry.id}
                  data-testid={`journal-mobile-card-${entry.id}`}
                  className="min-w-0 max-w-full overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/90 p-3.5 space-y-2.5"
                >
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <Link
                        href={`/tickers?ticker=${encodeURIComponent(entry.ticker)}#trade-discipline-planner`}
                        className="inline-flex items-center gap-1 font-mono text-sm font-bold tracking-tight text-[var(--al-on-surface)] hover:underline"
                      >
                        <span>{entry.ticker}</span>
                        <ArrowUpRight
                          className="size-3.5 shrink-0"
                          style={{ color: "var(--al-gold)" }}
                          aria-hidden="true"
                        />
                      </Link>
                      <Pill
                        variant={entry.direction === "LONG" ? "green" : "red"}
                        className="text-[10px]"
                      >
                        {entry.direction}
                      </Pill>
                      <Pill
                        variant={stancePillVariant(entry.stance)}
                        className="text-[10px]"
                      >
                        {entry.stance}
                      </Pill>
                      <span
                        className="text-[11px] tabular-nums"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        {fmtLoggedDate(entry.createdAt)}
                      </span>
                    </div>
                    <button
                      type="button"
                      data-testid={`journal-mobile-remove-btn-${entry.id}`}
                      aria-label={`Remove ${entry.ticker} plan`}
                      onClick={() => handleRemoveEntry(entry.id)}
                      className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-outline)] hover:text-[var(--al-on-surface)]"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 font-mono text-xs tabular-nums">
                    <span className="font-semibold text-[var(--al-on-surface)]">
                      {formatSizeLabel(entry)} ·{" "}
                      {fmtCash(entry.notional, entry.currencyPrefix)}
                    </span>
                    <span
                      className="font-bold"
                      style={{ color: "var(--al-red-fg)" }}
                    >
                      -{fmtCash(entry.riskAmount, entry.currencyPrefix)} ·{" "}
                      {fmtRiskPct(entry.riskPct)}%
                    </span>
                  </div>

                  {livePnl && livePrice != null ? (
                    <div className="flex min-w-0 max-w-full flex-wrap items-center">
                      <LivePnlBadge
                        entry={entry}
                        livePrice={livePrice}
                        livePnl={livePnl}
                        testId={`journal-mobile-live-pnl-${entry.ticker}`}
                      />
                    </div>
                  ) : realizedR != null ? (
                    <div className="flex min-w-0 max-w-full flex-wrap items-center">
                      <RealizedRBadge
                        realizedR={realizedR}
                        status={entry.status}
                        testId={`journal-mobile-realized-r-${entry.id}`}
                      />
                    </div>
                  ) : null}

                  <div className="grid min-w-0 grid-cols-3 gap-1.5 rounded-lg border border-[var(--al-outline)]/75 bg-[var(--al-surface-card)]/70 px-2.5 py-2 font-mono text-[11px] tabular-nums">
                    <div className="min-w-0">
                      <div
                        className="text-[10px] uppercase"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        Entry
                      </div>
                      <div className="truncate font-bold text-[var(--al-on-surface)]">
                        {fmtPrice(entry.entryPrice, entry.currencyPrefix)}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div
                        className="text-[10px] uppercase"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        Stop
                      </div>
                      <div
                        className="truncate font-bold"
                        style={{ color: "var(--al-red-fg)" }}
                      >
                        {fmtPrice(entry.stopPrice, entry.currencyPrefix)}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div
                        className="text-[10px] uppercase"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        Target
                      </div>
                      <div
                        className="truncate font-bold"
                        style={{ color: "var(--al-green-fg)" }}
                      >
                        {entry.targetPrice != null
                          ? fmtPrice(entry.targetPrice, entry.currencyPrefix)
                          : "—"}
                      </div>
                    </div>
                  </div>

                  {entry.note ? (
                    <p
                      title={entry.note}
                      className="min-w-0 truncate text-[11px]"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {entry.note}
                    </p>
                  ) : null}

                  <JournalLessonInput
                    entryId={entry.id}
                    initialLesson={entry.lesson ?? ""}
                    testId={`journal-mobile-lesson-input-${entry.id}`}
                    ariaLabel={`Mobile post-trade lesson for ${entry.ticker}`}
                  />

                  <div className="flex min-w-0 max-w-full flex-col gap-1.5 pt-0.5">
                    <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
                        {entry.plannedRr != null
                          ? `Planned ${entry.plannedRr.toFixed(1)}:1 R`
                          : "Planned R:R —"}
                      </span>
                      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5">
                        {showArmStop ? (
                          <JournalArmStopButton
                            entry={entry}
                            isArmed={stopArmed}
                            testId={`journal-mobile-arm-stop-btn-${entry.id}`}
                            onArm={() => handleArmEntryStop(entry)}
                          />
                        ) : null}
                        <select
                          data-testid={`journal-mobile-status-select-${entry.id}`}
                          aria-label={`Mobile status for ${entry.ticker}`}
                          value={entry.status}
                          onChange={(event) =>
                            handleStatusChange(entry.id, event.target.value)
                          }
                          style={statusSelectStyle(entry.status)}
                          className="h-7 cursor-pointer rounded-full border px-2.5 text-[11px] font-bold focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/40"
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <JournalQuickLifecycleButtons
                      entry={entry}
                      variant="mobile"
                      onQuickTransition={handleQuickStatusTransition}
                    />
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Institutional Table (>= md) */}
          <div
            data-testid="journal-desktop-table"
            className="hidden overflow-x-auto rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/85 md:block"
          >
            <table className="w-full min-w-0 border-collapse text-left text-xs">
              <thead>
                <tr
                  className="border-b text-[11px] uppercase tracking-wider"
                  style={{
                    borderColor: "var(--al-outline)",
                    color: "var(--al-on-surface-muted)",
                  }}
                >
                  <th className="px-3 py-2.5 font-semibold">Ticker</th>
                  <th className="px-2.5 py-2.5 font-semibold">Setup &amp; Lesson</th>
                  <th className="px-2.5 py-2.5 font-semibold">Levels</th>
                  <th className="px-2.5 py-2.5 font-semibold">Risk / P&amp;L</th>
                  <th className="px-2.5 py-2.5 font-semibold">Status</th>
                  <th className="px-2 py-2.5 text-right font-semibold">
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody
                className="divide-y"
                style={{ borderColor: "var(--al-outline)" }}
              >
                {visibleEntries.map((entry) => {
                  const livePrice = livePricesByTicker.get(entry.ticker);
                  const livePnl = computeOpenUnrealizedPnl(entry, livePrice);
                  const realizedR = computeEntryRealizedR(entry);
                  const showArmStop = canArmJournalStop(entry);
                  const stopArmed = showArmStop
                    ? isEntryStopArmed(entry, levelAlerts)
                    : false;

                  return (
                    <tr
                      key={entry.id}
                      data-testid={`journal-row-${entry.id}`}
                      className="align-middle transition-colors hover:bg-[var(--al-surface-card)]/55"
                    >
                      {/* Ticker */}
                      <td className="px-3 py-3">
                        <div className="flex flex-col gap-1">
                          <Link
                            href={`/tickers?ticker=${encodeURIComponent(entry.ticker)}#trade-discipline-planner`}
                            className="group inline-flex w-fit items-center gap-1 font-mono text-xs font-bold tracking-tight text-[var(--al-on-surface)] hover:underline"
                          >
                            <span>{entry.ticker}</span>
                            <ArrowUpRight
                              className="size-3 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                              style={{ color: "var(--al-gold)" }}
                              aria-hidden="true"
                            />
                          </Link>
                          <div className="flex flex-wrap items-center gap-1">
                            <Pill
                              variant={stancePillVariant(entry.stance)}
                              className="text-[10px]"
                            >
                              {entry.stance}
                            </Pill>
                            <span
                              className="text-[10px] tabular-nums"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              {fmtLoggedDate(entry.createdAt)}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Setup & Lesson */}
                      <td className="px-2.5 py-3">
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <div className="flex flex-wrap items-center gap-1 font-mono font-semibold tabular-nums text-[var(--al-on-surface)]">
                            <Pill
                              variant={entry.direction === "LONG" ? "green" : "red"}
                              className="text-[10px]"
                            >
                              {entry.direction}
                            </Pill>
                            <span>{formatSizeLabel(entry)}</span>
                          </div>
                          <div
                            className="font-mono text-[11px] tabular-nums"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            {fmtCash(entry.notional, entry.currencyPrefix)}
                          </div>
                          {entry.note ? (
                            <div
                              title={entry.note}
                              className="max-w-[210px] truncate text-[11px]"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              {entry.note}
                            </div>
                          ) : null}
                          <JournalLessonInput
                            entryId={entry.id}
                            initialLesson={entry.lesson ?? ""}
                            testId={`journal-lesson-input-${entry.id}`}
                            ariaLabel={`Post-trade lesson for ${entry.ticker}`}
                            className="mt-1 w-full min-w-[140px] max-w-[210px]"
                          />
                        </div>
                      </td>

                      {/* Levels */}
                      <td className="px-2.5 py-3 font-mono tabular-nums">
                        <div className="flex flex-col gap-0.5">
                          <div className="text-[11px] text-[var(--al-on-surface)]">
                            <span style={{ color: "var(--al-on-surface-muted)" }}>
                              E{" "}
                            </span>
                            <span className="font-bold">
                              {fmtPrice(entry.entryPrice, entry.currencyPrefix)}
                            </span>
                            <span style={{ color: "var(--al-on-surface-muted)" }}>
                              {" · "}S{" "}
                            </span>
                            <span
                              className="font-bold"
                              style={{ color: "var(--al-red-fg)" }}
                            >
                              {fmtPrice(entry.stopPrice, entry.currencyPrefix)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1 text-[11px]">
                            <span style={{ color: "var(--al-on-surface-muted)" }}>
                              T{" "}
                            </span>
                            <span
                              className="font-bold"
                              style={{ color: "var(--al-green-fg)" }}
                            >
                              {entry.targetPrice != null
                                ? fmtPrice(entry.targetPrice, entry.currencyPrefix)
                                : "—"}
                            </span>
                            {entry.plannedRr != null ? (
                              <Pill variant="gold" className="text-[10px]">
                                {entry.plannedRr.toFixed(1)}:1 R
                              </Pill>
                            ) : null}
                          </div>
                        </div>
                      </td>

                      {/* Risk / Live Unrealized P&L */}
                      <td className="px-2.5 py-3 font-mono font-bold tabular-nums">
                        <div className="flex min-w-0 max-w-full flex-col items-start gap-1">
                          <span style={{ color: "var(--al-red-fg)" }}>
                            -{fmtCash(entry.riskAmount, entry.currencyPrefix)} ·{" "}
                            {fmtRiskPct(entry.riskPct)}%
                          </span>
                          {livePnl && livePrice != null ? (
                            <LivePnlBadge
                              entry={entry}
                              livePrice={livePrice}
                              livePnl={livePnl}
                              testId={`journal-live-pnl-${entry.ticker}`}
                            />
                          ) : realizedR != null ? (
                            <RealizedRBadge
                              realizedR={realizedR}
                              status={entry.status}
                              testId={`journal-realized-r-${entry.id}`}
                            />
                          ) : null}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="px-2.5 py-3">
                        <div className="flex min-w-0 max-w-full flex-col items-start gap-1">
                          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
                            <select
                              data-testid={`journal-status-select-${entry.id}`}
                              aria-label={`Status for ${entry.ticker}`}
                              value={entry.status}
                              onChange={(event) =>
                                handleStatusChange(entry.id, event.target.value)
                              }
                              style={statusSelectStyle(entry.status)}
                              className="h-7 cursor-pointer rounded-full border px-2 text-[11px] font-bold focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/40"
                            >
                              {STATUS_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            {showArmStop ? (
                              <JournalArmStopButton
                                entry={entry}
                                isArmed={stopArmed}
                                testId={`journal-arm-stop-btn-${entry.id}`}
                                onArm={() => handleArmEntryStop(entry)}
                              />
                            ) : null}
                          </div>
                          <JournalQuickLifecycleButtons
                            entry={entry}
                            variant="desktop"
                            onQuickTransition={handleQuickStatusTransition}
                          />
                        </div>
                      </td>

                      {/* Remove */}
                      <td className="px-2 py-3 text-right">
                        <button
                          type="button"
                          data-testid={`journal-remove-btn-${entry.id}`}
                          aria-label={`Remove ${entry.ticker} journal entry`}
                          onClick={() => handleRemoveEntry(entry.id)}
                          className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full border border-transparent text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-outline)] hover:text-[var(--al-on-surface)]"
                        >
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
