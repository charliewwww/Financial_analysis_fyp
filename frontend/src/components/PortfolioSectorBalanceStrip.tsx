"use client";

import Link from "next/link";
import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  Layers,
  NotebookPen,
  ShieldCheck,
  X,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  DEFAULT_USD_HKD_FX,
  normalizePortfolioTicker,
  type PortfolioCurrency,
} from "@/lib/portfolio-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  sanitizeTickerNoteText,
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";

export const SINGLE_SECTOR_CONCENTRATION_PCT = 50;
export const TECH_CLUSTER_CONCENTRATION_PCT = 65;

export const SECTOR_CAP_PRESETS = [40, 50, 60] as const;
export type SectorCapPreset = (typeof SECTOR_CAP_PRESETS)[number];
export type SectorLegendSortMode = "weight" | "count" | "alpha";

const SECTOR_LEGEND_SORT_OPTIONS: ReadonlyArray<{
  mode: SectorLegendSortMode;
  label: string;
  testId: string;
}> = [
  { mode: "weight", label: "Weight", testId: "sector-sort-weight" },
  { mode: "count", label: "Holdings", testId: "sector-sort-count" },
  { mode: "alpha", label: "A–Z", testId: "sector-sort-alpha" },
];

export type PortfolioSectorName =
  | "Semiconductors & AI Hardware"
  | "Software & Cloud"
  | "China Internet & Platform"
  | "Financials & Insurance"
  | "Healthcare & Biotech"
  | "Consumer, Auto & EV"
  | "Energy, Telecom & Utilities"
  | "Other / Multi-Sector";

export const TECH_CLUSTER_SECTORS: readonly PortfolioSectorName[] = [
  "Semiconductors & AI Hardware",
  "Software & Cloud",
  "China Internet & Platform",
] as const;

const TECH_CLUSTER_SET = new Set<PortfolioSectorName>(TECH_CLUSTER_SECTORS);

interface SectorMeta {
  slug: string;
  color: string;
  isTechCluster: boolean;
}

const SECTOR_META: Readonly<Record<PortfolioSectorName, SectorMeta>> = {
  "Semiconductors & AI Hardware": {
    slug: "semiconductors-ai-hardware",
    color: "#d4af37", // Brushed gold
    isTechCluster: true,
  },
  "Software & Cloud": {
    slug: "software-cloud",
    color: "#4a89c8", // Calm slate-blue
    isTechCluster: true,
  },
  "China Internet & Platform": {
    slug: "china-internet-platform",
    color: "#8b6fc4", // Editorial violet
    isTechCluster: true,
  },
  "Financials & Insurance": {
    slug: "financials-insurance",
    color: "#2f9e73", // Calm editorial emerald
    isTechCluster: false,
  },
  "Healthcare & Biotech": {
    slug: "healthcare-biotech",
    color: "#1f9d9b", // Deep editorial teal
    isTechCluster: false,
  },
  "Consumer, Auto & EV": {
    slug: "consumer-auto-ev",
    color: "#c67f43", // Burnished bronze
    isTechCluster: false,
  },
  "Energy, Telecom & Utilities": {
    slug: "energy-telecom-utilities",
    color: "#5b7a9d", // Steel slate
    isTechCluster: false,
  },
  "Other / Multi-Sector": {
    slug: "other-multi-sector",
    color: "#64748b", // Muted slate
    isTechCluster: false,
  },
};

const TICKER_SECTOR_MAP: Readonly<Record<string, PortfolioSectorName>> = {
  // Semiconductors & AI Hardware
  NVDA: "Semiconductors & AI Hardware",
  AVGO: "Semiconductors & AI Hardware",
  AMD: "Semiconductors & AI Hardware",
  TSM: "Semiconductors & AI Hardware",
  ASML: "Semiconductors & AI Hardware",
  MU: "Semiconductors & AI Hardware",
  QCOM: "Semiconductors & AI Hardware",
  INTC: "Semiconductors & AI Hardware",
  SMCI: "Semiconductors & AI Hardware",
  ARM: "Semiconductors & AI Hardware",
  "0981.HK": "Semiconductors & AI Hardware",
  "1347.HK": "Semiconductors & AI Hardware",

  // Software & Cloud
  MSFT: "Software & Cloud",
  AAPL: "Software & Cloud",
  GOOGL: "Software & Cloud",
  GOOG: "Software & Cloud",
  META: "Software & Cloud",
  AMZN: "Software & Cloud",
  CRM: "Software & Cloud",
  ORCL: "Software & Cloud",
  PLTR: "Software & Cloud",
  NOW: "Software & Cloud",
  ADBE: "Software & Cloud",
  SNOW: "Software & Cloud",
  "1024.HK": "Software & Cloud",
  "3690.HK": "Software & Cloud",

  // China Internet & Platform
  "0700.HK": "China Internet & Platform",
  "9988.HK": "China Internet & Platform",
  "9618.HK": "China Internet & Platform",
  "9888.HK": "China Internet & Platform",
  "9999.HK": "China Internet & Platform",
  "1810.HK": "China Internet & Platform",
  BABA: "China Internet & Platform",
  PDD: "China Internet & Platform",
  JD: "China Internet & Platform",
  BIDU: "China Internet & Platform",

  // Financials & Insurance
  "1299.HK": "Financials & Insurance",
  "0005.HK": "Financials & Insurance",
  "0388.HK": "Financials & Insurance",
  "2318.HK": "Financials & Insurance",
  "0939.HK": "Financials & Insurance",
  "1398.HK": "Financials & Insurance",
  JPM: "Financials & Insurance",
  BAC: "Financials & Insurance",
  GS: "Financials & Insurance",
  MS: "Financials & Insurance",
  V: "Financials & Insurance",
  MA: "Financials & Insurance",
  "BRK.B": "Financials & Insurance",
  "BRK-B": "Financials & Insurance",

  // Healthcare & Biotech
  LLY: "Healthcare & Biotech",
  UNH: "Healthcare & Biotech",
  JNJ: "Healthcare & Biotech",
  NVO: "Healthcare & Biotech",
  ABBV: "Healthcare & Biotech",
  MRK: "Healthcare & Biotech",
  PFE: "Healthcare & Biotech",
  "2269.HK": "Healthcare & Biotech",
  "6160.HK": "Healthcare & Biotech",

  // Consumer, Auto & EV
  TSLA: "Consumer, Auto & EV",
  "1211.HK": "Consumer, Auto & EV",
  "9868.HK": "Consumer, Auto & EV",
  "2015.HK": "Consumer, Auto & EV",
  NKE: "Consumer, Auto & EV",
  COST: "Consumer, Auto & EV",
  WMT: "Consumer, Auto & EV",
  MCD: "Consumer, Auto & EV",
  "9633.HK": "Consumer, Auto & EV",

  // Energy, Telecom & Utilities
  XOM: "Energy, Telecom & Utilities",
  CVX: "Energy, Telecom & Utilities",
  "0941.HK": "Energy, Telecom & Utilities",
  "0883.HK": "Energy, Telecom & Utilities",
  "0857.HK": "Energy, Telecom & Utilities",
  "0002.HK": "Energy, Telecom & Utilities",
  "0003.HK": "Energy, Telecom & Utilities",
};

