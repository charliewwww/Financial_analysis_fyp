"use client";

import Link from "next/link";
import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  BellRing,
  BookOpen,
  Briefcase,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Pencil,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
  X,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { PortfolioCatalystRadar } from "@/components/PortfolioCatalystRadar";
import { PortfolioExposureCard } from "@/components/PortfolioExposureCard";
import {
  PortfolioIncomeCard,
  type PortfolioIncomeHoldingInput,
} from "@/components/PortfolioIncomeCard";
import {
  PortfolioPaydayDcaCard,
  type PaydayDcaHoldingInput,
} from "@/components/PortfolioPaydayDcaCard";
import { PortfolioRecoveryStrip } from "@/components/PortfolioRecoveryStrip";
import { PortfolioSectorBalanceStrip } from "@/components/PortfolioSectorBalanceStrip";
import {
  PortfolioRebalanceCard,
  REBALANCE_UNDO_DURATION_MS,
  type RebalanceApplyPayload,
  type RebalanceFocusCommand,
} from "@/components/PortfolioRebalanceCard";
import { PortfolioStressSimulator } from "@/components/PortfolioStressSimulator";
import { getHkexBoardLotSize } from "@/components/TradeDisciplinePlanner";
import { Pill, type PillVariant } from "@/components/primitives";
import * as api from "@/lib/api";
import type { MarketCatalystItem } from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import {
  armTickerPlanAlerts,
  upsertSingleLevelAlert,
  useLevelAlerts,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  downloadPortfolioHoldingsCsv,
  downloadSamplePortfolioCsvTemplate,
  parsePortfolioHoldingsCsv,
} from "@/lib/portfolio-csv";
import {
  buildPortfolioCopilotMarkdown,
  clearPortfolioState,
  DEFAULT_USD_HKD_FX,
  evaluatePortfolioPrescriptions,
  HOLDING_THESIS_TAGS,
  inferPortfolioCurrency,
  loadSampleHkUsPortfolio,
  normalizePortfolioTicker,
  recommendIdleCashDeployment,
  removePortfolioHolding,
  setPortfolioIdleCash,
  updateHoldingThesis,
  upsertPortfolioHolding,
  usePortfolioState,
  type BuildPortfolioCopilotMarkdownOptions,
  type HoldingPrescriptionAction,
  type HoldingPrescriptionRow,
  type HoldingThesisTag,
  type IdleCashRecommendation,
  type PortfolioCurrency,
  type PortfolioState,
} from "@/lib/portfolio-store";
import { usePersonalRiskProfile } from "@/lib/risk-profile-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  addTradeJournalEntry,
  useTradeJournal,
} from "@/lib/trade-journal-store";
import { cn } from "@/lib/utils";
import type { SignalCard } from "@/types/api";

const MONEY_MASK = "••••";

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

function getSuggestedStopPrice(row: HoldingPrescriptionRow): number | null {
  if (
    row.stopPrice != null &&
    Number.isFinite(row.stopPrice) &&
    row.stopPrice > 0
  ) {
    return round2(row.stopPrice);
  }
  if (Number.isFinite(row.spotPrice) && row.spotPrice > 0) {
    return round2(row.spotPrice * 0.94);
  }
  return null;
}

function getThesisTagBadgeAppearance(tag: HoldingThesisTag): {
  className: string;
  style?: React.CSSProperties;
} {
  switch (tag) {
    case "Compounder":
      return {
        className: "",
        style: {
          backgroundColor: "var(--al-gold-container)",
          color: "var(--al-gold)",
          borderColor: "color-mix(in srgb, var(--al-gold) 35%, transparent)",
        },
      };
    case "Swing":
      return {
        className: "",
        style: {
          backgroundColor: "var(--al-amber-bg)",
          color: "var(--al-amber-fg)",
          borderColor:
            "color-mix(in srgb, var(--al-amber-bold) 32%, transparent)",
        },
      };
    case "Dividend":
      return {
        className: "",
        style: {
          backgroundColor: "var(--al-green-bg)",
          color: "var(--al-green-fg)",
          borderColor:
            "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
        },
      };
    case "Turnaround":
      return {
        className:
          "border-sky-500/35 bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
      };
    case "Hedge":
      return {
        className:
          "border-[var(--al-outline)] bg-slate-100 text-[var(--al-on-surface-muted)] dark:bg-[#1e293b]",
      };
  }
}

export type PortfolioWorkspaceTab =
  | "holdings"
  | "risk"
  | "rebalance"
  | "income";

const PORTFOLIO_WORKSPACE_TABS: ReadonlyArray<{
  id: PortfolioWorkspaceTab;
  label: string;
  testId: string;
}> = [
  { id: "holdings", label: "Holdings", testId: "portfolio-tab-holdings" },
  { id: "risk", label: "Risk & Stress", testId: "portfolio-tab-risk" },
  {
    id: "rebalance",
    label: "Rebalance & DCA",
    testId: "portfolio-tab-rebalance",
  },
  { id: "income", label: "Income & Events", testId: "portfolio-tab-income" },
];

type HoldingsFilter = "all" | "hk" | "us" | "underwater" | "no_stop";

export type PortfolioAction = HoldingPrescriptionAction;

export type HoldingsSortMode =
  | "priority"
  | "value"
  | "worst_pnl"
  | "best_pnl"
  | "alpha";

export interface SortablePortfolioHoldingRow {
  holding: { ticker: string };
  ticker?: string;
  action: PortfolioAction;
  marketValueBase?: number;
  marketValueUsd?: number;
  marketValueHkd?: number;
  weightPct?: number;
  pnlPct?: number | null;
  unrealizedPnlPct?: number | null;
}

const HOLDING_ACTION_PRIORITY: Readonly<Record<PortfolioAction, number>> = {
  STOP_AT_RISK: 0,
  TRIM_PROTECT: 1,
  ADD_PULLBACK: 2,
  HOLD: 3,
};

const HOLDINGS_SORT_OPTIONS: ReadonlyArray<{
  id: HoldingsSortMode;
  label: string;
}> = [
  { id: "priority", label: "Priority" },
  { id: "value", label: "Largest" },
  { id: "worst_pnl", label: "Worst %" },
  { id: "best_pnl", label: "Best %" },
  { id: "alpha", label: "A–Z" },
];

function getSortableTicker(row: SortablePortfolioHoldingRow): string {
  return row.holding.ticker || row.ticker || "";
}

function getSortableMarketValueBase(row: SortablePortfolioHoldingRow): number {
  if (
    typeof row.marketValueBase === "number" &&
    Number.isFinite(row.marketValueBase)
  ) {
    return row.marketValueBase;
  }
  if (
    typeof row.marketValueUsd === "number" &&
    Number.isFinite(row.marketValueUsd)
  ) {
    return row.marketValueUsd;
  }
  if (
    typeof row.marketValueHkd === "number" &&
    Number.isFinite(row.marketValueHkd)
  ) {
    return row.marketValueHkd;
  }
  if (typeof row.weightPct === "number" && Number.isFinite(row.weightPct)) {
    return row.weightPct;
  }
  return 0;
}

function getSortablePnlPct(row: SortablePortfolioHoldingRow): number | null {
  const raw = row.pnlPct !== undefined ? row.pnlPct : row.unrealizedPnlPct;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}

/**
 * Pure, non-mutating sorter for portfolio holding rows across institutional
 * triage lenses: action priority, largest position value, worst/best P&L %,
 * and alphabetical ticker order.
 */
export function sortPortfolioHoldingRows<T extends SortablePortfolioHoldingRow>(
  rows: readonly T[],
  mode: HoldingsSortMode,
): T[] {
  const copy = [...rows];
  if (copy.length <= 1) return copy;

  copy.sort((a, b) => {
    switch (mode) {
      case "priority": {
        const rankDiff =
          (HOLDING_ACTION_PRIORITY[a.action] ?? 99) -
          (HOLDING_ACTION_PRIORITY[b.action] ?? 99);
        if (rankDiff !== 0) return rankDiff;
        const valDiff =
          getSortableMarketValueBase(b) - getSortableMarketValueBase(a);
        if (valDiff !== 0) return valDiff;
        return getSortableTicker(a).localeCompare(getSortableTicker(b));
      }

      case "value": {
        const valDiff =
          getSortableMarketValueBase(b) - getSortableMarketValueBase(a);
        if (valDiff !== 0) return valDiff;
        return getSortableTicker(a).localeCompare(getSortableTicker(b));
      }

      case "worst_pnl":
      case "best_pnl": {
        const pnlA = getSortablePnlPct(a);
        const pnlB = getSortablePnlPct(b);
        if (pnlA === null && pnlB === null) {
          const valDiff =
            getSortableMarketValueBase(b) - getSortableMarketValueBase(a);
          if (valDiff !== 0) return valDiff;
          return getSortableTicker(a).localeCompare(getSortableTicker(b));
        }
        if (pnlA === null) return 1;
        if (pnlB === null) return -1;
        const pnlDiff = mode === "worst_pnl" ? pnlA - pnlB : pnlB - pnlA;
        if (pnlDiff !== 0) return pnlDiff;
        const valDiff =
          getSortableMarketValueBase(b) - getSortableMarketValueBase(a);
        if (valDiff !== 0) return valDiff;
        return getSortableTicker(a).localeCompare(getSortableTicker(b));
      }

      case "alpha":
        return getSortableTicker(a).localeCompare(getSortableTicker(b));
    }
  });

  return copy;
}

export type CashRecMarketFilter = "all" | "hkex" | "us";

export type CashDeploymentRecommendation = IdleCashRecommendation;

function isHkexCashRec(rec: {
  ticker: string;
  currency?: string;
  market?: string;
}): boolean {
  if (rec.ticker.trim().toUpperCase().endsWith(".HK")) return true;
  if (
    typeof rec.currency === "string" &&
    rec.currency.trim().toUpperCase() === "HKD"
  ) {
    return true;
  }
  if (
    typeof rec.market === "string" &&
    rec.market.trim().toUpperCase() === "HKEX"
  ) {
    return true;
  }
  return false;
}

/**
 * Pure, non-mutating dual-market filter for idle-cash deployment ideas.
 * Uses canonical HKEX detection (`*.HK`, `currency === "HKD"`, or `market === "HKEX"`).
 */
export function filterCashDeploymentRecsByMarket<
  T extends { ticker: string; currency?: string; market?: string },
>(recs: readonly T[], marketFilter: CashRecMarketFilter = "all"): T[] {
  if (marketFilter === "all") return [...recs];
  if (marketFilter === "hkex") {
    return recs.filter((rec) => isHkexCashRec(rec));
  }
  return recs.filter((rec) => !isHkexCashRec(rec));
}

function escapeCashMdCell(text: string): string {
  return text
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replaceAll("|", "\\|");
}

function redactMoneyTokens(text: string): string {
  return text
    .replace(/(?:HK)?\$[\d,]+(?:\.\d+)?/gi, MONEY_MASK)
    .replace(/HK\$/gi, MONEY_MASK)
    .replace(/\$/g, MONEY_MASK);
}

/**
 * Pure, privacy-safe institutional Markdown table builder for Idle-Cash Deployment ideas.
 * When `hideMoney === true`, masks all monetary costs, levels, and share/lot figures
 * to `••••` with zero `$` or `HK$` leaks anywhere in the output.
 */
