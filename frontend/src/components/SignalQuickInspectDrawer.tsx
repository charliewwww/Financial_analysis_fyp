"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  MessageSquareText,
  NotebookPen,
  RefreshCw,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";

import * as api from "@/lib/api";
import { openEvidenceChat } from "@/lib/chat-events";
import { sanitizeThesisPreview, stripCitationTags } from "@/lib/citations";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import { playDeskSound } from "@/lib/desk-audio";
import { extractThesis } from "@/lib/parse-analysis";
import {
  normalizePinnedTicker,
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import { extractPriceLevels } from "@/lib/price-levels";
import {
  buildSignalTearSheetMarkdown,
  copyTextToClipboard,
} from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import {
  BuyRealityCheckModal,
  type BuyCheckConsensusSignal,
} from "@/components/BuyRealityCheckModal";
import { isSafeHttpCitationUrl } from "@/components/CitationDrawer";
import { hasHorizonCall, HorizonBadges, stanceLabel } from "@/components/HorizonCalls";
import { CatalystRiskBalance, ConvictionPips } from "@/components/IntuitionSignals";
import { TickerLogo } from "@/components/TickerLogo";
import { Pill, ThesisBanner, type PillVariant } from "@/components/primitives";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { HorizonMap, Signal, SignalCard } from "@/types/api";

export interface SignalQuickInspectOutcomeContext {
  label: string;
  variant: "green" | "red" | "gray";
  returnPct?: number | null;
  benchmarkTicker?: string | null;
  excessPct?: number | null;
}

export interface SignalQuickInspectDrawerProps {
  cardId: number | null;
  onClose: () => void;
  outcomeContext?: SignalQuickInspectOutcomeContext | null;
}

interface QuickInspectCitation {
  key: string;
  title: string;
  domain: string;
  url: string | null;
  pageNumber: number | null;
  sectionPath: string | null;
  quote: string | null;
}

const SIGNAL_VARIANT: Record<Signal, PillVariant> = {
  BULLISH: "green",
  BEARISH: "red",
  NEUTRAL: "gray",
};

const HORIZON_ORDER: Array<{
  key: keyof HorizonMap;
  code: string;
  windowLabel: string;
}> = [
  { key: "short", code: "S", windowLabel: "5d" },
  { key: "medium", code: "M", windowLabel: "1–3m" },
  { key: "long", code: "L", windowLabel: "6–12m" },
];

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

function asText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * Canonicalizes US & HKEX tickers for cross-store matching (HKT daily reviewed triage):
 * trims, uppercases, removes internal whitespace, and zero-pads 1–4 digit HKEX numeric
 * codes to 4 digits with `.HK` (e.g. `700`, `700.HK`, `00700.HK` -> `0700.HK`;
 * 5-digit HKEX codes such as `12345.HK` remain 5 digits).
 */
export function canonicalizeInspectTicker(raw: string): string {
  const normalized = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!normalized) return "";
  const hkNumericMatch = /^(\d{1,5})(?:\.HK)?$/.exec(normalized);
  if (hkNumericMatch) {
    const num = Number.parseInt(hkNumericMatch[1], 10);
    if (Number.isFinite(num) && num > 0 && num <= 99999) {
      const padded = num > 9999 ? String(num) : String(num).padStart(4, "0");
      return `${padded}.HK`;
    }
  }
  return normalized;
}

function truncateToNoteLimit(
  raw: string,
  maxLength = TICKER_NOTE_MAX_LENGTH,
): string {
  const collapsed = collapseWhitespace(raw);
  if (collapsed.length <= maxLength) return collapsed;
  const budget = Math.max(1, maxLength - 1);
  return `${collapsed.slice(0, budget).trimEnd()}…`;
}

function extractSubstantiveAnalysisLines(
  md: string | null | undefined,
): string[] {
  if (!md) return [];
  const candidates: string[] = [];
  const thesisBlock = md.match(/##\s*THESIS\s*\n+([\s\S]+?)(?:\n##|$)/i)?.[1];
  if (thesisBlock) {
    for (const line of thesisBlock.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed) candidates.push(trimmed);
    }
  }
  for (const line of md.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || /^#{1,6}\s/.test(trimmed)) continue;
    candidates.push(trimmed);
    if (candidates.length >= 12) break;
  }
  return candidates;
}