export interface PortfolioSectorBalanceRowInput {
  ticker: string;
  currency?: PortfolioCurrency;
  marketValueUsd?: number;
  marketValueHkd?: number;
  marketValue?: number;
  shares?: number;
  spotPrice?: number;
}

export interface SectorHoldingBreakdown {
  ticker: string;
  valueDisplay: number;
  weightPct: number;
}

export interface SectorHoldingDetail {
  ticker: string;
  valueDisplay: number;
  weightOfInvestedPct: number;
}

export interface PortfolioSectorBucket {
  sector: PortfolioSectorName;
  slug: string;
  color: string;
  isTechCluster: boolean;
  valueDisplay: number;
  ratioPct: number;
  weightPct: number;
  tickers: string[];
  holdings: SectorHoldingBreakdown[];
  holdingDetails: SectorHoldingDetail[];
  holdingCount: number;
}

export type PortfolioSectorSlice = PortfolioSectorBucket;

export interface PortfolioSectorBalanceSummary {
  sectors: PortfolioSectorBucket[];
  topSector: PortfolioSectorBucket | null;
  totalInvestedDisplay: number;
  displayCurrency: PortfolioCurrency;
  fxRate: number;
  sectorCount: number;
  holdingCount: number;
  techClusterValueDisplay: number;
  techClusterRatioPct: number;
  techClusterPct: number;
  techClusterTickers: string[];
  hasSingleSectorConcentration: boolean;
  hasTechClusterConcentration: boolean;
  hasSectorConcentration: boolean;
}

export type PortfolioSectorSummary = PortfolioSectorBalanceSummary;

export type SectorDiversificationTier =
  | "diversified"
  | "moderate"
  | "concentrated";

export type SectorDiversificationLabel =
  | "Well Diversified"
  | "Moderate Spread"
  | "Concentrated";

export interface SectorDiversificationScore {
  hhi: number;
  effectiveSectors: number;
  tier: SectorDiversificationTier;
  label: SectorDiversificationLabel;
}

export interface BuildSectorBalanceMarkdownOptions {
  hideMoney?: boolean;
  now?: Date;
}

export interface PortfolioSectorBalanceStripProps {
  rows: readonly PortfolioSectorBalanceRowInput[];
  displayCurrency: PortfolioCurrency;
  fxRate: number;
}

const MASKED_MONEY = "••••";
const MARKDOWN_HIDDEN_MONEY = "[Hidden]";

function isPositiveFinite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 10) / 10;
  return rounded === 0 ? 0 : rounded;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function round3(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 1000) / 1000;
  return rounded === 0 ? 0 : rounded;
}

/**
 * Computes the Herfindahl-Hirschman Index (HHI = Σ (w_i / 100)²) and Effective
 * Independent Sectors (1 / HHI) across sector slices. Positive weights are
 * normalized to sum to 100% so rounding drift never distorts diversification math.
 */
export function computeSectorDiversificationScore(
  sectors: readonly Pick<PortfolioSectorSlice, "weightPct">[],
): SectorDiversificationScore {
  const positiveWeights: number[] = [];
  let totalWeight = 0;

  for (const slice of sectors) {
    if (!slice || !isPositiveFinite(slice.weightPct)) continue;
    positiveWeights.push(slice.weightPct);
    totalWeight += slice.weightPct;
  }

  if (positiveWeights.length === 0 || totalWeight <= 0) {
    return {
      hhi: 0,
      effectiveSectors: 0,
      tier: "concentrated",
      label: "Concentrated",
    };
  }

  let rawHhi = 0;
  for (const weight of positiveWeights) {
    const share = weight / totalWeight;
    rawHhi += share * share;
  }

  const hhi = round3(rawHhi);
  const effectiveSectors = rawHhi > 0 ? round1(1 / rawHhi) : 0;

  if (effectiveSectors >= 3.0) {
    return {
      hhi,
      effectiveSectors,
      tier: "diversified",
      label: "Well Diversified",
    };
  }
  if (effectiveSectors >= 1.8) {
    return {
      hhi,
      effectiveSectors,
      tier: "moderate",
      label: "Moderate Spread",
    };
  }
  return {
    hhi,
    effectiveSectors,
    tier: "concentrated",
    label: "Concentrated",
  };
}

