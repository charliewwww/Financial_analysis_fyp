"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

export type MarketSessionTone = "live" | "upcoming" | "weekend";

export interface LiveMarketSessionPulse {
  label: string;
  isLive: boolean;
  sessionTone: MarketSessionTone;
  hktClock: string;
  detail: string;
}

export interface MarketSessionPulseBarProps {
  /** Compact single-line header pill variant (desktop nav). */
  compact?: boolean;
  /** Optional className overrides (e.g. `hidden xl:inline-flex`). */
  className?: string;
  /** Optional deterministic clock override for tests or previews. */
  now?: Date;
}

const REFRESH_INTERVAL_MS = 30_000;
const HKEX_MORNING_OPEN = 9 * 60 + 30; // 09:30 HKT
const HKEX_LUNCH_START = 12 * 60; // 12:00 HKT
const HKEX_AFTERNOON_OPEN = 13 * 60; // 13:00 HKT
const HKEX_CLOSE = 16 * 60; // 16:00 HKT
const US_OPEN_HKT = 21 * 60 + 30; // 21:30 HKT baseline (US DST; 22:30 winter standard)
const US_CLOSE_HKT = 4 * 60; // 04:00 HKT baseline

const SSR_FALLBACK_PULSE: LiveMarketSessionPulse = {
  label: "HKT Market Session",
  isLive: false,
  sessionTone: "upcoming",
  hktClock: "HKT",
  detail: "Live HKEX & US cash market session status in Asia/Hong_Kong (UTC+8).",
};

function toSafeDate(now?: Date): Date {
  return now instanceof Date && Number.isFinite(now.getTime())
    ? now
    : new Date();
}

function formatCountdown(minutesRemaining: number): string {
  const clamped = Math.max(1, Math.round(minutesRemaining));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

/**
 * Computes the live HKEX / US equity cash session status cleanly in
 * `Asia/Hong_Kong` (UTC+8), covering weekdays, HKEX lunch recess,
 * pre-open countdowns, US cash hours (21:30–04:00 HKT baseline), and weekends.
 */
export function computeLiveMarketSessionPulse(
  now?: Date,
): LiveMarketSessionPulse {
  const safeDate = toSafeDate(now);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Hong_Kong",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(safeDate);

  const map = new Map(parts.map((part) => [part.type, part.value]));
  const weekday = map.get("weekday") ?? "Mon";
  const rawHour = Number(map.get("hour") ?? "0");
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.get("minute") ?? "0");
  const totalMinutes = hour * 60 + minute;

  const hktClock = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")} HKT`;

  // Weekend: Sat / Sun HKT
  if (weekday === "Sat" || weekday === "Sun") {
    return {
      label: "Weekend Review · HKEX Mon 09:30",
      isLive: false,
      sessionTone: "weekend",
      hktClock,
      detail: `Weekend review · Markets closed, HKEX reopens Monday 09:30 HKT (${hktClock}).`,
    };
  }

  // Overnight US Cash Live (Tue–Fri 00:00–03:59 HKT = Mon–Thu US cash afternoon)
  if (totalMinutes < US_CLOSE_HKT && weekday !== "Mon") {
    const minsToClose = US_CLOSE_HKT - totalMinutes;
    return {
      label: "US Cash LIVE",
      isLive: true,
      sessionTone: "live",
      hktClock,
      detail: `US cash session live (21:30–04:00 HKT baseline, DST/standard ±1h) · ~${formatCountdown(minsToClose)} to close (${hktClock}).`,
    };
  }

  // Pre-HKEX open (00:00–09:29 HKT on Mon, or 04:00–09:29 HKT Tue–Fri)
  if (totalMinutes < HKEX_MORNING_OPEN) {
    const countdown = formatCountdown(HKEX_MORNING_OPEN - totalMinutes);
    return {
      label: `HKEX Open in ${countdown}`,
      isLive: false,
      sessionTone: "upcoming",
      hktClock,
      detail: `Pre-market HKEX · Cash session opens at 09:30 HKT in ${countdown} (${hktClock}).`,
    };
  }

  // HKEX Morning Cash Session (09:30–11:59 HKT)
  if (totalMinutes < HKEX_LUNCH_START) {
    const toLunch = formatCountdown(HKEX_LUNCH_START - totalMinutes);
    return {
      label: "HKEX LIVE",
      isLive: true,
      sessionTone: "live",
      hktClock,
      detail: `HKEX morning cash session live (09:30–12:00 HKT) · Lunch break in ${toLunch} (${hktClock}).`,
    };
  }

  // HKEX Midday Lunch Recess (12:00–12:59 HKT)
  if (totalMinutes < HKEX_AFTERNOON_OPEN) {
    const minsToReopen = Math.max(1, HKEX_AFTERNOON_OPEN - totalMinutes);
    return {
      label: `HKEX Lunch · Reopens in ${minsToReopen}m`,
      isLive: false,
      sessionTone: "upcoming",
      hktClock,
      detail: `HKEX lunch recess (12:00–13:00 HKT) · Afternoon cash session reopens in ${minsToReopen}m (${hktClock}).`,
    };
  }

  // HKEX Afternoon Cash Session (13:00–15:59 HKT)
  if (totalMinutes < HKEX_CLOSE) {
    const toClose = formatCountdown(HKEX_CLOSE - totalMinutes);
    return {
      label: "HKEX LIVE",
      isLive: true,
      sessionTone: "live",
      hktClock,
      detail: `HKEX afternoon cash session live (13:00–16:00 HKT) · Closes in ${toClose} (${hktClock}).`,
    };
  }

  // Pre-US Open (16:00–21:29 HKT)
  if (totalMinutes < US_OPEN_HKT) {
    const countdown = formatCountdown(US_OPEN_HKT - totalMinutes);
    return {
      label: `US Open in ${countdown}`,
      isLive: false,
      sessionTone: "upcoming",
      hktClock,
      detail: `HKEX closed · US cash opens at 21:30 HKT baseline (22:30 winter standard) in ${countdown} (${hktClock}).`,
    };
  }

  // US Cash Live Evening (21:30–23:59 HKT)
  return {
    label: "US Cash LIVE",
    isLive: true,
    sessionTone: "live",
    hktClock,
    detail: `US cash session live (21:30–04:00 HKT baseline, DST/standard ±1h) (${hktClock}).`,
  };
}