function stripStrayLeadingAsterisks(raw: string): string {
  return raw.replace(/^\*+(?=[A-Za-z0-9\u4e00-\u9fff][^*\n]*[:=])/, "");
}

function resolveSignalCardThesis(
  card: Pick<SignalCard, "analysis_text" | "one_line" | "key_catalyst">,
): string {
  const extracted = stripStrayLeadingAsterisks(
    extractThesis(card.analysis_text ?? ""),
  );
  return sanitizeThesisPreview(
    extracted,
    card.one_line,
    ...extractSubstantiveAnalysisLines(card.analysis_text),
    card.key_catalyst,
  );
}

/**
 * Pure helper generating a crisp single-line private ticker note from a SignalCard
 * capped strictly at `TICKER_NOTE_MAX_LENGTH` (200 chars), cleanly truncated with `…`.
 */
export function buildSignalInspectNoteSummary(
  card: Pick<
    SignalCard,
    | "signal"
    | "conviction"
    | "conviction_stated"
    | "analysis_text"
    | "one_line"
    | "key_catalyst"
  >,
  outcomeContext?: SignalQuickInspectOutcomeContext | null,
): string {
  const parts: string[] = ["Signal"];
  const signalLabel = asText(card.signal).toUpperCase();
  if (signalLabel) parts.push(signalLabel);
  if (
    card.conviction_stated !== false &&
    typeof card.conviction === "number" &&
    Number.isFinite(card.conviction)
  ) {
    parts.push(`${Math.max(0, Math.min(5, Math.round(card.conviction)))}/5`);
  }
  if (outcomeContext) {
    parts.push(formatOutcomeBadge(outcomeContext));
  }

  const prefix = `[${parts.join(" · ")}]`;
  const cleanBody = resolveSignalCardThesis(card);
  const full = cleanBody ? `${prefix} ${cleanBody}` : prefix;
  return truncateToNoteLimit(full, TICKER_NOTE_MAX_LENGTH);
}

const UNSAFE_URI_SCHEME_RE = /^(?:javascript|data|vbscript|file|blob):/i;

function sanitizeCitationDomain(value: unknown): string {
  const trimmed = asText(value);
  if (!trimmed || UNSAFE_URI_SCHEME_RE.test(trimmed)) return "";
  return trimmed;
}

function normalizeEvidencePct(confidence: number | null | undefined): number | null {
  if (typeof confidence !== "number" || !Number.isFinite(confidence)) return null;
  if (confidence <= 1) return Math.round(Math.max(0, confidence) * 100);
  if (confidence <= 10) return Math.round(Math.max(0, confidence) * 10);
  return Math.round(Math.max(0, Math.min(100, confidence)));
}

