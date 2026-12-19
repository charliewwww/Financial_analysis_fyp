"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Minus,
  Scale,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";

import { Pill, type PillVariant } from "@/components/primitives";
import { cn } from "@/lib/utils";

export interface AnalystDebateItem {
  agent_id?: number | null;
  agent_name: string;
  signal: string;
  conviction?: number | null;
  one_line?: string | null;
  card_id?: number | null;
}

export interface AnalystDebateStripProps {
  analysts: AnalystDebateItem[];
  agreement?: string;
  dissent?: string;
  ticker?: string;
  className?: string;
}

type NormalizedSignal = "BULLISH" | "BEARISH" | "NEUTRAL";

function normalizeSignal(raw: string | null | undefined): NormalizedSignal {
  const upper = (raw ?? "").trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BUY") return "BULLISH";
  if (upper === "BEARISH" || upper === "SELL") return "BEARISH";
  return "NEUTRAL";
}

function analystRoleMeta(name: string): {
  shortRole: string;
  icon: LucideIcon;
  accent: string;
} {
  const lower = name.toLowerCase();
  if (lower.includes("supply")) {
    return { shortRole: "Supply Chain", icon: Workflow, accent: "var(--al-sector-optical)" };
  }
  if (lower.includes("value")) {
    return { shortRole: "Value", icon: Scale, accent: "var(--al-sector-ai)" };
  }
  if (lower.includes("momentum")) {
    return { shortRole: "Momentum", icon: Activity, accent: "var(--al-green-bold)" };
  }
  if (lower.includes("risk")) {
    return { shortRole: "Risk", icon: ShieldAlert, accent: "var(--al-amber-bold)" };
  }
  return { shortRole: "Specialist", icon: Sparkles, accent: "var(--al-gold)" };
}

function signalMeta(signal: NormalizedSignal): {
  label: string;
  pillVariant: PillVariant;
  barColor: string;
  topAccent: string;
  icon: LucideIcon;
} {
  switch (signal) {
    case "BULLISH":
      return {
        label: "BULLISH",
        pillVariant: "green",
        barColor: "var(--al-bullish)",
        topAccent: "var(--al-bullish)",
        icon: TrendingUp,
      };
    case "BEARISH":
      return {
        label: "BEARISH",
        pillVariant: "red",
        barColor: "var(--al-bearish)",
        topAccent: "var(--al-bearish)",
        icon: TrendingDown,
      };
    case "NEUTRAL":
    default:
      return {
        label: "NEUTRAL",
        pillVariant: "amber",
        barColor: "var(--al-amber-bold)",
        topAccent: "var(--al-neutral)",
        icon: Minus,
      };
  }
}

function agreementBadge(
  agreement: string | undefined,
  bullish: number,
  bearish: number,
  neutral: number,
): { label: string; variant: PillVariant } {
  const trimmed = (agreement ?? "").trim();
  const normalized = trimmed.toLowerCase();
  if (normalized === "aligned" || normalized === "unanimous" || normalized === "consensus") {
    return { label: "Aligned", variant: "green" };
  }
  if (normalized === "split" || normalized === "divergent" || normalized === "contested") {
    return { label: "Split Debate", variant: "red" };
  }
  if (normalized === "mixed") {
    return { label: "Mixed Views", variant: "amber" };
  }
  if (trimmed) {
    return { label: trimmed, variant: "gold" };
  }

  const total = bullish + bearish + neutral;
  if (total === 0) return { label: "Pending", variant: "gray" };
  if (bullish === total || bearish === total || neutral === total) {
    return { label: "Aligned", variant: "green" };
  }
  if (bullish > 0 && bearish > 0) {
    return { label: "Split Debate", variant: "red" };
  }
  return { label: "Mixed Views", variant: "amber" };
}

function ConvictionMeter({
  conviction,
  color,
}: {
  conviction: number | null | undefined;
  color: string;
}) {
  const hasValue = typeof conviction === "number" && Number.isFinite(conviction);
  const clamped = hasValue ? Math.max(0, Math.min(5, Math.round(conviction))) : 0;

  return (
    <div className="flex items-center gap-2">
      <div
        role="meter"
        aria-label={hasValue ? `Conviction ${clamped} of 5` : "Conviction not stated"}
        aria-valuemin={0}
        aria-valuemax={5}
        aria-valuenow={clamped}
        className="flex flex-1 items-center gap-1"
      >
        {Array.from({ length: 5 }, (_, idx) => {
          const filled = hasValue && idx < clamped;
          return (
            <span
              key={idx}
              aria-hidden
              className="h-1.5 flex-1 rounded-full transition-all duration-150"
              style={{
                background: filled ? color : "var(--al-bar-track)",
                opacity: filled ? 1 : 0.9,
              }}
            />
          );
        })}
      </div>
      <span className="tabular-nums shrink-0 font-mono text-[11px] font-bold text-[var(--al-on-surface)]">
        {hasValue ? `${clamped}/5` : "—/5"}
      </span>
    </div>
  );
}

