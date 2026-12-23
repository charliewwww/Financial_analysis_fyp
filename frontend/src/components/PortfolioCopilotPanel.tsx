"use client";

import Link from "next/link";
import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  BellRing,
  Briefcase,
  Copy,
  Plus,
  Printer,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { Pill, type PillVariant } from "@/components/primitives";
import * as api from "@/lib/api";
import type { MarketCatalystItem } from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import {
  armTickerPlanAlerts,
  useLevelAlerts,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  buildPortfolioCopilotMarkdown,
  clearPortfolioState,
  DEFAULT_USD_HKD_FX,
  evaluatePortfolioPrescriptions,
  inferPortfolioCurrency,
  loadSampleHkUsPortfolio,
  normalizePortfolioTicker,
  recommendIdleCashDeployment,
  removePortfolioHolding,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
  usePortfolioState,
  type HoldingPrescriptionAction,
  type HoldingPrescriptionRow,
  type IdleCashRecommendation,
  type PortfolioCurrency,
} from "@/lib/portfolio-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";
import type { SignalCard } from "@/types/api";

const ACTION_META: Readonly<
  Record<
    HoldingPrescriptionAction,
    { label: string; variant: PillVariant }
  >
> = {
  STOP_AT_RISK: { label: "STOP AT RISK", variant: "red" },
  TRIM_PROTECT: { label: "TRIM / PROTECT", variant: "amber" },
  ADD_PULLBACK: { label: "ADD PULLBACK", variant: "green" },
  HOLD: { label: "HOLD", variant: "gray" },
};

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function fmtPrice(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  return `${prefix}${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtWholeMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0`;
  return `${prefix}${Math.round(Math.abs(value)).toLocaleString("en-US")}`;
}