function formatSignedPct(value: number, digits = 2): string {
  const rounded = Number(value.toFixed(digits));
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toFixed(digits)}%`;
}

function formatOutcomeBadge(ctx: SignalQuickInspectOutcomeContext): string {
  const base = ctx.label.trim().toUpperCase() || "PENDING";
  if (typeof ctx.returnPct === "number" && Number.isFinite(ctx.returnPct)) {
    return `${base} ${formatSignedPct(ctx.returnPct, 2)}`;
  }
  return base;
}

function formatSignalDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function horizonStanceVariant(stance: string | undefined): PillVariant {
  if (stance === "BUY") return "green";
  if (stance === "AVOID" || stance === "SELL") return "red";
  return "gray";
}

function resolveOutcomeVariant(ctx: SignalQuickInspectOutcomeContext): PillVariant {
  const normalized = ctx.label.trim().toUpperCase();
  if (normalized === "PENDING") return "gray";
  return ctx.variant;
}

function resolveBuyCheckConsensusSignal(
  signal: Signal | null | undefined,
): BuyCheckConsensusSignal {
  if (signal === "BULLISH" || signal === "BEARISH" || signal === "NEUTRAL") {
    return signal;
  }
  return "NEUTRAL";
}

function extractTopCitations(card: SignalCard, limit = 3): QuickInspectCitation[] {
  const items: QuickInspectCitation[] = [];
  const seen = new Set<string>();

  for (const [idx, src] of (card.sources ?? []).entries()) {
    const domain = sanitizeCitationDomain(src.domain);
    const title = asText(src.title) || domain || `Source ${idx + 1}`;
    const urlRaw = asText(src.url);
    const dedupeKey = `${asText(src.id)}|${urlRaw}|${title}`.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const quoteRaw = asText(src.quote) || asText(src.summary);
    items.push({
      key: `src-${idx}-${dedupeKey}`,
      title,
      domain,
      url: isSafeHttpCitationUrl(urlRaw) ? urlRaw : null,
      pageNumber:
        typeof src.page_number === "number" && Number.isFinite(src.page_number)
          ? Math.trunc(src.page_number)
          : null,
      sectionPath: asText(src.section_path) || null,
      quote: quoteRaw ? collapseWhitespace(stripCitationTags(quoteRaw)) : null,
    });
    if (items.length >= limit) return items;
  }

  for (const [idx, art] of (card.article_evidence ?? []).entries()) {
    const urlRaw = asText(art.link) || asText(art.url);
    const domain =
      sanitizeCitationDomain(art.source) || sanitizeCitationDomain(art.domain);
    const title = asText(art.title) || domain || `Article ${idx + 1}`;
    const dedupeKey = `|${urlRaw}|${title}`.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const quoteRaw = asText(art.condensed_summary) || asText(art.raw_summary);
    items.push({
      key: `art-${idx}-${dedupeKey}`,
      title,
      domain,
      url: isSafeHttpCitationUrl(urlRaw) ? urlRaw : null,
      pageNumber: null,
      sectionPath: null,
      quote: quoteRaw ? collapseWhitespace(stripCitationTags(quoteRaw)) : null,
    });
    if (items.length >= limit) return items;
  }

  return items;
}

export function SignalQuickInspectDrawer({
  cardId,
  onClose,
  outcomeContext = null,
}: SignalQuickInspectDrawerProps) {
  const isClient = useIsClient();
  const open = cardId != null;
  const pinnedTickers = usePinnedTickers();
  const { reviewedTickers, toggleReviewed } = useCommuteReviewed();
  const [copiedCardId, setCopiedCardId] = React.useState<number | null>(null);
  const [savedNoteCardId, setSavedNoteCardId] = React.useState<number | null>(
    null,
  );
  const [buyCheckCardId, setBuyCheckCardId] = React.useState<number | null>(
    null,
  );
  const [prevCardId, setPrevCardId] = React.useState<number | null>(cardId);
  if (prevCardId !== cardId) {
    setPrevCardId(cardId);
    if (buyCheckCardId !== null) {
      setBuyCheckCardId(null);
    }
  }
  const copyTimerRef = React.useRef<number | null>(null);
  const saveNoteTimerRef = React.useRef<number | null>(null);
  const mountedRef = React.useRef(true);

  const handleClose = React.useCallback(() => {
    setBuyCheckCardId(null);
    onClose();
  }, [onClose]);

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

  const query = useQuery({
    queryKey: ["signal-card", cardId],
    queryFn: () => {
      if (typeof api.fetchSignalCard !== "function") {
        return Promise.reject(new Error("Signal lookup is unavailable."));
      }
      return api.fetchSignalCard(cardId as number);
    },
    enabled: open,
    staleTime: 60_000,
    retry: false,
  });

  const card = query.data ?? null;

  const normalizedCardTicker =
    card?.ticker?.trim().toUpperCase().replace(/\s+/g, "") ?? "";
  const canonicalCardTicker = React.useMemo(
    () => canonicalizeInspectTicker(normalizedCardTicker),
    [normalizedCardTicker],
  );

  const matchingReviewedKeys = React.useMemo(() => {
    if (!canonicalCardTicker) return [] as string[];
    const matches: string[] = [];
    for (const raw of reviewedTickers) {
      if (canonicalizeInspectTicker(raw) === canonicalCardTicker) {
        matches.push(raw);
      }
    }
    return matches;
  }, [reviewedTickers, canonicalCardTicker]);

  const isReviewedToday = matchingReviewedKeys.length > 0;

  const extractedLevels = React.useMemo(
    () => (card ? extractPriceLevels(card) : null),
    [card],
  );

  const hasBuyCheckSpot =
    card != null &&
    extractedLevels?.spotPrice != null &&
    Number.isFinite(extractedLevels.spotPrice) &&
    extractedLevels.spotPrice > 0;

  const isBuyCheckOpen = Boolean(
    open &&
      card != null &&
      buyCheckCardId != null &&
      buyCheckCardId === card.id &&
      hasBuyCheckSpot,
  );

  // Lock body scroll independently of nested BuyRealityCheckModal so closing it never leaks scroll lock.
  React.useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  // Listen for Escape while open, pausing whenever BuyRealityCheckModal is layered on top.
  React.useEffect(() => {
    if (!open || isBuyCheckOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        handleClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, isBuyCheckOpen, handleClose]);

  const cleanThesis = React.useMemo(() => {
    if (!card) return "";
    return resolveSignalCardThesis(card);
  }, [card]);

  const topCitations = React.useMemo(
    () => (card ? extractTopCitations(card, 3) : []),
    [card],
  );

  const horizonRows = React.useMemo(() => {
    if (!card || !hasHorizonCall(card.horizons)) return [];
    return HORIZON_ORDER.flatMap((entry) => {
      const call = card.horizons?.[entry.key];
      if (!call?.stance) return [];
      const why = stripCitationTags(call.why);
      const invalidation = stripCitationTags(call.invalidated_if);
      return [
        {
          ...entry,
          call,
          summary: why || (invalidation ? `Invalidated if ${invalidation}` : ""),
        },
      ];
    });
  }, [card]);

  if (!open || !isClient) return null;

  const evidencePct = card ? normalizeEvidencePct(card.confidence) : null;
  const isCopied = Boolean(card && copiedCardId === card.id);
  const isSavedNote = Boolean(card && savedNoteCardId === card.id);
  const isPinned =
    Boolean(normalizedCardTicker) &&
    pinnedTickers.includes(normalizePinnedTicker(normalizedCardTicker));
  const outcomeBadgeText = outcomeContext ? formatOutcomeBadge(outcomeContext) : null;
  const hasExcessPct =
    outcomeContext != null &&
    typeof outcomeContext.excessPct === "number" &&
    Number.isFinite(outcomeContext.excessPct);
  const signalDate = card ? formatSignalDate(card.created_at) : "";
  const citedSourcesCount = Array.isArray(card?.sources) ? card.sources.length : 0;

  async function handleCopyBrief() {
    if (!card) return;
    const markdown = buildSignalTearSheetMarkdown(card);
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !mountedRef.current) return;
    playDeskSound("tick");
    const targetId = card.id;
    setCopiedCardId(targetId);
    if (copyTimerRef.current != null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedCardId((current) => (current === targetId ? null : current));
      }
      copyTimerRef.current = null;
    }, 1800);
  }

  function handleSaveToNote() {
    if (!card || !normalizedCardTicker) return;
    const noteSummary = buildSignalInspectNoteSummary(card, outcomeContext);
    const saved = saveTickerNote(normalizedCardTicker, noteSummary);
    if (!saved) return;
    playDeskSound("complete");
    const targetId = card.id;
    setSavedNoteCardId(targetId);
    if (saveNoteTimerRef.current != null) {
      window.clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedNoteCardId((current) => (current === targetId ? null : current));
      }
      saveNoteTimerRef.current = null;
    }, 1800);
  }

  function handleTogglePin() {
    if (!card || !normalizedCardTicker) return;
    togglePinnedTicker(normalizedCardTicker);
    playDeskSound("tick");
  }

  function handleToggleReviewed() {
    if (!card || !normalizedCardTicker) return;
    if (isReviewedToday) {
      for (const key of matchingReviewedKeys) {
        toggleReviewed(key);
      }
      playDeskSound("tick");
      return;
    }
    toggleReviewed(canonicalCardTicker || normalizedCardTicker);
    playDeskSound("complete");
  }

  function handleOpenBuyCheck() {
    if (!card || !hasBuyCheckSpot) return;
    playDeskSound("tick");
    setBuyCheckCardId(card.id);
  }

  function handleAskChat() {
    if (!card) return;
    openEvidenceChat({ ticker: card.ticker, cardId: card.id });
  }

  return (
    <>
      {createPortal(
        <div
          data-testid="signal-quick-inspect-backdrop"
          className="fixed inset-0 z-50 flex justify-end bg-black/45 dark:bg-black/65 print:hidden"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isBuyCheckOpen) {
              handleClose();
            }
          }}
        >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Signal quick inspect"
        data-testid="signal-quick-inspect-drawer"
        className={cn(
          "relative flex h-full w-full max-w-full flex-col overflow-x-hidden rounded-none border-l border-[var(--al-outline)]",
          "bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] shadow-[var(--al-shadow-premium)]",
          "sm:max-w-lg sm:rounded-l-2xl",
        )}
      >
        {/* Top warm-gold hairline */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px]"
          style={{
            background:
              "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
          }}
        />

        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--al-outline)] px-4 pb-3.5 pt-4 sm:px-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="al-eyebrow">Quick Inspect</span>
              <span
                className="font-mono text-[11px] font-semibold tabular-nums"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                Signal #{cardId}
              </span>
              {citedSourcesCount > 0 ? (
                <span
                  data-testid="quick-inspect-sources-pill"
                  className="inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:bg-[#1e293b] dark:text-slate-200"
                >
                  <FileText className="size-3 shrink-0" aria-hidden="true" />
                  <span>
                    {citedSourcesCount}{" "}
                    {citedSourcesCount === 1 ? "source" : "sources"}
                  </span>
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 flex min-w-0 items-center gap-2">
              {card && normalizedCardTicker ? (
                <TickerLogo ticker={card.ticker} size="sm" decorative />
              ) : null}
              <h2 className="min-w-0 truncate font-heading text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
                {card ? `${card.ticker} Pre-Close Thesis & Outcome` : "Inspecting Signal Memo"}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close signal quick inspect"
            className={cn(
              "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border",
              "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
              "transition-all duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
              "active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
            )}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-w-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden px-4 py-4 sm:px-5">
          {query.isLoading ? (
            <div className="space-y-4" aria-busy="true" data-testid="quick-inspect-skeleton">
              <div className="space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-7 w-24 rounded-lg" />
                  <Skeleton className="h-6 w-28 rounded-full" />
                </div>
                <div className="flex items-center gap-3">
                  <Skeleton className="h-4 w-32 rounded-full" />
                  <Skeleton className="h-4 w-24 rounded-full" />
                </div>
              </div>
              <Skeleton className="h-24 w-full rounded-xl" />
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-24 w-full rounded-xl" />
              </div>
              <Skeleton className="h-32 w-full rounded-xl" />
            </div>
          ) : query.isError || !card ? (
            <div
              role="alert"
              data-testid="quick-inspect-error"
              className="space-y-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4"
            >
              <div className="text-sm font-semibold text-[var(--al-on-surface)]">
                Could not load Signal #{cardId}
              </div>
              <p
                className="text-xs leading-relaxed"
                style={{ color: "var(--al-on-surface-muted)" }}
              >
                {query.error instanceof Error
                  ? query.error.message
                  : "The memo details could not be retrieved right now. You can retry or open the full memo page directly."}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void query.refetch()}
                  className="al-chip-btn"
                >
                  <RefreshCw className="size-3" aria-hidden="true" />
                  Retry
                </button>
                <Link
                  href={`/signals/${cardId}`}
                  onClick={handleClose}
                  className="al-gold-gradient inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold"
                >
                  Open Full Memo →
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Identity, Signal, Realized Outcome, Conviction & Evidence */}
              <section
                aria-label="Signal summary and outcome"
                className="min-w-0 space-y-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5 sm:p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="font-mono text-xl font-extrabold tracking-tight text-[var(--al-on-surface)]">
                      {card.ticker}
                    </span>
                    <Pill variant={SIGNAL_VARIANT[card.signal] ?? "gray"} className="uppercase">
                      {card.signal}
                    </Pill>
                  </div>

                  {outcomeContext && outcomeBadgeText ? (
                    <div
                      data-testid="quick-inspect-outcome-ribbon"
                      className="flex flex-wrap items-center gap-1.5"
                    >
                      <Pill
                        variant={resolveOutcomeVariant(outcomeContext)}
                        className="normal-case font-mono tracking-wide"
                      >
                        {outcomeBadgeText}
                      </Pill>
                      {hasExcessPct ? (
                        <span
                          className="rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums"
                          style={{
                            borderColor: "var(--al-outline)",
                            backgroundColor: "var(--al-surface-elevated)",
                            color: "var(--al-on-surface-muted)",
                          }}
                        >
                          vs {outcomeContext.benchmarkTicker || "SPY"}{" "}
                          {formatSignedPct(outcomeContext.excessPct as number, 2)}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t pt-2.5"
                  style={{ borderColor: "var(--al-outline)" }}
                >
                  <ConvictionPips
                    conviction={card.conviction}
                    stated={card.conviction_stated}
                    signal={card.signal}
                    size="sm"
                  />

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {evidencePct != null ? (
                      <span
                        data-testid="quick-inspect-evidence-score"
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[var(--al-on-surface)]"
                      >
                        Evidence {evidencePct}%
                      </span>
                    ) : null}
                    {signalDate ? (
                      <span
                        className="text-[11px] tabular-nums"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        {signalDate}
                      </span>
                    ) : null}
                  </div>
                </div>
              </section>

              {/* Executive Thesis Banner */}
              <ThesisBanner
                label="Executive Thesis"
                className="min-w-0 max-w-full px-4 py-3.5"
              >
                <p className="break-words text-sm font-semibold leading-6 text-[var(--al-on-surface)] sm:text-[15px]">
                  {cleanThesis || "No executive thesis recorded on this signal card."}
                </p>
              </ThesisBanner>

              {/* Catalyst vs Invalidation Risk */}
              <CatalystRiskBalance
                catalyst={card.key_catalyst}
                risk={card.key_risk}
                compact
              />

              {/* 3-Horizon Trajectory */}
              {horizonRows.length > 0 ? (
                <section
                  aria-label="Multi-horizon stances"
                  className="min-w-0 space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="al-eyebrow">3-Horizon Trajectory</span>
                    <HorizonBadges horizons={card.horizons} />
                  </div>
                  <div className="space-y-2">
                    {horizonRows.map((entry) => (
                      <div
                        key={entry.key}
                        className="min-w-0 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 py-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="font-mono font-bold text-[var(--al-on-surface)]">
                              {entry.code}
                            </span>
                            <span style={{ color: "var(--al-on-surface-muted)" }}>
                              {entry.call.window || entry.windowLabel}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Pill
                              variant={horizonStanceVariant(entry.call.stance)}
                              className="normal-case"
                            >
                              {stanceLabel(entry.call.stance)}
                            </Pill>
                            {typeof entry.call.conviction === "number" &&
                            Number.isFinite(entry.call.conviction) ? (
                              <span
                                className="font-mono text-[11px] font-semibold tabular-nums"
                                style={{ color: "var(--al-on-surface-muted)" }}
                              >
                                {Math.round(entry.call.conviction)}/5
                              </span>
                            ) : null}
                          </div>
                        </div>
                        {entry.summary ? (
                          <p
                            className="mt-1 line-clamp-2 break-words text-xs leading-relaxed"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            {entry.summary}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Top 3 Grounded Citations */}
              <section
                aria-label="Grounded citations"
                className="min-w-0 space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <BookOpen
                      className="size-3.5 shrink-0"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden="true"
                    />
                    <span className="al-eyebrow">Grounded Citations</span>
                  </div>
                  <span
                    className="font-mono text-[11px] tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {topCitations.length > 0
                      ? `Top ${topCitations.length} of ${(card.sources?.length || card.article_evidence?.length || topCitations.length)}`
                      : "0 attached"}
                  </span>
                </div>

                {topCitations.length === 0 ? (
                  <p
                    className="text-xs italic leading-relaxed"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    No grounded citations attached to this signal card.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {topCitations.map((citation, idx) => (
                      <li
                        key={citation.key}
                        className="min-w-0 space-y-1.5 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <FileText
                                className="size-3 shrink-0"
                                style={{ color: "var(--al-gold)" }}
                                aria-hidden="true"
                              />
                              {citation.url && isSafeHttpCitationUrl(citation.url) ? (
                                <a
                                  href={citation.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-w-0 items-center gap-1 text-xs font-semibold text-[var(--al-on-surface)] hover:text-[var(--al-gold)] hover:underline"
                                >
                                  <span className="truncate">{citation.title}</span>
                                  <ExternalLink className="size-3 shrink-0 opacity-70" aria-hidden="true" />
                                </a>
                              ) : (
                                <span className="truncate text-xs font-semibold text-[var(--al-on-surface)]">
                                  {citation.title}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span
                                className="font-mono font-semibold"
                                style={{ color: "var(--al-on-surface-muted)" }}
                              >
                                [{idx + 1}]
                              </span>
                              {citation.domain ? (
                                <span
                                  className="truncate"
                                  style={{ color: "var(--al-on-surface-muted)" }}
                                >
                                  {citation.domain}
                                </span>
                              ) : null}
                              {citation.sectionPath ? (
                                <span
                                  className="max-w-full truncate rounded border px-1.5 py-0.5 font-mono"
                                  style={{
                                    borderColor: "var(--al-outline)",
                                    color: "var(--al-on-surface-muted)",
                                  }}
                                >
                                  {citation.sectionPath}
                                </span>
                              ) : null}
                            </div>
                          </div>

                          {citation.pageNumber != null ? (
                            <span
                              data-testid="quick-inspect-citation-page"
                              className="shrink-0 rounded-md border border-[var(--al-gold)] bg-[#fef9eb] px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            >
                              p. {citation.pageNumber}
                            </span>
                          ) : null}
                        </div>

                        {citation.quote ? (
                          <blockquote
                            data-testid="quick-inspect-citation-quote"
                            className="line-clamp-3 break-words border-l-2 border-[var(--al-gold)] pl-2.5 text-xs italic leading-relaxed text-[var(--al-on-surface-muted)]"
                          >
                            &ldquo;{citation.quote}&rdquo;
                          </blockquote>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>

        {/* Sticky Action Footer */}
        <div
          data-testid="signal-quick-inspect-footer"
          className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-4 py-3 sm:px-5 print:hidden"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="signal-inspect-copy-btn"
              data-copied={isCopied ? "true" : "false"}
              onClick={() => void handleCopyBrief()}
              disabled={!card}
              className={cn(
                "al-chip-btn min-w-0 max-w-full shrink-0 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50",
                isCopied &&
                  "border-emerald-300 bg-emerald-50 text-emerald-800 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300 dark:hover:border-emerald-700 dark:hover:bg-[#0d241b] dark:hover:text-emerald-300",
              )}
            >
              {isCopied ? (
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{isCopied ? "Copied" : "Copy Brief"}</span>
            </button>

            <button
              type="button"
              data-testid="signal-inspect-save-note-btn"
              data-saved={isSavedNote ? "true" : "false"}
              onClick={handleSaveToNote}
              disabled={!card || !normalizedCardTicker}
              className={cn(
                "al-chip-btn min-w-0 max-w-full shrink-0 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50",
                isSavedNote &&
                  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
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
              <span>{isSavedNote ? "Saved" : "Save to Note"}</span>
            </button>

            <button
              type="button"
              data-testid="signal-inspect-reviewed-btn"
              aria-pressed={isReviewedToday}
              data-reviewed={isReviewedToday ? "true" : "false"}
              onClick={handleToggleReviewed}
              disabled={!card || !normalizedCardTicker}
              title={
                isReviewedToday
                  ? `${normalizedCardTicker} marked reviewed today (HKT) — click to unmark`
                  : normalizedCardTicker
                    ? `Mark ${normalizedCardTicker} reviewed in today's HKT triage`
                    : "Mark reviewed"
              }
              className={cn(
                "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50",
                isReviewedToday
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:border-emerald-400 hover:bg-emerald-100 focus-visible:ring-emerald-500 dark:border-emerald-700 dark:bg-[#0f2922] dark:text-emerald-200 dark:hover:border-emerald-600 dark:hover:bg-[#14352c]"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:ring-[var(--al-gold)]",
              )}
            >
              {isReviewedToday ? (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Reviewed</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Mark Reviewed</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="signal-inspect-pin-btn"
              aria-pressed={isPinned}
              data-pinned={isPinned ? "true" : "false"}
              onClick={handleTogglePin}
              disabled={!card || !normalizedCardTicker}
              className={cn(
                "al-chip-btn min-w-0 max-w-full shrink-0 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50",
                isPinned &&
                  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
              )}
            >
              {isPinned ? (
                <Star className="size-3.5 shrink-0 fill-current" aria-hidden="true" />
              ) : (
                <Star
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
              )}
              <span>{isPinned ? "Pinned" : "Pin"}</span>
            </button>

            {hasBuyCheckSpot ? (
              <button
                type="button"
                data-testid="signal-inspect-buy-check-btn"
                onClick={handleOpenBuyCheck}
                className={cn(
                  "al-chip-btn min-w-0 max-w-full shrink-0 whitespace-nowrap",
                  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:border-[var(--al-gold)] hover:bg-[#fdf2d4] hover:text-[#7c5a00]",
                  "dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910] dark:hover:text-[#f5d57a]",
                )}
              >
                <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Buy Check</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleAskChat}
              disabled={!card}
              className="al-chip-btn max-w-full whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
            >
              <MessageSquareText
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Ask Chat</span>
            </button>
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {card && normalizedCardTicker ? (
              <Link
                href={`/tickers?ticker=${encodeURIComponent(normalizedCardTicker)}`}
                data-testid="signal-inspect-open-desk-link"
                onClick={() => {
                  playDeskSound("tick");
                  handleClose();
                }}
                title={`Open ${normalizedCardTicker} Decision Desk`}
                className={cn(
                  "inline-flex min-w-0 max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold",
                  "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface)]",
                  "transition-[border-color,background-color,color,transform] duration-150 hover:border-[var(--al-gold)] hover:text-[var(--al-gold)]",
                  "active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                )}
              >
                Open Desk →
              </Link>
            ) : null}

            <Link
              href={`/signals/${card?.id ?? cardId}`}
              onClick={handleClose}
              className="al-gold-gradient inline-flex max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold"
            >
              Open Full Memo →
            </Link>
          </div>
        </div>
      </aside>
    </div>,
        document.body,
      )}
      {card && extractedLevels && hasBuyCheckSpot ? (
        <BuyRealityCheckModal
          open={isBuyCheckOpen}
          onClose={() => setBuyCheckCardId(null)}
          ticker={card.ticker}
          spot={extractedLevels.spotPrice}
          sma20={extractedLevels.sma20}
          sma50={extractedLevels.sma50}
          stop={extractedLevels.supportPrice ?? extractedLevels.invalidationPrice}
          target={extractedLevels.resistancePrice}
          consensusSignal={resolveBuyCheckConsensusSignal(card.signal)}
          evidencePct={evidencePct}
          daysToEarnings={null}
        />
      ) : null}
    </>
  );
}
