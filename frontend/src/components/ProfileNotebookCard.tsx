"use client";

import Link from "next/link";
import type * as React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  MessageSquareText,
  NotebookPen,
  Pencil,
  Plus,
  Scale,
  Search,
  Star,
  Trash2,
  X,
  Zap,
} from "lucide-react";

import { InstantThesisPulseModal } from "@/components/InstantThesisPulseModal";
import {
  openEvidenceChat,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import { playDeskSound } from "@/lib/desk-audio";
import { useMagneticPointerProps } from "@/lib/magnetic-hover";
import { marketForTicker } from "@/lib/market-context";
import {
  removePinnedTicker,
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import { usePortfolioState } from "@/lib/portfolio-store";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  normalizeNoteTicker,
  removeTickerNote,
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
  useTickerNotes,
  type TickerNoteEntry,
} from "@/lib/ticker-notes-store";
import { cn } from "@/lib/utils";
import type { SignalCard } from "@/types/api";

const EMPTY_PULSE_CARDS: SignalCard[] = [];
const EMPTY_PINNED_SET: ReadonlySet<string> = new Set();

export type NotebookSortMode = "newest" | "alpha" | "pinned" | "longest";

interface NotebookSortOption {
  readonly id: NotebookSortMode;
  readonly label: string;
}

const NOTEBOOK_SORT_OPTIONS: readonly NotebookSortOption[] = [
  { id: "newest", label: "Newest" },
  { id: "alpha", label: "A–Z" },
  { id: "pinned", label: "Pinned First" },
  { id: "longest", label: "Longest" },
] as const;

export interface ProfileNotebookCardProps {
  /** Optional fixed Date override for deterministic export timestamps in tests. */
  now?: Date;
}

function resolveIsoDate(now?: Date): string {
  const safe =
    now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  return safe.toISOString().slice(0, 10);
}

function formatUpdatedIsoDate(updatedAt: string): string {
  const trimmed = (updatedAt ?? "").trim();
  if (!trimmed) return "—";
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed.slice(0, 10) || "—";
  }
  return parsed.toISOString().slice(0, 10);
}

