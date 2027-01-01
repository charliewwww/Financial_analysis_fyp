"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Copy,
  Gavel,
  Layers,
  MessageSquareText,
  NotebookPen,
  RefreshCw,
  Scale,
  ShieldAlert,
  Star,
  X,
} from "lucide-react";

import * as api from "@/lib/api";
import { openEvidenceChat } from "@/lib/chat-events";
import { sanitizeThesisPreview, stripCitationTags } from "@/lib/citations";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import { playDeskSound } from "@/lib/desk-audio";
import {
  normalizePinnedTicker,
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  normalizePortfolioTicker,
  usePortfolioState,
  type PortfolioHolding,
} from "@/lib/portfolio-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import {
  hasHorizonCall,
  HorizonBadges,
  stanceLabel,
} from "@/components/HorizonCalls";
import { ConvictionPips } from "@/components/IntuitionSignals";
import { Pill, ThesisBanner, type PillVariant } from "@/components/primitives";
import { RiskOverlayGatePill } from "@/components/BacktestProofStrip";
import { TickerLogo } from "@/components/TickerLogo";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ChiefVerdict, HorizonMap } from "@/types/api";

export interface HouseVerdictOutcomeContext {
  label: string;
  variant: "green" | "red" | "gray";
  action?: string | null;
  conviction?: number | null;
  returnPct?: number | null;
  benchmarkTicker?: string | null;
  excessPct?: number | null;
  createdAt?: string | null;
}

export interface HouseVerdictInspectDrawerProps {
  ticker: string | null;
  verdictId?: number | null;
  onClose: () => void;
  outcomeContext?: HouseVerdictOutcomeContext | null;
}

interface AnalystSnapshotItem {
  agent_id?: number | null;
  agent_name?: string | null;
  name?: string | null;
  signal?: string | null;
  stance?: string | null;
  conviction?: number | string | null;
  one_line?: string | null;
  key_catalyst?: string | null;
}

export type ChiefVerdictWithSnapshot = ChiefVerdict & {
  analyst_snapshot?: AnalystSnapshotItem[] | null;
  analyst_views?: AnalystSnapshotItem[] | null;
  risk_overlay?: api.ChiefVerdictRiskOverlay | null;
};

interface NormalizedAnalystVote {
  key: string;
  name: string;
  stance: string;
  conviction: number | null;
  oneLine: string;
}

interface NormalizedHorizonRow {
  key: keyof HorizonMap;
  code: string;
  windowLabel: string;
  call: NonNullable<HorizonMap[keyof HorizonMap]>;
  summary: string;
}

