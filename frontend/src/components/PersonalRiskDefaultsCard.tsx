"use client";

import { useEffect, useRef, useState } from "react";
import {
  Building2,
  Calculator,
  Check,
  Copy,
  PieChart,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import {
  PREFERRED_BROKERS,
  RISK_PROFILE_BOUNDS,
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
  usePersonalRiskProfile,
  type PersonalRiskProfile,
  type PreferredBroker,
} from "@/lib/risk-profile-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

export type DeskRiskPersonaId = "conservative" | "balanced" | "active";

export interface DeskRiskPersona {
  id: DeskRiskPersonaId;
  label: string;
  defaultRiskPct: number;
  maxSingleNameCapPct: number;
  summary: string;
}

export const DESK_RISK_PERSONAS: readonly DeskRiskPersona[] = [
  {
    id: "conservative",
    label: "Office-Worker Conservative",
    defaultRiskPct: 0.5,
    maxSingleNameCapPct: 20,
    summary: "0.5% risk · 20% cap",
  },
  {
    id: "balanced",
    label: "Balanced HK/US Swing",
    defaultRiskPct: 1.0,
    maxSingleNameCapPct: 30,
    summary: "1.0% risk · 30% cap",
  },
  {
    id: "active",
    label: "Active Conviction",
    defaultRiskPct: 1.5,
    maxSingleNameCapPct: 35,
    summary: "1.5% risk · 35% cap",
  },
] as const;

export const SIZING_STOP_WIDTHS = [5, 8, 10] as const;
export type SizingStopWidthPct = (typeof SIZING_STOP_WIDTHS)[number];

export interface SizingCheatSheetInput {
  accountSize: number;
  riskPct: number;
  maxSingleNameCapPct: number;
}

export interface SizingCheatSheetRow {
  stopPct: SizingStopWidthPct;
  rawPositionSize: number;
  cappedPositionSize: number;
  isCapClamped: boolean;
  allocationPct: number;
}

export interface SizingCheatSheetResult {
  accountSize: number;
  riskPct: number;
  maxSingleNameCapPct: number;
  maxRiskAmount: number;
  maxPositionCapAmount: number;
  rows: SizingCheatSheetRow[];
}

function sanitizePositiveNumber(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Pure position-sizing matrix helper for 5%, 8%, and 10% stop-loss widths.
 * Clamps each tier to the user's Max Single-Name Cap when tight stops would
 * otherwise exceed single-position concentration limits.
 */
export function computeSizingCheatSheet({
  accountSize,
  riskPct,
  maxSingleNameCapPct,
}: SizingCheatSheetInput): SizingCheatSheetResult {
  const safeAccountSize = sanitizePositiveNumber(accountSize);
  const safeRiskPct = sanitizePositiveNumber(riskPct);
  const safeCapPct = sanitizePositiveNumber(maxSingleNameCapPct);

  const maxRiskAmount = safeAccountSize * (safeRiskPct / 100);
  const maxPositionCapAmount = safeAccountSize * (safeCapPct / 100);

  const rows: SizingCheatSheetRow[] = SIZING_STOP_WIDTHS.map((stopPct) => {
    const rawPositionSize = maxRiskAmount / (stopPct / 100);
    const isCapClamped = rawPositionSize > maxPositionCapAmount + 1e-9;
    const cappedPositionSize = Math.min(rawPositionSize, maxPositionCapAmount);
    const allocationPct =
      safeAccountSize > 0 ? (cappedPositionSize / safeAccountSize) * 100 : 0;

    return {
      stopPct,
      rawPositionSize,
      cappedPositionSize,
      isCapClamped,
      allocationPct,
    };
  });

  return {
    accountSize: safeAccountSize,
    riskPct: safeRiskPct,
    maxSingleNameCapPct: safeCapPct,
    maxRiskAmount,
    maxPositionCapAmount,
    rows,
  };
}

function findMatchingPersona(
  defaultRiskPct: number,
  maxSingleNameCapPct: number,
): DeskRiskPersona | null {
  return (
    DESK_RISK_PERSONAS.find(
      (persona) =>
        Math.abs(persona.defaultRiskPct - defaultRiskPct) < 0.001 &&
        persona.maxSingleNameCapPct === maxSingleNameCapPct,
    ) ?? null
  );
}

function fmtRiskPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0";
  return value.toFixed(
    Math.abs(value * 10 - Math.round(value * 10)) >= 0.01 ? 2 : 1,
  );
}

function fmtAllocPct(value: number): string {
  if (!Number.isFinite(value)) return "0.0";
  return value.toFixed(1);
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

/**
 * Builds a Notion/Obsidian-ready Markdown risk rulebook containing the user's
 * US ($) and HKEX (HK$) accounts, preferred broker, risk/concentration caps,
 * and 5% / 8% / 10% stop-width position-sizing tables.
 */
export function buildRiskRulesMarkdown(
  profile: Pick<
    PersonalRiskProfile,
    | "usAccountUsd"
    | "hkAccountHkd"
    | "defaultRiskPct"
    | "maxSingleNameCapPct"
    | "preferredBroker"
  >,
): string {
  const usSheet = computeSizingCheatSheet({
    accountSize: profile.usAccountUsd,
    riskPct: profile.defaultRiskPct,
    maxSingleNameCapPct: profile.maxSingleNameCapPct,
  });
  const hkSheet = computeSizingCheatSheet({
    accountSize: profile.hkAccountHkd,
    riskPct: profile.defaultRiskPct,
    maxSingleNameCapPct: profile.maxSingleNameCapPct,
  });
  const matchedPersona = findMatchingPersona(
    profile.defaultRiskPct,
    profile.maxSingleNameCapPct,
  );
  const anyClamped =
    usSheet.rows.some((row) => row.isCapClamped) ||
    hkSheet.rows.some((row) => row.isCapClamped);

  const renderTable = (
    sheet: SizingCheatSheetResult,
    prefix: "$" | "HK$",
  ): string[] => [
    `| Stop-Loss Width | Deployable Position (${prefix}) | Portfolio Weight | Cap Status |`,
    "| --- | ---: | ---: | --- |",
    ...sheet.rows.map((row) => {
      const status = row.isCapClamped
        ? `Cap clamped (from ${fmtCash(row.rawPositionSize, prefix)})`
        : "Within cap";
      return `| ${row.stopPct}% Stop | ${fmtCash(row.cappedPositionSize, prefix)} | ${fmtAllocPct(row.allocationPct)}% | ${status} |`;
    }),
  ];

  const lines: string[] = [
    "# MarketPulse Personal Risk Rules & Sizing Matrix",
    "",
    `- **Desk Persona:** ${matchedPersona ? `${matchedPersona.label} (${matchedPersona.summary})` : `Custom (${fmtRiskPct(profile.defaultRiskPct)}% risk · ${profile.maxSingleNameCapPct}% cap)`}`,
    `- **Preferred Broker:** ${profile.preferredBroker}`,
    `- **US Account ($):** ${fmtCash(usSheet.accountSize, "$")} · Max Risk/Trade: ${fmtCash(usSheet.maxRiskAmount, "$")} · Max Single-Name Cap: ${fmtCash(usSheet.maxPositionCapAmount, "$")}`,
    `- **HKEX Account (HK$):** ${fmtCash(hkSheet.accountSize, "HK$")} · Max Risk/Trade: ${fmtCash(hkSheet.maxRiskAmount, "HK$")} · Max Single-Name Cap: ${fmtCash(hkSheet.maxPositionCapAmount, "HK$")}`,
    `- **Default Risk per Trade:** ${fmtRiskPct(usSheet.riskPct)}%`,
    `- **Max Single-Name Cap:** ${usSheet.maxSingleNameCapPct}%`,
    "",
    "## US Desk ($) Sizing Matrix",
    "",
    ...renderTable(usSheet, "$"),
    "",
    "## HKEX Desk (HK$) Sizing Matrix",
    "",
    ...renderTable(hkSheet, "HK$"),
    "",
    anyClamped
      ? `> **Cap Clamping Note:** Stop-width tiers marked **Cap clamped** are automatically capped at your ${usSheet.maxSingleNameCapPct}% Max Single-Name Cap (${fmtCash(usSheet.maxPositionCapAmount, "$")} US / ${fmtCash(hkSheet.maxPositionCapAmount, "HK$")} HKEX) so tight stop-losses never breach position concentration limits.`
      : `> **Sizing Rule:** Deployable capital = min(Max Risk / Stop-Loss %, ${usSheet.maxSingleNameCapPct}% Single-Name Cap). All 5% / 8% / 10% stop-width tiers currently fit within your single-name concentration cap.`,
    "",
    "_Generated from MarketPulse Personal Risk Defaults. For educational & personal risk planning only._",
  ];

  return lines.join("\n");
}

const US_ACCOUNT_CHIPS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "$10k", value: 10_000 },
  { label: "$25k", value: 25_000 },
  { label: "$50k", value: 50_000 },
  { label: "$100k", value: 100_000 },
];