function fmtSignedMoney(value: number, prefix: "$" | "HK$"): string {
  if (!Number.isFinite(value)) return `${prefix}0.00`;
  const rounded = round2(value);
  if (rounded === 0) return `${prefix}0.00`;
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${prefix}${Math.abs(rounded).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtSignedPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0%";
  const rounded = Math.round((value + Number.EPSILON) * 10) / 10;
  if (rounded === 0) return "0.0%";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(1)}%`;
}

function signedPnlColor(value: number): string {
  if (value > 0) return "var(--al-green-fg)";
  if (value < 0) return "var(--al-red-fg)";
  return "var(--al-on-surface-muted)";
}

function copyWithTextareaFallback(text: string): boolean {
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

function hasArmedStop(
  ticker: string,
  alerts: readonly LevelAlertRule[],
): boolean {
  const sym = normalizePortfolioTicker(ticker);
  return alerts.some(
    (rule) =>
      normalizePortfolioTicker(rule.ticker) === sym && rule.kind === "stop",
  );
}

function hasArmedEntry(
  ticker: string,
  alerts: readonly LevelAlertRule[],
): boolean {
  const sym = normalizePortfolioTicker(ticker);
  return alerts.some(
    (rule) =>
      normalizePortfolioTicker(rule.ticker) === sym && rule.kind === "entry",
  );
}

export function PortfolioCopilotPanel() {
  const portfolio = usePortfolioState();
  const levelAlerts = useLevelAlerts();
  const magneticCardProps = useMagneticPointerProps<HTMLDivElement>();

  const [displayCurrency, setDisplayCurrency] =
    useState<PortfolioCurrency>("HKD");
  const [fxRate, setFxRate] = useState<number>(DEFAULT_USD_HKD_FX);
  const [fxSourceLive, setFxSourceLive] = useState<boolean>(false);
  const [cardsByTicker, setCardsByTicker] = useState<
    Record<string, SignalCard[]>
  >({});
  const [liveQuotesByTicker, setLiveQuotesByTicker] = useState<
    Record<string, number>
  >({});
  const [catalystsByTicker, setCatalystsByTicker] = useState<
    Record<string, MarketCatalystItem>
  >({});

  // Quick-add / edit holding form state
  const [tickerInput, setTickerInput] = useState("");
  const [sharesInput, setSharesInput] = useState("");
  const [avgCostInput, setAvgCostInput] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  // Copy Plan feedback state
  const [copiedPlan, setCopiedPlan] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  // Hydrate live signals, US & HK quotes, and FX rate safely on mount.
  useEffect(() => {
    let cancelled = false;

    const safeCall = <T,>(fn: (() => Promise<T>) | undefined): Promise<T | null> => {
      if (typeof fn !== "function") return Promise.resolve(null);
      try {
        const res = fn();
        if (!res || typeof res.then !== "function") return Promise.resolve(null);
        return res.catch(() => null);
      } catch {
        return Promise.resolve(null);
      }
    };

    void Promise.all([
      safeCall(() => api.fetchSignals({ page: 1, page_size: 100 })),
      safeCall(() => api.fetchMarketQuotes("us")),
      safeCall(() => api.fetchMarketQuotes("hk")),
      safeCall(() => api.fetchMarketFx()),
    ]).then(([signalsRes, usQuotesRes, hkQuotesRes, fxRes]) => {
      if (cancelled) return;

      if (signalsRes && Array.isArray(signalsRes.items)) {
        const grouped: Record<string, SignalCard[]> = {};
        for (const card of signalsRes.items) {
          if (!card || typeof card.ticker !== "string") continue;
          const sym = normalizePortfolioTicker(card.ticker);
          if (!sym) continue;
          if (!grouped[sym]) grouped[sym] = [];
          grouped[sym].push(card);
        }
        setCardsByTicker(grouped);
      }

      const nextQuotes: Record<string, number> = {};
      for (const res of [usQuotesRes, hkQuotesRes]) {
        if (!res || !Array.isArray(res.rows)) continue;
        for (const row of res.rows) {
          if (
            row &&
            typeof row.ticker === "string" &&
            typeof row.price === "number" &&
            Number.isFinite(row.price) &&
            row.price > 0
          ) {
            nextQuotes[normalizePortfolioTicker(row.ticker)] = row.price;
          }
        }
      }
      if (Object.keys(nextQuotes).length > 0) {
        setLiveQuotesByTicker(nextQuotes);
      }

      if (
        fxRes &&
        typeof fxRes.rate === "number" &&
        Number.isFinite(fxRes.rate) &&
        fxRes.rate > 0
      ) {
        setFxRate(fxRes.rate);
        setFxSourceLive(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Hydrate catalysts for held tickers + top covered tickers (capped at 20).
  const catalystTickersKey = useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();
    for (const h of portfolio.holdings) {
      const sym = normalizePortfolioTicker(h.ticker);
      if (sym && !seen.has(sym)) {
        seen.add(sym);
        ordered.push(sym);
      }
    }
    for (const sym of Object.keys(cardsByTicker)) {
      if (ordered.length >= 20) break;
      if (sym && !seen.has(sym)) {
        seen.add(sym);
        ordered.push(sym);
      }
    }
    return ordered.slice(0, 20).join(",");
  }, [portfolio.holdings, cardsByTicker]);

  useEffect(() => {
    if (!catalystTickersKey) return;
    if (typeof api.fetchMarketCatalysts !== "function") return;
    const tickers = catalystTickersKey.split(",").filter(Boolean);
    if (tickers.length === 0) return;

    let cancelled = false;
    let pending: unknown;
    try {
      pending = api.fetchMarketCatalysts(tickers);
    } catch {
      return;
    }
    if (
      !pending ||
      typeof (pending as PromiseLike<api.MarketCatalystsResponse>).then !==
        "function"
    ) {
      return;
    }

    void Promise.resolve(pending as PromiseLike<api.MarketCatalystsResponse>)
      .then((res) => {
        if (cancelled || !res || !Array.isArray(res.items)) return;
        const map: Record<string, MarketCatalystItem> = {};
        for (const item of res.items) {
          if (!item || typeof item.ticker !== "string") continue;
          const sym = normalizePortfolioTicker(item.ticker);
          if (sym) map[sym] = item;
        }
        if (Object.keys(map).length > 0) {
          setCatalystsByTicker((prev) => ({ ...prev, ...map }));
        }
      })
      .catch(() => {
        /* graceful offline fallback */
      });

    return () => {
      cancelled = true;
    };
  }, [catalystTickersKey]);

  const evaluation = useMemo(
    () =>
      evaluatePortfolioPrescriptions({
        state: portfolio,
        cardsByTicker,
        liveQuotesByTicker,
        catalystsByTicker,
        fxRate,
      }),
    [portfolio, cardsByTicker, liveQuotesByTicker, catalystsByTicker, fxRate],
  );

  const recommendations = useMemo(
    () =>
      recommendIdleCashDeployment({
        state: portfolio,
        cardsByTicker,
        liveQuotesByTicker,
        catalystsByTicker,
        fxRate,
        existingWeightByTicker: evaluation.weightByTicker,
      }),
    [
      portfolio,
      cardsByTicker,
      liveQuotesByTicker,
      catalystsByTicker,
      fxRate,
      evaluation.weightByTicker,
    ],
  );

  const isEmpty = portfolio.holdings.length === 0;
  const isHkd = displayCurrency === "HKD";
  const displayPrefix: "$" | "HK$" = isHkd ? "HK$" : "$";
  const altPrefix: "$" | "HK$" = isHkd ? "$" : "HK$";

  const totalEquityDisplay = isHkd
    ? evaluation.totalEquityHkd
    : evaluation.totalEquityUsd;
  const totalEquityAlt = isHkd
    ? evaluation.totalEquityUsd
    : evaluation.totalEquityHkd;
  const totalPnlDisplay = isHkd
    ? evaluation.totalUnrealizedPnlHkd
    : evaluation.totalUnrealizedPnlUsd;
  const totalCostDisplay = isHkd
    ? evaluation.totalCostBasisHkd
    : evaluation.totalCostBasisUsd;
  const totalIdleCashDisplay = isHkd
    ? evaluation.idleCashHkdTotal
    : evaluation.idleCashUsdTotal;
  const shock3Display = isHkd
    ? evaluation.overnightShock3Hkd
    : evaluation.overnightShock3Usd;
  const shock5Display = isHkd
    ? evaluation.overnightShock5Hkd
    : evaluation.overnightShock5Usd;

  const detectedFormCurrency = inferPortfolioCurrency(tickerInput);
  const formCurrencyPrefix: "$" | "HK$" =
    detectedFormCurrency === "HKD" ? "HK$" : "$";

  const printDateStamp = new Date().toISOString().slice(0, 10);

  function handleToggleCurrency() {
    setDisplayCurrency((prev) => (prev === "HKD" ? "USD" : "HKD"));
    playDeskSound("tick");
  }

  function handleSubmitHolding(e: React.FormEvent) {
    e.preventDefault();
    const sym = normalizePortfolioTicker(tickerInput);
    const shares = Number(sharesInput);
    const avgCost = Number(avgCostInput);

    if (!sym) {
      setFormError("Enter a valid US or HKEX ticker (e.g. NVDA or 0700.HK).");
      return;
    }
    if (!Number.isFinite(shares) || shares <= 0) {
      setFormError("Shares must be greater than 0.");
      return;
    }
    if (!Number.isFinite(avgCost) || avgCost <= 0) {
      setFormError("Average cost must be greater than 0.");
      return;
    }

    upsertPortfolioHolding({
      ticker: sym,
      shares,
      avgCost,
      currency: inferPortfolioCurrency(sym),
    });
    playDeskSound("complete");
    setTickerInput("");
    setSharesInput("");
    setAvgCostInput("");
    setFormError(null);
  }

  function handleCashChange(field: "idleCashUsd" | "idleCashHkd", raw: string) {
    const cleaned = raw.trim();
    if (cleaned === "") {
      setPortfolioIdleCash({ [field]: 0 });
      return;
    }
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    setPortfolioIdleCash({ [field]: parsed });
  }

  function handleArmHoldingStop(row: HoldingPrescriptionRow) {
    const sym = row.ticker;
    const stopPrice =
      row.stopPrice != null && row.stopPrice > 0
        ? row.stopPrice
        : round2(row.spotPrice * 0.94);

    const existingForTicker = levelAlerts.filter(
      (rule) => normalizePortfolioTicker(rule.ticker) === sym,
    );
    const existingEntry = existingForTicker.find(
      (rule) => rule.kind === "entry",
    );
    const existingTarget = existingForTicker.find(
      (rule) => rule.kind === "target",
    );

    armTickerPlanAlerts({
      ticker: sym,
      currencyPrefix: row.currencyPrefix,
      entryPrice: existingEntry?.price ?? 0,
      entryLabel: existingEntry?.label,
      stopPrice,
      targetPrice: row.targetPrice ?? existingTarget?.price ?? 0,
      armedSpot: row.spotPrice,
    });
    playDeskSound("arm");
  }

  function handleArmRecommendationPullback(rec: IdleCashRecommendation) {
    const stopPrice =
      rec.stopPrice != null && rec.stopPrice > 0
        ? rec.stopPrice
        : round2(rec.pullbackEntry * 0.94);

    armTickerPlanAlerts({
      ticker: rec.ticker,
      currencyPrefix: rec.currencyPrefix,
      entryPrice: rec.pullbackEntry,
      entryLabel: "Pullback Entry",
      stopPrice,
      targetPrice: rec.targetPrice ?? 0,
      armedSpot: rec.spotPrice,
    });
    playDeskSound("arm");
  }

  async function handleCopyPlan() {
    const markdown = buildPortfolioCopilotMarkdown(
      evaluation,
      recommendations,
      displayCurrency,
      fxRate,
    );
    if (!markdown) return;

    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }
    if (!copied) {
      copyWithTextareaFallback(markdown);
    }

    if (!mountedRef.current) return;
    setCopiedPlan(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedPlan(false);
      }
      copyTimerRef.current = null;
    }, 2000);
  }

  function handlePrintPlan() {
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  const addHoldingForm = (
    <form
      data-testid="portfolio-add-form"
      onSubmit={handleSubmitHolding}
      className="print:hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Plus
            className="size-3.5 shrink-0"
            style={{ color: "var(--al-gold)" }}
            aria-hidden="true"
          />
          <span className="al-eyebrow">Add or update holding</span>
        </div>
        <span
          className="font-mono text-[11px] font-semibold"
          style={{ color: "var(--al-on-surface-muted)" }}
        >
          Auto currency:{" "}
          <strong className="text-[var(--al-on-surface)]">
            {detectedFormCurrency} ({formCurrencyPrefix})
          </strong>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[1.2fr_0.9fr_1fr_auto]">
        <label className="flex min-w-0 flex-col gap-1">
          <span className="text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
            Ticker
          </span>
          <input
            type="text"
            data-testid="portfolio-input-ticker"
            value={tickerInput}
            onChange={(e) => {
              setTickerInput(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder="NVDA or 0700.HK"
            className="h-9 w-full min-w-0 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 font-mono text-xs font-semibold uppercase text-[var(--al-on-surface)] placeholder:normal-case placeholder:font-sans placeholder:text-[var(--al-on-surface-muted)] focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25"
          />
        </label>

        <label className="flex min-w-0 flex-col gap-1">
          <span className="text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
            Shares
          </span>
          <input
            type="number"
            step="any"
            min="0"
            data-testid="portfolio-input-shares"
            value={sharesInput}
            onChange={(e) => {
              setSharesInput(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder="200"
            className="h-9 w-full min-w-0 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 font-mono text-xs tabular-nums text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25"
          />
        </label>

        <label className="flex min-w-0 flex-col gap-1">
          <span className="text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
            Avg Cost ({formCurrencyPrefix})
          </span>
          <input
            type="number"
            step="any"
            min="0"
            data-testid="portfolio-input-avg-cost"
            value={avgCostInput}
            onChange={(e) => {
              setAvgCostInput(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder={detectedFormCurrency === "HKD" ? "352.00" : "136.50"}
            className="h-9 w-full min-w-0 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 font-mono text-xs tabular-nums text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25"
          />
        </label>

        <div className="flex items-end">
          <button
            type="submit"
            data-testid="portfolio-submit-holding-btn"
            className="al-gold-gradient inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-bold whitespace-nowrap lg:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
          >
            <Plus className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Add / Update</span>
          </button>
        </div>
      </div>

      {formError && (
        <p
          role="alert"
          className="mt-2 text-xs font-medium"
          style={{ color: "var(--al-red-fg)" }}
        >
          {formError}
        </p>
      )}
    </form>
  );

  return (
    <div
      data-testid="portfolio-copilot-panel"
      className="min-w-0 max-w-full space-y-5 overflow-x-clip"
    >
      {/* Print-Only Institutional Masthead (<section> preserved by @media print) */}
      <section
        data-testid="portfolio-print-masthead"
        aria-label="Personal Portfolio Co-Pilot print masthead"
        className="al-print-block hidden border-b-2 border-[var(--al-gold)] pb-3 mb-4 print:block"
      >
        <div
          aria-hidden="true"
          className="mb-2 h-[2px] w-full"
          style={{ backgroundColor: "var(--al-gold)" }}
        />
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse · Personal Portfolio Co-Pilot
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
              Display:
            </strong>{" "}
            {isHkd ? "HKD (HK$)" : "USD ($)"} @ {fxRate.toFixed(2)} USD/HKD
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Holdings:
            </strong>{" "}
            {evaluation.rows.length}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="font-semibold text-[var(--al-on-surface)]">
              Total Equity:
            </strong>{" "}
            {fmtWholeMoney(totalEquityDisplay, displayPrefix)}
          </span>
        </div>
      </section>

      {/* Main Executive Header Card */}
      <section className="rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div
              className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border"
              style={{
                borderColor:
                  "color-mix(in srgb, var(--al-gold) 35%, var(--al-outline))",
                backgroundColor: "var(--al-gold-container)",
                color: "var(--al-gold)",
              }}
            >
              <Briefcase className="size-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="al-eyebrow">Personal Portfolio Co-Pilot</div>
              <h1 className="mt-0.5 text-xl font-extrabold tracking-tight text-[var(--al-on-surface)] sm:text-2xl">
                Holdings &amp; Idle Cash Desk
              </h1>
              <p
                className="mt-0.5 text-xs"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Action prescriptions, overnight drawdown exposure, and HKEX/US idle-cash sizing.
              </p>
            </div>
          </div>

          {/* Header Controls */}
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              data-testid="portfolio-currency-toggle"
              onClick={handleToggleCurrency}
              title="Switch unified portfolio totals between HK$ and US$"
              className="al-chip-btn max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <ArrowLeftRight
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>{isHkd ? "HK$ Equiv" : "US$ Equiv"}</span>
              <span
                className="font-mono text-[10px]"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                @ {fxRate.toFixed(2)}
                {fxSourceLive ? "" : " est"}
              </span>
            </button>

            <button
              type="button"
              data-testid="portfolio-copy-plan-btn"
              onClick={() => void handleCopyPlan()}
              disabled={isEmpty && recommendations.length === 0}
              className={cn(
                "al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                isEmpty &&
                  recommendations.length === 0 &&
                  "cursor-not-allowed opacity-45",
              )}
              style={
                copiedPlan
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                    }
                  : undefined
              }
            >
              {copiedPlan ? (
                <span>✓ Copied plan</span>
              ) : (
                <>
                  <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy Plan</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="portfolio-print-btn"
              onClick={handlePrintPlan}
              className="al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <Printer className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Print / PDF</span>
            </button>

            {!isEmpty && (
              <button
                type="button"
                data-testid="portfolio-clear-btn"
                onClick={() => clearPortfolioState()}
                title="Clear saved portfolio holdings and idle cash"
                className="al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-2.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                <Trash2 className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {/* Empty State vs Active Portfolio Executive View */}
        {isEmpty ? (
          <div
            data-testid="portfolio-empty-state"
            className="space-y-4 rounded-2xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 sm:p-6"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="al-eyebrow">Quick start</div>
                <h2 className="text-base font-bold text-[var(--al-on-surface)]">
                  What should I do with the stocks &amp; cash I already hold?
                </h2>
                <p
                  className="text-xs"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Load a realistic Hong Kong &amp; US starter book in one click, or enter your own holdings below.
                </p>
              </div>
              <button
                type="button"
                data-testid="portfolio-load-sample-btn"
                onClick={() => {
                  loadSampleHkUsPortfolio();
                  playDeskSound("complete");
                }}
                className="al-gold-gradient inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              >
                <Sparkles className="size-4 shrink-0" aria-hidden="true" />
                <span>Load Sample HK/US Portfolio</span>
              </button>
            </div>

            {addHoldingForm}
          </div>
        ) : (
          <>
            {/* Top Executive KPI Strip */}
            <div
              data-testid="portfolio-kpi-strip"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              {/* KPI 1: Total Portfolio Value */}
              <div
                {...magneticCardProps}
                className="al-magnetic-card al-print-block min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4"
              >
                <div className="al-eyebrow">Total Portfolio Value</div>
                <div
                  data-testid="portfolio-kpi-total-value"
                  className="mt-1.5 font-heading text-2xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
                >
                  <AnimatedNumber
                    value={totalEquityDisplay}
                    format={(val) => fmtWholeMoney(val, displayPrefix)}
                  />
                </div>
                <div
                  className="mt-1 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  <span>
                    ≈ {fmtWholeMoney(totalEquityAlt, altPrefix)} @{" "}
                    {fxRate.toFixed(2)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{evaluation.investedPct.toFixed(0)}% invested</span>
                </div>
              </div>

              {/* KPI 2: Total Unrealized P&L */}
              <div
                {...magneticCardProps}
                className="al-magnetic-card al-print-block min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4"
              >
                <div className="al-eyebrow">Total Unrealized P&amp;L</div>
                <div
                  data-testid="portfolio-kpi-unrealized-pnl"
                  className="mt-1.5 font-heading text-2xl font-extrabold tracking-tight tabular-nums"
                  style={{ color: signedPnlColor(totalPnlDisplay) }}
                >
                  <AnimatedNumber
                    value={totalPnlDisplay}
                    format={(val) => fmtSignedMoney(val, displayPrefix)}
                  />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] tabular-nums">
                  <span
                    className="font-semibold"
                    style={{ color: signedPnlColor(totalPnlDisplay) }}
                  >
                    {fmtSignedPct(evaluation.totalUnrealizedPnlPct)}
                  </span>
                  <span style={{ color: "var(--al-on-surface-muted)" }}>
                    vs {fmtWholeMoney(totalCostDisplay, displayPrefix)} cost
                  </span>
                </div>
              </div>

              {/* KPI 3: Idle Cash Available + Inline USD/HKD Cash Inputs */}
              <div
                {...magneticCardProps}
                className="al-magnetic-card al-print-block min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="al-eyebrow">Idle Cash Available</span>
                  <Pill variant="gold" className="tabular-nums">
                    {evaluation.cashPct.toFixed(1)}% cash
                  </Pill>
                </div>
                <div
                  data-testid="portfolio-kpi-idle-cash"
                  className="mt-1 font-heading text-xl font-extrabold tracking-tight tabular-nums text-[var(--al-on-surface)]"
                >
                  <AnimatedNumber
                    value={totalIdleCashDisplay}
                    format={(val) => fmtWholeMoney(val, displayPrefix)}
                  />
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5 print:hidden">
                  <label className="flex min-w-0 items-center gap-1 rounded-md border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2 py-1">
                    <span className="font-mono text-[10px] font-bold text-[var(--al-on-surface-muted)]">
                      US$
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      aria-label="Idle USD cash"
                      data-testid="portfolio-cash-usd-input"
                      value={portfolio.idleCashUsd}
                      onChange={(e) =>
                        handleCashChange("idleCashUsd", e.target.value)
                      }
                      className="w-full min-w-0 bg-transparent font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)] focus:outline-none"
                    />
                  </label>
                  <label className="flex min-w-0 items-center gap-1 rounded-md border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2 py-1">
                    <span className="font-mono text-[10px] font-bold text-[var(--al-on-surface-muted)]">
                      HK$
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      aria-label="Idle HKD cash"
                      data-testid="portfolio-cash-hkd-input"
                      value={portfolio.idleCashHkd}
                      onChange={(e) =>
                        handleCashChange("idleCashHkd", e.target.value)
                      }
                      className="w-full min-w-0 bg-transparent font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)] focus:outline-none"
                    />
                  </label>
                </div>
              </div>

              {/* KPI 4: Overnight Sleep-Well Drawdown */}
              <div
                {...magneticCardProps}
                className="al-magnetic-card al-print-block min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="al-eyebrow">Overnight Sleep-Well</span>
                  {evaluation.concentrationAlerts.length > 0 ? (
                    <Pill variant="amber">
                      {evaluation.concentrationAlerts.length} &gt;25%
                    </Pill>
                  ) : (
                    <Pill variant="green">Balanced</Pill>
                  )}
                </div>
                <div
                  data-testid="portfolio-kpi-overnight-shock"
                  className="mt-1.5 space-y-1 font-mono tabular-nums"
                >
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span style={{ color: "var(--al-on-surface-muted)" }}>
                      -3% shock
                    </span>
                    <span
                      className="font-bold"
                      style={{ color: "var(--al-amber-fg)" }}
                    >
                      -{fmtWholeMoney(shock3Display, displayPrefix)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span style={{ color: "var(--al-on-surface-muted)" }}>
                      -5% shock
                    </span>
                    <span
                      className="font-bold"
                      style={{ color: "var(--al-red-fg)" }}
                    >
                      -{fmtWholeMoney(shock5Display, displayPrefix)}
                    </span>
                  </div>
                </div>
                <div
                  className="mt-1.5 text-[11px]"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Invested equity shock only (excludes idle cash).
                </div>
              </div>
            </div>

            {/* Concentration Alert Strip (when any holding > 25%) */}
            {evaluation.concentrationAlerts.length > 0 && (
              <div
                data-testid="portfolio-concentration-alert"
                role="status"
                className="flex flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium"
                style={{
                  backgroundColor: "var(--al-amber-bg)",
                  color: "var(--al-amber-fg)",
                  borderColor:
                    "color-mix(in srgb, var(--al-amber-bold) 32%, transparent)",
                }}
              >
                <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                <span>
                  Single-name concentration above 25%:{" "}
                  <strong className="font-mono">
                    {evaluation.concentrationAlerts
                      .map((a) => `${a.ticker} (${a.weightPct.toFixed(1)}%)`)
                      .join(" · ")}
                  </strong>{" "}
                  — consider trimming into strength.
                </span>
              </div>
            )}

            {/* Action Prescription Section */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="al-eyebrow">Action prescriptions</div>
                  <h2 className="mt-0.5 text-sm font-bold text-[var(--al-on-surface)]">
                    Current Holdings ({evaluation.rows.length})
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {evaluation.actionCounts.STOP_AT_RISK > 0 && (
                    <Pill variant="red">
                      {evaluation.actionCounts.STOP_AT_RISK} stop at risk
                    </Pill>
                  )}
                  {evaluation.actionCounts.TRIM_PROTECT > 0 && (
                    <Pill variant="amber">
                      {evaluation.actionCounts.TRIM_PROTECT} trim/protect
                    </Pill>
                  )}
                  {evaluation.actionCounts.ADD_PULLBACK > 0 && (
                    <Pill variant="green">
                      {evaluation.actionCounts.ADD_PULLBACK} add pullback
                    </Pill>
                  )}
                  <Pill variant="gray">
                    {evaluation.actionCounts.HOLD} hold
                  </Pill>
                </div>
              </div>

              {/* Desktop Institutional Table */}
              <div className="hidden overflow-x-auto rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] md:block">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                      <th className="px-3.5 py-2.5">Ticker</th>
                      <th className="px-3 py-2.5 text-right">Position</th>
                      <th className="px-3 py-2.5 text-right">Spot &amp; P&amp;L</th>
                      <th className="px-3 py-2.5 text-right">Weight</th>
                      <th className="px-3 py-2.5">Action Verdict</th>
                      <th className="px-3 py-2.5">Prescription</th>
                      <th className="px-3 py-2.5 text-right print:hidden">
                        Guard
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--al-outline)]">
                    {evaluation.rows.map((row) => {
                      const meta = ACTION_META[row.action];
                      const armed = hasArmedStop(row.ticker, levelAlerts);
                      const effectiveStop =
                        row.stopPrice ?? round2(row.spotPrice * 0.94);

                      return (
                        <tr
                          key={row.holding.id}
                          data-testid={`portfolio-row-${row.ticker}`}
                          className="transition-colors hover:bg-[var(--al-hover)]"
                        >
                          <td className="px-3.5 py-3 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                href={`/tickers?ticker=${encodeURIComponent(row.ticker)}`}
                                className="font-mono text-xs font-extrabold text-[var(--al-on-surface)] underline-offset-2 hover:text-[var(--al-gold)] hover:underline"
                              >
                                {row.ticker}
                              </Link>
                              <span className="rounded border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-1.5 py-0.5 font-mono text-[9px] font-bold text-[var(--al-on-surface-muted)]">
                                {row.currency === "HKD" ? "HKEX" : "US"}
                              </span>
                            </div>
                            {row.daysToEarnings != null &&
                              row.daysToEarnings >= 0 &&
                              row.daysToEarnings <= 14 && (
                                <div
                                  className="mt-1 font-mono text-[10px] font-semibold"
                                  style={{ color: "var(--al-amber-fg)" }}
                                >
                                  Earnings {row.daysToEarnings}d
                                </div>
                              )}
                          </td>

                          <td className="px-3 py-3 text-right align-top font-mono tabular-nums">
                            <div className="font-semibold text-[var(--al-on-surface)]">
                              {row.shares.toLocaleString("en-US")} sh
                            </div>
                            <div
                              className="text-[11px]"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              @ {fmtPrice(row.avgCost, row.currencyPrefix)}
                            </div>
                          </td>

                          <td className="px-3 py-3 text-right align-top font-mono tabular-nums">
                            <div className="font-semibold text-[var(--al-on-surface)]">
                              {fmtPrice(row.spotPrice, row.currencyPrefix)}
                            </div>
                            <div
                              className="text-[11px] font-semibold"
                              style={{ color: signedPnlColor(row.unrealizedPnl) }}
                            >
                              {fmtSignedMoney(
                                row.unrealizedPnl,
                                row.currencyPrefix,
                              )}{" "}
                              ({fmtSignedPct(row.unrealizedPnlPct)})
                            </div>
                          </td>

                          <td className="px-3 py-3 text-right align-top font-mono tabular-nums">
                            <span
                              className="font-bold"
                              style={{
                                color:
                                  row.weightPct > 25
                                    ? "var(--al-amber-fg)"
                                    : "var(--al-on-surface)",
                              }}
                            >
                              {row.weightPct.toFixed(1)}%
                            </span>
                            {row.evidencePct != null && (
                              <div
                                className="text-[10px]"
                                style={{ color: "var(--al-on-surface-muted)" }}
                              >
                                {row.evidencePct}% evid
                              </div>
                            )}
                          </td>

                          <td className="px-3 py-3 align-top">
                            <Pill
                              variant={meta.variant}
                              className="uppercase tracking-wide"
                            >
                              {meta.label}
                            </Pill>
                            {row.stopPrice != null && (
                              <div
                                className="mt-1 font-mono text-[10px] tabular-nums"
                                style={{ color: "var(--al-on-surface-muted)" }}
                              >
                                Stop {fmtPrice(row.stopPrice, row.currencyPrefix)}
                              </div>
                            )}
                          </td>

                          <td className="max-w-xs px-3 py-3 align-top text-xs leading-snug text-[var(--al-on-surface)]">
                            {row.rationale}
                          </td>

                          <td className="px-3 py-3 text-right align-top print:hidden">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                data-testid={`portfolio-arm-stop-${row.ticker}`}
                                onClick={() => handleArmHoldingStop(row)}
                                title={`Arm hard stop alert at ${fmtPrice(effectiveStop, row.currencyPrefix)}`}
                                className="al-chip-btn whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                                style={
                                  armed
                                    ? {
                                        backgroundColor: "var(--al-green-bg)",
                                        color: "var(--al-green-fg)",
                                        borderColor:
                                          "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                                      }
                                    : undefined
                                }
                              >
                                {armed ? (
                                  <>
                                    <BellRing
                                      className="size-3 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span>Stop Armed</span>
                                  </>
                                ) : (
                                  <>
                                    <Bell
                                      className="size-3 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span>Arm Stop</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                data-testid={`portfolio-remove-${row.ticker}`}
                                aria-label={`Remove ${row.ticker}`}
                                onClick={() =>
                                  removePortfolioHolding(row.holding.id)
                                }
                                className="inline-flex size-7 items-center justify-center rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-bearish)]/40 hover:text-[var(--al-red-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                              >
                                <X className="size-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards (390x844 0px overflow) */}
              <div className="space-y-3 md:hidden">
                {evaluation.rows.map((row) => {
                  const meta = ACTION_META[row.action];
                  const armed = hasArmedStop(row.ticker, levelAlerts);
                  const effectiveStop =
                    row.stopPrice ?? round2(row.spotPrice * 0.94);

                  return (
                    <article
                      key={`mobile-${row.holding.id}`}
                      data-testid={`portfolio-mobile-card-${row.ticker}`}
                      className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              href={`/tickers?ticker=${encodeURIComponent(row.ticker)}`}
                              className="font-mono text-sm font-extrabold text-[var(--al-on-surface)] hover:text-[var(--al-gold)]"
                            >
                              {row.ticker}
                            </Link>
                            <Pill
                              variant={meta.variant}
                              className="uppercase tracking-wide"
                            >
                              {meta.label}
                            </Pill>
                          </div>
                          <div
                            className="mt-1 font-mono text-[11px] tabular-nums"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            {row.shares.toLocaleString("en-US")} sh @{" "}
                            {fmtPrice(row.avgCost, row.currencyPrefix)} ·{" "}
                            {row.weightPct.toFixed(1)}% wt
                          </div>
                        </div>

                        <button
                          type="button"
                          data-testid={`portfolio-mobile-remove-${row.ticker}`}
                          aria-label={`Remove ${row.ticker} (mobile)`}
                          onClick={() => removePortfolioHolding(row.holding.id)}
                          className="print:hidden inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)]"
                        >
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-baseline justify-between gap-2 border-y border-[var(--al-outline)]/70 py-2 font-mono text-xs tabular-nums">
                        <span className="font-semibold text-[var(--al-on-surface)]">
                          Spot {fmtPrice(row.spotPrice, row.currencyPrefix)}
                        </span>
                        <span
                          className="font-bold"
                          style={{ color: signedPnlColor(row.unrealizedPnl) }}
                        >
                          {fmtSignedMoney(row.unrealizedPnl, row.currencyPrefix)}{" "}
                          ({fmtSignedPct(row.unrealizedPnlPct)})
                        </span>
                      </div>

                      <p className="text-xs leading-snug text-[var(--al-on-surface)]">
                        {row.rationale}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                        <span
                          className="font-mono text-[11px] tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          Stop {fmtPrice(effectiveStop, row.currencyPrefix)}
                        </span>
                        <button
                          type="button"
                          data-testid={`portfolio-mobile-arm-stop-${row.ticker}`}
                          onClick={() => handleArmHoldingStop(row)}
                          className="al-chip-btn whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold"
                          style={
                            armed
                              ? {
                                  backgroundColor: "var(--al-green-bg)",
                                  color: "var(--al-green-fg)",
                                  borderColor:
                                    "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                                }
                              : undefined
                          }
                        >
                          {armed ? (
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
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Inline Quick-Add / Edit Form */}
            {addHoldingForm}
          </>
        )}
      </section>

      {/* Best Use of Idle Cash Module */}
      <section
        data-testid="portfolio-cash-recommendations"
        aria-label="Best Use of Idle Cash"
        className="rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-5 sm:p-6 shadow-xs space-y-4"
      >
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <Wallet
              className="mt-0.5 size-4 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="al-eyebrow">Capital deployment</div>
              <h2 className="mt-0.5 text-base font-bold text-[var(--al-on-surface)]">
                Best Use of Idle Cash
              </h2>
              <p
                className="mt-0.5 text-xs"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Top diversified desk setups sized to authentic HKEX board lots and US share budgets.
              </p>
            </div>
          </div>

          <div
            className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <span>
              US Cash:{" "}
              <strong className="text-[var(--al-on-surface)]">
                {fmtWholeMoney(portfolio.idleCashUsd, "$")}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              HK Cash:{" "}
              <strong className="text-[var(--al-on-surface)]">
                {fmtWholeMoney(portfolio.idleCashHkd, "HK$")}
              </strong>
            </span>
          </div>
        </div>

        {recommendations.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-3 text-xs text-[var(--al-on-surface-muted)]">
            <ShieldAlert
              className="size-4 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span>
              Enter idle USD/HKD cash and keep desk signals fresh to surface board-lot sized deployment ideas.
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {recommendations.map((rec) => {
              const pullbackArmed = hasArmedEntry(rec.ticker, levelAlerts);
              const sizeText =
                rec.boardLots != null && rec.boardLotSize != null
                  ? `${rec.boardLots} ${rec.boardLots === 1 ? "lot" : "lots"} (${rec.suggestedShares.toLocaleString("en-US")} sh · ${rec.boardLotSize}/lot)`
                  : `${rec.suggestedShares.toLocaleString("en-US")} shares`;

              return (
                <article
                  key={rec.ticker}
                  data-testid={`portfolio-rec-card-${rec.ticker}`}
                  className="al-print-block flex min-w-0 flex-col justify-between gap-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <Link
                        href={`/tickers?ticker=${encodeURIComponent(rec.ticker)}`}
                        className="font-mono text-sm font-extrabold text-[var(--al-on-surface)] hover:text-[var(--al-gold)]"
                      >
                        {rec.ticker}
                      </Link>
                      <Pill variant="gold">{rec.diversificationTag}</Pill>
                    </div>

                    <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono text-xs tabular-nums">
                      <span className="font-bold text-[var(--al-on-surface)]">
                        {sizeText}
                      </span>
                      <span
                        className="font-semibold"
                        style={{ color: "var(--al-gold)" }}
                      >
                        Est. {fmtWholeMoney(rec.estimatedCost, rec.currencyPrefix)}
                      </span>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[var(--al-outline)]/80 bg-[var(--al-surface-elevated)] px-2.5 py-1.5 font-mono text-[11px] tabular-nums"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      <span>
                        Entry{" "}
                        <strong className="text-[var(--al-on-surface)]">
                          {fmtPrice(rec.pullbackEntry, rec.currencyPrefix)}
                        </strong>
                      </span>
                      {rec.stopPrice != null && (
                        <span>
                          Stop{" "}
                          <strong className="text-[var(--al-on-surface)]">
                            {fmtPrice(rec.stopPrice, rec.currencyPrefix)}
                          </strong>
                        </span>
                      )}
                      {rec.riskReward != null && (
                        <span
                          className="font-semibold"
                          style={{ color: "var(--al-green-fg)" }}
                        >
                          {rec.riskReward.toFixed(1)}:1 R:R
                        </span>
                      )}
                    </div>

                    <p className="text-xs leading-snug text-[var(--al-on-surface)]">
                      {rec.reason}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 print:hidden">
                    <span
                      className="font-mono text-[10px]"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {rec.existingWeightPct > 0
                        ? `Current wt ${rec.existingWeightPct.toFixed(1)}%`
                        : "New position"}
                    </span>
                    <button
                      type="button"
                      data-testid={`portfolio-rec-arm-${rec.ticker}`}
                      onClick={() => handleArmRecommendationPullback(rec)}
                      className="al-chip-btn whitespace-nowrap px-2.5 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                      style={
                        pullbackArmed
                          ? {
                              backgroundColor: "var(--al-green-bg)",
                              color: "var(--al-green-fg)",
                              borderColor:
                                "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                            }
                          : undefined
                      }
                    >
                      {pullbackArmed ? (
                        <>
                          <BellRing
                            className="size-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Pullback Armed</span>
                        </>
                      ) : (
                        <>
                          <Bell className="size-3 shrink-0" aria-hidden="true" />
                          <span>Arm Pullback</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