function parseTimestampMs(updatedAt: string): number {
  const ms = Date.parse(updatedAt ?? "");
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Pure non-mutating sort helper for private investment notebook entries.
 * Supports `"newest"`, `"alpha"`, `"pinned"`, and `"longest"` ordering with
 * deterministic tie-breaking (newest `updatedAt` descending, then ticker A–Z).
 */
export function sortPrivateNotebookEntries(
  entries: readonly TickerNoteEntry[],
  mode: NotebookSortMode,
  pinnedTickers: ReadonlySet<string>,
): TickerNoteEntry[] {
  const copy = [...entries];
  if (copy.length <= 1) return copy;

  const compareNewestThenTicker = (
    a: TickerNoteEntry,
    b: TickerNoteEntry,
  ): number => {
    const diff = parseTimestampMs(b.updatedAt) - parseTimestampMs(a.updatedAt);
    if (diff !== 0) return diff;
    return a.ticker.localeCompare(b.ticker);
  };

  switch (mode) {
    case "alpha":
      return copy.sort((a, b) => {
        const cmp = a.ticker.localeCompare(b.ticker);
        if (cmp !== 0) return cmp;
        return parseTimestampMs(b.updatedAt) - parseTimestampMs(a.updatedAt);
      });

    case "pinned": {
      const normalizedPinned = new Set<string>();
      for (const raw of pinnedTickers) {
        normalizedPinned.add(raw);
        const canonical = normalizeNoteTicker(raw);
        if (canonical) {
          normalizedPinned.add(canonical);
        }
      }
      const isEntryPinned = (entry: TickerNoteEntry): boolean =>
        normalizedPinned.has(entry.ticker) ||
        normalizedPinned.has(normalizeNoteTicker(entry.ticker));

      return copy.sort((a, b) => {
        const aPinned = isEntryPinned(a);
        const bPinned = isEntryPinned(b);
        if (aPinned !== bPinned) return aPinned ? -1 : 1;
        return compareNewestThenTicker(a, b);
      });
    }

    case "longest":
      return copy.sort((a, b) => {
        const lenDiff =
          (b.note ?? "").trim().length - (a.note ?? "").trim().length;
        if (lenDiff !== 0) return lenDiff;
        return compareNewestThenTicker(a, b);
      });

    case "newest":
    default:
      return copy.sort(compareNewestThenTicker);
  }
}

function sortNotesDescending(
  notes: readonly TickerNoteEntry[],
): TickerNoteEntry[] {
  return sortPrivateNotebookEntries(notes, "newest", EMPTY_PINNED_SET);
}

function escapeMarkdownTableCell(value: string): string {
  return value
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replaceAll("|", "\\|");
}

function resolveMarketTag(ticker: string): "HKEX" | "US" {
  return marketForTicker(ticker) === "hk" ? "HKEX" : "US";
}

export interface NotebookTemplateChip {
  readonly id: "support" | "earnings" | "trim" | "risk";
  readonly label: string;
  readonly prefix: string;
}

export const NOTEBOOK_TEMPLATE_CHIPS: readonly NotebookTemplateChip[] = [
  { id: "support", label: "Support Zone", prefix: "Support buy zone: " },
  { id: "earnings", label: "Earnings Watch", prefix: "Earnings catalyst: " },
  { id: "trim", label: "Trim Target", prefix: "Trim target: " },
  { id: "risk", label: "Thesis Risk", prefix: "Key invalidation risk: " },
] as const;

type NotebookMarketFilter = "all" | "hk" | "us" | "in_book" | "pinned";

function applyNotebookTemplatePrefix(current: string, prefix: string): string {
  const trimmedStart = current.trimStart();
  if (!trimmedStart) {
    return prefix.slice(0, TICKER_NOTE_MAX_LENGTH);
  }
  if (trimmedStart.toLowerCase().startsWith(prefix.toLowerCase())) {
    return trimmedStart.slice(0, TICKER_NOTE_MAX_LENGTH);
  }
  return `${prefix}${trimmedStart}`.slice(0, TICKER_NOTE_MAX_LENGTH);
}

export interface PrivateNotebookMarkdownOptions {
  /** Preserve the caller's entry order instead of re-sorting newest-descending. */
  preserveOrder?: boolean;
}

export interface NotebookComparePair {
  primary: string;
  secondary: string;
  href: string;
  label: string;
}

/**
 * Pure helper building a crisp Evidence Chat stress-test prompt referencing
 * the user's saved per-ticker thesis note.
 */
export function buildNotebookRowAskPrompt(
  entry: Pick<TickerNoteEntry, "ticker" | "note">,
): string {
  const ticker =
    normalizeNoteTicker(entry.ticker) || entry.ticker.trim().toUpperCase();
  const trimmedNote = (entry.note ?? "").replace(/[\r\n]+/g, " ").trim();
  if (!trimmedNote) {
    return `Stress-test my thesis on ${ticker} — what live evidence supports or invalidates it today?`;
  }
  return `Stress-test my thesis note on ${ticker}: "${trimmedNote}" — what live evidence supports or invalidates it today?`;
}

/**
 * Pure helper resolving the first 2 distinct visible tickers in `entries` order
 * into a side-by-side Decision Desk comparison pair, or `null` when fewer than 2
 * distinct tickers exist.
 */
export function resolveNotebookComparePair(
  entries: readonly Pick<TickerNoteEntry, "ticker">[],
): NotebookComparePair | null {
  const distinct: string[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const sym = normalizeNoteTicker(entry.ticker);
    if (!sym || seen.has(sym)) continue;
    seen.add(sym);
    distinct.push(sym);
    if (distinct.length === 2) break;
  }
  if (distinct.length < 2) return null;
  const [primary, secondary] = distinct;
  return {
    primary,
    secondary,
    href: `/tickers?ticker=${encodeURIComponent(primary)}&compare=${encodeURIComponent(secondary)}`,
    label: `Compare ${primary} vs ${secondary}`,
  };
}

/**
 * Pure Markdown exporter producing a Notion / Obsidian / Apple Notes-ready
 * summary of all saved private per-ticker investment thesis notes.
 */
export function buildPrivateNotebookMarkdown(
  notes: readonly TickerNoteEntry[],
  now?: Date,
  options?: PrivateNotebookMarkdownOptions,
): string {
  const isoDate = resolveIsoDate(now);
  const sorted = options?.preserveOrder
    ? [...notes]
    : sortNotesDescending(notes);

  const lines: string[] = [
    `# MarketPulse Private Investment Notebook (${isoDate})`,
    "",
    "| Ticker | Market | Personal Thesis Note | Updated |",
    "| --- | --- | --- | --- |",
  ];

  if (sorted.length === 0) {
    lines.push("| — | — | No private ticker notes saved yet. | — |");
  } else {
    for (const entry of sorted) {
      const marketTag = resolveMarketTag(entry.ticker);
      const updated = formatUpdatedIsoDate(entry.updatedAt);
      lines.push(
        `| ${escapeMarkdownTableCell(entry.ticker)} | ${marketTag} | ${escapeMarkdownTableCell(entry.note)} | ${escapeMarkdownTableCell(updated)} |`,
      );
    }
  }

  lines.push("");
  lines.push(
    "> Generated by MarketPulse · Private Local Investment Notebook · Not financial advice.",
  );

  return lines.join("\n");
}

/**
 * Triggers a clean client-side `.md` Blob download (`marketpulse-notebook-YYYY-MM-DD.md`)
 * ready for Obsidian vault drop-in or Notion Markdown import, safely revoking the object URL.
 * Returns `true` when initiated cleanly in a browser environment, or `false` in SSR/non-browser contexts.
 */
export function downloadPrivateNotebookMarkdown(
  notes: readonly TickerNoteEntry[],
  now?: Date,
  options?: PrivateNotebookMarkdownOptions,
): boolean {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    !document.body ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return false;
  }

  const markdown = buildPrivateNotebookMarkdown(notes, now, options);
  const filename = `marketpulse-notebook-${resolveIsoDate(now)}.md`;
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    if (link.parentNode) {
      link.parentNode.removeChild(link);
    }
    if (typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(url);
    }
  }
  return true;
}

