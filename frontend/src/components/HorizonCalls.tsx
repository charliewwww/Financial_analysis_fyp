"use client";

import * as React from "react";
import {
  ArrowRight,
  Check,
  Copy,
  HelpCircle,
  MessageSquareText,
  Minus,
  NotebookPen,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

import { ConvictionPips, type IntuitionSignal } from "@/components/IntuitionSignals";
import { Pill, type PillVariant } from "@/components/primitives";
import { openEvidenceChat } from "@/lib/chat-events";
import { stripCitationTags } from "@/lib/citations";
import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";
import type { HorizonCall, HorizonMap } from "@/types/api";

const ORDER = [
  ["short", "S", "5d", "5 trading days"],
  ["medium", "M", "1–3m", "1–3 months"],
  ["long", "L", "6–12m", "6–12 months"],
] as const;

export type HorizonKey = (typeof ORDER)[number][0];
export type HorizonFocusFilter = "all" | HorizonKey;

const FEEDBACK_RESET_MS = 2000;

export function filterHorizonMap(
  horizons: HorizonMap | null | undefined,
  focus: HorizonFocusFilter,
): HorizonMap | null {
  if (!horizons) return null;
  if (focus === "all") return horizons;
  const call = horizons[focus];
  if (!call?.stance) return null;
  return { [focus]: call };
}

function collapseWhitespace(text: string): string {
  return text.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
}

function escapeMarkdownTableCell(text: string): string {
  return collapseWhitespace(text).replaceAll("|", "\\|");
}

function formatConviction(conviction: number | undefined): string {
  if (typeof conviction !== "number" || !Number.isFinite(conviction)) {
    return "—";
  }
  const clamped = Math.max(0, Math.min(5, Math.round(conviction)));
  return `${clamped}/5`;
}

function truncateToNoteLimit(
  raw: string,
  maxLength = TICKER_NOTE_MAX_LENGTH,
): string {
  const singleLine = collapseWhitespace(raw);
  if (singleLine.length <= maxLength) return singleLine;
  const budget = Math.max(1, maxLength - 1);
  const sliced = singleLine.slice(0, budget).replace(/[\s·—–\-:,;]+$/u, "");
  return `${sliced || singleLine.slice(0, budget).trimEnd()}…`;
}

function getActiveHorizonEntries(horizons: HorizonMap | null | undefined) {
  return ORDER.flatMap(([key, letter, shortWindow, fullWindow]) => {
    const call: HorizonCall | undefined = horizons?.[key];
    if (!call?.stance) return [];
    return [{ key, letter, shortWindow, fullWindow, call }];
  });
}

export function stanceLabel(stance: string | undefined): string {
  if (stance === "BUY") return "Buy";
  if (stance === "AVOID") return "Avoid";
  if (stance === "HOLD") return "Hold";
  return "No clear call";
}

export function stanceColor(stance: string | undefined): string {
  if (stance === "BUY") return "var(--al-bullish)";
  if (stance === "AVOID") return "var(--al-bearish)";
  if (stance === "HOLD") return "var(--al-amber-bold)";
  return "var(--al-on-surface-muted)";
}

export function hasHorizonCall(horizons: HorizonMap | null | undefined): boolean {
  if (!horizons) return false;
  return ORDER.some(([key]) => Boolean(horizons[key]?.stance));
}

function stanceVisualMeta(stance: string | undefined): {
  bg: string;
  fg: string;
  accent: string;
  borderClass: string;
  dotRingClass: string;
  signal: IntuitionSignal;
  icon: LucideIcon;
} {
  if (stance === "BUY") {
    return {
      bg: "var(--al-green-bg)",
      fg: "var(--al-green-fg)",
      accent: "var(--al-bullish)",
      borderClass: "border-emerald-300 dark:border-emerald-800",
      dotRingClass: "ring-2 ring-emerald-200 dark:ring-emerald-900",
      signal: "BULLISH",
      icon: TrendingUp,
    };
  }
  if (stance === "AVOID") {
    return {
      bg: "var(--al-red-bg)",
      fg: "var(--al-red-fg)",
      accent: "var(--al-bearish)",
      borderClass: "border-rose-300 dark:border-rose-800",
      dotRingClass: "ring-2 ring-rose-200 dark:ring-rose-900",
      signal: "BEARISH",
      icon: TrendingDown,
    };
  }
  if (stance === "HOLD") {
    return {
      bg: "var(--al-amber-bg)",
      fg: "var(--al-amber-fg)",
      accent: "var(--al-amber-bold)",
      borderClass: "border-amber-300 dark:border-amber-800",
      dotRingClass: "ring-2 ring-amber-200 dark:ring-amber-900",
      signal: "NEUTRAL",
      icon: Minus,
    };
  }
  return {
    bg: "var(--al-gray-bg)",
    fg: "var(--al-gray-fg)",
    accent: "var(--al-on-surface-muted)",
    borderClass: "border-[var(--al-outline)]",
    dotRingClass: "ring-2 ring-[var(--al-outline)]",
    signal: "NEUTRAL",
    icon: HelpCircle,
  };
}

function deriveTrajectorySummary(horizons: HorizonMap | null | undefined): {
  label: string;
  variant: PillVariant;
} {
  const short = horizons?.short?.stance;
  const medium = horizons?.medium?.stance;
  const long = horizons?.long?.stance;
  const present = [short, medium, long].filter((s): s is string => Boolean(s));

  if (present.length === 0) {
    return { label: "Selective / Waiting", variant: "gray" };
  }
  if (present.every((s) => s === "BUY")) {
    return { label: "Aligned Bullish Trajectory", variant: "green" };
  }
  if (present.every((s) => s === "AVOID")) {
    return { label: "Defensive Across Horizons", variant: "red" };
  }
  if (present.every((s) => s !== "BUY" && s !== "AVOID")) {
    return {
      label: "Selective / Waiting",
      variant: present.includes("HOLD") ? "amber" : "gray",
    };
  }
  if (short && short !== "BUY" && long === "BUY") {
    return { label: "Near-Term Caution · Long-Term Constructive", variant: "gold" };
  }
  return { label: "Mixed Horizon Stances", variant: "amber" };
}

export function HorizonBadges({ horizons }: { horizons?: HorizonMap | null }) {
  if (!hasHorizonCall(horizons)) return null;
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-1">
      {ORDER.map(([key, letter, , fullWindow]) => {
        const call = horizons?.[key];
        if (!call?.stance) return null;
        const meta = stanceVisualMeta(call.stance);
        const convSuffix =
          typeof call.conviction === "number" && Number.isFinite(call.conviction)
            ? ` · Conv ${Math.round(call.conviction)}/5`
            : "";
        return (
          <span
            key={key}
            title={`${letter} (${call.window || fullWindow}): ${stanceLabel(call.stance)}${convSuffix}`}
            className={cn(
              "inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-md border px-1.5 font-mono text-[10px] font-bold leading-none tabular-nums",
              meta.borderClass,
            )}
            style={{
              backgroundColor: meta.bg,
              color: meta.fg,
            }}
          >
            {letter}
          </span>
        );
      })}
    </span>
  );
}