function fmtWholeMoney(value: number, prefix: string): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  return `${prefix}${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

function formatIsoDate(now?: Date): string {
  const safeDate =
    now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  return safeDate.toISOString().slice(0, 10);
}

function escapeMarkdownCell(text: string): string {
  return text.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
}

/**
 * Pure Markdown exporter for the full portfolio sector allocation table,
 * Tech / AI & Internet cluster summary, Effective Independent Sectors (HHI),
 * and top holdings per sector. When `options?.hideMoney` is true, all dollar
 * amounts are replaced with `[Hidden]` so zero raw dollar figures leak.
 */
export function buildSectorBalanceMarkdown(
  summary: PortfolioSectorSummary,
  currencyPrefix: string,
  optionsOrNow?: Date | BuildSectorBalanceMarkdownOptions,
  extraOptions?: BuildSectorBalanceMarkdownOptions,
): string {
  const isDateArg = optionsOrNow instanceof Date;
  const now = isDateArg
    ? optionsOrNow
    : (extraOptions?.now ?? optionsOrNow?.now);
  const hideMoney = Boolean(
    isDateArg
      ? extraOptions?.hideMoney
      : (extraOptions?.hideMoney ?? optionsOrNow?.hideMoney),
  );
  const isoDate = formatIsoDate(now);
  const prefix = currencyPrefix || "$";
  const formatMoney = (value: number): string =>
    hideMoney ? MARKDOWN_HIDDEN_MONEY : fmtWholeMoney(value, prefix);

  const lines: string[] = [
    `# MarketPulse Portfolio Sector Balance (${isoDate})`,
    "",
  ];

  if (summary.sectors.length === 0) {
    lines.push("_No invested sector holdings._");
    return lines.join("\n");
  }

  const diversification = computeSectorDiversificationScore(summary.sectors);
  const techStatus = summary.hasTechClusterConcentration
    ? `High correlated beta (> ${TECH_CLUSTER_CONCENTRATION_PCT}% cap)`
    : `Within ${TECH_CLUSTER_CONCENTRATION_PCT}% cap`;

  lines.push(
    `Total Invested: ${formatMoney(summary.totalInvestedDisplay)} · ${summary.sectorCount} ${summary.sectorCount === 1 ? "sector" : "sectors"} · ${summary.holdingCount} ${summary.holdingCount === 1 ? "holding" : "holdings"}`,
    `Tech / AI Cluster: ${summary.techClusterPct.toFixed(1)}% (${formatMoney(summary.techClusterValueDisplay)}) · ${techStatus}`,
    `Effective Independent Sectors: ${diversification.effectiveSectors.toFixed(1)} (HHI ${diversification.hhi.toFixed(3)}) · ${diversification.label}`,
    "",
    "| Sector | Value | Weight | Holdings |",
    "| --- | ---: | ---: | --- |",
  );

  for (const bucket of summary.sectors) {
    const holdingsList =
      bucket.holdings.length > 0
        ? bucket.holdings
            .map((h) => `${h.ticker} (${h.weightPct.toFixed(1)}%)`)
            .join(", ")
        : bucket.tickers.length > 0
          ? bucket.tickers.join(", ")
          : "—";

    lines.push(
      `| ${escapeMarkdownCell(bucket.sector)} | ${formatMoney(bucket.valueDisplay)} | ${bucket.weightPct.toFixed(1)}% | ${escapeMarkdownCell(holdingsList)} |`,
    );
  }

  return lines.join("\n");
}

function normalizeLookupTicker(ticker: string): string {
  const normalized = normalizePortfolioTicker(ticker);
  if (!normalized) return "";
  const hkShortMatch = /^(\d{1,3})\.HK$/.exec(normalized);
  if (hkShortMatch) {
    return `${hkShortMatch[1].padStart(4, "0")}.HK`;
  }
  return normalized;
}

/**
 * Maps a US or HKEX portfolio ticker to its canonical sector bucket.
 * Falls back cleanly to `"Other / Multi-Sector"` for unrecognized symbols.
 */
export function getPortfolioHoldingSector(ticker: string): PortfolioSectorName {
  if (typeof ticker !== "string") return "Other / Multi-Sector";
  const key = normalizeLookupTicker(ticker);
  if (!key) return "Other / Multi-Sector";
  return TICKER_SECTOR_MAP[key] ?? "Other / Multi-Sector";
}

function resolveRowDisplayValue(
  row: PortfolioSectorBalanceRowInput,
  ticker: string,
  fxRate: number,
  displayCurrency: PortfolioCurrency,
): number {
  const isHk = row.currency === "HKD" || ticker.endsWith(".HK");
  const isHkdDisplay = displayCurrency === "HKD";

  if (isHkdDisplay) {
    if (isPositiveFinite(row.marketValueHkd)) {
      return row.marketValueHkd;
    }
    if (isPositiveFinite(row.marketValue)) {
      return isHk ? row.marketValue : row.marketValue * fxRate;
    }
    if (isPositiveFinite(row.shares) && isPositiveFinite(row.spotPrice)) {
      const nativeVal = row.shares * row.spotPrice;
      return isHk ? nativeVal : nativeVal * fxRate;
    }
    if (isPositiveFinite(row.marketValueUsd)) {
      return row.marketValueUsd * fxRate;
    }
    return 0;
  }

  if (isPositiveFinite(row.marketValueUsd)) {
    return row.marketValueUsd;
  }
  if (isPositiveFinite(row.marketValue)) {
    return isHk ? row.marketValue / fxRate : row.marketValue;
  }
  if (isPositiveFinite(row.shares) && isPositiveFinite(row.spotPrice)) {
    const nativeVal = row.shares * row.spotPrice;
    return isHk ? nativeVal / fxRate : nativeVal;
  }
  if (isPositiveFinite(row.marketValueHkd)) {
    return row.marketValueHkd / fxRate;
  }
  return 0;
}

/**
 * Pure comparator for ordering portfolio sector legend buckets without mutating
 * the input array. Supports descending display value (`"weight"`), descending
 * holding count (`"count"`), and alphabetical sector name (`"alpha"`).
 */
export function sortPortfolioSectorBuckets(
  sectors: readonly PortfolioSectorBucket[],
  sortBy: SectorLegendSortMode = "weight",
): PortfolioSectorBucket[] {
  const copy = [...sectors];
  if (copy.length <= 1) return copy;

  if (sortBy === "count") {
    return copy.sort((a, b) => {
      if (b.holdingCount !== a.holdingCount) {
        return b.holdingCount - a.holdingCount;
      }
      if (b.valueDisplay !== a.valueDisplay) {
        return b.valueDisplay - a.valueDisplay;
      }
      return a.sector.localeCompare(b.sector);
    });
  }

  if (sortBy === "alpha") {
    return copy.sort((a, b) => a.sector.localeCompare(b.sector));
  }

  return copy.sort((a, b) => {
    if (b.valueDisplay !== a.valueDisplay) {
      return b.valueDisplay - a.valueDisplay;
    }
    return a.sector.localeCompare(b.sector);
  });
}

