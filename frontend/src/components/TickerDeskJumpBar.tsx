"use client";

import Link from "next/link";
import * as React from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeftRight,
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  Link2,
  MessageSquareText,
  NotebookPen,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";

import { openEvidenceChat } from "@/lib/chat-events";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import { playDeskSound } from "@/lib/desk-audio";
import { useLevelAlerts } from "@/lib/level-alerts-store";
import {
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  normalizePortfolioTicker,
  usePortfolioState,
} from "@/lib/portfolio-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  removeTickerNote,
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
  useTickerNote,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";

/**
 * Canonicalizes US & HKEX tickers for cross-store matching (portfolio holdings & level alerts):
 * normalizes via `normalizePortfolioTicker` and pads 1-4 digit HK numeric symbols
 * (e.g. `700`, `700.HK`, `00700.HK` -> `0700.HK`).
 */
function normalizeDeskTickerKey(raw: string): string {
  const normalized = normalizePortfolioTicker(raw);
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

export interface NextCycledTickerResult {
  nextTicker: string;
  currentIndex: number;
  total: number;
}

/**
 * Resolves the next ticker in an ordered cycle (portfolio holdings or pinned tickers),
 * canonically deduplicating US and HKEX variants via `normalizeDeskTickerKey`.
 * Returns `null` when fewer than one symbol distinct from `currentTicker` exists.
 */
export function resolveNextCycledTicker(
  currentTicker: string,
  orderedTickers: readonly string[],
): NextCycledTickerResult | null {
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const raw of orderedTickers) {
    const canonical = normalizeDeskTickerKey(raw);
    if (!canonical || seen.has(canonical)) continue;
    seen.add(canonical);
    unique.push(canonical);
  }

  if (unique.length === 0) return null;

  const currentKey = normalizeDeskTickerKey(currentTicker);
  const idx = currentKey ? unique.indexOf(currentKey) : -1;

  if (idx !== -1) {
    if (unique.length < 2) return null;
    return {
      nextTicker: unique[(idx + 1) % unique.length],
      currentIndex: idx + 1,
      total: unique.length,
    };
  }

  return {
    nextTicker: unique[0],
    currentIndex: 0,
    total: unique.length,
  };
}

/**
 * Selects the first canonical peer ticker distinct from `currentTicker`
 * for 1-click head-to-head comparison, preferring held portfolio tickers
 * over pinned tickers. Returns `null` when no distinct peer exists.
 */
export function selectDeskJumpComparePeer(
  currentTicker: string,
  holdingsTickers: readonly string[],
  pinnedTickers: readonly string[],
): string | null {
  const currentKey = normalizeDeskTickerKey(currentTicker);

  for (const raw of holdingsTickers) {
    const canonical = normalizeDeskTickerKey(raw);
    if (!canonical || canonical === currentKey) continue;
    return canonical;
  }

  for (const raw of pinnedTickers) {
    const canonical = normalizeDeskTickerKey(raw);
    if (!canonical || canonical === currentKey) continue;
    return canonical;
  }

  return null;
}

/**
 * Builds a canonical shareable Decision Desk URL for `ticker`.
 * Preserves a non-empty `compare` query param from `currentSearch` when it
 * resolves to a ticker distinct from `ticker` (including HKEX aliases).
 * Returns an absolute URL when `origin` is a valid `http://` or `https://`
 * origin (trimmed, no trailing slash); otherwise returns a relative `/tickers?...` path.
 */
export function buildDeskShareUrl(
  ticker: string,
  origin?: string | null,
  currentSearch?: string | null,
): string {
  const normalized = ticker.trim().toUpperCase().replace(/\s+/g, "");
  if (!normalized) return "";

  let qs = `ticker=${encodeURIComponent(normalized)}`;

  const trimmedSearch =
    typeof currentSearch === "string" ? currentSearch.trim() : "";
  if (trimmedSearch) {
    const params = new URLSearchParams(trimmedSearch);
    const rawCompare = params.get("compare");
    const normalizedCompare = rawCompare
      ? rawCompare.trim().toUpperCase().replace(/\s+/g, "")
      : "";
    if (
      normalizedCompare &&
      normalizedCompare !== normalized &&
      normalizeDeskTickerKey(normalizedCompare) !==
        normalizeDeskTickerKey(normalized)
    ) {
      qs += `&compare=${encodeURIComponent(normalizedCompare)}`;
    }
  }

  const trimmedOrigin = typeof origin === "string" ? origin.trim() : "";
  if (trimmedOrigin && /^https?:\/\//i.test(trimmedOrigin)) {
    const cleanOrigin = trimmedOrigin.replace(/\/+$/, "");
    try {
      const parsed = new URL(cleanOrigin);
      if (
        (parsed.protocol === "http:" || parsed.protocol === "https:") &&
        Boolean(parsed.host)
      ) {
        return `${cleanOrigin}/tickers?${qs}`;
      }
    } catch {
      // Malformed origin -> fall back to relative URL
    }
  }

  return `/tickers?${qs}`;
}

const COPY_FEEDBACK_RESET_MS = 1800;

const CYCLER_PILL_CLASS =
  "al-print-hide print:hidden inline-flex min-w-0 shrink-0 max-w-full whitespace-nowrap items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold leading-tight tabular-nums text-[var(--al-on-surface)] transition-[border-color,background-color,color,transform] duration-150 hover:border-[var(--al-gold)]/65 hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:border-slate-700 dark:bg-[#0f172a]";

