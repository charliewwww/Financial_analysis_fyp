"use client";

import Link from "next/link";
import * as React from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, Briefcase, Check, X } from "lucide-react";

import { getHkexBoardLotSize } from "@/components/TradeDisciplinePlanner";
import { playDeskSound } from "@/lib/desk-audio";
import {
  formatHkexTickSize,
  getHkexTickSize,
  roundToHkexTick,
} from "@/lib/hkex-ticks";
import {
  DEFAULT_USD_HKD_FX,
  HOLDING_THESIS_TAGS,
  inferPortfolioCurrency,
  normalizePortfolioTicker,
  upsertPortfolioHolding,
  usePortfolioState,
  type HoldingThesisTag,
  type PortfolioCurrency,
  type PortfolioState,
} from "@/lib/portfolio-store";
import {
  DEFAULT_RISK_PROFILE,
  usePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import { cn } from "@/lib/utils";

export interface QuickPortfolioBadgeProps {
  ticker: string;
  spotPrice?: number | null;
  displayName?: string | null;
}

export interface QuickSharePreset {
  shares: number;
  label: string;
  lots?: number;
}

export const US_BUDGET_QUICK_PRESETS = [2_500, 5_000, 10_000] as const;
export const HK_BUDGET_QUICK_PRESETS = [20_000, 50_000, 100_000] as const;

export function computeSharesForBudget({
  budget,
  unitPrice,
  boardLotSize,
}: {
  budget: number;
  unitPrice: number;
  boardLotSize: number | null;
}): number | null {
  if (
    !Number.isFinite(budget) ||
    budget <= 0 ||
    !Number.isFinite(unitPrice) ||
    unitPrice <= 0
  ) {
    return null;
  }
  const rawShares = Math.floor((budget + 1e-9) / unitPrice);
  if (
    boardLotSize != null &&
    Number.isFinite(boardLotSize) &&
    boardLotSize > 0
  ) {
    return Math.floor(rawShares / boardLotSize) * boardLotSize;
  }
  return rawShares;
}

export function snapSharesToNearestBoardLot(
  shares: number,
  boardLotSize: number,
): number | null {
  if (
    !Number.isFinite(shares) ||
    shares <= 0 ||
    !Number.isFinite(boardLotSize) ||
    boardLotSize <= 0
  ) {
    return null;
  }
  return Math.max(1, Math.round(shares / boardLotSize)) * boardLotSize;
}

function formatBudgetPresetLabel(budget: number, isHk: boolean): string {
  const prefix = isHk ? "HK$" : "$";
  const inThousands = budget / 1000;
  return `${prefix}${inThousands}k`;
}

export function getQuickSharePresets(
  ticker: string,
): Array<{ shares: number; label: string; lots?: number }> {
  const lot = getHkexBoardLotSize(ticker);
  if (lot != null) {
    return [
      { shares: lot, label: "1 lot", lots: 1 },
      { shares: lot * 2, label: "2 lots", lots: 2 },
      { shares: lot * 5, label: "5 lots", lots: 5 },
    ];
  }
  return [
    { shares: 10, label: "10 sh" },
    { shares: 25, label: "25 sh" },
    { shares: 50, label: "50 sh" },
  ];
}

const POPOVER_MARGIN = 16;
const POPOVER_MOBILE_BREAKPOINT = 640;
const POPOVER_MOBILE_MIN_MARGIN = 12;
const POPOVER_MAX_WIDTH = 320; // 20rem
const POPOVER_ESTIMATED_HEIGHT = 400;

interface PopoverPosition {
  top: number;
  left: number;
}

const FALLBACK_POPOVER_POS: PopoverPosition = {
  top: 80,
  left: POPOVER_MARGIN,
};

function computeQuickPopoverPosition(
  trigger: HTMLElement | null,
): PopoverPosition {
  if (typeof window === "undefined") {
    return FALLBACK_POPOVER_POS;
  }

  const viewportWidth = window.innerWidth || 1024;
  const viewportHeight = window.innerHeight || 768;
  const popoverWidth = Math.min(
    POPOVER_MAX_WIDTH,
    Math.max(240, viewportWidth - POPOVER_MARGIN * 2),
  );
  const isMobileViewport = viewportWidth < POPOVER_MOBILE_BREAKPOINT;
  const mobileCenteredLeft = Math.max(
    POPOVER_MOBILE_MIN_MARGIN,
    Math.round((viewportWidth - popoverWidth) / 2),
  );

  if (!trigger) {
    return {
      top: FALLBACK_POPOVER_POS.top,
      left: isMobileViewport ? mobileCenteredLeft : FALLBACK_POPOVER_POS.left,
    };
  }

  const rect = trigger.getBoundingClientRect();
  const hasLayoutRect =
    rect.width > 0 || rect.height > 0 || rect.bottom > 0 || rect.right > 0;
  if (!hasLayoutRect) {
    return {
      top: FALLBACK_POPOVER_POS.top,
      left: isMobileViewport ? mobileCenteredLeft : FALLBACK_POPOVER_POS.left,
    };
  }

  const resolvedLeft = isMobileViewport
    ? mobileCenteredLeft
    : Math.round(
        Math.max(
          POPOVER_MARGIN,
          Math.min(rect.left, viewportWidth - popoverWidth - POPOVER_MARGIN),
        ),
      );

  const spaceBelow = viewportHeight - rect.bottom - POPOVER_MARGIN;
  const preferredTop =
    spaceBelow < 240 && rect.top > spaceBelow
      ? Math.max(POPOVER_MARGIN, rect.top - POPOVER_ESTIMATED_HEIGHT - 8)
      : Math.min(
          Math.max(POPOVER_MARGIN, rect.bottom + 8),
          Math.max(POPOVER_MARGIN, viewportHeight - 240),
        );

  return {
    top: Math.round(preferredTop),
    left: resolvedLeft,
  };
}

function formatSpotInput(spotPrice: number | null | undefined): string {
  if (
    typeof spotPrice === "number" &&
    Number.isFinite(spotPrice) &&
    spotPrice > 0
  ) {
    return spotPrice.toFixed(2);
  }
  return "";
}

function formatUnrealizedPct(
  spotPrice: number | null | undefined,
  avgCost: number,
): { label: string; polarity: "positive" | "negative" | "flat" } | null {
  if (
    typeof spotPrice !== "number" ||
    !Number.isFinite(spotPrice) ||
    spotPrice <= 0 ||
    !Number.isFinite(avgCost) ||
    avgCost <= 0
  ) {
    return null;
  }
  const rawPct = ((spotPrice - avgCost) / avgCost) * 100;
  const rounded = Math.round((rawPct + Number.EPSILON) * 10) / 10;
  const normalized = Math.abs(rounded) < 0.05 ? 0 : rounded;
  if (normalized > 0) {
    return { label: `+${normalized.toFixed(1)}%`, polarity: "positive" };
  }
  if (normalized < 0) {
    return {
      label: `-${Math.abs(normalized).toFixed(1)}%`,
      polarity: "negative",
    };
  }
  return { label: "0.0%", polarity: "flat" };
}

export interface QuickAddWeightPreviewInput {
  portfolio: PortfolioState;
  newTicker: string;
  newBasisLocal: number;
  maxSingleNameCapPct: number;
  fxRate?: number;
}

export interface QuickAddWeightPreview {
  postAddWeightPct: number;
  maxSingleNameCapPct: number;
  exceedsCap: boolean;
  existingBookValueDisplay: number;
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

function convertPortfolioAmount(
  amount: number,
  from: PortfolioCurrency,
  to: PortfolioCurrency,
  fxRate: number,
): number {
  if (from === to) return amount;
  return from === "HKD" ? amount / fxRate : amount * fxRate;
}

/**
 * Pure post-add single-name weight & concentration-cap preview helper.
 *
 * Values existing holdings at cost basis (`shares * avgCost`) plus idle cash
 * (`idleCashUsd` / `idleCashHkd`) converted into the new holding's display
 * currency via `fxRate` (falling back to `DEFAULT_USD_HKD_FX`) and returns the
 * projected post-add weight percentage against `maxSingleNameCapPct`.
 */
export function computeQuickAddWeightPreview(
  input: QuickAddWeightPreviewInput,
): QuickAddWeightPreview | null {
  const { portfolio, newTicker, newBasisLocal, maxSingleNameCapPct, fxRate } =
    input;
  if (
    typeof newBasisLocal !== "number" ||
    !Number.isFinite(newBasisLocal) ||
    newBasisLocal <= 0
  ) {
    return null;
  }

  const normalizedTicker = normalizePortfolioTicker(newTicker);
  if (!normalizedTicker) return null;

  const resolvedFx =
    typeof fxRate === "number" && Number.isFinite(fxRate) && fxRate > 0
      ? fxRate
      : DEFAULT_USD_HKD_FX;

  const resolvedCapPct =
    typeof maxSingleNameCapPct === "number" &&
    Number.isFinite(maxSingleNameCapPct) &&
    maxSingleNameCapPct > 0
      ? maxSingleNameCapPct
      : DEFAULT_RISK_PROFILE.maxSingleNameCapPct;

  const targetCurrency = inferPortfolioCurrency(normalizedTicker);

  let existingBookDisplay = 0;
  const holdings = Array.isArray(portfolio?.holdings) ? portfolio.holdings : [];
  for (const item of holdings) {
    if (
      !item ||
      typeof item.shares !== "number" ||
      !Number.isFinite(item.shares) ||
      item.shares <= 0 ||
      typeof item.avgCost !== "number" ||
      !Number.isFinite(item.avgCost) ||
      item.avgCost <= 0
    ) {
      continue;
    }
    const itemCurrency = inferPortfolioCurrency(item.ticker, item.currency);
    const itemBasisLocal = item.shares * item.avgCost;
    existingBookDisplay += convertPortfolioAmount(
      itemBasisLocal,
      itemCurrency,
      targetCurrency,
      resolvedFx,
    );
  }

  const safeIdleUsd =
    typeof portfolio?.idleCashUsd === "number" &&
    Number.isFinite(portfolio.idleCashUsd) &&
    portfolio.idleCashUsd > 0
      ? portfolio.idleCashUsd
      : 0;
  const safeIdleHkd =
    typeof portfolio?.idleCashHkd === "number" &&
    Number.isFinite(portfolio.idleCashHkd) &&
    portfolio.idleCashHkd > 0
      ? portfolio.idleCashHkd
      : 0;

  existingBookDisplay += convertPortfolioAmount(
    safeIdleUsd,
    "USD",
    targetCurrency,
    resolvedFx,
  );
  existingBookDisplay += convertPortfolioAmount(
    safeIdleHkd,
    "HKD",
    targetCurrency,
    resolvedFx,
  );

  const totalPostAddDisplay = existingBookDisplay + newBasisLocal;
  if (!Number.isFinite(totalPostAddDisplay) || totalPostAddDisplay <= 0) {
    return null;
  }

  const postAddWeightPct = round1((newBasisLocal / totalPostAddDisplay) * 100);

  return {
    postAddWeightPct,
    maxSingleNameCapPct: resolvedCapPct,
    exceedsCap: postAddWeightPct > resolvedCapPct,
    existingBookValueDisplay: round2(existingBookDisplay),
  };
}

function getHkexTickDecimals(tickSize: number): number {
  const scaled = Math.round(tickSize * 1000);
  return scaled % 10 !== 0 ? 3 : 2;
}

function parsePositiveNumber(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function QuickPortfolioBadge({
  ticker,
  spotPrice,
  displayName,
}: QuickPortfolioBadgeProps) {
  const normalizedTicker = normalizePortfolioTicker(ticker);
  const portfolio = usePortfolioState();
  const riskProfile = usePersonalRiskProfile();

  const holding = useMemo(() => {
    if (!normalizedTicker) return null;
    return (
      portfolio.holdings.find(
        (item) => normalizePortfolioTicker(item.ticker) === normalizedTicker,
      ) ?? null
    );
  }, [portfolio.holdings, normalizedTicker]);

  const isHk = normalizedTicker.endsWith(".HK");
  const hkexBoardLotSize = isHk ? getHkexBoardLotSize(normalizedTicker) : null;
  const currency = inferPortfolioCurrency(normalizedTicker);
  const currencyPrefix = currency === "HKD" ? "HK$" : "$";
  const defaultSharesStr = hkexBoardLotSize ? String(hkexBoardLotSize) : "10";
  const sharePresets = useMemo(
    () => getQuickSharePresets(normalizedTicker),
    [normalizedTicker],
  );
  const budgetPresets = isHk
    ? HK_BUDGET_QUICK_PRESETS
    : US_BUDGET_QUICK_PRESETS;

  const [openedForTicker, setOpenedForTicker] = useState<string | null>(null);
  const [popoverPos, setPopoverPos] =
    useState<PopoverPosition>(FALLBACK_POPOVER_POS);
  const [sharesOverride, setSharesOverride] = useState<string | null>(null);
  const [avgCostOverride, setAvgCostOverride] = useState<string | null>(null);
  const [selectedThesisTag, setSelectedThesisTag] = useState<
    HoldingThesisTag | undefined
  >(undefined);
  const [buyNote, setBuyNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const popoverId = useId();
  const sharesInputId = useId();
  const avgCostInputId = useId();
  const noteInputId = useId();

  const isOpen =
    Boolean(normalizedTicker) &&
    !holding &&
    openedForTicker === normalizedTicker;

  const sharesValue = sharesOverride ?? defaultSharesStr;
  const avgCostValue = avgCostOverride ?? formatSpotInput(spotPrice);

  const parsedSharesPreview = parsePositiveNumber(sharesValue);
  const parsedAvgCostPreview = parsePositiveNumber(avgCostValue);
  const isOddLot =
    hkexBoardLotSize != null &&
    parsedSharesPreview != null &&
    parsedSharesPreview % hkexBoardLotSize !== 0;
  const snappedLotShares =
    isOddLot && hkexBoardLotSize != null && parsedSharesPreview != null
      ? snapSharesToNearestBoardLot(parsedSharesPreview, hkexBoardLotSize)
      : null;
  const snappedLots =
    snappedLotShares != null && hkexBoardLotSize != null
      ? Math.round(snappedLotShares / hkexBoardLotSize)
      : null;
  const estimatedBasis =
    parsedSharesPreview != null && parsedAvgCostPreview != null
      ? parsedSharesPreview * parsedAvgCostPreview
      : null;

  const hkexTickInfo = useMemo(() => {
    if (!isHk || parsedAvgCostPreview == null) return null;
    const tickSize = getHkexTickSize(parsedAvgCostPreview);
    const snapped = roundToHkexTick(parsedAvgCostPreview);
    const decimals = getHkexTickDecimals(tickSize);
    const isOffTick = Math.abs(parsedAvgCostPreview - snapped) > 1e-6;
    return {
      tickSize,
      tickLabel: formatHkexTickSize(tickSize),
      snapped,
      snappedFormatted: snapped.toFixed(decimals),
      isOffTick,
    };
  }, [isHk, parsedAvgCostPreview]);

  const weightPreview = useMemo(() => {
    if (estimatedBasis == null) return null;
    return computeQuickAddWeightPreview({
      portfolio,
      newTicker: normalizedTicker,
      newBasisLocal: estimatedBasis,
      maxSingleNameCapPct: riskProfile.maxSingleNameCapPct,
    });
  }, [
    estimatedBasis,
    portfolio,
    normalizedTicker,
    riskProfile.maxSingleNameCapPct,
  ]);

  useEffect(() => {
    if (!isOpen) return;

    function handleOutsideInteraction(event: MouseEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      const path =
        typeof event.composedPath === "function" ? event.composedPath() : [];
      const insideWrapper = Boolean(
        wrapperRef.current &&
          (wrapperRef.current.contains(target) ||
            path.includes(wrapperRef.current)),
      );
      const insidePopover = Boolean(
        popoverRef.current &&
          (popoverRef.current.contains(target) ||
            path.includes(popoverRef.current)),
      );
      if (!insideWrapper && !insidePopover) {
        setOpenedForTicker(null);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpenedForTicker(null);
        triggerRef.current?.focus();
      }
    }

    function handleViewportChange() {
      setPopoverPos(computeQuickPopoverPosition(triggerRef.current));
    }

    document.addEventListener("mousedown", handleOutsideInteraction);
    document.addEventListener("click", handleOutsideInteraction);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleViewportChange, { passive: true });
    window.addEventListener("scroll", handleViewportChange, {
      passive: true,
      capture: true,
    });

    return () => {
      document.removeEventListener("mousedown", handleOutsideInteraction);
      document.removeEventListener("click", handleOutsideInteraction);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleViewportChange);
      window.removeEventListener("scroll", handleViewportChange, true);
    };
  }, [isOpen]);

  if (!normalizedTicker) return null;

  // ── State A: Ticker IS already owned in Personal Portfolio ────────────────
  if (holding) {
    const unrealized = formatUnrealizedPct(spotPrice, holding.avgCost);
    const sharesFormatted = holding.shares.toLocaleString("en-US");

    return (
      <Link
        href="/portfolio"
        data-testid="hero-in-portfolio-pill"
        title="Open in Personal Portfolio Co-Pilot"
        className="inline-flex min-w-0 max-w-full shrink-0 flex-nowrap items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-600/40 bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold text-slate-900 shadow-2xs transition-colors hover:border-amber-600/75 hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 max-sm:gap-1 max-sm:px-2 max-sm:py-1 max-sm:text-[11px] dark:border-[#d4af37]/45 dark:bg-[#241d0c] dark:text-slate-100 dark:hover:border-[#d4af37]/75 dark:hover:bg-[#2d240f]"
      >
        <Briefcase
          className="size-3.5 shrink-0 max-sm:size-3"
          style={{ color: "var(--al-gold)" }}
          aria-hidden="true"
        />
        <span className="shrink-0 whitespace-nowrap tabular-nums">
          In Book · {sharesFormatted} sh
        </span>
        {unrealized ? (
          <span
            data-testid="hero-in-portfolio-pnl"
            data-pnl-polarity={unrealized.polarity}
            className={cn(
              "shrink-0 whitespace-nowrap font-mono text-[11px] font-bold tabular-nums max-sm:text-[10.5px]",
              unrealized.polarity === "positive"
                ? "text-emerald-700 dark:text-emerald-400"
                : unrealized.polarity === "negative"
                  ? "text-rose-700 dark:text-rose-400"
                  : "text-slate-600 dark:text-slate-400",
            )}
          >
            {unrealized.label}
          </span>
        ) : null}
        {holding.thesisTag ? (
          <span
            data-testid="hero-in-portfolio-thesis"
            className="shrink-0 whitespace-nowrap rounded-full border border-amber-600/35 bg-white px-1.5 py-0.5 text-[10px] font-semibold leading-none text-amber-800 max-sm:px-1 max-sm:text-[9.5px] dark:border-[#d4af37]/40 dark:bg-[#161e2e] dark:text-[#e8c84a]"
          >
            {holding.thesisTag}
          </span>
        ) : null}
        <ArrowUpRight
          className="size-3 shrink-0 opacity-70"
          style={{ color: "var(--al-gold)" }}
          aria-hidden="true"
        />
      </Link>
    );
  }

  // ── State B: Ticker is NOT yet in Personal Portfolio ──────────────────────
  function handleTogglePopover() {
    if (isOpen) {
      setOpenedForTicker(null);
      return;
    }
    setSharesOverride(null);
    setAvgCostOverride(null);
    setSelectedThesisTag(undefined);
    setBuyNote("");
    setFormError(null);
    setPopoverPos(computeQuickPopoverPosition(triggerRef.current));
    setOpenedForTicker(normalizedTicker);
  }

  function handleClosePopover() {
    setOpenedForTicker(null);
    triggerRef.current?.focus();
  }

  function handleSaveHolding(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedShares = parsePositiveNumber(sharesValue);
    const parsedAvgCost = parsePositiveNumber(avgCostValue);

    if (parsedShares == null || parsedAvgCost == null) {
      setFormError("Enter positive shares and average cost.");
      return;
    }

    const trimmedNote = buyNote.trim();
    const saved = upsertPortfolioHolding({
      ticker: normalizedTicker,
      shares: parsedShares,
      avgCost: parsedAvgCost,
      currency,
      ...(selectedThesisTag ? { thesisTag: selectedThesisTag } : {}),
      ...(trimmedNote ? { note: trimmedNote } : {}),
    });

    if (!saved) {
      setFormError("Could not save holding. Check your inputs.");
      return;
    }

    playDeskSound("complete");
    setFormError(null);
    setOpenedForTicker(null);
  }

  return (
    <div ref={wrapperRef} className="relative inline-flex max-w-full">
      <button
        ref={triggerRef}
        type="button"
        data-testid="hero-track-holding-btn"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? popoverId : undefined}
        title={`Track ${normalizedTicker} in Personal Portfolio Co-Pilot`}
        onClick={handleTogglePopover}
        className={cn(
          "al-print-hide inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 print:hidden",
          isOpen
            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] ring-1 ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a]"
            : "border-amber-300 bg-[var(--al-surface-card)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:border-amber-800 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
        )}
      >
        <span
          className="font-bold leading-none"
          style={{ color: "var(--al-gold)" }}
        >
          +
        </span>
        <span className="truncate">Track Holding</span>
      </button>

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={popoverRef}
            id={popoverId}
            role="dialog"
            aria-label="Track holding in Portfolio Co-Pilot"
            data-testid="quick-portfolio-popover"
            className="fixed z-[70] max-h-[calc(100dvh-2rem)] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white text-slate-900 opacity-100 shadow-2xl dark:border-slate-700 dark:bg-[#161e2e] dark:text-slate-100 print:hidden"
            style={{
              position: "fixed",
              top: popoverPos.top,
              left: popoverPos.left,
              opacity: 1,
              isolation: "isolate",
            }}
          >
            {/* Subtle brushed-gold editorial hairline */}
            <span
              aria-hidden="true"
              className="pointer-events-none block h-[2px] w-full"
              style={{
                background:
                  "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
              }}
            />

            {/* Header */}
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-[#161e2e]">
              <div className="min-w-0">
                <div
                  className="text-[10px] font-bold uppercase tracking-[0.12em]"
                  style={{ color: "var(--al-gold)" }}
                >
                  Track Holding
                </div>
                <div className="mt-0.5 flex min-w-0 items-baseline gap-1.5">
                  <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                    {normalizedTicker}
                  </span>
                  {displayName ? (
                    <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {displayName}
                    </span>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                data-testid="quick-portfolio-close-btn"
                aria-label="Close track holding popover"
                onClick={handleClosePopover}
                className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:border-slate-700 dark:bg-[#0f172a] dark:text-slate-400 dark:hover:border-slate-600 dark:hover:text-slate-100"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Form */}
            <form
              onSubmit={handleSaveHolding}
              noValidate
              className="space-y-3 bg-white p-4 dark:bg-[#161e2e]"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <div className="min-w-0">
                  <label
                    htmlFor={sharesInputId}
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Shares{isHk ? " (HKEX)" : ""}
                  </label>
                  <input
                    id={sharesInputId}
                    data-testid="quick-portfolio-shares-input"
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="any"
                    value={sharesValue}
                    onChange={(event) => {
                      setSharesOverride(event.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder={defaultSharesStr}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs font-semibold tabular-nums text-slate-900 outline-none transition-colors focus:border-[var(--al-gold)] focus:bg-white dark:border-slate-700 dark:bg-[#0f172a] dark:text-slate-100 dark:focus:border-[var(--al-gold)] dark:focus:bg-[#111827]"
                  />
                </div>

                <div className="min-w-0">
                  <label
                    htmlFor={avgCostInputId}
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Avg Cost ({currencyPrefix})
                  </label>
                  <input
                    id={avgCostInputId}
                    data-testid="quick-portfolio-avg-cost-input"
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="any"
                    value={avgCostValue}
                    onChange={(event) => {
                      setAvgCostOverride(event.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="0.00"
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs font-semibold tabular-nums text-slate-900 outline-none transition-colors focus:border-[var(--al-gold)] focus:bg-white dark:border-slate-700 dark:bg-[#0f172a] dark:text-slate-100 dark:focus:border-[var(--al-gold)] dark:focus:bg-[#111827]"
                  />
                </div>
              </div>

              {isHk && hkexTickInfo != null ? (
                <div
                  data-testid="quick-portfolio-hkex-tick-hint"
                  className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                >
                  {hkexTickInfo.isOffTick ? (
                    <button
                      type="button"
                      data-testid="quick-portfolio-snap-tick-btn"
                      onMouseDown={(event) => event.stopPropagation()}
                      onClick={(event) => {
                        event.stopPropagation();
                        setAvgCostOverride(hkexTickInfo.snappedFormatted);
                        if (formError) setFormError(null);
                        playDeskSound("tick");
                      }}
                      className="inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2d240f]"
                    >
                      <span className="break-words">
                        Snap to HK${hkexTickInfo.snappedFormatted} (tick{" "}
                        {hkexTickInfo.tickLabel})
                      </span>
                    </button>
                  ) : (
                    <span className="inline-flex min-w-0 max-w-full items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-slate-600 dark:border-slate-700 dark:bg-[#0f172a] dark:text-slate-400">
                      Rule 501 valid · tick {hkexTickInfo.tickLabel}
                    </span>
                  )}
                </div>
              ) : null}

              <div className="min-w-0 max-w-full space-y-1.5">
                <div
                  role="group"
                  aria-label="Quick share presets"
                  data-testid="quick-portfolio-lot-presets"
                  className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                >
                  {sharePresets.map((preset) => {
                    const isActive = parsedSharesPreview === preset.shares;
                    return (
                      <button
                        key={preset.shares}
                        type="button"
                        data-testid={`quick-share-preset-${preset.shares}`}
                        aria-pressed={isActive}
                        title={`${preset.shares.toLocaleString("en-US")} shares`}
                        onMouseDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation();
                          setSharesOverride(String(preset.shares));
                          setFormError(null);
                          playDeskSound("tick");
                        }}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                          isActive
                            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
                        )}
                      >
                        <span>{preset.label}</span>
                        {preset.lots != null ? (
                          <span className="font-mono text-[10px] opacity-80">
                            · {preset.shares.toLocaleString("en-US")}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                {parsedAvgCostPreview != null && parsedAvgCostPreview > 0 ? (
                  <div
                    role="group"
                    aria-label="Quick budget presets"
                    data-testid="quick-portfolio-budget-presets"
                    className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                  >
                    <span className="shrink-0 text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                      Budget:
                    </span>
                    {budgetPresets.map((budget) => {
                      const targetShares = computeSharesForBudget({
                        budget,
                        unitPrice: parsedAvgCostPreview,
                        boardLotSize: hkexBoardLotSize,
                      });
                      const isDisabled =
                        targetShares == null || targetShares <= 0;
                      const isActive =
                        !isDisabled && parsedSharesPreview === targetShares;
                      const budgetLabel = formatBudgetPresetLabel(budget, isHk);
                      return (
                        <button
                          key={budget}
                          type="button"
                          data-testid={`quick-budget-preset-${budget}`}
                          disabled={isDisabled}
                          aria-pressed={isActive}
                          title={
                            isDisabled
                              ? hkexBoardLotSize != null
                                ? "Below 1 board lot"
                                : "Below 1 share"
                              : `${targetShares.toLocaleString("en-US")} shares`
                          }
                          onMouseDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation();
                            if (isDisabled || targetShares == null) return;
                            setSharesOverride(String(targetShares));
                            setFormError(null);
                            playDeskSound("tick");
                          }}
                          className={cn(
                            "inline-flex min-w-0 max-w-full items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                            isDisabled
                              ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 opacity-50 dark:border-slate-700/70 dark:bg-[#0f172a] dark:text-slate-500"
                              : isActive
                                ? "cursor-pointer border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                                : "cursor-pointer border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
                          )}
                        >
                          <span>{budgetLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {hkexBoardLotSize != null ? (
                  <div
                    data-testid="quick-portfolio-lot-hint"
                    className="min-w-0 max-w-full space-y-1.5 break-words text-[11px] leading-snug text-slate-500 dark:text-slate-400"
                  >
                    <p className="min-w-0 max-w-full break-words">
                      <span>
                        HKEX board lot ·{" "}
                        {hkexBoardLotSize.toLocaleString("en-US")} sh/lot
                      </span>
                      {isOddLot ? (
                        <span className="ml-1 font-medium text-amber-700 dark:text-amber-400">
                          · Odd lot — HKEX trades in multiples of{" "}
                          {hkexBoardLotSize}
                        </span>
                      ) : null}
                    </p>
                    {isOddLot &&
                    snappedLotShares != null &&
                    snappedLots != null ? (
                      <button
                        type="button"
                        data-testid="quick-portfolio-snap-lot-btn"
                        onMouseDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                          event.stopPropagation();
                          setSharesOverride(String(snappedLotShares));
                          setFormError(null);
                          playDeskSound("tick");
                        }}
                        className="inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1 rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#7c5a00] transition-colors hover:bg-[#fdf3d7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2d240f]"
                      >
                        <span className="break-words">
                          Snap to {snappedLotShares.toLocaleString("en-US")} sh (
                          {snappedLots} {snappedLots === 1 ? "lot" : "lots"})
                        </span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {estimatedBasis != null ? (
                <div className="min-w-0 max-w-full space-y-1.5">
                  <div
                    data-testid="quick-portfolio-cost-basis"
                    className="flex min-w-0 max-w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-[#0f172a]"
                  >
                    <span className="text-slate-500 dark:text-slate-400">
                      Est. cost basis
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                      {currencyPrefix}
                      {estimatedBasis.toLocaleString("en-US", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>

                  {weightPreview != null ? (
                    <div
                      data-testid="quick-portfolio-weight-preview"
                      data-over-cap={weightPreview.exceedsCap ? "true" : "false"}
                      className={cn(
                        "min-w-0 max-w-full break-words rounded-lg border px-2.5 py-1.5 text-[11px] font-medium leading-snug tabular-nums",
                        weightPreview.exceedsCap
                          ? "border-amber-300 dark:border-amber-800"
                          : "border-emerald-300 dark:border-emerald-800",
                      )}
                      style={
                        weightPreview.exceedsCap
                          ? {
                              backgroundColor: "var(--al-amber-bg)",
                              color: "var(--al-amber-fg)",
                            }
                          : {
                              backgroundColor: "var(--al-green-bg)",
                              color: "var(--al-green-fg)",
                            }
                      }
                    >
                      {weightPreview.exceedsCap
                        ? `Est. weight ${weightPreview.postAddWeightPct.toFixed(1)}% (> ${weightPreview.maxSingleNameCapPct}% cap — consider trimming size)`
                        : `Est. weight ${weightPreview.postAddWeightPct.toFixed(1)}% (within ${weightPreview.maxSingleNameCapPct}% cap)`}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Quick Buy-Thesis Tag Pills */}
              <div>
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Buy-Thesis Tag
                </div>
                <div
                  role="group"
                  aria-label="Buy-Thesis Tag"
                  className="mt-1.5 flex flex-wrap gap-1.5"
                >
                  {HOLDING_THESIS_TAGS.map((tag) => {
                    const active = selectedThesisTag === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        data-testid={`quick-portfolio-thesis-${tag.toLowerCase()}`}
                        aria-pressed={active}
                        onClick={() =>
                          setSelectedThesisTag((prev) =>
                            prev === tag ? undefined : tag,
                          )
                        }
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                          active
                            ? "border-amber-600/60 bg-[#fef3c7] text-amber-900 dark:border-[#d4af37]/70 dark:bg-[#3d2e06] dark:text-[#e8c84a]"
                            : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-[#0f172a] dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-slate-100",
                        )}
                      >
                        {active ? (
                          <Check className="size-3 shrink-0" aria-hidden="true" />
                        ) : null}
                        <span>{tag}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional 1-line Buy Note */}
              <div>
                <label
                  htmlFor={noteInputId}
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                >
                  Buy Note
                </label>
                <input
                  id={noteInputId}
                  data-testid="quick-portfolio-note-input"
                  type="text"
                  maxLength={160}
                  value={buyNote}
                  onChange={(event) => setBuyNote(event.target.value)}
                  placeholder="Why I own this..."
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition-colors focus:border-[var(--al-gold)] focus:bg-white dark:border-slate-700 dark:bg-[#0f172a] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[var(--al-gold)] dark:focus:bg-[#111827]"
                />
              </div>

              {formError ? (
                <p
                  role="alert"
                  className="text-xs font-medium text-rose-700 dark:text-rose-400"
                >
                  {formError}
                </p>
              ) : null}

              <button
                type="submit"
                data-testid="quick-portfolio-save-btn"
                className="al-gold-gradient inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/70"
                style={{ color: "var(--al-gold-on)" }}
              >
                <Briefcase className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Save to Portfolio</span>
              </button>
            </form>
          </div>,
          document.body,
        )}
    </div>
  );
}
