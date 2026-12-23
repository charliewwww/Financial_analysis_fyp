import * as React from "react";
import {
  ArrowRight,
  HelpCircle,
  Minus,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

import { ConvictionPips, type IntuitionSignal } from "@/components/IntuitionSignals";
import { Pill, type PillVariant } from "@/components/primitives";
import { stripCitationTags } from "@/lib/citations";
import { cn } from "@/lib/utils";
import type { HorizonCall, HorizonMap } from "@/types/api";

const ORDER = [
  ["short", "S", "5d", "5 trading days"],
  ["medium", "M", "1–3m", "1–3 months"],
  ["long", "L", "6–12m", "6–12 months"],
] as const;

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
  border: string;
  signal: IntuitionSignal;
  icon: LucideIcon;
} {
  if (stance === "BUY") {
    return {
      bg: "var(--al-green-bg)",
      fg: "var(--al-green-fg)",
      accent: "var(--al-bullish)",
      border: "color-mix(in srgb, var(--al-bullish) 30%, transparent)",
      signal: "BULLISH",
      icon: TrendingUp,
    };
  }
  if (stance === "AVOID") {
    return {
      bg: "var(--al-red-bg)",
      fg: "var(--al-red-fg)",
      accent: "var(--al-bearish)",
      border: "color-mix(in srgb, var(--al-bearish) 30%, transparent)",
      signal: "BEARISH",
      icon: TrendingDown,
    };
  }
  if (stance === "HOLD") {
    return {
      bg: "var(--al-amber-bg)",
      fg: "var(--al-amber-fg)",
      accent: "var(--al-amber-bold)",
      border: "color-mix(in srgb, var(--al-amber-bold) 32%, transparent)",
      signal: "NEUTRAL",
      icon: Minus,
    };
  }
  return {
    bg: "var(--al-gray-bg)",
    fg: "var(--al-gray-fg)",
    accent: "var(--al-on-surface-muted)",
    border: "var(--al-outline)",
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
    <span className="inline-flex items-center gap-1">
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
            className="inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-md border px-1.5 font-mono text-[10px] font-bold leading-none"
            style={{
              backgroundColor: meta.bg,
              color: meta.fg,
              borderColor: meta.border,
            }}
          >
            {letter}
          </span>
        );
      })}
    </span>
  );
}

export function HorizonCard({
  horizons,
  title = "By horizon",
}: {
  horizons?: HorizonMap | null;
  title?: string;
}) {
  if (!hasHorizonCall(horizons)) return null;

  const activeEntries = ORDER.flatMap(([key, letter, shortWindow, fullWindow]) => {
    const call: HorizonCall | undefined = horizons?.[key];
    if (!call?.stance) return [];
    return [{ key, letter, shortWindow, fullWindow, call }];
  });

  const trajectory = deriveTrajectorySummary(horizons);
  const gridColsClass =
    activeEntries.length === 1
      ? "md:grid-cols-1"
      : activeEntries.length === 2
        ? "md:grid-cols-2"
        : "md:grid-cols-3";

  return (
    <section className="space-y-3.5 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4 shadow-[var(--al-shadow-premium)] sm:p-5">
      {/* Header + Trajectory Summary Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2 className="font-heading text-base font-extrabold tracking-tight text-[var(--al-on-surface)] sm:text-lg">
            {title}
          </h2>
          <span className="text-[11px] text-[var(--al-on-surface-muted)]">
            Not financial advice.
          </span>
        </div>

        <Pill variant={trajectory.variant} className="normal-case">
          {trajectory.label}
        </Pill>
      </div>

      {/* Connected 3-Horizon Trajectory Rail (md+) */}
      {activeEntries.length >= 2 ? (
        <div
          aria-label="Horizon trajectory rail"
          className="hidden items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/75 px-3.5 py-2 md:flex"
        >
          {activeEntries.map((entry, idx) => {
            const meta = stanceVisualMeta(entry.call.stance);
            const isLast = idx === activeEntries.length - 1;
            return (
              <React.Fragment key={entry.key}>
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-block size-2.5 shrink-0 rounded-full"
                    style={{
                      backgroundColor: meta.accent,
                      boxShadow: `0 0 0 3px color-mix(in srgb, ${meta.accent} 18%, transparent)`,
                    }}
                  />
                  <span className="font-mono text-[11px] font-bold text-[var(--al-on-surface)]">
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

      {/* Connected Horizon Cards */}
      <div className={cn("grid gap-3", gridColsClass)}>
        {activeEntries.map(({ key, letter, fullWindow, call }) => {
          const meta = stanceVisualMeta(call.stance);
          const StanceIcon = meta.icon;
          const cleanWhy = stripCitationTags(call.why);
          const cleanInvalidation = stripCitationTags(call.invalidated_if);
          const hasConv =
            typeof call.conviction === "number" && Number.isFinite(call.conviction);

          return (
            <article
              key={key}
              className="relative flex flex-col gap-2.5 overflow-hidden rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3.5"
            >
              {/* Semantic 2px top accent bar */}
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[2px]"
                style={{ backgroundColor: meta.accent }}
              />

              {/* Horizon label + directional icon */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-[var(--al-on-surface-muted)]">
                  <span
                    className="inline-flex size-5 items-center justify-center rounded-md border font-mono text-[10px] font-bold"
                    style={{
                      backgroundColor: meta.bg,
                      color: meta.fg,
                      borderColor: meta.border,
                    }}
                  >
                    {letter}
                  </span>
                  <span className="font-medium">{call.window || fullWindow}</span>
                </div>

                <span
                  aria-hidden="true"
                  className="inline-flex size-6 items-center justify-center rounded-lg"
                  style={{ backgroundColor: meta.bg, color: meta.fg }}
                >
                  <StanceIcon className="size-3.5" />
                </span>
              </div>

              {/* Stance pill badge + ConvictionPips */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-extrabold tracking-tight"
                  style={{
                    backgroundColor: meta.bg,
                    color: meta.fg,
                    borderColor: meta.border,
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
                <p className="text-xs leading-relaxed text-[var(--al-on-surface)] sm:text-[13px]">
                  {cleanWhy}
                </p>
              ) : null}

              {/* Styled Invalidated-if callout pill */}
              {cleanInvalidation ? (
                <div
                  className="mt-auto flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs leading-relaxed"
                  style={{
                    borderColor: "color-mix(in srgb, var(--al-bearish) 24%, var(--al-outline))",
                    backgroundColor: "color-mix(in srgb, var(--al-red-bg) 42%, transparent)",
                  }}
                >
                  <ShieldAlert
                    className="mt-0.5 size-3.5 shrink-0"
                    style={{ color: "var(--al-bearish)" }}
                    aria-hidden="true"
                  />
                  <p className="min-w-0 text-[var(--al-on-surface)]">
                    <span className="font-bold" style={{ color: "var(--al-red-fg)" }}>
                      Invalidated if{" "}
                    </span>
                    {cleanInvalidation}
                  </p>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}