export function AnalystDebateStrip({
  analysts,
  agreement,
  dissent,
  ticker,
  className,
}: AnalystDebateStripProps) {
  const tally = React.useMemo(() => {
    let bullish = 0;
    let bearish = 0;
    let neutral = 0;
    for (const a of analysts) {
      const sig = normalizeSignal(a.signal);
      if (sig === "BULLISH") bullish += 1;
      else if (sig === "BEARISH") bearish += 1;
      else neutral += 1;
    }
    return { bullish, bearish, neutral, total: analysts.length };
  }, [analysts]);

  const consensus = agreementBadge(agreement, tally.bullish, tally.bearish, tally.neutral);
  const trimmedDissent = (dissent ?? "").trim();

  if (analysts.length === 0) {
    return (
      <section
        aria-label="Specialist debate matrix"
        className={cn(
          "rounded-2xl border border-dashed border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 text-center",
          className,
        )}
      >
        <p className="text-sm font-semibold text-[var(--al-on-surface)]">
          No specialist views yet{ticker ? ` for ${ticker}` : ""}
        </p>
        <p className="mt-1 text-xs text-[var(--al-on-surface-muted)]">
          Run the multi-analyst board to compare Supply Chain, Value, Momentum, and Risk desks side by side.
        </p>
      </section>
    );
  }

  const bullPct = tally.total > 0 ? (tally.bullish / tally.total) * 100 : 0;
  const neutralPct = tally.total > 0 ? (tally.neutral / tally.total) * 100 : 0;
  const bearPct = tally.total > 0 ? (tally.bearish / tally.total) * 100 : 0;

  return (
    <section
      aria-label={ticker ? `${ticker} specialist debate matrix` : "Specialist debate matrix"}
      className={cn(
        "rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 backdrop-blur-md sm:p-5",
        className,
      )}
    >
      {/* Matrix header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex size-7 items-center justify-center rounded-lg border border-[var(--al-gold)]/35 bg-[var(--al-gold-container)] text-[var(--al-gold)]">
            <Users className="size-3.5" aria-hidden />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-heading text-sm font-extrabold tracking-tight text-[var(--al-on-surface)] sm:text-base">
                Specialist Debate Matrix
              </h3>
              {ticker && (
                <span className="rounded-md border border-[var(--al-gold)]/35 bg-[var(--al-gold-container)]/60 px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--al-gold)]">
                  {ticker}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[var(--al-on-surface-muted)]">
              Side-by-side conviction across {tally.total}{" "}
              {tally.total === 1 ? "specialist desk" : "specialist desks"}
            </p>
          </div>
        </div>

        <Pill variant={consensus.variant} className="normal-case">
          <CheckCircle2 className="size-3" aria-hidden />
          {consensus.label}
        </Pill>
      </div>

      {/* 2x2 / 4-column Specialist Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {analysts.map((analyst, index) => {
          const role = analystRoleMeta(analyst.agent_name);
          const RoleIcon = role.icon;
          const sig = normalizeSignal(analyst.signal);
          const sMeta = signalMeta(sig);
          const SigIcon = sMeta.icon;
          const cardKey = `${analyst.agent_id ?? analyst.agent_name}-${index}`;
          const hasLink = analyst.card_id != null;

          const cardBody = (
            <div className="flex h-full flex-col justify-between gap-3">
              {/* Top role & signal row */}
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-card)]"
                      style={{ color: role.accent }}
                    >
                      <RoleIcon className="size-3.5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <span className="block truncate text-xs font-bold text-[var(--al-on-surface)]">
                        {role.shortRole}
                      </span>
                      <span className="block truncate text-[10px] text-[var(--al-on-surface-muted)]">
                        {analyst.agent_name}
                      </span>
                    </div>
                  </div>

                  <Pill
                    variant={sMeta.pillVariant}
                    className="shrink-0 uppercase tracking-wider"
                  >
                    <SigIcon className="size-3" aria-hidden />
                    {sMeta.label}
                  </Pill>
                </div>

                {/* Thesis quote */}
                <p
                  className={cn(
                    "mt-3 line-clamp-3 text-xs leading-relaxed",
                    analyst.one_line?.trim()
                      ? "text-[var(--al-on-surface)]"
                      : "italic text-[var(--al-on-surface-muted)]",
                  )}
                >
                  {analyst.one_line?.trim() || "No thesis summary provided for this pass."}
                </p>
              </div>

              {/* Conviction meter & optional memo cue */}
              <div className="space-y-2 border-t border-[var(--al-outline)]/70 pt-2.5">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                  <span>Conviction</span>
                  {hasLink && (
                    <span className="inline-flex items-center gap-0.5 font-semibold normal-case tracking-normal text-[var(--al-gold)] opacity-85 transition-opacity group-hover:opacity-100">
                      Memo
                      <ArrowUpRight
                        className="size-3 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </span>
                  )}
                </div>
                <ConvictionMeter conviction={analyst.conviction} color={sMeta.barColor} />
              </div>
            </div>
          );

          const baseCardClass = cn(
            "group relative flex h-full flex-col overflow-hidden rounded-xl border p-3.5",
            "border-[var(--al-outline)] bg-[var(--al-surface-elevated)]",
            "transition-all duration-150",
          );

          if (hasLink) {
            return (
              <Link
                key={cardKey}
                href={`/signals/${analyst.card_id}`}
                className={cn(
                  baseCardClass,
                  "cursor-pointer hover:-translate-y-0.5 hover:border-[var(--al-gold)]/45 hover:shadow-[var(--al-shadow-glass)]",
                  "active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                )}
              >
                <span
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-[2px] opacity-80 transition-opacity group-hover:opacity-100"
                  style={{ background: sMeta.topAccent }}
                />
                {cardBody}
              </Link>
            );
          }

          return (
            <article
              key={cardKey}
              className={cn(
                baseCardClass,
                "hover:border-[var(--al-gold)]/35",
              )}
            >
              <span
                aria-hidden
                className="absolute inset-x-0 top-0 h-[2px] opacity-75"
                style={{ background: sMeta.topAccent }}
              />
              {cardBody}
            </article>
          );
        })}
      </div>

      {/* Bottom vote split & dissent callout */}
      <div className="mt-4 space-y-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/80 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="al-eyebrow">Desk Vote Split</span>
          <div className="flex flex-wrap items-center gap-3 font-medium">
            <span className="inline-flex items-center gap-1.5 text-[var(--al-on-surface)]">
              <span
                className="inline-block size-2 rounded-full"
                style={{ background: "var(--al-bullish)" }}
                aria-hidden
              />
              <span className="tabular-nums font-bold">{tally.bullish}</span>
              <span className="text-[var(--al-on-surface-muted)]">Bullish</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-[var(--al-on-surface)]">
              <span
                className="inline-block size-2 rounded-full"
                style={{ background: "var(--al-amber-bold)" }}
                aria-hidden
              />
              <span className="tabular-nums font-bold">{tally.neutral}</span>
              <span className="text-[var(--al-on-surface-muted)]">Neutral</span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-[var(--al-on-surface)]">
              <span
                className="inline-block size-2 rounded-full"
                style={{ background: "var(--al-bearish)" }}
                aria-hidden
              />
              <span className="tabular-nums font-bold">{tally.bearish}</span>
              <span className="text-[var(--al-on-surface-muted)]">Bearish</span>
            </span>
          </div>
        </div>

        {/* Multi-segment proportional bar */}
        <div
          role="img"
          aria-label={`Vote split: ${tally.bullish} bullish, ${tally.neutral} neutral, ${tally.bearish} bearish`}
          className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-[var(--al-bar-track)]"
        >
          {bullPct > 0 && (
            <div
              className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
              style={{ width: `${bullPct}%`, background: "var(--al-bullish)" }}
            />
          )}
          {neutralPct > 0 && (
            <div
              className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
              style={{ width: `${neutralPct}%`, background: "var(--al-amber-bold)" }}
            />
          )}
          {bearPct > 0 && (
            <div
              className="h-full transition-all duration-300 first:rounded-l-full last:rounded-r-full"
              style={{ width: `${bearPct}%`, background: "var(--al-bearish)" }}
            />
          )}
        </div>

        {/* Dissent / Tension callout */}
        {trimmedDissent && (
          <div
            className="flex items-start gap-2.5 rounded-r-xl border-l-[3px] px-3 py-2 text-xs leading-relaxed"
            style={{
              borderLeftColor: "var(--al-amber-bold)",
              background: "color-mix(in srgb, var(--al-amber-bg) 55%, transparent)",
            }}
          >
            <AlertTriangle
              className="mt-0.5 size-3.5 shrink-0"
              style={{ color: "var(--al-amber-bold)" }}
              aria-hidden
            />
            <div className="min-w-0">
              <span
                className="font-bold uppercase tracking-wider text-[10px]"
                style={{ color: "var(--al-amber-fg)" }}
              >
                Key Point of Tension
              </span>
              <p className="mt-0.5 text-[var(--al-on-surface)]">{trimmedDissent}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