/**
 * Builds an institutional Markdown table summarizing active horizons
 * (`5d`, `1–3m`, `6–12m`), stripped of `[SOURCE: ...]` tags and preceded by
 * a title and trajectory callout. Optional `focus` restricts output to a
 * single horizon while keeping `"all"` (default) byte-for-byte identical.
 */
export function buildHorizonMatrixMarkdown(
  horizons: HorizonMap | null | undefined,
  ticker?: string | null,
  focus: HorizonFocusFilter = "all",
): string {
  const scopedHorizons = filterHorizonMap(horizons, focus);
  const activeEntries = getActiveHorizonEntries(scopedHorizons);
  if (activeEntries.length === 0) return "";

  const cleanTicker = (ticker ?? "").trim().toUpperCase();
  const titleLine = cleanTicker
    ? `# ${cleanTicker} — Multi-Horizon Stance Matrix`
    : "# Multi-Horizon Stance Matrix";
  const trajectory = deriveTrajectorySummary(scopedHorizons);

  const lines: string[] = [
    titleLine,
    "",
    `> Trajectory: ${trajectory.label}`,
    "",
    "| Horizon | Stance | Conviction | Thesis | Invalidation |",
    "| --- | --- | --- | --- | --- |",
  ];

  for (const { shortWindow, call } of activeEntries) {
    const stance = stanceLabel(call.stance);
    const conviction = formatConviction(call.conviction);
    const cleanWhy = escapeMarkdownTableCell(stripCitationTags(call.why)) || "—";
    const cleanInvalidation =
      escapeMarkdownTableCell(stripCitationTags(call.invalidated_if)) || "—";
    lines.push(
      `| ${shortWindow} | ${stance} | ${conviction} | ${cleanWhy} | ${cleanInvalidation} |`,
    );
  }

  return lines.join("\n");
}