export function ProfileNotebookCard({ now }: ProfileNotebookCardProps = {}) {
  const notesMap = useTickerNotes();
  const portfolio = usePortfolioState();
  const pinnedTickers = usePinnedTickers();
  const magneticCardProps = useMagneticPointerProps<HTMLElement>();

  const [addTicker, setAddTicker] = useState("");
  const [addText, setAddText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [marketFilter, setMarketFilter] = useState<NotebookMarketFilter>("all");
  const [sortMode, setSortMode] = useState<NotebookSortMode>("newest");
  const [editingTicker, setEditingTicker] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [copiedNotebook, setCopiedNotebook] = useState(false);
  const [copiedRowTicker, setCopiedRowTicker] = useState<string | null>(null);
  const [downloadedNotebook, setDownloadedNotebook] = useState(false);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [blitzTicker, setBlitzTicker] = useState<string | null>(null);
  const [blitzQueue, setBlitzQueue] = useState<string[] | null>(null);

  const addTextInputRef = useRef<HTMLInputElement>(null);
  const mountedRef = useRef(true);
  const copyTimerRef = useRef<number | null>(null);
  const rowCopyTimerRef = useRef<number | null>(null);
  const rowCopyRequestIdRef = useRef(0);
  const downloadTimerRef = useRef<number | null>(null);
  const clearConfirmTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      rowCopyRequestIdRef.current += 1;
      if (typeof window !== "undefined") {
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
          copyTimerRef.current = null;
        }
        if (rowCopyTimerRef.current !== null) {
          window.clearTimeout(rowCopyTimerRef.current);
          rowCopyTimerRef.current = null;
        }
        if (downloadTimerRef.current !== null) {
          window.clearTimeout(downloadTimerRef.current);
          downloadTimerRef.current = null;
        }
        if (clearConfirmTimerRef.current !== null) {
          window.clearTimeout(clearConfirmTimerRef.current);
          clearConfirmTimerRef.current = null;
        }
      }
    };
  }, []);

  const notes = useMemo(
    () => sortNotesDescending(Object.values(notesMap)),
    [notesMap],
  );

  const ownedTickerSet = useMemo(() => {
    const set = new Set<string>();
    for (const holding of portfolio.holdings) {
      if (!Number.isFinite(holding.shares) || holding.shares <= 0) continue;
      const sym = normalizeNoteTicker(holding.ticker);
      if (sym) {
        set.add(sym);
      }
    }
    return set;
  }, [portfolio.holdings]);

  const pinnedTickerSet = useMemo(() => {
    const set = new Set<string>();
    for (const raw of pinnedTickers) {
      const sym = normalizeNoteTicker(raw);
      if (sym) {
        set.add(sym);
      }
    }
    return set;
  }, [pinnedTickers]);

  const marketCounts = useMemo(() => {
    let hk = 0;
    let us = 0;
    let inBook = 0;
    let pinned = 0;
    for (const entry of notes) {
      const canonical = normalizeNoteTicker(entry.ticker);
      if (marketForTicker(entry.ticker) === "hk") {
        hk += 1;
      } else {
        us += 1;
      }
      if (ownedTickerSet.has(canonical)) {
        inBook += 1;
      }
      if (pinnedTickerSet.has(canonical)) {
        pinned += 1;
      }
    }
    return { all: notes.length, hk, us, inBook, pinned };
  }, [notes, ownedTickerSet, pinnedTickerSet]);

  const ownedNoteCount = marketCounts.inBook;
  const pinnedNoteCount = marketCounts.pinned;

  const [prevPinnedNoteCount, setPrevPinnedNoteCount] =
    useState(pinnedNoteCount);
  if (prevPinnedNoteCount !== pinnedNoteCount) {
    setPrevPinnedNoteCount(pinnedNoteCount);
    if (pinnedNoteCount === 0 && marketFilter === "pinned") {
      setMarketFilter("all");
    }
  }

  const effectiveMarketFilter: NotebookMarketFilter =
    notes.length < 2
      ? "all"
      : marketFilter === "in_book" && ownedNoteCount === 0
        ? "all"
        : marketFilter === "pinned" && pinnedNoteCount === 0
          ? "all"
          : marketFilter;

  const sortedNotes = useMemo(
    () => sortPrivateNotebookEntries(notes, sortMode, pinnedTickerSet),
    [notes, sortMode, pinnedTickerSet],
  );

  const filteredNotes = useMemo(() => {
    const byMarket =
      effectiveMarketFilter === "all"
        ? notes
        : effectiveMarketFilter === "in_book"
          ? notes.filter((entry) =>
              ownedTickerSet.has(normalizeNoteTicker(entry.ticker)),
            )
          : effectiveMarketFilter === "pinned"
            ? notes.filter((entry) =>
                pinnedTickerSet.has(normalizeNoteTicker(entry.ticker)),
              )
            : notes.filter((entry) =>
                effectiveMarketFilter === "hk"
                  ? marketForTicker(entry.ticker) === "hk"
                  : marketForTicker(entry.ticker) !== "hk",
              );

    const rawQuery = searchQuery.trim();
    const matched =
      !rawQuery || notes.length < 2
        ? byMarket
        : (() => {
            const qLower = rawQuery.toLowerCase();
            const normalizedQueryTicker =
              normalizeNoteTicker(rawQuery).toLowerCase();

            return byMarket.filter((entry) => {
              const tickerLower = entry.ticker.toLowerCase();
              const noteLower = entry.note.toLowerCase();
              if (tickerLower.includes(qLower) || noteLower.includes(qLower)) {
                return true;
              }
              if (
                normalizedQueryTicker &&
                tickerLower.includes(normalizedQueryTicker)
              ) {
                return true;
              }
              return false;
            });
          })();

    return sortPrivateNotebookEntries(matched, sortMode, pinnedTickerSet);
  }, [
    notes,
    effectiveMarketFilter,
    ownedTickerSet,
    pinnedTickerSet,
    searchQuery,
    sortMode,
  ]);

  const visibleNoteTickers = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const entry of filteredNotes) {
      const sym = normalizeNoteTicker(entry.ticker);
      if (!sym || seen.has(sym)) continue;
      seen.add(sym);
      out.push(sym);
    }
    return out;
  }, [filteredNotes]);

  const notebookComparePair = useMemo(
    () => resolveNotebookComparePair(filteredNotes),
    [filteredNotes],
  );

  const normalizedAddPreview = useMemo(
    () => normalizeNoteTicker(addTicker),
    [addTicker],
  );
  const canSubmitAdd = Boolean(normalizedAddPreview && addText.trim());

  const handleAddSubmit = useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const normalized = normalizeNoteTicker(addTicker);
      const trimmedNote = addText.trim();
      if (!normalized || !trimmedNote) return;

      const saved = saveTickerNote(normalized, trimmedNote, now);
      if (!saved) return;

      playDeskSound("complete");
      setAddTicker("");
      setAddText("");
      setConfirmingClear(false);
    },
    [addTicker, addText, now],
  );

  const handleCopyNotebook = useCallback(async () => {
    if (sortedNotes.length === 0) return;
    const markdown = buildPrivateNotebookMarkdown(sortedNotes, now, {
      preserveOrder: true,
    });
    await copyTextToClipboard(markdown);
    playDeskSound("tick");

    if (!mountedRef.current) return;
    setCopiedNotebook(true);

    if (typeof window !== "undefined") {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setCopiedNotebook(false);
        }
        copyTimerRef.current = null;
      }, 2000);
    }
  }, [sortedNotes, now]);

  const handleDownloadNotebook = useCallback(() => {
    if (sortedNotes.length === 0) return;
    const ok = downloadPrivateNotebookMarkdown(sortedNotes, now, {
      preserveOrder: true,
    });
    if (!ok) return;
    playDeskSound("tick");

    if (!mountedRef.current) return;
    setDownloadedNotebook(true);

    if (typeof window !== "undefined") {
      if (downloadTimerRef.current !== null) {
        window.clearTimeout(downloadTimerRef.current);
      }
      downloadTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setDownloadedNotebook(false);
        }
        downloadTimerRef.current = null;
      }, 2000);
    }
  }, [sortedNotes, now]);

  const handleApplyTemplate = useCallback((prefix: string) => {
    setAddText((prev) => applyNotebookTemplatePrefix(prev, prefix));
    playDeskSound("tick");
    addTextInputRef.current?.focus();
  }, []);

  const handleSelectMarketFilter = useCallback(
    (next: NotebookMarketFilter) => {
      setMarketFilter(next);
      playDeskSound("tick");
    },
    [],
  );

  const handleSelectSortMode = useCallback(
    (next: NotebookSortMode) => {
      if (next === sortMode) return;
      setSortMode(next);
      playDeskSound("tick");
    },
    [sortMode],
  );

  const handleClearAllClick = useCallback(() => {
    if (notes.length === 0) return;

    if (!confirmingClear) {
      setConfirmingClear(true);
      playDeskSound("tick");
      if (typeof window !== "undefined") {
        if (clearConfirmTimerRef.current !== null) {
          window.clearTimeout(clearConfirmTimerRef.current);
        }
        clearConfirmTimerRef.current = window.setTimeout(() => {
          if (mountedRef.current) {
            setConfirmingClear(false);
          }
          clearConfirmTimerRef.current = null;
        }, 4000);
      }
      return;
    }

    rowCopyRequestIdRef.current += 1;
    if (typeof window !== "undefined") {
      if (clearConfirmTimerRef.current !== null) {
        window.clearTimeout(clearConfirmTimerRef.current);
        clearConfirmTimerRef.current = null;
      }
      if (downloadTimerRef.current !== null) {
        window.clearTimeout(downloadTimerRef.current);
        downloadTimerRef.current = null;
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (rowCopyTimerRef.current !== null) {
        window.clearTimeout(rowCopyTimerRef.current);
        rowCopyTimerRef.current = null;
      }
    }
    clearTickerNotes();
    playDeskSound("tick");
    setConfirmingClear(false);
    setCopiedNotebook(false);
    setCopiedRowTicker(null);
    setDownloadedNotebook(false);
    setEditingTicker(null);
    setEditDraft("");
    setSearchQuery("");
    setMarketFilter("all");
    setSortMode("newest");
    setBlitzTicker(null);
    setBlitzQueue(null);
  }, [confirmingClear, notes.length]);

  const handleCancelClearAll = useCallback(() => {
    if (clearConfirmTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(clearConfirmTimerRef.current);
      clearConfirmTimerRef.current = null;
    }
    setConfirmingClear(false);
  }, []);

  const handleStartEdit = useCallback((entry: TickerNoteEntry) => {
    setEditingTicker(entry.ticker);
    setEditDraft(entry.note);
    setConfirmingClear(false);
  }, []);

  const handleCancelEdit = useCallback(() => {
    setEditingTicker(null);
    setEditDraft("");
  }, []);

  const handleSaveEdit = useCallback(
    (ticker: string) => {
      const trimmed = editDraft.trim();
      if (!trimmed) return;
      saveTickerNote(ticker, trimmed, now);
      playDeskSound("complete");
      setEditingTicker(null);
      setEditDraft("");
    },
    [editDraft, now],
  );

  const handleDeleteRow = useCallback(
    (ticker: string) => {
      removeTickerNote(ticker);
      playDeskSound("tick");
      if (editingTicker === ticker) {
        setEditingTicker(null);
        setEditDraft("");
      }
      if (copiedRowTicker === ticker) {
        rowCopyRequestIdRef.current += 1;
        if (rowCopyTimerRef.current !== null && typeof window !== "undefined") {
          window.clearTimeout(rowCopyTimerRef.current);
          rowCopyTimerRef.current = null;
        }
        setCopiedRowTicker(null);
      }
    },
    [editingTicker, copiedRowTicker],
  );

  const handleCopyRow = useCallback(async (entry: TickerNoteEntry) => {
    const payload = `[${entry.ticker}] ${entry.note}`;
    const requestId = ++rowCopyRequestIdRef.current;
    let copied = false;
    try {
      copied = await copyTextToClipboard(payload);
    } catch {
      copied = false;
    }
    if (
      !copied ||
      !mountedRef.current ||
      requestId !== rowCopyRequestIdRef.current
    ) {
      return;
    }

    playDeskSound("complete");
    setCopiedRowTicker(entry.ticker);

    if (typeof window !== "undefined") {
      if (rowCopyTimerRef.current !== null) {
        window.clearTimeout(rowCopyTimerRef.current);
      }
      const targetTicker = entry.ticker;
      rowCopyTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setCopiedRowTicker((current) =>
            current === targetTicker ? null : current,
          );
        }
        rowCopyTimerRef.current = null;
      }, 2000);
    }
  }, []);

  const handleAskRowChat = useCallback((entry: TickerNoteEntry) => {
    const prompt = buildNotebookRowAskPrompt(entry);
    const detail: OpenEvidenceChatDetail & { prompt: string } = {
      ticker: entry.ticker,
      prompt,
    };
    openEvidenceChat(detail);
    playDeskSound("tick");
  }, []);

  const handleClearSearch = useCallback(() => {
    setSearchQuery("");
    playDeskSound("tick");
  }, []);

  const handleClearAllFilters = useCallback(() => {
    setSearchQuery("");
    setMarketFilter("all");
    playDeskSound("tick");
  }, []);

  const handleTogglePin = useCallback(
    (ticker: string) => {
      const canonical = normalizeNoteTicker(ticker);
      if (!canonical) return;
      const matchingRaw = pinnedTickers.filter(
        (raw) => normalizeNoteTicker(raw) === canonical,
      );
      if (matchingRaw.length > 0) {
        for (const raw of matchingRaw) {
          removePinnedTicker(raw);
        }
      } else {
        togglePinnedTicker(canonical);
      }
      playDeskSound("tick");
    },
    [pinnedTickers],
  );

  const handleStartBlitz = useCallback(() => {
    if (visibleNoteTickers.length === 0) return;
    const snapshot = [...visibleNoteTickers];
    playDeskSound("tick");
    setBlitzQueue(snapshot);
    setBlitzTicker(snapshot[0] ?? null);
  }, [visibleNoteTickers]);

  const handleNavigateBlitz = useCallback((nextTicker: string) => {
    const cleaned = nextTicker.trim().toUpperCase();
    if (!cleaned) return;
    setBlitzTicker(cleaned);
  }, []);

  const handleCloseBlitz = useCallback(() => {
    setBlitzTicker(null);
    setBlitzQueue(null);
  }, []);

  const filterPills = useMemo((): ReadonlyArray<{
    readonly id: NotebookMarketFilter;
    readonly label: string;
    readonly testId: string;
  }> => {
    const base: Array<{
      readonly id: NotebookMarketFilter;
      readonly label: string;
      readonly testId: string;
    }> = [
      {
        id: "all",
        label: `All (${marketCounts.all})`,
        testId: "notebook-filter-all",
      },
      {
        id: "hk",
        label: `HKEX (${marketCounts.hk})`,
        testId: "notebook-filter-hk",
      },
      {
        id: "us",
        label: `US (${marketCounts.us})`,
        testId: "notebook-filter-us",
      },
    ];
    if (ownedNoteCount > 0) {
      base.push({
        id: "in_book",
        label: `In Book (${ownedNoteCount})`,
        testId: "notebook-filter-in-book",
      });
    }
    return base;
  }, [marketCounts.all, marketCounts.hk, marketCounts.us, ownedNoteCount]);

  return (
    <section
      id="private-notebook"
      data-testid="profile-notebook-card"
      aria-label="Private Investment Notebook"
      {...magneticCardProps}
      className="al-magnetic-card scroll-mt-24 min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--al-outline)] bg-white shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e]"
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
        {/* Header Row */}
        <div className="flex min-w-0 max-w-full flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="al-eyebrow flex min-w-0 flex-wrap items-center gap-1.5">
              <NotebookPen
                className="size-3.5 shrink-0"
                style={{ color: "var(--al-gold)" }}
                aria-hidden="true"
              />
              <span className="min-w-0 break-words">
                PRIVATE THESIS LEDGER · US &amp; HKEX
              </span>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[var(--al-on-surface)] sm:text-lg">
                Private Investment Notebook
              </h2>
              <span
                data-testid="notebook-count-badge"
                className="inline-flex shrink-0 items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--al-on-surface)] dark:bg-[#0f172a]"
              >
                {notes.length} saved
              </span>
            </div>
            <p
              className="text-xs leading-5"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Centralized per-ticker entry triggers, thesis reminders, and
              anti-panic rules across US &amp; HKEX — synced live with Decision
              Desk and stored 100% locally.
            </p>
          </div>

          {notes.length > 0 ? (
            <div className="flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2 print:hidden">
              {visibleNoteTickers.length > 0 ? (
                <button
                  type="button"
                  data-testid="notebook-blitz-btn"
                  onClick={handleStartBlitz}
                  title={`Open 30s Instant Thesis Blitz across ${visibleNoteTickers.length} visible noted ${visibleNoteTickers.length === 1 ? "ticker" : "tickers"}`}
                  className="al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-xs font-semibold tabular-nums text-[#7c5a00] transition-colors duration-150 hover:bg-[#fdf2d4] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910]"
                >
                  <Zap className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Blitz Noted ({visibleNoteTickers.length})</span>
                </button>
              ) : null}

              {notebookComparePair ? (
                <Link
                  href={notebookComparePair.href}
                  data-testid="notebook-compare-top2-btn"
                  onClick={() => playDeskSound("tick")}
                  title={`Open side-by-side Decision Desk comparison: ${notebookComparePair.primary} vs ${notebookComparePair.secondary}`}
                  className="al-print-hide print:hidden inline-flex max-w-full shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--al-on-surface)] transition-colors duration-150 hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 dark:bg-[#161e2e] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
                >
                  <Scale
                    className="size-3.5 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{notebookComparePair.label}</span>
                </Link>
              ) : null}

              <button
                type="button"
                data-testid="notebook-copy-btn"
                onClick={() => void handleCopyNotebook()}
                className="al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                style={
                  copiedNotebook
                    ? {
                        backgroundColor: "var(--al-green-bg)",
                        color: "var(--al-green-fg)",
                        borderColor:
                          "color-mix(in srgb, var(--al-bullish) 35%, transparent)",
                      }
                    : undefined
                }
              >
                {copiedNotebook ? (
                  <span>✓ Copied</span>
                ) : (
                  <>
                    <Copy
                      className="size-3.5 shrink-0"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden="true"
                    />
                    <span>Copy Notebook</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="notebook-download-md-btn"
                disabled={notes.length === 0}
                onClick={handleDownloadNotebook}
                className={cn(
                  "al-print-hide print:hidden inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 disabled:cursor-not-allowed disabled:opacity-50",
                  downloadedNotebook
                    ? "border-emerald-500/35 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-[#0f2922] dark:text-emerald-200"
                    : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                )}
              >
                {downloadedNotebook ? (
                  <>
                    <Check className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>Saved .md</span>
                  </>
                ) : (
                  <>
                    <Download
                      className="size-3.5 shrink-0"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden="true"
                    />
                    <span>Download (.md)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="notebook-clear-all-btn"
                onClick={handleClearAllClick}
                className={cn(
                  "al-chip-btn al-print-hide print:hidden max-w-full whitespace-nowrap px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                  confirmingClear &&
                    "border-rose-500/45 bg-rose-50 text-rose-700 dark:border-rose-500/45 dark:bg-[#2b141a] dark:text-rose-200",
                )}
              >
                <Trash2 className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{confirmingClear ? "Confirm Clear" : "Clear All"}</span>
              </button>

              {confirmingClear ? (
                <button
                  type="button"
                  data-testid="notebook-clear-cancel-btn"
                  onClick={handleCancelClearAll}
                  aria-label="Cancel clear all notes"
                  className="al-chip-btn al-print-hide print:hidden px-2.5 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55"
                >
                  Cancel
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Quick Add Note Form */}
        <form
          data-testid="notebook-add-form"
          onSubmit={handleAddSubmit}
          className="al-print-hide print:hidden min-w-0 max-w-full space-y-2 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3 dark:bg-[#0f172a]"
        >
          <div className="flex min-w-0 max-w-full flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              data-testid="notebook-add-ticker"
              aria-label="Ticker symbol"
              value={addTicker}
              maxLength={16}
              onChange={(e) => setAddTicker(e.target.value)}
              placeholder="NVDA or 700"
              className={cn(
                "h-9 w-full min-w-0 shrink-0 rounded-lg border border-[var(--al-outline)] bg-white px-3 font-mono text-xs font-semibold uppercase text-[var(--al-on-surface)] sm:w-32 dark:bg-[#161e2e]",
                "placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-[var(--al-on-surface-muted)]",
                "focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/30",
              )}
            />

            <input
              ref={addTextInputRef}
              type="text"
              data-testid="notebook-add-text"
              aria-label="Private thesis note"
              value={addText}
              maxLength={TICKER_NOTE_MAX_LENGTH}
              onChange={(e) => setAddText(e.target.value)}
              placeholder="Private entry trigger, thesis, or anti-panic rule..."
              className={cn(
                "h-9 min-h-9 w-full min-w-0 shrink-0 rounded-lg border border-[var(--al-outline)] bg-white px-3 text-xs text-[var(--al-on-surface)] sm:flex-1 sm:shrink dark:bg-[#161e2e]",
                "placeholder:text-[var(--al-on-surface-muted)]",
                "focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/30",
              )}
            />

            <button
              type="submit"
              data-testid="notebook-add-submit"
              disabled={!canSubmitAdd}
              className={cn(
                "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-opacity",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                canSubmitAdd
                  ? "al-gold-gradient cursor-pointer shadow-xs"
                  : "cursor-not-allowed border border-[var(--al-outline)] bg-slate-100 text-[var(--al-on-surface-muted)] opacity-60 dark:bg-[#161e2e]",
              )}
              style={canSubmitAdd ? { color: "var(--al-gold-on)" } : undefined}
            >
              <Plus className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Add Note</span>
            </button>
          </div>

          {/* 1-Tap Quick-Template Starter Chips */}
          <div
            data-testid="notebook-template-chips"
            className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
          >
            <span
              className="shrink-0 text-[11px] font-medium"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Quick starters:
            </span>
            {NOTEBOOK_TEMPLATE_CHIPS.map((chip) => (
              <button
                key={chip.id}
                type="button"
                data-testid={`notebook-template-${chip.id}`}
                onClick={() => handleApplyTemplate(chip.prefix)}
                className="inline-flex max-w-full cursor-pointer items-center rounded-full border border-[var(--al-outline)] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[var(--al-on-surface-muted)] whitespace-nowrap transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
              >
                {chip.label}
              </button>
            ))}
          </div>

          {addTicker.trim() || addText.length > 0 ? (
            <div
              className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-[11px]"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              <span className="min-w-0 truncate">
                {normalizedAddPreview ? (
                  <>
                    Saves under{" "}
                    <strong className="font-mono font-semibold text-[var(--al-on-surface)]">
                      {normalizedAddPreview}
                    </strong>{" "}
                    ({resolveMarketTag(normalizedAddPreview)})
                  </>
                ) : (
                  "Enter a valid US ticker or HKEX stock code"
                )}
              </span>
              <span className="shrink-0 font-mono tabular-nums">
                {addText.length}/{TICKER_NOTE_MAX_LENGTH}
              </span>
            </div>
          ) : null}
        </form>

        {/* Market Filter Pills + Instant Search Input (shown when >= 2 notes) */}
        {notes.length >= 2 ? (
          <div className="al-print-hide print:hidden min-w-0 max-w-full space-y-2">
            <div
              role="group"
              aria-label="Filter notes by market"
              data-testid="notebook-market-filter-group"
              className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {filterPills.map((pill) => {
                const isActive = effectiveMarketFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    data-testid={pill.testId}
                    aria-pressed={isActive}
                    data-active={isActive ? "true" : "false"}
                    onClick={() => handleSelectMarketFilter(pill.id)}
                    className={cn(
                      "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      isActive
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                    )}
                  >
                    {pill.label}
                  </button>
                );
              })}

              {pinnedNoteCount > 0 ? (
                <button
                  type="button"
                  data-testid="notebook-filter-pinned"
                  aria-pressed={effectiveMarketFilter === "pinned"}
                  data-active={
                    effectiveMarketFilter === "pinned" ? "true" : "false"
                  }
                  onClick={() =>
                    handleSelectMarketFilter(
                      effectiveMarketFilter === "pinned" ? "all" : "pinned",
                    )
                  }
                  className={cn(
                    "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                    effectiveMarketFilter === "pinned"
                      ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                      : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                  )}
                >
                  <Star
                    className={cn(
                      "size-3 shrink-0",
                      effectiveMarketFilter === "pinned" && "fill-current",
                    )}
                    aria-hidden="true"
                  />
                  <span>Pinned ({pinnedNoteCount})</span>
                </button>
              ) : null}
            </div>

            <div
              role="group"
              aria-label="Sort private ticker notes"
              data-testid="notebook-sort-bar"
              className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              <span className="shrink-0 text-[11px] font-medium text-[var(--al-on-surface-muted)]">
                Sort
              </span>
              {NOTEBOOK_SORT_OPTIONS.map((opt) => {
                const isActive = sortMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`notebook-sort-${opt.id}`}
                    aria-pressed={isActive}
                    data-active={isActive ? "true" : "false"}
                    onClick={() => handleSelectSortMode(opt.id)}
                    className={cn(
                      "al-print-hide print:hidden inline-flex max-w-full shrink-0 cursor-pointer items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                      isActive
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/50 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="al-print-hide print:hidden relative flex min-w-0 max-w-full items-center">
              <Search
                className="pointer-events-none absolute left-3 size-3.5 shrink-0"
                style={{ color: "var(--al-on-surface-muted)" }}
                aria-hidden="true"
              />
              <input
                type="text"
                data-testid="notebook-search-input"
                aria-label="Search private ticker notes"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter notes by ticker (e.g. NVDA, 0700.HK) or keyword..."
                className={cn(
                  "h-9 w-full min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 pl-9 pr-9 text-xs text-[var(--al-on-surface)] dark:bg-[#0f172a]",
                  "placeholder:text-[var(--al-on-surface-muted)]",
                  "focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/30",
                )}
              />
              {searchQuery.length > 0 ? (
                <button
                  type="button"
                  data-testid="notebook-search-clear"
                  aria-label="Clear search filter"
                  onClick={handleClearSearch}
                  className="absolute right-2 inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-200/70 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:hover:bg-slate-800"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Notes Ledger or Empty State */}
        {notes.length === 0 ? (
          <div
            data-testid="notebook-empty-state"
            className="min-w-0 max-w-full rounded-xl border border-dashed border-[var(--al-outline)] bg-slate-50/70 px-4 py-5 text-center text-xs leading-5 dark:bg-[#0f172a]/70"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            No private ticker notes yet — add one above or from any Decision
            Desk jump bar.
          </div>
        ) : filteredNotes.length === 0 ? (
          <div
            data-testid="notebook-search-empty"
            className="flex min-w-0 max-w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--al-outline)] bg-slate-50/70 px-4 py-5 text-center text-xs dark:bg-[#0f172a]/70"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            <span className="min-w-0 break-words">
              {searchQuery.trim()
                ? <>No notes matching &ldquo;{searchQuery.trim()}&rdquo;.</>
                : effectiveMarketFilter === "hk"
                  ? "No HKEX notes saved yet."
                  : effectiveMarketFilter === "us"
                    ? "No US notes saved yet."
                    : effectiveMarketFilter === "pinned"
                      ? "No pinned notes saved yet."
                      : "No In Book notes saved yet."}
            </span>
            <button
              type="button"
              onClick={handleClearAllFilters}
              className="al-chip-btn print:hidden px-3 py-1 text-xs font-semibold"
            >
              Clear filter
            </button>
          </div>
        ) : (
          <div
            role="list"
            aria-label="Saved private ticker notes"
            className="min-w-0 max-w-full space-y-2.5"
          >
            {filteredNotes.map((entry) => {
              const marketTag = resolveMarketTag(entry.ticker);
              const isEditing = editingTicker === entry.ticker;
              const isRowCopied = copiedRowTicker === entry.ticker;
              const isInBook = ownedTickerSet.has(
                normalizeNoteTicker(entry.ticker),
              );
              const isPinned = pinnedTickerSet.has(
                normalizeNoteTicker(entry.ticker),
              );
              const updatedIso = formatUpdatedIsoDate(entry.updatedAt);

              return (
                <div
                  key={entry.ticker}
                  role="listitem"
                  data-testid={`notebook-row-${entry.ticker}`}
                  className="min-w-0 max-w-full rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 transition-colors hover:border-[var(--al-gold)]/45 dark:bg-[#0f172a]"
                >
                  <div className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-2">
                    {/* Left metadata: ticker badge + market tag + In Book micro-badge + date */}
                    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                      <span className="inline-flex shrink-0 items-center rounded-md border border-[var(--al-outline)] bg-white px-2 py-0.5 font-mono text-xs font-bold tracking-tight text-[var(--al-on-surface)] dark:bg-[#161e2e]">
                        {entry.ticker}
                      </span>

                      <span
                        data-testid={`notebook-market-${entry.ticker}`}
                        className="inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide"
                        style={
                          marketTag === "HKEX"
                            ? {
                                backgroundColor: "var(--al-amber-bg)",
                                color: "var(--al-amber-fg)",
                                borderColor:
                                  "color-mix(in srgb, var(--al-gold) 40%, transparent)",
                              }
                            : {
                                backgroundColor: "var(--al-surface-card)",
                                color: "var(--al-on-surface-muted)",
                                borderColor: "var(--al-outline)",
                              }
                        }
                      >
                        {marketTag}
                      </span>

                      {isInBook ? (
                        <span
                          data-testid={`notebook-in-book-${entry.ticker}`}
                          title="Held in portfolio"
                          className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        >
                          In Book
                        </span>
                      ) : null}

                      <time
                        dateTime={entry.updatedAt || undefined}
                        title={entry.updatedAt || undefined}
                        className="shrink-0 font-mono text-[11px] tabular-nums"
                        style={{ color: "var(--al-on-surface-muted)" }}
                      >
                        {updatedIso}
                      </time>
                    </div>

                    {/* Right sibling controls: Pin, Copy, Ask Chat, Edit, Delete, Desk → (zero nested interactive controls) */}
                    {!isEditing ? (
                      <div className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          data-testid={`notebook-pin-btn-${entry.ticker}`}
                          aria-pressed={isPinned}
                          aria-label={
                            isPinned
                              ? `Unpin ${entry.ticker}`
                              : `Pin ${entry.ticker}`
                          }
                          onClick={() => handleTogglePin(entry.ticker)}
                          className={cn(
                            "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                            isPinned
                              ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                              : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                          )}
                        >
                          <Star
                            className={cn(
                              "size-3 shrink-0",
                              isPinned && "fill-current",
                            )}
                            aria-hidden="true"
                          />
                          <span>{isPinned ? "Pinned" : "Pin"}</span>
                        </button>

                        <button
                          type="button"
                          data-testid={`notebook-copy-row-${entry.ticker}`}
                          aria-label={
                            isRowCopied
                              ? `Copied ${entry.ticker} note`
                              : `Copy ${entry.ticker} note`
                          }
                          onClick={() => void handleCopyRow(entry)}
                          className={cn(
                            "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                            isRowCopied
                              ? "border-emerald-500/45 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-[#0f2922] dark:text-emerald-200"
                              : "border-[var(--al-outline)] bg-white text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/55 hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                          )}
                        >
                          {isRowCopied ? (
                            <>
                              <Check
                                className="size-3 shrink-0"
                                aria-hidden="true"
                              />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy
                                className="size-3 shrink-0"
                                aria-hidden="true"
                              />
                              <span>Copy</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          data-testid={`notebook-ask-row-${entry.ticker}`}
                          aria-label={`Stress-test ${entry.ticker} note in Evidence Chat`}
                          onClick={() => handleAskRowChat(entry)}
                          className="al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--al-outline)] bg-white px-2 py-1 text-[11px] font-semibold text-[var(--al-on-surface)] whitespace-nowrap transition-colors hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]"
                        >
                          <MessageSquareText
                            className="size-3 shrink-0"
                            style={{ color: "var(--al-gold)" }}
                            aria-hidden="true"
                          />
                          <span>Ask Chat</span>
                        </button>

                        <button
                          type="button"
                          data-testid={`notebook-edit-btn-${entry.ticker}`}
                          aria-label={`Edit ${entry.ticker} note`}
                          onClick={() => handleStartEdit(entry)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--al-outline)] bg-white px-2 py-1 text-[11px] font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)]/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e]"
                        >
                          <Pencil className="size-3 shrink-0" aria-hidden="true" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          data-testid={`notebook-delete-btn-${entry.ticker}`}
                          aria-label={`Delete ${entry.ticker} note`}
                          onClick={() => handleDeleteRow(entry.ticker)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--al-outline)] bg-white px-2 py-1 text-[11px] font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:border-rose-500/45 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e] dark:hover:text-rose-300"
                        >
                          <Trash2 className="size-3 shrink-0" aria-hidden="true" />
                          <span>Delete</span>
                        </button>

                        <Link
                          href={`/tickers?ticker=${encodeURIComponent(entry.ticker)}`}
                          data-testid={`notebook-desk-link-${entry.ticker}`}
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-[var(--al-outline)] bg-white px-2.5 py-1 text-[11px] font-semibold transition-colors hover:border-[var(--al-gold)]/60 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e]"
                          style={{ color: "var(--al-gold)" }}
                        >
                          Desk →
                        </Link>
                      </div>
                    ) : null}
                  </div>

                  {/* Body: either inline edit input + Save/Cancel OR clean thesis note */}
                  {isEditing ? (
                    <div className="al-print-hide print:hidden mt-2.5 flex min-w-0 max-w-full flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        autoFocus
                        type="text"
                        data-testid={`notebook-edit-input-${entry.ticker}`}
                        aria-label={`Edit note for ${entry.ticker}`}
                        value={editDraft}
                        maxLength={TICKER_NOTE_MAX_LENGTH}
                        onChange={(e) => setEditDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleSaveEdit(entry.ticker);
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            handleCancelEdit();
                          }
                        }}
                        className={cn(
                          "h-9 w-full min-w-0 flex-1 rounded-lg border border-[var(--al-gold)] bg-white px-3 text-xs text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                          "focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/35",
                        )}
                      />

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          data-testid={`notebook-edit-save-${entry.ticker}`}
                          disabled={!editDraft.trim()}
                          onClick={() => handleSaveEdit(entry.ticker)}
                          className={cn(
                            "inline-flex h-8 items-center gap-1 rounded-lg px-3 text-xs font-semibold",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55",
                            editDraft.trim()
                              ? "al-gold-gradient cursor-pointer"
                              : "cursor-not-allowed border border-[var(--al-outline)] bg-slate-100 text-[var(--al-on-surface-muted)] opacity-60 dark:bg-[#161e2e]",
                          )}
                          style={
                            editDraft.trim()
                              ? { color: "var(--al-gold-on)" }
                              : undefined
                          }
                        >
                          <Check className="size-3 shrink-0" aria-hidden="true" />
                          <span>Save</span>
                        </button>

                        <button
                          type="button"
                          data-testid={`notebook-edit-cancel-${entry.ticker}`}
                          onClick={handleCancelEdit}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--al-outline)] bg-white px-2.5 text-xs font-semibold text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/55 dark:bg-[#161e2e]"
                        >
                          <X className="size-3 shrink-0" aria-hidden="true" />
                          <span>Cancel</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 min-w-0 break-words text-xs leading-5 text-[var(--al-on-surface)] sm:text-sm">
                      {entry.note}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <InstantThesisPulseModal
        ticker={blitzTicker}
        cards={EMPTY_PULSE_CARDS}
        tickerQueue={blitzQueue ?? undefined}
        onNavigateTicker={handleNavigateBlitz}
        onClose={handleCloseBlitz}
      />
    </section>
  );
}
