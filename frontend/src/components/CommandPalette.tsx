"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Compass,
  CornerDownLeft,
  FileText,
  Globe,
  LayoutDashboard,
  Minus,
  Moon,
  Search,
  Sparkles,
  Star,
  Sun,
  TrendingDown,
  TrendingUp,
  Users,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";

import { fetchSignals } from "@/lib/api";
import { marketForTicker, useMarket, type MarketId } from "@/lib/market-context";
import { cn } from "@/lib/utils";
import type { Signal } from "@/types/api";

export interface CommandPaletteProps {
  className?: string;
}

type CommandGroupId = "workspaces" | "tickers" | "actions";
type PaletteActionId = "switch-market" | "toggle-theme";

interface SignalSnapshot {
  signal: Signal;
  conviction: number | null;
  confidence: number | null;
}

interface BaseCommandItem {
  id: string;
  group: CommandGroupId;
  label: string;
  subtitle?: string;
  badge?: string;
  tickerSymbol?: string;
  keywords: string[];
  icon: LucideIcon;
  highlight?: boolean;
}

interface LinkCommandItem extends BaseCommandItem {
  kind: "link";
  href: string;
  targetMarket?: MarketId;
}

interface ActionCommandItem extends BaseCommandItem {
  kind: "action";
  action: PaletteActionId;
}

type CommandItem = LinkCommandItem | ActionCommandItem;

interface QuickTickerDef {
  symbol: string;
  name: string;
  exchange: "US" | "HKEX";
  keywords: string[];
}

const QUICK_TICKERS: QuickTickerDef[] = [
  { symbol: "NVDA", name: "NVIDIA", exchange: "US", keywords: ["gpu", "ai", "semiconductor", "chips"] },
  { symbol: "MSFT", name: "Microsoft", exchange: "US", keywords: ["cloud", "azure", "ai", "software"] },
  { symbol: "LLY", name: "Eli Lilly", exchange: "US", keywords: ["pharma", "glp-1", "healthcare", "biotech"] },
  { symbol: "TSLA", name: "Tesla", exchange: "US", keywords: ["ev", "auto", "robotics", "energy"] },
  { symbol: "AAPL", name: "Apple", exchange: "US", keywords: ["iphone", "consumer", "hardware", "tech"] },
  { symbol: "TSM", name: "TSMC", exchange: "US", keywords: ["foundry", "chips", "taiwan", "semiconductor"] },
  { symbol: "0700.HK", name: "Tencent 騰訊", exchange: "HKEX", keywords: ["tencent", "gaming", "wechat", "hk", "china", "騰訊"] },
  { symbol: "9988.HK", name: "Alibaba 阿里巴巴", exchange: "HKEX", keywords: ["alibaba", "ecommerce", "cloud", "hk", "china", "阿里巴巴"] },
  { symbol: "1299.HK", name: "AIA 友邦", exchange: "HKEX", keywords: ["aia", "insurance", "hk", "友邦"] },
  { symbol: "0005.HK", name: "HSBC 滙豐", exchange: "HKEX", keywords: ["hsbc", "bank", "finance", "hk", "滙豐"] },
  { symbol: "3690.HK", name: "Meituan 美團", exchange: "HKEX", keywords: ["meituan", "delivery", "consumer", "hk", "china", "美團"] },
];

