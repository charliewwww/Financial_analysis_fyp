"use client";

import type * as React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Briefcase,
  Check,
  Copy,
  Download,
  FileText,
  Flame,
  NotebookText,
  Printer,
  ShieldCheck,
} from "lucide-react";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { playDeskSound } from "@/lib/desk-audio";
import {
  computeDisciplineStreak,
  getDisciplineHktDateKey,
  useDisciplineHistory,
  type DisciplineStreakSummary,
} from "@/lib/discipline-streak-store";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  usePortfolioState,
  type PortfolioState,
} from "@/lib/portfolio-store";
import {
  usePersonalRiskProfile,
  type PersonalRiskProfile,
  type PreferredBroker,
} from "@/lib/risk-profile-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  computeJournalDisciplineStats,
  useTradeJournal,
  type TradeJournalEntry,
} from "@/lib/trade-journal-store";
import { cn } from "@/lib/utils";

export type WeeklyReviewGrade = "A" | "B" | "C" | "D";

export interface ComputeWeeklyReviewSummaryInput {
  riskProfile: PersonalRiskProfile;
  streakSummary: DisciplineStreakSummary;
  journalEntries: readonly TradeJournalEntry[];
  portfolioState: PortfolioState;
}

export interface WeeklyReviewRiskRulesSummary {
  usAccountUsd: number;
  hkAccountHkd: number;
  defaultRiskPct: number;
  maxSingleNameCapPct: number;
  preferredBroker: PreferredBroker;
  customized: boolean;
  usMaxLossPerTrade: number;
  hkMaxLossPerTrade: number;
}

export interface WeeklyReviewDisciplineSummary {
  todayKey: string;
  currentStreakDays: number;
  bestStreakDays: number;
  completedLast7Days: number;
  completedLast30Days: number;
  consistency30dPct: number;
  todayCompleted: boolean;
}

export interface WeeklyReviewJournalSummary {
  total: number;
  openCount: number;
  closedCount: number;
  hitTargetCount: number;
  stoppedCount: number;
  winRatePct: number | null;
  expectancyR: number | null;
  netR: number | null;
  withDefinedStopPct: number | null;
  avgRiskPct: number | null;
  avgPlannedRr: number | null;
  withinRiskCapPct: number | null;
}

export interface WeeklyReviewPortfolioSummary {
  holdingsCount: number;
  hkexHoldingsCount: number;
  usHoldingsCount: number;
  stopProtectedHoldingsCount: number;
  idleCashUsd: number;
  idleCashHkd: number;
}

export interface WeeklyReviewScoreBreakdown {
  discipline: number;
  riskRules: number;
  journal: number;
  portfolio: number;
}

export interface WeeklyReviewSummary {
  processScore: number;
  grade: WeeklyReviewGrade;
  gradeLabel: string;
  breakdown: WeeklyReviewScoreBreakdown;
  riskRules: WeeklyReviewRiskRulesSummary;
  discipline: WeeklyReviewDisciplineSummary;
  journal: WeeklyReviewJournalSummary;
  portfolio: WeeklyReviewPortfolioSummary;
}

export interface WeeklyReviewPacketCardProps {
  /** Optional fixed HKT date key (`YYYY-MM-DD`) for deterministic rendering/tests. */
  todayHktKey?: string;
  /** Optional fixed Date override for deterministic Markdown & filename stamping. */
  now?: Date;
}

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const GRADE_LABELS: Readonly<Record<WeeklyReviewGrade, string>> = {
  A: "Institutional Discipline",
  B: "Consistent Process",
  C: "Building Habits",
  D: "Needs Structure",
};

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

function normalizeTicker(ticker: string): string {
  return ticker.trim().toUpperCase();
}

function isHkHolding(ticker: string, currency: string): boolean {
  return currency === "HKD" || normalizeTicker(ticker).endsWith(".HK");
}

function hasValidDirectionalStop(entry: TradeJournalEntry): boolean {
  if (
    !Number.isFinite(entry.stopPrice) ||
    entry.stopPrice <= 0 ||
    !Number.isFinite(entry.entryPrice) ||
    entry.entryPrice <= 0
  ) {
    return false;
  }
  return entry.direction === "SHORT"
    ? entry.stopPrice > entry.entryPrice
    : entry.stopPrice < entry.entryPrice;
}