export function buildCashDeploymentMarkdown(input: {
  recs: readonly CashDeploymentRecommendation[];
  marketFilter: CashRecMarketFilter;
  hideMoney?: boolean;
  now?: Date;
}): string {
  const scopedRecs = filterCashDeploymentRecsByMarket(
    input.recs,
    input.marketFilter,
  );
  const hideMoney = Boolean(input.hideMoney);
  const validDate =
    input.now instanceof Date && !Number.isNaN(input.now.getTime())
      ? input.now
      : new Date();
  const dateStamp = validDate.toISOString().slice(0, 10);

  const marketScopeLabel =
    input.marketFilter === "hkex"
      ? "HKEX Only"
      : input.marketFilter === "us"
        ? "US Only"
        : "All Markets (HKEX + US)";

  const countLabel = `${scopedRecs.length} ${scopedRecs.length === 1 ? "idea" : "ideas"}`;
  const scopeNote = hideMoney
    ? `> Scope: ${marketScopeLabel} · ${countLabel} · Privacy mask active`
    : `> Scope: ${marketScopeLabel} · ${countLabel}`;

  const lines: string[] = [
    `# MarketPulse Idle-Cash Deployment Plan (${dateStamp})`,
    "",
    scopeNote,
    "",
    "| Ticker | Market | Signal | Conviction | Suggested Ticket | Action |",
    "| --- | --- | --- | --- | --- | --- |",
  ];

  if (scopedRecs.length === 0) {
    lines.push("| — | — | — | — | — | No matching deployment ideas |");
  } else {
    for (const rec of scopedRecs) {
      const isHkex = isHkexCashRec(rec);
      const tickerCell = escapeCashMdCell(rec.ticker.trim().toUpperCase());
      const marketCell = isHkex ? "HKEX" : "US";
      const signalCell = escapeCashMdCell(rec.consensusSignal ?? "—");

      const hasEvid =
        typeof rec.evidencePct === "number" &&
        Number.isFinite(rec.evidencePct);
      const hasRr =
        typeof rec.riskReward === "number" && Number.isFinite(rec.riskReward);
      const convictionCell =
        hasEvid && hasRr
          ? `${Math.round(rec.evidencePct!)}% evid · ${rec.riskReward!.toFixed(1)}:1 R:R`
          : hasEvid
            ? `${Math.round(rec.evidencePct!)}% evid`
            : hasRr
              ? `${rec.riskReward!.toFixed(1)}:1 R:R`
              : "—";

      const prefix: "$" | "HK$" =
        rec.currencyPrefix || (isHkex ? "HK$" : "$");

      let suggestedTicketCell: string;
      if (hideMoney) {
        suggestedTicketCell = MONEY_MASK;
      } else {
        const safeShares = Number.isFinite(rec.suggestedShares)
          ? Math.max(0, Math.round(rec.suggestedShares))
          : 0;
        const sizeLabel =
          rec.boardLots != null &&
          Number.isFinite(rec.boardLots) &&
          rec.boardLotSize != null &&
          Number.isFinite(rec.boardLotSize)
            ? `${Math.round(rec.boardLots)} ${Math.round(rec.boardLots) === 1 ? "lot" : "lots"} (${safeShares.toLocaleString("en-US")} sh)`
            : `${safeShares.toLocaleString("en-US")} sh`;
        suggestedTicketCell = `${sizeLabel} · Est. ${fmtWholeMoney(rec.estimatedCost, prefix)}`;
      }

      const upsidePct =
        rec.targetPrice != null &&
        Number.isFinite(rec.targetPrice) &&
        Number.isFinite(rec.pullbackEntry) &&
        rec.pullbackEntry > 0 &&
        rec.targetPrice > rec.pullbackEntry
          ? ((rec.targetPrice - rec.pullbackEntry) / rec.pullbackEntry) * 100
          : null;
      const tagRaw = rec.diversificationTag?.trim() || "Stage pullback";
      const tagSafe = hideMoney ? redactMoneyTokens(tagRaw) : tagRaw;
      const upsidePart =
        upsidePct != null ? ` (+${upsidePct.toFixed(1)}% upside)` : "";
      const earningsPart =
        rec.daysToEarnings != null &&
        Number.isFinite(rec.daysToEarnings) &&
        rec.daysToEarnings >= 0 &&
        rec.daysToEarnings <= 14
          ? ` · Earnings ${Math.round(rec.daysToEarnings)}d`
          : "";

      const levelPart = hideMoney
        ? rec.stopPrice != null && Number.isFinite(rec.stopPrice)
          ? `Entry ${MONEY_MASK} / Stop ${MONEY_MASK}`
          : `Entry ${MONEY_MASK}`
        : rec.stopPrice != null && Number.isFinite(rec.stopPrice)
          ? `Entry ${fmtPrice(rec.pullbackEntry, prefix)} / Stop ${fmtPrice(rec.stopPrice, prefix)}`
          : `Entry ${fmtPrice(rec.pullbackEntry, prefix)}`;

      const actionCell = escapeCashMdCell(
        `${tagSafe} · ${levelPart}${upsidePart}${earningsPart}`,
      );

      lines.push(
        `| ${tickerCell} | ${marketCell} | ${signalCell} | ${convictionCell} | ${escapeCashMdCell(suggestedTicketCell)} | ${actionCell} |`,
      );
    }
  }

  lines.push("");
  lines.push(
    "> Not financial advice. Generated by MarketPulse Personal Portfolio Co-Pilot.",
  );

  return lines.join("\n");
}