const HK_ACCOUNT_CHIPS: ReadonlyArray<{ label: string; value: number }> = [
  { label: "HK$100k", value: 100_000 },
  { label: "HK$250k", value: 250_000 },
  { label: "HK$500k", value: 500_000 },
  { label: "HK$1M", value: 1_000_000 },
];

const RISK_PILL_OPTIONS: ReadonlyArray<{
  value: number;
  label: string;
  tag: string;
}> = [
  { value: 0.5, label: "0.5%", tag: "Conservative" },
  { value: 1, label: "1.0%", tag: "Standard" },
  { value: 1.5, label: "1.5%", tag: "Moderate" },
  { value: 2, label: "2.0%", tag: "Active" },
];

const SINGLE_NAME_CAP_OPTIONS: ReadonlyArray<{
  value: number;
  label: string;
  tag: string;
}> = [
  { value: 20, label: "20%", tag: "Strict" },
  { value: 25, label: "25%", tag: "Disciplined" },
  { value: 30, label: "30%", tag: "Standard" },
  { value: 35, label: "35%", tag: "Concentrated" },
];

export function PersonalRiskDefaultsCard() {
  const profile = usePersonalRiskProfile();
  const magneticProps = useMagneticPointerProps<HTMLElement>();

  const [usDraft, setUsDraft] = useState<string | null>(null);
  const [hkDraft, setHkDraft] = useState<string | null>(null);
  const [syncedFlash, setSyncedFlash] = useState(false);
  const [copiedRules, setCopiedRules] = useState(false);

  const mountedRef = useRef(true);
  const syncedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (syncedTimerRef.current !== null) {
        clearTimeout(syncedTimerRef.current);
        syncedTimerRef.current = null;
      }
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  function triggerSyncedFeedback() {
    playDeskSound("tick");
    setSyncedFlash(true);
    if (syncedTimerRef.current !== null) {
      clearTimeout(syncedTimerRef.current);
    }
    syncedTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setSyncedFlash(false);
      }
      syncedTimerRef.current = null;
    }, 2500);
  }

  async function handleCopyRiskRules() {
    const markdown = buildRiskRulesMarkdown(profile);
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !mountedRef.current) return;
    playDeskSound("tick");
    setCopiedRules(true);
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setCopiedRules(false);
      }
      copyTimerRef.current = null;
    }, 2000);
  }

  function handlePersonaSelect(persona: DeskRiskPersona) {
    savePersonalRiskProfile({
      defaultRiskPct: persona.defaultRiskPct,
      maxSingleNameCapPct: persona.maxSingleNameCapPct,
    });
    triggerSyncedFeedback();
  }

  function handleUsInputChange(raw: string) {
    setUsDraft(raw);
    const cleaned = raw.replaceAll(",", "").trim();
    if (!cleaned) return;
    const parsed = Number(cleaned);
    if (
      Number.isFinite(parsed) &&
      parsed >= RISK_PROFILE_BOUNDS.usAccountUsd.min
    ) {
      savePersonalRiskProfile({ usAccountUsd: parsed });
      triggerSyncedFeedback();
    }
  }

  function handleUsInputBlur() {
    if (usDraft !== null) {
      const cleaned = usDraft.replaceAll(",", "").trim();
      const parsed = Number(cleaned);
      if (cleaned && Number.isFinite(parsed)) {
        savePersonalRiskProfile({ usAccountUsd: parsed });
        triggerSyncedFeedback();
      }
    }
    setUsDraft(null);
  }

  function handleUsChipSelect(amount: number) {
    setUsDraft(null);
    savePersonalRiskProfile({ usAccountUsd: amount });
    triggerSyncedFeedback();
  }

  function handleHkInputChange(raw: string) {
    setHkDraft(raw);
    const cleaned = raw.replaceAll(",", "").trim();
    if (!cleaned) return;
    const parsed = Number(cleaned);
    if (
      Number.isFinite(parsed) &&
      parsed >= RISK_PROFILE_BOUNDS.hkAccountHkd.min
    ) {
      savePersonalRiskProfile({ hkAccountHkd: parsed });
      triggerSyncedFeedback();
    }
  }

  function handleHkInputBlur() {
    if (hkDraft !== null) {
      const cleaned = hkDraft.replaceAll(",", "").trim();
      const parsed = Number(cleaned);
      if (cleaned && Number.isFinite(parsed)) {
        savePersonalRiskProfile({ hkAccountHkd: parsed });
        triggerSyncedFeedback();
      }
    }
    setHkDraft(null);
  }

  function handleHkChipSelect(amount: number) {
    setHkDraft(null);
    savePersonalRiskProfile({ hkAccountHkd: amount });
    triggerSyncedFeedback();
  }

  function handleRiskSelect(riskPct: number) {
    savePersonalRiskProfile({ defaultRiskPct: riskPct });
    triggerSyncedFeedback();
  }

  function handleMaxCapSelect(capPct: number) {
    savePersonalRiskProfile({ maxSingleNameCapPct: capPct });
    triggerSyncedFeedback();
  }

  function handleBrokerSelect(broker: PreferredBroker) {
    savePersonalRiskProfile({ preferredBroker: broker });
    triggerSyncedFeedback();
  }

  function handleResetDefaults() {
    setUsDraft(null);
    setHkDraft(null);
    resetPersonalRiskProfile();
    triggerSyncedFeedback();
  }

  const usSheet = computeSizingCheatSheet({
    accountSize: profile.usAccountUsd,
    riskPct: profile.defaultRiskPct,
    maxSingleNameCapPct: profile.maxSingleNameCapPct,
  });
  const hkSheet = computeSizingCheatSheet({
    accountSize: profile.hkAccountHkd,
    riskPct: profile.defaultRiskPct,
    maxSingleNameCapPct: profile.maxSingleNameCapPct,
  });
  const activePersona = findMatchingPersona(
    profile.defaultRiskPct,
    profile.maxSingleNameCapPct,
  );
  const usDisplayValue = usDraft ?? String(profile.usAccountUsd);
  const hkDisplayValue = hkDraft ?? String(profile.hkAccountHkd);

  const sizingDesks: ReadonlyArray<{
    key: "us" | "hk";
    title: string;
    prefix: "$" | "HK$";
    sheet: SizingCheatSheetResult;
  }> = [
    { key: "us", title: "US Desk ($)", prefix: "$", sheet: usSheet },
    { key: "hk", title: "HKEX Desk (HK$)", prefix: "HK$", sheet: hkSheet },
  ];

  return (
    <section
      id="risk-defaults"
      data-testid="personal-risk-defaults-card"
      aria-label="Personal risk and broker defaults"
      {...magneticProps}
      className="al-magnetic-card scroll-mt-24 min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--al-outline)] bg-white shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]"
    >
      {/* Brushed-gold institutional accent hairline */}
      <div
        aria-hidden="true"
        className="h-[2px] w-full"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
        }}
      />

      <div className="min-w-0 max-w-full space-y-5 p-4 sm:p-6">
        {/* Header Row */}
        <div className="flex min-w-0 max-w-full flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="al-eyebrow flex min-w-0 flex-wrap items-center gap-1.5">
              <ShieldCheck
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="min-w-0 break-words">
                PERSONAL EXECUTION DEFAULTS · SYNCED TO TRADE PLANNER
              </span>
            </div>
            <h2 className="text-base font-bold text-[var(--al-on-surface)] sm:text-lg">
              Personal Risk &amp; Broker Defaults
            </h2>
            <p
              className="text-xs leading-5"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Pre-fills account equity, stop-loss risk cap, and broker venue
              automatically whenever you open the Sleep-Well Trade Planner.
            </p>
          </div>

          <div className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2">
            {syncedFlash ? (
              <span
                role="status"
                aria-live="polite"
                data-testid="risk-profile-synced-indicator"
                className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                <Check className="size-3 shrink-0" aria-hidden="true" />
                <span>Synced</span>
              </span>
            ) : profile.customized ? (
              <span
                data-testid="risk-profile-custom-badge"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]"
              >
                <span
                  aria-hidden="true"
                  className="inline-block size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: "var(--al-gold)" }}
                />
                <span>Custom Profile</span>
              </span>
            ) : null}

            <button
              type="button"
              data-testid="risk-profile-copy-btn"
              onClick={() => void handleCopyRiskRules()}
              title="Copy Personal Risk Rules & Sizing Matrix as Markdown"
              aria-label={
                copiedRules
                  ? "Copied Personal Risk Rules as Markdown"
                  : "Copy Personal Risk Rules as Markdown"
              }
              className={cn(
                "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                copiedRules
                  ? "border-emerald-500/40 bg-emerald-50 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/60 hover:text-[var(--al-on-surface)] dark:bg-[#1e293b]",
              )}
            >
              {copiedRules ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copied Rules</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy Risk Rules</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="risk-profile-reset-btn"
              onClick={handleResetDefaults}
              className="al-chip-btn max-w-full whitespace-nowrap px-3 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
            >
              <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
              <span>Reset Defaults</span>
            </button>
          </div>
        </div>

        {/* 1-Click Desk Persona Presets */}
        <div className="min-w-0 max-w-full space-y-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <span className="al-eyebrow flex items-center gap-1.5">
              <Sparkles
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Desk Persona Presets</span>
            </span>
            <span
              className="font-mono text-[11px] font-semibold tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {activePersona
                ? `Active: ${activePersona.label}`
                : `Custom · ${fmtRiskPct(profile.defaultRiskPct)}% risk · ${profile.maxSingleNameCapPct}% cap`}
            </span>
          </div>

          <div
            role="group"
            data-testid="risk-persona-group"
            aria-label="Desk risk persona presets"
            className="grid min-w-0 max-w-full grid-cols-1 gap-2 sm:grid-cols-3"
          >
            {DESK_RISK_PERSONAS.map((persona) => {
              const isActive = activePersona?.id === persona.id;
              return (
                <button
                  key={persona.id}
                  type="button"
                  data-testid={`risk-persona-${persona.id}`}
                  aria-pressed={isActive}
                  data-active={isActive ? "true" : "false"}
                  onClick={() => handlePersonaSelect(persona)}
                  className={cn(
                    "flex min-w-0 max-w-full cursor-pointer select-none flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    isActive
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/60 dark:bg-[#0f172a]",
                  )}
                >
                  <span className="flex w-full min-w-0 items-center justify-between gap-1.5">
                    <span className="min-w-0 break-words text-xs font-bold leading-snug">
                      {persona.label}
                    </span>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="inline-block size-1.5 shrink-0 rounded-full bg-[var(--al-gold)]"
                      />
                    )}
                  </span>
                  <span
                    className={cn(
                      "font-mono text-[11px] font-semibold tabular-nums",
                      isActive
                        ? "text-[#7c5a00]/90 dark:text-[#f5d57a]/90"
                        : "text-[var(--al-on-surface-muted)]",
                    )}
                  >
                    {persona.summary}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Account Size Controls: US ($) & HKEX (HK$) */}
        <div className="grid min-w-0 max-w-full grid-cols-1 gap-4 sm:grid-cols-2">
          {/* US Account Size ($) */}
          <div className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 dark:bg-[#0f172a]">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="risk-profile-us-account-input"
                className="al-eyebrow"
              >
                US Account Size ($)
              </label>
              <span
                className="font-mono text-[11px] font-semibold tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {fmtCash(profile.usAccountUsd, "$")}
              </span>
            </div>

            <div className="relative min-w-0 max-w-full">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs font-semibold text-[var(--al-on-surface-muted)]"
              >
                $
              </span>
              <input
                id="risk-profile-us-account-input"
                data-testid="risk-profile-us-account"
                type="number"
                inputMode="decimal"
                min={RISK_PROFILE_BOUNDS.usAccountUsd.min}
                max={RISK_PROFILE_BOUNDS.usAccountUsd.max}
                step={1000}
                aria-label="US Account Size ($)"
                value={usDisplayValue}
                onChange={(e) => handleUsInputChange(e.target.value)}
                onBlur={handleUsInputBlur}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.currentTarget.blur();
                  }
                }}
                className={cn(
                  "h-9 w-full min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-white pr-3 pl-7 font-mono text-sm font-bold tabular-nums text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                  "focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25",
                )}
              />
            </div>

            <div
              role="group"
              aria-label="US account size quick presets"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {US_ACCOUNT_CHIPS.map((chip) => {
                const active = profile.usAccountUsd === chip.value;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    data-testid={`risk-profile-us-preset-${chip.value}`}
                    aria-pressed={active}
                    data-active={active ? "true" : "false"}
                    onClick={() => handleUsChipSelect(chip.value)}
                    className="al-chip-btn px-2.5 py-1 font-mono text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* HKEX Account Size (HK$) */}
          <div className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 dark:bg-[#0f172a]">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="risk-profile-hk-account-input"
                className="al-eyebrow"
              >
                HKEX Account Size (HK$)
              </label>
              <span
                className="font-mono text-[11px] font-semibold tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {fmtCash(profile.hkAccountHkd, "HK$")}
              </span>
            </div>

            <div className="relative min-w-0 max-w-full">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs font-semibold text-[var(--al-on-surface-muted)]"
              >
                HK$
              </span>
              <input
                id="risk-profile-hk-account-input"
                data-testid="risk-profile-hk-account"
                type="number"
                inputMode="decimal"
                min={RISK_PROFILE_BOUNDS.hkAccountHkd.min}
                max={RISK_PROFILE_BOUNDS.hkAccountHkd.max}
                step={10000}
                aria-label="HKEX Account Size (HK$)"
                value={hkDisplayValue}
                onChange={(e) => handleHkInputChange(e.target.value)}
                onBlur={handleHkInputBlur}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.currentTarget.blur();
                  }
                }}
                className={cn(
                  "h-9 w-full min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-white pr-3 pl-11 font-mono text-sm font-bold tabular-nums text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                  "focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25",
                )}
              />
            </div>

            <div
              role="group"
              aria-label="HKEX account size quick presets"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {HK_ACCOUNT_CHIPS.map((chip) => {
                const active = profile.hkAccountHkd === chip.value;
                return (
                  <button
                    key={chip.value}
                    type="button"
                    data-testid={`risk-profile-hk-preset-${chip.value}`}
                    aria-pressed={active}
                    data-active={active ? "true" : "false"}
                    onClick={() => handleHkChipSelect(chip.value)}
                    className="al-chip-btn px-2.5 py-1 font-mono text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Default Risk per Trade */}
        <div className="min-w-0 max-w-full space-y-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <span className="al-eyebrow">Default Risk per Trade</span>
            <span
              className="font-mono text-[11px] font-semibold tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              {fmtRiskPct(profile.defaultRiskPct)}% per stop-loss
            </span>
          </div>
          <div
            role="group"
            aria-label="Personal default risk per trade"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
          >
            {RISK_PILL_OPTIONS.map((opt) => {
              const active =
                Math.abs(profile.defaultRiskPct - opt.value) < 0.001;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`risk-profile-risk-${opt.value}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleRiskSelect(opt.value)}
                  className="al-chip-btn max-w-full px-3 py-1.5 text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  <span className="font-mono font-bold">{opt.label}</span>
                  <span className="font-medium opacity-85">{opt.tag}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Max Single-Name Cap */}
        <div className="min-w-0 max-w-full space-y-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <span className="al-eyebrow flex items-center gap-1.5">
              <PieChart
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Max Single-Name Cap</span>
            </span>
            <span
              className="font-mono text-[11px] font-semibold tabular-nums"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Flags holdings &gt; {profile.maxSingleNameCapPct}% on Portfolio
            </span>
          </div>
          <div
            role="group"
            aria-label="Max single-name concentration cap"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
          >
            {SINGLE_NAME_CAP_OPTIONS.map((opt) => {
              const active = profile.maxSingleNameCapPct === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`risk-profile-cap-${opt.value}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleMaxCapSelect(opt.value)}
                  className="al-chip-btn max-w-full px-3 py-1.5 text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  <span className="font-mono font-bold">{opt.label}</span>
                  <span className="font-medium opacity-85">{opt.tag}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Preferred Broker */}
        <div className="min-w-0 max-w-full space-y-2">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <span className="al-eyebrow flex items-center gap-1.5">
              <Building2
                className="size-3 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Preferred Broker</span>
            </span>
            <span
              className="text-[11px] font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Displayed on synced Trade Planner tickets
            </span>
          </div>
          <div
            role="group"
            aria-label="Preferred broker"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
          >
            {PREFERRED_BROKERS.map((broker) => {
              const active = profile.preferredBroker === broker;
              return (
                <button
                  key={broker}
                  type="button"
                  data-testid={`risk-profile-broker-${broker}`}
                  aria-pressed={active}
                  data-active={active ? "true" : "false"}
                  onClick={() => handleBrokerSelect(broker)}
                  className="al-chip-btn max-w-full px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
                >
                  {broker}
                </button>
              );
            })}
          </div>
        </div>

        {/* Instant US & HKEX Position-Sizing Reference Matrix */}
        <div
          data-testid="risk-profile-sizing-matrix"
          aria-label="US and HKEX position-sizing cheat sheet"
          className="min-w-0 max-w-full space-y-3 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 dark:bg-[#1e293b]"
        >
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="al-eyebrow flex items-center gap-1.5">
                <Calculator
                  className="size-3 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Instant Position-Sizing Cheat Sheet</span>
              </div>
              <p
                className="mt-0.5 text-[11px] leading-4"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Deployable capital per trade at 5%, 8%, and 10% stop-loss
                widths, auto-clamped at your {profile.maxSingleNameCapPct}%
                single-name cap.
              </p>
            </div>
            <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
              {fmtRiskPct(profile.defaultRiskPct)}% risk ·{" "}
              {profile.maxSingleNameCapPct}% cap
            </span>
          </div>

          <div className="grid min-w-0 max-w-full grid-cols-1 gap-3 sm:grid-cols-2">
            {sizingDesks.map((desk) => (
              <div
                key={desk.key}
                data-testid={`risk-matrix-${desk.key}-column`}
                className="min-w-0 max-w-full space-y-2.5 rounded-lg border border-[var(--al-outline)] bg-white p-3 dark:bg-[#0f172a]"
              >
                <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1 border-b border-[var(--al-outline)] pb-2">
                  <span className="text-xs font-bold text-[var(--al-on-surface)]">
                    {desk.title}
                  </span>
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
                    Risk {fmtCash(desk.sheet.maxRiskAmount, desk.prefix)} · Cap{" "}
                    {fmtCash(desk.sheet.maxPositionCapAmount, desk.prefix)}
                  </span>
                </div>

                <div className="min-w-0 max-w-full space-y-1.5">
                  {desk.sheet.rows.map((row) => (
                    <div
                      key={row.stopPct}
                      data-testid={`risk-matrix-${desk.key}-${row.stopPct}`}
                      title={
                        row.isCapClamped
                          ? `Raw risk size ${fmtCash(row.rawPositionSize, desk.prefix)} clamped to ${profile.maxSingleNameCapPct}% single-name cap (${fmtCash(desk.sheet.maxPositionCapAmount, desk.prefix)})`
                          : `${row.stopPct}% stop-loss allows ${fmtCash(row.cappedPositionSize, desk.prefix)} (${fmtAllocPct(row.allocationPct)}% of account)`
                      }
                      className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-md border border-[var(--al-outline)]/70 bg-slate-50/80 px-2.5 py-1.5 text-xs dark:bg-[#161e2e]"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface-muted)]">
                          {row.stopPct}% Stop
                        </span>
                        {row.isCapClamped && (
                          <span
                            data-testid={`risk-matrix-${desk.key}-${row.stopPct}-clamped`}
                            className="inline-flex shrink-0 items-center rounded-full border border-amber-500/45 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold leading-none text-amber-800 dark:border-amber-400/40 dark:bg-amber-950/60 dark:text-amber-200"
                          >
                            Cap clamped
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-baseline gap-1.5 font-mono tabular-nums">
                        <span className="font-bold text-[var(--al-on-surface)]">
                          {fmtCash(row.cappedPositionSize, desk.prefix)}
                        </span>
                        <span className="text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                          ({fmtAllocPct(row.allocationPct)}%)
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live Max Dollar Risk Summary Strip */}
        <div
          data-testid="risk-profile-summary-strip"
          className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3.5 py-2.5 text-xs leading-5 tabular-nums dark:bg-[#0f172a]"
        >
          <span className="min-w-0 break-words text-[var(--al-on-surface-muted)]">
            US Max Loss:{" "}
            <strong className="font-mono font-bold text-[var(--al-on-surface)]">
              {fmtCash(usSheet.maxRiskAmount, "$")}/trade
            </strong>{" "}
            · HKEX Max Loss:{" "}
            <strong className="font-mono font-bold text-[var(--al-on-surface)]">
              {fmtCash(hkSheet.maxRiskAmount, "HK$")}/trade
            </strong>
          </span>
          <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--al-on-surface-muted)]">
            {`${profile.maxSingleNameCapPct}% cap · ${profile.preferredBroker}`}
          </span>
        </div>
      </div>
    </section>
  );
}