/**
 * Builds a concise, single-line private ticker note summary strictly capped at
 * `TICKER_NOTE_MAX_LENGTH` (200 chars), stripped of `[SOURCE: ...]` tags and
 * cleanly truncated with `…` when needed.
 */
export function buildHorizonNoteSummary(
  horizons: HorizonMap | null | undefined,
  ticker?: string | null,
): string {
  const activeEntries = getActiveHorizonEntries(horizons);
  if (activeEntries.length === 0) return "";

  const cleanTicker = (ticker ?? "").trim().toUpperCase();
  const prefix = cleanTicker ? `[Horizons · ${cleanTicker}]` : "[Horizons]";
  const trajectory = deriveTrajectorySummary(horizons);

  const stanceParts = activeEntries.map(({ shortWindow, call }) => {
    const label = stanceLabel(call.stance);
    const hasConv =
      typeof call.conviction === "number" && Number.isFinite(call.conviction);
    if (hasConv) {
      const clamped = Math.max(
        0,
        Math.min(5, Math.round(call.conviction as number)),
      );
      return `${shortWindow}: ${label} (${clamped}/5)`;
    }
    return `${shortWindow}: ${label}`;
  });

  const core = `${prefix} ${stanceParts.join(" · ")} — ${trajectory.label}`;

  let detail = "";
  for (const { call } of activeEntries) {
    const cleanedInvalidation = collapseWhitespace(
      stripCitationTags(call.invalidated_if),
    ).replace(/^invalidated\s+if\s*:?\s*/i, "");
    if (cleanedInvalidation) {
      detail = `Invalidated if ${cleanedInvalidation}`;
      break;
    }
  }
  if (!detail) {
    for (const { call } of activeEntries) {
      const cleanedWhy = collapseWhitespace(stripCitationTags(call.why));
      if (cleanedWhy) {
        detail = cleanedWhy;
        break;
      }
    }
  }

  const full = detail ? `${core} · ${detail}` : core;
  return truncateToNoteLimit(full, TICKER_NOTE_MAX_LENGTH);
}