export function PortfolioCopilotPanel() {
  const portfolio = usePortfolioState();
  const levelAlerts = useLevelAlerts();
  const tradeJournal = useTradeJournal();
  const riskProfile = usePersonalRiskProfile();
  const magneticCardProps = useMagneticPointerProps<HTMLDivElement>();

  const [displayCurrency, setDisplayCurrency] =
    useState<PortfolioCurrency>("HKD");
  const [hideMoney, setHideMoney] = useState(false);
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

  // Copy Plan, Export CSV, Template CSV & Arm All Missing Stops feedback state
  const [copiedPlan, setCopiedPlan] = useState(false);
  const [copiedCashPlan, setCopiedCashPlan] = useState(false);
  const [savedCsv, setSavedCsv] = useState(false);
  const [savedTemplate, setSavedTemplate] = useState(false);
  const [justArmedAllStops, setJustArmedAllStops] = useState(false);
  const [justLoggedTickers, setJustLoggedTickers] = useState<
    Record<string, boolean>
  >({});
  const copyTimerRef = useRef<number | null>(null);
  const copyCashPlanTimerRef = useRef<number | null>(null);
  const csvTimerRef = useRef<number | null>(null);
  const templateTimerRef = useRef<number | null>(null);
  const armAllTimerRef = useRef<number | null>(null);
  const logJournalTimersRef = useRef<Map<string, number>>(new Map());
  const mountedRef = useRef(true);

  // Idle-cash deployment dual-market filter state
  const [recMarketFilter, setRecMarketFilter] =
    useState<CashRecMarketFilter>("all");

  // Inline buy-thesis tag & anti-panic note editor state
  const [editingThesis, setEditingThesis] = useState<{
    ticker: string;
    surface: "desktop" | "mobile";
  } | null>(null);
  const [frozenRowOrder, setFrozenRowOrder] = useState<string[] | null>(null);
  const [draftThesisTag, setDraftThesisTag] = useState<
    HoldingThesisTag | undefined
  >(undefined);
  const [draftThesisNote, setDraftThesisNote] = useState("");

  // Holdings quick filter, sort & instant search state
  const [holdingsFilter, setHoldingsFilter] = useState<HoldingsFilter>("all");
  const [holdingsSort, setHoldingsSort] = useState<HoldingsSortMode>("priority");
  const [holdingsSearch, setHoldingsSearch] = useState("");

  // Import CSV modal state
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const importFileInputRef = useRef<HTMLInputElement | null>(null);

  // Active 4-tab progressive disclosure workspace section
  const [activeTab, setActiveTab] =
    useState<PortfolioWorkspaceTab>("holdings");

  // Position rebalance 5-second undo state & external focus command bridge
  const [rebalanceUndo, setRebalanceUndo] = useState<{
    snapshot: PortfolioState;
    summary: string;
  } | null>(null);
  const rebalanceUndoTimerRef = useRef<number | null>(null);
  const [rebalanceFocus, setRebalanceFocus] =
    useState<RebalanceFocusCommand | null>(null);
  const rebalanceFocusSeqRef = useRef<number>(0);

  // Smooth-scroll newly mounted #portfolio-rebalance-card on cross-tab focus triggers (DOM-only, zero setState)
  useEffect(() => {
    if (!rebalanceFocus) return;
    const target = document.getElementById("portfolio-rebalance-card");
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [rebalanceFocus]);

  useEffect(() => {
    mountedRef.current = true;
    const logJournalTimers = logJournalTimersRef.current;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (copyCashPlanTimerRef.current !== null) {
        window.clearTimeout(copyCashPlanTimerRef.current);
        copyCashPlanTimerRef.current = null;
      }
      if (csvTimerRef.current !== null) {
        window.clearTimeout(csvTimerRef.current);
        csvTimerRef.current = null;
      }
      if (templateTimerRef.current !== null) {
        window.clearTimeout(templateTimerRef.current);
        templateTimerRef.current = null;
      }
      if (armAllTimerRef.current !== null) {
        window.clearTimeout(armAllTimerRef.current);
        armAllTimerRef.current = null;
      }
      if (rebalanceUndoTimerRef.current !== null) {
        window.clearTimeout(rebalanceUndoTimerRef.current);
        rebalanceUndoTimerRef.current = null;
      }
      for (const timerId of logJournalTimers.values()) {
        window.clearTimeout(timerId);
      }
      logJournalTimers.clear();
    };
  }, []);

  // Close Import CSV modal cleanly on Escape
  useEffect(() => {
    if (!importModalOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setImportModalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [importModalOpen]);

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

  const sortedRows = useMemo(
    () => sortPortfolioHoldingRows(evaluation.rows, holdingsSort),
    [evaluation.rows, holdingsSort],
  );

  const editingThesisTicker = editingThesis?.ticker ?? null;

  // Freeze rendered ticker order while the inline buy-thesis editor is open so
  // live quote/signal hydration never jumps rows mid-click under the pointer.
  const renderedRows = useMemo(() => {
    if (
      editingThesisTicker === null ||
      !frozenRowOrder ||
      frozenRowOrder.length === 0
    ) {
      return sortedRows;
    }
    const orderIndex = new Map<string, number>();
    frozenRowOrder.forEach((ticker, idx) => {
      orderIndex.set(ticker, idx);
    });
    return [...sortedRows].sort((a, b) => {
      const idxA = orderIndex.get(a.ticker);
      const idxB = orderIndex.get(b.ticker);
      if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
      if (idxA !== undefined) return -1;
      if (idxB !== undefined) return 1;
      return 0;
    });
  }, [sortedRows, editingThesisTicker, frozenRowOrder]);

  const holdingsFilterCounts = useMemo(() => {
    let hk = 0;
    let us = 0;
    let underwater = 0;
    let noStop = 0;
    for (const row of evaluation.rows) {
      if (row.currency === "HKD") hk += 1;
      if (row.currency === "USD") us += 1;
      if (row.unrealizedPnl < 0) underwater += 1;
      if (!hasArmedStop(row.ticker, levelAlerts)) noStop += 1;
    }
    return {
      all: evaluation.rows.length,
      hk,
      us,
      underwater,
      no_stop: noStop,
    };
  }, [evaluation.rows, levelAlerts]);

  const effectiveHoldingsFilter: HoldingsFilter =
    holdingsFilter !== "all" && holdingsFilterCounts[holdingsFilter] === 0
      ? "all"
      : holdingsFilter;

  const normalizedHoldingsQuery = holdingsSearch.trim().toLowerCase();
  const isHoldingsFiltered =
    effectiveHoldingsFilter !== "all" || normalizedHoldingsQuery !== "";

  const filteredRows = useMemo(() => {
    if (
      effectiveHoldingsFilter === "all" &&
      normalizedHoldingsQuery === ""
    ) {
      return renderedRows;
    }
    return renderedRows.filter((row) => {
      if (effectiveHoldingsFilter === "hk" && row.currency !== "HKD") {
        return false;
      }
      if (effectiveHoldingsFilter === "us" && row.currency !== "USD") {
        return false;
      }
      if (
        effectiveHoldingsFilter === "underwater" &&
        !(row.unrealizedPnl < 0)
      ) {
        return false;
      }
      if (
        effectiveHoldingsFilter === "no_stop" &&
        hasArmedStop(row.ticker, levelAlerts)
      ) {
        return false;
      }
      if (normalizedHoldingsQuery !== "") {
        const tickerMatch = row.ticker
          .toLowerCase()
          .includes(normalizedHoldingsQuery);
        const tagMatch = (row.holding.thesisTag ?? "")
          .toLowerCase()
          .includes(normalizedHoldingsQuery);
        const noteMatch = (row.holding.note ?? "")
          .toLowerCase()
          .includes(normalizedHoldingsQuery);
        if (!tickerMatch && !tagMatch && !noteMatch) return false;
      }
      return true;
    });
  }, [
    renderedRows,
    effectiveHoldingsFilter,
    normalizedHoldingsQuery,
    levelAlerts,
  ]);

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

  const { hkRecCount, usRecCount } = useMemo(() => {
    let hk = 0;
    let us = 0;
    for (const rec of recommendations) {
      if (isHkexCashRec(rec)) hk += 1;
      else us += 1;
    }
    return { hkRecCount: hk, usRecCount: us };
  }, [recommendations]);

  const hasBothRecMarkets = hkRecCount > 0 && usRecCount > 0;
  const effectiveRecMarketFilter: CashRecMarketFilter = hasBothRecMarkets
    ? recMarketFilter
    : "all";

  const visibleCashRecs = useMemo(
    () =>
      filterCashDeploymentRecsByMarket(
        recommendations,
        effectiveRecMarketFilter,
      ),
    [recommendations, effectiveRecMarketFilter],
  );

  const armedStopByTicker = useMemo(() => {
    const map = new Map<string, number>();
    for (const rule of levelAlerts) {
      if (
        rule.kind === "stop" &&
        typeof rule.price === "number" &&
        Number.isFinite(rule.price) &&
        rule.price > 0
      ) {
        map.set(normalizePortfolioTicker(rule.ticker), rule.price);
      }
    }
    return map;
  }, [levelAlerts]);

  const activeJournalTickers = useMemo(() => {
    const active = new Set<string>();
    for (const entry of tradeJournal) {
      if (entry.status === "planned" || entry.status === "open") {
        active.add(normalizePortfolioTicker(entry.ticker));
      }
    }
    return active;
  }, [tradeJournal]);

  const stressRows = useMemo(
    () =>
      evaluation.rows.map((row) => ({
        ticker: row.ticker,
        currency: row.currency,
        currencyPrefix: row.currencyPrefix,
        shares: row.shares,
        avgCost: row.avgCost,
        spotPrice: row.spotPrice,
        stopPrice: armedStopByTicker.get(row.ticker) ?? row.stopPrice,
      })),
    [evaluation.rows, armedStopByTicker],
  );

  const exposureRows = useMemo(
    () =>
      evaluation.rows.map((row) => ({
        ticker: row.ticker,
        currency: row.currency,
        marketValueUsd: row.marketValueUsd,
        marketValueHkd: row.marketValueHkd,
        unrealizedPnlPct: row.unrealizedPnlPct,
        stopPrice: armedStopByTicker.get(row.ticker) ?? row.stopPrice,
      })),
    [evaluation.rows, armedStopByTicker],
  );

  const catalystRadarHoldings = useMemo(
    () =>
      evaluation.rows.map((row) => ({
        ticker: row.ticker,
        shares: row.shares,
        avgCost: row.avgCost,
        currency: row.currency,
        spotPrice: row.spotPrice,
        stopPrice: armedStopByTicker.get(row.ticker) ?? row.stopPrice,
        hasStopArmed: hasArmedStop(row.ticker, levelAlerts),
      })),
    [evaluation.rows, armedStopByTicker, levelAlerts],
  );

  const rebalanceHoldings = useMemo(
    () =>
      evaluation.rows.map((row) => ({
        id: row.holding.id,
        ticker: row.ticker,
        shares: row.shares,
        avgCost: row.avgCost,
        spotPrice: row.spotPrice,
        currency: row.currency,
        market: (row.currency === "HKD" ? "HKEX" : "US") as "HKEX" | "US",
        boardLot: getHkexBoardLotSize(row.ticker),
      })),
    [evaluation.rows],
  );

  const incomeHoldings = useMemo<PortfolioIncomeHoldingInput[]>(
    () =>
      evaluation.rows.map((row) => ({
        ticker: row.ticker,
        valueDisplay:
          displayCurrency === "HKD" ? row.marketValueHkd : row.marketValueUsd,
        currency: row.currency,
      })),
    [evaluation.rows, displayCurrency],
  );

  const paydayDcaHoldings = useMemo<PaydayDcaHoldingInput[]>(
    () =>
      evaluation.rows.map((row) => {
        const cards = cardsByTicker[row.ticker] ?? [];
        let convSum = 0;
        let convCount = 0;
        for (const card of cards) {
          if (
            typeof card.conviction === "number" &&
            Number.isFinite(card.conviction) &&
            card.conviction > 0
          ) {
            convSum += card.conviction;
            convCount += 1;
          }
        }
        const avgConviction =
          convCount > 0 ? Math.round((convSum / convCount) * 10) / 10 : null;

        return {
          ticker: row.ticker,
          shares: row.shares,
          spotPrice: row.spotPrice,
          currency: row.currency,
          boardLot: getHkexBoardLotSize(row.ticker),
          signal: row.consensusSignal,
          conviction: avgConviction,
        };
      }),
    [evaluation.rows, cardsByTicker],
  );

  const unarmedStopRows = useMemo(
    () =>
      evaluation.rows.filter((row) => {
        if (hasArmedStop(row.ticker, levelAlerts)) return false;
        const suggested = getSuggestedStopPrice(row);
        return suggested != null && suggested > 0;
      }),
    [evaluation.rows, levelAlerts],
  );

  const parsedCsv = useMemo(
    () => parsePortfolioHoldingsCsv(importText),
    [importText],
  );

  const isEmpty = portfolio.holdings.length === 0;
  const showWorkspaceTabs = !isEmpty || rebalanceUndo !== null;
  const effectiveActiveTab: PortfolioWorkspaceTab =
    isEmpty && rebalanceUndo !== null ? "rebalance" : activeTab;
  const hasPortfolioBalances =
    portfolio.holdings.length > 0 ||
    portfolio.idleCashUsd > 0 ||
    portfolio.idleCashHkd > 0;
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

  function handleTogglePrivacyMask() {
    setHideMoney((prev) => !prev);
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
    if (effectiveHoldingsFilter === "all" && holdingsFilter !== "all") {
      setHoldingsFilter("all");
    }
    playDeskSound("complete");
    setTickerInput("");
    setSharesInput("");
    setAvgCostInput("");
    setFormError(null);
  }

  function handleSelectHoldingsFilter(next: HoldingsFilter) {
    setHoldingsFilter(next);
    playDeskSound("tick");
  }

  function handleSelectHoldingsSort(next: HoldingsSortMode) {
    if (next === holdingsSort) return;
    setHoldingsSort(next);
    playDeskSound("tick");
  }

  function handleClearHoldingsSearch() {
    setHoldingsSearch("");
    playDeskSound("tick");
  }

  function handleResetHoldingsFilters() {
    setHoldingsFilter("all");
    setHoldingsSearch("");
    playDeskSound("tick");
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

  function handleArmStopByTicker(ticker: string) {
    const sym = normalizePortfolioTicker(ticker);
    const row = evaluation.rows.find((item) => item.ticker === sym);
    if (!row) return;
    handleArmHoldingStop(row);
  }

  function handleLogHoldingToJournal(
    row: HoldingPrescriptionRow,
    effectiveStop: number,
  ) {
    const sym = normalizePortfolioTicker(row.ticker);
    if (!sym || activeJournalTickers.has(sym)) return;

    const currencyPrefix: "$" | "HK$" = row.currency === "HKD" ? "HK$" : "$";
    const notional = round2(row.avgCost * row.shares);
    const perShareRisk = Math.max(0, row.avgCost - effectiveStop);
    const riskAmount = round2(perShareRisk * row.shares);
    const totalEquityLocal =
      row.currency === "HKD"
        ? evaluation.totalEquityHkd
        : evaluation.totalEquityUsd;
    const riskPct =
      totalEquityLocal > 0 && riskAmount > 0
        ? round2((riskAmount / totalEquityLocal) * 100)
        : 0;
    const targetPrice =
      row.targetPrice != null &&
      Number.isFinite(row.targetPrice) &&
      row.targetPrice > 0
        ? round2(row.targetPrice)
        : null;
    const plannedRr =
      row.riskReward != null &&
      Number.isFinite(row.riskReward) &&
      row.riskReward > 0
        ? round2(row.riskReward)
        : targetPrice != null &&
            targetPrice > row.avgCost &&
            perShareRisk > 0
          ? round2((targetPrice - row.avgCost) / perShareRisk)
          : null;
    const lotSize =
      row.currency === "HKD" ? getHkexBoardLotSize(sym) : null;
    const lots =
      lotSize != null && lotSize > 0
        ? Math.floor(row.shares / lotSize)
        : null;
    const note =
      row.holding.note?.trim() || "Logged from Portfolio Co-Pilot";

    addTradeJournalEntry({
      ticker: sym,
      currencyPrefix,
      direction: "LONG",
      stance: row.consensusSignal ?? "NEUTRAL",
      entryPrice: row.avgCost,
      stopPrice: effectiveStop,
      targetPrice,
      plannedRr,
      shares: row.shares,
      lots,
      lotSize,
      notional,
      riskAmount,
      riskPct,
      note,
      status: "open",
    });
    playDeskSound("complete");

    if (!mountedRef.current) return;
    setJustLoggedTickers((prev) => ({ ...prev, [sym]: true }));
    const existingTimer = logJournalTimersRef.current.get(sym);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
    }
    const timerId = window.setTimeout(() => {
      if (mountedRef.current) {
        setJustLoggedTickers((prev) => {
          if (!prev[sym]) return prev;
          const next = { ...prev };
          delete next[sym];
          return next;
        });
      }
      logJournalTimersRef.current.delete(sym);
    }, 2000);
    logJournalTimersRef.current.set(sym, timerId);
  }

  function renderLogJournalAction(
    row: HoldingPrescriptionRow,
    effectiveStop: number,
    surface: "desktop" | "mobile",
  ) {
    const sym = normalizePortfolioTicker(row.ticker);
    const testId =
      surface === "mobile"
        ? `portfolio-mobile-log-journal-${row.ticker}`
        : `portfolio-log-journal-${row.ticker}`;
    const inJournal = activeJournalTickers.has(sym);
    const justLogged = Boolean(justLoggedTickers[sym]);

    if (inJournal) {
      return (
        <Link
          href="/profile#trade-journal"
          data-testid={testId}
          title={`View ${row.ticker} in Personal Trade Journal`}
          className={cn(
            "al-print-hide print:hidden inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
            !justLogged &&
              "border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)]",
          )}
          style={
            justLogged
              ? {
                  backgroundColor: "var(--al-green-bg)",
                  color: "var(--al-green-fg)",
                  borderColor:
                    "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                }
              : undefined
          }
        >
          {justLogged ? (
            <span>✓ Logged · In Journal</span>
          ) : (
            <>
              <BookOpen className="size-2.5 shrink-0" aria-hidden="true" />
              <span>In Journal</span>
            </>
          )}
        </Link>
      );
    }

    return (
      <button
        type="button"
        data-testid={testId}
        onClick={() => handleLogHoldingToJournal(row, effectiveStop)}
        title={`Log ${row.ticker} holding as an open position in Trade Journal`}
        className="al-print-hide print:hidden inline-flex items-center gap-1 rounded-md border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
      >
        <BookOpen className="size-2.5 shrink-0" aria-hidden="true" />
        <span>Log Journal</span>
      </button>
    );
  }

  function handleArmAllMissingStops() {
    if (unarmedStopRows.length === 0) return;

    let armedCount = 0;
    for (const row of unarmedStopRows) {
      const stopPrice = getSuggestedStopPrice(row);
      if (stopPrice == null || stopPrice <= 0) continue;
      const created = upsertSingleLevelAlert({
        id: `${row.ticker}:stop`,
        ticker: row.ticker,
        kind: "stop",
        label: "Hard Stop",
        price: stopPrice,
        direction: "below",
        currencyPrefix: row.currencyPrefix,
        armedSpot: row.spotPrice,
      });
      if (created) armedCount += 1;
    }

    if (armedCount === 0) return;
    playDeskSound("arm");

    if (!mountedRef.current) return;
    setJustArmedAllStops(true);
    if (armAllTimerRef.current !== null) {
      window.clearTimeout(armAllTimerRef.current);
    }
    armAllTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setJustArmedAllStops(false);
      }
      armAllTimerRef.current = null;
    }, 2000);
  }

  function handleOpenThesisEditor(
    row: HoldingPrescriptionRow,
    surface: "desktop" | "mobile",
  ) {
    if (
      editingThesis &&
      editingThesis.ticker === row.ticker &&
      editingThesis.surface === surface
    ) {
      setEditingThesis(null);
      setFrozenRowOrder(null);
      return;
    }
    setFrozenRowOrder((prev) =>
      prev !== null ? prev : renderedRows.map((item) => item.ticker),
    );
    setEditingThesis({ ticker: row.ticker, surface });
    setDraftThesisTag(row.holding.thesisTag);
    setDraftThesisNote(row.holding.note ?? "");
  }

  function handleSaveThesis(ticker: string) {
    updateHoldingThesis(ticker, {
      thesisTag: draftThesisTag,
      note: draftThesisNote,
    });
    playDeskSound("tick");
    setEditingThesis(null);
    setFrozenRowOrder(null);
  }

  function handleCancelThesis() {
    setEditingThesis(null);
    setFrozenRowOrder(null);
  }

  function clearRebalanceUndoState() {
    if (rebalanceUndoTimerRef.current !== null) {
      window.clearTimeout(rebalanceUndoTimerRef.current);
      rebalanceUndoTimerRef.current = null;
    }
    setRebalanceUndo(null);
  }

  function handleSelectWorkspaceTab(nextTab: PortfolioWorkspaceTab) {
    if (isEmpty && rebalanceUndo !== null && nextTab !== "rebalance") {
      return;
    }
    if (effectiveActiveTab === nextTab) return;
    setActiveTab(nextTab);
    if (nextTab !== "rebalance") {
      setRebalanceFocus(null);
    }
    playDeskSound("tick");
  }

  function handleWorkspaceTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) {
    if (isEmpty && rebalanceUndo !== null) return;
    let targetIndex: number | null = null;
    if (event.key === "ArrowRight") {
      targetIndex = (currentIndex + 1) % PORTFOLIO_WORKSPACE_TABS.length;
    } else if (event.key === "ArrowLeft") {
      targetIndex =
        (currentIndex - 1 + PORTFOLIO_WORKSPACE_TABS.length) %
        PORTFOLIO_WORKSPACE_TABS.length;
    } else if (event.key === "Home") {
      targetIndex = 0;
    } else if (event.key === "End") {
      targetIndex = PORTFOLIO_WORKSPACE_TABS.length - 1;
    }
    if (targetIndex === null) return;
    event.preventDefault();
    const targetTab = PORTFOLIO_WORKSPACE_TABS[targetIndex];
    handleSelectWorkspaceTab(targetTab.id);
    const targetBtn = document.getElementById(`portfolio-tab-${targetTab.id}`);
    targetBtn?.focus();
  }

  function handleFocusRebalance(ticker: string, mode: "trim" | "add") {
    rebalanceFocusSeqRef.current += 1;
    setActiveTab("rebalance");
    setRebalanceFocus({
      ticker: normalizePortfolioTicker(ticker),
      mode,
      seq: rebalanceFocusSeqRef.current,
    });
  }

  function handleApplyRebalance(payload: RebalanceApplyPayload) {
    const targetHolding = portfolio.holdings.find(
      (h) =>
        (payload.holdingId && h.id === payload.holdingId) ||
        normalizePortfolioTicker(h.ticker) ===
          normalizePortfolioTicker(payload.ticker),
    );
    if (!targetHolding) return;

    const previousSnapshot: PortfolioState = {
      holdings: portfolio.holdings.map((h) => ({ ...h })),
      idleCashUsd: portfolio.idleCashUsd,
      idleCashHkd: portfolio.idleCashHkd,
    };

    if (payload.mode === "trim") {
      if (payload.newShares <= 0) {
        if (
          editingThesis?.ticker === normalizePortfolioTicker(targetHolding.ticker)
        ) {
          setEditingThesis(null);
          setFrozenRowOrder(null);
        }
        removePortfolioHolding(targetHolding.id);
      } else {
        upsertPortfolioHolding({
          id: targetHolding.id,
          ticker: targetHolding.ticker,
          shares: payload.newShares,
          avgCost: targetHolding.avgCost,
          currency: targetHolding.currency,
          thesisTag: targetHolding.thesisTag,
          note: targetHolding.note,
          addedAt: targetHolding.addedAt,
        });
      }
      if (payload.currency === "HKD") {
        setPortfolioIdleCash({
          idleCashHkd: round2(
            Math.max(0, portfolio.idleCashHkd + payload.cashDeltaLocal),
          ),
        });
      } else {
        setPortfolioIdleCash({
          idleCashUsd: round2(
            Math.max(0, portfolio.idleCashUsd + payload.cashDeltaLocal),
          ),
        });
      }
    } else {
      upsertPortfolioHolding({
        id: targetHolding.id,
        ticker: targetHolding.ticker,
        shares: payload.newShares,
        avgCost: payload.newAvgCost,
        currency: targetHolding.currency,
        thesisTag: targetHolding.thesisTag,
        note: targetHolding.note,
        addedAt: targetHolding.addedAt,
      });
      if (payload.currency === "HKD") {
        setPortfolioIdleCash({
          idleCashHkd: round2(
            Math.max(0, portfolio.idleCashHkd + payload.cashDeltaLocal),
          ),
        });
      } else {
        setPortfolioIdleCash({
          idleCashUsd: round2(
            Math.max(0, portfolio.idleCashUsd + payload.cashDeltaLocal),
          ),
        });
      }
    }

    const prefix: "$" | "HK$" = payload.currency === "HKD" ? "HK$" : "$";
    const summary =
      payload.mode === "trim"
        ? `Trimmed ${payload.actionShares.toLocaleString("en-US")} sh ${payload.ticker} · +${fmtPrice(payload.cashDeltaLocal, prefix)} idle cash`
        : `Added ${payload.actionShares.toLocaleString("en-US")} sh ${payload.ticker} · New avg ${fmtPrice(payload.newAvgCost, prefix)}`;

    if (!mountedRef.current) return;
    setActiveTab("rebalance");
    setRebalanceUndo({ snapshot: previousSnapshot, summary });
    if (rebalanceUndoTimerRef.current !== null) {
      window.clearTimeout(rebalanceUndoTimerRef.current);
    }
    rebalanceUndoTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setRebalanceUndo(null);
      }
      rebalanceUndoTimerRef.current = null;
    }, REBALANCE_UNDO_DURATION_MS);
  }

  function handleUndoRebalance() {
    if (!rebalanceUndo) return;
    const { snapshot } = rebalanceUndo;
    clearRebalanceUndoState();

    clearPortfolioState();
    for (const holding of snapshot.holdings) {
      upsertPortfolioHolding({
        id: holding.id,
        ticker: holding.ticker,
        shares: holding.shares,
        avgCost: holding.avgCost,
        currency: holding.currency,
        thesisTag: holding.thesisTag,
        note: holding.note,
        addedAt: holding.addedAt,
      });
    }
    setPortfolioIdleCash({
      idleCashUsd: snapshot.idleCashUsd,
      idleCashHkd: snapshot.idleCashHkd,
    });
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

  function handleSelectRecMarketFilter(next: CashRecMarketFilter) {
    if (next === effectiveRecMarketFilter) return;
    setRecMarketFilter(next);
    playDeskSound("tick");
  }

  async function handleCopyCashPlan() {
    if (visibleCashRecs.length === 0) return;
    const markdown = buildCashDeploymentMarkdown({
      recs: visibleCashRecs,
      marketFilter: effectiveRecMarketFilter,
      hideMoney,
    });
    if (!markdown) return;

    let copied = false;
    try {
      copied = await copyTextToClipboard(markdown);
    } catch {
      copied = false;
    }

    if (!copied || !mountedRef.current) return;

    playDeskSound("complete");
    setCopiedCashPlan(true);
    if (copyCashPlanTimerRef.current !== null) {
      window.clearTimeout(copyCashPlanTimerRef.current);
    }
    copyCashPlanTimerRef.current = window.setTimeout(() => {
      copyCashPlanTimerRef.current = null;
      if (mountedRef.current) {
        setCopiedCashPlan(false);
      }
    }, 2000);
  }

  async function handleCopyPlan() {
    const markdownOptions: BuildPortfolioCopilotMarkdownOptions | undefined =
      riskProfile.customized || hideMoney
        ? {
            ...(riskProfile.customized
              ? { preferredBroker: riskProfile.preferredBroker }
              : {}),
            ...(hideMoney ? { hideMoney: true } : {}),
          }
        : undefined;
    const markdown = buildPortfolioCopilotMarkdown(
      evaluation,
      recommendations,
      displayCurrency,
      fxRate,
      undefined,
      markdownOptions,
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

  function handleExportCsv() {
    if (portfolio.holdings.length === 0) return;
    const rowsForExport = evaluation.rows.map((row) => ({
      ticker: row.ticker,
      shares: row.shares,
      avgCost: row.avgCost,
      currency: row.currency,
      stopPrice: armedStopByTicker.get(row.ticker) ?? row.stopPrice,
      thesisTag: row.holding.thesisTag,
      thesisNote: row.holding.note,
      notes: row.holding.note,
    }));
    downloadPortfolioHoldingsCsv(
      rowsForExport,
      portfolio.idleCashHkd,
      portfolio.idleCashUsd,
    );
    playDeskSound("tick");

    if (!mountedRef.current) return;
    setSavedCsv(true);
    if (csvTimerRef.current !== null) {
      window.clearTimeout(csvTimerRef.current);
    }
    csvTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedCsv(false);
      }
      csvTimerRef.current = null;
    }, 2000);
  }

  function handleDownloadCsvTemplate() {
    downloadSamplePortfolioCsvTemplate();
    playDeskSound("tick");

    if (!mountedRef.current) return;
    setSavedTemplate(true);
    if (templateTimerRef.current !== null) {
      window.clearTimeout(templateTimerRef.current);
    }
    templateTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedTemplate(false);
      }
      templateTimerRef.current = null;
    }, 2000);
  }

  function handleOpenImportModal() {
    setImportModalOpen(true);
    playDeskSound("tick");
  }

  function handleImportFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);

    const readText = (): Promise<string> => {
      if (typeof file.text === "function") {
        return file.text();
      }
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve(typeof reader.result === "string" ? reader.result : "");
        reader.onerror = () => reject(reader.error);
        reader.readAsText(file);
      });
    };

    void readText()
      .then((content) => {
        if (mountedRef.current) {
          setImportText(content);
        }
      })
      .catch(() => {
        /* ignore unreadable file errors gracefully */
      });

    e.target.value = "";
  }

  function handleConfirmCsvImport() {
    if (parsedCsv.holdings.length === 0) return;

    if (importMode === "replace") {
      setEditingThesis(null);
      setFrozenRowOrder(null);
      setHoldingsFilter("all");
      setHoldingsSearch("");
      clearPortfolioState();
    } else if (effectiveHoldingsFilter === "all" && holdingsFilter !== "all") {
      setHoldingsFilter("all");
    }

    for (const holding of parsedCsv.holdings) {
      upsertPortfolioHolding({
        ticker: holding.ticker,
        shares: holding.shares,
        avgCost: holding.avgCost,
        currency: holding.currency,
        ...(holding.thesisTag ? { thesisTag: holding.thesisTag } : {}),
        ...(holding.notes ? { note: holding.notes } : {}),
      });

      if (holding.stopPrice != null && holding.stopPrice > 0) {
        upsertSingleLevelAlert({
          id: `${holding.ticker}:stop`,
          ticker: holding.ticker,
          kind: "stop",
          label: "CSV Hard Stop",
          price: holding.stopPrice,
          direction: "below",
          currencyPrefix: holding.currency === "HKD" ? "HK$" : "$",
        });
      }
    }

    if (
      parsedCsv.idleCashHkd !== undefined ||
      parsedCsv.idleCashUsd !== undefined
    ) {
      setPortfolioIdleCash({
        ...(parsedCsv.idleCashHkd !== undefined
          ? { idleCashHkd: parsedCsv.idleCashHkd }
          : {}),
        ...(parsedCsv.idleCashUsd !== undefined
          ? { idleCashUsd: parsedCsv.idleCashUsd }
          : {}),
      });
    }

    playDeskSound("complete");
    setImportModalOpen(false);
    setImportText("");
    setImportFileName(null);
  }

  function renderHoldingThesisBlock(
    row: HoldingPrescriptionRow,
    surface: "desktop" | "mobile",
  ) {
    const isMobile = surface === "mobile";
    const idPrefix = isMobile ? "portfolio-mobile-" : "portfolio-";
    const isEditing =
      editingThesis !== null &&
      editingThesis.ticker === row.ticker &&
      editingThesis.surface === surface;
    const tagAppearance = row.holding.thesisTag
      ? getThesisTagBadgeAppearance(row.holding.thesisTag)
      : null;

    if (isEditing) {
      return (
        <div
          data-testid={`${idPrefix}thesis-editor-${row.ticker}`}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              handleCancelThesis();
            }
          }}
          className="mt-2 min-w-0 max-w-full rounded-lg border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-2.5 shadow-sm space-y-2 print:hidden"
        >
          <div
            role="group"
            aria-label={`Buy-thesis tag for ${row.ticker}`}
            className="flex flex-wrap items-center gap-1"
          >
            {HOLDING_THESIS_TAGS.map((tag) => {
              const selected = draftThesisTag === tag;
              const pillAppearance = getThesisTagBadgeAppearance(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  data-testid={`${idPrefix}thesis-tag-pill-${row.ticker}-${tag}`}
                  aria-pressed={selected}
                  onClick={() =>
                    setDraftThesisTag((prev) => (prev === tag ? undefined : tag))
                  }
                  className={cn(
                    "inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    selected
                      ? cn(
                          "ring-1 ring-[var(--al-gold)]/40 font-bold",
                          pillAppearance.className,
                        )
                      : "border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] text-[var(--al-on-surface-muted)] hover:text-[var(--al-on-surface)]",
                  )}
                  style={selected ? pillAppearance.style : undefined}
                >
                  {tag}
                </button>
              );
            })}
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:flex-nowrap">
            <input
              type="text"
              maxLength={160}
              autoFocus
              aria-label={`Anti-panic buy reason for ${row.ticker}`}
              data-testid={`${idPrefix}thesis-note-input-${row.ticker}`}
              value={draftThesisNote}
              onChange={(e) => setDraftThesisNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSaveThesis(row.ticker);
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  handleCancelThesis();
                }
              }}
              placeholder="Why you own it (anti-panic anchor)..."
              className="h-8 w-full min-w-0 flex-1 rounded-md border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-2.5 text-xs text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25"
            />
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                data-testid={`${idPrefix}thesis-save-${row.ticker}`}
                onClick={() => handleSaveThesis(row.ticker)}
                className="al-gold-gradient inline-flex h-8 items-center justify-center rounded-md px-2.5 text-[11px] font-bold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
              >
                Save
              </button>
              <button
                type="button"
                data-testid={`${idPrefix}thesis-cancel-${row.ticker}`}
                onClick={handleCancelThesis}
                className="al-chip-btn inline-flex h-8 items-center justify-center rounded-md px-2 text-[11px] font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      );
    }

    const hasThesis = Boolean(row.holding.thesisTag || row.holding.note);

    return (
      <div className="mt-1.5 flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 gap-y-1">
        {row.holding.thesisTag && tagAppearance && (
          <span
            data-testid={`${idPrefix}thesis-badge-${row.ticker}`}
            className={cn(
              "inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide",
              tagAppearance.className,
            )}
            style={tagAppearance.style}
          >
            {row.holding.thesisTag}
          </span>
        )}
        {row.holding.note && (
          <span
            data-testid={`${idPrefix}thesis-note-${row.ticker}`}
            title={row.holding.note}
            className="min-w-0 max-w-full truncate text-[11px] leading-snug"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            {row.holding.note}
          </span>
        )}
        <button
          type="button"
          data-testid={`${idPrefix}edit-thesis-${row.ticker}`}
          aria-label={`Edit buy thesis for ${row.ticker}`}
          onClick={() => handleOpenThesisEditor(row, surface)}
          className="al-print-hide print:hidden inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:bg-[var(--al-surface-elevated)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
        >
          <Pencil className="size-2.5 shrink-0" aria-hidden="true" />
          <span>{hasThesis ? "Edit" : "Add thesis"}</span>
        </button>
      </div>
    );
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
            <span data-testid="portfolio-print-total-equity">
              {hideMoney
                ? MONEY_MASK
                : fmtWholeMoney(totalEquityDisplay, displayPrefix)}
            </span>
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
                Live stop coverage, P&amp;L, and HK/US sizing.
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

            {hasPortfolioBalances && (
              <button
                type="button"
                data-testid="portfolio-privacy-toggle-btn"
                aria-pressed={hideMoney}
                data-hidden={hideMoney ? "true" : "false"}
                onClick={handleTogglePrivacyMask}
                title={
                  hideMoney
                    ? "Show personal dollar balances & P&L figures"
                    : "Mask personal dollar balances & P&L figures with •••• on screen and [Hidden] in copied plans"
                }
                className={cn(
                  "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  hideMoney
                    ? "border-[var(--al-gold)] bg-[#fef9eb] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-card)] font-semibold text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)]",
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
            )}

            <button
              type="button"
              data-testid="portfolio-import-csv-btn"
              onClick={handleOpenImportModal}
              className="al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
            >
              <Upload className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Import CSV</span>
            </button>

            <button
              type="button"
              data-testid="portfolio-export-csv-btn"
              onClick={handleExportCsv}
              disabled={isEmpty}
              className={cn(
                "al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                isEmpty && "cursor-not-allowed opacity-45",
              )}
              style={
                savedCsv
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                    }
                  : undefined
              }
            >
              {savedCsv ? (
                <span>✓ Saved CSV</span>
              ) : (
                <>
                  <Download className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Export CSV</span>
                </>
              )}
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
                onClick={() => {
                  clearRebalanceUndoState();
                  setRebalanceFocus(null);
                  if (armAllTimerRef.current !== null) {
                    window.clearTimeout(armAllTimerRef.current);
                    armAllTimerRef.current = null;
                  }
                  setJustArmedAllStops(false);
                  if (copyCashPlanTimerRef.current !== null) {
                    window.clearTimeout(copyCashPlanTimerRef.current);
                    copyCashPlanTimerRef.current = null;
                  }
                  setCopiedCashPlan(false);
                  setRecMarketFilter("all");
                  setEditingThesis(null);
                  setFrozenRowOrder(null);
                  setHoldingsFilter("all");
                  setHoldingsSearch("");
                  setActiveTab("holdings");
                  clearPortfolioState();
                }}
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
                  Track your HK &amp; US holdings
                </h2>
                <p
                  className="text-xs"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Load a sample book or add holdings below.
                </p>
              </div>
              <button
                type="button"
                data-testid="portfolio-load-sample-btn"
                onClick={() => {
                  setHoldingsFilter("all");
                  setHoldingsSearch("");
                  setRecMarketFilter("all");
                  setActiveTab("holdings");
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
            /* Top Executive KPI Strip */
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
                  {hideMoney ? (
                    <span>{MONEY_MASK}</span>
                  ) : (
                    <AnimatedNumber
                      value={totalEquityDisplay}
                      format={(val) => fmtWholeMoney(val, displayPrefix)}
                    />
                  )}
                </div>
                <div
                  data-testid="portfolio-kpi-total-sub"
                  className="mt-1 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] tabular-nums"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  <span>
                    ≈{" "}
                    {hideMoney
                      ? MONEY_MASK
                      : fmtWholeMoney(totalEquityAlt, altPrefix)}{" "}
                    @ {fxRate.toFixed(2)}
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
                  {hideMoney ? (
                    <span>{MONEY_MASK}</span>
                  ) : (
                    <AnimatedNumber
                      value={totalPnlDisplay}
                      format={(val) => fmtSignedMoney(val, displayPrefix)}
                    />
                  )}
                </div>
                <div
                  data-testid="portfolio-kpi-unrealized-pnl-sub"
                  className="mt-1 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] tabular-nums"
                >
                  <span
                    className="font-semibold"
                    style={{ color: signedPnlColor(totalPnlDisplay) }}
                  >
                    {fmtSignedPct(evaluation.totalUnrealizedPnlPct)}
                  </span>
                  <span style={{ color: "var(--al-on-surface-muted)" }}>
                    vs{" "}
                    {hideMoney
                      ? MONEY_MASK
                      : fmtWholeMoney(totalCostDisplay, displayPrefix)}{" "}
                    cost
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
                  {hideMoney ? (
                    <span>{MONEY_MASK}</span>
                  ) : (
                    <AnimatedNumber
                      value={totalIdleCashDisplay}
                      format={(val) => fmtWholeMoney(val, displayPrefix)}
                    />
                  )}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5 print:hidden">
                  <label className="flex min-w-0 items-center gap-1 rounded-md border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2 py-1">
                    <span className="font-mono text-[10px] font-bold text-[var(--al-on-surface-muted)]">
                      US$
                    </span>
                    <input
                      type={hideMoney ? "text" : "number"}
                      min={hideMoney ? undefined : "0"}
                      step={hideMoney ? undefined : "100"}
                      readOnly={hideMoney}
                      disabled={hideMoney}
                      aria-label="Idle USD cash"
                      data-testid="portfolio-cash-usd-input"
                      value={hideMoney ? MONEY_MASK : portfolio.idleCashUsd}
                      onChange={(e) => {
                        if (!hideMoney) {
                          handleCashChange("idleCashUsd", e.target.value);
                        }
                      }}
                      className={cn(
                        "w-full min-w-0 bg-transparent font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)] focus:outline-none",
                        hideMoney && "cursor-not-allowed opacity-75",
                      )}
                    />
                  </label>
                  <label className="flex min-w-0 items-center gap-1 rounded-md border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2 py-1">
                    <span className="font-mono text-[10px] font-bold text-[var(--al-on-surface-muted)]">
                      HK$
                    </span>
                    <input
                      type={hideMoney ? "text" : "number"}
                      min={hideMoney ? undefined : "0"}
                      step={hideMoney ? undefined : "1000"}
                      readOnly={hideMoney}
                      disabled={hideMoney}
                      aria-label="Idle HKD cash"
                      data-testid="portfolio-cash-hkd-input"
                      value={hideMoney ? MONEY_MASK : portfolio.idleCashHkd}
                      onChange={(e) => {
                        if (!hideMoney) {
                          handleCashChange("idleCashHkd", e.target.value);
                        }
                      }}
                      className={cn(
                        "w-full min-w-0 bg-transparent font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)] focus:outline-none",
                        hideMoney && "cursor-not-allowed opacity-75",
                      )}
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
                      {hideMoney
                        ? MONEY_MASK
                        : `-${fmtWholeMoney(shock3Display, displayPrefix)}`}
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
                      {hideMoney
                        ? MONEY_MASK
                        : `-${fmtWholeMoney(shock5Display, displayPrefix)}`}
                    </span>
                  </div>
                </div>
                <div
                  className="mt-1.5 text-[11px]"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Invested equity only (excludes cash).
                </div>
              </div>
            </div>
        )}
      </section>

      {/* Clean 4-Tab Portfolio Workspace Bar */}
      {showWorkspaceTabs && (
        <div
          data-testid="portfolio-workspace-tabs"
          role="tablist"
          aria-label="Portfolio workspace sections"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-1.5 shadow-xs"
        >
          {PORTFOLIO_WORKSPACE_TABS.map((tab, idx) => {
            const active = effectiveActiveTab === tab.id;
            const disabled =
              isEmpty && rebalanceUndo !== null && tab.id !== "rebalance";
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`portfolio-tab-${tab.id}`}
                data-testid={tab.testId}
                aria-selected={active}
                aria-controls={`portfolio-tabpanel-${tab.id}`}
                data-active={active ? "true" : "false"}
                disabled={disabled}
                onClick={() => handleSelectWorkspaceTab(tab.id)}
                onKeyDown={(e) => handleWorkspaceTabKeyDown(e, idx)}
                className={cn(
                  "inline-flex min-w-0 max-w-full cursor-pointer items-center justify-center rounded-lg border px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  active
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-white text-slate-700 hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e] dark:text-slate-200 dark:hover:border-[var(--al-gold)]/50",
                  disabled && "cursor-not-allowed opacity-45",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Tab 1: Holdings (Default) — Holdings Table + Quick-Add + Exposure Card */}
      {showWorkspaceTabs && effectiveActiveTab === "holdings" && !isEmpty && (
        <div
          id="portfolio-tabpanel-holdings"
          role="tabpanel"
          aria-labelledby="portfolio-tab-holdings"
          data-testid="portfolio-tabpanel-holdings"
          className="space-y-5"
        >
          <section className="rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-5 sm:p-6 shadow-xs space-y-5">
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
                  Over 25% weight:{" "}
                  <strong className="font-mono">
                    {evaluation.concentrationAlerts
                      .map((a) => `${a.ticker} (${a.weightPct.toFixed(1)}%)`)
                      .join(" · ")}
                  </strong>{" "}
                  — consider trimming.
                </span>
              </div>
            )}

            {/* Action Prescription Section */}
            <div className="space-y-3">
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="al-eyebrow">Action prescriptions</div>
                  <h2 className="mt-0.5 text-sm font-bold text-[var(--al-on-surface)]">
                    Current Holdings ({evaluation.rows.length})
                  </h2>
                </div>
                <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                  {portfolio.holdings.length > 0 &&
                    (unarmedStopRows.length > 0 || justArmedAllStops) && (
                      <button
                        type="button"
                        data-testid="portfolio-arm-all-stops-btn"
                        onClick={handleArmAllMissingStops}
                        disabled={unarmedStopRows.length === 0}
                        title={
                          unarmedStopRows.length > 0
                            ? `Arm protective stop alerts for all ${unarmedStopRows.length} unprotected holdings`
                            : "All holdings have protective stop alerts armed"
                        }
                        className={cn(
                          "al-print-hide print:hidden inline-flex max-w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                          justArmedAllStops && unarmedStopRows.length === 0
                            ? "al-chip-btn cursor-default"
                            : "al-gold-gradient",
                        )}
                        style={
                          justArmedAllStops && unarmedStopRows.length === 0
                            ? {
                                backgroundColor: "var(--al-green-bg)",
                                color: "var(--al-green-fg)",
                                borderColor:
                                  "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                              }
                            : undefined
                        }
                      >
                        {justArmedAllStops && unarmedStopRows.length === 0 ? (
                          <span>✓ All Stops Armed</span>
                        ) : (
                          <>
                            <ShieldCheck
                              className="size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>Arm All Stops ({unarmedStopRows.length})</span>
                          </>
                        )}
                      </button>
                    )}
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

              {/* Holdings Quick Filter & Instant Search Strip */}
              {evaluation.rows.length > 0 && (
                <div
                  data-testid="portfolio-holdings-filter-bar"
                  className="al-print-hide print:hidden flex min-w-0 max-w-full flex-col gap-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                    <div
                      role="group"
                      aria-label="Filter holdings"
                      className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                    >
                      {(
                        [
                          {
                            id: "all" as const,
                            label: "All",
                            count: holdingsFilterCounts.all,
                            testId: "portfolio-filter-all",
                            alwaysShow: true,
                          },
                          {
                            id: "hk" as const,
                            label: "HKEX",
                            count: holdingsFilterCounts.hk,
                            testId: "portfolio-filter-hk",
                            alwaysShow: false,
                          },
                          {
                            id: "us" as const,
                            label: "US",
                            count: holdingsFilterCounts.us,
                            testId: "portfolio-filter-us",
                            alwaysShow: false,
                          },
                          {
                            id: "underwater" as const,
                            label: "Underwater",
                            count: holdingsFilterCounts.underwater,
                            testId: "portfolio-filter-underwater",
                            alwaysShow: false,
                          },
                          {
                            id: "no_stop" as const,
                            label: "No Stop",
                            count: holdingsFilterCounts.no_stop,
                            testId: "portfolio-filter-no-stop",
                            alwaysShow: false,
                          },
                        ] as const
                      )
                        .filter((chip) => chip.alwaysShow || chip.count > 0)
                        .map((chip) => {
                          const active = effectiveHoldingsFilter === chip.id;
                          return (
                            <button
                              key={chip.id}
                              type="button"
                              data-testid={chip.testId}
                              aria-pressed={active}
                              onClick={() =>
                                handleSelectHoldingsFilter(chip.id)
                              }
                              className={cn(
                                "inline-flex max-w-full items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold tabular-nums whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                                active
                                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                                  : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-slate-300 dark:bg-[#1e293b] dark:text-slate-200 dark:hover:border-slate-600",
                              )}
                            >
                              {chip.label} ({chip.count})
                            </button>
                          );
                        })}
                    </div>

                    {isHoldingsFiltered && (
                      <span
                        data-testid="portfolio-holdings-filtered-count"
                        className="font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        Showing {filteredRows.length} of{" "}
                        {evaluation.rows.length}
                      </span>
                    )}
                  </div>

                  <div className="relative flex w-full min-w-0 max-w-full min-h-9 shrink-0 items-center sm:w-52">
                    <Search
                      className="pointer-events-none absolute left-2.5 size-3.5 shrink-0 text-[var(--al-on-surface-muted)]"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      data-testid="portfolio-holdings-search"
                      aria-label="Search holdings"
                      placeholder="Search ticker or thesis..."
                      value={holdingsSearch}
                      onChange={(e) => setHoldingsSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape" && holdingsSearch.length > 0) {
                          e.preventDefault();
                          handleClearHoldingsSearch();
                        }
                      }}
                      className={cn(
                        "w-full min-w-0 max-w-full min-h-9 shrink-0 sm:w-52 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] py-1.5 pl-8 text-xs text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25",
                        holdingsSearch.length > 0 ? "pr-8" : "pr-3",
                      )}
                    />
                    {holdingsSearch.length > 0 && (
                      <button
                        type="button"
                        data-testid="portfolio-holdings-search-clear"
                        aria-label="Clear holdings search"
                        onClick={handleClearHoldingsSearch}
                        className="absolute right-1.5 inline-flex size-6 items-center justify-center rounded-md text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-100 hover:text-[var(--al-on-surface)] dark:hover:bg-[#1e293b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                      >
                        <X className="size-3.5 shrink-0" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Holdings Sort Pill Bar */}
              {evaluation.rows.length >= 2 && (
                <div
                  data-testid="portfolio-holdings-sort-bar"
                  role="group"
                  aria-label="Sort holdings"
                  className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
                >
                  <span className="mr-0.5 text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                    Sort
                  </span>
                  {HOLDINGS_SORT_OPTIONS.map((opt) => {
                    const active = holdingsSort === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`portfolio-sort-${opt.id}`}
                        aria-pressed={active}
                        onClick={() => handleSelectHoldingsSort(opt.id)}
                        className={cn(
                          "inline-flex max-w-full items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                          active
                            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 dark:bg-[#161e2e]",
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {filteredRows.length === 0 ? (
                <div
                  data-testid="portfolio-holdings-empty-filter"
                  className="flex min-w-0 max-w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-8 text-center"
                >
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-[var(--al-on-surface)]">
                      No holdings match your current filter
                    </div>
                    <p
                      className="text-xs"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      Clear your search or switch back to all{" "}
                      {evaluation.rows.length}{" "}
                      {evaluation.rows.length === 1 ? "holding" : "holdings"}.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="portfolio-holdings-reset-filter-btn"
                    onClick={handleResetHoldingsFilters}
                    className="print:hidden inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-bold text-[#7c5a00] transition-colors hover:opacity-90 dark:bg-[#241d0c] dark:text-[#f5d57a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <>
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
                        {filteredRows.map((row) => {
                      const meta = ACTION_META[row.action];
                      const armed = hasArmedStop(row.ticker, levelAlerts);
                      const effectiveStop =
                        row.stopPrice ?? round2(row.spotPrice * 0.94);
                      const boardLotSize =
                        row.currency === "HKD"
                          ? getHkexBoardLotSize(row.ticker)
                          : null;
                      const lotCount =
                        boardLotSize != null &&
                        boardLotSize > 0 &&
                        row.shares >= boardLotSize &&
                        row.shares % boardLotSize === 0
                          ? Math.round(row.shares / boardLotSize)
                          : null;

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
                              {lotCount != null && (
                                <span
                                  className="ml-1 text-[10px] font-normal"
                                  style={{ color: "var(--al-on-surface-muted)" }}
                                >
                                  ({lotCount} {lotCount === 1 ? "lot" : "lots"})
                                </span>
                              )}
                            </div>
                            <div
                              className="text-[11px]"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              @ {fmtPrice(row.avgCost, row.currencyPrefix)}
                            </div>
                            <div
                              data-testid={`portfolio-holding-value-${row.ticker}`}
                              className="text-[10px]"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              Val{" "}
                              {hideMoney
                                ? MONEY_MASK
                                : fmtWholeMoney(
                                    row.marketValue,
                                    row.currencyPrefix,
                                  )}
                            </div>
                          </td>

                          <td className="px-3 py-3 text-right align-top font-mono tabular-nums">
                            <div className="font-semibold text-[var(--al-on-surface)]">
                              {fmtPrice(row.spotPrice, row.currencyPrefix)}
                            </div>
                            <div
                              data-testid={`portfolio-holding-pnl-${row.ticker}`}
                              className="text-[11px] font-semibold"
                              style={{ color: signedPnlColor(row.unrealizedPnl) }}
                            >
                              {hideMoney
                                ? MONEY_MASK
                                : fmtSignedMoney(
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

                          <td className="min-w-[230px] max-w-sm px-3 py-3 align-top text-xs leading-snug text-[var(--al-on-surface)]">
                            <div>{row.rationale}</div>
                            {renderHoldingThesisBlock(row, "desktop")}
                          </td>

                          <td className="px-3 py-3 text-right align-top print:hidden">
                            <div className="flex flex-col items-end gap-1.5">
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
                                  onClick={() => {
                                    if (editingThesis?.ticker === row.ticker) {
                                      setEditingThesis(null);
                                      setFrozenRowOrder(null);
                                    }
                                    removePortfolioHolding(row.holding.id);
                                  }}
                                  className="inline-flex size-7 items-center justify-center rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-bearish)]/40 hover:text-[var(--al-red-fg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                                >
                                  <X className="size-3.5" aria-hidden="true" />
                                </button>
                              </div>

                              {renderLogJournalAction(
                                row,
                                armedStopByTicker.get(row.ticker) ??
                                  effectiveStop,
                                "desktop",
                              )}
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
                {filteredRows.map((row) => {
                  const meta = ACTION_META[row.action];
                  const armed = hasArmedStop(row.ticker, levelAlerts);
                  const effectiveStop =
                    row.stopPrice ?? round2(row.spotPrice * 0.94);
                  const boardLotSize =
                    row.currency === "HKD"
                      ? getHkexBoardLotSize(row.ticker)
                      : null;
                  const lotCount =
                    boardLotSize != null &&
                    boardLotSize > 0 &&
                    row.shares >= boardLotSize &&
                    row.shares % boardLotSize === 0
                      ? Math.round(row.shares / boardLotSize)
                      : null;

                  return (
                    <article
                      key={`mobile-${row.holding.id}`}
                      data-testid={`portfolio-mobile-card-${row.ticker}`}
                      className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5 space-y-2.5"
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
                            {row.shares.toLocaleString("en-US")} sh
                            {lotCount != null
                              ? ` (${lotCount} ${lotCount === 1 ? "lot" : "lots"})`
                              : ""}{" "}
                            @ {fmtPrice(row.avgCost, row.currencyPrefix)} ·{" "}
                            {row.weightPct.toFixed(1)}% wt
                          </div>
                        </div>

                        <button
                          type="button"
                          data-testid={`portfolio-mobile-remove-${row.ticker}`}
                          aria-label={`Remove ${row.ticker} (mobile)`}
                          onClick={() => {
                            if (editingThesis?.ticker === row.ticker) {
                              setEditingThesis(null);
                              setFrozenRowOrder(null);
                            }
                            removePortfolioHolding(row.holding.id);
                          }}
                          className="print:hidden inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)]"
                        >
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-baseline justify-between gap-2 border-y border-[var(--al-outline)]/70 py-2 font-mono text-xs tabular-nums">
                        <span className="font-semibold text-[var(--al-on-surface)]">
                          Spot {fmtPrice(row.spotPrice, row.currencyPrefix)}
                          <span
                            data-testid={`portfolio-mobile-value-${row.ticker}`}
                            className="ml-1.5 font-normal text-[11px]"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            · Val{" "}
                            {hideMoney
                              ? MONEY_MASK
                              : fmtWholeMoney(
                                  row.marketValue,
                                  row.currencyPrefix,
                                )}
                          </span>
                        </span>
                        <span
                          data-testid={`portfolio-mobile-pnl-${row.ticker}`}
                          className="font-bold"
                          style={{ color: signedPnlColor(row.unrealizedPnl) }}
                        >
                          {hideMoney
                            ? MONEY_MASK
                            : fmtSignedMoney(
                                row.unrealizedPnl,
                                row.currencyPrefix,
                              )}{" "}
                          ({fmtSignedPct(row.unrealizedPnlPct)})
                        </span>
                      </div>

                      <div className="min-w-0">
                        <p className="text-xs leading-snug text-[var(--al-on-surface)]">
                          {row.rationale}
                        </p>
                        {renderHoldingThesisBlock(row, "mobile")}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                        <span
                          className="font-mono text-[11px] tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          Stop {fmtPrice(effectiveStop, row.currencyPrefix)}
                        </span>
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {renderLogJournalAction(
                            row,
                            armedStopByTicker.get(row.ticker) ?? effectiveStop,
                            "mobile",
                          )}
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
                      </div>
                    </article>
                  );
                })}
              </div>
                </>
              )}
            </div>

            {/* Inline Quick-Add / Edit Form */}
            {addHoldingForm}
          </section>

          {/* Smart Portfolio Exposure & Concentration Guard + Privacy-Safe Health PNG Card */}
          <PortfolioExposureCard
            rows={exposureRows}
            idleCashUsd={portfolio.idleCashUsd}
            idleCashHkd={portfolio.idleCashHkd}
            displayCurrency={displayCurrency}
            fxRate={fxRate}
            unrealizedPnlDisplay={totalPnlDisplay}
            unrealizedPnlPct={evaluation.totalUnrealizedPnlPct}
            overnightShock5Display={shock5Display}
            onSimulateTrim={(ticker) => handleFocusRebalance(ticker, "trim")}
          />
        </div>
      )}

      {/* Tab 2: Risk & Stress — Sector Balance + Recovery Strip + Stress Simulator */}
      {showWorkspaceTabs && effectiveActiveTab === "risk" && !isEmpty && (
        <div
          id="portfolio-tabpanel-risk"
          role="tabpanel"
          aria-labelledby="portfolio-tab-risk"
          data-testid="portfolio-tabpanel-risk"
          className="space-y-5"
        >
          {/* Sector Concentration & Hidden Tech-Beta Guard */}
          <PortfolioSectorBalanceStrip
            rows={evaluation.rows}
            displayCurrency={displayCurrency}
            fxRate={fxRate}
          />

          {/* Underwater Position Recovery & Loss-Asymmetry Strip */}
          <PortfolioRecoveryStrip
            rows={evaluation.rows}
            onJumpToRebalance={(ticker) => handleFocusRebalance(ticker, "add")}
          />

          {/* Interactive 60fps Portfolio Stress-Test & FX Shock Simulator */}
          <PortfolioStressSimulator
            rows={stressRows}
            idleCashUsd={portfolio.idleCashUsd}
            idleCashHkd={portfolio.idleCashHkd}
            displayCurrency={displayCurrency}
            liveFxRate={fxRate}
          />
        </div>
      )}

      {/* Tab 3: Rebalance & DCA — Rebalance Simulator + Payday DCA + Idle Cash Ideas */}
      {showWorkspaceTabs && effectiveActiveTab === "rebalance" && (
        <div
          id="portfolio-tabpanel-rebalance"
          role="tabpanel"
          aria-labelledby="portfolio-tab-rebalance"
          data-testid="portfolio-tabpanel-rebalance"
          className="space-y-5"
        >
          {/* Interactive Position Trim / Add & Break-Even Rebalance Simulator */}
          <div id="portfolio-rebalance-card" className="scroll-mt-24">
            <PortfolioRebalanceCard
              holdings={rebalanceHoldings}
              idleCashUsd={portfolio.idleCashUsd}
              idleCashHkd={portfolio.idleCashHkd}
              totalPortfolioEquityDisplay={totalEquityDisplay}
              fxRate={fxRate}
              displayCurrency={displayCurrency}
              focusCommand={rebalanceFocus}
              onApplyRebalance={handleApplyRebalance}
              undoSummary={rebalanceUndo?.summary ?? null}
              onUndoRebalance={handleUndoRebalance}
            />
          </div>

          {/* Monthly Payday DCA Allocator */}
          {!isEmpty && (
            <PortfolioPaydayDcaCard
              holdings={paydayDcaHoldings}
              displayCurrency={displayCurrency}
              fxRate={fxRate}
            />
          )}

          {/* Best Use of Idle Cash Module */}
          <section
            data-testid="portfolio-cash-recommendations"
            aria-label="Best Use of Idle Cash"
            className="rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-5 sm:p-6 shadow-xs space-y-4"
          >
            <div className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-3">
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
                    Board-lot HKEX and US pullback ideas.
                  </p>
                </div>
              </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2">
            <div
              data-testid="portfolio-rec-cash-summary"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              <span>
                US Cash:{" "}
                <strong className="text-[var(--al-on-surface)]">
                  {hideMoney
                    ? MONEY_MASK
                    : fmtWholeMoney(portfolio.idleCashUsd, "$")}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                HK Cash:{" "}
                <strong className="text-[var(--al-on-surface)]">
                  {hideMoney
                    ? MONEY_MASK
                    : fmtWholeMoney(portfolio.idleCashHkd, "HK$")}
                </strong>
              </span>
            </div>

            {hasBothRecMarkets && (
              <div
                data-testid="portfolio-rec-market-filter"
                role="group"
                aria-label="Filter cash deployment ideas by market"
                className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1"
              >
                {(
                  [
                    {
                      id: "all" as const,
                      label: `All (${recommendations.length})`,
                      testId: "portfolio-rec-market-all",
                    },
                    {
                      id: "hkex" as const,
                      label: `HKEX (${hkRecCount})`,
                      testId: "portfolio-rec-market-hkex",
                    },
                    {
                      id: "us" as const,
                      label: `US (${usRecCount})`,
                      testId: "portfolio-rec-market-us",
                    },
                  ] as const
                ).map((opt) => {
                  const active = effectiveRecMarketFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={opt.testId}
                      aria-pressed={active}
                      data-active={active ? "true" : "false"}
                      onClick={() => handleSelectRecMarketFilter(opt.id)}
                      className={cn(
                        "inline-flex max-w-full cursor-pointer items-center rounded-lg border px-2.5 py-1 text-[11px] font-semibold tabular-nums whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                        active
                          ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-slate-300 dark:bg-[#1e293b] dark:text-slate-200 dark:hover:border-slate-600",
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}

            {visibleCashRecs.length > 0 && (
              <button
                type="button"
                data-testid="portfolio-rec-copy-btn"
                data-copied={copiedCashPlan ? "true" : "false"}
                aria-label={
                  copiedCashPlan
                    ? "Copied cash deployment plan"
                    : "Copy cash deployment plan"
                }
                title={
                  hideMoney
                    ? "Copy privacy-masked cash deployment plan as Markdown"
                    : "Copy cash deployment plan as Markdown"
                }
                onClick={() => void handleCopyCashPlan()}
                className={cn(
                  "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  copiedCashPlan
                    ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950"
                    : "border-[var(--al-outline)] bg-slate-50 text-slate-700 hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b] dark:text-slate-200 dark:hover:border-[var(--al-gold)]/60",
                )}
              >
                {copiedCashPlan ? (
                  <>
                    <Check className="size-3 shrink-0" aria-hidden="true" />
                    <span>Copied Plan</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3 shrink-0" aria-hidden="true" />
                    <span>Copy Cash Plan</span>
                  </>
                )}
              </button>
            )}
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
              Add idle USD/HKD cash to size setups.
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {visibleCashRecs.map((rec) => {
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
                        data-testid={`portfolio-rec-cost-${rec.ticker}`}
                        className="font-semibold"
                        style={{ color: "var(--al-gold)" }}
                      >
                        Est.{" "}
                        {hideMoney
                          ? MONEY_MASK
                          : fmtWholeMoney(rec.estimatedCost, rec.currencyPrefix)}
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
                      {rec.targetPrice != null &&
                        rec.targetPrice > rec.pullbackEntry &&
                        rec.pullbackEntry > 0 && (
                          <span
                            className="font-semibold"
                            style={{ color: "var(--al-green-fg)" }}
                          >
                            +
                            {(
                              ((rec.targetPrice - rec.pullbackEntry) /
                                rec.pullbackEntry) *
                              100
                            ).toFixed(1)}
                            % upside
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
      )}

      {/* Tab 4: Income & Events — Passive Income & Yield + Catalyst Radar */}
      {showWorkspaceTabs && effectiveActiveTab === "income" && !isEmpty && (
        <div
          id="portfolio-tabpanel-income"
          role="tabpanel"
          aria-labelledby="portfolio-tab-income"
          data-testid="portfolio-tabpanel-income"
          className="space-y-5"
        >
          {/* Idle Cash Yield & Dry Powder Runway Card */}
          {(portfolio.idleCashUsd > 0 || portfolio.idleCashHkd > 0) && (
            <PortfolioIncomeCard
              idleCashUsd={portfolio.idleCashUsd}
              idleCashHkd={portfolio.idleCashHkd}
              displayCurrency={displayCurrency}
              fxRate={fxRate}
              totalPortfolioEquityDisplay={totalEquityDisplay}
              holdings={incomeHoldings}
            />
          )}

          {/* Personal Holdings Catalyst & Earnings Ambush Radar + 1-Click .ics Export */}
          <PortfolioCatalystRadar
            holdings={catalystRadarHoldings}
            liveQuotesByTicker={liveQuotesByTicker}
            onArmStop={handleArmStopByTicker}
          />
        </div>
      )}

      {/* 1-Click Futu / IBKR / Excel CSV Import Modal (100% solid opaque Light/Dark surface) */}
      {importModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 print:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setImportModalOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="portfolio-import-csv-title"
            data-testid="portfolio-import-csv-modal"
            style={{ isolation: "isolate" }}
            className="w-full max-w-xl rounded-2xl border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] p-5 sm:p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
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
                  <FileSpreadsheet className="size-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="al-eyebrow">Futu / Moomoo · IBKR · Excel</div>
                  <h2
                    id="portfolio-import-csv-title"
                    className="mt-0.5 text-base font-bold text-[var(--al-on-surface)]"
                  >
                    Import Portfolio CSV
                  </h2>
                  <p
                    className="mt-0.5 text-xs"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    Upload or paste CSV/TSV (HK codes normalize to <code className="font-mono">0700.HK</code>).
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Close CSV import modal"
                data-testid="portfolio-import-close-btn"
                onClick={() => setImportModalOpen(false)}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] text-[var(--al-on-surface-muted)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            {/* File Upload Zone & Template Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] px-3.5 py-2.5">
              <div className="min-w-0 text-xs">
                <span className="font-semibold text-[var(--al-on-surface)]">
                  {importFileName ? importFileName : "Upload .csv, .tsv, or .txt"}
                </span>
                <span
                  className="ml-2 text-[11px]"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  Comma or tab separated
                </span>
              </div>
              <input
                ref={importFileInputRef}
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
                data-testid="portfolio-import-file-input"
                onChange={handleImportFileChange}
                className="sr-only"
              />
              <div className="flex max-w-full flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="portfolio-csv-template-btn"
                  onClick={handleDownloadCsvTemplate}
                  title="Download a ready-to-fill HKEX & US starter CSV template with board lots, stops, and thesis tags"
                  className="al-chip-btn al-print-hide print:hidden shrink-0 whitespace-nowrap bg-white dark:bg-[#161e2e] px-3 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  style={
                    savedTemplate
                      ? {
                          backgroundColor: "var(--al-green-bg)",
                          color: "var(--al-green-fg)",
                          borderColor:
                            "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
                        }
                      : undefined
                  }
                >
                  {savedTemplate ? (
                    <>
                      <Check className="size-3.5 shrink-0" aria-hidden="true" />
                      <span>Template saved</span>
                    </>
                  ) : (
                    <>
                      <Download
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Download Template (.csv)</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => importFileInputRef.current?.click()}
                  className="al-chip-btn shrink-0 whitespace-nowrap px-3 py-1 text-xs font-semibold"
                >
                  <Upload className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Choose File</span>
                </button>
              </div>
            </div>

            {/* Direct Paste Textarea */}
            <div className="space-y-1.5">
              <label
                htmlFor="portfolio-import-csv-textarea"
                className="text-xs font-semibold text-[var(--al-on-surface)]"
              >
                Or paste holdings directly
              </label>
              <textarea
                id="portfolio-import-csv-textarea"
                data-testid="portfolio-import-textarea"
                rows={5}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={"0700.HK, 200, 340, 318\nNVDA, 15, 138, 126"}
                className="w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3 font-mono text-xs text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25"
              />
            </div>

            {/* Live Preview Strip */}
            <div className="rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#1e293b] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  data-testid="portfolio-import-preview-count"
                  className="font-mono text-xs font-bold tabular-nums"
                  style={{
                    color:
                      parsedCsv.holdings.length > 0
                        ? "var(--al-green-fg)"
                        : "var(--al-on-surface-muted)",
                  }}
                >
                  {parsedCsv.holdings.length > 0
                    ? `Ready to import ${parsedCsv.holdings.length} ${parsedCsv.holdings.length === 1 ? "holding" : "holdings"}`
                    : "Ready to import 0 holdings"}
                </span>

                {parsedCsv.skippedCount > 0 && (
                  <span
                    className="font-mono text-[11px] font-semibold"
                    style={{ color: "var(--al-amber-fg)" }}
                  >
                    {parsedCsv.skippedCount} skipped
                  </span>
                )}
              </div>

              {parsedCsv.holdings.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {parsedCsv.holdings.slice(0, 6).map((h) => {
                    const prefix = h.currency === "HKD" ? "HK$" : "$";
                    return (
                      <span
                        key={h.ticker}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--al-outline)] bg-white dark:bg-[#161e2e] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[var(--al-on-surface)]"
                      >
                        <strong>{h.ticker}</strong>
                        <span style={{ color: "var(--al-on-surface-muted)" }}>
                          {h.shares} @ {prefix}
                          {h.avgCost.toFixed(2)}
                        </span>
                        {h.stopPrice != null && (
                          <span style={{ color: "var(--al-amber-fg)" }}>
                            · stop {prefix}
                            {h.stopPrice.toFixed(2)}
                          </span>
                        )}
                        {h.thesisTag && (
                          <span style={{ color: "var(--al-gold)" }}>
                            · {h.thesisTag}
                          </span>
                        )}
                      </span>
                    );
                  })}
                  {parsedCsv.holdings.length > 6 && (
                    <span
                      className="font-mono text-[11px]"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      +{parsedCsv.holdings.length - 6} more
                    </span>
                  )}
                </div>
              )}

              {parsedCsv.errors.length > 0 && (
                <p
                  className="text-[11px]"
                  style={{ color: "var(--al-amber-fg)" }}
                >
                  {parsedCsv.errors.slice(0, 2).join(" · ")}
                </p>
              )}
            </div>

            {/* Import Mode Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--al-on-surface)]">
                Import Mode
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="portfolio-import-mode-merge"
                  data-active={importMode === "merge" ? "true" : "false"}
                  onClick={() => setImportMode("merge")}
                  className="al-chip-btn whitespace-nowrap px-3 py-1.5 text-xs font-semibold"
                >
                  Merge / Update existing
                </button>
                <button
                  type="button"
                  data-testid="portfolio-import-mode-replace"
                  data-active={importMode === "replace" ? "true" : "false"}
                  onClick={() => setImportMode("replace")}
                  className="al-chip-btn whitespace-nowrap px-3 py-1.5 text-xs font-semibold"
                >
                  Replace portfolio
                </button>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="al-chip-btn whitespace-nowrap px-3.5 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="portfolio-import-submit-btn"
                disabled={parsedCsv.holdings.length === 0}
                onClick={handleConfirmCsvImport}
                className={cn(
                  "al-gold-gradient inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                  parsedCsv.holdings.length === 0 &&
                    "cursor-not-allowed opacity-45",
                )}
              >
                <Upload className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Import Holdings</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