const WORKSPACE_ITEMS: Omit<LinkCommandItem, "kind">[] = [
  {
    id: "hub-desk",
    group: "workspaces",
    label: "Desk",
    subtitle: "Morning brief, market pulse & active signals",
    badge: "Hub",
    href: "/",
    keywords: ["home", "today", "brief", "overview", "desk"],
    icon: LayoutDashboard,
  },
  {
    id: "hub-tickers",
    group: "workspaces",
    label: "Stocks & Decision Desk",
    subtitle: "Multi-analyst verdicts, debate & live runs",
    badge: "Hub",
    href: "/tickers",
    keywords: ["stocks", "tickers", "decision", "verdict", "analyze", "board"],
    icon: Compass,
  },
  {
    id: "hub-signals",
    group: "workspaces",
    label: "Research",
    subtitle: "Signal cards, sector memos & grounded citations",
    badge: "Hub",
    href: "/signals",
    keywords: ["research", "signals", "memos", "reports", "cards"],
    icon: FileText,
  },
  {
    id: "hub-performance",
    group: "workspaces",
    label: "Performance",
    subtitle: "Hit rates, calibration & historical accuracy",
    badge: "Hub",
    href: "/performance",
    keywords: ["performance", "accuracy", "track record", "returns", "hit rate"],
    icon: TrendingUp,
  },
  {
    id: "hub-agents",
    group: "workspaces",
    label: "Analysts",
    subtitle: "Specialist desks & custom research skills",
    badge: "Hub",
    href: "/agents",
    keywords: ["analysts", "agents", "specialists", "skills", "prompts"],
    icon: Users,
  },
  {
    id: "hub-observability",
    group: "workspaces",
    label: "System Console",
    subtitle: "Pipeline telemetry, latency & token spend",
    badge: "Hub",
    href: "/observability",
    keywords: ["system", "console", "observability", "telemetry", "spend", "logs", "pipeline"],
    icon: Activity,
  },
];

const GROUP_LABELS: Record<CommandGroupId, string> = {
  workspaces: "Workspaces",
  tickers: "Quick Tickers (US & HKEX)",
  actions: "Quick Actions",
};

const GROUP_ORDER: CommandGroupId[] = ["workspaces", "tickers", "actions"];

const TICKER_PATTERN = /^[A-Z0-9]{1,6}(?:\.[A-Z]{1,3})?$/;

// Module-level lazy cache for latest live signal badges (no QueryClientProvider required).
const SIGNAL_CACHE_TTL_MS = 60_000;
let cachedSignals: Map<string, SignalSnapshot> = new Map();
let cachedSignalsFetchedAt = 0;
let inflightSignalsPromise: Promise<Map<string, SignalSnapshot> | null> | null = null;

function loadLatestSignalSnapshots(): Promise<Map<string, SignalSnapshot> | null> {
  const now = Date.now();
  if (cachedSignals.size > 0 && now - cachedSignalsFetchedAt < SIGNAL_CACHE_TTL_MS) {
    return Promise.resolve(cachedSignals);
  }
  if (inflightSignalsPromise) {
    return inflightSignalsPromise;
  }
  if (typeof fetch !== "function") {
    return Promise.resolve(null);
  }

  inflightSignalsPromise = fetchSignals({ page: 1, page_size: 40 })
    .then((res) => {
      if (!res?.items?.length) return null;
      const next = new Map<string, SignalSnapshot>();
      for (const card of res.items) {
        const key = card.ticker.trim().toUpperCase();
        if (!key || next.has(key)) continue;
        next.set(key, {
          signal: card.signal,
          conviction:
            card.conviction_stated !== false &&
            typeof card.conviction === "number" &&
            Number.isFinite(card.conviction)
              ? card.conviction
              : null,
          confidence:
            typeof card.confidence === "number" && Number.isFinite(card.confidence)
              ? card.confidence
              : null,
        });
      }
      if (next.size > 0) {
        cachedSignals = next;
        cachedSignalsFetchedAt = Date.now();
      }
      return next.size > 0 ? next : null;
    })
    .catch(() => null)
    .finally(() => {
      inflightSignalsPromise = null;
    });

  return inflightSignalsPromise;
}

function signalBadgeStyle(signal: Signal): {
  bg: string;
  fg: string;
  border: string;
  icon: LucideIcon;
} {
  if (signal === "BULLISH") {
    return {
      bg: "var(--al-green-bg)",
      fg: "var(--al-green-fg)",
      border: "color-mix(in srgb, var(--al-bullish) 32%, transparent)",
      icon: TrendingUp,
    };
  }
  if (signal === "BEARISH") {
    return {
      bg: "var(--al-red-bg)",
      fg: "var(--al-red-fg)",
      border: "color-mix(in srgb, var(--al-bearish) 32%, transparent)",
      icon: TrendingDown,
    };
  }
  return {
    bg: "var(--al-amber-bg)",
    fg: "var(--al-amber-fg)",
    border: "color-mix(in srgb, var(--al-amber-bold) 34%, transparent)",
    icon: Minus,
  };
}

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