const QUICK_NOTE_SNIPPETS = [
  "Wait for pullback",
  "Watch next earnings",
  "Core compounder hold",
] as const;

const NOTE_POPOVER_MARGIN = 12;
const NOTE_POPOVER_MAX_WIDTH = 352;
const NOTE_POPOVER_FALLBACK_POS: {
  top: number;
  left?: number;
  right?: number;
} = {
  top: 112,
  right: 12,
};

function computeNotePopoverPosition(
  trigger: HTMLElement | null,
): { top: number; left?: number; right?: number } {
  if (typeof window === "undefined" || !trigger) {
    return NOTE_POPOVER_FALLBACK_POS;
  }
  const rect = trigger.getBoundingClientRect();
  const hasLayoutRect =
    rect.width > 0 || rect.height > 0 || rect.bottom > 0 || rect.right > 0;
  if (!hasLayoutRect) {
    return NOTE_POPOVER_FALLBACK_POS;
  }
  const viewportWidth = window.innerWidth || 1024;
  const viewportHeight = window.innerHeight || 768;
  const popoverWidth = Math.min(
    NOTE_POPOVER_MAX_WIDTH,
    Math.max(240, viewportWidth - NOTE_POPOVER_MARGIN * 2),
  );
  const idealLeft =
    viewportWidth < 640
      ? (viewportWidth - popoverWidth) / 2
      : rect.right - popoverWidth;
  const clampedLeft = Math.max(
    NOTE_POPOVER_MARGIN,
    Math.min(idealLeft, viewportWidth - popoverWidth - NOTE_POPOVER_MARGIN),
  );
  const rawTop = Math.round(rect.bottom + 8);
  const maxTop = Math.max(NOTE_POPOVER_MARGIN, viewportHeight - 280);
  const top = Math.max(NOTE_POPOVER_MARGIN, Math.min(rawTop, maxTop));
  return { top, left: Math.round(clampedLeft) };
}

export interface TickerDeskJumpSection {
  id: string;
  label: string;
  shortcutHint?: string;
}

export const DEFAULT_TICKER_DESK_JUMP_SECTIONS: readonly TickerDeskJumpSection[] = [
  { id: "desk-verdict-hero", label: "Verdict" },
  { id: "desk-specialist-cards", label: "4 Desks" },
  { id: "trade-discipline-planner", label: "Trade Plan", shortcutHint: "P" },
  { id: "full-research-dossier", label: "Full Dossier" },
] as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function scrollToDeskSection(sectionId: string): boolean {
  if (typeof document === "undefined") return false;
  const target = document.getElementById(sectionId);
  if (!target) return false;
  if (typeof target.scrollIntoView === "function") {
    target.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "start",
    });
  }
  return true;
}

export interface TickerDeskJumpBarProps {
  ticker: string;
  /** Optional custom section anchors; defaults to Verdict, 4 Desks, Trade Plan, Full Dossier. */
  sections?: readonly TickerDeskJumpSection[];
  /** Whether #trade-discipline-planner is active for this ticker. */
  hasTradePlan?: boolean;
  /** Whether #full-research-dossier is active for this ticker. */
  hasDossier?: boolean;
  /** Optional lead card ID attached when opening Evidence Chat. */
  leadCardId?: number | null;
  /** Opens BuyRealityCheckModal for the active ticker. */
  onOpenBuyCheck?: () => void;
  /** Optional custom handler for Ask Chat; defaults to openEvidenceChat({ ticker, cardId }). */
  onAskChat?: () => void;
  className?: string;
}