export function HorizonCard({
  horizons,
  title = "By horizon",
  ticker,
}: {
  horizons?: HorizonMap | null;
  title?: string;
  ticker?: string | null;
}) {
  const cleanTicker = (ticker ?? "").trim();
  const scopeKey = cleanTicker.toUpperCase();
  const [focusState, setFocusState] = React.useState<{
    scope: string;
    focus: HorizonFocusFilter;
  }>({
    scope: scopeKey,
    focus: "all",
  });
  const [copiedScopeKey, setCopiedScopeKey] = React.useState<string | null>(
    null,
  );
  const [savedNoteScopeKey, setSavedNoteScopeKey] = React.useState<
    string | null
  >(null);
  const copyTimerRef = React.useRef<number | null>(null);
  const saveNoteTimerRef = React.useRef<number | null>(null);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current != null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (saveNoteTimerRef.current != null) {
        window.clearTimeout(saveNoteTimerRef.current);
        saveNoteTimerRef.current = null;
      }
    };
  }, []);

  if (!hasHorizonCall(horizons)) return null;

  const activeEntries = getActiveHorizonEntries(horizons);
  const rawFocus: HorizonFocusFilter =
    focusState.scope === scopeKey ? focusState.focus : "all";
  const effectiveFocus: HorizonFocusFilter =
    rawFocus !== "all" &&
    activeEntries.length >= 2 &&
    activeEntries.some((entry) => entry.key === rawFocus)
      ? rawFocus
      : "all";
  const visibleEntries =
    effectiveFocus === "all"
      ? activeEntries
      : activeEntries.filter((entry) => entry.key === effectiveFocus);
  const trajectory = deriveTrajectorySummary(horizons);
  const isCopied = copiedScopeKey === scopeKey;
  const isSavedNote = savedNoteScopeKey === scopeKey;
  const gridColsClass =
    visibleEntries.length === 1
      ? "md:grid-cols-1"
      : visibleEntries.length === 2
        ? "md:grid-cols-2"
        : "md:grid-cols-3";

  function handleSelectFocus(nextFocus: HorizonFocusFilter) {
    setFocusState({ scope: scopeKey, focus: nextFocus });
    if (copyTimerRef.current != null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    setCopiedScopeKey(null);
    playDeskSound("tick");
  }

  async function handleCopyHorizons() {
    const markdown = buildHorizonMatrixMarkdown(
      horizons,
      cleanTicker || undefined,
      effectiveFocus,
    );
    if (!markdown) return;
    let copiedOk = false;
    try {
      copiedOk = await copyTextToClipboard(markdown);
    } catch {
      copiedOk = false;
    }
    if (!copiedOk || !mountedRef.current) return;
    playDeskSound("tick");
    const targetScope = scopeKey;
    setCopiedScopeKey(targetScope);
    if (copyTimerRef.current != null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedScopeKey((current) =>
          current === targetScope ? null : current,
        );
      }
      copyTimerRef.current = null;
    }, FEEDBACK_RESET_MS);
  }

  function handleSaveHorizonNote() {
    if (!cleanTicker) return;
    const summary = buildHorizonNoteSummary(horizons, cleanTicker);
    if (!summary) return;
    const saved = saveTickerNote(cleanTicker, summary);
    if (!saved) return;
    playDeskSound("complete");
    const targetScope = scopeKey;
    setSavedNoteScopeKey(targetScope);
    if (saveNoteTimerRef.current != null) {
      window.clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedNoteScopeKey((current) =>
          current === targetScope ? null : current,
        );
      }
      saveNoteTimerRef.current = null;
    }, FEEDBACK_RESET_MS);
  }

  return (
    <section
      data-testid="horizon-card"
      className="min-w-0 max-w-full space-y-3.5 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-4 shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e] sm:p-5"
    >
      {/* Header + Trajectory Summary Badge + Action Controls */}
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 max-w-full flex-wrap items-baseline gap-2.5">
          <h2 className="font-heading text-base font-extrabold tracking-tight text-[var(--al-on-surface)] sm:text-lg">
            {title}
          </h2>
          <span className="text-[11px] text-[var(--al-on-surface-muted)]">
            Not financial advice.
          </span>
        </div>

        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <Pill variant={trajectory.variant} className="normal-case">
            {trajectory.label}
          </Pill>

          <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            <button
              type="button"
              data-testid="horizon-copy-btn"
              data-copied={isCopied ? "true" : "false"}
              onClick={() => void handleCopyHorizons()}
              title={
                cleanTicker
                  ? `Copy ${cleanTicker} multi-horizon stance matrix as Markdown (.md)`
                  : "Copy multi-horizon stance matrix as Markdown (.md)"
              }
              className={cn(
                "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 active:scale-[0.98]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                isCopied
                  ? "border-emerald-600 bg-emerald-600 text-white hover:border-emerald-600 hover:bg-emerald-600 hover:text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950 dark:hover:border-emerald-500 dark:hover:bg-emerald-500 dark:hover:text-slate-950"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
              )}
            >
              {isCopied ? (
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{isCopied ? "Copied" : "Copy Horizons"}</span>
            </button>

            {cleanTicker ? (
              <button
                type="button"
                data-testid="horizon-save-note-btn"
                data-saved={isSavedNote ? "true" : "false"}
                onClick={handleSaveHorizonNote}
                title={`Save ${cleanTicker} multi-horizon summary to private ticker notebook`}
                className={cn(
                  "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 active:scale-[0.98]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  isSavedNote
                    ? "border-emerald-600 bg-emerald-600 text-white hover:border-emerald-600 hover:bg-emerald-600 hover:text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-slate-950 dark:hover:border-emerald-500 dark:hover:bg-emerald-500 dark:hover:text-slate-950"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                )}
              >
                {isSavedNote ? (
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <NotebookPen
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                )}
                <span>{isSavedNote ? "Saved Note" : "Save Note"}</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Connected 3-Horizon Trajectory Rail (md+) */}
      {activeEntries.length >= 2 ? (
        <div
          aria-label="Horizon trajectory rail"
          className="hidden min-w-0 max-w-full items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3.5 py-2 md:flex"
        >
          {activeEntries.map((entry, idx) => {
            const meta = stanceVisualMeta(entry.call.stance);
            const isLast = idx === activeEntries.length - 1;
            const isStepFocused = effectiveFocus === entry.key;
            return (
              <React.Fragment key={entry.key}>
                <div
                  data-focused={isStepFocused ? "true" : "false"}
                  className={cn(
                    "flex min-w-0 items-center gap-2",
                    isStepFocused &&
                      "rounded-lg border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 dark:bg-[#241d0c]",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "inline-block size-2.5 shrink-0 rounded-full",
                      meta.dotRingClass,
                    )}
                    style={{
                      backgroundColor: meta.accent,
                    }}
                  />
                  <span className="font-mono text-[11px] font-bold tabular-nums text-[var(--al-on-surface)]">
                    {entry.shortWindow}
                  </span>
                  <span
                    className="truncate text-[11px] font-semibold"
                    style={{ color: meta.fg }}
                  >
                    {stanceLabel(entry.call.stance)}
                  </span>
                </div>
                {!isLast ? (
                  <div className="flex flex-1 items-center gap-1.5 px-1" aria-hidden="true">
                    <span className="h-[1px] flex-1 bg-[var(--al-outline)]" />
                    <ArrowRight className="size-3 shrink-0 text-[var(--al-on-surface-muted)]" />
                    <span className="h-[1px] flex-1 bg-[var(--al-outline)]" />
                  </div>
                ) : null}
              </React.Fragment>
            );
          })}
        </div>
      ) : null}

      {/* Interactive Horizon Focus Strip (shown when 2+ horizons are active) */}
      {activeEntries.length >= 2 ? (
        <div
          data-testid="horizon-focus-filter"
          role="group"
          aria-label="Filter horizon outlook cards"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            data-testid="horizon-filter-all"
            aria-pressed={effectiveFocus === "all"}
            onClick={() => handleSelectFocus("all")}
            title={`Show all ${activeEntries.length} active horizons`}
            className={cn(
              "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight tabular-nums transition-colors duration-150 active:scale-[0.98]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              effectiveFocus === "all"
                ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
            )}
          >
            {`All (${activeEntries.length})`}
          </button>

          {activeEntries.map((entry) => {
            const isActive = effectiveFocus === entry.key;
            return (
              <button
                key={entry.key}
                type="button"
                data-testid={`horizon-filter-${entry.key}`}
                aria-pressed={isActive}
                onClick={() => handleSelectFocus(entry.key)}
                title={`Focus ${entry.fullWindow} (${stanceLabel(entry.call.stance)}) horizon`}
                className={cn(
                  "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight tabular-nums transition-colors duration-150 active:scale-[0.98]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  isActive
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)]",
                )}
              >
                {`${entry.letter} · ${entry.shortWindow}`}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Connected Horizon Cards */}
      <div
        data-testid="horizon-panels-grid"
        className={cn("grid min-w-0 max-w-full gap-3", gridColsClass)}
      >
        {visibleEntries.map(({ key, letter, fullWindow, call }) => {
          const meta = stanceVisualMeta(call.stance);
          const StanceIcon = meta.icon;
          const cleanWhy = stripCitationTags(call.why);
          const cleanInvalidation = stripCitationTags(call.invalidated_if);
          const hasConv =
            typeof call.conviction === "number" && Number.isFinite(call.conviction);

          const isFocusedPanel = effectiveFocus === key;
          return (
            <article
              key={key}
              data-testid={`horizon-panel-${key}`}
              data-focused={isFocusedPanel ? "true" : "false"}
              className={cn(
                "relative flex min-w-0 max-w-full flex-col gap-2.5 overflow-hidden rounded-xl border bg-[var(--al-surface-elevated)] p-3.5",
                isFocusedPanel
                  ? "border-[var(--al-gold)]"
                  : "border-[var(--al-outline)]",
              )}
            >
              {/* Semantic 2px top accent bar */}
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[2px]"
                style={{ backgroundColor: meta.accent }}
              />

              {/* Horizon label + directional icon */}
              <div className="flex min-w-0 max-w-full items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5 text-xs text-[var(--al-on-surface-muted)]">
                  <span
                    className={cn(
                      "inline-flex size-5 shrink-0 items-center justify-center rounded-md border font-mono text-[10px] font-bold tabular-nums",
                      meta.borderClass,
                    )}
                    style={{
                      backgroundColor: meta.bg,
                      color: meta.fg,
                    }}
                  >
                    {letter}
                  </span>
                  <span className="truncate font-medium tabular-nums">
                    {call.window || fullWindow}
                  </span>
                </div>

                <span
                  aria-hidden="true"
                  className={cn(
                    "inline-flex size-6 shrink-0 items-center justify-center rounded-lg border",
                    meta.borderClass,
                  )}
                  style={{ backgroundColor: meta.bg, color: meta.fg }}
                >
                  <StanceIcon className="size-3.5" />
                </span>
              </div>

              {/* Stance pill badge + ConvictionPips */}
              <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-extrabold tracking-tight",
                    meta.borderClass,
                  )}
                  style={{
                    backgroundColor: meta.bg,
                    color: meta.fg,
                  }}
                >
                  <StanceIcon className="size-3.5 shrink-0" aria-hidden="true" />
                  {stanceLabel(call.stance)}
                </span>

                {hasConv ? (
                  <ConvictionPips
                    conviction={call.conviction}
                    signal={meta.signal}
                    size="sm"
                  />
                ) : null}
              </div>

              {/* Concise rationale */}
              {cleanWhy ? (
                <p className="min-w-0 break-words text-xs leading-relaxed text-[var(--al-on-surface)] sm:text-[13px]">
                  {cleanWhy}
                </p>
              ) : null}

              {/* Solid opaque rose Invalidated-if callout + per-horizon Ask Chat micro-button */}
              {cleanInvalidation ? (
                <div
                  data-testid={`horizon-invalidation-${key}`}
                  className="mt-auto flex min-w-0 max-w-full flex-col gap-2 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-2 text-xs leading-relaxed dark:border-rose-800 dark:bg-[#2a1219]"
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <ShieldAlert
                      className="mt-0.5 size-3.5 shrink-0 text-rose-600 dark:text-rose-400"
                      aria-hidden="true"
                    />
                    <p className="min-w-0 break-words text-slate-900 dark:text-slate-100">
                      <span className="font-bold text-rose-700 dark:text-rose-300">
                        Invalidated if{" "}
                      </span>
                      {cleanInvalidation}
                    </p>
                  </div>

                  {cleanTicker ? (
                    <div className="al-print-hide print:hidden flex flex-wrap items-center justify-end">
                      <button
                        type="button"
                        data-testid={`horizon-ask-invalidation-${key}`}
                        onClick={() => {
                          playDeskSound("tick");
                          openEvidenceChat({ ticker: cleanTicker });
                        }}
                        title={`Ask Evidence Chat about ${cleanTicker} ${fullWindow} invalidation`}
                        className={cn(
                          "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-tight transition-colors duration-150 active:scale-[0.97]",
                          "border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                          "hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        )}
                      >
                        <MessageSquareText
                          className="size-3 shrink-0 text-[var(--al-gold)]"
                          aria-hidden="true"
                        />
                        <span>Ask Chat</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}
