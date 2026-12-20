"use client";

import type { CSSProperties } from "react";
import type { SignalCard } from "@/types/api";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConvictionPips } from "@/components/IntuitionSignals";
import { HorizonBadges, hasHorizonCall } from "@/components/HorizonCalls";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpen,
  Eye,
  Minus,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { stripCitationTags } from "@/lib/citations";
import { formatDateTime } from "@/lib/format";

const SIGNAL_COLORS: Record<string, string> = {
  BULLISH:
    "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 group-hover:bg-emerald-500/15",
  BEARISH: "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/30 group-hover:bg-red-500/15",
  NEUTRAL:
    "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30 group-hover:bg-amber-500/15",
};

const SIGNAL_ACCENT: Record<string, string> = {
  BULLISH: "bg-emerald-500/75",
  BEARISH: "bg-red-500/75",
  NEUTRAL: "bg-amber-500/60",
};

const SIGNAL_ICON: Record<string, typeof TrendingUp> = {
  BULLISH: TrendingUp,
  BEARISH: TrendingDown,
  NEUTRAL: Minus,
};

const SIGNAL_TYPE_LABELS: Record<string, string> = {
  FUNDAMENTAL_SHIFT: "Fundamental shift",
  MEDIA_NARRATIVE: "Media narrative",
  TECHNICAL_ONLY: "Technical only",
};

