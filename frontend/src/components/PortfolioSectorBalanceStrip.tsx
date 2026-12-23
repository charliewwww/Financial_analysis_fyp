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
  Layers,
  ShieldCheck,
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
import { cn } from "@/lib/utils";

export const SINGLE_SECTOR_CONCENTRATION_PCT = 50;
export const TECH_CLUSTER_CONCENTRATION_PCT = 65;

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
  holdingCount: number;
}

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

export interface PortfolioSectorBalanceStripProps {
  rows: readonly PortfolioSectorBalanceRowInput[];
  displayCurrency: PortfolioCurrency;
  fxRate: number;
}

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
 * Tech / AI & Internet cluster summary, and top holdings per sector.
 */
export function buildSectorBalanceMarkdown(
  summary: PortfolioSectorSummary,
  currencyPrefix: string,
  now?: Date,
): string {
  const isoDate = formatIsoDate(now);
  const prefix = currencyPrefix || "$";
  const lines: string[] = [
    `# MarketPulse Portfolio Sector Balance (${isoDate})`,
    "",
  ];

  if (summary.sectors.length === 0) {
    lines.push("_No invested sector holdings._");
    return lines.join("\n");
  }

  const techStatus = summary.hasTechClusterConcentration
    ? `High correlated beta (> ${TECH_CLUSTER_CONCENTRATION_PCT}% cap)`
    : `Within ${TECH_CLUSTER_CONCENTRATION_PCT}% cap`;

  lines.push(
    `Total Invested: ${fmtWholeMoney(summary.totalInvestedDisplay, prefix)} · ${summary.sectorCount} ${summary.sectorCount === 1 ? "sector" : "sectors"} · ${summary.holdingCount} ${summary.holdingCount === 1 ? "holding" : "holdings"}`,
    `Tech / AI Cluster: ${summary.techClusterPct.toFixed(1)}% (${fmtWholeMoney(summary.techClusterValueDisplay, prefix)}) · ${techStatus}`,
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
      `| ${escapeMarkdownCell(bucket.sector)} | ${fmtWholeMoney(bucket.valueDisplay, prefix)} | ${bucket.weightPct.toFixed(1)}% | ${escapeMarkdownCell(holdingsList)} |`,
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
 * Computes invested-equity sector weights in `displayCurrency`, combined
 * Tech / AI & Internet clustering %, and concentration flags:
 * `hasSectorConcentration = topSector.weightPct > 50 || techClusterPct > 65`.
 */
export function computePortfolioSectorBalance(
  rows: readonly PortfolioSectorBalanceRowInput[],
  fxRate: number = DEFAULT_USD_HKD_FX,
  displayCurrency: PortfolioCurrency = "HKD",
): PortfolioSectorBalanceSummary {
  const safeFx =
    typeof fxRate === "number" && Number.isFinite(fxRate) && fxRate > 0
      ? fxRate
      : DEFAULT_USD_HKD_FX;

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
    topSector !== null &&
    topSector.weightPct > SINGLE_SECTOR_CONCENTRATION_PCT;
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

export function PortfolioSectorBalanceStrip({
  rows,
  displayCurrency,
  fxRate,
}: PortfolioSectorBalanceStripProps) {
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();
  const [hoveredSector, setHoveredSector] =
    useState<PortfolioSectorName | null>(null);
  const [pinnedSector, setPinnedSector] =
    useState<PortfolioSectorName | null>(null);
  const [copiedMix, setCopiedMix] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const summary = useMemo(
    () => computePortfolioSectorBalance(rows, fxRate, displayCurrency),
    [rows, fxRate, displayCurrency],
  );

  if (summary.sectors.length === 0) {
    return null;
  }

  const displayPrefix: "$" | "HK$" = displayCurrency === "HKD" ? "HK$" : "$";
  const activeSector = hoveredSector ?? pinnedSector;
  const activeBucket =
    activeSector != null
      ? summary.sectors.find((item) => item.sector === activeSector) ?? null
      : null;

  function handleToggleSector(sector: PortfolioSectorName) {
    setPinnedSector((prev) => (prev === sector ? null : sector));
    playDeskSound("tick");
  }

  async function handleCopySectorMix() {
    const markdown = buildSectorBalanceMarkdown(summary, displayPrefix);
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
      return `${summary.topSector.sector} ${summary.topSector.weightPct.toFixed(1)}% · Above ${SINGLE_SECTOR_CONCENTRATION_PCT}% sector cap`;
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
              {SINGLE_SECTOR_CONCENTRATION_PCT}% single-sector or &gt;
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
          role="img"
          aria-label={`Sector allocation: ${summary.sectors
            .map((bucket) => `${bucket.sector} ${bucket.weightPct.toFixed(1)}%`)
            .join(", ")}`}
          className="flex h-3.5 w-full overflow-hidden rounded-full border border-[var(--al-outline)] bg-slate-100 dark:bg-[#0f172a]"
        >
          {summary.sectors.map((bucket) => {
            if (bucket.ratioPct <= 0) return null;
            const isActive = activeSector === bucket.sector;
            const isDimmed = activeSector !== null && !isActive;
            return (
              <div
                key={`ribbon-${bucket.slug}`}
                data-testid={`sector-ribbon-segment-${bucket.slug}`}
                style={{
                  width: `${bucket.ratioPct}%`,
                  backgroundColor: bucket.color,
                  opacity: isDimmed ? 0.32 : 1,
                }}
                onMouseEnter={() => setHoveredSector(bucket.sector)}
                onMouseLeave={() => setHoveredSector(null)}
                onClick={() => handleToggleSector(bucket.sector)}
                className="h-full cursor-pointer transition-opacity duration-150"
                title={`${bucket.sector}: ${bucket.weightPct.toFixed(1)}% (${bucket.tickers.join(", ")})`}
              />
            );
          })}
        </div>

        {/* Interactive Sector Legend Pills */}
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          {summary.sectors.map((bucket) => {
            const isActive = activeSector === bucket.sector;
            const isPinned = pinnedSector === bucket.sector;
            return (
              <button
                key={bucket.slug}
                type="button"
                data-testid={`sector-balance-pill-${bucket.slug}`}
                data-active={isActive ? "true" : "false"}
                aria-pressed={isPinned}
                onMouseEnter={() => setHoveredSector(bucket.sector)}
                onMouseLeave={() => setHoveredSector(null)}
                onFocus={() => setHoveredSector(bucket.sector)}
                onBlur={() => setHoveredSector(null)}
                onClick={() => handleToggleSector(bucket.sector)}
                className={cn(
                  "inline-flex min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded-lg border bg-slate-50 dark:bg-[#1e293b] px-2.5 py-1.5 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                  isActive
                    ? "border-[var(--al-gold)] text-[var(--al-on-surface)]"
                    : "border-[var(--al-outline)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55",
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
                  className="font-mono text-[10px] tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  ({bucket.holdingCount})
                </span>
              </button>
            );
          })}
        </div>

        {/* Interactive Sector Holdings Breakdown Strip */}
        <div
          data-testid="sector-balance-detail"
          className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-2 text-[11px] text-[var(--al-on-surface)]"
        >
          {activeBucket ? (
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span
                  aria-hidden="true"
                  className="inline-block size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: activeBucket.color }}
                />
                <span>{activeBucket.sector}</span>
              </span>
              <span className="font-mono font-bold tabular-nums">
                {fmtWholeMoney(activeBucket.valueDisplay, displayPrefix)} (
                {activeBucket.weightPct.toFixed(1)}%)
              </span>
              {activeBucket.isTechCluster && (
                <span
                  className="rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                  style={{
                    backgroundColor: "var(--al-gold-container)",
                    color: "var(--al-gold)",
                    borderColor:
                      "color-mix(in srgb, var(--al-gold) 35%, transparent)",
                  }}
                >
                  Tech / AI Cluster
                </span>
              )}
              <span
                aria-hidden="true"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                ·
              </span>
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                {activeBucket.holdings.map((holding) => (
                  <Link
                    key={holding.ticker}
                    href={`/tickers?ticker=${encodeURIComponent(holding.ticker)}`}
                    data-testid={`sector-detail-ticker-${holding.ticker}`}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)]"
                  >
                    <span>{holding.ticker}</span>
                    <span
                      className="font-normal"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {holding.weightPct.toFixed(1)}%
                    </span>
                  </Link>
                ))}
              </div>
              {activeBucket.holdings.length >= 2 && (
                <Link
                  href={`/tickers?ticker=${encodeURIComponent(activeBucket.holdings[0].ticker)}&compare=${encodeURIComponent(activeBucket.holdings[1].ticker)}`}
                  data-testid="sector-balance-compare-btn"
                  className="al-print-hide print:hidden inline-flex max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2.5 py-1 font-sans text-[11px] font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 sm:ml-auto"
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
                    Compare {activeBucket.holdings[0].ticker} vs{" "}
                    {activeBucket.holdings[1].ticker}
                  </span>
                </Link>
              )}
            </div>
          ) : (
            <div
              className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 font-mono tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              <span>
                Click or hover a sector pill to inspect holdings ·{" "}
                {summary.sectorCount}{" "}
                {summary.sectorCount === 1 ? "sector" : "sectors"} across{" "}
                {summary.holdingCount}{" "}
                {summary.holdingCount === 1 ? "holding" : "holdings"} (
                {fmtWholeMoney(summary.totalInvestedDisplay, displayPrefix)}{" "}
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