/**
 * Computes invested-equity sector weights in `displayCurrency`, combined
 * Tech / AI & Internet clustering %, and concentration flags:
 * `hasSectorConcentration = topSector.weightPct > effectiveCapPct || techClusterPct > 65`.
 */
export function computePortfolioSectorBalance(
  rows: readonly PortfolioSectorBalanceRowInput[],
  fxRate: number = DEFAULT_USD_HKD_FX,
  displayCurrency: PortfolioCurrency = "HKD",
  singleSectorCapPct: number = SINGLE_SECTOR_CONCENTRATION_PCT,
): PortfolioSectorBalanceSummary {
  const safeFx =
    typeof fxRate === "number" && Number.isFinite(fxRate) && fxRate > 0
      ? fxRate
      : DEFAULT_USD_HKD_FX;
  const effectiveCapPct =
    typeof singleSectorCapPct === "number" &&
    Number.isFinite(singleSectorCapPct) &&
    singleSectorCapPct > 0
      ? Math.round(singleSectorCapPct)
      : SINGLE_SECTOR_CONCENTRATION_PCT;

  const valueByTicker = new Map<string, number>();

  for (const row of rows) {
    if (!row || typeof row.ticker !== "string") continue;
    const ticker = normalizeLookupTicker(row.ticker);
    if (!ticker) continue;
    const val = resolveRowDisplayValue(row, ticker, safeFx, displayCurrency);
    if (!isPositiveFinite(val)) continue;
    valueByTicker.set(ticker, (valueByTicker.get(ticker) ?? 0) + val);
  }

  let totalInvestedRaw = 0;
  for (const val of valueByTicker.values()) {
    totalInvestedRaw += val;
  }
  const totalInvestedDisplay = round2(totalInvestedRaw);

  if (totalInvestedRaw <= 0 || valueByTicker.size === 0) {
    return {
      sectors: [],
      topSector: null,
      totalInvestedDisplay: 0,
      displayCurrency,
      fxRate: safeFx,
      sectorCount: 0,
      holdingCount: 0,
      techClusterValueDisplay: 0,
      techClusterRatioPct: 0,
      techClusterPct: 0,
      techClusterTickers: [],
      hasSingleSectorConcentration: false,
      hasTechClusterConcentration: false,
      hasSectorConcentration: false,
    };
  }

  const sectorAccumulator = new Map<
    PortfolioSectorName,
    {
      rawValue: number;
      holdings: Array<{ ticker: string; rawValue: number }>;
    }
  >();

  for (const [ticker, rawValue] of valueByTicker.entries()) {
    const sector = getPortfolioHoldingSector(ticker);
    const existing = sectorAccumulator.get(sector);
    if (existing) {
      existing.rawValue += rawValue;
      existing.holdings.push({ ticker, rawValue });
    } else {
      sectorAccumulator.set(sector, {
        rawValue,
        holdings: [{ ticker, rawValue }],
      });
    }
  }

  const sectors: PortfolioSectorBucket[] = Array.from(
    sectorAccumulator.entries(),
  )
    .map(([sector, data]) => {
      const meta = SECTOR_META[sector];
      const sortedHoldings = [...data.holdings].sort((a, b) => {
        if (b.rawValue !== a.rawValue) return b.rawValue - a.rawValue;
        return a.ticker.localeCompare(b.ticker);
      });
      const ratioPct = (data.rawValue / totalInvestedRaw) * 100;
      const holdings: SectorHoldingBreakdown[] = sortedHoldings.map((item) => ({
        ticker: item.ticker,
        valueDisplay: round2(item.rawValue),
        weightPct: round1((item.rawValue / totalInvestedRaw) * 100),
      }));
      const holdingDetails: SectorHoldingDetail[] = holdings.map((item) => ({
        ticker: item.ticker,
        valueDisplay: item.valueDisplay,
        weightOfInvestedPct: item.weightPct,
      }));

      return {
        sector,
        slug: meta.slug,
        color: meta.color,
        isTechCluster: meta.isTechCluster,
        valueDisplay: round2(data.rawValue),
        ratioPct,
        weightPct: round1(ratioPct),
        tickers: holdings.map((h) => h.ticker),
        holdings,
        holdingDetails,
        holdingCount: holdings.length,
      };
    })
    .sort((a, b) => {
      if (b.valueDisplay !== a.valueDisplay) {
        return b.valueDisplay - a.valueDisplay;
      }
      return a.sector.localeCompare(b.sector);
    });

  let techClusterRaw = 0;
  const techClusterTickers: string[] = [];
  for (const bucket of sectors) {
    if (TECH_CLUSTER_SET.has(bucket.sector)) {
      const raw = sectorAccumulator.get(bucket.sector)?.rawValue ?? 0;
      techClusterRaw += raw;
      techClusterTickers.push(...bucket.tickers);
    }
  }

  const techClusterValueDisplay = round2(techClusterRaw);
  const techClusterRatioPct = (techClusterRaw / totalInvestedRaw) * 100;
  const techClusterPct = round1(techClusterRatioPct);

  const topSector = sectors[0] ?? null;
  const hasSingleSectorConcentration =
    topSector !== null && topSector.weightPct > effectiveCapPct;
  const hasTechClusterConcentration =
    techClusterPct > TECH_CLUSTER_CONCENTRATION_PCT;
  const hasSectorConcentration =
    hasSingleSectorConcentration || hasTechClusterConcentration;

  return {
    sectors,
    topSector,
    totalInvestedDisplay,
    displayCurrency,
    fxRate: safeFx,
    sectorCount: sectors.length,
    holdingCount: valueByTicker.size,
    techClusterValueDisplay,
    techClusterRatioPct,
    techClusterPct,
    techClusterTickers,
    hasSingleSectorConcentration,
    hasTechClusterConcentration,
    hasSectorConcentration,
  };
}