function supplyChainBadgeClass(direction: string): string {
  if (direction === "▲") {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  if (direction === "▼") {
    return "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300";
  }
  return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300";
}

function evidenceBarColor(pct: number): string {
  if (pct >= 75) return "var(--al-bullish)";
  if (pct >= 50) return "var(--al-gold)";
  return "var(--al-amber-bold)";
}

export interface DeskSplit {
  bullish: number;
  neutral: number;
  bearish: number;
}

type ConsensusDotKind = "bullish" | "neutral" | "bearish";
type ConsensusTone = "split" | "bullish" | "bearish" | "neutral" | "aligned";

const MAX_CONSENSUS_DOTS = 8;

interface DeskSplitSummary {
  bullish: number;
  neutral: number;
  bearish: number;
  total: number;
  dots: ConsensusDotKind[];
  label: string;
  shortLabel: string;
  tooltip: string;
  tone: ConsensusTone;
}

function summarizeDeskSplit(split: DeskSplit): DeskSplitSummary | null {
  const bullish = Math.max(0, Math.floor(split.bullish));
  const neutral = Math.max(0, Math.floor(split.neutral));
  const bearish = Math.max(0, Math.floor(split.bearish));
  const total = bullish + neutral + bearish;
  if (total < 2) return null;

  const isContested = bullish > 0 && bearish > 0;
  const maxCount = Math.max(bullish, neutral, bearish);
  const isUnanimous = maxCount === total;

  const dominantLabel =
    bullish >= neutral && bullish >= bearish
      ? "Bullish"
      : bearish >= bullish && bearish >= neutral
        ? "Bearish"
        : "Neutral";

  const compactRatio = [
    bullish > 0 ? `${bullish}B` : null,
    neutral > 0 ? `${neutral}H` : null,
    bearish > 0 ? `${bearish}S` : null,
  ]
    .filter(Boolean)
    .join("/");

  let label: string;
  let shortLabel: string;
  let statusNote: string;
  let tone: ConsensusTone;

  if (isContested) {
    label = `Split · ${compactRatio}`;
    shortLabel = compactRatio;
    statusNote = "Contested debate";
    tone = "split";
  } else if (isUnanimous) {
    label = `${total}/${total} Unanimous`;
    shortLabel = `${total}/${total}`;
    statusNote = `Unanimous ${dominantLabel.toLowerCase()} board`;
    tone = bullish === total ? "bullish" : bearish === total ? "bearish" : "neutral";
  } else if (maxCount > total / 2) {
    label = `${maxCount}/${total} Aligned`;
    shortLabel = `${maxCount}/${total}`;
    statusNote = `Aligned ${dominantLabel.toLowerCase()} lean`;
    tone = "aligned";
  } else {
    label = `Mixed · ${compactRatio}`;
    shortLabel = compactRatio;
    statusNote = "Mixed desk stance";
    tone = "aligned";
  }

  const dots: ConsensusDotKind[] = [
    ...Array<ConsensusDotKind>(bullish).fill("bullish"),
    ...Array<ConsensusDotKind>(neutral).fill("neutral"),
    ...Array<ConsensusDotKind>(bearish).fill("bearish"),
  ];

  const tooltip = `Cross-desk consensus (${total} desks): ${bullish} Bullish · ${neutral} Neutral · ${bearish} Bearish — ${statusNote}`;

  return {
    bullish,
    neutral,
    bearish,
    total,
    dots,
    label,
    shortLabel,
    tooltip,
    tone,
  };
}

function consensusDotStyle(kind: ConsensusDotKind): CSSProperties {
  if (kind === "bullish") {
    return {
      backgroundColor: "var(--al-bullish)",
      boxShadow: "0 0 5px color-mix(in srgb, var(--al-bullish) 60%, transparent)",
    };
  }
  if (kind === "bearish") {
    return {
      backgroundColor: "var(--al-bearish)",
      boxShadow: "0 0 5px color-mix(in srgb, var(--al-bearish) 60%, transparent)",
    };
  }
  return {
    backgroundColor: "var(--al-amber-bold)",
    boxShadow: "0 0 5px color-mix(in srgb, var(--al-amber-bold) 50%, transparent)",
  };
}

function consensusPillStyle(tone: ConsensusTone): CSSProperties {
  if (tone === "split") {
    return {
      borderColor: "color-mix(in srgb, var(--al-amber-bold) 36%, var(--al-outline))",
      backgroundColor: "color-mix(in srgb, var(--al-amber-bg) 55%, var(--al-surface-elevated))",
      color: "var(--al-amber-fg)",
    };
  }
  if (tone === "bullish") {
    return {
      borderColor: "color-mix(in srgb, var(--al-bullish) 32%, var(--al-outline))",
      backgroundColor: "color-mix(in srgb, var(--al-green-bg) 50%, var(--al-surface-elevated))",
      color: "var(--al-green-fg)",
    };
  }
  if (tone === "bearish") {
    return {
      borderColor: "color-mix(in srgb, var(--al-bearish) 32%, var(--al-outline))",
      backgroundColor: "color-mix(in srgb, var(--al-red-bg) 50%, var(--al-surface-elevated))",
      color: "var(--al-red-fg)",
    };
  }
  if (tone === "neutral") {
    return {
      borderColor: "color-mix(in srgb, var(--al-amber-bold) 30%, var(--al-outline))",
      backgroundColor: "color-mix(in srgb, var(--al-amber-bg) 45%, var(--al-surface-elevated))",
      color: "var(--al-amber-fg)",
    };
  }
  return {
    borderColor: "var(--al-outline)",
    backgroundColor: "color-mix(in srgb, var(--al-surface-elevated) 85%, transparent)",
    color: "var(--al-on-surface-muted)",
  };
}

export function DeskConsensusStrip({
  deskSplit,
  compact = false,
}: {
  deskSplit?: DeskSplit;
  compact?: boolean;
}) {
  if (!deskSplit) return null;
  const summary = summarizeDeskSplit(deskSplit);
  if (!summary) return null;

  const visibleDots = summary.dots.slice(0, MAX_CONSENSUS_DOTS);
  const overflowCount = summary.dots.length - visibleDots.length;

  return (
    <span
      data-testid="desk-consensus-strip"
      title={summary.tooltip}
      aria-label={summary.tooltip}
      className={
        compact
          ? "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-none tabular-nums"
          : "inline-flex w-fit items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold leading-none tabular-nums"
      }
      style={consensusPillStyle(summary.tone)}
    >
      <span className="inline-flex shrink-0 items-center gap-1" aria-hidden="true">
        {visibleDots.map((kind, idx) => (
          <span
            key={`${kind}-${idx}`}
            className={compact ? "block size-1.5 rounded-full" : "block size-[7px] rounded-full"}
            style={consensusDotStyle(kind)}
          />
        ))}
        {overflowCount > 0 ? (
          <span className="font-mono text-[9px] opacity-80">+{overflowCount}</span>
        ) : null}
      </span>
      <span className="font-mono tracking-tight">
        {compact ? summary.shortLabel : summary.label}
      </span>
    </span>
  );
}

interface SignalCardProps {
  card: SignalCard;
  deskSplit?: DeskSplit;
  onQuickInspect?: (card: SignalCard) => void;
}

export function SignalCardItem({ card, deskSplit, onQuickInspect }: SignalCardProps) {
  const colorClass = SIGNAL_COLORS[card.signal] ?? SIGNAL_COLORS["NEUTRAL"];
  const accentClass = SIGNAL_ACCENT[card.signal] ?? SIGNAL_ACCENT["NEUTRAL"];
  const SignalIcon = SIGNAL_ICON[card.signal] ?? Minus;

  const evidencePct =
    card.confidence != null && Number.isFinite(card.confidence)
      ? Math.round(
          Math.max(
            0,
            Math.min(
              100,
              card.confidence <= 1
                ? card.confidence * 100
                : card.confidence <= 10
                  ? card.confidence * 10
                  : card.confidence,
            ),
          ),
        )
      : null;

  const sources = card.sources ?? [];
  const verifiedSourceCount = sources.filter((s) => s.verified !== false).length;
  const pageIndexSource = sources.find(
    (s) => typeof s.page_number === "number" && Number.isFinite(s.page_number),
  );
  const showHorizons = hasHorizonCall(card.horizons);
  const showProvenance = verifiedSourceCount > 0 || pageIndexSource != null;
  const hasCatalystOrRisk = Boolean(card.key_catalyst || card.key_risk);
  const showDeskSplit =
    deskSplit != null &&
    Math.max(0, Math.floor(deskSplit.bullish)) +
      Math.max(0, Math.floor(deskSplit.neutral)) +
      Math.max(0, Math.floor(deskSplit.bearish)) >=
      2;

  return (
    <Link href={`/signals/${card.id}`} className="block group focus-visible:outline-none">
      <Card className="al-card-interactive relative flex h-full flex-col overflow-hidden border border-border/80 bg-card/90 pt-0 group-focus-visible:ring-2 group-focus-visible:ring-[var(--al-gold)]/50">
        <div className={`h-1 w-full ${accentClass} transition-opacity group-hover:opacity-100`} aria-hidden />
        <CardHeader className="pb-2 pt-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <CardTitle className="font-mono text-lg font-extrabold tracking-tight">
                {card.ticker}
              </CardTitle>
              <ArrowUpRight
                className="size-3.5 -translate-x-0.5 opacity-0 transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100"
                style={{ color: "var(--al-gold)" }}
                aria-hidden
              />
            </div>
            <Badge variant="outline" className={`transition-colors ${colorClass}`}>
              <SignalIcon className="mr-1 size-3" aria-hidden />
              {card.signal}
            </Badge>
          </div>
          {(card.signal_type || showHorizons) && (
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              {card.signal_type ? (
                <span className="text-xs text-muted-foreground">
                  {SIGNAL_TYPE_LABELS[card.signal_type] ?? card.signal_type}
                </span>
              ) : (
                <span />
              )}
              {showHorizons ? <HorizonBadges horizons={card.horizons} /> : null}
            </div>
          )}
          {showDeskSplit ? (
            <div className="mt-1.5 flex items-center">
              <DeskConsensusStrip deskSplit={deskSplit} />
            </div>
          ) : null}
        </CardHeader>

        <CardContent className="flex-1 space-y-3">
          {card.one_line && (
            <p className="text-sm leading-relaxed">{stripCitationTags(card.one_line)}</p>
          )}

          {hasCatalystOrRisk && (
            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
              {card.key_catalyst && (
                <div className="rounded-lg border border-border/60 bg-muted/25 px-2.5 py-2">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <span
                      className="inline-block size-1.5 rounded-full"
                      style={{ backgroundColor: "var(--al-bullish)" }}
                      aria-hidden
                    />
                    Catalyst
                  </span>
                  <p className="mt-0.5 line-clamp-2">{stripCitationTags(card.key_catalyst)}</p>
                </div>
              )}
              {card.key_risk && (
                <div className="rounded-lg border border-border/60 bg-muted/25 px-2.5 py-2">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <span
                      className="inline-block size-1.5 rounded-full"
                      style={{ backgroundColor: "var(--al-bearish)" }}
                      aria-hidden
                    />
                    Risk
                  </span>
                  <p className="mt-0.5 line-clamp-2">{stripCitationTags(card.key_risk)}</p>
                </div>
              )}
            </div>
          )}

          {(card.supply_chain_impact && card.supply_chain_impact.length > 0) || showProvenance ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              {card.supply_chain_impact && card.supply_chain_impact.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {card.supply_chain_impact.slice(0, 3).map((s) => (
                    <Badge
                      key={s.ticker}
                      variant="outline"
                      className={`font-mono text-[11px] font-semibold ${supplyChainBadgeClass(s.direction)}`}
                    >
                      {s.direction} {s.ticker}
                    </Badge>
                  ))}
                </div>
              ) : (
                <span />
              )}

              {showProvenance ? (
                <div className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  {verifiedSourceCount > 0 ? (
                    <span
                      className="inline-flex items-center gap-1 font-medium"
                      title={`${verifiedSourceCount} verified ${verifiedSourceCount === 1 ? "source" : "sources"}`}
                    >
                      <ShieldCheck
                        className="size-3 shrink-0"
                        style={{ color: "var(--al-bullish)" }}
                        aria-hidden
                      />
                      <span className="tabular-nums">{verifiedSourceCount}</span>
                      <span>verified</span>
                    </span>
                  ) : null}
                  {pageIndexSource != null ? (
                    <span
                      title={
                        pageIndexSource.section_path
                          ? `PageIndex: ${pageIndexSource.section_path}`
                          : `PageIndex page ${pageIndexSource.page_number}`
                      }
                      className="inline-flex items-center gap-1 rounded border border-[var(--al-gold)]/35 bg-[var(--al-gold-container)]/65 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-[var(--al-gold)]"
                    >
                      <BookOpen className="size-2.5 shrink-0" aria-hidden />
                      p. {pageIndexSource.page_number}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </CardContent>

        <CardFooter className="mt-auto flex flex-col items-stretch gap-2 pt-0 text-xs text-muted-foreground">
          {/* Sleek 3px Evidence Strength Micro-Bar */}
          {evidencePct != null ? (
            <div
              role="progressbar"
              aria-label="Evidence strength"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={evidencePct}
              className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--al-bar-track)]"
            >
              <div
                className="al-bar-fill-smooth h-full rounded-full"
                style={{
                  width: `${evidencePct}%`,
                  backgroundColor: evidenceBarColor(evidencePct),
                }}
              />
            </div>
          ) : (
            <div className="h-px w-full bg-border/60" aria-hidden />
          )}

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {card.conviction_stated ? (
                <ConvictionPips
                  conviction={card.conviction}
                  stated={card.conviction_stated}
                  signal={card.signal}
                  size="sm"
                  showLabel={false}
                />
              ) : (
                <span className="text-xs italic text-muted-foreground">
                  Conviction not stated
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 tabular-nums">
              {evidencePct != null && (
                <span className="font-medium text-foreground/85">{evidencePct}% evidence</span>
              )}
              <span>{formatDateTime(card.created_at)}</span>
            </div>
          </div>

          {onQuickInspect ? (
            <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2">
              <span className="font-mono text-[11px] text-muted-foreground">
                #{card.id}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onQuickInspect(card);
                }}
                aria-label={`Quick inspect ${card.ticker} signal #${card.id}`}
                title={`Quick inspect ${card.ticker} signal #${card.id}`}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--al-on-surface)] transition-all duration-150 hover:border-[var(--al-gold)]/55 hover:bg-[var(--al-gold-container)]/55 hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50"
              >
                <Eye className="size-3 shrink-0" aria-hidden="true" />
                <span>Quick Inspect</span>
              </button>
            </div>
          ) : null}
        </CardFooter>
      </Card>
    </Link>
  );
}
