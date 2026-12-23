"use client";

import Link from "next/link";
import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  Eye,
  EyeOff,
  GitCompareArrows,
  PieChart,
  Share2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  DEFAULT_USD_HKD_FX,
  type PortfolioCurrency,
} from "@/lib/portfolio-store";
import { usePersonalRiskProfile } from "@/lib/risk-profile-store";
import {
  downloadPortfolioHealthShareCardPng,
  type PortfolioHealthTopHolding,
} from "@/lib/share-card-export";
import { cn } from "@/lib/utils";

export const SINGLE_STOCK_CAP_PCT = 30;

export type ExposureBucketKey = "hkex" | "us" | "cash";

export interface PortfolioExposureRowInput {
  ticker: string;
  currency: PortfolioCurrency;
  marketValueUsd: number;
  marketValueHkd: number;
  unrealizedPnlPct: number;
  stopPrice: number | null;
}

export interface RankedExposureHolding {
  ticker: string;
  market: "HKEX" | "US";
  currency: PortfolioCurrency;
  valueDisplay: number;
  weightOfTotalPct: number;
  weightOfInvestedPct: number;
  unrealizedPnlPct: number;
  hasStop: boolean;
  exceedsCap: boolean;
}

export interface PortfolioExposureSummary {
  hkexValueDisplay: number;
  usValueDisplay: number;
  cashValueDisplay: number;
  investedValueDisplay: number;
  totalEquityDisplay: number;
  hkexPct: number;
  usPct: number;
  cashPct: number;
  hkexRatioPct: number;
  usRatioPct: number;
  cashRatioPct: number;
  hkexCount: number;
  usCount: number;
  hkexTickers: string[];
  usTickers: string[];
  rankedHoldings: RankedExposureHolding[];
  overCapHoldings: RankedExposureHolding[];
  maxHolding: RankedExposureHolding | null;
  singleStockCapPct: number;
  protectedCount: number;
  totalHoldingsCount: number;
  stopCoveragePct: number;
  compareTop2Href: string | null;
  top2Tickers: [string, string] | null;
  overnightShock5Display: number;
  overnightShock5Pct: number;
}

export interface PortfolioExposureCardProps {
  rows: readonly PortfolioExposureRowInput[];
  idleCashUsd: number;
  idleCashHkd: number;
  displayCurrency: PortfolioCurrency;
  fxRate: number;
  unrealizedPnlDisplay: number;
  unrealizedPnlPct: number;
  overnightShock5Display?: number;
  onSimulateTrim?: (ticker: string) => void;
}

const BUCKET_COLORS: Readonly<Record<ExposureBucketKey, string>> = {
  hkex: "#d4af37",
  us: "#38bdf8",
  cash: "#64748b",
};

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 10) / 10;
  return rounded === 0 ? 0 : rounded;
}

function fmtWholeMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  return `${prefix}${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

/**
 * Pure portfolio market/cash split, single-stock concentration guard (default >30% cap,
 * personalizable via `maxSingleNameCapPct`), stop protection coverage, and Top-2 comparison calculator.
 */
export function computePortfolioExposure({
  rows,
  idleCashUsd,
  idleCashHkd,
  displayCurrency,
  fxRate,
  overnightShock5Display,
  maxSingleNameCapPct = SINGLE_STOCK_CAP_PCT,
}: {
  rows: readonly PortfolioExposureRowInput[];
  idleCashUsd: number;
  idleCashHkd: number;
  displayCurrency: PortfolioCurrency;
  fxRate: number;
  overnightShock5Display?: number;
  maxSingleNameCapPct?: number;
}): PortfolioExposureSummary {
  const effectiveCapPct =
    typeof maxSingleNameCapPct === "number" &&
    Number.isFinite(maxSingleNameCapPct) &&
    maxSingleNameCapPct > 0
      ? Math.round(maxSingleNameCapPct)
      : SINGLE_STOCK_CAP_PCT;
  const safeFx =
    Number.isFinite(fxRate) && fxRate > 0 ? fxRate : DEFAULT_USD_HKD_FX;
  const safeUsdCash =
    Number.isFinite(idleCashUsd) && idleCashUsd > 0 ? idleCashUsd : 0;
  const safeHkdCash =
    Number.isFinite(idleCashHkd) && idleCashHkd > 0 ? idleCashHkd : 0;

  const isHkd = displayCurrency === "HKD";
  const cashValueDisplay = round2(
    isHkd
      ? safeHkdCash + safeUsdCash * safeFx
      : safeUsdCash + safeHkdCash / safeFx,
  );

  let hkexValueDisplay = 0;
  let usValueDisplay = 0;
  let hkexCount = 0;
  let usCount = 0;
  const hkexTickers: string[] = [];
  const usTickers: string[] = [];

  const normalizedRows: Array<{
    ticker: string;
    market: "HKEX" | "US";
    currency: PortfolioCurrency;
    valueDisplay: number;
    unrealizedPnlPct: number;
    hasStop: boolean;
  }> = [];

  for (const row of rows) {
    const ticker = row.ticker.trim().toUpperCase();
    if (!ticker) continue;
    const rawVal = isHkd ? row.marketValueHkd : row.marketValueUsd;
    const valueDisplay =
      typeof rawVal === "number" && Number.isFinite(rawVal) && rawVal > 0
        ? round2(rawVal)
        : 0;
    const isHk = row.currency === "HKD" || ticker.endsWith(".HK");
    const market: "HKEX" | "US" = isHk ? "HKEX" : "US";
    const hasStop =
      row.stopPrice != null &&
      Number.isFinite(row.stopPrice) &&
      row.stopPrice > 0;

    if (isHk) {
      hkexValueDisplay += valueDisplay;
      hkexCount += 1;
      hkexTickers.push(ticker);
    } else {
      usValueDisplay += valueDisplay;
      usCount += 1;
      usTickers.push(ticker);
    }

    normalizedRows.push({
      ticker,
      market,
      currency: row.currency,
      valueDisplay,
      unrealizedPnlPct: Number.isFinite(row.unrealizedPnlPct)
        ? round1(row.unrealizedPnlPct)
        : 0,
      hasStop,
    });
  }

  hkexValueDisplay = round2(hkexValueDisplay);
  usValueDisplay = round2(usValueDisplay);
  const investedValueDisplay = round2(hkexValueDisplay + usValueDisplay);
  const totalEquityDisplay = round2(investedValueDisplay + cashValueDisplay);

  const hkexRatioPct =
    totalEquityDisplay > 0 ? (hkexValueDisplay / totalEquityDisplay) * 100 : 0;
  const usRatioPct =
    totalEquityDisplay > 0 ? (usValueDisplay / totalEquityDisplay) * 100 : 0;
  const cashRatioPct =
    totalEquityDisplay > 0 ? (cashValueDisplay / totalEquityDisplay) * 100 : 0;

  const hkexPct = round1(hkexRatioPct);
  const usPct = round1(usRatioPct);
  const cashPct = round1(cashRatioPct);

  const rankedHoldings: RankedExposureHolding[] = normalizedRows
    .map((item) => {
      const weightOfTotalPct =
        totalEquityDisplay > 0
          ? round1((item.valueDisplay / totalEquityDisplay) * 100)
          : 0;
      const weightOfInvestedPct =
        investedValueDisplay > 0
          ? round1((item.valueDisplay / investedValueDisplay) * 100)
          : 0;
      return {
        ...item,
        weightOfTotalPct,
        weightOfInvestedPct,
        exceedsCap: weightOfTotalPct > effectiveCapPct,
      };
    })
    .sort((a, b) => {
      if (b.valueDisplay !== a.valueDisplay) {
        return b.valueDisplay - a.valueDisplay;
      }
      return a.ticker.localeCompare(b.ticker);
    });

  const overCapHoldings = rankedHoldings.filter((h) => h.exceedsCap);
  const maxHolding = rankedHoldings[0] ?? null;

  const totalHoldingsCount = rankedHoldings.length;
  const protectedCount = rankedHoldings.filter((h) => h.hasStop).length;
  const stopCoveragePct =
    totalHoldingsCount > 0
      ? Math.round((protectedCount / totalHoldingsCount) * 100)
      : 0;

  const top2Tickers: [string, string] | null =
    rankedHoldings.length >= 2
      ? [rankedHoldings[0].ticker, rankedHoldings[1].ticker]
      : null;
  const compareTop2Href = top2Tickers
    ? `/tickers?ticker=${encodeURIComponent(top2Tickers[0])}&compare=${encodeURIComponent(top2Tickers[1])}`
    : null;

  const effectiveShock5Display =
    typeof overnightShock5Display === "number" &&
    Number.isFinite(overnightShock5Display) &&
    overnightShock5Display >= 0
      ? round2(overnightShock5Display)
      : round2(investedValueDisplay * 0.05);
  const overnightShock5Pct =
    totalEquityDisplay > 0
      ? round1((effectiveShock5Display / totalEquityDisplay) * 100)
      : 0;

  return {
    hkexValueDisplay,
    usValueDisplay,
    cashValueDisplay,
    investedValueDisplay,
    totalEquityDisplay,
    hkexPct,
    usPct,
    cashPct,
    hkexRatioPct,
    usRatioPct,
    cashRatioPct,
    hkexCount,
    usCount,
    hkexTickers,
    usTickers,
    rankedHoldings,
    overCapHoldings,
    maxHolding,
    singleStockCapPct: effectiveCapPct,
    protectedCount,
    totalHoldingsCount,
    stopCoveragePct,
    compareTop2Href,
    top2Tickers,
    overnightShock5Display: effectiveShock5Display,
    overnightShock5Pct,
  };
}

export function PortfolioExposureCard({
  rows,
  idleCashUsd,
  idleCashHkd,
  displayCurrency,
  fxRate,
  unrealizedPnlDisplay,
  unrealizedPnlPct,
  overnightShock5Display,
  onSimulateTrim,
}: PortfolioExposureCardProps) {
  const magneticBucketProps = useMagneticPointerProps<HTMLButtonElement>();
  const riskProfile = usePersonalRiskProfile();
  const singleNameCapPct = riskProfile.customized
    ? riskProfile.maxSingleNameCapPct
    : SINGLE_STOCK_CAP_PCT;

  // Privacy-safe by default: mask exact balances so users never accidentally leak $ amounts.
  const [maskBalances, setMaskBalances] = useState<boolean>(true);
  const [hoveredBucket, setHoveredBucket] = useState<ExposureBucketKey | null>(
    null,
  );
  const [pinnedBucket, setPinnedBucket] = useState<ExposureBucketKey | null>(
    null,
  );
  const [savedPng, setSavedPng] = useState<boolean>(false);

  const savedTimerRef = useRef<number | null>(null);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = null;
      }
    };
  }, []);

  const exposure = useMemo(
    () =>
      computePortfolioExposure({
        rows,
        idleCashUsd,
        idleCashHkd,
        displayCurrency,
        fxRate,
        overnightShock5Display,
        maxSingleNameCapPct: singleNameCapPct,
      }),
    [
      rows,
      idleCashUsd,
      idleCashHkd,
      displayCurrency,
      fxRate,
      overnightShock5Display,
      singleNameCapPct,
    ],
  );

  if (rows.length === 0) return null;

  const displayPrefix: "$" | "HK$" = displayCurrency === "HKD" ? "HK$" : "$";
  const activeBucket = hoveredBucket ?? pinnedBucket;
  const primaryOverCap = exposure.overCapHoldings[0] ?? null;

  function handleToggleMask() {
    setMaskBalances((prev) => !prev);
    playDeskSound("tick");
  }

  function handleTogglePinBucket(bucket: ExposureBucketKey) {
    setPinnedBucket((prev) => (prev === bucket ? null : bucket));
    playDeskSound("tick");
  }

  function handleSimulateTrimClick(ticker: string) {
    playDeskSound("tick");
    if (typeof document !== "undefined") {
      const target = document.getElementById("portfolio-rebalance-card");
      if (target && typeof target.scrollIntoView === "function") {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    onSimulateTrim?.(ticker);
  }

  async function handleShareHealthCard() {
    playDeskSound("tick");

    const topHoldings: PortfolioHealthTopHolding[] = exposure.rankedHoldings
      .slice(0, 4)
      .map((item) => ({
        ticker: item.ticker,
        market: item.market,
        weightPct: item.weightOfTotalPct,
        pnlPct: item.unrealizedPnlPct,
        hasStop: item.hasStop,
      }));

    const ok = await downloadPortfolioHealthShareCardPng({
      displayCurrency,
      totalEquity: exposure.totalEquityDisplay,
      unrealizedPnl: unrealizedPnlDisplay,
      unrealizedPnlPct,
      hkexPct: exposure.hkexPct,
      usPct: exposure.usPct,
      cashPct: exposure.cashPct,
      protectedCount: exposure.protectedCount,
      totalHoldingsCount: exposure.totalHoldingsCount,
      overnightShock5Pct: -exposure.overnightShock5Pct,
      overnightShock5Amount: exposure.overnightShock5Display,
      topHoldings,
      maxSingleNameTicker: exposure.maxHolding?.ticker ?? null,
      maxSingleNamePct: exposure.maxHolding?.weightOfTotalPct ?? null,
      fxRate,
      maskBalances,
    });

    if (!mountedRef.current || !ok) return;

    setSavedPng(true);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedPng(false);
      }
      savedTimerRef.current = null;
    }, 2000);
  }

  const buckets: ReadonlyArray<{
    key: ExposureBucketKey;
    label: string;
    pct: number;
    ratioPct: number;
    valueDisplay: number;
    color: string;
    subtext: string;
    detailText: string;
  }> = [
    {
      key: "hkex",
      label: "HKEX Equity",
      pct: exposure.hkexPct,
      ratioPct: exposure.hkexRatioPct,
      valueDisplay: exposure.hkexValueDisplay,
      color: BUCKET_COLORS.hkex,
      subtext:
        exposure.hkexCount === 1
          ? "1 HKEX holding"
          : `${exposure.hkexCount} HKEX holdings`,
      detailText:
        exposure.hkexCount > 0
          ? `HKEX Equity · ${fmtWholeMoney(exposure.hkexValueDisplay, displayPrefix)} (${exposure.hkexPct.toFixed(1)}%) · ${exposure.hkexTickers.join(", ")}`
          : `HKEX Equity · ${fmtWholeMoney(0, displayPrefix)} (0.0%) · No HKEX positions`,
    },
    {
      key: "us",
      label: "US Equity",
      pct: exposure.usPct,
      ratioPct: exposure.usRatioPct,
      valueDisplay: exposure.usValueDisplay,
      color: BUCKET_COLORS.us,
      subtext:
        exposure.usCount === 1
          ? "1 US holding"
          : `${exposure.usCount} US holdings`,
      detailText:
        exposure.usCount > 0
          ? `US Equity · ${fmtWholeMoney(exposure.usValueDisplay, displayPrefix)} (${exposure.usPct.toFixed(1)}%) · ${exposure.usTickers.join(", ")}`
          : `US Equity · ${fmtWholeMoney(0, displayPrefix)} (0.0%) · No US positions`,
    },
    {
      key: "cash",
      label: "Idle Cash",
      pct: exposure.cashPct,
      ratioPct: exposure.cashRatioPct,
      valueDisplay: exposure.cashValueDisplay,
      color: BUCKET_COLORS.cash,
      subtext: "Dry powder buffer",
      detailText: `Idle Cash · ${fmtWholeMoney(exposure.cashValueDisplay, displayPrefix)} (${exposure.cashPct.toFixed(1)}%) · HKD ${fmtWholeMoney(idleCashHkd, "HK$")} + USD ${fmtWholeMoney(idleCashUsd, "$")}`,
    },
  ];

  const activeBucketObj =
    activeBucket != null
      ? buckets.find((bucket) => bucket.key === activeBucket) ?? null
      : null;

  return (
    <section
      data-testid="portfolio-exposure-card"
      aria-label="Smart Portfolio Exposure and Concentration Guard"
      className="min-w-0 max-w-full rounded-2xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-5 sm:p-6 shadow-xs space-y-4"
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
            <PieChart className="size-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="al-eyebrow">Exposure &amp; Concentration Guard</div>
            <h2 className="mt-0.5 text-base font-bold text-[var(--al-on-surface)]">
              Market Split &amp; Portfolio Health Snapshot
            </h2>
            <p
              className="mt-0.5 text-xs"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              HKEX / US / Cash balance, {singleNameCapPct}% single-name guard, stop coverage, and privacy-safe 1200×630 PNG export.
            </p>
          </div>
        </div>

        {/* Actions: Compare Top 2 + Privacy Toggle + Share Health PNG */}
        <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-2">
          {exposure.compareTop2Href && exposure.top2Tickers && (
            <Link
              href={exposure.compareTop2Href}
              data-testid="exposure-compare-top2-link"
              title={`Compare ${exposure.top2Tickers[0]} vs ${exposure.top2Tickers[1]}`}
              className="al-chip-btn max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <GitCompareArrows
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Compare Top 2</span>
            </Link>
          )}

          <button
            type="button"
            data-testid="portfolio-share-mask-toggle"
            aria-pressed={maskBalances}
            data-active={maskBalances ? "true" : "false"}
            onClick={handleToggleMask}
            title="Hide exact dollar & HKD balances in the shared PNG card (% metrics only)"
            className="al-chip-btn max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
          >
            {maskBalances ? (
              <EyeOff
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
            ) : (
              <Eye className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>Hide $ (% only)</span>
          </button>

          <button
            type="button"
            data-testid="portfolio-share-card-btn"
            onClick={() => void handleShareHealthCard()}
            className="al-chip-btn max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            style={
              savedPng
                ? {
                    backgroundColor: "var(--al-green-bg)",
                    color: "var(--al-green-fg)",
                    borderColor:
                      "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                  }
                : undefined
            }
          >
            {savedPng ? (
              <span>✓ Saved PNG</span>
            ) : (
              <>
                <Share2
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Share Health</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Concentration Guard + Stop Protection Coverage Badges */}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {primaryOverCap ? (
          <>
            <div
              data-testid="exposure-concentration-warning"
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
              <span className="font-mono tabular-nums">
                {primaryOverCap.ticker} {primaryOverCap.weightOfTotalPct.toFixed(1)}% · Above {singleNameCapPct}% single-name cap
                {exposure.overCapHoldings.length > 1
                  ? ` (+${exposure.overCapHoldings.length - 1} more)`
                  : ""}
              </span>
            </div>

            {onSimulateTrim && (
              <button
                type="button"
                data-testid="exposure-trim-sim-btn"
                title={`Simulate trimming ${primaryOverCap.ticker} in Position Rebalance Simulator`}
                onClick={() => handleSimulateTrimClick(primaryOverCap.ticker)}
                className="al-chip-btn al-print-hide print:hidden whitespace-nowrap px-2.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                style={{
                  borderColor:
                    "color-mix(in srgb, var(--al-gold) 45%, var(--al-outline))",
                  color: "var(--al-gold)",
                }}
              >
                <ArrowDownRight
                  className="size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>Trim Sim →</span>
              </button>
            )}
          </>
        ) : (
          <div
            data-testid="exposure-concentration-balanced"
            className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-lg border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-1.5 text-xs font-semibold"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <ShieldCheck
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-green-fg)" }}
              aria-hidden="true"
            />
            <span className="font-mono tabular-nums">
              Balanced · Max single-name{" "}
              {(exposure.maxHolding?.weightOfTotalPct ?? 0).toFixed(1)}% (≤
              {singleNameCapPct}% cap)
            </span>
          </div>
        )}

        <div
          data-testid="exposure-stop-coverage"
          className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-1.5 font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)]"
        >
          {exposure.protectedCount === exposure.totalHoldingsCount ? (
            <ShieldCheck
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-green-fg)" }}
              aria-hidden="true"
            />
          ) : (
            <ShieldAlert
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-amber-fg)" }}
              aria-hidden="true"
            />
          )}
          <span>
            {exposure.protectedCount} / {exposure.totalHoldingsCount} holdings protected
          </span>
          <span style={{ color: "var(--al-on-surface-muted)" }}>
            ({exposure.stopCoveragePct}%)
          </span>
        </div>
      </div>

      {/* Market & Cash Split Allocation Ribbon */}
      <div className="space-y-2.5">
        <div
          data-testid="exposure-allocation-ribbon"
          role="img"
          aria-label={`Allocation split: HKEX ${exposure.hkexPct.toFixed(1)}%, US ${exposure.usPct.toFixed(1)}%, Idle Cash ${exposure.cashPct.toFixed(1)}%`}
          className="flex h-3.5 w-full overflow-hidden rounded-full border border-[var(--al-outline)] bg-slate-100 dark:bg-[#0f172a]"
        >
          {buckets.map((bucket) => {
            if (bucket.ratioPct <= 0) return null;
            const isActive = activeBucket === bucket.key;
            const isDimmed = activeBucket !== null && !isActive;
            return (
              <div
                key={`seg-${bucket.key}`}
                data-testid={`exposure-ribbon-segment-${bucket.key}`}
                style={{
                  width: `${bucket.ratioPct}%`,
                  backgroundColor: bucket.color,
                  opacity: isDimmed ? 0.35 : 1,
                }}
                onMouseEnter={() => setHoveredBucket(bucket.key)}
                onMouseLeave={() => setHoveredBucket(null)}
                onClick={() => handleTogglePinBucket(bucket.key)}
                className="h-full cursor-pointer transition-opacity duration-150"
                title={`${bucket.label}: ${bucket.pct.toFixed(1)}%`}
              />
            );
          })}
        </div>

        {/* 3 Interactive Bucket Cards with AnimatedNumber Percentages */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {buckets.map((bucket) => {
            const isActive = activeBucket === bucket.key;
            return (
              <button
                key={bucket.key}
                type="button"
                {...magneticBucketProps}
                data-testid={`exposure-bucket-${bucket.key}`}
                data-highlighted={isActive ? "true" : "false"}
                aria-pressed={pinnedBucket === bucket.key}
                onMouseEnter={() => setHoveredBucket(bucket.key)}
                onMouseLeave={() => setHoveredBucket(null)}
                onFocus={() => setHoveredBucket(bucket.key)}
                onBlur={() => setHoveredBucket(null)}
                onClick={() => handleTogglePinBucket(bucket.key)}
                className={cn(
                  "al-magnetic-card min-w-0 rounded-xl border bg-slate-50 dark:bg-[#1e293b] p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                  isActive
                    ? "border-[var(--al-gold)]"
                    : "border-[var(--al-outline)]",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--al-on-surface)]">
                    <span
                      aria-hidden="true"
                      className="inline-block size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: bucket.color }}
                    />
                    <span>{bucket.label}</span>
                  </span>
                  <span
                    data-testid={`exposure-pct-${bucket.key}`}
                    className="font-mono text-sm font-extrabold tabular-nums text-[var(--al-on-surface)]"
                  >
                    <AnimatedNumber
                      value={bucket.pct}
                      durationMs={160}
                      format={(val) => `${val.toFixed(1)}%`}
                    />
                  </span>
                </div>
                <div
                  className="mt-1 flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  <span>{bucket.subtext}</span>
                  <span>
                    {fmtWholeMoney(bucket.valueDisplay, displayPrefix)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Interactive Bucket Breakdown Strip */}
        <div
          data-testid="exposure-bucket-detail"
          className="rounded-lg border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3 py-2 font-mono text-[11px] tabular-nums text-[var(--al-on-surface)]"
        >
          {activeBucketObj ? (
            <span>{activeBucketObj.detailText}</span>
          ) : (
            <span style={{ color: "var(--al-on-surface-muted)" }}>
              Hover or focus a bucket to inspect breakdown · HKEX{" "}
              {exposure.hkexPct.toFixed(1)}% · US {exposure.usPct.toFixed(1)}% ·
              Cash {exposure.cashPct.toFixed(1)}%
            </span>
          )}
        </div>
      </div>

      {/* Single-Stock Weight Breakdown (% of Total & % of Invested Equity) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="al-eyebrow">
            Single-Name Weights ({singleNameCapPct}% cap)
          </span>
          <span
            className="font-mono text-[11px]"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            % of total equity · % of invested equity
          </span>
        </div>

        <div
          data-testid="exposure-holding-weights"
          className="flex min-w-0 flex-wrap items-center gap-2"
        >
          {exposure.rankedHoldings.map((holding) => (
            <div
              key={holding.ticker}
              data-testid={`exposure-weight-${holding.ticker}`}
              className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-lg border bg-slate-50 dark:bg-[#1e293b] px-2.5 py-1.5 font-mono text-[11px] tabular-nums"
              style={{
                borderColor: holding.exceedsCap
                  ? "color-mix(in srgb, var(--al-amber-bold) 45%, transparent)"
                  : "var(--al-outline)",
              }}
            >
              <span
                aria-hidden="true"
                className="inline-block size-2 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    holding.market === "HKEX"
                      ? BUCKET_COLORS.hkex
                      : BUCKET_COLORS.us,
                }}
              />
              <strong className="font-bold text-[var(--al-on-surface)]">
                {holding.ticker}
              </strong>
              <span
                className="font-bold"
                style={{
                  color: holding.exceedsCap
                    ? "var(--al-amber-fg)"
                    : "var(--al-on-surface)",
                }}
              >
                {holding.weightOfTotalPct.toFixed(1)}%
              </span>
              <span style={{ color: "var(--al-on-surface-muted)" }}>
                ({holding.weightOfInvestedPct.toFixed(1)}% inv)
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