function readDomDarkTheme(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("dark");
}

function toggleDomTheme(): boolean {
  if (typeof document === "undefined") return false;
  const nextIsDark = !document.documentElement.classList.contains("dark");
  if (nextIsDark) {
    document.documentElement.classList.add("dark");
  } else {
    document.documentElement.classList.remove("dark");
  }
  try {
    localStorage.setItem("marketpulse-theme", nextIsDark ? "dark" : "light");
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
  return nextIsDark;
}

function normalizeCustomTicker(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned || cleaned.includes(" ")) return null;
  if (!TICKER_PATTERN.test(cleaned)) return null;
  return cleaned;
}

function matchesQuery(item: CommandItem, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  const haystack = [
    item.label,
    item.subtitle ?? "",
    item.badge ?? "",
    ...item.keywords,
  ]
    .join(" ")
    .toLowerCase();

  return tokens.every((token) => haystack.includes(token));
}

export function CommandPalette({ className }: CommandPaletteProps) {
  const isClient = useIsClient();
  const { market, setMarket } = useMarket();

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [isDark, setIsDark] = React.useState(false);
  const [signalSnapshots, setSignalSnapshots] = React.useState<Map<string, SignalSnapshot>>(
    () => new Map(cachedSignals),
  );

  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const itemRefs = React.useRef<Map<string, HTMLElement>>(new Map());
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const openPalette = React.useCallback(() => {
    setIsDark(readDomDarkTheme());
    setQuery("");
    setActiveIndex(0);
    setOpen(true);

    const isFresh =
      cachedSignals.size > 0 && Date.now() - cachedSignalsFetchedAt < SIGNAL_CACHE_TTL_MS;
    if (isFresh) {
      setSignalSnapshots(new Map(cachedSignals));
      return;
    }

    void loadLatestSignalSnapshots().then((next) => {
      if (next && mountedRef.current) {
        setSignalSnapshots(new Map(next));
      }
    });
  }, []);

  const closePalette = React.useCallback(() => {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
    requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }, []);

  // Global Cmd+K / Ctrl+K shortcut & Escape dismissal.
  React.useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) {
          closePalette();
        } else {
          openPalette();
        }
        return;
      }

      if (e.key === "Escape" && open) {
        e.preventDefault();
        closePalette();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, openPalette, closePalette]);

  // Focus search input and lock body scroll while open.
  React.useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const executeAction = React.useCallback(
    (action: PaletteActionId) => {
      if (action === "switch-market") {
        const next: MarketId = market === "us" ? "hk" : "us";
        setMarket(next);
        closePalette();
      } else if (action === "toggle-theme") {
        const nextDark = toggleDomTheme();
        setIsDark(nextDark);
        closePalette();
      }
    },
    [market, setMarket, closePalette],
  );

  const allItems = React.useMemo<CommandItem[]>(() => {
    const workspaceEntries: LinkCommandItem[] = WORKSPACE_ITEMS.map((item) => ({
      ...item,
      kind: "link",
    }));

    const tickerEntries: LinkCommandItem[] = QUICK_TICKERS.map((t) => ({
      id: `ticker-${t.symbol}`,
      kind: "link",
      group: "tickers",
      label: t.symbol,
      subtitle: t.name,
      badge: t.exchange,
      tickerSymbol: t.symbol.toUpperCase(),
      href: `/tickers?ticker=${encodeURIComponent(t.symbol)}`,
      keywords: [t.symbol, t.name, t.exchange, ...t.keywords],
      icon: TrendingUp,
      targetMarket: marketForTicker(t.symbol),
    }));

    const nextMarketLabel = market === "us" ? "HK (HKEX)" : "US";
    const actionEntries: CommandItem[] = [
      {
        id: "action-switch-market",
        kind: "action",
        group: "actions",
        label: `Switch Market to ${nextMarketLabel}`,
        subtitle: `Currently viewing ${market === "us" ? "United States (USD)" : "Hong Kong (HKD)"}`,
        badge: market === "us" ? "US → HK" : "HK → US",
        keywords: ["market", "switch", "us", "hk", "hkex", "hong kong", "united states", "currency"],
        icon: Globe,
        action: "switch-market",
      },
      {
        id: "action-toggle-theme",
        kind: "action",
        group: "actions",
        label: isDark ? "Switch to Light Theme" : "Switch to Dark Theme",
        subtitle: "Toggle MarketPulse appearance across all desks",
        badge: isDark ? "Light" : "Dark",
        keywords: ["theme", "dark", "light", "mode", "appearance", "toggle"],
        icon: isDark ? Sun : Moon,
        action: "toggle-theme",
      },
      {
        id: "action-watchlist",
        kind: "link",
        group: "actions",
        label: "Open Watchlist",
        subtitle: "Saved tickers, notes & coverage list",
        badge: "List",
        href: "/list",
        keywords: ["watchlist", "list", "saved", "favorites", "bookmarks"],
        icon: Star,
      },
      {
        id: "action-supply-chain",
        kind: "link",
        group: "actions",
        label: "Open Supply Chain Map",
        subtitle: "Upstream & downstream ecosystem impact graph",
        badge: "Graph",
        href: "/supply-chain",
        keywords: ["supply chain", "map", "graph", "ecosystem", "upstream", "downstream"],
        icon: Workflow,
      },
    ];

    return [...workspaceEntries, ...tickerEntries, ...actionEntries];
  }, [market, isDark]);

  const filteredItems = React.useMemo<CommandItem[]>(() => {
    const normalized = query.trim().toLowerCase();
    const matched = allItems.filter((item) => matchesQuery(item, normalized));

    const customTicker = normalizeCustomTicker(query);
    const hasExactTicker =
      customTicker != null &&
      QUICK_TICKERS.some((t) => t.symbol.toUpperCase() === customTicker);

    if (customTicker && !hasExactTicker) {
      const inferredMarket = marketForTicker(customTicker);
      const customEntry: LinkCommandItem = {
        id: `custom-ticker-${customTicker}`,
        kind: "link",
        group: "tickers",
        label: `Analyze ${customTicker} on Decision Desk →`,
        subtitle: `Run or inspect multi-analyst coverage (${inferredMarket === "hk" ? "HKEX" : "US"})`,
        badge: inferredMarket === "hk" ? "HKEX" : "US",
        tickerSymbol: customTicker,
        href: `/tickers?ticker=${encodeURIComponent(customTicker)}`,
        keywords: [customTicker],
        icon: Sparkles,
        highlight: true,
        targetMarket: inferredMarket,
      };

      const firstTickerIdx = matched.findIndex((i) => i.group === "tickers");
      if (firstTickerIdx >= 0) {
        return [
          ...matched.slice(0, firstTickerIdx),
          customEntry,
          ...matched.slice(firstTickerIdx),
        ];
      }
      return [customEntry, ...matched];
    }

    return matched;
  }, [allItems, query]);

  const clampedIndex =
    filteredItems.length === 0
      ? -1
      : Math.min(Math.max(activeIndex, 0), filteredItems.length - 1);

  const groupedSections = React.useMemo(() => {
    const sections: Array<{
      id: CommandGroupId;
      label: string;
      entries: Array<{ item: CommandItem; flatIndex: number }>;
    }> = [];

    for (const groupId of GROUP_ORDER) {
      const groupItems = filteredItems.filter((item) => item.group === groupId);
      if (groupItems.length > 0) {
        sections.push({
          id: groupId,
          label: GROUP_LABELS[groupId],
          entries: [],
        });
      }
    }

    // Assign flat indices strictly in visual group order so ArrowUp/ArrowDown match visual rows.
    let flatIndex = 0;
    for (const section of sections) {
      const groupItems = filteredItems.filter((item) => item.group === section.id);
      for (const item of groupItems) {
        section.entries.push({ item, flatIndex });
        flatIndex += 1;
      }
    }

    return sections;
  }, [filteredItems]);

  const orderedItems = React.useMemo(
    () => groupedSections.flatMap((s) => s.entries.map((e) => e.item)),
    [groupedSections],
  );

  const scrollItemIntoView = React.useCallback((itemId: string) => {
    const el = itemRefs.current.get(itemId);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest" });
    }
  }, []);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (orderedItems.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = (clampedIndex + 1) % orderedItems.length;
      setActiveIndex(next);
      scrollItemIntoView(orderedItems[next].id);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = (clampedIndex - 1 + orderedItems.length) % orderedItems.length;
      setActiveIndex(prev);
      scrollItemIntoView(orderedItems[prev].id);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = orderedItems[clampedIndex];
      if (!target) return;
      const node = itemRefs.current.get(target.id);
      if (node) {
        node.click();
      } else if (target.kind === "action") {
        executeAction(target.action);
      }
    }
  };

  const activeItemId = clampedIndex >= 0 ? orderedItems[clampedIndex]?.id : undefined;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openPalette}
        aria-label="Open command palette"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn(
          "group inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium",
          "cursor-pointer transition-all duration-150",
          "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
          "hover:border-[var(--al-gold)]/45 hover:bg-[var(--al-surface-elevated)] hover:text-[var(--al-on-surface)]",
          "active:scale-[0.985]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
          className,
        )}
      >
        <Search
          className="size-3.5 shrink-0 transition-colors duration-150 group-hover:text-[var(--al-gold)]"
          aria-hidden
        />
        <span className="hidden sm:inline">Search</span>
        <kbd
          className={cn(
            "inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none",
            "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)]",
            "transition-colors duration-150 group-hover:border-[var(--al-gold)]/40 group-hover:text-[var(--al-gold)]",
          )}
        >
          ⌘K
        </kbd>
      </button>

      {open &&
        isClient &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-3 pt-[10vh] backdrop-blur-sm dark:bg-black/65 sm:px-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                closePalette();
              }
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Command palette"
              className={cn(
                "w-full max-w-xl overflow-hidden rounded-2xl border",
                "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)]",
                "shadow-[var(--al-shadow-premium)]",
              )}
            >
              {/* Gold accent top hairline */}
              <div
                aria-hidden
                className="h-[2px] w-full"
                style={{
                  background:
                    "linear-gradient(90deg, transparent 0%, var(--al-gold) 35%, var(--al-gold-light) 65%, transparent 100%)",
                }}
              />

              {/* Search header */}
              <div className="flex items-center gap-2.5 border-b border-[var(--al-outline)] px-4 py-3">
                <Search className="size-4 shrink-0 text-[var(--al-gold)]" aria-hidden />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Jump to workspace, ticker (NVDA, 0700.HK, AVGO), or action…"
                  aria-label="Search commands and tickers"
                  aria-controls="command-palette-listbox"
                  aria-activedescendant={activeItemId ? `cmd-opt-${activeItemId}` : undefined}
                  autoComplete="off"
                  spellCheck={false}
                  className={cn(
                    "w-full bg-transparent text-sm text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]",
                    "focus:outline-none",
                  )}
                />
                {query.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      setActiveIndex(0);
                      inputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className={cn(
                      "inline-flex size-6 items-center justify-center rounded-md border border-transparent",
                      "cursor-pointer text-[var(--al-on-surface-muted)] transition-all duration-150",
                      "hover:border-[var(--al-gold)]/45 hover:bg-[var(--al-hover)] hover:text-[var(--al-on-surface)]",
                      "active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                    )}
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                )}
                <button
                  type="button"
                  onClick={closePalette}
                  aria-label="Close command palette"
                  className={cn(
                    "inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                    "cursor-pointer border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
                    "transition-all duration-150 hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)]",
                    "active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                  )}
                >
                  ESC
                </button>
              </div>

              {/* Results list */}
              <div
                id="command-palette-listbox"
                role="listbox"
                aria-label="Command palette results"
                className="max-h-[60vh] overflow-y-auto p-2"
              >
                {groupedSections.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-10 text-center">
                    <Search className="size-5 text-[var(--al-on-surface-muted)]" aria-hidden />
                    <p className="text-sm font-medium text-[var(--al-on-surface)]">
                      No matching commands or tickers
                    </p>
                    <p className="text-xs text-[var(--al-on-surface-muted)]">
                      Try a hub name like &ldquo;Performance&rdquo; or any symbol like{" "}
                      <span className="font-mono font-semibold text-[var(--al-gold)]">AMD</span> or{" "}
                      <span className="font-mono font-semibold text-[var(--al-gold)]">1810.HK</span>.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {groupedSections.map((section) => (
                      <div key={section.id} role="group" aria-label={section.label}>
                        <div className="al-eyebrow px-2.5 pb-1 pt-1">{section.label}</div>
                        <div className="space-y-1">
                          {section.entries.map(({ item, flatIndex }) => {
                            const selected = flatIndex === clampedIndex;
                            const Icon = item.icon;
                            const isTicker = item.group === "tickers" && !item.highlight;
                            const liveSnapshot = item.tickerSymbol
                              ? signalSnapshots.get(item.tickerSymbol)
                              : undefined;
                            const liveBadgeMeta = liveSnapshot
                              ? signalBadgeStyle(liveSnapshot.signal)
                              : null;
                            const LiveSignalIcon = liveBadgeMeta?.icon ?? null;

                            const rowClasses = cn(
                              "group flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left",
                              "cursor-pointer transition-all duration-150 active:scale-[0.985]",
                              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
                              selected
                                ? "border-[var(--al-gold)]/55 bg-[var(--al-gold-container)]/45 text-[var(--al-on-surface)] shadow-sm dark:bg-[var(--al-gold-container)]/55"
                                : item.highlight
                                  ? "border-[var(--al-gold)]/35 bg-[var(--al-gold-container)]/20 text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/55"
                                  : "border-transparent bg-transparent text-[var(--al-on-surface)] hover:border-[var(--al-gold)]/45 hover:bg-[var(--al-hover)]",
                            );

                            const innerContent = (
                              <>
                                <div className="flex min-w-0 items-center gap-3">
                                  <span
                                    className={cn(
                                      "flex size-8 shrink-0 items-center justify-center rounded-lg border transition-colors duration-150",
                                      selected || item.highlight
                                        ? "border-[var(--al-gold)]/45 bg-[var(--al-gold-container)] text-[var(--al-gold)]"
                                        : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)] group-hover:border-[var(--al-gold)]/40 group-hover:text-[var(--al-gold)]",
                                    )}
                                  >
                                    <Icon className="size-4" aria-hidden />
                                  </span>

                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span
                                        className={cn(
                                          "truncate text-sm font-semibold",
                                          isTicker && "font-mono tracking-tight",
                                          item.highlight && "text-[var(--al-gold)]",
                                        )}
                                      >
                                        {item.label}
                                      </span>
                                      {item.badge && (
                                        <span
                                          className={cn(
                                            "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                                            item.badge === "HKEX"
                                              ? "border-[var(--al-gold)]/35 bg-[var(--al-gold-container)] text-[var(--al-gold)]"
                                              : "border-[var(--al-outline)] bg-[var(--al-surface-card)] text-[var(--al-on-surface-muted)]",
                                          )}
                                        >
                                          {item.badge}
                                        </span>
                                      )}
                                      {liveSnapshot && liveBadgeMeta && LiveSignalIcon && (
                                        <span
                                          title={
                                            liveSnapshot.confidence != null
                                              ? `Latest signal: ${liveSnapshot.signal}${liveSnapshot.conviction != null ? ` · Conviction ${Math.round(liveSnapshot.conviction)}/5` : ""} · ${Math.round(liveSnapshot.confidence <= 1 ? liveSnapshot.confidence * 100 : liveSnapshot.confidence)}% evidence`
                                              : `Latest signal: ${liveSnapshot.signal}`
                                          }
                                          className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold uppercase leading-none tracking-wider"
                                          style={{
                                            backgroundColor: liveBadgeMeta.bg,
                                            color: liveBadgeMeta.fg,
                                            borderColor: liveBadgeMeta.border,
                                          }}
                                        >
                                          <LiveSignalIcon className="size-2.5 shrink-0" aria-hidden />
                                          <span>{liveSnapshot.signal}</span>
                                          {liveSnapshot.conviction != null ? (
                                            <span className="tabular-nums opacity-85">
                                              · {Math.round(liveSnapshot.conviction)}/5
                                            </span>
                                          ) : null}
                                        </span>
                                      )}
                                    </div>
                                    {item.subtitle && (
                                      <p className="truncate text-xs text-[var(--al-on-surface-muted)]">
                                        {item.subtitle}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <span
                                  className={cn(
                                    "flex shrink-0 items-center text-[var(--al-on-surface-muted)] transition-all duration-150",
                                    selected
                                      ? "translate-x-0 text-[var(--al-gold)] opacity-100"
                                      : "opacity-40 group-hover:translate-x-0.5 group-hover:text-[var(--al-gold)] group-hover:opacity-100",
                                  )}
                                >
                                  {item.kind === "link" ? (
                                    <ArrowUpRight className="size-4" aria-hidden />
                                  ) : (
                                    <CornerDownLeft className="size-3.5" aria-hidden />
                                  )}
                                </span>
                              </>
                            );

                            const setNodeRef = (el: HTMLElement | null) => {
                              if (el) {
                                itemRefs.current.set(item.id, el);
                              } else {
                                itemRefs.current.delete(item.id);
                              }
                            };

                            if (item.kind === "link") {
                              return (
                                <Link
                                  key={item.id}
                                  id={`cmd-opt-${item.id}`}
                                  ref={setNodeRef}
                                  role="option"
                                  aria-selected={selected}
                                  href={item.href}
                                  onMouseEnter={() => setActiveIndex(flatIndex)}
                                  onClick={() => {
                                    if (item.targetMarket) {
                                      setMarket(item.targetMarket);
                                    }
                                    closePalette();
                                  }}
                                  className={rowClasses}
                                >
                                  {innerContent}
                                </Link>
                              );
                            }

                            return (
                              <button
                                key={item.id}
                                id={`cmd-opt-${item.id}`}
                                ref={setNodeRef}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                onMouseEnter={() => setActiveIndex(flatIndex)}
                                onClick={() => executeAction(item.action)}
                                className={rowClasses}
                              >
                                {innerContent}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Sleek bottom Keyboard Hint Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--al-outline)] bg-[var(--al-surface-card)] px-4 py-2 text-[11px] text-[var(--al-on-surface-muted)]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--al-on-surface)]">
                      ↑↓
                    </kbd>
                    Navigate
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--al-on-surface)]">
                      ↵
                    </kbd>
                    Open
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <kbd className="rounded border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--al-on-surface)]">
                      Esc
                    </kbd>
                    Close
                  </span>
                  <span className="hidden sm:inline" aria-hidden="true">
                    ·
                  </span>
                  <span className="hidden sm:inline">
                    Type any symbol like{" "}
                    <span className="font-mono font-semibold text-[var(--al-gold)]">
                      AVGO or 0700.HK
                    </span>
                  </span>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 font-medium">
                  <span
                    className="inline-block size-1.5 rounded-full"
                    style={{ background: "var(--al-gold)" }}
                    aria-hidden
                  />
                  <strong className="font-mono uppercase text-[var(--al-on-surface)]">
                    {market}
                  </strong>
                </span>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
