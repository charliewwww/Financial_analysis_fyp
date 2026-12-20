"use client";

import type { FormEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Maximize2, MessageSquareText, Minimize2, Minus, Search, X } from "lucide-react";
import { usePathname } from "next/navigation";

import { fetchLatestSignal, fetchSignalCard } from "@/lib/api";
import { SignalEvidenceChat } from "@/components/SignalEvidenceChat";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/primitives";
import { cn } from "@/lib/utils";

function normalizeTicker(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

function signalIdFromPath(pathname: string): number | null {
  const match = pathname.match(/^\/signals\/(\d+)/);
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isFinite(id) ? id : null;
}

export function FloatingEvidenceChat() {
  const pathname = usePathname();
  const routeCardId = signalIdFromPath(pathname);
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [draftTicker, setDraftTicker] = useState("NVDA");
  const [ticker, setTicker] = useState("NVDA");

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const wasOpen = useRef(false);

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

  // Escape closes the panel.
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const detailCard = useQuery({
    queryKey: ["signal", "floating-chat", routeCardId],
    queryFn: () => fetchSignalCard(routeCardId!),
    enabled: open && routeCardId != null,
    retry: false,
  });

  const latestCard = useQuery({
    queryKey: ["signal", "floating-chat", "latest", ticker],
    queryFn: () => fetchLatestSignal(ticker),
    enabled: open && routeCardId == null && ticker.length > 0,
    retry: false,
  });

  const card = routeCardId != null ? detailCard.data : latestCard.data;
  const isLoading = routeCardId != null ? detailCard.isLoading : latestCard.isLoading;
  const isError = routeCardId != null ? detailCard.isError : latestCard.isError;
  const displayTicker = card?.ticker ?? (routeCardId != null ? "signal card" : ticker);
  const title = useMemo(
    () => (routeCardId != null ? `Signal #${routeCardId}` : `Latest ${displayTicker} card`),
    [displayTicker, routeCardId],
  );

  function submitTicker(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = normalizeTicker(draftTicker);
    if (!next) return;
    setTicker(next);
  }

  if (!open) {
    return (
      <button
        type="button"
        ref={triggerRef}
        onClick={() => {
          setOpen(true);
          setMinimized(false);
        }}
        className={cn(
          "al-gold-gradient fixed bottom-4 right-4 z-50 inline-flex size-11 cursor-pointer items-center justify-center gap-2 rounded-full border-0 p-0 text-sm font-bold tracking-tight",
          "sm:bottom-5 sm:right-5 sm:size-auto sm:px-4 sm:py-2.5",
          "text-[var(--al-gold-on)] ring-1 ring-black/10 shadow-[var(--al-shadow-gold-hi)] transition-all duration-150 active:scale-[0.985] dark:ring-white/15",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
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
    <aside
      ref={panelRef}
      role="dialog"
      aria-label="MarketPulse evidence chat"
      tabIndex={-1}
      className={cn(
        "fixed bottom-4 right-3 z-50 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-2xl border outline-none sm:right-5",
        "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] shadow-2xl backdrop-blur-xl",
      )}
      style={{ width: expanded ? "min(640px, calc(100vw - 1.5rem))" : "min(392px, calc(100vw - 1.5rem))" }}
    >
      {/* Signature 2px warm-gold top hairline */}
      <div
        aria-hidden
        className="h-[2px] w-full"
        style={{ background: "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)" }}
      />

      <div className="flex h-11 items-center justify-between gap-3 bg-slate-950 px-3.5 text-slate-50 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => minimized && setMinimized(false)}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left text-sm font-semibold tracking-tight"
          aria-label={minimized ? "Expand evidence chat" : "Minimize evidence chat"}
        >
          <MessageSquareText className="size-4 shrink-0" style={{ color: "var(--al-gold-light)" }} aria-hidden />
          <span className="truncate">MarketPulse Chat</span>
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMinimized((value) => !value)}
            className="cursor-pointer rounded-lg p-1.5 text-slate-300 transition-all duration-150 hover:bg-white/10 hover:text-white active:scale-[0.95]"
            aria-label={minimized ? "Expand evidence chat" : "Minimize evidence chat"}
          >
            {minimized ? <Maximize2 className="size-3.5" aria-hidden /> : <Minus className="size-3.5" aria-hidden />}
          </button>
          <button
            type="button"
            onClick={() => {
              setExpanded((value) => !value);
              setMinimized(false);
            }}
            className="cursor-pointer rounded-lg p-1.5 text-slate-300 transition-all duration-150 hover:bg-white/10 hover:text-white active:scale-[0.95]"
            aria-label={expanded ? "Shrink evidence chat" : "Expand evidence chat"}
          >
            {expanded ? <Minimize2 className="size-3.5" aria-hidden /> : <Maximize2 className="size-3.5" aria-hidden />}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="cursor-pointer rounded-lg p-1.5 text-slate-300 transition-all duration-150 hover:bg-white/10 hover:text-white active:scale-[0.95]"
            aria-label="Close evidence chat"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      </div>

      <div
        className={cn(
          "max-h-[calc(100dvh-7rem)] overflow-y-auto border-t border-[var(--al-outline)] bg-[var(--al-surface-elevated)]",
          expanded && "max-h-[calc(100dvh-5rem)]",
          minimized && "hidden",
        )}
      >
        <div className="space-y-3 border-b border-[var(--al-outline)] bg-[var(--al-surface-card)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="al-eyebrow">Evidence target</div>
              <div className="mt-0.5 truncate text-sm font-bold text-[var(--al-on-surface)]">{title}</div>
            </div>
            <Pill
              variant={card ? (card.status === "needs_review" ? "amber" : "gold") : "gray"}
              className="normal-case"
            >
              {card?.status === "needs_review" ? "Needs review" : card ? "Evidence ready" : "No card"}
            </Pill>
          </div>

          {routeCardId == null ? (
            <form onSubmit={submitTicker} className="flex gap-2">
              <input
                value={draftTicker}
                onChange={(event) => setDraftTicker(event.target.value)}
                className={cn(
                  "h-9 min-w-0 flex-1 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3 font-mono text-sm",
                  "text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]",
                  "transition-colors duration-150 focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25",
                )}
                aria-label="Chat ticker"
                placeholder="NVDA"
              />
              <Button type="submit" variant="outline" size="lg" className="rounded-full px-3.5 active:scale-[0.985]">
                <Search data-icon="inline-start" className="size-3.5" aria-hidden />
                Load
              </Button>
            </form>
          ) : null}

          {isLoading ? (
            <p className="text-xs" aria-live="polite" style={{ color: "var(--al-on-surface-muted)" }}>
              Loading evidence…
            </p>
          ) : null}
          {isError ? (
            <p className="text-xs text-amber-700 dark:text-amber-300" role="status">
              No signal card found for this target yet. Run the analyst board, then ask from the published evidence.
            </p>
          ) : null}
        </div>

        <SignalEvidenceChat
          cardId={card?.id}
          ticker={displayTicker}
          compact={!expanded}
          showHeader={false}
          className="rounded-none border-0 bg-transparent p-3.5 shadow-none"
        />
      </div>
    </aside>
  );
}
