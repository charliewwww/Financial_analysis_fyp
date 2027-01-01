"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Check, CheckCircle2, Clock, Copy, X } from "lucide-react";

import { playDeskSound } from "@/lib/desk-audio";
import {
  computeDisciplineStreak,
  getDisciplineHktDateKey,
  recordDailyDisciplineProgress,
  useDisciplineHistory,
} from "@/lib/discipline-streak-store";
import { useMarket, type MarketId } from "@/lib/market-context";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import { cn } from "@/lib/utils";

export type MarketSessionTone = "live" | "upcoming" | "weekend";

export interface LiveMarketSessionPulse {
  label: string;
  isLive: boolean;
  sessionTone: MarketSessionTone;
  hktClock: string;
  detail: string;
}

export type HkexDeskSessionStatus =
  | "live"
  | "lunch"
  | "pre"
  | "closed"
  | "weekend";

export type UsDeskSessionStatus =
  | "live"
  | "pre"
  | "after"
  | "closed"
  | "weekend";

export type DeskRitualId = "pre-open" | "lunch" | "us-open";

export type DeskRitualStatus = "next" | "passed" | "upcoming";

export interface HkexDeskSessionInfo {
  status: HkexDeskSessionStatus;
  badge: string;
  detail: string;
  windows: "09:30–12:00 · 13:00–16:00 HKT";
}

export interface UsDeskSessionInfo {
  status: UsDeskSessionStatus;
  badge: string;
  detail: string;
  windows: "09:30–16:00 ET";
}

export interface DeskRitualWindow {
  id: DeskRitualId;
  title: string;
  windowHkt: string;
  detail: string;
  href: "/" | "/portfolio";
}

export interface DailyDeskRitualEntry extends DeskRitualWindow {
  shortLabel: "08:15 HK" | "12:15 Lunch" | "21:00 US";
  status: DeskRitualStatus;
}

export interface DualMarketDeskSchedule {
  hktClock: string;
  usEtClock: string;
  hkexSession: HkexDeskSessionInfo;
  usSession: UsDeskSessionInfo;
  nextRitual: DeskRitualWindow;
}

