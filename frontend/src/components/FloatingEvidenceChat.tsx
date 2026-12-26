"use client";

import type { FormEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  BellRing,
  Briefcase,
  Check,
  Copy,
  Maximize2,
  MessageSquareText,
  Minimize2,
  Minus,
  NotebookPen,
  Search,
  Settings,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";
import { usePathname } from "next/navigation";

import {
  fetchAgents,
  fetchLatestSignal,
  fetchSignalCard,
  fetchSignals,
} from "@/lib/api";
import { sortAgents } from "@/lib/agent-catalog";
import {
  normalizeEvidenceChatPrompt,
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import { playDeskSound } from "@/lib/desk-audio";
import { useLevelAlerts } from "@/lib/level-alerts-store";
import {
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import { usePortfolioState } from "@/lib/portfolio-store";
import { extractPriceLevels } from "@/lib/price-levels";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  normalizeNoteTicker,
  useTickerNotes,
} from "@/lib/ticker-notes-store";
import {
  BuyRealityCheckModal,
  type BuyCheckConsensusSignal,
} from "@/components/BuyRealityCheckModal";
import { SignalEvidenceChat } from "@/components/SignalEvidenceChat";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/primitives";
import { cn } from "@/lib/utils";
import type { AgentSummary, Signal, SignalCard } from "@/types/api";

const VALID_TICKER_PATTERN = /^[A-Z0-9]{1,6}(?:\.[A-Z]{1,3})?$/;
const MAX_QUICK_TICKERS = 6;
const COPY_CONTEXT_FEEDBACK_MS = 1800;

const DESK_ORDER: Record<string, number> = {
  "Supply Chain": 0,
  Momentum: 1,
  Value: 2,
  Risk: 3,
};

export type QuickTickerSourceFilter = "all" | "book" | "pin" | "note";

const QUICK_SOURCE_ORDER: ReadonlyArray<Exclude<QuickTickerSourceFilter, "all">> = [
  "book",
  "pin",
  "note",
];

interface QuickJumpTicker {
  ticker: string;
  source: "book" | "pin" | "note";
}

export interface FloatingChatContextMarkdownInput {
  ticker: string;
  deskName?: string | null;
  signal?: string | null;
  conviction?: string | null;
  cardId?: number | null;
  ownedShares?: number;
  alertsCount?: number;
  pinned?: boolean;
  note?: string | null;
}

interface SpecialistOption {
  key: string;
  deskName: string;
  card: SignalCard;
  sortRank: number;
  catalogRank: number;
}

function normalizeTicker(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

function canonicalTickerKey(value: string): string {
  return normalizeNoteTicker(value) || normalizeTicker(value);
}

/**
 * Pure helper selecting the first distinct personal ticker (Book -> Pin -> Note)
 * whose canonical symbol differs from `activeTicker`, or `null` when none exists.
 */
export function selectFloatingChatComparePeer(
  activeTicker: string,
  quickTickers: ReadonlyArray<{ ticker: string }>,
): string | null {
  const activeKey = canonicalTickerKey(activeTicker);
  if (!activeKey || !Array.isArray(quickTickers) || quickTickers.length === 0) {
    return null;
  }

  for (const item of quickTickers) {
    if (!item || typeof item.ticker !== "string") continue;
    const normalized = normalizeTicker(item.ticker);
    if (!normalized) continue;
    const candidateKey = canonicalTickerKey(normalized);
    if (!candidateKey || candidateKey === activeKey) continue;
    return normalized;
  }

  return null;
}

/**
 * Pure deterministic helper building a crisp institutional Markdown context brief
 * for the active ticker in FloatingEvidenceChat.
 */
export function buildFloatingChatContextMarkdown(
  input: FloatingChatContextMarkdownInput,
): string {
  const ticker = normalizeTicker(input.ticker || "");
  if (!ticker) return "";

  const deskName =
    typeof input.deskName === "string" ? input.deskName.trim() : "";
  const signal = typeof input.signal === "string" ? input.signal.trim() : "";
  const conviction =
    typeof input.conviction === "string" ? input.conviction.trim() : "";
  const validCardId =
    typeof input.cardId === "number" &&
    Number.isFinite(input.cardId) &&
    input.cardId > 0
      ? Math.trunc(input.cardId)
      : null;

  const stancePart =
    signal && conviction
      ? `${signal} ${conviction}`
      : signal || conviction;

  const deskParts: string[] = [];
  if (deskName) deskParts.push(deskName);
  if (stancePart) deskParts.push(stancePart);
  if (validCardId != null) deskParts.push(`Signal #${validCardId}`);

  const activeDeskLabel =
    deskParts.length > 0 ? deskParts.join(" · ") : "Latest evidence card";

  const ownedShares =
    typeof input.ownedShares === "number" &&
    Number.isFinite(input.ownedShares) &&
    input.ownedShares > 0
      ? input.ownedShares
      : 0;

  const alertsCount =
    typeof input.alertsCount === "number" &&
    Number.isFinite(input.alertsCount) &&
    input.alertsCount > 0
      ? Math.trunc(input.alertsCount)
      : 0;

  const sanitizedSingleLineNote =
    typeof input.note === "string"
      ? input.note.replace(/\s+/g, " ").trim()
      : "";

  const lines: string[] = [
    `# MarketPulse Evidence Context · ${ticker}`,
    "",
    `- **Active Desk:** ${activeDeskLabel}`,
  ];

  if (ownedShares > 0) {
    lines.push(
      `- **Portfolio:** In Book · ${ownedShares.toLocaleString("en-US")} sh`,
    );
  }
  if (alertsCount > 0) {
    lines.push(`- **Armed Alerts:** ${alertsCount} active`);
  }
  if (input.pinned === true) {
    lines.push("- **Watchlist Pin:** Pinned");
  }
  if (sanitizedSingleLineNote.length > 0) {
    lines.push(`- **Private Note:** ${sanitizedSingleLineNote}`);
  }

  const deskPath = `/tickers?ticker=${encodeURIComponent(ticker)}`;
  lines.push(
    validCardId != null
      ? `- **Decision Desk:** ${deskPath} · Memo: /signals/${validCardId}`
      : `- **Decision Desk:** ${deskPath}`,
  );

  return lines.join("\n");
}

function normalizeEvidencePct(
  confidence: number | null | undefined,
): number | null {
  if (typeof confidence !== "number" || !Number.isFinite(confidence)) {
    return null;
  }
  if (confidence <= 1) return Math.round(Math.max(0, confidence) * 100);
  if (confidence <= 10) return Math.round(Math.max(0, confidence) * 10);
  return Math.round(Math.max(0, Math.min(100, confidence)));
}

function resolveBuyCheckConsensusSignal(
  signal: Signal | null | undefined,
): BuyCheckConsensusSignal {
  if (signal === "BULLISH" || signal === "BEARISH" || signal === "NEUTRAL") {
    return signal;
  }
  return "NEUTRAL";
}

function readTickerFromLocation(): string | null {
  if (typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("ticker");
  if (!raw) return null;
  const normalized = normalizeTicker(raw);
  return VALID_TICKER_PATTERN.test(normalized) ? normalized : null;
}

function signalIdFromPath(pathname: string): number | null {
  const match = pathname.match(/^\/signals\/(\d+)/);
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isFinite(id) ? id : null;
}

function shortDeskName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "Analyst";
  const lower = trimmed.toLowerCase();
  if (lower.includes("supply")) return "Supply Chain";
  if (lower.includes("momentum")) return "Momentum";
  if (lower.includes("value")) return "Value";
  if (lower.includes("risk")) return "Risk";
  return trimmed.replace(/\s+analyst$/i, "");
}

function isNewerCard(candidate: SignalCard, current: SignalCard): boolean {
  if (candidate.created_at !== current.created_at) {
    return candidate.created_at > current.created_at;
  }
  return candidate.id > current.id;
}

function stanceDotClass(signal: Signal): string {
  if (signal === "BULLISH") return "bg-emerald-500";
  if (signal === "BEARISH") return "bg-rose-500";
  return "bg-amber-500";
}

function formatConviction(card: SignalCard): string | null {
  if (
    card.conviction_stated === false ||
    typeof card.conviction !== "number" ||
    !Number.isFinite(card.conviction)
  ) {
    return null;
  }
  return `${Math.round(card.conviction)}/5`;
}

function buildSpecialistOptions(
  cards: SignalCard[],
  agents: AgentSummary[],
  targetTicker: string,
  baseCard?: SignalCard,
): SpecialistOption[] {
  const sortedAgents = sortAgents(agents);
  const agentInfoById = new Map<number, { deskName: string; catalogRank: number }>();
  sortedAgents.forEach((agent, index) => {
    agentInfoById.set(agent.id, {
      deskName: shortDeskName(agent.name),
      catalogRank: index,
    });
  });

  const normalizedTarget = normalizeTicker(targetTicker);
  const perSpecialist = new Map<string, SignalCard>();

  const consider = (card: SignalCard) => {
    const cardTicker = normalizeTicker(card.ticker);
    if (normalizedTarget && cardTicker && cardTicker !== normalizedTarget) {
      return;
    }
    const slotKey =
      card.agent_id != null ? `agent:${card.agent_id}` : `card:${card.id}`;
    const existing = perSpecialist.get(slotKey);
    if (!existing || isNewerCard(card, existing)) {
      perSpecialist.set(slotKey, card);
    }
  };

  for (const card of cards) {
    consider(card);
  }
  if (baseCard && perSpecialist.size > 0) {
    const slotKey =
      baseCard.agent_id != null ? `agent:${baseCard.agent_id}` : `card:${baseCard.id}`;
    if (!perSpecialist.has(slotKey)) {
      consider(baseCard);
    }
  }

  const options: SpecialistOption[] = [];
  for (const [key, card] of perSpecialist.entries()) {
    const info = card.agent_id != null ? agentInfoById.get(card.agent_id) : undefined;
    const deskName =
      info?.deskName ??
      (card.agent_id != null ? `Analyst #${card.agent_id}` : "Analyst");
    const sortRank = DESK_ORDER[deskName] ?? 99;
    const catalogRank = info?.catalogRank ?? 99;
    options.push({
      key,
      deskName,
      card,
      sortRank,
      catalogRank,
    });
  }

  options.sort(
    (a, b) =>
      a.sortRank - b.sortRank ||
      a.catalogRank - b.catalogRank ||
      a.deskName.localeCompare(b.deskName) ||
      a.card.id - b.card.id,
  );

  return options;
}

export function FloatingEvidenceChat() {
  const pathname = usePathname() || "/";
  const routeCardId = signalIdFromPath(pathname);
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [buyCheckOpen, setBuyCheckOpen] = useState(false);
  const [draftTicker, setDraftTicker] = useState("NVDA");
  const [ticker, setTicker] = useState("NVDA");
  const [quickSourceFilter, setQuickSourceFilter] =
    useState<QuickTickerSourceFilter>("all");
  const [copiedContextTicker, setCopiedContextTicker] = useState<string | null>(
    null,
  );
  const [routeOverridePathname, setRouteOverridePathname] = useState<string | null>(
    null,
  );
  const [prefillPrompt, setPrefillPrompt] = useState<{
    id: number;
    text: string;
  } | null>(null);

  const portfolioState = usePortfolioState();
  const levelAlerts = useLevelAlerts();
  const pinnedTickers = usePinnedTickers();
  const tickerNotes = useTickerNotes();

  const effectiveRouteCardId =
    routeOverridePathname === pathname ? null : routeCardId;
  const selectionScope =
    effectiveRouteCardId != null
      ? `route:${effectiveRouteCardId}`
      : `ticker:${ticker}`;
  const [selectedCardState, setSelectedCardState] = useState<{
    scope: string;
    cardId: number | null;
  }>({ scope: selectionScope, cardId: null });

  const selectedCardId =
    selectedCardState.scope === selectionScope ? selectedCardState.cardId : null;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const wasOpen = useRef(false);
  const lastSyncedUrlTickerRef = useRef<string | null>(null);
  const copyContextTimerRef = useRef<number | null>(null);
  const copyContextRequestIdRef = useRef(0);
  const prefillSeqRef = useRef(0);
  const isMountedRef = useRef(true);

  function resetCopyContextFeedback() {
    copyContextRequestIdRef.current += 1;
    if (copyContextTimerRef.current != null) {
      window.clearTimeout(copyContextTimerRef.current);
      copyContextTimerRef.current = null;
    }
    setCopiedContextTicker(null);
  }

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      copyContextRequestIdRef.current += 1;
      if (copyContextTimerRef.current != null) {
        window.clearTimeout(copyContextTimerRef.current);
        copyContextTimerRef.current = null;
      }
    };
  }, []);

  // Move focus into the panel when it opens; restore focus to the trigger when
  // it closes (but not on the initial mount).
  useEffect(() => {
    if (open) {
      panelRef.current?.focus();
    } else if (wasOpen.current) {
      triggerRef.current?.focus();
    }
    wasOpen.current = open;
  }, [open]);

  // Auto-sync active ticker from ?ticker=... in window.location.search safely
  // without bare useSearchParams() (avoids Next.js static prerender errors).
  useEffect(() => {
    if (routeCardId != null) return;
    let cancelled = false;

    const syncFromUrl = () => {
      if (cancelled) return;
      const urlTicker = readTickerFromLocation();
      if (urlTicker && urlTicker !== lastSyncedUrlTickerRef.current) {
        lastSyncedUrlTickerRef.current = urlTicker;
        resetCopyContextFeedback();
        setPrefillPrompt(null);
        setTicker(urlTicker);
        setDraftTicker(urlTicker);
        setBuyCheckOpen(false);
        setSelectedCardState({ scope: `ticker:${urlTicker}`, cardId: null });
      }
    };

    queueMicrotask(syncFromUrl);
    window.addEventListener("popstate", syncFromUrl);
    return () => {
      cancelled = true;
      window.removeEventListener("popstate", syncFromUrl);
    };
  }, [pathname, open, routeCardId]);

  // Listen for cross-page openEvidenceChat() events so any desk, clash strip,
  // or compare column can launch and focus the chat dock on demand.
  useEffect(() => {
    function onOpenEvidenceChat(event: Event) {
      const detail = (event as CustomEvent<OpenEvidenceChatDetail | undefined>).detail;
      if (!detail || typeof detail.ticker !== "string") return;
      const normalized = normalizeTicker(detail.ticker);
      if (!normalized) return;

      if (routeCardId == null) {
        lastSyncedUrlTickerRef.current = readTickerFromLocation();
      }
      resetCopyContextFeedback();
      setTicker(normalized);
      setDraftTicker(normalized);
      setBuyCheckOpen(false);
      const nextScope =
        routeCardId != null ? `route:${routeCardId}` : `ticker:${normalized}`;
      setSelectedCardState({
        scope: nextScope,
        cardId:
          typeof detail.cardId === "number" && Number.isFinite(detail.cardId)
            ? detail.cardId
            : null,
      });
      const cleanPrompt = normalizeEvidenceChatPrompt(detail.prompt);
      if (cleanPrompt) {
        prefillSeqRef.current += 1;
        setPrefillPrompt({ id: prefillSeqRef.current, text: cleanPrompt });
      } else {
        setPrefillPrompt(null);
      }
      setOpen(true);
      setMinimized(false);
    }

    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenEvidenceChat);
    return () => {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onOpenEvidenceChat);
    };
  }, [routeCardId]);

  // Escape closes the panel, pausing whenever BuyRealityCheckModal is layered on top.
  useEffect(() => {
    if (!open || buyCheckOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        resetCopyContextFeedback();
        setBuyCheckOpen(false);
        setPrefillPrompt(null);
        setOpen(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, buyCheckOpen]);

  const detailCard = useQuery({
    queryKey: ["signal", "floating-chat", effectiveRouteCardId],
    queryFn: () => fetchSignalCard(effectiveRouteCardId!),
    enabled: open && effectiveRouteCardId != null,
    retry: false,
  });

  const latestCard = useQuery({
    queryKey: ["signal", "floating-chat", "latest", ticker],
    queryFn: () => fetchLatestSignal(ticker),
    enabled: open && effectiveRouteCardId == null && ticker.length > 0,
    retry: false,
  });

  const baseCard =
    effectiveRouteCardId != null ? detailCard.data : latestCard.data;
  const specialistLookupTicker =
    effectiveRouteCardId != null ? (detailCard.data?.ticker ?? "") : ticker;

  const tickerSignals = useQuery({
    queryKey: ["signals", "floating-chat", "specialists", specialistLookupTicker],
    queryFn: async () =>
      (await fetchSignals({ ticker: specialistLookupTicker, page: 1, page_size: 12 })) ?? {
        items: [],
        total: 0,
        page: 1,
        page_size: 12,
      },
    enabled: open && specialistLookupTicker.length > 0,
    staleTime: 30_000,
    retry: false,
  });

  const agentsQuery = useQuery({
    queryKey: ["agents"],
    queryFn: async () => (await fetchAgents()) ?? [],
    enabled: open,
    staleTime: 60_000,
    retry: false,
  });

  const specialistOptions = useMemo(
    () =>
      buildSpecialistOptions(
        tickerSignals.data?.items ?? [],
        agentsQuery.data ?? [],
        specialistLookupTicker,
        baseCard,
      ),
    [tickerSignals.data?.items, agentsQuery.data, specialistLookupTicker, baseCard],
  );

  const activeCard = useMemo(() => {
    if (selectedCardId != null) {
      const matched = specialistOptions.find((opt) => opt.card.id === selectedCardId);
      if (matched) return matched.card;
    }
    return baseCard ?? specialistOptions[0]?.card;
  }, [selectedCardId, specialistOptions, baseCard]);

  const activeSpecialist = useMemo(() => {
    if (!activeCard) return null;
    const byId = specialistOptions.find((opt) => opt.card.id === activeCard.id);
    if (byId) return byId;
    if (activeCard.agent_id != null) {
      const matchedAgent = (agentsQuery.data ?? []).find(
        (agent) => agent.id === activeCard.agent_id,
      );
      if (matchedAgent) {
        return {
          key: `agent:${matchedAgent.id}`,
          deskName: shortDeskName(matchedAgent.name),
          card: activeCard,
          sortRank: 0,
          catalogRank: 0,
        };
      }
    }
    return null;
  }, [activeCard, specialistOptions, agentsQuery.data]);

  const isLoading =
    effectiveRouteCardId != null
      ? detailCard.isLoading
      : latestCard.isLoading && !activeCard;
  const isError =
    !activeCard &&
    !isLoading &&
    (effectiveRouteCardId != null ? detailCard.isError : latestCard.isError);

  const displayTicker =
    activeCard?.ticker ??
    (effectiveRouteCardId != null ? "signal card" : ticker);

  const activeTicker = useMemo(() => {
    const raw =
      effectiveRouteCardId != null
        ? (activeCard?.ticker ?? detailCard.data?.ticker ?? "")
        : (activeCard?.ticker ?? ticker);
    return normalizeTicker(raw);
  }, [
    effectiveRouteCardId,
    activeCard?.ticker,
    detailCard.data?.ticker,
    ticker,
  ]);

  const activeTickerKey = useMemo(
    () => canonicalTickerKey(activeTicker),
    [activeTicker],
  );

  const effectiveTicker = activeTicker;

  const isBuyCheckOpen = Boolean(open && buyCheckOpen && effectiveTicker);

  const matchingActiveCard = useMemo(() => {
    if (!activeCard || !activeTickerKey) return null;
    return canonicalTickerKey(activeCard.ticker) === activeTickerKey
      ? activeCard
      : null;
  }, [activeCard, activeTickerKey]);

  const buyCheckLevels = useMemo(() => {
    const primary = extractPriceLevels(matchingActiveCard);
    if (primary.spotPrice != null) return primary;
    if (
      baseCard &&
      baseCard !== matchingActiveCard &&
      activeTickerKey &&
      canonicalTickerKey(baseCard.ticker) === activeTickerKey
    ) {
      const fallback = extractPriceLevels(baseCard);
      if (fallback.spotPrice != null) return fallback;
    }
    return primary;
  }, [matchingActiveCard, baseCard, activeTickerKey]);

  const activeOwnedShares = useMemo(() => {
    if (!activeTickerKey) return 0;
    let total = 0;
    for (const holding of portfolioState.holdings) {
      if (
        typeof holding.shares === "number" &&
        Number.isFinite(holding.shares) &&
        holding.shares > 0 &&
        canonicalTickerKey(holding.ticker) === activeTickerKey
      ) {
        total += holding.shares;
      }
    }
    return total;
  }, [portfolioState.holdings, activeTickerKey]);

  const activeAlertsCount = useMemo(() => {
    if (!activeTickerKey) return 0;
    let count = 0;
    for (const rule of levelAlerts) {
      if (canonicalTickerKey(rule.ticker) === activeTickerKey) {
        count += 1;
      }
    }
    return count;
  }, [levelAlerts, activeTickerKey]);

  const hasPersonalContext = activeOwnedShares > 0 || activeAlertsCount > 0;

  const matchedPinnedSymbol = useMemo(() => {
    if (!activeTickerKey) return null;
    return (
      pinnedTickers.find((sym) => canonicalTickerKey(sym) === activeTickerKey) ??
      null
    );
  }, [pinnedTickers, activeTickerKey]);

  const isActivePinned = matchedPinnedSymbol != null;

  const quickTickers = useMemo<QuickJumpTicker[]>(() => {
    const seen = new Set<string>();
    const list: QuickJumpTicker[] = [];

    for (const holding of portfolioState.holdings) {
      if (list.length >= MAX_QUICK_TICKERS) break;
      const sym = normalizeTicker(holding.ticker);
      if (!sym) continue;
      const key = canonicalTickerKey(sym);
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ ticker: sym, source: "book" });
    }

    for (const rawPinned of pinnedTickers) {
      if (list.length >= MAX_QUICK_TICKERS) break;
      const sym = normalizeTicker(rawPinned);
      if (!sym) continue;
      const key = canonicalTickerKey(sym);
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ ticker: sym, source: "pin" });
    }

    const noteEntries = Object.values(tickerNotes).sort((a, b) =>
      (b.updatedAt || "").localeCompare(a.updatedAt || ""),
    );

    for (const entry of noteEntries) {
      if (list.length >= MAX_QUICK_TICKERS) break;
      const sym = normalizeTicker(entry.ticker);
      if (!sym) continue;
      const key = canonicalTickerKey(sym);
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ ticker: sym, source: "note" });
    }

    return list;
  }, [portfolioState.holdings, pinnedTickers, tickerNotes]);

  const hasNotedQuickTickers = useMemo(
    () => quickTickers.some((item) => item.source === "note"),
    [quickTickers],
  );

  const quickSourceCounts = useMemo(() => {
    const counts: Record<QuickJumpTicker["source"], number> = {
      book: 0,
      pin: 0,
      note: 0,
    };
    for (const item of quickTickers) {
      counts[item.source] += 1;
    }
    return counts;
  }, [quickTickers]);

  const presentQuickSources = useMemo(
    () => QUICK_SOURCE_ORDER.filter((source) => quickSourceCounts[source] > 0),
    [quickSourceCounts],
  );

  const effectiveQuickSourceFilter: QuickTickerSourceFilter =
    quickSourceFilter !== "all" && !presentQuickSources.includes(quickSourceFilter)
      ? "all"
      : quickSourceFilter;

  const visibleQuickTickers = useMemo(
    () =>
      effectiveQuickSourceFilter === "all"
        ? quickTickers
        : quickTickers.filter(
            (item) => item.source === effectiveQuickSourceFilter,
          ),
    [quickTickers, effectiveQuickSourceFilter],
  );

  const comparePeer = useMemo(
    () => selectFloatingChatComparePeer(effectiveTicker, quickTickers),
    [effectiveTicker, quickTickers],
  );

  const isContextCopied =
    open &&
    effectiveTicker.length > 0 &&
    copiedContextTicker === effectiveTicker;

  const activeSavedNote = useMemo(() => {
    const noteKey = normalizeNoteTicker(activeTicker);
    if (!noteKey) return null;
    return tickerNotes[noteKey] ?? null;
  }, [activeTicker, tickerNotes]);

  const title = useMemo(
    () =>
      effectiveRouteCardId != null
        ? `Signal #${activeCard?.id ?? effectiveRouteCardId}`
        : `Latest ${displayTicker} card`,
    [activeCard?.id, displayTicker, effectiveRouteCardId],
  );

  const activeMemoSubtitle = useMemo(() => {
    if (!activeCard) return null;
    const conviction = formatConviction(activeCard);
    const parts: string[] = [];
    if (activeSpecialist?.deskName) parts.push(activeSpecialist.deskName);
    parts.push(activeCard.ticker);
    parts.push(conviction ? `${activeCard.signal} ${conviction}` : activeCard.signal);
    return parts.join(" · ");
  }, [activeCard, activeSpecialist]);

  function openPanel() {
    if (routeCardId == null) {
      const urlTicker = readTickerFromLocation();
      if (urlTicker && urlTicker !== lastSyncedUrlTickerRef.current) {
        lastSyncedUrlTickerRef.current = urlTicker;
        setTicker(urlTicker);
        setDraftTicker(urlTicker);
        setSelectedCardState({ scope: `ticker:${urlTicker}`, cardId: null });
      }
    }
    resetCopyContextFeedback();
    setBuyCheckOpen(false);
    setOpen(true);
    setMinimized(false);
  }

  function closePanel() {
    resetCopyContextFeedback();
    setBuyCheckOpen(false);
    setPrefillPrompt(null);
    setOpen(false);
  }

  function submitTicker(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = normalizeTicker(draftTicker);
    if (!next) return;
    resetCopyContextFeedback();
    setBuyCheckOpen(false);
    setPrefillPrompt(null);
    setTicker(next);
    setDraftTicker(next);
    setSelectedCardState({ scope: `ticker:${next}`, cardId: null });
  }

  function selectQuickTicker(nextTicker: string) {
    const normalized = normalizeTicker(nextTicker);
    if (!normalized) return;
    playDeskSound("tick");
    resetCopyContextFeedback();
    setBuyCheckOpen(false);
    setPrefillPrompt(null);
    if (routeCardId != null) {
      setRouteOverridePathname(pathname);
    } else {
      lastSyncedUrlTickerRef.current = readTickerFromLocation();
    }
    setTicker(normalized);
    setDraftTicker(normalized);
    setSelectedCardState({ scope: `ticker:${normalized}`, cardId: null });
  }

  function handleSelectQuickSourceFilter(nextFilter: QuickTickerSourceFilter) {
    setQuickSourceFilter(nextFilter);
    playDeskSound("tick");
  }

  function handleToggleActivePin() {
    if (!effectiveTicker) return;
    togglePinnedTicker(matchedPinnedSymbol ?? effectiveTicker);
    playDeskSound("tick");
  }

  function handleOpenBuyCheck() {
    if (!effectiveTicker) return;
    playDeskSound("tick");
    setBuyCheckOpen(true);
  }

  async function handleCopyContext() {
    if (!effectiveTicker) return;
    const targetTicker = effectiveTicker;
    const markdown = buildFloatingChatContextMarkdown({
      ticker: targetTicker,
      deskName: matchingActiveCard ? (activeSpecialist?.deskName ?? null) : null,
      signal: matchingActiveCard?.signal ?? null,
      conviction: matchingActiveCard ? formatConviction(matchingActiveCard) : null,
      cardId: matchingActiveCard?.id ?? effectiveRouteCardId ?? null,
      ownedShares: activeOwnedShares,
      alertsCount: activeAlertsCount,
      pinned: isActivePinned,
      note: activeSavedNote?.note ?? null,
    });
    if (!markdown) return;

    const reqId = ++copyContextRequestIdRef.current;
    const copied = await copyTextToClipboard(markdown);
    if (!copied || !isMountedRef.current || copyContextRequestIdRef.current !== reqId) {
      return;
    }

    playDeskSound("tick");
    setCopiedContextTicker(targetTicker);
    if (copyContextTimerRef.current != null) {
      window.clearTimeout(copyContextTimerRef.current);
    }
    copyContextTimerRef.current = window.setTimeout(() => {
      copyContextTimerRef.current = null;
      if (isMountedRef.current && copyContextRequestIdRef.current === reqId) {
        setCopiedContextTicker(null);
      }
    }, COPY_CONTEXT_FEEDBACK_MS);
  }

  if (!open) {
    return (
      <button
        type="button"
        ref={triggerRef}
        onClick={openPanel}
        data-testid="floating-chat-launcher"
        className={cn(
          "al-gold-gradient al-print-hide fixed bottom-4 right-3 z-50 inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-0 p-0 text-xs font-bold tracking-tight print:hidden",
          "max-sm:bottom-3 max-sm:right-2.5 max-sm:h-9 max-sm:w-9",
          "sm:bottom-5 sm:right-5 sm:h-auto sm:w-auto sm:gap-2 sm:px-3.5 sm:py-2 sm:text-sm",
          "text-[var(--al-gold-on)] ring-1 ring-[var(--al-gold)] shadow-[var(--al-shadow-gold-hi)] transition-all duration-150 active:scale-[0.985]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        )}
        style={{ color: "var(--al-gold-on)" }}
        aria-label="Open Evidence Chat"
        title="Open Evidence Chat"
      >
        <MessageSquareText className="size-4 shrink-0 stroke-[2.25]" aria-hidden />
        <span className="hidden sm:inline">Chat</span>
      </button>
    );
  }

  return (
    <>
      <aside
        ref={panelRef}
        role="dialog"
        data-testid="floating-chat-dialog"
        aria-label="MarketPulse evidence chat"
        tabIndex={-1}
        className={`al-print-hide print:hidden fixed bottom-4 left-3 right-3 z-50 w-auto min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] bg-white text-[var(--al-on-surface)] opacity-100 shadow-2xl outline-none dark:bg-[#161e2e] sm:bottom-5 sm:left-auto sm:right-5 sm:max-w-[calc(100vw-2.5rem)] ${
          expanded ? "sm:w-[640px]" : "sm:w-[392px]"
        }`}
        style={{
          opacity: 1,
          isolation: "isolate",
        }}
      >
      {/* Signature 2px warm-gold top hairline */}
      <div
        aria-hidden
        className="h-[2px] w-full"
        style={{
          background: "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)",
        }}
      />

      <div className="flex h-11 min-w-0 max-w-full items-center justify-between gap-3 bg-slate-950 px-3.5 text-slate-50 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => minimized && setMinimized(false)}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md text-left text-sm font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
          aria-label={minimized ? "Expand evidence chat" : "Minimize evidence chat"}
        >
          <MessageSquareText
            className="size-4 shrink-0"
            style={{ color: "var(--al-gold-light)" }}
            aria-hidden
          />
          <span className="truncate">MarketPulse Chat</span>
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMinimized((value) => !value)}
            className="cursor-pointer rounded-lg p-1.5 text-slate-300 transition-all duration-150 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] active:scale-[0.95]"
            aria-label={minimized ? "Expand evidence chat" : "Minimize evidence chat"}
          >
            {minimized ? (
              <Maximize2 className="size-3.5" aria-hidden />
            ) : (
              <Minus className="size-3.5" aria-hidden />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setExpanded((value) => !value);
              setMinimized(false);
            }}
            className="cursor-pointer rounded-lg p-1.5 text-slate-300 transition-all duration-150 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] active:scale-[0.95]"
            aria-label={expanded ? "Shrink evidence chat" : "Expand evidence chat"}
          >
            {expanded ? (
              <Minimize2 className="size-3.5" aria-hidden />
            ) : (
              <Maximize2 className="size-3.5" aria-hidden />
            )}
          </button>
          <button
            type="button"
            onClick={closePanel}
            className="cursor-pointer rounded-lg p-1.5 text-slate-300 transition-all duration-150 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] active:scale-[0.95]"
            aria-label="Close evidence chat"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>

      <div
        data-testid="floating-chat-body"
        className={cn(
          "min-w-0 max-w-full max-h-[calc(100dvh-7rem)] overflow-x-hidden overflow-y-auto border-t border-[var(--al-outline)] bg-white dark:bg-[#161e2e]",
          expanded && "max-h-[calc(100dvh-5rem)]",
          minimized && "hidden",
        )}
      >
        <div className="min-w-0 max-w-full space-y-3 border-b border-[var(--al-outline)] bg-slate-50 p-3.5 dark:bg-[#0f172a]">
          <div className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="al-eyebrow">Evidence target</div>
              <div className="mt-0.5 truncate text-sm font-bold tabular-nums text-[var(--al-on-surface)]">
                {title}
              </div>
              {activeCard && activeMemoSubtitle ? (
                <div className="mt-1 flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                  <span
                    className="min-w-0 truncate font-medium tabular-nums"
                    style={{ color: "var(--al-on-surface-muted)" }}
                  >
                    {activeMemoSubtitle}
                  </span>
                  <Link
                    href={`/signals/${activeCard.id}`}
                    className="inline-flex shrink-0 items-center gap-0.5 rounded font-semibold transition-opacity hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                    style={{ color: "var(--al-gold)" }}
                  >
                    Open memo ↗
                  </Link>
                </div>
              ) : null}
            </div>
            <Pill
              variant={
                activeCard
                  ? activeCard.status === "needs_review"
                    ? "amber"
                    : "gold"
                  : "gray"
              }
              className="normal-case"
            >
              {activeCard?.status === "needs_review"
                ? "Needs review"
                : activeCard
                  ? "Evidence ready"
                  : "No card"}
            </Pill>
          </div>

          {effectiveTicker && hasPersonalContext ? (
            <div
              data-testid="floating-chat-personal-strip"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              {activeOwnedShares > 0 ? (
                <span
                  data-testid="floating-chat-in-book"
                  className="inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums text-emerald-800 dark:border-emerald-800 dark:bg-[#0f2922] dark:text-emerald-200"
                >
                  <Briefcase className="size-2.5 shrink-0" aria-hidden="true" />
                  <span>{`In Book · ${activeOwnedShares.toLocaleString("en-US")} sh`}</span>
                </span>
              ) : null}
              {activeAlertsCount > 0 ? (
                <span
                  data-testid="floating-chat-alerts"
                  className="inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                >
                  <BellRing className="size-2.5 shrink-0" aria-hidden="true" />
                  <span>
                    {`${activeAlertsCount} ${activeAlertsCount === 1 ? "Alert" : "Alerts"}`}
                  </span>
                </span>
              ) : null}
            </div>
          ) : null}

          {effectiveTicker ? (
            <div
              data-testid="floating-chat-header-actions"
              className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
            >
              <button
                type="button"
                data-testid="floating-chat-pin-btn"
                aria-pressed={isActivePinned}
                onClick={handleToggleActivePin}
                title={
                  isActivePinned
                    ? `Unpin ${effectiveTicker}`
                    : `Pin ${effectiveTicker} for quick access`
                }
                className={cn(
                  "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-colors duration-150 active:scale-[0.97]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  isActivePinned
                    ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                )}
              >
                <Star
                  className={cn(
                    "size-3 shrink-0",
                    isActivePinned && "fill-current",
                  )}
                  style={isActivePinned ? undefined : { color: "var(--al-gold)" }}
                  aria-hidden="true"
                />
                <span>{isActivePinned ? "Pinned" : "Pin"}</span>
              </button>

              <button
                type="button"
                data-testid="floating-chat-buy-check-btn"
                onClick={handleOpenBuyCheck}
                title={`Run Anti-FOMO Buy Check for ${effectiveTicker}`}
                className={cn(
                  "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-colors duration-150 active:scale-[0.97]",
                  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf2d4]",
                  "dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                )}
              >
                <ShieldCheck className="size-3 shrink-0" aria-hidden="true" />
                <span>Buy Check</span>
              </button>

              {comparePeer ? (
                <Link
                  href={`/tickers?ticker=${encodeURIComponent(effectiveTicker)}&compare=${encodeURIComponent(comparePeer)}`}
                  data-testid="floating-chat-compare-link"
                  onClick={() => {
                    playDeskSound("tick");
                    closePanel();
                  }}
                  title={`Compare ${effectiveTicker} head-to-head against ${comparePeer}`}
                  className={cn(
                    "inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-[11px] font-semibold leading-tight text-[var(--al-on-surface)] transition-colors duration-150 active:scale-[0.97]",
                    "hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  )}
                >
                  <ArrowLeftRight
                    className="size-3 shrink-0"
                    style={{ color: "var(--al-gold)" }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{`Compare vs ${comparePeer}`}</span>
                </Link>
              ) : null}

              <button
                type="button"
                data-testid="floating-chat-copy-context-btn"
                onClick={handleCopyContext}
                title={`Copy ${effectiveTicker} evidence context Markdown brief`}
                className={cn(
                  "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-colors duration-150 active:scale-[0.97]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  isContextCopied
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-[#0f2922] dark:text-emerald-200"
                    : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                )}
              >
                {isContextCopied ? (
                  <>
                    <Check className="size-3 shrink-0" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy
                      className="size-3 shrink-0"
                      style={{ color: "var(--al-gold)" }}
                      aria-hidden="true"
                    />
                    <span>Copy Context</span>
                  </>
                )}
              </button>

              <Link
                href={`/tickers?ticker=${encodeURIComponent(effectiveTicker)}`}
                data-testid="floating-chat-open-desk-link"
                onClick={closePanel}
                title={`Open ${effectiveTicker} Decision Desk & Trade Plan`}
                className={cn(
                  "inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 rounded-full border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-2.5 py-1 text-[11px] font-semibold leading-tight text-[var(--al-on-surface)] transition-colors duration-150 active:scale-[0.97]",
                  "hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                )}
              >
                <span>Open Desk →</span>
              </Link>
            </div>
          ) : null}

          {effectiveRouteCardId == null ? (
            <form onSubmit={submitTicker} className="flex min-w-0 max-w-full gap-2">
              <input
                value={draftTicker}
                onChange={(event) => setDraftTicker(event.target.value)}
                className={cn(
                  "h-9 min-w-0 flex-1 rounded-xl border border-[var(--al-outline)] bg-white px-3 font-mono text-sm dark:bg-[#161e2e]",
                  "text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]",
                  "transition-colors duration-150 focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]",
                )}
                aria-label="Chat ticker"
                placeholder="NVDA"
              />
              <Button
                type="submit"
                variant="outline"
                size="lg"
                className="rounded-full px-3.5 active:scale-[0.985]"
              >
                <Search data-icon="inline-start" className="size-3.5" aria-hidden />
                Load
              </Button>
            </form>
          ) : null}

          {quickTickers.length > 0 ? (
            <div className="min-w-0 space-y-2 rounded-xl border border-[var(--al-outline)] bg-white p-2.5 dark:bg-[#161e2e]">
              <div
                data-testid="chat-portfolio-pills"
                className="min-w-0 space-y-1.5 bg-white dark:bg-[#161e2e]"
              >
                <div className="al-eyebrow">
                  {hasNotedQuickTickers
                    ? "Your Book & Pins · Notes"
                    : "Your Book & Pins"}
                </div>
                <div
                  role="group"
                  aria-label={
                    hasNotedQuickTickers
                      ? "Your Book and Pins and Notes"
                      : "Your Book and Pins"
                  }
                  className="flex min-w-0 flex-wrap gap-1.5"
                >
                  {visibleQuickTickers.map((item) => {
                    const isActive =
                      activeTickerKey.length > 0 &&
                      canonicalTickerKey(item.ticker) === activeTickerKey;
                    const isBook = item.source === "book";
                    const isNote = item.source === "note";
                    return (
                      <button
                        key={`${item.source}:${item.ticker}`}
                        type="button"
                        data-testid={
                          isNote
                            ? `floating-chat-quick-note-${item.ticker}`
                            : `chat-quick-ticker-${item.ticker}`
                        }
                        data-source={item.source}
                        aria-pressed={isActive}
                        onClick={() => selectQuickTicker(item.ticker)}
                        title={
                          isBook
                            ? `${item.ticker} · In your book`
                            : isNote
                              ? `${item.ticker} · Saved note`
                              : `${item.ticker} · Pinned idea`
                        }
                        className={cn(
                          "inline-flex max-w-full shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[11px] leading-tight transition-colors duration-150 active:scale-[0.97]",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                          isActive
                            ? "border-[var(--al-gold)] bg-[#fef9eb] font-semibold text-[#7c5a00] shadow-2xs dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-[var(--al-outline)] bg-[var(--al-surface)] font-medium text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                        )}
                      >
                        {isBook ? (
                          <Briefcase
                            className="size-3 shrink-0"
                            style={{ color: "var(--al-gold)" }}
                            aria-hidden="true"
                          />
                        ) : isNote ? (
                          <NotebookPen
                            className="size-3 shrink-0"
                            style={{ color: "var(--al-gold)" }}
                            aria-hidden="true"
                          />
                        ) : (
                          <Star
                            className={cn(
                              "size-3 shrink-0",
                              isActive && "fill-current",
                            )}
                            style={{ color: "var(--al-gold)" }}
                            aria-hidden="true"
                          />
                        )}
                        <span className="truncate">{item.ticker}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {presentQuickSources.length >= 2 ? (
                <div
                  data-testid="floating-chat-quick-filter"
                  role="group"
                  aria-label="Filter quick-jump tickers by source"
                  className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 border-t border-[var(--al-outline)] pt-2"
                >
                  <button
                    type="button"
                    data-testid="floating-chat-quick-filter-all"
                    aria-pressed={effectiveQuickSourceFilter === "all"}
                    onClick={() => handleSelectQuickSourceFilter("all")}
                    className={cn(
                      "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10.5px] font-semibold leading-tight tabular-nums transition-colors duration-150 active:scale-[0.97]",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                      effectiveQuickSourceFilter === "all"
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-[var(--al-outline)] bg-[var(--al-surface)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                    )}
                  >
                    {`All (${quickTickers.length})`}
                  </button>
                  {presentQuickSources.map((source) => {
                    const isSelected = effectiveQuickSourceFilter === source;
                    const label =
                      source === "book"
                        ? `Book (${quickSourceCounts.book})`
                        : source === "pin"
                          ? `Pins (${quickSourceCounts.pin})`
                          : `Notes (${quickSourceCounts.note})`;
                    return (
                      <button
                        key={source}
                        type="button"
                        data-testid={`floating-chat-quick-filter-${source}`}
                        aria-pressed={isSelected}
                        onClick={() => handleSelectQuickSourceFilter(source)}
                        className={cn(
                          "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10.5px] font-semibold leading-tight tabular-nums transition-colors duration-150 active:scale-[0.97]",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                          isSelected
                            ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                            : "border-[var(--al-outline)] bg-[var(--al-surface)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}

          {specialistOptions.length > 0 ? (
            <div className="min-w-0 max-w-full space-y-1.5">
              <div className="al-eyebrow">Specialist desks</div>
              <div
                role="group"
                aria-label="Switch specialist desk"
                className="flex min-w-0 max-w-full flex-wrap gap-1.5"
              >
                {specialistOptions.map((option) => {
                  const isActive = activeCard != null && option.card.id === activeCard.id;
                  const conviction = formatConviction(option.card);
                  return (
                    <button
                      key={option.key}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        resetCopyContextFeedback();
                        setSelectedCardState({
                          scope: selectionScope,
                          cardId: option.card.id,
                        });
                      }}
                      title={`${option.deskName} · ${option.card.signal}${conviction ? ` ${conviction}` : ""}`}
                      className={cn(
                        "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] leading-tight transition-all duration-150 active:scale-[0.97]",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                        isActive
                          ? "border-[var(--al-gold)] bg-[#fef9eb] font-semibold text-[#7c5a00] shadow-2xs dark:bg-[#241d0c] dark:text-[#f5d57a]"
                          : "border-[var(--al-outline)] bg-white font-medium text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:bg-[#161e2e]",
                      )}
                    >
                      <span
                        data-signal={option.card.signal}
                        aria-hidden
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          stanceDotClass(option.card.signal),
                        )}
                      />
                      <span>{option.deskName}</span>
                      {conviction ? (
                        <>
                          {" "}
                          <span className="font-mono text-[10px] tabular-nums opacity-80">
                            {conviction}
                          </span>
                        </>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {isLoading ? (
            <p
              className="text-xs"
              aria-live="polite"
              style={{ color: "var(--al-on-surface-muted)" }}
            >
              Loading evidence…
            </p>
          ) : null}
          {isError ? (
            <p
              data-testid="floating-chat-no-card-notice"
              className="min-w-0 max-w-full break-words rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-[#241d0c] dark:text-amber-200"
              role="status"
            >
              No signal card yet. Run the board first.
            </p>
          ) : null}
        </div>

        {activeSavedNote ? (
          <div
            data-testid="chat-active-note"
            title={activeSavedNote.note}
            className="flex min-w-0 max-w-full items-start gap-2 border-b border-amber-300 bg-[#fef9eb] px-3.5 py-2 text-[11.5px] leading-snug text-slate-900 dark:border-amber-800 dark:bg-[#241d0c] dark:text-slate-100"
          >
            <NotebookPen
              className="mt-0.5 size-3.5 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <p className="min-w-0 flex-1 line-clamp-2 break-words">
              <span className="font-semibold">My note:</span>{" "}
              <span className="text-slate-700 dark:text-slate-300">
                {activeSavedNote.note}
              </span>
            </p>
          </div>
        ) : null}

        <SignalEvidenceChat
          cardId={activeCard?.id}
          ticker={displayTicker}
          title={title}
          prefillPrompt={prefillPrompt}
          onClearPrefill={() => setPrefillPrompt(null)}
          compact={!expanded}
          showHeader={false}
          className="min-w-0 max-w-full rounded-none border-0 bg-white p-3.5 shadow-none dark:bg-[#161e2e]"
        />

        <div
          data-testid="floating-chat-footer"
          className="al-print-hide print:hidden flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)] bg-slate-50 px-3.5 py-2 text-[11px] dark:bg-[#0f172a]"
        >
          <span
            className="min-w-0 break-words font-medium"
            style={{ color: "var(--al-on-surface-muted)" }}
          >
            Engine offline or slow?
          </span>
          <Link
            href="/settings"
            data-testid="floating-chat-settings-link"
            onClick={closePanel}
            title="Configure LLM provider and test engine connection"
            className={cn(
              "inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--al-outline)] bg-white px-2.5 py-0.5 text-[11px] font-semibold leading-tight text-[var(--al-on-surface)] transition-colors duration-150 active:scale-[0.97] dark:bg-[#161e2e]",
              "hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
            )}
          >
            <Settings
              className="size-3 shrink-0"
              style={{ color: "var(--al-gold)" }}
              aria-hidden="true"
            />
            <span>Settings</span>
          </Link>
        </div>
      </div>
    </aside>
    {effectiveTicker ? (
      <BuyRealityCheckModal
        open={isBuyCheckOpen}
        onClose={() => setBuyCheckOpen(false)}
        ticker={effectiveTicker}
        spot={buyCheckLevels.spotPrice}
        sma20={buyCheckLevels.sma20}
        sma50={buyCheckLevels.sma50}
        stop={buyCheckLevels.supportPrice ?? buyCheckLevels.invalidationPrice}
        target={buyCheckLevels.resistancePrice}
        consensusSignal={resolveBuyCheckConsensusSignal(
          matchingActiveCard?.signal,
        )}
        evidencePct={normalizeEvidencePct(matchingActiveCard?.confidence)}
        daysToEarnings={null}
      />
    ) : null}
    </>
  );
}