// ── Hydration-Safe 30-Second Client Clock via useSyncExternalStore ───────────

const pulseClockListeners = new Set<() => void>();
let pulseClockInterval: ReturnType<typeof setInterval> | null = null;
let pulseClockSnapshotMs = 0;

function subscribePulseClock(onStoreChange: () => void): () => void {
  pulseClockSnapshotMs = Date.now();
  pulseClockListeners.add(onStoreChange);
  if (!pulseClockInterval && typeof window !== "undefined") {
    pulseClockInterval = setInterval(() => {
      pulseClockSnapshotMs = Date.now();
      for (const listener of pulseClockListeners) listener();
    }, REFRESH_INTERVAL_MS);
  }
  return () => {
    pulseClockListeners.delete(onStoreChange);
    if (pulseClockListeners.size === 0 && pulseClockInterval) {
      clearInterval(pulseClockInterval);
      pulseClockInterval = null;
    }
  };
}

function getPulseClockSnapshot(): number {
  if (pulseClockSnapshotMs === 0) pulseClockSnapshotMs = Date.now();
  return pulseClockSnapshotMs;
}

function getServerPulseClockSnapshot(): null {
  return null;
}

/**
 * Quiet real-time HKT market session pulse pill for desktop header (`compact`)
 * and mobile navigation drawer (full-width solid surface).
 */
export function MarketSessionPulseBar({
  compact = false,
  className,
  now,
}: MarketSessionPulseBarProps) {
  const clockMs = React.useSyncExternalStore(
    subscribePulseClock,
    getPulseClockSnapshot,
    getServerPulseClockSnapshot,
  );

  const pulse = React.useMemo<LiveMarketSessionPulse>(() => {
    if (now instanceof Date && Number.isFinite(now.getTime())) {
      return computeLiveMarketSessionPulse(now);
    }
    if (clockMs == null) {
      return SSR_FALLBACK_PULSE;
    }
    return computeLiveMarketSessionPulse(new Date(clockMs));
  }, [now, clockMs]);

  const liveDot = pulse.isLive ? (
    <span
      data-testid="live-session-pulse-dot"
      aria-hidden="true"
      className="relative inline-flex size-2 shrink-0 items-center justify-center"
    >
      <span className="motion-safe:animate-pulse absolute inline-flex size-2 rounded-full bg-emerald-500/45 dark:bg-emerald-400/45" />
      <span className="relative inline-flex size-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
    </span>
  ) : (
    <span
      aria-hidden="true"
      className="inline-flex size-1.5 shrink-0 rounded-full bg-slate-400/80 dark:bg-slate-500"
    />
  );

  if (compact) {
    return (
      <div
        data-testid="live-session-pulse"
        data-session-tone={pulse.sessionTone}
        data-live={pulse.isLive ? "true" : "false"}
        title={pulse.detail}
        aria-label={`${pulse.label} (${pulse.hktClock})`}
        className={cn(
          "inline-flex min-w-0 max-w-[136px] 2xl:max-w-[215px] shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium leading-none whitespace-nowrap tabular-nums select-none transition-colors",
          pulse.isLive
            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/12 dark:text-emerald-300"
            : "border-border/80 bg-muted/45 text-muted-foreground",
          className,
        )}
      >
        {liveDot}
        <span className="min-w-0 truncate">{pulse.label}</span>
      </div>
    );
  }

  return (
    <div
      data-testid="live-session-pulse"
      data-session-tone={pulse.sessionTone}
      data-live={pulse.isLive ? "true" : "false"}
      title={pulse.detail}
      aria-label={`${pulse.label} (${pulse.hktClock})`}
      className={cn(
        "flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium tabular-nums select-none",
        pulse.isLive
          ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/35 dark:bg-[#10261f] dark:text-emerald-300"
          : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-300",
        className,
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        {liveDot}
        <span className="min-w-0 truncate">{pulse.label}</span>
      </span>
      <span className="shrink-0 font-mono text-[11px] text-[var(--al-on-surface-muted)]">
        {pulse.hktClock}
      </span>
    </div>
  );
}