/**
 * Generates a concise, privacy-safe single-line sector allocation summary for
 * the lead sector's top holding ticker (`summary.topSector.tickers[0]`),
 * strictly capped at `TICKER_NOTE_MAX_LENGTH` (200 chars) with clean `…`
 * truncation and zero raw `$` / `HK$` balances regardless of `Hide $` state.
 */
export function buildPortfolioSectorNoteSummary(
  summary: PortfolioSectorBalanceSummary,
): string {
  const topSector = summary.topSector;
  if (!topSector || topSector.tickers.length === 0) return "";

  const leadTicker =
    normalizeLookupTicker(topSector.tickers[0] ?? "") ||
    (topSector.tickers[0] ?? "")
      .replace(/[\r\n]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
  if (!leadTicker) return "";

  const sectorName = topSector.sector
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!sectorName) return "";

  const leadWeightPct = Number.isFinite(topSector.weightPct)
    ? round1(Math.max(0, topSector.weightPct))
    : 0;
  const concentrationStatus = summary.hasSectorConcentration
    ? "CONCENTRATED"
    : "Balanced";

  const techClusterPct = Number.isFinite(summary.techClusterPct)
    ? round1(Math.max(0, summary.techClusterPct))
    : 0;
  const diversification = computeSectorDiversificationScore(summary.sectors);
  const effSectors = Number.isFinite(diversification.effectiveSectors)
    ? round1(Math.max(0, diversification.effectiveSectors))
    : 0;
  const totalSectors =
    Number.isFinite(summary.sectorCount) && summary.sectorCount > 0
      ? Math.round(summary.sectorCount)
      : summary.sectors.length;
  const totalSectorsLabel =
    totalSectors === 1 ? "1 sector" : `${totalSectors} sectors`;

  const segments: string[] = [
    `[Sector Mix] ${leadTicker} leads ${sectorName} ${leadWeightPct.toFixed(1)}% (${concentrationStatus})`,
  ];
  if (techClusterPct > 0) {
    segments.push(`Tech Cluster ${techClusterPct.toFixed(1)}%`);
  }
  segments.push(
    `Eff. ${effSectors.toFixed(1)} sectors (${totalSectorsLabel})`,
  );

  const raw = segments
    .join(" · ")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (raw.length <= TICKER_NOTE_MAX_LENGTH) {
    return sanitizeTickerNoteText(raw);
  }
  return sanitizeTickerNoteText(
    `${raw.slice(0, TICKER_NOTE_MAX_LENGTH - 1).trimEnd()}…`,
  );
}