const TICKER_COMPANY_LABELS: Record<string, string> = {
  // US core equities
  NVDA: "NVIDIA",
  MSFT: "Microsoft",
  LLY: "Eli Lilly",
  AAPL: "Apple",
  TSLA: "Tesla",
  AMZN: "Amazon",
  GOOGL: "Alphabet",
  META: "Meta",
  AMD: "AMD",
  TSM: "TSMC",
  AVGO: "Broadcom",
  SMCI: "Super Micro",
  CEG: "Constellation Energy",
  VST: "Vistra",
  ANET: "Arista Networks",
  COHR: "Coherent",
  LITE: "Lumentum",
  CIEN: "Ciena",
  RKLB: "Rocket Lab",
  ASTS: "AST SpaceMobile",
  LMT: "Lockheed Martin",
  NOC: "Northrop Grumman",
  BA: "Boeing",
  // HKEX bilingual labels
  "0700.HK": "Tencent 騰訊",
  "9988.HK": "Alibaba 阿里巴巴",
  "1299.HK": "AIA 友邦",
  "0005.HK": "HSBC 滙豐",
  "3690.HK": "Meituan 美團",
  "1810.HK": "Xiaomi 小米",
  "9618.HK": "JD.com 京東",
  "0981.HK": "SMIC 中芯國際",
  "1211.HK": "BYD 比亞迪",
  "9888.HK": "Baidu 百度",
  "0388.HK": "HKEX 港交所",
  "0941.HK": "China Mobile 中移動",
  "2318.HK": "Ping An 中國平安",
  "9999.HK": "NetEase 網易",
  "2020.HK": "ANTA 安踏",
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
export function canonicalizeHouseVerdictTicker(raw: string): string {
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

function normalizeAnalystVotes(
  verdict: ChiefVerdictWithSnapshot | null,
): NormalizedAnalystVote[] {
  if (!verdict) return [];
  const list: AnalystSnapshotItem[] =
    Array.isArray(verdict.analyst_snapshot) && verdict.analyst_snapshot.length > 0
      ? verdict.analyst_snapshot
      : Array.isArray(verdict.analysts) && verdict.analysts.length > 0
        ? verdict.analysts
        : Array.isArray(verdict.analyst_views)
          ? verdict.analyst_views
          : [];

  return list.map((item, idx) => {
    const name = asText(item.agent_name) || asText(item.name) || `Desk ${idx + 1}`;
    const stance = (asText(item.signal) || asText(item.stance) || "NEUTRAL").toUpperCase();
    const parsedConviction =
      typeof item.conviction === "number"
        ? item.conviction
        : typeof item.conviction === "string" && item.conviction.trim() !== ""
          ? Number(item.conviction)
          : Number.NaN;
    const conviction = Number.isFinite(parsedConviction)
      ? Math.max(0, Math.min(5, Math.round(parsedConviction)))
      : null;
    const oneLine = sanitizeThesisPreview(item.one_line, item.key_catalyst);
    return {
      key: `${item.agent_id ?? idx}-${name}`,
      name,
      stance,
      conviction,
      oneLine,
    };
  });
}

function normalizeHorizonRows(
  verdict: ChiefVerdictWithSnapshot | null,
): NormalizedHorizonRow[] {
  if (!verdict || !hasHorizonCall(verdict.horizons)) return [];
  return HORIZON_ORDER.flatMap((entry) => {
    const call = verdict.horizons?.[entry.key];
    if (!call?.stance) return [];
    const why = collapseWhitespace(stripCitationTags(call.why));
    const invalidation = collapseWhitespace(stripCitationTags(call.invalidated_if));
    return [
      {
        ...entry,
        call,
        summary: why || (invalidation ? `Invalidated if ${invalidation}` : ""),
      },
    ];
  });
}

function actionVariant(action: string | null | undefined): PillVariant {
  const upper = (action ?? "").trim().toUpperCase();
  if (upper === "BUY" || upper === "BULLISH") return "green";
  if (upper === "SELL" || upper === "BEARISH" || upper === "AVOID") return "red";
  if (upper === "HOLD") return "amber";
  return "gray";
}

function agreementVariant(): PillVariant {
  return "gray";
}

function deskStanceVariant(stance: string | null | undefined): PillVariant {
  const upper = (stance ?? "").trim().toUpperCase();
  if (upper === "BULLISH" || upper === "BUY") return "green";
  if (upper === "BEARISH" || upper === "SELL" || upper === "AVOID") return "red";
  return "gray";
}

function horizonStanceVariant(stance: string | undefined): PillVariant {
  if (stance === "BUY") return "green";
  if (stance === "AVOID" || stance === "SELL") return "red";
  return "gray";
}

function resolveOutcomeVariant(ctx: HouseVerdictOutcomeContext): PillVariant {
  const normalized = ctx.label.trim().toUpperCase();
  if (normalized === "PENDING") return "gray";
  return ctx.variant;
}

function formatSignedPct(value: number, digits = 2): string {
  const rounded = Number(value.toFixed(digits));
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toFixed(digits)}%`;
}

function formatOutcomeBadge(ctx: HouseVerdictOutcomeContext): string {
  const base = ctx.label.trim().toUpperCase() || "PENDING";
  if (typeof ctx.returnPct === "number" && Number.isFinite(ctx.returnPct)) {
    return `${base} ${formatSignedPct(ctx.returnPct, 2)}`;
  }
  return base;
}

function formatVerdictDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function defaultBenchmarkForTicker(ticker: string): string {
  return ticker.toUpperCase().endsWith(".HK") ? "^HSI" : "SPY";
}

function formatOutcomeLine(
  outcomeContext: HouseVerdictOutcomeContext,
  ticker: string,
): string {
  const badge = formatOutcomeBadge(outcomeContext);
  if (
    typeof outcomeContext.excessPct === "number" &&
    Number.isFinite(outcomeContext.excessPct)
  ) {
    const benchmark =
      asText(outcomeContext.benchmarkTicker) || defaultBenchmarkForTicker(ticker);
    return `Outcome: ${badge} (Excess ${formatSignedPct(outcomeContext.excessPct, 2)} vs ${benchmark})`;
  }
  return `Outcome: ${badge}`;
}

/**
 * Pure helper generating a structured Markdown audit brief for a House Verdict.
 */
export function buildHouseVerdictAuditMarkdown(
  verdict: ChiefVerdictWithSnapshot,
  outcomeContext?: HouseVerdictOutcomeContext | null,
  ticker?: string | null,
): string {
  const resolvedTicker =
    (asText(ticker) || asText(verdict.ticker)).toUpperCase() || "UNKNOWN";
  const action = asText(verdict.action).toUpperCase() || "HOLD";
  const parsedConviction =
    typeof verdict.conviction === "number" && Number.isFinite(verdict.conviction)
      ? Math.max(0, Math.min(5, Math.round(verdict.conviction)))
      : typeof outcomeContext?.conviction === "number" &&
          Number.isFinite(outcomeContext.conviction)
        ? Math.max(0, Math.min(5, Math.round(outcomeContext.conviction)))
        : null;
  const convictionLabel = parsedConviction != null ? `${parsedConviction}/5` : "—/5";
  const agreement = asText(verdict.agreement);
  const verdictDate = formatVerdictDate(
    verdict.generated_at || outcomeContext?.createdAt,
  );

  const lines: string[] = [];
  lines.push(`# ${resolvedTicker} — House Verdict Audit (${action} · ${convictionLabel})`);
  lines.push("");

  const metaParts: string[] = [];
  if (agreement) metaParts.push(`**Agreement:** ${agreement}`);
  if (verdictDate) metaParts.push(`**Date:** ${verdictDate}`);
  if (metaParts.length > 0) {
    lines.push(metaParts.join(" · "));
  }
  if (outcomeContext) {
    lines.push(formatOutcomeLine(outcomeContext, resolvedTicker));
  }
  if (metaParts.length > 0 || outcomeContext) {
    lines.push("");
  }

  const cleanDecidingReason = sanitizeThesisPreview(verdict.deciding_reason);
  lines.push("## Deciding Factor");
  lines.push("");
  lines.push(
    cleanDecidingReason || "_No deciding factor recorded on this house verdict._",
  );
  lines.push("");

  const cleanSummary = sanitizeThesisPreview(verdict.summary);
  if (cleanSummary) {
    lines.push("## Weighted Synthesis");
    lines.push("");
    lines.push(cleanSummary);
    lines.push("");
  }

  const votes = normalizeAnalystVotes(verdict);
  lines.push("## 4-Desk Vote Snapshot");
  lines.push("");
  if (votes.length === 0) {
    lines.push("_No individual desk votes captured on this house verdict._");
  } else {
    for (const vote of votes) {
      const convSuffix = vote.conviction != null ? ` (${vote.conviction}/5)` : "";
      const detailSuffix = vote.oneLine ? `: ${vote.oneLine}` : "";
      lines.push(`- **${vote.name}** — ${vote.stance}${convSuffix}${detailSuffix}`);
    }
  }
  lines.push("");

  const cleanDissent = collapseWhitespace(stripCitationTags(verdict.dissent));
  const cleanRisk = collapseWhitespace(stripCitationTags(verdict.risk_assessment));
  if (cleanDissent || cleanRisk) {
    lines.push("## Dissent & Risk Assessment");
    lines.push("");
    if (cleanDissent) {
      lines.push(`- **Strongest Dissent:** ${cleanDissent}`);
    }
    if (cleanRisk) {
      lines.push(`- **Risk Assessment:** ${cleanRisk}`);
    }
    lines.push("");
  }

  const horizons = normalizeHorizonRows(verdict);
  if (horizons.length > 0) {
    lines.push("## 3-Horizon House Stances");
    lines.push("");
    for (const entry of horizons) {
      const windowText = asText(entry.call.window) || entry.windowLabel;
      const convText =
        typeof entry.call.conviction === "number" &&
        Number.isFinite(entry.call.conviction)
          ? ` (${Math.round(entry.call.conviction)}/5)`
          : "";
      const summaryText = entry.summary ? ` — ${entry.summary}` : "";
      lines.push(
        `- **${entry.code} (${windowText}):** ${stanceLabel(entry.call.stance)}${convText}${summaryText}`,
      );
    }
    lines.push("");
  }

  lines.push(
    "> Not financial advice. Generated by MarketPulse for research & educational use.",
  );

  return lines.join("\n");
}

/**
 * Pure helper generating a crisp single-line private ticker note capped strictly
 * at `TICKER_NOTE_MAX_LENGTH` (200 chars), cleanly truncated with `…` if longer.
 */
export function buildHouseVerdictNoteSummary(
  verdict: ChiefVerdictWithSnapshot,
  outcomeContext?: HouseVerdictOutcomeContext | null,
): string {
  const parts: string[] = ["House Call"];
  const action = asText(verdict.action).toUpperCase();
  if (action) parts.push(action);
  if (typeof verdict.conviction === "number" && Number.isFinite(verdict.conviction)) {
    parts.push(`${Math.max(0, Math.min(5, Math.round(verdict.conviction)))}/5`);
  }
  if (outcomeContext) {
    parts.push(formatOutcomeBadge(outcomeContext));
  }

  const prefix = `[${parts.join(" · ")}]`;
  const cleanBody = sanitizeThesisPreview(
    verdict.deciding_reason,
    verdict.summary,
  );
  const full = cleanBody ? `${prefix} ${cleanBody}` : prefix;
  return truncateToNoteLimit(full, TICKER_NOTE_MAX_LENGTH);
}

function resolveComparePeerTicker(
  normalizedTicker: string,
  holdings: readonly PortfolioHolding[],
  pinnedTickers: readonly string[],
): string | null {
  if (!normalizedTicker) return null;
  const selfPortfolioKey = normalizePortfolioTicker(normalizedTicker);
  const selfPinnedKey = normalizePinnedTicker(normalizedTicker);

  for (const holding of holdings) {
    if (
      !(
        typeof holding.shares === "number" &&
        Number.isFinite(holding.shares) &&
        holding.shares > 0
      )
    ) {
      continue;
    }
    const candidate = normalizePortfolioTicker(holding.ticker);
    if (
      candidate &&
      candidate !== selfPortfolioKey &&
      candidate !== selfPinnedKey
    ) {
      return candidate;
    }
  }

  for (const pinned of pinnedTickers) {
    const candidate = normalizePinnedTicker(pinned);
    if (
      candidate &&
      candidate !== selfPinnedKey &&
      candidate !== selfPortfolioKey
    ) {
      return candidate;
    }
  }

  return null;
}

export function HouseVerdictInspectDrawer({
  ticker,
  verdictId = null,
  onClose,
  outcomeContext = null,
}: HouseVerdictInspectDrawerProps) {
  const isClient = useIsClient();
  const pinnedTickers = usePinnedTickers();
  const portfolioState = usePortfolioState();
  const { reviewedTickers, toggleReviewed } = useCommuteReviewed();
  const normalizedTicker = ticker ? ticker.trim().toUpperCase() : "";
  const canonicalTicker = React.useMemo(
    () => canonicalizeHouseVerdictTicker(normalizedTicker),
    [normalizedTicker],
  );
  const matchingReviewedKeys = React.useMemo(() => {
    if (!canonicalTicker) return [] as string[];
    const matches: string[] = [];
    for (const raw of reviewedTickers) {
      if (canonicalizeHouseVerdictTicker(raw) === canonicalTicker) {
        matches.push(raw);
      }
    }
    return matches;
  }, [reviewedTickers, canonicalTicker]);
  const isReviewedToday = matchingReviewedKeys.length > 0;
  const resolvedVerdictId =
    typeof verdictId === "number" && Number.isFinite(verdictId)
      ? verdictId
      : null;
  const open = normalizedTicker.length > 0;
  const isPinned =
    Boolean(normalizedTicker) &&
    pinnedTickers.includes(normalizePinnedTicker(normalizedTicker));
  const comparePeerTicker = resolveComparePeerTicker(
    normalizedTicker,
    portfolioState.holdings,
    pinnedTickers,
  );
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [savedNoteKey, setSavedNoteKey] = React.useState<string | null>(null);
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

  const query = useQuery({
    queryKey: [
      "chief-verdict-stored",
      normalizedTicker,
      resolvedVerdictId ?? "latest",
    ],
    queryFn: () => {
      if (typeof api.fetchStoredChiefVerdict === "function") {
        return api.fetchStoredChiefVerdict(normalizedTicker, resolvedVerdictId);
      }
      if (typeof api.fetchChiefVerdict === "function") {
        return api.fetchChiefVerdict(normalizedTicker);
      }
      return Promise.reject(new Error("House verdict lookup is unavailable."));
    },
    enabled: open,
    staleTime: 60_000,
    retry: false,
  });

  // Lock body scroll and listen for Escape while open.
  React.useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  const verdict = (query.data ?? null) as ChiefVerdictWithSnapshot | null;

  const analystVotes = React.useMemo(
    () => normalizeAnalystVotes(verdict),
    [verdict],
  );

  const horizonRows = React.useMemo(
    () => normalizeHorizonRows(verdict),
    [verdict],
  );

  if (!open || !isClient) return null;

  const verdictScopeKey = verdict
    ? `${normalizedTicker}:${resolvedVerdictId ?? verdict.generated_at ?? verdict.action}`
    : null;
  const isCopied = Boolean(verdictScopeKey && copiedKey === verdictScopeKey);
  const isSavedNote = Boolean(verdictScopeKey && savedNoteKey === verdictScopeKey);

  const companyLabel = TICKER_COMPANY_LABELS[normalizedTicker] ?? null;
  const outcomeBadgeText = outcomeContext ? formatOutcomeBadge(outcomeContext) : null;
  const hasExcessPct =
    outcomeContext != null &&
    typeof outcomeContext.excessPct === "number" &&
    Number.isFinite(outcomeContext.excessPct);
  const benchmarkSymbol =
    outcomeContext?.benchmarkTicker || defaultBenchmarkForTicker(normalizedTicker);
  const verdictDate = formatVerdictDate(
    verdict?.generated_at || outcomeContext?.createdAt,
  );
  const cleanDecidingReason = verdict
    ? sanitizeThesisPreview(verdict.deciding_reason)
    : "";
  const cleanSummary = verdict ? sanitizeThesisPreview(verdict.summary) : "";
  const cleanDissent = verdict ? stripCitationTags(verdict.dissent) : "";
  const cleanRiskAssessment = verdict ? stripCitationTags(verdict.risk_assessment) : "";
  const decisionDeskHref = `/tickers?ticker=${encodeURIComponent(normalizedTicker)}`;

  async function handleCopyAudit() {
    if (!verdict || !verdictScopeKey) return;
    const markdown = buildHouseVerdictAuditMarkdown(
      verdict,
      outcomeContext,
      normalizedTicker,
    );
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !mountedRef.current) return;
    playDeskSound("tick");
    const targetKey = verdictScopeKey;
    setCopiedKey(targetKey);
    if (copyTimerRef.current != null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setCopiedKey((current) => (current === targetKey ? null : current));
      }
      copyTimerRef.current = null;
    }, 1800);
  }

  function handleSaveToNote() {
    if (!verdict || !normalizedTicker || !verdictScopeKey) return;
    const noteSummary = buildHouseVerdictNoteSummary(verdict, outcomeContext);
    const saved = saveTickerNote(normalizedTicker, noteSummary);
    if (!saved) return;
    playDeskSound("complete");
    const targetKey = verdictScopeKey;
    setSavedNoteKey(targetKey);
    if (saveNoteTimerRef.current != null) {
      window.clearTimeout(saveNoteTimerRef.current);
    }
    saveNoteTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setSavedNoteKey((current) => (current === targetKey ? null : current));
      }
      saveNoteTimerRef.current = null;
    }, 1800);
  }

  function handleTogglePin() {
    if (!verdict || !normalizedTicker) return;
    togglePinnedTicker(normalizedTicker);
    playDeskSound("tick");
  }

  function handleToggleReviewed() {
    if (!verdict || !normalizedTicker) return;
    if (isReviewedToday) {
      for (const key of matchingReviewedKeys) {
        toggleReviewed(key);
      }
      playDeskSound("tick");
      return;
    }
    toggleReviewed(canonicalTicker || normalizedTicker);
    playDeskSound("complete");
  }

  function handleAskChat() {
    if (!normalizedTicker) return;
    openEvidenceChat({ ticker: normalizedTicker });
  }

  return createPortal(
    <div
      data-testid="house-verdict-backdrop"
      className="fixed inset-0 z-50 flex justify-end bg-black/45 dark:bg-black/65 print:hidden"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="House verdict inspect"
        data-testid="house-verdict-inspect-drawer"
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
            <div className="flex flex-wrap items-center gap-1.5">
              <Gavel
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="al-eyebrow">HOUSE VERDICT</span>
              {analystVotes.length > 0 ? (
                <span
                  data-testid="house-verdict-analysts-pill"
                  className="inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                >
                  <Layers className="size-3 shrink-0" aria-hidden="true" />
                  <span>
                    {analystVotes.length}{" "}
                    {analystVotes.length === 1 ? "desk" : "desks"} weighed
                  </span>
                </span>
              ) : null}
            </div>
            <div className="mt-0.5 flex min-w-0 items-center gap-2">
              {!query.isLoading && !query.isError && verdict?.ticker?.trim() ? (
                <TickerLogo ticker={verdict.ticker} size="sm" decorative />
              ) : null}
              <h2 className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 font-heading text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
                <span className="shrink-0 font-mono">{normalizedTicker}</span>
                {companyLabel ? (
                  <span
                    className="truncate text-sm font-semibold"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {companyLabel}
                  </span>
                ) : null}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close house verdict inspect"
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
            <div
              className="space-y-4"
              aria-busy="true"
              data-testid="house-verdict-skeleton"
            >
              <div className="space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-7 w-24 rounded-full" />
                  <Skeleton className="h-6 w-28 rounded-full" />
                </div>
                <div className="flex items-center gap-3">
                  <Skeleton className="h-4 w-32 rounded-full" />
                  <Skeleton className="h-4 w-20 rounded-full" />
                </div>
              </div>
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-20 w-full rounded-xl" />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Skeleton className="h-20 w-full rounded-xl" />
                <Skeleton className="h-20 w-full rounded-xl" />
                <Skeleton className="h-20 w-full rounded-xl" />
                <Skeleton className="h-20 w-full rounded-xl" />
              </div>
            </div>
          ) : query.isError || !verdict ? (
            <div className="space-y-4" data-testid="house-verdict-fallback">
              {outcomeContext ? (
                <section
                  aria-label="Recorded house call outcome"
                  className="min-w-0 space-y-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5 sm:p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      {outcomeContext.action ? (
                        <Pill
                          variant={actionVariant(outcomeContext.action)}
                          className="uppercase"
                        >
                          {outcomeContext.action}
                        </Pill>
                      ) : (
                        <Pill variant="gold" className="uppercase">
                          HOUSE
                        </Pill>
                      )}
                    </div>

                    {outcomeBadgeText ? (
                      <div
                        data-testid="house-verdict-outcome-ribbon"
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
                            vs {benchmarkSymbol}{" "}
                            {formatSignedPct(outcomeContext.excessPct as number, 2)}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  {outcomeContext.conviction != null || verdictDate ? (
                    <div
                      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t pt-2.5"
                      style={{ borderColor: "var(--al-outline)" }}
                    >
                      {outcomeContext.conviction != null ? (
                        <ConvictionPips
                          conviction={outcomeContext.conviction}
                          signal={outcomeContext.action ?? undefined}
                          size="sm"
                        />
                      ) : (
                        <span />
                      )}
                      {verdictDate ? (
                        <span
                          className="text-[11px] tabular-nums"
                          style={{ color: "var(--al-on-surface-muted)" }}
                        >
                          {verdictDate}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </section>
              ) : null}

              <div
                role="status"
                className="space-y-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-4"
              >
                <div className="text-sm font-semibold text-[var(--al-on-surface)]">
                  No latest House Verdict available for {normalizedTicker}
                </div>
                <p
                  className="text-xs leading-relaxed"
                  style={{ color: "var(--al-on-surface-muted)" }}
                >
                  {query.error instanceof Error && query.error.message
                    ? query.error.message
                    : "The Chief Strategist synthesis is not available right now. Open the Decision Desk to inspect specialist memos or generate a fresh verdict."}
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
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Action Pill, Realized Outcome, Conviction & Agreement */}
              <section
                aria-label="House verdict summary and outcome"
                className="min-w-0 space-y-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5 sm:p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <Pill
                      variant={actionVariant(verdict.action)}
                      data-testid="house-verdict-action-pill"
                      className="uppercase tracking-wide"
                    >
                      {verdict.action}
                    </Pill>
                    {verdict.agreement ? (
                      <Pill
                        variant={agreementVariant()}
                        data-testid="house-verdict-agreement-pill"
                        className="normal-case"
                      >
                        {verdict.agreement}
                      </Pill>
                    ) : null}
                    <RiskOverlayGatePill overlay={verdict.risk_overlay} />
                  </div>

                  {outcomeContext && outcomeBadgeText ? (
                    <div
                      data-testid="house-verdict-outcome-ribbon"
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
                          vs {benchmarkSymbol}{" "}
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
                    conviction={verdict.conviction}
                    signal={verdict.action}
                    size="sm"
                  />

                  {verdictDate ? (
                    <span
                      className="text-[11px] tabular-nums"
                      style={{ color: "var(--al-on-surface-muted)" }}
                    >
                      {verdictDate}
                    </span>
                  ) : null}
                </div>
              </section>

              {/* Deciding Factor Banner */}
              <ThesisBanner
                label="Deciding Factor"
                className="min-w-0 max-w-full px-4 py-3.5"
              >
                <p className="break-words text-sm font-semibold leading-6 text-[var(--al-on-surface)] sm:text-[15px]">
                  {cleanDecidingReason ||
                    "No deciding factor recorded on this house verdict."}
                </p>
              </ThesisBanner>

              {/* Weighted Synthesis Summary */}
              {cleanSummary ? (
                <section
                  aria-label="Weighted synthesis"
                  className="min-w-0 space-y-1.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5"
                >
                  <div className="al-eyebrow">Weighted Synthesis</div>
                  <p className="break-words text-xs leading-relaxed text-[var(--al-on-surface)] sm:text-sm sm:leading-6">
                    {cleanSummary}
                  </p>
                </section>
              ) : null}

              {/* 4-Desk Vote Snapshot Grid */}
              <section
                aria-label="4-Desk vote snapshot"
                data-testid="house-verdict-analyst-snapshot"
                className="min-w-0 space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Layers
                      className="size-3.5 shrink-0"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden="true"
                    />
                    <span className="al-eyebrow">4-Desk Vote Snapshot</span>
                  </div>
                  <span
                    className="font-mono text-[11px] tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {analystVotes.length}{" "}
                    {analystVotes.length === 1 ? "desk" : "desks"}
                  </span>
                </div>

                {analystVotes.length === 0 ? (
                  <p
                    className="text-xs italic leading-relaxed"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    No individual desk votes captured on this house verdict.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {analystVotes.map((vote) => (
                      <div
                        key={vote.key}
                        className="min-w-0 space-y-1.5 rounded-lg border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] p-3"
                      >
                        <div className="truncate text-xs font-semibold text-[var(--al-on-surface)]">
                          {vote.name}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <Pill
                            variant={deskStanceVariant(vote.stance)}
                            className="uppercase"
                          >
                            {vote.stance}
                          </Pill>
                          {vote.conviction != null ? (
                            <span
                              className="font-mono text-[11px] font-bold tabular-nums"
                              style={{ color: "var(--al-on-surface-muted)" }}
                            >
                              {vote.conviction}/5
                            </span>
                          ) : null}
                        </div>
                        {vote.oneLine ? (
                          <p
                            className="line-clamp-2 break-words text-[11px] leading-relaxed"
                            style={{ color: "var(--al-on-surface-muted)" }}
                          >
                            {vote.oneLine}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Dissent & Risk Assessment Card */}
              {cleanDissent || cleanRiskAssessment ? (
                <section
                  aria-label="Dissent and risk assessment"
                  data-testid="house-verdict-dissent-risk"
                  className="min-w-0 space-y-3 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5"
                >
                  <div className="al-eyebrow">Dissent &amp; Risk Assessment</div>

                  {cleanDissent ? (
                    <div
                      data-testid="house-verdict-dissent-card"
                      className="min-w-0 space-y-1 rounded-lg border border-amber-300 bg-[var(--al-surface-elevated)] px-3 py-2.5 dark:border-amber-800"
                    >
                      <div
                        className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider"
                        style={{ color: "var(--al-amber-fg)" }}
                      >
                        <Scale className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>Strongest Dissent</span>
                      </div>
                      <p className="break-words text-xs leading-relaxed text-[var(--al-on-surface)]">
                        {cleanDissent}
                      </p>
                    </div>
                  ) : null}

                  {cleanRiskAssessment ? (
                    <div
                      data-testid="house-verdict-risk-card"
                      className="min-w-0 space-y-1 rounded-lg border border-rose-300 bg-[var(--al-surface-elevated)] px-3 py-2.5 dark:border-rose-800"
                    >
                      <div
                        className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider"
                        style={{ color: "var(--al-red-fg)" }}
                      >
                        <ShieldAlert className="size-3.5 shrink-0" aria-hidden="true" />
                        <span>Risk Assessment</span>
                      </div>
                      <p className="break-words text-xs leading-relaxed text-[var(--al-on-surface)]">
                        {cleanRiskAssessment}
                      </p>
                    </div>
                  ) : null}
                </section>
              ) : null}

              {/* 3-Horizon (S / M / L) House Stances */}
              {horizonRows.length > 0 ? (
                <section
                  aria-label="3-Horizon house stances"
                  data-testid="house-verdict-horizons"
                  className="min-w-0 space-y-2.5 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="al-eyebrow">3-Horizon House Stances</span>
                    <HorizonBadges horizons={verdict.horizons} />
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
            </>
          )}
        </div>

        {/* Sticky Action Footer */}
        <div
          data-testid="house-verdict-footer"
          className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-4 py-3 sm:px-5 print:hidden"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="house-verdict-copy-btn"
              data-copied={isCopied ? "true" : "false"}
              onClick={() => void handleCopyAudit()}
              disabled={!verdict}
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
              <span>{isCopied ? "Copied" : "Copy Audit"}</span>
            </button>

            <button
              type="button"
              data-testid="house-verdict-save-note-btn"
              data-saved={isSavedNote ? "true" : "false"}
              onClick={handleSaveToNote}
              disabled={!verdict || !normalizedTicker}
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

            {normalizedTicker ? (
              <button
                type="button"
                data-testid="house-verdict-reviewed-btn"
                aria-pressed={isReviewedToday}
                data-reviewed={isReviewedToday ? "true" : "false"}
                onClick={handleToggleReviewed}
                disabled={!verdict || !normalizedTicker}
                title={
                  isReviewedToday
                    ? `${canonicalTicker || normalizedTicker} marked reviewed today (HKT) — click to unmark`
                    : `Mark ${canonicalTicker || normalizedTicker} reviewed in today's HKT triage`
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
            ) : null}

            <button
              type="button"
              data-testid="house-verdict-pin-btn"
              aria-pressed={isPinned}
              data-pinned={isPinned ? "true" : "false"}
              onClick={handleTogglePin}
              disabled={!verdict || !normalizedTicker}
              className={cn(
                "al-chip-btn min-w-0 max-w-full shrink-0 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50",
                isPinned &&
                  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
              )}
            >
              {isPinned ? (
                <Star
                  className="size-3.5 shrink-0 fill-current"
                  aria-hidden="true"
                />
              ) : (
                <Star
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
              )}
              <span>{isPinned ? "Pinned" : "Pin"}</span>
            </button>

            {verdict && normalizedTicker && comparePeerTicker ? (
              <Link
                data-testid="house-verdict-compare-link"
                href={`/tickers?ticker=${encodeURIComponent(normalizedTicker)}&compare=${encodeURIComponent(comparePeerTicker)}`}
                onClick={() => {
                  playDeskSound("tick");
                  onClose();
                }}
                className="al-chip-btn max-w-full whitespace-nowrap"
              >
                <ArrowLeftRight
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Compare vs {comparePeerTicker}</span>
              </Link>
            ) : null}

            <button
              type="button"
              onClick={handleAskChat}
              className="al-chip-btn max-w-full whitespace-nowrap"
            >
              <MessageSquareText
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Ask Chat</span>
            </button>
          </div>

          <Link
            href={decisionDeskHref}
            onClick={onClose}
            className="al-gold-gradient inline-flex max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-semibold"
          >
            Open Decision Desk →
          </Link>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