export interface MarketSessionCountdowns {
  hkexCountdown: string;
  usCountdown: string;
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
const COPY_SCHEDULE_FEEDBACK_MS = 1_800;

// HKEX schedule constants in Asia/Hong_Kong (UTC+8)
const HKEX_PRE_OPEN_START = 7 * 60; // 07:00 HKT commuter pre-open prep
const HKEX_MORNING_OPEN = 9 * 60 + 30; // 09:30 HKT
const HKEX_LUNCH_START = 12 * 60; // 12:00 HKT
const HKEX_AFTERNOON_OPEN = 13 * 60; // 13:00 HKT
const HKEX_CLOSE = 16 * 60; // 16:00 HKT
const US_OPEN_HKT = 21 * 60 + 30; // 21:30 HKT baseline (US DST; 22:30 winter standard)
const US_CLOSE_HKT = 4 * 60; // 04:00 HKT baseline

// NYSE / NASDAQ schedule constants in America/New_York (ET — auto EDT/EST)
const US_PRE_OPEN_ET = 4 * 60; // 04:00 ET
const US_CASH_OPEN_ET = 9 * 60 + 30; // 09:30 ET
const US_CASH_CLOSE_ET = 16 * 60; // 16:00 ET
const US_AFTER_CLOSE_ET = 20 * 60; // 20:00 ET

// Office-worker daily ritual anchors in Asia/Hong_Kong (HKT)
const RITUAL_PRE_OPEN_HKT = 8 * 60 + 15; // 08:15 HKT
const RITUAL_LUNCH_HKT = 12 * 60 + 15; // 12:15 HKT
const RITUAL_US_OPEN_HKT = 21 * 60; // 21:00 HKT

const HKEX_WINDOWS = "09:30–12:00 · 13:00–16:00 HKT" as const;
const US_WINDOWS = "09:30–16:00 ET" as const;

const POPOVER_MARGIN = 12;
const POPOVER_WIDTH = 320;
const POPOVER_FALLBACK_POS: { top: number; left?: number; right?: number } = {
  top: 60,
  right: 16,
};

const SSR_FALLBACK_PULSE: LiveMarketSessionPulse = {
  label: "HKT Market Session",
  isLive: false,
  sessionTone: "upcoming",
  hktClock: "HKT",
  detail:
    "Live HKEX & US cash market session status in Asia/Hong_Kong (UTC+8).",
};

const SSR_FALLBACK_SCHEDULE: DualMarketDeskSchedule = {
  hktClock: "--:-- HKT",
  usEtClock: "--:-- ET",
  hkexSession: {
    status: "closed",
    badge: "CLOSED",
    detail: "HKEX cash market hours in Asia/Hong_Kong (UTC+8).",
    windows: HKEX_WINDOWS,
  },
  usSession: {
    status: "closed",
    badge: "CLOSED",
    detail: "NYSE & NASDAQ regular session in America/New_York.",
    windows: US_WINDOWS,
  },
  nextRitual: {
    id: "pre-open",
    title: "Pre-HKEX Commute Check",
    windowHkt: "08:15 HKT",
    detail: "Scan overnight US close & run your Daily Action Queue.",
    href: "/",
  },
};

const SSR_FALLBACK_COUNTDOWNS: MarketSessionCountdowns = {
  hkexCountdown: "Next open 09:30 HKT",
  usCountdown: "Next open 09:30 ET",
};

const SSR_FALLBACK_DAILY_RITUALS: DailyDeskRitualEntry[] = [
  {
    ...SSR_FALLBACK_SCHEDULE.nextRitual,
    shortLabel: "08:15 HK",
    status: "next",
  },
  {
    id: "lunch",
    shortLabel: "12:15 Lunch",
    title: "HKEX Lunch Rebalance & Stop Check",
    windowHkt: "12:15 HKT",
    detail:
      "Later today · Audit morning stops & sizing in Portfolio Co-Pilot.",
    href: "/portfolio",
    status: "upcoming",
  },
  {
    id: "us-open",
    shortLabel: "21:00 US",
    title: "Pre-US Cash Prep & Alerts Check",
    windowHkt: "21:00 HKT",
    detail:
      "Later today · Confirm armed alerts & cash plans before US open.",
    href: "/",
    status: "upcoming",
  },
];

interface ZoneClockParts {
  weekday: string;
  hour: number;
  minute: number;
  totalMinutes: number;
  timeZoneName: string | null;
}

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

function getZoneClockParts(
  date: Date,
  timeZone: string,
  includeTzName = false,
): ZoneClockParts {
  const options: Intl.DateTimeFormatOptions = {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  };
  if (includeTzName) {
    options.timeZoneName = "short";
  }

  const parts = new Intl.DateTimeFormat("en-US", options).formatToParts(date);
  const map = new Map(parts.map((part) => [part.type, part.value]));
  const weekday = map.get("weekday") ?? "Mon";
  const rawHour = Number(map.get("hour") ?? "0");
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(map.get("minute") ?? "0");
  const totalMinutes = hour * 60 + minute;
  const timeZoneName = map.get("timeZoneName") ?? null;

  return { weekday, hour, minute, totalMinutes, timeZoneName };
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
  const { weekday, hour, minute, totalMinutes } = getZoneClockParts(
    safeDate,
    "Asia/Hong_Kong",
  );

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

function computeHkexSession(hkt: ZoneClockParts): HkexDeskSessionInfo {
  if (hkt.weekday === "Sat" || hkt.weekday === "Sun") {
    return {
      status: "weekend",
      badge: "CLOSED",
      detail: "Weekend · Reopens Mon 09:30 HKT",
      windows: HKEX_WINDOWS,
    };
  }

  if (hkt.totalMinutes < HKEX_PRE_OPEN_START) {
    return {
      status: "closed",
      badge: "CLOSED",
      detail: `Overnight closed · Cash opens in ${formatCountdown(HKEX_MORNING_OPEN - hkt.totalMinutes)}`,
      windows: HKEX_WINDOWS,
    };
  }

  if (hkt.totalMinutes < HKEX_MORNING_OPEN) {
    return {
      status: "pre",
      badge: "PRE-OPEN",
      detail: `Pre-open · Morning session in ${formatCountdown(HKEX_MORNING_OPEN - hkt.totalMinutes)}`,
      windows: HKEX_WINDOWS,
    };
  }

  if (hkt.totalMinutes < HKEX_LUNCH_START) {
    return {
      status: "live",
      badge: "LIVE",
      detail: `Morning cash · Lunch break in ${formatCountdown(HKEX_LUNCH_START - hkt.totalMinutes)}`,
      windows: HKEX_WINDOWS,
    };
  }

  if (hkt.totalMinutes < HKEX_AFTERNOON_OPEN) {
    return {
      status: "lunch",
      badge: "LUNCH",
      detail: `Midday recess · Afternoon reopens in ${formatCountdown(HKEX_AFTERNOON_OPEN - hkt.totalMinutes)}`,
      windows: HKEX_WINDOWS,
    };
  }

  if (hkt.totalMinutes < HKEX_CLOSE) {
    return {
      status: "live",
      badge: "LIVE",
      detail: `Afternoon cash · Closes in ${formatCountdown(HKEX_CLOSE - hkt.totalMinutes)}`,
      windows: HKEX_WINDOWS,
    };
  }

  return {
    status: "closed",
    badge: "CLOSED",
    detail:
      hkt.weekday === "Fri"
        ? "Closed for weekend · Reopens Mon 09:30 HKT"
        : "Closed · Reopens tomorrow 09:30 HKT",
    windows: HKEX_WINDOWS,
  };
}

function computeUsSession(et: ZoneClockParts): UsDeskSessionInfo {
  if (et.weekday === "Sat" || et.weekday === "Sun") {
    return {
      status: "weekend",
      badge: "CLOSED",
      detail: "Weekend · Reopens Mon 09:30 ET",
      windows: US_WINDOWS,
    };
  }

  if (et.totalMinutes < US_PRE_OPEN_ET) {
    return {
      status: "closed",
      badge: "CLOSED",
      detail: `Overnight closed · Cash opens in ${formatCountdown(US_CASH_OPEN_ET - et.totalMinutes)}`,
      windows: US_WINDOWS,
    };
  }

  if (et.totalMinutes < US_CASH_OPEN_ET) {
    return {
      status: "pre",
      badge: "PRE-OPEN",
      detail: `Pre-market · Cash opens in ${formatCountdown(US_CASH_OPEN_ET - et.totalMinutes)}`,
      windows: US_WINDOWS,
    };
  }

  if (et.totalMinutes < US_CASH_CLOSE_ET) {
    return {
      status: "live",
      badge: "LIVE",
      detail: `Regular cash session · Closes in ${formatCountdown(US_CASH_CLOSE_ET - et.totalMinutes)}`,
      windows: US_WINDOWS,
    };
  }

  if (et.totalMinutes < US_AFTER_CLOSE_ET) {
    return {
      status: "after",
      badge: "AFTER-HRS",
      detail: `Extended hours · Ends in ${formatCountdown(US_AFTER_CLOSE_ET - et.totalMinutes)}`,
      windows: US_WINDOWS,
    };
  }

  return {
    status: "closed",
    badge: "CLOSED",
    detail:
      et.weekday === "Fri"
        ? "Closed for weekend · Reopens Mon 09:30 ET"
        : "Overnight closed · Reopens tomorrow 09:30 ET",
    windows: US_WINDOWS,
  };
}

function computeNextRitual(hkt: ZoneClockParts): DeskRitualWindow {
  if (hkt.weekday === "Sat" || hkt.weekday === "Sun") {
    return {
      id: "pre-open",
      title: "Pre-HKEX Commute Check",
      windowHkt: "Mon 08:15 HKT",
      detail:
        "Review weekend thesis & prep Monday's Daily Action Queue before 09:30 open.",
      href: "/",
    };
  }

  if (hkt.totalMinutes <= RITUAL_PRE_OPEN_HKT) {
    const minsUntil = RITUAL_PRE_OPEN_HKT - hkt.totalMinutes;
    return {
      id: "pre-open",
      title: "Pre-HKEX Commute Check",
      windowHkt: "08:15 HKT",
      detail:
        minsUntil === 0
          ? "Window active now · Run your Daily Action Queue before HKEX opens."
          : `In ${formatCountdown(minsUntil)} · Scan overnight US close & run your Daily Action Queue.`,
      href: "/",
    };
  }

  if (hkt.totalMinutes <= RITUAL_LUNCH_HKT) {
    const minsUntil = RITUAL_LUNCH_HKT - hkt.totalMinutes;
    return {
      id: "lunch",
      title: "HKEX Lunch Rebalance & Stop Check",
      windowHkt: "12:15 HKT",
      detail:
        minsUntil === 0
          ? "Window active now · Audit morning fills & stops in Portfolio Co-Pilot."
          : `In ${formatCountdown(minsUntil)} · Audit morning stops & sizing in Portfolio Co-Pilot.`,
      href: "/portfolio",
    };
  }

  if (hkt.totalMinutes <= RITUAL_US_OPEN_HKT) {
    const minsUntil = RITUAL_US_OPEN_HKT - hkt.totalMinutes;
    return {
      id: "us-open",
      title: "Pre-US Cash Prep & Alerts Check",
      windowHkt: "21:00 HKT",
      detail:
        minsUntil === 0
          ? "Window active now · Confirm armed stops & plans in Daily Action Queue."
          : `In ${formatCountdown(minsUntil)} · Confirm armed alerts & cash plans before US open.`,
      href: "/",
    };
  }

  if (hkt.weekday === "Fri") {
    return {
      id: "pre-open",
      title: "Pre-HKEX Commute Check",
      windowHkt: "Mon 08:15 HKT",
      detail:
        "After US Friday close · Prep Monday's Daily Action Queue at your own pace.",
      href: "/",
    };
  }

  const minsUntilTomorrow = 24 * 60 - hkt.totalMinutes + RITUAL_PRE_OPEN_HKT;
  return {
    id: "pre-open",
    title: "Pre-HKEX Commute Check",
    windowHkt: "Tomorrow 08:15 HKT",
    detail: `In ${formatCountdown(minsUntilTomorrow)} · Wrap US check-in & prep tomorrow's Daily Action Queue.`,
    href: "/",
  };
}

/**
 * Computes all 3 office-worker daily HKT desk rituals in fixed chronological
 * order (`pre-open`, `lunch`, `us-open`) with deterministic statuses
 * (`"next"`, `"passed"`, `"upcoming"`) aligned verbatim with
 * `computeDualMarketDeskSchedule(now).nextRitual`.
 */
export function computeDailyDeskRituals(now?: Date): DailyDeskRitualEntry[] {
  const safeDate = toSafeDate(now);
  const hkt = getZoneClockParts(safeDate, "Asia/Hong_Kong");
  const nextRitual = computeNextRitual(hkt);

  const isWeekend = hkt.weekday === "Sat" || hkt.weekday === "Sun";
  const isPostUsEvening = !isWeekend && hkt.totalMinutes > RITUAL_US_OPEN_HKT;

  if (isWeekend || (isPostUsEvening && hkt.weekday === "Fri")) {
    return [
      {
        ...nextRitual,
        shortLabel: "08:15 HK",
        status: "next",
      },
      {
        id: "lunch",
        shortLabel: "12:15 Lunch",
        title: "HKEX Lunch Rebalance & Stop Check",
        windowHkt: "Mon 12:15 HKT",
        detail:
          "Next trading day · Audit morning stops & sizing in Portfolio Co-Pilot.",
        href: "/portfolio",
        status: "upcoming",
      },
      {
        id: "us-open",
        shortLabel: "21:00 US",
        title: "Pre-US Cash Prep & Alerts Check",
        windowHkt: "Mon 21:00 HKT",
        detail:
          "Next trading day · Confirm armed alerts & cash plans before US open.",
        href: "/",
        status: "upcoming",
      },
    ];
  }

  if (isPostUsEvening) {
    return [
      {
        ...nextRitual,
        shortLabel: "08:15 HK",
        status: "next",
      },
      {
        id: "lunch",
        shortLabel: "12:15 Lunch",
        title: "HKEX Lunch Rebalance & Stop Check",
        windowHkt: "Tomorrow 12:15 HKT",
        detail:
          "Next trading day · Audit morning stops & sizing in Portfolio Co-Pilot.",
        href: "/portfolio",
        status: "upcoming",
      },
      {
        id: "us-open",
        shortLabel: "21:00 US",
        title: "Pre-US Cash Prep & Alerts Check",
        windowHkt: "Tomorrow 21:00 HKT",
        detail:
          "Next trading day · Confirm armed alerts & cash plans before US open.",
        href: "/",
        status: "upcoming",
      },
    ];
  }

  if (hkt.totalMinutes <= RITUAL_PRE_OPEN_HKT) {
    return [
      {
        ...nextRitual,
        shortLabel: "08:15 HK",
        status: "next",
      },
      {
        id: "lunch",
        shortLabel: "12:15 Lunch",
        title: "HKEX Lunch Rebalance & Stop Check",
        windowHkt: "12:15 HKT",
        detail:
          "Later today · Audit morning stops & sizing in Portfolio Co-Pilot.",
        href: "/portfolio",
        status: "upcoming",
      },
      {
        id: "us-open",
        shortLabel: "21:00 US",
        title: "Pre-US Cash Prep & Alerts Check",
        windowHkt: "21:00 HKT",
        detail:
          "Later today · Confirm armed alerts & cash plans before US open.",
        href: "/",
        status: "upcoming",
      },
    ];
  }

  if (hkt.totalMinutes <= RITUAL_LUNCH_HKT) {
    return [
      {
        id: "pre-open",
        shortLabel: "08:15 HK",
        title: "Pre-HKEX Commute Check",
        windowHkt: "08:15 HKT",
        detail: "Completed earlier today · Open Daily Action Queue anytime.",
        href: "/",
        status: "passed",
      },
      {
        ...nextRitual,
        shortLabel: "12:15 Lunch",
        status: "next",
      },
      {
        id: "us-open",
        shortLabel: "21:00 US",
        title: "Pre-US Cash Prep & Alerts Check",
        windowHkt: "21:00 HKT",
        detail:
          "Later today · Confirm armed alerts & cash plans before US open.",
        href: "/",
        status: "upcoming",
      },
    ];
  }

  return [
    {
      id: "pre-open",
      shortLabel: "08:15 HK",
      title: "Pre-HKEX Commute Check",
      windowHkt: "08:15 HKT",
      detail: "Completed earlier today · Open Daily Action Queue anytime.",
      href: "/",
      status: "passed",
    },
    {
      id: "lunch",
      shortLabel: "12:15 Lunch",
      title: "HKEX Lunch Rebalance & Stop Check",
      windowHkt: "12:15 HKT",
      detail:
        "Completed earlier today · Audit fills & stops in Portfolio Co-Pilot.",
      href: "/portfolio",
      status: "passed",
    },
    {
      ...nextRitual,
      shortLabel: "21:00 US",
      status: "next",
    },
  ];
}

/**
 * Computes deterministic dual-market telemetry in `Asia/Hong_Kong` (HKT, UTC+8)
 * and `America/New_York` (ET, automatically respecting EDT/EST via `Intl.DateTimeFormat`),
 * plus the next upcoming office-worker daily desk ritual window.
 */
export function computeDualMarketDeskSchedule(
  now?: Date,
): DualMarketDeskSchedule {
  const safeDate = toSafeDate(now);
  const hkt = getZoneClockParts(safeDate, "Asia/Hong_Kong");
  const et = getZoneClockParts(safeDate, "America/New_York", true);

  const hktClock = `${String(hkt.hour).padStart(2, "0")}:${String(hkt.minute).padStart(2, "0")} HKT`;
  const etTzLabel =
    et.timeZoneName === "EDT" || et.timeZoneName === "EST"
      ? et.timeZoneName
      : "ET";
  const usEtClock = `${String(et.hour).padStart(2, "0")}:${String(et.minute).padStart(2, "0")} ${etTzLabel}`;

  return {
    hktClock,
    usEtClock,
    hkexSession: computeHkexSession(hkt),
    usSession: computeUsSession(et),
    nextRitual: computeNextRitual(hkt),
  };
}

function computeHkexCountdown(hkt: ZoneClockParts): string {
  if (hkt.weekday === "Sat" || hkt.weekday === "Sun") {
    return "Opens Mon 09:30 HKT";
  }

  if (hkt.totalMinutes < HKEX_MORNING_OPEN) {
    return `Opens in ${formatCountdown(HKEX_MORNING_OPEN - hkt.totalMinutes)}`;
  }

  if (hkt.totalMinutes < HKEX_LUNCH_START) {
    return `Lunch in ${formatCountdown(HKEX_LUNCH_START - hkt.totalMinutes)}`;
  }

  if (hkt.totalMinutes < HKEX_AFTERNOON_OPEN) {
    const minsRemaining = Math.max(1, HKEX_AFTERNOON_OPEN - hkt.totalMinutes);
    return `Resumes in ${minsRemaining}m`;
  }

  if (hkt.totalMinutes < HKEX_CLOSE) {
    return `Closes in ${formatCountdown(HKEX_CLOSE - hkt.totalMinutes)}`;
  }

  return hkt.weekday === "Fri" ? "Opens Mon 09:30 HKT" : "Next open 09:30 HKT";
}

function computeUsCountdown(et: ZoneClockParts): string {
  if (et.weekday === "Sat" || et.weekday === "Sun") {
    return "Opens Mon 09:30 ET";
  }

  if (et.totalMinutes < US_CASH_OPEN_ET) {
    return `Cash open in ${formatCountdown(US_CASH_OPEN_ET - et.totalMinutes)}`;
  }

  if (et.totalMinutes < US_CASH_CLOSE_ET) {
    return `Closes in ${formatCountdown(US_CASH_CLOSE_ET - et.totalMinutes)}`;
  }

  return et.weekday === "Fri" ? "Opens Mon 09:30 ET" : "Next open 09:30 ET";
}

/**
 * Computes crisp, deterministic HKEX (Asia/Hong_Kong) and US (America/New_York)
 * session countdown labels matching the desk exchange schedules.
 */
export function computeMarketSessionCountdowns(
  now?: Date,
): MarketSessionCountdowns {
  const safeDate = toSafeDate(now);
  const hkt = getZoneClockParts(safeDate, "Asia/Hong_Kong");
  const et = getZoneClockParts(safeDate, "America/New_York");

  return {
    hkexCountdown: computeHkexCountdown(hkt),
    usCountdown: computeUsCountdown(et),
  };
}

/**
 * Pure helper formatting the dual-market HKEX / US desk session schedule and
 * next office-worker daily ritual into a crisp Markdown snapshot.
 */
export function buildDualMarketScheduleMarkdown(
  schedule: DualMarketDeskSchedule,
): string {
  return [
    "# MarketPulse Dual-Market Desk Schedule",
    "",
    `- **Clocks:** Hong Kong: ${schedule.hktClock} · New York: ${schedule.usEtClock}`,
    `- **HKEX (Cash):** ${schedule.hkexSession.badge} (${schedule.hkexSession.windows}) — ${schedule.hkexSession.detail}`,
    `- **NYSE / NASDAQ:** ${schedule.usSession.badge} (${schedule.usSession.windows}) — ${schedule.usSession.detail}`,
    `- **Next Desk Ritual:** ${schedule.nextRitual.windowHkt} · ${schedule.nextRitual.title} — ${schedule.nextRitual.detail}`,
  ].join("\n");
}

function computeSessionPopoverPosition(
  trigger: HTMLElement | null,
): { top: number; left?: number; right?: number } {
  if (typeof window === "undefined" || !trigger) {
    return POPOVER_FALLBACK_POS;
  }
  const rect = trigger.getBoundingClientRect();
  const hasLayoutRect =
    rect.width > 0 || rect.height > 0 || rect.bottom > 0 || rect.right > 0;
  if (!hasLayoutRect) {
    return POPOVER_FALLBACK_POS;
  }
  const viewportWidth = window.innerWidth || 1024;
  const popoverWidth = Math.min(
    POPOVER_WIDTH,
    Math.max(240, viewportWidth - POPOVER_MARGIN * 2),
  );
  const idealLeft = rect.right - popoverWidth;
  const clampedLeft = Math.max(
    POPOVER_MARGIN,
    Math.min(idealLeft, viewportWidth - popoverWidth - POPOVER_MARGIN),
  );
  const top = Math.max(POPOVER_MARGIN, Math.round(rect.bottom + 8));
  return { top, left: Math.round(clampedLeft) };
}

function sessionStatusPillClass(
  status: HkexDeskSessionStatus | UsDeskSessionStatus,
): string {
  if (status === "live") {
    return "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-[#10261f] dark:text-emerald-300";
  }
  if (status === "lunch" || status === "pre" || status === "after") {
    return "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-[#2a2215] dark:text-amber-300";
  }
  return "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-[#0f172a] dark:text-slate-300";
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

interface DualExchangeRowsViewProps {
  schedule: DualMarketDeskSchedule;
  countdowns: MarketSessionCountdowns;
  activeMarket: MarketId;
  onSelectMarket: (target: MarketId) => void;
}

function DualExchangeRowsView({
  schedule,
  countdowns,
  activeMarket,
  onSelectMarket,
}: DualExchangeRowsViewProps) {
  return (
    <div className="mb-3 space-y-2">
      <div
        data-testid="session-clock-hkex-row"
        data-status={schedule.hkexSession.status}
        className={cn(
          "min-w-0 max-w-full rounded-xl border bg-slate-50 px-3 py-2.5 transition-colors dark:bg-[#1e293b]",
          activeMarket === "hk"
            ? "border-[var(--al-gold)]"
            : "border-slate-200 dark:border-slate-700",
        )}
      >
        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-1.5">
          <span className="min-w-0 truncate text-xs font-bold text-[var(--al-on-surface)]">
            HKEX (Cash)
          </span>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold leading-none tracking-wide",
                sessionStatusPillClass(schedule.hkexSession.status),
              )}
            >
              {schedule.hkexSession.status === "live" ? (
                <span
                  aria-hidden="true"
                  className="inline-flex size-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400"
                />
              ) : null}
              {schedule.hkexSession.badge}
            </span>
            <button
              type="button"
              data-testid="session-pulse-switch-hk"
              aria-pressed={activeMarket === "hk"}
              title={
                activeMarket === "hk"
                  ? "Hong Kong (HKEX) is your active workspace desk"
                  : "Switch workspace desk to Hong Kong (HKEX)"
              }
              onClick={() => onSelectMarket("hk")}
              className={cn(
                "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-none whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                activeMarket === "hk"
                  ? "cursor-default border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "cursor-pointer border-slate-200 bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:text-[#7c5a00] dark:border-slate-600 dark:bg-[#161e2e] dark:hover:text-[#f5d57a]",
              )}
            >
              {activeMarket === "hk" ? "Active Desk" : "Switch →"}
            </button>
          </div>
        </div>
        <div className="mt-1.5 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-1.5">
          <span className="min-w-0 font-mono text-[10px] tabular-nums text-[var(--al-on-surface-muted)]">
            {schedule.hkexSession.windows}
          </span>
          <span
            data-testid="session-pulse-hkex-countdown"
            className="inline-flex max-w-full shrink-0 items-center rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums text-[var(--al-on-surface)] dark:border-slate-600 dark:bg-[#161e2e]"
          >
            {countdowns.hkexCountdown}
          </span>
        </div>
        <div className="mt-1 text-[11px] leading-4 text-[var(--al-on-surface)]">
          {schedule.hkexSession.detail}
        </div>
      </div>

      <div
        data-testid="session-clock-us-row"
        data-status={schedule.usSession.status}
        className={cn(
          "min-w-0 max-w-full rounded-xl border bg-slate-50 px-3 py-2.5 transition-colors dark:bg-[#1e293b]",
          activeMarket === "us"
            ? "border-[var(--al-gold)]"
            : "border-slate-200 dark:border-slate-700",
        )}
      >
        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-1.5">
          <span className="min-w-0 truncate text-xs font-bold text-[var(--al-on-surface)]">
            NYSE / NASDAQ
          </span>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold leading-none tracking-wide",
                sessionStatusPillClass(schedule.usSession.status),
              )}
            >
              {schedule.usSession.status === "live" ? (
                <span
                  aria-hidden="true"
                  className="inline-flex size-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400"
                />
              ) : null}
              {schedule.usSession.badge}
            </span>
            <button
              type="button"
              data-testid="session-pulse-switch-us"
              aria-pressed={activeMarket === "us"}
              title={
                activeMarket === "us"
                  ? "United States (NYSE / NASDAQ) is your active workspace desk"
                  : "Switch workspace desk to United States (NYSE / NASDAQ)"
              }
              onClick={() => onSelectMarket("us")}
              className={cn(
                "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-none whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                activeMarket === "us"
                  ? "cursor-default border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "cursor-pointer border-slate-200 bg-white text-[var(--al-on-surface)] hover:border-[var(--al-gold)] hover:text-[#7c5a00] dark:border-slate-600 dark:bg-[#161e2e] dark:hover:text-[#f5d57a]",
              )}
            >
              {activeMarket === "us" ? "Active Desk" : "Switch →"}
            </button>
          </div>
        </div>
        <div className="mt-1.5 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-1.5">
          <span className="min-w-0 font-mono text-[10px] tabular-nums text-[var(--al-on-surface-muted)]">
            {schedule.usSession.windows}
          </span>
          <span
            data-testid="session-pulse-us-countdown"
            className="inline-flex max-w-full shrink-0 items-center rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none tabular-nums text-[var(--al-on-surface)] dark:border-slate-600 dark:bg-[#161e2e]"
          >
            {countdowns.usCountdown}
          </span>
        </div>
        <div className="mt-1 text-[11px] leading-4 text-[var(--al-on-surface)]">
          {schedule.usSession.detail}
        </div>
      </div>
    </div>
  );
}

interface OptionalMarketExchangeRowsProps {
  schedule: DualMarketDeskSchedule;
  countdowns: MarketSessionCountdowns;
  fallbackMarket: MarketId;
  onFallbackMarketChange: (target: MarketId) => void;
  onAfterSwitch: () => void;
}

function ConnectedDualExchangeRows({
  schedule,
  countdowns,
  onAfterSwitch,
}: Pick<
  OptionalMarketExchangeRowsProps,
  "schedule" | "countdowns" | "onAfterSwitch"
>) {
  const { market, setMarket } = useMarket();

  const handleSelectMarket = React.useCallback(
    (target: MarketId) => {
      if (target === market) return;
      setMarket(target);
      playDeskSound("tick");
      onAfterSwitch();
    },
    [market, setMarket, onAfterSwitch],
  );

  return (
    <DualExchangeRowsView
      schedule={schedule}
      countdowns={countdowns}
      activeMarket={market}
      onSelectMarket={handleSelectMarket}
    />
  );
}

class OptionalMarketExchangeRows extends React.Component<
  OptionalMarketExchangeRowsProps,
  { providerMissing: boolean }
> {
  state = { providerMissing: false };

  static getDerivedStateFromError(): { providerMissing: boolean } {
    return { providerMissing: true };
  }

  private handleFallbackSelect = (target: MarketId) => {
    if (target === this.props.fallbackMarket) return;
    this.props.onFallbackMarketChange(target);
    playDeskSound("tick");
    this.props.onAfterSwitch();
  };

  render() {
    if (this.state.providerMissing) {
      return (
        <DualExchangeRowsView
          schedule={this.props.schedule}
          countdowns={this.props.countdowns}
          activeMarket={this.props.fallbackMarket}
          onSelectMarket={this.handleFallbackSelect}
        />
      );
    }
    return (
      <ConnectedDualExchangeRows
        schedule={this.props.schedule}
        countdowns={this.props.countdowns}
        onAfterSwitch={this.props.onAfterSwitch}
      />
    );
  }
}

/**
 * Interactive real-time HKT + US market session pulse pill for desktop header (`compact`)
 * and mobile navigation drawer (full-width solid surface), opening a portaled solid
 * dual-market desk clock and office-worker daily ritual popover.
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
  const disciplineHistory = useDisciplineHistory();

  const [open, setOpen] = React.useState(false);
  const [previewRitualId, setPreviewRitualId] =
    React.useState<DeskRitualId | null>(null);
  const [fallbackMarket, setFallbackMarket] = React.useState<MarketId>("us");
  const [copiedSchedule, setCopiedSchedule] = React.useState(false);
  const [popoverPos, setPopoverPos] = React.useState<{
    top: number;
    left?: number;
    right?: number;
  }>(POPOVER_FALLBACK_POS);

  const popoverId = React.useId();
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const popoverRef = React.useRef<HTMLDivElement>(null);
  const mountedRef = React.useRef(true);
  const copyTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null && typeof window !== "undefined") {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  const effectiveDate = React.useMemo<Date | null>(() => {
    if (now instanceof Date && Number.isFinite(now.getTime())) {
      return now;
    }
    if (clockMs == null) {
      return null;
    }
    return new Date(clockMs);
  }, [now, clockMs]);

  const pulse = React.useMemo<LiveMarketSessionPulse>(() => {
    if (!effectiveDate) return SSR_FALLBACK_PULSE;
    return computeLiveMarketSessionPulse(effectiveDate);
  }, [effectiveDate]);

  const schedule = React.useMemo<DualMarketDeskSchedule>(() => {
    if (!effectiveDate) return SSR_FALLBACK_SCHEDULE;
    return computeDualMarketDeskSchedule(effectiveDate);
  }, [effectiveDate]);

  const countdowns = React.useMemo<MarketSessionCountdowns>(() => {
    if (!effectiveDate) return SSR_FALLBACK_COUNTDOWNS;
    return computeMarketSessionCountdowns(effectiveDate);
  }, [effectiveDate]);

  const dailyRituals = React.useMemo<DailyDeskRitualEntry[]>(() => {
    if (!effectiveDate) return SSR_FALLBACK_DAILY_RITUALS;
    return computeDailyDeskRituals(effectiveDate);
  }, [effectiveDate]);

  const effectivePreviewId =
    previewRitualId && previewRitualId !== schedule.nextRitual.id
      ? previewRitualId
      : null;
  const isPreviewing = effectivePreviewId !== null;
  const activeRitualEntry =
    dailyRituals.find(
      (entry) => entry.id === (effectivePreviewId ?? schedule.nextRitual.id),
    ) ?? null;
  const activeRitual: DeskRitualWindow = activeRitualEntry ?? schedule.nextRitual;
  const activeRitualStatus: DeskRitualStatus =
    activeRitualEntry?.status ?? "next";

  const todayHktKey = React.useMemo<string | undefined>(
    () => (effectiveDate ? getDisciplineHktDateKey(effectiveDate) : undefined),
    [effectiveDate],
  );

  const streakSummary = React.useMemo(
    () => computeDisciplineStreak(disciplineHistory, todayHktKey),
    [disciplineHistory, todayHktKey],
  );

  const handleCheckInToday = React.useCallback(() => {
    const key = todayHktKey ?? getDisciplineHktDateKey();
    recordDailyDisciplineProgress(key, 3);
    playDeskSound("complete");
  }, [todayHktKey]);

  const handleCopySchedule = React.useCallback(async () => {
    const markdown = buildDualMarketScheduleMarkdown(schedule);
    const ok = await copyTextToClipboard(markdown);
    if (!ok || !mountedRef.current) return;
    playDeskSound("tick");
    setCopiedSchedule(true);
    if (copyTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(copyTimerRef.current);
    }
    if (typeof window !== "undefined") {
      copyTimerRef.current = window.setTimeout(() => {
        if (!mountedRef.current) return;
        setCopiedSchedule(false);
        copyTimerRef.current = null;
      }, COPY_SCHEDULE_FEEDBACK_MS);
    }
  }, [schedule]);

  const closePopover = React.useCallback(() => {
    setOpen(false);
    setPreviewRitualId(null);
  }, []);

  const handleTogglePopover = React.useCallback(() => {
    playDeskSound("tick");
    if (open) {
      setOpen(false);
      setPreviewRitualId(null);
      return;
    }
    setPopoverPos(computeSessionPopoverPosition(triggerRef.current));
    setOpen(true);
  }, [open]);

  const handleCloseButtonClick = React.useCallback(() => {
    setOpen(false);
    setPreviewRitualId(null);
    triggerRef.current?.focus();
  }, []);

  const handleSelectRitualTab = React.useCallback(
    (ritualId: DeskRitualId) => {
      setPreviewRitualId(
        ritualId === schedule.nextRitual.id ? null : ritualId,
      );
      playDeskSound("tick");
    },
    [schedule.nextRitual.id],
  );

  const handleResetRitualPreview = React.useCallback(() => {
    setPreviewRitualId(null);
    playDeskSound("tick");
  }, []);

  React.useEffect(() => {
    if (!open) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        setPreviewRitualId(null);
        triggerRef.current?.focus();
      }
    }

    function onOutsidePointer(e: Event) {
      const target = e.target as Node | null;
      if (!target) return;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
      setPreviewRitualId(null);
    }

    function onViewportChange() {
      setPopoverPos(computeSessionPopoverPosition(triggerRef.current));
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onOutsidePointer);
    document.addEventListener("pointerdown", onOutsidePointer);
    window.addEventListener("resize", onViewportChange, { passive: true });
    window.addEventListener("scroll", onViewportChange, {
      passive: true,
      capture: true,
    });

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onOutsidePointer);
      document.removeEventListener("pointerdown", onOutsidePointer);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
  }, [open]);

  const liveDot = pulse.isLive ? (
    <span
      data-testid="live-session-pulse-dot"
      aria-hidden="true"
      className="relative inline-flex size-2 shrink-0 items-center justify-center"
    >
      <span className="motion-safe:animate-pulse absolute inline-flex size-2 rounded-full bg-emerald-300 dark:bg-emerald-700" />
      <span className="relative inline-flex size-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
    </span>
  ) : (
    <span
      aria-hidden="true"
      className="inline-flex size-1.5 shrink-0 rounded-full bg-slate-400 dark:bg-slate-500"
    />
  );

  const popover =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            id={popoverId}
            ref={popoverRef}
            data-testid="session-clock-popover"
            role="dialog"
            aria-label="HKEX and US market desk clock"
            className="fixed z-[90] w-[320px] max-w-[calc(100vw-24px)] rounded-2xl border border-[var(--al-outline)] bg-white p-4 text-[var(--al-on-surface)] shadow-xl dark:bg-[#161e2e] print:hidden"
            style={{
              top: popoverPos.top,
              ...(popoverPos.left != null
                ? { left: popoverPos.left }
                : { right: popoverPos.right ?? 16 }),
              isolation: "isolate",
            }}
          >
            {/* Header */}
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-slate-700">
              <div className="flex min-w-0 items-center gap-1.5">
                <Clock
                  className="size-3.5 shrink-0 text-[var(--al-gold)]"
                  aria-hidden="true"
                />
                <span className="truncate text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--al-on-surface-muted)]">
                  DESK SESSION CLOCK
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  data-testid="session-popover-copy-btn"
                  aria-label="Copy dual-market desk schedule"
                  onClick={() => void handleCopySchedule()}
                  className={cn(
                    "inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                    copiedSchedule
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-[#10261f] dark:text-emerald-300"
                      : "border-slate-200 bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#1e293b]",
                  )}
                >
                  {copiedSchedule ? (
                    <>
                      <Check className="size-3 shrink-0" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3 shrink-0" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  data-testid="session-clock-close-btn"
                  aria-label="Close desk session clock"
                  onClick={handleCloseButtonClick}
                  className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--al-on-surface-muted)] transition-colors hover:bg-slate-100 hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:hover:bg-slate-800"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Dual Live Clocks Row */}
            <div
              data-testid="session-clock-dual-clocks"
              className="mb-3 grid grid-cols-2 gap-2"
            >
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-[#1e293b]">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                  Hong Kong
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[var(--al-on-surface)]">
                  {schedule.hktClock}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-[#1e293b]">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
                  New York
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[var(--al-on-surface)]">
                  {schedule.usEtClock}
                </div>
              </div>
            </div>

            {/* Dual Exchange Status Rows */}
            <OptionalMarketExchangeRows
              schedule={schedule}
              countdowns={countdowns}
              fallbackMarket={fallbackMarket}
              onFallbackMarketChange={setFallbackMarket}
              onAfterSwitch={closePopover}
            />

            {/* Daily HKT Ritual Timeline Strip */}
            <div
              data-testid="session-ritual-timeline"
              role="group"
              aria-label="Daily HKT desk rituals"
              className="mb-2 grid grid-cols-3 gap-1.5 min-w-0 max-w-full"
            >
              {dailyRituals.map((item) => {
                const isSelected = activeRitual.id === item.id;
                const statusLabel =
                  item.status === "next"
                    ? "Next"
                    : item.status === "passed"
                      ? "Done"
                      : "Later";
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`session-ritual-tab-${item.id}`}
                    data-ritual-status={item.status}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectRitualTab(item.id)}
                    className={cn(
                      "flex min-w-0 max-w-full cursor-pointer flex-col items-center justify-center rounded-lg border px-1.5 py-1.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                      isSelected
                        ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                        : "border-slate-200 bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:border-slate-700 dark:bg-[#1e293b]",
                    )}
                  >
                    <span className="w-full truncate text-[10px] font-bold leading-3.5 tabular-nums">
                      {item.shortLabel}
                    </span>
                    <span className="mt-0.5 truncate font-mono text-[9px] font-semibold uppercase leading-none tracking-wide">
                      {statusLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Next Office-Worker Ritual Card */}
            <div
              data-testid="session-clock-next-ritual"
              data-ritual-id={activeRitual.id}
              data-previewing={isPreviewing ? "true" : "false"}
              className="mb-2.5 min-w-0 max-w-full rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-2.5 text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
            >
              <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 truncate text-[10px] font-bold uppercase tracking-[0.1em]">
                  {isPreviewing
                    ? activeRitualStatus === "passed"
                      ? "Earlier Today · Preview"
                      : "Later Today · Preview"
                    : "Next Desk Ritual"}
                </span>
                <span className="shrink-0 font-mono text-[10px] font-bold tabular-nums">
                  {activeRitual.windowHkt}
                </span>
              </div>
              <div className="mt-1 text-xs font-bold leading-4">
                {activeRitual.title}
              </div>
              <div className="mt-0.5 text-[11px] leading-4">
                {activeRitual.detail}
              </div>
              {isPreviewing ? (
                <div className="mt-2 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 border-t border-amber-300 pt-1.5 dark:border-amber-700">
                  <Link
                    href={activeRitual.href}
                    onClick={closePopover}
                    data-testid="session-ritual-open-link"
                    className="inline-flex min-w-0 items-center text-[11px] font-bold underline decoration-[var(--al-gold)] underline-offset-2 transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
                  >
                    {activeRitual.href === "/portfolio"
                      ? "Open Portfolio →"
                      : "Open Queue →"}
                  </Link>
                  <button
                    type="button"
                    data-testid="session-ritual-reset-btn"
                    aria-label="Reset to next desk ritual"
                    onClick={handleResetRitualPreview}
                    className="inline-flex shrink-0 cursor-pointer items-center rounded-md border border-[var(--al-gold)] bg-white px-1.5 py-0.5 text-[10px] font-semibold leading-none text-[#7c5a00] transition-colors hover:bg-[#fef9eb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e] dark:text-[#f5d57a] dark:hover:bg-[#241d0c]"
                  >
                    Reset
                  </button>
                </div>
              ) : null}
            </div>

            {/* Global 1-Click Sleep-Well Ritual Check-In */}
            {streakSummary.todayCompleted ? (
              <div
                data-testid="session-popover-checkin-done"
                className="mb-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-[#10261f] dark:text-emerald-300"
              >
                <CheckCircle2
                  className="size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">
                  Today&apos;s Ritual Complete ·{" "}
                  {streakSummary.currentStreakDays}d streak
                </span>
              </div>
            ) : (
              <button
                type="button"
                data-testid="session-popover-checkin-btn"
                onClick={handleCheckInToday}
                className="mb-3 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--al-gold)] bg-white px-3 py-2 text-xs font-semibold text-[#7c5a00] transition-colors hover:bg-[#fef9eb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#161e2e] dark:text-[#f5d57a] dark:hover:bg-[#241d0c]"
              >
                <CheckCircle2
                  className="size-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">Check In Today&apos;s Ritual</span>
              </button>
            )}

            {/* Quick Jumps Footer */}
            <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-700">
              <Link
                href="/"
                data-testid="session-clock-jump-queue"
                onClick={closePopover}
                className="inline-flex flex-1 items-center justify-center whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-slate-700 dark:bg-[#1e293b]"
              >
                Daily Queue →
              </Link>
              <Link
                href="/portfolio"
                data-testid="session-clock-jump-portfolio"
                onClick={closePopover}
                className="inline-flex flex-1 items-center justify-center whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:border-slate-700 dark:bg-[#1e293b]"
              >
                Portfolio Co-Pilot →
              </Link>
            </div>
          </div>,
          document.body,
        )
      : null;

  if (compact) {
    return (
      <>
        <button
          ref={triggerRef}
          type="button"
          data-testid="live-session-pulse"
          data-session-tone={pulse.sessionTone}
          data-live={pulse.isLive ? "true" : "false"}
          title={pulse.detail}
          aria-label={`${pulse.label} (${pulse.hktClock})`}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-controls={popoverId}
          onClick={handleTogglePopover}
          className={cn(
            "inline-flex min-w-0 xl:min-w-max max-w-[136px] xl:max-w-none 2xl:max-w-[215px] shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium leading-none whitespace-nowrap tabular-nums select-none transition-colors hover:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
            pulse.isLive
              ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300"
              : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-300",
            open && "border-[var(--al-gold)]",
            className,
          )}
        >
          {liveDot}
          <span className="min-w-0 truncate xl:shrink-0 xl:overflow-visible xl:text-clip">
            {pulse.label}
          </span>
        </button>
        {popover}
      </>
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid="live-session-pulse"
        data-session-tone={pulse.sessionTone}
        data-live={pulse.isLive ? "true" : "false"}
        title={pulse.detail}
        aria-label={`${pulse.label} (${pulse.hktClock})`}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={popoverId}
        onClick={handleTogglePopover}
        className={cn(
          "flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium tabular-nums select-none transition-colors hover:border-[var(--al-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden",
          pulse.isLive
            ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-[#10261f] dark:text-emerald-300"
            : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-[#1e293b] dark:text-slate-300",
          open && "border-[var(--al-gold)]",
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
      </button>
      {popover}
    </>
  );
}