export function PortfolioSectorBalanceStrip({
  rows,
  displayCurrency,
  fxRate,
}: PortfolioSectorBalanceStripProps) {
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [hideMoney, setHideMoney] = useState(false);
  const [copiedMix, setCopiedMix] = useState(false);
  const [savedNoteScopeKey, setSavedNoteScopeKey] = useState<string | null>(
    null,
  );
  const [sectorCapPct, setSectorCapPct] = useState<SectorCapPreset>(
    SINGLE_SECTOR_CONCENTRATION_PCT,
  );
  const [legendSortBy, setLegendSortBy] =
    useState<SectorLegendSortMode>("weight");
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveNoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (saveNoteTimerRef.current !== null) {
        clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
    };
  }, []);

  const summary = useMemo(
    () =>
      computePortfolioSectorBalance(rows, fxRate, displayCurrency, sectorCapPct),
    [rows, fxRate, displayCurrency, sectorCapPct],
  );

  const diversification = useMemo(
    () => computeSectorDiversificationScore(summary.sectors),
    [summary.sectors],
  );

  const sortedLegendBuckets = useMemo(
    () => sortPortfolioSectorBuckets(summary.sectors, legendSortBy),
    [summary.sectors, legendSortBy],
  );

  if (summary.sectors.length === 0) {
    return null;
  }

  const displayPrefix: "$" | "HK$" = displayCurrency === "HKD" ? "HK$" : "$";
  const leadTicker = summary.topSector?.tickers[0] ?? null;
  // Scoped confirmation key so lead ticker, lead sector, sector count, or cap changes auto-reset without useEffect setState.
  const noteScopeKey =
    leadTicker !== null
      ? `${leadTicker}:${summary.topSector?.slug}:${summary.sectorCount}:${sectorCapPct}`
      : null;
  const isNoteSaved =
    noteScopeKey !== null && savedNoteScopeKey === noteScopeKey;
  const effectiveSelectedSlug =
    selectedSlug !== null &&
    summary.sectors.some((bucket) => bucket.slug === selectedSlug)
      ? selectedSlug
      : null;
  const effectiveHoveredSlug =
    hoveredSlug !== null &&
    summary.sectors.some((bucket) => bucket.slug === hoveredSlug)
      ? hoveredSlug
      : null;
  const selectedBucket =
    effectiveSelectedSlug !== null
      ? summary.sectors.find((item) => item.slug === effectiveSelectedSlug) ??
        null
      : null;
  const visualHighlightSlug = effectiveSelectedSlug ?? effectiveHoveredSlug;

  function handleToggleSector(slug: string) {
    setHoveredSlug(null);
    setSelectedSlug(effectiveSelectedSlug === slug ? null : slug);
    playDeskSound("tick");
  }

  function handleCloseInspector() {
    setHoveredSlug(null);
    setSelectedSlug(null);
    playDeskSound("tick");
  }

  function handleToggleHideMoney() {
    playDeskSound("tick");
    setHideMoney((prev) => !prev);
  }

  function handleSelectSectorCap(nextCap: SectorCapPreset) {
    if (nextCap === sectorCapPct) return;
    setSectorCapPct(nextCap);
    playDeskSound("tick");
  }

  function handleSelectLegendSort(nextSort: SectorLegendSortMode) {
    if (nextSort === legendSortBy) return;
    setLegendSortBy(nextSort);
    playDeskSound("tick");
  }

  async function handleCopySectorMix() {
    const markdown = buildSectorBalanceMarkdown(summary, displayPrefix, {
      hideMoney,
    });
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !mountedRef.current) return;
    playDeskSound("tick");
    setCopiedMix(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setCopiedMix(false);
      }
      copyTimerRef.current = null;
    }, 2000);
  }

  function handleSaveSectorNote() {
    if (leadTicker === null || noteScopeKey === null) return;
    const noteText = buildPortfolioSectorNoteSummary(summary);
    if (!noteText) return;

    const saved = saveTickerNote(leadTicker, noteText);
    if (!saved || !mountedRef.current) return;

    playDeskSound("complete");
    const capturedScopeKey = noteScopeKey;
    setSavedNoteScopeKey(capturedScopeKey);
    if (saveNoteTimerRef.current !== null) {
      clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setSavedNoteScopeKey((prev) =>
          prev === capturedScopeKey ? null : prev,
        );
      }
      saveNoteTimerRef.current = null;
    }, 2000);
  }

  const warningText = (() => {
    if (
      summary.hasTechClusterConcentration &&
      summary.hasSingleSectorConcentration &&
      summary.topSector
    ) {
      return `Tech & Internet Cluster ${summary.techClusterPct.toFixed(1)}% · ${summary.topSector.sector} ${summary.topSector.weightPct.toFixed(1)}% · High correlated beta`;
    }
    if (summary.hasTechClusterConcentration) {
      return `Tech & Internet Cluster ${summary.techClusterPct.toFixed(1)}% · High correlated beta`;
    }
    if (summary.topSector) {
      return `${summary.topSector.sector} ${summary.topSector.weightPct.toFixed(1)}% · Above ${sectorCapPct}% sector cap`;
    }
    return "High sector concentration detected";
  })();

  return (
    <section
      {...magneticCardProps}
      data-testid="portfolio-sector-balance-strip"
      aria-label="Sector Diversification and Hidden Tech-Beta Guard"
      className="al-magnetic-card min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-5 sm:p-6 shadow-xs space-y-4"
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
            <Layers className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="al-eyebrow">
              SECTOR DIVERSIFICATION &amp; HIDDEN TECH-BETA GUARD
            </div>
            <h2 className="mt-0.5 text-base font-bold text-[var(--al-on-surface)]">
              Sector Balance &amp; Correlated Tech-Beta
            </h2>
            <p
              className="mt-0.5 text-xs leading-relaxed"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Invested equity mapped across US &amp; HKEX sectors — flags &gt;
              {sectorCapPct}% single-sector or &gt;
              {TECH_CLUSTER_CONCENTRATION_PCT}% combined Tech, AI &amp; Internet
              clustering.
            </p>
          </div>
        </div>

        {/* Combined Tech / AI & Internet Cluster Readout + Copy Sector Mix */}
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <div
            data-testid="sector-tech-cluster-metric"
            className={cn(
              "inline-flex max-w-full shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 font-mono text-xs tabular-nums",
              !summary.hasTechClusterConcentration &&
                "border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b]",
            )}
            style={
              summary.hasTechClusterConcentration
                ? {
                    backgroundColor: "var(--al-amber-bg)",
                    color: "var(--al-amber-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-amber-bold) 34%, transparent)",
                  }
                : undefined
            }
          >
            <span
              className="text-[11px] font-semibold"
              style={
                summary.hasTechClusterConcentration
                  ? undefined
                  : { color: "var(--al-on-surface-muted)" }
              }
            >
              Tech / AI Cluster
            </span>
            <span
              className={cn(
                "font-extrabold",
                !summary.hasTechClusterConcentration &&
                  "text-[var(--al-on-surface)]",
              )}
            >
              <AnimatedNumber
                value={summary.techClusterPct}
                durationMs={160}
                format={(val) => `${val.toFixed(1)}%`}
              />
            </span>
          </div>

          <div
            data-testid="sector-balance-hhi-pill"
            data-tier={diversification.tier}
            title={`Effective independent sector bets (1 / Σ w²) — ${diversification.label}`}
            className={cn(
              "inline-flex max-w-full shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 font-mono text-xs tabular-nums",
              diversification.tier === "moderate" &&
                "border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b]",
            )}
            style={
              diversification.tier === "diversified"
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                  }
                : diversification.tier === "concentrated"
                  ? {
                      backgroundColor: "var(--al-amber-bg)",
                      color: "var(--al-amber-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-amber-bold) 34%, transparent)",
                    }
                  : undefined
            }
          >
            <span
              className="text-[11px] font-semibold"
              style={
                diversification.tier === "moderate"
                  ? { color: "var(--al-on-surface-muted)" }
                  : undefined
              }
            >
              Eff. Sectors
            </span>
            <span
              className={cn(
                "font-extrabold",
                diversification.tier === "moderate" &&
                  "text-[var(--al-on-surface)]",
              )}
            >
              <AnimatedNumber
                value={diversification.effectiveSectors}
                durationMs={160}
                format={(val) => val.toFixed(1)}
              />
            </span>
          </div>

          <button
            type="button"
            data-testid="sector-balance-privacy-btn"
            data-active={hideMoney ? "true" : "false"}
            aria-pressed={hideMoney}
            onClick={handleToggleHideMoney}
            title={
              hideMoney
                ? "Show dollar values in sector inspector and copied Markdown"
                : "Hide dollar values in sector inspector and copied Markdown"
            }
            aria-label={hideMoney ? "Show dollar amounts" : "Hide dollar amounts"}
            className={cn(
              "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
              hideMoney
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
            )}
          >
            {hideMoney ? (
              <>
                <Eye className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Show $</span>
              </>
            ) : (
              <>
                <EyeOff className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Hide $</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="sector-balance-copy-btn"
            onClick={() => void handleCopySectorMix()}
            title="Copy sector allocation table as Markdown"
            aria-label={
              copiedMix
                ? "Copied sector mix as Markdown"
                : "Copy sector mix as Markdown"
            }
            className="al-chip-btn al-print-hide print:hidden shrink-0 whitespace-nowrap px-2.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            style={
              copiedMix
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                  }
                : undefined
            }
          >
            {copiedMix ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="sr-only">✓ </span>Copied
                </span>
              </>
            ) : (
              <>
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copy Mix</span>
              </>
            )}
          </button>

          {leadTicker !== null && (
            <button
              type="button"
              data-testid="sector-balance-save-note-btn"
              data-saved={isNoteSaved ? "true" : "false"}
              onClick={handleSaveSectorNote}
              title={
                isNoteSaved
                  ? `Saved privacy-safe sector mix summary to ${leadTicker} private ticker note`
                  : `Save privacy-safe sector mix summary to ${leadTicker} private ticker note`
              }
              aria-label={
                isNoteSaved
                  ? `Saved ${leadTicker} sector mix summary to private ticker note`
                  : `Save ${leadTicker} sector mix summary to private ticker note`
              }
              className="al-chip-btn al-print-hide print:hidden max-w-full shrink-0 whitespace-nowrap px-2.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              style={
                isNoteSaved
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                    }
                  : undefined
              }
            >
              {isNoteSaved ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <NotebookPen
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span>Save Note</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Conditional Guard Badge + 1-Click Explore Sectors Link */}
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
        {summary.hasSectorConcentration ? (
          <>
            <div
              data-testid="sector-concentration-warning"
              role="status"
              className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
              style={{
                backgroundColor: "var(--al-amber-bg)",
                color: "var(--al-amber-fg)",
                borderColor:
                  "color-mix(in srgb, var(--al-amber-bold) 34%, transparent)",
              }}
            >
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="font-mono tabular-nums">{warningText}</span>
            </div>

            <Link
              href="/sectors"
              data-testid="sector-explore-link"
              className="al-chip-btn al-print-hide print:hidden whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              style={{
                borderColor:
                  "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                color: "var(--al-gold)",
              }}
            >
              <span>Explore Sectors →</span>
            </Link>
          </>
        ) : (
          <div
            data-testid="sector-concentration-balanced"
            className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-lg border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-1.5 text-xs font-semibold"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <ShieldCheck
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-green-fg)" }}
              aria-hidden="true"
            />
            <span className="font-mono tabular-nums">
              Diversified · {summary.sectorCount}{" "}
              {summary.sectorCount === 1 ? "sector" : "sectors"} · Max sector{" "}
              {(summary.topSector?.weightPct ?? 0).toFixed(1)}%
            </span>
          </div>
        )}
      </div>

      {/* Horizontal Stacked Sector Ribbon */}
      <div className="min-w-0 max-w-full space-y-2.5">
        <div
          data-testid="sector-balance-ribbon"
          role="group"
          aria-label={`Sector allocation: ${summary.sectors
            .map((bucket) => `${bucket.sector} ${bucket.weightPct.toFixed(1)}%`)
            .join(", ")}`}
          className="flex h-3.5 w-full overflow-hidden rounded-full border border-[var(--al-outline)] bg-slate-100 dark:bg-[#0f172a]"
        >
          {summary.sectors.map((bucket) => {
            if (bucket.ratioPct <= 0) return null;
            const isSelected = effectiveSelectedSlug === bucket.slug;
            const isActive = visualHighlightSlug === bucket.slug;
            const isDimmed = visualHighlightSlug !== null && !isActive;
            return (
              <button
                key={`ribbon-${bucket.slug}`}
                type="button"
                data-testid={`sector-ribbon-segment-${bucket.slug}`}
                data-active={isActive ? "true" : "false"}
                aria-pressed={isSelected}
                aria-label={`Inspect ${bucket.sector}: ${bucket.weightPct.toFixed(1)}% (${bucket.tickers.join(", ")})`}
                style={{
                  width: `${bucket.ratioPct}%`,
                  backgroundColor: bucket.color,
                  opacity: isDimmed ? 0.32 : 1,
                }}
                onMouseEnter={() => setHoveredSlug(bucket.slug)}
                onMouseLeave={() => setHoveredSlug(null)}
                onClick={() => handleToggleSector(bucket.slug)}
                className={cn(
                  "h-full min-w-0 shrink-0 cursor-pointer border-0 p-0 transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--al-gold)]",
                  isSelected && "ring-1 ring-inset ring-white/70",
                )}
                title={`${bucket.sector}: ${bucket.weightPct.toFixed(1)}% (${bucket.tickers.join(", ")})`}
              />
            );
          })}
        </div>

        {/* Interactive Cap Tuner & Legend Sort Control Bar */}
        <div
          data-testid="sector-balance-controls"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2"
        >
          <div
            data-testid="sector-cap-tuner"
            role="group"
            aria-label="Single-sector concentration cap presets"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
          >
            <span
              className="text-[11px] font-semibold"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Sector Cap:
            </span>
            {SECTOR_CAP_PRESETS.map((pct) => {
              const isActive = sectorCapPct === pct;
              return (
                <button
                  key={pct}
                  type="button"
                  data-testid={`sector-cap-preset-${pct}`}
                  data-active={isActive ? "true" : "false"}
                  aria-pressed={isActive}
                  onClick={() => handleSelectSectorCap(pct)}
                  className={cn(
                    "inline-flex shrink-0 cursor-pointer select-none items-center whitespace-nowrap rounded-lg border px-2 py-1 font-mono text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                    isActive
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
                  )}
                >
                  {pct}%
                </button>
              );
            })}
          </div>

          {summary.sectors.length >= 2 && (
            <div
              data-testid="sector-sort-group"
              role="group"
              aria-label="Sort sector legend"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              <span
                className="text-[11px] font-semibold"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Sort:
              </span>
              {SECTOR_LEGEND_SORT_OPTIONS.map((option) => {
                const isActive = legendSortBy === option.mode;
                return (
                  <button
                    key={option.mode}
                    type="button"
                    data-testid={option.testId}
                    data-active={isActive ? "true" : "false"}
                    aria-pressed={isActive}
                    onClick={() => handleSelectLegendSort(option.mode)}
                    className={cn(
                      "inline-flex shrink-0 cursor-pointer select-none items-center whitespace-nowrap rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                      isActive
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Interactive Sector Legend Pills */}
        <div
          data-testid="sector-balance-legend"
          className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
        >
          {sortedLegendBuckets.map((bucket) => {
            const isSelected = effectiveSelectedSlug === bucket.slug;
            const isActive = visualHighlightSlug === bucket.slug;
            return (
              <button
                key={bucket.slug}
                type="button"
                data-testid={`sector-balance-pill-${bucket.slug}`}
                data-active={isActive ? "true" : "false"}
                aria-pressed={isSelected}
                onMouseEnter={() => setHoveredSlug(bucket.slug)}
                onMouseLeave={() => setHoveredSlug(null)}
                onFocus={() => setHoveredSlug(bucket.slug)}
                onBlur={() => setHoveredSlug(null)}
                onClick={() => handleToggleSector(bucket.slug)}
                className={cn(
                  "inline-flex min-w-0 max-w-full cursor-pointer flex-wrap items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                  isSelected
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55",
                )}
              >
                <span
                  aria-hidden="true"
                  className="inline-block size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: bucket.color }}
                />
                <span className="font-semibold">{bucket.sector}</span>
                <span className="font-mono font-extrabold tabular-nums">
                  <AnimatedNumber
                    value={bucket.weightPct}
                    durationMs={160}
                    format={(val) => `${val.toFixed(1)}%`}
                  />
                </span>
                <span
                  className={cn(
                    "font-mono text-[10px] tabular-nums",
                    isSelected && "opacity-80",
                  )}
                  style={
                    isSelected
                      ? undefined
                      : { color: "var(--al-on-surface-muted)" }
                  }
                >
                  ({bucket.holdingCount})
                </span>
              </button>
            );
          })}
        </div>

        {/* Interactive Click-to-Inspect Sector Drilldown Panel */}
        <div
          data-testid="sector-balance-detail"
          className="min-w-0 max-w-full"
        >
          {selectedBucket ? (
            <div
              data-testid="sector-balance-inspector"
              className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3 space-y-2 text-[var(--al-on-surface)]"
            >
              {/* Inspector Header */}
              <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-bold text-[var(--al-on-surface)]">
                    <span
                      aria-hidden="true"
                      className="inline-block size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: selectedBucket.color }}
                    />
                    <span className="break-words">{selectedBucket.sector}</span>
                  </span>
                  <span className="font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]">
                    {hideMoney
                      ? MASKED_MONEY
                      : fmtWholeMoney(selectedBucket.valueDisplay, displayPrefix)}{" "}
                    ({selectedBucket.weightPct.toFixed(1)}%)
                  </span>
                  {selectedBucket.isTechCluster && (
                    <span
                      data-testid="sector-inspector-tech-badge"
                      className="rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                      style={{
                        backgroundColor: "var(--al-gold-container)",
                        color: "var(--al-gold)",
                        borderColor:
                          "color-mix(in srgb, var(--al-gold) 35%, transparent)",
                      }}
                    >
                      Tech/AI Cluster
                    </span>
                  )}
                </div>

                <div className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-1.5">
                  {selectedBucket.holdingDetails.length >= 2 && (
                    <Link
                      href={`/tickers?ticker=${encodeURIComponent(selectedBucket.holdingDetails[0].ticker)}&compare=${encodeURIComponent(selectedBucket.holdingDetails[1].ticker)}`}
                      data-testid="sector-balance-compare-btn"
                      className="al-print-hide print:hidden inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1 font-sans text-[11px] font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                      style={{
                        backgroundColor: "var(--al-gold-container)",
                        borderColor:
                          "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                      }}
                    >
                      <ArrowLeftRight
                        className="size-3 shrink-0"
                        style={{ color: "var(--al-gold)" }}
                        aria-hidden="true"
                      />
                      <span>
                        Compare {selectedBucket.holdingDetails[0].ticker} vs{" "}
                        {selectedBucket.holdingDetails[1].ticker}
                      </span>
                    </Link>
                  )}

                  <button
                    type="button"
                    data-testid="sector-inspector-close-btn"
                    onClick={handleCloseInspector}
                    aria-label={`Close ${selectedBucket.sector} inspector`}
                    className="al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] px-2 py-1 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                  >
                    <X className="size-3 shrink-0" aria-hidden="true" />
                    <span>Close</span>
                  </button>
                </div>
              </div>

              {/* Wrap-Safe Per-Holding Chips */}
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                {selectedBucket.holdingDetails.map((holding) => (
                  <Link
                    key={holding.ticker}
                    href={`/tickers?ticker=${encodeURIComponent(holding.ticker)}`}
                    data-testid={`sector-inspector-holding-${holding.ticker}`}
                    className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] px-2.5 py-1 font-mono text-[11px] tabular-nums text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                  >
                    <span className="font-bold">{holding.ticker}</span>
                    <span
                      className="font-semibold"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {holding.weightOfInvestedPct.toFixed(1)}%
                    </span>
                    <span
                      aria-hidden="true"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      ·
                    </span>
                    <span className="font-semibold">
                      {hideMoney
                        ? MASKED_MONEY
                        : fmtWholeMoney(holding.valueDisplay, displayPrefix)}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <div
              className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-2 font-mono text-[11px] tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              <span>
                Click or hover a sector pill to inspect holdings ·{" "}
                {summary.sectorCount}{" "}
                {summary.sectorCount === 1 ? "sector" : "sectors"} across{" "}
                {summary.holdingCount}{" "}
                {summary.holdingCount === 1 ? "holding" : "holdings"} (
                {hideMoney
                  ? MASKED_MONEY
                  : fmtWholeMoney(summary.totalInvestedDisplay, displayPrefix)}{" "}
                invested)
              </span>
              <Link
                href="/sectors"
                className="al-print-hide print:hidden inline-flex items-center gap-1 font-sans text-[11px] font-semibold text-[var(--al-on-surface)] hover:text-[var(--al-gold)]"
              >
                <span>Sector Matrix</span>
                <ArrowRight className="size-3 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