export function TickerDeskJumpBar({
  ticker,
  sections = DEFAULT_TICKER_DESK_JUMP_SECTIONS,
  hasTradePlan,
  hasDossier,
  leadCardId,
  onOpenBuyCheck,
  onAskChat,
  className,
}: TickerDeskJumpBarProps) {
  const pinnedTickers = usePinnedTickers();
  const portfolioState = usePortfolioState();
  const levelAlerts = useLevelAlerts();
  const { reviewedTickers, toggleReviewed } = useCommuteReviewed();
  const normalizedTicker = ticker.trim().toUpperCase().replace(/\s+/g, "");
  const canonicalTickerKey = React.useMemo(
    () => normalizeDeskTickerKey(normalizedTicker),
    [normalizedTicker],
  );
  const savedNote = useTickerNote(normalizedTicker);

  const matchingReviewedKeys = React.useMemo(() => {
    if (!canonicalTickerKey) return [] as string[];
    const matches: string[] = [];
    for (const raw of reviewedTickers) {
      if (normalizeDeskTickerKey(raw) === canonicalTickerKey) {
        matches.push(raw);
      }
    }
    return matches;
  }, [reviewedTickers, canonicalTickerKey]);

  const isReviewedToday = matchingReviewedKeys.length > 0;

  const ownedHolding = React.useMemo(() => {
    if (!canonicalTickerKey) return null;
    return (
      portfolioState.holdings.find(
        (holding) =>
          normalizeDeskTickerKey(holding.ticker) === canonicalTickerKey &&
          Number.isFinite(holding.shares) &&
          holding.shares > 0,
      ) ?? null
    );
  }, [portfolioState.holdings, canonicalTickerKey]);

  const armedAlertCount = React.useMemo(() => {
    if (!canonicalTickerKey) return 0;
    let count = 0;
    for (const alert of levelAlerts) {
      if (normalizeDeskTickerKey(alert.ticker) === canonicalTickerKey) {
        count += 1;
      }
    }
    return count;
  }, [levelAlerts, canonicalTickerKey]);

  const activeHoldingTickers = React.useMemo(
    () =>
      portfolioState.holdings
        .filter((h) => Number.isFinite(h.shares) && h.shares > 0)
        .map((h) => h.ticker),
    [portfolioState.holdings],
  );

  const nextHeld = React.useMemo(
    () => resolveNextCycledTicker(normalizedTicker, activeHoldingTickers),
    [normalizedTicker, activeHoldingTickers],
  );

  const nextPinned = React.useMemo(
    () => resolveNextCycledTicker(normalizedTicker, pinnedTickers),
    [normalizedTicker, pinnedTickers],
  );

  const comparePeer = React.useMemo(
    () =>
      selectDeskJumpComparePeer(
        normalizedTicker,
        activeHoldingTickers,
        pinnedTickers,
      ),
    [normalizedTicker, activeHoldingTickers, pinnedTickers],
  );

  const [openNoteForTicker, setOpenNoteForTicker] = React.useState<
    string | null
  >(null);
  const [noteDraft, setNoteDraft] = React.useState("");
  const [copiedLinkTicker, setCopiedLinkTicker] = React.useState<string | null>(
    null,
  );
  const [copiedNoteState, setCopiedNoteState] = React.useState<{
    ticker: string;
    text: string;
  } | null>(null);
  const [notePopoverPos, setNotePopoverPos] = React.useState<{
    top: number;
    left?: number;
    right?: number;
  }>(NOTE_POPOVER_FALLBACK_POS);

  const noteContainerRef = React.useRef<HTMLDivElement>(null);
  const noteTriggerRef = React.useRef<HTMLButtonElement>(null);
  const notePopoverRef = React.useRef<HTMLDivElement>(null);
  const noteTextareaRef = React.useRef<HTMLTextAreaElement>(null);
  const copyLinkTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const copyNoteTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const copyLinkRequestIdRef = React.useRef(0);
  const copyNoteRequestIdRef = React.useRef(0);
  const isMountedRef = React.useRef(true);
  const latestNormalizedTickerRef = React.useRef(normalizedTicker);

  React.useEffect(() => {
    latestNormalizedTickerRef.current = normalizedTicker;
  }, [normalizedTicker]);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (copyLinkTimerRef.current !== null) {
        clearTimeout(copyLinkTimerRef.current);
        copyLinkTimerRef.current = null;
      }
      if (copyNoteTimerRef.current !== null) {
        clearTimeout(copyNoteTimerRef.current);
        copyNoteTimerRef.current = null;
      }
    };
  }, []);

  const resetCopiedNoteState = React.useCallback(() => {
    copyNoteRequestIdRef.current += 1;
    if (copyNoteTimerRef.current !== null) {
      clearTimeout(copyNoteTimerRef.current);
      copyNoteTimerRef.current = null;
    }
    setCopiedNoteState(null);
  }, []);

  const noteOpen =
    Boolean(normalizedTicker) && openNoteForTicker === normalizedTicker;

  React.useEffect(() => {
    if (!noteOpen) return;
    noteTextareaRef.current?.focus();
  }, [noteOpen]);

  React.useEffect(() => {
    if (!noteOpen) return;

    function onDocumentMouseDown(event: MouseEvent) {
      const target = event.target as Node;
      if (
        !noteContainerRef.current?.contains(target) &&
        !notePopoverRef.current?.contains(target)
      ) {
        resetCopiedNoteState();
        setOpenNoteForTicker(null);
      }
    }

    function onDocumentKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        resetCopiedNoteState();
        setOpenNoteForTicker(null);
        noteTriggerRef.current?.focus();
      }
    }

    function onViewportChange() {
      setNotePopoverPos(computeNotePopoverPosition(noteTriggerRef.current));
    }

    document.addEventListener("mousedown", onDocumentMouseDown);
    document.addEventListener("keydown", onDocumentKeyDown);
    window.addEventListener("resize", onViewportChange, { passive: true });
    window.addEventListener("scroll", onViewportChange, {
      passive: true,
      capture: true,
    });
    return () => {
      document.removeEventListener("mousedown", onDocumentMouseDown);
      document.removeEventListener("keydown", onDocumentKeyDown);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
  }, [noteOpen, resetCopiedNoteState]);

  const propEnabledSections = React.useMemo(
    () =>
      sections.filter((section) => {
        if (section.id === "trade-discipline-planner" && hasTradePlan === false) {
          return false;
        }
        if (section.id === "full-research-dossier" && hasDossier === false) {
          return false;
        }
        return true;
      }),
    [sections, hasTradePlan, hasDossier],
  );

  const [domPresentIds, setDomPresentIds] = React.useState<string[] | null>(null);

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    let cancelled = false;
    const syncTargets = () => {
      if (cancelled) return;
      const found = propEnabledSections
        .map((section) => section.id)
        .filter((id) => Boolean(document.getElementById(id)));
      setDomPresentIds((prev) => {
        if (
          prev === null &&
          (found.length === 0 || found.length === propEnabledSections.length)
        ) {
          return prev;
        }
        if (
          prev &&
          prev.length === found.length &&
          prev.every((value, idx) => value === found[idx])
        ) {
          return prev;
        }
        return found;
      });
    };
    queueMicrotask(syncTargets);
    return () => {
      cancelled = true;
    };
  }, [propEnabledSections, normalizedTicker]);

  // Only filter by DOM presence when at least one section anchor exists in the document;
  // in isolated renders without target anchors, keep prop-enabled sections visible.
  const visibleSections = React.useMemo(() => {
    if (!domPresentIds || domPresentIds.length === 0) {
      return propEnabledSections;
    }
    const presentSet = new Set(domPresentIds);
    return propEnabledSections.filter((section) => presentSet.has(section.id));
  }, [propEnabledSections, domPresentIds]);

  const [activeState, setActiveState] = React.useState<{
    ticker: string;
    sectionId: string;
  } | null>(null);

  const resolvedActiveId = React.useMemo(() => {
    if (
      activeState &&
      activeState.ticker === normalizedTicker &&
      visibleSections.some((section) => section.id === activeState.sectionId)
    ) {
      return activeState.sectionId;
    }
    return visibleSections[0]?.id ?? null;
  }, [activeState, normalizedTicker, visibleSections]);

  const visibleSectionIdsKey = visibleSections.map((section) => section.id).join(",");

  React.useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof document === "undefined" ||
      typeof window.IntersectionObserver !== "function"
    ) {
      return;
    }

    const ids = visibleSectionIdsKey ? visibleSectionIdsKey.split(",") : [];
    if (ids.length === 0) return;

    const targets = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (targets.length === 0) return;

    const validIds = new Set(ids);
    const visibility = new Map<
      string,
      { isIntersecting: boolean; ratio: number; seq: number }
    >();
    let seq = 0;

    const observer = new window.IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const targetId = (entry.target as HTMLElement | null)?.id;
          if (!targetId || !validIds.has(targetId)) continue;
          seq += 1;
          visibility.set(targetId, {
            isIntersecting: Boolean(entry.isIntersecting),
            ratio:
              typeof entry.intersectionRatio === "number" &&
              Number.isFinite(entry.intersectionRatio)
                ? entry.intersectionRatio
                : entry.isIntersecting
                  ? 1
                  : 0,
            seq,
          });
        }

        let bestId: string | null = null;
        let bestRatio = -1;
        let bestSeq = -1;
        for (const [id, state] of visibility.entries()) {
          if (!state.isIntersecting) continue;
          if (
            state.ratio > bestRatio ||
            (state.ratio === bestRatio && state.seq > bestSeq)
          ) {
            bestId = id;
            bestRatio = state.ratio;
            bestSeq = state.seq;
          }
        }

        if (bestId) {
          setActiveState((prev) =>
            prev &&
            prev.ticker === normalizedTicker &&
            prev.sectionId === bestId
              ? prev
              : { ticker: normalizedTicker, sectionId: bestId },
          );
        }
      },
      {
        rootMargin: "-112px 0px -55% 0px",
        threshold: [0, 0.15, 0.4, 0.75],
      },
    );

    for (const el of targets) {
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
    };
  }, [visibleSectionIdsKey, normalizedTicker]);

  function handleJumpClick(sectionId: string) {
    setActiveState({ ticker: normalizedTicker, sectionId });
    scrollToDeskSection(sectionId);
    playDeskSound("tick");
  }

  function handleAlertsBadgeClick() {
    setActiveState({
      ticker: normalizedTicker,
      sectionId: "trade-discipline-planner",
    });
    playDeskSound("tick");
    scrollToDeskSection("trade-discipline-planner");
  }

  function handleBuyCheckClick() {
    if (!onOpenBuyCheck) return;
    playDeskSound("tick");
    onOpenBuyCheck();
  }

  function handleAskChatClick() {
    playDeskSound("tick");
    if (onAskChat) {
      onAskChat();
      return;
    }
    if (!normalizedTicker) return;
    openEvidenceChat({
      ticker: normalizedTicker,
      cardId: leadCardId ?? undefined,
    });
  }

  function handlePinClick() {
    if (!normalizedTicker) return;
    togglePinnedTicker(normalizedTicker);
    playDeskSound("tick");
  }

  function handleReviewedClick() {
    if (!normalizedTicker) return;
    if (isReviewedToday) {
      for (const key of matchingReviewedKeys) {
        toggleReviewed(key);
      }
      playDeskSound("tick");
      return;
    }
    toggleReviewed(canonicalTickerKey || normalizedTicker);
    playDeskSound("complete");
  }

  function handleToggleNotePopover() {
    if (!normalizedTicker) return;
    resetCopiedNoteState();
    if (noteOpen) {
      setOpenNoteForTicker(null);
      return;
    }
    setNoteDraft(savedNote?.note ?? "");
    setNotePopoverPos(computeNotePopoverPosition(noteTriggerRef.current));
    setOpenNoteForTicker(normalizedTicker);
    playDeskSound("tick");
  }

  function handleCloseNotePopover() {
    resetCopiedNoteState();
    setOpenNoteForTicker(null);
    noteTriggerRef.current?.focus();
  }

  function handleQuickSnippet(snippet: string) {
    resetCopiedNoteState();
    setNoteDraft((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) {
        return snippet.slice(0, TICKER_NOTE_MAX_LENGTH);
      }
      if (trimmed.toLowerCase().includes(snippet.toLowerCase())) {
        return prev;
      }
      return `${trimmed} · ${snippet}`.slice(0, TICKER_NOTE_MAX_LENGTH);
    });
    playDeskSound("tick");
    noteTextareaRef.current?.focus();
  }

  function handleSaveNote() {
    if (!normalizedTicker) return;
    saveTickerNote(normalizedTicker, noteDraft);
    playDeskSound("complete");
    resetCopiedNoteState();
    setOpenNoteForTicker(null);
    noteTriggerRef.current?.focus();
  }

  function handleClearNote() {
    if (!normalizedTicker) return;
    removeTickerNote(normalizedTicker);
    setNoteDraft("");
    resetCopiedNoteState();
    playDeskSound("tick");
    setOpenNoteForTicker(null);
    noteTriggerRef.current?.focus();
  }

  const trimmedNoteDraft = noteDraft.trim();
  const isLinkCopied =
    Boolean(normalizedTicker) && copiedLinkTicker === normalizedTicker;
  const isNoteCopied =
    noteOpen &&
    Boolean(trimmedNoteDraft) &&
    copiedNoteState?.ticker === normalizedTicker &&
    copiedNoteState?.text === trimmedNoteDraft;

  async function handleCopyLinkClick() {
    if (!normalizedTicker) return;
    const targetTicker = normalizedTicker;
    const origin =
      typeof window !== "undefined" ? window.location.origin : null;
    const search =
      typeof window !== "undefined" ? window.location.search : null;
    const shareUrl = buildDeskShareUrl(targetTicker, origin, search);
    if (!shareUrl) return;

    copyLinkRequestIdRef.current += 1;
    const requestId = copyLinkRequestIdRef.current;

    let ok = false;
    try {
      ok = await copyTextToClipboard(shareUrl);
    } catch {
      ok = false;
    }

    if (
      !ok ||
      !isMountedRef.current ||
      copyLinkRequestIdRef.current !== requestId ||
      latestNormalizedTickerRef.current !== targetTicker
    ) {
      return;
    }

    playDeskSound("tick");
    setCopiedLinkTicker(targetTicker);

    if (copyLinkTimerRef.current !== null) {
      clearTimeout(copyLinkTimerRef.current);
    }
    copyLinkTimerRef.current = setTimeout(() => {
      copyLinkTimerRef.current = null;
      if (isMountedRef.current) {
        setCopiedLinkTicker((current) =>
          current === targetTicker ? null : current,
        );
      }
    }, COPY_FEEDBACK_RESET_MS);
  }

  async function handleCopyNoteClick() {
    if (!normalizedTicker || !trimmedNoteDraft) return;
    const targetTicker = normalizedTicker;
    const targetDraft = trimmedNoteDraft;
    const payload = `[${targetTicker}] ${targetDraft}`;

    copyNoteRequestIdRef.current += 1;
    const requestId = copyNoteRequestIdRef.current;

    let ok = false;
    try {
      ok = await copyTextToClipboard(payload);
    } catch {
      ok = false;
    }

    if (
      !ok ||
      !isMountedRef.current ||
      copyNoteRequestIdRef.current !== requestId ||
      latestNormalizedTickerRef.current !== targetTicker
    ) {
      return;
    }

    playDeskSound("tick");
    setCopiedNoteState({ ticker: targetTicker, text: targetDraft });

    if (copyNoteTimerRef.current !== null) {
      clearTimeout(copyNoteTimerRef.current);
    }
    copyNoteTimerRef.current = setTimeout(() => {
      copyNoteTimerRef.current = null;
      if (isMountedRef.current) {
        setCopiedNoteState((current) =>
          current &&
          current.ticker === targetTicker &&
          current.text === targetDraft
            ? null
            : current,
        );
      }
    }, COPY_FEEDBACK_RESET_MS);
  }

  const pinned =
    Boolean(normalizedTicker) &&
    pinnedTickers.some((symbol) => symbol === normalizedTicker);
  const hasSavedNote = Boolean(savedNote);

  if (!normalizedTicker) return null;

  return (
    <nav
      data-testid="ticker-desk-jump-bar"
      aria-label={`Section quick-jump navigation for ${normalizedTicker}`}
      className={cn(
        "al-print-hide sticky top-[60px] z-30 min-w-0 max-w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[var(--al-on-surface)] opacity-100 shadow-sm dark:border-slate-700 dark:bg-[#161e2e] print:hidden",
        className,
      )}
      style={{ opacity: 1, isolation: "isolate" }}
    >
      <div
        data-testid="jump-bar-layout"
        className="flex min-w-0 max-w-full flex-col items-stretch gap-2 md:flex-row md:items-center md:justify-between"
      >
        {/* Left: Compact ticker badge + section jump pills */}
        <div
          data-testid="jump-bar-sections-row"
          className="flex w-full min-w-0 max-w-full flex-wrap items-center gap-1.5 md:w-auto md:flex-1"
        >
          <span
            data-testid="jump-bar-ticker-badge"
            className="inline-flex shrink-0 items-center rounded-lg border border-[var(--al-gold)]/40 bg-[var(--al-gold-container)] px-2 py-1 font-mono text-xs font-bold tracking-tight text-[var(--al-gold)]"
          >
            {normalizedTicker}
          </span>

          {ownedHolding ? (
            <Link
              href="/portfolio"
              data-testid="jumpbar-in-book-badge"
              title={`View ${normalizedTicker} (${ownedHolding.shares.toLocaleString("en-US")} sh) in Personal Portfolio Co-Pilot`}
              className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-emerald-500/35 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold leading-tight tabular-nums text-emerald-800 transition-colors hover:border-emerald-600/55 hover:bg-emerald-100/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/55 dark:border-emerald-400/35 dark:bg-[#0f2922] dark:text-emerald-200 dark:hover:border-emerald-400/60 dark:hover:bg-[#14352c]"
            >
              {`In Book · ${ownedHolding.shares.toLocaleString("en-US")} sh`}
            </Link>
          ) : null}

          {armedAlertCount > 0 ? (
            <button
              type="button"
              data-testid="jumpbar-alerts-badge"
              onClick={handleAlertsBadgeClick}
              title={`Jump to Trade Plan — ${armedAlertCount} armed price ${armedAlertCount === 1 ? "alert" : "alerts"} for ${normalizedTicker}`}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[11px] font-semibold leading-tight tabular-nums text-[#7c5a00] transition-[border-color,background-color,color,transform] duration-150 hover:bg-[#fdf3d7] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#2f250f]"
            >
              <BellRing className="size-3 shrink-0" aria-hidden="true" />
              <span>
                {armedAlertCount} {armedAlertCount === 1 ? "Alert" : "Alerts"}
              </span>
            </button>
          ) : null}

          {nextHeld !== null ? (
            <Link
              href={`/tickers?ticker=${encodeURIComponent(nextHeld.nextTicker)}`}
              data-testid="jumpbar-next-held-link"
              onClick={() => playDeskSound("tick")}
              title={
                nextHeld.currentIndex > 0
                  ? `Cycle to next held holding ${nextHeld.nextTicker} (${nextHeld.currentIndex}/${nextHeld.total})`
                  : `Jump to held holding ${nextHeld.nextTicker}`
              }
              className={CYCLER_PILL_CLASS}
            >
              <span>{`Next Held: ${nextHeld.nextTicker}`}</span>
              {nextHeld.currentIndex > 0 ? (
                <>
                  {" "}
                  <span className="text-[var(--al-on-surface-muted)]">
                    {`(${nextHeld.currentIndex}/${nextHeld.total})`}
                  </span>
                </>
              ) : null}
              <ArrowRight className="size-3 shrink-0" aria-hidden="true" />
            </Link>
          ) : nextPinned !== null ? (
            <Link
              href={`/tickers?ticker=${encodeURIComponent(nextPinned.nextTicker)}`}
              data-testid="jumpbar-next-pinned-link"
              onClick={() => playDeskSound("tick")}
              title={
                nextPinned.currentIndex > 0
                  ? `Cycle to next pinned ticker ${nextPinned.nextTicker} (${nextPinned.currentIndex}/${nextPinned.total})`
                  : `Jump to pinned ticker ${nextPinned.nextTicker}`
              }
              className={CYCLER_PILL_CLASS}
            >
              <span>{`Next Pin: ${nextPinned.nextTicker}`}</span>
              {nextPinned.currentIndex > 0 ? (
                <>
                  {" "}
                  <span className="text-[var(--al-on-surface-muted)]">
                    {`(${nextPinned.currentIndex}/${nextPinned.total})`}
                  </span>
                </>
              ) : null}
              <ArrowRight className="size-3 shrink-0" aria-hidden="true" />
            </Link>
          ) : null}

          <div
            aria-label="Decision Desk sections"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-1"
          >
            {visibleSections.map((section) => {
              const isActive = resolvedActiveId === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  data-testid={`jump-bar-pill-${section.id}`}
                  data-section-id={section.id}
                  data-active={isActive ? "true" : "false"}
                  aria-current={isActive ? "location" : undefined}
                  title={
                    section.shortcutHint
                      ? `Jump to ${section.label} (${section.shortcutHint})`
                      : `Jump to ${section.label}`
                  }
                  onClick={() => handleJumpClick(section.id)}
                  className={cn(
                    "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-[border-color,background-color,color,box-shadow,transform] duration-150 active:scale-[0.98]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                    isActive
                      ? "border-[var(--al-gold)]/75 bg-[var(--al-gold-container)] font-semibold text-[var(--al-on-surface)] ring-1 ring-[var(--al-gold)]/55"
                      : "border-slate-200 bg-slate-50 font-medium text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#0f172a]",
                  )}
                >
                  <span>{section.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: 1-click Triage Reviewed, Peer Compare, Buy Check, Ask Chat, Pin & Note utilities */}
        <div
          data-testid="jump-bar-actions-row"
          className="flex w-full min-w-0 max-w-full flex-wrap items-center justify-start gap-1.5 border-t border-slate-200/80 pt-2 dark:border-slate-700/80 md:w-auto md:shrink-0 md:justify-end md:border-t-0 md:pt-0"
        >
          <button
            type="button"
            data-testid="desk-jump-reviewed-btn"
            aria-pressed={isReviewedToday}
            onClick={handleReviewedClick}
            title={
              isReviewedToday
                ? `${normalizedTicker} marked reviewed today (HKT) — click to unmark`
                : `Mark ${normalizedTicker} reviewed in today's HKT triage`
            }
            className={cn(
              "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2",
              isReviewedToday
                ? "border-emerald-500/45 bg-emerald-50 text-emerald-800 hover:border-emerald-600/65 hover:bg-emerald-100 focus-visible:ring-emerald-500/55 dark:border-emerald-400/45 dark:bg-[#0f2922] dark:text-emerald-200 dark:hover:border-emerald-400/70 dark:hover:bg-[#14352c]"
                : "border-slate-200 bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] focus-visible:ring-[var(--al-gold)]/60 dark:border-slate-700 dark:bg-[#0f172a]",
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

          {comparePeer !== null ? (
            <Link
              href={`/tickers?ticker=${encodeURIComponent(normalizedTicker)}&compare=${encodeURIComponent(comparePeer)}`}
              data-testid="desk-jump-compare-peer-link"
              onClick={() => playDeskSound("tick")}
              title={`Compare ${normalizedTicker} vs ${comparePeer} head-to-head`}
              className="al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-[var(--al-on-surface)] transition-[border-color,background-color,color,transform] duration-150 hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:border-slate-700 dark:bg-[#0f172a] dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
            >
              <ArrowLeftRight
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>{`vs ${comparePeer}`}</span>
            </Link>
          ) : null}

          {onOpenBuyCheck ? (
            <button
              type="button"
              data-testid="jump-bar-buy-check-btn"
              onClick={handleBuyCheckClick}
              title={`Open "Should I Buy Now?" Anti-FOMO check for ${normalizedTicker} (B)`}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--al-gold)]/65 bg-[var(--al-gold-container)] px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-[border-color,background-color,color,transform] duration-150 hover:border-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
            >
              <ShieldCheck
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span>Buy Check</span>
              <kbd className="hidden min-w-[1.125rem] items-center justify-center rounded border border-[var(--al-gold)]/45 bg-white px-1 py-0.5 font-mono text-[10px] font-semibold leading-none text-[var(--al-gold)] dark:bg-[#0f172a] sm:inline-flex">
                B
              </kbd>
            </button>
          ) : null}

          <button
            type="button"
            data-testid="jump-bar-ask-chat-btn"
            onClick={handleAskChatClick}
            title={`Open grounded Evidence Chat for ${normalizedTicker}`}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface)] transition-[border-color,background-color,color,transform] duration-150 hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:border-slate-700 dark:bg-[#0f172a]"
          >
            <MessageSquareText
              className="size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span>Ask Chat</span>
          </button>

          <button
            type="button"
            data-testid="jump-bar-copy-link-btn"
            data-copied={isLinkCopied ? "true" : "false"}
            onClick={() => void handleCopyLinkClick()}
            title={
              isLinkCopied
                ? `Copied Decision Desk link for ${normalizedTicker}`
                : `Copy Decision Desk link for ${normalizedTicker}`
            }
            className={cn(
              "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-semibold transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2",
              isLinkCopied
                ? "border-emerald-500/45 bg-emerald-50 text-emerald-800 hover:border-emerald-600/65 hover:bg-emerald-100 focus-visible:ring-emerald-500/55 dark:border-emerald-400/45 dark:bg-[#0f2922] dark:text-emerald-200 dark:hover:border-emerald-400/70 dark:hover:bg-[#14352c]"
                : "border-slate-200 bg-slate-50 text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)] focus-visible:ring-[var(--al-gold)]/60 dark:border-slate-700 dark:bg-[#0f172a]",
            )}
          >
            {isLinkCopied ? (
              <>
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Link2
                  className="size-3.5 shrink-0"
                  style={{ color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>Copy Link</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="jump-bar-pin-btn"
            aria-pressed={pinned}
            onClick={handlePinClick}
            title={
              pinned
                ? "Unpin ticker"
                : "Pin ticker for quick Cmd+K access"
            }
            style={pinned ? { color: "var(--al-gold)" } : undefined}
            className={cn(
              "print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
              pinned
                ? "border-[var(--al-gold)]/65 bg-[var(--al-gold-container)] hover:border-[var(--al-gold)]"
                : "border-slate-200 bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#0f172a]",
            )}
          >
            <Star
              className={cn("size-3.5 shrink-0", pinned && "fill-current")}
              fill={pinned ? "currentColor" : "none"}
              style={pinned ? { color: "var(--al-gold)" } : undefined}
              aria-hidden="true"
            />
            <span>{pinned ? "Pinned" : "Pin"}</span>
          </button>

          <div ref={noteContainerRef} className="relative inline-flex shrink-0">
            <button
              ref={noteTriggerRef}
              type="button"
              data-testid="jump-bar-note-btn"
              aria-expanded={noteOpen}
              aria-haspopup="dialog"
              aria-controls={noteOpen ? "ticker-note-popover" : undefined}
              onClick={handleToggleNotePopover}
              title={
                savedNote
                  ? savedNote.note
                  : `Add a private thesis note for ${normalizedTicker}`
              }
              style={hasSavedNote ? { color: "var(--al-gold)" } : undefined}
              className={cn(
                "print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60",
                hasSavedNote
                  ? "border-[var(--al-gold)]/65 bg-[var(--al-gold-container)] hover:border-[var(--al-gold)]"
                  : "border-slate-200 bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#0f172a]",
              )}
            >
              <NotebookPen
                className="size-3.5 shrink-0"
                style={hasSavedNote ? { color: "var(--al-gold)" } : undefined}
                aria-hidden="true"
              />
              <span>{hasSavedNote ? "Note ✓" : "My Note"}</span>
              {hasSavedNote ? (
                <span
                  data-testid="jump-bar-note-saved-dot"
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: "var(--al-gold)" }}
                />
              ) : null}
            </button>
          </div>
        </div>
      </div>

      {noteOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={notePopoverRef}
              id="ticker-note-popover"
              role="dialog"
              aria-label={`Personal thesis note for ${normalizedTicker}`}
              data-testid="ticker-note-popover"
              className="print:hidden fixed z-[70] w-[min(22rem,calc(100vw-24px))] max-w-[calc(100vw-24px)] max-h-[calc(100vh-24px)] overflow-y-auto rounded-2xl border border-[var(--al-outline)] bg-white text-[var(--al-on-surface)] opacity-100 shadow-2xl dark:border-slate-700 dark:bg-[#161e2e]"
              style={{
                position: "fixed",
                top: notePopoverPos.top,
                ...(notePopoverPos.left != null
                  ? { left: notePopoverPos.left }
                  : { right: notePopoverPos.right ?? 12 }),
                opacity: 1,
                isolation: "isolate",
              }}
            >
              {/* Brushed-gold institutional top hairline */}
              <span
                aria-hidden="true"
                className="pointer-events-none block h-[2px] w-full"
                style={{
                  background:
                    "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
                }}
              />

              {/* Popover header */}
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-700 dark:bg-[#161e2e]">
                <div className="flex min-w-0 items-center gap-1.5">
                  <NotebookPen
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span className="truncate font-mono text-xs font-bold tracking-tight text-[var(--al-on-surface)]">
                    Private Note · {normalizedTicker}
                  </span>
                </div>

                <button
                  type="button"
                  data-testid="ticker-note-close-btn"
                  onClick={handleCloseNotePopover}
                  aria-label="Close personal note editor"
                  className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-100 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:hover:bg-slate-800"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>

              {/* Editor body */}
              <div className="space-y-2.5 bg-white p-3.5 dark:bg-[#161e2e]">
                <textarea
                  ref={noteTextareaRef}
                  data-testid="ticker-note-textarea"
                  aria-label={`Personal thesis note for ${normalizedTicker}`}
                  rows={3}
                  maxLength={TICKER_NOTE_MAX_LENGTH}
                  value={noteDraft}
                  onChange={(e) => {
                    setNoteDraft(e.target.value.slice(0, TICKER_NOTE_MAX_LENGTH));
                    resetCopiedNoteState();
                  }}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault();
                      handleSaveNote();
                    }
                  }}
                  placeholder="Your personal thesis, entry trigger, or anti-panic rule..."
                  className="w-full resize-none rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs leading-5 text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:border-slate-600 dark:bg-[#0f172a]"
                />

                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--al-on-surface-muted)]">
                  <span>100% local · private to your browser</span>
                  <span
                    data-testid="ticker-note-counter"
                    className="shrink-0 font-mono font-semibold tabular-nums"
                    style={
                      noteDraft.length >= TICKER_NOTE_MAX_LENGTH - 20
                        ? { color: "var(--al-gold)" }
                        : undefined
                    }
                  >
                    {noteDraft.length}/{TICKER_NOTE_MAX_LENGTH}
                  </span>
                </div>

                {/* Quick-insert thesis snippets */}
                <div
                  aria-label="Quick thesis snippets"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {QUICK_NOTE_SNIPPETS.map((snippet, index) => (
                    <button
                      key={snippet}
                      type="button"
                      data-testid={`ticker-note-snippet-${index}`}
                      onClick={() => handleQuickSnippet(snippet)}
                      className="inline-flex cursor-pointer items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:border-slate-700 dark:bg-[#0f172a]"
                    >
                      + {snippet}
                    </button>
                  ))}
                </div>

                {/* Footer actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-700">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    {hasSavedNote ? (
                      <button
                        type="button"
                        data-testid="ticker-note-clear-btn"
                        onClick={handleClearNote}
                        className="inline-flex cursor-pointer items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:border-rose-400/60 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:border-slate-700 dark:bg-[#0f172a] dark:hover:text-rose-400"
                      >
                        Clear
                      </button>
                    ) : null}

                    {trimmedNoteDraft.length > 0 ? (
                      <button
                        type="button"
                        data-testid="ticker-note-copy-btn"
                        data-copied={isNoteCopied ? "true" : "false"}
                        onClick={() => void handleCopyNoteClick()}
                        title={
                          isNoteCopied
                            ? `Copied private note for ${normalizedTicker}`
                            : `Copy private note for ${normalizedTicker}`
                        }
                        className={cn(
                          "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2",
                          isNoteCopied
                            ? "border-emerald-500/45 bg-emerald-50 text-emerald-800 hover:border-emerald-600/65 hover:bg-emerald-100 focus-visible:ring-emerald-500/55 dark:border-emerald-400/45 dark:bg-[#0f2922] dark:text-emerald-200 dark:hover:border-emerald-400/70 dark:hover:bg-[#14352c]"
                            : "border-slate-200 bg-slate-50 text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-gold)] focus-visible:ring-[var(--al-gold)]/60 dark:border-slate-700 dark:bg-[#0f172a]",
                        )}
                      >
                        {isNoteCopied ? (
                          <>
                            <Check
                              className="size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy
                              className="size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>Copy Note</span>
                          </>
                        )}
                      </button>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    data-testid="ticker-note-save-btn"
                    onClick={handleSaveNote}
                    title="Save private note (Cmd/Ctrl+Enter)"
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--al-gold)]/70 bg-[var(--al-gold-container)] px-3 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] transition-[border-color,background-color,transform] duration-150 hover:border-[var(--al-gold)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60"
                  >
                    <span>Save Note</span>
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </nav>
  );
}