function fmtCash(value: number, prefix: "$" | "HK$"): string {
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

function fmtSignedR2(value: number): string {
  if (!Number.isFinite(value)) return "0.00R";
  const rounded = round2(value);
  if (rounded === 0) return "0.00R";
  const sign = rounded > 0 ? "+" : "-";
  return `${sign}${Math.abs(rounded).toFixed(2)}R`;
}

function escapeMarkdownTableCell(text: string): string {
  return text
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replaceAll("|", "\\|");
}

function resolveDateStamp(now?: Date, fallbackDateKey?: string): string {
  if (now instanceof Date && !Number.isNaN(now.getTime())) {
    return now.toISOString().slice(0, 10);
  }
  if (fallbackDateKey && DATE_KEY_PATTERN.test(fallbackDateKey)) {
    return fallbackDateKey;
  }
  return new Date().toISOString().slice(0, 10);
}

/**
 * Generates the standardized Weekly Review Markdown filename.
 */
export function weeklyReviewFilename(dateStamp: string): string {
  const safeStamp = DATE_KEY_PATTERN.test(dateStamp)
    ? dateStamp
    : new Date().toISOString().slice(0, 10);
  return `marketpulse-weekly-review-${safeStamp}.md`;
}

function resolveGrade(score: number): WeeklyReviewGrade {
  if (score >= 85) return "A";
  if (score >= 65) return "B";
  if (score >= 40) return "C";
  return "D";
}

/**
 * Pure computation combining all 4 personal trading pillars (Personal Risk Rules,
 * Sleep-Well Discipline Streak, Trade Journal Execution, and Portfolio Book)
 * into a deterministic Weekly Process Score (0–100) and Grade (A–D).
 */
export function computeWeeklyReviewSummary({
  riskProfile,
  streakSummary,
  journalEntries,
  portfolioState,
}: ComputeWeeklyReviewSummaryInput): WeeklyReviewSummary {
  // 1. Personal Risk Rules
  const usAccountUsd = Number.isFinite(riskProfile.usAccountUsd)
    ? riskProfile.usAccountUsd
    : 0;
  const hkAccountHkd = Number.isFinite(riskProfile.hkAccountHkd)
    ? riskProfile.hkAccountHkd
    : 0;
  const defaultRiskPct = Number.isFinite(riskProfile.defaultRiskPct)
    ? riskProfile.defaultRiskPct
    : 1;
  const maxSingleNameCapPct = Number.isFinite(riskProfile.maxSingleNameCapPct)
    ? riskProfile.maxSingleNameCapPct
    : 30;
  const usMaxLossPerTrade = round2(usAccountUsd * (defaultRiskPct / 100));
  const hkMaxLossPerTrade = round2(hkAccountHkd * (defaultRiskPct / 100));

  const riskRules: WeeklyReviewRiskRulesSummary = {
    usAccountUsd,
    hkAccountHkd,
    defaultRiskPct,
    maxSingleNameCapPct,
    preferredBroker: riskProfile.preferredBroker,
    customized: Boolean(riskProfile.customized),
    usMaxLossPerTrade,
    hkMaxLossPerTrade,
  };

  // 2. Sleep-Well Discipline
  const completedLast7Days = streakSummary.cells
    .slice(-7)
    .filter((cell) => cell.completed).length;

  const discipline: WeeklyReviewDisciplineSummary = {
    todayKey: streakSummary.todayKey,
    currentStreakDays: Math.max(0, streakSummary.currentStreakDays),
    bestStreakDays: Math.max(0, streakSummary.bestStreakDays),
    completedLast7Days,
    completedLast30Days: Math.max(0, streakSummary.completedLast30Days),
    consistency30dPct: Math.max(
      0,
      Math.min(100, Math.round(streakSummary.consistencyPct)),
    ),
    todayCompleted: Boolean(streakSummary.todayCompleted),
  };

  // 3. Trade Journal Execution
  const journalStats = computeJournalDisciplineStats(journalEntries);
  let hitTargetCount = 0;
  let stoppedCount = 0;
  let withinRiskCapCount = 0;
  const stopProtectedTickers = new Set<string>();

  for (const entry of journalEntries) {
    if (entry.status === "hit_target") hitTargetCount += 1;
    else if (entry.status === "stopped") stoppedCount += 1;

    if (
      Number.isFinite(entry.riskPct) &&
      entry.riskPct > 0 &&
      entry.riskPct <= defaultRiskPct + 0.001
    ) {
      withinRiskCapCount += 1;
    }

    if (hasValidDirectionalStop(entry)) {
      stopProtectedTickers.add(normalizeTicker(entry.ticker));
    }
  }

  const withinRiskCapPct =
    journalStats.total > 0
      ? round1((withinRiskCapCount / journalStats.total) * 100)
      : null;

  const journal: WeeklyReviewJournalSummary = {
    total: journalStats.total,
    openCount: journalStats.openCount,
    closedCount: journalStats.closedCount,
    hitTargetCount,
    stoppedCount,
    winRatePct: journalStats.winRatePct,
    expectancyR: journalStats.expectancyR,
    netR: journalStats.totalRealizedR,
    withDefinedStopPct: journalStats.withDefinedStopPct,
    avgRiskPct: journalStats.avgRiskPct,
    avgPlannedRr: journalStats.avgPlannedRr,
    withinRiskCapPct,
  };

  // 4. Portfolio Book
  const holdings = portfolioState.holdings ?? [];
  let hkexHoldingsCount = 0;
  let usHoldingsCount = 0;
  let stopProtectedHoldingsCount = 0;

  for (const holding of holdings) {
    if (isHkHolding(holding.ticker, holding.currency)) {
      hkexHoldingsCount += 1;
    } else {
      usHoldingsCount += 1;
    }
    if (stopProtectedTickers.has(normalizeTicker(holding.ticker))) {
      stopProtectedHoldingsCount += 1;
    }
  }

  const idleCashUsd = Number.isFinite(portfolioState.idleCashUsd)
    ? Math.max(0, round2(portfolioState.idleCashUsd))
    : 0;
  const idleCashHkd = Number.isFinite(portfolioState.idleCashHkd)
    ? Math.max(0, round2(portfolioState.idleCashHkd))
    : 0;

  const portfolio: WeeklyReviewPortfolioSummary = {
    holdingsCount: holdings.length,
    hkexHoldingsCount,
    usHoldingsCount,
    stopProtectedHoldingsCount,
    idleCashUsd,
    idleCashHkd,
  };

  // Deterministic Weekly Process Score (0–100) across 4 disciplined habit pillars
  // Pillar 1: Sleep-Well Discipline (0–30 pts)
  const discipline7dPts = Math.round((completedLast7Days / 7) * 20);
  const disciplineStreakPts =
    discipline.currentStreakDays >= 7
      ? 6
      : discipline.currentStreakDays >= 3
        ? 4
        : discipline.currentStreakDays >= 1
          ? 2
          : 0;
  const discipline30dPts =
    discipline.consistency30dPct >= 70
      ? 4
      : discipline.consistency30dPct >= 40
        ? 2
        : discipline.consistency30dPct >= 15
          ? 1
          : 0;
  const disciplineScore = Math.min(
    30,
    discipline7dPts + disciplineStreakPts + discipline30dPts,
  );

  // Pillar 2: Personal Risk Rules (0–20 pts)
  const riskCustomizedPts = riskRules.customized ? 10 : 0;
  const riskCapPts =
    defaultRiskPct <= 1.5 ? 5 : defaultRiskPct <= 2.0 ? 3 : 0;
  const singleNameCapPts =
    maxSingleNameCapPct <= 35 ? 5 : maxSingleNameCapPct <= 45 ? 3 : 0;
  const riskRulesScore = Math.min(
    20,
    riskCustomizedPts + riskCapPts + singleNameCapPts,
  );

  // Pillar 3: Trade Journal Execution (0–30 pts)
  const loggedPts = journal.total >= 3 ? 6 : journal.total >= 1 ? 3 : 0;
  const closedPts =
    journal.closedCount >= 2 ? 8 : journal.closedCount === 1 ? 4 : 0;
  const definedStopsPts =
    journal.total > 0 && journal.withDefinedStopPct != null
      ? Math.round((journal.withDefinedStopPct / 100) * 8)
      : 0;
  const withinCapPts =
    journal.total > 0
      ? Math.round((withinRiskCapCount / journal.total) * 8)
      : 0;
  const journalScore = Math.min(
    30,
    loggedPts + closedPts + definedStopsPts + withinCapPts,
  );

  // Pillar 4: Portfolio Book & Stop Protection (0–20 pts)
  const hasIdleCash = idleCashUsd > 0 || idleCashHkd > 0;
  const holdingsTrackedPts =
    portfolio.holdingsCount >= 2
      ? 8
      : portfolio.holdingsCount === 1
        ? 5
        : hasIdleCash
          ? 2
          : 0;
  const diversificationPts =
    (hkexHoldingsCount > 0 && usHoldingsCount > 0) ||
    portfolio.holdingsCount >= 3
      ? 4
      : portfolio.holdingsCount === 2
        ? 2
        : 0;
  const stopProtectionPts =
    portfolio.holdingsCount === 0
      ? 0
      : stopProtectedHoldingsCount > 0
        ? Math.round(
            (stopProtectedHoldingsCount / portfolio.holdingsCount) * 8,
          )
        : journal.total > 0 && journal.withDefinedStopPct === 100
          ? 4
          : 0;
  const portfolioScore = Math.min(
    20,
    holdingsTrackedPts + diversificationPts + stopProtectionPts,
  );

  const processScore = Math.max(
    0,
    Math.min(
      100,
      disciplineScore + riskRulesScore + journalScore + portfolioScore,
    ),
  );
  const grade = resolveGrade(processScore);

  return {
    processScore,
    grade,
    gradeLabel: GRADE_LABELS[grade],
    breakdown: {
      discipline: disciplineScore,
      riskRules: riskRulesScore,
      journal: journalScore,
      portfolio: portfolioScore,
    },
    riskRules,
    discipline,
    journal,
    portfolio,
  };
}

/**
 * Pure Markdown builder producing a Notion / Obsidian / Apple Notes-ready
 * Weekly Execution & Discipline Review packet with structured tables and a
 * 3-point Sunday Pre-Market Checklist.
 */
export function buildWeeklyReviewMarkdown(
  summary: WeeklyReviewSummary,
  now?: Date,
): string {
  const dateStamp = resolveDateStamp(now, summary.discipline.todayKey);
  const { riskRules, discipline, journal, portfolio } = summary;

  const riskCapValue = `${fmtRiskPct(riskRules.defaultRiskPct)}% (${fmtCash(
    riskRules.usMaxLossPerTrade,
    "$",
  )} US / ${fmtCash(riskRules.hkMaxLossPerTrade, "HK$")} HKEX max loss)`;

  const loggedPlansValue = `${journal.total} total (${journal.openCount} open · ${journal.closedCount} closed)`;
  const winRateValue =
    journal.winRatePct != null && journal.closedCount > 0
      ? `${fmtPct(journal.winRatePct)}% (${journal.hitTargetCount}/${journal.closedCount} hit target)`
      : "—";
  const expectancyValue =
    journal.expectancyR != null ? fmtSignedR2(journal.expectancyR) : "—";
  const netRValue = journal.netR != null ? fmtSignedR2(journal.netR) : "—";
  const definedStopsValue =
    journal.withDefinedStopPct != null
      ? `${fmtPct(journal.withDefinedStopPct)}%`
      : "—";
  const withinCapValue =
    journal.withinRiskCapPct != null
      ? `${fmtPct(journal.withinRiskCapPct)}% (≤${fmtRiskPct(
          riskRules.defaultRiskPct,
        )}% cap)`
      : "—";

  const stopProtectedValue =
    portfolio.holdingsCount > 0
      ? `${portfolio.stopProtectedHoldingsCount}/${portfolio.holdingsCount} holdings linked to hard stops`
      : "—";

  const lines: string[] = [
    `# MarketPulse — Weekly Execution & Discipline Review (${dateStamp})`,
    "",
    `**Weekly Process Score:** ${summary.processScore}/100 · **Grade ${summary.grade}** (${summary.gradeLabel})`,
    "",
    "## 1. Personal Risk Rules",
    "",
    "| Rule | Setting |",
    "| --- | --- |",
    `| US Account Equity | ${escapeMarkdownTableCell(fmtCash(riskRules.usAccountUsd, "$"))} |`,
    `| HKEX Account Equity | ${escapeMarkdownTableCell(fmtCash(riskRules.hkAccountHkd, "HK$"))} |`,
    `| Risk per Trade | ${escapeMarkdownTableCell(riskCapValue)} |`,
    `| Max Single-Name Cap | ${riskRules.maxSingleNameCapPct}% |`,
    `| Preferred Broker | ${escapeMarkdownTableCell(riskRules.preferredBroker)} |`,
    `| Profile Status | ${riskRules.customized ? "Customized" : "Platform Default"} |`,
    "",
    "## 2. Sleep-Well Discipline Streak",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Current Streak | ${discipline.currentStreakDays}d |`,
    `| Best Streak | ${discipline.bestStreakDays}d |`,
    `| Last 7d Consistency | ${discipline.completedLast7Days}/7 |`,
    `| 30-Day Completion Rate | ${discipline.consistency30dPct}% (${discipline.completedLast30Days}/30 days) |`,
    `| Today's Ritual (HKT) | ${discipline.todayCompleted ? "Complete" : "Pending"} |`,
    "",
    "## 3. Trade Journal Autopsy",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Logged Plans | ${escapeMarkdownTableCell(loggedPlansValue)} |`,
    `| Closed Win Rate | ${escapeMarkdownTableCell(winRateValue)} |`,
    `| Realized Expectancy | ${escapeMarkdownTableCell(expectancyValue)} |`,
    `| Net Realized R | ${escapeMarkdownTableCell(netRValue)} |`,
    `| Defined Hard Stops | ${escapeMarkdownTableCell(definedStopsValue)} |`,
    `| Within Risk Cap | ${escapeMarkdownTableCell(withinCapValue)} |`,
    "",
    "## 4. Portfolio Snapshot",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Total Holdings | ${portfolio.holdingsCount} |`,
    `| Market Split | HKEX ${portfolio.hkexHoldingsCount} · US ${portfolio.usHoldingsCount} |`,
    `| Stop Protection | ${escapeMarkdownTableCell(stopProtectedValue)} |`,
    `| Idle Cash | ${escapeMarkdownTableCell(`${fmtCash(portfolio.idleCashUsd, "$")} US · ${fmtCash(portfolio.idleCashHkd, "HK$")} HKEX`)} |`,
    "",
    "## 5. Sunday Pre-Market Checklist",
    "",
    `- [ ] **Audit Stops & Risk Cap:** Confirm every open position and GTC stop sits within your ${fmtRiskPct(riskRules.defaultRiskPct)}% risk limit (${fmtCash(riskRules.usMaxLossPerTrade, "$")} US / ${fmtCash(riskRules.hkMaxLossPerTrade, "HK$")} HKEX) on ${riskRules.preferredBroker}.`,
    `- [ ] **Check Concentration & Earnings Gaps:** Verify no single holding breaches your ${riskRules.maxSingleNameCapPct}% cap across ${portfolio.holdingsCount} tracked ${portfolio.holdingsCount === 1 ? "holding" : "holdings"} (${portfolio.hkexHoldingsCount} HKEX · ${portfolio.usHoldingsCount} US) and halve size into upcoming earnings.`,
    `- [ ] **Stage Monday HKT & US Plan:** Pre-arm alert levels before HKEX 09:30 HKT / US cash open and pass any setup below 2.0:1 reward-to-risk.`,
    "",
    "> Generated by MarketPulse · Weekly Execution & Discipline Packet · Not financial advice.",
  ];

  return lines.join("\n");
}

function gradeBadgeStyle(grade: WeeklyReviewGrade): React.CSSProperties {
  if (grade === "A") {
    return {
      backgroundColor: "var(--al-green-bg)",
      color: "var(--al-green-fg)",
      borderColor: "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
    };
  }
  if (grade === "B") {
    return {
      backgroundColor: "var(--al-amber-bg)",
      color: "var(--al-amber-fg)",
      borderColor: "color-mix(in srgb, var(--al-gold) 42%, transparent)",
    };
  }
  if (grade === "D") {
    return {
      backgroundColor: "var(--al-red-bg)",
      color: "var(--al-red-fg)",
      borderColor: "color-mix(in srgb, var(--al-bearish) 34%, transparent)",
    };
  }
  return {
    backgroundColor: "var(--al-surface)",
    color: "var(--al-on-surface-muted)",
    borderColor: "var(--al-outline)",
  };
}

function scoreBarFillColor(grade: WeeklyReviewGrade): string {
  if (grade === "A") return "var(--al-bullish)";
  if (grade === "B") return "var(--al-gold)";
  if (grade === "D") return "var(--al-bearish)";
  return "var(--al-on-surface-muted)";
}

function signedRColor(value: number | null): string {
  if (value == null || value === 0) return "var(--al-on-surface-muted)";
  return value > 0 ? "var(--al-green-fg)" : "var(--al-red-fg)";
}

export function WeeklyReviewPacketCard({
  todayHktKey,
  now,
}: WeeklyReviewPacketCardProps = {}) {
  const riskProfile = usePersonalRiskProfile();
  const disciplineHistory = useDisciplineHistory();
  const journalEntries = useTradeJournal();
  const portfolioState = usePortfolioState();
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();

  const [copiedReview, setCopiedReview] = useState(false);
  const [savedMarkdown, setSavedMarkdown] = useState(false);

  const mountedRef = useRef(true);
  const copyTimerRef = useRef<number | null>(null);
  const downloadTimerRef = useRef<number | null>(null);
  const revokeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (typeof window !== "undefined") {
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
          copyTimerRef.current = null;
        }
        if (downloadTimerRef.current !== null) {
          window.clearTimeout(downloadTimerRef.current);
          downloadTimerRef.current = null;
        }
        if (revokeTimerRef.current !== null) {
          window.clearTimeout(revokeTimerRef.current);
          revokeTimerRef.current = null;
        }
      }
    };
  }, []);

  const resolvedTodayKey = useMemo(() => {
    if (todayHktKey) return todayHktKey;
    return getDisciplineHktDateKey(now);
  }, [todayHktKey, now]);

  const streakSummary = useMemo(
    () => computeDisciplineStreak(disciplineHistory, resolvedTodayKey),
    [disciplineHistory, resolvedTodayKey],
  );

  const summary = useMemo(
    () =>
      computeWeeklyReviewSummary({
        riskProfile,
        streakSummary,
        journalEntries,
        portfolioState,
      }),
    [riskProfile, streakSummary, journalEntries, portfolioState],
  );

  const dateStamp = useMemo(
    () => resolveDateStamp(now, summary.discipline.todayKey),
    [now, summary.discipline.todayKey],
  );

  const formatScore = useCallback((v: number) => `${Math.round(v)}/100`, []);

  const handleCopyWeeklyReview = useCallback(async () => {
    const markdown = buildWeeklyReviewMarkdown(summary, now);
    if (!markdown) return;

    playDeskSound("complete");
    try {
      await copyTextToClipboard(markdown);
    } catch {
      /* copyTextToClipboard handles fallback gracefully */
    }

    if (!mountedRef.current) return;
    setCopiedReview(true);
    if (typeof window !== "undefined") {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setCopiedReview(false);
        }
        copyTimerRef.current = null;
      }, 2000);
    }
  }, [summary, now]);

  const handleDownloadMarkdown = useCallback(() => {
    const markdown = buildWeeklyReviewMarkdown(summary, now);
    if (!markdown) return;
    const filename = weeklyReviewFilename(dateStamp);

    playDeskSound("tick");

    if (
      typeof window !== "undefined" &&
      typeof document !== "undefined" &&
      typeof URL !== "undefined" &&
      typeof URL.createObjectURL === "function"
    ) {
      const blob = new Blob([markdown], {
        type: "text/markdown;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      if (revokeTimerRef.current !== null) {
        window.clearTimeout(revokeTimerRef.current);
      }
      revokeTimerRef.current = window.setTimeout(() => {
        if (typeof URL.revokeObjectURL === "function") {
          URL.revokeObjectURL(url);
        }
        revokeTimerRef.current = null;
      }, 1000);
    }

    if (!mountedRef.current) return;
    setSavedMarkdown(true);
    if (typeof window !== "undefined") {
      if (downloadTimerRef.current !== null) {
        window.clearTimeout(downloadTimerRef.current);
      }
      downloadTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setSavedMarkdown(false);
        }
        downloadTimerRef.current = null;
      }, 2000);
    }
  }, [summary, now, dateStamp]);

  const handlePrintPdf = useCallback(() => {
    playDeskSound("tick");
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }, []);

  const { riskRules, discipline, journal, portfolio } = summary;

  return (
    <section
      id="weekly-review-packet"
      data-testid="weekly-review-packet-card"
      aria-label="Weekly Review Executive Packet"
      {...magneticCardProps}
      className="al-magnetic-card al-print-block scroll-mt-24 min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--al-outline)] bg-white shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]"
    >
      {/* Brushed-gold institutional hairline */}
      <div
        aria-hidden="true"
        className="h-[2px] w-full"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
        }}
      />

      <div className="min-w-0 max-w-full space-y-4 p-4 sm:p-6">
        {/* Header Row: Title, Process Score & Grade Badge */}
        <div className="flex min-w-0 max-w-full flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="al-eyebrow flex min-w-0 flex-wrap items-center gap-1.5">
              <FileText
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="min-w-0 break-words">
                WEEKLY EXECUTION &amp; DISCIPLINE PACKET
              </span>
            </div>
            <h2 className="text-base font-bold text-[var(--al-on-surface)] sm:text-lg">
              1-Click Weekly Review Executive Packet
            </h2>
            <p
              className="text-xs leading-5"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Combines Risk Rules, Sleep-Well Streak, Trade Journal Autopsy, and
              Portfolio Book for Notion, Obsidian, or Sunday PDF review.
            </p>
          </div>

          {/* Process Score & Grade Readout */}
          <div className="flex min-w-0 max-w-full shrink-0 flex-col items-start gap-1.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3.5 py-2.5 sm:items-end dark:bg-[#0f172a]">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                Process Score
              </span>
              <span
                data-testid="weekly-review-grade-badge"
                className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold leading-tight"
                style={gradeBadgeStyle(summary.grade)}
              >
                Grade {summary.grade}
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <AnimatedNumber
                value={summary.processScore}
                format={formatScore}
                testId="weekly-review-process-score"
                className="font-heading text-2xl font-extrabold tracking-tight text-[var(--al-on-surface)]"
              />
              <span
                className="text-[11px] font-medium"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {summary.gradeLabel}
              </span>
            </div>
            <div
              aria-hidden="true"
              className="h-1.5 w-full min-w-[140px] overflow-hidden rounded-full bg-[var(--al-bar-track)]"
            >
              <div
                className="al-bar-fill-smooth h-full rounded-full"
                style={{
                  width: `${summary.processScore}%`,
                  backgroundColor: scoreBarFillColor(summary.grade),
                }}
              />
            </div>
          </div>
        </div>

        {/* Compact 4-Pillar Real-Time Summary Grid */}
        <div
          data-testid="weekly-review-pillars-grid"
          className="grid min-w-0 max-w-full grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
        >
          {/* Pillar 1: Personal Risk Rules */}
          <div
            data-testid="weekly-review-pillar-risk"
            className="flex min-w-0 max-w-full flex-col gap-1 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a]"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <ShieldCheck
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="al-eyebrow truncate">Personal Risk Rules</span>
            </div>
            <div className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]">
              {fmtCash(riskRules.usAccountUsd, "$")} ·{" "}
              {fmtCash(riskRules.hkAccountHkd, "HK$")}
            </div>
            <div
              className="font-mono text-[11px] leading-snug tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Risk {fmtRiskPct(riskRules.defaultRiskPct)}% · Cap{" "}
              {riskRules.maxSingleNameCapPct}%
            </div>
            <div
              className="truncate text-[11px] font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {riskRules.preferredBroker}
            </div>
          </div>

          {/* Pillar 2: Sleep-Well Discipline */}
          <div
            data-testid="weekly-review-pillar-discipline"
            className="flex min-w-0 max-w-full flex-col gap-1 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a]"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <Flame
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="al-eyebrow truncate">Sleep-Well Discipline</span>
            </div>
            <div className="mt-0.5 font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]">
              {discipline.currentStreakDays}d streak
            </div>
            <div
              className="font-mono text-[11px] leading-snug tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Last 7d: {discipline.completedLast7Days}/7 · 30d:{" "}
              {discipline.consistency30dPct}%
            </div>
            <div
              className="truncate text-[11px] font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Best {discipline.bestStreakDays}d ·{" "}
              {discipline.todayCompleted ? "Today complete" : "Today pending"}
            </div>
          </div>

          {/* Pillar 3: Trade Journal Execution */}
          <div
            data-testid="weekly-review-pillar-journal"
            className="flex min-w-0 max-w-full flex-col gap-1 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a]"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <NotebookText
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="al-eyebrow truncate">Trade Journal</span>
            </div>
            <div className="mt-0.5 font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]">
              {journal.total} total · {journal.openCount} open ·{" "}
              {journal.closedCount} closed
            </div>
            <div
              className="font-mono text-[11px] leading-snug tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Win{" "}
              {journal.winRatePct != null
                ? `${fmtPct(journal.winRatePct)}%`
                : "—"}{" "}
              · Exp{" "}
              <span
                className="font-semibold"
                style={{ color: signedRColor(journal.expectancyR) }}
              >
                {journal.expectancyR != null
                  ? fmtSignedR2(journal.expectancyR)
                  : "—"}
              </span>
            </div>
            <div
              className="font-mono text-[11px] leading-snug tabular-nums"
              style={{ color: signedRColor(journal.netR) }}
            >
              Net {journal.netR != null ? fmtSignedR2(journal.netR) : "—"}
            </div>
          </div>

          {/* Pillar 4: Portfolio Book */}
          <div
            data-testid="weekly-review-pillar-portfolio"
            className="flex min-w-0 max-w-full flex-col gap-1 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a]"
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <Briefcase
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="al-eyebrow truncate">Portfolio Book</span>
            </div>
            <div className="mt-0.5 font-mono text-xs font-bold tabular-nums text-[var(--al-on-surface)]">
              {portfolio.holdingsCount}{" "}
              {portfolio.holdingsCount === 1 ? "holding" : "holdings"}
            </div>
            <div
              className="font-mono text-[11px] leading-snug tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              HKEX {portfolio.hkexHoldingsCount} · US{" "}
              {portfolio.usHoldingsCount}
            </div>
            <div
              className="truncate font-mono text-[11px] tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {portfolio.holdingsCount > 0
                ? `${portfolio.stopProtectedHoldingsCount}/${portfolio.holdingsCount} stop-linked`
                : "No holdings tracked"}
            </div>
          </div>
        </div>

        {/* Action Controls Bar (hidden in print) */}
        <div
          data-testid="weekly-review-actions"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5 border-t border-[var(--al-outline)]/80 pt-3.5"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="weekly-review-copy-btn"
              onClick={() => void handleCopyWeeklyReview()}
              title="Copy structured Weekly Execution & Discipline Review Markdown for Notion, Obsidian, or Apple Notes"
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                copiedReview
                  ? ""
                  : "al-gold-gradient border-transparent text-[var(--al-gold-on)]",
              )}
              style={
                copiedReview
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                    }
                  : undefined
              }
            >
              {copiedReview ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>✓ Copied Review</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy Weekly Review</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="weekly-review-download-btn"
              onClick={handleDownloadMarkdown}
              title={`Download ${weeklyReviewFilename(dateStamp)}`}
              className="al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
              style={
                savedMarkdown
                  ? {
                      backgroundColor: "var(--al-green-bg)",
                      color: "var(--al-green-fg)",
                      borderColor:
                        "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                    }
                  : undefined
              }
            >
              {savedMarkdown ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>✓ Saved .md</span>
                </>
              ) : (
                <>
                  <Download className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Download .md</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="weekly-review-print-btn"
              onClick={handlePrintPdf}
              title="Print or save Weekly Review Executive Packet as PDF"
              className="al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            >
              <Printer className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Print / PDF</span>
            </button>
          </div>

          <span
            suppressHydrationWarning
            className="font-mono text-[11px] tabular-nums text-[var(--al-on-surface-muted)]"
          >
            Packet date · {dateStamp}
          </span>
        </div>
      </div>
    </section>
  );
}
